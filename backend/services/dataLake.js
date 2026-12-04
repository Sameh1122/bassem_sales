import crypto from 'crypto';
import { ensureSyncStoreFields } from './storage.js';
import { isAdminRole } from '../middleware/auth.js';
import {
  parseRawData,
  normalizeCondition,
  extractYtdInvoice,
  classifyEfficiencyBucket,
  extractChillerAchievement,
  extractDistrictName,
  isMissingGps,
  isUnspecifiedCondition,
  isUnknownEfficiency,
  haversineKm,
  getSupervisedAgentIdSet,
  parseNumericValue
} from './chillerHelpers.js';

function round1(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function getTodayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Append an immutable event to the Bronze layer (`dbStore.lake_bronze`).
 * Supports both positional args and an options object as 2nd argument.
 */
export function appendBronzeEvent(dbStore, eventTypeOrOpts, payload = {}, actor = null, options = {}) {
  ensureSyncStoreFields(dbStore);

  let eventType = eventTypeOrOpts;
  let resolvedPayload = payload;
  let resolvedSource = options.source || 'api/datalake';
  let resolvedSchemaVersion = options.schemaVersion || '1.0.0';
  let resolvedActorUserId = actor?.id ?? actor?.userId ?? options.actorUserId ?? null;
  let resolvedIdempotencyKey = options.idempotencyKey || null;

  if (eventTypeOrOpts && typeof eventTypeOrOpts === 'object') {
    eventType = eventTypeOrOpts.eventType;
    resolvedPayload = eventTypeOrOpts.payload ?? {};
    resolvedSource = eventTypeOrOpts.source || 'api/datalake';
    resolvedSchemaVersion = eventTypeOrOpts.schemaVersion || '1.0.0';
    resolvedActorUserId = eventTypeOrOpts.actorUserId ?? null;
    resolvedIdempotencyKey = eventTypeOrOpts.idempotencyKey || null;
  }

  if (resolvedIdempotencyKey) {
    const existing = dbStore.lake_bronze.find(e => e.idempotencyKey === resolvedIdempotencyKey);
    if (existing) {
      return existing;
    }
  }

  const evt = {
    eventId: `brz_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    eventType: String(eventType || 'audit_event'),
    source: resolvedSource,
    schemaVersion: resolvedSchemaVersion,
    ingestedAt: new Date().toISOString(),
    actorUserId: resolvedActorUserId,
    idempotencyKey: resolvedIdempotencyKey,
    payload: resolvedPayload && typeof resolvedPayload === 'object' ? resolvedPayload : { value: resolvedPayload }
  };

  dbStore.lake_bronze.push(evt);
  return evt;
}

function backfillBronzeFromStore(dbStore) {
  const existingKeys = new Set(
    dbStore.lake_bronze.map(e => e.idempotencyKey).filter(Boolean)
  );
  const nowIso = new Date().toISOString();

  (dbStore.chillers || []).forEach((c, idx) => {
    const code = (c.chiller_code || c.chillerCode || '').toString().trim();
    const key = `seed_chiller_${code || c.id || idx}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      dbStore.lake_bronze.push({
        eventId: `brz_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        eventType: 'excel_row',
        source: 'backfill/chillers',
        schemaVersion: '1.0.0',
        ingestedAt: nowIso,
        actorUserId: null,
        idempotencyKey: key,
        payload: {
          chillerCode: code,
          customerName: c.customer_name || c.customerName || '',
          branch: c.branch || '',
          condition: c.condition || ''
        }
      });
    }
  });

  (dbStore.form_responses || []).forEach((r, idx) => {
    const key = `seed_audit_${r.id ?? idx}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      dbStore.lake_bronze.push({
        eventId: `brz_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        eventType: 'audit_event',
        source: 'backfill/form_responses',
        schemaVersion: '1.0.0',
        ingestedAt: r.submitted_at || nowIso,
        actorUserId: r.submitted_by_user_id ?? r.agent_id ?? null,
        idempotencyKey: key,
        payload: {
          responseId: r.id,
          chillerCode: r.chiller_code || '',
          status: r.status || 'submitted'
        }
      });
    }
  });

  (dbStore.shift_logs || []).forEach((s, idx) => {
    const key = `seed_shift_${s.id ?? idx}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      dbStore.lake_bronze.push({
        eventId: `brz_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        eventType: 'shift_event',
        source: 'backfill/shift_logs',
        schemaVersion: '1.0.0',
        ingestedAt: s.startedAt || nowIso,
        actorUserId: s.userId ?? null,
        idempotencyKey: key,
        payload: {
          shiftId: s.id,
          status: s.status
        }
      });
    }
  });
}

function buildSilverLayer(dbStore, nowIso) {
  const chillerMap = new Map();
  const outletMap = new Map();

  // Map latest condition_event from Bronze by chillerCode
  const latestConditionByCode = new Map();
  for (const evt of dbStore.lake_bronze || []) {
    if (evt.eventType === 'condition_event' && evt.payload?.chillerCode) {
      const codeKey = String(evt.payload.chillerCode).trim().toUpperCase();
      latestConditionByCode.set(codeKey, evt);
    }
  }

  // Assignment lookup by chillerCode & customerName
  const assignmentByCode = new Map();
  const assignmentByName = new Map();
  for (const as of dbStore.assignments || []) {
    if (as.chiller_code) assignmentByCode.set(String(as.chiller_code).trim().toUpperCase(), as);
    if (as.customer_name) assignmentByName.set(String(as.customer_name).trim().toLowerCase(), as);
  }

  for (const r of dbStore.chillers || []) {
    const rawCode = (r.chiller_code || r.chillerCode || '').toString().trim();
    if (!rawCode) continue;
    const codeKey = rawCode.toUpperCase();
    const rawData = parseRawData(r);
    const customerName = (r.customer_name || r.customerName || '').toString().trim();
    const branch = (r.branch || '').toString().trim();
    const district = extractDistrictName(r, rawData);
    const lat = parseNumericValue(r.latitude);
    const lng = parseNumericValue(r.longitude);
    const hasGps = !isMissingGps(r);

    const bronzeCond = latestConditionByCode.get(codeKey);
    const effectiveCond = bronzeCond?.payload?.condition || r.condition;
    const normalizedCondition = normalizeCondition(effectiveCond);
    const efficiencyBucket = classifyEfficiencyBucket(r, rawData);
    const ytdRevenue = round2(extractYtdInvoice(rawData));

    const assignment = assignmentByCode.get(codeKey) ||
      (customerName ? assignmentByName.get(customerName.toLowerCase()) : null);
    const assignedAgentId = assignment ? assignment.agent_id : null;

    const hasCondition = !isUnspecifiedCondition({ ...r, condition: effectiveCond }, rawData);
    const hasEfficiency = !isUnknownEfficiency(r, rawData);
    const hasAssignee = assignedAgentId !== null && assignedAgentId !== undefined;
    const compChecks = [hasGps, hasCondition, hasEfficiency, hasAssignee];
    const completenessScore = round1((compChecks.filter(Boolean).length / compChecks.length) * 100);

    chillerMap.set(codeKey, {
      chillerCode: rawCode,
      customerName,
      branch,
      district,
      lat,
      lng,
      normalizedCondition,
      efficiencyBucket,
      ytdRevenue,
      assignedAgentId,
      completenessFlags: {
        hasGps,
        hasCondition,
        hasEfficiency,
        hasAssignee,
        completenessScore
      }
    });

    const outletKey = `${(customerName || 'unknown').toLowerCase()}|${(branch || 'unassigned').toLowerCase()}`;
    if (!outletMap.has(outletKey)) {
      const hasDistrict = Boolean(district && district !== 'Unspecified');
      const hasActiveChiller = normalizedCondition !== 'Scrap';
      const outletChecks = [hasGps, hasDistrict, hasActiveChiller];
      outletMap.set(outletKey, {
        outletKey,
        customerName: customerName || 'Unknown Outlet',
        branch,
        district,
        lat,
        lng,
        chillerCodes: [rawCode],
        totalYtdRevenue: ytdRevenue,
        completenessFlags: {
          hasGps,
          hasDistrict,
          hasActiveChiller,
          completenessScore: round1((outletChecks.filter(Boolean).length / outletChecks.length) * 100)
        }
      });
    } else {
      const outlet = outletMap.get(outletKey);
      if (!outlet.chillerCodes.includes(rawCode)) {
        outlet.chillerCodes.push(rawCode);
      }
      outlet.totalYtdRevenue = round2(outlet.totalYtdRevenue + ytdRevenue);
      if (!outlet.completenessFlags.hasGps && hasGps) {
        outlet.lat = lat;
        outlet.lng = lng;
        outlet.completenessFlags.hasGps = true;
      }
      if (normalizedCondition !== 'Scrap') {
        outlet.completenessFlags.hasActiveChiller = true;
      }
      const outletChecks = [
        outlet.completenessFlags.hasGps,
        outlet.completenessFlags.hasDistrict,
        outlet.completenessFlags.hasActiveChiller
      ];
      outlet.completenessFlags.completenessScore = round1((outletChecks.filter(Boolean).length / outletChecks.length) * 100);
    }
  }

  // Conform master_reps from users (role === 'agent') + agents
  const repMap = new Map();
  const agentList = dbStore.agents || [];
  const agentUsers = (dbStore.users || []).filter(u => u.role === 'agent');

  for (const ag of agentList) {
    const matchedUser = agentUsers.find(u => u.agent_id === ag.id || (u.email && ag.email && u.email.toLowerCase() === ag.email.toLowerCase()));
    const assignedChillers = Array.from(chillerMap.values()).filter(c => c.assignedAgentId === ag.id);
    const branch = matchedUser?.branch || ag.branch || (assignedChillers[0]?.branch || '');
    const hasBranch = Boolean(branch);
    const hasAssignments = assignedChillers.length > 0;
    const completenessScore = round1(([hasBranch, hasAssignments].filter(Boolean).length / 2) * 100);

    repMap.set(ag.id, {
      agentId: ag.id,
      userId: matchedUser?.id ?? null,
      name: ag.name || matchedUser?.name || `Agent ${ag.id}`,
      email: ag.email || matchedUser?.email || null,
      branch,
      assignedChillerCount: assignedChillers.length,
      completenessFlags: {
        hasBranch,
        hasAssignments,
        completenessScore
      }
    });
  }

  for (const u of agentUsers) {
    if (u.agent_id != null && !repMap.has(u.agent_id)) {
      const assignedChillers = Array.from(chillerMap.values()).filter(c => c.assignedAgentId === u.agent_id);
      const branch = u.branch || (assignedChillers[0]?.branch || '');
      const hasBranch = Boolean(branch);
      const hasAssignments = assignedChillers.length > 0;
      repMap.set(u.agent_id, {
        agentId: u.agent_id,
        userId: u.id,
        name: u.name || u.username || `Agent ${u.agent_id}`,
        email: u.email || null,
        branch,
        assignedChillerCount: assignedChillers.length,
        completenessFlags: {
          hasBranch,
          hasAssignments,
          completenessScore: round1(([hasBranch, hasAssignments].filter(Boolean).length / 2) * 100)
        }
      });
    }
  }

  dbStore.lake_silver = {
    master_outlets: Array.from(outletMap.values()),
    master_chillers: Array.from(chillerMap.values()),
    master_reps: Array.from(repMap.values()),
    lastMaterializedAt: nowIso
  };
}

function getResponseAgentId(resp, users) {
  if (resp.agent_id != null) return Number(resp.agent_id);
  if (resp.submitted_by_user_id != null) {
    const u = (users || []).find(usr => usr.id === resp.submitted_by_user_id);
    if (u && u.agent_id != null) return Number(u.agent_id);
  }
  return null;
}

function isResponseGeofenced(resp, chillerByCode) {
  if (resp.geofence_verified === true || resp.geofenceVerified === true) return true;
  if (resp.qrCodeVerified === true || resp.qr_code_verified === true || resp.verified === true) return true;
  const dist = parseNumericValue(resp.checkInDistanceM ?? resp.distance_m ?? resp.geofence_distance_m);
  if (dist !== null) return dist <= 100;

  const rLat = parseNumericValue(resp.lat ?? resp.latitude ?? resp.checkin_lat ?? resp.checkInLat);
  const rLng = parseNumericValue(resp.lng ?? resp.longitude ?? resp.checkin_lng ?? resp.checkInLng);
  if (rLat !== null && rLng !== null && (resp.chiller_code || resp.chillerCode)) {
    const code = resp.chiller_code || resp.chillerCode;
    const chiller = chillerByCode.get(String(code).trim().toUpperCase());
    if (chiller && chiller.lat !== null && chiller.lng !== null) {
      return haversineKm(rLat, rLng, chiller.lat, chiller.lng) * 1000 <= 100;
    }
  }
  return false;
}

function hasValidGpsCheckIn(resp, chillerByCode) {
  if (resp.geofence_verified !== undefined || resp.geofenceVerified !== undefined) return true;
  if (resp.qrCodeVerified === true || resp.qr_code_verified === true || resp.verified === true) return true;
  if (parseNumericValue(resp.checkInDistanceM ?? resp.distance_m ?? resp.geofence_distance_m) !== null) return true;
  const rLat = parseNumericValue(resp.lat ?? resp.latitude ?? resp.checkin_lat ?? resp.checkInLat);
  const rLng = parseNumericValue(resp.lng ?? resp.longitude ?? resp.checkin_lng ?? resp.checkInLng);
  if (rLat !== null && rLng !== null && (resp.chiller_code || resp.chillerCode)) {
    const code = resp.chiller_code || resp.chillerCode;
    const chiller = chillerByCode.get(String(code).trim().toUpperCase());
    return Boolean(chiller && chiller.lat !== null && chiller.lng !== null);
  }
  return false;
}

function getEgyptDayOfWeekForDate(dateStr) {
  const d = dateStr ? new Date(`${dateStr}T00:00:00Z`) : new Date();
  if (Number.isNaN(d.getTime())) return 1;
  const jsDay = d.getUTCDay(); // 0=Sun..6=Sat
  return jsDay === 6 ? 1 : jsDay + 2;
}

function extractVisitDurationMinutes(resp) {
  const direct = parseNumericValue(resp.duration_minutes ?? resp.durationMinutes);
  if (direct !== null && direct >= 0) return direct;
  const inIso = resp.checkInAt ?? resp.check_in_at ?? resp.checkin_at;
  const outIso = resp.checkOutAt ?? resp.check_out_at ?? resp.checkout_at;
  if (inIso && outIso) {
    const inMs = Date.parse(inIso);
    const outMs = Date.parse(outIso);
    if (Number.isFinite(inMs) && Number.isFinite(outMs) && outMs >= inMs) {
      return round1((outMs - inMs) / 60000);
    }
  }
  return null;
}

/**
 * Compute 360-degree Sales Productivity metrics per rep and per branch for a given date.
 * Used by both `materializeLake` (Gold mart) and `GET /api/productivity/360`.
 */
export function computeProductivity360(dbStore, { date = null, period = null, branchFilter = null, agentIdFilter = null, allowedAgentIds = null } = {}) {
  // period: optional 'YYYY-MM' month window (used when no single `date` is given) so KPIs never mix months.
  const periodKey = (!date && typeof period === 'string' && /^\d{4}-\d{2}$/.test(period.trim())) ? period.trim() : null;
  ensureSyncStoreFields(dbStore);
  const targetDate = date || getTodayUtcDate();
  const targetDayOfWeek = getEgyptDayOfWeekForDate(targetDate);
  const nowIso = new Date().toISOString();

  const masterChillers = dbStore.lake_silver?.master_chillers?.length
    ? dbStore.lake_silver.master_chillers
    : [];

  // Fallback to raw chillers if Silver hasn't been materialized yet
  const chillerByCode = new Map();
  if (masterChillers.length > 0) {
    for (const c of masterChillers) {
      chillerByCode.set(String(c.chillerCode).trim().toUpperCase(), c);
    }
  } else {
    for (const r of dbStore.chillers || []) {
      const code = (r.chiller_code || r.chillerCode || '').toString().trim();
      if (!code) continue;
      const rawData = parseRawData(r);
      chillerByCode.set(code.toUpperCase(), {
        chillerCode: code,
        branch: (r.branch || '').toString().trim(),
        lat: parseNumericValue(r.latitude),
        lng: parseNumericValue(r.longitude),
        ytdRevenue: round2(extractYtdInvoice(rawData)),
        normalizedCondition: normalizeCondition(r.condition)
      });
    }
  }

  // Build rep list from master_reps or agents+users
  let repsSource = dbStore.lake_silver?.master_reps?.length
    ? [...dbStore.lake_silver.master_reps]
    : (dbStore.agents || []).map(ag => {
        const matchedUser = (dbStore.users || []).find(u => u.agent_id === ag.id);
        return {
          agentId: ag.id,
          userId: matchedUser?.id ?? null,
          name: ag.name || matchedUser?.name || `Agent ${ag.id}`,
          branch: matchedUser?.branch || ag.branch || ''
        };
      });

  if (allowedAgentIds instanceof Set) {
    repsSource = repsSource.filter(r => allowedAgentIds.has(Number(r.agentId)));
  }
  if (agentIdFilter !== null && agentIdFilter !== undefined) {
    repsSource = repsSource.filter(r => Number(r.agentId) === Number(agentIdFilter));
  }
  if (branchFilter) {
    const bf = branchFilter.trim().toLowerCase();
    repsSource = repsSource.filter(r => (r.branch || '').toString().trim().toLowerCase() === bf);
  }

  const orders = dbStore.orders || [];
  const noOrderLogs = dbStore.no_order_logs || [];
  const pjpBeats = dbStore.pjp_beats || [];
  const coachingNotes = dbStore.coaching_notes || [];
  const shiftLogs = dbStore.shift_logs || [];
  const formResponses = dbStore.form_responses || [];
  const assignments = dbStore.assignments || [];

  const reps = repsSource.map(rep => {
    const repAgentId = Number(rep.agentId);
    const repAssignments = assignments.filter(as => Number(as.agent_id) === repAgentId);

    // 1. Planned Calls from active PJP beats (falling back to daily average Math.ceil(assignments / 6))
    const repActiveBeats = pjpBeats.filter(b => Number(b.agentId) === repAgentId && b.isActive !== false);
    let plannedCodeSet = new Set();
    let plannedCalls = 0;

    if (repActiveBeats.length > 0) {
      if (date) {
        const dayBeats = repActiveBeats.filter(b => Number(b.dayOfWeek) === targetDayOfWeek);
        for (const b of dayBeats) {
          for (const st of (b.stops || [])) {
            const k = (st.chillerCode || st.customerName || '').toString().trim().toUpperCase();
            if (k) plannedCodeSet.add(k);
          }
        }
        if (plannedCodeSet.size > 0) {
          plannedCalls = plannedCodeSet.size;
        } else {
          // If no beat configured for this specific weekday (e.g. Friday or unconfigured day), average across configured days
          const totalBeatStops = repActiveBeats.reduce((s, b) => s + (Array.isArray(b.stops) ? b.stops.length : 0), 0);
          plannedCalls = Math.ceil(totalBeatStops / repActiveBeats.length);
        }
      } else {
        for (const b of repActiveBeats) {
          for (const st of (b.stops || [])) {
            const k = (st.chillerCode || st.customerName || '').toString().trim().toUpperCase();
            if (k) plannedCodeSet.add(k);
          }
        }
        plannedCalls = plannedCodeSet.size;
      }
    } else {
      // Fallback: daily average (territory / 6 working days) — NEVER raw entire territory as 1 day's plan
      plannedCalls = repAssignments.length > 0 ? Math.ceil(repAssignments.length / 6) : 0;
      for (const as of repAssignments) {
        const k = (as.chiller_code || as.customer_name || '').toString().trim().toUpperCase();
        if (k) plannedCodeSet.add(k);
      }
    }

    const plannedVisits = plannedCalls;

    // 2. Collect rep activity in period (form_responses, orders, no_order_logs)
    const repResponses = formResponses.filter(resp => {
      const rAgentId = getResponseAgentId(resp, dbStore.users);
      if (rAgentId !== repAgentId) return false;
      if (date) {
        const subDate = (resp.submitted_at || '').toString().slice(0, 10);
        return subDate === targetDate;
      }
      if (periodKey) return (resp.submitted_at || '').toString().slice(0, 7) === periodKey;
      return true;
    });

    const repOrders = orders.filter(o => {
      if (Number(o.agentId) !== repAgentId) return false;
      if (date) {
        const ordDate = (o.createdAt || '').toString().slice(0, 10);
        return ordDate === targetDate;
      }
      if (periodKey) return (o.createdAt || '').toString().slice(0, 7) === periodKey;
      return true;
    });

    const repNoOrders = noOrderLogs.filter(n => {
      if (Number(n.agentId) !== repAgentId) return false;
      if (date) {
        const noDate = (n.visitDate || (n.createdAt || '').slice(0, 10));
        return noDate === targetDate;
      }
      if (periodKey) return (n.visitDate || n.createdAt || '').toString().slice(0, 7) === periodKey;
      return true;
    });

    // 3. Unique visited outlets across form_responses, orders, and no_order_logs
    const visitedOutletSet = new Set();
    const callTimestamps = [];

    for (const resp of repResponses) {
      const k = (resp.chiller_code || resp.customer_name || resp.id || '').toString().trim().toUpperCase();
      if (k) visitedOutletSet.add(k);
      if (resp.submitted_at) callTimestamps.push(resp.submitted_at);
    }
    for (const o of repOrders) {
      const k = (o.chillerCode || o.customerName || o.id || '').toString().trim().toUpperCase();
      if (k) visitedOutletSet.add(k);
      if (o.createdAt) callTimestamps.push(o.createdAt);
    }
    for (const n of repNoOrders) {
      const k = (n.chillerCode || n.customerName || n.id || '').toString().trim().toUpperCase();
      if (k) visitedOutletSet.add(k);
      if (n.createdAt) callTimestamps.push(n.createdAt);
    }

    const totalCalls = visitedOutletSet.size;
    const actualVisits = totalCalls;

    // Planned vs Unplanned calls
    let visitedPlanned = 0;
    let unplannedCalls = 0;
    if (plannedCodeSet.size > 0) {
      for (const code of visitedOutletSet) {
        if (plannedCodeSet.has(code)) visitedPlanned++;
        else unplannedCalls++;
      }
    } else {
      unplannedCalls = totalCalls;
    }

    const beatAdherencePct = plannedCalls > 0 ? round1((visitedPlanned / plannedCalls) * 100) : 0;
    const routeAdherencePct = plannedCalls > 0 ? round1((actualVisits / plannedCalls) * 100) : 0;

    // 4. Productive Calls (STRICT: only orders with total > 0; zero-order audit forms NEVER count!)
    const productiveOrders = repOrders.filter(o => {
      const orderVal = Number(o.grandTotal ?? o.totalAmount ?? o.netSalesValue ?? 0);
      return orderVal > 0;
    });

    const ecoOutletSet = new Set();
    let actualOrderNsv = 0;
    let actualOrderCases = 0;
    let totalOrderLines = 0;

    for (const o of productiveOrders) {
      const k = (o.chillerCode || o.customerName || o.id || '').toString().trim().toUpperCase();
      const nsv = Number(o.netSalesValue ?? o.netBeforeTax ?? o.totalAmount ?? o.grandTotal ?? 0);
      if (k && nsv > 0) ecoOutletSet.add(k);
      actualOrderNsv += nsv;
      actualOrderCases += Number(o.totalCases || 0);
      const lineCnt = Array.isArray(o.items) ? o.items.length : Number(o.lineCount || 0);
      totalOrderLines += lineCnt;
    }

    const ecoCalls = ecoOutletSet.size;
    const productiveCalls = ecoCalls;
    const strikeRatePct = totalCalls > 0 ? round1((productiveCalls / totalCalls) * 100) : 0;
    // Drop Size / LPPC are per-ORDER (invoice) metrics. Dividing by unique buying outlets (ecoCalls)
    // inflated them whenever an outlet bought more than once in the window.
    const productiveOrderCount = productiveOrders.length;
    const dropSize = productiveOrderCount > 0 ? round2(actualOrderNsv / productiveOrderCount) : 0;
    const dropSizeCases = productiveOrderCount > 0 ? round2(actualOrderCases / productiveOrderCount) : 0;
    const lppc = productiveOrderCount > 0 ? round2(totalOrderLines / productiveOrderCount) : 0;
    // Orders booked without an active shift (ghost selling) — flagged at order time by routes/orders.js.
    const unshiftedOrders = productiveOrders.filter(o => o.shiftActive === false);
    const unshiftedOrdersCount = unshiftedOrders.length;
    const unshiftedOrderNsv = round2(unshiftedOrders.reduce((sum, o) => sum + Number(o.netSalesValue ?? o.totalAmount ?? 0), 0));
    const revenuePerVisit = totalCalls > 0 ? round2(actualOrderNsv / totalCalls) : 0;

    // 5. Geofence + QR Check-in Compliance & Time-in-Outlet
    let checkInAttempts = 0;
    let verifiedCheckIns = 0;
    let durationSum = 0;
    let durationCount = 0;

    for (const resp of repResponses) {
      if (hasValidGpsCheckIn(resp, chillerByCode)) {
        checkInAttempts++;
        if (isResponseGeofenced(resp, chillerByCode)) {
          verifiedCheckIns++;
        }
      }
      const dur = extractVisitDurationMinutes(resp);
      if (dur !== null && dur >= 0) {
        durationSum += dur;
        durationCount++;
      }
    }

    for (const n of repNoOrders) {
      if (n.verified !== undefined || n.geofenceVerified !== undefined || n.qrCodeVerified !== undefined || n.checkInDistanceM !== null) {
        checkInAttempts++;
        if (n.verified === true || n.geofenceVerified === true || n.qrCodeVerified === true) {
          verifiedCheckIns++;
        }
      }
    }

    const geofenceCompliancePct = checkInAttempts > 0 ? round1((verifiedCheckIns / checkInAttempts) * 100) : 0;
    const avgMinutesPerVisit = durationCount > 0 ? round1(durationSum / durationCount) : 0;

    // First-Call / Last-Call timestamps
    callTimestamps.sort((a, b) => Date.parse(a) - Date.parse(b));
    const firstCallAt = callTimestamps.length > 0 ? callTimestamps[0] : null;
    const lastCallAt = callTimestamps.length > 0 ? callTimestamps[callTimestamps.length - 1] : null;

    // Shift status for targetDate
    const repShifts = shiftLogs.filter(s => {
      const matchesRep = (rep.userId != null && s.userId === rep.userId) ||
        (s.agentId != null && Number(s.agentId) === repAgentId);
      if (!matchesRep) return false;
      return (s.date || (s.startedAt || '').slice(0, 10)) === targetDate;
    });

    let shiftStatus = 'not_started';
    if (repShifts.some(s => s.status === 'active')) {
      shiftStatus = 'active';
    } else if (repShifts.some(s => s.status === 'completed')) {
      shiftStatus = 'completed';
    }

    const coachingCount = coachingNotes.filter(n => Number(n.agentId) === repAgentId).length;

    const productivityScore = round1(
      0.35 * Math.min(routeAdherencePct, 100) +
      0.25 * strikeRatePct +
      0.25 * geofenceCompliancePct +
      0.15 * (shiftStatus !== 'not_started' ? 100 : 0)
    );

    const resolvedBranch = rep.branch ||
      (repAssignments[0]?.chiller_code ? chillerByCode.get(String(repAssignments[0].chiller_code).trim().toUpperCase())?.branch : '') ||
      'Unassigned';

    return {
      agentId: rep.agentId,
      agentName: rep.name,
      branch: resolvedBranch,
      plannedCalls,
      plannedVisits,
      visitedPlanned,
      unplannedCalls,
      totalCalls,
      actualVisits,
      productiveCalls,
      ecoCalls,
      beatAdherencePct,
      routeAdherencePct,
      strikeRatePct,
      actualOrderNsv: round2(actualOrderNsv),
      productiveOrderCount,
      dropSize,
      dropSizeCases,
      lppc,
      unshiftedOrdersCount,
      unshiftedOrderNsv,
      revenuePerVisit,
      geofenceCompliancePct,
      avgMinutesPerVisit,
      firstCallAt,
      lastCallAt,
      shiftStatus,
      coachingCount,
      productivityScore,
      updatedAt: nowIso
    };
  });

  // Branch rollup
  const branchMap = new Map();
  for (const rep of reps) {
    const bKey = rep.branch || 'Unassigned';
    if (!branchMap.has(bKey)) {
      branchMap.set(bKey, {
        branch: bKey,
        repCount: 0,
        plannedVisits: 0,
        actualVisits: 0,
        geofenceSum: 0,
        scoreSum: 0
      });
    }
    const b = branchMap.get(bKey);
    b.repCount++;
    b.plannedVisits += rep.plannedVisits;
    b.actualVisits += rep.actualVisits;
    b.geofenceSum += rep.geofenceCompliancePct;
    b.scoreSum += rep.productivityScore;
  }

  const branches = Array.from(branchMap.values()).map(b => ({
    branch: b.branch,
    repCount: b.repCount,
    plannedVisits: b.plannedVisits,
    actualVisits: b.actualVisits,
    routeAdherencePct: b.plannedVisits > 0 ? round1((b.actualVisits / b.plannedVisits) * 100) : 0,
    geofenceCompliancePct: b.repCount > 0 ? round1(b.geofenceSum / b.repCount) : 0,
    avgProductivityScore: b.repCount > 0 ? round1(b.scoreSum / b.repCount) : 0
  }));

  const repCount = reps.length;
  const summary = {
    repCount,
    avgProductivityScore: repCount > 0 ? round1(reps.reduce((s, r) => s + r.productivityScore, 0) / repCount) : 0,
    avgRouteAdherencePct: repCount > 0 ? round1(reps.reduce((s, r) => s + r.routeAdherencePct, 0) / repCount) : 0,
    avgGeofenceCompliancePct: repCount > 0 ? round1(reps.reduce((s, r) => s + r.geofenceCompliancePct, 0) / repCount) : 0,
    activeShifts: reps.filter(r => r.shiftStatus === 'active').length
  };

  return {
    date: targetDate,
    summary,
    reps,
    branches
  };
}

function buildGoldLayer(dbStore, nowIso) {
  // 1. gold_rep_productivity (aggregate across all responses + today's shift status)
  const { reps } = computeProductivity360(dbStore, { date: null });
  // Ensure shiftStatus reflects today's shift
  const today = getTodayUtcDate();
  const todayProd = computeProductivity360(dbStore, { date: today });
  const shiftByAgent = new Map(todayProd.reps.map(r => [r.agentId, r.shiftStatus]));

  const goldRepProductivity = reps.map(r => ({
    ...r,
    shiftStatus: shiftByAgent.get(r.agentId) || r.shiftStatus,
    updatedAt: nowIso
  }));

  // 2. gold_branch_performance
  const chillers = dbStore.lake_silver?.master_chillers || [];
  const tickets = dbStore.tickets || [];
  const branchPerfMap = new Map();

  for (const c of chillers) {
    const bKey = c.branch || 'Unassigned';
    if (!branchPerfMap.has(bKey)) {
      branchPerfMap.set(bKey, {
        branch: bKey,
        chillerCount: 0,
        totalYtdRevenue: 0,
        achSum: 0,
        achCount: 0,
        maintenanceBacklogCount: 0
      });
    }
    const b = branchPerfMap.get(bKey);
    b.chillerCount++;
    b.totalYtdRevenue = round2(b.totalYtdRevenue + (c.ytdRevenue || 0));
    if (c.normalizedCondition === 'Requires Maintenance' || c.normalizedCondition === 'Scrap') {
      b.maintenanceBacklogCount++;
    }
  }

  for (const r of dbStore.chillers || []) {
    const bKey = (r.branch || '').toString().trim() || 'Unassigned';
    const b = branchPerfMap.get(bKey);
    if (b) {
      const ach = extractChillerAchievement(r, parseRawData(r));
      if (ach !== null) {
        b.achSum += ach;
        b.achCount++;
      }
    }
  }

  const goldBranchPerformance = Array.from(branchPerfMap.values()).map(b => {
    const branchReps = goldRepProductivity.filter(r => (r.branch || 'Unassigned') === b.branch);
    const repCount = branchReps.length;
    return {
      branch: b.branch,
      repCount,
      chillerCount: b.chillerCount,
      totalYtdRevenue: b.totalYtdRevenue,
      avgAchievementPct: b.achCount > 0 ? round1(b.achSum / b.achCount) : 0,
      routeAdherencePct: repCount > 0 ? round1(branchReps.reduce((s, r) => s + r.routeAdherencePct, 0) / repCount) : 0,
      geofenceCompliancePct: repCount > 0 ? round1(branchReps.reduce((s, r) => s + r.geofenceCompliancePct, 0) / repCount) : 0,
      maintenanceBacklogCount: b.maintenanceBacklogCount,
      avgProductivityScore: repCount > 0 ? round1(branchReps.reduce((s, r) => s + r.productivityScore, 0) / repCount) : 0,
      updatedAt: nowIso
    };
  });

  // 3. gold_asset_lifecycle
  const responsesByCode = new Map();
  for (const resp of dbStore.form_responses || []) {
    const codeKey = (resp.chiller_code || '').toString().trim().toUpperCase();
    if (!codeKey) continue;
    if (!responsesByCode.has(codeKey)) responsesByCode.set(codeKey, []);
    responsesByCode.get(codeKey).push(resp);
  }

  const openTicketsByCode = new Map();
  for (const t of tickets) {
    const codeKey = (t.chillerCode || t.chiller_code || '').toString().trim().toUpperCase();
    if (!codeKey) continue;
    if (t.status !== 'resolved' && t.status !== 'closed') {
      openTicketsByCode.set(codeKey, (openTicketsByCode.get(codeKey) || 0) + 1);
    }
  }

  const maintEventsByCode = new Map();
  for (const evt of dbStore.lake_bronze || []) {
    if (evt.eventType === 'condition_event' && evt.payload?.chillerCode) {
      const codeKey = String(evt.payload.chillerCode).trim().toUpperCase();
      maintEventsByCode.set(codeKey, (maintEventsByCode.get(codeKey) || 0) + 1);
    }
  }

  const goldAssetLifecycle = chillers.map(c => {
    const codeKey = c.chillerCode.toUpperCase();
    const visits = responsesByCode.get(codeKey) || [];
    const sortedVisits = [...visits].sort((a, b) => new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0));
    const openTicketCount = openTicketsByCode.get(codeKey) || 0;
    const maintenanceEventsCount = maintEventsByCode.get(codeKey) || 0;
    let healthScore = 100;
    if (c.normalizedCondition === 'Requires Maintenance') healthScore -= 35;
    if (c.normalizedCondition === 'Scrap') healthScore -= 75;
    healthScore -= Math.min(25, openTicketCount * 10);
    healthScore = Math.max(0, healthScore);

    return {
      chillerCode: c.chillerCode,
      outletKey: `${(c.customerName || 'unknown').toLowerCase()}|${(c.branch || 'unassigned').toLowerCase()}`,
      branch: c.branch,
      normalizedCondition: c.normalizedCondition,
      ytdRevenue: c.ytdRevenue,
      visitCount: visits.length,
      lastVisitAt: sortedVisits[0]?.submitted_at || null,
      openTicketCount,
      maintenanceEventsCount,
      healthScore,
      updatedAt: nowIso
    };
  });

  dbStore.lake_gold = {
    gold_rep_productivity: goldRepProductivity,
    gold_branch_performance: goldBranchPerformance,
    gold_asset_lifecycle: goldAssetLifecycle,
    lastMaterializedAt: nowIso
  };
}

/**
 * Materialize Silver and Gold marts from Bronze & current store state.
 */
export function materializeLake(dbStore, options = {}) {
  ensureSyncStoreFields(dbStore);
  const startTime = Date.now();
  const nowIso = new Date().toISOString();
  const { layers = ['silver', 'gold'], backfillFromStore = true } = options;
  const targetLayers = Array.isArray(layers) ? layers : ['silver', 'gold'];

  if (backfillFromStore !== false) {
    backfillBronzeFromStore(dbStore);
  }

  if (targetLayers.includes('silver')) {
    buildSilverLayer(dbStore, nowIso);
  }
  if (targetLayers.includes('gold')) {
    if ((dbStore.lake_silver.master_chillers || []).length === 0 && (dbStore.chillers || []).length > 0) {
      buildSilverLayer(dbStore, nowIso);
    }
    buildGoldLayer(dbStore, nowIso);
  }

  return {
    materializedAt: nowIso,
    durationMs: Date.now() - startTime,
    counts: {
      bronze: dbStore.lake_bronze.length,
      silver: {
        master_outlets: dbStore.lake_silver.master_outlets.length,
        master_chillers: dbStore.lake_silver.master_chillers.length,
        master_reps: dbStore.lake_silver.master_reps.length
      },
      gold: {
        gold_rep_productivity: dbStore.lake_gold.gold_rep_productivity.length,
        gold_branch_performance: dbStore.lake_gold.gold_branch_performance.length,
        gold_asset_lifecycle: dbStore.lake_gold.gold_asset_lifecycle.length
      }
    }
  };
}

/**
 * Build lakehouse summary for `GET /api/datalake/summary`.
 */
export function getLakehouseSummary(dbStore, user) {
  ensureSyncStoreFields(dbStore);
  const isGlobal = isAdminRole(user);
  const scope = isGlobal ? 'global' : 'supervisor';

  // Bronze breakdown
  const byEventType = {
    excel_row: 0,
    audit_event: 0,
    shift_event: 0,
    order_event: 0,
    condition_event: 0,
    coaching_event: 0
  };
  let latestIngestedAt = null;
  for (const evt of dbStore.lake_bronze || []) {
    const t = evt.eventType || 'audit_event';
    byEventType[t] = (byEventType[t] || 0) + 1;
    if (!latestIngestedAt || (evt.ingestedAt && evt.ingestedAt > latestIngestedAt)) {
      latestIngestedAt = evt.ingestedAt;
    }
  }

  let silverOutlets = dbStore.lake_silver.master_outlets || [];
  let silverChillers = dbStore.lake_silver.master_chillers || [];
  let silverReps = dbStore.lake_silver.master_reps || [];
  let goldReps = dbStore.lake_gold.gold_rep_productivity || [];
  let goldBranches = dbStore.lake_gold.gold_branch_performance || [];
  let goldAssets = dbStore.lake_gold.gold_asset_lifecycle || [];

  if (!isGlobal && user?.role === 'supervisor') {
    const userBranch = (user.branch || '').toString().trim().toLowerCase();
    const supervisedSet = getSupervisedAgentIdSet(user);

    silverChillers = silverChillers.filter(c =>
      (userBranch && (c.branch || '').toLowerCase() === userBranch) ||
      (c.assignedAgentId != null && supervisedSet.has(Number(c.assignedAgentId)))
    );
    const allowedOutletKeys = new Set(
      silverChillers.map(c => `${(c.customerName || 'unknown').toLowerCase()}|${(c.branch || 'unassigned').toLowerCase()}`)
    );
    silverOutlets = silverOutlets.filter(o =>
      (userBranch && (o.branch || '').toLowerCase() === userBranch) || allowedOutletKeys.has(o.outletKey)
    );
    silverReps = silverReps.filter(r =>
      supervisedSet.has(Number(r.agentId)) || (userBranch && (r.branch || '').toLowerCase() === userBranch)
    );
    goldReps = goldReps.filter(r =>
      supervisedSet.has(Number(r.agentId)) || (userBranch && (r.branch || '').toLowerCase() === userBranch)
    );
    goldBranches = goldBranches.filter(b => userBranch && (b.branch || '').toLowerCase() === userBranch);
    const allowedCodes = new Set(silverChillers.map(c => c.chillerCode));
    goldAssets = goldAssets.filter(a => allowedCodes.has(a.chillerCode));
  }

  const avgCompletenessScore = silverChillers.length > 0
    ? round1(silverChillers.reduce((s, c) => s + (c.completenessFlags?.completenessScore || 0), 0) / silverChillers.length)
    : 0;

  const lastMat = dbStore.lake_gold.lastMaterializedAt || dbStore.lake_silver.lastMaterializedAt || null;
  const staleAfterMinutes = 60;
  let minutesSinceMaterialization = null;
  let freshnessStatus = 'never_materialized';
  if (lastMat) {
    minutesSinceMaterialization = Math.max(0, Math.round((Date.now() - new Date(lastMat).getTime()) / 60000));
    freshnessStatus = minutesSinceMaterialization <= staleAfterMinutes ? 'fresh' : 'stale';
  }

  // Schema health check across global store
  let invalidRecords = 0;
  const warnings = [];
  for (const c of dbStore.chillers || []) {
    if (!(c.chiller_code || c.chillerCode)) invalidRecords++;
  }
  if (invalidRecords > 0) {
    warnings.push(`${invalidRecords} chiller record(s) missing chiller_code.`);
  }

  return {
    success: true,
    scope,
    bronze: {
      totalEvents: (dbStore.lake_bronze || []).length,
      byEventType,
      latestIngestedAt
    },
    silver: {
      master_outlets: silverOutlets.length,
      master_chillers: silverChillers.length,
      master_reps: silverReps.length,
      avgCompletenessScore,
      lastMaterializedAt: dbStore.lake_silver.lastMaterializedAt
    },
    gold: {
      gold_rep_productivity: goldReps.length,
      gold_branch_performance: goldBranches.length,
      gold_asset_lifecycle: goldAssets.length,
      lastMaterializedAt: dbStore.lake_gold.lastMaterializedAt
    },
    lineage: {
      freshnessStatus,
      staleAfterMinutes,
      minutesSinceMaterialization
    },
    schemaHealth: {
      status: invalidRecords === 0 ? 'healthy' : 'degraded',
      schemaVersion: '1.0.0',
      invalidRecords,
      warnings
    }
  };
}
