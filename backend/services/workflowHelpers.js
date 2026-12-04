import { ADMIN_ROLES } from '../middleware/auth.js';

export const CANONICAL_PROCUREMENT_STEPS = [
  'Requested',
  'Manager Approval',
  'PO Issued',
  'Goods Receipt',
  'Deployed'
];

export function computeSlaMeta(slaDeadlineAt, slaHours = 24) {
  if (!slaDeadlineAt) {
    return {
      slaDeadlineAt: null,
      slaRemainingMinutes: null,
      slaStatus: 'on_track'
    };
  }
  const deadlineMs = Date.parse(slaDeadlineAt);
  if (!Number.isFinite(deadlineMs)) {
    return {
      slaDeadlineAt,
      slaRemainingMinutes: null,
      slaStatus: 'on_track'
    };
  }
  const remainingMs = deadlineMs - Date.now();
  const remainingMinutes = Math.round(remainingMs / 60000);
  const totalSlaMs = Math.max(1, Number(slaHours) || 24) * 3600 * 1000;

  let slaStatus = 'on_track';
  if (remainingMs <= 0) {
    slaStatus = 'breached';
  } else if (remainingMs <= totalSlaMs * 0.25) {
    slaStatus = 'warning';
  }

  return {
    slaDeadlineAt,
    slaRemainingMinutes: remainingMinutes,
    slaStatus
  };
}

export function buildStepperMeta(requisition, approval = null) {
  const status = requisition.status || 'Manager Approval';
  const slaInfo = approval
    ? computeSlaMeta(approval.slaDeadlineAt, approval.slaHours || 24)
    : computeSlaMeta(requisition.slaDeadlineAt, requisition.slaHours || 24);

  let currentStepIndex = 1;
  let currentOwnerRole = 'regional_manager';
  let nextActionText = 'Waiting for Manager Approval.';

  if (status === 'Rejected') {
    currentStepIndex = 1;
    currentOwnerRole = null;
    nextActionText = 'Request was rejected. Review comments or submit a new requisition.';
  } else if (status === 'Requested') {
    currentStepIndex = 0;
    currentOwnerRole = 'regional_manager';
    nextActionText = 'Submitted and queued for Manager Approval.';
  } else if (status === 'Manager Approval') {
    currentStepIndex = 1;
    const activeStage = approval?.stages?.[approval?.currentStageIndex || 0];
    currentOwnerRole = activeStage?.role || 'regional_manager';
    if (requisition.approvalStatus === 'approved') {
      currentOwnerRole = 'admin';
      nextActionText = 'Approved! Finance/Admin can now issue the Purchase Order (PO).';
    } else {
      nextActionText = `Next: ${formatRoleLabel(currentOwnerRole)} reviews and approves this requisition.`;
    }
  } else if (status === 'PO Issued') {
    currentStepIndex = 2;
    currentOwnerRole = 'technician';
    nextActionText = 'PO issued. Warehouse/Technician receives chillers and scans serial numbers.';
  } else if (status === 'Goods Receipt') {
    currentStepIndex = 3;
    currentOwnerRole = 'supervisor';
    const deployedCount = Array.isArray(requisition.deployedSerials) ? requisition.deployedSerials.length : 0;
    const receivedCount = Array.isArray(requisition.serialNumbers) ? requisition.serialNumbers.length : 0;
    nextActionText = `${receivedCount} unit(s) in Warehouse Pool (${deployedCount} deployed). Supervisor deploys to outlet.`;
  } else if (status === 'Deployed') {
    currentStepIndex = 4;
    currentOwnerRole = null;
    nextActionText = 'All units deployed to outlets and active in the fleet.';
  }

  return {
    steps: [...CANONICAL_PROCUREMENT_STEPS],
    currentStepIndex,
    currentOwnerRole,
    slaDeadlineAt: slaInfo.slaDeadlineAt,
    slaRemainingMinutes: slaInfo.slaRemainingMinutes,
    slaStatus: slaInfo.slaStatus,
    nextActionText
  };
}

export function formatRoleLabel(role) {
  switch (role) {
    case 'owner':
      return 'System Owner';
    case 'admin':
      return 'Administrator';
    case 'regional_manager':
      return 'Regional Manager';
    case 'supervisor':
      return 'Branch Supervisor';
    case 'technician':
      return 'Field Technician';
    case 'agent':
      return 'Sales Agent';
    default:
      return String(role || 'Approver');
  }
}

export function getActiveDelegationsForUser(store, delegateUserId, requestType = null, nowMs = Date.now()) {
  const delegations = Array.isArray(store.delegations) ? store.delegations : [];
  return delegations.filter(d => {
    if (!d || d.isActive === false) return false;
    if (Number(d.delegateUserId) !== Number(delegateUserId)) return false;
    const startMs = Date.parse(d.startDate);
    const endMs = Date.parse(d.endDate);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
    if (nowMs < startMs || nowMs > endMs) return false;
    if (requestType && Array.isArray(d.workflowCategories) && d.workflowCategories.length > 0) {
      return d.workflowCategories.includes('*') || d.workflowCategories.includes(requestType);
    }
    return true;
  });
}

export function isUserDirectlyEligibleForStage(user, approval, requiredRole) {
  if (!user || !approval) return false;
  if (user.role === 'owner' || user.role === 'admin') {
    return true;
  }
  if (requiredRole && user.role !== requiredRole) {
    return false;
  }
  if (user.branch && approval.branch && user.branch !== approval.branch && !ADMIN_ROLES.has(user.role)) {
    return false;
  }
  if (user.role === 'regional_manager' && user.branch && approval.branch && user.branch !== approval.branch) {
    return false;
  }
  return true;
}

export function evaluateApprovalEligibility(store, user, approval) {
  if (!user || !approval) {
    return { eligible: false, isDelegatedToMe: false, delegatedFromUserId: null };
  }
  const activeStage = Array.isArray(approval.stages)
    ? approval.stages[approval.currentStageIndex || 0]
    : null;
  const requiredRole = activeStage?.role || null;

  if (isUserDirectlyEligibleForStage(user, approval, requiredRole)) {
    return { eligible: true, isDelegatedToMe: false, delegatedFromUserId: null };
  }

  const activeDelegations = getActiveDelegationsForUser(store, user.id, approval.requestType);
  for (const del of activeDelegations) {
    const delegator = (store.users || []).find(u => Number(u.id) === Number(del.delegatorUserId));
    if (delegator && isUserDirectlyEligibleForStage(delegator, approval, requiredRole)) {
      return {
        eligible: true,
        isDelegatedToMe: true,
        delegatedFromUserId: Number(delegator.id)
      };
    }
  }

  return { eligible: false, isDelegatedToMe: false, delegatedFromUserId: null };
}

export function syncRequisitionFromApproval(store, approval) {
  if (!approval || !Array.isArray(store.procurement_requisitions)) return null;
  const reqRecord = store.procurement_requisitions.find(
    r => r.id === approval.entityId || r.approvalRequestId === approval.id
  );
  if (!reqRecord) return null;

  if (approval.status === 'approved') {
    reqRecord.approvalStatus = 'approved';
    reqRecord.approvedAt = approval.decidedAt || new Date().toISOString();
  } else if (approval.status === 'rejected') {
    reqRecord.approvalStatus = 'rejected';
    reqRecord.status = 'Rejected';
    reqRecord.rejectedAt = approval.decidedAt || new Date().toISOString();
  }
  reqRecord.updatedAt = new Date().toISOString();
  reqRecord.stepperMeta = buildStepperMeta(reqRecord, approval);
  return reqRecord;
}
