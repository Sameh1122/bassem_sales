import express from 'express';
import { requireAuth, requireAdmin, requireRoles, isAdminRole } from '../middleware/auth.js';
import {
  dbStore,
  ensureFreshCloudSync,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';
import { getSupervisedAgentIdSet } from '../services/chillerHelpers.js';
import { materializeLake, getLakehouseSummary } from '../services/dataLake.js';

const router = express.Router();

const MART_ALLOWLIST = {
  master_outlets: {
    layer: 'silver',
    columns: ['outletKey', 'customerName', 'branch', 'district', 'lat', 'lng', 'chillerCodes', 'totalYtdRevenue']
  },
  master_chillers: {
    layer: 'silver',
    columns: ['chillerCode', 'customerName', 'branch', 'normalizedCondition', 'efficiencyBucket', 'ytdRevenue', 'assignedAgentId']
  },
  master_reps: {
    layer: 'silver',
    columns: ['agentId', 'userId', 'name', 'branch', 'assignedChillerCount']
  },
  gold_rep_productivity: {
    layer: 'gold',
    columns: [
      'agentId', 'agentName', 'branch', 'plannedVisits', 'actualVisits',
      'routeAdherencePct', 'strikeRatePct', 'revenuePerVisit',
      'geofenceCompliancePct', 'avgMinutesPerVisit', 'shiftStatus',
      'coachingCount', 'productivityScore', 'updatedAt'
    ]
  },
  gold_branch_performance: {
    layer: 'gold',
    columns: [
      'branch', 'repCount', 'chillerCount', 'totalYtdRevenue',
      'avgAchievementPct', 'routeAdherencePct', 'geofenceCompliancePct',
      'maintenanceBacklogCount', 'avgProductivityScore', 'updatedAt'
    ]
  },
  gold_asset_lifecycle: {
    layer: 'gold',
    columns: [
      'chillerCode', 'outletKey', 'branch', 'normalizedCondition',
      'ytdRevenue', 'visitCount', 'lastVisitAt', 'openTicketCount',
      'maintenanceEventsCount', 'healthScore', 'updatedAt'
    ]
  }
};

router.get(
  '/summary',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    const summary = getLakehouseSummary(dbStore, req.user);
    return res.json(summary);
  }
);

router.post('/materialize', requireAdmin, async (req, res) => {
  await ensureFreshCloudSync();
  const { layers, backfillFromStore } = req.body || {};
  const result = materializeLake(dbStore, { layers, backfillFromStore });

  req.auditEvent.category = 'datalake';
  req.auditEvent.action = 'Materialize Lakehouse Marts';
  req.auditEvent.details = `Materialized Silver/Gold marts in ${result.durationMs}ms (Bronze=${result.counts.bronze})`;
  req.auditEvent.metadata = result.counts;

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  return res.json({
    success: true,
    ...result
  });
});

router.post(
  '/query',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();

    const body = req.body || {};
    const mart = (body.mart ?? '').toString().trim();
    const martConfig = MART_ALLOWLIST[mart];
    if (!martConfig) {
      return res.status(400).json({
        success: false,
        error: `Invalid or unsupported mart '${mart}'. Allowed marts: ${Object.keys(MART_ALLOWLIST).join(', ')}.`
      });
    }

    const sortBy = body.sortBy !== undefined && body.sortBy !== null
      ? String(body.sortBy).trim()
      : '';
    if (sortBy && !martConfig.columns.includes(sortBy)) {
      return res.status(400).json({
        success: false,
        error: `Invalid sortBy column '${sortBy}' for mart '${mart}'.`
      });
    }

    if (!dbStore.lake_silver?.lastMaterializedAt || !dbStore.lake_gold?.lastMaterializedAt) {
      materializeLake(dbStore, { backfillFromStore: true });
    }

    const sourceTable = martConfig.layer === 'silver'
      ? (dbStore.lake_silver?.[mart] || [])
      : (dbStore.lake_gold?.[mart] || []);

    let rows = [...sourceTable];

    if (!isAdminRole(req.user) && req.user.role === 'supervisor') {
      const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
      const supervised = getSupervisedAgentIdSet(req.user);
      rows = rows.filter(r => {
        if (r.agentId != null && supervised.has(Number(r.agentId))) return true;
        if (r.assignedAgentId != null && supervised.has(Number(r.assignedAgentId))) return true;
        if (userBranch && (r.branch || '').toString().trim().toLowerCase() === userBranch) return true;
        return false;
      });
    }

    const branchFilter = (body.branch ?? '').toString().trim().toLowerCase();
    if (branchFilter && branchFilter !== 'all') {
      rows = rows.filter(r => (r.branch || '').toString().trim().toLowerCase() === branchFilter);
    }

    if (body.filters && typeof body.filters === 'object' && !Array.isArray(body.filters)) {
      for (const [col, val] of Object.entries(body.filters)) {
        if (!martConfig.columns.includes(col) || val === undefined || val === null || val === '') continue;
        const targetVal = String(val).trim().toLowerCase();
        rows = rows.filter(r => String(r[col] ?? '').trim().toLowerCase() === targetVal);
      }
    }

    if (sortBy) {
      const dir = String(body.sortOrder || 'desc').toLowerCase() === 'asc' ? 1 : -1;
      rows.sort((a, b) => {
        const av = a[sortBy];
        const bv = b[sortBy];
        const an = Number(av);
        const bn = Number(bv);
        if (Number.isFinite(an) && Number.isFinite(bn)) {
          return (an - bn) * dir;
        }
        return String(av ?? '').localeCompare(String(bv ?? '')) * dir;
      });
    }

    const totalMatched = rows.length;
    const rawLimit = Number(body.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(500, Math.floor(rawLimit)) : 50;
    const sliced = rows.slice(0, limit);

    let selectedCols = martConfig.columns;
    if (Array.isArray(body.select) && body.select.length > 0) {
      const filteredCols = body.select.map(c => String(c).trim()).filter(c => martConfig.columns.includes(c));
      if (filteredCols.length > 0) {
        selectedCols = filteredCols;
      }
    }

    const projected = sliced.map(r => {
      const obj = {};
      for (const col of selectedCols) {
        obj[col] = r[col] ?? null;
      }
      return obj;
    });

    return res.json({
      success: true,
      mart,
      layer: martConfig.layer,
      totalMatched,
      returnedCount: projected.length,
      columns: selectedCols,
      rows: projected
    });
  }
);

export default router;
