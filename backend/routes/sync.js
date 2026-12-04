import express from 'express';
import { requireAuth, requireRoles, isAdminRole } from '../middleware/auth.js';
import {
  dbStore,
  saveDbStore,
  ensureFreshCloudSync,
  persistToBlobIfConfigured,
  ensureSyncStoreFields
} from '../services/storage.js';
import {
  filterRowsByTerritory,
  formatChillerRecord,
  getSupervisedAgentIdSet,
  canUserAccessChiller
} from '../services/chillerHelpers.js';
import {
  processFormResponseSubmission,
  applyConditionUpdate,
  processOrderCreation,
  processSalesReturn,
  processPaymentCollection,
  processNoOrderLog
} from '../services/syncOperations.js';

const router = express.Router();
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

function pruneIdempotencyKeys(store, nowMs = Date.now()) {
  ensureSyncStoreFields(store);
  store.idempotency_keys = store.idempotency_keys.filter(entry => {
    const createdMs = Date.parse(entry?.createdAt || '');
    return Number.isFinite(createdMs) && (nowMs - createdMs) < IDEMPOTENCY_TTL_MS;
  });
}

function isAfterSince(timestampStr, sinceMs, isFullSync) {
  if (isFullSync) return true;
  if (!timestampStr) return true;
  const ts = Date.parse(timestampStr);
  if (Number.isNaN(ts)) return true;
  return ts > sinceMs;
}

// GET /api/sync/pull?since=<iso>
router.get('/pull', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const rawSince = typeof req.query.since === 'string' ? req.query.since.trim() : '';
  const isFullSync = rawSince.length === 0;
  let sinceMs = 0;
  let sinceIso = null;

  if (!isFullSync) {
    sinceMs = Date.parse(rawSince);
    if (Number.isNaN(sinceMs)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid since parameter: must be a valid ISO-8601 timestamp'
      });
    }
    sinceIso = new Date(sinceMs).toISOString();
  }

  // Capture cursor before filtering so clients never miss concurrent writes
  const serverTime = new Date().toISOString();

  const territoryChillers = filterRowsByTerritory(dbStore.chillers || [], req.user, dbStore);
  const chillers = territoryChillers
    .filter(r => isAfterSince(r.updated_at || r.condition_updated_at || r.created_at, sinceMs, isFullSync))
    .map(r => formatChillerRecord(r, dbStore));

  let forms = (dbStore.forms || []).filter(f => {
    if (req.user.role === 'agent') {
      const assigned = f.assigned_agent_ids || [];
      if (assigned.length > 0 && !assigned.includes(req.user.agentId)) {
        return false;
      }
    }
    return isAfterSince(f.updated_at || f.created_at, sinceMs, isFullSync);
  });

  let scopedAssignments = [];
  if (isAdminRole(req.user)) {
    scopedAssignments = dbStore.assignments || [];
  } else if (req.user.role === 'agent') {
    scopedAssignments = (dbStore.assignments || []).filter(as => as.agent_id === req.user.agentId);
  } else if (req.user.role === 'supervisor') {
    const supervisedSet = getSupervisedAgentIdSet(req.user);
    scopedAssignments = (dbStore.assignments || []).filter(as => {
      if (supervisedSet.has(Number(as.agent_id))) return true;
      const chiller = (dbStore.chillers || []).find(c =>
        (as.chiller_code && (c.chiller_code || c.chillerCode) === as.chiller_code) ||
        (as.customer_name && (c.customer_name || c.customerName || '').toLowerCase() === as.customer_name.toLowerCase())
      );
      return chiller ? canUserAccessChiller(chiller, req.user, dbStore) : false;
    });
  } else {
    scopedAssignments = [];
  }

  const assignments = scopedAssignments.filter(as =>
    isAfterSince(as.updated_at || as.assigned_at || as.created_at, sinceMs, isFullSync)
  );

  // Sprint 37 (v7.0): Commercial delta slices scoped strictly to authenticated user's role/territory
  const userBranchLower = (req.user.branch || '').toString().trim().toLowerCase();
  const supervisedSet = req.user.role === 'supervisor' ? getSupervisedAgentIdSet(req.user) : new Set();

  const skus = (dbStore.sku_master || [])
    .filter(s => s && s.isActive !== false && s.active !== false)
    .filter(s => isAfterSince(s.updatedAt || s.updated_at || s.createdAt, sinceMs, isFullSync));

  const priceLists = (dbStore.channel_price_lists || [])
    .filter(pl => {
      if (!pl || pl.isActive === false || pl.active === false) return false;
      if (!isAdminRole(req.user) && userBranchLower) {
        const plb = (pl.branch || 'ALL').toString().trim().toLowerCase();
        if (plb && plb !== 'all' && plb !== '*' && plb !== userBranchLower) return false;
      }
      return isAfterSince(pl.updatedAt || pl.updated_at || pl.createdAt, sinceMs, isFullSync);
    });

  let scopedBeats = [];
  if (isAdminRole(req.user)) {
    scopedBeats = dbStore.pjp_beats || [];
  } else if (req.user.role === 'agent') {
    scopedBeats = (dbStore.pjp_beats || []).filter(b => Number(b.agentId) === Number(req.user.agentId));
  } else if (req.user.role === 'supervisor') {
    scopedBeats = (dbStore.pjp_beats || []).filter(b =>
      supervisedSet.has(Number(b.agentId)) ||
      (userBranchLower && (b.branch || '').toString().trim().toLowerCase() === userBranchLower)
    );
  }
  const pjpBeats = scopedBeats.filter(b =>
    b && b.isActive !== false && isAfterSince(b.updatedAt || b.updated_at || b.createdAt, sinceMs, isFullSync)
  );

  // Flatten dbStore.van_stock (object map by agentId -> skuCode OR array) scoped by role
  const rawVanStockEntries = [];
  if (Array.isArray(dbStore.van_stock)) {
    rawVanStockEntries.push(...dbStore.van_stock);
  } else if (dbStore.van_stock && typeof dbStore.van_stock === 'object') {
    for (const [agentKey, skuMap] of Object.entries(dbStore.van_stock)) {
      if (!skuMap || typeof skuMap !== 'object') continue;
      for (const [skuCode, entry] of Object.entries(skuMap)) {
        if (entry && typeof entry === 'object') {
          rawVanStockEntries.push({ agentId: Number(entry.agentId ?? agentKey), skuCode: entry.skuCode || skuCode, ...entry });
        }
      }
    }
  }
  let scopedVanStock = [];
  if (isAdminRole(req.user)) {
    scopedVanStock = rawVanStockEntries;
  } else if (req.user.role === 'agent') {
    scopedVanStock = rawVanStockEntries.filter(v => Number(v.agentId) === Number(req.user.agentId));
  } else if (req.user.role === 'supervisor') {
    scopedVanStock = rawVanStockEntries.filter(v => supervisedSet.has(Number(v.agentId)));
  }
  const vanStock = scopedVanStock.filter(v =>
    isAfterSince(v.updatedAt || v.updated_at || v.createdAt, sinceMs, isFullSync)
  );

  const territoryChillerCodeSet = new Set(
    territoryChillers.map(c => (c.chiller_code || c.chillerCode || '').toString().trim().toLowerCase()).filter(Boolean)
  );
  let scopedCreditAccounts = [];
  if (isAdminRole(req.user)) {
    scopedCreditAccounts = dbStore.credit_accounts || [];
  } else if (req.user.role === 'supervisor') {
    scopedCreditAccounts = (dbStore.credit_accounts || []).filter(a =>
      (userBranchLower && (a.branch || '').toString().trim().toLowerCase() === userBranchLower) ||
      (a.agentId != null && supervisedSet.has(Number(a.agentId))) ||
      (a.chillerCode && territoryChillerCodeSet.has(String(a.chillerCode).toLowerCase()))
    );
  } else if (req.user.role === 'agent') {
    scopedCreditAccounts = (dbStore.credit_accounts || []).filter(a =>
      (req.user.agentId != null && Number(a.agentId) === Number(req.user.agentId)) ||
      (a.chillerCode && territoryChillerCodeSet.has(String(a.chillerCode).toLowerCase()))
    );
  }
  const creditLimits = scopedCreditAccounts.filter(a =>
    isAfterSince(a.updatedAt || a.updated_at || a.createdAt, sinceMs, isFullSync)
  );

  const tombstones = isFullSync
    ? { chillerCodes: [], formIds: [], assignmentIds: [] }
    : {
        chillerCodes: (dbStore.tombstones.chillers || [])
          .filter(t => isAfterSince(t.deletedAt, sinceMs, false))
          .map(t => t.id),
        formIds: (dbStore.tombstones.forms || [])
          .filter(t => isAfterSince(t.deletedAt, sinceMs, false))
          .map(t => t.id),
        assignmentIds: (dbStore.tombstones.assignments || [])
          .filter(t => isAfterSince(t.deletedAt, sinceMs, false))
          .map(t => t.id)
      };

  res.json({
    success: true,
    serverTime,
    since: sinceIso,
    isFullSync,
    counts: {
      chillers: chillers.length,
      forms: forms.length,
      assignments: assignments.length,
      skus: skus.length,
      priceLists: priceLists.length,
      pjpBeats: pjpBeats.length,
      vanStock: vanStock.length,
      creditLimits: creditLimits.length
    },
    chillers,
    forms,
    assignments,
    skus,
    priceLists,
    pjpBeats,
    vanStock,
    creditLimits,
    tombstones
  });
});

// POST /api/sync/batch
router.post(
  '/batch',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent', 'technician'),
  async (req, res) => {
    await ensureFreshCloudSync();
    const nowMs = Date.now();
    pruneIdempotencyKeys(dbStore, nowMs);

    const headerKeyRaw = req.get('Idempotency-Key');
    const headerKey = typeof headerKeyRaw === 'string' && headerKeyRaw.trim()
      ? headerKeyRaw.trim().slice(0, 128)
      : null;

    if (headerKey) {
      const batchCompositeKey = `batch:${req.user.id}:${headerKey}`;
      const existingBatch = dbStore.idempotency_keys.find(
        k => k.key === batchCompositeKey && Number(k.userId) === Number(req.user.id)
      );
      if (existingBatch && existingBatch.result) {
        return res.status(existingBatch.statusCode || 200).json({
          ...existingBatch.result,
          deduplicated: true
        });
      }
    }

    const operations = req.body?.operations;
    if (!Array.isArray(operations) || operations.length === 0 || operations.length > 50) {
      return res.status(400).json({
        success: false,
        error: 'operations must be a non-empty array with 1 to 50 items'
      });
    }

    const results = [];
    let succeededCount = 0;
    let duplicateCount = 0;
    let conflictCount = 0;
    let failedCount = 0;

    for (let index = 0; index < operations.length; index++) {
      const op = operations[index];
      const rawType = typeof op?.type === 'string' ? op.type.trim().toLowerCase() : '';
      const itemKey = typeof op?.idempotencyKey === 'string' ? op.idempotencyKey.trim() : '';

      if (!itemKey || itemKey.length > 128) {
        failedCount++;
        results.push({
          index,
          type: rawType || 'unknown',
          idempotencyKey: itemKey || null,
          status: 'error',
          statusCode: 400,
          error: 'idempotencyKey is required (1..128 chars)'
        });
        continue;
      }

      const itemCompositeKey = `item:${req.user.id}:${itemKey}`;
      const existingItem = dbStore.idempotency_keys.find(
        k => k.key === itemCompositeKey && Number(k.userId) === Number(req.user.id)
      );
      if (existingItem) {
        duplicateCount++;
        results.push({
          index,
          type: rawType || existingItem.result?.type || 'unknown',
          idempotencyKey: itemKey,
          status: 'duplicate',
          statusCode: 200,
          resourceId: existingItem.result?.resourceId ?? null
        });
        continue;
      }

      const recordItemOutcome = (canonicalType, outcome, successStatus, resourceId, extraSuccessFields = {}) => {
        if (outcome.ok) {
          succeededCount++;
          results.push({
            index,
            type: canonicalType,
            idempotencyKey: itemKey,
            status: successStatus,
            statusCode: outcome.statusCode || 201,
            resourceId,
            ...extraSuccessFields
          });
          dbStore.idempotency_keys.push({
            key: itemCompositeKey,
            userId: req.user.id,
            createdAt: new Date().toISOString(),
            statusCode: outcome.statusCode || 201,
            result: { type: canonicalType, resourceId }
          });
        } else if (outcome.statusCode === 409) {
          conflictCount++;
          failedCount++;
          results.push({
            index,
            type: canonicalType,
            idempotencyKey: itemKey,
            status: 'conflict',
            statusCode: 409,
            errorCode: outcome.errorCode || 'CONFLICT',
            error: outcome.error,
            ...(outcome.details ? { details: outcome.details } : {})
          });
        } else {
          failedCount++;
          results.push({
            index,
            type: canonicalType,
            idempotencyKey: itemKey,
            status: 'error',
            statusCode: outcome.statusCode || 400,
            ...(outcome.errorCode ? { errorCode: outcome.errorCode } : {}),
            error: outcome.error
          });
        }
      };

      if (rawType === 'form_response' || rawType === 'form-responses' || rawType === 'form-response') {
        const outcome = processFormResponseSubmission(dbStore, req.user, op.payload);
        recordItemOutcome(
          'form_response',
          outcome,
          'created',
          outcome.ok ? outcome.response.id : null,
          outcome.ok ? {
            checkInDistanceM: outcome.response.checkInDistanceM,
            geofenceVerified: outcome.response.geofenceVerified
          } : {}
        );
      } else if (rawType === 'condition') {
        const targetId = op.payload?.chillerId ?? op.payload?.chiller_code ?? op.payload?.id;
        const outcome = applyConditionUpdate(dbStore, req.user, targetId, op.payload);
        const resourceId = outcome.ok
          ? (outcome.chiller.chiller_code || outcome.chiller.chillerCode || String(outcome.chiller.id))
          : null;
        recordItemOutcome('condition', outcome, 'updated', resourceId);
      } else if (rawType === 'order') {
        const outcome = processOrderCreation(dbStore, req.user, op.payload);
        recordItemOutcome(
          'order',
          outcome,
          'created',
          outcome.ok ? outcome.order.id : null,
          outcome.ok ? {
            invoiceId: outcome.order.invoiceId,
            invoiceNumber: outcome.order.invoiceNumber,
            grandTotal: outcome.order.grandTotal
          } : {}
        );
      } else if (rawType === 'return' || rawType === 'sales_return') {
        const outcome = processSalesReturn(dbStore, req.user, op.payload);
        recordItemOutcome(
          'return',
          outcome,
          'created',
          outcome.ok ? outcome.salesReturn.id : null,
          outcome.ok ? {
            returnNumber: outcome.salesReturn.returnNumber,
            creditNoteNumber: outcome.salesReturn.creditNoteNumber,
            creditNoteAmount: outcome.salesReturn.creditNoteAmount
          } : {}
        );
      } else if (rawType === 'collection' || rawType === 'payment') {
        const outcome = processPaymentCollection(dbStore, req.user, op.payload);
        recordItemOutcome(
          'collection',
          outcome,
          'created',
          outcome.ok ? outcome.collection.id : null,
          outcome.ok ? {
            amount: outcome.collection.amount,
            paymentMethod: outcome.collection.paymentMethod,
            pdcStatus: outcome.collection.pdcStatus
          } : {}
        );
      } else if (rawType === 'no_order' || rawType === 'no-order') {
        const outcome = processNoOrderLog(dbStore, req.user, op.payload);
        recordItemOutcome(
          'no_order',
          outcome,
          'created',
          outcome.ok ? outcome.noOrderLog.id : null,
          outcome.ok ? {
            reasonCode: outcome.noOrderLog.reasonCode,
            geofenceVerified: outcome.noOrderLog.geofenceVerified
          } : {}
        );
      } else {
        failedCount++;
        results.push({
          index,
          type: rawType || 'unknown',
          idempotencyKey: itemKey,
          status: 'error',
          statusCode: 400,
          error: `Unsupported operation type: '${rawType || 'empty'}'`
        });
      }
    }

    const responseBody = {
      success: true,
      deduplicated: false,
      serverTime: new Date().toISOString(),
      processedCount: operations.length,
      succeededCount,
      duplicateCount,
      conflictCount,
      failedCount,
      results
    };

    if (headerKey) {
      dbStore.idempotency_keys.push({
        key: `batch:${req.user.id}:${headerKey}`,
        userId: req.user.id,
        createdAt: new Date().toISOString(),
        statusCode: 200,
        result: responseBody
      });
    }

    if (succeededCount > 0 || headerKey) {
      saveDbStore(dbStore);
      await persistToBlobIfConfigured(dbStore);
    }

    res.status(200).json(responseBody);
  }
);

export default router;
