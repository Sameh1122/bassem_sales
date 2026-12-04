import crypto from 'crypto';

export const VALID_CHANNELS = new Set([
  'traditional_trade',
  'modern_trade',
  'horeca',
  'wholesale',
  'key_account',
  'all'
]);

export const VALID_UOMS = new Set(['piece', 'pack', 'case']);

export const DEFAULT_SELLER_NAME = 'Bassem FMCG Distribution SAE';
export const DEFAULT_SELLER_TRN = '100-200-300';

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function normalizeChannel(raw) {
  const clean = (raw ?? '').toString().trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (VALID_CHANNELS.has(clean)) return clean;
  if (clean.includes('modern') || clean.includes('hyper') || clean.includes('super')) return 'modern_trade';
  if (clean.includes('horeca') || clean.includes('hotel') || clean.includes('cafe') || clean.includes('restaurant')) return 'horeca';
  if (clean.includes('whole')) return 'wholesale';
  if (clean.includes('key')) return 'key_account';
  return 'traditional_trade';
}

export function normalizeUom(raw, fallback = 'case') {
  const clean = (raw ?? '').toString().trim().toLowerCase();
  if (!clean) return fallback;
  if (clean === 'pcs' || clean === 'pc' || clean === 'unit' || clean === 'each') return 'piece';
  if (clean === 'ctn' || clean === 'carton' || clean === 'box') return 'case';
  if (VALID_UOMS.has(clean)) return clean;
  return null;
}

export function findSku(store, skuCode) {
  const target = (skuCode ?? '').toString().trim().toLowerCase();
  if (!target) return null;
  return (store?.sku_master || []).find(
    s => (s.skuCode || '').toString().trim().toLowerCase() === target
  ) || null;
}

export function isSkuActive(sku) {
  if (!sku) return false;
  return sku.active !== false && sku.isActive !== false;
}

function isDateWithinRange(startDate, endDate, nowMs) {
  const startMs = startDate ? Date.parse(startDate) : null;
  const endMs = endDate ? Date.parse(endDate) : null;
  if (Number.isFinite(startMs) && nowMs < startMs) return false;
  if (Number.isFinite(endMs) && nowMs > endMs + 86399999) return false;
  return true;
}

export function getRankedPriceLists(store, channel, branch, nowMs = Date.now()) {
  const normChannel = normalizeChannel(channel);
  const normBranch = (branch ?? '').toString().trim().toLowerCase();
  const lists = (store?.channel_price_lists || []).filter(pl => {
    if (!pl || pl.active === false || pl.isActive === false) return false;
    return isDateWithinRange(pl.effectiveFrom, pl.effectiveTo, nowMs);
  });

  const ranked = [];
  for (const pl of lists) {
    const plChannel = (pl.channel || 'all').toString().trim().toLowerCase();
    const plBranch = (pl.branch || 'ALL').toString().trim().toLowerCase();
    const branchIsAll = !plBranch || plBranch === 'all' || plBranch === '*';
    const channelMatches = plChannel === normChannel;
    const channelIsAll = plChannel === 'all' || plChannel === '*';

    let tier = 0;
    if (channelMatches && normBranch && plBranch === normBranch) tier = 3;
    else if (channelMatches && branchIsAll) tier = 2;
    else if (channelIsAll && branchIsAll) tier = 1;

    if (tier > 0) {
      ranked.push({ pl, tier, priority: Number(pl.priority) || 0 });
    }
  }

  ranked.sort((a, b) => {
    if (b.tier !== a.tier) return b.tier - a.tier;
    return b.priority - a.priority;
  });

  return ranked.map(r => r.pl);
}

export function resolveLockedUnitPrice(store, sku, uom, channel, branch, nowMs = Date.now()) {
  const conv = sku.uomConversions || { piece: 1, pack: 6, case: 24 };
  const targetFactor = Number(conv[uom]);
  if (!Number.isFinite(targetFactor) || targetFactor <= 0) {
    return { unitPrice: null, priceListId: null, paymentTermsDays: 14 };
  }

  const rankedLists = getRankedPriceLists(store, channel, branch, nowMs);
  const skuKey = (sku.skuCode || '').toLowerCase();

  for (const pl of rankedLists) {
    const items = Array.isArray(pl.items) ? pl.items : [];
    const matchingItems = items.filter(
      it => (it?.skuCode || '').toString().trim().toLowerCase() === skuKey
    );
    if (matchingItems.length === 0) continue;

    // 1. Check explicit uom price fields (casePrice, packPrice, piecePrice)
    const explicitKey = `${uom}Price`;
    for (const it of matchingItems) {
      const explicitVal = Number(it[explicitKey]);
      if (Number.isFinite(explicitVal) && explicitVal > 0) {
        return {
          unitPrice: round2(explicitVal),
          priceListId: pl.id,
          paymentTermsDays: Number(pl.paymentTermsDays) || 14
        };
      }
    }

    // 2. Check exact (skuCode, uom) listPrice
    const exactUomItem = matchingItems.find(
      it => (it.uom || '').toString().trim().toLowerCase() === uom && Number(it.listPrice) > 0
    );
    if (exactUomItem) {
      return {
        unitPrice: round2(exactUomItem.listPrice),
        priceListId: pl.id,
        paymentTermsDays: Number(pl.paymentTermsDays) || 14
      };
    }

    // 3. Convert from another listed UOM on the matched price list
    const fallbackItem = matchingItems.find(it => Number(it.listPrice) > 0);
    if (fallbackItem) {
      const listedUom = normalizeUom(fallbackItem.uom, 'case') || 'case';
      const listedFactor = Number(conv[listedUom]) || 1;
      const converted = round2((Number(fallbackItem.listPrice) / listedFactor) * targetFactor);
      return {
        unitPrice: converted,
        priceListId: pl.id,
        paymentTermsDays: Number(pl.paymentTermsDays) || 14
      };
    }
  }

  // 4. Fallback to SKU baseListPrice * conversion factor
  const basePiecePrice = Number(sku.baseListPrice) > 0
    ? Number(sku.baseListPrice)
    : round2((Number(sku.unitCost) || 0) * 1.4);

  return {
    unitPrice: round2(basePiecePrice * targetFactor),
    priceListId: rankedLists[0]?.id || null,
    paymentTermsDays: Number(rankedLists[0]?.paymentTermsDays) || 14
  };
}

export function evaluateCartPricing(
  store,
  {
    channel = 'traditional_trade',
    branch = 'ALL',
    items = [],
    posmCompliant = true,
    priceOverrideMap = null,
    nowMs = Date.now()
  } = {}
) {
  if (!Array.isArray(items) || items.length === 0) {
    return { error: 'items must be a non-empty array.', statusCode: 400 };
  }

  const normChannel = normalizeChannel(channel);
  const normBranch = (branch ?? 'ALL').toString().trim();
  const rankedLists = getRankedPriceLists(store, normChannel, normBranch, nowMs);
  const primaryPriceList = rankedLists[0] || null;
  let paymentTermsDays = Number(primaryPriceList?.paymentTermsDays) || 14;

  const pricedLines = [];

  for (const rawItem of items) {
    const skuCode = (rawItem?.skuCode ?? rawItem?.sku_code ?? rawItem?.sku ?? '').toString().trim();
    const qty = Number(rawItem?.qty ?? rawItem?.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      return { error: 'Each order item must have a positive quantity (qty > 0).', statusCode: 400 };
    }

    const sku = findSku(store, skuCode);
    if (!sku) {
      return { error: `Unknown SKU code '${skuCode}'. Must exist in governed SKU master.`, statusCode: 400 };
    }
    if (!isSkuActive(sku)) {
      return { error: `SKU '${sku.skuCode}' is inactive and cannot be ordered.`, statusCode: 400 };
    }

    const uom = normalizeUom(rawItem?.uom, 'case');
    if (!uom) {
      return { error: `Invalid UOM '${rawItem?.uom}' for SKU '${sku.skuCode}'. Allowed: case, pack, piece.`, statusCode: 400 };
    }

    const conv = sku.uomConversions || { piece: 1, pack: 6, case: 24 };
    const uomFactor = Number(conv[uom]);
    if (!Number.isFinite(uomFactor) || uomFactor <= 0) {
      return { error: `Missing UOM conversion factor for '${uom}' on SKU '${sku.skuCode}'.`, statusCode: 400 };
    }

    const resolved = resolveLockedUnitPrice(store, sku, uom, normChannel, normBranch, nowMs);
    if (resolved.paymentTermsDays) paymentTermsDays = resolved.paymentTermsDays;

    const overrideKey = sku.skuCode.toLowerCase();
    const hasOverride = priceOverrideMap && priceOverrideMap.has(overrideKey);
    const unitPrice = hasOverride ? round2(priceOverrideMap.get(overrideKey)) : resolved.unitPrice;
    const basePieces = round2(qty * uomFactor);
    const caseFactor = Number(conv.case) > 0 ? Number(conv.case) : 24;
    const casesEquivalent = round2(basePieces / caseFactor);
    const grossLineTotal = round2(qty * unitPrice);
    const unitCost = Number(sku.unitCost) || 0;
    const lineCogs = round2(basePieces * unitCost);
    const vatRatePct = Number.isFinite(Number(sku.vatRatePct)) ? Number(sku.vatRatePct) : 14;

    pricedLines.push({
      skuCode: sku.skuCode,
      skuName: sku.nameEn || sku.name || sku.skuCode,
      nameAr: sku.nameAr || null,
      category: sku.category || null,
      brand: sku.brand || null,
      uom,
      qty,
      basePieces,
      casesEquivalent,
      unitPrice,
      listPrice: resolved.unitPrice,
      priceOverridden: Boolean(hasOverride),
      grossLineTotal,
      promoDiscount: 0,
      netLineTotal: grossLineTotal,
      vatRatePct,
      vatAmount: 0,
      lineTotal: grossLineTotal,
      unitCost,
      lineCogs,
      isFoc: false,
      focValue: 0,
      priceListId: resolved.priceListId
    });
  }

  // Evaluate active promotions
  const activePromos = (store?.promotions || []).filter(p => {
    if (!p || p.isActive === false) return false;
    if (!isDateWithinRange(p.startDate, p.endDate, nowMs)) return false;
    const pb = (p.branch || 'ALL').toString().trim().toLowerCase();
    if (pb && pb !== 'all' && pb !== '*' && normBranch && normBranch.toLowerCase() !== 'all') {
      if (pb !== normBranch.toLowerCase()) return false;
    }
    if (p.posmRequired && posmCompliant === false) return false;
    return true;
  });

  const appliedPromoIds = [];
  const appliedPromos = [];
  const focLines = [];

  for (const promo of activePromos) {
    const targetSkuSet = new Set(
      (Array.isArray(promo.skuCodes) ? promo.skuCodes : (promo.skuCode ? [promo.skuCode] : []))
        .map(s => (s ?? '').toString().trim().toLowerCase())
        .filter(Boolean)
    );

    const eligibleLines = targetSkuSet.size > 0
      ? pricedLines.filter(l => targetSkuSet.has(l.skuCode.toLowerCase()))
      : pricedLines;

    if (eligibleLines.length === 0) continue;

    const eligibleQty = eligibleLines.reduce((s, l) => s + l.qty, 0);
    const minQty = Math.max(1, Number(promo.minQty) || 1);
    if (eligibleQty < minQty) continue;

    const schemeType = (promo.schemeType || 'discount').toString().trim().toLowerCase();
    let promoApplied = false;
    let totalPromoDiscount = 0;
    let totalPromoFocValue = 0;

    // 1. Percentage discount for 'discount', 'rebate', or 'bundle' with discountPct > 0
    const discountPct = Number(promo.discountPct) || 0;
    if (discountPct > 0 && (schemeType === 'discount' || schemeType === 'rebate' || schemeType === 'bundle')) {
      for (const line of eligibleLines) {
        const remainingNet = Math.max(0, round2(line.grossLineTotal - line.promoDiscount));
        const disc = round2(remainingNet * (discountPct / 100));
        if (disc > 0) {
          line.promoDiscount = round2(line.promoDiscount + disc);
          totalPromoDiscount = round2(totalPromoDiscount + disc);
          promoApplied = true;
        }
      }
    }

    // 2. FOC bonus lines for 'buy_x_get_y' or 'bundle'
    if (schemeType === 'buy_x_get_y' || schemeType === 'bundle') {
      const buyQty = Math.max(1, Number(promo.buyQty || promo.minQty || 1));
      const freeQty = Math.max(1, Number(promo.freeQty || promo.focQty || 1));
      const times = Math.floor(eligibleQty / buyQty);
      if (times >= 1) {
        const bonusQty = times * freeQty;
        const focSku = (promo.focSkuCode ? findSku(store, promo.focSkuCode) : null) || findSku(store, eligibleLines[0].skuCode);
        if (focSku && isSkuActive(focSku)) {
          const focUom = normalizeUom(promo.focUom, eligibleLines[0].uom) || eligibleLines[0].uom;
          const focConv = focSku.uomConversions || { piece: 1, pack: 6, case: 24 };
          const focFactor = Number(focConv[focUom]) || 1;
          const focBasePieces = round2(bonusQty * focFactor);
          const focCaseFactor = Number(focConv.case) > 0 ? Number(focConv.case) : 24;
          const focCasesEq = round2(focBasePieces / focCaseFactor);
          const focRefPrice = resolveLockedUnitPrice(store, focSku, focUom, normChannel, normBranch, nowMs).unitPrice || 0;
          const focVal = round2(bonusQty * focRefPrice);
          const focCogs = round2(focBasePieces * (Number(focSku.unitCost) || 0));

          focLines.push({
            skuCode: focSku.skuCode,
            skuName: focSku.nameEn || focSku.name || focSku.skuCode,
            nameAr: focSku.nameAr || null,
            category: focSku.category || null,
            brand: focSku.brand || null,
            uom: focUom,
            qty: bonusQty,
            basePieces: focBasePieces,
            casesEquivalent: focCasesEq,
            unitPrice: 0,
            listPrice: focRefPrice,
            priceOverridden: false,
            grossLineTotal: 0,
            promoDiscount: 0,
            netLineTotal: 0,
            vatRatePct: Number(focSku.vatRatePct) || 14,
            vatAmount: 0,
            lineTotal: 0,
            unitCost: Number(focSku.unitCost) || 0,
            lineCogs: focCogs,
            isFoc: true,
            focValue: focVal,
            appliedPromoId: promo.id,
            appliedPromoIds: [promo.id]
          });
          totalPromoFocValue = round2(totalPromoFocValue + focVal);
          promoApplied = true;
        }
      }
    }

    if (promoApplied) {
      if (!appliedPromoIds.includes(promo.id)) {
        appliedPromoIds.push(promo.id);
      }
      appliedPromos.push({
        promoId: promo.id,
        code: promo.code || null,
        name: promo.name,
        schemeType,
        discountAmount: totalPromoDiscount,
        focValue: totalPromoFocValue
      });
    }
  }

  // Finalize line-level net & VAT
  let grossAmount = 0;
  let onInvoiceDiscount = 0;
  let netSalesValue = 0;
  let vatAmount = 0;
  let totalCogs = 0;
  let totalCases = 0;

  for (const line of pricedLines) {
    line.promoDiscount = Math.min(line.grossLineTotal, round2(line.promoDiscount));
    line.netLineTotal = round2(Math.max(0, line.grossLineTotal - line.promoDiscount));
    line.vatAmount = round2(line.netLineTotal * (line.vatRatePct / 100));
    line.lineTotal = round2(line.netLineTotal + line.vatAmount);

    grossAmount = round2(grossAmount + line.grossLineTotal);
    onInvoiceDiscount = round2(onInvoiceDiscount + line.promoDiscount);
    netSalesValue = round2(netSalesValue + line.netLineTotal);
    vatAmount = round2(vatAmount + line.vatAmount);
    totalCogs = round2(totalCogs + line.lineCogs);
    totalCases = round2(totalCases + line.casesEquivalent);
  }

  let focValue = 0;
  for (const foc of focLines) {
    focValue = round2(focValue + foc.focValue);
    totalCogs = round2(totalCogs + foc.lineCogs);
    totalCases = round2(totalCases + foc.casesEquivalent);
  }

  const allItems = [...pricedLines, ...focLines];
  const grandTotal = round2(netSalesValue + vatAmount);
  const grossMargin = round2(netSalesValue - totalCogs);
  const grossMarginPct = netSalesValue > 0 ? round2((grossMargin / netSalesValue) * 100) : null;

  return {
    channel: normChannel,
    branch: normBranch,
    currency: primaryPriceList?.currency || 'EGP',
    priceListId: primaryPriceList?.id || null,
    paymentTermsDays,
    items: allItems,
    lineCount: pricedLines.length,
    totalCases,
    grossAmount,
    onInvoiceDiscount,
    promoDiscount: onInvoiceDiscount,
    focValue,
    netSalesValue,
    netBeforeTax: netSalesValue,
    vatAmount,
    grandTotal,
    totalAmount: grandTotal,
    totalCogs,
    grossMargin,
    grossMarginPct,
    appliedPromoIds,
    appliedPromos
  };
}

function encodeTlvTag(tagNumber, valueStr) {
  const valBuf = Buffer.from(String(valueStr ?? ''), 'utf8');
  return Buffer.concat([Buffer.from([tagNumber, valBuf.length]), valBuf]);
}

export function buildEgyptEtaTlvQr({
  sellerName = DEFAULT_SELLER_NAME,
  trn = DEFAULT_SELLER_TRN,
  timestampIso = new Date().toISOString(),
  grandTotal = 0,
  vatAmount = 0
} = {}) {
  const tlv = Buffer.concat([
    encodeTlvTag(1, sellerName),
    encodeTlvTag(2, trn),
    encodeTlvTag(3, timestampIso),
    encodeTlvTag(4, Number(grandTotal || 0).toFixed(2)),
    encodeTlvTag(5, Number(vatAmount || 0).toFixed(2))
  ]);
  return tlv.toString('base64');
}

export function generateInvoiceNumber(store, now = new Date()) {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const seq = String((store?.invoices?.length || 0) + 1).padStart(4, '0');
  return `INV-${yyyy}${mm}${dd}-${seq}`;
}

export function generateEtaUuid() {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
}
