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
import { JWT_SECRET, safeTimingCompare } from '../utils/security.js';
import { getSupervisedAgentIdSet } from '../services/chillerHelpers.js';
import { appendBronzeEvent } from '../services/dataLake.js';
import {
  evaluateApprovalEligibility,
  syncRequisitionFromApproval
} from '../services/workflowHelpers.js';

const router = express.Router();

const ALLOWED_CHANNELS = new Set(['whatsapp', 'sms']);
const ALLOWED_TEMPLATES = new Set([
  'sla_nudge',
  'morning_briefing',
  'approval_request',
  'maintenance_alert'
]);

function getMessagingHmacSecret() {
  return (process.env.MESSAGING_WEBHOOK_SECRET || JWT_SECRET).trim();
}

export function signApprovalAction({ approvalId, decision, approverUserId, expiresAt }) {
  const canonical = `${String(approvalId)}|${String(decision).toLowerCase()}|${String(approverUserId ?? '')}|${String(expiresAt)}`;
  return crypto
    .createHmac('sha256', getMessagingHmacSecret())
    .update(canonical)
    .digest('hex');
}

function buildActionToken({ approvalId, decision, approverUserId, expiresAt }) {
  const payloadObj = {
    approvalId: String(approvalId),
    decision: String(decision).toLowerCase(),
    approverUserId: approverUserId != null ? Number(approverUserId) : null,
    expiresAt: String(expiresAt)
  };
  const encodedPayload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const signature = signApprovalAction(payloadObj);
  return {
    token: `${encodedPayload}.${signature}`,
    signature,
    expiresAt: payloadObj.expiresAt
  };
}

function formatAlertBody(template, { recipientName, chillerCode, branch, approvalId, ticketId, customMessage }) {
  if (customMessage && customMessage.trim()) {
    return customMessage.trim();
  }
  const target = recipientName || 'Team Member';
  switch (template) {
    case 'sla_nudge':
      return `[SLA Nudge] Hi ${target}, urgent follow-up needed${ticketId ? ` on Ticket #${ticketId}` : ''}${chillerCode ? ` (Chiller ${chillerCode})` : ''}${branch ? ` in ${branch}` : ''}. Please update status to stay within SLA.`;
    case 'morning_briefing':
      return `[Morning Briefing] Good morning ${target}! Your daily route${branch ? ` for ${branch}` : ''} is ready. Open Bassem Sales Platform to start your shift and review priority visits.`;
    case 'approval_request':
      return `[Approval Required] Hi ${target}, approval request ${approvalId || ''} awaits your 1-tap decision${branch ? ` (${branch})` : ''}. Reply or tap Approve/Reject using the signed action link.`;
    case 'maintenance_alert':
      return `[Maintenance Alert] Hi ${target}, chiller ${chillerCode || 'asset'}${branch ? ` (${branch})` : ''} requires technical inspection${ticketId ? ` (Ticket #${ticketId})` : ''}.`;
    default:
      return `[Field Alert] Hi ${target}, please check Bassem Sales Platform for an operational update.`;
  }
}

// POST /api/messaging/dispatch
router.post(
  '/dispatch',
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const channel = (body.channel ?? 'whatsapp').toString().trim().toLowerCase();
    const template = (body.template ?? 'sla_nudge').toString().trim().toLowerCase();

    if (!ALLOWED_CHANNELS.has(channel)) {
      return res.status(400).json({
        success: false,
        error: `Unsupported channel '${channel}'. Allowed: whatsapp, sms.`
      });
    }
    if (!ALLOWED_TEMPLATES.has(template)) {
      return res.status(400).json({
        success: false,
        error: `Unsupported template '${template}'. Allowed: ${Array.from(ALLOWED_TEMPLATES).join(', ')}.`
      });
    }

    const recipientUserId = body.recipientUserId != null && body.recipientUserId !== ''
      ? Number(body.recipientUserId)
      : null;
    const recipientAgentId = body.recipientAgentId != null && body.recipientAgentId !== ''
      ? Number(body.recipientAgentId)
      : null;

    let recipientUser = null;
    if (recipientUserId !== null && Number.isFinite(recipientUserId)) {
      recipientUser = (dbStore.users || []).find(u => Number(u.id) === recipientUserId) || null;
    } else if (recipientAgentId !== null && Number.isFinite(recipientAgentId)) {
      recipientUser = (dbStore.users || []).find(u => Number(u.agent_id) === recipientAgentId) || null;
    }

    const recipientAgent = recipientAgentId !== null
      ? (dbStore.agents || []).find(a => Number(a.id) === recipientAgentId) || null
      : (recipientUser?.agent_id != null
          ? (dbStore.agents || []).find(a => Number(a.id) === Number(recipientUser.agent_id)) || null
          : null);

    const recipientName = (body.recipientName ?? recipientUser?.name ?? recipientAgent?.name ?? 'Field Team').toString().trim();
    const recipientPhone = (body.recipientPhone ?? recipientAgent?.phone ?? '+20 100 000 0000').toString().trim();
    const branch = (body.branch ?? recipientUser?.branch ?? req.user.branch ?? null);
    const approvalId = (body.approvalId ?? body.approvalRequestId ?? '').toString().trim() || null;
    const ticketId = body.ticketId != null ? String(body.ticketId).trim() : null;
    const chillerCode = (body.chillerCode ?? '').toString().trim() || null;

    const messageText = formatAlertBody(template, {
      recipientName,
      chillerCode,
      branch,
      approvalId,
      ticketId,
      customMessage: body.message ? String(body.message) : ''
    });

    // Sign 1-tap approval action tokens (HMAC-SHA256) if linked to an approval request
    let actionTokens = null;
    let exposedActionTokens = null;
    if (approvalId) {
      const approvalReq = (dbStore.approval_requests || []).find(r => r.id === approvalId) || null;
      if (!approvalReq) {
        return res.status(404).json({
          success: false,
          error: 'Linked approval request not found.'
        });
      }
      if (!isAdminRole(req.user)) {
        const callerBranch = (req.user.branch || '').toString().trim().toLowerCase();
        const reqBranch = (approvalReq.branch || '').toString().trim().toLowerCase();
        if (callerBranch && reqBranch && callerBranch !== reqBranch) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Cannot dispatch approval actions outside your branch.'
          });
        }
        if (recipientUser && isAdminRole(recipientUser) && Number(recipientUser.id) !== Number(req.user.id)) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Non-admin users cannot mint approval tokens for executive/admin roles.'
          });
        }
      }
      const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      const targetApproverId = recipientUser?.id ?? recipientUserId ?? req.user.id;
      actionTokens = {
        approvalId,
        approverUserId: targetApproverId,
        expiresAt,
        approve: buildActionToken({
          approvalId,
          decision: 'approve',
          approverUserId: targetApproverId,
          expiresAt
        }),
        reject: buildActionToken({
          approvalId,
          decision: 'reject',
          approverUserId: targetApproverId,
          expiresAt
        })
      };
      // Only return signed tokens in HTTP response for admins or when targeting self; otherwise out-of-band delivery only
      if (isAdminRole(req.user) || Number(targetApproverId) === Number(req.user.id)) {
        exposedActionTokens = actionTokens;
      }
    }

    const nowIso = new Date().toISOString();
    const providerMode = process.env.WHATSAPP_API_TOKEN || process.env.TWILIO_ACCOUNT_SID
      ? 'gateway'
      : 'simulated_gateway';

    const logEntry = {
      id: `msg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      channel,
      template,
      status: 'delivered',
      providerMode,
      recipientUserId: recipientUser?.id ?? recipientUserId,
      recipientAgentId: recipientAgent?.id ?? recipientAgentId ?? recipientUser?.agent_id ?? null,
      recipientName,
      recipientPhone,
      branch: branch ? String(branch) : null,
      chillerCode,
      ticketId,
      approvalId,
      messageText,
      hasSignedApprovalActions: Boolean(actionTokens),
      sentByUserId: req.user.id,
      sentByName: req.user.name || req.user.username,
      sentByRole: req.user.role,
      createdAt: nowIso
    };

    dbStore.message_logs.push(logEntry);
    appendBronzeEvent(
      dbStore,
      'messaging_event',
      {
        action: 'dispatch',
        messageId: logEntry.id,
        channel: logEntry.channel,
        template: logEntry.template,
        recipientUserId: logEntry.recipientUserId,
        approvalId: logEntry.approvalId,
        ticketId: logEntry.ticketId,
        status: logEntry.status
      },
      req.user,
      { source: 'api/messaging' }
    );

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    req.auditEvent.category = 'messaging';
    req.auditEvent.action = 'DISPATCH_FIELD_ALERT';
    req.auditEvent.details = `Dispatched ${channel} ${template} to ${recipientName}`;

    return res.status(201).json({
      success: true,
      message: logEntry,
      actionTokens: exposedActionTokens
    });
  }
);

// GET /api/messaging/logs (requireAuth, role-scoped)
router.get('/logs', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const channelFilter = (req.query?.channel ?? '').toString().trim().toLowerCase();
  const templateFilter = (req.query?.template ?? '').toString().trim().toLowerCase();
  const limitRaw = Number(req.query?.limit);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 200) : 50;

  let logs = [...dbStore.message_logs];

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'supervisor') {
      const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
      const supSet = getSupervisedAgentIdSet(req.user);
      logs = logs.filter(m => {
        if (Number(m.sentByUserId) === Number(req.user.id)) return true;
        if (m.recipientUserId != null && Number(m.recipientUserId) === Number(req.user.id)) return true;
        if (m.recipientAgentId != null && supSet.has(Number(m.recipientAgentId))) return true;
        if (userBranch && (m.branch || '').toString().trim().toLowerCase() === userBranch) return true;
        return false;
      });
    } else {
      // agent or technician: strictly own messages
      logs = logs.filter(m => {
        if (m.recipientUserId != null && Number(m.recipientUserId) === Number(req.user.id)) return true;
        if (req.user.agentId != null && m.recipientAgentId != null && Number(m.recipientAgentId) === Number(req.user.agentId)) return true;
        if (Number(m.sentByUserId) === Number(req.user.id)) return true;
        return false;
      });
    }
  }

  if (channelFilter && channelFilter !== 'all') {
    logs = logs.filter(m => m.channel === channelFilter);
  }
  if (templateFilter && templateFilter !== 'all') {
    logs = logs.filter(m => m.template === templateFilter);
  }

  logs.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
  const sliced = logs.slice(0, limit);

  return res.json({
    success: true,
    total: logs.length,
    logs: sliced
  });
});

// POST /api/messaging/approval-webhook (HMAC-SHA256 verified 1-tap approval bot)
router.post('/approval-webhook', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  let approvalId = (body.approvalId ?? '').toString().trim();
  let decision = (body.decision ?? '').toString().trim().toLowerCase();
  let approverUserId = body.approverUserId != null ? Number(body.approverUserId) : null;
  let expiresAt = (body.expiresAt ?? '').toString().trim();
  let providedSig = (body.signature ?? req.headers['x-messaging-signature'] ?? '').toString().trim();
  const comment = (body.comment ?? '').toString().trim() || 'Decided via 1-tap WhatsApp/SMS Approval Bot';

  // Support compact signed token (`<base64urlPayload>.<hmacHex>`)
  if (body.token && typeof body.token === 'string') {
    const parts = body.token.trim().split('.');
    if (parts.length !== 2) {
      return res.status(401).json({
        success: false,
        error: 'Malformed approval action token.'
      });
    }
    try {
      const decoded = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      approvalId = String(decoded.approvalId || '').trim();
      decision = String(decoded.decision || '').trim().toLowerCase();
      approverUserId = decoded.approverUserId != null ? Number(decoded.approverUserId) : null;
      expiresAt = String(decoded.expiresAt || '').trim();
      providedSig = parts[1];
    } catch (_) {
      return res.status(401).json({
        success: false,
        error: 'Invalid approval action token encoding.'
      });
    }
  }

  if (!approvalId || (decision !== 'approve' && decision !== 'reject') || !expiresAt || !providedSig) {
    return res.status(401).json({
      success: false,
      error: 'Missing or invalid signed approval parameters.'
    });
  }

  const expectedSig = signApprovalAction({ approvalId, decision, approverUserId, expiresAt });
  if (!safeTimingCompare(providedSig, expectedSig)) {
    return res.status(401).json({
      success: false,
      error: 'Invalid HMAC-SHA256 signature.'
    });
  }

  const expiryMs = Date.parse(expiresAt);
  if (!Number.isFinite(expiryMs) || Date.now() > expiryMs) {
    return res.status(401).json({
      success: false,
      error: 'Approval action token has expired.'
    });
  }

  const approval = dbStore.approval_requests.find(a => a.id === approvalId);
  if (!approval) {
    return res.status(404).json({
      success: false,
      error: `Approval request '${approvalId}' not found.`
    });
  }

  if (approval.status !== 'pending') {
    return res.status(409).json({
      success: false,
      error: `Approval request is already '${approval.status}'.`
    });
  }

  const approverUser = (dbStore.users || []).find(u => Number(u.id) === Number(approverUserId));
  if (!approverUser) {
    return res.status(403).json({
      success: false,
      error: 'Approver account not found.'
    });
  }

  // Self-approval guardrail
  if (Number(approval.requesterUserId) === Number(approverUser.id)) {
    return res.status(403).json({
      success: false,
      error: 'Self-approval is prohibited: requester cannot approve their own request.'
    });
  }

  const eligibility = evaluateApprovalEligibility(dbStore, approverUser, approval);
  if (!eligibility.eligible) {
    return res.status(403).json({
      success: false,
      error: 'Approver is not eligible for the active workflow stage.'
    });
  }

  const nowIso = new Date().toISOString();
  const stageIdx = approval.currentStageIndex || 0;
  if (Array.isArray(approval.stages) && approval.stages[stageIdx]) {
    approval.stages[stageIdx] = {
      ...approval.stages[stageIdx],
      status: decision === 'approve' ? 'approved' : 'rejected',
      decidedByUserId: approverUser.id,
      decidedByName: approverUser.name || approverUser.username,
      decidedAt: nowIso,
      comment,
      decidedVia: 'whatsapp_sms_webhook',
      actedAsDelegateForUserId: eligibility.delegatedFromUserId
    };
  }

  if (decision === 'reject') {
    approval.status = 'rejected';
    approval.decidedAt = nowIso;
    approval.decidedByUserId = approverUser.id;
  } else {
    const nextIdx = stageIdx + 1;
    if (Array.isArray(approval.stages) && nextIdx < approval.stages.length) {
      approval.currentStageIndex = nextIdx;
    } else {
      approval.status = 'approved';
      approval.decidedAt = nowIso;
      approval.decidedByUserId = approverUser.id;
    }
  }
  approval.updatedAt = nowIso;

  const updatedRequisition = syncRequisitionFromApproval(dbStore, approval);

  appendBronzeEvent(
    dbStore,
    'messaging_event',
    {
      action: 'approval_webhook_decided',
      approvalId: approval.id,
      decision,
      resultingStatus: approval.status,
      approverUserId: approverUser.id,
      via: 'whatsapp_sms_webhook'
    },
    approverUser,
    { source: 'api/messaging' }
  );

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'messaging';
  req.auditEvent.action = 'MESSAGING_APPROVAL_WEBHOOK';
  req.auditEvent.details = `1-tap ${decision} on ${approval.id} by ${approverUser.username}`;

  return res.json({
    success: true,
    decision,
    approval,
    requisition: updatedRequisition
  });
});

export default router;
