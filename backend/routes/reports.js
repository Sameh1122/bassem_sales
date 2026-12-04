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
import { getSupervisedAgentIdSet } from '../services/chillerHelpers.js';
import { appendBronzeEvent, materializeLake } from '../services/dataLake.js';
import { neutralizeFormula } from '../utils/security.js';

const router = express.Router();

const REPORT_ROLES = ['owner', 'admin', 'regional_manager', 'supervisor'];
const VALID_FORMATS = new Set(['html', 'csv', 'json']);
const VALID_SCHEDULE_FORMATS = new Set(['html', 'csv', 'json', 'pdf']);
const VALID_LANGUAGES = new Set(['en', 'ar']);
const VALID_CADENCES = new Set(['daily', 'weekly', 'monthly']);

export const REPORT_MARTS = {
  gold_branch_kpi: {
    id: 'gold_branch_kpi',
    label: 'Branch Executive KPIs (Gold)',
    labelAr: 'مؤشرات أداء الفروع (ذهبي)',
    layer: 'gold',
    columns: [
      'branch',
      'repCount',
      'chillerCount',
      'totalYtdRevenue',
      'avgAchievementPct',
      'routeAdherencePct',
      'geofenceCompliancePct',
      'maintenanceBacklogCount',
      'avgProductivityScore'
    ]
  },
  gold_rep_productivity: {
    id: 'gold_rep_productivity',
    label: 'Rep 360° Productivity (Gold)',
    labelAr: 'إنتاجية المناديب ٣٦٠° (ذهبي)',
    layer: 'gold',
    columns: [
      'agentId',
      'agentName',
      'branch',
      'plannedVisits',
      'actualVisits',
      'routeAdherencePct',
      'strikeRatePct',
      'revenuePerVisit',
      'geofenceCompliancePct',
      'productivityScore'
    ]
  },
  silver_chiller_assets: {
    id: 'silver_chiller_assets',
    label: 'Chiller Asset Fleet (Silver)',
    labelAr: 'أسطول الثلاجات (فضي)',
    layer: 'silver',
    columns: [
      'chillerCode',
      'customerName',
      'branch',
      'district',
      'normalizedCondition',
      'efficiencyBucket',
      'ytdRevenue',
      'assignedAgentId'
    ]
  },
  gold_promo_roi: {
    id: 'gold_promo_roi',
    label: 'Trade Promotions ROI (Gold)',
    labelAr: 'عائد العروض الترويجية (ذهبي)',
    layer: 'gold',
    columns: [
      'promoId',
      'name',
      'branch',
      'schemeType',
      'status',
      'budget',
      'discountPct',
      'targetOutlets',
      'attributedOrders',
      'actualSpend',
      'actualRevenue',
      'estimatedRevenue',
      'incrementalLiftPct',
      'roiPct'
    ]
  }
};

export const SUPPORTED_FORMULAS = [
  {
    id: 'none',
    label: 'None',
    expression: 'Raw mart columns only'
  },
  {
    id: 'revenue_per_chiller',
    label: 'Revenue per Chiller',
    expression: 'totalYtdRevenue / chillerCount'
  },
  {
    id: 'visit_completion_rate',
    label: 'Visit Completion %',
    expression: '(actualVisits / plannedVisits) * 100'
  },
  {
    id: 'maintenance_ratio',
    label: 'Maintenance Ratio %',
    expression: '(maintenanceBacklogCount / chillerCount) * 100'
  },
  {
    id: 'promo_net_roi',
    label: 'Promo Net ROI %',
    expression: '((estimatedRevenue - budget) / budget) * 100'
  }
];

const SUPPORTED_FORMULA_IDS = new Set(SUPPORTED_FORMULAS.map(f => f.id));

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function escapeHtml(value) {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeCsvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = neutralizeFormula(raw.replace(/[\r\n]+/g, ' '));
  if (/[",]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function resolvePromoRows(store) {
  const promos = store.promotions || [];
  const orders = store.orders || [];
  const nowMs = Date.now();

  return promos.map(p => {
    const promoId = p.id || p.promoId || '';
    const startMs = p.startDate ? Date.parse(p.startDate) : null;
    const endMs = p.endDate ? Date.parse(p.endDate) : null;
    let status = 'active';
    if (p.isActive === false) status = 'inactive';
    else if (Number.isFinite(startMs) && nowMs < startMs) status = 'scheduled';
    else if (Number.isFinite(endMs) && nowMs > endMs + 86399999) status = 'expired';

    const pBranch = (p.branch || 'ALL').toString().trim();
    // Strict attribution: ONLY orders whose appliedPromoIds explicitly include this promo's ID
    const matchingOrders = orders.filter(o =>
      Array.isArray(o?.appliedPromoIds) && promoId && o.appliedPromoIds.includes(promoId)
    );

    let actualRevenue = 0;
    let actualSpend = 0;
    let attributedCogs = 0;

    for (const o of matchingOrders) {
      actualRevenue += Number(o.netSalesValue ?? o.netBeforeTax ?? o.totalAmount) || 0;
      attributedCogs += Number(o.totalCogs) || 0;
      const appliedEntry = Array.isArray(o.appliedPromos)
        ? o.appliedPromos.find(ap => ap && (ap.promoId === promoId || ap.id === promoId))
        : null;
      if (appliedEntry && (Number.isFinite(Number(appliedEntry.discountAmount)) || Number.isFinite(Number(appliedEntry.focValue)))) {
        actualSpend += (Number(appliedEntry.discountAmount) || 0) + (Number(appliedEntry.focValue) || 0);
      } else {
        actualSpend += (Number(o.onInvoiceDiscount ?? o.promoDiscount) || 0) + (Number(o.focValue) || 0);
      }
    }

    actualRevenue = round2(actualRevenue);
    actualSpend = round2(actualSpend);
    attributedCogs = round2(attributedCogs);
    const attributedGrossMargin = round2(actualRevenue - attributedCogs);
    const budget = round2(Number(p.budget) || 0);

    // Pre-promo baseline comparison (only if startDate exists and baseline orders exist)
    let incrementalLiftPct = null;
    if (Number.isFinite(startMs)) {
      const windowMs = Number.isFinite(endMs) && endMs >= startMs
        ? (endMs - startMs + 86400000)
        : 30 * 86400000;
      const baselineStartMs = startMs - windowMs;
      const baselineOrders = orders.filter(o => {
        if (!o) return false;
        if (pBranch.toUpperCase() !== 'ALL' && pBranch !== '*') {
          if ((o.branch || '').toString().trim().toLowerCase() !== pBranch.toLowerCase()) return false;
        }
        const oMs = Date.parse(o.createdAt || 0);
        return Number.isFinite(oMs) && oMs >= baselineStartMs && oMs < startMs;
      });
      const baselineRev = baselineOrders.reduce((s, o) => s + (Number(o.netSalesValue ?? o.netBeforeTax ?? o.totalAmount) || 0), 0);
      if (baselineRev > 0) {
        incrementalLiftPct = round2(((actualRevenue - baselineRev) / baselineRev) * 100);
      }
    }

    // Zero fabricated numbers: 0 revenue when no orders matched, null ROI when no spend
    const roiPct = actualSpend > 0
      ? round2(((attributedGrossMargin - actualSpend) / actualSpend) * 100)
      : null;

    return {
      promoId,
      name: p.name || p.title || 'Unnamed Promo',
      branch: pBranch,
      schemeType: p.schemeType || 'discount',
      status,
      budget,
      discountPct: round2(Number(p.discountPct) || 0),
      targetOutlets: Number(p.targetOutlets) || 0,
      attributedOrders: matchingOrders.length,
      actualSpend,
      actualRevenue,
      estimatedRevenue: actualRevenue,
      incrementalLiftPct,
      roiPct
    };
  });
}

function getMartRows(store, martId) {
  if (martId === 'gold_promo_roi') {
    return resolvePromoRows(store);
  }
  if (!store.lake_silver?.lastMaterializedAt || !store.lake_gold?.lastMaterializedAt) {
    materializeLake(store, { backfillFromStore: true });
  }
  if (martId === 'gold_branch_kpi') {
    return [...(store.lake_gold?.gold_branch_performance || [])];
  }
  if (martId === 'gold_rep_productivity') {
    return [...(store.lake_gold?.gold_rep_productivity || [])];
  }
  if (martId === 'silver_chiller_assets') {
    return [...(store.lake_silver?.master_chillers || [])];
  }
  return [];
}

function applySupervisorScope(rows, user) {
  if (isAdminRole(user) || user.role !== 'supervisor') return rows;
  const userBranch = (user.branch || '').toString().trim().toLowerCase();
  const supervised = getSupervisedAgentIdSet(user);
  return rows.filter(r => {
    if (r.agentId != null && supervised.has(Number(r.agentId))) return true;
    if (r.assignedAgentId != null && supervised.has(Number(r.assignedAgentId))) return true;
    const rowBranch = (r.branch || '').toString().trim().toLowerCase();
    if (userBranch && (rowBranch === userBranch || rowBranch === 'all' || rowBranch === '*')) {
      return true;
    }
    return false;
  });
}

function computeFormulaValue(row, formula) {
  switch (formula) {
    case 'revenue_per_chiller': {
      const rev = Number(row.totalYtdRevenue ?? row.ytdRevenue ?? 0);
      const count = Number(row.chillerCount ?? 1);
      return count > 0 ? round2(rev / count) : 0;
    }
    case 'visit_completion_rate': {
      const actual = Number(row.actualVisits ?? 0);
      const planned = Number(row.plannedVisits ?? 0);
      return planned > 0 ? round2((actual / planned) * 100) : 0;
    }
    case 'maintenance_ratio': {
      const backlog = Number(row.maintenanceBacklogCount ?? 0);
      const count = Number(row.chillerCount ?? 0);
      return count > 0 ? round2((backlog / count) * 100) : 0;
    }
    case 'promo_net_roi': {
      const rev = Number(row.estimatedRevenue ?? 0);
      const budget = Number(row.budget ?? 0);
      return budget > 0 ? round2(((rev - budget) / budget) * 100) : 0;
    }
    default:
      return null;
  }
}

function computeNextRunIso(cadence) {
  const now = new Date();
  const next = new Date(now.getTime());
  if (cadence === 'daily') {
    next.setUTCDate(next.getUTCDate() + 1);
    next.setUTCHours(6, 0, 0, 0);
  } else if (cadence === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
    next.setUTCHours(6, 0, 0, 0);
  } else {
    next.setUTCMonth(next.getUTCMonth() + 1, 1);
    next.setUTCHours(6, 0, 0, 0);
  }
  return next.toISOString();
}

function buildExecutiveHtml({ title, mart, language, generatedAt, generatedBy, columns, rows, summary }) {
  const isAr = language === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const safeTitle = escapeHtml(title);
  const safeMart = escapeHtml(mart);
  const safeGeneratedAt = escapeHtml(generatedAt);
  const safeGeneratedBy = escapeHtml(generatedBy);

  const headerCells = columns.map(col => `<th>${escapeHtml(col)}</th>`).join('');
  const bodyRows = rows.map(r => {
    const cells = columns.map(col => `<td>${escapeHtml(r[col] ?? '')}</td>`).join('');
    return `<tr>${cells}</tr>`;
  }).join('\n');

  const subtitle = isAr
    ? `تقرير تنفيذي آلي · المصدر: ${safeMart}`
    : `Executive Report Pack · Source Mart: ${safeMart}`;
  const metaLabel = isAr
    ? `تاريخ الإنشاء: ${safeGeneratedAt} · بواسطة: ${safeGeneratedBy} · عدد السجلات: ${escapeHtml(summary.rowCount)}`
    : `Generated: ${safeGeneratedAt} · By: ${safeGeneratedBy} · Rows: ${escapeHtml(summary.rowCount)}`;

  return `<!DOCTYPE html>
<html lang="${isAr ? 'ar' : 'en'}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 24px; color: #0f172a; background: #ffffff; }
    .header { border-bottom: 2px solid #0ea5e9; padding-bottom: 12px; margin-bottom: 20px; }
    .header h1 { margin: 0 0 6px 0; font-size: 22px; color: #0f172a; }
    .meta { font-size: 12px; color: #475569; }
    .kpis { display: flex; gap: 12px; margin-bottom: 18px; flex-wrap: wrap; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; min-width: 140px; background: #f8fafc; }
    .kpi-label { font-size: 11px; color: #64748b; text-transform: uppercase; }
    .kpi-val { font-size: 18px; font-weight: 700; color: #0f172a; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: ${isAr ? 'right' : 'left'}; }
    th { background: #0f172a; color: #ffffff; font-weight: 600; }
    tr:nth-child(even) { background: #f8fafc; }
    @media print { body { margin: 8px; } }
  </style>
</head>
<body>
  <div class="header">
    <h1>${safeTitle}</h1>
    <div class="meta">${subtitle}</div>
    <div class="meta">${metaLabel}</div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">${isAr ? 'إجمالي السجلات' : 'Total Rows'}</div><div class="kpi-val">${escapeHtml(summary.rowCount)}</div></div>
    <div class="kpi"><div class="kpi-label">${isAr ? 'الأعمدة' : 'Columns'}</div><div class="kpi-val">${escapeHtml(columns.length)}</div></div>
    <div class="kpi"><div class="kpi-label">${isAr ? 'المعادلة' : 'Formula'}</div><div class="kpi-val">${escapeHtml(summary.formula || 'none')}</div></div>
  </div>
  <table>
    <thead><tr>${headerCells}</tr></thead>
    <tbody>
${bodyRows}
    </tbody>
  </table>
</body>
</html>`;
}

function buildCsvOutput(columns, rows) {
  const headerLine = columns.map(col => sanitizeCsvCell(col)).join(',');
  const dataLines = rows.map(r => columns.map(col => sanitizeCsvCell(r[col])).join(','));
  return [headerLine, ...dataLines].join('\n');
}

// GET /api/reports/templates
router.get(
  '/templates',
  requireAuth,
  requireRoles(...REPORT_ROLES),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    let templates = [...(dbStore.saved_reports || [])];
    if (!isAdminRole(req.user) && req.user.role === 'supervisor') {
      const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
      templates = templates.filter(t => {
        const tb = (t.branchScope || t.filters?.branch || '').toString().trim().toLowerCase();
        return !tb || tb === 'all' || (userBranch && tb === userBranch) || t.createdByUserId === req.user.id;
      });
    }

    templates.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

    return res.json({
      success: true,
      total: templates.length,
      templates,
      marts: Object.values(REPORT_MARTS),
      formulas: SUPPORTED_FORMULAS
    });
  }
);

// POST /api/reports/templates
router.post(
  '/templates',
  requireAuth,
  requireRoles(...REPORT_ROLES),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const name = (body.name ?? '').toString().trim();
    const mart = (body.mart ?? '').toString().trim();
    const martConfig = REPORT_MARTS[mart];

    if (!name) {
      return res.status(400).json({ success: false, error: 'name is required.' });
    }
    if (!martConfig) {
      return res.status(400).json({
        success: false,
        error: `Invalid mart '${mart}'. Allowed marts: ${Object.keys(REPORT_MARTS).join(', ')}.`
      });
    }

    const rawColumns = Array.isArray(body.columns) ? body.columns.map(c => String(c).trim()).filter(Boolean) : [];
    if (rawColumns.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'columns must be a non-empty array of allowlisted column names.'
      });
    }

    const invalidColumns = rawColumns.filter(c => !martConfig.columns.includes(c));
    if (invalidColumns.length > 0) {
      return res.status(400).json({
        success: false,
        error: `Invalid column(s) for mart '${mart}': ${invalidColumns.join(', ')}.`
      });
    }

    const formula = (body.formula ?? 'none').toString().trim() || 'none';
    if (!SUPPORTED_FORMULA_IDS.has(formula)) {
      return res.status(400).json({
        success: false,
        error: `Unsupported formula '${formula}'. Allowed formulas: ${Array.from(SUPPORTED_FORMULA_IDS).join(', ')}.`
      });
    }

    const language = (body.language ?? 'en').toString().trim().toLowerCase();
    if (!VALID_LANGUAGES.has(language)) {
      return res.status(400).json({
        success: false,
        error: "language must be 'en' or 'ar'."
      });
    }

    const filters = body.filters && typeof body.filters === 'object' && !Array.isArray(body.filters)
      ? { ...body.filters }
      : {};

    let branchScope = (filters.branch ?? '').toString().trim() || null;
    if (!isAdminRole(req.user) && req.user.role === 'supervisor') {
      const supBranch = (req.user.branch || '').toString().trim();
      if (branchScope && supBranch && branchScope.toLowerCase() !== supBranch.toLowerCase()) {
        return res.status(403).json({
          success: false,
          error: `Supervisors can only create templates scoped to their assigned branch ('${supBranch}').`
        });
      }
      if (supBranch) {
        filters.branch = supBranch;
        branchScope = supBranch;
      }
    }

    const nowIso = new Date().toISOString();
    const template = {
      id: `rpt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      name,
      mart,
      columns: Array.from(new Set(rawColumns)),
      filters,
      formula,
      language,
      branchScope,
      createdByUserId: req.user.id ?? null,
      createdByEmail: req.user.email || req.user.username || 'system',
      createdAt: nowIso
    };

    dbStore.saved_reports.push(template);

    appendBronzeEvent(
      dbStore,
      'report_template_created',
      {
        templateId: template.id,
        name: template.name,
        mart: template.mart,
        columnsCount: template.columns.length,
        formula: template.formula,
        language: template.language,
        branchScope: template.branchScope
      },
      req.user,
      { source: 'api/reports/templates' }
    );

    req.auditEvent.category = 'reports';
    req.auditEvent.action = 'Create Report Template';
    req.auditEvent.details = `Created report template '${template.name}' on mart ${template.mart}`;
    req.auditEvent.metadata = { templateId: template.id, mart: template.mart };

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      template
    });
  }
);

// POST /api/reports/generate
router.post(
  '/generate',
  requireAuth,
  requireRoles(...REPORT_ROLES),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const templateId = (body.templateId ?? '').toString().trim();
    let template = null;

    if (templateId) {
      template = (dbStore.saved_reports || []).find(t => t.id === templateId);
      if (!template) {
        return res.status(404).json({
          success: false,
          error: `Report template '${templateId}' not found.`
        });
      }
      if (!isAdminRole(req.user) && req.user.role === 'supervisor') {
        const supBranch = (req.user.branch || '').toString().trim().toLowerCase();
        const tplBranch = (template.branchScope || template.filters?.branch || '').toString().trim().toLowerCase();
        if (tplBranch && tplBranch !== 'all' && supBranch && tplBranch !== supBranch) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Template is scoped to another branch.'
          });
        }
      }
    }

    const mart = (body.mart ?? template?.mart ?? '').toString().trim();
    const martConfig = REPORT_MARTS[mart];
    if (!martConfig) {
      return res.status(400).json({
        success: false,
        error: `Invalid mart '${mart}'. Allowed marts: ${Object.keys(REPORT_MARTS).join(', ')}.`
      });
    }

    let columns = Array.isArray(body.columns) && body.columns.length > 0
      ? body.columns.map(c => String(c).trim()).filter(Boolean)
      : (template?.columns ? [...template.columns] : [...martConfig.columns]);

    const invalidCols = columns.filter(c => !martConfig.columns.includes(c));
    if (invalidCols.length > 0) {
      return res.status(400).json({
        success: false,
        error: `Invalid column(s) for mart '${mart}': ${invalidCols.join(', ')}.`
      });
    }
    columns = Array.from(new Set(columns));

    const format = (body.format ?? 'json').toString().trim().toLowerCase();
    if (!VALID_FORMATS.has(format)) {
      return res.status(400).json({
        success: false,
        error: "format must be 'html', 'csv', or 'json'."
      });
    }

    const language = (body.language ?? template?.language ?? 'en').toString().trim().toLowerCase();
    if (!VALID_LANGUAGES.has(language)) {
      return res.status(400).json({
        success: false,
        error: "language must be 'en' or 'ar'."
      });
    }

    const formula = (body.formula ?? template?.formula ?? 'none').toString().trim() || 'none';
    if (!SUPPORTED_FORMULA_IDS.has(formula)) {
      return res.status(400).json({
        success: false,
        error: `Unsupported formula '${formula}'.`
      });
    }

    const title = (body.title ?? template?.name ?? martConfig.label).toString().trim() || martConfig.label;
    const filters = {
      ...(template?.filters || {}),
      ...(body.filters && typeof body.filters === 'object' && !Array.isArray(body.filters) ? body.filters : {})
    };

    if (!isAdminRole(req.user) && req.user.role === 'supervisor') {
      const supBranch = (req.user.branch || '').toString().trim();
      if (filters.branch && supBranch && String(filters.branch).trim().toLowerCase() !== supBranch.toLowerCase()) {
        return res.status(403).json({
          success: false,
          error: `Supervisors can only generate reports for their assigned branch ('${supBranch}').`
        });
      }
      if (supBranch) {
        filters.branch = supBranch;
      }
    }

    let rows = getMartRows(dbStore, mart);
    rows = applySupervisorScope(rows, req.user);

    for (const [col, val] of Object.entries(filters)) {
      if (val === undefined || val === null || val === '' || String(val).toLowerCase() === 'all') continue;
      if (col !== 'branch' && !martConfig.columns.includes(col)) continue;
      const target = String(val).trim().toLowerCase();
      rows = rows.filter(r => String(r[col] ?? '').trim().toLowerCase() === target);
    }

    const limitNum = Number(body.limit);
    const limit = Number.isFinite(limitNum) && limitNum > 0 ? Math.min(500, Math.floor(limitNum)) : 200;
    rows = rows.slice(0, limit);

    const outputColumns = formula !== 'none' ? [...columns, `calc_${formula}`] : [...columns];
    const projectedRows = rows.map(r => {
      const obj = {};
      for (const col of columns) {
        obj[col] = r[col] ?? null;
      }
      if (formula !== 'none') {
        obj[`calc_${formula}`] = computeFormulaValue(r, formula);
      }
      return obj;
    });

    const generatedAt = new Date().toISOString();
    const reportId = `pack_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const summary = {
      rowCount: projectedRows.length,
      mart,
      formula,
      language,
      appliedFilters: filters
    };

    const payload = {
      success: true,
      reportId,
      templateId: template?.id || null,
      title,
      mart,
      format,
      language,
      generatedAt,
      rowCount: projectedRows.length,
      columns: outputColumns,
      summary,
      rows: projectedRows
    };

    if (format === 'html') {
      payload.html = buildExecutiveHtml({
        title,
        mart,
        language,
        generatedAt,
        generatedBy: req.user.email || req.user.username || 'system',
        columns: outputColumns,
        rows: projectedRows,
        summary
      });
    } else if (format === 'csv') {
      payload.csv = buildCsvOutput(outputColumns, projectedRows);
    }

    req.auditEvent.category = 'reports';
    req.auditEvent.action = 'Generate Executive Report Pack';
    req.auditEvent.details = `Generated ${format.toUpperCase()} report '${title}' (${projectedRows.length} rows)`;
    req.auditEvent.metadata = { reportId, mart, format, rowCount: projectedRows.length };

    return res.json(payload);
  }
);

// GET /api/reports/schedules
router.get(
  '/schedules',
  requireAuth,
  requireRoles(...REPORT_ROLES),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const templateMap = new Map((dbStore.saved_reports || []).map(t => [t.id, t]));
    let schedules = [...(dbStore.report_schedules || [])];

    if (!isAdminRole(req.user) && req.user.role === 'supervisor') {
      const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
      schedules = schedules.filter(s => {
        const sb = (s.branchScope || '').toString().trim().toLowerCase();
        return !sb || sb === 'all' || (userBranch && sb === userBranch) || s.createdByUserId === req.user.id;
      });
    }

    schedules.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

    const enriched = schedules.map(s => ({
      ...s,
      templateName: templateMap.get(s.templateId)?.name || s.templateName || 'Custom Template'
    }));

    return res.json({
      success: true,
      total: enriched.length,
      schedules: enriched
    });
  }
);

// POST /api/reports/schedules
router.post(
  '/schedules',
  requireAuth,
  requireRoles(...REPORT_ROLES),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const templateId = (body.templateId ?? '').toString().trim();
    const cadence = (body.cadence ?? 'weekly').toString().trim().toLowerCase();
    const format = (body.format ?? 'pdf').toString().trim().toLowerCase();
    const active = body.active === undefined ? true : Boolean(body.active);
    const rawRecipients = Array.isArray(body.recipients)
      ? body.recipients
      : (typeof body.recipients === 'string' ? body.recipients.split(',') : []);

    const recipients = rawRecipients
      .map(r => String(r).trim().toLowerCase())
      .filter(r => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r));

    if (!templateId) {
      return res.status(400).json({ success: false, error: 'templateId is required.' });
    }
    const template = (dbStore.saved_reports || []).find(t => t.id === templateId);
    if (!template) {
      return res.status(404).json({ success: false, error: `Report template '${templateId}' not found.` });
    }

    if (!isAdminRole(req.user) && req.user.role === 'supervisor') {
      const supBranch = (req.user.branch || '').toString().trim().toLowerCase();
      const tplBranch = (template.branchScope || template.filters?.branch || '').toString().trim().toLowerCase();
      if (tplBranch && tplBranch !== 'all' && supBranch && tplBranch !== supBranch) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Cannot schedule a template scoped to another branch.'
        });
      }
    }

    if (!VALID_CADENCES.has(cadence)) {
      return res.status(400).json({
        success: false,
        error: "cadence must be 'daily', 'weekly', or 'monthly'."
      });
    }
    if (!VALID_SCHEDULE_FORMATS.has(format)) {
      return res.status(400).json({
        success: false,
        error: "format must be 'html', 'csv', 'json', or 'pdf'."
      });
    }
    if (recipients.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'recipients must include at least one valid email address.'
      });
    }

    const nowIso = new Date().toISOString();
    const schedule = {
      id: `sch_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      templateId,
      templateName: template.name,
      mart: template.mart,
      cadence,
      recipients: Array.from(new Set(recipients)),
      format,
      active,
      branchScope: template.branchScope || (!isAdminRole(req.user) ? (req.user.branch || null) : null),
      nextRunAt: computeNextRunIso(cadence),
      createdByUserId: req.user.id ?? null,
      createdByEmail: req.user.email || req.user.username || 'system',
      createdAt: nowIso
    };

    dbStore.report_schedules.push(schedule);

    appendBronzeEvent(
      dbStore,
      'report_schedule_created',
      {
        scheduleId: schedule.id,
        templateId: schedule.templateId,
        cadence: schedule.cadence,
        format: schedule.format,
        recipientCount: schedule.recipients.length,
        active: schedule.active
      },
      req.user,
      { source: 'api/reports/schedules' }
    );

    req.auditEvent.category = 'reports';
    req.auditEvent.action = 'Create Report Schedule';
    req.auditEvent.details = `Scheduled ${cadence} ${format.toUpperCase()} pack for template '${template.name}'`;
    req.auditEvent.metadata = { scheduleId: schedule.id, templateId, cadence };

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      schedule
    });
  }
);

export default router;
