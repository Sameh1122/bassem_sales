import express from 'express';
import crypto from 'crypto';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  dbStore,
  ensureSyncStoreFields,
  ensureFreshCloudSync,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';
import { parseNumericValue } from '../services/chillerHelpers.js';
import { appendBronzeEvent } from '../services/dataLake.js';
import {
  round2,
  normalizeChannel,
  evaluateCartPricing,
  findSku
} from '../services/pricingEngine.js';

const router = express.Router();

// GET /api/catalog/skus (requireAuth)
router.get('/skus', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  let skus = [...(dbStore.sku_master || [])];

  const activeOnlyParam = (req.query.activeOnly ?? req.query.active_only ?? 'true').toString().trim().toLowerCase();
  if (activeOnlyParam !== 'false' && activeOnlyParam !== '0') {
    skus = skus.filter(s => s.active !== false && s.isActive !== false);
  }

  const categoryFilter = (req.query.category ?? '').toString().trim().toLowerCase();
  const brandFilter = (req.query.brand ?? '').toString().trim().toLowerCase();
  const isMustStockParam = req.query.isMustStock ?? req.query.is_must_stock;
  const search = (req.query.search ?? '').toString().trim().toLowerCase();

  if (categoryFilter && categoryFilter !== 'all') {
    skus = skus.filter(s => (s.category || '').toString().trim().toLowerCase() === categoryFilter);
  }
  if (brandFilter && brandFilter !== 'all') {
    skus = skus.filter(s => (s.brand || '').toString().trim().toLowerCase() === brandFilter);
  }
  if (isMustStockParam !== undefined && isMustStockParam !== '') {
    const wantMustStock = String(isMustStockParam).toLowerCase() === 'true';
    skus = skus.filter(s => Boolean(s.isMustStock) === wantMustStock);
  }
  if (search) {
    skus = skus.filter(s =>
      (s.skuCode || '').toLowerCase().includes(search) ||
      (s.nameEn || s.name || '').toLowerCase().includes(search) ||
      (s.nameAr || '').toLowerCase().includes(search) ||
      (s.brand || '').toLowerCase().includes(search) ||
      (s.barcode || '').toLowerCase().includes(search)
    );
  }

  return res.json({
    success: true,
    total: skus.length,
    skus
  });
});

function validateSkuPayload(body, existing = null) {
  const skuCode = (body.skuCode ?? body.sku_code ?? existing?.skuCode ?? '').toString().trim().toUpperCase();
  if (!skuCode) {
    return { error: 'skuCode is required.' };
  }

  const nameEn = (body.nameEn ?? body.name ?? existing?.nameEn ?? existing?.name ?? skuCode).toString().trim();
  const nameAr = (body.nameAr ?? body.name_ar ?? existing?.nameAr ?? nameEn).toString().trim();
  const category = (body.category ?? existing?.category ?? 'General').toString().trim();
  const brand = (body.brand ?? existing?.brand ?? 'Bassem').toString().trim();
  const barcode = (body.barcode ?? existing?.barcode ?? '').toString().trim();

  const unitCostNum = parseNumericValue(body.unitCost ?? body.unit_cost ?? existing?.unitCost);
  if (unitCostNum === null || !Number.isFinite(unitCostNum) || unitCostNum < 0) {
    return { error: 'unitCost must be a non-negative number (unitCost >= 0).' };
  }

  const vatRateNum = parseNumericValue(body.vatRatePct ?? body.vat_rate_pct ?? existing?.vatRatePct ?? 14);
  if (vatRateNum === null || !Number.isFinite(vatRateNum) || vatRateNum < 0 || vatRateNum > 30) {
    return { error: 'vatRatePct must be between 0 and 30.' };
  }

  const rawConv = body.uomConversions ?? body.uom_conversions ?? existing?.uomConversions ?? { piece: 1, pack: 6, case: 24 };
  const pieceConv = parseNumericValue(rawConv?.piece ?? 1);
  const packConv = parseNumericValue(rawConv?.pack ?? 6);
  const caseConv = parseNumericValue(rawConv?.case);

  if (caseConv === null || !Number.isFinite(caseConv) || caseConv < 1) {
    return { error: 'uomConversions.case must be a number >= 1.' };
  }
  if (pieceConv === null || !Number.isFinite(pieceConv) || pieceConv < 1) {
    return { error: 'uomConversions.piece must be >= 1.' };
  }
  if (packConv === null || !Number.isFinite(packConv) || packConv < 1) {
    return { error: 'uomConversions.pack must be >= 1.' };
  }

  const baseListPriceNum = parseNumericValue(
    body.baseListPrice ?? body.base_list_price ?? existing?.baseListPrice ?? round2(unitCostNum * 1.4)
  );
  const shelfLifeDaysNum = parseNumericValue(body.shelfLifeDays ?? existing?.shelfLifeDays ?? 365);
  const isMustStock = body.isMustStock !== undefined
    ? Boolean(body.isMustStock)
    : (existing?.isMustStock ?? false);
  const activeVal = body.active !== undefined
    ? Boolean(body.active)
    : (body.isActive !== undefined ? Boolean(body.isActive) : (existing?.active ?? true));

  return {
    data: {
      skuCode,
      name: nameEn,
      nameEn,
      nameAr,
      category,
      brand,
      barcode,
      baseUom: 'piece',
      uomConversions: {
        piece: Math.round(pieceConv),
        pack: Math.round(packConv),
        case: Math.round(caseConv)
      },
      unitCost: round2(unitCostNum),
      baseListPrice: round2(Math.max(0, baseListPriceNum ?? 0)),
      vatRatePct: round2(vatRateNum),
      shelfLifeDays: Math.max(1, Math.round(shelfLifeDaysNum ?? 365)),
      isMustStock,
      active: activeVal,
      isActive: activeVal
    }
  };
}

// POST /api/catalog/skus (requireAdmin)
router.post('/skus', requireAdmin, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const existing = body.skuCode ? findSku(dbStore, body.skuCode) : null;
  const validated = validateSkuPayload(body, existing);
  if (validated.error) {
    return res.status(400).json({ success: false, error: validated.error });
  }

  const nowIso = new Date().toISOString();
  let sku;
  let statusCode = 201;

  if (existing) {
    statusCode = 200;
    Object.assign(existing, validated.data, { updatedAt: nowIso });
    sku = existing;
  } else {
    sku = {
      id: `sku_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      ...validated.data,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    dbStore.sku_master.push(sku);
  }

  appendBronzeEvent(
    dbStore,
    'catalog_event',
    { action: statusCode === 201 ? 'sku_created' : 'sku_updated', skuCode: sku.skuCode, unitCost: sku.unitCost, vatRatePct: sku.vatRatePct },
    req.user,
    { source: 'api/catalog/skus' }
  );

  req.auditEvent.category = 'catalog';
  req.auditEvent.action = statusCode === 201 ? 'SKU Created' : 'SKU Updated';
  req.auditEvent.details = `${sku.skuCode} (${sku.nameEn}) unitCost=${sku.unitCost} VAT=${sku.vatRatePct}%`;

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  return res.status(statusCode).json({ success: true, sku });
});

// PATCH /api/catalog/skus/:skuCode (requireAdmin)
router.patch('/skus/:skuCode', requireAdmin, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const existing = findSku(dbStore, req.params.skuCode);
  if (!existing) {
    return res.status(404).json({ success: false, error: `SKU '${req.params.skuCode}' not found.` });
  }

  const validated = validateSkuPayload({ ...req.body, skuCode: existing.skuCode }, existing);
  if (validated.error) {
    return res.status(400).json({ success: false, error: validated.error });
  }

  Object.assign(existing, validated.data, { updatedAt: new Date().toISOString() });
  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  return res.json({ success: true, sku: existing });
});

// GET /api/catalog/price-lists (requireAuth)
router.get('/price-lists', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  let priceLists = [...(dbStore.channel_price_lists || [])];

  const activeOnlyParam = (req.query.activeOnly ?? req.query.active_only ?? 'true').toString().trim().toLowerCase();
  if (activeOnlyParam !== 'false' && activeOnlyParam !== '0') {
    priceLists = priceLists.filter(pl => pl.active !== false && pl.isActive !== false);
  }

  const channelFilter = (req.query.channel ?? '').toString().trim().toLowerCase();
  const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();

  if (channelFilter && channelFilter !== 'all') {
    priceLists = priceLists.filter(pl => (pl.channel || '').toLowerCase() === channelFilter);
  }
  if (branchFilter && branchFilter !== 'all') {
    priceLists = priceLists.filter(pl => {
      const pb = (pl.branch || 'ALL').toLowerCase();
      return pb === 'all' || pb === '*' || pb === branchFilter;
    });
  }

  return res.json({
    success: true,
    total: priceLists.length,
    priceLists
  });
});

// POST /api/catalog/price-lists (requireAdmin)
router.post('/price-lists', requireAdmin, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const channel = normalizeChannel(body.channel);
  const branch = (body.branch ?? 'ALL').toString().trim() || 'ALL';
  const name = (body.name ?? `${channel} — ${branch}`).toString().trim();
  const currency = (body.currency ?? 'EGP').toString().trim().toUpperCase();
  const paymentTermsDays = Math.max(0, Math.round(Number(body.paymentTermsDays ?? body.payment_terms_days ?? 14) || 0));
  const priority = Number.isFinite(Number(body.priority)) ? Number(body.priority) : 10;
  const effectiveFrom = (body.effectiveFrom ?? new Date().toISOString().slice(0, 10)).toString().trim();
  const effectiveTo = (body.effectiveTo ?? '2027-12-31').toString().trim();
  let rawItems = Array.isArray(body.items) ? body.items : [];
  // SPR-38: accept flat single-SKU payload {skuCode, casePrice, packPrice, piecePrice, ...}
  if (rawItems.length === 0 && (body.skuCode ?? body.sku_code)) {
    rawItems = [{
      skuCode: body.skuCode ?? body.sku_code,
      casePrice: body.casePrice ?? body.case_price,
      packPrice: body.packPrice ?? body.pack_price,
      piecePrice: body.piecePrice ?? body.piece_price,
      listPrice: body.listPrice ?? body.list_price,
      uom: body.uom,
      minOrderQty: body.minOrderQty,
      maxDiscountPct: body.maxDiscountPct
    }];
  }

  if (rawItems.length === 0) {
    return res.status(400).json({ success: false, error: 'Provide items[] or a flat {skuCode, casePrice|packPrice|piecePrice}.' });
  }
  const replaceAllItems = body.replaceItems === true || body.replace === true;

  const normalizedItems = [];
  for (const it of rawItems) {
    const skuCode = (it?.skuCode ?? it?.sku_code ?? '').toString().trim().toUpperCase();
    if (!skuCode) {
      return res.status(400).json({ success: false, error: 'Each price list item must include skuCode.' });
    }
    const casePrice = parseNumericValue(it.casePrice ?? it.case_price);
    const packPrice = parseNumericValue(it.packPrice ?? it.pack_price);
    const piecePrice = parseNumericValue(it.piecePrice ?? it.piece_price);
    const listPrice = parseNumericValue(it.listPrice ?? it.list_price);
    const hasPositivePrice = [casePrice, packPrice, piecePrice, listPrice].some(v => v !== null && v > 0);
    if (!hasPositivePrice) {
      return res.status(400).json({ success: false, error: `Item '${skuCode}' must specify a positive casePrice, packPrice, piecePrice, or listPrice.` });
    }
    normalizedItems.push({
      skuCode,
      ...(casePrice !== null && casePrice > 0 ? { casePrice: round2(casePrice) } : {}),
      ...(packPrice !== null && packPrice > 0 ? { packPrice: round2(packPrice) } : {}),
      ...(piecePrice !== null && piecePrice > 0 ? { piecePrice: round2(piecePrice) } : {}),
      uom: (it.uom ?? 'case').toString().trim().toLowerCase(),
      listPrice: round2(listPrice ?? casePrice ?? packPrice ?? piecePrice ?? 0),
      minOrderQty: Math.max(1, Math.round(Number(it.minOrderQty) || 1)),
      maxDiscountPct: Math.min(100, Math.max(0, Number(it.maxDiscountPct ?? 15) || 0))
    });
  }

  const nowIso = new Date().toISOString();
  let existing = null;
  if (body.id) {
    existing = dbStore.channel_price_lists.find(pl => pl.id === String(body.id));
  } else {
    existing = dbStore.channel_price_lists.find(
      pl => (pl.channel || '').toLowerCase() === channel && (pl.branch || 'ALL').toLowerCase() === branch.toLowerCase()
    );
  }

  // Future-dated cutover: version as a NEW higher-priority list so the current list stays live until effectiveFrom.
  const futureCutover = !body.id && Number.isFinite(Date.parse(effectiveFrom)) && Date.parse(effectiveFrom) > Date.now();
  if (futureCutover) existing = null;

  let priceList;
  let statusCode = 201;
  const activeVal = body.active !== undefined ? Boolean(body.active) : (body.isActive !== undefined ? Boolean(body.isActive) : true);

  if (existing) {
    statusCode = 200;
    existing.name = name;
    existing.channel = channel;
    existing.branch = branch;
    existing.currency = currency;
    existing.paymentTermsDays = paymentTermsDays;
    existing.priority = priority;
    existing.effectiveFrom = effectiveFrom;
    existing.effectiveTo = effectiveTo;
    existing.active = activeVal;
    existing.isActive = activeVal;
    if (replaceAllItems) {
      existing.items = normalizedItems;
    } else {
      const merged = Array.isArray(existing.items) ? [...existing.items] : [];
      for (const ni of normalizedItems) {
        const idx = merged.findIndex(m => (m?.skuCode || '').toString().toUpperCase() === ni.skuCode);
        if (idx >= 0) merged[idx] = { ...merged[idx], ...ni }; else merged.push(ni);
      }
      existing.items = merged;
    }
    existing.version = (Number(existing.version) || 1) + 1;
    existing.updatedAt = nowIso;
    priceList = existing;
  } else {
    priceList = {
      id: `pl_${channel}_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      name,
      channel,
      branch,
      currency,
      paymentTermsDays,
      priority: futureCutover ? priority + 10 : priority,
      effectiveFrom,
      effectiveTo,
      active: activeVal,
      isActive: activeVal,
      items: normalizedItems,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    dbStore.channel_price_lists.push(priceList);
  }

  req.auditEvent.category = 'catalog';
  req.auditEvent.action = statusCode === 201 ? 'Price List Created' : 'Price List Updated';
  req.auditEvent.details = `Price list ${priceList.name} (${channel}/${branch}, ${normalizedItems.length} SKUs)`;

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  return res.status(statusCode).json({ success: true, priceList });
});

// POST /api/catalog/quote & /api/catalog/price-quote (requireAuth)
async function handleQuote(req, res) {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const result = evaluateCartPricing(dbStore, {
    channel: body.channel || 'traditional_trade',
    branch: body.branch || req.user?.branch || 'ALL',
    items: body.items,
    posmCompliant: body.posmCompliant !== false
  });

  if (result.error) {
    return res.status(result.statusCode || 400).json({
      success: false,
      error: result.error
    });
  }

  return res.json({
    success: true,
    quote: result,
    ...result
  });
}

router.post('/quote', requireAuth, handleQuote);
router.post('/price-quote', requireAuth, handleQuote);

export default router;
