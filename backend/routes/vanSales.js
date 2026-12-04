import express from 'express';
import crypto from 'crypto';
import { requireAuth, requireRoles, isAdminRole } from '../middleware/auth.js';
import {
  dbStore,
  ensureSyncStoreFields,
  ensureFreshCloudSync,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';
import {
  canUserAccessChiller,
  getSupervisedAgentIdSet,
  parseNumericValue
} from '../services/chillerHelpers.js';
import { appendBronzeEvent } from '../services/dataLake.js';
import {
  round2,
  findSku,
  isSkuActive,
  normalizeUom,
  normalizeChannel,
  resolveLockedUnitPrice
} from '../services/pricingEngine.js';
import {
  getAgentStockMap,
  getOrCreateSkuStock,
  recomputeClosingPieces,
  formatStockEntry
} from '../services/vanStockService.js';

const router = express.Router();

const VALID_RETURN_REASONS = new Set([
  'expired',
  'near_expiry',
  'damaged',
  'damaged_transit',
  'leaking',
  'good_return',
  'customer_refusal',
  'quality_defect'
]);

const BAD_STOCK_REASONS = new Set([
  'expired',
  'near_expiry',
  'damaged',
  'damaged_transit',
  'leaking',
  'quality_defect'
]);

function getTodayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

function generateSequentialNumber(prefix, existingList, fieldName, now = new Date()) {
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const tag = `${prefix}-${ymd}-`;
  const count = (existingList || []).filter(r => String(r[fieldName] || '').startsWith(tag)).length;
  return `${tag}${String(count + 1).padStart(4, '0')}`;
}

function findChillerByCode(store, chillerCode) {
  const target = (chillerCode ?? '').toString().trim().toLowerCase();
  if (!target) return null;
  return (store.chillers || []).find(
    c => (c.chiller_code || c.chillerCode || '').toString().trim().toLowerCase() === target
  ) || null;
}

function findCreditAccount(store, { customerCode, chillerCode, customerName }) {
  const accounts = store.credit_accounts || [];
  const cc = (customerCode ?? '').toString().trim().toLowerCase();
  const ch = (chillerCode ?? '').toString().trim().toLowerCase();
  const cn = (customerName ?? '').toString().trim().toLowerCase();
  if (cc) {
    const m = accounts.find(a => (a.customerCode || '').toString().trim().toLowerCase() === cc);
    if (m) return m;
  }
  if (ch) {
    const m = accounts.find(
      a => (a.chillerCode || '').toString().trim().toLowerCase() === ch ||
           (a.customerCode || '').toString().trim().toLowerCase() === ch
    );
    if (m) return m;
  }
  if (cn) {
    const m = accounts.find(a => (a.customerName || '').toString().trim().toLowerCase() === cn);
    if (m) return m;
  }
  return null;
}

function deductCreditNoteFromAccount(account, amount, nowIso) {
  if (!account || amount <= 0) return null;
  const prevBalance = round2(Math.max(0, Number(account.currentBalance) || 0));
  const newBalance = round2(Math.max(0, prevBalance - amount));
  account.currentBalance = newBalance;

  if (account.agingBuckets && typeof account.agingBuckets === 'object') {
    let remaining = amount;
    for (const key of ['90+', '61-90', '31-60', '0-30']) {
      if (remaining <= 0) break;
      const cur = round2(Math.max(0, Number(account.agingBuckets[key]) || 0));
      const applied = Math.min(cur, remaining);
      account.agingBuckets[key] = round2(Math.max(0, cur - applied));
      remaining = round2(Math.max(0, remaining - applied));
    }
  }
  account.updatedAt = nowIso;
  return newBalance;
}

function canSupervisorManageAgent(user, agentId, branch) {
  if (isAdminRole(user)) return true;
  if (user.role !== 'supervisor') return false;
  const supervised = getSupervisedAgentIdSet(user);
  if (supervised.has(Number(agentId))) return true;
  const uBranch = (user.branch || '').toString().trim().toLowerCase();
  if (uBranch && branch && branch.toString().trim().toLowerCase() === uBranch) return true;
  return false;
}

// ==========================================
// 1. Morning Finished-Goods Van Load-Out
// ==========================================

router.post(
  '/loadout',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const agentId = Number(body.agentId ?? body.agent_id);
    if (!Number.isFinite(agentId) || agentId <= 0) {
      return res.status(400).json({ success: false, error: 'Valid numeric agentId is required.' });
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return res.status(400).json({ success: false, error: 'items must be a non-empty array.' });
    }

    const agentObj = (dbStore.agents || []).find(a => Number(a.id) === agentId) ||
      (dbStore.users || []).find(u => Number(u.agent_id) === agentId);
    if (!isAdminRole(req.user) && !agentObj) {
      return res.status(403).json({
        success: false,
        error: 'Access forbidden. Target agent not found in your supervised team or branch.'
      });
    }

    const authBranch = (agentObj?.branch ?? '').toString().trim();
    if (!canSupervisorManageAgent(req.user, agentId, authBranch)) {
      return res.status(403).json({
        success: false,
        error: 'Access forbidden. Agent is outside your supervised team or branch.'
      });
    }

    const branch = isAdminRole(req.user)
      ? ((body.branch ?? agentObj?.branch ?? req.user.branch ?? 'Unassigned').toString().trim() || 'Unassigned')
      : (authBranch || (req.user.branch ?? 'Unassigned').toString().trim() || 'Unassigned');

    // SPR-38 / SPR-40 S2: Check for unresolved EOD settlement discrepancy for this agent
    const unresolvedDiscrepancy = (dbStore.eod_settlements || []).find(
      s => Number(s.agentId) === agentId && s.status === 'discrepancy_flagged'
    );
    const blockOnDiscrepancy = body.blockOnUnresolvedDiscrepancy === true ||
      dbStore.commercial_policies?.blockLoadoutOnUnresolvedEod === true;
    if (unresolvedDiscrepancy && blockOnDiscrepancy) {
      return res.status(409).json({
        success: false,
        code: 'UNRESOLVED_EOD_DISCREPANCY',
        error: `Van load-out blocked: Agent #${agentId} has an unresolved EOD settlement discrepancy (${unresolvedDiscrepancy.id}). Supervisor verification required.`
      });
    }
    const priorDiscrepancyWarning = unresolvedDiscrepancy
      ? `Warning: Agent #${agentId} has unresolved EOD discrepancy ${unresolvedDiscrepancy.id} (cashVariance=${unresolvedDiscrepancy.cashVariance ?? 0} EGP).`
      : null;

    // Validate all items first before mutating stock
    const validatedItems = [];
    for (const raw of rawItems) {
      const skuCode = (raw?.skuCode ?? raw?.sku_code ?? raw?.sku ?? '').toString().trim();
      const qty = Number(parseNumericValue(raw?.qty ?? raw?.quantity ?? raw?.qtyLoaded));
      if (!Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({ success: false, error: `Invalid qty for SKU '${skuCode}'. Must be > 0.` });
      }
      const sku = findSku(dbStore, skuCode);
      if (!sku) {
        return res.status(400).json({ success: false, error: `Unknown SKU code '${skuCode}'.` });
      }
      if (!isSkuActive(sku)) {
        return res.status(400).json({ success: false, error: `SKU '${sku.skuCode}' is inactive.` });
      }
      const uom = normalizeUom(raw?.uom, 'case');
      if (!uom) {
        return res.status(400).json({ success: false, error: `Invalid UOM '${raw?.uom}' for SKU '${sku.skuCode}'.` });
      }
      const conv = sku.uomConversions || { piece: 1, pack: 6, case: 24 };
      const factor = Number(conv[uom]);
      if (!Number.isFinite(factor) || factor <= 0) {
        return res.status(400).json({ success: false, error: `Missing UOM conversion factor for '${uom}' on SKU '${sku.skuCode}'.` });
      }
      const basePiecesLoaded = Math.round(qty * factor);
      validatedItems.push({
        skuCode: sku.skuCode,
        skuName: sku.nameEn || sku.name || sku.skuCode,
        uom,
        qty,
        qtyLoaded: qty,
        uomFactor: factor,
        basePiecesLoaded
      });
    }

    const nowIso = new Date().toISOString();
    const loadoutDate = (body.loadoutDate ?? nowIso.slice(0, 10)).toString().trim().slice(0, 10);

    // Credit dbStore.van_stock[agentId][skuCode]
    const updatedStock = [];
    for (const item of validatedItems) {
      const entry = getOrCreateSkuStock(dbStore, agentId, item.skuCode, nowIso);
      entry.loadedPieces = Math.round((Number(entry.loadedPieces) || 0) + item.basePiecesLoaded);
      recomputeClosingPieces(entry);
      entry.updatedAt = nowIso;
      updatedStock.push(formatStockEntry(dbStore, entry));
    }

    const loadout = {
      id: `vld_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      agentId,
      agentName: agentObj?.name || agentObj?.username || `Agent #${agentId}`,
      vehicleCode: (body.vehicleCode ?? body.vehicle_code ?? `VAN-${agentId}`).toString().trim(),
      branch,
      loadoutDate,
      status: 'active',
      items: validatedItems,
      totalPiecesLoaded: validatedItems.reduce((s, i) => s + i.basePiecesLoaded, 0),
      issuedByUserId: req.user.id,
      issuedByName: req.user.name || req.user.username || req.user.email,
      issuedAt: nowIso
    };

    dbStore.van_loadouts.push(loadout);

    appendBronzeEvent(
      dbStore,
      'van_sales_event',
      {
        action: 'loadout_issued',
        loadoutId: loadout.id,
        agentId,
        branch,
        totalPiecesLoaded: loadout.totalPiecesLoaded,
        skuCount: validatedItems.length
      },
      req.user,
      { source: 'api/van-sales/loadout' }
    );

    req.auditEvent.category = 'van_sales';
    req.auditEvent.action = 'Van Load-Out Issued';
    req.auditEvent.details = `Issued loadout ${loadout.id} for Agent #${agentId} (${loadout.totalPiecesLoaded} pcs)`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      loadout,
      stock: updatedStock,
      ...(priorDiscrepancyWarning ? { priorDiscrepancyWarning } : {})
    });
  }
);

// ==========================================
// 2. Live Van Stock Inquiry
// ==========================================

router.get('/stock', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const rawAgentId = req.query.agentId !== undefined ? Number(req.query.agentId) : null;
  let allowedAgentIds = null;

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      if (rawAgentId !== null && rawAgentId !== Number(req.user.agentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agents can only view their own van stock.'
        });
      }
      allowedAgentIds = new Set([Number(req.user.agentId)]);
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      if (rawAgentId !== null && !supervised.has(rawAgentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Requested agent is outside your supervision scope.'
        });
      }
      allowedAgentIds = rawAgentId !== null ? new Set([rawAgentId]) : supervised;
    } else {
      allowedAgentIds = new Set();
    }
  } else if (rawAgentId !== null && Number.isFinite(rawAgentId)) {
    allowedAgentIds = new Set([rawAgentId]);
  }

  const stockItems = [];
  const byAgent = {};

  for (const [aKey, skuMap] of Object.entries(dbStore.van_stock || {})) {
    const aId = Number(aKey);
    if (allowedAgentIds && !allowedAgentIds.has(aId)) continue;
    if (!skuMap || typeof skuMap !== 'object') continue;
    const formattedList = [];
    for (const entry of Object.values(skuMap)) {
      if (!entry || typeof entry !== 'object') continue;
      const formatted = formatStockEntry(dbStore, entry);
      stockItems.push(formatted);
      formattedList.push(formatted);
    }
    byAgent[aKey] = formattedList;
  }

  const summary = {
    skuLines: stockItems.length,
    totalOpeningPieces: stockItems.reduce((s, i) => s + (Number(i.openingPieces) || 0), 0),
    totalLoadedPieces: stockItems.reduce((s, i) => s + (Number(i.loadedPieces) || 0), 0),
    totalSoldPieces: stockItems.reduce((s, i) => s + (Number(i.soldPieces) || 0), 0),
    totalRtvGoodPieces: stockItems.reduce((s, i) => s + (Number(i.rtvGoodPieces) || 0), 0),
    totalRtvBadPieces: stockItems.reduce((s, i) => s + (Number(i.rtvBadPieces) || 0), 0),
    totalClosingPieces: stockItems.reduce((s, i) => s + (Number(i.closingPieces) || 0), 0)
  };

  return res.json({
    success: true,
    summary,
    stock: stockItems,
    byAgent
  });
});

// ==========================================
// 3. Returns / Expired / Damaged (RTV) & Auto Credit Notes
// ==========================================

router.post(
  '/returns',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent'),
  async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const cleanChillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim();
  if (!cleanChillerCode) {
    return res.status(400).json({ success: false, error: 'chillerCode is required.' });
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    return res.status(400).json({ success: false, error: 'items must be a non-empty array.' });
  }

  const chiller = findChillerByCode(dbStore, cleanChillerCode);
  const customerName = (body.customerName ?? body.customer_name ?? chiller?.customer_name ?? cleanChillerCode).toString().trim();
  const customerCode = (body.customerCode ?? body.customer_code ?? chiller?.customer_code ?? chiller?.raw_data?.['Customer Code'] ?? '').toString().trim();
  const branch = (body.branch ?? chiller?.branch ?? req.user.branch ?? 'Unassigned').toString().trim() || 'Unassigned';
  const channel = normalizeChannel(body.channel ?? chiller?.customer_type ?? 'traditional_trade');

  const accessTarget = chiller || {
    chiller_code: cleanChillerCode,
    customer_name: customerName,
    branch
  };
  if (!canUserAccessChiller(accessTarget, req.user, dbStore)) {
    return res.status(403).json({
      success: false,
      error: 'Access forbidden. Chiller is outside your assigned territory.'
    });
  }

  const hasExplicitAgentId = body.agentId !== undefined && body.agentId !== null && String(body.agentId).trim() !== '';
  const resolvedAgentId = req.user.role === 'agent'
    ? (req.user.agentId ?? req.user.id)
    : Number(hasExplicitAgentId ? body.agentId : (req.user.agentId ?? req.user.id));

  if (req.user.role === 'supervisor' && hasExplicitAgentId) {
    const targetAgentObj = (dbStore.agents || []).find(a => Number(a.id) === resolvedAgentId) ||
      (dbStore.users || []).find(u => Number(u.agent_id) === resolvedAgentId);
    const supervised = getSupervisedAgentIdSet(req.user);
    if ((!targetAgentObj && !supervised.has(resolvedAgentId)) || !canSupervisorManageAgent(req.user, resolvedAgentId, targetAgentObj?.branch)) {
      return res.status(403).json({
        success: false,
        error: 'Access forbidden. Target agentId is outside your supervised team or branch.'
      });
    }
  }

  // Locate optional linked invoice and verify it belongs to the returning customer/outlet
  const invoiceIdRaw = (body.invoiceId ?? body.invoice_id ?? '').toString().trim();
  const linkedInvoice = invoiceIdRaw
    ? (dbStore.invoices || []).find(i => i.id === invoiceIdRaw || i.invoiceNumber === invoiceIdRaw) || null
    : null;

  if (linkedInvoice) {
    const invCc = (linkedInvoice.customerCode || '').toString().trim().toLowerCase();
    const invCh = (linkedInvoice.chillerCode || '').toString().trim().toLowerCase();
    const retCc = (customerCode || '').toString().trim().toLowerCase();
    const retCh = (cleanChillerCode || '').toString().trim().toLowerCase();
    const ccConflict = Boolean(retCc && invCc && invCc !== retCc);
    const chConflict = Boolean(retCh && invCh && invCh !== retCh);
    const anyMatch = Boolean((retCc && invCc === retCc) || (retCh && invCh === retCh));
    if (ccConflict || chConflict || !anyMatch) {
      return res.status(403).json({
        success: false,
        error: 'Access forbidden. Linked invoice does not belong to this customer or outlet.'
      });
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const nowMs = now.getTime();
  const topReason = (body.reasonCode ?? body.reason_code ?? '').toString().trim().toLowerCase();
  const topCondition = (body.stockCondition ?? body.stockType ?? body.stock_condition ?? '').toString().trim().toLowerCase();

  // Validate and price all return items server-side
  const processedItems = [];
  for (const raw of rawItems) {
    const skuCode = (raw?.skuCode ?? raw?.sku_code ?? raw?.sku ?? '').toString().trim();
    const qty = Number(parseNumericValue(raw?.qty ?? raw?.quantity));
    if (!Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ success: false, error: `Invalid qty for SKU '${skuCode}'. Must be > 0.` });
    }
    const sku = findSku(dbStore, skuCode);
    if (!sku) {
      return res.status(400).json({ success: false, error: `Unknown SKU code '${skuCode}'.` });
    }
    const uom = normalizeUom(raw?.uom, 'case');
    if (!uom) {
      return res.status(400).json({ success: false, error: `Invalid UOM '${raw?.uom}' for SKU '${sku.skuCode}'.` });
    }
    const conv = sku.uomConversions || { piece: 1, pack: 6, case: 24 };
    const factor = Number(conv[uom]);
    if (!Number.isFinite(factor) || factor <= 0) {
      return res.status(400).json({ success: false, error: `Missing UOM conversion factor for '${uom}' on SKU '${sku.skuCode}'.` });
    }

    const reasonCode = (raw?.reasonCode ?? raw?.reason_code ?? topReason ?? 'damaged').toString().trim().toLowerCase();
    if (!VALID_RETURN_REASONS.has(reasonCode)) {
      return res.status(400).json({
        success: false,
        error: `Invalid reasonCode '${reasonCode}'. Allowed: expired, near_expiry, damaged, damaged_transit, leaking, good_return, customer_refusal, quality_defect.`
      });
    }

    let stockCondition = (raw?.stockCondition ?? raw?.stockType ?? raw?.stock_condition ?? topCondition ?? '').toString().trim().toLowerCase();
    if (!stockCondition) {
      stockCondition = BAD_STOCK_REASONS.has(reasonCode) ? 'bad' : 'good';
    }
    if (stockCondition !== 'good' && stockCondition !== 'bad') {
      return res.status(400).json({ success: false, error: "stockCondition must be 'good' or 'bad'." });
    }

    // Server-authoritative pricing from channel_price_lists
    const resolvedPrice = resolveLockedUnitPrice(dbStore, sku, uom, channel, branch, nowMs);
    const unitPrice = round2(resolvedPrice.unitPrice || 0);
    const basePieces = Math.round(qty * factor);
    const netLineTotal = round2(qty * unitPrice);
    const vatRatePct = Number.isFinite(Number(sku.vatRatePct)) ? Number(sku.vatRatePct) : 14;
    const vatAmount = round2(netLineTotal * (vatRatePct / 100));
    const lineTotal = round2(netLineTotal + vatAmount);

    processedItems.push({
      skuCode: sku.skuCode,
      skuName: sku.nameEn || sku.name || sku.skuCode,
      uom,
      qty,
      basePieces,
      reasonCode,
      stockCondition,
      unitPrice,
      netLineTotal,
      vatRatePct,
      vatAmount,
      lineTotal
    });
  }

  // Update van_stock: GOOD -> rtvGoodPieces only for admin/supervisor (agents require verification to prevent self-inflating sellable stock);
  // BAD -> rtvBadPieces (quarantined, NEVER resold!)
  const canDirectlyRestockGood = isAdminRole(req.user) || req.user.role === 'supervisor';
  let pendingGoodStockVerification = false;
  for (const item of processedItems) {
    const entry = getOrCreateSkuStock(dbStore, resolvedAgentId, item.skuCode, nowIso);
    if (item.stockCondition === 'good') {
      if (canDirectlyRestockGood) {
        entry.rtvGoodPieces = Math.round((Number(entry.rtvGoodPieces) || 0) + item.basePieces);
      } else {
        entry.rtvGoodPendingPieces = Math.round((Number(entry.rtvGoodPendingPieces) || 0) + item.basePieces);
        pendingGoodStockVerification = true;
      }
    } else {
      entry.rtvBadPieces = Math.round((Number(entry.rtvBadPieces) || 0) + item.basePieces);
    }
    recomputeClosingPieces(entry);
    entry.updatedAt = nowIso;
  }

  const netReturnTotal = round2(processedItems.reduce((s, i) => s + i.netLineTotal, 0));
  const vatReturnTotal = round2(processedItems.reduce((s, i) => s + i.vatAmount, 0));
  const rawCreditNoteTotal = round2(processedItems.reduce((s, i) => s + i.lineTotal, 0));
  const maxInvoiceCredit = linkedInvoice
    ? round2(Math.max(0, (Number(linkedInvoice.grandTotal) || 0) - (Number(linkedInvoice.creditNoteApplied) || 0)))
    : rawCreditNoteTotal;
  const creditNoteTotal = linkedInvoice
    ? round2(Math.min(rawCreditNoteTotal, maxInvoiceCredit))
    : rawCreditNoteTotal;

  const returnNumber = generateSequentialNumber('RTV', dbStore.sales_returns, 'returnNumber', now);
  const creditNoteNumber = generateSequentialNumber('CN', dbStore.sales_returns, 'creditNoteNumber', now);

  // Deduct capped creditNoteTotal from linked invoice
  let invoiceRemainingAfter = null;
  if (linkedInvoice) {
    const currentRem = round2(Math.max(0, Number(linkedInvoice.remainingAmount ?? linkedInvoice.balanceDue ?? linkedInvoice.grandTotal) || 0));
    const applied = round2(Math.min(currentRem, creditNoteTotal));
    linkedInvoice.creditNoteApplied = round2((Number(linkedInvoice.creditNoteApplied) || 0) + applied);
    linkedInvoice.remainingAmount = round2(Math.max(0, currentRem - applied));
    linkedInvoice.balanceDue = linkedInvoice.remainingAmount;
    linkedInvoice.status = linkedInvoice.remainingAmount <= 0
      ? 'paid'
      : ((Number(linkedInvoice.paidAmount) || 0) > 0 || linkedInvoice.creditNoteApplied > 0 ? 'partial' : 'open');
    linkedInvoice.updatedAt = nowIso;
    invoiceRemainingAfter = linkedInvoice.remainingAmount;
  }

  // Deduct capped creditNoteTotal from credit_account
  const creditAccount = findCreditAccount(dbStore, {
    customerCode: customerCode || linkedInvoice?.customerCode,
    chillerCode: cleanChillerCode,
    customerName
  });
  let accountNewBalance = null;
  if (creditAccount && creditNoteTotal > 0) {
    accountNewBalance = deductCreditNoteFromAccount(creditAccount, creditNoteTotal, nowIso);
  }

  const allBad = processedItems.every(i => i.stockCondition === 'bad');
  const allGood = processedItems.every(i => i.stockCondition === 'good');
  const overallStockType = allBad ? 'bad' : (allGood ? 'good' : 'mixed');

  const salesReturn = {
    id: `rtv_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    returnNumber,
    creditNoteNumber,
    invoiceId: linkedInvoice?.id || (invoiceIdRaw || null),
    invoiceNumber: linkedInvoice?.invoiceNumber || null,
    orderId: linkedInvoice?.orderId || body.orderId || null,
    chillerCode: chiller?.chiller_code || cleanChillerCode,
    customerCode: customerCode || creditAccount?.customerCode || linkedInvoice?.customerCode || cleanChillerCode,
    customerName,
    branch,
    agentId: resolvedAgentId,
    userId: req.user.id,
    stockCondition: overallStockType,
    stockType: overallStockType,
    pendingGoodStockVerification,
    items: processedItems,
    netReturnTotal,
    vatReturnTotal,
    creditNoteTotal,
    creditNoteAmount: creditNoteTotal,
    arDeducted: Boolean(creditAccount && creditNoteTotal > 0),
    invoiceRemainingAfter,
    accountNewBalance,
    notes: (body.notes ?? '').toString().trim() || null,
    createdAt: nowIso
  };

  dbStore.sales_returns.push(salesReturn);

  // Log 'sales_return' to lake_bronze
  appendBronzeEvent(
    dbStore,
    'sales_return',
    {
      returnId: salesReturn.id,
      returnNumber,
      creditNoteNumber,
      chillerCode: salesReturn.chillerCode,
      invoiceId: salesReturn.invoiceId,
      agentId: resolvedAgentId,
      stockCondition: overallStockType,
      creditNoteTotal,
      goodPieces: processedItems.filter(i => i.stockCondition === 'good').reduce((s, i) => s + i.basePieces, 0),
      badPieces: processedItems.filter(i => i.stockCondition === 'bad').reduce((s, i) => s + i.basePieces, 0)
    },
    req.user,
    { source: 'api/van-sales/returns' }
  );

  req.auditEvent.category = 'van_sales';
  req.auditEvent.action = 'Sales Return & Credit Note Issued';
  req.auditEvent.details = `${returnNumber} / ${creditNoteNumber} (${creditNoteTotal} EGP, ${overallStockType}) at ${salesReturn.chillerCode}`;

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      salesReturn,
      creditNote: {
        creditNoteNumber,
        creditNoteTotal,
        netReturnTotal,
        vatReturnTotal,
        invoiceId: salesReturn.invoiceId,
        invoiceRemainingAmount: invoiceRemainingAfter,
        accountNewBalance
      }
    });
  }
);

router.get('/returns', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const rawAgentId = req.query.agentId !== undefined ? Number(req.query.agentId) : null;
  const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
  const chillerFilter = (req.query.chillerCode ?? '').toString().trim().toLowerCase();
  const conditionFilter = (req.query.stockCondition ?? req.query.stockType ?? '').toString().trim().toLowerCase();

  let list = [...(dbStore.sales_returns || [])];

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      list = list.filter(r => Number(r.agentId) === Number(req.user.agentId) || r.userId === req.user.id);
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      const uBranch = (req.user.branch || '').toString().trim().toLowerCase();
      list = list.filter(r =>
        supervised.has(Number(r.agentId)) ||
        (uBranch && (r.branch || '').toLowerCase() === uBranch)
      );
    } else {
      list = [];
    }
  }

  if (rawAgentId !== null && Number.isFinite(rawAgentId)) list = list.filter(r => Number(r.agentId) === rawAgentId);
  if (branchFilter && branchFilter !== 'all') list = list.filter(r => (r.branch || '').toLowerCase() === branchFilter);
  if (chillerFilter) list = list.filter(r => (r.chillerCode || '').toLowerCase() === chillerFilter);
  if (conditionFilter && conditionFilter !== 'all') {
    list = list.filter(r => (r.stockCondition || r.stockType || '').toLowerCase() === conditionFilter);
  }

  list.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

  return res.json({
    success: true,
    total: list.length,
    totalCreditNoteAmount: round2(list.reduce((s, r) => s + (Number(r.creditNoteTotal) || 0), 0)),
    returns: list
  });
});

// ==========================================
// 4. End-of-Day (EOD) Stock & Cash Reconciliation Settlement
// ==========================================

router.post(
  '/eod-settlement',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent'),
  async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const hasExplicitAgentId = body.agentId !== undefined && body.agentId !== null && String(body.agentId).trim() !== '';
  const agentId = req.user.role === 'agent'
    ? (req.user.agentId ?? req.user.id)
    : Number(hasExplicitAgentId ? body.agentId : (req.user.agentId ?? req.user.id));

  if (!Number.isFinite(agentId) || agentId <= 0) {
    return res.status(400).json({ success: false, error: 'Valid numeric agentId is required.' });
  }

  const nowIso = new Date().toISOString();
  const settlementDate = (body.settlementDate ?? body.date ?? getTodayUtcDate()).toString().trim().slice(0, 10);
  const agentObj = (dbStore.agents || []).find(a => Number(a.id) === agentId) ||
    (dbStore.users || []).find(u => Number(u.agent_id) === agentId);

  if (req.user.role === 'supervisor' && hasExplicitAgentId) {
    const supervised = getSupervisedAgentIdSet(req.user);
    if ((!agentObj && !supervised.has(agentId)) || !canSupervisorManageAgent(req.user, agentId, agentObj?.branch)) {
      return res.status(403).json({
        success: false,
        error: 'Access forbidden. Target agentId is outside your supervised team or branch.'
      });
    }
  }

  const branch = isAdminRole(req.user)
    ? ((body.branch ?? agentObj?.branch ?? req.user.branch ?? 'Unassigned').toString().trim() || 'Unassigned')
    : ((agentObj?.branch ?? req.user.branch ?? 'Unassigned').toString().trim() || 'Unassigned');

  // 1. Stock Reconciliation: System Closing Stock vs Physical Closing Stock
  const agentStockMap = getAgentStockMap(dbStore, agentId);
  const physicalInput = Array.isArray(body.physicalStock ?? body.stockReconciliation)
    ? (body.physicalStock ?? body.stockReconciliation)
    : [];

  const physicalBySku = new Map();
  for (const item of physicalInput) {
    const code = (item?.skuCode ?? item?.sku_code ?? '').toString().trim().toUpperCase();
    if (!code) continue;
    const sku = findSku(dbStore, code);
    const caseFactor = Number(sku?.uomConversions?.case) > 0 ? Number(sku.uomConversions.case) : 24;
    const rawPieces = parseNumericValue(item?.physicalCountPieces ?? item?.physicalPieces ?? item?.closingPieces);
    const rawCases = parseNumericValue(item?.physicalCases);
    const totalPieces = rawPieces !== null
      ? Math.round(rawPieces)
      : (rawCases !== null ? Math.round(rawCases * caseFactor) : 0);
    physicalBySku.set(code, Math.max(0, totalPieces));
  }

  const allSkuCodes = new Set([
    ...Object.keys(agentStockMap),
    ...Array.from(physicalBySku.keys())
  ]);

  const stockReconciliation = [];
  let totalStockVariancePieces = 0;
  let totalStockVarianceEgp = 0;

  for (const code of allSkuCodes) {
    const entry = agentStockMap[code];
    const expectedClosingPieces = entry ? recomputeClosingPieces(entry) : 0;
    const physicalCountPieces = physicalBySku.has(code) ? physicalBySku.get(code) : expectedClosingPieces;
    const variancePieces = physicalCountPieces - expectedClosingPieces;
    const sku = findSku(dbStore, code);
    const pieceValue = Number(sku?.baseListPrice) > 0 ? Number(sku.baseListPrice) : (Number(sku?.unitCost) || 0);
    const varianceValueEgp = round2(variancePieces * pieceValue);

    totalStockVariancePieces += Math.abs(variancePieces);
    totalStockVarianceEgp = round2(totalStockVarianceEgp + varianceValueEgp);

    stockReconciliation.push({
      skuCode: code,
      skuName: sku?.nameEn || sku?.name || code,
      expectedClosingPieces,
      physicalCountPieces,
      variancePieces,
      varianceValueEgp,
      rtvBadQuarantinedPieces: entry ? (Number(entry.rtvBadPieces) || 0) : 0
    });
  }

  // 2. Cash + Cheques + Bank Deposit Slips Reconciliation
  const dayCashOrders = (dbStore.orders || []).filter(o =>
    Number(o.agentId) === agentId &&
    (o.createdAt || '').slice(0, 10) === settlementDate &&
    (o.paymentTerms || '').toLowerCase() === 'cash'
  );
  const expectedCashSales = round2(dayCashOrders.reduce((s, o) => s + (Number(o.grandTotal ?? o.totalAmount) || 0), 0));

  const agentUser = (dbStore.users || []).find(u => Number(u.agent_id) === agentId);
  const targetUserId = agentUser?.id ?? (req.user.role === 'agent' ? req.user.id : null);
  const dayCollections = (dbStore.collections || []).filter(c => {
    const colAgentId = c.collectedByAgentId ?? c.agentId;
    const colUserId = c.collectedByUserId ?? c.recordedByUserId;
    const matchesAgent = colAgentId != null && Number(colAgentId) === agentId;
    const matchesUser = targetUserId != null && colUserId != null && Number(colUserId) === Number(targetUserId);
    if (!matchesAgent && !matchesUser) return false;
    return (c.collectedAt || c.createdAt || '').slice(0, 10) === settlementDate;
  });

  let expectedCashCollections = 0;
  let expectedChequeCollections = 0;
  for (const col of dayCollections) {
    const method = (col.paymentMethod || 'cash').toLowerCase();
    const amt = Number(col.amount) || 0;
    if (method === 'cheque' || method === 'check' || method === 'pdc') {
      expectedChequeCollections = round2(expectedChequeCollections + amt);
    } else {
      expectedCashCollections = round2(expectedCashCollections + amt);
    }
  }

  const cashExpected = round2(expectedCashSales + expectedCashCollections);
  const chequeExpected = expectedChequeCollections;
  const totalExpectedEgp = round2(cashExpected + chequeExpected);

  const cashDeposited = round2(Math.max(0, Number(parseNumericValue(body.cashHandedOver ?? body.cashDeposited ?? body.cash) ?? 0)));
  const chequeHandedOver = round2(Math.max(0, Number(parseNumericValue(body.chequesHandedOver ?? body.chequeHandedOver ?? body.cheques) ?? 0)));
  const bankDepositSlipsAmount = round2(Math.max(0, Number(parseNumericValue(body.bankDepositSlipsAmount ?? body.bankDepositAmount ?? body.bankDeposits) ?? 0)));
  const totalHandedOverEgp = round2(cashDeposited + chequeHandedOver + bankDepositSlipsAmount);

  const cashVarianceEgp = round2(totalHandedOverEgp - totalExpectedEgp);
  const totalVarianceEgp = round2(cashVarianceEgp + totalStockVarianceEgp);

  const cashToleranceEgp = Number.isFinite(Number(dbStore.commercial_policies?.eodCashToleranceEgp))
    ? Math.max(0, Number(dbStore.commercial_policies.eodCashToleranceEgp))
    : 5;
  const hasStockDiscrepancy = stockReconciliation.some(s => s.variancePieces !== 0);
  const hasCashDiscrepancy = Math.abs(cashVarianceEgp) > cashToleranceEgp;
  const status = (hasStockDiscrepancy || hasCashDiscrepancy) ? 'discrepancy_flagged' : 'balanced';

  const settlement = {
    id: `eod_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    agentId,
    agentName: agentObj?.name || agentObj?.username || `Agent #${agentId}`,
    branch,
    settlementDate,
    loadoutId: body.loadoutId ?? null,
    stockReconciliation,
    hasStockDiscrepancy,
    totalStockVariancePieces,
    totalStockVarianceEgp,
    expectedCashSales,
    expectedCashCollections,
    cashExpected,
    chequeExpected,
    totalExpectedEgp,
    cashDeposited,
    chequeHandedOver,
    bankDepositSlipsAmount,
    bankDepositRef: (body.bankDepositRef ?? body.bank_deposit_ref ?? '').toString().trim() || null,
    totalHandedOverEgp,
    cashVarianceEgp,
    cashToleranceEgp,
    hasCashDiscrepancy,
    totalVarianceEgp,
    status,
    notes: (body.notes ?? '').toString().trim() || null,
    submittedByUserId: req.user.id,
    verifiedByUserId: null,
    verifiedByName: null,
    verifiedAt: null,
    supervisorNotes: null,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  dbStore.eod_settlements.push(settlement);

  appendBronzeEvent(
    dbStore,
    'van_sales_event',
    {
      action: status === 'discrepancy_flagged' ? 'eod_discrepancy' : 'eod_balanced',
      settlementId: settlement.id,
      agentId,
      settlementDate,
      status,
      cashVarianceEgp,
      totalStockVariancePieces,
      totalVarianceEgp
    },
    req.user,
    { source: 'api/van-sales/eod-settlement' }
  );

  req.auditEvent.category = 'van_sales';
  req.auditEvent.action = status === 'discrepancy_flagged' ? 'EOD Settlement Discrepancy Flagged' : 'EOD Settlement Balanced';
  req.auditEvent.details = `EOD ${settlement.id} for Agent #${agentId}: status=${status}, cashVar=${cashVarianceEgp}, stockVarPcs=${totalStockVariancePieces}`;

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      settlement
    });
  }
);

router.get('/eod-settlement', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const rawAgentId = req.query.agentId !== undefined ? Number(req.query.agentId) : null;
  const statusFilter = (req.query.status ?? '').toString().trim().toLowerCase();
  const dateFilter = (req.query.date ?? '').toString().trim();

  let list = [...(dbStore.eod_settlements || [])];

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      list = list.filter(s => Number(s.agentId) === Number(req.user.agentId));
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      const uBranch = (req.user.branch || '').toString().trim().toLowerCase();
      list = list.filter(s =>
        supervised.has(Number(s.agentId)) ||
        (uBranch && (s.branch || '').toLowerCase() === uBranch)
      );
    } else {
      list = [];
    }
  }

  if (rawAgentId !== null && Number.isFinite(rawAgentId)) list = list.filter(s => Number(s.agentId) === rawAgentId);
  if (statusFilter && statusFilter !== 'all') list = list.filter(s => (s.status || '').toLowerCase() === statusFilter);
  if (dateFilter) list = list.filter(s => s.settlementDate === dateFilter);

  list.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

  return res.json({
    success: true,
    total: list.length,
    settlements: list
  });
});

router.patch(
  '/eod-settlement/:id/verify',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const settlement = (dbStore.eod_settlements || []).find(s => s.id === req.params.id);
    if (!settlement) {
      return res.status(404).json({ success: false, error: `EOD settlement '${req.params.id}' not found.` });
    }

    if (!canSupervisorManageAgent(req.user, settlement.agentId, settlement.branch)) {
      return res.status(403).json({
        success: false,
        error: 'Access forbidden. Agent is outside your supervised team or branch.'
      });
    }

    const body = req.body || {};
    const decision = (body.decision ?? 'verified').toString().trim().toLowerCase();
    const nowIso = new Date().toISOString();

    settlement.status = decision === 'rejected' ? 'discrepancy_flagged' : 'verified';
    settlement.verifiedByUserId = req.user.id;
    settlement.verifiedByName = req.user.name || req.user.username || req.user.email;
    settlement.verifiedAt = nowIso;
    settlement.supervisorNotes = (body.supervisorNotes ?? body.notes ?? '').toString().trim() || null;
    settlement.updatedAt = nowIso;

    appendBronzeEvent(
      dbStore,
      'van_sales_event',
      {
        action: 'eod_verified',
        settlementId: settlement.id,
        agentId: settlement.agentId,
        status: settlement.status,
        verifiedByUserId: req.user.id
      },
      req.user,
      { source: 'api/van-sales/eod-settlement/verify' }
    );

    req.auditEvent.category = 'van_sales';
    req.auditEvent.action = 'EOD Settlement Verified';
    req.auditEvent.details = `Verified EOD settlement ${settlement.id} -> ${settlement.status}`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.json({
      success: true,
      settlement
    });
  }
);

// ============================================================
// POST /api/van-sales/unload (SPR-38: EOD / Weekly Return-to-Depot Unload)
// Returns unsold closingPieces & quarantined rtvBadPieces back to branch depot, zeroing van stock
// ============================================================
router.post(
  '/unload',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const targetAgentId = req.user.role === 'agent'
      ? Number(req.user.agentId ?? req.user.id)
      : Number(body.agentId ?? body.agent_id ?? req.user.agentId ?? req.user.id);

    if (!Number.isFinite(targetAgentId) || targetAgentId <= 0) {
      return res.status(400).json({ success: false, error: 'Valid agentId is required.' });
    }

    if (req.user.role === 'supervisor') {
      const agentObj = (dbStore.agents || []).find(a => Number(a.id) === targetAgentId) ||
        (dbStore.users || []).find(u => Number(u.agent_id) === targetAgentId);
      const authBranch = (agentObj?.branch ?? '').toString().trim();
      if (!agentObj || !canSupervisorManageAgent(req.user, targetAgentId, authBranch)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agent is outside your supervised team or branch.'
        });
      }
    }

    const nowIso = new Date().toISOString();
    const agentKey = String(targetAgentId);
    const agentBucket = (dbStore.van_stock && dbStore.van_stock[agentKey]) ? dbStore.van_stock[agentKey] : {};

    let totalGoodReturnedPieces = 0;
    let totalBadReturnedPieces = 0;
    const unloadedSkus = [];

    for (const [skuCode, entry] of Object.entries(agentBucket)) {
      if (!entry || typeof entry !== 'object') continue;
      recomputeClosingPieces(entry);
      const goodPcs = Math.max(0, Math.round(Number(entry.closingPieces) || 0));
      const badPcs = Math.max(0, Math.round(Number(entry.rtvBadPieces) || 0));
      if (goodPcs > 0 || badPcs > 0) {
        totalGoodReturnedPieces += goodPcs;
        totalBadReturnedPieces += badPcs;
        unloadedSkus.push({ skuCode, goodReturnedPieces: goodPcs, badQuarantineReturnedPieces: badPcs });
      }
      entry.openingPieces = 0;
      entry.loadedPieces = 0;
      entry.soldPieces = 0;
      entry.rtvGoodPieces = 0;
      entry.rtvBadPieces = 0;
      entry.closingPieces = 0;
      entry.updatedAt = nowIso;
    }

    const unloadRecord = {
      id: `vun_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      agentId: targetAgentId,
      unloadedSkus,
      totalGoodReturnedPieces,
      totalBadReturnedPieces,
      notes: (body.notes ?? '').toString().trim() || 'Return-to-Depot EOD Unload',
      unloadedByUserId: req.user.id,
      unloadedByName: req.user.name || req.user.username || req.user.email,
      createdAt: nowIso
    };

    appendBronzeEvent(
      dbStore,
      'van_sales_event',
      {
        action: 'return_to_depot_unload',
        unloadId: unloadRecord.id,
        agentId: targetAgentId,
        totalGoodReturnedPieces,
        totalBadReturnedPieces,
        skuCount: unloadedSkus.length
      },
      req.user,
      { source: 'api/van-sales/unload' }
    );

    req.auditEvent.category = 'van_sales';
    req.auditEvent.action = 'Van Unload to Depot';
    req.auditEvent.details = `Agent #${targetAgentId} unloaded ${totalGoodReturnedPieces} good pcs + ${totalBadReturnedPieces} bad pcs to depot`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(200).json({
      success: true,
      unload: unloadRecord
    });
  }
);

export default router;
