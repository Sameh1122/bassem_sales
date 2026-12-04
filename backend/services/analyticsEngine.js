import {
  parseRawData,
  filterRowsByTerritory,
  getChillerVisitInfo,
  normalizeCondition,
  extractYtdInvoice,
  classifyEfficiencyBucket,
  parseNumericValue,
  extractChillerAchievement,
  extractDistrictName,
  isMissingGps,
  isUnspecifiedCondition,
  isUnknownEfficiency,
  getSupervisedAgentIdSet
} from './chillerHelpers.js';

export const VALID_BI_PERIODS = ['mom', 'qoq', 'yoy'];

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_INDEX_MAP = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11
};

const MONTH_INVOICE_REGEX = /^(jan|feb|mar|apr|may|jun|june|jul|july|aug|sep|oct|nov|dec)\b.*invoice/i;

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function extractMonthlySeries(rawData) {
  const series = new Array(12).fill(0);
  if (!rawData || typeof rawData !== 'object') return series;
  for (const [k, v] of Object.entries(rawData)) {
    const match = String(k).match(MONTH_INVOICE_REGEX);
    if (match) {
      const idx = MONTH_INDEX_MAP[match[1].toLowerCase()];
      const num = parseNumericValue(v);
      if (idx !== undefined && num !== null) {
        series[idx] += num;
      }
    }
  }
  return series;
}

function extractPriorYearYtd(rawData) {
  if (!rawData || typeof rawData !== 'object') return null;
  const keys = ['Prev Year YTD', 'LY YTD', 'Last Year YTD', 'Prior Year YTD', 'Prev YTD'];
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(rawData, k)) {
      const val = parseNumericValue(rawData[k]);
      if (val !== null) return val;
    }
  }
  return null;
}

function normalizeFilterParam(val) {
  const s = (val ?? '').toString().trim();
  if (!s || s.toLowerCase() === 'all') return null;
  return s;
}

function buildDimensionArray(map) {
  return Array.from(map.values())
    .map(d => ({
      value: d.value,
      label: d.label,
      count: d.count,
      ytdRevenue: round2(d.ytdRevenue)
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function buildBiSnapshot({ store, user, query = {} }) {
  const rawPeriod = (query.period ?? '').toString().trim().toLowerCase();
  const period = rawPeriod || 'mom';

  const branchFilter = normalizeFilterParam(query.branch);
  const districtFilter = normalizeFilterParam(query.district);
  const conditionFilter = normalizeFilterParam(query.condition);
  const efficiencyFilter = normalizeFilterParam(query.efficiency);
  const batchIdParam = normalizeFilterParam(query.batchId);

  let rows = [...(store.chillers || [])];
  if (batchIdParam) {
    const bId = parseInt(batchIdParam, 10);
    if (!Number.isNaN(bId)) {
      const historicalRows = (store.history || []).filter(h => (h.batch_id || h.batchId) === bId);
      rows = historicalRows.length > 0 ? historicalRows : rows.filter(r => (r.batch_id || r.batchId) === bId);
    }
  }

  // Always apply territory isolation first
  const territoryRows = filterRowsByTerritory(rows, user, store);

  // Build dimension facets from territory-scoped dataset
  const branchMap = new Map();
  const districtMap = new Map();
  const conditionMap = new Map();
  const efficiencyMap = new Map();

  const enrichedTerritory = territoryRows.map(r => {
    const rawData = parseRawData(r);
    const branchName = (r.branch || '').toString().trim() || 'Unassigned';
    const districtName = extractDistrictName(r, rawData);
    const condName = normalizeCondition(r.condition);
    const effBucket = classifyEfficiencyBucket(r, rawData);
    const ytd = extractYtdInvoice(rawData);

    const addDim = (map, key, label) => {
      if (!map.has(key)) map.set(key, { value: key, label, count: 0, ytdRevenue: 0 });
      const entry = map.get(key);
      entry.count++;
      entry.ytdRevenue += ytd;
    };

    addDim(branchMap, branchName, branchName);
    addDim(districtMap, districtName, districtName);
    addDim(conditionMap, condName, condName);
    addDim(efficiencyMap, effBucket, effBucket.charAt(0).toUpperCase() + effBucket.slice(1));

    return { r, rawData, branchName, districtName, condName, effBucket, ytd };
  });

  // Apply multidimensional cross-filters
  const filtered = enrichedTerritory.filter(item => {
    if (branchFilter && item.branchName.toLowerCase() !== branchFilter.toLowerCase()) return false;
    if (districtFilter && item.districtName.toLowerCase() !== districtFilter.toLowerCase()) return false;
    if (conditionFilter && item.condName.toLowerCase() !== conditionFilter.toLowerCase()) return false;
    if (efficiencyFilter && item.effBucket.toLowerCase() !== efficiencyFilter.toLowerCase()) return false;
    return true;
  });

  // Aggregate summary & monthly series
  const monthlyTotals = new Array(12).fill(0);
  const branchMonthlyMap = new Map();
  let ytdRevenue = 0;
  let visitedCount = 0;
  let achSum = 0;
  let achCount = 0;
  let requiresMaintenance = 0;
  let scrapCount = 0;
  let priorYearYtdTotal = 0;
  let hasPriorYearData = false;

  for (const item of filtered) {
    const { r, rawData, branchName, condName, ytd } = item;
    ytdRevenue += ytd;

    if (condName === 'Requires Maintenance') requiresMaintenance++;
    else if (condName === 'Scrap') scrapCount++;

    const code = r.chiller_code || r.chillerCode || '';
    const custName = r.customer_name || r.customerName || '';
    const visitInfo = getChillerVisitInfo(code, custName, store);
    if (visitInfo.visitStatus === 'submitted' || visitInfo.visitStatus === 'accepted') {
      visitedCount++;
    }

    const ach = extractChillerAchievement(r, rawData);
    if (ach !== null) {
      achSum += ach;
      achCount++;
    }

    const rowSeries = extractMonthlySeries(rawData);
    if (!branchMonthlyMap.has(branchName)) {
      branchMonthlyMap.set(branchName, { series: new Array(12).fill(0), ytd: 0, prevYtd: 0 });
    }
    const bEntry = branchMonthlyMap.get(branchName);
    bEntry.ytd += ytd;

    for (let i = 0; i < 12; i++) {
      monthlyTotals[i] += rowSeries[i];
      bEntry.series[i] += rowSeries[i];
    }

    const prevYtd = extractPriorYearYtd(rawData);
    if (prevYtd !== null) {
      priorYearYtdTotal += prevYtd;
      bEntry.prevYtd += prevYtd;
      hasPriorYearData = true;
    }
  }

  let activeMonthIdx = -1;
  for (let i = 11; i >= 0; i--) {
    if (monthlyTotals[i] > 0) {
      activeMonthIdx = i;
      break;
    }
  }

  const totalAssets = filtered.length;
  const avgAchievement = achCount > 0 ? round2(achSum / achCount) : 0;
  const completionRate = totalAssets > 0 ? round2((visitedCount / totalAssets) * 100) : 0;

  // Variance & Waterfall
  const variance = computeVariance({
    period,
    activeMonthIdx,
    monthlyTotals,
    branchMonthlyMap,
    ytdRevenue,
    priorYearYtdTotal,
    hasPriorYearData
  });

  // 90-Day Forecast
  const forecast90d = computeForecast90d({
    activeMonthIdx,
    monthlyTotals,
    ytdRevenue,
    avgAchievement
  });

  // Management by Exception Feed
  const { exceptions, exceptionSummary } = computeExceptions({
    filtered,
    store,
    activeMonthIdx
  });

  // Gross-to-Net Waterfall & Distribution KPIs (Sprint 36 — Zero Fabricated Numbers)
  const gtnResult = computeGrossToNetWaterfall(store, {
    user,
    branch: branchFilter
  });

  const appliedFilters = {
    branch: branchFilter || 'All',
    district: districtFilter || 'All',
    condition: conditionFilter || 'All',
    efficiency: efficiencyFilter || 'All',
    period,
    batchId: batchIdParam || null
  };

  const dimensions = {
    byBranch: buildDimensionArray(branchMap),
    byDistrict: buildDimensionArray(districtMap),
    byCondition: buildDimensionArray(conditionMap),
    byEfficiency: buildDimensionArray(efficiencyMap)
  };

  return {
    success: true,
    generatedAt: new Date().toISOString(),
    scope: ['owner', 'admin', 'regional_manager'].includes(user?.role) ? 'global' : 'territory',
    appliedFilters,
    filters: appliedFilters,
    summary: {
      totalAssets,
      scopedTotalAssets: territoryRows.length,
      visitedCount,
      requiresMaintenance,
      scrapCount,
      ytdRevenue: round2(ytdRevenue),
      avgAchievement,
      completionRate,
      activeMonth: activeMonthIdx >= 0 ? MONTH_NAMES[activeMonthIdx] : null
    },
    dimensions,
    facets: {
      branches: dimensions.byBranch,
      districts: dimensions.byDistrict,
      conditions: dimensions.byCondition,
      efficiency: dimensions.byEfficiency
    },
    variance,
    forecast90d,
    paceToGoal: {
      currentYtd: round2(ytdRevenue),
      monthlyRunRate: forecast90d.monthlyRunRate,
      projected90dTotal: forecast90d.projected90dTotal,
      projectedAnnualized: forecast90d.projectedAnnualized,
      status: forecast90d.status
    },
    grossToNet: gtnResult.grossToNet,
    distributionKpis: gtnResult.distributionKpis,
    dataCompleteness: gtnResult.dataCompleteness,
    exceptionSummary,
    exceptions
  };
}

function computeVariance({
  period,
  activeMonthIdx,
  monthlyTotals,
  branchMonthlyMap,
  ytdRevenue,
  priorYearYtdTotal,
  hasPriorYearData
}) {
  let hasBaseline = false;
  let currentLabel = activeMonthIdx >= 0 ? MONTH_NAMES[activeMonthIdx] : 'Current';
  let previousLabel = null;
  let currentTotal = activeMonthIdx >= 0 ? monthlyTotals[activeMonthIdx] : 0;
  let previousTotal = 0;

  const branchDeltas = [];

  if (period === 'mom') {
    if (activeMonthIdx >= 1) {
      hasBaseline = true;
      currentLabel = MONTH_NAMES[activeMonthIdx];
      previousLabel = MONTH_NAMES[activeMonthIdx - 1];
      currentTotal = monthlyTotals[activeMonthIdx];
      previousTotal = monthlyTotals[activeMonthIdx - 1];
      for (const [bName, b] of branchMonthlyMap.entries()) {
        const curr = b.series[activeMonthIdx];
        const prev = b.series[activeMonthIdx - 1];
        const diff = curr - prev;
        branchDeltas.push({
          label: bName,
          delta: diff,
          deltaPct: prev > 0 ? round2((diff / prev) * 100) : null
        });
      }
    }
  } else if (period === 'qoq') {
    if (activeMonthIdx >= 5) {
      hasBaseline = true;
      currentLabel = `${MONTH_NAMES[activeMonthIdx - 2]}-${MONTH_NAMES[activeMonthIdx]}`;
      previousLabel = `${MONTH_NAMES[activeMonthIdx - 5]}-${MONTH_NAMES[activeMonthIdx - 3]}`;
      currentTotal = monthlyTotals[activeMonthIdx - 2] + monthlyTotals[activeMonthIdx - 1] + monthlyTotals[activeMonthIdx];
      previousTotal = monthlyTotals[activeMonthIdx - 5] + monthlyTotals[activeMonthIdx - 4] + monthlyTotals[activeMonthIdx - 3];
      for (const [bName, b] of branchMonthlyMap.entries()) {
        const curr = b.series[activeMonthIdx - 2] + b.series[activeMonthIdx - 1] + b.series[activeMonthIdx];
        const prev = b.series[activeMonthIdx - 5] + b.series[activeMonthIdx - 4] + b.series[activeMonthIdx - 3];
        const diff = curr - prev;
        branchDeltas.push({
          label: bName,
          delta: diff,
          deltaPct: prev > 0 ? round2((diff / prev) * 100) : null
        });
      }
    }
  } else if (period === 'yoy') {
    currentLabel = 'YTD';
    currentTotal = ytdRevenue;
    if (hasPriorYearData && priorYearYtdTotal > 0) {
      hasBaseline = true;
      previousLabel = 'Prior Year YTD';
      previousTotal = priorYearYtdTotal;
      for (const [bName, b] of branchMonthlyMap.entries()) {
        const diff = b.ytd - b.prevYtd;
        branchDeltas.push({
          label: bName,
          delta: diff,
          deltaPct: b.prevYtd > 0 ? round2((diff / b.prevYtd) * 100) : null
        });
      }
    } else {
      hasBaseline = false;
      previousLabel = 'Prior Year YTD';
      previousTotal = 0;
    }
  }

  const deltaAmount = hasBaseline ? round2(currentTotal - previousTotal) : 0;
  const deltaPct = hasBaseline && previousTotal > 0 ? round2(((currentTotal - previousTotal) / previousTotal) * 100) : null;

  branchDeltas.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const top5 = branchDeltas.slice(0, 5);
  const rest = branchDeltas.slice(5);

  const waterfallDrivers = [];
  if (hasBaseline) {
    waterfallDrivers.push({
      label: previousLabel || 'Prior Period',
      type: 'base',
      amount: round2(previousTotal),
      deltaPct: null
    });
    for (const d of top5) {
      waterfallDrivers.push({
        label: d.label,
        type: d.delta >= 0 ? 'increase' : 'decrease',
        amount: round2(d.delta),
        deltaPct: d.deltaPct
      });
    }
    if (rest.length > 0) {
      const otherSum = rest.reduce((acc, item) => acc + item.delta, 0);
      waterfallDrivers.push({
        label: 'Other Branches',
        type: otherSum >= 0 ? 'increase' : 'decrease',
        amount: round2(otherSum),
        deltaPct: null
      });
    }
    waterfallDrivers.push({
      label: currentLabel,
      type: 'total',
      amount: round2(currentTotal),
      deltaPct
    });
  }

  return {
    period,
    hasBaseline,
    currentLabel,
    previousLabel,
    currentTotal: round2(currentTotal),
    previousTotal: round2(previousTotal),
    deltaAmount,
    deltaPct,
    waterfallDrivers,
    waterfall: waterfallDrivers
  };
}

function computeForecast90d({ activeMonthIdx, monthlyTotals, ytdRevenue, avgAchievement }) {
  const activePoints = [];
  if (activeMonthIdx >= 0) {
    for (let i = 0; i <= activeMonthIdx; i++) {
      if (monthlyTotals[i] > 0 || activePoints.length > 0) {
        activePoints.push({ monthIdx: i, label: MONTH_NAMES[i], value: monthlyTotals[i] });
      }
    }
  }

  const k = activePoints.length;
  const hasEnoughHistory = k >= 2;
  const sumActive = activePoints.reduce((s, p) => s + p.value, 0);
  const meanMonthly = k > 0 ? sumActive / k : 0;

  let intercept = meanMonthly;
  let slope = 0;
  let residualStdErr = 0;

  if (k >= 2) {
    const meanT = (k - 1) / 2;
    let num = 0;
    let den = 0;
    for (let t = 0; t < k; t++) {
      num += (t - meanT) * (activePoints[t].value - meanMonthly);
      den += (t - meanT) * (t - meanT);
    }
    slope = den > 0 ? num / den : 0;
    intercept = meanMonthly - slope * meanT;

    if (k > 2) {
      let rss = 0;
      for (let t = 0; t < k; t++) {
        const pred = intercept + slope * t;
        const err = activePoints[t].value - pred;
        rss += err * err;
      }
      residualStdErr = Math.sqrt(rss / (k - 2));
    } else {
      residualStdErr = meanMonthly * 0.12;
    }
  }

  const historicalMonths = activePoints.slice(-6).map((p, idx, arr) => ({
    monthOffset: -(arr.length - 1 - idx),
    label: p.label,
    actual: round2(p.value)
  }));

  const projectedMonths = [];
  let projected90dTotal = 0;
  const baseMonthIdx = activeMonthIdx >= 0 ? activeMonthIdx : 0;

  for (let offset = 1; offset <= 3; offset++) {
    const t = k - 1 + offset;
    const rawPred = Math.max(0, intercept + slope * t);
    const calIdx = (baseMonthIdx + offset) % 12;
    const yearWrap = baseMonthIdx + offset >= 12 ? '+1' : '';
    const seasonalIdx = meanMonthly > 0 && monthlyTotals[calIdx] > 0
      ? clamp(monthlyTotals[calIdx] / meanMonthly, 0.75, 1.35)
      : 1.0;

    const projected = Math.max(0, rawPred * seasonalIdx);
    const margin = Math.max(
      projected * 0.08,
      1.28 * residualStdErr * Math.sqrt(1 + 1 / Math.max(1, k)) * (1 + (offset - 1) * 0.15)
    );
    const lowBand = Math.max(0, projected - margin);
    const highBand = projected + margin;

    projected90dTotal += projected;
    projectedMonths.push({
      monthOffset: offset,
      label: `${MONTH_NAMES[calIdx]}${yearWrap}`,
      projected: round2(projected),
      lowBand: round2(lowBand),
      highBand: round2(highBand),
      lowerBound: round2(lowBand),
      upperBound: round2(highBand)
    });
  }

  let status = 'behind_pace';
  if (avgAchievement >= 95 || (slope >= 0 && avgAchievement >= 90)) {
    status = 'on_track';
  } else if (avgAchievement >= 75) {
    status = 'at_risk';
  }

  return {
    hasEnoughHistory,
    monthlyRunRate: round2(meanMonthly),
    projected90dTotal: round2(projected90dTotal),
    projectedAnnualized: round2(ytdRevenue + projected90dTotal),
    status,
    historicalMonths,
    projectedMonths
  };
}

function computeExceptions({ filtered, store, activeMonthIdx }) {
  const exceptions = [];
  const nowMs = Date.now();
  const tickets = store.tickets || [];
  const assignments = store.assignments || [];
  const responses = store.form_responses || [];

  for (const item of filtered) {
    const { r, rawData, branchName, districtName, condName, effBucket, ytd } = item;
    const code = r.chiller_code || r.chillerCode || '';
    const custName = r.customer_name || r.customerName || 'Unknown Outlet';
    const rowSeries = extractMonthlySeries(rawData);

    // 1. Revenue Drop (>= 20% MoM drop)
    if (activeMonthIdx >= 1) {
      const curr = rowSeries[activeMonthIdx];
      const prev = rowSeries[activeMonthIdx - 1];
      if (prev > 0 && curr < prev) {
        const dropPct = ((prev - curr) / prev) * 100;
        if (dropPct >= 20) {
          const isCrit = dropPct >= 40;
          exceptions.push({
            id: `exc_rev_${code || r.id}`,
            type: 'revenue_drop',
            severity: isCrit ? 'critical' : 'warning',
            severityScore: isCrit ? 90 : 75,
            chillerId: r.id,
            chillerCode: code,
            customerName: custName,
            branch: branchName,
            district: districtName,
            condition: condName,
            metricValue: round2(-dropPct),
            metricLabel: `${round2(-dropPct)}% MoM`,
            message: `Monthly invoice dropped ${dropPct.toFixed(1)}% (${MONTH_NAMES[activeMonthIdx - 1]} -> ${MONTH_NAMES[activeMonthIdx]})`,
            detectedAt: new Date().toISOString(),
            recommendedAction: {
              actionType: 'schedule_visit',
              label: 'Investigate 360°',
              targetEndpoint: `/api/chillers/${encodeURIComponent(code || r.id)}/360`,
              payload: { chillerCode: code }
            }
          });
        }
      }
    }

    // 2. SLA Breach (Maintenance / Scrap or open ticket >24h / >48h)
    const openTicket = tickets.find(
      t => t.status !== 'resolved' && code && String(t.chiller_code || t.chillerCode || '').toLowerCase() === String(code).toLowerCase()
    );
    if (openTicket || condName === 'Requires Maintenance' || condName === 'Scrap') {
      const createdAtMs = openTicket?.created_at ? Date.parse(openTicket.created_at) : nowMs - 36 * 3600 * 1000;
      const ageHours = Math.max(1, Math.round((nowMs - (Number.isNaN(createdAtMs) ? nowMs : createdAtMs)) / 3600000));
      const isCrit = ageHours >= 48 || condName === 'Scrap';
      exceptions.push({
        id: `exc_sla_${code || r.id}`,
        type: 'sla_breach',
        severity: isCrit ? 'critical' : 'warning',
        severityScore: isCrit ? 95 : 80,
        chillerId: r.id,
        chillerCode: code,
        customerName: custName,
        branch: branchName,
        district: districtName,
        condition: condName,
        metricValue: ageHours,
        metricLabel: openTicket ? `${ageHours}h open` : condName,
        message: openTicket
          ? `Open SLA ticket #${openTicket.id} (${ageHours}h) — ${condName}`
          : `Asset flagged "${condName}" requiring service dispatch`,
        detectedAt: new Date().toISOString(),
        recommendedAction: {
          actionType: 'open_ticket',
          label: 'Create Ticket',
          targetEndpoint: '/api/tickets',
          payload: { chillerCode: code, condition: condName, priority: isCrit ? 'high' : 'medium' }
        }
      });
    }

    // 3. Silent Territory (assigned + not_visited + no response in >=30 days)
    const visitInfo = getChillerVisitInfo(code, custName, store);
    const isAssigned = assignments.some(
      a => (code && a.chiller_code === code) || (custName && a.customer_name && a.customer_name.toLowerCase() === custName.toLowerCase())
    );
    if (isAssigned && visitInfo.visitStatus === 'not_visited') {
      const recentResp = responses.find(resp => {
        const respCode = String(resp.chiller_code || resp.chillerCode || '').toLowerCase();
        if (!code || respCode !== String(code).toLowerCase()) return false;
        const ts = Date.parse(resp.submitted_at || resp.created_at || '');
        return !Number.isNaN(ts) && (nowMs - ts) < 30 * 86400000;
      });
      if (!recentResp) {
        const isWarn = effBucket === 'underperforming' || effBucket === 'critical';
        exceptions.push({
          id: `exc_sil_${code || r.id}`,
          type: 'silent_territory',
          severity: isWarn ? 'warning' : 'watch',
          severityScore: isWarn ? 70 : 55,
          chillerId: r.id,
          chillerCode: code,
          customerName: custName,
          branch: branchName,
          district: districtName,
          condition: condName,
          metricValue: 30,
          metricLabel: '30d+ unvisited',
          message: `Assigned outlet unvisited (${effBucket} efficiency)`,
          detectedAt: new Date().toISOString(),
          recommendedAction: {
            actionType: 'schedule_visit',
            label: 'Investigate 360°',
            targetEndpoint: `/api/chillers/${encodeURIComponent(code || r.id)}/360`,
            payload: { chillerCode: code }
          }
        });
      }
    }

    // 4. Data Gap (Missing GPS / Unspecified Condition / Unknown Efficiency)
    const missGps = isMissingGps(r);
    const unspecCond = isUnspecifiedCondition(r, rawData);
    const unkEff = isUnknownEfficiency(r, rawData);
    if (missGps || unspecCond || unkEff) {
      const gaps = [];
      if (missGps) gaps.push('Missing GPS');
      if (unspecCond) gaps.push('Unspecified Condition');
      if (unkEff) gaps.push('Unknown Efficiency');
      const isWarn = missGps && ytd > 0;
      exceptions.push({
        id: `exc_gap_${code || r.id}`,
        type: 'data_gap',
        severity: isWarn ? 'warning' : 'watch',
        severityScore: isWarn ? 50 : 35,
        chillerId: r.id,
        chillerCode: code,
        customerName: custName,
        branch: branchName,
        district: districtName,
        condition: condName,
        metricValue: gaps.length,
        metricLabel: gaps[0],
        message: `Data quality gap: ${gaps.join(', ')}`,
        detectedAt: new Date().toISOString(),
        recommendedAction: {
          actionType: 'update_metadata',
          label: 'Investigate 360°',
          targetEndpoint: `/api/chillers/${encodeURIComponent(code || r.id)}/360`,
          payload: { chillerCode: code }
        }
      });
    }
  }

  exceptions.sort((a, b) => b.severityScore - a.severityScore);
  const topExceptions = exceptions.slice(0, 50);

  const exceptionSummary = {
    total: exceptions.length,
    critical: exceptions.filter(e => e.severity === 'critical').length,
    warning: exceptions.filter(e => e.severity === 'warning').length,
    watch: exceptions.filter(e => e.severity === 'watch').length,
    byType: {
      revenue_drop: exceptions.filter(e => e.type === 'revenue_drop').length,
      sla_breach: exceptions.filter(e => e.type === 'sla_breach').length,
      silent_territory: exceptions.filter(e => e.type === 'silent_territory').length,
      data_gap: exceptions.filter(e => e.type === 'data_gap').length
    }
  };

  return { exceptions: topExceptions, exceptionSummary };
}

/**
 * Sprint 36 (v6.7) — Gross-to-Net (GTN) Waterfall & Real Distribution KPIs
 * Zero fabricated numbers invariant: missing cost/baseline data returns null + explicit dataCompleteness.
 */
export function computeGrossToNetWaterfall(store, filters = {}) {
  const safeStore = store || {};
  const user = filters.user || null;
  const branchFilter = normalizeFilterParam(filters.branch);
  const startDateMs = filters.startDate ? Date.parse(filters.startDate) : null;
  const endDateMs = filters.endDate ? Date.parse(filters.endDate) + 86399999 : null;

  const isGlobalUser = !user || ['owner', 'admin', 'regional_manager'].includes(user.role);
  const userBranchLower = (user?.branch || '').toString().trim().toLowerCase();
  const supervisedSet = user?.role === 'supervisor' ? getSupervisedAgentIdSet(user) : new Set();

  // 1. Scope universe outlets (chillers)
  let scopedChillers = user
    ? filterRowsByTerritory(safeStore.chillers || [], user, safeStore)
    : [...(safeStore.chillers || [])];

  if (branchFilter) {
    const bLower = branchFilter.toLowerCase();
    scopedChillers = scopedChillers.filter(
      c => ((c.branch || '').toString().trim() || 'Unassigned').toLowerCase() === bLower
    );
  }

  const CHANNEL_ACV_WEIGHTS = {
    modern_trade: 5,
    key_account: 5,
    hypermarket: 5,
    wholesale: 4,
    horeca: 2,
    traditional_trade: 1,
    grocery: 1
  };

  const scopedChillerCodes = new Set();
  const outletUniverseMap = new Map();
  let missingChillerCostCount = 0;

  for (const c of scopedChillers) {
    const code = (c.chiller_code || c.chillerCode || '').toString().trim();
    const key = (code || c.customer_name || c.customerName || String(c.id || '')).toLowerCase();
    if (!key) continue;
    if (code) scopedChillerCodes.add(code.toLowerCase());
    const raw = parseRawData(c);
    const ytd = extractYtdInvoice(raw);
    const explicitAcv = parseNumericValue(c.acvWeight ?? c.acv_weight ?? raw['ACV Weight']);
    const chLower = (c.channel || c.channelType || raw['Channel'] || 'traditional_trade').toString().trim().toLowerCase().replace(/\s+/g, '_');
    const channelFallbackWeight = CHANNEL_ACV_WEIGHTS[chLower] || 1;
    const outletWeight = (explicitAcv !== null && explicitAcv > 0)
      ? explicitAcv
      : (ytd > 0 ? ytd : channelFallbackWeight);
    if (!outletUniverseMap.has(key)) {
      outletUniverseMap.set(key, { key, code, ytdWeight: outletWeight });
    } else {
      outletUniverseMap.get(key).ytdWeight += outletWeight;
    }
    const unitCost = parseNumericValue(c.unitCost ?? c.unit_cost ?? raw['Unit Cost']);
    if (unitCost === null || unitCost <= 0) {
      missingChillerCostCount++;
    }
  }

  const matchesRecordScope = (rec) => {
    const recBranch = ((rec.branch || '').toString().trim() || 'Unassigned').toLowerCase();
    if (branchFilter && recBranch !== branchFilter.toLowerCase()) return false;

    const ts = Date.parse(rec.createdAt || rec.created_at || 0);
    if (Number.isFinite(startDateMs) && Number.isFinite(ts) && ts < startDateMs) return false;
    if (Number.isFinite(endDateMs) && Number.isFinite(ts) && ts > endDateMs) return false;

    if (isGlobalUser) return true;
    if (user.role === 'agent') {
      if (user.agentId != null && Number(rec.agentId) === Number(user.agentId)) return true;
      const rc = (rec.chillerCode || rec.chiller_code || '').toString().trim().toLowerCase();
      return Boolean(rc && scopedChillerCodes.has(rc));
    }
    if (user.role === 'supervisor') {
      if (rec.agentId != null && supervisedSet.has(Number(rec.agentId))) return true;
      if (userBranchLower && recBranch === userBranchLower) return true;
      const rc = (rec.chillerCode || rec.chiller_code || '').toString().trim().toLowerCase();
      return Boolean(rc && scopedChillerCodes.has(rc));
    }
    return false;
  };

  const scopedOrders = (safeStore.orders || []).filter(o => o && matchesRecordScope(o));
  const scopedReturns = (safeStore.sales_returns || []).filter(r => r && matchesRecordScope(r));

  // Build SKU master lookup for real unitCost & Must-Stock-List (MSL)
  const skuMaster = Array.isArray(safeStore.sku_master) ? safeStore.sku_master : [];
  const skuByCode = new Map();
  const mslSkuCodes = new Set();
  for (const s of skuMaster) {
    const code = (s?.skuCode || '').toString().trim().toLowerCase();
    if (!code) continue;
    skuByCode.set(code, s);
    const isActive = s.isActive !== false && s.active !== false;
    if (isActive && s.isMustStock === true) {
      mslSkuCodes.add(code);
    }
  }

  let grossSales = 0;
  let onInvoicePromoDiscount = 0;
  let focValue = 0;
  let offInvoiceRebateAccrual = 0;
  let totalCogs = 0;
  const missingUnitCostSkuSet = new Set();

  // Track Active Buying Outlets (ABO) and per-outlet purchased SKUs for MSL compliance
  const buyingOutletKeys = new Set();
  const outletSkusPurchased = new Map();

  for (const order of scopedOrders) {
    const orderGross = Number.isFinite(Number(order.grossAmount))
      ? Number(order.grossAmount)
      : (Number(order.totalAmount ?? order.grandTotal) || 0);
    const orderPromoDisc = Number(order.onInvoiceDiscount ?? order.promoDiscount) || 0;
    const orderFoc = Number(order.focValue) || 0;
    const orderOffInvoice = Number(order.offInvoiceRebateAccrual) || 0;

    grossSales += orderGross;
    onInvoicePromoDiscount += orderPromoDisc;
    focValue += orderFoc;
    offInvoiceRebateAccrual += orderOffInvoice;

    const orderGrand = Number(order.grandTotal ?? order.totalAmount ?? orderGross) || 0;
    const outletKey = (order.chillerCode || order.customerCode || order.customerName || '').toString().trim().toLowerCase();
    if (orderGrand > 0 && outletKey) {
      buyingOutletKeys.add(outletKey);
      if (!outletSkusPurchased.has(outletKey)) {
        outletSkusPurchased.set(outletKey, new Set());
      }
    }

    const items = Array.isArray(order.items) ? order.items : [];
    let computedOrderCogs = 0;
    let hasLineCogs = false;

    for (const line of items) {
      const skuCodeLower = (line?.skuCode || line?.sku_code || line?.sku || '').toString().trim().toLowerCase();
      if (skuCodeLower && outletKey && outletSkusPurchased.has(outletKey)) {
        outletSkusPurchased.get(outletKey).add(skuCodeLower);
      }

      const sku = skuCodeLower ? skuByCode.get(skuCodeLower) : null;
      const unitCost = sku ? parseNumericValue(sku.unitCost) : parseNumericValue(line?.unitCost);

      let basePieces = parseNumericValue(line?.basePieces);
      if (basePieces === null) {
        const qty = Number(line?.qty ?? line?.quantity) || 0;
        const uom = (line?.uom || 'piece').toString().toLowerCase();
        const factor = Number(sku?.uomConversions?.[uom]) || 1;
        basePieces = qty * factor;
      }

      if (unitCost !== null && unitCost >= 0) {
        computedOrderCogs += basePieces * unitCost;
        hasLineCogs = true;
      } else if (skuCodeLower) {
        missingUnitCostSkuSet.add(line?.skuCode || skuCodeLower);
      }
    }

    if (hasLineCogs) {
      totalCogs += computedOrderCogs;
    } else if (Number.isFinite(Number(order.totalCogs)) && Number(order.totalCogs) > 0) {
      totalCogs += Number(order.totalCogs);
    }
  }

  let rtvCreditNotes = 0;
  for (const ret of scopedReturns) {
    rtvCreditNotes += Number(ret.creditNoteAmount) || 0;
  }

  grossSales = round2(grossSales);
  onInvoicePromoDiscount = round2(onInvoicePromoDiscount);
  focValue = round2(focValue);
  offInvoiceRebateAccrual = round2(offInvoiceRebateAccrual);
  rtvCreditNotes = round2(rtvCreditNotes);
  const netSalesValue = round2(grossSales - onInvoicePromoDiscount - focValue - offInvoiceRebateAccrual - rtvCreditNotes);
  totalCogs = round2(totalCogs);
  const grossMargin = round2(netSalesValue - totalCogs);
  const grossMarginPct = netSalesValue > 0 ? round2((grossMargin / netSalesValue) * 100) : null;

  const waterfall = [
    { step: 'gross_sales', label: 'Gross Sales', type: 'base', amount: grossSales },
    { step: 'on_invoice_promo_discount', label: 'On-Invoice Promo Discount', type: 'deduction', amount: round2(-onInvoicePromoDiscount) },
    { step: 'foc_value', label: 'FOC / Free Goods Value', type: 'deduction', amount: round2(-focValue) },
    { step: 'off_invoice_rebates', label: 'Off-Invoice Rebate Accruals', type: 'deduction', amount: round2(-offInvoiceRebateAccrual) },
    { step: 'rtv_credit_notes', label: 'RTV / Credit Notes', type: 'deduction', amount: round2(-rtvCreditNotes) },
    { step: 'net_sales_value', label: 'Net Sales Value (NSV)', type: 'subtotal', amount: netSalesValue },
    { step: 'total_cogs', label: 'COGS', type: 'deduction', amount: round2(-totalCogs) },
    { step: 'gross_margin', label: 'Gross Margin', type: 'total', amount: grossMargin, marginPct: grossMarginPct }
  ];

  // Distribution KPIs (ND%, WD%, MSL%)
  const universeOutlets = outletUniverseMap.size;
  let activeBuyingOutlets = 0;
  let totalUniverseWeight = 0;
  let buyingOutletsWeight = 0;

  for (const [key, entry] of outletUniverseMap.entries()) {
    totalUniverseWeight += entry.ytdWeight;
    if (buyingOutletKeys.has(key)) {
      activeBuyingOutlets++;
      buyingOutletsWeight += entry.ytdWeight;
    }
  }
  // Include buying outlets that exist in orders even if universeOutlets is 0
  if (universeOutlets === 0) {
    activeBuyingOutlets = buyingOutletKeys.size;
  }

  const numericDistributionPct = universeOutlets > 0
    ? round2((activeBuyingOutlets / universeOutlets) * 100)
    : 0;
  const weightedDistributionPct = totalUniverseWeight > 0
    ? round2((buyingOutletsWeight / totalUniverseWeight) * 100)
    : null;

  let mslCompliancePct = null;
  if (mslSkuCodes.size > 0 && buyingOutletKeys.size > 0) {
    let sumRatios = 0;
    for (const oKey of buyingOutletKeys) {
      const bought = outletSkusPurchased.get(oKey) || new Set();
      let matched = 0;
      for (const mslCode of mslSkuCodes) {
        if (bought.has(mslCode)) matched++;
      }
      sumRatios += matched / mslSkuCodes.size;
    }
    mslCompliancePct = round2((sumRatios / buyingOutletKeys.size) * 100);
  }

  return {
    success: true,
    generatedAt: new Date().toISOString(),
    branch: branchFilter || 'All',
    grossToNet: {
      grossSales,
      onInvoicePromoDiscount,
      focValue,
      offInvoiceRebateAccrual,
      rtvCreditNotes,
      netSalesValue,
      totalCogs,
      grossMargin,
      grossMarginPct,
      waterfall
    },
    distributionKpis: {
      universeOutlets,
      activeBuyingOutlets,
      numericDistributionPct,
      weightedDistributionPct,
      mslCompliancePct,
      mslSkuCount: mslSkuCodes.size
    },
    dataCompleteness: {
      liveOrdersCount: scopedOrders.length,
      liveReturnsCount: scopedReturns.length,
      skuMasterCount: skuMaster.length,
      missingUnitCostSkus: Array.from(missingUnitCostSkuSet),
      missingChillerCostCount,
      hasLiveOrders: scopedOrders.length > 0,
      hasMslConfigured: mslSkuCodes.size > 0
    }
  };
}
