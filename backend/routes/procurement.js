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
import { appendBronzeEvent } from '../services/dataLake.js';
import { buildStepperMeta } from '../services/workflowHelpers.js';

const router = express.Router();

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function resolveApprovalRule(store, branch, requesterRole, totalAmount) {
  const rules = (store.workflow_rules || []).filter(r => {
    if (r.isActive === false) return false;
    if (r.requestType !== 'procurement' && r.requestType !== '*') return false;
    if (r.branch !== '*' && r.branch !== branch) return false;
    if (r.requesterRole !== '*' && r.requesterRole !== requesterRole) return false;
    const min = Number(r.minAmount) || 0;
    const max = r.maxAmount === null || r.maxAmount === undefined ? Infinity : Number(r.maxAmount);
    return totalAmount >= min && totalAmount <= max;
  });

  if (rules.length > 0) {
    // Prefer most specific rule (non-wildcard branch or highest minAmount)
    rules.sort((a, b) => (Number(b.minAmount) || 0) - (Number(a.minAmount) || 0));
    return rules[0];
  }

  return {
    id: 'default_procurement_rule',
    approverRoles: totalAmount > 5000 ? ['regional_manager', 'owner'] : ['regional_manager'],
    mode: 'serial',
    slaHours: 24
  };
}

// POST /api/procurement/requisitions (requireAuth)
router.post('/requisitions', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const branch = (body.branch ?? req.user.branch ?? '').toString().trim();
  const chillerModel = (body.chillerModel ?? '').toString().trim();
  const justification = (body.justification ?? '').toString().trim();
  const quantity = Number(body.quantity);
  const unitCost = Number(body.unitCost);

  if (!branch || !chillerModel || !justification) {
    return res.status(400).json({
      success: false,
      error: 'branch, chillerModel, and justification are required.'
    });
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    return res.status(400).json({
      success: false,
      error: 'quantity must be an integer between 1 and 50.'
    });
  }
  if (!Number.isFinite(unitCost) || unitCost < 0) {
    return res.status(400).json({
      success: false,
      error: 'unitCost must be a non-negative number.'
    });
  }

  const totalAmount = round2(quantity * unitCost);
  const rule = resolveApprovalRule(dbStore, branch, req.user.role, totalAmount);
  const slaHours = Number(rule.slaHours) || 24;
  const now = new Date();
  const nowIso = now.toISOString();
  const slaDeadlineAt = new Date(now.getTime() + slaHours * 3600 * 1000).toISOString();

  const prId = `pr_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  const aprId = `apr_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;

  const stages = (rule.approverRoles || ['regional_manager']).map(role => ({
    role,
    status: 'pending'
  }));

  const approvalRequest = {
    id: aprId,
    requestType: 'procurement',
    entityId: prId,
    ruleId: rule.id,
    requesterUserId: req.user.id,
    requesterName: req.user.name || req.user.username,
    requesterRole: req.user.role,
    branch,
    title: `${quantity}x ${chillerModel}${body.targetOutlet ? ` for ${body.targetOutlet}` : ''}`,
    totalAmount,
    status: 'pending',
    currentStageIndex: 0,
    stages,
    mode: rule.mode || 'serial',
    slaHours,
    slaDeadlineAt,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  const requisition = {
    id: prId,
    approvalRequestId: aprId,
    requesterUserId: req.user.id,
    requesterName: req.user.name || req.user.username,
    branch,
    chillerModel,
    quantity,
    unitCost: round2(unitCost),
    totalAmount,
    requestType: (body.requestType ?? 'new_placement').toString().trim(),
    targetOutlet: (body.targetOutlet ?? '').toString().trim() || null,
    justification,
    priority: (body.priority ?? 'Normal').toString().trim(),
    requestedDeliveryDate: body.requestedDeliveryDate || null,
    siteReadyConfirmed: body.siteReadyConfirmed === undefined ? true : Boolean(body.siteReadyConfirmed),
    needsSiteSurvey: Boolean(body.needsSiteSurvey),
    status: 'Manager Approval',
    currentStepIndex: 1,
    approvalStatus: 'pending',
    slaHours,
    slaDeadlineAt,
    po: null,
    serialNumbers: [],
    deployedSerials: [],
    createdAt: nowIso,
    updatedAt: nowIso
  };
  requisition.stepperMeta = buildStepperMeta(requisition, approvalRequest);

  dbStore.approval_requests.push(approvalRequest);
  dbStore.procurement_requisitions.push(requisition);

  appendBronzeEvent(
    dbStore,
    'procurement_event',
    {
      action: 'requisition_created',
      requisitionId: requisition.id,
      approvalRequestId: approvalRequest.id,
      branch: requisition.branch,
      chillerModel: requisition.chillerModel,
      quantity: requisition.quantity,
      totalAmount: requisition.totalAmount
    },
    req.user,
    { source: 'api/procurement' }
  );

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'procurement';
  req.auditEvent.action = 'CREATE_REQUISITION';
  req.auditEvent.details = `Created PR ${requisition.id} (${quantity}x ${chillerModel})`;

  return res.status(201).json({
    success: true,
    requisition,
    approvalRequest
  });
});

// GET /api/procurement/requisitions (requireAuth)
router.get('/requisitions', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const { status, branch, mineOnly } = req.query || {};
  let list = [...dbStore.procurement_requisitions];

  if (!isAdminRole(req.user)) {
    list = list.filter(
      r => Number(r.requesterUserId) === Number(req.user.id) || (req.user.branch && r.branch === req.user.branch)
    );
  }
  if (String(mineOnly) === 'true') {
    list = list.filter(r => Number(r.requesterUserId) === Number(req.user.id));
  }
  if (status && status !== 'all') {
    list = list.filter(r => r.status === String(status));
  }
  if (branch) {
    list = list.filter(r => r.branch === String(branch));
  }

  const enriched = list
    .map(r => {
      const apr = dbStore.approval_requests.find(a => a.id === r.approvalRequestId);
      return {
        ...r,
        stepperMeta: buildStepperMeta(r, apr || null)
      };
    })
    .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

  return res.json({
    success: true,
    total: enriched.length,
    requisitions: enriched
  });
});

// POST /api/procurement/requisitions/:id/issue-po
router.post(
  '/requisitions/:id/issue-po',
  requireRoles('owner', 'admin', 'regional_manager'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const { id } = req.params;
    const requisition = dbStore.procurement_requisitions.find(r => r.id === id);
    if (!requisition) {
      return res.status(404).json({
        success: false,
        error: `Requisition '${id}' not found.`
      });
    }

    if (!isBranchAllowed(req.user, requisition.branch)) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Requisition is outside your assigned branch.'
      });
    }

    if (requisition.approvalStatus !== 'approved') {
      return res.status(409).json({
        success: false,
        error: `Cannot issue PO: requisition approvalStatus is '${requisition.approvalStatus}', expected 'approved'.`
      });
    }
    if (requisition.po && requisition.po.poNumber) {
      return res.status(409).json({
        success: false,
        error: `PO '${requisition.po.poNumber}' has already been issued for this requisition.`
      });
    }

    const body = req.body || {};
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randPart = crypto.randomBytes(2).toString('hex').toUpperCase();
    const poNumber = `PO-${datePart}-${randPart}`;

    const po = {
      poNumber,
      vendorName: (body.vendorName ?? 'Approved Fleet Vendor').toString().trim(),
      expectedDeliveryDate: body.expectedDeliveryDate || requisition.requestedDeliveryDate || null,
      poNotes: (body.poNotes ?? '').toString().trim() || null,
      issuedAt: now.toISOString(),
      issuedByUserId: req.user.id,
      issuedByName: req.user.name || req.user.username
    };

    requisition.po = po;
    requisition.status = 'PO Issued';
    requisition.currentStepIndex = 2;
    requisition.updatedAt = now.toISOString();
    const apr = dbStore.approval_requests.find(a => a.id === requisition.approvalRequestId);
    requisition.stepperMeta = buildStepperMeta(requisition, apr || null);

    appendBronzeEvent(
      dbStore,
      'procurement_event',
      {
        action: 'po_issued',
        requisitionId: requisition.id,
        poNumber,
        vendorName: po.vendorName
      },
      req.user,
      { source: 'api/procurement' }
    );

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    req.auditEvent.category = 'procurement';
    req.auditEvent.action = 'ISSUE_PO';
    req.auditEvent.details = `Issued ${poNumber} for PR ${requisition.id}`;

    return res.json({
      success: true,
      requisition,
      po
    });
  }
);

function isBranchAllowed(user, targetBranch) {
  if (!user) return false;
  if (user.role === 'owner' || user.role === 'admin') return true;
  const userBranch = (user.branch || '').toString().trim().toLowerCase();
  const reqBranch = (targetBranch || '').toString().trim().toLowerCase();
  if (!userBranch) return user.role !== 'supervisor';
  return Boolean(reqBranch) && userBranch === reqBranch;
}

// POST /api/procurement/requisitions/:id/receive
router.post(
  '/requisitions/:id/receive',
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'technician'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const { id } = req.params;
    const requisition = dbStore.procurement_requisitions.find(r => r.id === id);
    if (!requisition) {
      return res.status(404).json({
        success: false,
        error: `Requisition '${id}' not found.`
      });
    }

    if (!isBranchAllowed(req.user, requisition.branch)) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Requisition is outside your assigned branch.'
      });
    }

    if (requisition.status !== 'PO Issued' && requisition.status !== 'Goods Receipt') {
      return res.status(409).json({
        success: false,
        error: `Cannot receive goods: requisition status is '${requisition.status}', expected 'PO Issued' or 'Goods Receipt'.`
      });
    }

    const body = req.body || {};
    const rawSerials = Array.isArray(body.serialNumbers) ? body.serialNumbers : [];
    const serialNumbers = rawSerials.map(s => (s ?? '').toString().trim()).filter(Boolean);

    if (serialNumbers.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'serialNumbers must be a non-empty array of unique strings.'
      });
    }

    const uniqueInput = new Set(serialNumbers.map(s => s.toLowerCase()));
    if (uniqueInput.size !== serialNumbers.length) {
      return res.status(400).json({
        success: false,
        error: 'serialNumbers contains duplicate entries.'
      });
    }

    const existingReceived = Array.isArray(requisition.serialNumbers) ? requisition.serialNumbers : [];
    if (existingReceived.length + serialNumbers.length > requisition.quantity) {
      return res.status(400).json({
        success: false,
        error: `Over-receipt blocked: cannot receive ${serialNumbers.length} unit(s); ${existingReceived.length}/${requisition.quantity} already received.`
      });
    }

    // Check against existing chillers in dbStore.chillers
    const existingCodes = new Set(
      (dbStore.chillers || [])
        .map(c => (c.chiller_code || c.chillerCode || c.serial_number || '').toString().trim().toLowerCase())
        .filter(Boolean)
    );
    const duplicateSerial = serialNumbers.find(s => existingCodes.has(s.toLowerCase()));
    if (duplicateSerial) {
      return res.status(409).json({
        success: false,
        error: `Duplicate serial number '${duplicateSerial}' already exists in the fleet.`
      });
    }

    const nowIso = new Date().toISOString();
    const warehouseLocation = (body.warehouseLocation ?? `${requisition.branch} Warehouse`).toString().trim();
    const condition = (body.condition ?? 'Good').toString().trim() || 'Good';
    const arrivalNotes = (body.arrivalNotes ?? '').toString().trim() || null;

    let maxChillerId = (dbStore.chillers || []).reduce((max, c) => Math.max(max, Number(c.id) || 0), 0);
    const registeredChillers = [];

    for (const serial of serialNumbers) {
      maxChillerId += 1;
      const chiller = {
        id: maxChillerId,
        chiller_code: serial,
        chillerCode: serial,
        serial_number: serial,
        customer_name: `Warehouse Pool (${requisition.branch})`,
        customerName: `Warehouse Pool (${requisition.branch})`,
        branch: requisition.branch,
        model: requisition.chillerModel,
        chiller_type: requisition.chillerModel,
        condition,
        status: 'warehouse_pool',
        deploymentStatus: 'warehouse_pool',
        warehouseLocation,
        arrivalNotes,
        requisitionId: requisition.id,
        poNumber: requisition.po?.poNumber || null,
        unitCost: requisition.unitCost,
        latitude: null,
        longitude: null,
        receivedAt: nowIso,
        receivedByUserId: req.user.id,
        updated_at: nowIso
      };
      dbStore.chillers.push(chiller);
      registeredChillers.push(chiller);
    }

    requisition.serialNumbers = [...existingReceived, ...serialNumbers];
    requisition.status = 'Goods Receipt';
    requisition.currentStepIndex = 3;
    requisition.warehouseLocation = warehouseLocation;
    requisition.updatedAt = nowIso;
    const apr = dbStore.approval_requests.find(a => a.id === requisition.approvalRequestId);
    requisition.stepperMeta = buildStepperMeta(requisition, apr || null);

    appendBronzeEvent(
      dbStore,
      'procurement_event',
      {
        action: 'goods_received',
        requisitionId: requisition.id,
        poNumber: requisition.po?.poNumber || null,
        serialNumbers,
        warehouseLocation
      },
      req.user,
      { source: 'api/procurement' }
    );

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    req.auditEvent.category = 'procurement';
    req.auditEvent.action = 'GOODS_RECEIPT';
    req.auditEvent.details = `Received ${serialNumbers.length} unit(s) for PR ${requisition.id}`;

    return res.json({
      success: true,
      requisition,
      registeredChillers
    });
  }
);

// POST /api/procurement/deploy
router.post(
  '/deploy',
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const chillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim();
    const customerName = (body.customerName ?? body.customer_name ?? '').toString().trim();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);

    if (!chillerCode || !customerName || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return res.status(400).json({
        success: false,
        error: 'chillerCode, customerName, numeric latitude, and numeric longitude are required.'
      });
    }

    const chiller = (dbStore.chillers || []).find(
      c => (c.chiller_code || c.chillerCode || '').toString().trim().toLowerCase() === chillerCode.toLowerCase()
    );
    if (!chiller) {
      return res.status(404).json({
        success: false,
        error: `Chiller '${chillerCode}' not found.`
      });
    }

    if (!isBranchAllowed(req.user, chiller.branch)) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Chiller is outside your assigned branch.'
      });
    }

    if (chiller.deploymentStatus !== 'warehouse_pool' && chiller.status !== 'warehouse_pool') {
      return res.status(409).json({
        success: false,
        error: `Chiller '${chillerCode}' is not in 'warehouse_pool' (current status: '${chiller.deploymentStatus || chiller.status}').`
      });
    }

    const nowIso = new Date().toISOString();
    const isGlobalAdmin = req.user.role === 'owner' || req.user.role === 'admin';
    if (!isGlobalAdmin && body.branch && !isBranchAllowed(req.user, body.branch)) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Cannot deploy chiller to a different branch.'
      });
    }
    const targetBranch = (isGlobalAdmin ? (body.branch ?? chiller.branch ?? '') : (chiller.branch ?? '')).toString().trim();
    chiller.customer_name = customerName;
    chiller.customerName = customerName;
    if (targetBranch) chiller.branch = targetBranch;
    chiller.latitude = latitude;
    chiller.longitude = longitude;
    if (body.assignedAgentId !== undefined && body.assignedAgentId !== null) {
      chiller.assigned_agent_id = Number(body.assignedAgentId);
    }
    chiller.status = 'active';
    chiller.deploymentStatus = 'deployed';
    chiller.deployedAt = nowIso;
    chiller.deployedByUserId = req.user.id;
    chiller.updated_at = nowIso;

    const linkedReqId = body.requisitionId || chiller.requisitionId;
    let linkedReq = null;
    if (linkedReqId) {
      linkedReq = dbStore.procurement_requisitions.find(r => r.id === linkedReqId) || null;
      if (linkedReq) {
        if (!Array.isArray(linkedReq.deployedSerials)) linkedReq.deployedSerials = [];
        const canonicalSerial = chiller.chiller_code || chillerCode;
        if (!linkedReq.deployedSerials.includes(canonicalSerial)) {
          linkedReq.deployedSerials.push(canonicalSerial);
        }
        const totalReceived = Array.isArray(linkedReq.serialNumbers) ? linkedReq.serialNumbers.length : 0;
        if (totalReceived >= linkedReq.quantity && linkedReq.deployedSerials.length >= totalReceived) {
          linkedReq.status = 'Deployed';
          linkedReq.currentStepIndex = 4;
          linkedReq.deployedAt = nowIso;
        }
        linkedReq.updatedAt = nowIso;
        const apr = dbStore.approval_requests.find(a => a.id === linkedReq.approvalRequestId);
        linkedReq.stepperMeta = buildStepperMeta(linkedReq, apr || null);
      }
    }

    appendBronzeEvent(
      dbStore,
      'procurement_event',
      {
        action: 'chiller_deployed',
        chillerCode: chiller.chiller_code,
        customerName,
        branch: chiller.branch,
        latitude,
        longitude,
        requisitionId: linkedReq?.id || null
      },
      req.user,
      { source: 'api/procurement' }
    );

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    req.auditEvent.category = 'procurement';
    req.auditEvent.action = 'DEPLOY_CHILLER';
    req.auditEvent.details = `Deployed chiller ${chiller.chiller_code} to ${customerName}`;

    return res.json({
      success: true,
      chiller,
      requisition: linkedReq
    });
  }
);

export default router;
