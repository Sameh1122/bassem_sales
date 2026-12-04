import express from 'express';
import crypto from 'crypto';
import { requireAuth, isAdminRole } from '../middleware/auth.js';
import {
  dbStore,
  ensureSyncStoreFields,
  ensureFreshCloudSync,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';
import { canUserAccessChiller } from '../services/chillerHelpers.js';
import { appendBronzeEvent } from '../services/dataLake.js';
import { safeTimingCompare } from '../utils/security.js';

const router = express.Router();

const IOT_TEMP_WARNING_C = 8.0;
const IOT_TEMP_CRITICAL_C = 10.0;
const IOT_DOOR_WARNING_COUNT = 20;

function requireAuthOrIotKey(req, res, next) {
  if (req.user) {
    return next();
  }
  const providedKey = (req.headers['x-iot-key'] || '').toString().trim();
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const envKey = (process.env.IOT_API_KEY || '').trim();
  const expectedKey = isProd ? envKey : (envKey || 'dev-iot-key-2026');
  if (providedKey && expectedKey && safeTimingCompare(providedKey, expectedKey)) {
    req.iotAuthenticated = true;
    return next();
  }
  return res.status(401).json({
    success: false,
    error: 'Authentication or valid x-iot-key header required.'
  });
}

function findChillerByCode(store, chillerCode) {
  if (!chillerCode) return null;
  const target = String(chillerCode).trim().toLowerCase();
  return (store.chillers || []).find(
    c => (c.chiller_code || c.chillerCode || '').toString().trim().toLowerCase() === target
  ) || null;
}

function canUserAccessTelemetry(record, user, store) {
  if (!user) return false;
  if (isAdminRole(user)) return true;

  const chiller = findChillerByCode(store, record.chillerCode);
  if (chiller) {
    return canUserAccessChiller(chiller, user, store);
  }

  if (user.role === 'technician' || user.role === 'supervisor') {
    const userBranch = (user.branch || '').toString().trim().toLowerCase();
    if (!userBranch) return user.role === 'technician';
    return (record.branch || '').toString().trim().toLowerCase() === userBranch;
  }

  return false;
}

function evaluateTelemetry(tempC, doorOpenCount, powerOn) {
  const anomalies = [];
  const tempOverThreshold = tempC > IOT_TEMP_WARNING_C;
  const tempCritical = tempC >= IOT_TEMP_CRITICAL_C;
  const powerOutage = powerOn === false;
  const doorExcessive = doorOpenCount >= IOT_DOOR_WARNING_COUNT;

  if (tempOverThreshold) {
    anomalies.push(tempCritical ? 'critical_high_temp' : 'high_temp');
  }
  if (powerOutage) {
    anomalies.push('power_outage');
  }
  if (doorExcessive) {
    anomalies.push('excessive_door_opens');
  }

  let severity = 'normal';
  if (tempCritical || powerOutage) {
    severity = 'critical';
  } else if (tempOverThreshold || doorExcessive) {
    severity = 'warning';
  }

  return {
    isAnomaly: anomalies.length > 0,
    severity,
    anomalies
  };
}

function autoCreateIotTicket(store, telemetry, chiller, actor) {
  if (!Array.isArray(store.tickets)) store.tickets = [];

  const targetCode = telemetry.chillerCode.toLowerCase();
  const existingOpen = store.tickets.find(t =>
    (t.status === 'open' || t.status === 'in_progress') &&
    (t.chiller_code || '').toString().trim().toLowerCase() === targetCode &&
    t.source === 'iot_telemetry'
  );
  if (existingOpen) {
    return existingOpen;
  }

  const nowIso = new Date().toISOString();
  const slaHours = 24;
  const reasons = [];
  if (telemetry.tempC >= IOT_TEMP_CRITICAL_C) {
    reasons.push(`Critical temp ${telemetry.tempC}°C (>= ${IOT_TEMP_CRITICAL_C}°C)`);
  } else if (telemetry.tempC > IOT_TEMP_WARNING_C) {
    reasons.push(`Temp ${telemetry.tempC}°C (> ${IOT_TEMP_WARNING_C}°C)`);
  }
  if (telemetry.powerOn === false) {
    reasons.push('Power OFF');
  }

  const ticket = {
    id: Date.now() + Math.floor(Math.random() * 1000),
    chiller_id: chiller?.id ?? null,
    chiller_code: telemetry.chillerCode,
    customer_name: telemetry.customerName || chiller?.customer_name || chiller?.customerName || '',
    branch: telemetry.branch || chiller?.branch || '',
    condition: 'Requires Maintenance',
    priority: 'critical',
    sla_hours: slaHours,
    due_at: new Date(Date.now() + slaHours * 3600 * 1000).toISOString(),
    status: 'open',
    source: 'iot_telemetry',
    reason: `IoT Cold-Chain Critical Alert: ${reasons.join(' | ')}`,
    assigned_to: null,
    resolution_note: '',
    created_by: actor?.email || actor?.username || 'iot-gateway',
    created_at: nowIso,
    updated_at: nowIso,
    resolved_at: null,
    resolved_by: null
  };

  store.tickets.push(ticket);
  return ticket;
}

// POST /api/iot/telemetry (requireAuth or x-iot-key)
router.post('/telemetry', requireAuthOrIotKey, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const chillerCode = (body.chillerCode ?? '').toString().trim();
  const tempC = Number(body.tempC);
  const doorOpenCount = body.doorOpenCount !== undefined && body.doorOpenCount !== null
    ? Math.max(0, Math.round(Number(body.doorOpenCount) || 0))
    : 0;
  const powerOn = body.powerOn === undefined ? true : Boolean(body.powerOn);
  const recordedAt = body.recordedAt && !Number.isNaN(new Date(body.recordedAt).getTime())
    ? new Date(body.recordedAt).toISOString()
    : new Date().toISOString();

  if (!chillerCode) {
    return res.status(400).json({
      success: false,
      error: 'chillerCode is required.'
    });
  }
  if (!Number.isFinite(tempC) || tempC < -40 || tempC > 85) {
    return res.status(400).json({
      success: false,
      error: 'tempC must be a valid temperature between -40 and 85 °C.'
    });
  }

  const matchedChiller = findChillerByCode(dbStore, chillerCode);
  const evalResult = evaluateTelemetry(tempC, doorOpenCount, powerOn);
  const nowIso = new Date().toISOString();

  const record = {
    id: `iot_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    chillerId: matchedChiller?.id ?? null,
    chillerCode,
    customerName: (body.customerName ?? matchedChiller?.customer_name ?? matchedChiller?.customerName ?? '').toString().trim(),
    branch: (body.branch ?? matchedChiller?.branch ?? req.user?.branch ?? '').toString().trim(),
    tempC: Math.round(tempC * 10) / 10,
    doorOpenCount,
    powerOn,
    recordedAt,
    ingestedAt: nowIso,
    isAnomaly: evalResult.isAnomaly,
    severity: evalResult.severity,
    anomalies: evalResult.anomalies
  };

  dbStore.iot_telemetry.push(record);
  if (dbStore.iot_telemetry.length > 5000) {
    dbStore.iot_telemetry = dbStore.iot_telemetry.slice(-5000);
  }

  let autoCreatedTicket = null;
  if (evalResult.severity === 'critical') {
    autoCreatedTicket = autoCreateIotTicket(dbStore, record, matchedChiller, req.user);
    record.ticketId = autoCreatedTicket?.id ?? null;
  }

  appendBronzeEvent(
    dbStore,
    'iot_event',
    {
      telemetryId: record.id,
      chillerCode: record.chillerCode,
      branch: record.branch,
      tempC: record.tempC,
      doorOpenCount: record.doorOpenCount,
      powerOn: record.powerOn,
      isAnomaly: record.isAnomaly,
      severity: record.severity,
      anomalies: record.anomalies,
      autoCreatedTicketId: autoCreatedTicket?.id ?? null
    },
    req.user || { username: 'iot-gateway', role: 'system' },
    { source: 'api/iot/telemetry' }
  );

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  res.status(201).json({
    success: true,
    telemetry: record,
    isAnomaly: record.isAnomaly,
    severity: record.severity,
    anomalies: record.anomalies,
    autoCreatedTicket,
    autoTicket: autoCreatedTicket,
    ticket: autoCreatedTicket
  });
});

// GET /api/iot/alerts (requireAuth, role/territory-scoped)
router.get('/alerts', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const branchParam = (req.query.branch || '').toString().trim();
  let scoped = (dbStore.iot_telemetry || []).filter(rec =>
    canUserAccessTelemetry(rec, req.user, dbStore)
  );

  if (branchParam && branchParam.toLowerCase() !== 'all') {
    const targetBranch = branchParam.toLowerCase();
    scoped = scoped.filter(rec => ((rec.branch || '').toString().trim() || 'Unassigned').toLowerCase() === targetBranch);
  }

  // Keep latest reading per chillerCode
  const latestByCode = new Map();
  for (const rec of scoped) {
    const key = (rec.chillerCode || '').toLowerCase();
    if (!key) continue;
    const prev = latestByCode.get(key);
    if (!prev || new Date(rec.recordedAt || rec.ingestedAt || 0) >= new Date(prev.recordedAt || prev.ingestedAt || 0)) {
      latestByCode.set(key, rec);
    }
  }

  const latestReadings = Array.from(latestByCode.values()).sort(
    (a, b) => new Date(b.recordedAt || b.ingestedAt || 0) - new Date(a.recordedAt || a.ingestedAt || 0)
  );

  const severityRank = { critical: 0, warning: 1, normal: 2 };
  const alerts = latestReadings
    .filter(r => r.isAnomaly || r.severity !== 'normal')
    .sort((a, b) => {
      const rankDiff = (severityRank[a.severity] ?? 9) - (severityRank[b.severity] ?? 9);
      if (rankDiff !== 0) return rankDiff;
      return new Date(b.recordedAt || b.ingestedAt || 0) - new Date(a.recordedAt || a.ingestedAt || 0);
    });

  const monitoredUnits = latestReadings.length;
  const criticalCount = latestReadings.filter(r => r.severity === 'critical').length;
  const warningCount = latestReadings.filter(r => r.severity === 'warning').length;
  const healthyUnits = Math.max(0, monitoredUnits - criticalCount - warningCount);
  const powerOutageCount = latestReadings.filter(r => r.powerOn === false).length;
  const avgTempC = monitoredUnits > 0
    ? Math.round((latestReadings.reduce((s, r) => s + (Number(r.tempC) || 0), 0) / monitoredUnits) * 10) / 10
    : null;
  const fleetHealthPct = monitoredUnits > 0
    ? Math.round((healthyUnits / monitoredUnits) * 1000) / 10
    : 100;

  res.json({
    success: true,
    summary: {
      monitoredUnits,
      healthyUnits,
      warningCount,
      criticalCount,
      powerOutageCount,
      avgTempC,
      fleetHealthPct,
      totalTelemetryEvents: scoped.length
    },
    alerts: alerts.slice(0, 50),
    latestReadings: latestReadings.slice(0, 30)
  });
});

export default router;
