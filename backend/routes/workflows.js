import express from 'express';
import crypto from 'crypto';
import { requireAuth, requireAdmin, isAdminRole } from '../middleware/auth.js';
import {
  dbStore,
  ensureSyncStoreFields,
  ensureFreshCloudSync,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';
import { appendBronzeEvent } from '../services/dataLake.js';
import {
  computeSlaMeta,
  evaluateApprovalEligibility,
  syncRequisitionFromApproval
} from '../services/workflowHelpers.js';

const router = express.Router();

export const SUPPORTED_WORKFLOW_REQUEST_TYPES = new Set([
  'procurement',
  'credit_hold_release',
  'price_override',
  'chiller_retrieval',
  'outlet_onboarding'
]);

export const DEFAULT_WORKFLOW_TEMPLATES = {
  procurement: {
    requestType: 'procurement',
    label: 'Chiller Asset Procurement',
    defaultApproverRoles: ['regional_manager'],
    highValueThreshold: 5000,
    highValueApproverRoles: ['regional_manager', 'owner'],
    slaHours: 24,
    tokenTtlHours: null
  },
  credit_hold_release: {
    requestType: 'credit_hold_release',
    label: 'Credit Hold Release (Single-Order Bypass)',
    defaultApproverRoles: ['supervisor'],
    highValueThreshold: 10000,
    highValueApproverRoles: ['supervisor', 'regional_manager'],
    slaHours: 4,
    tokenTtlHours: 24
  },
  price_override: {
    requestType: 'price_override',
    label: 'Controlled Price Override',
    defaultApproverRoles: ['supervisor'],
    highValueThreshold: 10000,
    highValueApproverRoles: ['supervisor', 'regional_manager'],
    slaHours: 4,
    tokenTtlHours: 24
  },
  chiller_retrieval: {
    requestType: 'chiller_retrieval',
    label: 'Underperforming Chiller Retrieval',
    defaultApproverRoles: ['supervisor', 'regional_manager'],
    highValueThreshold: null,
    highValueApproverRoles: ['supervisor', 'regional_manager'],
    slaHours: 24,
    tokenTtlHours: null
  },
  outlet_onboarding: {
    requestType: 'outlet_onboarding',
    label: 'New Outlet Onboarding & Credit Setup',
    defaultApproverRoles: ['supervisor', 'regional_manager'],
    highValueThreshold: null,
    highValueApproverRoles: ['supervisor', 'regional_manager'],
    slaHours: 24,
    tokenTtlHours: null
  }
};

function resolveWorkflowRuleForRequest(store, { requestType, branch, requesterRole, amount }) {
  const customRules = (store.workflow_rules || []).filter(r => {
    if (!r || r.isActive === false) return false;
    if (r.requestType !== requestType) return false;
    if (r.branch && r.branch !== '*' && branch && r.branch.toLowerCase() !== branch.toLowerCase()) return false;
    if (r.requesterRole && r.requesterRole !== '*' && requesterRole && r.requesterRole !== requesterRole) return false;
    const minA = Number(r.minAmount) || 0;
    const maxA = r.maxAmount === null || r.maxAmount === undefined ? Infinity : Number(r.maxAmount);
    if (amount < minA || amount > maxA) return false;
    return true;
  });

  if (customRules.length > 0) {
    const matched = customRules[0];
    return {
      ruleId: matched.id,
      approverRoles: matched.approverRoles,
      mode: matched.mode || 'serial',
      slaHours: Number(matched.slaHours) || 24,
      escalationRole: matched.escalationRole || 'owner'
    };
  }

  const tpl = DEFAULT_WORKFLOW_TEMPLATES[requestType] || DEFAULT_WORKFLOW_TEMPLATES.procurement;
  const isHighValue = tpl.highValueThreshold !== null && amount > tpl.highValueThreshold;
  return {
    ruleId: `default_${requestType}`,
    approverRoles: isHighValue ? [...tpl.highValueApproverRoles] : [...tpl.defaultApproverRoles],
    mode: 'serial',
    slaHours: tpl.slaHours || 24,
    escalationRole: 'owner',
    tokenTtlHours: tpl.tokenTtlHours
  };
}

// GET /api/workflows/rules (requireAdmin)
router.get('/rules', requireAdmin, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const { requestType, branch, activeOnly } = req.query || {};
  let rules = [...dbStore.workflow_rules];

  if (requestType) {
    rules = rules.filter(r => r.requestType === String(requestType));
  }
  if (branch) {
    rules = rules.filter(r => r.branch === String(branch) || r.branch === '*');
  }
  if (String(activeOnly) === 'true') {
    rules = rules.filter(r => r.isActive !== false);
  }

  return res.json({
    success: true,
    total: rules.length,
    rules,
    defaultTemplates: Object.values(DEFAULT_WORKFLOW_TEMPLATES)
  });
});

// POST /api/workflows/rules (requireAdmin)
router.post('/rules', requireAdmin, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const name = (body.name ?? '').toString().trim();
  const requestType = (body.requestType ?? '').toString().trim();
  const approverRoles = Array.isArray(body.approverRoles)
    ? body.approverRoles.map(r => String(r).trim()).filter(Boolean)
    : [];

  if (!name || !requestType || approverRoles.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'name, requestType, and non-empty approverRoles[] are required.'
    });
  }

  const mode = body.mode === 'parallel' ? 'parallel' : 'serial';
  const slaHours = Number.isFinite(Number(body.slaHours)) && Number(body.slaHours) > 0
    ? Number(body.slaHours)
    : 24;
  const minAmount = Number.isFinite(Number(body.minAmount)) ? Number(body.minAmount) : 0;
  const maxAmount = body.maxAmount === null || body.maxAmount === undefined || body.maxAmount === ''
    ? null
    : (Number.isFinite(Number(body.maxAmount)) ? Number(body.maxAmount) : null);

  const rule = {
    id: `wfr_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    name,
    requestType,
    branch: (body.branch ?? '*').toString().trim() || '*',
    requesterRole: (body.requesterRole ?? '*').toString().trim() || '*',
    minAmount,
    maxAmount,
    approverRoles,
    mode,
    slaHours,
    escalationRole: (body.escalationRole ?? 'owner').toString().trim() || 'owner',
    isActive: body.isActive === undefined ? true : Boolean(body.isActive),
    createdByUserId: req.user.id,
    createdAt: new Date().toISOString()
  };

  dbStore.workflow_rules.push(rule);
  appendBronzeEvent(
    dbStore,
    'workflow_event',
    {
      action: 'rule_created',
      ruleId: rule.id,
      name: rule.name,
      requestType: rule.requestType,
      approverRoles: rule.approverRoles
    },
    req.user,
    { source: 'api/workflows' }
  );

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'workflows';
  req.auditEvent.action = 'CREATE_WORKFLOW_RULE';
  req.auditEvent.details = `Created workflow rule ${rule.name}`;

  return res.status(201).json({
    success: true,
    rule
  });
});

// GET /api/workflows/approvals (requireAuth)
router.get('/approvals', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const statusFilter = (req.query?.status ?? 'pending').toString().toLowerCase();
  const requestTypeFilter = req.query?.requestType ? String(req.query.requestType) : null;
  const includeMine = String(req.query?.includeMine) === 'true';

  const enriched = [];
  for (const apr of dbStore.approval_requests) {
    if (statusFilter !== 'all' && apr.status !== statusFilter) {
      continue;
    }
    if (requestTypeFilter && apr.requestType !== requestTypeFilter) {
      continue;
    }

    const isMine = Number(apr.requesterUserId) === Number(req.user.id);
    const eligibility = evaluateApprovalEligibility(dbStore, req.user, apr);

    if (!eligibility.eligible && !(includeMine && isMine) && !isAdminRole(req.user)) {
      continue;
    }
    if (!includeMine && isMine && !isAdminRole(req.user) && !eligibility.isDelegatedToMe) {
      continue;
    }

    const sla = computeSlaMeta(apr.slaDeadlineAt, apr.slaHours || 24);
    enriched.push({
      ...apr,
      slaDeadlineAt: sla.slaDeadlineAt,
      slaRemainingMinutes: sla.slaRemainingMinutes,
      slaStatus: sla.slaStatus,
      isDelegatedToMe: eligibility.isDelegatedToMe,
      delegatedFromUserId: eligibility.delegatedFromUserId
    });
  }

  enriched.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

  const counts = {
    pending: enriched.filter(a => a.status === 'pending').length,
    warning: enriched.filter(a => a.status === 'pending' && a.slaStatus === 'warning').length,
    breached: enriched.filter(a => a.status === 'pending' && a.slaStatus === 'breached').length
  };

  return res.json({
    success: true,
    total: enriched.length,
    counts,
    approvals: enriched
  });
});

// POST /api/workflows/approvals (requireAuth — Sprint 36: Daily FMCG Exception Approvals)
router.post('/approvals', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const requestType = (body.requestType ?? body.request_type ?? '').toString().trim().toLowerCase();
  if (!SUPPORTED_WORKFLOW_REQUEST_TYPES.has(requestType)) {
    return res.status(400).json({
      success: false,
      error: `Invalid requestType '${requestType}'. Supported types: ${Array.from(SUPPORTED_WORKFLOW_REQUEST_TYPES).join(', ')}.`
    });
  }

  const rawMeta = body.entityMeta && typeof body.entityMeta === 'object' && !Array.isArray(body.entityMeta)
    ? { ...body.entityMeta }
    : {};

  const chillerCode = (rawMeta.chillerCode ?? body.chillerCode ?? body.chiller_code ?? '').toString().trim() || null;
  const customerCode = (rawMeta.customerCode ?? body.customerCode ?? body.customer_code ?? '').toString().trim() || null;
  const customerName = (rawMeta.customerName ?? body.customerName ?? body.customer_name ?? '').toString().trim() || null;
  const branch = (body.branch ?? rawMeta.branch ?? req.user.branch ?? 'ALL').toString().trim() || 'ALL';
  const reason = (body.reason ?? body.justification ?? rawMeta.reason ?? '').toString().trim();

  if (!reason) {
    return res.status(400).json({
      success: false,
      error: 'reason (or justification) is required.'
    });
  }

  // Type-specific validation & entityMeta normalization
  let amount = Number(body.amount ?? rawMeta.amount ?? 0);
  if (!Number.isFinite(amount) || amount < 0) amount = 0;

  const entityMeta = {
    ...rawMeta,
    ...(chillerCode ? { chillerCode } : {}),
    ...(customerCode ? { customerCode } : {}),
    ...(customerName ? { customerName } : {}),
    reason
  };

  if (requestType === 'credit_hold_release') {
    if (!chillerCode && !customerCode) {
      return res.status(400).json({
        success: false,
        error: 'credit_hold_release requires chillerCode or customerCode.'
      });
    }
    const maxOrderAmt = Number(rawMeta.approvedMaxOrderAmount ?? body.approvedMaxOrderAmount ?? body.orderAmount ?? amount);
    if (!Number.isFinite(maxOrderAmt) || maxOrderAmt <= 0) {
      return res.status(400).json({
        success: false,
        error: 'credit_hold_release requires a positive approvedMaxOrderAmount (or amount).'
      });
    }
    entityMeta.approvedMaxOrderAmount = Math.round(maxOrderAmt * 100) / 100;
    amount = entityMeta.approvedMaxOrderAmount;
  } else if (requestType === 'price_override') {
    if (!chillerCode) {
      return res.status(400).json({
        success: false,
        error: 'price_override requires chillerCode.'
      });
    }
    const skuCode = (rawMeta.skuCode ?? body.skuCode ?? '').toString().trim();
    const approvedUnitPrice = Number(rawMeta.approvedUnitPrice ?? body.approvedUnitPrice);
    const hasItemsArray = Array.isArray(rawMeta.items) && rawMeta.items.length > 0;
    if (!hasItemsArray && (!skuCode || !Number.isFinite(approvedUnitPrice) || approvedUnitPrice < 0)) {
      return res.status(400).json({
        success: false,
        error: 'price_override requires skuCode + approvedUnitPrice (>= 0) or entityMeta.items[].'
      });
    }
    if (skuCode) entityMeta.skuCode = skuCode;
    if (Number.isFinite(approvedUnitPrice) && approvedUnitPrice >= 0) {
      entityMeta.approvedUnitPrice = Math.round(approvedUnitPrice * 100) / 100;
    }
  } else if (requestType === 'chiller_retrieval') {
    if (!chillerCode) {
      return res.status(400).json({
        success: false,
        error: 'chiller_retrieval requires chillerCode.'
      });
    }
    if (body.breachMonths !== undefined && rawMeta.breachMonths === undefined) {
      entityMeta.breachMonths = Number(body.breachMonths) || 0;
    }
  } else if (requestType === 'outlet_onboarding') {
    const outletName = (rawMeta.outletName ?? body.outletName ?? customerName ?? '').toString().trim();
    if (!outletName) {
      return res.status(400).json({
        success: false,
        error: 'outlet_onboarding requires outletName.'
      });
    }
    entityMeta.outletName = outletName;
  }

  const rule = resolveWorkflowRuleForRequest(dbStore, {
    requestType,
    branch,
    requesterRole: req.user.role,
    amount
  });

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const slaHours = Number(rule.slaHours) || 24;
  const slaDeadlineAt = new Date(nowMs + slaHours * 3600 * 1000).toISOString();
  const ttlHours = Number(body.expiresInHours ?? rule.tokenTtlHours ?? 0);
  const expiresAt = ttlHours > 0 ? new Date(nowMs + ttlHours * 3600 * 1000).toISOString() : null;

  const tplLabel = DEFAULT_WORKFLOW_TEMPLATES[requestType]?.label || requestType;
  const title = (body.title ?? `${tplLabel}: ${chillerCode || customerCode || entityMeta.outletName || branch}`).toString().trim();

  const approval = {
    id: `apr_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    ruleId: rule.ruleId,
    requestType,
    entityId: (body.entityId ?? chillerCode ?? customerCode ?? null),
    entityType: requestType,
    entityMeta,
    title,
    branch,
    amount: Math.round(amount * 100) / 100,
    requesterUserId: req.user.id,
    requesterName: req.user.name || req.user.username || req.user.email,
    requesterRole: req.user.role,
    mode: rule.mode || 'serial',
    status: 'pending',
    currentStageIndex: 0,
    stages: rule.approverRoles.map((role, idx) => ({
      stageIndex: idx,
      role,
      status: 'pending',
      decidedByUserId: null,
      decidedByName: null,
      decidedAt: null,
      comment: null
    })),
    slaHours,
    slaDeadlineAt,
    expiresAt,
    consumedAt: null,
    consumedByOrderId: null,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  dbStore.approval_requests.push(approval);

  appendBronzeEvent(
    dbStore,
    'workflow_event',
    {
      action: 'approval_created',
      approvalId: approval.id,
      requestType: approval.requestType,
      entityId: approval.entityId,
      branch: approval.branch,
      amount: approval.amount,
      approverRoles: rule.approverRoles
    },
    req.user,
    { source: 'api/workflows' }
  );

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'workflows';
  req.auditEvent.action = 'CREATE_APPROVAL_REQUEST';
  req.auditEvent.details = `Submitted ${requestType} approval ${approval.id} (${title})`;

  return res.status(201).json({
    success: true,
    approval
  });
});

// POST /api/workflows/approvals/:id/decide (requireAuth)
router.post('/approvals/:id/decide', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const { id } = req.params;
  const decision = (req.body?.decision ?? '').toString().toLowerCase().trim();
  const comment = (req.body?.comment ?? '').toString().trim() || null;

  if (decision !== 'approve' && decision !== 'reject') {
    return res.status(400).json({
      success: false,
      error: "decision must be 'approve' or 'reject'."
    });
  }

  const approval = dbStore.approval_requests.find(a => a.id === id);
  if (!approval) {
    return res.status(404).json({
      success: false,
      error: `Approval request '${id}' not found.`
    });
  }

  if (approval.status !== 'pending') {
    return res.status(409).json({
      success: false,
      error: `Approval request is already '${approval.status}'.`
    });
  }

  // Self-approval guardrail (even via delegation)
  if (Number(approval.requesterUserId) === Number(req.user.id)) {
    return res.status(403).json({
      success: false,
      error: 'Self-approval is prohibited: requester cannot decide their own request.'
    });
  }

  const eligibility = evaluateApprovalEligibility(dbStore, req.user, approval);
  if (!eligibility.eligible) {
    return res.status(403).json({
      success: false,
      error: 'Access forbidden. You are not an eligible approver or active delegate for this stage.'
    });
  }

  const nowIso = new Date().toISOString();
  const slaBreached = approval.slaDeadlineAt ? Date.now() > Date.parse(approval.slaDeadlineAt) : false;

  const stageIdx = approval.currentStageIndex || 0;
  if (Array.isArray(approval.stages) && approval.stages[stageIdx]) {
    approval.stages[stageIdx] = {
      ...approval.stages[stageIdx],
      status: decision === 'approve' ? 'approved' : 'rejected',
      decidedByUserId: req.user.id,
      decidedByName: req.user.name || req.user.username,
      decidedAt: nowIso,
      comment,
      actedAsDelegateForUserId: eligibility.delegatedFromUserId
    };
  }

  if (decision === 'reject') {
    approval.status = 'rejected';
    approval.decidedAt = nowIso;
    approval.decidedByUserId = req.user.id;
  } else {
    const nextIdx = stageIdx + 1;
    if (Array.isArray(approval.stages) && nextIdx < approval.stages.length) {
      approval.currentStageIndex = nextIdx;
    } else {
      approval.status = 'approved';
      approval.decidedAt = nowIso;
      approval.decidedByUserId = req.user.id;
    }
  }
  approval.updatedAt = nowIso;

  syncRequisitionFromApproval(dbStore, approval);

  appendBronzeEvent(
    dbStore,
    'workflow_event',
    {
      action: 'approval_decided',
      approvalId: approval.id,
      entityId: approval.entityId,
      decision,
      newStatus: approval.status,
      slaBreached,
      actedAsDelegateForUserId: eligibility.delegatedFromUserId
    },
    req.user,
    { source: 'api/workflows' }
  );

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'workflows';
  req.auditEvent.action = `APPROVAL_${decision.toUpperCase()}`;
  req.auditEvent.details = `Approval ${approval.id} ${decision}ed (status=${approval.status})`;

  return res.json({
    success: true,
    approval,
    slaBreached,
    actedAsDelegateForUserId: eligibility.delegatedFromUserId
  });
});

// POST /api/workflows/delegations (requireAuth)
router.post('/delegations', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const delegateUserId = Number(body.delegateUserId);
  if (!Number.isFinite(delegateUserId)) {
    return res.status(400).json({
      success: false,
      error: 'delegateUserId is required.'
    });
  }

  if (delegateUserId === Number(req.user.id)) {
    return res.status(400).json({
      success: false,
      error: 'Self-delegation is not allowed.'
    });
  }

  const delegateUser = (dbStore.users || []).find(u => Number(u.id) === delegateUserId);
  if (!delegateUser) {
    return res.status(400).json({
      success: false,
      error: `Delegate user ${delegateUserId} not found.`
    });
  }

  const startMs = Date.parse(body.startDate);
  const endMs = Date.parse(body.endDate);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return res.status(400).json({
      success: false,
      error: 'Valid startDate and endDate (endDate > startDate) are required.'
    });
  }

  const delegation = {
    id: `del_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    delegatorUserId: req.user.id,
    delegatorName: req.user.name || req.user.username,
    delegateUserId,
    delegateName: delegateUser.name || delegateUser.username,
    startDate: new Date(startMs).toISOString(),
    endDate: new Date(endMs).toISOString(),
    workflowCategories: Array.isArray(body.workflowCategories) && body.workflowCategories.length > 0
      ? body.workflowCategories.map(String)
      : ['*'],
    reason: (body.reason ?? '').toString().trim() || 'Out of office proxy delegation',
    isActive: true,
    createdAt: new Date().toISOString()
  };

  dbStore.delegations.push(delegation);
  appendBronzeEvent(
    dbStore,
    'workflow_event',
    {
      action: 'delegation_created',
      delegationId: delegation.id,
      delegatorUserId: delegation.delegatorUserId,
      delegateUserId: delegation.delegateUserId,
      startDate: delegation.startDate,
      endDate: delegation.endDate
    },
    req.user,
    { source: 'api/workflows' }
  );

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'workflows';
  req.auditEvent.action = 'CREATE_DELEGATION';
  req.auditEvent.details = `Delegated approvals to user ${delegateUserId}`;

  return res.status(201).json({
    success: true,
    delegation
  });
});

// GET /api/workflows/delegations (requireAuth)
router.get('/delegations', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const { userId, activeOnly } = req.query || {};
  const nowMs = Date.now();
  let delegations = [...dbStore.delegations];

  if (!isAdminRole(req.user)) {
    delegations = delegations.filter(
      d => Number(d.delegatorUserId) === Number(req.user.id) || Number(d.delegateUserId) === Number(req.user.id)
    );
  } else if (userId !== undefined && userId !== '') {
    const uid = Number(userId);
    delegations = delegations.filter(
      d => Number(d.delegatorUserId) === uid || Number(d.delegateUserId) === uid
    );
  }

  if (String(activeOnly) === 'true') {
    delegations = delegations.filter(d => {
      if (d.isActive === false) return false;
      const startMs = Date.parse(d.startDate);
      const endMs = Date.parse(d.endDate);
      return Number.isFinite(startMs) && Number.isFinite(endMs) && nowMs >= startMs && nowMs <= endMs;
    });
  }

  return res.json({
    success: true,
    total: delegations.length,
    delegations
  });
});

export default router;
