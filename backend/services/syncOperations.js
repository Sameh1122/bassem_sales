import crypto from 'crypto';
import { isAdminRole } from '../middleware/auth.js';
import { canUserAccessChiller, getSupervisedAgentIdSet, haversineKm, parseNumericValue } from './chillerHelpers.js';
import { appendBronzeEvent } from './dataLake.js';
import {
  round2,
  findSku,
  isSkuActive,
  normalizeUom,
  normalizeChannel,
  resolveLockedUnitPrice,
  evaluateCartPricing,
  buildEgyptEtaTlvQr,
  generateInvoiceNumber,
  generateEtaUuid,
  DEFAULT_SELLER_NAME,
  DEFAULT_SELLER_TRN
} from './pricingEngine.js';
import {
  checkVanStockAvailability,
  deductVanStockForOrder,
  getOrCreateSkuStock,
  recomputeClosingPieces
} from './vanStockService.js';

const FORM_RESPONSE_ROLES = new Set(['owner', 'admin', 'regional_manager', 'supervisor', 'agent']);
const CONDITION_UPDATE_ROLES = new Set(['owner', 'admin', 'regional_manager', 'supervisor', 'technician']);
const COMMERCIAL_SYNC_ROLES = new Set(['owner', 'admin', 'regional_manager', 'supervisor', 'agent']);
const ALLOWED_CONDITIONS = ['Operational', 'Requires Maintenance', 'Scrap'];
const VALID_PAYMENT_METHODS = new Set(['cash', 'bank_transfer', 'cheque', 'check', 'pdc', 'pos_card', 'mobile_wallet']);
const VALID_RETURN_REASONS = new Set([
  'expired', 'near_expiry', 'damaged', 'damaged_transit', 'leaking', 'good_return', 'customer_refusal', 'quality_defect'
]);
const BAD_STOCK_REASONS = new Set(['expired', 'near_expiry', 'damaged', 'damaged_transit', 'leaking', 'quality_defect']);
const VALID_NO_ORDER_REASONS = new Set([
  'shop_closed', 'owner_absent', 'overstocked', 'sufficient_stock', 'price_objection', 'credit_blocked', 'credit_hold', 'competitor_promo', 'other'
]);

function isPresentCoord(val) {
  return val !== undefined && val !== null && String(val).trim() !== '';
}

export function normalizeAttachments(attachments) {
  if (!Array.isArray(attachments)) return [];
  const normalized = [];
  for (const item of attachments) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed) normalized.push(trimmed);
      continue;
    }
    if (item && typeof item === 'object') {
      const url = typeof item.url === 'string' ? item.url.trim() : '';
      if (!url) continue;
      const entry = { url };
      if (typeof item.filename === 'string' && item.filename.trim()) {
        entry.filename = item.filename.trim().slice(0, 255);
      }
      if (item.watermark && typeof item.watermark === 'object') {
        const wm = item.watermark;
        const lat = isPresentCoord(wm.lat) ? Number(wm.lat) : null;
        const lng = isPresentCoord(wm.lng) ? Number(wm.lng) : null;
        entry.watermark = {
          capturedAt: typeof wm.capturedAt === 'string' && wm.capturedAt.trim()
            ? wm.capturedAt.trim().slice(0, 64)
            : null,
          lat: lat !== null && Number.isFinite(lat) && lat >= -90 && lat <= 90 ? lat : null,
          lng: lng !== null && Number.isFinite(lng) && lng >= -180 && lng <= 180 ? lng : null,
          agentName: typeof wm.agentName === 'string' && wm.agentName.trim()
            ? wm.agentName.trim().slice(0, 120)
            : null,
          chillerCode: typeof wm.chillerCode === 'string' && wm.chillerCode.trim()
            ? wm.chillerCode.trim().slice(0, 80)
            : null
        };
      }
      normalized.push(entry);
    }
  }
  return normalized;
}

export function computeGeofence(rawLat, rawLng, chiller) {
  const hasLat = isPresentCoord(rawLat);
  const hasLng = isPresentCoord(rawLng);

  if (!hasLat && !hasLng) {
    return {
      ok: true,
      checkInLat: null,
      checkInLng: null,
      checkInDistanceM: null,
      geofenceVerified: null
    };
  }

  if (hasLat !== hasLng) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Both checkInLat and checkInLng must be provided together'
    };
  }

  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Invalid checkInLat or checkInLng: must be finite WGS84 coordinates (lat [-90, 90], lng [-180, 180])'
    };
  }

  let checkInDistanceM = null;
  let geofenceVerified = null;

  if (chiller) {
    const chillerLat = Number(chiller.latitude);
    const chillerLng = Number(chiller.longitude);
    if (
      Number.isFinite(chillerLat) &&
      Number.isFinite(chillerLng) &&
      !(chillerLat === 0 && chillerLng === 0) &&
      chillerLat >= -90 && chillerLat <= 90 &&
      chillerLng >= -180 && chillerLng <= 180
    ) {
      checkInDistanceM = Math.round(haversineKm(lat, lng, chillerLat, chillerLng) * 1000);
      geofenceVerified = checkInDistanceM <= 100;
    }
  }

  return {
    ok: true,
    checkInLat: lat,
    checkInLng: lng,
    checkInDistanceM,
    geofenceVerified
  };
}

export function processFormResponseSubmission(store, user, payload) {
  if (!user || !FORM_RESPONSE_ROLES.has(user.role)) {
    return { ok: false, statusCode: 403, error: 'Access forbidden. Insufficient role permissions.' };
  }

  const body = payload && typeof payload === 'object' ? payload : {};
  const {
    form_id,
    chiller_code,
    customer_name,
    answers,
    attachments,
    checkInLat: camelLat,
    checkInLng: camelLng,
    check_in_lat: snakeLat,
    check_in_lng: snakeLng
  } = body;

  if (!form_id) {
    return { ok: false, statusCode: 400, error: 'form_id is required' };
  }

  const form = (store.forms || []).find(f => f.id === parseInt(form_id, 10));
  if (!form) {
    return { ok: false, statusCode: 404, error: 'Form not found' };
  }

  const cleanCode = (chiller_code || '').toString().trim();
  const cleanCust = (customer_name || '').toString().trim();
  const cleanCustLower = cleanCust.toLowerCase();

  const chiller = (store.chillers || []).find(c =>
    (cleanCode && (c.chiller_code || c.chillerCode) === cleanCode) ||
    (cleanCustLower && (c.customer_name || c.customerName || '').toLowerCase() === cleanCustLower)
  );

  if (user.role === 'agent') {
    const assignedAgents = form.assigned_agent_ids || [];
    if (assignedAgents.length > 0 && !assignedAgents.includes(user.agentId)) {
      return { ok: false, statusCode: 403, error: 'Access denied: You are not assigned to this form' };
    }

    const isAssigned = (store.assignments || []).some(as =>
      as.agent_id === user.agentId && (
        (cleanCode && as.chiller_code === cleanCode) ||
        (cleanCustLower && as.customer_name && as.customer_name.toLowerCase() === cleanCustLower)
      )
    );

    if (!isAssigned) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Access denied: Chiller or customer is not assigned to your territory'
      };
    }
  } else if (user.role === 'supervisor') {
    if (!chiller || !canUserAccessChiller(chiller, user, store)) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Access denied: Chiller or customer is outside your branch/team scope'
      };
    }
  }

  const rawLat = camelLat !== undefined ? camelLat : snakeLat;
  const rawLng = camelLng !== undefined ? camelLng : snakeLng;
  const geo = computeGeofence(rawLat, rawLng, chiller);
  if (!geo.ok) {
    return { ok: false, statusCode: geo.statusCode, error: geo.error };
  }

  const nowIso = new Date().toISOString();
  store.form_responses = store.form_responses || [];
  let newId = Date.now();
  while (store.form_responses.some(r => r.id === newId)) {
    newId += 1;
  }

  const agentId = user.role === 'agent' ? user.agentId : (user.id || 0);
  const agentName = user.name || user.username;

  const newResponse = {
    id: newId,
    form_id: form.id,
    form_title: form.title,
    chiller_code: cleanCode,
    customer_name: cleanCust,
    agent_id: agentId,
    agent_name: agentName,
    answers: (answers && typeof answers === 'object') ? answers : {},
    attachments: normalizeAttachments(attachments),
    status: 'submitted',
    admin_feedback: '',
    submitted_at: nowIso,
    reviewed_at: null,
    reviewed_by: null,
    check_in_lat: geo.checkInLat,
    check_in_lng: geo.checkInLng,
    check_in_distance_m: geo.checkInDistanceM,
    geofence_verified: geo.geofenceVerified,
    checkInLat: geo.checkInLat,
    checkInLng: geo.checkInLng,
    checkInDistanceM: geo.checkInDistanceM,
    geofenceVerified: geo.geofenceVerified
  };

  store.form_responses.push(newResponse);
  if (chiller) {
    chiller.updated_at = nowIso;
  }

  return { ok: true, statusCode: 201, response: newResponse };
}

export function applyConditionUpdate(store, user, idParam, body) {
  if (!user || !CONDITION_UPDATE_ROLES.has(user.role)) {
    return { ok: false, statusCode: 403, error: 'Access forbidden. Insufficient role permissions.' };
  }

  const cleanId = String(idParam || '').trim();
  const chiller = (store.chillers || []).find(r =>
    String(r.id) === cleanId ||
    (r.chiller_code || r.chillerCode || '').toLowerCase() === cleanId.toLowerCase()
  );

  if (!chiller) {
    return { ok: false, statusCode: 404, error: 'Chiller not found' };
  }

  if ((user.role === 'supervisor' || user.role === 'technician') && !canUserAccessChiller(chiller, user, store)) {
    return { ok: false, statusCode: 403, error: 'Access denied: Chiller is outside your assigned scope' };
  }

  const payload = body && typeof body === 'object' ? body : {};
  const condition = typeof payload.condition === 'string' ? payload.condition.trim() : '';
  if (!ALLOWED_CONDITIONS.includes(condition)) {
    return {
      ok: false,
      statusCode: 400,
      error: `Invalid condition. Must be one of: ${ALLOWED_CONDITIONS.join(', ')}`
    };
  }

  const rawNotes = typeof payload.notes === 'string' ? payload.notes.trim().slice(0, 500) : '';
  const previousCondition = chiller.condition || 'Operational';
  const chillerCode = chiller.chiller_code || chiller.chillerCode || String(chiller.id);
  const nowIso = new Date().toISOString();

  chiller.condition = condition;
  chiller.condition_updated_at = nowIso;
  chiller.updated_at = nowIso;
  chiller.condition_updated_by = user.email || user.username || 'system';
  if (rawNotes) {
    chiller.condition_notes = rawNotes;
  }

  if (typeof chiller.raw_data_json === 'string' && chiller.raw_data_json.trim()) {
    try {
      const parsedRaw = JSON.parse(chiller.raw_data_json);
      if (parsedRaw && typeof parsedRaw === 'object') {
        if (Object.prototype.hasOwnProperty.call(parsedRaw, 'Condiiton')) parsedRaw['Condiiton'] = condition;
        if (Object.prototype.hasOwnProperty.call(parsedRaw, 'Condition')) parsedRaw['Condition'] = condition;
        chiller.raw_data_json = JSON.stringify(parsedRaw);
      }
    } catch (_) {}
  } else if (chiller.rawData && typeof chiller.rawData === 'object') {
    if (Object.prototype.hasOwnProperty.call(chiller.rawData, 'Condiiton')) chiller.rawData['Condiiton'] = condition;
    if (Object.prototype.hasOwnProperty.call(chiller.rawData, 'Condition')) chiller.rawData['Condition'] = condition;
  }

  const auditEvent = {
    category: 'chiller',
    action: 'CHILLER_CONDITION_UPDATED',
    details: `Chiller '${chillerCode}' condition changed from '${previousCondition}' to '${condition}'`,
    metadata: {
      chillerId: chiller.id,
      chillerCode,
      previousCondition,
      newCondition: condition,
      notes: rawNotes || null
    }
  };

  return { ok: true, statusCode: 200, chiller, auditEvent };
}

// ==========================================
// Sprint 37 (v7.0) — Offline Commercial Sync Operations
// ==========================================

function findChillerRecord(store, chillerCode) {
  const target = (chillerCode ?? '').toString().trim().toLowerCase();
  if (!target) return null;
  return (store.chillers || []).find(
    c => (c.chiller_code || c.chillerCode || '').toString().trim().toLowerCase() === target
  ) || null;
}

function findCreditAccountRecord(store, { customerCode, chillerCode, customerName }) {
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

function deductFifoFromAccount(account, amount, nowIso) {
  if (!account || amount <= 0) return;
  const prevBalance = round2(Math.max(0, Number(account.currentBalance) || 0));
  account.currentBalance = round2(Math.max(0, prevBalance - amount));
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
}

function canSupervisorManageAgentById(store, user, agentId) {
  if (isAdminRole(user)) return true;
  if (!user || user.role !== 'supervisor') return false;
  const numId = Number(agentId);
  if (!Number.isFinite(numId) || numId <= 0) return false;
  const supervised = getSupervisedAgentIdSet(user);
  if (supervised.has(numId)) return true;
  const agentObj = (store.agents || []).find(a => Number(a.id) === numId) ||
    (store.users || []).find(u => Number(u.agent_id) === numId);
  if (!agentObj) return false;
  const uBranch = (user.branch || '').toString().trim().toLowerCase();
  const aBranch = (agentObj.branch || '').toString().trim().toLowerCase();
  return Boolean(uBranch && aBranch && aBranch === uBranch);
}

function invoiceBelongsToCustomer(inv, { customerCode, chillerCode }) {
  if (!inv) return false;
  const cc = (customerCode || '').toString().trim().toLowerCase();
  const ch = (chillerCode || '').toString().trim().toLowerCase();
  const invCc = (inv.customerCode || '').toString().trim().toLowerCase();
  const invCh = (inv.chillerCode || '').toString().trim().toLowerCase();
  if (!cc && !ch) return false;
  if (cc && invCc && invCc !== cc) return false;
  if (ch && invCh && invCh !== ch) return false;
  return Boolean((cc && invCc === cc) || (ch && invCh === ch));
}

function canUserAccessInvoice(inv, user, store) {
  if (!inv || !user) return false;
  if (isAdminRole(user)) return true;
  if (user.role === 'agent') {
    if (user.agentId != null && inv.agentId != null && Number(inv.agentId) === Number(user.agentId)) return true;
    const chiller = findChillerRecord(store, inv.chillerCode);
    return chiller ? canUserAccessChiller(chiller, user, store) : false;
  }
  if (user.role === 'supervisor') {
    const ub = (user.branch || '').toString().trim().toLowerCase();
    const supervised = getSupervisedAgentIdSet(user);
    if (ub && inv.branch && inv.branch.toString().trim().toLowerCase() === ub) return true;
    if (inv.agentId != null && supervised.has(Number(inv.agentId))) return true;
    const chiller = findChillerRecord(store, inv.chillerCode);
    return chiller ? canUserAccessChiller(chiller, user, store) : false;
  }
  return false;
}

function allocatePaymentFifo(store, { customerCode, chillerCode, invoiceId, amount, nowIso }) {
  const invoices = store.invoices || [];
  let remaining = round2(Math.max(0, amount));
  const apply = (inv) => {
    if (!inv || remaining <= 0) return;
    const curRem = round2(Math.max(0, Number(inv.remainingAmount ?? inv.balanceDue ?? inv.grandTotal) || 0));
    if (curRem <= 0) return;
    const applied = round2(Math.min(curRem, remaining));
    inv.paidAmount = round2((Number(inv.paidAmount) || 0) + applied);
    inv.remainingAmount = round2(Math.max(0, curRem - applied));
    inv.balanceDue = inv.remainingAmount;
    inv.status = inv.remainingAmount <= 0 ? 'paid' : (inv.paidAmount > 0 ? 'partial' : 'open');
    inv.updatedAt = nowIso;
    remaining = round2(Math.max(0, remaining - applied));
  };

  if (invoiceId) {
    const direct = invoices.find(i => i.id === invoiceId || i.invoiceNumber === invoiceId);
    if (direct && invoiceBelongsToCustomer(direct, { customerCode, chillerCode })) apply(direct);
  }
  if (remaining > 0 && (customerCode || chillerCode)) {
    const cc = (customerCode || '').toLowerCase();
    const ch = (chillerCode || '').toLowerCase();
    const openInvoices = invoices
      .filter(i => {
        if (i.status === 'paid' || (Number(i.remainingAmount ?? i.balanceDue) || 0) <= 0) return false;
        return (cc && (i.customerCode || '').toLowerCase() === cc) || (ch && (i.chillerCode || '').toLowerCase() === ch);
      })
      .sort((a, b) => Date.parse(a.issuedAt || 0) - Date.parse(b.issuedAt || 0));
    for (const inv of openInvoices) {
      if (remaining <= 0) break;
      apply(inv);
    }
  }
}

export function processOrderCreation(store, user, payload) {
  if (!user || !COMMERCIAL_SYNC_ROLES.has(user.role)) {
    return { ok: false, statusCode: 403, error: 'Access forbidden. Insufficient role permissions for orders.' };
  }

  const body = payload && typeof payload === 'object' ? payload : {};
  const cleanChillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim();
  if (!cleanChillerCode) {
    return { ok: false, statusCode: 400, error: 'chillerCode is required.' };
  }

  const chiller = findChillerRecord(store, cleanChillerCode);
  const cleanCustomerCode = (body.customerCode ?? body.customer_code ?? chiller?.customer_code ?? '').toString().trim();
  const cleanCustomerName = (body.customerName ?? body.customer_name ?? chiller?.customer_name ?? '').toString().trim();
  const cleanBranch = (body.branch ?? chiller?.branch ?? user.branch ?? '').toString().trim();
  const channel = normalizeChannel(body.channel ?? chiller?.customer_type ?? 'traditional_trade');
  const paymentTerms = (body.paymentTerms ?? body.payment_terms ?? 'credit').toString().trim().toLowerCase();

  const accessTarget = chiller || {
    chiller_code: cleanChillerCode,
    customer_name: cleanCustomerName,
    branch: cleanBranch
  };
  if (!canUserAccessChiller(accessTarget, user, store)) {
    return { ok: false, statusCode: 403, error: 'Access forbidden. Chiller is outside your assigned territory.' };
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    return { ok: false, statusCode: 400, error: 'items must be a non-empty array.' };
  }

  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const posmCompliant = body.posmCompliant === undefined ? true : Boolean(body.posmCompliant);

  // Server-authoritative locked pricing (ignores client unitPrice/totalAmount)
  const pricing = evaluateCartPricing(store, {
    channel,
    branch: cleanBranch || 'ALL',
    items: rawItems,
    posmCompliant,
    priceOverrideMap: null,
    nowMs
  });
  if (pricing.error) {
    return { ok: false, statusCode: pricing.statusCode || 400, error: pricing.error };
  }

  // Hard Credit-Hold Gate (409 CREDIT_HOLD_BLOCKED)
  const creditAccount = findCreditAccountRecord(store, {
    customerCode: cleanCustomerCode,
    chillerCode: cleanChillerCode,
    customerName: cleanCustomerName
  });
  let creditOverrideApproval = null;

  if (creditAccount && pricing.grandTotal > 0) {
    const currentBalance = round2(Math.max(0, Number(creditAccount.currentBalance) || 0));
    const creditLimit = round2(Math.max(0, Number(creditAccount.creditLimit) || 0));
    const overdue90Plus = round2(Math.max(0, Number(creditAccount.agingBuckets?.['90+']) || 0));
    const projectedExposure = round2(currentBalance + pricing.grandTotal);
    const isManualHold = creditAccount.manualCreditHold === true;
    const isOverLimit = creditLimit > 0 && projectedExposure > creditLimit;
    const isOverdue90 = overdue90Plus > 0;
    const isCash = paymentTerms === 'cash';

    if (isManualHold || (!isCash && (isOverLimit || isOverdue90))) {
      const releaseId = (
        body.creditOverrideApprovalId ??
        body.credit_override_approval_id ??
        body.creditHoldReleaseId ??
        body.credit_hold_release_id ??
        ''
      ).toString().trim();

      if (!releaseId) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: 'CREDIT_HOLD_BLOCKED',
          error: `Order blocked: outlet '${creditAccount.customerName || creditAccount.customerCode}' is on credit hold.`,
          details: {
            customerCode: creditAccount.customerCode,
            currentBalance,
            creditLimit,
            orderAmount: pricing.grandTotal,
            projectedExposure,
            overdue90Plus,
            manualCreditHold: isManualHold
          }
        };
      }

      const apr = (store.approval_requests || []).find(a => a.id === releaseId);
      const effectiveCustomerCode = (creditAccount.customerCode || cleanCustomerCode || '').toString().trim().toLowerCase();
      const effectiveChillerCode = cleanChillerCode.toLowerCase();
      const meta = apr?.entityMeta || {};
      const maxApproved = apr ? parseNumericValue(meta.approvedMaxOrderAmount) : null;

      let invalidReason = null;
      if (!apr) {
        invalidReason = 'Credit hold release approval not found.';
      } else if (apr.requestType !== 'credit_hold_release') {
        invalidReason = 'Approval request is not of type credit_hold_release.';
      } else if (apr.status !== 'approved') {
        invalidReason = `Approval request status is '${apr.status}', not 'approved'.`;
      } else if (apr.consumedAt || apr.consumedByOrderId) {
        invalidReason = 'Credit hold release approval has already been consumed.';
      } else if (apr.expiresAt && Number.isFinite(Date.parse(apr.expiresAt)) && Date.parse(apr.expiresAt) <= nowMs) {
        invalidReason = 'Credit hold release approval has expired.';
      } else if (meta.chillerCode && effectiveChillerCode && meta.chillerCode.toString().trim().toLowerCase() !== effectiveChillerCode) {
        invalidReason = 'Credit hold release approval does not match this chillerCode.';
      } else if (meta.customerCode && effectiveCustomerCode && meta.customerCode.toString().trim().toLowerCase() !== effectiveCustomerCode) {
        invalidReason = 'Credit hold release approval does not match this customerCode.';
      } else if (maxApproved !== null && maxApproved > 0 && pricing.grandTotal > maxApproved) {
        invalidReason = `Order total (${pricing.grandTotal}) exceeds approved max release amount (${maxApproved}).`;
      }

      if (invalidReason) {
        return {
          ok: false,
          statusCode: 403,
          errorCode: 'CREDIT_OVERRIDE_INVALID',
          error: invalidReason
        };
      }
      creditOverrideApproval = apr;
    }
  }

  // Live Van Stock Gate (409 INSUFFICIENT_VAN_STOCK)
  const orderType = (body.orderType ?? body.order_type ?? 'presale').toString().trim().toLowerCase();
  const shouldDeductVanStock = orderType === 'van_sale' || body.deductVanStock === true;
  const hasExplicitAgentId = body.agentId !== undefined && body.agentId !== null && String(body.agentId).trim() !== '';
  const resolvedAgentId = user.role === 'agent'
    ? (user.agentId ?? null)
    : (hasExplicitAgentId ? Number(body.agentId) : (user.agentId ?? null));

  if (user.role === 'supervisor' && hasExplicitAgentId) {
    if (!canSupervisorManageAgentById(store, user, resolvedAgentId)) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Access forbidden. Target agentId is outside your supervised team or branch.'
      };
    }
  }

  if (shouldDeductVanStock && pricing.items.length > 0) {
    const vanAgentId = resolvedAgentId ?? user.id;
    const stockCheck = checkVanStockAvailability(store, vanAgentId, pricing.items);
    if (!stockCheck.ok) {
      return {
        ok: false,
        statusCode: 409,
        errorCode: 'INSUFFICIENT_VAN_STOCK',
        error: `Insufficient van stock for SKU '${stockCheck.shortage.skuCode}': requested ${stockCheck.shortage.requestedPieces} pcs, available ${stockCheck.shortage.availablePieces} pcs.`,
        details: stockCheck.shortage
      };
    }
  }

  const resolvedCustomerCode = cleanCustomerCode || creditAccount?.customerCode || chiller?.chiller_code || cleanChillerCode;
  const orderId = `ord_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  const order = {
    id: orderId,
    orderType,
    vanStockDeducted: false,
    chillerCode: chiller?.chiller_code || cleanChillerCode,
    customerCode: resolvedCustomerCode,
    customerName: cleanCustomerName || creditAccount?.customerName || resolvedCustomerCode,
    branch: cleanBranch,
    channel: pricing.channel,
    paymentTerms,
    priceListId: pricing.priceListId,
    userId: user.id,
    agentId: resolvedAgentId,
    agentName: user.name || user.username || user.email,
    items: pricing.items,
    lineCount: pricing.lineCount,
    totalCases: pricing.totalCases,
    grossAmount: pricing.grossAmount,
    onInvoiceDiscount: pricing.onInvoiceDiscount,
    promoDiscount: pricing.onInvoiceDiscount,
    focValue: pricing.focValue,
    netSalesValue: pricing.netSalesValue,
    netBeforeTax: pricing.netSalesValue,
    vatAmount: pricing.vatAmount,
    grandTotal: pricing.grandTotal,
    totalAmount: pricing.grandTotal,
    totalCogs: pricing.totalCogs,
    grossMargin: pricing.grossMargin,
    grossMarginPct: pricing.grossMarginPct,
    appliedPromoIds: pricing.appliedPromoIds,
    appliedPromos: pricing.appliedPromos,
    ...(creditOverrideApproval ? { creditHoldBypassApprovalId: creditOverrideApproval.id } : {}),
    posmCompliant,
    invoiceId: null,
    invoiceNumber: null,
    syncedOffline: true,
    createdAt: nowIso
  };

  if (shouldDeductVanStock && pricing.items.length > 0) {
    const vanAgentId = resolvedAgentId ?? user.id;
    const deduction = deductVanStockForOrder(store, vanAgentId, pricing.items, nowIso);
    if (deduction.ok) {
      order.vanStockDeducted = true;
      order.vanStockDeduction = deduction.deducted;
    }
  }

  if (creditOverrideApproval) {
    creditOverrideApproval.consumedAt = nowIso;
    creditOverrideApproval.consumedByOrderId = order.id;
  }

  store.invoices = store.invoices || [];
  let invoice = null;
  if (order.grandTotal > 0) {
    const invoiceNumber = generateInvoiceNumber(store, now);
    const termsDays = paymentTerms === 'cash' ? 0 : (Number(pricing.paymentTermsDays) || 14);
    const dueDateIso = new Date(nowMs + termsDays * 86400000).toISOString();
    const etaQrPayload = buildEgyptEtaTlvQr({
      sellerName: DEFAULT_SELLER_NAME,
      trn: DEFAULT_SELLER_TRN,
      timestampIso: nowIso,
      grandTotal: order.grandTotal,
      vatAmount: order.vatAmount
    });
    invoice = {
      id: `inv_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      invoiceNumber,
      orderId: order.id,
      chillerCode: order.chillerCode,
      customerCode: order.customerCode,
      customerName: order.customerName,
      branch: order.branch,
      agentId: order.agentId,
      currency: 'EGP',
      grossAmount: order.grossAmount,
      promoDiscount: order.onInvoiceDiscount,
      creditNoteApplied: 0,
      netBeforeTax: order.netSalesValue,
      vatAmount: order.vatAmount,
      grandTotal: order.grandTotal,
      paidAmount: 0,
      remainingAmount: order.grandTotal,
      balanceDue: order.grandTotal,
      status: 'open',
      etaInvoiceMeta: {
        etaUuid: generateEtaUuid(),
        taxRegistrationNumber: DEFAULT_SELLER_TRN,
        sellerName: DEFAULT_SELLER_NAME,
        issuedAtIso: nowIso,
        grandTotal: order.grandTotal,
        vatAmount: order.vatAmount,
        tlvBase64Qr: etaQrPayload,
        status: 'generated'
      },
      issuedAt: nowIso,
      dueDate: dueDateIso
    };
    store.invoices.push(invoice);
    order.invoiceId = invoice.id;
    order.invoiceNumber = invoice.invoiceNumber;

    if (creditAccount && paymentTerms !== 'cash') {
      creditAccount.currentBalance = round2((Number(creditAccount.currentBalance) || 0) + order.grandTotal);
      if (!creditAccount.agingBuckets) {
        creditAccount.agingBuckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
      }
      creditAccount.agingBuckets['0-30'] = round2((Number(creditAccount.agingBuckets['0-30']) || 0) + order.grandTotal);
      creditAccount.updatedAt = nowIso;
    }
  }

  store.orders = store.orders || [];
  store.orders.push(order);

  appendBronzeEvent(
    store,
    'order_event',
    {
      action: 'order_created_sync',
      orderId: order.id,
      invoiceId: order.invoiceId,
      chillerCode: order.chillerCode,
      grandTotal: order.grandTotal
    },
    user,
    { source: 'api/sync/batch' }
  );

  return { ok: true, statusCode: 201, order, invoice };
}

export function processSalesReturn(store, user, payload) {
  if (!user || !COMMERCIAL_SYNC_ROLES.has(user.role)) {
    return { ok: false, statusCode: 403, error: 'Access forbidden. Insufficient role permissions for returns.' };
  }

  const body = payload && typeof payload === 'object' ? payload : {};
  const cleanChillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim();
  if (!cleanChillerCode) {
    return { ok: false, statusCode: 400, error: 'chillerCode is required for sales return.' };
  }

  const chiller = findChillerRecord(store, cleanChillerCode);
  const accessTarget = chiller || {
    chiller_code: cleanChillerCode,
    customer_name: body.customerName || '',
    branch: body.branch || user.branch || ''
  };
  if (!canUserAccessChiller(accessTarget, user, store)) {
    return { ok: false, statusCode: 403, error: 'Access forbidden. Chiller is outside your assigned territory.' };
  }

  const reasonCode = (body.reasonCode ?? body.reason_code ?? 'damaged').toString().trim().toLowerCase();
  if (!VALID_RETURN_REASONS.has(reasonCode)) {
    return { ok: false, statusCode: 400, error: `Invalid return reasonCode '${reasonCode}'.` };
  }

  const rawStockType = (body.stockType ?? body.stock_type ?? '').toString().trim().toLowerCase();
  const stockType = (rawStockType === 'good' || rawStockType === 'bad')
    ? rawStockType
    : (BAD_STOCK_REASONS.has(reasonCode) ? 'bad' : 'good');

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    return { ok: false, statusCode: 400, error: 'items must be a non-empty array for sales return.' };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const branch = (body.branch ?? chiller?.branch ?? user.branch ?? 'Unassigned').toString().trim();
  const channel = normalizeChannel(body.channel ?? chiller?.customer_type ?? 'traditional_trade');
  const hasExplicitAgentId = body.agentId !== undefined && body.agentId !== null && String(body.agentId).trim() !== '';
  const resolvedAgentId = user.role === 'agent'
    ? (user.agentId ?? user.id)
    : (hasExplicitAgentId ? Number(body.agentId) : (user.agentId ?? user.id));

  if (user.role === 'supervisor' && hasExplicitAgentId) {
    if (!canSupervisorManageAgentById(store, user, resolvedAgentId)) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Access forbidden. Target agentId is outside your supervised team or branch.'
      };
    }
  }

  const customerCode = (body.customerCode ?? chiller?.customer_code ?? cleanChillerCode).toString().trim();
  const invoiceIdRaw = (body.invoiceId ?? body.invoice_id ?? '').toString().trim();
  const linkedInvoice = invoiceIdRaw
    ? (store.invoices || []).find(i => i.id === invoiceIdRaw || i.invoiceNumber === invoiceIdRaw) || null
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
      return {
        ok: false,
        statusCode: 403,
        error: 'Access forbidden. Linked invoice does not belong to this customer or outlet.'
      };
    }
  }

  const resolvedItems = [];
  let rawCreditNoteAmount = 0;

  for (const raw of rawItems) {
    const skuCode = (raw?.skuCode ?? raw?.sku_code ?? raw?.sku ?? '').toString().trim();
    const qty = Number(parseNumericValue(raw?.qty ?? raw?.quantity));
    if (!skuCode || !Number.isFinite(qty) || qty <= 0) {
      return { ok: false, statusCode: 400, error: 'Each return item requires valid skuCode and qty > 0.' };
    }
    const sku = findSku(store, skuCode);
    if (!sku || !isSkuActive(sku)) {
      return { ok: false, statusCode: 400, error: `Unknown or inactive SKU '${skuCode}'.` };
    }
    const uom = normalizeUom(raw?.uom, 'piece');
    if (!uom) {
      return { ok: false, statusCode: 400, error: `Invalid UOM '${raw?.uom}' for SKU '${sku.skuCode}'.` };
    }
    const factor = Number(sku.uomConversions?.[uom]) || 1;
    const basePieces = Math.round(qty * factor);
    const priceInfo = resolveLockedUnitPrice(store, sku, uom, channel, branch, now.getTime());
    const unitPrice = priceInfo.unitPrice ?? round2((Number(sku.baseListPrice) || 0) * factor);
    const lineTotal = round2(qty * unitPrice);
    rawCreditNoteAmount = round2(rawCreditNoteAmount + lineTotal);

    resolvedItems.push({
      skuCode: sku.skuCode,
      skuName: sku.nameEn || sku.name || sku.skuCode,
      uom,
      qty,
      basePieces,
      unitPrice,
      lineTotal
    });
  }

  // Update Van Stock: good returns re-enter sellable closingPieces ONLY for admin/supervisor;
  // agents flag pendingGoodStockVerification to prevent unverified self-inflation of sellable stock.
  // Bad returns are quarantined in rtvBadPieces ONLY.
  const canDirectlyRestockGood = isAdminRole(user) || user.role === 'supervisor';
  let pendingGoodStockVerification = false;
  for (const item of resolvedItems) {
    const stockEntry = getOrCreateSkuStock(store, resolvedAgentId, item.skuCode, nowIso);
    if (stockType === 'good') {
      if (canDirectlyRestockGood) {
        stockEntry.rtvGoodPieces = Math.round((Number(stockEntry.rtvGoodPieces) || 0) + item.basePieces);
      } else {
        stockEntry.rtvGoodPendingPieces = Math.round((Number(stockEntry.rtvGoodPendingPieces) || 0) + item.basePieces);
        pendingGoodStockVerification = true;
      }
    } else {
      stockEntry.rtvBadPieces = Math.round((Number(stockEntry.rtvBadPieces) || 0) + item.basePieces);
    }
    recomputeClosingPieces(stockEntry);
    stockEntry.updatedAt = nowIso;
  }

  // Cap creditNoteAmount against linkedInvoice.grandTotal when linkedInvoice is present
  const maxInvoiceCredit = linkedInvoice
    ? round2(Math.max(0, (Number(linkedInvoice.grandTotal) || 0) - (Number(linkedInvoice.creditNoteApplied) || 0)))
    : rawCreditNoteAmount;
  const creditNoteAmount = linkedInvoice
    ? round2(Math.min(rawCreditNoteAmount, maxInvoiceCredit))
    : rawCreditNoteAmount;

  // Auto-issue Credit Note and deduct from AR
  const ymd = nowIso.slice(0, 10).replace(/-/g, '');
  store.sales_returns = store.sales_returns || [];
  const seq = String(store.sales_returns.length + 1).padStart(4, '0');
  const returnNumber = `RTV-${ymd}-${seq}`;
  const creditNoteNumber = `CN-${ymd}-${seq}`;

  const creditAccount = findCreditAccountRecord(store, {
    customerCode,
    chillerCode: cleanChillerCode,
    customerName: body.customerName || chiller?.customer_name
  });
  if (creditAccount && creditNoteAmount > 0) {
    deductFifoFromAccount(creditAccount, creditNoteAmount, nowIso);
  }

  if (linkedInvoice && creditNoteAmount > 0) {
    const curRem = round2(Math.max(0, Number(linkedInvoice.remainingAmount ?? linkedInvoice.balanceDue ?? linkedInvoice.grandTotal) || 0));
    const applied = round2(Math.min(curRem, creditNoteAmount));
    linkedInvoice.creditNoteApplied = round2((Number(linkedInvoice.creditNoteApplied) || 0) + applied);
    linkedInvoice.remainingAmount = round2(Math.max(0, curRem - applied));
    linkedInvoice.balanceDue = linkedInvoice.remainingAmount;
    linkedInvoice.status = linkedInvoice.remainingAmount <= 0
      ? 'paid'
      : ((Number(linkedInvoice.paidAmount) || 0) > 0 || linkedInvoice.creditNoteApplied > 0 ? 'partial' : 'open');
    linkedInvoice.updatedAt = nowIso;
  }

  const returnRecord = {
    id: `rtv_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    returnNumber,
    creditNoteNumber,
    invoiceId: linkedInvoice?.id || (invoiceIdRaw || null),
    orderId: body.orderId || null,
    chillerCode: chiller?.chiller_code || cleanChillerCode,
    customerCode,
    customerName: body.customerName || chiller?.customer_name || customerCode,
    agentId: resolvedAgentId,
    branch,
    stockType,
    pendingGoodStockVerification,
    reasonCode,
    items: resolvedItems,
    creditNoteAmount,
    arDeducted: Boolean(creditAccount && creditNoteAmount > 0),
    syncedOffline: true,
    createdAt: nowIso
  };

  store.sales_returns.push(returnRecord);

  appendBronzeEvent(
    store,
    'van_sales_event',
    {
      action: 'sales_return_sync',
      returnId: returnRecord.id,
      stockType,
      creditNoteAmount
    },
    user,
    { source: 'api/sync/batch' }
  );

  return { ok: true, statusCode: 201, salesReturn: returnRecord };
}

export function processPaymentCollection(store, user, payload) {
  if (!user || !COMMERCIAL_SYNC_ROLES.has(user.role)) {
    return { ok: false, statusCode: 403, error: 'Access forbidden. Insufficient role permissions for collections.' };
  }

  const body = payload && typeof payload === 'object' ? payload : {};
  const amount = round2(Number(parseNumericValue(body.amount)));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, statusCode: 400, error: 'amount must be a positive number.' };
  }

  const paymentMethod = (body.paymentMethod ?? body.payment_method ?? 'cash').toString().trim().toLowerCase();
  if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
    return { ok: false, statusCode: 400, error: `Invalid paymentMethod '${paymentMethod}'.` };
  }

  const chillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim();
  const customerCode = (body.customerCode ?? body.customer_code ?? chillerCode).toString().trim();
  const customerName = (body.customerName ?? body.customer_name ?? '').toString().trim();
  if (!customerCode && !chillerCode) {
    return { ok: false, statusCode: 400, error: 'customerCode or chillerCode is required.' };
  }

  const isPdc = paymentMethod === 'cheque' || paymentMethod === 'check' || paymentMethod === 'pdc';
  const chequeNumber = (body.chequeNumber ?? body.cheque_number ?? '').toString().trim() || null;
  const bankName = (body.bankName ?? body.bank_name ?? '').toString().trim() || null;
  const maturityDate = (body.maturityDate ?? body.maturity_date ?? '').toString().trim() || null;

  if (isPdc && (!chequeNumber || !bankName || !maturityDate)) {
    return {
      ok: false,
      statusCode: 400,
      error: 'PDC / cheque collections require chequeNumber, bankName, and maturityDate.'
    };
  }

  const nowIso = new Date().toISOString();
  const creditAccount = findCreditAccountRecord(store, { customerCode, chillerCode, customerName });
  const resolvedChillerCode = chillerCode || creditAccount?.chillerCode || '';
  const chiller = resolvedChillerCode ? findChillerRecord(store, resolvedChillerCode) : null;
  const resolvedCustomerCode = creditAccount?.customerCode || customerCode || resolvedChillerCode;
  // Authoritative branch comes from creditAccount/chiller first so client body.branch cannot spoof scoping
  const authBranch = (creditAccount?.branch ?? chiller?.branch ?? '').toString().trim();
  const branch = (authBranch || body.branch || user.branch || 'Unassigned').toString().trim();

  // Authoritative territory/branch authorization before modifying credit_accounts or invoices
  if (!isAdminRole(user)) {
    if (user.role === 'agent') {
      const ownsViaAgentId =
        creditAccount &&
        user.agentId != null &&
        creditAccount.agentId != null &&
        Number(creditAccount.agentId) === Number(user.agentId);
      const ownsViaChiller = chiller ? canUserAccessChiller(chiller, user, store) : false;
      if (!ownsViaAgentId && !ownsViaChiller) {
        return {
          ok: false,
          statusCode: 403,
          error: 'Access forbidden. Outlet is outside your assigned territory.'
        };
      }
    } else if (user.role === 'supervisor') {
      const ub = (user.branch || '').toString().trim().toLowerCase();
      const supervised = getSupervisedAgentIdSet(user);
      const inBranch = Boolean(ub && authBranch && authBranch.toLowerCase() === ub);
      const inTeam = creditAccount?.agentId != null && supervised.has(Number(creditAccount.agentId));
      const inChiller = chiller ? canUserAccessChiller(chiller, user, store) : false;
      if (!inBranch && !inTeam && !inChiller) {
        return {
          ok: false,
          statusCode: 403,
          error: 'Access forbidden. Outlet is outside your supervised branch.'
        };
      }
    }
  }

  // Verify body.invoiceId belongs to the scoped customerCode/chillerCode and caller territory
  const invoiceIdRaw = (body.invoiceId ?? body.invoice_id ?? '').toString().trim() || null;
  const matchedInv = invoiceIdRaw
    ? (store.invoices || []).find(i => i.id === invoiceIdRaw || i.invoiceNumber === invoiceIdRaw) || null
    : null;
  if (matchedInv) {
    if (
      !invoiceBelongsToCustomer(matchedInv, { customerCode: resolvedCustomerCode, chillerCode: resolvedChillerCode }) ||
      !canUserAccessInvoice(matchedInv, user, store)
    ) {
      return {
        ok: false,
        statusCode: 403,
        error: `Access forbidden. Invoice '${matchedInv.invoiceNumber || matchedInv.id}' does not belong to this customer or your territory.`
      };
    }
  }

  const resolvedAgentId = user.role === 'agent'
    ? (user.agentId ?? null)
    : (body.agentId != null ? Number(body.agentId) : (user.agentId ?? null));

  const collectionId = `col_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  let chequeRecord = null;

  const collection = {
    id: collectionId,
    accountId: creditAccount?.id || null,
    customerCode: resolvedCustomerCode,
    chillerCode: chiller?.chiller_code || resolvedChillerCode || null,
    customerName: customerName || creditAccount?.customerName || chiller?.customer_name || resolvedCustomerCode,
    branch,
    amount,
    paymentMethod: isPdc ? 'cheque' : paymentMethod,
    pdcStatus: isPdc ? 'pending' : null,
    chequeId: null,
    chequeNumber,
    bankName,
    maturityDate,
    reference: (body.reference ?? body.receiptNumber ?? '').toString().trim() || null,
    invoiceId: matchedInv?.id || invoiceIdRaw,
    collectedByUserId: user.id,
    collectedByAgentId: resolvedAgentId,
    agentId: resolvedAgentId,
    collectedByName: user.name || user.username || user.email,
    syncedOffline: true,
    createdAt: nowIso
  };

  if (isPdc) {
    // PDC Ledger Invariant: pending PDC increments pendingPdcAmount WITHOUT reducing currentBalance
    // and registers a pending cheque in store.pdc_cheques for treasury clearance/bounce workflow
    if (creditAccount) {
      creditAccount.pendingPdcAmount = round2((Number(creditAccount.pendingPdcAmount) || 0) + amount);
      creditAccount.updatedAt = nowIso;
    }
    store.pdc_cheques = store.pdc_cheques || [];
    chequeRecord = {
      id: `pdc_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      collectionId,
      accountId: creditAccount?.id || null,
      customerCode: collection.customerCode,
      customerName: collection.customerName,
      chillerCode: collection.chillerCode,
      branch: collection.branch,
      invoiceId: collection.invoiceId,
      invoiceNumber: matchedInv?.invoiceNumber || null,
      allocations: null,
      chequeNumber,
      bankName,
      maturityDate,
      amount,
      status: 'pending',
      collectedByUserId: user.id,
      collectedByAgentId: resolvedAgentId,
      collectedByName: collection.collectedByName,
      syncedOffline: true,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    store.pdc_cheques.push(chequeRecord);
    collection.chequeId = chequeRecord.id;
  } else {
    if (creditAccount) {
      deductFifoFromAccount(creditAccount, amount, nowIso);
    }
    allocatePaymentFifo(store, {
      customerCode: collection.customerCode,
      chillerCode: collection.chillerCode,
      invoiceId: collection.invoiceId,
      amount,
      nowIso
    });
  }

  store.collections = store.collections || [];
  store.collections.push(collection);

  appendBronzeEvent(
    store,
    'finance_event',
    {
      action: isPdc ? 'pdc_collected_sync' : 'payment_collected_sync',
      collectionId: collection.id,
      chequeId: chequeRecord?.id || null,
      amount,
      paymentMethod: collection.paymentMethod,
      pdcStatus: collection.pdcStatus
    },
    user,
    { source: 'api/sync/batch' }
  );

  return { ok: true, statusCode: 201, collection, ...(chequeRecord ? { cheque: chequeRecord } : {}) };
}

export function processNoOrderLog(store, user, payload) {
  if (!user || !COMMERCIAL_SYNC_ROLES.has(user.role)) {
    return { ok: false, statusCode: 403, error: 'Access forbidden. Insufficient role permissions for no-order logs.' };
  }

  const body = payload && typeof payload === 'object' ? payload : {};
  const chillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim();
  const reasonCode = (body.reasonCode ?? body.reason_code ?? '').toString().trim().toLowerCase();

  if (!chillerCode) {
    return { ok: false, statusCode: 400, error: 'chillerCode is required.' };
  }
  if (!VALID_NO_ORDER_REASONS.has(reasonCode)) {
    return {
      ok: false,
      statusCode: 400,
      error: `Invalid reasonCode '${reasonCode}'. Allowed: ${Array.from(VALID_NO_ORDER_REASONS).join(', ')}.`
    };
  }

  const chiller = findChillerRecord(store, chillerCode);
  const accessTarget = chiller || {
    chiller_code: chillerCode,
    customer_name: body.customerName || '',
    branch: body.branch || user.branch || ''
  };
  if (!canUserAccessChiller(accessTarget, user, store)) {
    return { ok: false, statusCode: 403, error: 'Access forbidden. Chiller is outside your assigned territory.' };
  }

  const rawLat = body.checkInLat ?? body.check_in_lat ?? body.lat;
  const rawLng = body.checkInLng ?? body.check_in_lng ?? body.lng;
  const geo = computeGeofence(rawLat, rawLng, chiller);
  if (!geo.ok) {
    return { ok: false, statusCode: geo.statusCode, error: geo.error };
  }

  const nowIso = new Date().toISOString();
  const log = {
    id: `nol_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    agentId: user.role === 'agent' ? (user.agentId ?? null) : (body.agentId ?? user.agentId ?? null),
    userId: user.id,
    chillerCode: chiller?.chiller_code || chillerCode,
    customerName: body.customerName || chiller?.customer_name || chillerCode,
    branch: (body.branch ?? chiller?.branch ?? user.branch ?? 'Unassigned').toString().trim(),
    visitDate: (body.visitDate ?? nowIso.slice(0, 10)).toString().trim().slice(0, 10),
    reasonCode,
    notes: (body.notes ?? '').toString().trim().slice(0, 500) || null,
    checkInLat: geo.checkInLat,
    checkInLng: geo.checkInLng,
    checkInDistanceM: geo.checkInDistanceM,
    geofenceVerified: geo.geofenceVerified,
    syncedOffline: true,
    createdAt: nowIso
  };

  store.no_order_logs = store.no_order_logs || [];
  store.no_order_logs.push(log);

  appendBronzeEvent(
    store,
    'no_order_event',
    {
      action: 'no_order_logged_sync',
      noOrderId: log.id,
      chillerCode: log.chillerCode,
      reasonCode: log.reasonCode,
      geofenceVerified: log.geofenceVerified
    },
    user,
    { source: 'api/sync/batch' }
  );

  return { ok: true, statusCode: 201, noOrderLog: log };
}
