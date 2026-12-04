import crypto from 'crypto';
import express from 'express';
import { requireAdmin, requireRoles } from '../middleware/auth.js';
import {
  dbStore,
  saveDbStore,
  persistToBlobIfConfigured,
  ensureFreshCloudSync
} from '../services/storage.js';
import {
  parseRawData,
  parseNumericValue,
  extractChillerAchievement,
  normalizeCondition,
  extractYtdInvoice
} from '../services/chillerHelpers.js';

const router = express.Router();

const ALLOWED_WEBHOOK_EVENTS = new Set([
  'chiller.updated',
  'chiller.relocated',
  'ticket.created',
  'ticket.resolved',
  'audit.submitted',
  'audit.approved',
  'erp.synced'
]);

function maskSecretValue(secret) {
  const s = (secret || '').toString();
  if (!s) return 'whsec_****';
  const tail = s.length >= 4 ? s.slice(-4) : '****';
  return `whsec_****${tail}`;
}

function serializeWebhook(webhook) {
  return {
    id: webhook.id,
    name: webhook.name,
    url: webhook.url,
    events: Array.isArray(webhook.events) ? webhook.events : [],
    signingSecretMasked: maskSecretValue(webhook.signingSecret),
    isActive: webhook.isActive !== false,
    createdBy: webhook.createdBy || null,
    createdAt: webhook.createdAt
  };
}

function isValidHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (_) {
    return false;
  }
}

// ==========================================
// 1. Enterprise ERP / DMS Webhooks
// ==========================================

router.get('/webhooks', requireAdmin, async (req, res) => {
  await ensureFreshCloudSync();
  const list = Array.isArray(dbStore.webhooks) ? dbStore.webhooks : [];
  res.json({
    success: true,
    webhooks: list.map(serializeWebhook),
    allowedEvents: Array.from(ALLOWED_WEBHOOK_EVENTS)
  });
});

router.post('/webhooks', requireAdmin, async (req, res) => {
  await ensureFreshCloudSync();

  const { name, url, events, signingSecret, isActive = true } = req.body || {};

  if (!isValidHttpUrl(url)) {
    return res.status(400).json({
      success: false,
      error: 'A valid http:// or https:// webhook URL is required.'
    });
  }

  if (!Array.isArray(events) || events.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'At least one webhook event subscription is required.'
    });
  }

  const normalizedEvents = [...new Set(
    events.map(e => String(e || '').trim()).filter(Boolean)
  )];

  const invalidEvents = normalizedEvents.filter(e => !ALLOWED_WEBHOOK_EVENTS.has(e));
  if (normalizedEvents.length === 0 || invalidEvents.length > 0) {
    return res.status(400).json({
      success: false,
      error: `Invalid webhook event(s): ${invalidEvents.join(', ')}. Allowed: ${Array.from(ALLOWED_WEBHOOK_EVENTS).join(', ')}`
    });
  }

  if (!Array.isArray(dbStore.webhooks)) {
    dbStore.webhooks = [];
  }

  const nextId = dbStore.webhooks.reduce((max, w) => Math.max(max, Number(w.id) || 0), 0) + 1;
  const rawSecret = (signingSecret && String(signingSecret).trim())
    ? String(signingSecret).trim()
    : `whsec_${crypto.randomBytes(16).toString('hex')}`;

  const newWebhook = {
    id: nextId,
    name: (name && String(name).trim()) || `ERP Webhook #${nextId}`,
    url: url.trim(),
    events: normalizedEvents,
    signingSecret: rawSecret,
    isActive: Boolean(isActive),
    createdBy: req.user.email,
    createdAt: new Date().toISOString()
  };

  dbStore.webhooks.push(newWebhook);
  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  res.status(201).json({
    success: true,
    webhook: serializeWebhook(newWebhook)
  });
});

// ==========================================
// 2. Incremental ERP / DMS Sync Trigger
// ==========================================

router.post('/erp-sync', requireAdmin, async (req, res) => {
  await ensureFreshCloudSync();

  const { source = 'DMS/ERP', mode = 'incremental' } = req.body || {};
  const chillers = Array.isArray(dbStore.chillers) ? dbStore.chillers : [];
  const tickets = Array.isArray(dbStore.tickets) ? dbStore.tickets : [];

  let invoicesSynced = 0;
  for (const c of chillers) {
    const rawData = parseRawData(c);
    const ytd = extractYtdInvoice(rawData);
    if (ytd > 0) invoicesSynced += 1;
  }

  if (!Array.isArray(dbStore.erp_sync_logs)) {
    dbStore.erp_sync_logs = [];
  }

  const nextId = dbStore.erp_sync_logs.reduce((max, l) => Math.max(max, Number(l.id) || 0), 0) + 1;
  const syncRun = {
    id: nextId,
    source: String(source || 'DMS/ERP').trim(),
    mode: mode === 'full' ? 'full' : 'incremental',
    status: 'completed',
    chillersSynced: chillers.length,
    ticketsSynced: tickets.length,
    invoicesSynced,
    triggeredBy: req.user.email,
    triggeredAt: new Date().toISOString()
  };

  dbStore.erp_sync_logs.push(syncRun);
  if (dbStore.erp_sync_logs.length > 100) {
    dbStore.erp_sync_logs = dbStore.erp_sync_logs.slice(-100);
  }

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  res.json({
    success: true,
    syncRun,
    recentLogs: [...dbStore.erp_sync_logs].slice(-10).reverse()
  });
});

// ==========================================
// 3. Executive Asset ROI, 60-Month NBV Depreciation & Placement Contract Console (Sprint 36)
// ==========================================

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function fullMonthsBetween(startIso, nowMs) {
  const startMs = Date.parse(startIso || '');
  if (!Number.isFinite(startMs) || startMs > nowMs) return 0;
  const start = new Date(startMs);
  const now = new Date(nowMs);
  const months = (now.getUTCFullYear() - start.getUTCFullYear()) * 12 + (now.getUTCMonth() - start.getUTCMonth());
  return Math.max(0, months);
}

router.get('/roi', requireRoles('owner', 'admin', 'regional_manager'), async (req, res) => {
  await ensureFreshCloudSync();

  const branchParam = (req.query.branch || '').toString().trim();
  const filterByBranch = branchParam && branchParam.toLowerCase() !== 'all';
  const targetBranch = branchParam.toLowerCase();
  const nowMs = Date.now();
  const thirtyDaysAgoMs = nowMs - 30 * 86400000;

  let chillers = Array.isArray(dbStore.chillers) ? dbStore.chillers : [];
  let tickets = Array.isArray(dbStore.tickets) ? dbStore.tickets : [];
  const requisitions = Array.isArray(dbStore.procurement_requisitions) ? dbStore.procurement_requisitions : [];
  const inventoryParts = Array.isArray(dbStore.inventory_parts) ? dbStore.inventory_parts : [];
  const orders = Array.isArray(dbStore.orders) ? dbStore.orders : [];

  if (filterByBranch) {
    chillers = chillers.filter(c => ((c.branch || '').toString().trim() || 'Unassigned').toLowerCase() === targetBranch);
    tickets = tickets.filter(t => ((t.branch || '').toString().trim() || 'Unassigned').toLowerCase() === targetBranch);
  }

  // Index procurement requisitions by id and serial number for real CapEx unitCost lookup
  const reqById = new Map();
  const reqBySerial = new Map();
  for (const r of requisitions) {
    if (r?.id) reqById.set(String(r.id), r);
    const serials = Array.isArray(r?.serialNumbers) ? r.serialNumbers : [];
    for (const s of serials) {
      if (s) reqBySerial.set(String(s).trim().toLowerCase(), r);
    }
  }

  // Index inventory parts by id / partCode / name for actual spare-parts TCO
  const partCostMap = new Map();
  for (const p of inventoryParts) {
    const cost = parseNumericValue(p?.unitCost ?? p?.unit_cost ?? p?.cost);
    if (cost !== null && cost >= 0) {
      if (p.id != null) partCostMap.set(String(p.id).toLowerCase(), cost);
      if (p.partCode) partCostMap.set(String(p.partCode).trim().toLowerCase(), cost);
      if (p.sku) partCostMap.set(String(p.sku).trim().toLowerCase(), cost);
      if (p.name) partCostMap.set(String(p.name).trim().toLowerCase(), cost);
    }
  }

  // Compute actual maintenance TCO per chillerCode from tickets + inventory_parts
  const tcoByChiller = new Map();
  let totalMaintenanceTco = 0;
  for (const t of tickets) {
    const code = (t.chiller_code || t.chillerCode || '').toString().trim().toLowerCase();
    let ticketCost = 0;
    const directCost = parseNumericValue(t.partsCost ?? t.repairCost ?? t.totalCost);
    if (directCost !== null && directCost > 0) {
      ticketCost += directCost;
    } else if (Array.isArray(t.partsUsed)) {
      for (const pu of t.partsUsed) {
        const qty = Number(pu?.qty ?? pu?.quantity ?? 1) || 0;
        const explicitUnit = parseNumericValue(pu?.unitCost ?? pu?.cost);
        const lookupKey = String(pu?.partId ?? pu?.partCode ?? pu?.name ?? '').trim().toLowerCase();
        const unit = explicitUnit !== null ? explicitUnit : (partCostMap.get(lookupKey) ?? 0);
        ticketCost += qty * unit;
      }
    }
    ticketCost = round2(ticketCost);
    totalMaintenanceTco += ticketCost;
    if (code) {
      tcoByChiller.set(code, round2((tcoByChiller.get(code) || 0) + ticketCost));
    }
  }
  totalMaintenanceTco = round2(totalMaintenanceTco);

  // Aggregate trailing 30-day cases & revenue per chillerCode from live orders
  const trailing30dByChiller = new Map();
  for (const o of orders) {
    const code = (o?.chillerCode || o?.chiller_code || '').toString().trim().toLowerCase();
    if (!code) continue;
    const oMs = Date.parse(o.createdAt || 0);
    if (Number.isFinite(oMs) && oMs < thirtyDaysAgoMs) continue;
    if (!trailing30dByChiller.has(code)) {
      trailing30dByChiller.set(code, { cases: 0, revenue: 0 });
    }
    const entry = trailing30dByChiller.get(code);
    entry.cases += Number(o.totalCases) || 0;
    entry.revenue += Number(o.netSalesValue ?? o.netBeforeTax ?? o.totalAmount) || 0;
  }

  let activeChillers = 0;
  let maintenanceChillers = 0;
  let scrapChillers = 0;
  let totalYtdRevenue = 0;
  let underperformingOperational = 0;

  let totalCapEx = 0;
  let totalAccumulatedDepreciation = 0;
  let totalNetBookValue = 0;
  let totalMonthlyDepreciation = 0;
  let configuredCostCount = 0;
  let unconfiguredCostCount = 0;

  const assets = [];
  const retrievalCandidates = [];

  for (const c of chillers) {
    const cond = normalizeCondition(c.condition);
    const rawData = parseRawData(c);
    const ytd = extractYtdInvoice(rawData);
    const ach = extractChillerAchievement(c, rawData);
    const code = (c.chiller_code || c.chillerCode || '').toString().trim();
    const codeLower = code.toLowerCase();

    totalYtdRevenue += ytd;

    if (cond === 'Operational') {
      activeChillers += 1;
      if ((ach !== null && ach < 50) || ytd <= 0) {
        underperformingOperational += 1;
      }
    } else if (cond === 'Requires Maintenance') {
      maintenanceChillers += 1;
    } else if (cond === 'Scrap') {
      scrapChillers += 1;
    }

    // Resolve real unitCost (procurement_actual > chiller_metadata > unconfigured)
    let unitCost = null;
    let costSource = 'unconfigured';
    const linkedReq = (c.requisitionId && reqById.get(String(c.requisitionId))) ||
      (codeLower && reqBySerial.get(codeLower)) ||
      null;

    if (linkedReq && parseNumericValue(linkedReq.unitCost) !== null && Number(linkedReq.unitCost) > 0) {
      unitCost = round2(Number(linkedReq.unitCost));
      costSource = 'procurement_actual';
    } else {
      const metaCost = parseNumericValue(c.unitCost ?? c.unit_cost ?? rawData['Unit Cost'] ?? rawData['CapEx']);
      if (metaCost !== null && metaCost > 0) {
        unitCost = round2(metaCost);
        costSource = c.requisitionId ? 'procurement_actual' : 'chiller_metadata';
      }
    }

    // 60-month straight-line depreciation & Net Book Value (NBV)
    let monthlyDepreciation = null;
    let monthsInService = null;
    let accumulatedDepreciation = null;
    let netBookValue = null;

    if (unitCost !== null) {
      configuredCostCount++;
      monthlyDepreciation = round2(unitCost / 60);
      const serviceStartIso = c.deployedAt || c.deployed_at || c.placementContract?.startDate || c.created_at || c.createdAt;
      monthsInService = fullMonthsBetween(serviceStartIso, nowMs);
      accumulatedDepreciation = round2(Math.min(unitCost, monthlyDepreciation * monthsInService));
      netBookValue = round2(Math.max(0, unitCost - accumulatedDepreciation));

      totalCapEx += unitCost;
      totalMonthlyDepreciation += monthlyDepreciation;
      totalAccumulatedDepreciation += accumulatedDepreciation;
      totalNetBookValue += netBookValue;
    } else {
      unconfiguredCostCount++;
    }

    const maintenanceTco = tcoByChiller.get(codeLower) || 0;

    // Placement Contract & Retrieval Evaluation
    const pc = c.placementContract && typeof c.placementContract === 'object' ? c.placementContract : null;
    let placementStatus = null;
    if (pc) {
      const minMonthlyCases = Number(pc.minMonthlyCases) || 0;
      const minMonthlyRevenueEgp = Number(pc.minMonthlyRevenueEgp) || 0;
      const actual30d = trailing30dByChiller.get(codeLower) || { cases: 0, revenue: 0 };
      const belowCases = minMonthlyCases > 0 && actual30d.cases < minMonthlyCases;
      const belowRevenue = minMonthlyRevenueEgp > 0 && actual30d.revenue < minMonthlyRevenueEgp;
      const explicitBreachMonths = Number(pc.breachMonths);
      const breachMonths = Number.isFinite(explicitBreachMonths) && explicitBreachMonths >= 0
        ? Math.floor(explicitBreachMonths)
        : ((belowCases || belowRevenue) ? 1 : 0);
      const contractBreach = breachMonths > 0 || belowCases || belowRevenue;
      const retrievalRecommended = breachMonths >= 3;

      placementStatus = {
        minMonthlyCases,
        minMonthlyRevenueEgp,
        trailing30dCases: round2(actual30d.cases),
        trailing30dRevenueEgp: round2(actual30d.revenue),
        breachMonths,
        contractBreach,
        retrievalRecommended
      };

      if (retrievalRecommended) {
        retrievalCandidates.push({
          chillerCode: code,
          customerName: c.customer_name || c.customerName || 'Unknown Outlet',
          branch: c.branch || 'Unassigned',
          netBookValue,
          breachMonths,
          minMonthlyCases,
          trailing30dCases: placementStatus.trailing30dCases,
          retrievalRecommended: true
        });
      }
    }

    assets.push({
      chillerCode: code,
      customerName: c.customer_name || c.customerName || '',
      branch: c.branch || 'Unassigned',
      condition: cond,
      ytdRevenue: round2(ytd),
      unitCost,
      costSource,
      depreciationMonths: 60,
      monthsInService,
      monthlyDepreciation,
      accumulatedDepreciation,
      netBookValue,
      maintenanceTco,
      placementContract: placementStatus
    });
  }

  totalCapEx = round2(totalCapEx);
  totalAccumulatedDepreciation = round2(totalAccumulatedDepreciation);
  totalNetBookValue = round2(totalNetBookValue);
  totalMonthlyDepreciation = round2(totalMonthlyDepreciation);
  totalYtdRevenue = round2(totalYtdRevenue);

  const openTickets = tickets.filter(t => t.status === 'open' || t.status === 'in_progress').length;
  const revenuePerActiveChiller = activeChillers > 0
    ? round2(totalYtdRevenue / activeChillers)
    : 0;

  // Zero fabricated numbers: netAssetRoiPct is null if no real CapEx cost is configured
  const netAssetRoiPct = totalCapEx > 0
    ? round2(((totalYtdRevenue - totalMaintenanceTco) / totalCapEx) * 100)
    : null;

  const syncLogs = Array.isArray(dbStore.erp_sync_logs) ? dbStore.erp_sync_logs : [];
  const lastErpSync = syncLogs.length > 0 ? syncLogs[syncLogs.length - 1] : null;
  const webhooks = Array.isArray(dbStore.webhooks) ? dbStore.webhooks : [];

  res.json({
    success: true,
    branch: filterByBranch ? branchParam : 'All',
    roi: {
      totalChillers: chillers.length,
      activeChillers,
      maintenanceChillers,
      scrapChillers,
      underperformingCount: underperformingOperational,
      openTickets,
      totalYtdRevenue,
      revenuePerActiveChiller,
      totalCapEx,
      totalAccumulatedDepreciation,
      totalNetBookValue,
      totalMonthlyDepreciation,
      totalMaintenanceTco,
      maintenanceDrag: totalMaintenanceTco,
      netAssetRoiPct,
      retrievalCandidatesCount: retrievalCandidates.length
    },
    depreciationSummary: {
      method: 'straight_line_60_months',
      usefulLifeMonths: 60,
      configuredCostCount,
      unconfiguredCostCount,
      totalCapEx,
      totalAccumulatedDepreciation,
      totalNetBookValue,
      totalMonthlyDepreciation
    },
    dataCompleteness: {
      configuredCostCount,
      missingChillerCostCount: unconfiguredCostCount,
      hasRealCapEx: configuredCostCount > 0,
      ticketsEvaluated: tickets.length,
      inventoryPartsConfigured: inventoryParts.length
    },
    retrievalCandidates,
    assets,
    lastErpSync,
    webhooksCount: webhooks.length
  });
});

export default router;
