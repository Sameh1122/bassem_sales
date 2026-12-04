import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { dbStore, ensureFreshCloudSync } from '../services/storage.js';
import { buildBiSnapshot, computeGrossToNetWaterfall, VALID_BI_PERIODS } from '../services/analyticsEngine.js';
import {
  filterRowsByTerritory,
  parseRawData,
  parseNumericValue,
  extractYtdInvoice,
  classifyEfficiencyBucket,
  normalizeCondition,
  getChillerVisitInfo
} from '../services/chillerHelpers.js';

const router = express.Router();
const VALID_HEATMAP_METRICS = ['revenue', 'density', 'gaps'];

router.get('/bi', requireAuth, async (req, res) => {
  const rawPeriod = (req.query.period ?? '').toString().trim().toLowerCase();
  if (rawPeriod && !VALID_BI_PERIODS.includes(rawPeriod)) {
    return res.status(400).json({
      success: false,
      error: `Invalid period '${req.query.period}'. Must be one of: ${VALID_BI_PERIODS.join(', ')}.`
    });
  }

  await ensureFreshCloudSync();
  const snapshot = buildBiSnapshot({
    store: dbStore,
    user: req.user,
    query: req.query
  });

  return res.json(snapshot);
});

// GET /api/analytics/gross-to-net (Sprint 36 — Zero Fabricated Numbers GTN Waterfall & Distribution KPIs)
router.get('/gross-to-net', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  const result = computeGrossToNetWaterfall(dbStore, {
    user: req.user,
    branch: req.query.branch,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  return res.json(result);
});

router.get('/heatmap', requireAuth, async (req, res) => {
  const metricRaw = (req.query.metric ?? 'density').toString().trim().toLowerCase();
  if (!VALID_HEATMAP_METRICS.includes(metricRaw)) {
    return res.status(400).json({
      success: false,
      error: `Invalid metric '${req.query.metric}'. Must be one of: ${VALID_HEATMAP_METRICS.join(', ')}.`
    });
  }

  await ensureFreshCloudSync();

  const branchParam = (req.query.branch ?? '').toString().trim().toLowerCase();
  let rows = filterRowsByTerritory(dbStore.chillers || [], req.user, dbStore);
  if (branchParam && branchParam !== 'all') {
    rows = rows.filter(r => (r.branch || '').toString().trim().toLowerCase() === branchParam);
  }

  const cellMap = new Map();
  let totalChillersMapped = 0;

  for (const r of rows) {
    const raw = parseRawData(r);
    const lat = parseNumericValue(r.latitude ?? r.lat ?? raw['Latitude']);
    const lng = parseNumericValue(r.longitude ?? r.lng ?? raw['Longitude']);
    if (lat === null || lng === null || (lat === 0 && lng === 0)) continue;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;

    totalChillersMapped++;
    const cellLat = Math.round(lat * 100) / 100;
    const cellLng = Math.round(lng * 100) / 100;
    const key = `${cellLat.toFixed(2)},${cellLng.toFixed(2)}`;

    if (!cellMap.has(key)) {
      cellMap.set(key, {
        cellKey: key,
        lat: cellLat,
        lng: cellLng,
        branch: r.branch || '',
        chillerCount: 0,
        totalRevenue: 0,
        gapCount: 0
      });
    }

    const cell = cellMap.get(key);
    cell.chillerCount += 1;

    const rev = extractYtdInvoice(raw);
    cell.totalRevenue += rev;

    const effBucket = classifyEfficiencyBucket(r, raw);
    const cond = normalizeCondition(r.condition);
    const visitInfo = getChillerVisitInfo(r.chiller_code || r.chillerCode, r.customer_name || r.customerName, dbStore);
    const isGap = effBucket === 'critical' || effBucket === 'underperforming' || cond !== 'Operational' || visitInfo.visitStatus === 'not_visited';
    if (isGap) {
      cell.gapCount += 1;
    }
  }

  let cells = Array.from(cellMap.values()).map(c => {
    const totalRevenue = Math.round(c.totalRevenue * 100) / 100;
    const value = metricRaw === 'revenue'
      ? totalRevenue
      : (metricRaw === 'gaps' ? c.gapCount : c.chillerCount);
    return {
      ...c,
      totalRevenue,
      value
    };
  });

  const maxCellValue = cells.reduce((max, c) => (c.value > max ? c.value : max), 0);
  const totalValue = Math.round(cells.reduce((sum, c) => sum + c.value, 0) * 100) / 100;

  cells = cells
    .map(c => ({
      ...c,
      intensity: maxCellValue > 0 ? Math.round((c.value / maxCellValue) * 1000) / 1000 : 0
    }))
    .sort((a, b) => b.value - a.value);

  return res.json({
    success: true,
    metric: metricRaw,
    gridResolutionDeg: 0.01,
    summary: {
      totalCells: cells.length,
      totalChillersMapped,
      maxCellValue,
      totalValue
    },
    cells
  });
});

export default router;
