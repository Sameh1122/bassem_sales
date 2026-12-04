import express from 'express';
import { requireAuth, requireRoles, isAdminRole } from '../middleware/auth.js';
import {
  dbStore,
  ensureSyncStoreFields,
  ensureFreshCloudSync,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';
import { getSupervisedAgentIdSet, parseNumericValue } from '../services/chillerHelpers.js';
import { appendBronzeEvent, computeProductivity360 } from '../services/dataLake.js';

const router = express.Router();

function getTodayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

router.post('/shifts', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const { action, lat, lng, odometerKm, note, notes } = req.body || {};
  const normalizedAction = (action ?? '').toString().trim().toLowerCase();
  if (normalizedAction !== 'start' && normalizedAction !== 'end') {
    return res.status(400).json({
      success: false,
      error: "Invalid action. Must be 'start' or 'end'."
    });
  }

  const todayStr = getTodayUtcDate();
  const nowIso = new Date().toISOString();
  const parsedLat = parseNumericValue(lat);
  const parsedLng = parseNumericValue(lng);
  const parsedOdo = parseNumericValue(odometerKm);
  const cleanNote = (note ?? notes ?? '').toString().trim() || null;

  if (normalizedAction === 'start') {
    const existingActive = dbStore.shift_logs.find(
      s => s.userId === req.user.id && s.status === 'active'
    );
    if (existingActive) {
      return res.status(409).json({
        success: false,
        error: 'An active shift is already open. End your current shift before starting a new one.',
        activeShift: existingActive
      });
    }

    const shift = {
      id: `shf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: req.user.id,
      agentId: req.user.agentId ?? null,
      userName: req.user.name || req.user.username || req.user.email,
      role: req.user.role,
      branch: req.user.branch || null,
      date: todayStr,
      status: 'active',
      startedAt: nowIso,
      endedAt: null,
      startLat: parsedLat,
      startLng: parsedLng,
      endLat: null,
      endLng: null,
      startOdometerKm: parsedOdo,
      endOdometerKm: null,
      durationMinutes: 0,
      distanceKm: null,
      visitsCompleted: 0,
      geofencedVisits: 0,
      notes: cleanNote
    };

    dbStore.shift_logs.push(shift);

    appendBronzeEvent(
      dbStore,
      'shift_event',
      {
        action: 'start',
        shiftId: shift.id,
        userId: shift.userId,
        agentId: shift.agentId,
        branch: shift.branch,
        lat: parsedLat,
        lng: parsedLng
      },
      req.user,
      {
        source: 'api/workforce/shifts',
        idempotencyKey: `shift_${shift.id}_start`
      }
    );

    req.auditEvent.category = 'workforce';
    req.auditEvent.action = 'Shift Started';
    req.auditEvent.details = `User ${shift.userName} started shift ${shift.id}`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      shift
    });
  }

  // action === 'end'
  const activeShift = dbStore.shift_logs.find(
    s => s.userId === req.user.id && s.status === 'active'
  );
  if (!activeShift) {
    return res.status(400).json({
      success: false,
      error: 'No active shift found to end.'
    });
  }

  const startMs = new Date(activeShift.startedAt).getTime();
  const durationMinutes = Number.isFinite(startMs)
    ? Math.max(1, Math.round((Date.now() - startMs) / 60000))
    : 1;

  const shiftDate = activeShift.date || todayStr;
  const todaysResponses = (dbStore.form_responses || []).filter(r => {
    const matchesUser = (r.submitted_by_user_id != null && r.submitted_by_user_id === req.user.id) ||
      (req.user.agentId != null && Number(r.agent_id) === Number(req.user.agentId));
    if (!matchesUser) return false;
    const subDate = (r.submitted_at || '').toString().slice(0, 10);
    return subDate === shiftDate;
  });

  const visitsCompleted = todaysResponses.length;
  const geofencedVisits = todaysResponses.filter(r => {
    if (r.geofence_verified === true) return true;
    const d = parseNumericValue(r.checkInDistanceM ?? r.distance_m ?? r.geofence_distance_m);
    return d !== null && d <= 100;
  }).length;
  const geofenceComplianceTodayPct = visitsCompleted > 0
    ? Math.round((geofencedVisits / visitsCompleted) * 1000) / 10
    : 0;

  let distanceKm = null;
  if (parsedOdo !== null && activeShift.startOdometerKm !== null && activeShift.startOdometerKm !== undefined) {
    const diff = parsedOdo - Number(activeShift.startOdometerKm);
    if (diff >= 0) distanceKm = Math.round(diff * 10) / 10;
  }

  activeShift.status = 'completed';
  activeShift.endedAt = nowIso;
  activeShift.endLat = parsedLat;
  activeShift.endLng = parsedLng;
  activeShift.endOdometerKm = parsedOdo;
  activeShift.durationMinutes = durationMinutes;
  activeShift.distanceKm = distanceKm;
  activeShift.visitsCompleted = visitsCompleted;
  activeShift.geofencedVisits = geofencedVisits;
  if (cleanNote) {
    activeShift.notes = activeShift.notes ? `${activeShift.notes} | EOD: ${cleanNote}` : cleanNote;
  }

  appendBronzeEvent(
    dbStore,
    'shift_event',
    {
      action: 'end',
      shiftId: activeShift.id,
      userId: activeShift.userId,
      agentId: activeShift.agentId,
      durationMinutes,
      visitsCompleted,
      geofencedVisits,
      distanceKm
    },
    req.user,
    {
      source: 'api/workforce/shifts',
      idempotencyKey: `shift_${activeShift.id}_end`
    }
  );

  req.auditEvent.category = 'workforce';
  req.auditEvent.action = 'Shift Ended';
  req.auditEvent.details = `User ${activeShift.userName} ended shift ${activeShift.id} (${durationMinutes}m, ${visitsCompleted} visits)`;

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  return res.json({
    success: true,
    shift: activeShift,
    eodSummary: {
      durationMinutes,
      distanceKm,
      visitsCompleted,
      geofencedVisits,
      visitsCompletedToday: visitsCompleted,
      geofenceComplianceTodayPct
    }
  });
});

router.get('/shifts', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const dateFilter = (req.query.date ?? '').toString().trim();
  const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
  const statusFilter = (req.query.status ?? '').toString().trim().toLowerCase();
  const agentIdFilter = req.query.agentId !== undefined ? Number(req.query.agentId) : null;

  let shifts = [...(dbStore.shift_logs || [])];

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent' || req.user.role === 'technician') {
      shifts = shifts.filter(
        s => s.userId === req.user.id || (req.user.agentId != null && Number(s.agentId) === Number(req.user.agentId))
      );
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
      shifts = shifts.filter(s =>
        s.userId === req.user.id ||
        (s.agentId != null && supervised.has(Number(s.agentId))) ||
        (userBranch && (s.branch || '').toString().trim().toLowerCase() === userBranch)
      );
    } else {
      shifts = [];
    }
  }

  if (dateFilter) {
    shifts = shifts.filter(s => (s.date || (s.startedAt || '').slice(0, 10)) === dateFilter);
  }
  if (branchFilter && branchFilter !== 'all') {
    shifts = shifts.filter(s => (s.branch || '').toString().trim().toLowerCase() === branchFilter);
  }
  if (statusFilter && statusFilter !== 'all') {
    shifts = shifts.filter(s => (s.status || '').toLowerCase() === statusFilter);
  }
  if (agentIdFilter !== null && Number.isFinite(agentIdFilter)) {
    shifts = shifts.filter(s => Number(s.agentId) === agentIdFilter);
  }

  shifts.sort((a, b) => new Date(b.startedAt || 0) - new Date(a.startedAt || 0));

  const activeShift = (dbStore.shift_logs || []).find(
    s => s.userId === req.user.id && s.status === 'active'
  ) || null;

  return res.json({
    success: true,
    total: shifts.length,
    activeShift,
    shifts
  });
});

router.post(
  '/coaching',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const agentId = Number(body.agentId ?? body.agent_id);
    if (!Number.isFinite(agentId) || agentId <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Valid numeric agentId is required.'
      });
    }

    const topic = (body.topic ?? '').toString().trim();
    if (!topic) {
      return res.status(400).json({
        success: false,
        error: 'Coaching topic is required.'
      });
    }

    if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      if (!supervised.has(agentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agent is outside your supervised team.'
        });
      }
    }

    const agentObj = (dbStore.agents || []).find(a => Number(a.id) === agentId) ||
      (dbStore.users || []).find(u => Number(u.agent_id) === agentId);
    const agentName = agentObj?.name || agentObj?.username || `Agent #${agentId}`;
    const branch = (body.branch ?? agentObj?.branch ?? req.user.branch ?? '').toString().trim() || null;

    const ratingRaw = parseNumericValue(body.rating);
    const rating = ratingRaw !== null ? Math.min(5, Math.max(1, Math.round(ratingRaw))) : null;

    // 7 Steps of the Call Rubric (scores 1..5)
    let stepsRubric = null;
    let rubricAvgScore = null;
    if (body.stepsRubric && typeof body.stepsRubric === 'object' && !Array.isArray(body.stepsRubric)) {
      stepsRubric = {};
      const scores = [];
      for (const [k, v] of Object.entries(body.stepsRubric)) {
        const num = parseNumericValue(v);
        if (num !== null && Number.isFinite(num)) {
          const clamped = Math.min(5, Math.max(1, Math.round(num)));
          stepsRubric[k] = clamped;
          scores.push(clamped);
        }
      }
      if (scores.length > 0) {
        rubricAvgScore = Math.round((scores.reduce((s, n) => s + n, 0) / scores.length) * 100) / 100;
      } else {
        stepsRubric = null;
      }
    }

    const accompaniedVisit = Boolean(body.accompaniedVisit ?? body.accompanied_visit ?? false);
    const chillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim() || null;
    const gpsCoPresenceVerified = Boolean(body.gpsCoPresenceVerified ?? body.gps_co_presence_verified ?? false);

    const coachingNote = {
      id: `cch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      agentId,
      agentName,
      branch,
      supervisorUserId: req.user.id,
      supervisorName: req.user.name || req.user.username || req.user.email,
      topic,
      actionItem: (body.actionItem ?? body.action_item ?? '').toString().trim() || null,
      dueDate: (body.dueDate ?? body.due_date ?? '').toString().trim() || null,
      notes: (body.notes ?? body.note ?? '').toString().trim() || null,
      rating: rating ?? (rubricAvgScore !== null ? Math.round(rubricAvgScore) : null),
      accompaniedVisit,
      stepsRubric,
      rubricAvgScore,
      chillerCode,
      gpsCoPresenceVerified,
      status: 'open',
      closureNotes: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    dbStore.coaching_notes.push(coachingNote);

    appendBronzeEvent(
      dbStore,
      'coaching_event',
      {
        action: 'created',
        coachingId: coachingNote.id,
        agentId: coachingNote.agentId,
        agentName: coachingNote.agentName,
        branch: coachingNote.branch,
        topic: coachingNote.topic,
        rating: coachingNote.rating,
        accompaniedVisit: coachingNote.accompaniedVisit,
        chillerCode: coachingNote.chillerCode,
        gpsCoPresenceVerified: coachingNote.gpsCoPresenceVerified,
        rubricAvgScore: coachingNote.rubricAvgScore,
        supervisorUserId: coachingNote.supervisorUserId
      },
      req.user,
      {
        source: 'api/workforce/coaching',
        idempotencyKey: `coaching_${coachingNote.id}`
      }
    );

    req.auditEvent.category = 'workforce';
    req.auditEvent.action = accompaniedVisit ? 'Accompanied Coaching Logged' : 'Coaching Note Logged';
    req.auditEvent.details = `Logged coaching note ${coachingNote.id} for ${agentName} (${topic})`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      coachingNote
    });
  }
);

router.patch(
  '/coaching/:id',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const note = (dbStore.coaching_notes || []).find(n => n.id === req.params.id);
    if (!note) {
      return res.status(404).json({ success: false, error: `Coaching note '${req.params.id}' not found.` });
    }

    if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      if (!supervised.has(Number(note.agentId))) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agent is outside your supervised team.'
        });
      }
    }

    const body = req.body || {};
    const nowIso = new Date().toISOString();

    if (body.status !== undefined) {
      const st = String(body.status).trim().toLowerCase();
      if (st !== 'open' && st !== 'completed') {
        return res.status(400).json({ success: false, error: "status must be 'open' or 'completed'." });
      }
      note.status = st;
      if (st === 'completed') {
        note.completedAt = nowIso;
        note.completedByUserId = req.user.id;
      } else {
        note.completedAt = null;
      }
    }
    if (body.closureNotes !== undefined || body.closure_notes !== undefined) {
      note.closureNotes = (body.closureNotes ?? body.closure_notes ?? '').toString().trim() || null;
    }
    if (body.notes !== undefined) {
      note.notes = (body.notes ?? '').toString().trim() || null;
    }
    if (body.stepsRubric && typeof body.stepsRubric === 'object' && !Array.isArray(body.stepsRubric)) {
      const stepsRubric = {};
      const scores = [];
      for (const [k, v] of Object.entries(body.stepsRubric)) {
        const num = parseNumericValue(v);
        if (num !== null && Number.isFinite(num)) {
          const clamped = Math.min(5, Math.max(1, Math.round(num)));
          stepsRubric[k] = clamped;
          scores.push(clamped);
        }
      }
      if (scores.length > 0) {
        note.stepsRubric = stepsRubric;
        note.rubricAvgScore = Math.round((scores.reduce((s, n) => s + n, 0) / scores.length) * 100) / 100;
      }
    }
    if (body.gpsCoPresenceVerified !== undefined) {
      note.gpsCoPresenceVerified = Boolean(body.gpsCoPresenceVerified);
    }
    note.updatedAt = nowIso;

    appendBronzeEvent(
      dbStore,
      'coaching_event',
      {
        action: note.status === 'completed' ? 'completed' : 'updated',
        coachingId: note.id,
        agentId: note.agentId,
        status: note.status,
        rubricAvgScore: note.rubricAvgScore
      },
      req.user,
      { source: 'api/workforce/coaching' }
    );

    req.auditEvent.category = 'workforce';
    req.auditEvent.action = 'Coaching Note Updated';
    req.auditEvent.details = `Updated coaching note ${note.id} -> status=${note.status}`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.json({
      success: true,
      coachingNote: note
    });
  }
);

router.get('/coaching', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  let notes = [...(dbStore.coaching_notes || [])];
  const agentIdFilter = req.query.agentId !== undefined ? Number(req.query.agentId) : null;

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      if (agentIdFilter !== null && agentIdFilter !== Number(req.user.agentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agents can only view their own coaching notes.'
        });
      }
      notes = notes.filter(n => Number(n.agentId) === Number(req.user.agentId));
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
      if (agentIdFilter !== null && !supervised.has(agentIdFilter)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Requested agent is outside your supervised team.'
        });
      }
      notes = notes.filter(
        n => supervised.has(Number(n.agentId)) ||
          (userBranch && (n.branch || '').toString().trim().toLowerCase() === userBranch)
      );
    } else {
      notes = [];
    }
  }

  if (agentIdFilter !== null && Number.isFinite(agentIdFilter)) {
    notes = notes.filter(n => Number(n.agentId) === agentIdFilter);
  }

  notes.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  return res.json({
    success: true,
    total: notes.length,
    coachingNotes: notes
  });
});

// ==========================================
// Sales Targets (Branch -> Rep Monthly / Weekly Quotas)
// ==========================================

router.get('/targets', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const periodFilter = (req.query.period ?? '').toString().trim();
  const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
  const rawAgentId = req.query.agentId !== undefined ? Number(req.query.agentId) : null;

  let targets = [...(dbStore.sales_targets || [])];

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      if (rawAgentId !== null && rawAgentId !== Number(req.user.agentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agents can only view their own sales targets.'
        });
      }
      targets = targets.filter(t => Number(t.agentId) === Number(req.user.agentId));
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      const uBranch = (req.user.branch || '').toString().trim().toLowerCase();
      if (rawAgentId !== null && !supervised.has(rawAgentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Requested agent is outside your supervised team.'
        });
      }
      targets = targets.filter(t =>
        supervised.has(Number(t.agentId)) ||
        (uBranch && (t.branch || '').toString().trim().toLowerCase() === uBranch)
      );
    } else {
      targets = [];
    }
  }

  if (periodFilter) {
    targets = targets.filter(t => (t.period || '') === periodFilter);
  }
  if (branchFilter && branchFilter !== 'all') {
    targets = targets.filter(t => (t.branch || '').toString().trim().toLowerCase() === branchFilter);
  }
  if (rawAgentId !== null && Number.isFinite(rawAgentId)) {
    targets = targets.filter(t => Number(t.agentId) === rawAgentId);
  }

  targets.sort((a, b) => String(b.period || '').localeCompare(String(a.period || '')) || Number(a.agentId) - Number(b.agentId));

  return res.json({
    success: true,
    total: targets.length,
    targets
  });
});

router.post(
  '/targets',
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

    const period = (body.period ?? new Date().toISOString().slice(0, 7)).toString().trim();
    if (!/^\d{4}-(\d{2}|W\d{2})$/i.test(period)) {
      return res.status(400).json({
        success: false,
        error: "period must be in 'YYYY-MM' (monthly) or 'YYYY-Wxx' (weekly) format."
      });
    }

    const targetNsvRaw = parseNumericValue(body.targetNsv ?? body.revenueTarget ?? body.target_nsv);
    if (targetNsvRaw === null || !Number.isFinite(targetNsvRaw) || targetNsvRaw <= 0) {
      return res.status(400).json({
        success: false,
        error: 'targetNsv (or revenueTarget) must be a positive number.'
      });
    }

    const agentObj = (dbStore.agents || []).find(a => Number(a.id) === agentId) ||
      (dbStore.users || []).find(u => Number(u.agent_id) === agentId);
    const branch = (body.branch ?? agentObj?.branch ?? req.user.branch ?? 'Unassigned').toString().trim() || 'Unassigned';

    if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      const uBranch = (req.user.branch || '').toString().trim().toLowerCase();
      if (!supervised.has(agentId) && (!uBranch || branch.toLowerCase() !== uBranch)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agent is outside your supervised team or branch.'
        });
      }
    }

    const targetCases = Math.max(0, Number(parseNumericValue(body.targetCases ?? body.volumeTargetCases ?? body.target_cases) ?? 0));
    const targetEcoCalls = Math.max(0, Math.round(Number(parseNumericValue(body.targetEcoCalls ?? body.ecoCallsTarget ?? body.target_eco_calls) ?? 0)));
    const baseCommissionEgp = Math.max(0, Number(parseNumericValue(body.baseCommissionEgp ?? body.base_commission_egp) ?? 1500));
    const focusSkuCodes = Array.isArray(body.focusSkuCodes ?? body.focus_sku_codes)
      ? (body.focusSkuCodes ?? body.focus_sku_codes).map(s => String(s).trim().toUpperCase()).filter(Boolean)
      : [];

    const nowIso = new Date().toISOString();
    const existing = dbStore.sales_targets.find(
      t => Number(t.agentId) === agentId && String(t.period) === period
    );

    let target;
    let statusCode = 201;
    if (existing) {
      statusCode = 200;
      existing.branch = branch;
      existing.targetNsv = Math.round(targetNsvRaw * 100) / 100;
      existing.revenueTarget = existing.targetNsv;
      existing.targetCases = Math.round(targetCases * 100) / 100;
      existing.volumeTargetCases = existing.targetCases;
      existing.targetEcoCalls = targetEcoCalls;
      existing.ecoCallsTarget = targetEcoCalls;
      existing.focusSkuCodes = focusSkuCodes;
      existing.baseCommissionEgp = Math.round(baseCommissionEgp * 100) / 100;
      existing.updatedByUserId = req.user.id;
      existing.updatedAt = nowIso;
      target = existing;
    } else {
      target = {
        id: `tgt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        agentId,
        agentName: agentObj?.name || agentObj?.username || `Agent #${agentId}`,
        branch,
        period,
        targetNsv: Math.round(targetNsvRaw * 100) / 100,
        revenueTarget: Math.round(targetNsvRaw * 100) / 100,
        targetCases: Math.round(targetCases * 100) / 100,
        volumeTargetCases: Math.round(targetCases * 100) / 100,
        targetEcoCalls,
        ecoCallsTarget: targetEcoCalls,
        focusSkuCodes,
        baseCommissionEgp: Math.round(baseCommissionEgp * 100) / 100,
        createdByUserId: req.user.id,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      dbStore.sales_targets.push(target);
    }

    appendBronzeEvent(
      dbStore,
      'sales_target_event',
      {
        action: statusCode === 201 ? 'target_created' : 'target_updated',
        targetId: target.id,
        agentId: target.agentId,
        period: target.period,
        targetNsv: target.targetNsv,
        targetCases: target.targetCases,
        targetEcoCalls: target.targetEcoCalls
      },
      req.user,
      { source: 'api/workforce/targets' }
    );

    req.auditEvent.category = 'workforce';
    req.auditEvent.action = statusCode === 201 ? 'Sales Target Created' : 'Sales Target Updated';
    req.auditEvent.details = `Target for Agent #${agentId} (${period}): NSV=${target.targetNsv} EGP`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(statusCode).json({
      success: true,
      target
    });
  }
);

function resolveAttainmentTier(attainmentPct) {
  if (attainmentPct === null || attainmentPct === undefined) {
    return { tier: 'No Target Configured', multiplier: 0.0 };
  }
  if (attainmentPct >= 115) return { tier: 'Super-Accelerator (>=115%)', multiplier: 1.5 };
  if (attainmentPct >= 100) return { tier: 'Accelerator (100-114%)', multiplier: 1.25 };
  if (attainmentPct >= 80) return { tier: 'Standard (80-99%)', multiplier: 1.0 };
  return { tier: 'Below Threshold (<80%)', multiplier: 0.0 };
}

router.get('/commissions', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const period = (req.query.period ?? new Date().toISOString().slice(0, 7)).toString().trim();
  const branchParam = (req.query.branch ?? '').toString().trim();
  const branchFilter = branchParam && branchParam.toLowerCase() !== 'all' ? branchParam : null;
  const rawAgentId = req.query.agentId !== undefined ? Number(req.query.agentId) : null;

  let effectiveAgentId = rawAgentId;
  let effectiveBranch = branchFilter;
  let allowedAgentIds = null;

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      if (rawAgentId !== null && rawAgentId !== Number(req.user.agentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agents can only view their own commission statement.'
        });
      }
      effectiveAgentId = req.user.agentId;
      effectiveBranch = null;
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      if (rawAgentId !== null && !supervised.has(rawAgentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Requested agent is outside your supervision scope.'
        });
      }
      if (supervised.size > 0) {
        allowedAgentIds = supervised;
      } else if (req.user.branch) {
        effectiveBranch = req.user.branch;
      } else {
        allowedAgentIds = new Set();
      }
    } else {
      allowedAgentIds = new Set();
    }
  }

  const scorecard = computeProductivity360(dbStore, {
    branchFilter: effectiveBranch,
    agentIdFilter: effectiveAgentId,
    allowedAgentIds
  });

  // Aggregate period orders (NSV, GrandTotal, Cases) per agent
  const orderStatsByAgent = new Map();
  for (const ord of (dbStore.orders || [])) {
    const aId = Number(ord.agentId);
    if (!Number.isFinite(aId)) continue;
    const ordPeriod = (ord.createdAt || '').toString().slice(0, 7);
    if (period.length === 7 && ordPeriod && ordPeriod !== period) continue;
    const cur = orderStatsByAgent.get(aId) || { orderNsv: 0, orderRevenue: 0, orderCases: 0, ecoOutlets: new Set() };
    const nsv = Number(ord.netSalesValue ?? ord.netBeforeTax ?? ord.totalAmount ?? ord.grandTotal ?? 0);
    const grand = Number(ord.grandTotal ?? ord.totalAmount ?? nsv);
    cur.orderNsv += nsv;
    cur.orderRevenue += grand;
    cur.orderCases += Number(ord.totalCases || 0);
    if (nsv > 0 && ord.chillerCode) cur.ecoOutlets.add(String(ord.chillerCode).trim().toUpperCase());
    orderStatsByAgent.set(aId, cur);
  }

  // Count QR-verified + Geofence-verified check-ins in period (from form_responses & no_order_logs)
  const checkInByAgent = new Map();
  const recordCheckIn = (aId, isVerified, isQr) => {
    if (!Number.isFinite(aId)) return;
    const cur = checkInByAgent.get(aId) || { total: 0, verified: 0, qrVerified: 0 };
    cur.total++;
    if (isVerified) cur.verified++;
    if (isQr) cur.qrVerified++;
    checkInByAgent.set(aId, cur);
  };

  for (const resp of (dbStore.form_responses || [])) {
    let aId = resp.agent_id != null ? Number(resp.agent_id) : null;
    if (aId === null && resp.submitted_by_user_id != null) {
      const u = (dbStore.users || []).find(usr => usr.id === resp.submitted_by_user_id);
      if (u?.agent_id != null) aId = Number(u.agent_id);
    }
    if (aId === null) continue;
    if (period.length === 7 && resp.submitted_at && String(resp.submitted_at).slice(0, 7) !== period) continue;
    const isQr = Boolean(resp.qrCodeVerified === true || resp.qr_code_verified === true);
    const dist = parseNumericValue(resp.checkInDistanceM ?? resp.distance_m ?? resp.geofence_distance_m);
    const isGeo = resp.geofence_verified === true || resp.geofenceVerified === true || (dist !== null && dist <= 100);
    if (isQr || isGeo || dist !== null || resp.geofence_verified !== undefined) {
      recordCheckIn(aId, isGeo || isQr, isQr);
    }
  }

  for (const n of (dbStore.no_order_logs || [])) {
    const aId = Number(n.agentId);
    if (!Number.isFinite(aId)) continue;
    const nPeriod = (n.visitDate || n.createdAt || '').toString().slice(0, 7);
    if (period.length === 7 && nPeriod && nPeriod !== period) continue;
    const isQr = Boolean(n.qrCodeVerified === true);
    const isGeo = Boolean(n.geofenceVerified === true || (n.checkInDistanceM !== null && n.checkInDistanceM <= 100));
    recordCheckIn(aId, Boolean(n.verified || isGeo || isQr), isQr);
  }

  const GEOFENCE_GATE_PCT = 85.0;
  const DEFAULT_BASE_ALLOWANCE = 1500.0;

  const reps = (scorecard.reps || []).map(rep => {
    const aId = Number(rep.agentId);
    const targetRow = (dbStore.sales_targets || []).find(
      t => Number(t.agentId) === aId && String(t.period) === period
    );
    const targetNsv = targetRow ? Number(targetRow.targetNsv ?? targetRow.revenueTarget ?? 0) : 0;
    const targetConfigured = Boolean(targetRow && targetNsv > 0);

    const stats = orderStatsByAgent.get(aId) || { orderNsv: 0, orderRevenue: 0, orderCases: 0, ecoOutlets: new Set() };
    const orderNsv = Math.round(stats.orderNsv * 100) / 100;
    const orderRevenue = Math.round(stats.orderRevenue * 100) / 100;

    // Quota-based attainment: strictly actual orderNsv / targetNsv * 100 (NEVER fabricated from visit count!)
    const attainmentPct = targetConfigured
      ? Math.round((orderNsv / targetNsv) * 1000) / 10
      : null;

    const { tier, multiplier } = resolveAttainmentTier(attainmentPct);

    // Check-In verification gate: honors BOTH geofenceVerified AND Chiller QR/Barcode Check-In (qrCodeVerified)
    const ci = checkInByAgent.get(aId);
    const geofenceCompliancePct = ci && ci.total > 0
      ? Math.round((ci.verified / ci.total) * 1000) / 10
      : Math.round((Number(rep.geofenceCompliancePct) || 0) * 10) / 10;
    const qrVerifiedCount = ci ? ci.qrVerified : 0;
    // SPR-40 S1: Unshifted orders in the period auto-fail the compliance gate (no bonus for ghost selling!)
    const unshiftedOrdersInPeriod = (dbStore.orders || []).filter(o =>
      Number(o.agentId) === aId &&
      o.shiftActive === false &&
      (period.length !== 7 || String(o.createdAt || '').slice(0, 7) === period)
    ).length;
    const unshiftedPenaltyApplied = unshiftedOrdersInPeriod > 0;
    // SPR-38 Tiered Geofence Gate (crediting QR-verified check-ins):
    // >= 85%: 100% bonus | 75% - 84.9%: 75% bonus | < 75%: 0% bonus
    const rawGateFactor = geofenceCompliancePct >= GEOFENCE_GATE_PCT
      ? 1.0
      : (geofenceCompliancePct >= 75 ? 0.75 : 0);
    const geofenceGateFactor = unshiftedPenaltyApplied ? 0 : rawGateFactor;
    const geofenceGatePassed = geofenceGateFactor > 0;

    const baseAllowance = targetRow && Number(targetRow.baseCommissionEgp) > 0
      ? Number(targetRow.baseCommissionEgp)
      : DEFAULT_BASE_ALLOWANCE;

    const baseCommission = targetConfigured
      ? Math.round((baseAllowance + orderNsv * 0.02) * 100) / 100
      : 0;
    const bonusCommission = targetConfigured && geofenceGatePassed
      ? Math.round((baseCommission * 0.5 * multiplier * geofenceGateFactor) * 100) / 100
      : 0;
    const totalCommission = Math.round((baseCommission + bonusCommission) * 100) / 100;

    return {
      agentId: rep.agentId,
      agentName: rep.agentName,
      branch: rep.branch,
      period,
      targetConfigured,
      hasTarget: targetConfigured,
      targetNsv: targetConfigured ? targetNsv : null,
      orderNsv,
      orderRevenue,
      orderCases: Math.round(stats.orderCases * 100) / 100,
      ecoCalls: stats.ecoOutlets.size,
      attainmentPct,
      attainmentTier: tier,
      multiplier,
      geofenceCompliancePct,
      qrVerifiedCount,
      geofenceGateThresholdPct: GEOFENCE_GATE_PCT,
      geofenceGateFactor,
      geofenceGatePassed,
      unshiftedOrdersInPeriod,
      unshiftedPenaltyApplied,
      baseCommission,
      bonusCommission,
      totalCommission
    };
  });

  const totalPayout = Math.round(reps.reduce((s, r) => s + r.totalCommission, 0) * 100) / 100;
  const gatePassCount = reps.filter(r => r.geofenceGatePassed).length;
  const repsWithTarget = reps.filter(r => r.targetConfigured && r.attainmentPct !== null);
  const avgAttainmentPct = repsWithTarget.length > 0
    ? Math.round((repsWithTarget.reduce((s, r) => s + r.attainmentPct, 0) / repsWithTarget.length) * 10) / 10
    : null;

  return res.json({
    success: true,
    period,
    summary: {
      repCount: reps.length,
      targetsConfiguredCount: repsWithTarget.length,
      totalPayout,
      gatePassCount,
      avgAttainmentPct,
      geofenceGateThresholdPct: GEOFENCE_GATE_PCT
    },
    reps
  });
});

export default router;
