import express from 'express';
import { requireAuth, isAdminRole } from '../middleware/auth.js';
import {
  dbStore,
  ensureSyncStoreFields,
  ensureFreshCloudSync,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';
import {
  filterRowsByTerritory,
  parseRawData,
  normalizeCondition,
  extractYtdInvoice,
  extractChillerAchievement,
  classifyEfficiencyBucket,
  isMissingGps,
  isUnspecifiedCondition,
  isUnknownEfficiency,
  getSupervisedAgentIdSet
} from '../services/chillerHelpers.js';
import { appendBronzeEvent, materializeLake } from '../services/dataLake.js';
import { evaluateApprovalEligibility, computeSlaMeta } from '../services/workflowHelpers.js';

const router = express.Router();

function round1(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

function formatCurrency(val) {
  const num = Number(val) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toFixed(0);
}

function detectIntent(question) {
  const q = question.toLowerCase();
  if (/(relocat|redeploy|move chiller|idle chiller|zero.?sales|underutiliz)/.test(q)) {
    return 'relocation_candidates';
  }
  if (/(approv|pending request|workflow|sla breach|requisition|procurement)/.test(q)) {
    return 'pending_approvals';
  }
  if (/(mainten|scrap|broken|repair|ticket|damage|fault|out of order)/.test(q)) {
    return 'maintenance_scrap';
  }
  if (/(complet|missing gps|data quality|unspecified|unknown eff|audit gap)/.test(q)) {
    return 'data_completeness';
  }
  if (/(rep|agent|productiv|gamif|leaderboard|strike rate|route adherence|coach)/.test(q)) {
    return 'rep_productivity';
  }
  if (/(branch|top branch|underperform|worst branch|best branch|region|territory)/.test(q)) {
    return 'branch_performance';
  }
  if (/(revenue|ytd|sales|achiev|invoice|order|turnover|target)/.test(q)) {
    return 'revenue_achievement';
  }
  return 'fleet_overview';
}

function getScopeLabel(user, branchFilter) {
  const base = isAdminRole(user)
    ? 'Enterprise Fleet (All Territories)'
    : user.role === 'supervisor'
      ? `Supervisor Territory (${user.branch || 'Team'})`
      : user.role === 'technician'
        ? `Technician Scope (${user.branch || 'All Branches'})`
        : `Agent Territory (${user.name || user.username})`;
  return branchFilter ? `${base} • Branch: ${branchFilter}` : base;
}

// POST /api/copilot/ask (requireAuth, territory-scoped)
router.post('/ask', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const rawQuestion = (req.body?.question ?? '').toString().trim();
  const rawBranch = (req.body?.branch ?? '').toString().trim();
  const branchFilter = rawBranch && rawBranch.toLowerCase() !== 'all' ? rawBranch : null;

  if (!rawQuestion) {
    return res.status(400).json({
      success: false,
      error: 'A non-empty question is required.'
    });
  }

  // Ensure Medallion Silver & Gold layers are materialized
  if (!dbStore.lake_silver?.lastMaterializedAt || !dbStore.lake_gold?.lastMaterializedAt) {
    materializeLake(dbStore, { backfillFromStore: true });
  }

  // 1. Strict RBAC territory scoping on operational chillers
  let scopedChillers = filterRowsByTerritory(dbStore.chillers || [], req.user, dbStore);
  if (branchFilter) {
    const bLower = branchFilter.toLowerCase();
    scopedChillers = scopedChillers.filter(
      c => (c.branch || '').toString().trim().toLowerCase() === bLower
    );
  }

  const scopedCodeSet = new Set(
    scopedChillers.map(c => (c.chiller_code || c.chillerCode || '').toString().trim().toUpperCase()).filter(Boolean)
  );
  const scopedBranchSet = new Set(
    scopedChillers.map(c => (c.branch || '').toString().trim().toLowerCase()).filter(Boolean)
  );

  // Scope Silver master_chillers to authorized chiller codes
  const scopedSilverChillers = (dbStore.lake_silver?.master_chillers || []).filter(mc => {
    const code = (mc.chillerCode || '').toString().trim().toUpperCase();
    return scopedCodeSet.has(code);
  });

  // Scope Tickets
  const scopedTickets = (dbStore.tickets || []).filter(tk => {
    if (isAdminRole(req.user)) {
      if (!branchFilter) return true;
      return (tk.branch || '').toString().trim().toLowerCase() === branchFilter.toLowerCase()
        || scopedCodeSet.has((tk.chiller_code || tk.chillerCode || '').toString().trim().toUpperCase());
    }
    const code = (tk.chiller_code || tk.chillerCode || '').toString().trim().toUpperCase();
    if (code && scopedCodeSet.has(code)) return true;
    if (req.user.role === 'technician' && Number(tk.assigned_to_user_id) === Number(req.user.id)) return true;
    return false;
  });

  // Scope Orders
  const scopedOrders = (dbStore.orders || []).filter(ord => {
    if (isAdminRole(req.user)) {
      if (!branchFilter) return true;
      return (ord.branch || '').toString().trim().toLowerCase() === branchFilter.toLowerCase();
    }
    const code = (ord.chillerCode || ord.chiller_code || '').toString().trim().toUpperCase();
    if (code && scopedCodeSet.has(code)) return true;
    if (req.user.role === 'agent' && Number(ord.agentId) === Number(req.user.agentId)) return true;
    if (req.user.role === 'supervisor') {
      const supSet = getSupervisedAgentIdSet(req.user);
      if (ord.agentId != null && supSet.has(Number(ord.agentId))) return true;
      if (req.user.branch && (ord.branch || '').toLowerCase() === req.user.branch.toLowerCase()) return true;
    }
    return false;
  });

  // Scope Approvals
  const scopedApprovals = (dbStore.approval_requests || []).filter(apr => {
    if (branchFilter && (apr.branch || '').toString().trim().toLowerCase() !== branchFilter.toLowerCase()) {
      return false;
    }
    if (isAdminRole(req.user)) return true;
    const isMine = Number(apr.requesterUserId) === Number(req.user.id);
    const elig = evaluateApprovalEligibility(dbStore, req.user, apr);
    return isMine || elig.eligible;
  });

  const intent = detectIntent(rawQuestion);
  const scopeLabel = getScopeLabel(req.user, branchFilter);

  let answer = '';
  let metrics = [];
  let chartData = [];
  let layer = 'gold';
  let recordsScanned = scopedChillers.length;
  let followUpPrompts = [];

  if (intent === 'branch_performance') {
    layer = 'gold';
    const branchAgg = new Map();
    for (const c of scopedChillers) {
      const b = (c.branch || 'Unassigned').toString().trim() || 'Unassigned';
      const rawData = parseRawData(c);
      const ytd = extractYtdInvoice(rawData);
      const ach = extractChillerAchievement(c, rawData);
      const cond = normalizeCondition(c.condition);
      if (!branchAgg.has(b)) {
        branchAgg.set(b, { branch: b, count: 0, ytd: 0, achSum: 0, achCount: 0, maint: 0 });
      }
      const rec = branchAgg.get(b);
      rec.count += 1;
      rec.ytd += ytd;
      if (ach !== null) {
        rec.achSum += ach;
        rec.achCount += 1;
      }
      if (cond !== 'Operational') rec.maint += 1;
    }

    const branches = Array.from(branchAgg.values()).map(b => ({
      ...b,
      avgAch: b.achCount > 0 ? round1(b.achSum / b.achCount) : 0
    }));

    const wantsWorst = /(underperform|worst|lowest|bottom|weak|lagging)/.test(rawQuestion.toLowerCase());
    branches.sort((a, b) => wantsWorst ? (a.avgAch - b.avgAch) : (b.avgAch - a.avgAch));
    recordsScanned = scopedChillers.length + (dbStore.lake_gold?.gold_branch_performance?.length || 0);

    if (branches.length === 0) {
      answer = `No branch records were found within your authorized scope (${scopeLabel}).`;
    } else {
      const lead = branches[0];
      const topList = branches.slice(0, 5);
      answer = wantsWorst
        ? `Underperforming branches in ${scopeLabel}: ${lead.branch} currently has the lowest average achievement at ${lead.avgAch}% across ${lead.count} chillers (${formatCurrency(lead.ytd)} EGP YTD, ${lead.maint} needing maintenance/scrap).`
        : `Top performing branches in ${scopeLabel}: ${lead.branch} leads at ${lead.avgAch}% average achievement across ${lead.count} chillers (${formatCurrency(lead.ytd)} EGP YTD).`;
      metrics = [
        { label: wantsWorst ? 'Lowest Branch' : 'Top Branch', value: lead.branch },
        { label: 'Avg Achievement', value: `${lead.avgAch}%` },
        { label: 'Branches Scanned', value: String(branches.length) },
        { label: 'Branch YTD', value: `${formatCurrency(lead.ytd)} EGP` }
      ];
      chartData = topList.map(b => ({ label: b.branch, value: b.avgAch }));
    }
    followUpPrompts = [
      'Show maintenance and scrap queue',
      'Which chillers are relocation candidates?',
      'What is our YTD revenue and achievement?'
    ];
  } else if (intent === 'maintenance_scrap') {
    layer = 'silver';
    let operational = 0;
    let maintenance = 0;
    let scrap = 0;
    for (const c of scopedChillers) {
      const cond = normalizeCondition(c.condition);
      if (cond === 'Scrap') scrap += 1;
      else if (cond === 'Requires Maintenance') maintenance += 1;
      else operational += 1;
    }
    const openTickets = scopedTickets.filter(t => t.status !== 'resolved');
    const total = Math.max(1, scopedChillers.length);
    recordsScanned = scopedChillers.length + scopedTickets.length;

    answer = `In ${scopeLabel}, ${maintenance} chiller(s) require maintenance and ${scrap} are marked Scrap out of ${scopedChillers.length} assets (${operational} operational). There are ${openTickets.length} open SLA service ticket(s).`;
    metrics = [
      { label: 'Needs Maintenance', value: String(maintenance) },
      { label: 'Scrap Queue', value: String(scrap) },
      { label: 'Open SLA Tickets', value: String(openTickets.length) },
      { label: 'Operational Rate', value: `${round1((operational / total) * 100)}%` }
    ];
    chartData = [
      { label: 'Operational %', value: round1((operational / total) * 100) },
      { label: 'Maintenance %', value: round1((maintenance / total) * 100) },
      { label: 'Scrap %', value: round1((scrap / total) * 100) }
    ];
    followUpPrompts = [
      'Which branches are underperforming?',
      'Show pending approvals and SLA status',
      'Check data completeness gaps'
    ];
  } else if (intent === 'revenue_achievement') {
    layer = 'gold';
    let totalYtd = 0;
    let achSum = 0;
    let achCount = 0;
    let performing = 0;
    let underperforming = 0;
    let critical = 0;

    for (const c of scopedChillers) {
      const rawData = parseRawData(c);
      totalYtd += extractYtdInvoice(rawData);
      const ach = extractChillerAchievement(c, rawData);
      if (ach !== null) {
        achSum += ach;
        achCount += 1;
      }
      const bucket = classifyEfficiencyBucket(c, rawData);
      if (bucket === 'performing') performing += 1;
      else if (bucket === 'underperforming') underperforming += 1;
      else if (bucket === 'critical') critical += 1;
    }

    const avgAch = achCount > 0 ? round1(achSum / achCount) : 0;
    const orderTotal = scopedOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0);
    const total = Math.max(1, scopedChillers.length);
    recordsScanned = scopedChillers.length + scopedOrders.length;

    answer = `Across ${scopedChillers.length} scoped chillers, total YTD invoiced revenue is ${formatCurrency(totalYtd)} EGP with ${avgAch}% average achievement (${performing} performing, ${underperforming} underperforming, ${critical} critical). Field orders total ${formatCurrency(orderTotal)} EGP across ${scopedOrders.length} order(s).`;
    metrics = [
      { label: 'Total YTD Revenue', value: `${formatCurrency(totalYtd)} EGP` },
      { label: 'Avg Achievement', value: `${avgAch}%` },
      { label: 'Field Orders', value: `${scopedOrders.length} (${formatCurrency(orderTotal)})` },
      { label: 'Performing Units', value: String(performing) }
    ];
    chartData = [
      { label: 'Performing %', value: round1((performing / total) * 100) },
      { label: 'Underperforming %', value: round1((underperforming / total) * 100) },
      { label: 'Critical %', value: round1((critical / total) * 100) }
    ];
    followUpPrompts = [
      'Show top performing branches',
      'Who are the top productive reps?',
      'Which chillers are relocation candidates?'
    ];
  } else if (intent === 'pending_approvals') {
    layer = 'operational';
    const pending = scopedApprovals.filter(a => a.status === 'pending');
    let breached = 0;
    let warning = 0;
    let onTrack = 0;
    for (const a of pending) {
      const sla = computeSlaMeta(a.slaDeadlineAt, a.slaHours || 24);
      if (sla.slaStatus === 'breached') breached += 1;
      else if (sla.slaStatus === 'warning') warning += 1;
      else onTrack += 1;
    }
    recordsScanned = scopedApprovals.length;

    answer = pending.length === 0
      ? `There are currently no pending approval requests in your queue (${scopeLabel}).`
      : `You have ${pending.length} pending approval request(s) in ${scopeLabel}: ${breached} SLA breached, ${warning} in warning window, and ${onTrack} on track.`;
    const denom = Math.max(1, pending.length);
    metrics = [
      { label: 'Pending Approvals', value: String(pending.length) },
      { label: 'SLA Breached', value: String(breached) },
      { label: 'SLA Warning', value: String(warning) },
      { label: 'Total Tracked', value: String(scopedApprovals.length) }
    ];
    chartData = [
      { label: 'On Track %', value: pending.length ? round1((onTrack / denom) * 100) : 100 },
      { label: 'Warning %', value: pending.length ? round1((warning / denom) * 100) : 0 },
      { label: 'Breached %', value: pending.length ? round1((breached / denom) * 100) : 0 }
    ];
    followUpPrompts = [
      'Show maintenance and scrap queue',
      'What is our YTD revenue and achievement?',
      'Show top performing branches'
    ];
  } else if (intent === 'rep_productivity') {
    layer = 'gold';
    let reps = [...(dbStore.lake_gold?.gold_rep_productivity || [])];
    if (req.user.role === 'agent') {
      reps = reps.filter(r => Number(r.agentId) === Number(req.user.agentId));
    } else if (req.user.role === 'supervisor') {
      const supSet = getSupervisedAgentIdSet(req.user);
      const uBranch = (req.user.branch || '').toLowerCase();
      reps = reps.filter(
        r => supSet.has(Number(r.agentId)) || (uBranch && (r.branch || '').toLowerCase() === uBranch)
      );
    } else if (req.user.role === 'technician') {
      reps = [];
    }
    if (branchFilter) {
      reps = reps.filter(r => (r.branch || '').toLowerCase() === branchFilter.toLowerCase());
    }

    reps.sort((a, b) => (Number(b.productivityScore) || 0) - (Number(a.productivityScore) || 0));
    recordsScanned = reps.length;

    if (reps.length === 0) {
      answer = `No field rep productivity records are available in your authorized scope (${scopeLabel}).`;
    } else {
      const top = reps[0];
      const avgScore = round1(reps.reduce((s, r) => s + (Number(r.productivityScore) || 0), 0) / reps.length);
      const avgAdherence = round1(reps.reduce((s, r) => s + (Number(r.routeAdherencePct) || 0), 0) / reps.length);
      answer = `Across ${reps.length} field rep(s) in ${scopeLabel}, average productivity score is ${avgScore}/100 with ${avgAdherence}% route adherence. Top performer is ${top.agentName} (${round1(top.productivityScore)} score, ${round1(top.strikeRatePct)}% strike rate).`;
      metrics = [
        { label: 'Top Rep', value: String(top.agentName || 'N/A') },
        { label: 'Avg Productivity', value: `${avgScore}/100` },
        { label: 'Route Adherence', value: `${avgAdherence}%` },
        { label: 'Reps Evaluated', value: String(reps.length) }
      ];
      chartData = reps.slice(0, 5).map(r => ({
        label: String(r.agentName || `Rep ${r.agentId}`),
        value: round1(r.productivityScore || 0)
      }));
    }
    followUpPrompts = [
      'Show top performing branches',
      'What is our YTD revenue and achievement?',
      'Check data completeness gaps'
    ];
  } else if (intent === 'data_completeness') {
    layer = 'silver';
    const total = scopedChillers.length;
    let missingGps = 0;
    let unspecCond = 0;
    let unknownEff = 0;
    for (const c of scopedChillers) {
      const rawData = parseRawData(c);
      if (isMissingGps(c)) missingGps += 1;
      if (isUnspecifiedCondition(c, rawData)) unspecCond += 1;
      if (isUnknownEfficiency(c, rawData)) unknownEff += 1;
    }
    const denom = Math.max(1, total);
    const gpsPct = round1(((total - missingGps) / denom) * 100);
    const condPct = round1(((total - unspecCond) / denom) * 100);
    const effPct = round1(((total - unknownEff) / denom) * 100);
    const overallPct = round1((gpsPct + condPct + effPct) / 3);
    recordsScanned = scopedChillers.length + scopedSilverChillers.length;

    answer = `Data completeness in ${scopeLabel} is ${overallPct}% across ${total} chiller(s): ${missingGps} missing GPS coordinates, ${unspecCond} unspecified condition, and ${unknownEff} unknown efficiency.`;
    metrics = [
      { label: 'Overall Score', value: `${overallPct}%` },
      { label: 'Missing GPS', value: String(missingGps) },
      { label: 'Unspecified Cond.', value: String(unspecCond) },
      { label: 'Unknown Efficiency', value: String(unknownEff) }
    ];
    chartData = [
      { label: 'GPS Coverage', value: gpsPct },
      { label: 'Condition Tagged', value: condPct },
      { label: 'Efficiency Scored', value: effPct }
    ];
    followUpPrompts = [
      'Show maintenance and scrap queue',
      'Which chillers are relocation candidates?',
      'Show top performing branches'
    ];
  } else if (intent === 'relocation_candidates') {
    layer = 'silver';
    const candidates = [];
    for (const c of scopedChillers) {
      const rawData = parseRawData(c);
      const ytd = extractYtdInvoice(rawData);
      const bucket = classifyEfficiencyBucket(c, rawData);
      const cond = normalizeCondition(c.condition);
      if (cond === 'Operational' && (bucket === 'critical' || ytd === 0)) {
        candidates.push({
          code: c.chiller_code || c.chillerCode || 'Unknown',
          customer: c.customer_name || c.customerName || 'Outlet',
          branch: c.branch || 'Unassigned',
          ytd
        });
      }
    }
    const byBranch = new Map();
    for (const item of candidates) {
      byBranch.set(item.branch, (byBranch.get(item.branch) || 0) + 1);
    }
    const total = Math.max(1, scopedChillers.length);
    recordsScanned = scopedChillers.length;

    answer = candidates.length === 0
      ? `No operational zero-sales or critical relocation candidates were detected in ${scopeLabel}.`
      : `Identified ${candidates.length} operational chiller(s) as relocation candidates (critical efficiency or zero YTD sales) in ${scopeLabel}, representing ${round1((candidates.length / total) * 100)}% of scoped fleet. Example: ${candidates.slice(0, 3).map(x => `${x.code} (${x.branch})`).join(', ')}.`;
    metrics = [
      { label: 'Relocation Candidates', value: String(candidates.length) },
      { label: 'Fleet Share', value: `${round1((candidates.length / total) * 100)}%` },
      { label: 'Branches Impacted', value: String(byBranch.size) },
      { label: 'Scoped Fleet', value: String(scopedChillers.length) }
    ];
    const maxCount = Math.max(1, ...Array.from(byBranch.values()));
    chartData = Array.from(byBranch.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([branchName, count]) => ({
        label: `${branchName} (${count})`,
        value: round1((count / maxCount) * 100)
      }));
    followUpPrompts = [
      'Show underperforming branches',
      'Show maintenance and scrap queue',
      'What is our YTD revenue and achievement?'
    ];
  } else {
    // fleet_overview
    layer = 'gold';
    let totalYtd = 0;
    let maint = 0;
    let scrap = 0;
    for (const c of scopedChillers) {
      totalYtd += extractYtdInvoice(parseRawData(c));
      const cond = normalizeCondition(c.condition);
      if (cond === 'Scrap') scrap += 1;
      else if (cond === 'Requires Maintenance') maint += 1;
    }
    const pendingApprovals = scopedApprovals.filter(a => a.status === 'pending').length;
    const openTickets = scopedTickets.filter(t => t.status !== 'resolved').length;
    const opCount = Math.max(0, scopedChillers.length - maint - scrap);
    const denom = Math.max(1, scopedChillers.length);
    recordsScanned = scopedChillers.length + scopedTickets.length + scopedApprovals.length;

    answer = `Fleet summary for ${scopeLabel}: ${scopedChillers.length} chillers (${opCount} operational, ${maint} maintenance, ${scrap} scrap) across ${scopedBranchSet.size} branch(es), generating ${formatCurrency(totalYtd)} EGP YTD. Open SLA tickets: ${openTickets}; pending approvals: ${pendingApprovals}.`;
    metrics = [
      { label: 'Scoped Chillers', value: String(scopedChillers.length) },
      { label: 'YTD Revenue', value: `${formatCurrency(totalYtd)} EGP` },
      { label: 'Open Tickets', value: String(openTickets) },
      { label: 'Pending Approvals', value: String(pendingApprovals) }
    ];
    chartData = [
      { label: 'Operational %', value: round1((opCount / denom) * 100) },
      { label: 'Maintenance %', value: round1((maint / denom) * 100) },
      { label: 'Scrap %', value: round1((scrap / denom) * 100) }
    ];
    followUpPrompts = [
      'Show top performing branches',
      'Show maintenance and scrap queue',
      'Who are the top productive reps?'
    ];
  }

  // Append immutable Bronze event
  appendBronzeEvent(
    dbStore,
    'copilot_query',
    {
      question: rawQuestion,
      branch: branchFilter,
      intent,
      layer,
      recordsScanned,
      scope: scopeLabel,
      role: req.user.role
    },
    req.user,
    { source: 'api/copilot' }
  );

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'copilot';
  req.auditEvent.action = 'COPILOT_ASK';
  req.auditEvent.details = `Copilot intent=${intent} (${recordsScanned} records)`;

  return res.json({
    success: true,
    question: rawQuestion,
    intent,
    answer,
    metrics,
    chartData,
    lineage: {
      layer,
      recordsScanned,
      scope: scopeLabel
    },
    followUpPrompts
  });
});

export default router;
