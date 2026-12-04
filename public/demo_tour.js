/* Bassem Sales Platform — Interactive Step-by-Step Voice Walkthrough (Male / Female, EN / AR) */
(function () {
  if (window.__BSP_DEMO_LOADED__) return;
  window.__BSP_DEMO_LOADED__ = true;

  const STEPS = [
    {
      module: 'Access & Security',
      title: {
        en: 'Secure Sign-In & 5-Tier Role Access',
        ar: 'تسجيل الدخول الآمن وصلاحيات الأدوار الخمسة'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Field Sales Rep', 'Maintenance Technician'],
      image: 'demo-assets/01_login_screen.png',
      steps: {
        en: [
          'Enter your work email and password to authenticate with encrypted JWT sessions.',
          'The platform automatically adapts menus, KPIs, and territories to your role.',
          'Field Reps see only their assigned outlets; Supervisors see their branch; Executives see the full enterprise.'
        ],
        ar: [
          'أدخل بريدك الإلكتروني وكلمة المرور لتسجيل الدخول الآمن.',
          'تتكيف القوائم والمؤشرات تلقائياً وفقاً لدورك الوظيفي.',
          'يرى المندوب عملاء منطقته فقط، والمشرف فرعه، والإدارة العليا كامل المؤسسة.'
        ]
      },
      script: {
        en: 'Welcome to the Bassem Sales Platform. Let us start at the Secure Sign-In screen. Every user—whether an Executive Owner, Regional Manager, Branch Supervisor, Field Sales Rep, or Maintenance Technician—logs in here with role-based access control. The moment you sign in, the platform automatically tailors your dashboard, territory data, and permissions to your exact role.',
        ar: 'مرحباً بك في منصة باسم للمبيعات. نبدأ من شاشة تسجيل الدخول الآمن، حيث يتم تخصيص لوحة التحكم والبيانات والصلاحيات تلقائياً حسب دورك الوظيفي سواء كنت مالك النظام أو مدير منطقة أو مشرف فرع أو مندوب مبيعات أو فني صيانة.'
      }
    },
    {
      module: 'Role Workspaces',
      title: {
        en: 'Executive & Owner Control Tower',
        ar: 'لوحة تحكم الإدارة العليا ومالك النظام'
      },
      roles: ['System Owner', 'Regional Manager / Admin'],
      image: 'demo-assets/22_dashboard_owner.png',
      steps: {
        en: [
          'Review live enterprise KPIs: Total Chillers, Total Revenue, Fleet Efficiency, and Open Maintenance.',
          'Click any "?" icon on a KPI card for an instant plain-language definition and formula.',
          'Use quick actions to inspect branch rankings, approvals, and executive forecasts.'
        ],
        ar: [
          'استعرض مؤشرات الأداء المباشرة: إجمالي الثلاجات، الإيرادات، كفاءة الأسطول، وأعطال الصيانة.',
          'اضغط على علامة الاستفهام في أي بطاقة لعرض شرح فوري للمؤشر وطريقة حسابه.',
          'راقب ترتيب الفروع والموافقات والتوقعات التنفيذية من شاشة واحدة.'
        ]
      },
      script: {
        en: 'For Executives and Regional Managers, the Home screen opens directly into the Control Tower. At a glance, you see total deployed chillers, revenue performance, fleet efficiency, and maintenance alerts across every branch. Hover or tap the question-mark helper on any card to read a clear explanation of what the metric means and how to act on it.',
        ar: 'للإدارة العليا ومديري المناطق، تفتح الشاشة الرئيسية مباشرة على برج التحكم التنفيذي لمتابعة إجمالي الثلاجات والإيرادات وكفاءة الأسطول وبلاغات الصيانة عبر جميع الفروع مع شروحات فورية لكل مؤشر.'
      }
    },
    {
      module: 'Role Workspaces',
      title: {
        en: 'Branch Supervisor Workspace',
        ar: 'مساحة عمل مشرف الفرع'
      },
      roles: ['Branch Supervisor'],
      image: 'demo-assets/23_dashboard_supervisor.png',
      steps: {
        en: [
          'Monitor only your supervised branch and assigned sales reps.',
          'Track pending visit reviews, daily shift check-ins, and team leaderboard scores.',
          'Approve branch-level requests and rebalance outlet routes in one click.'
        ],
        ar: [
          'تابع فرعك ومندوبي المبيعات التابعين لك فقط.',
          'راقب الزيارات المعلقة للمراجعة وحضور الورديات اليومية ولوحة الصدارة.',
          'اعتمد طلبات الفرع وأعد توزيع المسارات بنقرة واحدة.'
        ]
      },
      script: {
        en: 'Branch Supervisors receive a focused operational workspace scoped strictly to their branch and team. You can review pending field visit reports, monitor active rep shifts, track branch SLA tickets, and coach reps using live leaderboard metrics.',
        ar: 'يحصل مشرفو الفروع على مساحة عمل مخصصة لفرعهم وفريقهم فقط، لمراجعة تقارير الزيارات الميدانية ومتابعة ورديات المندوبين وتذاكر الصيانة وتوجيه الفريق.'
      }
    },
    {
      module: 'Role Workspaces',
      title: {
        en: 'Field Sales Rep "My Day" Workspace',
        ar: 'مساحة عمل مندوب المبيعات (يومي)'
      },
      roles: ['Field Sales Rep'],
      image: 'demo-assets/24_dashboard_rep_myday.png',
      steps: {
        en: [
          'Start your shift with GPS check-in and view today\'s prioritized outlet stops.',
          'Log geo-stamped audit visits, capture in-visit orders, and collect payments on-site.',
          'Track your daily target attainment, gamification points, and estimated commission.'
        ],
        ar: [
          'ابدأ ورديتك بتسجيل الحضور عبر الموقع الجغرافي وشاهد خط سير الزيارات اليومي.',
          'سجل الزيارات الميدانية والطلبات وتحصيلات العملاء مباشرة من موقع العميل.',
          'تابع تحقيق أهدافك اليومية ونقاط التحفيز والعمولة المتوقعة.'
        ]
      },
      script: {
        en: 'Field Sales Reps work from the streamlined My Day dashboard. Reps start their shift with one tap, see their assigned outlets ordered by priority, submit photo-verified audits, capture replenishment orders, and watch their daily targets and commissions update in real time.',
        ar: 'يعمل مندوبو المبيعات من شاشة يومي المبسطة لبدء الوردية ومتابعة خط السير وتنفيذ الزيارات المصورة وتسجيل الطلبات ومتابعة العمولات لحظياً.'
      }
    },
    {
      module: 'Role Workspaces',
      title: {
        en: 'Maintenance Technician Queue',
        ar: 'قائمة عمل فني الصيانة'
      },
      roles: ['Maintenance Technician'],
      image: 'demo-assets/25_dashboard_technician.png',
      steps: {
        en: [
          'View open and overdue chiller repair tickets sorted by SLA urgency.',
          'Update chiller hardware condition (Good, Needs Maintenance, Damaged, Missing) on-site.',
          'Log spare-parts consumed from your service van stock directly against the repair ticket.'
        ],
        ar: [
          'استعرض تذاكر صيانة الثلاجات المفتوحة والمتأخرة مرتبة حسب أولوية اتفاقية الخدمة.',
          'حدّث حالة الثلاجة الميدانية مباشرة من موقع العميل.',
          'سجل قطع الغيار المستهلكة من مخزون سيارة الصيانة وربطها بالتذكرة.'
        ]
      },
      script: {
        en: 'Maintenance Technicians see a dedicated service queue highlighting urgent and SLA-bound chiller repairs. Technicians can navigate to the outlet, update the chiller hardware condition, record spare parts used from their van inventory, and close the ticket with photo proof.',
        ar: 'يحصل فنيو الصيانة على قائمة مهام مخصصة لأعطال الثلاجات العاجلة حسب أولوية الخدمة، مع إمكانية تحديث حالة الثلاجة وتسجيل قطع الغيار وإغلاق البلاغ بصورة موثقة.'
      }
    },
    {
      module: 'Geospatial Intelligence',
      title: {
        en: 'Interactive Chiller Map & Condition Pins',
        ar: 'الخريطة التفاعلية للثلاجات ومؤشرات الحالة'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Field Sales Rep', 'Maintenance Technician'],
      image: 'demo-assets/16_map_condition_pins.png',
      steps: {
        en: [
          'Explore all deployed chillers plotted accurately across Egypt and regional branches.',
          'Toggle between Efficiency Mode (sales performance) and Condition Mode (hardware health).',
          'Filter by branch, sales rep, batch, or chiller status, and click any pin to open Customer 360.'
        ],
        ar: [
          'استكشف مواقع جميع الثلاجات المنتشرة بدقة على الخريطة التفاعلية.',
          'بدّل بين وضع الكفاءة البيعية ووضع الحالة الفنية للثلاجات.',
          'صفّ النتائج حسب الفرع أو المندوب أو الدفعة واضغط على أي نقطة لفتح ملف العميل.'
        ]
      },
      script: {
        en: 'Next is the Interactive Map View. Every chiller is plotted with live geospatial coordinates. You can switch between Efficiency pins—showing top-performing versus underperforming outlets—and Condition pins that immediately highlight chillers needing maintenance. Tap any pin to open the full Customer 360 drawer.',
        ar: 'ننتقل إلى الخريطة التفاعلية حيث تظهر كل ثلاجة بموقعها الجغرافي الدقيق. يمكنك التبديل بين مؤشرات الكفاءة البيعية والحالة الفنية، والنقر على أي نقطة لفتح ملف العميل الشامل.'
      }
    },
    {
      module: 'Geospatial Intelligence',
      title: {
        en: 'Customer 360° Drawer & Photo Lightbox',
        ar: 'ملف العميل الشامل 360 ومعرض الصور'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Field Sales Rep', 'Maintenance Technician'],
      image: 'demo-assets/12_customer_360_drawer.png',
      steps: {
        en: [
          'View full outlet profile: chiller code, serial, assigned rep, monthly sales delta, and condition.',
          'Inspect historical audit visits with collapsible same-day grouping.',
          'Click any visit photo to open the 1x to 4x zoomable Audit Photo Lightbox or export a 1-click Audit Report.'
        ],
        ar: [
          'اطلع على ملف العميل الكامل: كود الثلاجة، المندوب المسؤول، تغير المبيعات الشهري، والحالة الفنية.',
          'راجع سجل الزيارات السابقة مع تجميع زيارات نفس اليوم.',
          'اضغط على أي صورة للتكبير حتى 4 أضعاف أو تصدير تقرير الزيارة بنقرة واحدة.'
        ]
      },
      script: {
        en: 'Clicking any outlet opens the Customer 360 Drawer. Here you see complete asset metadata, month-over-month sales comparisons, maintenance history, and every field audit photo. Tap any photo to inspect shelf purity in the zoomable lightbox, or generate a printable one-click audit report.',
        ar: 'عند النقر على أي عميل يفتح ملف العميل الشامل 360 لعرض بيانات الثلاجة ومقارنة المبيعات الشهرية وسجل الصيانة وصور الزيارات القابلة للتكبير وإصدار تقارير التفتيش الفورية.'
      }
    },
    {
      module: 'Data Ingestion',
      title: {
        en: 'Excel & CSV Upload + Validation Studio',
        ar: 'استيراد ملفات إكسل والتحقق الذكي من البيانات'
      },
      roles: ['System Owner', 'Regional Manager / Admin'],
      image: 'demo-assets/03_upload_validate.png',
      steps: {
        en: [
          'Drag and drop .xlsx, .xls, or .csv monthly chiller sheets directly into the upload zone.',
          'Preview parsed rows immediately and toggle "Errors Only" to fix missing coordinates or codes.',
          'Commit as a new dated Batch to preserve full historical auditability.'
        ],
        ar: [
          'اسحب وأفلت ملفات إكسل أو CSV الشهرية مباشرة في منطقة الرفع.',
          'راجع الصفوف المستوردة واستخدم فلتر الأخطاء فقط لمعالجة أي بيانات ناقصة قبل الحفظ.',
          'احفظ البيانات كدفعة شهرية جديدة للحفاظ على السجل التاريخي الكامل.'
        ]
      },
      script: {
        en: 'Importing monthly field data is effortless in the Upload and Validation Studio. Drag and drop any Excel or CSV spreadsheet. Before saving, the studio validates every row, highlights missing coordinates or malformed codes with an Errors Only filter, and commits your data as a clean, versioned batch.',
        ar: 'يصبح استيراد البيانات الشهرية سهلاً عبر استوديو الرفع والتحقق. اسحب أي ملف إكسل ليتم فحص كل صف تلقائياً وإظهار الأخطاء فقط قبل حفظ الدفعة الشهرية الجديدة.'
      }
    },
    {
      module: 'Territory Management',
      title: {
        en: 'Territory Assignment & Bulk Rebalance',
        ar: 'توزيع المناطق الجغرافية وإعادة التوازن الجماعي'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor'],
      image: 'demo-assets/04_assign_locations.png',
      steps: {
        en: [
          'Assign unassigned chillers to sales reps individually or in bulk by branch and sub-district.',
          'Manage the Sales Agents directory with branch links, phone numbers, and territory load counts.',
          'Rebalance workloads across reps in seconds whenever routes or headcount change.'
        ],
        ar: [
          'وزّع الثلاجات غير المسندة على المندوبين فردياً أو جماعياً حسب الفرع والمنطقة.',
          'أدر دليل مندوبي المبيعات وبيانات التواصل وحجم التغطية لكل مندوب.',
          'أعد توازن أحمال العمل بين المندوبين خلال ثوانٍ عند تغير خطوط السير.'
        ]
      },
      script: {
        en: 'In Territory Assignment and Sales Agents management, managers ensure zero blind spots. You can assign outlets to reps individually or use Bulk Rebalance to redistribute territories across your team whenever routes expand or reps change branches.',
        ar: 'في شاشات توزيع المناطق وإدارة المندوبين، يضمن المديرون عدم وجود أي ثلاجة غير مغطاة، مع إمكانية إعادة توزيع خطوط السير جماعياً بين الفريق خلال ثوانٍ.'
      }
    },
    {
      module: 'Data Explorer',
      title: {
        en: 'High-Density Data Table & Multi-Sort',
        ar: 'جدول البيانات المتقدم والفرز متعدد المستويات'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Field Sales Rep'],
      image: 'demo-assets/06_data_table.png',
      steps: {
        en: [
          'Browse thousands of chillers with sticky pinned identity columns and Compact/Comfortable density toggle.',
          'Apply up to 3-level multi-column sorting and instant search across codes, names, and cities.',
          'Export filtered views directly to Excel or CSV with formula-injection protection.'
        ],
        ar: [
          'تصفح آلاف الثلاجات مع تثبيت الأعمدة الرئيسية والتبديل بين العرض المضغوط والمريح.',
          'طبّق الفرز متعدد المستويات والبحث الفوري عبر الأكواد والأسماء والمدن.',
          'صدّر النتائج المصفّاة مباشرة إلى إكسل أو CSV بحماية كاملة.'
        ]
      },
      script: {
        en: 'The High-Density Data Table gives power users spreadsheet-grade speed right inside the browser. Freeze key customer columns, toggle compact or comfortable row density, apply three-level sorting, and export your filtered slice cleanly to Excel.',
        ar: 'يوفر جدول البيانات المتقدم سرعة فائقة لتصفح آلاف الثلاجات مع تثبيت الأعمدة الرئيسية والفرز متعدد المستويات والتصدير الفوري إلى إكسل.'
      }
    },
    {
      module: 'Historical Analytics',
      title: {
        en: 'Before → After Batch Delta Comparison',
        ar: 'مقارنة الفروقات بين الدفعات الشهرية'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor'],
      image: 'demo-assets/02_map_view.png',
      steps: {
        en: [
          'Select any two historical batches (for example, August vs. September) to compare side by side.',
          'Instantly spot newly added chillers, missing or removed units, and revenue growth or drops.',
          'Drill down into exact Before → After diff cards for every changed outlet.'
        ],
        ar: [
          'اختر أي دفعتين تاريخيتين للمقارنة جنباً إلى جنب.',
          'اكتشف فوراً الثلاجات الجديدة أو المفقودة وتغيرات المبيعات صعوداً وهبوطاً.',
          'استعرض بطاقات التغيير التفصيلية لكل عميل.'
        ]
      },
      script: {
        en: 'Batch Delta Comparison automatically compares any two monthly snapshots. Within seconds, leadership sees which outlets grew, which declined, which new chillers were deployed, and which units went missing—complete with Before-and-After diff cards.',
        ar: 'تقوم مقارنة الدفعات بتحليل أي لقطتين شهريتين تلقائياً لاكتشاف العملاء النامين والمتراجعين والثلاجات الجديدة أو المفقودة عبر بطاقات مقارنة واضحة.'
      }
    },
    {
      module: 'Field Execution',
      title: {
        en: 'Dynamic Audit Forms & 100m Geo-Stamped Visits',
        ar: 'نماذج التفتيش الديناميكية والزيارات الموثقة جغرافياً'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Field Sales Rep'],
      image: 'demo-assets/07_forms_manager.png',
      steps: {
        en: [
          'Admins build custom inspection forms (stock checks, purity audits, competitor tracking) with zero coding.',
          'Field Reps complete visits on-site with automatic 100-meter GPS geofence verification.',
          'Every uploaded photo receives a geo-stamped watermark with coordinates and timestamp.'
        ],
        ar: [
          'يبني المديرون نماذج تفتيش مخصصة دون أي برمجة.',
          'ينفذ المندوبون الزيارات الميدانية مع تحقق تلقائي من التواجد ضمن نطاق 100 متر.',
          'تُختم كل صورة تلقائياً بالإحداثيات الجغرافية والوقت والتاريخ.'
        ]
      },
      script: {
        en: 'With Dynamic Audit Forms, managers design custom field checklists—from chiller purity to competitor stock—without writing code. When a sales rep submits a visit, the platform verifies their 100-meter GPS geofence and stamps every photo with verified location and timestamp evidence.',
        ar: 'عبر نماذج التفتيش الديناميكية، يصمم المديرون استبيانات ميدانية مخصصة دون برمجة، بينما تتحقق المنصة من تواجد المندوب ضمن نطاق 100 متر وتختم الصور بالإحداثيات والوقت.'
      }
    },
    {
      module: 'Field Usability',
      title: {
        en: 'Outdoor High-Contrast Mode, Mobile Nav & Security',
        ar: 'الوضع الميداني عالي التباين وتصفح الجوال والأمان'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Field Sales Rep', 'Maintenance Technician'],
      image: 'demo-assets/14_theme_outdoor_mode.png',
      steps: {
        en: [
          'Switch seamlessly between Dark, Light, and Outdoor Field High-Contrast themes for direct sunlight.',
          'Use the thumb-zone Mobile Bottom Navigation Bar on phones and tablets in the field.',
          'Update passwords anytime via the secure Change Password dialog with instant session protection.'
        ],
        ar: [
          'بدّل بسلاسة بين الوضع الداكن والفاتح والوضع الميداني عالي التباين للاستخدام تحت الشمس.',
          'استخدم شريط التنقل السفلي المريح على الهواتف والأجهزة اللوحية.',
          'غيّر كلمة المرور في أي وقت بأمان تام.'
        ]
      },
      script: {
        en: 'Designed for real-world field conditions, the platform includes Dark, Light, and an Outdoor High-Contrast theme engineered for bright sunlight, alongside a thumb-friendly mobile navigation bar and self-service password security.',
        ar: 'صُممت المنصة للعمل الميداني الحقيقي، مع وضع عالي التباين للاستخدام تحت أشعة الشمس، وشريط تنقل سفلي للجوال، وإدارة آمنة لكلمات المرور.'
      }
    },
    {
      module: 'Service & Reliability',
      title: {
        en: 'Auto-SLA Maintenance Ticketing & Offline Sync',
        ar: 'تذاكر الصيانة التلقائية والمزامنة دون إنترنت'
      },
      roles: ['Branch Supervisor', 'Field Sales Rep', 'Maintenance Technician', 'Regional Manager / Admin'],
      visual: {
        icon: '🛠️',
        tiles: [
          'Auto-SLA 24h / 48h / 72h Escalation',
          'Photo-Verified Fault Reporting',
          'Offline Field Outbox Queue',
          'Automatic Conflict-Safe Sync'
        ]
      },
      steps: {
        en: [
          'Whenever a chiller is flagged Damaged or Needs Maintenance, an SLA ticket is created automatically.',
          'In low-signal areas, reps and technicians keep working—visits and tickets queue safely in the Offline Outbox.',
          'The moment connectivity returns, queued records sync automatically without losing a single photo.'
        ],
        ar: [
          'عند الإبلاغ عن أي عطل تُنشأ تذكرة صيانة تلقائياً بمهلة زمنية محددة.',
          'في مناطق ضعف الشبكة يحفظ النظام الزيارات والطلبات في صندوق الصادر دون إنترنت.',
          'فور عودة الاتصال تتم المزامنة تلقائياً دون فقدان أي بيانات.'
        ]
      },
      script: {
        en: 'Zero downtime in the field. Whenever a rep flags a damaged chiller, the platform automatically opens a priority SLA maintenance ticket. Even in weak-signal areas, the Offline Outbox queues visits, photos, and orders locally and syncs them automatically as soon as the connection returns.',
        ar: 'تضمن المنصة استمرارية العمل الميداني دون انقطاع؛ فبمجرد الإبلاغ عن عطل تُفتح تذكرة صيانة تلقائياً، ويحفظ صندوق الصادر جميع الزيارات والصور دون إنترنت ليتم مزامنتها فور عودة الشبكة.'
      }
    },
    {
      module: 'Executive BI',
      title: {
        en: 'Next-Level BI, 90-Day Forecast & Cross-Filtering',
        ar: 'ذكاء الأعمال المتقدم والتوقعات لـ 90 يوماً'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor'],
      visual: {
        icon: '📈',
        tiles: [
          'Global Cross-Filter Pill Bar',
          'MoM / QoQ / YoY Variance Waterfall',
          '90-Day Revenue Forecast Curve',
          'Management by Exception Feed'
        ]
      },
      steps: {
        en: [
          'Click any branch, channel, or period pill to cross-filter every BI chart simultaneously.',
          'Analyze Month-over-Month, Quarter-over-Quarter, and Year-over-Year variance waterfalls.',
          'Review the 90-day predictive forecast and Management-by-Exception anomaly feed.'
        ],
        ar: [
          'اضغط على أي فرع أو فترة زمنية لتصفية جميع الرسوم البيانية معاً في لحظة واحدة.',
          'حلل شلال الفروقات الشهرية والربع سنوية والسنوية.',
          'تابع توقعات الإيرادات لـ 90 يوماً وقائمة الاستثناءات التي تحتاج تدخلاً فورياً.'
        ]
      },
      script: {
        en: 'The Next-Level BI Control Tower brings interactive enterprise analytics directly into the platform. Apply global cross-filters across branches and periods, inspect variance waterfalls, review a 90-day revenue forecast, and focus immediately on exceptions that need executive attention.',
        ar: 'يوفر برج ذكاء الأعمال المتقدم تصفية شاملة مترابطة عبر جميع الرسوم البيانية، وشلال الفروقات الزمنية، وتوقعات الإيرادات لـ 90 يوماً، وتنبيهات الإدارة بالاستثناء.'
      }
    },
    {
      module: 'Data Platform',
      title: {
        en: 'Medallion Data Lakehouse (Bronze / Silver / Gold)',
        ar: 'بحيرة البيانات المؤسسية (برونزية / فضية / ذهبية)'
      },
      roles: ['System Owner', 'Regional Manager / Admin'],
      visual: {
        icon: '🏛️',
        tiles: [
          'Bronze: Immutable Raw Event Ledger',
          'Silver: Cleansed & Deduplicated Entities',
          'Gold: Executive KPI & ROI Marts',
          'Full Data Lineage & SQL-Free Query'
        ]
      },
      steps: {
        en: [
          'Every platform event—visits, orders, approvals, IoT alerts—is captured in the immutable Bronze audit layer.',
          'Automated pipelines cleanse and standardize data into Silver entity tables.',
          'Executive dashboards and AI Copilot query pre-aggregated Gold marts for instant sub-second answers.'
        ],
        ar: [
          'يُحفظ كل حدث في المنصة داخل الطبقة البرونزية غير القابلة للتعديل.',
          'تُنقّى البيانات وتُوحّد تلقائياً في الطبقة الفضية.',
          'تستعلم لوحات الإدارة والمساعد الذكي من الطبقة الذهبية للحصول على إجابات فورية.'
        ]
      },
      script: {
        en: 'Under the hood, the platform runs a structured Medallion Data Lakehouse. Every operational event lands in the immutable Bronze audit ledger, flows into cleansed Silver tables, and powers fast Gold KPI marts—giving leadership complete data lineage and audit confidence.',
        ar: 'تعمل المنصة بهندسة بحيرة البيانات ثلاثية الطبقات: الطبقة البرونزية للسجل الخام، والفضية للبيانات المنقاة، والذهبية لمؤشرات الأداء الفورية لضمان أعلى دقة وشفافية.'
      }
    },
    {
      module: 'Commercial Operations',
      title: {
        en: '360° Sales Productivity, Shifts, Orders & Commissions',
        ar: 'إنتاجية المبيعات 360 والورديات والطلبات والعمولات'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Field Sales Rep'],
      visual: {
        icon: '🚀',
        tiles: [
          'Daily Shift Start / End & EOD Settlement',
          'In-Visit Replenishment Orders & OOS Capture',
          'Supervisor Coaching Scorecards',
          'Automated Commission Calculations'
        ]
      },
      steps: {
        en: [
          'Track full daily shift lifecycles from morning check-in through end-of-day settlement.',
          'Capture in-visit product orders and out-of-stock alerts directly during outlet visits.',
          'Measure rep productivity scores, log supervisor coaching notes, and calculate transparent commissions.'
        ],
        ar: [
          'تابع دورة الوردية اليومية من بداية العمل حتى تسوية نهاية اليوم.',
          'سجل طلبات البضاعة وتنبيهات نفاد المخزون مباشرة أثناء زيارة العميل.',
          'قيّم إنتاجية المندوبين وسجل جلسات التوجيه واحسب العمولات بشفافية.'
        ]
      },
      script: {
        en: 'Sales Productivity 360 connects field execution directly to revenue. Reps log shifts, place replenishment orders during visits, and report out-of-stock SKUs, while supervisors run structured coaching sessions and teams track transparent commission earnings.',
        ar: 'تربط وحدة إنتاجية المبيعات 360 العمل الميداني بالإيرادات مباشرة، عبر تتبع الورديات وتسجيل الطلبات الميدانية وجلسات التوجيه وحساب العمولات بشفافية كاملة.'
      }
    },
    {
      module: 'Governance & Assets',
      title: {
        en: 'Approval Workflow Engine & 5-Step Asset Procurement',
        ar: 'محرك الموافقات المؤسسي ودورة مشتريات الثلاجات'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Field Sales Rep'],
      visual: {
        icon: '✅',
        tiles: [
          'Configurable Multi-Stage Approval Matrix',
          'Strict Self-Approval Prevention',
          '3-Step Guided Procurement Wizard',
          'Request → Approve → PO → Receive → Deploy'
        ]
      },
      steps: {
        en: [
          'Configure multi-stage approval rules for chiller procurement, credit overrides, and write-offs.',
          'Use the 3-step Guided Procurement Wizard to request new chillers with zero training required.',
          'Track every asset visually through Request, Approval, Purchase Order, Warehouse Receipt, and Outlet Deployment.'
        ],
        ar: [
          'اضبط مصفوفة الموافقات متعددة المراحل مع منع الموافقة الذاتية تلقائياً.',
          'استخدم معالج المشتريات الموجه من 3 خطوات لطلب ثلاجات جديدة بسهولة.',
          'تابع كل ثلاجة بصرياً من الطلب وحتى التوريد والتركيب لدى العميل.'
        ]
      },
      script: {
        en: 'Enterprise governance is built right in. Our Approval Workflow Engine enforces multi-stage sign-offs with automatic self-approval prevention. Using the guided three-step Procurement Wizard, branches request new chillers and track every unit from approval and purchase order all the way to warehouse receipt and outlet deployment.',
        ar: 'يفرض محرك الموافقات حوكمة مؤسسية صارمة متعددة المراحل مع منع الموافقة الذاتية، ويتيح معالج المشتريات تتبع كل ثلاجة من الطلب وأمر الشراء حتى الاستلام والتركيب لدى العميل.'
      }
    },
    {
      module: 'Autonomous AI & Messaging',
      title: {
        en: 'AI Copilot ("Ask Your Data Lake") & WhatsApp Approval Bot',
        ar: 'المساعد الذكي للبيانات وبوت الموافقات عبر واتساب'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Field Sales Rep'],
      visual: {
        icon: '🤖',
        tiles: [
          'Natural-Language Executive Q&A',
          'RBAC-Safe Scoped Answers + Lineage',
          'WhatsApp / SMS SLA Nudges & Briefings',
          'HMAC-Signed 1-Tap Approval Actions'
        ]
      },
      steps: {
        en: [
          'Open the AI Copilot drawer and ask plain-English or Arabic questions about branches, revenue, or overdue tickets.',
          'Receive instant, territory-scoped answers backed by live Data Lakehouse metrics.',
          'Send automated WhatsApp or SMS morning briefings, SLA nudges, and cryptographically signed 1-tap approval requests.'
        ],
        ar: [
          'افتح المساعد الذكي واسأل بلغة طبيعية عن أداء الفروع أو الإيرادات أو الأعطال.',
          'احصل على إجابات فورية محكومة بصلاحياتك ومستندة إلى بيانات بحيرة البيانات.',
          'أرسل ملخصات الصباح وتنبيهات الصيانة وطلبات الموافقة بلمسة واحدة عبر واتساب.'
        ]
      },
      script: {
        en: 'Meet your AI Copilot—Ask Your Data Lake. Type any business question in plain language and get an instant, role-scoped answer grounded in live Lakehouse data. Alongside it, our Automated WhatsApp and SMS Bot delivers morning briefings, SLA reminders, and cryptographically signed one-tap approvals for busy executives on the move.',
        ar: 'تعرّف على المساعد الذكي؛ اسأل أي سؤال إداري بلغة طبيعية لتحصل على إجابة فورية دقيقة من بحيرة البيانات، بالتكامل مع بوت واتساب والرسائل لإرسال التنبيهات والموافقات المشفرة بلمسة واحدة.'
      }
    },
    {
      module: 'Supply Chain & Finance',
      title: {
        en: 'Smart Inventory, Credit Limits / DSO & Trade Promotions',
        ar: 'المخزون الذكي والائتمان والتحصيلات والعروض التجارية'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Field Sales Rep', 'Maintenance Technician'],
      visual: {
        icon: '📦',
        tiles: [
          'Multi-Warehouse & Van Spare Parts',
          'Inter-Branch Stock Transfers',
          'Credit Limits, DSO Aging & Field Collections',
          'Trade Promos, Volume Rebates & POSM ROI'
        ]
      },
      steps: {
        en: [
          'Track spare parts across branch warehouses and technician vans, with audited inter-branch transfers.',
          'Manage customer credit limits, monitor 30/60/90+ day DSO aging buckets, and record field collections.',
          'Launch time-bound trade promotions, track contractual volume rebates, and measure Promo ROI.'
        ],
        ar: [
          'راقب مخزون قطع الغيار في المستودعات وسيارات الفنيين ونفذ التحويلات بين الفروع.',
          'أدر حدود ائتمان العملاء وأعمار الديون وسجل التحصيلات الميدانية.',
          'أطلق العروض التجارية وخصومات الكمية وقِس العائد على الاستثمار لكل حملة.'
        ]
      },
      script: {
        en: 'Commercial and service operations come together seamlessly. Manage warehouse and van spare-parts inventory with inter-branch transfers, enforce customer credit limits with live DSO aging and field collections, and run trade promotions and volume rebates with real-time ROI tracking.',
        ar: 'تتكامل العمليات التجارية والمالية بسلاسة عبر إدارة مخزون قطع الغيار والتحويلات بين الفروع، وضبط حدود ائتمان العملاء وأعمار الديون والتحصيلات، وإطلاق العروض التجارية وقياس عائدها.'
      }
    },
    {
      module: 'Predictive AI & IoT',
      title: {
        en: 'Predictive Churn AI & Live IoT Cold-Chain Telemetry',
        ar: 'التنبؤ بفقدان العملاء ومراقبة ثلاجات إنترنت الأشياء'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor', 'Maintenance Technician'],
      visual: {
        icon: '❄️',
        tiles: [
          '0–100 Outlet Churn Risk Scoring',
          'Explainable Drivers & 1-Click Playbooks',
          'Live Chiller Temperature & Door-Open Sensors',
          'Auto-Critical SLA Tickets on Cold-Chain Alerts'
        ]
      },
      steps: {
        en: [
          'Identify at-risk outlets early using 0–100 Predictive Churn scores with clear explainable risk drivers.',
          'Trigger 1-click retention playbooks: priority visit, win-back promo, or technician rescue.',
          'Ingest live IoT temperature, power, and door-open telemetry—automatically opening critical SLA tickets on cold-chain breaches.'
        ],
        ar: [
          'اكتشف العملاء المعرضين للفقدان مبكراً عبر تقييم ذكي مع أسباب واضحة.',
          'فعّل خطط الاستبقاء بنقرة واحدة: زيارة أولوية أو عرض استعادة أو صيانة عاجلة.',
          'راقب درجات حرارة الثلاجات وانقطاع الكهرباء لحظياً مع فتح تذاكر صيانة تلقائية عند أي خلل.'
        ]
      },
      script: {
        en: 'Stay ahead of revenue loss with Predictive Churn AI and Live IoT Telemetry. The platform scores every outlet from zero to one hundred with clear risk drivers so managers can launch one-click retention playbooks. Meanwhile, smart IoT sensors monitor chiller temperature and power in real time, automatically triggering critical maintenance tickets before product spoils.',
        ar: 'استبق فقدان الإيرادات بالذكاء التنبؤي وإنترنت الأشياء؛ حيث يقيّم النظام مخاطر فقدان العملاء لتفعيل خطط الاستبقاء فوراً، بينما تراقب حساسات الثلاجات الحرارة والطاقة لحظياً وتفتح بلاغات صيانة عاجلة تلقائياً.'
      }
    },
    {
      module: 'Global Scale & Enterprise',
      title: {
        en: 'Multi-Country / Arabic RTL, Report Designer & Enterprise SaaS / SSO',
        ar: 'تعدد الدول والعملات ومصمم التقارير والمؤسسات متعددة المستأجرين'
      },
      roles: ['System Owner', 'Regional Manager / Admin', 'Branch Supervisor'],
      visual: {
        icon: '🌍',
        tiles: [
          'EGP / SAR / AED / USD FX & Country VAT',
          '100% Bilingual English & Arabic RTL',
          'Self-Service Report Designer & Scheduled Packs',
          'Multi-Tenant SaaS, SAML/OIDC SSO & PostGIS'
        ]
      },
      steps: {
        en: [
          'Switch currencies (EGP, SAR, AED, USD) with live FX conversion, country VAT profiles, and full Arabic RTL.',
          'Build custom executive reports over Gold marts and schedule automated HTML/PDF or CSV executive packs.',
          'Scale globally with Multi-Tenant SaaS isolation, SAML 2.0 / OIDC Enterprise SSO, and PostgreSQL/PostGIS readiness.'
        ],
        ar: [
          'بدّل العملات بين الجنيه والريال والدرهم والدولار مع ضرائب القيمة المضافة واللغة العربية الكاملة.',
          'صمّم تقارير تنفيذية مخصصة وجدول إرسالها تلقائياً بصيغ PDF وCSV.',
          'توسّع عالمياً بدعم تعدد المستأجرين وتسجيل الدخول الموحد SSO وجاهزية PostgreSQL وPostGIS.'
        ]
      },
      script: {
        en: 'Next, the platform is built to scale across countries and enterprises. Switch effortlessly between Egyptian Pounds, Saudi Riyals, UAE Dirhams, and US Dollars with full English and Arabic right-to-left support. Design and schedule your own executive report packs, and manage multi-tenant organizations with SAML and OIDC Enterprise Single Sign-On.',
        ar: 'صُممت المنصة للتوسع الإقليمي والمؤسسي بدعم تعدد العملات واللغة العربية الكاملة، ومصمم التقارير التنفيذية المجدولة، وتعدد المستأجرين وتسجيل الدخول الموحد للمؤسسات.'
      }
    },
    {
      module: 'Identity & Access',
      title: {
        en: 'Admin User & Custom Role Management',
        ar: 'إدارة المستخدمين والأدوار المخصصة (عبر المدير)'
      },
      roles: ['System Owner', 'Regional Manager / Admin'],
      visual: {
        icon: '🛡️',
        tiles: [
          'Admin-Only User Creation & Editing',
          'Assign Any Built-In or Custom Role',
          'Branch & Supervised Team Linkage',
          'Instant Deactivation & Owner Guardrails'
        ]
      },
      steps: {
        en: [
          'Open the Users & Roles console in the bottom-left corner with an Owner or Admin account.',
          'Click "+ Add User" to create a new account, pick any built-in or custom role, assign a branch, and link supervised sales reps.',
          'Reset passwords or deactivate accounts with immediate session revocation and full Bronze audit logging.'
        ],
        ar: [
          'افتح لوحة المستخدمين والأدوار من الزاوية السفلية اليسرى بحساب مالك النظام أو المدير.',
          'اضغط على إضافة مستخدم لاختيار أي دور أساسي أو مخصص وتحديد الفرع والمندوبين التابعين له.',
          'أعد تعيين كلمات المرور أو أوقف الحسابات فوراً مع سجل تدقيق كامل.'
        ]
      },
      script: {
        en: 'User onboarding and role assignment are centrally governed through the Admin Users and Roles console. Administrators can create accounts across all five standard tiers—or any custom role—assign branches and supervised teams, reset passwords, and deactivate accounts with immediate session revocation.',
        ar: 'تتم إدارة المستخدمين وتعيين الأدوار مركزياً عبر لوحة المدير، حيث يمكن إنشاء الحسابات وتعيين أي دور أساسي أو مخصص وتحديد الفروع وإيقاف الحسابات فوراً.'
      }
    },
    {
      module: 'RBAC Governance',
      title: {
        en: 'Configurable Role & Permission Matrix',
        ar: 'مصفوفة الصلاحيات والأدوار القابلة للتخصيص'
      },
      roles: ['System Owner', 'Regional Manager / Admin'],
      visual: {
        icon: '🔐',
        tiles: [
          'Create & Manage Custom Roles (+ New Role)',
          '20 Platform Modules × 6 Granular Actions',
          'View / Create / Edit / Approve / Delete / Export',
          'Owner Lockout Protection & One-Click Reset'
        ]
      },
      steps: {
        en: [
          'Switch to the Permission Matrix tab inside the Users & Roles console.',
          'Click "+ New Role" to create a custom role (such as Finance Controller or Auditor) starting from any template.',
          'Toggle View, Create, Edit, Approve, Delete, and Export checkboxes per module and click Save Matrix to persist live across the platform.'
        ],
        ar: [
          'انتقل إلى تبويب مصفوفة الصلاحيات داخل لوحة المستخدمين والأدوار.',
          'اضغط على دور جديد لإنشاء دور مخصص مثل مراقب مالي أو مدقق مع نسخ صلاحيات مبدئية.',
          'تحكم في صلاحيات العرض والإنشاء والتعديل والموافقة والحذف والتصدير لكل وحدة ثم احفظ التعديلات مباشرة. شكراً لجولتك في منصة باسم للمبيعات!'
        ]
      },
      script: {
        en: 'Finally, the Configurable Role and Permission Matrix gives leadership complete control over access governance. Click New Role to define custom roles tailored to your organization, then toggle View, Create, Edit, Approve, Delete, and Export permissions across all twenty platform modules—with built-in Owner lockout protection and one-click reset. Thank you for touring the Bassem Sales Platform!',
        ar: 'وأخيراً، تمنحك مصفوفة الصلاحيات القابلة للتخصيص تحكماً كاملاً في الحوكمة؛ حيث يمكنك إنشاء أدوار مخصصة جديدة وتحديد صلاحيات العرض والإنشاء والتعديل والموافقة والحذف والتصدير عبر عشرين وحدة في المنصة مع حماية كاملة لحساب المالك. شكراً لجولتك في منصة باسم للمبيعات!'
      }
    }
  ];

  // State
  let currentStep = 0;
  let lang = 'en'; // 'en' | 'ar'
  let gender = 'female'; // 'male' | 'female'
  let rate = 1.0;
  let autoAdvance = true;
  let isSpeaking = false;
  let isOpen = false;
  let isTheater = false;
  let showChapters = false;
  let voices = [];
  let selectedVoiceUri = '';

  const synth = window.speechSynthesis;

  const MALE_HINTS = ['male', 'david', 'mark', 'george', 'daniel', 'alex', 'james', 'guy', 'christopher', 'eric', 'roger', 'ryan', 'andrew', 'brian', 'maged', 'naayf', 'hamed', 'shakir', 'tarik'];
  const FEMALE_HINTS = ['female', 'zira', 'hazel', 'samantha', 'victoria', 'aria', 'jenny', 'sara', 'sonia', 'libby', 'google us english', 'google uk english female', 'laila', 'salma', 'zariyah', 'hoda', 'amira', 'fatima'];

  function loadVoices() {
    if (!synth) return;
    voices = synth.getVoices() || [];
    populateVoiceSelect();
  }

  function pickBestVoice() {
    if (!voices.length) return null;
    if (selectedVoiceUri) {
      const explicit = voices.find(v => v.voiceURI === selectedVoiceUri);
      if (explicit) return explicit;
    }
    const langPrefix = lang === 'ar' ? 'ar' : 'en';
    const langVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith(langPrefix));
    const pool = langVoices.length ? langVoices : voices;
    const hints = gender === 'male' ? MALE_HINTS : FEMALE_HINTS;

    const matched = pool.find(v => {
      const name = (v.name || '').toLowerCase();
      return hints.some(h => name.includes(h));
    });
    if (matched) return matched;

    // Fallback: pick first vs second voice in pool if multiple exist
    if (pool.length > 1) return gender === 'male' ? pool[0] : pool[1];
    return pool[0];
  }

  function stopSpeech() {
    if (synth) {
      try { synth.cancel(); } catch (_) {}
    }
    isSpeaking = false;
    updateSpeakingUi();
  }

  function speakCurrent() {
    if (!synth) return;
    stopSpeech();
    const step = STEPS[currentStep];
    const text = step.script[lang] || step.script.en;
    const utter = new SpeechSynthesisUtterance(text);
    const chosen = pickBestVoice();
    if (chosen) {
      utter.voice = chosen;
      utter.lang = chosen.lang;
    } else {
      utter.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    }
    utter.rate = rate;
    // Subtle natural pitch distinction if OS only has 1 voice for the language
    utter.pitch = gender === 'male' ? 0.9 : 1.08;

    utter.onstart = () => {
      isSpeaking = true;
      updateSpeakingUi();
    };
    utter.onend = () => {
      isSpeaking = false;
      updateSpeakingUi();
      if (autoAdvance && isOpen && currentStep < STEPS.length - 1) {
        setTimeout(() => {
          if (isOpen && !isSpeaking) {
            goToStep(currentStep + 1, true);
          }
        }, 700);
      }
    };
    utter.onerror = () => {
      isSpeaking = false;
      updateSpeakingUi();
    };

    try {
      synth.speak(utter);
    } catch (_) {
      isSpeaking = false;
      updateSpeakingUi();
    }
  }

  // DOM Construction
  const launcher = document.createElement('button');
  launcher.id = 'bsp-demo-launcher';
  launcher.type = 'button';
  launcher.innerHTML = `<span class="bsp-pulse"></span><span>🎙️ Guided Voice Demo</span>`;

  const panel = document.createElement('aside');
  panel.id = 'bsp-demo-panel';
  panel.setAttribute('aria-label', 'Bassem Sales Platform Guided Voice Demo');
  panel.innerHTML = `
    <div class="bsp-demo-header">
      <div class="bsp-demo-brand">
        <div class="bsp-demo-brand-icon">🎙️</div>
        <div>
          <div class="bsp-demo-brand-title" id="bsp-brand-title">Bassem Sales Platform — Voice Demo</div>
          <div class="bsp-demo-brand-sub" id="bsp-brand-sub">24 Interactive Feature & Screen Walkthroughs</div>
        </div>
      </div>
      <div class="bsp-demo-header-actions">
        <button type="button" class="bsp-icon-btn" id="bsp-btn-chapters" title="Toggle Chapters">☰ Steps</button>
        <button type="button" class="bsp-icon-btn" id="bsp-btn-theater" title="Expand Theater Mode">⛶</button>
        <button type="button" class="bsp-icon-btn" id="bsp-btn-close" title="Minimize">✕</button>
      </div>
    </div>

    <div class="bsp-voice-bar">
      <div class="bsp-seg" role="group" aria-label="Voice Gender">
        <button type="button" id="bsp-gender-female" class="active">👩 Female</button>
        <button type="button" id="bsp-gender-male">👨 Male</button>
      </div>
      <div class="bsp-seg" role="group" aria-label="Language">
        <button type="button" id="bsp-lang-en" class="active">EN</button>
        <button type="button" id="bsp-lang-ar">عربي</button>
      </div>
      <select class="bsp-select" id="bsp-speed-select" title="Narration Speed">
        <option value="0.85">0.85x Slow</option>
        <option value="1" selected>1.0x Normal</option>
        <option value="1.15">1.15x Fast</option>
      </select>
      <select class="bsp-select" id="bsp-voice-select" title="System Voice">
        <option value="">Auto Voice</option>
      </select>
    </div>

    <div class="bsp-quick-bar">
      <div class="bsp-quick-top">
        <select class="bsp-quick-select" id="bsp-chapter-select" aria-label="Quick Select Chapter"></select>
      </div>
      <div class="bsp-quick-pills" id="bsp-quick-pills"></div>
    </div>

    <div class="bsp-demo-body">
      <div class="bsp-chapter-list" id="bsp-chapter-list"></div>
      <div class="bsp-stage">
        <div class="bsp-progress-track"><div class="bsp-progress-fill" id="bsp-progress-fill"></div></div>
        <div class="bsp-step-meta">
          <span class="bsp-step-pill" id="bsp-step-pill"></span>
          <span style="font-size:12px;color:#94a3b8;font-weight:600" id="bsp-step-counter"></span>
        </div>
        <h2 class="bsp-step-title" id="bsp-step-title"></h2>
        <div class="bsp-roles" id="bsp-roles"></div>
        <div class="bsp-preview-box" id="bsp-preview-box"></div>
        <div class="bsp-caption-box">
          <div class="bsp-caption-head">
            <span id="bsp-narrator-label">👩 Female Narrator</span>
            <span class="bsp-eq" id="bsp-eq"><span></span><span></span><span></span><span></span></span>
          </div>
          <p class="bsp-caption-text" id="bsp-caption-text"></p>
        </div>
        <ol class="bsp-steps-list" id="bsp-steps-list"></ol>
      </div>
    </div>

    <div class="bsp-demo-footer">
      <div class="bsp-nav-group">
        <button type="button" class="bsp-btn" id="bsp-btn-prev">◀ Prev</button>
        <button type="button" class="bsp-btn bsp-btn-primary" id="bsp-btn-play">▶ Play Voice</button>
        <button type="button" class="bsp-btn" id="bsp-btn-replay" title="Replay Step">🔁</button>
        <button type="button" class="bsp-btn" id="bsp-btn-next">Next ▶</button>
      </div>
      <label class="bsp-auto-label">
        <input type="checkbox" id="bsp-auto-advance" checked />
        <span id="bsp-auto-text">Auto-Advance</span>
      </label>
    </div>
  `;

  document.body.appendChild(launcher);
  document.body.appendChild(panel);

  const $ = id => document.getElementById(id);

  function populateVoiceSelect() {
    const sel = $('bsp-voice-select');
    if (!sel) return;
    const langPrefix = lang === 'ar' ? 'ar' : 'en';
    const filtered = voices.filter(v => (v.lang || '').toLowerCase().startsWith(langPrefix));
    const list = filtered.length ? filtered : voices;
    sel.innerHTML = `<option value="">${lang === 'ar' ? 'صوت تلقائي' : 'Auto Voice'}</option>` +
      list.map(v => `<option value="${v.voiceURI.replace(/"/g, '&quot;')}">${v.name} (${v.lang})</option>`).join('');
    if (selectedVoiceUri && list.some(v => v.voiceURI === selectedVoiceUri)) {
      sel.value = selectedVoiceUri;
    } else {
      selectedVoiceUri = '';
      sel.value = '';
    }
  }

  function updateSpeakingUi() {
    const eq = $('bsp-eq');
    const playBtn = $('bsp-btn-play');
    if (eq) eq.classList.toggle('speaking', isSpeaking);
    if (playBtn) {
      playBtn.textContent = isSpeaking
        ? (lang === 'ar' ? '⏹ إيقاف الصوت' : '⏹ Stop Voice')
        : (lang === 'ar' ? '▶ تشغيل الصوت' : '▶ Play Voice');
    }
    const narratorLabel = $('bsp-narrator-label');
    if (narratorLabel) {
      if (lang === 'ar') {
        narratorLabel.textContent = gender === 'male' ? '👨 صوت رجالي (المعلق)' : '👩 صوت نسائي (المعلقة)';
      } else {
        narratorLabel.textContent = gender === 'male' ? '👨 Male Narrator' : '👩 Female Narrator';
      }
    }
  }

  function renderChapters() {
    const list = $('bsp-chapter-list');
    if (list) {
      list.innerHTML = STEPS.map((s, idx) => `
        <button type="button" class="bsp-chapter-item ${idx === currentStep ? 'active' : ''}" data-idx="${idx}">
          <span class="bsp-chapter-num">${idx + 1}</span>
          <span>${s.title[lang] || s.title.en}</span>
        </button>
      `).join('');
      list.querySelectorAll('.bsp-chapter-item').forEach(btn => {
        btn.addEventListener('click', () => {
          goToStep(Number(btn.dataset.idx), true);
        });
      });
    }

    const sel = $('bsp-chapter-select');
    if (sel) {
      sel.innerHTML = STEPS.map((s, idx) =>
        `<option value="${idx}" ${idx === currentStep ? 'selected' : ''}>${idx + 1}. ${s.title[lang] || s.title.en}</option>`
      ).join('');
      sel.value = String(currentStep);
    }

    const pills = $('bsp-quick-pills');
    if (pills) {
      pills.innerHTML = STEPS.map((s, idx) => {
        const raw = s.title[lang] || s.title.en;
        const shortLabel = raw.length > 22 ? raw.slice(0, 21) + '…' : raw;
        return `<button type="button" class="bsp-quick-pill ${idx === currentStep ? 'active' : ''}" data-idx="${idx}" title="${raw.replace(/"/g, '&quot;')}">${idx + 1}. ${shortLabel}</button>`;
      }).join('');
      pills.querySelectorAll('.bsp-quick-pill').forEach(btn => {
        btn.addEventListener('click', () => {
          goToStep(Number(btn.dataset.idx), true);
        });
      });
      const activePill = pills.querySelector('.bsp-quick-pill.active');
      if (activePill && activePill.scrollIntoView) {
        activePill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
  }

  function renderStep() {
    const step = STEPS[currentStep];
    panel.classList.toggle('rtl', lang === 'ar');

    $('bsp-progress-fill').style.width = `${Math.round(((currentStep + 1) / STEPS.length) * 100)}%`;
    $('bsp-step-pill').textContent = step.module;
    $('bsp-step-counter').textContent = lang === 'ar'
      ? `الخطوة ${currentStep + 1} من ${STEPS.length}`
      : `Step ${currentStep + 1} of ${STEPS.length}`;
    $('bsp-step-title').textContent = step.title[lang] || step.title.en;

    $('bsp-roles').innerHTML =
      `<span class="bsp-role-label">${lang === 'ar' ? 'المستخدمون:' : 'Who Uses This:'}</span>` +
      step.roles.map(r => `<span class="bsp-role-chip">${r}</span>`).join('');

    const preview = $('bsp-preview-box');
    if (step.image) {
      preview.innerHTML = `<img src="${step.image}" alt="${step.title.en}" />`;
    } else if (step.visual) {
      preview.innerHTML = `
        <div class="bsp-feature-card-visual">
          <div class="bsp-visual-badge">${step.visual.icon}</div>
          <div class="bsp-visual-grid">
            ${step.visual.tiles.map(t => `<div class="bsp-visual-tile">✦ ${t}</div>`).join('')}
          </div>
        </div>
      `;
    }

    $('bsp-caption-text').textContent = step.script[lang] || step.script.en;
    const bullets = step.steps[lang] || step.steps.en;
    $('bsp-steps-list').innerHTML = bullets.map(b => `<li>${b}</li>`).join('');

    $('bsp-btn-prev').disabled = currentStep === 0;
    $('bsp-btn-next').disabled = currentStep === STEPS.length - 1;
    $('bsp-btn-prev').textContent = lang === 'ar' ? 'السابق' : '◀ Prev';
    $('bsp-btn-next').textContent = lang === 'ar' ? 'التالي' : 'Next ▶';
    $('bsp-auto-text').textContent = lang === 'ar' ? 'انتقال تلقائي' : 'Auto-Advance';
    $('bsp-brand-title').textContent = lang === 'ar'
      ? 'منصة باسم للمبيعات — الجولة الصوتية'
      : 'Bassem Sales Platform — Voice Demo';
    $('bsp-brand-sub').textContent = lang === 'ar'
      ? '24 خطوة تفاعلية لشرح كل شاشة وميزة'
      : '24 Interactive Feature & Screen Walkthroughs';

    renderChapters();
    updateSpeakingUi();
  }

  function goToStep(idx, autoSpeak) {
    currentStep = Math.max(0, Math.min(STEPS.length - 1, idx));
    stopSpeech();
    renderStep();
    if (autoSpeak) speakCurrent();
  }

  function openDemo(startSpeaking) {
    isOpen = true;
    panel.classList.add('open');
    launcher.style.display = 'none';
    renderStep();
    if (startSpeaking) speakCurrent();
  }

  function closeDemo() {
    isOpen = false;
    stopSpeech();
    panel.classList.remove('open');
    launcher.style.display = 'inline-flex';
  }

  // Wire events
  launcher.addEventListener('click', () => openDemo(true));
  $('bsp-btn-close').addEventListener('click', closeDemo);
  $('bsp-btn-theater').addEventListener('click', () => {
    isTheater = !isTheater;
    panel.classList.toggle('theater', isTheater);
    $('bsp-btn-theater').textContent = isTheater ? '🗗' : '⛶';
  });
  $('bsp-btn-chapters').addEventListener('click', () => {
    showChapters = !showChapters;
    panel.classList.toggle('show-chapters', showChapters);
  });

  $('bsp-gender-female').addEventListener('click', () => {
    gender = 'female';
    selectedVoiceUri = '';
    $('bsp-gender-female').classList.add('active');
    $('bsp-gender-male').classList.remove('active');
    populateVoiceSelect();
    updateSpeakingUi();
    if (isSpeaking) speakCurrent();
  });
  $('bsp-gender-male').addEventListener('click', () => {
    gender = 'male';
    selectedVoiceUri = '';
    $('bsp-gender-male').classList.add('active');
    $('bsp-gender-female').classList.remove('active');
    populateVoiceSelect();
    updateSpeakingUi();
    if (isSpeaking) speakCurrent();
  });

  $('bsp-lang-en').addEventListener('click', () => {
    lang = 'en';
    selectedVoiceUri = '';
    $('bsp-lang-en').classList.add('active');
    $('bsp-lang-ar').classList.remove('active');
    populateVoiceSelect();
    const wasSpeaking = isSpeaking;
    stopSpeech();
    renderStep();
    if (wasSpeaking) speakCurrent();
  });
  $('bsp-lang-ar').addEventListener('click', () => {
    lang = 'ar';
    selectedVoiceUri = '';
    $('bsp-lang-ar').classList.add('active');
    $('bsp-lang-en').classList.remove('active');
    populateVoiceSelect();
    const wasSpeaking = isSpeaking;
    stopSpeech();
    renderStep();
    if (wasSpeaking) speakCurrent();
  });

  $('bsp-speed-select').addEventListener('change', e => {
    rate = parseFloat(e.target.value) || 1.0;
    if (isSpeaking) speakCurrent();
  });
  $('bsp-voice-select').addEventListener('change', e => {
    selectedVoiceUri = e.target.value || '';
    if (isSpeaking) speakCurrent();
  });
  $('bsp-auto-advance').addEventListener('change', e => {
    autoAdvance = Boolean(e.target.checked);
  });
  $('bsp-chapter-select').addEventListener('change', e => {
    goToStep(Number(e.target.value), true);
  });

  $('bsp-btn-prev').addEventListener('click', () => goToStep(currentStep - 1, true));
  $('bsp-btn-next').addEventListener('click', () => goToStep(currentStep + 1, true));
  $('bsp-btn-replay').addEventListener('click', () => speakCurrent());
  $('bsp-btn-play').addEventListener('click', () => {
    if (isSpeaking) stopSpeech();
    else speakCurrent();
  });

  // Keyboard shortcuts when open
  window.addEventListener('keydown', e => {
    if (!isOpen) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.key === 'Escape') closeDemo();
    else if (e.key === 'ArrowRight' && currentStep < STEPS.length - 1) goToStep(currentStep + 1, true);
    else if (e.key === 'ArrowLeft' && currentStep > 0) goToStep(currentStep - 1, true);
  });

  // Load voices (browsers populate asynchronously)
  loadVoices();
  if (synth && typeof synth.onvoiceschanged !== 'undefined') {
    synth.onvoiceschanged = loadVoices;
  }

  // Auto-open in Theater mode if ?demo=1 is in URL
  if (new URLSearchParams(window.location.search).get('demo') === '1') {
    isTheater = true;
    panel.classList.add('theater');
    $('bsp-btn-theater').textContent = '🗗';
    openDemo(false);
  }
})();
