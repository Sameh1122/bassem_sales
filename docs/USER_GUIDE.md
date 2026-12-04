# Bassem Sales Platform — User Guide

**Target Audience:** System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, and Maintenance Technician  
**Last Updated:** 2026-12-03

---

## Feature & Screenshot Snapshot Checklist

> [!NOTE]
> Live UI screenshots are captured from `http://localhost:5000` into `docs/screenshots/`.

| Feature | Who Uses This | Screenshot File | Status |
| :--- | :--- | :--- | :--- |
| **Login & Security Gate** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | [`01_login_screen.png`](screenshots/01_login_screen.png) | [x] Captured live from `http://localhost:5000` |
| **Self-Service Change Password Dialog** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | [`10_change_password.png`](screenshots/10_change_password.png) | [x] Captured live from `http://localhost:5000` |
| **Theme Switcher & Outdoor Field Contrast Mode** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | [`14_theme_outdoor_mode.png`](screenshots/14_theme_outdoor_mode.png) | [x] Captured live from `http://localhost:5000` |
| **Mobile Thumb-Zone Bottom Navigation** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | [`15_mobile_bottom_nav.png`](screenshots/15_mobile_bottom_nav.png) | [x] Captured live from `http://localhost:5000` |
| **`EN / عربي` Arabic RTL & WCAG AA Accessibility** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | `docs/screenshots/21_arabic_rtl_mode.png` | [ ] Pending authenticated capture |
| **Executive Command Center Dashboard** | System Owner, Regional Manager / Admin | [`22_dashboard_owner.png`](screenshots/22_dashboard_owner.png) | [x] Captured live from `http://localhost:5000` |
| **Supervisor Branch Team & Audit Review Hub** | Branch Supervisor | [`23_dashboard_supervisor.png`](screenshots/23_dashboard_supervisor.png) | [x] Captured live from `http://localhost:5000` |
| **Field Rep "My Day" Hero Card & Priority Action List** | Field Sales Rep | [`24_dashboard_rep_myday.png`](screenshots/24_dashboard_rep_myday.png) | [x] Captured live from `http://localhost:5000` |
| **Technician Maintenance & Scrap Work Queue** | Maintenance Technician | [`25_dashboard_technician.png`](screenshots/25_dashboard_technician.png) | [x] Captured live from `http://localhost:5000` |
| **Interactive Geospatial Map** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | [`02_map_view.png`](screenshots/02_map_view.png) | [x] Captured live from `http://localhost:5000` |
| **Map Condition Pin Mode & Legend** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | [`16_map_condition_pins.png`](screenshots/16_map_condition_pins.png) | [x] Captured live from `http://localhost:5000` |
| **Rep KPI Summary Strip & Branch Rollups** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/11_kpi_summary_strip.png` | [ ] Pending authenticated capture *(visible in `02_map_view.png`)* |
| **Customer 360 Drawer & NBA Card** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | [`12_customer_360_drawer.png`](screenshots/12_customer_360_drawer.png) | [x] Captured live from `http://localhost:5000` |
| **Smart Daily Route Planner ("Plan My Day")** | Field Sales Rep, Branch Supervisor, Regional Manager / Admin, System Owner | `docs/screenshots/13_route_planner.png` | [ ] Pending authenticated capture |
| **Geospatial Heatmaps (`Revenue` / `Density` / `Gaps`)** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/45_geospatial_heatmap_lake_explorer.png` | [ ] Pending authenticated capture |
| **Map-Lasso & Bulk Territory Rebalance** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/31_bulk_territory_rebalance.png` | [ ] Pending authenticated capture |
| **Upload & Validate (Excel/CSV)** | System Owner, Regional Manager / Admin | [`03_upload_validate.png`](screenshots/03_upload_validate.png) | [x] Captured live from `http://localhost:5000` |
| **Drag-and-Drop Upload & Errors-Only Preview** | System Owner, Regional Manager / Admin | `docs/screenshots/17_upload_dropzone_errors.png` | [ ] Pending authenticated capture |
| **Delta View Before → After Visual Diff Cards** | System Owner, Regional Manager / Admin | `docs/screenshots/19_delta_diff_cards.png` | [ ] Pending authenticated capture |
| **Universal 36+ Column Data Table** | System Owner, Regional Manager / Admin, Branch Supervisor | [`06_data_table.png`](screenshots/06_data_table.png) | [x] Captured live from `http://localhost:5000` |
| **Data Table Sticky Pinning, Density & Multi-Sort** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/18_table_pinning_multisort.png` | [ ] Pending authenticated capture *(visible in `06_data_table.png`)* |
| **Data Completeness Center & Incomplete Record Filtering** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/33_data_completeness_center.png` | [ ] Pending authenticated capture |
| **Sales Agents Management** | System Owner, Regional Manager / Admin | [`05_sales_agents.png`](screenshots/05_sales_agents.png) | [x] Captured live from `http://localhost:5000` |
| **Assign Locations** | System Owner, Regional Manager / Admin, Branch Supervisor | [`04_assign_locations.png`](screenshots/04_assign_locations.png) | [x] Captured live from `http://localhost:5000` |
| **Forms Manager (Dynamic Builder)** | System Owner, Regional Manager / Admin | [`07_forms_manager.png`](screenshots/07_forms_manager.png) | [x] Captured live from `http://localhost:5000` |
| **Offline Sync Banner & Outbox Queue** | Field Sales Rep, Maintenance Technician, Branch Supervisor, Regional Manager / Admin | `docs/screenshots/26_offline_sync_outbox.png` | [ ] Pending authenticated capture |
| **100m GPS Geofence Check-In Pill** | Field Sales Rep, Maintenance Technician, Branch Supervisor, Regional Manager / Admin | `docs/screenshots/27_geofence_checkin.png` | [ ] Pending authenticated capture |
| **Visit Responses & Review Monitor** | System Owner, Regional Manager / Admin, Branch Supervisor | [`08_visit_responses.png`](screenshots/08_visit_responses.png) | [x] Captured live from `http://localhost:5000` |
| **Audit Photo Gallery & Zoomable Lightbox** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/20_photo_lightbox.png` | [ ] Pending authenticated capture |
| **Geo-Stamped Photo Watermarks & Visual Audit PDF Export** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/28_geostamp_audit_pdf.png` | [ ] Pending authenticated capture |
| **In-Visit Order & SKU OOS/Promo Capture** | Field Sales Rep, Branch Supervisor, Regional Manager / Admin, System Owner | `docs/screenshots/42_in_visit_order_oos_promo.png` | [ ] Pending authenticated capture |
| **Automated Maintenance & Scrap SLA Ticketing Queue** | Maintenance Technician, Branch Supervisor, Regional Manager / Admin, System Owner | `docs/screenshots/29_sla_ticketing_queue.png` | [ ] Pending authenticated capture |
| **Rep Gamification Leaderboard & "Perfect Chiller" Scorecard** | Field Sales Rep, Branch Supervisor, Regional Manager / Admin, System Owner | `docs/screenshots/30_gamification_scorecards.png` | [ ] Pending authenticated capture |
| **Daily Shift Check-In/Out & EOD Settlement** | Field Sales Rep, Maintenance Technician, Branch Supervisor, Regional Manager / Admin, System Owner | `docs/screenshots/41_daily_shift_eod_settlement.png` | [ ] Pending authenticated capture |
| **360° Sales Productivity Scorecard** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/40_productivity_360_scorecard.png` | [ ] Pending authenticated capture |
| **Supervisor 1:1 Coaching Hub** | Branch Supervisor, Regional Manager / Admin, System Owner | `docs/screenshots/43_supervisor_coaching_hub.png` | [ ] Pending authenticated capture |
| **Commission Tier Engine & Rep Payout Estimator** | Field Sales Rep, Branch Supervisor, Regional Manager / Admin, System Owner | `docs/screenshots/44_commission_tier_engine.png` | [ ] Pending authenticated capture |
| **Period-over-Period Variance Waterfall & 90-Day Forecast** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/37_variance_waterfall_forecast.png` | [ ] Pending authenticated capture |
| **Global Cross-Filtering & Management by Exception Feed** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/38_cross_filter_ebm_feed.png` | [ ] Pending authenticated capture |
| **Sub-Branch District Rollups & Hierarchical Drill-Down** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/34_sub_branch_district_rollups.png` | [ ] Pending authenticated capture |
| **AI Chiller Purity, OOS & Predictive Relocation Insights** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/32_ai_purity_relocation.png` | [ ] Pending authenticated capture |
| **Medallion Data Lakehouse Summary & Self-Service Explorer** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/39_medallion_lakehouse.png` | [ ] Pending authenticated capture |
| **AI Copilot ("Ask Your Data Lake")** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/50_ai_copilot_ask_data_lake.png` | [ ] Pending authenticated capture |
| **Enterprise ERP/DMS Webhooks & Executive ROI Console** | System Owner, Regional Manager / Admin | `docs/screenshots/35_erp_webhooks_roi_console.png` | [ ] Pending authenticated capture |
| **PostgreSQL/PostGIS Multi-Tenant Migration Readiness** | System Owner, Regional Manager / Admin | `docs/screenshots/36_pg_postgis_readiness.png` | [ ] Pending authenticated capture |
| **Configurable Approval Workflow Engine & My Approvals Inbox** *(Upcoming)* | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/46_approval_workflow_inbox.png` | [ ] Upcoming feature |
| **Guided Chiller Requisition, 1-Click PO & Serialized Goods Receipt** *(Upcoming)* | System Owner, Regional Manager / Admin, Branch Supervisor, Maintenance Technician | `docs/screenshots/47_procurement_po_goods_receipt.png` | [ ] Upcoming feature |
| **Warehouse-to-Field GPS Deployment & Asset Lifecycle Governance** *(Upcoming)* | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | `docs/screenshots/48_warehouse_deployment_lifecycle.png` | [ ] Upcoming feature |
| **Zero-Training Descriptive UX (`?` Popovers, Progress Stepper & Hint Banner)** *(Upcoming)* | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | `docs/screenshots/49_descriptive_guided_ux.png` | [ ] Upcoming feature |
| **Automated WhatsApp/SMS Field Alerts & Signed Approval Bot** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | `docs/screenshots/51_whatsapp_sms_alerts_approval_bot.png` | [ ] Pending authenticated capture |
| **Smart Inventory, Warehouse Transfers & Spare-Parts Management** | System Owner, Regional Manager / Admin, Branch Supervisor, Maintenance Technician | `docs/screenshots/52_smart_inventory_transfers.png` | [ ] Pending authenticated capture |
| **Customer Credit Limits, DSO Aging & Field Collections** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/53_credit_limits_dso_collections.png` | [ ] Pending authenticated capture |
| **Trade Promotions, Rebates & Display Contract Compliance** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/54_trade_promotions_rebates.png` | [ ] Pending authenticated capture |
| **Predictive Churn Scoring & Outlet Retention Playbooks** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/55_predictive_churn_retention.png` | [ ] Pending authenticated capture |
| **Live IoT Chiller Telemetry & Cold-Chain Alerts** | System Owner, Regional Manager / Admin, Branch Supervisor, Maintenance Technician, Field Sales Rep | `docs/screenshots/56_iot_chiller_telemetry_alerts.png` | [ ] Pending authenticated capture |
| **Multi-Country / Multi-Currency & Full Arabic Localization Pack** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep, Maintenance Technician | `docs/screenshots/57_multi_country_currency_arabic_rtl.png` | [ ] Pending authenticated capture |
| **Self-Service Report Designer & Scheduled Executive Packs** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/58_self_service_report_designer.png` | [ ] Pending authenticated capture |
| **Multi-Tenant Enterprise Administration, SSO & Database Readiness** | System Owner, Regional Manager / Admin | `docs/screenshots/59_enterprise_saas_tenants_sso.png` | [ ] Pending authenticated capture |
| **Admin User & Role Management Console** | System Owner, Regional Manager / Admin | `docs/screenshots/60_admin_user_role_management.png` | [ ] Pending authenticated capture |
| **Configurable Role & Permission Matrix** | System Owner, Regional Manager / Admin | `docs/screenshots/61_role_permission_matrix.png` | [ ] Pending authenticated capture |
| **Product Catalog, Channel Price Lists & Multi-SKU Order Cart** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/62_sku_catalog_price_lists.png` | [ ] Pending authenticated capture |
| **Invoice-Level Collections, Post-Dated Cheques (PDC) & Tax Receipts** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/63_mobile_collections_pdc_invoices.png` | [ ] Pending authenticated capture |
| **Permanent Journey Plans (Day 1–6 Beats), Field KPIs, Targets & Accompanied Coaching** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/64_pjp_beat_plans_targets.png` | [ ] Pending authenticated capture |
| **Van-Sales Finished-Goods Stock, RTV Credit Notes & EOD Cash/Stock Settlement** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/65_van_stock_rtv_eod_settlement.png` | [ ] Pending authenticated capture |
| **Gross-to-Net (GTN) Waterfall, Distribution KPIs (ND%, WD%, MSL) & Chiller Contract ROI** | System Owner, Regional Manager / Admin, Branch Supervisor | `docs/screenshots/66_gtn_waterfall_distribution_kpis.png` | [ ] Pending authenticated capture |
| **Full Offline Sales Execution, Arabic Field Interface & Supervisor 3-Tab Cockpit** | System Owner, Regional Manager / Admin, Branch Supervisor, Field Sales Rep | `docs/screenshots/67_offline_sales_sync_arabic_cockpit.png` | [ ] Pending authenticated capture |
| **System Logs & Diagnostics** | System Owner | `docs/screenshots/09_system_logs.png` | [ ] Pending authenticated capture |

---

## 1. Authentication, Access Control & Workspace Preferences

### 1.1 Signing In & Self-Service Password Management
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`, `Maintenance Technician`

Open the platform in your browser (`http://localhost:5000` locally, or your deployed production URL).

![Bassem Sales Platform Login Screen](screenshots/01_login_screen.png)

1. Enter your **Work Email Address** (e.g., `admin@sales.com` or your assigned rep email).
2. Enter your **Password** (use the eye icon to toggle visibility).
3. Click **Sign In** (or press `Enter`).

**Security Protections:**
- Passwords are hashed with **PBKDF2 (100,000 iterations, SHA-512)** and unique per-user salts.
- **Brute-Force Protection:** After **5 failed login attempts**, a **5-minute lockout** is enforced per IP and account identifier.
- **Self-Service Change Password:** Admins and Owners can set or reset any user's password from the **Sales Agents** tab. In addition, any logged-in user can rotate their own password using the **Self-Service Change Password** dialog:
  1. Click **Change Password** in the top `AppBar` (desktop) or navigation `Drawer` (mobile `< 768px`).
  2. Enter your **Current Password**, **New Password**, and **Confirm New Password** (using the eye icon to toggle visibility).
  3. Ensure the new password meets complexity rules (**minimum 8 characters**, at least **1 uppercase**, **1 lowercase**, **1 digit**, and **1 special character**) and click **Update Password**.
  4. On confirmation, the new credentials take effect immediately on your next sign-in.

![Self-Service Change Password Dialog](screenshots/10_change_password.png)

### 1.2 5-Tier Sales Hierarchy & Role-Based Navigation
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`, `Maintenance Technician`

The platform enforces a **5-tier Sales Hierarchy** across all API routes and adapts navigation on both Desktop (`NavigationRail`, `>= 768px`) and Mobile (`NavigationBar` in the lower thumb zone, `< 768px`), with **`Home`** as **Tab 0** for every role:

| Role | Permissions & Data Scope | Daily Workflow | Desktop Tabs (`>= 768px`) | Mobile Bottom Bar (`< 768px`) |
| :--- | :--- | :--- | :--- | :--- |
| **1. System Owner (`owner`)** | Full global access across all branches, teams, user/role creation (including assigning `owner`), master uploads, destructive resets, and **System Logs**. | Review fleet-wide KPIs & branch performance on `Home`, monitor at-risk chillers, audit system logs, and oversee regional managers. | **9 Tabs:** `Home`, Map View, Upload & Validate, Assign Locations, Sales Agents, Data Table, Forms Manager, Visit Responses, **System Logs** | **4 Primary Tabs** (`Home`, `Map`, `Table`, `Responses`) + **`More` Sheet** (`Upload & Validate`, `Assign Locations`, `Sales Agents`, `Forms Manager`, `System Logs`, `Theme Mode`) |
| **2. Regional Manager / Admin (`regional_manager` / `admin`)** | Full operational access (`admin` tier; `regional_manager` optionally scoped to assigned `branch`/`area`). Excludes `owner`-only System Logs and destructive resets. | Track branch targets & condition breakdowns on `Home`, ingest master Excel sheets, assign territories, manage users/roles, and configure forms. | **8 Tabs:** `Home`, Map View, Upload & Validate, Assign Locations, Sales Agents, Data Table, Forms Manager, Visit Responses | **4 Primary Tabs** (`Home`, `Map`, `Table`, `Responses`) + **`More` Sheet** (`Upload & Validate`, `Assign Locations`, `Sales Agents`, `Forms Manager`, `Theme Mode`) |
| **3. Branch Supervisor (`supervisor`)** | Scoped strictly to their assigned `branch`/`area` or `team_agent_ids` across chillers, reps, assignments, and visit reviews. Cannot access `System Logs` or master `Upload & Validate`. | Sign off **Pending Audit Reviews** (`Approve` / `Flag` with feedback) on `Home`, monitor team rep coverage bars, and rebalance branch territories. | **5 Tabs:** `Home`, Map View, Assign Locations, Visit Responses, Data Table | **5 Tabs:** `Home`, `Map`, `Assign`, `Responses`, `Table` |
| **4. Field Sales Rep (`agent`)** | Strictly isolated to chillers/accounts assigned to their `agent_id` for map, list, Customer 360, route planner, and visit audit submission. | Check **My Day** KPIs & Next Stop on `Home`, launch **Start Route** (`Plan My Day`), visit outlets, and submit audit forms & photos. | **2 Tabs:** `Home`, **My Assigned Customers** (Map View) | **4 Ergonomic Tabs:** `Home`, `My Map`, `My List` (searchable assigned chiller cards), `Route` (opens Map & toggles Smart Daily Route Mode) |
| **5. Maintenance Technician (`technician`)** | Scoped to the **Maintenance Queue** (chillers in `Requires Maintenance`, `Damaged`, or `Scrap`, optionally filtered by `branch`/`area`). Can view Customer 360 and update chiller `Condition` / repair status; cannot edit sales financials, reassign reps, or manage forms/uploads. | Work through urgency-grouped **Maintenance & Scrap** cards on `Home`, navigate via Google Maps, and log repairs with **Mark Operational / Log Repair**. | **3 Tabs:** `Home` (Maintenance Queue), Work Map, Repair Log | **3 Tabs:** `Home`, `Work Map`, `Repair Log` |

![Mobile Thumb-Zone Bottom Navigation](screenshots/15_mobile_bottom_nav.png)

### 1.3 Theme Switcher & Outdoor Field Contrast Mode
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`, `Maintenance Technician`

Click the **Theme Mode** switcher icon in the top `AppBar` (or inside the mobile `More` sheet) to cycle between three persisted visual modes:
- **Dark Mode (Default):** Deep slate (`#0F172A`) and cyan (`#06B6D4`) workspace optimized for indoor/evening review.
- **Light Mode:** Clean light slate (`#F8FAFC`) surface for bright office environments.
- **Outdoor Field Contrast Mode:** Pure white (`#FFFFFF`) canvas with high-contrast dark ink (`#020617`, `>= 14:1` contrast) and deepened accents (`#0369A1`) engineered for direct sunlight legibility on field routes.

![Theme Switcher and Outdoor Field Contrast Mode](screenshots/14_theme_outdoor_mode.png)

### 1.4 `EN / عربي` Arabic RTL Toggle & WCAG AA Accessibility
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`, `Maintenance Technician`

- **Bilingual `EN / عربي` Toggle:** Switch between English (`LTR`) and Arabic (`RTL`) from the top `AppBar` (desktop) or mobile `More` sheet.
- **Directional Layout & LTR Data Protection:** Directional spacing, alignments, borders, and navigation icons mirror automatically in Arabic mode, while **Chiller Codes** (e.g., `CH-1042`), **GPS coordinates**, and **numeric KPIs** (e.g., `-12.4%`) remain locked left-to-right so values never reverse.
- **WCAG AA Accessibility & Ergonomics:**
  - All mobile icon buttons, map pins, and filter chips enforce a minimum **`44x44` touch target**, with screen-reader `Semantics` labels on interactive controls.
  - Full keyboard **`Tab` focus rings** and **`Esc` dismissal** for drawers and lightbox modals.
  - **Unified Toasts & Inline Form Validation:** Floating toast notifications (`success`, `info`, `warning`, `error`) and inline field validation with red error borders and auto-scroll to the first invalid field on submit.

> *[Screenshot Placeholder: Add `docs/screenshots/21_arabic_rtl_mode.png` showing Arabic RTL layout mode and WCAG AA accessibility controls.]*

---

## 2. Role-Tailored Home Dashboards

Upon signing in, every user lands on **`Home`**, backed by role-scoped analytics. It adapts automatically to Dark, Light, and Outdoor Field Contrast themes, supports pull-to-refresh, and honors Arabic RTL with `LTR`-locked numeric KPIs and chiller codes.

### 2.1 Executive Command Center Dashboard
**Who Uses This:** `System Owner`, `Regional Manager / Admin`

- **4 Hero KPI Cards:**
  1. **Total Assets:** Fleet-wide (or branch-filtered) chiller count across branches.
  2. **YTD Achievement %:** Mean YTD achievement (`XX.X%` or `N/A`) with color-coded target delta pill (`>= 85%` green, `65–84%` amber, `< 65%` red).
  3. **Active Visit Rate:** `Visited / Total` percentage and raw counts.
  4. **Maintenance Alerts:** Total `Requires Maintenance` + `Scrap` chillers; tapping drills directly into `Map View` pre-filtered to maintenance alerts.
- **Branch Performance Bar Chart:** Interactive bars sorted highest-to-lowest with a **`YTD Ach %` | `Visit Rate %`** segmented toggle. Tapping any branch bar filters the dashboard or drills into `Map View` for that branch.
- **Condition & Efficiency Breakdown:** Donut chart + proportional stacked bar and interactive legend with a **`Condition` (`Operational`, `Requires Maintenance`, `Scrap`, `Unspecified`) | `Efficiency` (`Performing`, `Non-Performing`, `Zero`)** toggle.
- **Chiller Watchlist:** Full-width card with an **`At-Risk` | `Top Performing`** toggle (max 5 priority rows) and a **`360° →`** button on each row to open the **Customer 360 Drawer**.

![Owner / Regional Manager Command Center Dashboard](screenshots/22_dashboard_owner.png)

### 2.2 Branch Team & Audit Review Hub
**Who Uses This:** `Branch Supervisor`

- **Branch KPI Strip:** **Branch Assets**, **Branch Visit Rate %**, **Pending Audit Reviews**, and **Branch Maint. Alerts**.
- **Pending Audit Reviews Queue:** Prioritized queue of `Pending` and `Re-opened` team visit audits showing customer, `Chiller Code`, relative timestamp, rep chip, condition badge, and up to 3 audit photo thumbnails (tap to open Lightbox), plus 1-click actions:
  - **`Approve`:** Immediately marks the audit `Accepted` with optimistic UI update and toast confirmation.
  - **`Flag`:** Opens a 1-field reason prompt (`"What needs correction?"`) and marks the audit `Re-opened`.
  - **`360°`:** Opens the **Customer 360 Drawer**.
- **Team Rep Progress & Territory Rebalance:** Rep completion bars sorted by lowest completion `%` first (`Visited / Assigned`, `Avg Ach %`, and `Re-opened` count), plus a **`Rebalance Territories`** footer button that jumps directly to `Assign Locations` pre-filtered to the supervisor's branch.

![Supervisor Branch Team & Audit Review Hub](screenshots/23_dashboard_supervisor.png)

### 2.3 Field Rep "My Day" Hero Card & Priority Action List
**Who Uses This:** `Field Sales Rep`

- **"My Day" Hero Card:** Displays your territory/branch pill, **Assigned / Visited Today / Pending** counters, a **`96x96` Completion Ring**, a **Next Stop** callout (customer, `Chiller Code`, condition, and distance in `km`), and dual 1-tap outdoor-friendly (`>= 48px`) CTAs:
  1. **`Start Route`:** Launches `My Map` with **Smart Daily Route Mode ("Plan My Day")** active.
  2. **`Log Visit`:** Opens the **Visit Audit Form** directly for the Next Stop.
- **Priority Action List:** Ordered stop cards with quick filter pills (**`All`** | **`Re-opened`** | **`Overdue`** | **`High Value`**). `Re-opened` cards display supervisor review feedback inline; each card provides **`Log`**, **`Navigate`**, and tap-to-open **`Customer 360°`**.

![Field Rep My Day Hero Card and Priority Action List](screenshots/24_dashboard_rep_myday.png)

### 2.4 Technician Maintenance & Scrap Work Queue
**Who Uses This:** `Maintenance Technician`

- **Work Summary Strip:** **Critical / Scrap**, **Requires Maintenance**, and **Repaired This Week** KPI cards.
- **Urgency-Grouped Maintenance & Scrap Queue:** Filterable by **`All Open`** · **`Critical / Scrap`** · **`Requires Maint.`** · **`Recently Serviced`**, and grouped under **`CRITICAL — SCRAP / DOWN`**, **`URGENT — REQUIRES MAINTENANCE`**, and **`RECENTLY SERVICED`** headers.
- **Work Card Actions:** Each card displays customer, `Chiller Code`, branch, serial ID, last reported issue note, condition badge, live GPS distance, and days since flagged, with 3 actions:
  1. **`Mark Operational / Log Repair`:** Opens the streamlined **Repair Log Modal** (status toggle: `Operational`, `Requires Follow-up`, or `Confirm Scrap` + repair notes + optional photo upload) with 1-tap submit, toast confirmation, and instant queue/KPI refresh.
  2. **`Navigate`:** Deep-links to Google Maps driving directions (`lat,lng`).
  3. **`360°`:** Opens the **Customer 360 Drawer** for full chiller history and past audit photos.

![Technician Maintenance & Scrap Work Queue](screenshots/25_dashboard_technician.png)

---

## 3. Interactive Geospatial Map & Territory Execution

### 3.1 Interactive Chiller Map & Condition Pin Mode
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`, `Maintenance Technician`

The interactive **OpenStreetMap / Leaflet** canvas (`Map View`, `My Assigned Customers`, or `Work Map`) plots every chiller with valid GPS coordinates:
- **Pin Color Mode Toggle (`Efficiency` | `Condition`):** Switch the top-left map control between **Efficiency** (`Performing` / `Non-Performing` / `Zero`) and **Condition** mode. In **Condition** mode, pins use dual-signal color + inner icons (`Operational` = Emerald check, `Requires Maintenance` = Orange wrench/build, `Scrap` = Rose red danger, `Unspecified` = Slate `?`), the floating legend updates dynamically, and a quick **Condition** filter chip isolates maintenance/scrap chillers in one tap.
- **Visit Completion State:** Pins dynamically turn **Green** once a field visit audit form is submitted for that chiller.
- **My Location & Canvas Controls:** Click **My Location** to center the map on your current browser GPS position, or use minimize/maximize controls for full-screen territory review.
- **Pin Details & Actions:** Click any marker pin to inspect customer/chiller details, open directions, or launch an assigned **Visit Audit Form**.

![Interactive Geospatial Map](screenshots/02_map_view.png)

![Map Condition Pin Mode and Dynamic Legend](screenshots/16_map_condition_pins.png)

### 3.2 Rep KPI Summary Strip & Branch Rollups
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`

Positioned at the top of the Map / Data Table workspace (horizontal cards on desktop, compact 2x2 grid on mobile `< 768px`), the **Rep KPI Summary Strip** provides live execution metrics:
- **Field Sales Rep View:** Strictly scoped to your assigned chillers (**Assigned Chillers**, **Visited This Month**, **Pending Audits**, **Avg Achievement %**).
- **Leader / Supervisor View:** Displays fleet-wide or branch-scoped totals for the same 4 KPIs plus a **Branch Target Rollup** selector/popover grouped by `Branch`.
- **Interactive Filtering:** Click **Visited This Month** or **Pending Audits** to filter the active Map / Data Table view to matching chillers (click the active-filter chip to reset).

> *[Screenshot Placeholder: Add `docs/screenshots/11_kpi_summary_strip.png` showing the Rep KPI Summary Strip and Branch Rollup popover.]*

### 3.3 Customer 360 Drawer & Next Best Action (NBA) Card
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`, `Maintenance Technician`

Clicking any chiller pin on the map (or any row in the `Data Table`) opens the **Customer 360 Drawer** (slide-over panel on desktop, bottom sheet on mobile):
- **Asset Profile:** Outlet/Customer Name, `Chiller Code`, `Branch`, `Condition`, `Month Ach. Status`, serial metadata, and assigned rep.
- **Financial Velocity:** 12-month (`Jan–Dec`) invoice sparkline trendline, `YTD` total, and month-over-month (MoM) delta `%`.
- **Next Best Action (NBA) Guided Selling Card:** Rule-based prompt prioritizing the highest-value action for the store (e.g., *Log Service / Maintenance Ticket* if `Requires Maintenance`/`Damaged`; *Pitch Restock / Promo* if MoM invoice dropped `> 20%`; *Complete Monthly Visit Audit* if unvisited/re-opened; or *Reinforce Relationship & Check POSM*).
- **Visit History & Quick Actions:** Chronological past audit responses with photo thumbnails, plus one-tap **Start / Open Audit Form** and **Get Directions**.

![Customer 360 Drawer and Next Best Action Card](screenshots/12_customer_360_drawer.png)

### 3.4 Smart Daily Route Planner ("Plan My Day")
**Who Uses This:** `Field Sales Rep`, `Branch Supervisor`, `Regional Manager / Admin`, `System Owner`

Click **Plan My Day** on the `Map View` / `My Assigned Customers` toolbar to sequence daily store visits:
1. **Priority & Proximity Sequencing:** Automatically filters assigned chillers with valid GPS coordinates, prioritizes urgent stops (unvisited this month, `Re-opened` audits, `Requires Maintenance`, or underperforming), and orders them by shortest path from your current GPS location (or territory centroid if geolocation is unavailable).
2. **Interactive Stop Selection:** Toggle individual chillers in or out of today's route (default up to 10 stops, max 25) and view updated total estimated distance (`km`). Chillers missing GPS coordinates are clearly reported as excluded.
3. **Map Polyline & Google Maps Handoff:** Displays numbered route pins (`1, 2, 3...`) connected by a polyline on the map. Click **Start Navigation (Google Maps)** for multi-stop turn-by-turn directions, or click **Navigate** on any individual stop.

> *[Screenshot Placeholder: Add `docs/screenshots/13_route_planner.png` showing the Smart Daily Route Planner panel and numbered map polyline.]*

### 3.5 Geospatial Heatmaps (`Revenue` | `Density` | `Gaps`)
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`

- **Map Heatmap Overlay (`GET /api/analytics/heatmap`):** Toggle the **Heatmap Overlay** on `Map View` and switch between **`Revenue`**, **`Density`**, and **`Gaps`** (unvisited, maintenance-pending, or underperforming assets).
- Aggregates valid chiller coordinates into deterministic `0.01°` (`~1.1 km`) grid cells with normalized intensity (`0..1`) and a semantic color legend, strictly respecting caller RBAC and branch/territory isolation.

> *[Screenshot Placeholder: Add `docs/screenshots/45_geospatial_heatmap_lake_explorer.png` showing the Geospatial Heatmap overlay and Data Lake Explorer.]*

### 3.6 Map-Lasso & Bulk Territory Rebalance
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`

Rebalance territories in seconds without editing chillers one by one:
- **Map-Lasso & Multi-Select (`Map View`):** Toggle **Rebalance / Lasso Select** on the map toolbar to draw a freehand polygon/lasso around a cluster of pins (or multi-select pins) and highlight all chillers inside the boundary.
- **Before → After Workload Preview:** Before confirming, the rebalance sheet previews the selected chiller count and each affected rep's **Before → After** chiller count (e.g., `Rep A: 48 → 35`, `Rep B: 22 → 35`) alongside a target **Sales Rep** selector (or **Bulk Unassign**).
- **Scoped Guardrails & Audit Log:** Branch Supervisor selections and target reps are strictly scoped to their assigned branch/team, and every bulk rebalance logs an atomic audit trail entry in **`System Logs`**.

> *[Screenshot Placeholder: Add `docs/screenshots/31_bulk_territory_rebalance.png` showing Map-Lasso selection and the Before → After workload preview sheet.]*

---

## 4. Master Data Ingestion, Data Table & Completeness

### 4.1 Drag-and-Drop Excel / CSV Upload & Validation
**Who Uses This:** `System Owner`, `Regional Manager / Admin`

1. **Drag & Drop or Browse (`Upload & Validate` Tab):** Drag a `.xlsx`, `.xls`, or `.csv` file (up to **25 MB**) onto the interactive **Dropzone** (or click to browse files / use **Quick Load Sample Excel**). The dropzone highlights cyan on drag-over, green on valid drop, and red if an unsupported extension is dropped.
2. **Staged Upload & Validation Preview:** The platform tracks progress (`1. Uploading` → `2. Validating Columns` → `3. Ready for UPSERT`), extracts all **36+ dynamic FMCG columns** (e.g., `Branch`, `Chiller Code`, `Condition`, `Jan–Dec Invoice`, `YTD`, `Month Ach. Status`, GPS coordinates), and displays 4 validation summary cards (`Uploaded File`, `Total Rows`, `Valid Rows`, `Incomplete / Missing`).
3. **Errors-Only Preview Filter:** Use the **`All Rows` | `Errors Only`** toggle above the preview table to isolate failing or incomplete rows before clicking **Confirm Ingestion**.

![Upload & Validate Preview Screen](screenshots/03_upload_validate.png)

> *[Screenshot Placeholder: Add `docs/screenshots/17_upload_dropzone_errors.png` showing the Drag-and-Drop Upload Dropzone and Errors-Only validation preview.]*

### 4.2 Data Safety & Immutable Batch History
**Who Uses This:** `System Owner`, `Regional Manager / Admin`

- **Incremental `UPSERT` Mode Only:** All uploads perform an incremental `UPSERT` so existing chiller records and assignments are never accidentally wiped by a partial sheet.
- **DDE / Formula Injection Protection:** Leading formula characters (`=`, `+`, `-`, `@`) are neutralized during ingestion to prevent spreadsheet execution exploits.
- **Immutable Batch History:** Every confirmed upload creates an immutable historical batch snapshot. Individual batch deletion is permanently disabled (`403 Forbidden`) to preserve audit integrity. Full dataset resets are restricted to `owner`/`admin`.

### 4.3 Delta View `Before → After` Visual Diff Cards
**Who Uses This:** `System Owner`, `Regional Manager / Admin`

When comparing batch updates in the **Delta View**, changes are presented as structured **Visual Diff Cards**:
- **Card Header:** Displays `Chiller Code`, `Customer Name`, and a color-coded Change Type pill (`Added`, `Removed`, or `Modified`).
- **Side-by-Side `Before → After` Field Diff Pills:** Highlights changes across `Condition` (e.g., `Operational → Requires Maintenance`), `Efficiency` (`Non-Performing → Performing`), and numeric `YTD Invoice` deltas (amount and `%`).
- **Quick Action:** Click **Open 360°** on any diff card to open the **Customer 360 Drawer** and inspect the chiller's full history.

> *[Screenshot Placeholder: Add `docs/screenshots/19_delta_diff_cards.png` showing the Delta View Before → After Visual Diff Cards.]*

### 4.4 Universal 36+ Column Data Table, Pinning & Multi-Sort
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`

1. **Universal Omni-Search (`Data Table` Tab):** Type any keyword (chiller code, customer name, branch, serial number, phone, etc.) into the global search bar to filter across all **36+ columns** simultaneously.
2. **Per-Column Interactive Filters:** Click any column header filter icon to open a filter dialog featuring text search within that column and **Value-Frequency Chips** displaying distinct values and their occurrence counts.
3. **Sticky Left Column Pinning:** `360° Action + Chiller Code + Customer Name` stay frozen on the left with a `2px` cyan boundary while you scroll horizontally across the remaining 36+ columns, synchronized vertically.
4. **Row Density Toggle:** Switch between **`Compact`** (`36px` row height), **`Standard`** (`48px`), and **`Comfortable`** (`60px` with wrapped address); your preference persists across sessions.
5. **3-Level Multi-Sort:** Click a column header to set/toggle the primary sort, and use **`Shift + Click`** (desktop) or **`+ Sort`** in the column header menu (mobile/touch) to stack up to **3 sort levels** (`Primary`, `Secondary`, `Tertiary`) with numeric-aware sorting for `Jan–Dec` and `YTD`.

![Universal 36+ Column Data Table](screenshots/06_data_table.png)

> *[Screenshot Placeholder: Add `docs/screenshots/18_table_pinning_multisort.png` for a dedicated closeup of sticky column pinning, Row Density toggle, and 3-level Multi-Sort.]*

### 4.5 Data Completeness Center & Incomplete Record Filtering
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`

Keep master chiller datasets clean and actionable across all 36+ columns:
- **Fleet & Branch Completeness Scorecard (`Home` Dashboard):** Tracks overall **Data Completeness %** and per-dimension gap counts across **Valid GPS (`lat`/`lng`)**, **Assigned Rep**, **Chiller Condition**, **Serial / Asset Metadata**, and **Financial / Branch-District Mapping**.
- **1-Click Incomplete Record Filtering (`Data Table` & `Map View`):** Click any missing-dimension pill (e.g., `Missing GPS`, `Unassigned`, `Unspecified Condition`, `Missing Serial`)—or toggle **`Incomplete Only`** in **`Data Table`**—to isolate incomplete records with highlighted missing-cell indicators, perform inline remediation, or export the filtered subset to CSV/Excel.

> *[Screenshot Placeholder: Add `docs/screenshots/33_data_completeness_center.png` showing the Data Completeness Center scorecard and Incomplete Only filtering.]*

---

## 5. Territory Assignments & Sales Rep Management

### 5.1 Managing Sales Reps (`Sales Agents` Tab)
**Who Uses This:** `System Owner`, `Regional Manager / Admin`

- **Create / Edit / Delete Reps:** Maintain each representative's name, assigned **Territory / Area**, phone number, role, and login email.
- **Set / Reset Login Password:** Click **Set / Reset Login Password** on a rep card to provision or rotate their login credentials (enforcing strict password complexity).
- **Assigned Count Badge:** Each rep card displays their current `assigned_count` of chillers.

![Sales Agents Management](screenshots/05_sales_agents.png)

### 5.2 Assigning & Reassigning Locations (`Assign Locations` Tab)
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`

1. Filter the paginated location list by **All**, **Assigned Only**, or **Unassigned** accounts, or search by customer/chiller code.
2. **Single Assignment:** Click **Assign Agent** (or **Reassign**) on any row, choose the target sales rep, and confirm. Click the unassign icon to remove an assignment.
3. **Bulk Assignment:** Check multiple rows and click **Assign Selected (N)** to assign an entire batch of locations to a sales rep in one operation.

![Assign Locations Table](screenshots/04_assign_locations.png)

---

## 6. Field Visit Audits, Offline Resilience & In-Visit Orders

### 6.1 Dynamic Form Builder (`Forms Manager` Tab)
**Who Uses This:** `System Owner`, `Regional Manager / Admin`

1. Create custom visit audit forms with any combination of field types:
   - **`text`**: Short or multi-line observations, serial number checks, or numeric readings (e.g., chiller temperature).
   - **`choose`**: Single-select dropdowns/chips (e.g., hygiene rating, operational condition).
   - **`attachments`**: Camera/photo or file uploads (e.g., chiller front and condition photos).
2. Assign each form **globally** to all sales reps or **individually** to selected reps.

![Dynamic Form Builder](screenshots/07_forms_manager.png)

### 6.2 Submitting a Field Visit & 100m GPS Geofence Check-In
**Who Uses This:** `Field Sales Rep`, `Maintenance Technician`, `Branch Supervisor`, `Regional Manager / Admin`

1. On **My Assigned Customers** (or `Map View`), tap an assigned chiller pin and open the assigned audit form.
2. **100m GPS Geofence Check-In Pill:** The form evaluates live GPS proximity against the registered chiller coordinates:
   - **`Within 100m ✓`** *(Green)*: Your live GPS is `<= 100m` from the chiller pin.
   - **`Outside Geofence — Xm`** *(Amber)*: Your live GPS is `> 100m` away. A non-blocking note reminds you that you can still submit—the exact distance is logged for supervisor review.
   - **`Checking GPS...`** / **`GPS Unavailable`**: Acquiring coordinates or location permission denied (`Retry` available).
3. Complete all required fields, attach on-site photos, and click **Submit**. Upon submission, the chiller pin updates to a **Green completed visit state**.

> *[Screenshot Placeholder: Add `docs/screenshots/27_geofence_checkin.png` showing the 100m GPS Geofence Check-In pill inside the Visit Audit Form and Dashboard stop cards.]*

### 6.3 Offline Sync Banner & Outbox Queue
**Who Uses This:** `Field Sales Rep`, `Maintenance Technician`, `Branch Supervisor`, `Regional Manager / Admin`

Continue logging visit audits and chiller condition updates even in zero-signal retail backrooms or rural routes:
- **Incremental Delta Sync:** On sign-in and reconnect, the app pulls only records updated since the last sync cursor, scoped strictly to your role and territory.
- **`OfflineSyncBanner` Placement & States:** Slim status strip docked at the top of the content pane (desktop) or directly above the bottom navigation bar (mobile), auto-hiding when online with an empty outbox. Displays clear states for **`Offline — Visits will save to device queue`**, **`Offline — N queued audit(s)`**, **`Online — N queued audit(s) ready`** (**`Sync Now`**), **`Syncing audit i of N...`**, and **`Sync paused — K audit(s) need attention`** (**`Resolve / Retry`**).
- **Outbox Queue Management:** Tap **`View Queue`** or **`Sync All`** to flush up to 50 operations per batch with idempotency keys preventing duplicate submissions, or retry/discard individual items.

> *[Screenshot Placeholder: Add `docs/screenshots/26_offline_sync_outbox.png` showing the Offline Sync Banner and Outbox Queue Sheet.]*

### 6.4 Reviewing Visits, Geo-Stamped Photo Lightbox & Audit PDF Export
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`

- **Inspect & Review (`Visit Responses` Tab):** Leaders and Supervisors inspect all submitted field visit audits, including form answers and uploaded photos, and can **Approve** verified visits or **Re-open** an audit with feedback so the rep can correct and resubmit.
- **Geo-Stamped Photo Gallery & Zoomable Lightbox (`1x–4x`):** Both `Visit Responses` and `Customer 360 Drawer` render thumbnails with `Photo N/M`, timestamp, and `GPS Verified` dot badges. Tap any photo to open the full-screen lightbox with pinch/scroll zoom (`1x–4x`), Left/Right navigation, `Esc` to close, watermark metadata (`Chiller Code`, `Condition`, `Geofence`, `Timestamp · Rep Name`, `Lat, Lng`), **`Open in Maps`**, and **Download**.
- **1-Click Visual Audit PDF Export:** Available from `Visit Responses` and `Customer 360 Drawer` to generate a print-optimized A4 audit dossier containing audit status, GPS check-in verification, Q&A table, geo-stamped photo evidence, and supervisor review decision.

![Visit Responses & Review Monitor](screenshots/08_visit_responses.png)

> *[Screenshot Placeholder: Add `docs/screenshots/20_photo_lightbox.png` showing the Audit Photo Gallery and zoomable Lightbox.]*

> *[Screenshot Placeholder: Add `docs/screenshots/28_geostamp_audit_pdf.png` showing geo-stamped photo watermarks and the Export Visual Audit PDF action.]*

### 6.5 In-Visit Replenishment Orders, SKU OOS & Promo Compliance
**Who Uses This:** `Field Sales Rep`, `Branch Supervisor`, `Regional Manager / Admin`, `System Owner`

Unify commercial order-taking with physical chiller audits:
- **Embedded Visit Flow (`FormFillerDialog` & `Customer 360`):** Record **Line-Item SKU Orders** (quantity + unit price with server-computed `totalAmount`), **Out-of-Stock (OOS) Flags** (feeding recurring stockouts into the Management by Exception feed), and **POSM / Promo Compliance** (status, notes, photo proof).
- **Lakehouse & Offline Integration:** Every submitted order updates `strikeRatePct` and `revenuePerVisit` in rep productivity scorecards, and queues safely in the Offline Outbox when offline.

> *[Screenshot Placeholder: Add `docs/screenshots/42_in_visit_order_oos_promo.png` showing the in-visit Replenishment Order, SKU OOS flags, and POSM/Promo compliance capture flow.]*

---

## 7. Service Operations, Workforce Productivity & Coaching

### 7.1 Automated Maintenance & Scrap SLA Ticketing
**Who Uses This:** `Maintenance Technician`, `Branch Supervisor`, `Regional Manager / Admin`, `System Owner` *(read-only status for `Field Sales Rep`)*

When any chiller is flagged as **`Requires Maintenance`**, **`Damaged`**, or **`Scrap`**, the platform automatically opens and tracks a service ticket with live SLA timers:
- **SLA Targets:** **24-hour** resolution target for `Scrap` / `Damaged` (Critical); **48-hour** target for `Requires Maintenance` (Urgent).
- **Automated Escalation:** Breached tickets escalate (`L1 → Branch Supervisor`, `L2 → Regional Manager / Admin`) and surface in the **SLA Escalation Queue**.
- **Technician Resolution & MTTR:** Technicians **`Acknowledge`** (`In Progress`), attach repair notes/photos, and **`Resolve`** tickets (marking `Operational` or confirming `Scrap`), automatically recording Mean Time to Repair (**MTTR**).

> *[Screenshot Placeholder: Add `docs/screenshots/29_sla_ticketing_queue.png` showing the Automated Maintenance & Scrap SLA Ticketing Queue and escalation badges.]*

### 7.2 Rep Gamification & "Perfect Chiller" Scorecards
**Who Uses This:** `Field Sales Rep`, `Branch Supervisor`, `Regional Manager / Admin`, `System Owner`

- **"Perfect Chiller" Composite Score (`0–100`):** Calculated across 4 pillars—**Physical Condition (`30 pts`)**, **Visit Compliance (`30 pts`)**, **On-Site Geofence & Photo Verification (`20 pts`)**, and **Commercial Performance (`20 pts`)**. Chillers scoring `>= 90` display the **`Perfect Chiller ★`** badge in `Customer 360` and Dashboard stop cards.
- **Rep Visit Streaks, Badges & Leaderboard:** Tracks consecutive active visit days, monthly Perfect Chiller counts, milestone badges (`On-Site Pro`, `Zero Re-opens`, `7-Day Streak`), and branch-scoped peer leaderboards.

> *[Screenshot Placeholder: Add `docs/screenshots/30_gamification_scorecards.png` showing the Rep Gamification Leaderboard and "Perfect Chiller" Scorecard breakdown.]*

### 7.3 Daily Shift Check-In/Out & EOD Settlement
**Who Uses This:** `Field Sales Rep`, `Maintenance Technician`, `Branch Supervisor`, `Regional Manager / Admin`, `System Owner`

- **Morning Shift Check-In:** Field Sales Reps and Maintenance Technicians start their daily shift from `Home`, recording timestamp, optional GPS, starting `odometerKm`, and notes (duplicate starts on the same day are blocked).
- **End-of-Day (EOD) Settlement:** Closing an active shift generates an automatic **`eodSummary`** containing **Shift Duration**, **Distance Traveled**, **Visits Completed Today**, and **Geofence Compliance Today %**.
- **Monitoring:** Reps and Technicians review their own shift history; Supervisors and Admins monitor active vs. completed shifts across their authorized branch or fleet.

> *[Screenshot Placeholder: Add `docs/screenshots/41_daily_shift_eod_settlement.png` showing the Daily Shift Check-In/Out card, active shift status, and EOD Settlement summary.]*

### 7.4 360° Sales Productivity Scorecard
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`

- **Composite `0–100` Productivity Score:** Combines **Route Adherence % (`35%`)**, **Strike Rate % (`25%`)**, **Geofence Compliance % (`25%`)**, and **Daily Shift Status (`15%`)** alongside Planned vs. Actual Visits, Revenue per Visit, Avg Minutes per Visit, and Coaching Count.
- **Role-Scoped Visibility:** Reps view their own personal scorecard; Supervisors view scorecards scoped to their branch; Leaders view fleet-wide scorecards and branch rollups.

> *[Screenshot Placeholder: Add `docs/screenshots/40_productivity_360_scorecard.png` showing the 360° Sales Productivity Scorecard.]*

### 7.5 Supervisor 1:1 Coaching Hub & Commission Tier Engine
**Who Uses This:** `Branch Supervisor`, `Regional Manager / Admin`, `System Owner`, `Field Sales Rep` *(Coaching Hub write access for Supervisors & Leaders; Payout Estimator visible to Reps for own breakdown)*

- **Supervisor 1:1 Coaching Hub:** Supervisors and Leaders log structured ride-along or audit-review coaching notes (`agentId`, `topic`, `observation`, `actionItem`, `dueDate`) and track **30-Day Coaching Uplift** (`Post-Coaching 30-Day Productivity Score − Pre-Coaching Baseline`).
- **Commission Tier Engine & Rep Payout Estimator:** Evaluates monthly quota attainment brackets (`< 80%`: `0x`, `80–99.9%`: `1.0x`, `100–114.9%`: `1.25x`, `>= 115%`: `1.5x`) modulated by the **Geofence Compliance Gate (`>= 85%`)**.

> *[Screenshot Placeholder: Add `docs/screenshots/43_supervisor_coaching_hub.png` showing the Supervisor 1:1 Coaching Hub and Coaching Uplift metrics.]*

> *[Screenshot Placeholder: Add `docs/screenshots/44_commission_tier_engine.png` showing the Commission Tier Engine and Rep Payout Estimator.]*

---

## 8. Executive BI Control Tower & Data Lakehouse

### 8.1 Control Tower Modes, Variance Waterfall & 90-Day Forecast
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`

- **Control Tower Mode Switcher:** Switch `Home` between **`Executive`**, **`Commercial 360°`**, **`Asset Lifecycle 360°`**, and **`Workforce 360°`** views.
- **Period-over-Period Variance (`MoM` | `QoQ` | `YoY`):** Compare current-period performance against prior periods with a **Pace-to-Goal Status Pill** (`On Track`, `At Risk`, `Behind Pace`) and a **Mini Waterfall Bridge** (`Prior` → `+ Expansion` → `- Contraction` → `Current`).
- **90-Day Projected Attainment Chart:** Plots historical actuals (`-90d` to `TODAY`), dashed `Quota (100%)`, projected run-rate (`+30d`, `+60d`, `+90d`), and shaded `P10–P90` Confidence Band with interactive scrub/tap inspection.

> *[Screenshot Placeholder: Add `docs/screenshots/37_variance_waterfall_forecast.png` showing the Control Tower Mode Switcher, Variance Waterfall, and 90-Day Forecast chart.]*

### 8.2 Global Cross-Filtering & Management by Exception (EBM) Feed
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`

- **Bidirectional Global Cross-Filtering:** Click any **Branch** bar, **District** row, or **Condition / Efficiency** slice to filter every KPI card, variance chart, exception feed, and rollup simultaneously. Use the sticky filter pill bar to **`Open in Map`**, **`Open in Table`**, or **`Clear All`**.
- **Ranked Management by Exception (EBM) Feed:** Surfaces high-impact anomalies filtered by **`All` | `Critical` | `Warning` | `Watch`** (e.g., `>20% MoM revenue drop`, `SLA breached >48h`, `Ghost Chiller`, `Missing GPS`) with 1-click **`Investigate 360°`**, **`Assign`**, and **`Create Ticket`** actions.

> *[Screenshot Placeholder: Add `docs/screenshots/38_cross_filter_ebm_feed.png` showing active cross-filter pills and the Management by Exception (EBM) feed.]*

### 8.3 Sub-Branch District Rollups
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`

- **Hierarchical Branch → Sub-Branch / District Drill-Down:** Expand any `Branch` row in the Branch Performance table to inspect nested **Sub-Branch / District** rollups (**Chiller Count**, **Assigned %**, **Visited This Month %**, **Avg Achievement %**, **YTD Revenue**, and **Maintenance Alerts**), and click any row to drill into `Map View` or `Data Table` pre-filtered to that district.

> *[Screenshot Placeholder: Add `docs/screenshots/34_sub_branch_district_rollups.png` showing expandable Branch → Sub-Branch District rollups.]*

### 8.4 AI Chiller Purity, OOS & Predictive Relocation Insights
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep` *(Relocation Watchlist & Approve/Dismiss for Leaders & Supervisors; Purity/OOS badges visible in audits & Customer 360)*

- **AI Vision Audit Analysis:** Evaluates submitted audit photos for **Shelf Purity %**, **Out-of-Stock (OOS) Alerts**, **POSM / Branding Compliance**, and **Image Blur / Quality**.
- **Predictive Chiller Relocation Engine ("Ghost Chiller" Detection):** Identifies `Operational` chillers with persistently low/declining `YTD` sales and ranks nearby high-potential candidate outlets within the same `Branch` / `District`.

> *[Screenshot Placeholder: Add `docs/screenshots/32_ai_purity_relocation.png` showing AI Chiller Purity/OOS badges and Predictive Relocation Watchlist insights.]*

### 8.5 Medallion Data Lakehouse (`Bronze → Silver → Gold`) & Self-Service Data Lake Explorer
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor` *(On-demand materialization restricted to `System Owner` and `Regional Manager / Admin`)*

- **Medallion Architecture:** Combines an immutable **Bronze** event log, cleansed **Silver** master entities (`master_outlets`, `master_chillers`, `master_reps`), and pre-aggregated **Gold** 360° marts (`gold_rep_productivity`, `gold_branch_performance`, `gold_asset_lifecycle`).
- **Self-Service Data Lake Explorer:** Select a Gold mart, pick columns from governed allowlists, apply filters/sorting, preview results (branch-scoped for Supervisors), export to **CSV / JSON**, or save preset views for recurring executive digests.

> *[Screenshot Placeholder: Add `docs/screenshots/39_medallion_lakehouse.png` showing the Medallion Data Lakehouse summary and materialization controls.]*

### 8.6 Enterprise ERP/DMS Webhooks, Executive ROI Console & Multi-Tenant Diagnostics
**Who Uses This:** `System Owner`, `Regional Manager / Admin`

- **ERP/DMS Webhooks:** Register, toggle, rotate HMAC-SHA256 signing secrets for, and test-fire outbound webhooks on lifecycle events (`batch.uploaded`, `visit.submitted`, `ticket.created`, `ticket.resolved`, `relocation.approved`, `restock.triggered`) with full delivery logs.
- **Executive ROI & Fleet Depreciation Console:** Evaluates **Estimated Asset Cost / Depreciation**, **Maintenance Cost-to-Serve**, **YTD Revenue & Net Contribution**, **Payback Period (Months)**, and **Branch Asset Health Index**.
- **PostgreSQL/PostGIS Multi-Tenant Readiness:** Inspect active storage mode, `tenant_id` isolation context, and spatial parity pre-flight checks inside System Diagnostics.

> *[Screenshot Placeholder: Add `docs/screenshots/35_erp_webhooks_roi_console.png` showing ERP/DMS webhook subscriptions and the Executive ROI Console.]*

> *[Screenshot Placeholder: Add `docs/screenshots/36_pg_postgis_readiness.png` showing multi-tenant diagnostics and PostGIS spatial parity checks.]*

### 8.7 AI Copilot ("Ask Your Data Lake")
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`

Query the governed Bronze/Silver/Gold Data Lakehouse in plain English or Arabic without building manual filters or waiting on ad-hoc analyst reports:
- **Conversational `"Ask Bassem AI"` Drawer:** Open the slide-over Copilot panel from `Home` (bottom sheet on mobile) and ask natural-language questions (e.g., *"Which Cairo branches dropped >15% MoM on chiller ROI?"*, *"Show top 10 overdue maintenance tickets this week"*, or *"Who are my top 5 reps by strike rate?"*).
- **Role-Scoped, Read-Only Governance:** Every question is translated into a deterministic, allowlisted query over governed Gold and Silver marts with automatic branch/team scoping—ensuring Branch Supervisors see only their authorized scope with zero cross-branch data exposure.
- **Inline Charts, Lineage Citations & 1-Click Actions:** Answers display KPI callouts, ranked tables, or trend visuals alongside **"Data Lineage & Filters Used"** citation pills (mart source, freshness timestamp, and applied filters), plus 1-click **`Open in BI Canvas`** and **`Export CSV`** buttons.
- **Role Prompt Starters & Pinned Briefings:** Pick from curated role-specific prompt chips or pin recurring Q&A cards to your **Saved Briefings** for weekly leadership reviews, with full Dark, Light, Outdoor, and Arabic RTL support.

> *[Screenshot Placeholder: Add `docs/screenshots/50_ai_copilot_ask_data_lake.png` showing the "Ask Bassem AI" Copilot drawer with inline charts, lineage citations, and prompt starters.]*

---

## 9. Asset Procurement, Approval Workflows & Guided Descriptive UX *(Upcoming)*

### 9.1 Configurable Approval Workflow Engine & My Approvals Inbox
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`

- **No-Code `If → Then` Rule Builder:** Configure approval routing by **Total Amount**, **Branch / Region**, **Request Type** (Chiller Procurement, Cross-Branch Relocation, Scrap Write-Off, Budget Override), and **Requester Role** using Serial, Parallel, or FYI stages.
- **My Approvals Inbox & SLA Countdowns:** Approvers review pending requests in a unified inbox with live Business-Hours SLA countdown badges (e.g., `"14h left"`), auto-escalation on breach, and 1-click **Approve / Reject / Request Info** actions.
- **Out-of-Office Proxy Delegation & Bronze Audit Trail:** Configure date-bounded proxy delegation (with built-in self-approval blocking) while every submission, rule match, and decision is recorded in an immutable Bronze audit log.

> *[Screenshot Placeholder: Add `docs/screenshots/46_approval_workflow_inbox.png` showing the Configurable Approval Workflow rules and My Approvals Inbox.]*

### 9.2 Guided Chiller Requisition, 1-Click PO & Serialized Goods Receipt
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Maintenance Technician`

- **3-Step "New Chiller Request" Wizard:** Guided requisition flow (*1. Select Chillers → 2. Justification & Budget → 3. Review & Submit*) with live branch budget-remaining checks and plain-English labels.
- **1-Click Purchase Order (PO):** Automatically converts approved requisitions into branded Purchase Orders, locking committed CapEx against branch budgets and tracking vendor delivery SLAs.
- **Mobile Goods Receipt & QR/Barcode Serial Tagging:** Enforces QR/Barcode serial scanning and arrival condition photos during warehouse receiving—automatically minting each chiller's unique **Asset Passport**.

> *[Screenshot Placeholder: Add `docs/screenshots/47_procurement_po_goods_receipt.png` showing the Guided Chiller Request Wizard, PO conversion, and serialized Goods Receipt.]*

### 9.3 Warehouse-to-Field GPS Deployment & Asset Lifecycle Governance
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`, `Maintenance Technician`

- **Warehouse Staging Pool:** View serialized chillers ready for deployment by branch warehouse, model, and days-in-storage aging alerts.
- **GPS / Outlet Deployment Binding:** Assign a serialized chiller to a specific retail outlet GPS and Sales Rep territory with installation photo sign-off—activating CapEx depreciation and turning the pin live on the map.
- **Controlled Relocation & Scrap Write-Off:** Manage store-to-store relocations (preserving full `SCD Type 2` location history) and photo-verified Scrap / Write-Off requests with approval routing based on remaining Net Book Value.

> *[Screenshot Placeholder: Add `docs/screenshots/48_warehouse_deployment_lifecycle.png` showing the Warehouse Staging Pool, GPS Deployment binding, and Asset Lifecycle Governance.]*

### 9.4 Zero-Training Descriptive UX (`?` KPI Popovers, 5-Step Progress Stepper & Contextual Hints)
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`, `Maintenance Technician`

- **`"?"` KPI Popovers:** Inline `(?)` explainers next to every KPI, budget check, and decision point showing plain-English definitions, formulas, and *"Why am I seeing this?"* context.
- **5-Step `WorkflowProgressStepper` ("Track Like a Package"):** Visual timeline banner showing exact progress (*Requisition → Approval → Purchase Order → Goods Receipt → Field Deployment*), current owner, rule rationale, and SLA countdown.
- **`ContextualHintBanner`:** Role-aware, plain-English guidance banners across procurement, approval, and field screens so any team member can complete complex workflows in under 60 seconds with zero external training—fully localized in English and Arabic (`RTL`).

> *[Screenshot Placeholder: Add `docs/screenshots/49_descriptive_guided_ux.png` showing `(?)` KPI Popovers, the 5-step WorkflowProgressStepper, and ContextualHintBanner.]*

### 9.5 Automated WhatsApp/SMS Field Alerts & Signed Approval Bot
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`, `Maintenance Technician` *(Targeted Broadcast Announcements restricted to `System Owner` and `Regional Manager / Admin`)*

Keep field teams and approvers moving in real time without constant app polling:
- **Automated Field Alerts & SMS Fallback:** Sends instant WhatsApp Business alerts—with automatic **SMS fallback** if WhatsApp is undelivered—for **SLA Breaches (`>24h` / `>48h`)**, **Re-opened Visit Audits**, **Urgent Maintenance Dispatches**, **Morning `"My Day"` Route Summaries**, and **Pending Approval Requests**, with full delivery status tracking.
- **Interactive 1-Tap Signed WhatsApp Approval Bot:** Approvers receive structured requisition, relocation, or scrap summaries on WhatsApp with **1-tap `Approve` / `Reject` / `Request Info`** reply actions secured by short-lived, single-use signed action tokens. Every bot decision enforces self-approval blocking and proxy delegation rules and is logged directly into the immutable Bronze audit trail.
- **Notification Preferences & Quiet-Hours Governance:** Configure per-user channel preferences (`WhatsApp`, `SMS`, `In-App`) and business-hours quiet windows so non-critical digests wait until morning while critical SLA/Scrap escalations still deliver immediately.
- **Targeted Branch & Team Broadcasts:** Leaders can send targeted WhatsApp/SMS field announcements (e.g., urgent price updates or promo launches) to selected branches or roles in English or Arabic (`RTL`) with read-acknowledgment tracking.

> *[Screenshot Placeholder: Add `docs/screenshots/51_whatsapp_sms_alerts_approval_bot.png` showing WhatsApp/SMS alert preferences, delivery logs, broadcast console, and signed Approval Bot flow.]*

---

## 10. Smart Inventory, Product Catalog, Customer Credit & Trade Promotions

### 10.1 Smart Inventory, Warehouse Transfers & Spare-Parts Management
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Maintenance Technician`

Unite chiller warehouse staging, inter-branch transfers, and field spare-parts consumption in a single serialized inventory ledger:
- **Multi-Warehouse Stock & Staging Ledger:** View real-time stock of ready-to-deploy chillers and critical spare parts (compressors, thermostats, fans, LED strips, door gaskets) by branch warehouse with automated min/max reorder alerts when inventory drops below threshold.
- **Guided Inter-Branch Warehouse Transfers:** Execute transfers in 3 tracked steps (**1. Request → 2. Dispatch with Serial/Quantity Scan → 3. Destination Goods Receipt**) with in-transit aging indicators, discrepancy flagging, and automatic approval routing for policy-threshold transfers.
- **Technician Van Stock & Repair Parts Consumption:** Technicians allocate spare parts from branch or van stock directly onto active Maintenance SLA Tickets during digital repair sign-off—automatically updating asset Total Cost of Ownership (TCO) and triggering low-stock replenishment alerts.
- **Cycle Count & Shrinkage Reconciliation:** Perform mobile QR/barcode cycle counts comparing physical stock against system counts; out-of-tolerance variances automatically route through the Approval Workflow Engine before stock adjustments are posted.

> *[Screenshot Placeholder: Add `docs/screenshots/52_smart_inventory_transfers.png` showing the Multi-Warehouse Stock Ledger, Inter-Branch Transfers, and Technician Parts Consumption.]*

### 10.2 Customer Credit Limits, DSO Aging & Field Collections
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`

Protect working capital and bring live credit visibility directly into store visits and order capture:
- **Outlet Credit Profile & Automated Credit-Hold:** Configure per-outlet credit limits, payment terms (`COD`, `Net-15`, `Net-30`, `Net-60`), and soft-warning or hard-block hold policies. Live credit utilization bars display inside the **Customer 360 Drawer**, and automated Credit-Hold checks run in real time during in-visit order capture.
- **DSO Aging Buckets & Overdue Radar:** Monitor live **`0–30`**, **`31–60`**, **`61–90`**, and **`90+ Days`** aging buckets and Days Sales Outstanding (DSO) by outlet, rep, and branch, with overdue accounts surfaced automatically in the Management by Exception (EBM) feed.
- **On-Site Field Collections & EOD Reconciliation:** Field Sales Reps log `cash`, `check`, or `bank_transfer` collections during store visits with receipt reference numbers and photo receipt proof—immediately reducing credit exposure and reconciling into the rep's **End-of-Day (EOD) Shift Settlement** (with offline outbox support in low-signal areas).
- **Approval-Gated Credit Overrides:** Request temporary, date-bounded credit-limit extensions or one-time hold releases that route automatically through the Approval Workflow Engine to Regional Management / Finance with full aging history.

> *[Screenshot Placeholder: Add `docs/screenshots/53_credit_limits_dso_collections.png` showing Outlet Credit Profiles, DSO Aging Buckets, and Field Collection Receipt Capture.]*

### 10.3 Trade Promotions, Rebates & Display Contract Compliance
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`

Digitize trade spend, contractual volume rebates, and photo-verified display execution:
- **Trade Promotion & Scheme Builder:** Leaders configure time-bound percentage/fixed discounts, free-goods (`Buy X Get Y`), and seasonal bundle schemes scoped by branch, channel, or outlet tier—auto-evaluated and itemized during in-visit order capture.
- **Volume Rebate & Contract Tracker:** Track outlet contractual volume commitments (such as quarterly case or revenue targets tied to chiller placement or tiered rebates) with live attainment progress bars and accrued rebate balances in **Customer 360** and branch dashboards.
- **Display & POSM Contract Compliance:** Field Sales Reps complete structured display compliance checklists (paid end-caps, cooler branding, planogram adherence, promotional price tags) backed by geo-stamped photo proof. Verified compliance gates rebate payout approvals in the Approval Workflow Engine.
- **Promo ROI Analytics:** Compare incremental sales lift against trade-promo discounts and rebate accruals by campaign, branch, and outlet segment to measure true trade-spend return.

> *[Screenshot Placeholder: Add `docs/screenshots/54_trade_promotions_rebates.png` showing the Trade Promotion Builder, Volume Rebate Tracker, and Display Compliance Audit.]*

### 10.4 Product Catalog, Channel Price Lists & Multi-SKU Order Cart
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep` *(Managing the SKU Master and Channel Price Lists is restricted to `System Owner` and `Regional Manager / Admin`; placing multi-SKU orders and previewing quotes is available to `Field Sales Rep` and `Branch Supervisor` for assigned territories)*

Enforce consistent channel pricing, automated promotional free goods, and real-time credit protection on every store order:
- **Governed SKU Master:** Maintain a centralized product catalog with SKU code, English and Arabic product names, brand, category, barcode, unit-of-measure (UOM) conversions (`Piece`, `Pack`, `Case`), VAT rate, Must-Stock List (MSL) flag, and active status.
- **Channel Price Lists:** Configure effective-dated, priority-ranked price lists tailored to each commercial channel (`Traditional Trade`, `Modern Trade`, `HoReCa`, `Wholesale`, `Key Account`) and branch. Unit prices resolve automatically from the outlet's assigned channel and selected UOM—eliminating manual price entry or unauthorized ad-hoc discounts in the field.
- **Multi-SKU Order Cart & Automatic FOC / Promo Engine:** Field Sales Reps build multi-line replenishment orders by selecting SKUs and quantities in Cases, Packs, or Pieces. Before submission, the cart calculates live server-verified line totals, applicable **Free-of-Charge (`Buy X Get Y`)** items, volume slab discounts, and VAT. Any exceptional custom unit price requires an approved, single-use **Price Override** from the Approval Workflow Engine.
- **Hard Credit-Hold Gate & Approval Release:** Before confirming an order, the platform checks the outlet's live receivables balance, credit limit, `90+ Days` overdue aging, and manual credit-hold status. Over-limit, `90+`-overdue, or credit-frozen accounts are automatically blocked with a clear exposure breakdown and a 1-tap **Request Credit Override** action that routes to management for a single-use release.

> *[Screenshot Placeholder: Add `docs/screenshots/62_sku_catalog_price_lists.png` showing the SKU Master Catalog, Channel Price Lists, Multi-SKU Order Cart with automatic FOC/VAT totals, and the Credit-Hold Guard banner.]*

### 10.5 Invoice-Level Collections, Post-Dated Cheques (PDC) & Tax Receipts
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep` *(Clearing or marking Post-Dated Cheques as Bounced is restricted to `System Owner` and `Regional Manager / Admin`; viewing open invoices, logging collections, and sharing receipts is available to `Field Sales Rep` and `Branch Supervisor` for assigned outlets)*

Close the order-to-cash cycle directly at the outlet with invoice-accurate allocations, instant bad-cheque containment, and compliant digital tax receipts:
- **Auto-Issued Invoices & Egypt ETA QR Tax Receipts:** Every confirmed order automatically generates an immutable invoice with itemized net totals, VAT, due date, and compliant **Egypt ETA e-Invoice** metadata (Seller Name, Tax Registration Number, ISO timestamp, invoice total, VAT total, and a scannable TLV Base64 QR code) ready for digital sharing or printing.
- **Invoice-Level Field Collections (Mobile Collect UI):** Inside the **Customer 360 Drawer** and Visit Flow, Field Sales Reps view aging-sorted open invoices and record **`Cash`**, **`Cheque (PDC)`**, **`Bank Transfer`**, or **`Mobile Wallet`** payments allocated explicitly to one or more open invoices using 1-tap **`Collect Full`** or **`Collect Partial`** controls. Immediate payment methods update invoice balances and reduce oldest aging buckets automatically; over-allocations beyond an invoice's open balance are blocked.
- **Post-Dated Cheque (PDC) Tracking & Bounce Auto-Freeze:** Cheque collections capture cheque number, bank name, maturity date, and photo proof, entering a **`Pending`** state that tracks pending cheque exposure without prematurely reducing open receivables until bank clearance.
  - **Mark Cleared:** Reduces pending cheque exposure, settles the oldest aging buckets and linked open invoices, and timestamps clearance.
  - **Mark Bounced (Auto-Freeze):** Preserves the unpaid invoice balance, **immediately freezes the outlet's credit status** (blocking new credit orders), increments the outlet's bounced-cheque counter, logs an immutable audit record, and raises a critical alert for Finance and the Branch Supervisor.

> *[Screenshot Placeholder: Add `docs/screenshots/63_mobile_collections_pdc_invoices.png` showing the Mobile Collect UI with aging-sorted open invoices, PDC status badges (Pending / Cleared / Bounced), and a printable Egypt ETA QR tax receipt.]*

### 10.6 Permanent Journey Plans (Day 1–6 Beats), Fast No-Order Reasons, New Outlet Onboarding & Accompanied Coaching
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep` *(Configuring Day 1–6 beat plans, cascading monthly sales targets, and grading Accompanied 7-Steps coaching scorecards is available to `System Owner`, `Regional Manager / Admin`, and `Branch Supervisor`; executing today's sequenced beat, scanning chiller QR codes, logging No-Order reasons, and submitting New Outlet Onboarding requests is available to `Field Sales Rep` and `Branch Supervisor`)*

Structure daily street execution with scheduled outlet beats, verified check-ins, fair quota-based commissions, and disciplined supervisor ride-along coaching:
- **Day 1–6 Permanent Journey Plans (PJP Beats):** Supervisors and Managers build weekly, bi-weekly (odd/even week), or monthly beat schedules across Days 1–6 in explicit visit order. Each morning, **Today's Beat** lists the rep's sequenced **Planned PJP Calls** separately from **Ad-Hoc / Off-Route Calls** with live stop status (`Pending`, `Ordered`, `No Order`, `Audited`).
- **Chiller QR Check-In & Fast No-Order Reasons:** On arrival, Field Sales Reps verify physical presence via 100m GPS geofencing and **Chiller QR Check-In** (any scanned serial mismatch automatically flags an asset-relocation alert for Supervisor review). Any completed visit without a confirmed order requires selecting a structured **No-Order Reason** (`Shop Closed`, `Owner Absent`, `Sufficient Stock`, `Price Objection`, `Competitor Promo`, `Credit Hold`, or `Other`) with optional notes so leadership captures 100% of non-buying market feedback.
- **New Outlet Onboarding:** Reps and Supervisors submit prospective outlets directly from the field—capturing outlet name, commercial channel, phone, tax registration number, GPS coordinates, storefront photo, and requested credit limit. Submissions route automatically through the **Approval Workflow Engine**, and approved outlets are provisioned immediately with a credit profile and optional PJP beat assignment.
- **True Field KPIs & Quota-Based Commissions:** Live rep, supervisor, and branch scorecards track **Beat Adherence / Coverage %**, **Eco-Calls (Productive Calls)**, **Strike Rate %**, **Drop Size (Net Value & Cases)**, and **LPPC (Lines Per Productive Call)**. Monthly **Sales Targets** cascade across branches and reps, powering transparent **Quota-Based Commissions** calculated strictly on net invoiced revenue (excluding cancelled orders and deducting return credit notes) with tiered attainment multipliers, a geofence compliance gate (`>= 85%`), and bounced-cheque penalty controls.
- **Accompanied 7-Steps of the Call Coaching:** During ride-along field visits, Branch Supervisors grade Field Sales Reps across all **7 Call Steps** (*1. Pre-Call Prep*, *2. Greeting & Relationship*, *3. Stock & Chiller Audit*, *4. Presentation & Pitch*, *5. Objection Handling*, *6. Order & Collection Close*, *7. Merchandising & Next-Call Plan*) with action items and historical coaching trends.

> *[Screenshot Placeholder: Add `docs/screenshots/64_pjp_beat_plans_targets.png` showing Today's Day 1–6 PJP Beat Plan, Fast No-Order Reason sheet, New Outlet Onboarding form, True Field KPIs & Quota Commission Estimator, and the Accompanied 7-Steps Coaching scorecard.]*

### 10.7 Van-Sales Finished-Goods Stock, Returns / Expired Goods (RTV Credit Notes) & EOD Cash/Stock Settlement
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep` *(Issuing morning van load-outs and verifying End-of-Day settlements is available to `System Owner`, `Regional Manager / Admin`, and `Branch Supervisor`; viewing live van stock, executing van sales, capturing RTV returns, and submitting daily EOD cash and stock counts is available to `Field Sales Rep` for their assigned van)*

Maintain complete Direct-Store-Delivery (DSD) inventory and cash accountability from morning warehouse dispatch to end-of-day reconciliation:
- **Morning Finished-Goods Van Stock Load-Out:** Branch warehouse staff or Supervisors issue daily SKU quantities (with unit of measure, batch number, and expiry date) to a rep's vehicle ledger, confirmed with dual digital sign-off from both the issuer and the Field Sales Rep.
- **Live Van-Stock Ledger & Atomic Deduction:** Every confirmed van-sale order automatically deducts sellable stock from the rep's live van ledger (guided by earliest expiry / FEFO). Attempting to invoice more than the available van stock is blocked immediately so negative-stock invoices cannot occur.
- **Returns & Expired Goods (RTV Credit Notes):** When collecting returns at an outlet, reps classify each item strictly as **`Good / Sellable`** (re-enters sellable van stock) or **`Bad / Damaged / Expired`** (quarantined in a separate non-sellable return bucket with reason code, batch/expiry details, and photo proof—never re-sold). Every confirmed return automatically issues a formal **RTV Credit Note** using authoritative pricing and deducts the credit amount directly from the outlet's open invoice and receivables balance.
- **Mandatory End-of-Day (EOD) Cash & Stock Settlement:** At shift close, reps enter physical closing stock counts per SKU alongside handed-over cash, Post-Dated Cheques, and bank deposit references. The platform automatically compares physical counts against expected van stock (`Opening + Loaded - Sold + Good Returns`) and expected daily collections against handed-over cash and cheques. Any stock or cash variance flags a discrepancy alert and holds shift sign-off until reviewed and verified by a Branch Supervisor or Manager.

> *[Screenshot Placeholder: Add `docs/screenshots/65_van_stock_rtv_eod_settlement.png` showing the Morning Van Load-Out & Live Van Stock Ledger, Good vs. Bad/Expired RTV Credit Note capture, and the EOD Cash & Stock Settlement reconciliation screen.]*

### 10.8 Gross-to-Net (GTN) Waterfall, Distribution KPIs (ND%, WD%, MSL) & Chiller Contract ROI
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor` *(Full financial Gross-to-Net margin bridges, Real Incremental Promotion ROI, Chiller 60-Month Net Book Value & GL-ready journal exports are available to `System Owner` and `Regional Manager / Admin`; Branch Supervisors access branch-scoped Distribution KPIs, underutilized chiller alerts, and branch Daily Exception Approvals)*

Gain complete financial margin transparency, distribution execution visibility, and real CapEx asset governance powered strictly by verified transaction and asset ledgers:
- **Gross-to-Net (GTN) Revenue & Margin Waterfall:** Inspect the full financial bridge from **Gross Sales** (at locked list prices) → **(-) On-Invoice Trade Promotions** → **(-) RTV / Credit Notes** → **(=) Net Revenue (Ex-VAT)** → **(-) Cost of Goods Sold (COGS)** → **(=) Gross Margin & Margin %**, sliceable by **Branch**, **Commercial Channel**, **Brand**, and **SKU**. Missing SKU or chiller unit costs are surfaced transparently through a **Data Completeness** indicator rather than estimated with placeholder ratios.
- **Distribution KPIs (`ND%`, `WD%`, `MSL`):**
  - **Numeric Distribution (`ND%`):** Percentage of active universe outlets purchasing a SKU or brand in the selected period.
  - **Weighted Distribution (`WD%`):** Share of total category or universe sales volume represented by outlets carrying the SKU.
  - **Must-Stock List (`MSL`) Compliance %:** Percentage of channel-mandated core SKUs invoiced per active outlet.
- **Real Incremental Promotion ROI:** Measures true campaign profitability strictly from orders linked to each promotion—comparing attributed gross margin against actual promotional spend and tracking budget utilization % to separate margin-accretive schemes from margin-dilutive ones.
- **Chiller CapEx 60-Month NBV, Contract Retrieval & GL Journals:** Tracks every chiller's actual acquisition cost, 60-month straight-line accumulated depreciation, and current **Net Book Value (`NBV`)** alongside its **Minimum-Volume Placement Contract** (monthly cases and revenue commitments). Chillers falling below contractual targets are flagged automatically as **Underutilized / Contract Breach** recovery candidates for 1-click routing into the **Chiller Retrieval & Relocation Approval Workflow**, while Finance teams can export GL-ready AR, COGS, and Depreciation journals.
- **Daily Exception Approvals Center:** Review and clear high-priority daily operational exceptions—**Credit-Limit Overrides**, **High-Value RTV Credit Notes**, **EOD Cash/Stock Variances**, **Off-Route Calls**, and **Chiller Retrievals**—from a single SLA-tracked inbox with 1-tap `Approve` / `Reject` audit logging.

> *[Screenshot Placeholder: Add `docs/screenshots/66_gtn_waterfall_distribution_kpis.png` showing the Gross-to-Net Margin Waterfall, ND%/WD%/MSL Distribution KPIs, Real Promotion ROI cards, Chiller 60-Month NBV & Contract Retrieval tracker, and the Daily Exception Approvals Center.]*

### 10.9 Full Offline Sales Execution, Arabic Field Interface & Supervisor 3-Tab Cockpit
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep` *(Offline field sales execution and Arabic field interface are designed for `Field Sales Rep` and `Branch Supervisor` on active routes; the Supervisor 3-Tab Cockpit is tailored for `Branch Supervisor` with branch-scoped rollups also accessible to `Regional Manager / Admin` and `System Owner`)*

Keep commercial field execution running smoothly in zero-signal rural or basement outlets, work natively in everyday Arabic street-sales terminology, and give supervisors a fast 3-tab operational cockpit:
- **Full Offline Sales Sync Outbox (`Order`, `Return`, `Collection`, `No-Order`):** Field Sales Reps continue capturing multi-SKU orders, Good/Bad RTV returns, invoice-level cash/cheque collections, and No-Order reasons even without internet connectivity. Every queued transaction carries a unique idempotency key so automatic background replay on reconnect never creates duplicate invoices, double-deducted van stock, or duplicate receivables entries.
- **Partial-Success Conflict Resolution & Offline Catalog Delta Sync:** On reconnect, each queued transaction displays a live status badge (**`Synced`**, **`Pending`**, or **`Needs Review`**). If one queued order triggers a **Credit Hold** or **Insufficient Van Stock** conflict, valid collections, returns, and No-Order logs in the same batch still commit cleanly while the conflicted item opens a guided resolution card. Before heading out, the device pulls updated territory-scoped **SKU Catalogs**, **Channel Price Lists**, **Today's PJP Beat**, **Live Van Stock**, and **Outlet Credit Limits** for accurate offline operation.
- **100% Arabic Field Interface (`عربي ميداني`):** Switch seamlessly to full Arabic (`RTL`) with authentic regional street-sales terminology across every field screen (such as `تحصيل فاتورة`, `مرتجع تالف/منتهي الصلاحية`, `جرد العربية`, `خط السير`, `سبب عدم البيع`, and `بونص / مجاني`), high-contrast outdoor legibility, 1-handed thumb-zone controls, and left-to-right protection on SKU codes, invoice numbers, cheque numbers, GPS coordinates, dates, and currency amounts.
- **Supervisor 3-Tab Command Cockpit:** Branch Supervisors manage their entire territory from three high-velocity tabs on mobile and desktop:
  1. **Live Team & PJP Pulse:** Real-time rep GPS coverage, Beat Adherence %, Eco-Calls, Strike Rate %, Drop Size, and LPPC.
  2. **Daily Exceptions & Approvals:** Rapid clearance queue for Credit-Limit Overrides, Bounced PDCs, High-Value RTVs, Off-Route Calls, and EOD Cash/Stock Variances.
  3. **7-Steps Coaching & EOD Sign-Off:** Fast launch of Accompanied 7-Steps ride-along coaching scorecards alongside End-of-Day shift and van cash/stock settlement verification.

> *[Screenshot Placeholder: Add `docs/screenshots/67_offline_sales_sync_arabic_cockpit.png` showing the Offline Sales Sync Outbox (Synced / Pending / Needs Review), full Arabic Field Interface (`عربي ميداني`), and the Supervisor 3-Tab Command Cockpit.]*

---

## 11. Predictive Churn, Live IoT Telemetry & Regional Expansion

### 11.1 Predictive Churn Scoring & Outlet Retention Playbooks
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep` *(Playbook launch and branch Save-Rate reporting for Leaders & Supervisors; churn risk alerts and assigned retention stops visible to Field Sales Reps)*

Protect recurring revenue by identifying at-risk outlets before they stop ordering or switch to competitors:
- **Outlet Churn Risk Scoring (`0–100`):** Continuously evaluates Lakehouse signals—including order-frequency drops, declining YTD sales trajectory, rising Out-of-Stock (OOS) or competitor shelf-purity breaches, unresolved maintenance SLA tickets, and overdue DSO aging—to classify outlets into **`Low`**, **`Watchlist`**, or **`High Risk`**.
- **Explainable Risk Driver Chips:** Every `High Risk` and `Watchlist` outlet displays plain-English (and Arabic) reason chips inside **Customer 360** and the Management by Exception (EBM) feed (e.g., *"No order in 28 days"*, *"Chiller purity fell to 62%"*, *"2 open maintenance tickets"*).
- **1-Click Automated Retention Playbooks:** Supervisors and Leaders launch guided retention workflows in one tap—automatically injecting a priority retention stop into the rep's **"My Day"** route, optionally dispatching a Maintenance Technician tune-up, or attaching a targeted win-back promotion.
- **Win-Back & Save-Rate Dashboard:** Tracks saved outlets, save-rate `%`, retained monthly revenue, and playbook effectiveness by branch and supervisor with 1-click drill-down into **Customer 360**.

> *[Screenshot Placeholder: Add `docs/screenshots/55_predictive_churn_retention.png` showing the Predictive Churn Risk cards, explainable driver chips, 1-click Retention Playbooks, and Win-Back Dashboard.]*

### 11.2 Live IoT Chiller Telemetry & Cold-Chain Alerts
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Maintenance Technician`, `Field Sales Rep` *(Alert threshold configuration for Leaders; alert acknowledgment and repair dispatch for Supervisors & Technicians; read-only health charts for Field Sales Reps on assigned outlets)*

Monitor connected coolers 24/7 to prevent product spoilage, detect unplugged assets, and accelerate cooling repairs:
- **Real-Time Sensor Ingestion:** Connects smart IoT chiller sensors (via authenticated MQTT bridge or webhook) to stream live cabinet temperature (`°C`), compressor power/voltage status, door-open frequency, and GPS heartbeat pings directly into the platform.
- **Automated Cold-Chain, Power & Geofence Tamper Alerts:** Automatically triggers instant WhatsApp/SMS/in-app alerts and creates Maintenance SLA Tickets when thresholds are breached—such as sustained high cabinet temperature (`> 8°C` for `> 45 min`), prolonged power loss, offline heartbeats, or unexpected GPS movement outside the registered outlet geofence.
- **Live Telemetry Map Overlay & Asset Charts:** Switch the map to **`Telemetry`** mode for color-coded health badges (`Optimal`, `Warning`, `Breach / Power Loss`, `Offline`), and inspect `24h` / `7d` cabinet temperature and door-open activity charts inside **Customer 360**.
- **Door-Open vs. Sales Velocity Correlation:** Highlights **High Footfall / Low Sales** outlets (indicating stockouts or competitor leakage for Field Sales Reps) alongside **Zero Door-Opens / Unplugged "Ghost" Chillers** for immediate relocation review.

> *[Screenshot Placeholder: Add `docs/screenshots/56_iot_chiller_telemetry_alerts.png` showing the Live IoT Telemetry map overlay, 24h/7d temperature charts, and real-time cold-chain alerts.]*

### 11.3 Multi-Country / Multi-Currency & Full Arabic Localization Pack
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor`, `Field Sales Rep`, `Maintenance Technician` *(Country profiles and FX rate table management restricted to `System Owner` and `Regional Manager / Admin`)*

Operate seamlessly across multiple countries, currencies, tax regimes, and bilingual teams:
- **Multi-Currency Ledger & Dated FX Consolidation:** Records outlet, order, credit, rebate, procurement, and ROI transactions in local currency (`EGP`, `SAR`, `AED`, `KWD`, `USD`, and more) backed by dated FX rate tables. Leaders can switch the **Reporting Currency** on executive dashboards to view consolidated group totals in a single base currency without altering local-currency records.
- **Country Tax/VAT, Fiscal & Workweek SLA Profiles:** Configures per-country VAT/tax rules, phone and number/date formats, and local workweeks (e.g., `Sun–Thu` vs. `Mon–Fri`) that automatically govern Business-Hours SLA clocks across maintenance and approval workflows.
- **Country → Region → Branch → Sub-District Rollups:** Drill down from national summaries through regions, branches, and sub-districts for cross-border executive benchmarking.
- **100% Arabic (`عربي`) Full RTL Localization Pack:** Provides complete bilingual English and Arabic (`RTL`) coverage across every workspace—including Executive BI charts, Approval & Procurement Wizards, Data Lake Explorer, AI Copilot (`"Ask Bassem AI"`), WhatsApp/SMS alert templates, Inventory/Credit/Promotions, Churn Playbooks, IoT Telemetry, and **Arabic-font executive and audit PDF exports**—while keeping chiller codes, SKUs, serial numbers, GPS coordinates, and numeric KPIs cleanly formatted left-to-right.

> *[Screenshot Placeholder: Add `docs/screenshots/57_multi_country_currency_arabic_rtl.png` showing the Reporting Currency Switcher, Country Profile settings, and full Arabic RTL dashboards and PDF exports.]*

---

## 12. Self-Service Executive Reporting & Enterprise Administration

### 12.1 Self-Service Report Designer & Scheduled Executive Packs
**Who Uses This:** `System Owner`, `Regional Manager / Admin`, `Branch Supervisor` *(Branch Supervisors are automatically scoped to their assigned branch and team; publishing official organization-wide templates is restricted to `System Owner` and `Regional Manager / Admin`)*

Build custom management reports directly over governed Data Lakehouse marts and automate recurring executive board packs without manual spreadsheets:
- **Custom Report Template Builder:** Compose reusable report templates over Gold and Silver Lakehouse marts (branch performance, rep productivity, asset lifecycle, promo ROI, churn retention, and master chillers) by choosing columns, applying territory, branch, country, and date filters, and defining **Calculated KPI Formulas** with traffic-light threshold rules (`Green` / `Amber` / `Red`).
- **Printable Executive HTML/PDF Packs & CSV/JSON Exports:** Preview reports live and export branded, printable **HTML/PDF Executive Packs** as well as **CSV** and **JSON** datasets—complete with safe rendering and bilingual English / Arabic (`RTL`) headers.
- **Automated Daily & Weekly Pack Scheduling:** Configure recurring delivery schedules (`Daily`, `Weekly`, or `Monthly`) specifying recipient lists, delivery channel (`Email`, `WhatsApp`, or both), output format, and language, plus 1-click **Run Now** testing. Every template update and pack delivery is recorded in the immutable audit trail.

> *[Screenshot Placeholder: Add `docs/screenshots/58_self_service_report_designer.png` showing the Self-Service Report Designer, calculated KPI formula builder, printable executive PDF preview, and automated schedule manager.]*

### 12.2 Multi-Tenant Enterprise Administration, SSO & Database Readiness
**Who Uses This:** `System Owner`, `Regional Manager / Admin` *(Tenant suspension and production cutover activation are restricted to `System Owner`)*

Manage multi-organization SaaS deployments, corporate Single Sign-On, and spatial database readiness from a single governance console:
- **Multi-Tenant Organization Registry:** Provision and manage isolated enterprise organizations with unique tenant identifiers (`tenant_id`), subscription plan tiers, active/suspended status controls, default country and currency settings, branding options, and **Row-Level Security (RLS)** isolation verification.
- **Enterprise SSO (SAML 2.0 & OIDC) & SCIM Readiness:** Configure corporate identity providers (such as Microsoft Entra ID, Okta, or Google Workspace) with issuer/metadata URLs, role-group mappings, MFA enforcement, and SCIM user-provisioning readiness. Client secrets and signing credentials are always masked on read and excluded from logs.
- **PostgreSQL / PostGIS Production Readiness Dashboard:** Inspect schema DDL parity, spatial index health, Row-Level Security policy checks, High-Availability and Point-in-Time Recovery (PITR) backup status, and run non-destructive zero-downtime migration dry-runs—with every administrative action recorded in the immutable audit trail.

> *[Screenshot Placeholder: Add `docs/screenshots/59_enterprise_saas_tenants_sso.png` showing the Multi-Tenant Organization Registry, SAML/OIDC Enterprise SSO Configurator, and PostgreSQL/PostGIS Readiness Dashboard.]*

### 12.3 User & Role Administration (Admin-Managed Assignment)
**Who Uses This:** `System Owner`, `Regional Manager / Admin` *(Creating, editing, resetting passwords for, or deactivating `System Owner` accounts is restricted strictly to `System Owner`)*

Centralize account provisioning, hierarchy role assignment, and territory scoping from the **User & Role Administration** console:
1. **Create a User Account:** Click **Add User**, enter the user's full name, work email, username, and a compliant initial password (minimum 8 characters with uppercase, lowercase, digit, and special character).
2. **Assign a Hierarchy Role:** Select the appropriate role across the 5 platform tiers: **System Owner (`owner`)**, **Regional Manager / Admin (`admin` / `regional_manager`)**, **Branch Supervisor (`supervisor`)**, **Field Sales Rep (`agent`)**, or **Maintenance Technician (`technician`)**. Non-owners cannot assign or modify the `System Owner` role.
3. **Configure Branch & Supervised-Rep Scope:** For regional managers, supervisors, field reps, and technicians, assign their operational **Branch / Area**. For **Branch Supervisors**, select the specific **Supervised Sales Reps** so their team dashboards, territory assignments, and audit review queues populate automatically.
4. **Reset Passwords:** Select any authorized user and click **Reset Password** to issue a new compliant password immediately without losing account history.
5. **Soft-Deactivate or Reactivate Accounts:** Toggle an account's status to **Inactive** to immediately block sign-in while preserving 100% of historical visits, orders, chillers, and audit attribution. Reactivate the account at any time if the team member returns.
6. **Audit Trail:** Every user creation, role update, branch/team reassignment, password reset, and status change is recorded automatically in the immutable audit log.

> *[Screenshot Placeholder: Add `docs/screenshots/60_admin_user_role_management.png` showing the Admin User & Role Management Console, 5-tier role picker, branch and supervised-rep assignment, password reset, and soft-deactivation controls.]*

### 12.4 Role & Permission Matrix
**Who Uses This:** `System Owner`, `Regional Manager / Admin`

Tailor module-level capabilities across every operational role from the interactive **Role & Permission Matrix** without code changes:
1. **Inspect Current Access Rules:** Open the **Role & Permission Matrix** to view every platform role across all operational modules (Dashboards, Map & Routing, Uploads, Data Table, Territory Assignment, Visit Audits, Forms, Maintenance & IoT, Procurement & Approvals, Inventory, Credit & Collections, Promotions, Reports, and Administration) and all 6 standard actions: **`View`**, **`Create`**, **`Edit`**, **`Approve`**, **`Delete`**, and **`Export`**.
2. **Toggle Module Permissions:** Select or clear individual action checkboxes for **Regional Manager / Admin**, **Branch Supervisor**, **Field Sales Rep**, or **Maintenance Technician**, then click **Save Permissions** to persist the policy to cloud storage.
3. **Immediate Enforcement:** Updated permissions are delivered automatically on session refresh and sign-in so navigation controls, action buttons, and export tools adapt immediately while server-side access checks remain enforced.
4. **Owner Safety Guardrail:** The **System Owner** row is permanently locked with full permissions across all modules and actions so administrators can never accidentally lock themselves out of the platform.
5. **Reset to Defaults:** Click **Reset to Defaults** and confirm to restore the baseline recommended permission policy for all configurable roles. Every permission change and policy reset is logged in the immutable audit trail.

> *[Screenshot Placeholder: Add `docs/screenshots/61_role_permission_matrix.png` showing the interactive Role × Module × Action Permission Matrix, locked System Owner safety row, Save Permissions, and Reset to Defaults controls.]*

---

## 13. System Logs & Admin Diagnostics

### 13.1 System Logs (`System Logs` Tab)
**Who Uses This:** `System Owner`

- View platform-wide audit events (logins, uploads, assignments, password resets, visit approvals, bulk territory rebalances).
- Export audit logs as a timestamped JSON file (`audit_logs_<timestamp>.json`).

> *[Screenshot Placeholder: Add `docs/screenshots/09_system_logs.png` showing the Owner-only System Logs view.]*

### 13.2 Health & Diagnostics API Endpoints
**Who Uses This:** `System Owner`, `Regional Manager / Admin` *(for authenticated diagnostics; `GET /api/health` is a public sanitized endpoint)*

- **Public Health Check (`GET /api/health`):** Sanitized endpoint returning only `status`, `version`, `storage` summary (`type`, `cloudSync`, `lastSync`, `chillersCount`, `batchesCount`, `blobConfigured`), and `timestamp`. No user emails, roles, salts, or token prefixes are exposed.
- **Admin Diagnostics (`GET /api/admin/diagnostics`):** Protected by Bearer authentication. Returns storage details (including `hasBlobToken` boolean), `usersCount`, and non-sensitive user directory metadata (`email`, `role`, `name`, `username`).
