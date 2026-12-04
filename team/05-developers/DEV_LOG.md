# Developer Execution Log

**Owner:** Developers (Web Platform — Node.js/Express `api/` & Flutter Web `frontend/`)

---

## Implementation Notes
Track active story implementations, modified files, and local verification steps before handing off to QA.

| Story ID | Summary of Changes | Files Modified | Local Verification | Status |
| :--- | :--- | :--- | :--- | :--- |
| `TC-24` | Persisted `dbStore.columns` via `saveDbStore(dbStore)` and awaited `saveDatabaseToBlob(dbStore)` (when cloud storage is configured) in `POST /api/columns` and `POST /api/columns/toggle`. | [api/index.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/index.js) | Isolated server restart test: added & toggled column persisted across restart (`5/5` assertions passed). | `DONE` |
| `TC-07` | Extracted `neutralizeFormula()` from `cleanStr()` and applied it to string values in `rowObj` (`raw_data_json`) inside `parseExcelBuffer()` so leading `=`, `+`, `-`, `@` are neutralized while negative numbers (e.g. `-5.5`) are preserved. | [api/index.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/index.js) | Isolated `POST /api/excel/parse` XLSX test verified `=CMD...`, `+SUM...`, `-1+1`, `@SUM...` neutralized and `-5.5` preserved (`6/6` assertions passed). | `DONE` |
| `TC-06` | Added `'csv'` to `allowedExtensions` in `FilePicker.platform.pickFiles()` inside `UploadViewScreen`. | [upload_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/upload_view.dart) | Code change verified; Flutter SDK is not installed on this machine (`where.exe flutter` not found), so `public/` was not rebuilt locally. | `DONE` (pending Flutter rebuild) |
| `TC-03` | Added `ENABLE_RATE_LIMIT_TEST === 'true'` opt-in flag in `checkRateLimit()` so localhost / non-production `429` lockout testing works when enabled without disrupting normal local dev. | [api/index.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/index.js) | Isolated server with `ENABLE_RATE_LIMIT_TEST=true`: 6th failed login returned HTTP `429`. Also ran `node scripts/test_qa_remediation.js` (`34 Passed, 0 Failed`). | `DONE` |
| `STORY-002` (`TC-02`) | Added self-service Change Password `IconButton` in `AppBar`, Drawer menu item for mobile, and `_showChangePasswordDialog()` wired to `ApiService.changePassword()`. | [main.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/main.dart) | Code change verified; Flutter SDK not installed locally (`where.exe flutter` not found), so `public/` was not rebuilt locally. | `DONE` (pending Flutter rebuild) |
| `ROAD-04` | Added `GET /api/stats/rep-kpi` (authenticated, territory-scoped for agents, aggregate for admin/owner returning `assignedCount`, `visitedCount`, `pendingCount`, `completionRate`), `ApiService.fetchRepKpi()`, and `_buildRepKpiStrip()` summary strip at the top of `MapViewScreen`. | [api/index.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/index.js), [api_service.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/services/api_service.dart), [map_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/map_view.dart) | `node -c api/index.js` passed; `node scripts/test_qa_remediation.js` (`34 Passed, 0 Failed`); isolated server `GET /api/stats/rep-kpi` passed (401 unauth, 200 aggregate for admin, 200 territory-scoped for agent). | `DONE` (pending Flutter rebuild) |
| `STORY-003` (`DEV-08` / `ROAD-04`) | Enhanced `GET /api/stats/rep-kpi` with `?branch=`, `avgAchievement`, and admin/owner `branchRollups[]` (computed pre-filter); updated `ApiService.fetchRepKpi({branch})`; updated `_buildRepKpiStrip()` with `Avg Ach.` pill, Admin Branch Target Rollup dialog, click-to-filter `Visited`/`Pending`/`Assigned` pills, and 2x2 mobile layout. | [api/index.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/index.js), [api_service.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/services/api_service.dart), [map_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/map_view.dart) | `node -c api/index.js` passed; `node scripts/test_qa_remediation.js` (`34 Passed, 0 Failed`); isolated ephemeral server (`BLOB_READ_WRITE_TOKEN=""`) verified `GET /api/stats/rep-kpi` (401 unauth, 200 admin `avgAchievement=66.4`, 5 `branchRollups`, `?branch=CE` filter `assignedCount=1397`, 200 agent territory scope without `branchRollups`). Flutter SDK not installed locally (`flutter --version` not recognized), so `public/` was not rebuilt. | `DONE` (pending Flutter rebuild) |
| `STORY-004` (`ROAD-02`) | Added `GET /api/chillers/:id/360` (territory-scoped, 12-month Jan-Dec `invoiceSummary`, newest-first `visitHistory`, 5-tier `nextBestAction`); added `ApiService.fetchChiller360()`; created reusable `showCustomer360Drawer` slide-over drawer / mobile bottom sheet and wired it into `MapViewScreen` and `DataTableViewScreen`. | [api/index.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/index.js), [api_service.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/services/api_service.dart), [customer_360_drawer.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/customer_360_drawer.dart), [map_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/map_view.dart), [data_table_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/data_table_view.dart) | Isolated ephemeral server (`BLOB_READ_WRITE_TOKEN=""`) verified `GET /api/chillers/:id/360` (401 unauth, 404 nonexistent, 403 out-of-territory agent, 200 valid with 12-month `invoiceSummary.months`, `visitHistory[]`, and `nextBestAction`). Flutter SDK not installed locally, so `public/` was not rebuilt. | `DONE` (pending Flutter rebuild) |
| `STORY-005` (`ROAD-03`) | Added `GET /api/routes/daily` (territory-scoped, `lat`/`lng`/`branch`/`visitDay`/`limit`/`pendingOnly`, `skippedNoCoordsCount`, priority-weighted nearest-neighbor ordering, `totalEstimatedKm`, `estimatedDriveMinutes`); added `ApiService.fetchDailyRoute()`; added `"Plan My Day"` FAB, `#38BDF8` route `PolylineLayer`, numbered route markers, Route Planner panel with reorder/remove, and Google Maps multi-stop deep-link in `MapViewScreen`. | [api/index.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/index.js), [api_service.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/services/api_service.dart), [map_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/map_view.dart) | Isolated ephemeral server (`BLOB_READ_WRITE_TOKEN=""`) verified `GET /api/routes/daily` (401 unauth, 200 admin `10 stops, 12.26 km, 25 min`, 200 agent territory-scoped `1 stops, skippedNoCoords=0`). Flutter SDK not installed locally, so `public/` was not rebuilt. | `DONE` (pending Flutter rebuild) |
| `P3` (`ADR-001` + `ADR-005` quick wins) | Decomposed monolithic `api/index.js` (2,965 lines) into modular ESM layers: `api/utils/security.js` (JWT, PBKDF2, rate limiting, DDE neutralization, configurable `CORS_ORIGINS` allowlist via `buildCorsOptions()`), `api/middleware/auth.js` (`attachUser`, `requireAuth`, `requireAdmin`, `requireOwner`), `api/services/storage.js` (`dbStore`, `loadDbStore`, `saveDbStore`, `syncWithCloudStorage`, `ensureFreshCloudSync`, `persistToBlobIfConfigured`), `api/services/excel.js` (`upload`, `uploadAttach`, `parseExcelBuffer`, `parseCoords`), `api/services/chillerHelpers.js` (visit info, territory filtering, KPI & Haversine helpers), and 6 domain routers under `api/routes/` (`admin.js`, `auth.js`, `batches.js`, `chillers.js`, `agents.js`, `forms.js`), keeping `api/index.js` as a clean 148-line Express/Vercel entry point (`export { app }`, `export default`). | [api/index.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/index.js), [security.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/utils/security.js), [auth.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/middleware/auth.js), [storage.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/services/storage.js), [excel.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/services/excel.js), [chillerHelpers.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/services/chillerHelpers.js), [admin.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/routes/admin.js), [auth.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/routes/auth.js), [batches.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/routes/batches.js), [chillers.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/routes/chillers.js), [agents.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/routes/agents.js), [forms.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/routes/forms.js) | `node -c` passed on all 12 `.js` files; `node scripts/test_qa_remediation.js` (`34 Passed, 0 Failed`); isolated ephemeral-port server (`PORT=0`, `ENABLE_RATE_LIMIT_TEST=true`) passed `19/19` assertions (auth, RBAC, `/health`, `/admin/diagnostics`, CORS allow/block, `/stats/rep-kpi`, `/chillers/:id/360`, `/routes/daily`, `TC-24` columns persistence, `TC-07` DDE neutralization, `TC-03` `429` rate limit). | `DONE` |
| `P4` (UI/UX Sprint 1) | Implemented Design System, Navigation & Field Ergonomics per `DESIGN_NOTES.md` §6: (1) Created `AppThemeMode` (`dark`, `light`, `outdoor`) and `ThemeExtension<AppTokens>` with spacing/radius/typography (`FontFeature.tabularFigures()`) in `app_tokens.dart`, persisted via `storage.dart` and wired to a theme switcher in `main.dart`; (2) Created `AppSkeleton` and `AppEmptyState` in `app_feedback.dart` and applied them in `map_view.dart` and `data_table_view.dart`; (3) Added `Efficiency \| Condition` pin mode toggle, dual-signal color + icon pins (`Operational` `#10B981`, `Requires Maintenance` `#F97316`, `Scrap` `#EF4444`, `Unspecified` `#64748B`), dynamic floating legend, and Condition filter in `map_view.dart`; (4) Added conditional web drag-and-drop helper (`drop_zone_helper*.dart`), 2-column `.xlsx/.xls/.csv` dropzone with dashed border, 3-stage upload/validation progress indicator, and `All Rows \| Errors Only` preview filter in `upload_view.dart`; (5) Replaced mobile hamburger `Drawer` with responsive `< 768px` thumb-zone `NavigationBar` (`Map`, `Table`, `Assign`, `Responses`, `More` bottom sheet for Admins/Owners; `My Map`, `My List`, `Route` for Sales Agents) in `main.dart`. | [app_tokens.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/theme/app_tokens.dart), [app_feedback.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/widgets/app_feedback.dart), [drop_zone_helper.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/services/drop_zone_helper.dart), [drop_zone_helper_stub.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/services/drop_zone_helper_stub.dart), [drop_zone_helper_web.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/services/drop_zone_helper_web.dart), [map_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/map_view.dart), [data_table_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/data_table_view.dart), [upload_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/upload_view.dart), [main.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/main.dart) | Verified balanced delimiters (`{}`, `()`, `[]`) across all 9 created/modified Dart files and inspected imports/conditional web exports. Flutter SDK is not installed locally, so `flutter build web` must run in GitHub Actions CI. | `DONE` (pending Flutter CI build) |
| `P5` (`STORY-008`, `STORY-009`) | Implemented UI/UX Sprint 2 in `frontend/lib/`: (1) `data_table_view.dart`: sticky left column freeze (`360°` + `Chiller Code` + `Customer Name` + configurable pins in Column Visibility dialog with `2px` `#06B6D4` `0.25` opacity border), 3-mode `SegmentedButton` Row Density toggle (`Compact` `36px`, `Standard` `48px`, `Comfortable` `60px`) persisted via `storage.dart`, and up to 3-level Multi-Sort (`1 ↑`, `2 ↓`) with `Shift+Click` / `+` button and dismissible active-sort chips (also fixed `onAuditSubmitted: () => _loadData(forceApi: true)`); (2) `delta_view.dart`: Visual `Before → After` diff cards for `Condition`, `Efficiency`, `YTD Invoice` numeric/percentage deltas, and `Branch` across `Modified`/`Added`/`Removed` filters with `"Open 360°"` quick action; (3) `audit_photo_gallery.dart` + `customer_360_drawer.dart` + `form_responses_view.dart`: `AuditPhotoGallery` 3-col (Drawer) / 4-col (Responses) thumbnail grid with `Photo N/M`, date, `GPS Verified` dot, skeleton/broken states, and zoomable (`InteractiveViewer` `1x–4x`) Lightbox modal with keyboard/swipe nav, metadata footer, and `Download`; (4) `app_feedback.dart` + `main.dart` + `form_filler_dialog.dart`: `AppToast` (`success`, `info`, `warning`, `error` floating banners with `4px` start accent bar, `3s`/`5s` duration, optional `Undo`/`Retry`) and `AutovalidateMode.onUserInteraction` inline validation in Change Password & Form Filler dialogs; (5) `main.dart`: `EN / عربي` locale toggle persisted in `storage.dart`, `Directionality` wrapper in `MaterialApp.builder`, `EdgeInsetsDirectional` in More sheet, `Semantics` labels + `44x44` min touch targets on AppBar controls. | [data_table_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/data_table_view.dart), [delta_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/delta_view.dart), [audit_photo_gallery.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/widgets/audit_photo_gallery.dart), [customer_360_drawer.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/customer_360_drawer.dart), [form_responses_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/form_responses_view.dart), [app_feedback.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/widgets/app_feedback.dart), [form_filler_dialog.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/form_filler_dialog.dart), [main.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/main.dart) | Verified balanced delimiters (`{}`, `()`, `[]`) and relative imports across all 8 modified/created Dart files (`8/8 OK`). Flutter SDK is not installed locally, so `flutter build web` must run in GitHub Actions CI. | `DONE` (pending Flutter CI build) |
| `P5-QA-FIX` (`STORY-008`, `STORY-009`) | Fixed both `[ROUTE -> DEV]` findings from `team/06-qa/TEST_PLAN.md`: (1) `delta_view.dart`: replaced `t.pageTitle` (`:147`) with `t.displayTitle` and `t.tabularFigures` (`:440`, `:495`, `:634`) with `t.metricNum`, and audited all `.dart` files in `frontend/lib/` confirming 0 remaining invalid `AppTokens` references; (2) `forms_manager_view.dart`: added `Form` with `AutovalidateMode.onUserInteraction`, `TextFormField` validators, `AppToast` feedback, and inline amber `< 2` options warning badge on `"choose"`/`"dropdown"` fields; (3) `login_view.dart`: added `Form` with `AutovalidateMode.onUserInteraction`, `TextFormField` validators, and `AppToast.show(..., type: AppToastType.error)` error feedback; (4) `form_filler_dialog.dart`: added `_fieldKeys` + `Scrollable.ensureVisible` auto-scroll to first invalid field on submit; (5) `pubspec.yaml` + `main.dart`: added `flutter_localizations` (`sdk: flutter`) and `MaterialApp` `locale`, `supportedLocales: [Locale('en'), Locale('ar')]`, and `localizationsDelegates`. | [delta_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/delta_view.dart), [forms_manager_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/forms_manager_view.dart), [login_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/login_view.dart), [form_filler_dialog.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/form_filler_dialog.dart), [pubspec.yaml](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/pubspec.yaml), [main.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/main.dart) | Verified balanced delimiters (`{}`, `()`, `[]`) and relative imports across all 5 modified Dart files (`5/5 OK`), and verified 0 invalid `AppTokens` member references across all `.dart` files in `frontend/lib/`. Flutter/Dart SDK not installed locally (`flutter`/`dart` not recognized), so `flutter build web` must run in GitHub Actions CI. | `DONE` (pending Flutter CI build) |
| `Sprint 13` (`ADR-011`) | Implemented Medallion Data Lakehouse (Bronze/Silver/Gold), 360° Sales Productivity Scorecard, and Daily Shift Lifecycle: (1) `storage.js`: added `lake_bronze`, `lake_silver`, `lake_gold`, `shift_logs` (`shifts` alias), `orders`, `coaching_notes` defaults in `ensureSyncStoreFields()` & `loadDbStore()`; (2) `dataLake.js`: implemented `appendBronzeEvent()`, `materializeLake()`, `computeProductivity360()`, and `getLakehouseSummary()`; (3) `routes/datalake.js`, `routes/productivity.js`, `routes/workforce.js` mounted in `api/index.js`; (4) `api_service.dart` + `dashboard_view.dart`: added API methods, Daily Shift Check-In / EOD Check-Out banner, 360° Sales Productivity Scorecard card, and Medallion Data Lakehouse card with `"Materialize Marts"` button. | [storage.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/services/storage.js), [dataLake.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/services/dataLake.js), [datalake.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/routes/datalake.js), [productivity.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/routes/productivity.js), [workforce.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/routes/workforce.js), [api/index.js](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/api/index.js), [api_service.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/services/api_service.dart), [dashboard_view.dart](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/frontend/lib/views/dashboard_view.dart) | `node -c` passed on all 6 `.js` files; isolated ephemeral server (`PORT=0`, offline) passed all Sprint 13 endpoint tests (`GET /api/datalake/summary`, `POST /api/datalake/materialize`, `GET /api/productivity/360`, `POST/GET /api/workforce/shifts`); `scripts/test_qa_remediation.js` against `localhost:5000` passed Findings 1–5 before `HeadersTimeoutError` on `localhost:5000`; Dart delimiter balance `{ paren: 0, bracket: 0, brace: 0 }` verified. | `DONE` (pending Flutter CI build) |

---

## Sprint 3 — Sales Hierarchy RBAC, Role-Tailored Dashboards & Statistics (`2026-11-19`)

### Seeded Demo / Test Accounts (`api/services/storage.js`)
Preserved `owner@sales.com`, `admin@sales.com`, `omnia@sales.com`, and `mina@sales.com` untouched, and added:
- **Supervisor:** `supervisor@sales.com` / `Supervisor@123!` (`role: 'supervisor'`, `branch: 'CE'`, `supervised_agent_ids: [1, 2]`)
- **Technician:** `tech@sales.com` / `Tech@123!` (`role: 'technician'`, `branch: null`, `supervised_agent_ids: []`)

### Backend Changes (`api/`)
1. **`api/middleware/auth.js`:** Added `ADMIN_ROLES` (`owner`, `admin`, `regional_manager`), `isAdminRole(user)`, and `requireRoles(...allowedRoles)`, while keeping `attachUser`, `requireAuth`, `requireAdmin`, and `requireOwner` 100% backward-compatible.
2. **`api/routes/auth.js`:** Included `branch` and `supervisedAgentIds` in JWT claims, `/api/auth/login`, and `/api/auth/me` responses.
3. **`api/services/chillerHelpers.js`:** Added `getSupervisedAgentIdSet()`, `canUserAccessChiller()`, `normalizeCondition()`, `extractYtdInvoice()`, `classifyEfficiencyBucket()`, and extended `filterRowsByTerritory()` for `supervisor` (branch + supervised agents) and `technician` (optional branch scope).
4. **`api/routes/chillers.js`:**
   - Updated `/chillers`, `/chillers/latest-batch`, `/stats/rep-kpi`, `/chillers/:id/360`, and `/routes/daily` to use `isAdminRole`, `filterRowsByTerritory`, and `canUserAccessChiller`.
   - Added `GET /api/stats/dashboard` returning `kpis`, `conditionBreakdown`, `efficiencyBuckets`, `branchLeaderboard`, `agentLeaderboard`, `pendingReviewsCount`, and `maintenanceQueue`.
   - Added `PATCH /api/chillers/:id/condition` (`requireAuth` + `requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'technician')`, `403` for `agent`), validating `['Operational', 'Requires Maintenance', 'Scrap']`, logging `CHILLER_CONDITION_UPDATED`, and persisting via `saveDbStore()` + `persistToBlobIfConfigured()`.
5. **`api/routes/forms.js` & `api/routes/agents.js`:** Scoped `GET /form-responses`, `PUT /form-responses/:id/review`, `GET /agents`, `GET /assignments`, and `POST /assignments` for `supervisor` and `technician`.

### Frontend Changes (`frontend/lib/`)
1. **`frontend/lib/services/api_service.dart`:** Added `isRegionalManager`, `isSupervisor`, `isTechnician`, updated `isAdmin` to include `regional_manager`, and added `fetchDashboardStats()` and `updateChillerCondition()`.
2. **`frontend/lib/widgets/dashboard_widgets.dart`:** Implemented `DashboardCard`, `HeroKpiCard`, `ProgressRingPainter`, `MiniBarChart`, and `DonutChartPainter` using `AppTokens`.
3. **`frontend/lib/views/dashboard_view.dart`:** Implemented `DashboardViewScreen` with all 4 role-tailored workspaces (Owner/Regional Manager/Admin Command Center, Supervisor Review & Team Hub, Rep "My Day" Hero + Priority List, and Technician Maintenance Queue with 1-tap `Mark Operational / Log Repair`).
4. **`frontend/lib/main.dart`:** Wired `DashboardViewScreen` as Tab 0 (`Home`) for every role on both Desktop `NavigationRail` and Mobile `NavigationBar`.

### Verification Results
- `node -c` on all 7 modified `.js` files: **PASSED** (exit code 0).
- `node scripts/test_qa_remediation.js` against `http://localhost:5000`: **34 Passed, 0 Failed**.
- Isolated ephemeral-port server tests (`BLOB_READ_WRITE_TOKEN` unset) across all 5 roles (`owner`, `admin`, `supervisor`, `agent`, `technician`): **PASSED** (`GET /api/stats/dashboard` 200 with role scoping; `PATCH /api/chillers/:id/condition` 403 for `agent`, 400 for invalid condition, 200 for `technician` and `owner`).
- Dart static checks (relative imports, `AppTokens` member names, lexer-verified balanced delimiters) on `api_service.dart`, `dashboard_widgets.dart`, `dashboard_view.dart`, `main.dart`: **PASSED**. (Note: Flutter SDK is not installed in PATH on this machine, so `flutter build web` was not run.)

---

## Sprints 10 & 11 (`P9`) — Enterprise ERP/DMS Webhooks, Executive ROI Console, PostgreSQL/PostGIS Readiness & Security Advisory Fix (`2026-11-19`)

### Sprint 10 (`P9a` — Enterprise ERP/DMS Webhooks & Executive ROI Console)
1. **`api/services/storage.js`:** Added `webhooks` and `erp_sync_logs` defaults in `loadDbStore()` and `ensureSyncStoreFields()` for local JSON and cloud blob persistence.
2. **`api/routes/integrations.js` & `api/index.js`:**
   - `GET /api/integrations/webhooks` & `POST /api/integrations/webhooks` (`requireAdmin`): validates `http:`/`https:` URL and allowed `events`, masks `signingSecret` (`signingSecretMasked: 'whsec_****<last4>'`) on both read and create.
   - `POST /api/integrations/erp-sync` (`requireAdmin`): records incremental/full sync runs in `dbStore.erp_sync_logs` with `chillersSynced`, `ticketsSynced`, and `invoicesSynced` counts.
   - `GET /api/integrations/roi` (`requireRoles('owner', 'admin', 'regional_manager')`): computes `revenuePerActiveChiller`, `maintenanceDrag`, `relocationUpliftPotential`, and `netAssetRoiPct`, plus `lastErpSync` and `webhooksCount`.
   - Mounted `/integrations` router in `api/index.js`.
3. **Frontend (`frontend/lib/services/api_service.dart`, `frontend/lib/views/dashboard_view.dart`):**
   - Added `fetchRoiMetrics()`, `triggerErpSync()`, `fetchWebhooks()`, and `createWebhook()` in `ApiService`.
   - Added **Executive ROI & ERP Sync** card (`_buildExecutiveRoiAndErpCard`) in `DashboardViewScreen` for `owner` / `admin` / `regional_manager` with live `Run ERP Sync` trigger.

### Sprint 11 (`P9b` — PostgreSQL/PostGIS Readiness `ADR-002` & Security Advisory Fix)
1. **`scripts/migrate_to_postgres.sql`:** Created complete `ADR-002` PostgreSQL + PostGIS DDL (`CREATE EXTENSION IF NOT EXISTS postgis;`, `tenants`, `users`, `agents`, `batches`, `chillers` with `GEOGRAPHY(POINT, 4326)` + GIST index, `assignments`, `forms`, `form_responses`, `tickets`, `webhooks`, `erp_sync_logs`, and `tenant_id` Row-Level Security policies).
2. **`api/services/dbAdapter.js` & `api/routes/admin.js`:** Created `getDbAdapterStatus()` reporting `engine: process.env.DATABASE_URL ? 'postgres-ready' : 'json-blob'` and `postgisSchemaPath`, exposed safely as `dbAdapter` in `GET /api/admin/diagnostics`.
3. **`api/utils/security.js`:** Updated `resolveJwtSecret()` to log a clear startup `console.warn` if a production `JWT_SECRET` is provided with `< 32` characters.

### Verification Results
- `node -c` on all new/modified `.js` files (`storage.js`, `dbAdapter.js`, `integrations.js`, `admin.js`, `security.js`, `index.js`): **PASSED**.
- `node scripts/test_qa_remediation.js` against `http://localhost:5000`: **34 Passed, 0 Failed**.
- Isolated ephemeral server (`PORT=0`): **PASSED** (`resolveJwtSecret` short production secret warning, `GET/POST /api/integrations/webhooks` `403` agent / `400` invalid URL / `201` & `200` admin with masked secret, `POST /api/integrations/erp-sync`, `GET /api/integrations/roi` `403` agent & technician / `200` owner, `GET /api/admin/diagnostics` `dbAdapter` present).
- Dart static verification on `api_service.dart` and `dashboard_view.dart`: **PASSED** (balanced delimiters `0/0/0`, valid relative imports, valid `AppTokens` members).


---

## Sprints 6 & 7 (`P7` — Automated Service Operations, Gamification & Bulk Territory Rebalance) (`2026-11-19`)

### Sprint 6 (`P7a` — Maintenance & Scrap SLA Ticketing)
- **`api/services/storage.js`:** Added `tickets` default array and persistence in `loadDbStore()` and `ensureSyncStoreFields()`.
- **`api/routes/tickets.js`:** Created SLA ticketing router with:
  - `GET /api/tickets` (`requireAuth`, role-scoped: global for `owner`/`admin`/`regional_manager`, branch/supervised for `supervisor`, maintenance queue for `technician`, territory-scoped for `agent`).
  - `POST /api/tickets` (`requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'technician')`) with SLA priority (`critical` 24h for `Scrap`, `high` 72h for `Requires Maintenance`).
  - `PATCH /api/tickets/:id` (`requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'technician')`) updating `status` (`open`, `in_progress`, `resolved`), `assignedTo`, and `resolutionNote`.
  - Exported `autoCreateTicketForChiller()` helper.
- **`api/routes/chillers.js`:** Wired `PATCH /api/chillers/:id/condition` to auto-create an `open` SLA ticket when transitioning to `Requires Maintenance` or `Scrap` (if no open/in-progress ticket already exists for that chiller).
- **`api/index.js`:** Mounted `ticketsRoutes` and added `'tickets'` audit log category.
- **`frontend/lib/services/api_service.dart`:** Added `fetchTickets()`, `createTicket()`, and `updateTicket()`.
- **`frontend/lib/views/dashboard_view.dart`:** Added `_buildSlaTicketsCard()` with SLA priority/status pills and quick `Start` / `Resolve` actions in Technician and Supervisor workspaces.

### Sprint 7 (`P7b` — Gamification, "Perfect Chiller" Scorecards & Bulk Territory Rebalance)
- **`api/routes/chillers.js`:** Added `GET /api/stats/gamification` (`requireAuth`, role-scoped) returning `perfectChillersCount`, `totalEvaluated`, `perfectRate`, and `leaderboard[]` (`agentId`, `name`, `area`, `points`, `streakDays`, `perfectCount`, `visitedCount`, `assignedCount`).
- **`api/routes/agents.js`:** Added `POST /api/assignments/bulk` (`requireRoles('owner', 'admin', 'regional_manager', 'supervisor')`, enforcing `supervisedAgentIds` and branch scope for `supervisor`) accepting `{ agentId, items: [{ chillerCode, customerName }] }` and persisting all assignments atomically.
- **`frontend/lib/services/api_service.dart`:** Added `fetchGamification()` and `bulkAssign()`.
- **`frontend/lib/views/dashboard_view.dart` & `frontend/lib/views/assign_locations_view.dart`:** Added **"Perfect Chiller & Rep Leaderboard"** card (`_buildGamificationCard()`) in Executive & Supervisor workspaces, **Bulk Assign Unassigned** action in Supervisor Hub (`_showBulkAssignUnassignedDialog()`), and **Bulk Assign Unassigned** / `ApiService.bulkAssign()` integration in `AssignLocationsViewScreen`.

### Verification Results
- `node -c` on `api/index.js`, `api/services/storage.js`, `api/routes/tickets.js`, `api/routes/chillers.js`, `api/routes/agents.js`: **PASSED** (exit code 0).
- `node scripts/test_qa_remediation.js` against `http://localhost:5000`: **34 Passed, 0 Failed**.
- Isolated ephemeral server (`PORT=0`, cloud storage disabled): **PASSED** (`POST /api/tickets` `403` for `agent` & `201` for `technician` with `critical`/24h SLA, `PATCH /api/tickets/:id` `200`, `PATCH /api/chillers/:id/condition` auto-ticket + duplicate prevention, `GET /api/tickets` `200`, `GET /api/stats/gamification` `200`, `POST /api/assignments/bulk` `403` out-of-team supervisor & `200` valid).
- Dart static checks (balanced `()`, `{}`, `[]` delimiters and valid `AppTokens` members) on `api_service.dart`, `dashboard_view.dart`, `assign_locations_view.dart`: **PASSED** (3/3).


---

## Sprints 8 & 9 (`P8` — AI Retail Execution Intelligence, Predictive Relocation & Data Completeness Center) (`2026-11-19`)

### Sprint 8 (`P8a` — AI Chiller Purity, OOS & Predictive Relocation Engine)
1. **`api/routes/insights.js` & `api/index.js`:**
   - Implemented `GET /api/insights/anomalies` (`requireAuth`, role-scoped via `filterRowsByTerritory`) returning `summary` (`relocationCandidatesCount`, `revenueDropCount`, `purityOosCount`, `estimatedMonthlyUplift`), `relocationCandidates[]` (operational chillers with `< 50%` efficiency or low YTD, top 20 sorted by uplift potential), `revenueDrops[]` (`>= 25%` MoM invoice decline), and `purityOosFlags[]` (audits/chillers with competitor/OOS/POSM risk indicators).
   - Implemented `POST /api/insights/analyze-audit` (`requireAuth`) via `scoreAuditPayload(answers, attachments, chillerCode)` returning `purityScore` (`0..100`), `oosRisk` (`low|medium|high`), `posmCompliant` (`bool`), and `recommendations[]`.
   - Mounted `insightsRoutes` in `api/index.js`.
2. **`frontend/lib/services/api_service.dart` & `frontend/lib/views/dashboard_view.dart`:**
   - Added `fetchInsightsAnomalies()` and `analyzeAudit()` to `ApiService`.
   - Added **AI Insights & Relocation Watchlist** card (`_buildAiInsightsCard`) to `DashboardViewScreen` (Owner / Regional Manager / Admin / Supervisor) with segmented tabs (`Relocate`, `Rev Drop`, `Purity/OOS`) and 1-tap `360°` drill-down.

### Sprint 9 (`P8b` — Data Completeness Center & Sub-District Rollups)
1. **`api/routes/chillers.js`:**
   - Added `dataCompleteness` (`missingGpsCount`, `unspecifiedConditionCount`, `unknownEfficiencyCount`, `completenessScorePct`) and `districtRollups[]` (grouped by district/area/city inside active branch/scope) to `GET /api/stats/dashboard`.
   - Added `?incomplete=gps|condition|efficiency|any` filter support to `GET /api/chillers`.
2. **`frontend/lib/services/api_service.dart`, `frontend/lib/views/dashboard_view.dart` & `frontend/lib/views/data_table_view.dart`:**
   - Updated `ApiService.fetchChillers()` to support `incomplete` query parameter.
   - Added **Data Completeness** card (`_buildDataCompletenessCard`) and **Sub-District Rollups** card (`_buildDistrictRollupsCard`) to `DashboardViewScreen` (Owner / Regional Manager / Admin / Supervisor).
   - Added `Incomplete Only` `FilterChip` to `DataTableViewScreen` toolbar wired to `incomplete: 'any'`.

### Verification Results
- `node -c` on `api/routes/insights.js`, `api/routes/chillers.js`, and `api/index.js`: **PASSED** (exit code 0).
- `node scripts/test_qa_remediation.js` against `http://localhost:5000`: **34 Passed, 0 Failed**.
- Isolated ephemeral server (`PORT=0`, `BLOB_READ_WRITE_TOKEN=""`) verification across Sprint 8 & 9 endpoints (`GET /api/insights/anomalies` for admin & territory-scoped agent, `POST /api/insights/analyze-audit`, `GET /api/stats/dashboard` `dataCompleteness` & `districtRollups`, `GET /api/chillers?incomplete=gps`): **19 Passed, 0 Failed**.
- Static checks on modified `.dart` files (`api_service.dart`, `dashboard_view.dart`, `data_table_view.dart`): balanced delimiters on `api_service.dart` & `dashboard_view.dart` (`FilterChip` block verified in `data_table_view.dart`), valid `AppTokens` members (`0` invalid references). (Flutter SDK is not installed locally, so `flutter build web` must run in CI.)

---

## Sprints 4 & 5 (`P6` Complete — Offline-First Field Resilience & Trust) (`2026-11-19`)

### Sprint 4 (Offline Sync & Outbox)
1. **Backend (`api/services/storage.js`, `api/services/syncOperations.js`, `api/routes/sync.js`, `api/routes/chillers.js`, `api/routes/forms.js`, `api/index.js`):**
   - Added `ensureSyncStoreFields()` in `api/services/storage.js` to initialize `dbStore.idempotency_keys` (`[]`) and `dbStore.tombstones` (`{ chillers: [], forms: [], assignments: [] }`) on load and cloud sync; recorded form tombstones on `DELETE /api/forms/:id`.
   - Extracted shared `processFormResponseSubmission()` and `applyConditionUpdate()` into `api/services/syncOperations.js` (reused by `forms.js`, `chillers.js`, and `sync.js`).
   - Created `api/routes/sync.js` and mounted it under `/api/sync` in `api/index.js`:
     - `GET /api/sync/pull?since=<iso>` (`requireAuth`): returns territory-scoped `chillers`, `forms`, `assignments`, `tombstones`, `serverTime`, `isFullSync`, `counts`; returns `400` on invalid `since`.
     - `POST /api/sync/batch` (`requireAuth`, `owner`, `admin`, `regional_manager`, `supervisor`, `agent`, `technician`): supports batch `Idempotency-Key` header and per-item `idempotencyKey` (`24h` TTL), processes `1..50` `form_response` and `condition` operations with per-item RBAC & territory enforcement, and returns `processedCount`, `succeededCount`, `duplicateCount`, `failedCount`, `results[]`.
2. **Frontend (`frontend/lib/`):**
   - Created `frontend/lib/services/offline_sync_service.dart` (`OfflineSyncService`: localStorage-backed outbox queue `p6_offline_outbox_v1`, `enqueueFormResponse`, `enqueueConditionUpdate`, `syncNow()`, `retryItem()`, `discardItem()`, `pullDelta()`).
   - Created `frontend/lib/widgets/offline_sync_banner.dart` (`OfflineSyncBanner` + `OutboxQueueSheet` using `AppTokens.of(context)`, auto-hiding when online & empty with 3s `"Online · All audits synced"` confirmation) and wired into `frontend/lib/main.dart` (top of desktop content pane; above `NavigationBar` on mobile `< 768px`).

### Sprint 5 (100m GPS Geofencing, Photo Watermark & 1-Click Audit PDF Export)
1. **Backend (`api/services/syncOperations.js`, `api/routes/forms.js`):**
   - Updated `POST /api/form-responses` (and `sync/batch` `form_response` handler) to accept optional `checkInLat`/`checkInLng` (`400` if partial or out of WGS84 bounds), compute `checkInDistanceM` via `haversineKm`, and soft-flag `geofenceVerified = checkInDistanceM <= 100` (non-breaking when omitted).
   - Supported structured `attachments[]` `{ url, filename, watermark: { capturedAt, lat, lng, agentName, chillerCode } }` alongside legacy string URLs.
   - Implemented `GET /api/form-responses/:id/report` (`requireAuth`, `owner`, `admin`, `regional_manager`, `supervisor`, `agent`, territory-scoped; `?format=html` default print/PDF-ready HTML with `escapeHtml` & `isSafeAttachmentUrl` checks, `?format=json` structured JSON).
2. **Frontend (`frontend/lib/`):**
   - Updated `frontend/lib/services/api_service.dart`: updated `submitFormResponse()` with `checkInLat`/`checkInLng` and dynamic `attachments`, and added `pullSync()`, `pushSyncBatch()`, `getAuditReportUrl()`, `fetchAuditReportHtml()`.
   - Created `frontend/lib/widgets/geofence_pill.dart` (`GeofenceCheckInPill`) and wired it into `frontend/lib/views/form_filler_dialog.dart` (live GPS acquisition, non-blocking >100m helper note, watermark attachment metadata, and offline outbox fallback on network error) and `frontend/lib/views/dashboard_view.dart` (`NEXT PRIORITY STOP`, Priority Stops, and Technician Work Cards).
   - Updated `frontend/lib/widgets/audit_photo_gallery.dart` (`AuditPhotoItem.fromAttachment`, 2-line bottom watermark gradient scrim on thumbnails, and bottom watermark metadata card + `"Open in Maps"` in `_AuditPhotoLightbox`).
   - Added `"Export Visual Audit PDF"` CTA in `frontend/lib/views/form_responses_view.dart` (list card + detail dialog) and `frontend/lib/views/customer_360_drawer.dart` (audit history header + per-visit card) with Loading/Success/Error `AppToast` states.

### Verification Results
- `node -c` on `api/index.js`, `api/services/storage.js`, `api/services/syncOperations.js`, `api/routes/sync.js`, `api/routes/forms.js`, `api/routes/chillers.js`: **PASSED** (exit code 0).
- `node scripts/test_qa_remediation.js` against `http://localhost:5000`: **34 Passed, 0 Failed**.
- Isolated ephemeral server (`PORT=0`, cloud storage disabled): **15/15 assertions PASSED** (`GET /api/sync/pull` full/incremental/`400`, `POST /api/form-responses` `400` partial coords, `<=100m` `geofenceVerified: true`, `>100m` `geofenceVerified: false`, structured `watermark`, `POST /api/sync/batch` `201` + `403` RBAC + `Idempotency-Key` deduplication, `GET /api/form-responses/:id/report` `200` HTML & JSON + `403` out-of-territory).
- Dart static checks (balanced `()`, `{}`, `[]` delimiters and valid `AppTokens` members) across all 10 created/modified `.dart` files: **PASSED** (10/10). (Flutter SDK is not installed locally, so `flutter build web` must run in CI.)

---

### Sprint 12 (Next-Level BI, Cross-Filtering, Variance, 90-Day Forecast & Management by Exception)
1. **Backend (`api/services/chillerHelpers.js`, `api/services/analyticsEngine.js`, `api/routes/analytics.js`, `api/index.js`):**
   - Added shared territory/data-quality helpers (`extractDistrictName`, `isMissingGps`, `isUnspecifiedCondition`, `isUnknownEfficiency`) to `api/services/chillerHelpers.js`.
   - Created `api/services/analyticsEngine.js` (`buildBiSnapshot`, `VALID_BI_PERIODS`) and `api/routes/analytics.js` (`GET /api/analytics/bi`), mounted under `/api/analytics` in `api/index.js`.
   - Enforces `requireAuth` + `filterRowsByTerritory`, validates `period` (`mom | qoq | yoy`, returning `400` on invalid values), supports multidimensional cross-filtering (`branch`, `district`, `condition`, `efficiency`, `batchId`), and returns `appliedFilters`, `summary`, `dimensions` (`byBranch[]`, `byDistrict[]`, `byCondition[]`, `byEfficiency[]`), `variance` (`currentLabel`, `previousLabel`, `currentTotal`, `previousTotal`, `deltaAmount`, `deltaPct`, `waterfallDrivers[]`), `forecast90d` (`historicalMonths[]`, `projectedMonths[]` with `projected`, `lowBand`, `highBand`, `projected90dTotal`, `status`), and `exceptions[]` (`critical`, `warning`, `watch` across `sla_breach`, `revenue_drop`, `silent_territory`, `data_gap`).
2. **Frontend (`frontend/lib/`):**
   - `frontend/lib/services/api_service.dart`: Added `ApiService.fetchBiAnalytics({branch, district, condition, efficiency, period})`.
   - `frontend/lib/widgets/dashboard_widgets.dart`: Added `ForecastPoint` and `ForecastLinePainter` (`CustomPainter` rendering historical solid line + area fill, projected dashed line, and translucent P10-P90 confidence band).
   - `frontend/lib/views/dashboard_view.dart`: Added `Overview | BI & Forecast` sub-pill switcher, global `CrossFilterPillBar` (`Branch`, `District`, `Condition`, `Efficiency` + `Clear All`), interactive Dimension Slice bar, `Period Variance & 90-Day Projection` card (`MoM | QoQ | YoY`, waterfall driver pills, interactive tap/scrub `ForecastLinePainter`), and `Actionable Exception Feed` (`All | Critical | Warning | Watch`, `"Investigate 360°"` -> `showCustomer360Drawer`, and `"Create Ticket"` -> pre-filled SLA ticket dialog).

### Sprint 12 Verification Results
- `node -c api/services/chillerHelpers.js api/services/analyticsEngine.js api/routes/analytics.js api/index.js`: **PASSED** (exit code 0).
- `node scripts/test_qa_remediation.js` against `http://localhost:5000`: **34 Passed, 0 Failed**.
- Isolated ephemeral server (`PORT=0`, `BLOB_READ_WRITE_TOKEN=""`) testing `GET /api/analytics/bi`: **PASSED** (`401` unauth, `400` invalid `period=weekly`, `200` admin `mom`/`qoq`/`yoy` with `1403` assets & `proj90d=5244070.04` & `50` exceptions, `200` admin `?branch=CE` cross-filter with `1397` assets, `200` agent `omnia@sales.com` territory-scoped with `1` asset).
- Dart static checks (balanced `()/[]/{}` delimiters, valid imports, and valid `AppTokens` members) across `api_service.dart`, `dashboard_widgets.dart`, `dashboard_view.dart`: **PASSED** (`parens: 0, brackets: 0, braces: 0, unknownTokens: []`). (Flutter SDK is not installed locally, so `flutter build web` must run in CI.)

---

### Sprints 14–16 (`v4.5-beta / rc / ga` — Daily Sales Operations Ecosystem & Data Lake Explorer)
1. **Sprint 14 (`v4.5-beta` — In-Visit Order & SKU OOS/Promo Capture):**
   - `api/services/storage.js`: Verified `orders` and `coaching_notes` defaults (`ensureSyncStoreFields` & `loadDbStore`) and persistence.
   - `api/routes/orders.js` (mounted at `/api/orders` in `api/index.js`):
     - `POST /api/orders`: `requireAuth` + `requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent')`, territory-scoped via `canUserAccessChiller`, records `items[]`, `totalAmount`, `oosSkus[]`, `posmCompliant`, `promoNotes`, appends `'order_event'` to `dbStore.lake_bronze`, and persists via `saveDbStore` / `persistToBlobIfConfigured`.
     - `GET /api/orders`: `requireAuth`, role/territory-scoped with optional `chillerCode`, `branch`, `agentId`, and `oosOnly` filters + summary metrics.
2. **Sprint 15 (`v4.5-rc` — Supervisor Coaching & Commission Engine):**
   - `api/routes/workforce.js`:
     - `POST /api/workforce/coaching`: `requireAuth` + `requireRoles('owner', 'admin', 'regional_manager', 'supervisor')`, scopes `supervisor` to `supervisedAgentIds`, logs coaching note to `dbStore.coaching_notes`, appends `'coaching_event'` to `dbStore.lake_bronze`, and persists.
     - `GET /api/workforce/coaching`: `requireAuth`, role-scoped (`agent` sees own notes, `supervisor` sees supervised team/branch, admin roles see all).
     - `GET /api/workforce/commissions`: `requireAuth`, role-scoped, computes attainment tier (`<80%: 0x`, `80-99%: 1.0x`, `100-114%: 1.25x`, `>=115%: 1.5x`), `>=85%` geofence compliance gate, base + bonus commission per rep.
3. **Sprint 16 (`v4.5-ga` — Geospatial Heatmaps & Self-Service Data Lake Explorer):**
   - `api/routes/analytics.js`: Added `GET /api/analytics/heatmap?metric=revenue|density|gaps` (`requireAuth`, `filterRowsByTerritory`, `0.01°` grid aggregation returning `cells[]` & `summary`).
   - `api/routes/datalake.js`: Added `POST /api/datalake/query` (`requireAuth`, `requireRoles('owner', 'admin', 'regional_manager', 'supervisor')`) — allowlisted Silver/Gold mart query builder supporting `mart`, `branch`, `filters`, `select`, `sortBy`, `sortOrder`, `limit`.
4. **Frontend (`frontend/lib/`):**
   - `frontend/lib/services/api_service.dart`: Added `submitOrder()`, `fetchOrders()`, `submitCoachingNote()`, `fetchCoachingNotes()`, `fetchCommissions()`, `fetchHeatmap()`, and `queryDataLakeMart()`.
   - `frontend/lib/views/form_filler_dialog.dart`: Added collapsible **In-Visit Order & SKU OOS/Promo** section (`POST /api/orders` alongside visit audit).
   - `frontend/lib/views/dashboard_view.dart`: Added **Coaching & Commission Engine** card (Supervisor/Rep) and **Geospatial Heatmap & Self-Service Data Lake Explorer** card (Executive/Supervisor).

### Sprints 14–16 Verification Results
- `node -c api/index.js api/services/storage.js api/routes/orders.js api/routes/workforce.js api/routes/analytics.js api/routes/datalake.js`: **PASSED** (exit code 0).
- `node scripts/test_qa_remediation.js` against `http://localhost:5000`: Findings 1–5 (23 assertions) passed before hitting `HeadersTimeoutError` (`UND_ERR_HEADERS_TIMEOUT`) on the local port 5000 server (due to expired Vercel Blob credentials in `.env.local` causing cloud sync/save timeouts).
- Isolated ephemeral server (`PORT=0`, cloud storage env vars cleared so `isCloudStorageConfigured: false`): **ALL PASSED** (`POST/GET /api/orders` `403` technician & out-of-territory agent, `201` valid agent + `lake_bronze` `'order_event'`, `200` `GET /api/orders`; `POST/GET /api/workforce/coaching` `403` agent & unsupervised agent, `201` supervisor + `lake_bronze` `'coaching_event'`, `200` `GET`; `GET /api/workforce/commissions` `200` admin & `403` cross-agent; `GET /api/analytics/heatmap` `400` invalid metric & `200` for `density`/`revenue`/`gaps` with `0.01°` grid; `POST /api/datalake/query` `403` agent, `400` invalid mart, `200` valid mart).
- Dart static checks (single-pass delimiter balance & `AppTokens` member validation) across `api_service.dart`, `form_filler_dialog.dart`, and `dashboard_view.dart`: **PASSED** (`()=0, []=0, {}=0`; `Unknown AppTokens members in dashboard_view.dart: []`).

---

### Sprints 17–19 (`v5.0` — Configurable Approval Workflow Engine, Asset Procurement Lifecycle & Zero-Training Descriptive UX)
1. **Backend (`api/`):**
   - `api/services/storage.js`: Added `workflow_rules`, `approval_requests`, `delegations`, and `procurement_requisitions` defaults & persistence in `ensureSyncStoreFields()` and `loadDbStore()`.
   - `api/services/workflowHelpers.js`: Added shared SLA computation (`computeSlaMeta`), canonical 5-step `buildStepperMeta`, active proxy delegation & stage eligibility evaluation (`getActiveDelegationsForUser`, `evaluateApprovalEligibility`), and PR-to-approval synchronization (`syncRequisitionFromApproval`).
   - `api/routes/workflows.js` (mounted at `/api/workflows` in `api/index.js`):
     - `GET/POST /api/workflows/rules` (`requireAdmin`).
     - `GET /api/workflows/approvals` (`requireAuth` — `"My Pending Approvals"` inbox scoped to role, branch, and active date-bounded proxy delegations with live `slaDeadlineAt`, `slaRemainingMinutes`, `slaStatus`).
     - `POST /api/workflows/approvals/:id/decide` (`requireAuth` — `'approve' | 'reject'`, `403` self-approval guardrail, `403` eligibility check, `409` already decided, syncs linked PR, appends `'workflow_event'` to `lake_bronze`, persists).
     - `POST/GET /api/workflows/delegations` (`requireAuth` — `400` self-delegation & invalid date range guards, persists & logs `'workflow_event'`).
   - `api/routes/procurement.js` (mounted at `/api/procurement` in `api/index.js`):
     - `POST/GET /api/procurement/requisitions` (`requireAuth` — creates PR, evaluates `workflow_rules` or default CapEx threshold, creates linked `approval_request`, computes 5-step `stepperMeta`, logs `'procurement_event'` to `lake_bronze`).
     - `POST /api/procurement/requisitions/:id/issue-po` (`requireRoles('owner', 'admin', 'regional_manager')` — `409` if not approved or already issued, generates `PO-YYYYMMDD-XXXX`).
     - `POST /api/procurement/requisitions/:id/receive` (`requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'technician')` — serialized Goods Receipt, `409` duplicate serial, `400` over-receipt, auto-mints chillers in `dbStore.chillers` with `status: 'warehouse_pool'`).
     - `POST /api/procurement/deploy` (`requireRoles('owner', 'admin', 'regional_manager', 'supervisor')` — deploys `'warehouse_pool'` chiller to outlet/GPS/branch and advances linked PR to `Deployed` when all units are deployed).
2. **Frontend (`frontend/lib/`):**
   - `frontend/lib/services/api_service.dart`: Added `fetchWorkflowRules()`, `createWorkflowRule()`, `fetchApprovals()`, `decideApproval()`, `fetchDelegations()`, `createDelegation()`, `fetchRequisitions()`, `createRequisition()`, `issuePurchaseOrder()`, `receiveGoods()`, and `deployWarehouseChiller()`.
   - `frontend/lib/widgets/dashboard_widgets.dart`: Enhanced `HeroKpiCard` with `plainDescription`, `formulaText`, `thresholdsSummary`, `dataSourceText`, and `"?"` `44x44` help tooltip/popover (desktop dialog / mobile bottom sheet); added `WorkflowProgressStepper` (5-step tracker + `"Where Is This Now & What Happens Next?"` strip with live SLA countdown & role-gated CTA) and `ContextualHintBanner` (dismissible, persisted per `userId + screenKey`).
   - `frontend/lib/views/dashboard_view.dart`: Added `ContextualHintBanner`, plain-English KPI descriptions + `"?"` help tooltips, **My Pending Approvals** inbox card (`Approve` / `Reject`), and **Asset Procurement & Lifecycle** card with **3-Step Guided Procurement Wizard** (`Quick Templates`, inline plain-English validation, approval-path preview) + `WorkflowProgressStepper` + `Issue PO` / `Receive Serials` / `Deploy to Field` modals.

### Sprints 17–19 Verification Results
- `node -c api/index.js api/services/storage.js api/services/workflowHelpers.js api/routes/workflows.js api/routes/procurement.js`: **PASSED** (exit code 0).
- `node scripts/test_qa_remediation.js` against `http://localhost:5000`: **34 Passed, 0 Failed**.
- Isolated ephemeral server (`PORT=0`, cloud storage env vars cleared): **ALL PASSED** (`POST/GET /api/workflows/rules`, `POST /api/procurement/requisitions`, `GET /api/workflows/approvals`, `403` self-approval block, `200` owner approve, `POST /issue-po`, `POST /receive` minting 2 `warehouse_pool` chillers + `409` duplicate serial, `POST /deploy` advancing PR to `Deployed`, `POST/GET /api/workflows/delegations` with `400` self-delegation).
- Dart static checks across `api_service.dart`, `dashboard_widgets.dart`, and `dashboard_view.dart`: **PASSED** (`()=0, []=0, {}=0`; `unknown AppTokens: []`).

---

### Sprints 17–19 UI Wiring Completion (`dashboard_view.dart`) (`2026-11-19`)
1. **HeroKpiCard `"?"` Formula Popovers:** Verified all 15 `HeroKpiCard` instances in `frontend/lib/views/dashboard_view.dart` (Executive, Supervisor, Technician, and BI & Forecast workspaces) now pass `plainDescription`, `formulaText`, `thresholdsSummary`, and `dataSourceText`.
2. **ContextualHintBanner:** Verified role-tailored `ContextualHintBanner` at the top of `_buildRoleBody()` (`screenKey: 'dashboard_$role'`).
3. **My Pending Approvals & Delegation:** Wired `ApiService.fetchDelegations(activeOnly: true)` into `_loadDashboard()`, added a `"Delegate"` action button and active proxy-delegation banner to `_buildApprovalsInboxCard()`, and implemented `_showDelegationDialog()` calling `ApiService.createDelegation()` (with user dropdown via `ApiService.fetchAgents()` + manual ID fallback).
4. **Asset Procurement & Lifecycle:** Wired `_buildProcurementLifecycleCard()` into Technician workspace (for `Receive Serials` on `PO Issued` requisitions) alongside Executive and Supervisor workspaces, and fixed 2 Dart compile bugs in `_showProcurementWizardDialog()` where `.slice(0, 10)` was used instead of `.substring(0, 10)`.

### Verification Results
- Single-pass Dart lexer check on `frontend/lib/views/dashboard_view.dart`: **PASSED** (`Delimiters (), [], {} are 100% balanced!`, `All 30 AppTokens members verified against app_tokens.dart!`, `HeroKpiCard instances: 15, plainDescription: 15, formulaText: 15, thresholdsSummary: 15, dataSourceText: 15`, `No .slice( calls found.`).
- Note: Flutter/Dart SDK is not installed locally (`flutter`/`dart` not recognized in PATH), so `flutter build web` / `flutter analyze` must run in CI.

---

## Wave 3: Sprints 25–27 (`SPR-25`–`SPR-27`) — Predictive Churn & Retention, IoT Cold-Chain Telemetry & Multi-Country/Multi-Currency Localization (`2026-11-20`)

### Backend (`api/`)
1. **`api/services/storage.js`:** Added `DEFAULT_COUNTRY_PROFILES` (`EG`/`EGP` 14% VAT, `SA`/`SAR` 15% VAT, `AE`/`AED` 5% VAT, `US`/`USD` 0% VAT) and initialized/persisted `iot_telemetry`, `retention_playbooks`, and `country_profiles` in `ensureSyncStoreFields()` and `loadDbStore()`.
2. **Sprint 25 (`v5.6`) — `api/routes/insights.js`:**
   - Added `GET /api/insights/churn-risk` (`requireAuth`, role/territory-scoped via `filterRowsByTerritory`) scoring outlets `0–100` churn risk with explainable drivers (`revenue_drop`, `overdue_visit`, `maintenance_issue`, `low_efficiency`), risk tier classification, and recommended retention playbook (`retention_visit`, `promo_offer`, `service_rescue`).
   - Added `POST /api/insights/retention-playbooks` (`requireRoles('owner', 'admin', 'regional_manager', 'supervisor')`) assigning a retention playbook to an outlet/rep, logging `'retention_event'` to `lake_bronze`, and persisting via `saveDbStore()` + `persistToBlobIfConfigured()`.
3. **Sprint 26 (`v5.7`) — `api/routes/iot.js` (mounted at `/api/iot` in `api/index.js`):**
   - Added `POST /api/iot/telemetry` (`requireAuth` or `x-iot-key`) ingesting `{ chillerCode, tempC, doorOpenCount, powerOn, recordedAt }`, flagging cold-chain anomalies (`tempC > 8`, `powerOn === false`, excessive door opens), auto-creating a `critical` 24h SLA ticket in `dbStore.tickets` on critical anomalies (`tempC >= 10` or `powerOn === false`), and logging `'iot_event'` to `lake_bronze`.
   - Added `GET /api/iot/alerts` (`requireAuth`, role/territory-scoped) returning fleet temperature health summary (`monitoredUnits`, `healthyUnits`, `warningCount`, `criticalCount`, `powerOutageCount`, `avgTempC`, `fleetHealthPct`) and active alerts.
4. **Sprint 27 (`v5.8`) — `api/routes/localization.js` (mounted at `/api/localization` in `api/index.js`):**
   - Added `GET /api/localization/config` (`requireAuth`) returning supported countries (`EG`, `SA`, `AE`, `US`), FX rates to USD/EGP, VAT rates, workweek days, and centralized bilingual EN/AR label dictionary.
   - Added `POST /api/localization/fx` (`requireAdmin`) updating FX rate, VAT rate, or active country profile and persisting state.

### Frontend (`frontend/lib/`)
1. **`frontend/lib/l10n/app_strings.dart`:** Created centralized EN/AR bilingual dictionary helper (`AppStrings.tr(context, key)` / `AppStrings.trCode(langCode, key)`) covering Navigation, Dashboard, Procurement, Approvals, AI Copilot, Predictive Churn, and IoT Cold-Chain labels.
2. **`frontend/lib/services/api_service.dart`:** Added `fetchChurnRisk()`, `assignRetentionPlaybook()`, `fetchIotAlerts()`, `ingestIotTelemetry()`, and `fetchLocalizationConfig()`.
3. **`frontend/lib/views/dashboard_view.dart`:** Added **Currency/Country Selector (`EGP | SAR | AED | USD`)** with live FX conversion & VAT display in the header, **Predictive Churn & Retention** card (`_buildChurnRetentionCard`) with 1-click playbook assignment, and **Live IoT Cold-Chain Health** card (`_buildIotColdChainCard`) with fleet health KPIs, active anomaly list, and telemetry simulation trigger in Executive & Supervisor workspaces.

### Wave 3 Verification Results
- `node -c api/services/storage.js api/routes/insights.js api/routes/iot.js api/routes/localization.js api/index.js`: **PASSED** (exit code 0).
- Isolated ephemeral server (`PORT=0`, cloud storage disabled): **17 Passed, 0 Failed** — verified auth/RBAC, `GET /api/insights/churn-risk` (`0–100` score + drivers + recommended playbook), `POST /api/insights/retention-playbooks` (`403` agent / `201` admin + `retention_event` in `lake_bronze`), `POST /api/iot/telemetry` (`401` unauth / `201` normal via `x-iot-key` / `201` `tempC: 12` anomaly auto-creating `critical` SLA ticket + `iot_event` in `lake_bronze`), `GET /api/iot/alerts`, `GET /api/localization/config` (`EG`/`SA`/`AE`/`US`, VAT `14%`/`15%`/`5%`, EN/AR labels), and `POST /api/localization/fx` (`403` non-admin / `200` admin).
- Dart static checks on `frontend/lib/l10n/app_strings.dart`, `frontend/lib/services/api_service.dart`, and `frontend/lib/views/dashboard_view.dart`: **PASSED** (`delimiters: {"paren":0,"bracket":0,"brace":0}`, `missingImports: 0`, `badAppTokens: []`). (Note: Flutter SDK is not installed locally, so `flutter build web` runs in CI.)

---

## Wave 4: Sprints 28–29 (`SPR-28` / `v5.9` & `SPR-29` / `v6.0`) — Self-Service Report Designer, Scheduled Executive Packs, Multi-Tenant SaaS, Enterprise SSO & PostgreSQL/PostGIS Cutover Readiness (`2026-11-20`)

### Backend (`api/`)
1. **`api/services/storage.js`:** Added `DEFAULT_TENANTS` (seeding primary tenant `tenant_bassem_eg` — `Bassem FMCG Egypt`, `enterprise`, `EG`/`EGP`, `rlsEnabled: true`) and initialized/persisted `saved_reports`, `report_schedules`, `tenants`, and `sso_configs` in `ensureSyncStoreFields()` and `loadDbStore()`.
2. **Sprint 28 (`v5.9`) — `api/routes/reports.js` (mounted at `/api/reports` in `api/index.js`):**
   - `GET /api/reports/templates` & `POST /api/reports/templates` (`owner`, `admin`, `regional_manager`, `supervisor`): manages custom Data Lakehouse report templates across 4 allowlisted marts (`gold_branch_kpi`, `gold_rep_productivity`, `silver_chiller_assets`, `gold_promo_roi`), strict column allowlists, calculated KPI formulas, supervisor branch scoping, persistence in `saved_reports`, and `'report_template_created'` logging to `lake_bronze`.
   - `POST /api/reports/generate` (`owner`, `admin`, `regional_manager`, `supervisor`): generates EN/AR (`dir="rtl"` for `ar`) executive packs in `html`, `csv`, or `json` format from a saved `templateId` or ad-hoc spec, enforcing supervisor branch scoping, full HTML entity escaping (`escapeHtml`) against XSS, and CSV DDE formula neutralization (`neutralizeFormula`).
   - `GET /api/reports/schedules` & `POST /api/reports/schedules` (`owner`, `admin`, `regional_manager`, `supervisor`): lists and persists `daily`/`weekly`/`monthly` automated report schedules in `report_schedules` and logs `'report_schedule_created'` to `lake_bronze`.
3. **Sprint 29 (`v6.0`) — `api/services/dbAdapter.js` & `api/routes/enterprise.js` (mounted at `/api/enterprise` in `api/index.js`):**
   - Enhanced `api/services/dbAdapter.js` with `parsePostgresSchemaMetadata()`, dual-mode `getDbAdapterStatus()` (`vercel_blob_or_local_json` vs `postgresql_postgis`, `DATABASE_URL` validation), and non-destructive `runMigrationDryRun(store)` returning exact cutover row counts across all collections.
   - Created `api/routes/enterprise.js` (`requireAdmin`):
     - `GET /api/enterprise/tenants` & `POST /api/enterprise/tenants`: lists tenants with PostgreSQL RLS isolation metadata, registers new tenants with uniqueness validation (`409` on duplicate), persists in `tenants`, and logs `'tenant_created'` to `lake_bronze`.
     - `GET /api/enterprise/sso` & `POST /api/enterprise/sso`: configures SAML 2.0 / OIDC SSO + SCIM providers with `https://` URL validation, SHA-256 secret hashing, strict masking (`'***configured***'` / `null`, raw `clientSecret` and `signingCert` never returned), and `'sso_updated'` logging to `lake_bronze`.
     - `GET /api/enterprise/readiness`: returns full PostgreSQL/PostGIS cutover readiness checklist (DDL tables, PostGIS GIST spatial indexes, RLS policies, HA/30-day PITR policy, dry-run row counts, and SSO/SCIM status).

### Frontend (`frontend/lib/`)
1. **`frontend/lib/l10n/app_strings.dart`:** Added EN/AR bilingual labels for Report Designer and Enterprise SaaS/SSO/Postgres Readiness.
2. **`frontend/lib/services/api_service.dart`:** Added `fetchReportTemplates()`, `createReportTemplate()`, `generateReportPack()`, `fetchReportSchedules()`, `createReportSchedule()`, `fetchEnterpriseTenants()`, `createEnterpriseTenant()`, `fetchEnterpriseSso()`, `saveEnterpriseSso()`, and `fetchEnterpriseReadiness()`.
3. **`frontend/lib/views/dashboard_view.dart`:** Added **Self-Service Report Designer & Scheduled Packs** card (`_buildReportDesignerCard`, Executive & Supervisor workspaces) and **Enterprise SaaS, Tenants, SSO & Postgres Readiness** card (`_buildEnterpriseSaasCard`, Executive/Admin workspace) using `AppTokens` and `AppStrings.tr(context, ...)`.

### Wave 4 Verification Results
- `node -c api/services/storage.js api/services/dbAdapter.js api/routes/reports.js api/routes/enterprise.js api/index.js`: **PASSED** (5/5, exit code 0).
- Isolated ephemeral server (`PORT=0`, cloud storage disabled): **27 Passed, 0 Failed** — verified all Sprint 28 & 29 endpoints, RBAC (`agent` -> `403` on `/api/reports/*` and `/api/enterprise/*`, `supervisor` -> `403` on cross-branch & `/api/enterprise/*`), HTML XSS escaping & Arabic RTL rendering, CSV DDE formula neutralization (`'=CMD|...`), `https://` SSO URL validation, strict SSO secret masking (raw `clientSecret`/`signingCert` never leaked on `POST` or `GET`), and Postgres/PostGIS readiness & migration dry-run counts.
- Dart static checks on `frontend/lib/l10n/app_strings.dart`, `frontend/lib/services/api_service.dart`, and `frontend/lib/views/dashboard_view.dart`: **PASSED** (3/3 — `delimiters: {"paren":0,"bracket":0,"brace":0}`, `badImports: []`, `unknownTokens: []`). (Flutter SDK is not installed locally, so `flutter build web` runs in CI.)

---

## Sprints 30 & 31 (`SPR-30` / `v6.1` & `SPR-31` / `v6.2`) — Admin User & Role Management Console + Configurable Role & Permission Matrix Engine (`2026-11-26`)

### Backend (`backend/` & `api/index.js`)
1. **`backend/services/storage.js`:**
   - Exported `PERMISSION_MODULES` (20 platform modules), `PERMISSION_ACTIONS` (`view`, `create`, `edit`, `approve`, `delete`, `export`), `VALID_ROLES` (`owner`, `admin`, `regional_manager`, `supervisor`, `agent`, `technician`), `ROLE_METADATA`, `DEFAULT_ROLE_PERMISSIONS`, and `cloneDefaultRolePermissions()`.
   - Initialized `role_permissions` (deep-cloned from `DEFAULT_ROLE_PERMISSIONS`) in `loadDbStore()` and `ensureSyncStoreFields()`, and normalized all user records with `active` (default `true`), `branch`, `agent_id`, `supervised_agent_ids`, and `updated_at`.
2. **`backend/routes/auth.js`:**
   - Blocked deactivated accounts (`user.active === false`) with HTTP `403` (`Account has been deactivated by an administrator`) on both `POST /api/auth/login` and `GET /api/auth/me`.
   - Included `active` and `permissions` (from `dbStore.role_permissions[role]`) in `POST /api/auth/login` and `GET /api/auth/me` user responses.
3. **`backend/routes/adminUsers.js` (mounted at `/api/admin` in `api/index.js`):**
   - Strictly gated all routes behind `requireAuth` + `requireAdmin`.
   - **Sprint 30 (`GET /api/admin/users`, `POST /api/admin/users`, `PATCH /api/admin/users/:id`, `DELETE /api/admin/users/:id`):** Full user lifecycle with strict sanitization (never returning `password_hash` or `salt`), password complexity validation, case-insensitive email uniqueness, auto-creation of linked `dbStore.agents` entries for new `agent` users, `owner` privilege escalation guardrails (`403`), self-deactivation & last-active-owner lockouts (`400`), `saveDbStore` + `persistToBlobIfConfigured`, and `'user_admin_event'` logging to `lake_bronze`.
   - **Sprint 31 (`GET /api/admin/permissions`, `PUT /api/admin/permissions/:role`, `POST /api/admin/permissions/reset`):** Live configurable 6-role × 20-module × 6-action permission matrix with strict module/action allowlists, boolean type enforcement, `owner` protection & `user_admin.view/edit` lockout prevention (`403`), persistence, and `'permission_matrix_updated'` logging to `lake_bronze`.

### Live Web Admin Console (`public/`)
- Created `public/admin_iam.css` and `public/admin_iam.js` and wired them into `public/index.html` right beside `demo_tour.js`:
  - Bottom-left floating **`🛡️ Users & Roles`** launcher (`z-index: 99997`), automatic JWT pickup (`bsp_iam_token` / `flutter.auth_token` / `auth_token`) + inline Admin Sign-In fallback.
  - **Tab 1 — Users & Roles:** Searchable table with role badges, branch/status pills, **+ Add User / Edit User** form (with dynamic Supervised Agents picker for `supervisor`), and soft-deactivation.
  - **Tab 2 — Permission Matrix:** Role selector pills, 20-module × 6-action checkbox grid, **Save Matrix** & **Reset Defaults** actions, toast feedback, and strict `escapeHtml` XSS protection.

### Flutter Source Parity (`frontend/lib/`)
- Added `fetchAdminUsers()`, `createAdminUser()`, `updateAdminUser()`, `deactivateAdminUser()`, `fetchPermissionMatrix()`, `updateRolePermissions()`, and `resetPermissionMatrix()` to `frontend/lib/services/api_service.dart`.
- Created `frontend/lib/views/admin_users_view.dart` (`AdminUsersViewScreen`) implementing the 2-tab Admin Users & Permission Matrix screen using `AppTokens`.

### Verification Results
- `node -c` on all 5 JS files (`backend/services/storage.js`, `backend/routes/auth.js`, `backend/routes/adminUsers.js`, `api/index.js`, `public/admin_iam.js`): **PASSED** (5/5, exit code 0).
- Isolated ephemeral server (`PORT=0`, `BLOB_READ_WRITE_TOKEN=""`): **29 Passed, 0 Failed** — verified `401`/`403` RBAC (`agent`/`supervisor`), zero `password_hash`/`salt` leakage across `GET`/`POST`/`PATCH`, user create/auto-agent/update/soft-deactivate, deactivated login `403`, `owner` privilege escalation guardrails (`403`), self-deactivation guardrail (`400`), `GET`/`PUT`/`POST reset` permission matrix, invalid module/non-boolean `400`, `owner` permission lockout `403`, and `permissions` on `/api/auth/login` & `/api/auth/me`.
- Dart static checks on `frontend/lib/services/api_service.dart` and `frontend/lib/views/admin_users_view.dart`: **PASSED** (2/2 — balanced delimiters `{ paren: 0, bracket: 0, brace: 0 }`, 60/60 valid `AppTokens` refs). (Flutter SDK is not installed locally, so `flutter build web` runs in CI.)

---

## Wave A — Sprints 32 & 33 (`v6.3`–`v6.4` — Governed SKU Catalog, Locked Channel Pricing, Hard Credit Hold, Auto-Invoices & PDC Bounce Auto-Freeze) (`2026-12-03`)

### Backend (`backend/` & `api/index.js`)
1. **`backend/services/storage.js`:**
   - Seeded 8 Egypt FMCG beverage/dairy SKUs (`DEFAULT_SKU_MASTER`) with `uomConversions: { piece: 1, pack: 6, case: 24 }`, `unitCost`, `baseListPrice`, `vatRatePct: 14`, `isMustStock`, and 4 locked channel price lists (`DEFAULT_CHANNEL_PRICE_LISTS`: `traditional_trade`, `modern_trade`, `horeca`, `wholesale`).
   - Initialized and persisted `sku_master`, `channel_price_lists`, `invoices`, and `pdc_cheques` in `ensureSyncStoreFields()` and `loadDbStore()`.
2. **`backend/services/pricingEngine.js` & `backend/routes/catalog.js` (mounted at `/api/catalog` in `api/index.js`):**
   - Implemented `GET /api/catalog/skus` (`requireAuth`, filterable by `category`, `brand`, `isMustStock`, `search`), `POST/PATCH /api/catalog/skus` (`requireAdmin`, strict validation on `unitCost >= 0`, `uomConversions.case >= 1`, `vatRatePct` 0–30), `GET/POST /api/catalog/price-lists`, and `POST /api/catalog/quote` (aliased `/price-quote`) for deterministic server-side pricing, active promo auto-application (`discount`, `buy_x_get_y` FOC bonus lines, `bundle`), VAT, COGS, and Gross-to-Net margin preview.
   - Extended `backend/routes/promotions.js` to support `buy_x_get_y` (`buyQty`, `freeQty`, `focSkuCode`, `focUom`, `skuCodes`).
3. **`backend/routes/orders.js`:**
   - Enforced **Server-Authoritative Pricing Invariant** (unconditionally ignores client `unitPrice`/`totalAmount`; controlled single-use `priceOverrideApprovalId` verified against `dbStore.approval_requests`, else `403 PRICE_OVERRIDE_INVALID`).
   - Auto-applied active `dbStore.promotions` (`appliedPromoIds[]`, `onInvoiceDiscount`, auto-appended `isFoc: true` bonus lines) and persisted full Gross-to-Net breakdown (`grossAmount`, `onInvoiceDiscount`, `focValue`, `vatAmount`, `netSalesValue`, `totalCogs`, `grossMargin`, `grossMarginPct`, `totalCases`, `lineCount`, `channel`).
   - Enforced **Hard Credit-Hold Gate** (`409 CREDIT_HOLD_BLOCKED`) unless a single-use approved `creditOverrideApprovalId` (`credit_hold_release`) is supplied and atomically consumed (`consumedAt`/`consumedByOrderId`).
   - Auto-generated immutable `INV-YYYYMMDD-XXXX` invoices in `dbStore.invoices` with deterministic 5-tag TLV Base64 Egypt ETA QR (`etaQrPayload`) and updated `credit_account.currentBalance` + `agingBuckets['0-30']`. Preserved `qty: 0 -> 400` backward compatibility.
4. **`backend/routes/finance.js`:**
   - Added `GET /api/finance/invoices` (territory-scoped, with `etaQrPayload`, `remainingAmount`, `daysPastDue`).
   - Upgraded `POST /api/finance/collections` with invoice-level allocation (`invoiceId` / `allocations[]` / FIFO, updating `open -> partial -> paid`) and PDC cheque recording (`paymentMethod: 'check'|'cheque'|'pdc'` -> `dbStore.pdc_cheques` `status: 'pending'`, increments `pendingPdcAmount` without reducing `currentBalance`).
   - Added `GET /api/finance/cheques` and `POST /api/finance/cheques/:id/status` (aliased `PATCH /api/finance/collections/:id/pdc-status`): `pending -> cleared` (FIFO AR + invoice settlement) and `pending -> bounced` (auto-freezes `manualCreditHold = true`, `holdReason: 'PDC_BOUNCED'`, logs `'pdc_bounced'` to `lake_bronze`). Terminal replay returns `409 PDC_STATE_TERMINAL`.

### Frontend (`frontend/lib/`)
- **`frontend/lib/services/api_service.dart`:** Added `fetchCatalogSkus()`, `fetchPriceLists()`, `quoteOrderCart()`, `fetchInvoices()`, `fetchCheques()`, `updateChequeStatus()`, and upgraded `submitOrder()` (surfaces `409 CREDIT_HOLD_BLOCKED` code) & `recordCollection()` (invoice & PDC cheque fields).
- **`frontend/lib/views/form_filler_dialog.dart`:** Upgraded `_buildOrderCaptureSection()` to a Multi-SKU Catalog Cart (SKU dropdown, `Case|Pack|Piece` UOM selector, `+ Add Line`, `Repeat Last`, live server-locked quote summary, zero editable unit price box) and removed the silent `catch (_) {}` around `ApiService.submitOrder()` so `409 CREDIT_HOLD_BLOCKED` and order errors display in an inline red banner and error toast.
- **`frontend/lib/views/customer_360_drawer.dart`:** Wired 1-Tap **"Collect"** button and payment collection dialog with open-invoice picker, `Cash | Cheque/PDC | Bank Transfer` selector, conditional PDC cheque fields, and receipt confirmation.

### Verification Results
- `node -c` on all 7 modified/created JS files (`storage.js`, `pricingEngine.js`, `catalog.js`, `orders.js`, `finance.js`, `promotions.js`, `api/index.js`): **7 Passed, 0 Failed** (exit code 0).
- Isolated ephemeral server (`PORT=0`, `BLOB_READ_WRITE_TOKEN=""`, `isCloudStorageConfigured() === false`): **9 Passed, 0 Failed** (catalog SKUs & filters, 4 channel price lists, strict SKU validation `400`, `qty: 0 -> 400`, tampered client price ignored, multi-SKU cart + discount & `buy_x_get_y` FOC promos + exact GTN math + `INV-*` 5-tag TLV ETA QR, hard `409 CREDIT_HOLD_BLOCKED` + single-use `credit_hold_release` token + `403` replay rejection, invoice-level cash collection `open -> partial -> paid`, PDC `pending` -> `bounced` auto-freeze + `lake_bronze` `'pdc_bounced'` + `409 PDC_STATE_TERMINAL` replay).
- Dart static checks (`paren=0, bracket=0, brace=0`, relative imports, `AppTokens`) on `api_service.dart`, `form_filler_dialog.dart`, `customer_360_drawer.dart`: **3 Passed, 0 Failed**.

---

## Wave B — Sprints 34 & 35 (`v6.5`–`v6.6` — Day 1–6 PJP Beat Engine, True FMCG KPIs, Quota Commissions, Accompanied Coaching, Van Stock Load-Out, RTV Quarantine & EOD Settlement) (`2026-12-03`)

### Backend (`backend/` & `api/index.js`)
1. **`backend/services/storage.js`:**
   - Initialized and persisted `pjp_beats`, `sales_targets`, `no_order_logs`, `outlet_onboarding_requests`, `van_loadouts`, `van_stock`, `sales_returns`, and `eod_settlements` in `ensureSyncStoreFields()` and `loadDbStore()`.
2. **`backend/routes/pjp.js` (mounted at `/api/pjp` in `api/index.js`):**
   - `GET/POST /api/pjp/beats` & `PUT /api/pjp/beats/:id`: Egypt Day 1–6 (`Sat=1..Thu=6`) recurring beat plans (`weekly`, `biweekly`, `biweekly_odd`, `biweekly_even`, `monthly`) with ordered stops and `isMustVisit` flags.
   - `GET /api/pjp/today`: role/territory-scoped live daily route with per-stop `visitStatus` (`pending|ordered|no_order|audited`), `plannedCalls`, `visitedPlanned`, `unplannedCalls`, and `beatAdherencePct`.
   - `POST/GET /api/pjp/no-order`: fast 10-second No-Order / Unproductive Call logging with Haversine `checkInDistanceM`, Chiller QR verification (`qrCodeVerified`), and `verified = (checkInDistanceM <= 100) || qrCodeVerified`.
   - `GET/POST /api/pjp/outlets` (aliased `/outlets/onboard`) & `POST /api/pjp/outlets/:id/approve`: street-level New Outlet Onboarding routed through `dbStore.approval_requests` (`requestType: 'outlet_onboarding'`), auto-provisioning `chillers`, `assignments`, and `credit_accounts` upon supervisor/admin approval.
3. **`backend/services/dataLake.js` (`computeProductivity360`):**
   - Fixed **Planned Calls** to use active `pjp_beats` (fallback `Math.ceil(repAssignments.length / 6)`, never entire territory) and separated `unplannedCalls`.
   - Fixed **Strike Rate %** strictly to `callsWithOrderTotalGt0 / totalCalls * 100` (zero-order audit forms never count as productive sales calls).
   - Added **Drop Size** (`dropSize`, `dropSizeCases`), **LPPC**, **Eco-Calls**, **First-Call / Last-Call timestamps**, **Time-in-Outlet** (`avgMinutesPerVisit` from `checkInAt`/`checkOutAt`), and QR check-in verification support.
4. **`backend/routes/workforce.js`:**
   - Added `GET/POST /api/workforce/targets` for Branch → Rep monthly/weekly sales quotas (`targetNsv`, `targetCases`, `targetEcoCalls`, `focusSkuCodes`).
   - Upgraded `GET /api/workforce/commissions` to compute `attainmentPct` strictly from `orderNsv / targetNsv * 100` (returns `targetConfigured: false, attainmentPct: null` when no target exists) and honor Chiller QR check-ins (`qrCodeVerified`) alongside `geofenceVerified`.
   - Upgraded `POST /api/workforce/coaching` and added `PATCH /api/workforce/coaching/:id` for accompanied visits, 7 Steps of the Call rubric (`1..5`), `chillerCode`, `gpsCoPresenceVerified`, and `open -> completed` closure tracking.
5. **`backend/services/vanStockService.js`, `backend/routes/orders.js` & `backend/routes/vanSales.js` (mounted at `/api/van-sales`):**
   - `POST /api/van-sales/loadout` & `GET /api/van-sales/stock`: morning finished-goods load-out with UOM-to-pieces conversion and live stock ledger (`openingPieces`, `loadedPieces`, `soldPieces`, `rtvGoodPieces`, `rtvBadPieces`, `closingPieces` + case/piece breakdown).
   - **Live Van Stock Gate in `backend/routes/orders.js`:** validates `closingPieces` before confirming `orderType === 'van_sale'` / `deductVanStock === true`, returning `409 INSUFFICIENT_VAN_STOCK` on shortage and atomically deducting `soldPieces` on commit.
   - `POST/GET /api/van-sales/returns`: RTV logging separating sellable `rtvGoodPieces` from quarantined `rtvBadPieces` (never re-enters `closingPieces`), auto-generating immutable Credit Notes (`CN-YYYYMMDD-XXXX`) priced from `channel_price_lists`, deducting `invoice.remainingAmount` and `credit_account.currentBalance`, and logging `'sales_return'` to `lake_bronze`.
   - `POST/GET /api/van-sales/eod-settlement` & `PATCH /api/van-sales/eod-settlement/:id/verify`: reconciles physical vs system closing stock and cash/cheques/bank deposit slips vs expected cash sales + collections, flagging `discrepancy_flagged` vs `balanced` with supervisor verification.

### Frontend (`frontend/lib/services/api_service.dart`)
- Added `fetchPjpToday()`, `createPjpBeat()`, `logNoOrder()`, `submitNewOutlet()`, `fetchSalesTargets()`, `saveSalesTarget()`, `fetchVanStock()`, `createVanLoadout()`, `submitSalesReturn()`, and `submitEodSettlement()`.

### Verification Results
- `node -c` on all 8 modified/created JS files (`storage.js`, `vanStockService.js`, `dataLake.js`, `pjp.js`, `workforce.js`, `orders.js`, `vanSales.js`, `api/index.js`): **8 Passed, 0 Failed**.
- Isolated offline ephemeral server test (`scripts/verify_wave_b.mjs`, `PORT=0`, cloud storage disabled): **27 Passed, 0 Failed**.
- Dart static check (`api_service.dart` — all 10 Wave B method signatures & balanced braces): **2 Passed, 0 Failed** (included in the 27 checks; Flutter/Dart SDK not installed locally).

---

## Wave C (`SPR-36` & `SPR-37` / `v6.7`–`v7.0`) — Gross-to-Net Waterfall, Real ROI, Full Offline Commercial Sync & Arabic Street UX

- **Date:** 2026-12-03
- **Engineer:** Omar (Principal Full-Stack Engineer — Tier-1 Enterprise FMCG Standard)
- **Reference:** `ADR-014` (§5–§6) in `team/04-tech-lead/ARCHITECTURE_DECISIONS.md`
- **Summary of Changes:**
  1. **Sprint 36 (`v6.7`) — Zero Fabricated Numbers GTN Waterfall, Distribution KPIs, Real Promo/Chiller ROI & Daily FMCG Exception Approvals:**
     - `backend/services/analyticsEngine.js` & `backend/routes/analytics.js`: Implemented `computeGrossToNetWaterfall(store, filters)` and exposed `GET /api/analytics/gross-to-net` (also embedded `grossToNet`, `distributionKpis`, and `dataCompleteness` inside `GET /api/analytics/bi`). Computes exact `grossSales` -> `onInvoicePromoDiscount` -> `focValue` -> `rtvCreditNotes` -> `netSalesValue (NSV)` -> `totalCogs` -> `grossMargin` & `grossMarginPct`, plus real `universeOutlets`, `activeBuyingOutlets (ABO)`, `numericDistributionPct (ND %)`, `weightedDistributionPct (WD %)`, and `mslCompliancePct (MSL %)` with zero fabricated figures.
     - `backend/routes/reports.js` & `backend/routes/promotions.js`: Eradicated the fabricated `budget * (1.25 + discountPct/100)` fallback in `gold_promo_roi`. Both `POST /api/reports/generate` (`gold_promo_roi`) and `GET /api/promotions/roi` now attribute orders strictly where `order.appliedPromoIds.includes(promo.id)`, returning `0` revenue and `null` `roiPct` / `incrementalLiftPct` when no orders or baselines exist.
     - `backend/routes/integrations.js`: Replaced hardcoded `1500` fleet cost and `$250` ticket drag in `GET /api/integrations/roi` with real `unitCost` lookup from `procurement_requisitions` / chiller metadata (`costSource: 'procurement_actual' | 'chiller_metadata' | 'unconfigured'`), 60-month straight-line depreciation & Net Book Value (`monthlyDepreciation`, `accumulatedDepreciation`, `netBookValue`), actual spare-parts maintenance TCO from `tickets` + `inventory_parts`, and `placementContract` breach evaluation (`breachMonths >= 3` -> `retrievalRecommended: true`).
     - `backend/routes/workflows.js`: Added built-in FMCG default workflow templates (`DEFAULT_WORKFLOW_TEMPLATES`) and `POST /api/workflows/approvals` supporting `credit_hold_release`, `price_override`, `chiller_retrieval`, `outlet_onboarding`, and `procurement` with SLA deadlines and single-use token expiration.
  2. **Sprint 37 (`v7.0`) — Full Offline Commercial Sync, 100% Arabic Street UX & 3-Tab Supervisor Cockpit:**
     - `backend/services/syncOperations.js` & `backend/routes/sync.js`: Extended `POST /api/sync/batch` to all 6 idempotent operation types (`form_response`, `condition`, `order`, `return`, `collection`, `no_order`) with 24h `idempotencyKey` deduplication and per-item `409` conflict isolation (`status: 'conflict'` for `CREDIT_HOLD_BLOCKED` / `INSUFFICIENT_VAN_STOCK` without aborting sibling items). Extended `GET /api/sync/pull` with role/territory-scoped commercial delta slices (`skus`, `priceLists`, `pjpBeats`, `vanStock`, `creditLimits`).
     - `frontend/lib/services/offline_sync_service.dart`: Added `enqueueOrder`, `enqueueReturn`, `enqueueCollection`, and `enqueueNoOrder` offline outbox helpers.
     - `frontend/lib/l10n/app_strings.dart`: Added 62 idiomatic bilingual EN/AR Arabic Street UX dictionary keys (`field_*`, `sup_tab_*`, `gtn_*`).
     - `frontend/lib/views/dashboard_view.dart`: Fixed all corrupted UTF-8 `?` glyph artifacts in commission, coaching, and heatmap cards; reorganized `_buildSupervisorWorkspace` into a clean 3-Tab Segmented Toggle (`Morning Huddle | Live Exceptions | Team & EOD`); removed the `.take(8)` cap on `_buildAgentWorkspace` Priority Stops; localized role eyebrow, shift toggle, and Priority Stops header via `AppStrings.tr`.
- **Verification:**
  - `node -c` passed on all 8 modified backend `.js` files (`8/8`).
  - Isolated local ephemeral server (`PORT=0`, cloud tokens disabled, 100% air-gap) + Dart static audit passed **`36/36` checks (`0` failed)**.


---

## `SPR-40` (`v7.3`) — Pre-Launch Commercial Policy Guardrails, Weighted Distribution (`WD%`), Off-Invoice Accruals & Offline Photo Storage Guard (`2026-12-04`)

- **Summary of Changes (`S1`–`S5`):**
  1. **Commercial Policy Governance (`backend/services/storage.js`, `backend/routes/adminUsers.js`):** Added persisted `store.commercial_policies` defaults (`requireActiveShiftForOrders: false`, `eodCashToleranceEgp: 5`, `blockLoadoutOnUnresolvedEod: false`, `promoMarginFloorPct: 15`, `enforcePromoMarginFloor: false`, `modernTradeOffInvoiceRebatePct: 3.0`) and Admin-only `GET/PUT /api/admin/commercial-policies` with Bronze audit logging.
  2. **`S1` Shift-Order & Commission Gate (`backend/routes/orders.js`, `backend/routes/workforce.js`):** Added optional hard `403 SHIFT_NOT_ACTIVE` block when `requireActiveShiftForOrders === true`, plus automatic commission compliance gate failure (`unshiftedPenaltyApplied: true`, `geofenceGatePassed: false`, `bonusCommission: 0`) whenever an agent logs unshifted orders in the commission period.
  3. **`S2` EOD Cash Tolerance & Load-Out Policy (`backend/routes/vanSales.js`):** Applied configurable `eodCashToleranceEgp` (default `5 EGP`) on `POST /api/van-sales/eod-settlement` (persisting `cashToleranceEgp` on each settlement), and added optional `blockLoadoutOnUnresolvedEod` policy gate on `POST /api/van-sales/loadout` returning `409 UNRESOLVED_EOD_DISCREPANCY`.
  4. **`S3` Promo Margin-Floor Guard & Baseline Lift (`backend/routes/orders.js`, `backend/routes/promotions.js`):** Flagged orders breaching `promoMarginFloorPct` (`marginFloorBreached: true`) with optional hard `409 PROMO_MARGIN_FLOOR_BREACHED` block when `enforcePromoMarginFloor === true` (bypassable via single-use `priceOverrideApprovalId`). Added optional `baselineRevenue` on promotions + historical pre-promo order fallback in `GET /api/promotions/roi` for real `incrementalLiftPct`.
  5. **`S4` Modern Trade Off-Invoice Accruals & ACV/Channel-Weighted `WD%` (`backend/routes/orders.js`, `backend/services/analyticsEngine.js`):** Accrued `offInvoiceRebateAccrual` on `modern_trade`/`key_account` orders, deducted it as an explicit `off_invoice_rebates` step in `computeGrossToNetWaterfall()`, and upgraded `weightedDistributionPct (WD%)` to use `chiller.acvWeight` → `extractYtdInvoice` → channel ACV weights (`modern_trade: 5`, `wholesale: 4`, `horeca: 2`, `traditional_trade: 1`).
  6. **`S5` Offline Photo Storage-Budget Guard (`frontend/lib/services/offline_sync_service.dart`):** Added `enqueuePhotoAttachment()` with `maxPhotoBytes` (`350 KB`), `maxTotalQueueBytes` (`4 MB`), `estimatedQueueBytes`, and `storageQuotaWarning` so high-volume offline photo captures never silently crash web `localStorage`.
- **Verification:**
  - `node -c` on all 7 modified backend `.js` files: **7/7 PASS**.
  - Isolated ephemeral `SPR-40` verification (`verify_spr40.mjs`): **15/15 PASS**.
  - Dart lexer check (`dart_lexer_check.cjs`): **6/6 PASS** (including `offline_sync_service.dart`).
