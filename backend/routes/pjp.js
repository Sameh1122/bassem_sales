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
  haversineKm,
  parseNumericValue
} from '../services/chillerHelpers.js';
import { appendBronzeEvent } from '../services/dataLake.js';
import { normalizeChannel, round2 } from '../services/pricingEngine.js';

const router = express.Router();

const VALID_FREQUENCIES = new Set(['weekly', 'biweekly', 'biweekly_odd', 'biweekly_even', 'monthly']);
const VALID_NO_ORDER_REASONS = new Set([
  'shop_closed',
  'owner_absent',
  'overstocked',
  'sufficient_stock',
  'price_objection',
  'credit_blocked',
  'credit_hold',
  'competitor_promo',
  'other'
]);

function round1(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

function getTodayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Egypt FMCG 6-day workweek mapping:
 * Sat=1, Sun=2, Mon=3, Tue=4, Wed=5, Thu=6, Fri=7 (off-day)
 */
export function getEgyptDayOfWeek(dateStr) {
  const d = dateStr ? new Date(`${dateStr}T00:00:00Z`) : new Date();
  if (Number.isNaN(d.getTime())) return 1;
  const jsDay = d.getUTCDay(); // 0=Sun..6=Sat
  return jsDay === 6 ? 1 : jsDay + 2;
}

export function getIsoWeekNumber(dateStr) {
  const d = dateStr ? new Date(`${dateStr}T00:00:00Z`) : new Date();
  if (Number.isNaN(d.getTime())) return 1;
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
}

export function beatMatchesDate(beat, dateStr, overrideDayOfWeek = null) {
  if (!beat || beat.isActive === false) return false;
  const day = overrideDayOfWeek !== null && Number.isFinite(overrideDayOfWeek)
    ? overrideDayOfWeek
    : getEgyptDayOfWeek(dateStr);
  if (Number(beat.dayOfWeek) !== Number(day)) return false;

  const freq = (beat.frequency || 'weekly').toLowerCase();
  if (freq === 'weekly' || freq === 'biweekly') return true;
  const weekNum = getIsoWeekNumber(dateStr);
  if (freq === 'biweekly_odd') return weekNum % 2 === 1;
  if (freq === 'biweekly_even') return weekNum % 2 === 0;
  if (freq === 'monthly') {
    const dom = Number((dateStr || getTodayUtcDate()).slice(8, 10)) || 1;
    return dom <= 7;
  }
  return true;
}

function findChillerByCode(store, chillerCode) {
  const target = (chillerCode ?? '').toString().trim().toLowerCase();
  if (!target) return null;
  return (store.chillers || []).find(
    c => (c.chiller_code || c.chillerCode || '').toString().trim().toLowerCase() === target
  ) || null;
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

function normalizeStops(rawStops, fallbackStop = null) {
  let list = Array.isArray(rawStops) ? rawStops : [];
  if (list.length === 0 && fallbackStop && fallbackStop.chillerCode) {
    list = [fallbackStop];
  }
  const normalized = [];
  const seen = new Set();
  list.forEach((s, idx) => {
    const chillerCode = (s?.chillerCode ?? s?.chiller_code ?? '').toString().trim();
    const customerName = (s?.customerName ?? s?.customer_name ?? '').toString().trim();
    if (!chillerCode && !customerName) return;
    const key = (chillerCode || customerName).toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const seqNum = parseNumericValue(s?.sequence);
    normalized.push({
      chillerCode: chillerCode || `OUTLET-${idx + 1}`,
      customerName: customerName || chillerCode,
      channel: normalizeChannel(s?.channel ?? 'traditional_trade'),
      sequence: seqNum !== null && seqNum >= 1 ? Math.round(seqNum) : idx + 1,
      isMustVisit: Boolean(s?.isMustVisit ?? s?.is_must_visit ?? false)
    });
  });
  normalized.sort((a, b) => a.sequence - b.sequence);
  return normalized;
}

// ==========================================
// 1. PJP Beats CRUD (Day 1..6: Sat=1..Thu=6)
// ==========================================

router.get('/beats', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const rawAgentId = req.query.agentId !== undefined ? Number(req.query.agentId) : null;
  const branchParam = (req.query.branch ?? '').toString().trim().toLowerCase();
  const dayParam = req.query.dayOfWeek !== undefined ? Number(req.query.dayOfWeek) : null;

  let beats = [...(dbStore.pjp_beats || [])];

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      if (rawAgentId !== null && rawAgentId !== Number(req.user.agentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agents can only view their own PJP beats.'
        });
      }
      beats = beats.filter(b => Number(b.agentId) === Number(req.user.agentId));
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      const uBranch = (req.user.branch || '').toString().trim().toLowerCase();
      if (rawAgentId !== null && !supervised.has(rawAgentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Requested agent is outside your supervised team.'
        });
      }
      beats = beats.filter(b =>
        supervised.has(Number(b.agentId)) ||
        (uBranch && (b.branch || '').toString().trim().toLowerCase() === uBranch)
      );
    } else {
      beats = [];
    }
  }

  if (rawAgentId !== null && Number.isFinite(rawAgentId)) {
    beats = beats.filter(b => Number(b.agentId) === rawAgentId);
  }
  if (branchParam && branchParam !== 'all') {
    beats = beats.filter(b => (b.branch || '').toString().trim().toLowerCase() === branchParam);
  }
  if (dayParam !== null && Number.isFinite(dayParam)) {
    beats = beats.filter(b => Number(b.dayOfWeek) === dayParam);
  }

  beats.sort((a, b) => Number(a.agentId) - Number(b.agentId) || Number(a.dayOfWeek) - Number(b.dayOfWeek));

  return res.json({
    success: true,
    total: beats.length,
    beats
  });
});

router.post(
  '/beats',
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

    const dayOfWeek = Number(body.dayOfWeek ?? body.day_of_week);
    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 6) {
      return res.status(400).json({
        success: false,
        error: 'dayOfWeek must be an integer between 1 and 6 (Sat=1..Thu=6).'
      });
    }

    const frequency = (body.frequency ?? 'weekly').toString().trim().toLowerCase();
    if (!VALID_FREQUENCIES.has(frequency)) {
      return res.status(400).json({
        success: false,
        error: `Invalid frequency '${frequency}'. Allowed: weekly, biweekly, biweekly_odd, biweekly_even, monthly.`
      });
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
      ? ((body.branch ?? agentObj?.branch ?? req.user.branch ?? '').toString().trim() || 'Unassigned')
      : (authBranch || (req.user.branch ?? '').toString().trim() || 'Unassigned');

    const stops = normalizeStops(body.stops, body.chillerCode ? {
      chillerCode: body.chillerCode,
      customerName: body.customerName,
      channel: body.channel,
      sequence: body.sequence,
      isMustVisit: body.isMustVisit
    } : null);

    if (stops.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'At least one stop with chillerCode or customerName is required.'
      });
    }

    const nowIso = new Date().toISOString();
    const existing = dbStore.pjp_beats.find(
      b => Number(b.agentId) === agentId && Number(b.dayOfWeek) === dayOfWeek && b.isActive !== false
    );

    let beat;
    let statusCode = 201;
    if (existing && body.replaceExisting !== false) {
      statusCode = 200;
      existing.branch = branch;
      existing.frequency = frequency;
      existing.stops = stops;
      existing.isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;
      existing.updatedByUserId = req.user.id;
      existing.updatedAt = nowIso;
      beat = existing;
    } else {
      beat = {
        id: `pjp_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        agentId,
        agentName: agentObj?.name || agentObj?.username || `Agent #${agentId}`,
        branch,
        dayOfWeek,
        frequency,
        stops,
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
        createdByUserId: req.user.id,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      dbStore.pjp_beats.push(beat);
    }

    appendBronzeEvent(
      dbStore,
      'pjp_event',
      {
        action: statusCode === 201 ? 'beat_created' : 'beat_updated',
        beatId: beat.id,
        agentId: beat.agentId,
        branch: beat.branch,
        dayOfWeek: beat.dayOfWeek,
        frequency: beat.frequency,
        stopCount: beat.stops.length
      },
      req.user,
      { source: 'api/pjp/beats' }
    );

    req.auditEvent.category = 'pjp';
    req.auditEvent.action = statusCode === 201 ? 'PJP Beat Created' : 'PJP Beat Updated';
    req.auditEvent.details = `Agent #${agentId} Day ${dayOfWeek} (${beat.stops.length} stops)`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(statusCode).json({
      success: true,
      beat
    });
  }
);

router.put(
  '/beats/:id',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const beat = (dbStore.pjp_beats || []).find(b => b.id === req.params.id);
    if (!beat) {
      return res.status(404).json({ success: false, error: `PJP beat '${req.params.id}' not found.` });
    }
    if (!canSupervisorManageAgent(req.user, beat.agentId, beat.branch)) {
      return res.status(403).json({ success: false, error: 'Access forbidden for this beat.' });
    }

    const body = req.body || {};
    if (body.dayOfWeek !== undefined) {
      const dow = Number(body.dayOfWeek);
      if (!Number.isInteger(dow) || dow < 1 || dow > 6) {
        return res.status(400).json({ success: false, error: 'dayOfWeek must be 1..6.' });
      }
      beat.dayOfWeek = dow;
    }
    if (body.frequency !== undefined) {
      const freq = String(body.frequency).trim().toLowerCase();
      if (!VALID_FREQUENCIES.has(freq)) {
        return res.status(400).json({ success: false, error: `Invalid frequency '${freq}'.` });
      }
      beat.frequency = freq;
    }
    if (Array.isArray(body.stops)) {
      const stops = normalizeStops(body.stops);
      if (stops.length === 0) {
        return res.status(400).json({ success: false, error: 'stops must be non-empty.' });
      }
      beat.stops = stops;
    }
    if (body.isActive !== undefined) {
      beat.isActive = Boolean(body.isActive);
    }
    beat.updatedAt = new Date().toISOString();
    beat.updatedByUserId = req.user.id;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.json({ success: true, beat });
  }
);

// ==========================================
// 2. Today's PJP Beat Execution & Adherence
// ==========================================

router.get('/today', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const targetDate = (req.query.date ?? getTodayUtcDate()).toString().trim().slice(0, 10);
  const overrideDay = req.query.dayOfWeek !== undefined ? Number(req.query.dayOfWeek) : null;
  const effectiveDay = overrideDay !== null && Number.isInteger(overrideDay) && overrideDay >= 1 && overrideDay <= 6
    ? overrideDay
    : getEgyptDayOfWeek(targetDate);

  const rawAgentId = req.query.agentId !== undefined ? Number(req.query.agentId) : null;
  let allowedAgentIds = null;

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      if (rawAgentId !== null && rawAgentId !== Number(req.user.agentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agents can only view their own daily PJP route.'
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

  const matchingBeats = (dbStore.pjp_beats || []).filter(b => {
    if (allowedAgentIds && !allowedAgentIds.has(Number(b.agentId))) return false;
    return beatMatchesDate(b, targetDate, effectiveDay);
  });

  // Collect today's orders, no-orders, and form_responses for relevant agents
  const matchesAgentScope = (aId) => {
    if (!allowedAgentIds) return true;
    return aId != null && allowedAgentIds.has(Number(aId));
  };

  const todayOrders = (dbStore.orders || []).filter(o => {
    if (!matchesAgentScope(o.agentId)) return false;
    return (o.createdAt || '').slice(0, 10) === targetDate;
  });

  const todayNoOrders = (dbStore.no_order_logs || []).filter(n => {
    if (!matchesAgentScope(n.agentId)) return false;
    return (n.visitDate || (n.createdAt || '').slice(0, 10)) === targetDate;
  });

  const todayResponses = (dbStore.form_responses || []).filter(r => {
    let aId = r.agent_id != null ? Number(r.agent_id) : null;
    if (aId === null && r.submitted_by_user_id != null) {
      const u = (dbStore.users || []).find(usr => usr.id === r.submitted_by_user_id);
      if (u?.agent_id != null) aId = Number(u.agent_id);
    }
    if (!matchesAgentScope(aId)) return false;
    return (r.submitted_at || '').slice(0, 10) === targetDate;
  });

  const plannedCodeSet = new Set();
  const stops = [];

  for (const beat of matchingBeats) {
    for (const stop of (beat.stops || [])) {
      const codeKey = (stop.chillerCode || '').toString().trim().toUpperCase();
      if (codeKey) plannedCodeSet.add(codeKey);

      const stopOrders = todayOrders.filter(o =>
        (o.chillerCode || '').toString().trim().toUpperCase() === codeKey &&
        Number(o.agentId) === Number(beat.agentId)
      );
      const productiveOrder = stopOrders.find(o => Number(o.grandTotal ?? o.totalAmount ?? o.netSalesValue ?? 0) > 0);
      const stopNoOrder = todayNoOrders.find(n =>
        (n.chillerCode || '').toString().trim().toUpperCase() === codeKey &&
        Number(n.agentId) === Number(beat.agentId)
      );
      const stopAudit = todayResponses.find(r =>
        (r.chiller_code || '').toString().trim().toUpperCase() === codeKey
      );

      let visitStatus = 'pending';
      if (productiveOrder) visitStatus = 'ordered';
      else if (stopNoOrder) visitStatus = 'no_order';
      else if (stopAudit) visitStatus = 'audited';

      const orderTotal = round2(stopOrders.reduce((s, o) => s + (Number(o.grandTotal ?? o.totalAmount) || 0), 0));

      stops.push({
        beatId: beat.id,
        agentId: beat.agentId,
        branch: beat.branch,
        chillerCode: stop.chillerCode,
        customerName: stop.customerName,
        channel: stop.channel,
        sequence: stop.sequence,
        isMustVisit: Boolean(stop.isMustVisit),
        visitStatus,
        visited: visitStatus !== 'pending',
        orderId: productiveOrder?.id || null,
        orderTotal,
        noOrderId: stopNoOrder?.id || null,
        noOrderReason: stopNoOrder?.reasonCode || null,
        verified: Boolean(stopNoOrder?.verified || stopAudit?.geofence_verified || stopAudit?.qrCodeVerified)
      });
    }
  }

  stops.sort((a, b) => Number(a.agentId) - Number(b.agentId) || Number(a.sequence) - Number(b.sequence));

  // Unplanned calls: visited today (order, no-order, or audit) outside plannedCodeSet
  const unplannedMap = new Map();
  for (const o of todayOrders) {
    const codeKey = (o.chillerCode || '').toString().trim().toUpperCase();
    if (!codeKey || plannedCodeSet.has(codeKey)) continue;
    unplannedMap.set(codeKey, {
      chillerCode: o.chillerCode,
      customerName: o.customerName || o.chillerCode,
      agentId: o.agentId,
      visitStatus: Number(o.grandTotal ?? o.totalAmount ?? 0) > 0 ? 'ordered' : 'audited',
      orderTotal: round2(Number(o.grandTotal ?? o.totalAmount) || 0)
    });
  }
  for (const n of todayNoOrders) {
    const codeKey = (n.chillerCode || '').toString().trim().toUpperCase();
    if (!codeKey || plannedCodeSet.has(codeKey) || unplannedMap.has(codeKey)) continue;
    unplannedMap.set(codeKey, {
      chillerCode: n.chillerCode,
      customerName: n.customerName || n.chillerCode,
      agentId: n.agentId,
      visitStatus: 'no_order',
      noOrderReason: n.reasonCode,
      orderTotal: 0
    });
  }
  for (const r of todayResponses) {
    const codeKey = (r.chiller_code || '').toString().trim().toUpperCase();
    if (!codeKey || plannedCodeSet.has(codeKey) || unplannedMap.has(codeKey)) continue;
    unplannedMap.set(codeKey, {
      chillerCode: r.chiller_code,
      customerName: r.customer_name || r.chiller_code,
      agentId: r.agent_id ?? null,
      visitStatus: 'audited',
      orderTotal: 0
    });
  }

  const unplannedStops = Array.from(unplannedMap.values());
  const plannedCalls = stops.length;
  const visitedPlanned = stops.filter(s => s.visited).length;
  const unplannedCalls = unplannedStops.length;
  const beatAdherencePct = plannedCalls > 0 ? round1((visitedPlanned / plannedCalls) * 100) : 0;

  return res.json({
    success: true,
    date: targetDate,
    dayOfWeek: effectiveDay,
    plannedCalls,
    visitedPlanned,
    unplannedCalls,
    beatAdherencePct,
    stops,
    unplannedStops,
    beats: matchingBeats
  });
});

// ==========================================
// 3. Fast 10-Second No-Order / Unproductive Call Logging
// ==========================================

router.post('/no-order', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const cleanChillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim();
  if (!cleanChillerCode) {
    return res.status(400).json({ success: false, error: 'chillerCode is required.' });
  }

  const reasonCode = (body.reasonCode ?? body.reason_code ?? '').toString().trim().toLowerCase();
  if (!VALID_NO_ORDER_REASONS.has(reasonCode)) {
    return res.status(400).json({
      success: false,
      error: `Invalid reasonCode '${reasonCode}'. Allowed: shop_closed, owner_absent, overstocked, sufficient_stock, price_objection, credit_blocked, credit_hold, competitor_promo, other.`
    });
  }

  const chiller = findChillerByCode(dbStore, cleanChillerCode);
  const customerName = (body.customerName ?? body.customer_name ?? chiller?.customer_name ?? cleanChillerCode).toString().trim();
  const branch = (body.branch ?? chiller?.branch ?? req.user.branch ?? '').toString().trim() || 'Unassigned';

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

  const lat = parseNumericValue(body.lat ?? body.latitude ?? body.checkInLat);
  const lng = parseNumericValue(body.lng ?? body.longitude ?? body.checkInLng);
  let checkInDistanceM = null;
  if (lat !== null && lng !== null && chiller) {
    const cLat = parseNumericValue(chiller.latitude);
    const cLng = parseNumericValue(chiller.longitude);
    if (cLat !== null && cLng !== null) {
      checkInDistanceM = Math.round(haversineKm(lat, lng, cLat, cLng) * 1000);
    }
  }

  const qrRaw = (body.qrCodeScanned ?? body.qr_code_scanned ?? '').toString().trim();
  const chillerSerial = (chiller?.serial_number || chiller?.raw_data?.['Serial Number'] || '').toString().trim().toLowerCase();
  const qrLower = qrRaw.toLowerCase();
  const qrCodeVerified = Boolean(
    body.qrCodeVerified === true ||
    (qrRaw && (
      qrLower === cleanChillerCode.toLowerCase() ||
      (chillerSerial && qrLower === chillerSerial) ||
      qrLower.includes(cleanChillerCode.toLowerCase()) ||
      qrLower.startsWith('qr-')
    ))
  );

  const geofenceVerified = checkInDistanceM !== null && checkInDistanceM <= 100;
  const verified = geofenceVerified || qrCodeVerified;
  const nowIso = new Date().toISOString();
  const visitDate = (body.visitDate ?? nowIso.slice(0, 10)).toString().trim().slice(0, 10);

  const noOrderLog = {
    id: `nor_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    agentId: req.user.agentId ?? (body.agentId ? Number(body.agentId) : null),
    userId: req.user.id,
    agentName: req.user.name || req.user.username || req.user.email,
    chillerCode: chiller?.chiller_code || cleanChillerCode,
    customerName,
    branch,
    visitDate,
    reasonCode,
    photoUrl: (body.photoUrl ?? body.photo_url ?? '').toString().trim() || null,
    notes: (body.notes ?? '').toString().trim() || null,
    checkInLat: lat,
    checkInLng: lng,
    checkInDistanceM,
    qrCodeScanned: qrRaw || null,
    qrCodeVerified,
    geofenceVerified,
    verified,
    createdAt: nowIso
  };

  dbStore.no_order_logs.push(noOrderLog);

  appendBronzeEvent(
    dbStore,
    'no_order_event',
    {
      noOrderId: noOrderLog.id,
      agentId: noOrderLog.agentId,
      chillerCode: noOrderLog.chillerCode,
      reasonCode: noOrderLog.reasonCode,
      checkInDistanceM,
      qrCodeVerified,
      verified
    },
    req.user,
    { source: 'api/pjp/no-order' }
  );

  req.auditEvent.category = 'pjp';
  req.auditEvent.action = 'No-Order Logged';
  req.auditEvent.details = `No-Order (${reasonCode}) at ${noOrderLog.chillerCode} verified=${verified}`;

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  return res.status(201).json({
    success: true,
    noOrderLog
  });
});

router.get('/no-order', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const dateFilter = (req.query.date ?? '').toString().trim();
  const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
  const reasonFilter = (req.query.reasonCode ?? '').toString().trim().toLowerCase();
  const rawAgentId = req.query.agentId !== undefined ? Number(req.query.agentId) : null;

  let logs = [...(dbStore.no_order_logs || [])];

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      logs = logs.filter(l => Number(l.agentId) === Number(req.user.agentId) || l.userId === req.user.id);
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      const uBranch = (req.user.branch || '').toString().trim().toLowerCase();
      logs = logs.filter(l =>
        supervised.has(Number(l.agentId)) ||
        (uBranch && (l.branch || '').toString().trim().toLowerCase() === uBranch)
      );
    } else {
      logs = [];
    }
  }

  if (dateFilter) logs = logs.filter(l => (l.visitDate || (l.createdAt || '').slice(0, 10)) === dateFilter);
  if (branchFilter && branchFilter !== 'all') logs = logs.filter(l => (l.branch || '').toLowerCase() === branchFilter);
  if (reasonFilter && reasonFilter !== 'all') logs = logs.filter(l => (l.reasonCode || '').toLowerCase() === reasonFilter);
  if (rawAgentId !== null && Number.isFinite(rawAgentId)) logs = logs.filter(l => Number(l.agentId) === rawAgentId);

  logs.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

  return res.json({
    success: true,
    total: logs.length,
    noOrderLogs: logs
  });
});

// ==========================================
// 4. Street-Level New Outlet Onboarding & Approval
// ==========================================

async function handleCreateOutlet(req, res) {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const outletName = (body.outletName ?? body.outlet_name ?? '').toString().trim();
  if (!outletName) {
    return res.status(400).json({ success: false, error: 'outletName is required.' });
  }

  const branch = (body.branch ?? req.user.branch ?? 'Unassigned').toString().trim() || 'Unassigned';
  const channel = normalizeChannel(body.channel ?? 'traditional_trade');
  const lat = parseNumericValue(body.lat ?? body.latitude);
  const lng = parseNumericValue(body.lng ?? body.longitude);
  const requestedCreditLimit = Math.max(0, Number(parseNumericValue(body.requestedCreditLimit ?? body.requested_credit_limit) ?? 0));
  const nowIso = new Date().toISOString();
  const slaHours = 24;
  const slaDeadlineAt = new Date(Date.now() + slaHours * 3600 * 1000).toISOString();

  const requestId = `out_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  const approvalId = `apr_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;

  const outletRequest = {
    id: requestId,
    requesterUserId: req.user.id,
    requesterName: req.user.name || req.user.username || req.user.email,
    agentId: req.user.agentId ?? (body.agentId ? Number(body.agentId) : null),
    outletName,
    ownerName: (body.ownerName ?? body.owner_name ?? '').toString().trim() || null,
    phone: (body.phone ?? body.mobile ?? '').toString().trim() || null,
    branch,
    channel,
    taxId: (body.taxId ?? body.taxNumber ?? body.tax_id ?? '').toString().trim() || null,
    commercialReg: (body.commercialReg ?? body.commercial_reg ?? '').toString().trim() || null,
    lat,
    lng,
    storefrontPhotoUrl: (body.storefrontPhotoUrl ?? body.photoUrl ?? '').toString().trim() || null,
    requestChiller: Boolean(body.requestChiller ?? body.request_chiller ?? false),
    requestedCreditLimit: round2(requestedCreditLimit),
    status: 'pending',
    approvalRequestId: approvalId,
    createdChillerCode: null,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  const approvalRequest = {
    id: approvalId,
    requestType: 'outlet_onboarding',
    entityId: requestId,
    entityMeta: {
      outletName,
      branch,
      channel,
      requestChiller: outletRequest.requestChiller,
      requestedCreditLimit: outletRequest.requestedCreditLimit
    },
    requesterUserId: req.user.id,
    requesterName: outletRequest.requesterName,
    branch,
    totalAmount: outletRequest.requestedCreditLimit,
    status: 'pending',
    currentStageIndex: 0,
    mode: 'serial',
    stages: [{ role: 'supervisor', status: 'pending' }],
    slaHours,
    slaDeadlineAt,
    createdAt: nowIso
  };

  dbStore.outlet_onboarding_requests.push(outletRequest);
  dbStore.approval_requests.push(approvalRequest);

  appendBronzeEvent(
    dbStore,
    'outlet_onboarding_event',
    {
      action: 'submitted',
      outletRequestId: requestId,
      approvalRequestId: approvalId,
      outletName,
      branch,
      channel
    },
    req.user,
    { source: 'api/pjp/outlets' }
  );

  req.auditEvent.category = 'pjp';
  req.auditEvent.action = 'Outlet Onboarding Submitted';
  req.auditEvent.details = `Submitted new outlet '${outletName}' (${branch}) -> approval ${approvalId}`;

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  return res.status(201).json({
    success: true,
    outletRequest,
    approvalRequest
  });
}

async function handleListOutlets(req, res) {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const statusFilter = (req.query.status ?? '').toString().trim().toLowerCase();
  const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();

  let outlets = [...(dbStore.outlet_onboarding_requests || [])];

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      outlets = outlets.filter(
        o => o.requesterUserId === req.user.id || (req.user.agentId != null && Number(o.agentId) === Number(req.user.agentId))
      );
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      const uBranch = (req.user.branch || '').toString().trim().toLowerCase();
      outlets = outlets.filter(o =>
        o.requesterUserId === req.user.id ||
        supervised.has(Number(o.agentId)) ||
        (uBranch && (o.branch || '').toLowerCase() === uBranch)
      );
    } else {
      outlets = [];
    }
  }

  if (statusFilter && statusFilter !== 'all') {
    outlets = outlets.filter(o => (o.status || '').toLowerCase() === statusFilter);
  }
  if (branchFilter && branchFilter !== 'all') {
    outlets = outlets.filter(o => (o.branch || '').toLowerCase() === branchFilter);
  }

  outlets.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

  return res.json({
    success: true,
    total: outlets.length,
    outlets
  });
}

router.get('/outlets', requireAuth, handleListOutlets);
router.post('/outlets', requireAuth, handleCreateOutlet);
router.get('/outlets/onboard', requireAuth, handleListOutlets);
router.post('/outlets/onboard', requireAuth, handleCreateOutlet);

router.post(
  '/outlets/:id/approve',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const outletReq = (dbStore.outlet_onboarding_requests || []).find(o => o.id === req.params.id);
    if (!outletReq) {
      return res.status(404).json({ success: false, error: `Outlet onboarding request '${req.params.id}' not found.` });
    }
    if (outletReq.status !== 'pending') {
      return res.status(409).json({ success: false, error: `Outlet onboarding request is already '${outletReq.status}'.` });
    }

    if (req.user.role === 'supervisor') {
      const uBranch = (req.user.branch || '').toString().trim().toLowerCase();
      if (uBranch && outletReq.branch && outletReq.branch.toLowerCase() !== uBranch) {
        return res.status(403).json({ success: false, error: 'Access forbidden. Outlet is outside your branch.' });
      }
    }

    const nowIso = new Date().toISOString();
    const chillerCode = `CH-NEW-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const customerCode = `CUST-${Date.now().toString().slice(-6)}`;

    const provisionedChiller = {
      id: (dbStore.chillers || []).length + 1,
      chiller_code: chillerCode,
      chillerCode,
      customer_code: customerCode,
      customer_name: outletReq.outletName,
      customerName: outletReq.outletName,
      branch: outletReq.branch,
      customer_type: outletReq.channel,
      latitude: outletReq.lat,
      longitude: outletReq.lng,
      condition: 'Operational',
      status: 'active',
      mobile_number: outletReq.phone,
      raw_data: {
        'Chiller Code': chillerCode,
        'Customer Code': customerCode,
        'Customer Name': outletReq.outletName,
        'Branch': outletReq.branch,
        'Customer Type': outletReq.channel,
        'Mobile Number': outletReq.phone || '',
        'Tax ID': outletReq.taxId || '',
        'Commercial Reg': outletReq.commercialReg || ''
      },
      created_at: nowIso,
      updated_at: nowIso
    };
    dbStore.chillers.push(provisionedChiller);

    // Assign to requesting agent if applicable
    if (outletReq.agentId != null) {
      dbStore.assignments.push({
        id: Date.now(),
        agent_id: Number(outletReq.agentId),
        chiller_code: chillerCode,
        customer_name: outletReq.outletName,
        assigned_at: nowIso
      });
    }

    // Initialize credit account
    const creditAccount = {
      id: `cr_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      customerCode,
      chillerCode,
      customerName: outletReq.outletName,
      branch: outletReq.branch,
      creditLimit: round2(Number(req.body?.creditLimit ?? outletReq.requestedCreditLimit) || 0),
      currentBalance: 0,
      pendingPdcAmount: 0,
      agingBuckets: { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 },
      manualCreditHold: false,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    dbStore.credit_accounts.push(creditAccount);

    outletReq.status = 'approved';
    outletReq.createdChillerCode = chillerCode;
    outletReq.createdCustomerCode = customerCode;
    outletReq.approvedByUserId = req.user.id;
    outletReq.approvedAt = nowIso;
    outletReq.updatedAt = nowIso;

    // Sync linked approval request
    const linkedApproval = (dbStore.approval_requests || []).find(a => a.id === outletReq.approvalRequestId);
    if (linkedApproval && linkedApproval.status === 'pending') {
      linkedApproval.status = 'approved';
      linkedApproval.decidedAt = nowIso;
      linkedApproval.decidedByUserId = req.user.id;
      if (Array.isArray(linkedApproval.stages)) {
        linkedApproval.stages.forEach(st => { st.status = 'approved'; });
      }
    }

    appendBronzeEvent(
      dbStore,
      'outlet_onboarding_event',
      {
        action: 'approved_and_provisioned',
        outletRequestId: outletReq.id,
        chillerCode,
        customerCode,
        branch: outletReq.branch
      },
      req.user,
      { source: 'api/pjp/outlets/approve' }
    );

    req.auditEvent.category = 'pjp';
    req.auditEvent.action = 'Outlet Onboarding Approved';
    req.auditEvent.details = `Provisioned '${outletReq.outletName}' as ${chillerCode}`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.json({
      success: true,
      outletRequest: outletReq,
      provisionedChiller,
      creditAccount
    });
  }
);

export default router;
