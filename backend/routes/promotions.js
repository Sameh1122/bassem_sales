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
import { parseNumericValue } from '../services/chillerHelpers.js';
import { appendBronzeEvent } from '../services/dataLake.js';

const router = express.Router();

const VALID_SCHEME_TYPES = new Set(['discount', 'rebate', 'bundle', 'buy_x_get_y', 'posm_bonus']);

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function resolvePromoStatus(promo, nowMs = Date.now()) {
  if (promo.isActive === false) return 'inactive';
  const startMs = promo.startDate ? Date.parse(promo.startDate) : null;
  const endMs = promo.endDate ? Date.parse(promo.endDate) : null;
  if (Number.isFinite(startMs) && nowMs < startMs) return 'scheduled';
  if (Number.isFinite(endMs) && nowMs > endMs + 86399999) return 'expired';
  return 'active';
}

function enrichPromo(promo, nowMs = Date.now()) {
  return {
    ...promo,
    status: resolvePromoStatus(promo, nowMs)
  };
}

function filterPromosForUser(promos, user) {
  if (isAdminRole(user)) return promos;
  const userBranch = (user.branch || '').toString().trim().toLowerCase();
  if (!userBranch) return promos;
  return promos.filter(p => {
    const pb = (p.branch || 'ALL').toString().trim().toLowerCase();
    return !pb || pb === 'all' || pb === '*' || pb === userBranch;
  });
}

// GET /api/promotions (requireAuth)
router.get('/', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const nowMs = Date.now();
  let promos = filterPromosForUser((dbStore.promotions || []).map(p => enrichPromo(p, nowMs)), req.user);

  const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
  const statusFilter = (req.query.status ?? '').toString().trim().toLowerCase();
  const activeOnly = String(req.query.activeOnly ?? req.query.active_only ?? '').toLowerCase() === 'true';

  if (branchFilter && branchFilter !== 'all') {
    promos = promos.filter(p => {
      const pb = (p.branch || 'ALL').toLowerCase();
      return pb === 'all' || pb === '*' || pb === branchFilter;
    });
  }
  if (activeOnly) {
    promos = promos.filter(p => p.status === 'active');
  } else if (statusFilter && statusFilter !== 'all') {
    promos = promos.filter(p => p.status === statusFilter);
  }

  promos.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

  const activeCount = promos.filter(p => p.status === 'active').length;
  const scheduledCount = promos.filter(p => p.status === 'scheduled').length;
  const expiredCount = promos.filter(p => p.status === 'expired').length;
  const totalBudget = round2(promos.reduce((s, p) => s + (Number(p.budget) || 0), 0));

  return res.json({
    success: true,
    total: promos.length,
    summary: {
      activeCount,
      scheduledCount,
      expiredCount,
      totalBudget
    },
    promotions: promos
  });
});

// POST /api/promotions
router.post(
  '/',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const name = (body.name ?? body.title ?? '').toString().trim();
    const rawType = (body.schemeType ?? body.scheme_type ?? body.type ?? 'discount').toString().trim().toLowerCase();
    const schemeType = VALID_SCHEME_TYPES.has(rawType) ? rawType : 'discount';
    const discountPctNum = parseNumericValue(body.discountPct ?? body.discount_pct ?? 0);
    const minQtyNum = parseNumericValue(body.minQty ?? body.min_qty ?? 1);
    const budgetNum = parseNumericValue(body.budget ?? 0);
    const targetOutletsNum = parseNumericValue(body.targetOutlets ?? body.target_outlets ?? 10);
    const startDate = (body.startDate ?? body.start_date ?? new Date().toISOString().slice(0, 10)).toString().trim();
    const endDate = (body.endDate ?? body.end_date ?? '').toString().trim() || null;
    const branch = (body.branch ?? (isAdminRole(req.user) ? 'ALL' : (req.user.branch || 'ALL'))).toString().trim() || 'ALL';
    const posmRequired = Boolean(body.posmRequired ?? body.posm_required ?? false);
    const notes = (body.notes ?? '').toString().trim() || null;
    const buyQtyNum = parseNumericValue(body.buyQty ?? body.buy_qty);
    const freeQtyNum = parseNumericValue(body.freeQty ?? body.free_qty ?? body.focQty ?? body.foc_qty);
    const focSkuCode = (body.focSkuCode ?? body.foc_sku_code ?? '').toString().trim() || null;
    const focUom = (body.focUom ?? body.foc_uom ?? '').toString().trim().toLowerCase() || null;
    const baselineRevenueNum = parseNumericValue(body.baselineRevenue ?? body.baseline_revenue);
    const skuCodes = Array.isArray(body.skuCodes ?? body.sku_codes)
      ? (body.skuCodes ?? body.sku_codes).map(s => String(s).trim()).filter(Boolean)
      : (body.skuCode ? [String(body.skuCode).trim()] : []);

    if (!name) {
      return res.status(400).json({
        success: false,
        error: 'name is required.'
      });
    }
    if (discountPctNum === null || !Number.isFinite(discountPctNum) || discountPctNum < 0 || discountPctNum > 100) {
      return res.status(400).json({
        success: false,
        error: 'discountPct must be between 0 and 100.'
      });
    }
    if (minQtyNum === null || !Number.isFinite(minQtyNum) || minQtyNum < 1) {
      return res.status(400).json({
        success: false,
        error: 'minQty must be >= 1.'
      });
    }
    if (endDate && Number.isFinite(Date.parse(startDate)) && Number.isFinite(Date.parse(endDate))) {
      if (Date.parse(endDate) < Date.parse(startDate)) {
        return res.status(400).json({
          success: false,
          error: 'endDate must be on or after startDate.'
        });
      }
    }

    const nowIso = new Date().toISOString();
    const code = (body.code ?? '').toString().trim() || `PRM-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const record = {
      id: `prm_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      code,
      name,
      schemeType,
      discountPct: round2(discountPctNum),
      minQty: Math.round(minQtyNum),
      ...(buyQtyNum !== null && buyQtyNum >= 1 ? { buyQty: Math.round(buyQtyNum) } : {}),
      ...(freeQtyNum !== null && freeQtyNum >= 1 ? { freeQty: Math.round(freeQtyNum) } : {}),
      ...(focSkuCode ? { focSkuCode } : {}),
      ...(focUom ? { focUom } : {}),
      ...(baselineRevenueNum !== null && baselineRevenueNum > 0 ? { baselineRevenue: round2(baselineRevenueNum) } : {}),
      ...(skuCodes.length > 0 ? { skuCodes } : {}),
      startDate,
      endDate,
      branch,
      posmRequired,
      budget: round2(Math.max(0, budgetNum ?? 0)),
      targetOutlets: Math.max(1, Math.round(targetOutletsNum ?? 10)),
      isActive: body.isActive === undefined ? true : Boolean(body.isActive),
      notes,
      createdByUserId: req.user.id,
      createdByName: req.user.name || req.user.username || req.user.email,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    dbStore.promotions.push(record);
    const promotion = enrichPromo(record);

    appendBronzeEvent(
      dbStore,
      'promotion_event',
      {
        promotionId: promotion.id,
        code: promotion.code,
        name: promotion.name,
        schemeType: promotion.schemeType,
        discountPct: promotion.discountPct,
        minQty: promotion.minQty,
        branch: promotion.branch,
        posmRequired: promotion.posmRequired,
        budget: promotion.budget
      },
      req.user,
      { source: 'api/promotions' }
    );

    req.auditEvent.category = 'promotions';
    req.auditEvent.action = 'Trade Promotion Created';
    req.auditEvent.details = `Created promo ${promotion.code} (${promotion.name}, ${promotion.discountPct}% off, minQty=${promotion.minQty})`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      promotion
    });
  }
);

// GET /api/promotions/roi (requireAuth — Sprint 36: Strict appliedPromoIds Attribution, Zero Fabricated Numbers)
router.get('/roi', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const nowMs = Date.now();
  const promos = filterPromosForUser((dbStore.promotions || []).map(p => enrichPromo(p, nowMs)), req.user);
  const orders = dbStore.orders || [];

  const breakdown = promos.map(promo => {
    const promoId = promo.id;
    const promoBranch = (promo.branch || 'ALL').toString().trim().toLowerCase();
    const startMs = promo.startDate ? Date.parse(promo.startDate) : null;
    const endMs = promo.endDate ? Date.parse(promo.endDate) + 86399999 : null;

    // Strict attribution: ONLY orders whose appliedPromoIds explicitly include promo.id
    const matchingOrders = orders.filter(o =>
      Array.isArray(o?.appliedPromoIds) && promoId && o.appliedPromoIds.includes(promoId)
    );

    const uniqueOutlets = new Set(
      matchingOrders.map(o => (o.chillerCode || o.customerName || o.id || '').toString().toLowerCase())
    );

    let grossPromoRevenue = 0;
    let actualSpend = 0;
    let discountCost = 0;
    let focCost = 0;
    let attributedNetRevenue = 0;
    let attributedCogs = 0;

    for (const o of matchingOrders) {
      const oGross = Number.isFinite(Number(o.grossAmount))
        ? Number(o.grossAmount)
        : (Number(o.totalAmount ?? o.grandTotal) || 0);
      const oNet = Number.isFinite(Number(o.netSalesValue ?? o.netBeforeTax))
        ? Number(o.netSalesValue ?? o.netBeforeTax)
        : oGross;
      const oCogs = Number(o.totalCogs) || 0;

      let oPromoSpend = 0;
      let oDiscount = 0;
      let oFoc = 0;
      const appliedEntry = Array.isArray(o.appliedPromos)
        ? o.appliedPromos.find(ap => ap && (ap.promoId === promoId || ap.id === promoId))
        : null;
      if (appliedEntry && (Number.isFinite(Number(appliedEntry.discountAmount)) || Number.isFinite(Number(appliedEntry.focValue)))) {
        oDiscount = Number(appliedEntry.discountAmount) || 0;
        oFoc = Number(appliedEntry.focValue) || 0;
      } else {
        oDiscount = Number(o.onInvoiceDiscount ?? o.promoDiscount) || 0;
        oFoc = Number(o.focValue) || 0;
      }
      oPromoSpend = oDiscount + oFoc;

      grossPromoRevenue += oGross;
      discountCost += oDiscount;
      focCost += oFoc;
      actualSpend += oPromoSpend;
      attributedNetRevenue += oNet;
      attributedCogs += oCogs;
    }

    grossPromoRevenue = round2(grossPromoRevenue);
    actualSpend = round2(actualSpend);
    discountCost = round2(discountCost);
    focCost = round2(focCost);
    const focValueTotal = focCost;
    attributedNetRevenue = round2(attributedNetRevenue);
    attributedCogs = round2(attributedCogs);
    const attributedGrossMargin = round2(attributedNetRevenue - attributedCogs);

    // Pre-promo baseline comparison (SPR-40: supports configured baselineRevenue or historical pre-promo orders; never fabricated)
    let baselineRevenue = null;
    let incrementalLiftPct = null;
    const configuredBaseline = parseNumericValue(promo.baselineRevenue);
    if (configuredBaseline !== null && configuredBaseline > 0) {
      baselineRevenue = round2(configuredBaseline);
      incrementalLiftPct = round2(((attributedNetRevenue - baselineRevenue) / baselineRevenue) * 100);
    } else if (Number.isFinite(startMs)) {
      const windowMs = Number.isFinite(endMs) && endMs >= startMs
        ? (endMs - startMs + 1)
        : 30 * 86400000;
      const baselineStartMs = startMs - windowMs;
      let baselineOrders = orders.filter(o => {
        if (!o) return false;
        if (promoBranch && promoBranch !== 'all' && promoBranch !== '*') {
          if ((o.branch || '').toString().trim().toLowerCase() !== promoBranch) return false;
        }
        const oMs = Date.parse(o.createdAt || 0);
        return Number.isFinite(oMs) && oMs >= baselineStartMs && oMs < startMs;
      });
      if (baselineOrders.length === 0) {
        // Fallback to any earlier pre-promo orders in the same branch (non-promo)
        baselineOrders = orders.filter(o => {
          if (!o) return false;
          if (Array.isArray(o.appliedPromoIds) && o.appliedPromoIds.includes(promoId)) return false;
          if (promoBranch && promoBranch !== 'all' && promoBranch !== '*') {
            if ((o.branch || '').toString().trim().toLowerCase() !== promoBranch) return false;
          }
          const oMs = Date.parse(o.createdAt || 0);
          return Number.isFinite(oMs) && oMs < startMs;
        });
      }
      if (baselineOrders.length > 0) {
        baselineRevenue = round2(
          baselineOrders.reduce((s, o) => s + (Number(o.netSalesValue ?? o.netBeforeTax ?? o.totalAmount) || 0), 0)
        );
        if (baselineRevenue > 0) {
          incrementalLiftPct = round2(((attributedNetRevenue - baselineRevenue) / baselineRevenue) * 100);
        }
      }
    }

    const budget = round2(Number(promo.budget) || 0);
    const budgetUtilizationPct = budget > 0 ? round2((actualSpend / budget) * 100) : null;
    const targetOutlets = Math.max(1, Number(promo.targetOutlets) || 10);
    const uptakePct = Math.min(100, Math.round((uniqueOutlets.size / targetOutlets) * 1000) / 10);
    const roiPct = actualSpend > 0
      ? round2(((attributedGrossMargin - actualSpend) / actualSpend) * 100)
      : null;

    return {
      promotionId: promo.id,
      code: promo.code,
      name: promo.name,
      schemeType: promo.schemeType,
      branch: promo.branch,
      status: promo.status,
      budget,
      discountPct: promo.discountPct,
      minQty: promo.minQty,
      posmRequired: promo.posmRequired,
      eligibleOrdersCount: matchingOrders.length,
      participatingOutlets: uniqueOutlets.size,
      targetOutlets,
      uptakePct,
      grossPromoRevenue,
      actualSpend,
      estimatedDiscountCost: actualSpend,
      attributedNetRevenue,
      netIncrementalRevenue: attributedNetRevenue,
      attributedCogs,
      attributedGrossMargin,
      discountCost,
      focCost,
      focValue: focValueTotal,
      marginImpact: round2(attributedGrossMargin - actualSpend),
      baselineRevenue,
      incrementalLiftPct,
      budgetUtilizationPct,
      roiPct
    };
  });

  const totalEligibleOrders = breakdown.reduce((s, b) => s + b.eligibleOrdersCount, 0);
  const totalGrossRevenue = round2(breakdown.reduce((s, b) => s + b.grossPromoRevenue, 0));
  const totalActualSpend = round2(breakdown.reduce((s, b) => s + b.actualSpend, 0));
  const totalNetRevenue = round2(breakdown.reduce((s, b) => s + b.attributedNetRevenue, 0));
  const totalGrossMargin = round2(breakdown.reduce((s, b) => s + b.attributedGrossMargin, 0));
  const blendedRoiPct = totalActualSpend > 0
    ? round2(((totalGrossMargin - totalActualSpend) / totalActualSpend) * 100)
    : null;
  const avgUptakePct = breakdown.length > 0
    ? Math.round((breakdown.reduce((s, b) => s + b.uptakePct, 0) / breakdown.length) * 10) / 10
    : 0;

  return res.json({
    success: true,
    summary: {
      totalPromotions: breakdown.length,
      activePromotions: breakdown.filter(b => b.status === 'active').length,
      totalEligibleOrders,
      totalGrossRevenue,
      totalActualSpend,
      totalDiscountCost: totalActualSpend,
      totalNetRevenue,
      totalGrossMargin,
      blendedRoiPct,
      avgUptakePct
    },
    breakdown,
    promotions: breakdown
  });
});

export default router;
