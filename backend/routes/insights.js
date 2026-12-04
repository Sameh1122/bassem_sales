import express from 'express';
import crypto from 'crypto';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import {
  dbStore,
  ensureFreshCloudSync,
  ensureSyncStoreFields,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';
import {
  parseRawData,
  filterRowsByTerritory,
  canUserAccessChiller,
  parseNumericValue,
  extractChillerAchievement,
  normalizeCondition,
  extractYtdInvoice,
  getChillerVisitInfo
} from '../services/chillerHelpers.js';
import { appendBronzeEvent } from '../services/dataLake.js';

const router = express.Router();

const MONTH_ORDER = [
  { pattern: /^jan\b/i, index: 0 },
  { pattern: /^feb\b/i, index: 1 },
  { pattern: /^mar\b/i, index: 2 },
  { pattern: /^apr\b/i, index: 3 },
  { pattern: /^may\b/i, index: 4 },
  { pattern: /^jun(e)?\b/i, index: 5 },
  { pattern: /^jul(y)?\b/i, index: 6 },
  { pattern: /^aug\b/i, index: 7 },
  { pattern: /^sep\b/i, index: 8 },
  { pattern: /^oct\b/i, index: 9 },
  { pattern: /^nov\b/i, index: 10 },
  { pattern: /^dec\b/i, index: 11 }
];

function extractMonthlyInvoices(rawData) {
  if (!rawData || typeof rawData !== 'object') return [];
  const entries = [];
  for (const [key, val] of Object.entries(rawData)) {
    if (!/invoice/i.test(key)) continue;
    const monthMatch = MONTH_ORDER.find(m => m.pattern.test(key.trim()));
    if (!monthMatch) continue;
    const num = parseNumericValue(val);
    if (num !== null) {
      entries.push({ monthLabel: key.trim(), monthIndex: monthMatch.index, value: num });
    }
  }
  entries.sort((a, b) => a.monthIndex - b.monthIndex);
  return entries;
}

function isNegativeValue(val) {
  if (val === false) return true;
  const s = String(val ?? '').trim().toLowerCase();
  return s === 'no' || s === 'false' || s === '0' || s === 'fail' || s === 'failed' ||
    s === 'missing' || s === 'damaged' || s === 'poor' || s === 'bad' || s === 'none' || s === 'off';
}

function isAffirmativeValue(val) {
  if (val === true) return true;
  const s = String(val ?? '').trim().toLowerCase();
  return s === 'yes' || s === 'true' || s === '1' || s === 'present' || s === 'found' || s === 'high';
}

export function scoreAuditPayload(answers = {}, attachments = [], chillerCode = '') {
  let purityScore = 100;
  let oosRisk = 'low';
  let posmCompliant = true;
  const recommendations = [];

  const safeAnswers = (answers && typeof answers === 'object' && !Array.isArray(answers)) ? answers : {};
  let purityFlagged = false;
  let oosFlagged = false;
  let posmFlagged = false;

  for (const [rawKey, rawVal] of Object.entries(safeAnswers)) {
    const k = String(rawKey).toLowerCase();
    const vStr = String(rawVal ?? '').toLowerCase();

    // 1. Competitor / Purity checks
    if (!purityFlagged) {
      if (k.includes('competitor') && (isAffirmativeValue(rawVal) || vStr.includes('pepsi') || vStr.includes('cola') || vStr.includes('other'))) {
        purityScore -= 35;
        purityFlagged = true;
        recommendations.push('Remove competitor products and restore brand purity facing');
      } else if ((k.includes('purity') || k.includes('clean') || k.includes('merchandising')) && isNegativeValue(rawVal)) {
        purityScore -= 30;
        purityFlagged = true;
        recommendations.push('Clean chiller interior and correct product planogram purity');
      } else if (k.includes('purity') && parseNumericValue(rawVal) !== null && parseNumericValue(rawVal) < 80) {
        purityScore -= 25;
        purityFlagged = true;
        recommendations.push('Improve brand purity above 80% threshold');
      } else if (vStr.includes('competitor') || vStr.includes('contaminated') || vStr.includes('dirty')) {
        purityScore -= 25;
        purityFlagged = true;
        recommendations.push('Address reported contamination or competitor presence');
      }
    }

    // 2. OOS (Out-of-Stock) checks
    if (k.includes('oos') || k.includes('out of stock') || k.includes('stock') || k.includes('fill') || k.includes('availab')) {
      const numericFill = parseNumericValue(rawVal);
      if (
        (k.includes('oos') && isAffirmativeValue(rawVal)) ||
        vStr.includes('out of stock') ||
        vStr.includes('empty') ||
        vStr === 'high' ||
        (numericFill !== null && numericFill < 40)
      ) {
        if (oosRisk !== 'high') {
          oosRisk = 'high';
          purityScore -= 30;
          if (!oosFlagged) {
            recommendations.push('Trigger urgent replenishment order to resolve Out-of-Stock risk');
            oosFlagged = true;
          }
        }
      } else if (
        vStr.includes('low') ||
        vStr.includes('medium') ||
        vStr.includes('partial') ||
        (numericFill !== null && numericFill < 75)
      ) {
        if (oosRisk === 'low') {
          oosRisk = 'medium';
          purityScore -= 15;
          if (!oosFlagged) {
            recommendations.push('Schedule top-up delivery on next route cycle');
            oosFlagged = true;
          }
        }
      }
    } else if (vStr.includes('out of stock') || vStr.includes('oos')) {
      if (oosRisk !== 'high') {
        oosRisk = 'high';
        purityScore -= 25;
        if (!oosFlagged) {
          recommendations.push('Trigger urgent replenishment order to resolve Out-of-Stock risk');
          oosFlagged = true;
        }
      }
    }

    // 3. POSM compliance checks
    if (!posmFlagged && (k.includes('posm') || k.includes('branding') || k.includes('signage') || k.includes('sticker') || k.includes('header'))) {
      if (isNegativeValue(rawVal) || vStr.includes('missing') || vStr.includes('damaged')) {
        posmCompliant = false;
        purityScore -= 15;
        posmFlagged = true;
        recommendations.push('Replace or install missing POSM branding & signage');
      }
    }
  }

  const safeAttachments = Array.isArray(attachments) ? attachments : [];
  if (safeAttachments.length === 0) {
    purityScore -= 5;
    recommendations.push('Capture geo-stamped chiller photo for visual verification');
  }

  purityScore = Math.max(0, Math.min(100, Math.round(purityScore)));
  if (recommendations.length === 0) {
    recommendations.push('Chiller meets retail execution standards; maintain current visit cadence');
  }

  return {
    chillerCode: chillerCode || null,
    purityScore,
    oosRisk,
    posmCompliant,
    recommendations
  };
}

router.get('/insights/anomalies', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();

  const { branch, batchId } = req.query;
  let rows = [...(dbStore.chillers || [])];

  if (batchId && batchId !== 'All' && batchId !== 'all') {
    const bId = parseInt(batchId, 10);
    if (!Number.isNaN(bId)) {
      const historicalRows = (dbStore.history || []).filter(h => (h.batch_id || h.batchId) === bId);
      rows = historicalRows.length > 0 ? historicalRows : rows.filter(r => (r.batch_id || r.batchId) === bId);
    }
  }

  rows = filterRowsByTerritory(rows, req.user, dbStore);

  const branchParam = (branch || '').toString().trim();
  if (branchParam && branchParam.toLowerCase() !== 'all') {
    const targetBranch = branchParam.toLowerCase();
    rows = rows.filter(r => ((r.branch || '').toString().trim() || 'Unassigned').toLowerCase() === targetBranch);
  }

  // Compute branch-level target monthly revenue from performing operational chillers
  const branchAvgMap = new Map();
  let globalSum = 0;
  let globalCount = 0;

  for (const r of rows) {
    if (normalizeCondition(r.condition) !== 'Operational') continue;
    const rawData = parseRawData(r);
    const ytd = extractYtdInvoice(rawData);
    const avgMonth = parseNumericValue(rawData['Average / Month']) ?? (ytd > 0 ? ytd / 12 : 0);
    if (avgMonth > 0) {
      const bName = (r.branch || '').toString().trim() || 'Unassigned';
      const entry = branchAvgMap.get(bName) || { sum: 0, count: 0 };
      entry.sum += avgMonth;
      entry.count += 1;
      branchAvgMap.set(bName, entry);
      globalSum += avgMonth;
      globalCount += 1;
    }
  }

  const globalTargetMonthly = globalCount > 0 ? (globalSum / globalCount) : 1500;

  const allRelocationCandidates = [];
  const allRevenueDrops = [];
  const scopedCodeSet = new Set();
  const scopedNameSet = new Set();

  for (const r of rows) {
    const code = r.chiller_code || r.chillerCode || '';
    const custName = r.customer_name || r.customerName || '';
    const bName = (r.branch || '').toString().trim() || 'Unassigned';
    if (code) scopedCodeSet.add(String(code).toLowerCase());
    if (custName) scopedNameSet.add(custName.toLowerCase());

    const rawData = parseRawData(r);
    const condition = normalizeCondition(r.condition);
    const ach = extractChillerAchievement(r, rawData);
    const ytd = extractYtdInvoice(rawData);
    const avgMonth = parseNumericValue(rawData['Average / Month']) ?? (ytd > 0 ? ytd / 12 : 0);

    // 1. Relocation Candidates: Operational chillers with < 50% efficiency or low YTD
    if (condition === 'Operational') {
      const isLowEff = ach !== null && ach < 50;
      const isLowYtd = ach === null && ytd < 1000 && avgMonth < 100;
      if (isLowEff || isLowYtd) {
        const bStats = branchAvgMap.get(bName);
        const branchTarget = bStats && bStats.count > 0 ? (bStats.sum / bStats.count) : globalTargetMonthly;
        const uplift = Math.max(250, Math.round((branchTarget - avgMonth) * 100) / 100);
        allRelocationCandidates.push({
          id: r.id,
          chillerCode: code,
          customerName: custName,
          customerAddress: r.customer_address || r.customerAddress || '',
          branch: bName,
          condition,
          efficiency: r.efficiency || '',
          achievement: ach,
          ytdInvoice: Math.round(ytd * 100) / 100,
          estimatedMonthlyUplift: uplift,
          reason: isLowEff
            ? `Low efficiency (${ach}% achievement)`
            : 'Low YTD invoice volume',
          latitude: r.latitude,
          longitude: r.longitude
        });
      }
    }

    // 2. Revenue Drops: >= 25% MoM invoice decline
    const monthly = extractMonthlyInvoices(rawData);
    if (monthly.length >= 2) {
      const prev = monthly[monthly.length - 2];
      const curr = monthly[monthly.length - 1];
      if (prev.value > 0) {
        const dropPct = ((prev.value - curr.value) / prev.value) * 100;
        if (dropPct >= 25) {
          allRevenueDrops.push({
            id: r.id,
            chillerCode: code,
            customerName: custName,
            branch: bName,
            condition,
            efficiency: r.efficiency || '',
            prevMonth: prev.monthLabel,
            currMonth: curr.monthLabel,
            prevInvoice: Math.round(prev.value * 100) / 100,
            currInvoice: Math.round(curr.value * 100) / 100,
            dropPct: Math.round(dropPct * 10) / 10,
            latitude: r.latitude,
            longitude: r.longitude
          });
        }
      }
    }
  }

  allRelocationCandidates.sort((a, b) => b.estimatedMonthlyUplift - a.estimatedMonthlyUplift);
  allRevenueDrops.sort((a, b) => b.dropPct - a.dropPct);

  const relocationCandidates = allRelocationCandidates.slice(0, 20);
  const revenueDrops = allRevenueDrops.slice(0, 20);

  // 3. Purity / OOS / POSM flags from scoped form_responses
  const purityOosFlags = [];
  const seenChillerCodes = new Set();
  const responses = [...(dbStore.form_responses || [])].sort(
    (a, b) => new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0)
  );

  for (const resp of responses) {
    const rCode = (resp.chiller_code || '').toLowerCase();
    const rName = (resp.customer_name || '').toLowerCase();
    const inScope = (rCode && scopedCodeSet.has(rCode)) || (rName && scopedNameSet.has(rName));
    if (!inScope) {
      const matchedChiller = (dbStore.chillers || []).find(c =>
        (resp.chiller_code && (c.chiller_code || c.chillerCode) === resp.chiller_code) ||
        (resp.customer_name && (c.customer_name || c.customerName || '').toLowerCase() === rName)
      );
      if (!matchedChiller || !canUserAccessChiller(matchedChiller, req.user, dbStore)) {
        continue;
      }
    }

    const dedupeKey = rCode || rName || String(resp.id);
    if (seenChillerCodes.has(dedupeKey)) continue;

    const scored = scoreAuditPayload(resp.answers, resp.attachments, resp.chiller_code);
    if (scored.purityScore < 80 || scored.oosRisk !== 'low' || !scored.posmCompliant) {
      seenChillerCodes.add(dedupeKey);
      purityOosFlags.push({
        responseId: resp.id,
        chillerCode: resp.chiller_code || '',
        customerName: resp.customer_name || '',
        purityScore: scored.purityScore,
        oosRisk: scored.oosRisk,
        posmCompliant: scored.posmCompliant,
        recommendations: scored.recommendations,
        submittedAt: resp.submitted_at || null
      });
    }
  }

  purityOosFlags.sort((a, b) => a.purityScore - b.purityScore);
  const topPurityFlags = purityOosFlags.slice(0, 20);

  const estimatedMonthlyUplift = Math.round(
    relocationCandidates.reduce((sum, item) => sum + (item.estimatedMonthlyUplift || 0), 0) * 100
  ) / 100;

  res.json({
    success: true,
    summary: {
      relocationCandidatesCount: allRelocationCandidates.length,
      revenueDropCount: allRevenueDrops.length,
      purityOosCount: purityOosFlags.length,
      estimatedMonthlyUplift
    },
    relocationCandidates,
    revenueDrops,
    purityOosFlags: topPurityFlags
  });
});

router.post('/insights/analyze-audit', requireAuth, (req, res) => {
  const { answers = {}, attachments = [], chillerCode = '' } = req.body || {};
  const result = scoreAuditPayload(answers, attachments, chillerCode);
  res.json({
    success: true,
    ...result
  });
});

// ============================================================================
// Sprint 25 (v5.6): Predictive Churn & Retention Playbooks
// ============================================================================

const ALLOWED_PLAYBOOK_TYPES = new Set(['retention_visit', 'promo_offer', 'service_rescue']);

function classifyChurnTier(score) {
  if (score >= 70) return 'critical';
  if (score >= 45) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}

router.get('/insights/churn-risk', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const { branch, limit } = req.query;
  const maxItems = Math.max(1, Math.min(100, parseInt(limit, 10) || 25));

  let rows = filterRowsByTerritory([...(dbStore.chillers || [])], req.user, dbStore);
  const branchParam = (branch || '').toString().trim();
  if (branchParam && branchParam.toLowerCase() !== 'all') {
    const targetBranch = branchParam.toLowerCase();
    rows = rows.filter(r => ((r.branch || '').toString().trim() || 'Unassigned').toLowerCase() === targetBranch);
  }

  const openTicketCodes = new Set(
    (dbStore.tickets || [])
      .filter(t => t.status === 'open' || t.status === 'in_progress')
      .map(t => (t.chiller_code || '').toString().trim().toLowerCase())
      .filter(Boolean)
  );

  const activePlaybookByCode = new Map();
  for (const pb of (dbStore.retention_playbooks || [])) {
    const codeKey = (pb.chillerCode || '').toString().trim().toLowerCase();
    if (!codeKey) continue;
    const existing = activePlaybookByCode.get(codeKey);
    if (!existing || new Date(pb.createdAt || 0) > new Date(existing.createdAt || 0)) {
      activePlaybookByCode.set(codeKey, pb);
    }
  }

  const nowMs = Date.now();
  const THIRTY_DAYS_MS = 30 * 24 * 3600 * 1000;
  const scoredOutlets = [];
  let criticalCount = 0;
  let highCount = 0;
  let mediumCount = 0;
  let lowCount = 0;
  let totalScore = 0;

  for (const r of rows) {
    const code = (r.chiller_code || r.chillerCode || '').toString().trim();
    const custName = (r.customer_name || r.customerName || '').toString().trim();
    const bName = (r.branch || '').toString().trim() || 'Unassigned';
    const rawData = parseRawData(r);
    const condition = normalizeCondition(r.condition);
    const ach = extractChillerAchievement(r, rawData);
    const ytd = extractYtdInvoice(rawData);
    const visitInfo = getChillerVisitInfo(code, custName, dbStore);

    let score = 0;
    const drivers = [];

    // Driver 1: revenue_drop
    const monthly = extractMonthlyInvoices(rawData);
    let dropPct = null;
    if (monthly.length >= 2) {
      const prev = monthly[monthly.length - 2];
      const curr = monthly[monthly.length - 1];
      if (prev.value > 0) {
        const pct = ((prev.value - curr.value) / prev.value) * 100;
        if (pct >= 20) {
          dropPct = Math.round(pct * 10) / 10;
          const weight = dropPct >= 35 ? 35 : 25;
          score += weight;
          drivers.push({
            code: 'revenue_drop',
            label: 'Revenue Drop',
            weight,
            detail: `${dropPct}% MoM decline (${prev.monthLabel} → ${curr.monthLabel})`
          });
        }
      }
    }

    // Driver 2: overdue_visit
    if (visitInfo.visitStatus === 'not_visited') {
      score += 25;
      drivers.push({
        code: 'overdue_visit',
        label: 'Overdue Visit',
        weight: 25,
        detail: 'No recorded field audit visit'
      });
    } else if (visitInfo.latestResponseDate) {
      const ageMs = nowMs - new Date(visitInfo.latestResponseDate).getTime();
      if (Number.isFinite(ageMs) && ageMs > THIRTY_DAYS_MS) {
        const days = Math.floor(ageMs / (24 * 3600 * 1000));
        score += 20;
        drivers.push({
          code: 'overdue_visit',
          label: 'Overdue Visit',
          weight: 20,
          detail: `Last visited ${days} days ago`
        });
      }
    }

    // Driver 3: maintenance_issue
    const hasOpenTicket = Boolean(code && openTicketCodes.has(code.toLowerCase()));
    if (condition === 'Scrap') {
      score += 35;
      drivers.push({
        code: 'maintenance_issue',
        label: 'Maintenance Issue',
        weight: 35,
        detail: 'Chiller marked as Scrap'
      });
    } else if (condition === 'Requires Maintenance' || hasOpenTicket) {
      const weight = condition === 'Requires Maintenance' && hasOpenTicket ? 30 : 25;
      score += weight;
      drivers.push({
        code: 'maintenance_issue',
        label: 'Maintenance Issue',
        weight,
        detail: condition === 'Requires Maintenance'
          ? 'Unit requires maintenance'
          : 'Open SLA maintenance ticket'
      });
    }

    // Driver 4: low_efficiency
    if (ach !== null && ach < 50) {
      score += 25;
      drivers.push({
        code: 'low_efficiency',
        label: 'Low Efficiency',
        weight: 25,
        detail: `${ach}% monthly achievement (< 50%)`
      });
    } else if (ach !== null && ach < 70) {
      score += 15;
      drivers.push({
        code: 'low_efficiency',
        label: 'Low Efficiency',
        weight: 15,
        detail: `${ach}% monthly achievement (< 70%)`
      });
    } else if (ach === null && ytd < 1000) {
      score += 15;
      drivers.push({
        code: 'low_efficiency',
        label: 'Low Efficiency',
        weight: 15,
        detail: `Low YTD invoice volume (${Math.round(ytd)})`
      });
    }

    score = Math.max(0, Math.min(100, Math.round(score)));
    const riskTier = classifyChurnTier(score);
    if (riskTier === 'critical') criticalCount += 1;
    else if (riskTier === 'high') highCount += 1;
    else if (riskTier === 'medium') mediumCount += 1;
    else lowCount += 1;
    totalScore += score;

    const driverCodes = new Set(drivers.map(d => d.code));
    let recommendedPlaybook = 'retention_visit';
    if (driverCodes.has('maintenance_issue')) {
      recommendedPlaybook = 'service_rescue';
    } else if (driverCodes.has('revenue_drop') || driverCodes.has('low_efficiency')) {
      recommendedPlaybook = 'promo_offer';
    }

    const activePlaybook = code ? activePlaybookByCode.get(code.toLowerCase()) || null : null;

    scoredOutlets.push({
      id: r.id,
      chillerCode: code,
      customerName: custName,
      branch: bName,
      condition,
      achievement: ach,
      ytdInvoice: Math.round(ytd * 100) / 100,
      churnRiskScore: score,
      riskTier,
      drivers,
      driverCodes: Array.from(driverCodes),
      recommendedPlaybook,
      activePlaybook: activePlaybook
        ? {
            id: activePlaybook.id,
            playbookType: activePlaybook.playbookType,
            status: activePlaybook.status,
            assignedAgentId: activePlaybook.assignedAgentId,
            assignedAgentName: activePlaybook.assignedAgentName,
            createdAt: activePlaybook.createdAt
          }
        : null
    });
  }

  scoredOutlets.sort((a, b) => b.churnRiskScore - a.churnRiskScore);

  const scopedCodeSet = new Set(scoredOutlets.map(o => o.chillerCode.toLowerCase()).filter(Boolean));
  const scopedPlaybooks = (dbStore.retention_playbooks || [])
    .filter(pb => !pb.chillerCode || scopedCodeSet.has(String(pb.chillerCode).toLowerCase()))
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .slice(0, 30);

  const avgChurnRisk = scoredOutlets.length > 0
    ? Math.round((totalScore / scoredOutlets.length) * 10) / 10
    : 0;

  res.json({
    success: true,
    summary: {
      totalEvaluated: scoredOutlets.length,
      criticalCount,
      highCount,
      mediumCount,
      lowCount,
      avgChurnRisk,
      activePlaybooksCount: scopedPlaybooks.length
    },
    outlets: scoredOutlets.slice(0, maxItems),
    playbooks: scopedPlaybooks
  });
});

router.post(
  '/insights/retention-playbooks',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const chillerCode = (body.chillerCode ?? '').toString().trim();
    const customerNameInput = (body.customerName ?? '').toString().trim();
    const playbookType = (body.playbookType ?? '').toString().trim().toLowerCase();
    const notes = (body.notes ?? '').toString().trim();
    const assignedAgentId = body.assignedAgentId !== undefined && body.assignedAgentId !== null && body.assignedAgentId !== ''
      ? Number(body.assignedAgentId)
      : null;

    if (!chillerCode && !customerNameInput) {
      return res.status(400).json({
        success: false,
        error: 'chillerCode or customerName is required.'
      });
    }
    if (!ALLOWED_PLAYBOOK_TYPES.has(playbookType)) {
      return res.status(400).json({
        success: false,
        error: 'playbookType must be one of: retention_visit, promo_offer, service_rescue.'
      });
    }

    const matchedChiller = chillerCode
      ? (dbStore.chillers || []).find(
          c => (c.chiller_code || c.chillerCode || '').toString().trim().toLowerCase() === chillerCode.toLowerCase()
        )
      : null;

    if (matchedChiller && !canUserAccessChiller(matchedChiller, req.user, dbStore)) {
      return res.status(403).json({
        success: false,
        error: 'Access forbidden. Chiller is outside your territory scope.'
      });
    }

    const matchedAgent = assignedAgentId !== null && Number.isFinite(assignedAgentId)
      ? (dbStore.agents || []).find(a => Number(a.id) === assignedAgentId)
      : null;

    const nowIso = new Date().toISOString();
    const playbook = {
      id: `rpb_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      chillerCode: chillerCode || (matchedChiller?.chiller_code || matchedChiller?.chillerCode || ''),
      customerName: customerNameInput || (matchedChiller?.customer_name || matchedChiller?.customerName || ''),
      branch: (body.branch ?? matchedChiller?.branch ?? req.user.branch ?? '').toString().trim(),
      playbookType,
      assignedAgentId: matchedAgent ? matchedAgent.id : (Number.isFinite(assignedAgentId) ? assignedAgentId : null),
      assignedAgentName: matchedAgent ? matchedAgent.name : null,
      churnRiskScore: Number.isFinite(Number(body.churnRiskScore)) ? Number(body.churnRiskScore) : null,
      status: 'assigned',
      notes,
      dueDate: body.dueDate || new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
      assignedBy: req.user.email || req.user.username || 'system',
      assignedByRole: req.user.role,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    dbStore.retention_playbooks.push(playbook);

    appendBronzeEvent(
      dbStore,
      'retention_event',
      {
        action: 'playbook_assigned',
        playbookId: playbook.id,
        chillerCode: playbook.chillerCode,
        customerName: playbook.customerName,
        branch: playbook.branch,
        playbookType: playbook.playbookType,
        assignedAgentId: playbook.assignedAgentId,
        churnRiskScore: playbook.churnRiskScore
      },
      req.user,
      { source: 'api/insights/retention-playbooks' }
    );

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    res.status(201).json({
      success: true,
      playbook
    });
  }
);

export default router;
