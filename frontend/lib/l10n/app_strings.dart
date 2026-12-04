import 'package:flutter/material.dart';

/// Centralized EN/AR bilingual dictionary helper (Sprint 27 — v5.8).
/// Resolves language from `Localizations.maybeLocaleOf(context)` or `Directionality.of(context)`.
class AppStrings {
  AppStrings._();

  static const Map<String, Map<String, String>> _dict = {
    // Navigation
    'nav_home': {'en': 'Dashboard', 'ar': 'لوحة القيادة'},
    'nav_map': {'en': 'Fleet Map', 'ar': 'خريطة الأسطول'},
    'nav_table': {'en': 'Assets Table', 'ar': 'جدول الثلاجات'},
    'nav_assign': {'en': 'Assignments', 'ar': 'توزيع المناديب'},
    'nav_responses': {'en': 'Audit Responses', 'ar': 'تقارير الزيارات'},
    'nav_upload': {'en': 'Upload Data', 'ar': 'رفع البيانات'},
    'nav_delta': {'en': 'Delta Compare', 'ar': 'مقارنة التغييرات'},
    'nav_copilot': {'en': 'AI Copilot', 'ar': 'المساعد الذكي'},
    'nav_more': {'en': 'More', 'ar': 'المزيد'},

    // Dashboard
    'dash_executive_overview': {'en': 'EXECUTIVE OVERVIEW', 'ar': 'نظرة تنفيذية شاملة'},
    'dash_regional_command': {'en': 'REGIONAL COMMAND', 'ar': 'قيادة المنطقة'},
    'dash_operations_command': {'en': 'OPERATIONS COMMAND', 'ar': 'قيادة العمليات'},
    'dash_branch_supervisor': {'en': 'BRANCH SUPERVISOR', 'ar': 'مشرف الفرع'},
    'dash_maintenance_queue': {'en': 'MAINTENANCE QUEUE', 'ar': 'قائمة الصيانة'},
    'dash_my_field_day': {'en': 'MY FIELD DAY', 'ar': 'يومي الميداني'},
    'dash_total_assets': {'en': 'Total Assets', 'ar': 'إجمالي الأصول'},
    'dash_ytd_achievement': {'en': 'YTD Achievement', 'ar': 'تحقيق المستهدف'},
    'dash_visit_rate': {'en': 'Active Visit Rate', 'ar': 'معدل الزيارات'},
    'dash_maint_alerts': {'en': 'Maint. Alerts', 'ar': 'تنبيهات الصيانة'},
    'dash_currency_market': {'en': 'Market & Currency', 'ar': 'السوق والعملة'},
    'dash_vat': {'en': 'VAT', 'ar': 'ضريبة القيمة المضافة'},

    // Procurement
    'proc_title': {'en': 'Chiller Procurement Lifecycle', 'ar': 'دورة شراء وتوريد الثلاجات'},
    'proc_new_request': {'en': 'New Chiller Request', 'ar': 'طلب ثلاجة جديد'},
    'proc_issue_po': {'en': 'Issue PO', 'ar': 'إصدار أمر شراء'},
    'proc_receive_goods': {'en': 'Receive Goods', 'ar': 'استلام بالمخزن'},
    'proc_deploy': {'en': 'Deploy to Outlet', 'ar': 'تركيب لدى العميل'},

    // Approvals
    'approvals_inbox': {'en': 'Approvals Inbox', 'ar': 'صندوق الموافقات'},
    'approvals_pending': {'en': 'Pending', 'ar': 'معلق'},
    'approvals_approve': {'en': 'Approve', 'ar': 'موافقة'},
    'approvals_reject': {'en': 'Reject', 'ar': 'رفض'},
    'approvals_delegations': {'en': 'Delegations', 'ar': 'التفويضات'},

    // AI Copilot
    'copilot_title': {'en': 'Ask Your Data Lake', 'ar': 'اسأل بحيرة البيانات'},
    'copilot_placeholder': {
      'en': 'Ask about branch sales, churn risk, or maintenance...',
      'ar': 'اسأل عن مبيعات الفروع أو مخاطر التسرب أو الصيانة...'
    },
    'copilot_send': {'en': 'Ask', 'ar': 'اسأل'},

    // Sprint 25: Predictive Churn & Retention
    'churn_title': {'en': 'Predictive Churn & Retention', 'ar': 'توقعات التسرب وبرامج الاستبقاء'},
    'churn_subtitle': {
      'en': 'AI-scored outlet churn risk (0–100) with explainable drivers & 1-click playbooks',
      'ar': 'تقييم مخاطر تسرب العملاء (0–100) مع الأسباب وخطط الاستبقاء الفورية'
    },
    'churn_critical': {'en': 'Critical', 'ar': 'حرج'},
    'churn_high': {'en': 'High Risk', 'ar': 'مرتفع'},
    'churn_avg_risk': {'en': 'Avg Risk', 'ar': 'متوسط الخطر'},
    'churn_active_playbooks': {'en': 'Active Playbooks', 'ar': 'خطط نشطة'},
    'churn_assign_playbook': {'en': 'Assign Playbook', 'ar': 'تعيين خطة'},
    'churn_assigned': {'en': 'Assigned', 'ar': 'تم التعيين'},
    'churn_empty': {'en': 'No high-risk churn outlets detected.', 'ar': 'لا توجد منافذ عالية المخاطر حالياً.'},
    'driver_revenue_drop': {'en': 'Revenue Drop', 'ar': 'انخفاض المبيعات'},
    'driver_overdue_visit': {'en': 'Overdue Visit', 'ar': 'زيارة متأخرة'},
    'driver_maintenance_issue': {'en': 'Maintenance Issue', 'ar': 'عطل صيانة'},
    'driver_low_efficiency': {'en': 'Low Efficiency', 'ar': 'كفاءة منخفضة'},
    'playbook_retention_visit': {'en': 'Retention Visit', 'ar': 'زيارة استبقاء'},
    'playbook_promo_offer': {'en': 'Promo Offer', 'ar': 'عرض ترويجي'},
    'playbook_service_rescue': {'en': 'Service Rescue', 'ar': 'إنقاذ فني'},

    // Sprint 26: IoT Cold-Chain Health
    'iot_title': {'en': 'Live IoT Cold-Chain Health', 'ar': 'صحة سلسلة التبريد المباشرة (IoT)'},
    'iot_subtitle': {
      'en': 'Real-time chiller temperature, door-open telemetry & power outage alerts',
      'ar': 'مراقبة لحظية لدرجة الحرارة وفتح الأبواب وتنبيهات انقطاع الكهرباء'
    },
    'iot_monitored': {'en': 'Monitored', 'ar': 'وحدات مراقبة'},
    'iot_avg_temp': {'en': 'Avg Temp', 'ar': 'متوسط الحرارة'},
    'iot_critical_alerts': {'en': 'Critical Alerts', 'ar': 'تنبيهات حرجة'},
    'iot_power_outages': {'en': 'Power Outages', 'ar': 'انقطاع كهرباء'},
    'iot_health': {'en': 'Cold-Chain Health', 'ar': 'صحة التبريد'},
    'iot_log_test': {'en': 'Simulate Reading', 'ar': 'تسجيل قراءة تجريبية'},
    'iot_empty': {
      'en': 'No active cold-chain anomalies. All monitored chillers within 2–8 °C.',
      'ar': 'لا توجد تنبيهات تبريد نشطة. جميع الثلاجات ضمن النطاق الآمن (2–8 °م).'
    },

    // Sprint 28: Self-Service Report Designer & Scheduled Packs
    'reports_title': {'en': 'Self-Service Report Designer & Scheduled Packs', 'ar': 'مصمم التقارير الذاتي والحزم المجدولة'},
    'reports_subtitle': {
      'en': 'Build custom Data Lakehouse reports, export executive HTML/CSV packs, and manage recurring schedules',
      'ar': 'إنشاء تقارير مخصصة من بحيرة البيانات وتصدير حزم تنفيذية وإدارة الجداول الآلية'
    },
    'reports_templates': {'en': 'Saved Templates', 'ar': 'القوالب المحفوظة'},
    'reports_schedules': {'en': 'Active Schedules', 'ar': 'الجداول النشطة'},
    'reports_marts': {'en': 'Available Marts', 'ar': 'جداول البيانات'},
    'reports_generate_now': {'en': 'Generate Pack', 'ar': 'إنشاء التقرير'},
    'reports_new_template': {'en': 'Save Template', 'ar': 'حفظ قالب'},

    // Sprint 29: Enterprise SaaS, Multi-Tenant, SSO & Postgres Readiness
    'enterprise_title': {'en': 'Enterprise SaaS, Tenants, SSO & Postgres Readiness', 'ar': 'إدارة المؤسسات وتعدد المستأجرين وSSO وجاهزية PostgreSQL'},
    'enterprise_subtitle': {
      'en': 'Multi-tenant RLS isolation, SAML 2.0 / OIDC SSO with SCIM, and PostgreSQL/PostGIS cutover readiness',
      'ar': 'عزل المستأجرين بـ RLS وتسجيل الدخول الموحد SAML/OIDC وجاهزية الانتقال إلى PostgreSQL/PostGIS'
    },
    'enterprise_tenants': {'en': 'SaaS Tenants', 'ar': 'المستأجرون'},
    'enterprise_sso': {'en': 'SSO Providers', 'ar': 'مزودو SSO'},
    'enterprise_readiness': {'en': 'Cutover Readiness', 'ar': 'جاهزية الانتقال'},
    'enterprise_dry_run_rows': {'en': 'Dry-Run Rows', 'ar': 'صفوف الهجرة'},

    // Sprint 37 (v7.0): Arabic Street UX — Field Rep, Van-Sales, PJP & Supervisor Cockpit (55+ keys)
    'field_my_day': {'en': 'My Field Day', 'ar': 'يومي الميداني'},
    'field_start_shift': {'en': 'Start Shift', 'ar': 'بدء الوردية'},
    'field_end_shift': {'en': 'End Shift', 'ar': 'إنهاء الوردية'},
    'field_shift_active': {'en': 'Shift Active', 'ar': 'الوردية شغالة'},
    'field_priority_stops': {'en': 'Priority Stops', 'ar': 'محطات اليوم'},
    'field_all_stops': {'en': 'All Stops', 'ar': 'كل المحطات'},
    'field_todays_beat': {'en': "Today's PJP Beat", 'ar': 'خط سير اليوم'},
    'field_check_in': {'en': 'Check In (GPS)', 'ar': 'تسجيل وصول (GPS)'},
    'field_geofence_ok': {'en': 'On-Site Verified', 'ar': 'داخل النطاق الجغرافي'},
    'field_geofence_far': {'en': 'Out of Range (>100m)', 'ar': 'خارج النطاق (+100م)'},
    'field_new_order': {'en': 'New Order', 'ar': 'طلب بيع جديد'},
    'field_order_cart': {'en': 'Order Cart', 'ar': 'سلة الطلبية'},
    'field_add_sku': {'en': 'Add SKU', 'ar': 'إضافة صنف'},
    'field_sku': {'en': 'SKU', 'ar': 'الصنف (SKU)'},
    'field_uom_case': {'en': 'Case', 'ar': 'كرتونة'},
    'field_uom_pack': {'en': 'Pack', 'ar': 'باكت / شيرنك'},
    'field_uom_piece': {'en': 'Piece', 'ar': 'قطعة / عبوة'},
    'field_uom_case_pack_piece': {'en': 'Case / Pack / Piece', 'ar': 'كرتونة / باكت / قطعة'},
    'field_locked_price': {'en': 'Locked List Price', 'ar': 'السعر الرسمي المعتمد'},
    'field_promo_applied': {'en': 'Promo Applied', 'ar': 'تم تطبيق العرض'},
    'field_foc_bonus': {'en': 'Free Goods (FOC)', 'ar': 'بونص مجاني'},
    'field_subtotal': {'en': 'Net Before VAT', 'ar': 'الصافي قبل الضريبة'},
    'field_vat_14': {'en': 'VAT (14%)', 'ar': 'ضريبة القيمة المضافة 14%'},
    'field_grand_total': {'en': 'Grand Total', 'ar': 'الإجمالي المستحق'},
    'field_confirm_order': {'en': 'Confirm & Issue Invoice', 'ar': 'تأكيد وإصدار الفاتورة'},
    'field_eta_qr': {'en': 'ETA E-Invoice QR', 'ar': 'رمز الفاتورة الإلكترونية'},
    'field_collect_payment': {'en': 'Collect Payment', 'ar': 'تحصيل نقدية / شيك'},
    'field_pay_cash': {'en': 'Cash', 'ar': 'كاش (نقدي)'},
    'field_pay_cheque_pdc': {'en': 'Cheque / PDC', 'ar': 'شيك آجل (PDC)'},
    'field_pay_transfer': {'en': 'Bank Transfer', 'ar': 'تحويل بنكي'},
    'field_pdc_pending': {'en': 'PDC Pending Clearing', 'ar': 'شيك تحت التحصيل'},
    'field_pdc_cleared': {'en': 'PDC Cleared', 'ar': 'شيك محصّل'},
    'field_pdc_bounced': {'en': 'PDC Bounced (Auto-Freeze)', 'ar': 'شيك مرتد (إيقاف تلقائي)'},
    'field_credit_hold': {'en': 'Credit Hold — Blocked', 'ar': 'موقوف ائتمانياً'},
    'field_request_release': {'en': 'Request Hold Release', 'ar': 'طلب فك إيقاف ائتماني'},
    'field_returns_expired': {'en': 'Returns / Expired (RTV)', 'ar': 'مرتجعات وتوالف (RTV)'},
    'field_return_good': {'en': 'Good Stock Return', 'ar': 'مرتجع سليم (يعود للسيارة)'},
    'field_return_bad': {'en': 'Damaged / Expired', 'ar': 'تالف / منتهي الصلاحية'},
    'field_credit_note': {'en': 'Credit Note Issued', 'ar': 'إشعار خصم دائن'},
    'field_no_order': {'en': 'No-Order / Shop Closed', 'ar': 'بدون طلب / المحل مغلق'},
    'field_reason_closed': {'en': 'Shop Closed', 'ar': 'المحل مغلق'},
    'field_reason_absent': {'en': 'Owner Absent', 'ar': 'صاحب المحل غير موجود'},
    'field_reason_stock': {'en': 'Sufficient Stock', 'ar': 'الرصيد كافي بالمخزن'},
    'field_reason_price': {'en': 'Price Objection', 'ar': 'اعتراض على السعر'},
    'field_reason_competitor': {'en': 'Competitor Promo', 'ar': 'عرض منافس'},
    'field_new_outlet': {'en': 'New Outlet Onboarding', 'ar': 'تسجيل عميل جديد'},
    'field_van_stock': {'en': 'Van Stock', 'ar': 'رصيد السيارة'},
    'field_van_loadout': {'en': 'Morning Load-Out', 'ar': 'تحميل الصباح'},
    'field_eod_settlement': {'en': 'EOD Settlement', 'ar': 'تقفيل العهدة اليومي'},
    'field_cash_variance': {'en': 'Cash Variance', 'ar': 'فرق النقدية'},
    'field_stock_variance': {'en': 'Stock Variance', 'ar': 'فرق البضاعة'},
    'field_offline_outbox': {'en': 'Offline Outbox', 'ar': 'صندوق الإرسال أوفلاين'},
    'field_sync_now': {'en': 'Sync Now', 'ar': 'مزامنة الآن'},
    'field_eco_calls': {'en': 'Eco-Calls', 'ar': 'زيارات منتجة'},
    'field_strike_rate': {'en': 'Strike Rate %', 'ar': 'نسبة النجاح %'},
    'field_drop_size': {'en': 'Drop Size', 'ar': 'متوسط الفاتورة'},
    'sup_tab_huddle': {'en': 'Morning Huddle', 'ar': 'اجتماع الصباح'},
    'sup_tab_exceptions': {'en': 'Live Exceptions', 'ar': 'تنبيهات وموافقات'},
    'sup_tab_team_eod': {'en': 'Team & EOD', 'ar': 'الفريق وتقفيل اليوم'},
    'gtn_title': {'en': 'Gross-to-Net Waterfall', 'ar': 'شلال الإيرادات الصافية (GTN)'},
    'gtn_net_sales': {'en': 'Net Sales Value (NSV)', 'ar': 'صافي المبيعات (NSV)'},
    'gtn_gross_margin': {'en': 'Gross Margin', 'ar': 'هامش الربح الإجمالي'},

    // Sprint 39 (v7.2): Last-Mile Rep Mobile UX
    'field_cancel': {'en': 'Cancel', 'ar': 'إلغاء'},
    'field_submit': {'en': 'Submit', 'ar': 'إرسال'},
    'field_close': {'en': 'Close', 'ar': 'إغلاق'},
    'field_notes': {'en': 'Notes', 'ar': 'ملاحظات'},
    'field_qty': {'en': 'Qty', 'ar': 'الكمية'},
    'field_uom': {'en': 'UOM', 'ar': 'الوحدة'},
    'field_reason': {'en': 'Reason', 'ar': 'السبب'},
    'field_amount': {'en': 'Amount (EGP)', 'ar': 'المبلغ (ج.م)'},
    'field_add_line': {'en': '+ Add Line', 'ar': '+ إضافة سطر'},
    'field_repeat_last': {'en': 'Repeat Last', 'ar': 'تكرار آخر طلب'},
    'field_channel': {'en': 'Channel', 'ar': 'القناة'},
    'field_channel_traditional': {'en': 'Traditional Trade', 'ar': 'تجارة تقليدية'},
    'field_channel_modern': {'en': 'Modern Trade', 'ar': 'تجارة حديثة'},
    'field_channel_horeca': {'en': 'HORECA', 'ar': 'فنادق ومطاعم'},
    'field_channel_wholesale': {'en': 'Wholesale', 'ar': 'جملة'},
    'field_gross_disc_vat': {'en': 'Gross / Discount / VAT', 'ar': 'إجمالي / خصم / ضريبة'},
    'field_grand_total_locked': {'en': 'Grand Total (Locked)', 'ar': 'الإجمالي المستحق (مقفل)'},
    'field_select_audit_form': {'en': 'Select Audit Form', 'ar': 'اختر نموذج الزيارة'},
    'field_order_saved_offline': {
      'en': 'Saved offline — order will sync automatically when you are back online.',
      'ar': 'تم الحفظ أوفلاين — سيتم إرسال الطلبية تلقائياً عند عودة الاتصال.'
    },
    'field_order_failed': {'en': 'Order submission failed', 'ar': 'فشل إرسال الطلبية'},
    'field_order_blocked_credit': {'en': 'Order Blocked (Credit Hold)', 'ar': 'الطلبية موقوفة (إيقاف ائتماني)'},
    'field_visit_submitted': {
      'en': 'Visit form submitted successfully! Status updated on map.',
      'ar': 'تم إرسال نموذج الزيارة بنجاح! تم تحديث الحالة على الخريطة.'
    },
    'field_visit_saved_offline': {
      'en': 'Offline — Visit saved to outbox queue for sync.',
      'ar': 'أوفلاين — تم حفظ الزيارة في صندوق الإرسال للمزامنة.'
    },
    'field_visit_failed': {'en': 'Submission failed', 'ar': 'فشل الإرسال'},
    'field_retry': {'en': 'Retry', 'ar': 'إعادة المحاولة'},
    'field_payment_recorded': {'en': 'Payment recorded', 'ar': 'تم تسجيل التحصيل'},
    'field_payment_failed': {'en': 'Payment failed', 'ar': 'فشل تسجيل التحصيل'},
    'field_return_rtv': {'en': 'Return / RTV', 'ar': 'مرتجع / RTV'},
    'field_return_submitted': {'en': 'Return submitted', 'ar': 'تم إرسال المرتجع'},
    'field_return_failed': {'en': 'Return failed', 'ar': 'فشل إرسال المرتجع'},
    'field_stock_condition': {'en': 'Stock Condition', 'ar': 'حالة البضاعة'},
    'field_cond_good': {'en': 'Good (back to van)', 'ar': 'سليم (يعود للسيارة)'},
    'field_cond_bad': {'en': 'Bad (write-off)', 'ar': 'تالف (إعدام)'},
    'field_reason_expired': {'en': 'Expired', 'ar': 'منتهي الصلاحية'},
    'field_reason_damaged': {'en': 'Damaged', 'ar': 'تالف'},
    'field_reason_good_return': {'en': 'Good Return', 'ar': 'مرتجع سليم'},
    'field_sku_required': {'en': 'Enter at least one SKU with quantity', 'ar': 'أدخل صنفاً واحداً على الأقل مع الكمية'},
    'field_no_order_logged': {'en': 'No-order visit logged', 'ar': 'تم تسجيل زيارة بدون طلب'},
    'field_no_order_failed': {'en': 'Could not log no-order', 'ar': 'تعذر تسجيل الزيارة بدون طلب'},
    'field_eod_handover': {'en': 'EOD Handover', 'ar': 'تسليم العهدة اليومي'},
    'field_cash_physical': {'en': 'Physical Cash (EGP)', 'ar': 'النقدية الفعلية (ج.م)'},
    'field_cheques_physical': {'en': 'Cheques (EGP)', 'ar': 'الشيكات (ج.م)'},
    'field_bank_deposit': {'en': 'Bank Deposit Slips (EGP)', 'ar': 'إيصالات الإيداع البنكي (ج.م)'},
    'field_eod_done': {'en': 'EOD settlement submitted', 'ar': 'تم تقفيل العهدة'},
    'field_eod_failed': {'en': 'EOD settlement failed', 'ar': 'فشل تقفيل العهدة'},
    'field_new_outlet_btn': {'en': '+ New Outlet', 'ar': '+ عميل جديد'},
    'field_outlet_name': {'en': 'Outlet Name', 'ar': 'اسم المنفذ'},
    'field_owner_name': {'en': 'Owner Name', 'ar': 'اسم المالك'},
    'field_phone': {'en': 'Phone', 'ar': 'الهاتف'},
    'field_tax_id': {'en': 'Tax ID', 'ar': 'الرقم الضريبي'},
    'field_request_chiller': {'en': 'Request a chiller', 'ar': 'طلب ثلاجة'},
    'field_outlet_submitted': {'en': 'New outlet submitted for approval', 'ar': 'تم إرسال العميل الجديد للاعتماد'},
    'field_outlet_failed': {'en': 'Could not submit outlet', 'ar': 'تعذر إرسال العميل الجديد'},
    'field_outlet_name_required': {'en': 'Outlet name is required', 'ar': 'اسم المنفذ مطلوب'},
    'field_unload_depot': {'en': 'Unload to Depot', 'ar': 'تفريغ للمستودع'},
    'field_unload_confirm': {
      'en': 'Return all remaining van stock to the depot?',
      'ar': 'إرجاع كل رصيد السيارة المتبقي إلى المستودع؟'
    },
    'field_unload_done': {'en': 'Van unloaded to depot', 'ar': 'تم تفريغ السيارة للمستودع'},
    'field_unload_failed': {'en': 'Unload failed', 'ar': 'فشل التفريغ'},
    'field_confirm': {'en': 'Confirm', 'ar': 'تأكيد'},
  };

  static bool isArabic(BuildContext context) {
    final locale = Localizations.maybeLocaleOf(context);
    if (locale != null && locale.languageCode.toLowerCase() == 'ar') {
      return true;
    }
    return Directionality.maybeOf(context) == TextDirection.rtl;
  }

  static String tr(BuildContext context, String key, {String? fallback}) {
    final lang = isArabic(context) ? 'ar' : 'en';
    return trCode(lang, key, fallback: fallback);
  }

  static String trCode(String langCode, String key, {String? fallback}) {
    final entry = _dict[key];
    if (entry == null) return fallback ?? key;
    final code = langCode.toLowerCase() == 'ar' ? 'ar' : 'en';
    return entry[code] ?? entry['en'] ?? fallback ?? key;
  }
}
