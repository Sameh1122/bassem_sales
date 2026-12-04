import express from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  dbStore,
  DEFAULT_COUNTRY_PROFILES,
  ensureSyncStoreFields,
  ensureFreshCloudSync,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';

const router = express.Router();

export const BILINGUAL_DICTIONARY = {
  // Navigation
  nav_home: { en: 'Dashboard', ar: 'لوحة القيادة' },
  nav_map: { en: 'Fleet Map', ar: 'خريطة الأسطول' },
  nav_table: { en: 'Assets Table', ar: 'جدول الثلاجات' },
  nav_assign: { en: 'Assignments', ar: 'توزيع المناديب' },
  nav_responses: { en: 'Audit Responses', ar: 'تقارير الزيارات' },
  nav_upload: { en: 'Upload Data', ar: 'رفع البيانات' },
  nav_delta: { en: 'Delta Compare', ar: 'مقارنة التغييرات' },
  nav_copilot: { en: 'AI Copilot', ar: 'المساعد الذكي' },

  // Dashboard
  dash_executive_overview: { en: 'Executive Overview', ar: 'نظرة تنفيذية شاملة' },
  dash_total_assets: { en: 'Total Assets', ar: 'إجمالي الأصول' },
  dash_ytd_achievement: { en: 'YTD Achievement', ar: 'نسبة تحقيق المستهدف' },
  dash_visit_rate: { en: 'Active Visit Rate', ar: 'معدل الزيارات النشطة' },
  dash_maint_alerts: { en: 'Maintenance Alerts', ar: 'تنبيهات الصيانة' },
  dash_currency_country: { en: 'Currency & Market', ar: 'العملة والسوق' },

  // Predictive Churn & Retention (Sprint 25)
  churn_title: { en: 'Predictive Churn & Retention', ar: 'توقعات التسرب وبرامج الاستبقاء' },
  churn_subtitle: { en: 'AI-scored outlet churn risk with explainable drivers and 1-click retention playbooks', ar: 'تقييم مخاطر تسرب العملاء بالذكاء الاصطناعي مع خطط استبقاء فورية' },
  churn_assign_playbook: { en: 'Assign Playbook', ar: 'تعيين خطة استبقاء' },
  churn_playbook_assigned: { en: 'Playbook Assigned', ar: 'تم تعيين الخطة' },
  churn_critical: { en: 'Critical Risk', ar: 'خطر حرج' },
  churn_high: { en: 'High Risk', ar: 'خطر مرتفع' },

  // IoT Cold-Chain (Sprint 26)
  iot_title: { en: 'Live IoT Cold-Chain Health', ar: 'صحة سلسلة التبريد المباشرة (IoT)' },
  iot_subtitle: { en: 'Real-time chiller temperature, door events, and power outage monitoring', ar: 'مراقبة لحظية لدرجة الحرارة وفتح الأبواب وانقطاع الكهرباء' },
  iot_monitored: { en: 'Monitored Units', ar: 'وحدات مراقبة' },
  iot_avg_temp: { en: 'Avg Temp', ar: 'متوسط الحرارة' },
  iot_power_outages: { en: 'Power Outages', ar: 'انقطاع كهرباء' },
  iot_log_test: { en: 'Log Test Reading', ar: 'تسجيل قراءة تجريبية' },

  // Procurement & Approvals
  proc_title: { en: 'Chiller Procurement Lifecycle', ar: 'دورة شراء وتوريد الثلاجات' },
  proc_new_request: { en: 'New Chiller Request', ar: 'طلب ثلاجة جديد' },
  approvals_inbox: { en: 'Approvals Inbox', ar: 'صندوق الموافقات' },
  approvals_approve: { en: 'Approve', ar: 'موافقة' },
  approvals_reject: { en: 'Reject', ar: 'رفض' },

  // AI Copilot
  copilot_title: { en: 'Ask Your Data Lake', ar: 'اسأل بحيرة البيانات' },
  copilot_placeholder: { en: 'Ask about branch sales, churn, or maintenance...', ar: 'اسأل عن مبيعات الفروع أو التسرب أو الصيانة...' }
};

function buildFxRatesMap(countries) {
  const map = {};
  for (const c of countries) {
    map[c.currency] = {
      countryCode: c.code,
      symbol: c.symbol,
      fxToUsd: c.fxToUsd,
      fxToEgp: c.fxToEgp,
      vatRate: c.vatRate
    };
  }
  return map;
}

// GET /api/localization/config (requireAuth)
router.get('/config', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  if (!Array.isArray(dbStore.country_profiles) || dbStore.country_profiles.length === 0) {
    dbStore.country_profiles = JSON.parse(JSON.stringify(DEFAULT_COUNTRY_PROFILES));
  }

  const countries = dbStore.country_profiles;
  const activeCountry = countries.find(c => c.isActive) || countries[0];

  res.json({
    success: true,
    activeCountry,
    countries,
    fxRates: buildFxRatesMap(countries),
    labels: BILINGUAL_DICTIONARY
  });
});

// POST /api/localization/fx (requireAdmin)
router.post('/fx', requireAdmin, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const countryCode = (body.countryCode ?? '').toString().trim().toUpperCase();
  if (!countryCode) {
    return res.status(400).json({
      success: false,
      error: 'countryCode is required (e.g., EG, SA, AE, US).'
    });
  }

  const country = dbStore.country_profiles.find(c => c.code.toUpperCase() === countryCode);
  if (!country) {
    return res.status(404).json({
      success: false,
      error: `Country profile '${countryCode}' not found.`
    });
  }

  if (body.fxToUsd !== undefined && body.fxToUsd !== null && body.fxToUsd !== '') {
    const val = Number(body.fxToUsd);
    if (!Number.isFinite(val) || val <= 0) {
      return res.status(400).json({ success: false, error: 'fxToUsd must be a positive number.' });
    }
    country.fxToUsd = Math.round(val * 10000) / 10000;
  }

  if (body.fxToEgp !== undefined && body.fxToEgp !== null && body.fxToEgp !== '') {
    const val = Number(body.fxToEgp);
    if (!Number.isFinite(val) || val <= 0) {
      return res.status(400).json({ success: false, error: 'fxToEgp must be a positive number.' });
    }
    country.fxToEgp = Math.round(val * 10000) / 10000;
  }

  if (body.vatRate !== undefined && body.vatRate !== null && body.vatRate !== '') {
    const val = Number(body.vatRate);
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      return res.status(400).json({ success: false, error: 'vatRate must be between 0 and 100.' });
    }
    country.vatRate = Math.round(val * 100) / 100;
  }

  if (body.setActive === true) {
    for (const c of dbStore.country_profiles) {
      c.isActive = c.code.toUpperCase() === countryCode;
    }
  }

  country.updatedAt = new Date().toISOString();
  country.updatedBy = req.user.email || req.user.username || 'admin';

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  res.json({
    success: true,
    country,
    activeCountry: dbStore.country_profiles.find(c => c.isActive) || dbStore.country_profiles[0],
    countries: dbStore.country_profiles,
    fxRates: buildFxRatesMap(dbStore.country_profiles)
  });
});

export default router;
