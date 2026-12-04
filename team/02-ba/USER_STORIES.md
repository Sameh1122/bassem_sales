# User Stories & Acceptance Criteria

**Owner:** Business Analyst (BA)  
**Collaborators:** Product Owner, UI/UX Designer  
**Reference:** [../../docs/BRD.md](../../docs/BRD.md)

---

## Story Template
Copy this block for each new story:

```markdown
### [STORY-XXX] Short Title
- **Linked PO Goal:** ...
- **UI/UX Spec:** Link to design note / screen
- **As a** <role>, **I want** <capability>, **so that** <value>.
- **Acceptance Criteria:**
  1. Given ..., when ..., then ...
  2. Edge cases / validation rules: ...
```

---

## Active Stories & `v2.5.0` Scope Decisions

### `[DECISION-TC-05]` Sanitized Public Health & Admin Diagnostics
- **QA Reference:** `TC-05` (`BRD.md §6.2`, `FSD.md §4.2`)
- **Decision:** **Resolved in `v2.5.0`.** Public `GET /api/health` (`api/index.js:932-946`) is sanitized (returns only `status`, `version`, `storage` summary, and `timestamp`). Detailed diagnostics are gated behind `requireAdmin` at `GET /api/admin/diagnostics` (`api/index.js:948-965`).

### `[DECISION-TC-23]` Immutable Batches (`DELETE /api/batches/:id` Disabled)
- **QA Reference:** `TC-23` (`BRD.md §6.3`)
- **Decision:** **Confirmed for `v2.5.0` (Permanently Disabled).** `DELETE /api/batches/:id` (`api/index.js:1553-1558`) remains permanently disabled (`403 Forbidden`) to preserve historical snapshot & audit immutability (`BR-02`). Full dataset reset remains available to `admin`/`owner` via `POST /api/admin/clear-all-batches`.

### `[STORY-002]` Self-Service Change Password UI (`TC-02` / `ROAD-01`)
- **Sprint:** Sprint 1 (`v2.6.0` Carry-Over Stabilization)
- **Linked PO Goal:** `ROAD-01` — Close `DEV-05` / `DEV-06` (`STORY-002` Change Password UI & `.csv` web build)
- **QA Reference:** `TC-02` (`BRD.md §4.3, §6.5`, `FSD.md §2.1`)
- **Scope Decision:** **In-Scope for Sprint 1 (Release to Dev: `DEV-05` + `DEV-06`).**
- **As a** logged-in user (`owner`, `admin`, or `agent`), **I want** a "Change Password" dialog in the app navigation/header, **so that** I can rotate my own password without requiring Admin intervention.
- **Acceptance Criteria:**
  1. Given any authenticated user (`owner`, `admin`, or `agent`), when they click "Change Password" in the top `AppBar` or mobile `Drawer`, then a modal dialog prompts for `Current Password`, `New Password`, and `Confirm New Password` (with show/hide visibility toggles).
  2. Client validates that all fields are non-empty and `New Password == Confirm New Password` before calling `ApiService.changePassword(currentPassword, newPassword)` (`POST /api/auth/change-password`).
  3. Backend complexity rules (minimum 8 characters, at least 1 uppercase, 1 lowercase, 1 digit, and 1 special character) and incorrect current password errors (`400`) are surfaced inline inside the dialog without closing it.
  4. On `200 OK`, the dialog closes, a confirmation snackbar is displayed, and the user's updated credentials take effect immediately on next login.
  5. Compiled web bundle (`public/`) is rebuilt via `flutter build web` (`DEV-06`) so both the Change Password UI and `.csv` file picker are live at `http://localhost:5000`.

### `[STORY-003]` Rep KPI Summary Strip & Branch Target Rollups (`ROAD-04`)
- **Sprint:** Sprint 1 (`v2.6.0` Field Execution & Operational Velocity)
- **Linked PO Goal:** `ROAD-04` — Rep KPI Summary Strip & Branch Target Rollups
- **UI/UX Spec:** Top-of-screen KPI Summary Strip above the Map / Data Table workspace (responsive horizontal cards on desktop, 2x2 compact grid on mobile `< 768px`).
- **As a** Field Sales Agent or Operations Admin/Manager, **I want** a live KPI Summary Strip at the top of my workspace, **so that** I can immediately see my assigned chiller coverage, monthly visit progress, pending audits, and target achievement without exporting spreadsheets.
- **Acceptance Criteria:**
  1. **Agent View (`role = agent`)**: Displays 4 live metric cards scoped strictly to the logged-in agent's assigned chillers:
     - `Assigned Chillers`: Total count of chillers assigned to the agent.
     - `Visited This Month`: Count (and `%`) of assigned chillers with at least one submitted visit audit in the current calendar month.
     - `Pending Audits`: Count of assigned chillers with no visit this month or with a `Re-opened` audit status.
     - `Avg Achievement %`: Mean monthly/YTD achievement percentage across the agent's assigned chillers (formatted to 1 decimal place, handling missing/non-numeric cells gracefully as `N/A` without crashing).
  2. **Admin / Owner View (`role = admin | owner`)**: Displays fleet-wide totals for the same 4 KPIs plus a **Branch Target Rollup** selector/popover (grouped by `Branch` column) showing per-branch chiller count, visited %, and average achievement %.
  3. **Interactive Filtering**: Clicking `Visited This Month` or `Pending Audits` filters the active Map / Data Table view to those matching chillers (with a clear active-filter chip to reset).
  4. **Performance & Isolation**: KPI calculations respect horizontal isolation (`agent` only receives their own counts) and resolve in `< 120ms` (`NFR-01`) alongside `/api/chillers` or a dedicated `/api/kpis/summary` endpoint.

### `[DECISION-TC-09]` Incremental `UPSERT` Upload Mode Only (`TC-09`)
- **QA Reference:** `TC-09` (`BRD.md §6.6`, `BR-02`)
- **Scope Decision:** **Intentionally Disabled in `v2.5.0` (No `onlyThisBatch: true` UI).**
- **Rationale:** Allowing a single spreadsheet upload to wipe/replace all 1,403+ master chillers (`onlyThisBatch: true`) introduces high accidental data-loss risk. All uploads in `v2.5.0` remain strictly incremental `UPSERT`s (`onlyThisBatch: false` in `api_service.dart:235`).
- **Dev Note:** Keep `onlyThisBatch: false` behavior (or remove the unused `_onlyThisBatch` state in `upload_view.dart` if cleaning up); do **not** expose a replace-all toggle in `v2.5.x`.

### `[DECISION-TC-22]` Defer Unwired Views to `v2.6.0` (`TC-22`)
- **QA Reference:** `TC-22` (`BRD.md §4.2, §6.1`, `FSD.md §3.11`)
- **Scope Decision:** **Formally Deferred from `v2.5.0` Active Navigation (`v2.6.0` Backlog).**
- **Rationale:** `columns_view.dart` mutations (`POST /api/columns`, `POST /api/columns/toggle`) are in-memory only and do not persist to `DB_FILE`/Vercel Blob (`BRD.md §6.4`). Exposing `batch_manager_view.dart`, `delta_view.dart`, and `columns_view.dart` in `main.dart` would add non-persistent behavior and clutter the 8-tab navigation rail.
- **Dev Note:** Do **not** wire these 3 views into `main.dart` for `v2.5.x`; schedule `columns` persistence + navigation wiring together for `v2.6.0`.

---

## Sprint 2 Stories (`v2.6.0` Field Execution & Operational Velocity)

### `[STORY-004]` Customer 360 Drawer & Next Best Action (NBA) Guided Selling Card (`ROAD-02`)
- **Sprint:** Sprint 2 (`v2.6.0` Field Execution & Operational Velocity)
- **Linked PO Goal:** `ROAD-02` — Customer 360 Drawer + Rule-Based Next Best Action (NBA) Card
- **UI/UX Spec:** Slide-over right-hand drawer on desktop (`>= 768px`) / full-height bottom sheet on mobile (`< 768px`), triggered from any map pin or Data Table row.
- **As a** Field Sales Agent, Operations Admin, or System Owner, **I want** a unified Customer 360 Drawer with a rule-based Next Best Action (NBA) card when I click any chiller pin or table row, **so that** I can review asset condition, `Jan–Dec` financial velocity, and past visit audits in one place and know the highest-value action to take before entering the store.
- **Acceptance Criteria:**
  1. **Trigger & Horizontal Isolation:** Clicking any chiller pin on `Map View` / `My Assigned Customers` (or any row in `Data Table` for `admin`/`owner`) opens the Customer 360 Drawer for that chiller. For `agent`, data is strictly scoped to chillers assigned to that agent; requests for unassigned chillers are blocked (`403`/`404`).
  2. **Header & Asset Profile:** Displays Customer/Outlet Name, `Chiller Code`, `Branch`, `Condition` badge, `Month Ach. Status` badge, serial/asset metadata, and assigned agent name (or `Unassigned`).
  3. **Financial Velocity (`Jan–Dec` Invoice Sparkline & YTD):** Renders a 12-month (`Jan`–`Dec`) invoice trendline/sparkline along with `YTD` total and month-over-month (MoM) delta `%`. Missing, blank, or non-numeric cells (e.g., `-`, `N/A`) are handled gracefully as `0` or `N/A` without crashing.
  4. **Rule-Based Next Best Action (NBA) Guided Selling Card:** Evaluates deterministic rules on the chiller's live data and displays a prioritized action prompt with rationale and a primary CTA:
     - *Maintenance Priority:* `Condition` is `Requires Maintenance`, `Damaged`, or `Scrap` -> **"Log Service / Maintenance Ticket"** (prioritized first so broken assets are escalated).
     - *Revenue Drop:* Latest non-zero invoice month dropped `> 20%` MoM or `YTD` is underperforming -> **"Pitch Restock / Promo"** (highlight volume recovery).
     - *Overdue Visit:* No submitted visit audit in the current calendar month or audit status is `Re-opened` -> **"Complete Monthly Visit Audit"**.
     - *Healthy / On-Track:* Operational and on-target -> **"Reinforce Relationship & Check POSM"**.
  5. **Visit Audit History & Quick Actions:** Lists chronological past visit audits for the chiller (timestamp, status: `Pending`/`Approved`/`Re-opened`, summary answers, photo thumbnails) and provides one-tap **Start / Open Audit Form** and **Get Directions** (Google Maps link) actions.

### `[STORY-005]` Smart Daily Route Planner (`ROAD-03`)
- **Sprint:** Sprint 2 (`v2.6.0` Field Execution & Operational Velocity)
- **Linked PO Goal:** `ROAD-03` — Smart Daily Route Planner ("Plan My Day" + Maps Handoff)
- **UI/UX Spec:** **"Plan My Day"** action button in the `Map View` / `My Assigned Customers` toolbar, opening a collapsible Route Planner panel/sheet with sequenced stops and a numbered polyline overlay on the Leaflet map.
- **As a** Field Sales Agent (or Admin/Owner previewing a territory), **I want** a one-click "Plan My Day" Smart Daily Route Planner on my map, **so that** my assigned chillers are sequenced into an optimal visiting order by urgency and proximity with one-tap Google Maps navigation.
- **Acceptance Criteria:**
  1. **Route Generation ("Plan My Day"):** Clicking **Plan My Day** filters visible/assigned chillers that have valid GPS coordinates (`lat`, `lng`), prioritizes urgent stops (unvisited this month, `Re-opened` audits, `Requires Maintenance`, or underperforming), and sequences them using a nearest-neighbor shortest-path heuristic starting from the user's current GPS position (via `My Location` / browser geolocation, falling back to the territory centroid if geolocation is unavailable or denied).
  2. **Stop Limit & Interactive Selection:** Defaults to up to 10 stops (configurable up to 25) and allows toggling individual chillers in or out of today's route, immediately recalculating stop order and estimated total route distance (`km`).
  3. **Visual Map Polyline & Numbered Pins:** Renders numbered sequence badges (`1, 2, 3...`) and a connecting polyline on the Leaflet map. Clicking any stop in the Route Planner list centers the map on that pin and allows opening its **Customer 360 Drawer** or **Visit Audit Form**.
  4. **One-Tap Google Maps Handoff:** Provides a **Start Navigation (Google Maps)** button that opens a Google Maps multi-stop directions URL (`https://www.google.com/maps/dir/...`) with the sequenced coordinates (safely chunked/capped to Google Maps URL waypoint limits, e.g., up to 10 waypoints per leg), plus a per-stop **Navigate** button for single-stop directions.
  5. **Edge Cases & Isolation:** Chillers missing valid GPS coordinates are excluded from the route and surfaced with a clear notice (e.g., `"N assigned chillers missing GPS excluded"`). All route data strictly respects horizontal territory isolation (`agent` only sees and routes their own assigned chillers).

---

## UI/UX Sprint 1 Stories (P4 — Design System, Navigation & Field Ergonomics)

### `[STORY-006]` Unified Design Tokens, 3 Theme Modes (Dark/Light/Outdoor) & Mobile Thumb-Zone Navigation (`P4`)
- **Sprint:** UI/UX Sprint 1 (`P4`)
- **Linked PO Goal:** `P4` — Design System, Field Legibility & Ergonomic Mobile Navigation
- **UI/UX Spec:** [DESIGN_NOTES.md §6.1, §6.2, §6.5](../03-ui-ux/DESIGN_NOTES.md) (`lib/theme/app_tokens.dart`, `lib/widgets/app_skeleton.dart`, `lib/widgets/app_empty_state.dart`, `main.dart`)
- **As a** Field Sales Agent, Operations Admin, or System Owner using the platform across office desktops and sunlit outdoor retail routes, **I want** a unified design token system with Dark/Light/Outdoor theme switching, structured skeleton loaders/empty states, and thumb-zone mobile bottom navigation, **so that** the interface is legible in direct sunlight, communicates loading/empty states clearly, and is effortless to operate one-handed on mobile.
- **Acceptance Criteria:**
  1. **Unified Design Tokens (`AppTokens` ThemeExtension):** Spacing (`spaceXs=4` to `spaceXl=24`), radius (`radiusSm=8` to `radiusPill=20`), and Material 3 typography scale (including `FontFeature.tabularFigures()` for `metricNum`) are centralized in `lib/theme/app_tokens.dart` and consumed via `Theme.of(context).extension<AppTokens>()!`, eliminating hardcoded inline slate colors in new/updated views.
  2. **3 Theme Modes & Persistence:** Users can switch between `Dark` (default `#0F172A`), `Light` (`#F8FAFC`), and `Outdoor Field Contrast` (`#FFFFFF` canvas, `#020617` text `>= 14:1` contrast, deepened `#0369A1` accent) via a compact theme switcher icon in the `AppBar` (and mobile `More` sheet). The selected `AppThemeMode` persists across reloads in `storage.dart`.
  3. **Cross-App Skeleton Loaders & Empty States:**
     - `AppSkeleton` replaces bare centered spinners with structured shimmer placeholders (`1100ms` loop) tailored to Map View (top `2px` progress bar + skeleton KPI pills), Data Table (8 skeleton rows), Assign/Forms lists (5 skeleton cards), and Customer 360 Drawer sections.
     - `AppEmptyState` renders a consistent `420px` max-width empty state card distinguishing *"No data uploaded yet"* (Admin CTA to Upload) from *"No records match current filters"* (1-tap `"Reset Filters"` CTA).
  4. **Mobile Thumb-Zone Navigation (`< 768px`):**
     - **Admin / Owner:** Bottom `NavigationBar` (`64px` height + `SafeArea`) with 4 primary tabs (`Map`, `Table`, `Assign`, `Responses`) + `More` button opening a `showModalBottomSheet` grid for `Upload & Validate`, `Sales Agents`, `Forms Manager`, `System Logs` (Owner only), and `Theme Mode` toggle.
     - **Sales Agent:** Bottom `NavigationBar` with 3 ergonomic tabs (`My Map`, `My List`, `Route` to jump to Map and toggle Smart Daily Route Mode).
     - **Desktop (`>= 768px`):** Preserves the existing `NavigationRail` (`extended: screenWidth >= 1100`).

### `[STORY-007]` Map Condition Pin Mode & Upload Drag-and-Drop / Errors-Only Preview (`P4`)
- **Sprint:** UI/UX Sprint 1 (`P4`)
- **Linked PO Goal:** `P4` — Field Asset Condition Visibility & Modernized Ingestion UX
- **UI/UX Spec:** [DESIGN_NOTES.md §6.3, §6.4](../03-ui-ux/DESIGN_NOTES.md) (`map_view.dart`, `upload_view.dart`)
- **As a** Field Sales Agent, Maintenance Supervisor, or Operations Admin, **I want** to toggle map pins between Efficiency and physical Condition modes (with dual-signal icons) and upload `.xlsx`/`.xls`/`.csv` sheets via drag-and-drop with an `Errors Only` validation filter, **so that** maintenance/scrap chillers stand out immediately on the map and spreadsheet ingestion errors are isolated before confirming an `UPSERT`.
- **Acceptance Criteria:**
  1. **Map Pin Color Mode Toggle (`Efficiency` | `Condition`):** A compact segmented toggle in `MapViewScreen`'s top-left control bar switches marker coloring between `Efficiency` and `Condition`.
  2. **Condition Dual-Signal Pins & Dynamic Legend:** In `Condition` mode, each `28x28` marker pin renders both its semantic fill color and a `13px` inner icon (`Operational`/`Good`/`Working` -> `#10B981` + `Icons.check_circle_outline`; `Requires Maintenance`/`Maintenance`/`Needs Repair` -> `#F97316` + `Icons.build_circle_outlined`; `Scrap`/`Damaged`/`Decommissioned` -> `#EF4444` + `Icons.dangerous_outlined`; `Unknown`/empty/`-` -> `#64748B` + `Icons.help_outline`). The floating map legend updates dynamically to match the active mode, and a quick `Condition` filter chip allows 1-tap isolation of maintenance/scrap assets.
  3. **Interactive Drag-and-Drop Dropzone (`upload_view.dart`):** Replaces the top button row with a responsive 2-column Dropzone + Quick Actions card (stacked on `< 768px`, `minHeight: 160px`) supporting `.xlsx`, `.xls`, and `.csv` up to `25 MB`. Visual border/tint reacts to `dragOver` (`#06B6D4`), valid drop (`#10B981`), and invalid file extension (`#EF4444`), and shows filename, size badge, progress bar, and step indicator (`1. Uploading` -> `2. Validating Columns` -> `3. Ready for UPSERT`).
  4. **Validation Preview `Errors Only` Toggle:** Above the validation preview table, a segmented toggle (`All Rows` | `Errors Only`) lets admins isolate failing/incomplete rows before choosing strict vs bypassed `UPSERT` (`onlyThisBatch: false`).

---

## UI/UX Sprint 2 Stories (P5 — Visual Intelligence, Micro-Interactions & Polish)

### `[STORY-008]` Data Table Pinning, Density Toggle & Multi-Sort + Delta Diff Cards (`P5`)
- **Sprint:** UI/UX Sprint 2 (`P5`)
- **Linked PO Goal:** `P5` — Power-User Data Table Ergonomics & Visual Batch Diffing
- **UI/UX Spec:** [DESIGN_NOTES.md §7.1, §7.2.2](../03-ui-ux/DESIGN_NOTES.md) (`data_table_view.dart`, `delta_view.dart`)
- **As an** Operations Admin or System Owner reviewing 36+ column chiller datasets and batch deltas, **I want** sticky left column pinning, row density controls, multi-column sorting (up to 3 levels), and visual Before/After Delta Diff cards, **so that** I never lose customer context while scrolling horizontally and can spot asset/financial changes at a glance.
- **Acceptance Criteria:**
  1. **Sticky Left Column Pinning:** `360° Action + Chiller Code + Customer Name` (configurable via `"Pin"` icon in Column Visibility dialog) remain frozen on the left, synchronized vertically with the horizontally scrollable remaining columns, separated by a `2px` `#06B6D4` (`0.25` opacity) edge shadow/border.
  2. **Row Density Toggle:** Segmented toolbar control switches between `Compact` (`36px` row height, `12px` font), `Standard` (`48px`, `13px` default), and `Comfortable` (`60px`, `13.5px` + wrapped address), persisted in `storage.dart`.
  3. **Multi-Column Sorting (Max 3 Levels):** Replaces single-column sort with `List<SortRule>` (Primary, Secondary, Tertiary). Clicking a header sets/toggles primary sort; `Shift + Click` (Desktop) or `+ Sort` in the column menu (Mobile/Touch) appends secondary/tertiary rules. Headers display numbered badges (`1 ↑`, `2 ↓`), with a dismissible active-sort chip bar above the table.
  4. **Before/After Delta Visual Diff Cards (`delta_view.dart`):** Replaces dense raw diff rows with structured cards showing `Chiller Code`, `Customer Name`, Change Type pill (`Added` `#10B981`, `Removed` `#EF4444`, `Modified` `#F59E0B`), side-by-side field diff pills (`Before -> After` for `Condition`, `Efficiency`, and numeric `YTD Invoice` delta), and an `"Open 360°"` quick action.

### `[STORY-009]` Audit Photo Gallery Lightbox, AppToast & WCAG AA / Arabic RTL Readiness (`P5`)
- **Sprint:** UI/UX Sprint 2 (`P5`)
- **Linked PO Goal:** `P5` — Visual Evidence Review, Unified Feedback & Inclusive Accessibility/RTL
- **UI/UX Spec:** [DESIGN_NOTES.md §7.2.1, §7.3, §7.4](../03-ui-ux/DESIGN_NOTES.md) (`customer_360_drawer.dart`, `form_responses_view.dart`, `lib/widgets/app_toast.dart`, `main.dart`)
- **As a** Field Sales Agent, Reviewer, or Operations Admin, **I want** a zoomable photo gallery lightbox for visit audit evidence, consistent floating toast/inline form validation feedback, and WCAG AA touch targets with Arabic RTL layout support, **so that** field photos can be inspected clearly, form errors are actionable, and the platform is accessible and ready for bilingual `EN`/`AR` usage.
- **Acceptance Criteria:**
  1. **Audit Photo Gallery & Lightbox (`customer_360_drawer.dart`, `form_responses_view.dart`):** Renders `80x80` rounded-8 thumbnails in a `3-column` (Drawer) or `4-column` (Responses) grid with `Photo N/M`, timestamp, and `GPS Verified` dot badges, plus shimmer loading and `Icons.broken_image_outlined` fallback states. Tapping any thumbnail opens a full-screen `Colors.black87` lightbox with `InteractiveViewer` (`1x–4x` zoom), Left/Right keyboard & swipe navigation, metadata footer (Rep, Chiller Code, Date, Condition), `Esc` to close, and `Download` button.
  2. **Unified `AppToast` & Inline Form Validation:**
     - `AppToast.show(context, type: ..., message: ..., actionLabel: ...)` standardizes floating toasts (`maxWidth: 460px` desktop, positioned above mobile `NavigationBar`, `4px` left semantic accent bar, `3s` auto-dismiss for `success`/`info`, `5s` for `warning`/`error`).
     - Forms (`forms_manager_view.dart`, `form_filler_dialog.dart`, `login_view.dart`) use `AutovalidateMode.onUserInteraction` after first submit, `1.5px` `#EF4444` invalid borders with inline helper text, auto-scroll to the first invalid field, and an inline warning badge on `"choose"` fields with `< 2` options.
  3. **WCAG AA Accessibility & Touch Targets:** All mobile `IconButton`s, map pins, and filter chips enforce `44x44` minimum tap targets (`MaterialTapTargetSize.padded`); custom `InkWell`/`GestureDetector` controls include `Semantics(button: true, label: ...)`; keyboard `Tab` focus rings and `Esc` dismissal for drawers/modals are supported.
  4. **Arabic RTL Layout Readiness:** `MaterialApp.supportedLocales` includes `Locale('en')` and `Locale('ar')` with `flutter_localizations` and an `EN` / `عربي` toggle in the `AppBar` / `More` sheet. Directional layout properties migrate to `EdgeInsetsDirectional`, `AlignmentDirectional`, and `BorderDirectional`, while Chiller Codes, GPS coordinates, and numeric KPIs remain wrapped in `TextDirection.ltr`.

---

## Sprint 3 Stories (Sales Hierarchy RBAC, Analytics Dashboard & Role-Tailored Workflows)

### `[STORY-010]` Sales Hierarchy RBAC & Permissions (`owner`, `admin`/`regional_manager`, `supervisor`, `agent`, `technician`)
- **Sprint:** Sprint 3
- **Linked PO Goal:** Sales Hierarchy RBAC & Permissions
- **UI/UX Spec:** `agents_view.dart` (Role & Branch/Team assignment), `main.dart` (Role-scoped navigation & role badge), `api/middleware/auth.js`, `api/routes/agents.js`
- **As a** System Owner or Operations Admin, **I want** a 5-tier Sales Hierarchy RBAC model (`owner`, `admin`/`regional_manager`, `supervisor`, `agent`, `technician`) with branch/team scoping and role management in the Admin/Agents UI, **so that** supervisors can manage their branch/team, technicians can focus on maintenance chillers, and existing `owner`/`admin`/`agent` accounts continue working without breaking changes.
- **Acceptance Criteria:**
  1. **Backward-Compatible Role Normalization & Hierarchy:**
     - Supported roles: `owner` (highest), `admin` / `regional_manager` (equivalent operational admin tier; `regional_manager` treated as `admin` or optionally branch-scoped when `branch`/`area` is assigned), `supervisor` (team/branch lead), `agent` (field sales rep), and `technician` (field maintenance specialist).
     - Existing `owner`, `admin`, and `agent` accounts, tokens, and `requireAuth` / `requireAdmin` / `requireOwner` checks remain 100% backward-compatible.
     - New/updated auth middleware helpers (e.g., `requireRole(...roles)` / `requireSupervisorOrAbove`) enforce role-based access cleanly and return `401` (unauthenticated) or `403` (insufficient role).
  2. **Role-Based Data & Action Scoping:**
     - `owner`: Full global access including `System Logs`, user/role management, batch uploads, and all branches/teams.
     - `admin` / `regional_manager`: Full operational access (Map, Upload, Assign, Agents, Data Table, Forms Manager, Visit Responses, Dashboard); scoped to `branch`/`area` if configured on `regional_manager`, otherwise global (excluding `owner`-only system logs/destructive resets).
     - `supervisor`: Scoped to their assigned `branch`/`area` or `team_agent_ids` across `/api/chillers`, `/api/agents`, `/api/assignments`, and `/api/form-responses` (`Pending` / `Approved` / `Re-opened` visit review for their team). Cannot access `System Logs` or `Upload & Validate` master dataset ingestion.
     - `agent`: Strictly isolated to their own assigned chillers (`agent_id`) for map, list, Customer 360, route planner, and visit form submission.
     - `technician`: Scoped to the **Maintenance Queue** — chillers whose `Condition` is `Requires Maintenance`, `Damaged`, or `Scrap` (optionally filtered by technician's `branch`/`area` if set). Technicians can view Customer 360 and update chiller `Condition` / repair status (e.g., `Operational`) via a dedicated endpoint, but cannot edit sales financials, reassign sales reps, or manage forms/uploads.
  3. **Admin / Agents UI Role Management (`agents_view.dart`):**
     - Admin/Owner can create and edit users/agents with a **Role** selector (`agent`, `supervisor`, `technician`, `regional_manager`, `admin`; `owner` assignable only by `owner`), **Branch / Area** field, and optional **Team Members / Supervisor** assignment.
     - Existing agent creation (`POST /api/agents`) defaults `role` to `'agent'` when omitted, preserving backward compatibility.
     - Attempting to demote or delete the last `owner` is rejected (`400`/`403`).

### `[STORY-011]` Role-Tailored Statistics & Analytics Dashboard (`GET /api/stats/dashboard`)
- **Sprint:** Sprint 3
- **Linked PO Goal:** Role-Tailored Statistics & Analytics Dashboard
- **UI/UX Spec:** `Dashboard` home screen (`dashboard_view.dart`), `GET /api/stats/dashboard`
- **As a** System Owner, Regional Manager/Admin, Supervisor, Sales Agent, or Field Technician, **I want** a single fast `GET /api/stats/dashboard` analytics endpoint returning KPIs, YTD achievement, Condition & Efficiency distributions, Visit Review velocity, and Branch/Agent performance tables scoped to my role, **so that** every persona immediately sees actionable performance and operational metrics without manual spreadsheet exports.
- **Acceptance Criteria:**
  1. **Authenticated & Role-Scoped Endpoint (`GET /api/stats/dashboard`):**
     - Requires `requireAuth`; automatically scopes all aggregations to `req.user` (`owner`/`admin` = fleet-wide with optional `?branch=` filter; `regional_manager` = assigned branch or fleet; `supervisor` = assigned branch/team; `agent` = own assigned chillers; `technician` = maintenance-eligible fleet).
     - Resolves in `< 150ms` for standard datasets (~1,400+ chillers) and handles missing/non-numeric invoice/achievement cells (`-`, `N/A`, blank) safely without `NaN` or `500` errors.
  2. **Role-Tailored KPI Numbers:**
     - **Executive / Branch / Supervisor:** Total Chillers, Assigned vs Unassigned %, Monthly Visit Coverage (`Visited This Month` count & `%`), Pending/Re-opened Reviews, Fleet/Team `Avg Achievement %`, Total `YTD` Revenue, and `Requires Maintenance / Damaged` count.
     - **Rep (`agent`):** Assigned Chillers, Visited This Month (`%`), Pending/Re-opened Visits, Personal `Avg Achievement %`, and Personal `YTD` Revenue.
     - **Technician (`technician`):** Open Maintenance Queue (`Requires Maintenance` + `Damaged`), Scrap Count, Repaired This Month, and Fleet Operational Health `%`.
  3. **Distribution & Velocity Payloads:**
     - **Condition Distribution:** Counts & percentages grouped by `Operational`/`Good`, `Requires Maintenance`, `Damaged`/`Scrap`, and `Unknown`.
     - **Efficiency / Achievement Distribution:** Buckets (e.g., `>= 100% On-Target`, `75–99% Near Target`, `< 75% Underperforming`, `N/A`).
     - **Visit Review Velocity:** Counts of visit responses by status (`Pending`, `Approved`, `Re-opened`) plus average review turnaround / submissions over the last 7 or 30 days.
  4. **Branch & Agent Performance Tables:**
     - Returns ranked `branchPerformance` (Branch name, chiller count, visited %, avg achievement %, YTD total, maintenance count) and `agentPerformance` (Agent name, area/branch, assigned count, visited %, pending reviews, avg achievement %) scoped to the caller's visibility (`agent` sees only their own row or summary; `technician` receives branch maintenance breakdown instead of rep sales rankings).

### `[STORY-012]` Role-Specific Workflows & Dashboard Home (`Dashboard` Tab)
- **Sprint:** Sprint 3
- **Linked PO Goal:** Amazing Role-Specific Workflows & Dashboard Home
- **UI/UX Spec:** New `Dashboard` home tab (`index 0` in `main.dart` for all roles on both Desktop `NavigationRail` and Mobile `NavigationBar`), backed by `GET /api/stats/dashboard`
- **As a** logged-in user (`owner`, `admin`/`regional_manager`, `supervisor`, `agent`, or `technician`), **I want** a dedicated `Dashboard` home tab tailored to my exact role and daily workflow, **so that** I land on my highest-priority actions, charts, and queues the moment I sign in.
- **Acceptance Criteria:**
  1. **Universal `Dashboard` Home Tab (`main.dart`):**
     - `Dashboard` (`Icons.dashboard_outlined` / `Icons.dashboard`) is the default landing tab (`index 0`) for all roles on Desktop (`NavigationRail`) and Mobile (`NavigationBar`), using `AppTokens`, `AppSkeleton` loading states, and `AppEmptyState` fallbacks across Dark, Light, and Outdoor themes.
  2. **Owner / Admin / Regional Manager Command Center:**
     - Displays executive KPI cards, interactive **Condition** & **Efficiency** distribution charts, **Visit Review Velocity** summary, and sortable **Branch & Agent Performance** tables with 1-click drill-down to `Map View` / `Data Table` filtered by that branch or agent.
  3. **Supervisor Review & Team Hub:**
     - Displays team KPIs, team agent coverage leaderboard, and a prioritized **Pending & Re-opened Visit Reviews** queue with quick actions to inspect photos/answers and `Approve` or `Re-open` directly (or jump to `Visit Responses` scoped to their team).
  4. **Rep (`agent`) "My Day" Hub:**
     - Displays personal KPIs (`Assigned`, `Visited This Month`, `Pending`, `Avg Achievement %`), a **Today's Priority Stops / NBA** list (highlighting `Re-opened` audits, overdue visits, and top revenue-drop outlets), and a prominent **"Launch Smart Route (Plan My Day)"** CTA that opens `My Map` with Route Mode active, plus 1-tap **Start Audit** / **Open 360°**.
  5. **Technician Maintenance Queue:**
     - Displays maintenance KPIs (`Open Repairs`, `Damaged/Scrap`, `Operational %`) and a prioritized **Maintenance Queue** list of chillers needing service (with `Chiller Code`, Customer, Branch, Condition badge, GPS/Directions link, and **Customer 360°**).
     - Includes a **1-click "Mark Repaired / Update Condition"** action button on each queue item (with quick condition selector: `Operational`, `Requires Maintenance`, `Damaged`, `Scrap` + optional repair note) that calls the backend update endpoint, shows an `AppToast` confirmation, and immediately refreshes the queue and KPIs.

---

## Sprints 4 & 5 Stories (`P6` — Offline-First Field Resilience & Trust)

### `[STORY-013]` Offline Delta Sync & Outbox Queue (`P6`)
- **Sprint:** Sprints 4 & 5 (`P6` / `v2.7.0`)
- **Linked PO Goal:** `ROAD-05` — Offline-First PWA & Local Sync Queue (Zero Lost Field Data)
- **UI/UX & Architecture Spec:** [DESIGN_NOTES.md §10.1](../03-ui-ux/DESIGN_NOTES.md) (`OfflineSyncBanner`, `OutboxQueueSheet`), [ARCHITECTURE_DECISIONS.md `ADR-009` §1](../04-tech-lead/ARCHITECTURE_DECISIONS.md) (`GET /api/sync/pull`, `POST /api/sync/batch`)
- **As a** Field Sales Agent or Maintenance Technician working in low-connectivity or zero-signal retail/warehouse zones, **I want** my assigned chillers, forms, and assignments cached locally with incremental delta sync and a persistent offline outbox queue, **so that** I can complete visit audits and repair updates offline without losing data and sync safely when connectivity returns.
- **Acceptance Criteria:**
  1. **Delta Pull (`GET /api/sync/pull?since=<iso>`):**
     - Requires `requireAuth`; supports optional ISO-8601 `since` cursor (`400 Bad Request` on invalid timestamp; full bootstrap sync with `isFullSync: true` when omitted).
     - Captures `serverTime` before filtering so clients never miss concurrent writes, and returns role/territory-scoped `chillers`, `forms`, `assignments`, plus `tombstones` (`chillerCodes`, `formIds`, `assignmentIds`) deleted after `since`.
  2. **Transactional & Idempotent Outbox Flush (`POST /api/sync/batch`):**
     - Accepts `1..50` queued operations (`type: 'form_response' | 'condition'`), each with a required `idempotencyKey` (max 128 chars) and optional batch-level `Idempotency-Key` header (`24h` TTL deduplication in `dbStore.idempotency_keys`).
     - Executes each operation under the caller's exact RBAC and territory rules (`technician` receives item-level `403` on `form_response`; `agent` receives item-level `403` on `condition`) and returns per-item `results[]` (`created`, `updated`, `duplicate`, or `error`) without rolling back valid sibling items.
  3. **Offline Sync Status Bar (`OfflineSyncBanner` in `main.dart`):**
     - Docked at the top of the main content pane on desktop (`>= 768px`) and directly above `NavigationBar` on mobile (`< 768px`), styled with `AppTokens.of(context)` across Dark, Light, and Outdoor themes.
     - Auto-collapses (`0px`) when Online with an empty queue (showing a `3s` transient `"All audits synced ✓"` strip right after sync), and surfaces clear states for `Offline (0 Queued)`, `Offline (N Queued)`, `Online (N Queued — Ready)` with **`Sync Now`**, `Syncing (i of N)` progress bar, and `Sync paused — K audit(s) need attention` with **`Resolve / Retry`**.
  4. **Outbox Queue Sheet / Dialog (`OutboxQueueSheet`):**
     - Displays queued items (`Customer Name`, `Chiller Code` in `LTR`, timestamp, photo count, geofence badge, and status pill: `Queued`, `Syncing`, `Retry Needed`, or `Conflict`), with **`Sync All`**, **`Retry`**, **`Discard`** (with confirmation), and conflict resolution (**`Keep Mine (Resubmit)`** / **`Discard Local`**).
     - Preserves `44x44` touch targets, `Semantics` labels, and `Directionality.ltr` on codes/timestamps in Arabic RTL (`Locale('ar')`).

### `[STORY-014]` 100m GPS Check-In Geofencing (`P6`)
- **Sprint:** Sprints 4 & 5 (`P6` / `v2.7.0`)
- **Linked PO Goal:** `ROAD-11` — 100m GPS Check-In Geofencing for Physical Visit Verification
- **UI/UX & Architecture Spec:** [DESIGN_NOTES.md §10.2](../03-ui-ux/DESIGN_NOTES.md) (`GeofenceCheckInPill`), [ARCHITECTURE_DECISIONS.md `ADR-009` §2](../04-tech-lead/ARCHITECTURE_DECISIONS.md) (`POST /api/form-responses` & `POST /api/sync/batch`)
- **As a** Branch Supervisor, Operations Admin, or Field Sales Agent, **I want** live `100m` GPS proximity verification during visit audit check-in and on daily stop cards, **so that** supervisors can trust that field audits were conducted on-site without hard-blocking reps when indoor GPS drifts.
- **Acceptance Criteria:**
  1. **Backend Geofence Calculation & Validation (`POST /api/form-responses` & `sync/batch`):**
     - Accepts optional `checkInLat` and `checkInLng` numbers. Supplying neither preserves full backward compatibility (`checkInLat: null`, `checkInLng: null`, `checkInDistanceM: null`, `geofenceVerified: null`). Supplying only one coordinate or out-of-bounds WGS84 values (`lat` outside `[-90, 90]`, `lng` outside `[-180, 180]`) returns `400 Bad Request`.
     - When the target chiller has valid non-zero finite coordinates, computes `checkInDistanceM = Math.round(haversineKm(...) * 1000)` and `geofenceVerified = checkInDistanceM <= 100`, persisting `check_in_lat`, `check_in_lng`, `check_in_distance_m`, and `geofence_verified` (plus camelCase aliases in responses).
  2. **Soft-Flag Policy (No Hard Block):**
     - Submissions with `checkInDistanceM > 100` (`geofenceVerified: false`) are **accepted** so legitimate visits with indoor GPS drift or relocated chillers are never blocked, while surfacing the distance and `OUT OF RANGE` / `Outside Geofence` indicator for supervisor review.
  3. **Live `GeofenceCheckInPill` UI (`FormFillerDialog` & `DashboardViewScreen`):**
     - Displayed in `FormFillerDialog` directly below `$customerName ($chillerCode)` and inline in `DashboardViewScreen` ("My Day" Next Stop well, Priority Stop cards, Technician Work cards).
     - Renders 4 semantic states using `AppTokens.of(context)`: `Within 100m ✓` (`t.success`), `Outside Geofence — Xm` / `X.X km` (`t.caution`), `Checking GPS...` (`t.accentPrimary`), and `GPS Unavailable` (`t.surfaceHeader` + `Retry` tap action in `FormFillerDialog`).
     - When `distanceMeters > 100`, `FormFillerDialog` displays a non-blocking helper note (`"You are Xm from the registered chiller pin. You can still submit — distance is logged for supervisor review."`). Distance values remain `Directionality.ltr` in Arabic RTL.

### `[STORY-015]` Geo-Stamped Photo Watermarks & 1-Click Visual Audit PDF Export (`P6`)
- **Sprint:** Sprints 4 & 5 (`P6` / `v2.7.0`)
- **Linked PO Goal:** `ROAD-11` — Tamper-Evident Geo-Stamped Photo Evidence & 1-Click Visual Audit PDF Export
- **UI/UX & Architecture Spec:** [DESIGN_NOTES.md §10.3](../03-ui-ux/DESIGN_NOTES.md) (`AuditPhotoGallery`, `_AuditPhotoLightbox`, Export CTA), [ARCHITECTURE_DECISIONS.md `ADR-009` §3](../04-tech-lead/ARCHITECTURE_DECISIONS.md) (`GET /api/form-responses/:id/report`)
- **As a** Branch Supervisor, Operations Admin, System Owner, or Field Sales Agent, **I want** visit audit photos to carry visible geo-stamped watermarks (`Chiller Code`, `Timestamp`, `Lat/Lng`, `Agent Name`) and a 1-click **Export Visual Audit PDF** action, **so that** photo evidence is tamper-evident and audit dossiers can be printed or shared externally with stakeholders.
- **Acceptance Criteria:**
  1. **Structured Geo-Stamped Photo Metadata (`attachments[]`):**
     - `POST /api/form-responses` (and `sync/batch`) supports structured attachment objects `{ url, filename, watermark: { capturedAt, lat, lng, agentName, chillerCode } }` while remaining 100% backward-compatible with legacy string URLs/data-URIs.
     - The Flutter client renders the visible geo-stamp watermark onto captured photos prior to upload and attaches the structured `watermark` metadata.
  2. **Watermark Overlays in `AuditPhotoGallery` & `_AuditPhotoLightbox`:**
     - **Thumbnail Grid:** Renders a subtle bottom gradient scrim with 2 `LTR`-locked lines: `${chillerCode} · $shortDateTime` and `📍 lat, lng` (or `📍 GPS Unverified` in `t.caution` when unverified, paired with a `t.caution` dot badge).
     - **Fullscreen Lightbox:** Displays a bottom watermark metadata card (`Chiller Code`, `Condition` badge, `Geofence` pill, `Timestamp · Agent Name`, `Lat, Lng`, and a `44x44` **`Open in Maps`** action when GPS is verified).
  3. **1-Click Visual Audit Report / PDF Export (`GET /api/form-responses/:id/report`):**
     - Protected by `requireAuth` and `requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent')`, enforcing strict territory isolation (`403` for out-of-scope `agent` or `supervisor`, `404` if missing).
     - Supports `format=html` (default, self-contained print-optimized `@media print` dossier with `Print / Save as PDF` trigger) and `format=json`. All dynamic text is HTML-escaped (`escapeHtml`) and attachment URLs are restricted to safe schemes (`https://`, `http://`, `/uploads/`, `data:image/`) to prevent stored XSS.
     - **UI Placement & States:** Available in `FormResponsesViewScreen` (compact `44x44` PDF icon button on list cards + `Export Visual Audit PDF` `OutlinedButton.icon` in the detail dialog) and `Customer360Drawer` (Audit History header button + per-visit card icon button), with Idle, Generating (`CircularProgressIndicator` + `"Generating PDF..."`), Success (`AppToastType.success`), and Error (`AppToastType.error` with `Retry`) states.

---

## Sprints 6 & 7 Stories (`P7` — Automated Service Operations, Gamification & Bulk Territory Rebalance)

### `[STORY-016]` Automated Maintenance & Scrap SLA Ticketing (`P7`)
- **Sprint:** Sprints 6 & 7 (`P7` / `v2.8.0`)
- **Linked PO Goal:** `ROAD-06` — Automated Maintenance & Scrap SLA Timers & Escalation
- **UI/UX & Architecture Spec:** Service Operations SLA Queue & Ticket Drawer (`DashboardViewScreen`, `Customer360Drawer`), Backend Service Ticket & SLA Escalation Engine
- **As a** Maintenance Technician, Branch Supervisor, or Regional Manager/Admin, **I want** chillers flagged as `Requires Maintenance`, `Damaged`, or `Scrap` to automatically generate SLA-tracked service tickets with configurable escalation timers (`>24h` / `>48h`), **so that** broken assets are repaired faster (reducing MTTR) and overdue tickets are escalated automatically before revenue is lost.
- **Acceptance Criteria:**
  1. **Auto-Ticket Creation & Deduplication:**
     - Whenever a chiller's `Condition` transitions to `Requires Maintenance`, `Damaged`, or `Scrap` (via `PATCH /api/chillers/:id/condition`, visit audit form submission, or master Excel/CSV ingestion delta), the backend automatically creates an `Open` Service Ticket unless an active (`Open`, `In Progress`, or `Escalated`) ticket already exists for that `chiller_code`.
  2. **SLA Tiering & Live Countdown Timers:**
     - **Critical (`Scrap` / `Damaged`):** `24-hour` SLA target (`slaDueAt = createdAt + 24h`).
     - **Urgent (`Requires Maintenance`):** `48-hour` SLA target (`slaDueAt = createdAt + 48h`).
     - Live SLA state (`On Track`, `Due Soon < 6h`, `Breached +Xh`) is computed dynamically and displayed as semantic badges (`t.success`, `t.caution`, `t.danger`) on Technician, Supervisor, and Admin/Owner dashboards.
  3. **Automated Escalation (`>24h` / `>48h`):**
     - Tickets exceeding their `slaDueAt` automatically transition to `Escalated` status (`L1 -> Supervisor`, `L2 -> Regional Manager / Admin` after an additional `24h` breach) and surface in the Supervisor and Regional Manager **SLA Escalation Queue**.
  4. **Ticket Lifecycle & MTTR Tracking:**
     - Technicians can `Acknowledge` (`In Progress`), `Log Repair Note / Photo`, and `Resolve` (marking the chiller `Operational` or confirming `Scrap`), which closes the ticket and records `resolvedAt` and `mttrHours` (Mean Time to Repair) for dashboard analytics.
  5. **RBAC & Territory Isolation:**
     - `technician`: Views/updates open and assigned maintenance tickets (branch-filtered if `branch` is set).
     - `supervisor`: Views/escalates tickets scoped to their `branch`/`team_agent_ids`.
     - `regional_manager` / `admin` / `owner`: Views branch-scoped or fleet-wide SLA compliance %, breached tickets, and MTTR trends.
     - `agent`: Read-only visibility of open ticket status on their own assigned chillers inside `Customer 360`.

### `[STORY-017]` Rep Gamification & "Perfect Chiller" Scorecards (`P7`)
- **Sprint:** Sprints 6 & 7 (`P7` / `v2.8.0`)
- **Linked PO Goal:** `ROAD-07` — "Perfect Chiller" Scorecards, Rep Visit Streaks & Branch Leaderboards
- **UI/UX & Architecture Spec:** Gamification Leaderboard & Scorecard Strip (`DashboardViewScreen`), "Perfect Chiller" Badge & Breakdown (`Customer360Drawer`)
- **As a** Field Sales Agent, Branch Supervisor, or Operations Admin, **I want** composite "Perfect Chiller" scorecards, daily/weekly visit streaks, and branch-scoped rep leaderboards, **so that** field reps stay motivated to complete high-quality, geofence-verified visits and maintain healthy, high-performing chillers.
- **Acceptance Criteria:**
  1. **"Perfect Chiller" Composite Score (`0–100`):**
     - Every chiller receives a deterministic score across 4 weighted pillars:
       - **Physical Condition (`30 pts`):** `Operational`/`Good` = `30`, `Requires Maintenance` = `10`, `Damaged`/`Scrap`/`Unknown` = `0`.
       - **Visit Compliance (`30 pts`):** Accepted/Approved visit audit in the current calendar month = `30`, `Pending` = `15`, Overdue or `Re-opened` = `0`.
       - **On-Site Geofence & Photo Verification (`20 pts`):** Latest visit has `geofenceVerified == true` (`<= 100m`) and photo evidence = `20` (`10` if photo only without geofence, `0` if neither).
       - **Commercial Performance (`20 pts`):** `>= 100%` target achievement = `20`, `75–99%` = `12`, `< 75%` = `4`, missing/`N/A` = `10` (neutral).
     - Chillers scoring `>= 90` earn the **"Perfect Chiller ★"** badge in `Customer 360` and Dashboard stop cards, with a tap-to-inspect 4-pillar breakdown.
  2. **Rep Visit Streaks & Milestone Badges:**
     - Tracks each `agent`'s consecutive active visit days (`currentStreakDays`, `bestStreakDays`), monthly Perfect Chiller count, and milestone badges (e.g., `On-Site Pro` for 10+ geofenced visits, `Zero Re-opens`, `7-Day Streak`).
  3. **Branch-Scoped Rep Leaderboard:**
     - Renders a ranked leaderboard on `Dashboard` (`Home`) for `agent` (branch/peer rank), `supervisor` (team leaderboard), and `admin`/`owner` (filterable by `Branch`), displaying Rep Name, Visit Completion %, Avg "Perfect Chiller" Score, Current Streak, and Total Points.
  4. **Edge Cases, Themes & Arabic RTL:**
     - Missing/non-numeric financial cells never produce `NaN`; all scorecard and leaderboard widgets use `AppTokens.of(context)` across Dark, Light, and Outdoor themes, with `Directionality.ltr` on numeric scores, percentages, and streak counts in `Locale('ar')`.

### `[STORY-018]` Bulk Territory Rebalance for Supervisors/Admins (`P7`)
- **Sprint:** Sprints 6 & 7 (`P7` / `v2.8.0`)
- **Linked PO Goal:** `ROAD-07` — Map-Lasso & Multi-Select Bulk Territory Rebalancing for Supervisors & Admins
- **UI/UX & Architecture Spec:** Map-Lasso / Multi-Select Rebalance Toolbar (`MapViewScreen`, `AssignLocationsViewScreen`, Supervisor `DashboardViewScreen` CTA), Bulk Reassignment API
- **As a** Branch Supervisor, Regional Manager, or Operations Admin, **I want** to select multiple chillers on the map (via polygon/lasso or multi-select) or in the Assign Locations table and bulk-reassign them to a target agent with workload preview, **so that** I can rebalance unbalanced territories or cover absent reps in seconds instead of editing one chiller at a time.
- **Acceptance Criteria:**
  1. **Map-Lasso & Multi-Select Selection (`MapViewScreen`):**
     - Supervisors, Regional Managers, Admins, and Owners can toggle **"Rebalance / Lasso Select"** mode on the map to draw a freehand polygon/lasso (or tap-select multiple pins) and highlight all chillers inside the selection boundary.
  2. **Before → After Workload Preview:**
     - Opening the **Rebalance Confirmation** sheet/dialog displays the selected chiller count, a **Before → After** workload comparison for affected agents (e.g., `Rep A: 48 → 35 chillers`, `Rep B: 22 → 35 chillers`), and a target **Sales Agent** selector (plus an optional **Bulk Unassign** action with confirmation).
  3. **Atomic Bulk Reassignment & Audit Trail:**
     - Confirming executes a single atomic bulk assignment request, updates all selected chillers, records a structured audit log entry in `System Logs` (actor, count, source/target agents, timestamp), and immediately refreshes map pins, KPIs, and `Assign Locations`.
  4. **RBAC & Branch Guardrails:**
     - `supervisor` can only select chillers within their assigned `branch`/`area` and can only reassign to agents in their `branch`/`team_agent_ids` (out-of-scope chillers or target agents return `403 Forbidden`).
     - `agent` and `technician` have no access to bulk territory rebalance controls or endpoints.
  5. **Seamless Entry Points:**
     - Accessible from both the `Map View` toolbar and the Supervisor Dashboard's **`Rebalance Territories`** CTA (`Assign Locations`), preserving `44x44` touch targets and `AppToast` confirmation feedback.

---

## Sprints 8 & 9 Stories (`P8` — AI Retail Execution Intelligence, Predictive Relocation & Data Completeness Center)

### `[STORY-019]` AI Chiller Purity, OOS & Predictive Relocation Insights (`P8`)
- **Sprint:** Sprints 8 & 9 (`P8` / `v3.0.0`)
- **Linked PO Goal:** `ROAD-08` & `ROAD-09` — AI Chiller "Purity", OOS & POSM Vision Audit + Predictive Chiller Relocation Engine
- **UI/UX & Architecture Spec:** AI Execution & Relocation Panel (`DashboardViewScreen`, `Customer360Drawer`, `FormResponsesViewScreen`), AI Vision & Relocation Scoring Service
- **As a** Regional Manager, Branch Supervisor, Operations Admin, or Field Sales Agent, **I want** automated AI Chiller Purity, Out-of-Stock (OOS), POSM compliance, and Predictive Relocation insights surfaced on audit photos, Customer 360, and executive dashboards, **so that** competitor intrusion and stockouts are caught automatically and underperforming "Ghost" chillers are relocated to higher-ROI outlets.
- **Acceptance Criteria:**
  1. **AI Vision Audit Analysis (Purity, OOS, POSM & Blur Detection):**
     - Audit photos submitted via `POST /api/form-responses` (or `POST /api/sync/batch`) are evaluated for **Shelf Purity %** (company vs. competitor SKU facings), **Out-of-Stock (OOS) Alert** (empty shelf ratio), **POSM / Branding Compliance** (`Compliant` / `Missing`), and **Image Quality / Blur Check** (non-blocking capture-time warning if blurry).
     - Results persist on the audit response and surface as semantic badges (`Purity >= 85%` -> `t.success`, `70–84%` -> `t.caution`, `< 70%` or `OOS Detected` -> `t.danger`) in `FormResponsesViewScreen` and `Customer360Drawer`.
  2. **Predictive Chiller Relocation Engine ("Ghost Chiller" Detection):**
     - Identifies low-ROI **"Ghost" Chillers** (`Condition = Operational/Good` with sustained low/zero or declining `YTD` revenue below branch threshold) and computes a **Relocation Priority Score** alongside nearby high-potential candidate outlets/zones within the same `Branch` / `District`.
     - Surfaces a **Relocation Recommendation** card inside `Customer360Drawer` (for `supervisor`, `regional_manager`, `admin`, `owner`) and a ranked **Relocation Watchlist** on `DashboardViewScreen` with 1-click drill-down to `Map View`.
  3. **RBAC, Territory Isolation & Auditability:**
     - `owner` / `admin` / `regional_manager`: View fleet-wide or branch-scoped AI Purity/OOS metrics and Relocation Watchlist; can approve/dismiss relocation recommendations (logged in `System Logs`).
     - `supervisor`: Scoped to their assigned `branch`/`team_agent_ids` for AI alerts and relocation candidates.
     - `agent`: Views Purity/OOS feedback on their own assigned chillers (`Customer360Drawer` & `Visit Responses`) and receives capture-time blur/OOS prompts; does not see fleet-wide relocation controls.
     - `technician`: No access to commercial relocation analytics.
  4. **Edge Cases, Themes & Arabic RTL:**
     - Missing or unprocessed photos display `Pending AI Scan` or `N/A` without blocking visit submission; numeric percentages and scores use `Directionality.ltr` in `Locale('ar')` and `AppTokens.of(context)` across Dark, Light, and Outdoor themes.

### `[STORY-020]` Data Completeness Center & Incomplete Record Filtering (`P8`)
- **Sprint:** Sprints 8 & 9 (`P8` / `v3.0.0`)
- **Linked PO Goal:** `P8` — Master Data Quality Governance & Incomplete Record Remediation
- **UI/UX & Architecture Spec:** Data Completeness Center Card / Drawer (`DashboardViewScreen`, `DataTableViewScreen`, `MapViewScreen`), Completeness Health Summary API
- **As a** System Owner, Regional Manager, Operations Admin, or Branch Supervisor, **I want** a centralized Data Completeness Center with field-level health scores and 1-click incomplete record filtering across the Data Table and Map, **so that** missing GPS coordinates, unassigned chillers, unspecified conditions, and blank financial/serial fields can be identified and remediated quickly.
- **Acceptance Criteria:**
  1. **Fleet & Branch Data Completeness Scorecard:**
     - Computes deterministic completeness `%` across critical master-data dimensions: **Valid GPS (`lat`/`lng`)**, **Assigned Agent**, **Chiller Condition** (non-`Unknown`/`-`), **Serial / Asset Metadata**, and **Financial / Branch-District Mapping**.
     - Displays an overall **Data Completeness %** gauge and per-dimension missing-record counts (`N missing GPS`, `N unassigned`, `N unspecified condition`, `N missing serial`) on `DashboardViewScreen` (for `owner`, `admin`, `regional_manager`, and branch-scoped `supervisor`).
  2. **1-Click Incomplete Record Filtering (`DataTableViewScreen` & `MapViewScreen`):**
     - Clicking any missing-dimension pill (e.g., `Missing GPS`, `Unassigned`, `Unspecified Condition`, `Incomplete Financial/Serial`) navigates to or filters `DataTableViewScreen` (or `AssignLocationsViewScreen`) to isolate only the affected rows, with a dismissible active-filter chip (`Incomplete: Missing GPS (N)`) to reset.
     - Inside `DataTableViewScreen`, a dedicated **`Incomplete Only`** quick-filter chip/toggle highlights missing cells with semantic `t.caution` / `t.danger` indicators so admins can inspect gaps immediately.
  3. **Inline Remediation & Export:**
     - Filtered incomplete rows provide direct quick actions (`Assign Agent`, `Open 360°`) and allow admins/owners to export the filtered incomplete subset to CSV/Excel for field or back-office cleanup.
  4. **RBAC & Edge Cases:**
     - `supervisor` sees completeness metrics and incomplete filters scoped strictly to their `branch`/`team_agent_ids`; `agent` and `technician` do not see fleet-wide Data Completeness Center admin controls.
     - Empty or zero-chiller branches render `0` / `N/A` cleanly via `AppEmptyState` without division-by-zero errors.

### `[STORY-021]` Sub-Branch District Rollups (`P8`)
- **Sprint:** Sprints 8 & 9 (`P8` / `v3.0.0`)
- **Linked PO Goal:** `P8` — Granular Sub-Branch / District Performance & Coverage Analytics
- **UI/UX & Architecture Spec:** Hierarchical Branch → Sub-Branch / District Rollup Table & Filter (`DashboardViewScreen`, `MapViewScreen`, `DataTableViewScreen`), Dashboard Stats District Aggregation
- **As a** System Owner, Regional Manager, Operations Admin, or Branch Supervisor, **I want** Sub-Branch / District-level rollups nested beneath each Branch across the Dashboard, Map, and Data Table, **so that** I can pinpoint underperforming districts, low visit coverage pockets, and maintenance hotspots inside large branches.
- **Acceptance Criteria:**
  1. **Hierarchical Branch → Sub-Branch / District Aggregation:**
     - Backend analytics (`GET /api/stats/dashboard` and KPI rollup payloads) group chillers by `Branch` and nested `Sub-Branch` / `District` (falling back gracefully to `Unspecified District` when the column is blank/`-` in master sheets).
     - Each district rollup computes: **Chiller Count**, **Assigned %**, **Visited This Month %**, **Avg Achievement %**, **YTD Revenue**, and **Maintenance / Alert Count**.
  2. **Expandable Branch → District Drill-Down (`DashboardViewScreen`):**
     - In the Branch Performance table/chart on `DashboardViewScreen`, expanding a `Branch` reveals its child **Sub-Branch / District** rows with sortable metrics and semantic target badges (`>= 85%` green, `65–84%` amber, `< 65%` red).
  3. **1-Click District Filtering (`MapViewScreen` & `DataTableViewScreen`):**
     - Selecting a Sub-Branch / District row drills into `Map View` or `Data Table` pre-filtered to that `Branch + District`, and a **District** filter chip/dropdown is available alongside the `Branch` filter.
  4. **RBAC, Performance & RTL:**
     - `supervisor` and branch-scoped `regional_manager` see only Sub-Branch / District rollups within their authorized `branch`; `agent` and `technician` do not see executive branch/district tables.
     - Missing/non-numeric financial cells never produce `NaN`; all numeric counts and percentages remain `Directionality.ltr` in Arabic RTL (`Locale('ar')`).

---

## Sprints 10 & 11 Stories (`P9` — Enterprise ERP/DMS Webhooks, Executive ROI Console & PostgreSQL/PostGIS Readiness)

### `[STORY-022]` Enterprise ERP/DMS Webhooks & Executive ROI Console (`P9`)
- **Sprint:** Sprints 10 & 11 (`P9` / `v3.2.0`)
- **Linked PO Goal:** `ROAD-10` — Scheduled ERP/DMS/WhatsApp Webhook Sync & Executive ROI / Fleet Depreciation Console
- **UI/UX & Architecture Spec:** ERP/DMS Webhook Integration Console & Executive ROI / Fleet Depreciation Console (`DashboardViewScreen` / Admin Settings), Webhook Delivery & HMAC Signature Service
- **As a** System Owner, Regional Manager, or Operations Admin, **I want** configurable ERP/DMS webhooks (with HMAC-SHA256 signing, retry/delivery logs, and automated restock/alert triggers) alongside an Executive ROI & Fleet Depreciation Console, **so that** manual Excel bottlenecks are eliminated and capital redeployment decisions are backed by real-time unit economics.
- **Acceptance Criteria:**
  1. **ERP/DMS Webhook Management & Delivery (`ROAD-10`):**
     - Owners/Admins can register, enable/disable, rotate secrets for, and test-fire webhook subscriptions across key lifecycle events (`batch.uploaded`, `visit.submitted`, `ticket.created`, `ticket.resolved`, `relocation.approved`, `restock.triggered`).
     - Outbound webhook payloads are signed with HMAC-SHA256 (`X-Bassem-Signature`), include idempotency keys, and record delivery attempts (`2xx` success, retry backoff, dead-letter status) in a **Webhook Delivery Log**; inbound ERP/DMS sync preserves immutable Batch Delta snapshots (`BR-02`).
  2. **Executive ROI & Fleet Depreciation Console (`DashboardViewScreen`):**
     - Computes per-chiller and branch-level unit economics: **Estimated Asset Cost / Depreciation**, **Maintenance Cost-to-Serve** (aggregated from SLA tickets), **YTD Revenue & Net Contribution**, **Payback Period (Months)**, and **Branch Asset Health Index**.
     - Surfaces an **Executive ROI & Depreciation** panel for `owner`, `admin`, and `regional_manager` with branch benchmarking, Top/Bottom ROI chiller rankings, and 1-click drill-down to `Customer360Drawer` or `Map View`.
  3. **RBAC, Territory Isolation & Auditability:**
     - `owner` / `admin`: Full access to ERP/DMS webhook configuration, secret rotation, test-fire triggers, delivery logs, and national Executive ROI Console.
     - `regional_manager`: Views Executive ROI metrics scoped to their authorized `branch`(es); restricted from global webhook secret management.
     - `supervisor`, `agent`, `technician`: No access to ERP/DMS webhook configuration or executive capital ROI/depreciation financials.
     - All webhook endpoint changes, secret rotations, and manual test triggers are logged in `System Logs`.
  4. **Edge Cases, Themes & Arabic RTL:**
     - Missing asset cost or zero maintenance spend renders cleanly (`N/A` or `0` without `NaN` or division-by-zero); outbound webhook failures never block core field visit submissions or batch uploads.
     - Numeric ROI figures, currency, and percentages remain `Directionality.ltr` in `Locale('ar')` and use `AppTokens.of(context)` across Dark, Light, and Outdoor themes.

### `[STORY-023]` PostgreSQL/PostGIS Multi-Tenant Migration Readiness (`P9`)
- **Sprint:** Sprints 10 & 11 (`P9` / `v3.2.0`)
- **Linked PO Goal:** `ADR-002` — Multi-Tenant Organization Isolation (PostgreSQL + PostGIS & RLS Readiness)
- **UI/UX & Architecture Spec:** Tenant Diagnostics & Migration Readiness Panel (`SystemLogsViewScreen` / `GET /api/admin/diagnostics`), PostgreSQL + PostGIS Schema & RLS Context (`tenant_id`, `ST_Distance`)
- **As a** System Owner or Operations Admin, **I want** tenant-scoped data isolation (`tenant_id` + PostgreSQL Row-Level Security readiness), PostGIS spatial query compatibility, and a pre-flight migration readiness & parity verification console, **so that** the platform can transition cleanly from JSON/Blob storage (`dbStore`) to multi-tenant PostgreSQL/PostGIS with zero cross-tenant leakage or data loss.
- **Acceptance Criteria:**
  1. **Multi-Tenant Context & Isolation Readiness (`tenant_id` & RLS):**
     - Core domain records (`chillers`, `batches`, `users`, `form_responses`, `tickets`, `audit_logs`, `webhooks`) carry a deterministic `tenant_id` (defaulting cleanly to the primary tenant for legacy single-tenant records) and enforce tenant-scoped query boundaries compatible with PostgreSQL RLS (`SET LOCAL app.tenant_id`, `app.role`, `app.branch`).
     - Cross-tenant access attempts are rejected (`403 Forbidden` / `404 Not Found`) and recorded in `System Logs`.
  2. **PostgreSQL/PostGIS Schema & Spatial Parity:**
     - Chiller and visit coordinates (`lat`/`lng`) validate cleanly for PostGIS `GEOGRAPHY(Point, 4326)` / `ST_Distance` spatial queries (100m geofence checks, nearest-chiller route planning, and predictive relocation radius queries) while keeping existing JSON API contracts backward-compatible.
     - Idempotent migration/parity tooling validates record counts, batch immutability, foreign-key integrity, and invalid/missing-coordinate counts prior to cutover.
  3. **Migration Readiness & Diagnostics Console (`Owner` / `Admin`):**
     - `GET /api/admin/diagnostics` and the **System Logs & Diagnostics** screen expose active storage engine (`JSON/Blob` vs. `PostgreSQL/PostGIS`), active `tenant_id` context, schema/parity check status, and pre-flight readiness indicators (unmapped tenants, invalid GPS coordinates, pending sync items).
  4. **RBAC & Security Boundaries:**
     - Only `owner` (and `admin` for non-secret tenant diagnostics) can view multi-tenant migration readiness; `supervisor`, `agent`, and `technician` have zero access to infrastructure/migration diagnostics or cross-tenant controls.
     - Public `GET /api/health` remains sanitized (`TC-05`) and never exposes database connection strings, tenant lists, or migration internals.

---

## Sprint 12 Stories (`v4.0-alpha` — Next-Level BI, Cross-Filtering, Variance, 90-Day Forecast & Management by Exception)

### `[STORY-024]` Period-over-Period Variance Waterfall & 90-Day Forecast (`v4.0-alpha`)
- **Sprint:** Sprint 12 (`v4.0-alpha`)
- **Linked PO Goal:** `v4.0` Pillar 1 ([VISION_AND_ROADMAP.md §8.2, §8.4](../01-product-owner/VISION_AND_ROADMAP.md)) — Time-Series Variance (`MoM / QoQ / YoY`) & Run-Rate Forecasting
- **UI/UX & Architecture Spec:** [DESIGN_NOTES.md §11.2, §11.4](../03-ui-ux/DESIGN_NOTES.md) (`DashboardViewScreen`, `ForecastBandPainter`), [ARCHITECTURE_DECISIONS.md `ADR-010`](../04-tech-lead/ARCHITECTURE_DECISIONS.md)
- **As a** System Owner, Regional Manager, Operations Admin, or Branch Supervisor, **I want** a Period-over-Period Variance Waterfall (`MoM` | `QoQ` | `YoY`) and a 90-Day Projected Attainment Forecast inside the Control Tower Dashboard, **so that** I can move beyond static YTD totals, diagnose expansion vs. contraction revenue drivers, and spot pace-to-goal risks before the period closes.
- **Acceptance Criteria:**
  1. **`MoM | QoQ | YoY` Period Toggle & Pace-to-Goal Status Pill:**
     - The **Period Variance & 90-Day Projection** card provides a compact `SegmentedButton` (`MoM` | `QoQ` | `YoY`) and an inline pace-to-goal status pill based on 90-day projected attainment vs. quota: `On Track` (`>= 95%`, `t.success`), `At Risk` (`80% – 94.9%`, `t.caution`), or `Behind Pace` (`< 80%`, `t.danger`).
  2. **Period-over-Period Variance Strip & 4-Bar Mini Waterfall Bridge:**
     - Displays a 3-part horizontal summary strip on desktop (`>= 900px`, `2x2` `Wrap` on mobile): **Current Period Actual** (with `▲` / `▼` / `●` period delta %), **Mini Waterfall Bridge** (`Prior` in `t.textMuted` → `+ Expansion / New` in `t.success` → `- Contraction / Churn` in `t.danger` → `Current` in `t.accentPrimary`), and **90-Day Projected Finish** (`Target` vs. `Projected` with confidence range).
  3. **90-Day Projected Attainment Chart (`ForecastBandPainter`):**
     - Pure Flutter `CustomPainter` (`210px` desktop / `180px` mobile) rendering horizontal dashed gridlines (`0%`, `50%`, `100%`), `-90d` to `+90d` timeline markers with a vertical dashed **`TODAY`** divider, solid historical actuals line, dashed `Quota (100%)` line, shaded `P10–P90` confidence band, and dashed projected run-rate line (`+30d`, `+60d`, `+90d` nodes).
     - Supports interactive scrub/tap tooltips showing `Period`, `Actual / Projected`, `Quota`, and `Confidence Band`. If `< 2` billing periods exist in the active scope, renders a clean empty baseline (`"Need at least 2 billing periods to project 90-day run-rate."`).
  4. **Control Tower Mode Switcher, RBAC & Arabic RTL:**
     - `owner`, `regional_manager`, `admin`, and `supervisor` can switch Control Tower views (`Executive`, `Commercial 360°`, `Asset Lifecycle 360°`, `Workforce 360°`) inside `DashboardViewScreen` without bloating `main.dart` navigation; `agent` and `technician` retain their focused `My Day` and `Service Dispatch` workspaces.
     - All variance and forecast aggregations respect branch/territory scoping, use `AppTokens.of(context)` across Dark, Light, and Outdoor themes, and lock numeric metrics/deltas to `Directionality.ltr` in `Locale('ar')`.

### `[STORY-025]` Global Cross-Filtering & Management by Exception Feed (`v4.0-alpha`)
- **Sprint:** Sprint 12 (`v4.0-alpha`)
- **Linked PO Goal:** `v4.0` Pillars 2 & 4 ([VISION_AND_ROADMAP.md §8.2, §8.4](../01-product-owner/VISION_AND_ROADMAP.md)) — Interactive Cross-Filtering, "Drill-Anywhere" & Exception-Based Management (EBM)
- **UI/UX & Architecture Spec:** [DESIGN_NOTES.md §11.1, §11.3](../03-ui-ux/DESIGN_NOTES.md) (`DashboardCrossFilter`, `CrossFilterPillBar`, `InteractiveDonutChart`, EBM Feed), [ARCHITECTURE_DECISIONS.md `ADR-010`](../04-tech-lead/ARCHITECTURE_DECISIONS.md)
- **As a** System Owner, Regional Manager, Operations Admin, or Branch Supervisor, **I want** bidirectional global cross-filtering across all Control Tower widgets paired with a ranked Management by Exception (EBM) Feed with 1-click corrective actions, **so that** I can slice fleet metrics in real time and resolve high-impact anomalies immediately without scanning 1,400+ rows.
- **Acceptance Criteria:**
  1. **Multi-Dimensional Bidirectional Cross-Filtering (`DashboardCrossFilter`):**
     - Clicking any bar in **Branch Performance** (`MiniBarChart`), territory row in **District Rollups**, or donut slice / legend row in **Fleet Health** (`InteractiveDonutChart` for `Condition` or `Efficiency`) adds/toggles that dimension predicate with `AND` semantics (e.g., `Branch: Cairo` + `District: Nasr City` + `Condition: Requires Maint.`).
     - Selected slices/bars highlight clearly while unselected elements dim; clicking an active item toggles it off.
  2. **Sticky `CrossFilterPillBar` & Quick-Pivot Actions:**
     - Renders below the greeting/Control Tower mode bar and auto-collapses (`0px`) when no filters are active.
     - Displays `Active Filters`, live matched count (`X / Y assets`), dismissible `[Dimension]: [Value]` chips (`>= 44x44` touch targets), **`Open in Map`**, **`Open in Table`**, and **`Clear All`**.
     - Filter updates keep existing cards visible with a `2px` top progress indicator (no layout jump), and zero-match filter combinations render an inline empty-state banner with a **`Clear All Filters`** CTA.
  3. **Ranked Management by Exception (EBM) Feed:**
     - Automatically scoped by `CrossFilterPillBar` and caller RBAC/territory, ranking high-impact anomalies by severity and financial/SLA impact with severity filter chips: `All`, `Critical` (`t.danger`, e.g., `>20% MoM revenue drop`, `SLA breached >48h`, `Ghost Chiller`), `Warning` (`t.warning`, e.g., `SLA >24h`, `Attainment 65–79%`, `2+ Re-opened Audits`), and `Watch` (`t.caution`, e.g., `Missing GPS`, `Near-target pace dip`, `Warranty expiring <30d`).
     - Each exception card uses a `4px` directional start accent bar (`BorderDirectional`), severity & category pills (`REVENUE DROP`, `SLA BREACH`, `GHOST ASSET`, `AUDIT QUALITY`), `LTR`-locked impact metric, and a positive empty state (`"All clear — no active exceptions in this scope."`) when zero anomalies match.
  4. **1-Click Corrective Action Triggers:**
     - Every exception card exposes direct actions: **`Investigate 360°`** (opens `Customer360Drawer` for the chiller/outlet or applies branch cross-filter), **`Assign`** (opens quick Rep/Technician assignment dialog), and **`Create Ticket`** (opens pre-filled Maintenance/SLA Ticket dialog).
  5. **RBAC, Territory Isolation & RTL:**
     - `supervisor` and branch-scoped `regional_manager` see cross-filters and EBM items strictly within their authorized `branch`/`team_agent_ids`; numeric counts and impact metrics remain `Directionality.ltr` in `Locale('ar')`.

---

## Sprint 13 Stories (`v4.5-alpha` — Medallion Data Lakehouse, 360° Sales Productivity & Daily Shift Lifecycle)

### `[STORY-026]` Medallion Data Lakehouse Core (`Bronze → Silver → Gold`) (`v4.5-alpha`)
- **Sprint:** Sprint 13 (`v4.5-alpha`)
- **Linked PO Goal:** `v4.5` Medallion Data Lakehouse Core ([VISION_AND_ROADMAP.md §11.2, §11.5](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** [ARCHITECTURE_DECISIONS.md `ADR-011` §1–2](../04-tech-lead/ARCHITECTURE_DECISIONS.md) (`api/services/dataLake.js`, `api/routes/datalake.js`, `GET /api/datalake/summary`, `POST /api/datalake/materialize`), `DashboardViewScreen` (`Workforce 360°` / Lakehouse Health)
- **As a** System Owner, Regional Manager, Operations Admin, or Branch Supervisor, **I want** an immutable Medallion Data Lakehouse (`Bronze` append-only event log → `Silver` cleansed/deduplicated masters → `Gold` materialized 360° marts) with freshness/lineage telemetry and on-demand materialization, **so that** field events never suffer data loss and all productivity and branch analytics run on conformed, audit-grade marts.
- **Acceptance Criteria:**
  1. **Immutable Bronze Event Log (`dbStore.lake_bronze`):**
     - Append-only ingestion (`excel_row`, `audit_event`, `shift_event`, `order_event`, `condition_event`, `coaching_event`) using a standard envelope (`eventId`, `eventType`, `source`, `schemaVersion`, `ingestedAt`, `actorUserId`, `idempotencyKey`, `payload`).
     - Deduplicates on `idempotencyKey` when provided and never mutates or deletes existing Bronze records.
  2. **Cleansed Silver Master Entities (`dbStore.lake_silver`):**
     - Deduplicates and conforms `master_outlets` (by normalized `customerName + branch`), `master_chillers` (by uppercase trimmed `chillerCode`), and `master_reps`, attaching `completenessFlags` (`hasGps`, `hasCondition`, `hasEfficiency`, `hasAssignee`, `completenessScore`).
  3. **Materialized Gold 360° Marts (`dbStore.lake_gold`):**
     - Materializes `gold_rep_productivity`, `gold_branch_performance`, and `gold_asset_lifecycle` with `lastMaterializedAt` timestamps.
  4. **Lakehouse Summary & Materialization APIs:**
     - `GET /api/datalake/summary` (`requireAuth`, `owner`, `admin`, `regional_manager`, branch-scoped `supervisor`) returns Bronze event counts by type, Silver/Gold entity counts, `lineage.freshnessStatus`, and `schemaHealth`.
     - `POST /api/datalake/materialize` (`requireAdmin`: `owner`, `admin`, `regional_manager`) rebuilds Silver and Gold marts (with optional `backfillFromStore: true` idempotent Bronze seeding) and persists via `saveDbStore`.
  5. **RBAC, Territory Isolation & RTL:**
     - `supervisor` sees Silver/Gold counts filtered to their `branch`/`supervised_agent_ids`; `agent` and `technician` have no access to lakehouse administration endpoints; numeric counts and timestamps remain `Directionality.ltr` in `Locale('ar')`.

### `[STORY-027]` 360° Sales Productivity Scorecard (`v4.5-alpha`)
- **Sprint:** Sprint 13 (`v4.5-alpha`)
- **Linked PO Goal:** `v4.5` Sales Productivity 360° Scorecard ([VISION_AND_ROADMAP.md §11.3, §11.5](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** [ARCHITECTURE_DECISIONS.md `ADR-011` §2C](../04-tech-lead/ARCHITECTURE_DECISIONS.md) (`GET /api/productivity/360`, `gold_rep_productivity`, `gold_branch_performance`), `DashboardViewScreen` (`Workforce 360°` / Rep Scorecard)
- **As a** System Owner, Regional Manager, Operations Admin, Branch Supervisor, or Field Sales Agent, **I want** a deterministic 360° Sales Productivity Scorecard (`GET /api/productivity/360`) combining Route Adherence, Strike Rate, Revenue per Visit, Geofence Compliance, Avg Minutes per Visit, and Shift Status into a `0–100` Productivity Score, **so that** field execution quality and commercial conversion are measured objectively across reps and branches.
- **Acceptance Criteria:**
  1. **Composite `0–100` Productivity Score & Core KPIs:**
     - Computes per-rep and per-branch metrics: `plannedVisits`, `actualVisits`, `routeAdherencePct`, `strikeRatePct`, `revenuePerVisit`, `geofenceCompliancePct` (`<= 100m`), `avgMinutesPerVisit`, `shiftStatus` (`not_started` | `active` | `completed`), `coachingCount`, and weighted `productivityScore = 0.35 * min(routeAdherencePct, 100) + 0.25 * strikeRatePct + 0.25 * geofenceCompliancePct + 0.15 * (shiftStatus !== 'not_started' ? 100 : 0)`.
  2. **Role-Scoped Endpoint (`GET /api/productivity/360`):**
     - Supports `?date=YYYY-MM-DD`, `?branch=<name>`, and `?agentId=<id>`.
     - `agent` is strictly forced to their own `agentId` (`403 Forbidden` if querying another rep); `supervisor` is scoped to `supervised_agent_ids`/`branch`; `owner`, `admin`, and `regional_manager` view fleet or branch-filtered scorecards.
  3. **Scorecard UI (`DashboardViewScreen`):**
     - Displays summary KPIs (`avgProductivityScore`, `avgRouteAdherencePct`, `avgGeofenceCompliancePct`, `activeShifts`), ranked rep scorecard rows, and branch productivity rollups using `AppTokens.of(context)` across Dark, Light, and Outdoor themes.
  4. **Edge Cases & Arabic RTL:**
     - Zero planned/actual visits or missing GPS check-ins resolve cleanly to `0` without `NaN` or division-by-zero; numeric scores, percentages, and currency metrics remain `Directionality.ltr` in `Locale('ar')`.

### `[STORY-028]` Daily Shift Check-In/Out & EOD Settlement (`v4.5-alpha`)
- **Sprint:** Sprint 13 (`v4.5-alpha`)
- **Linked PO Goal:** `v4.5` Daily Shift & Attendance Lifecycle ([VISION_AND_ROADMAP.md §11.4, §11.5](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** [ARCHITECTURE_DECISIONS.md `ADR-011` §2D](../04-tech-lead/ARCHITECTURE_DECISIONS.md) (`POST /api/workforce/shifts`, `GET /api/workforce/shifts`, `dbStore.shift_logs`), `DashboardViewScreen` ("My Day" / Shift & EOD Settlement Card)
- **As a** Field Sales Agent, Maintenance Technician, or Branch Supervisor, **I want** a Daily Shift Check-In/Out and End-of-Day (EOD) Settlement workflow with GPS/odometer capture and automatic shift summary metrics, **so that** morning attendance is verified, active shifts are tracked in real time, and end-of-day route and audit compliance is settled cleanly.
- **Acceptance Criteria:**
  1. **Morning Shift Start (`POST /api/workforce/shifts` with `action: 'start'`):**
     - Accepts optional `lat`, `lng`, `odometerKm`, and `notes`, creates an active record in `dbStore.shift_logs`, appends an immutable `'shift_event'` to `dbStore.lake_bronze`, refreshes `gold_rep_productivity`, persists via `saveDbStore`, and returns `201 Created`.
     - Rejects duplicate `'start'` if an open shift already exists for today (`409 Conflict`).
  2. **End-of-Day (EOD) Settlement (`POST /api/workforce/shifts` with `action: 'end'`):**
     - Closes the active shift (rejects with `400 Bad Request` if no active shift exists or invalid `action`), appends `'shift_event'` to `lake_bronze`, and returns `{ success: true, shift, eodSummary }` (`200 OK`) computing `durationMinutes`, `distanceKm` (`endOdometerKm - startOdometerKm` when both provided), `visitsCompletedToday`, and `geofenceComplianceTodayPct`.
  3. **Shift History & Active Status (`GET /api/workforce/shifts`):**
     - Supports `?date=YYYY-MM-DD`, `?agentId=<id>`, `?branch=<name>`, and `?status=active|completed`.
     - `agent` and `technician` see own shifts only; `supervisor` sees `supervised_agent_ids`/`branch`; `owner`, `admin`, and `regional_manager` see all shifts.
  4. **UI, Accessibility & Arabic RTL:**
     - Field reps and technicians see a clear **Start Shift / Active Shift / End Shift (EOD Settlement)** card on `Home` (`DashboardViewScreen`) with `>= 44x44` touch targets, `AppToast` feedback, `AppTokens` theme support, and `Directionality.ltr` on timestamps, durations, and odometer/distance values in `Locale('ar')`.

---

## Sprint 14 Stories (`v4.5-beta` — In-Visit Order & SKU OOS/Promo Capture)

### `[STORY-029]` In-Visit Order & SKU OOS/Promo Capture (`v4.5-beta`)
- **Sprint:** Sprint 14 (`v4.5-beta`)
- **Linked PO Goal:** `v4.5` Unified In-Visit Order & Promo Execution ([VISION_AND_ROADMAP.md §11.4, §11.5](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** [ARCHITECTURE_DECISIONS.md `ADR-011` §3](../04-tech-lead/ARCHITECTURE_DECISIONS.md) (`POST /api/orders`, `GET /api/orders`, `dbStore.orders`, `lake_bronze` `'order_event'`, `gold_rep_productivity`), `FormFillerDialog` / `Customer360Drawer`
- **As a** Field Sales Agent, Branch Supervisor, or Operations Admin, **I want** to capture SKU-level replenishment orders, Out-of-Stock (OOS) flags, and POSM/promo compliance directly inside the store visit flow, **so that** physical cooler visits convert immediately into tracked orders and restock alerts without switching apps.
- **Acceptance Criteria:**
  1. **In-Visit Order & OOS Capture (`POST /api/orders`):**
     - Requires `requireAuth` and `requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent')` (strictly territory-scoped for `agent` and `supervisor`; `technician` receives `403 Forbidden`).
     - Accepts `chillerCode`, optional `formResponseId`, line items (`items: [{ skuCode, skuName, qty, unitPrice }]` with `qty > 0` and `unitPrice >= 0`), `oosSkus[]`, and `promoCompliance` (`{ compliant: boolean, notes, photoUrl }`).
     - Computes `totalAmount` server-side, persists the order in `dbStore.orders`, appends an immutable `'order_event'` to `dbStore.lake_bronze`, updates `strikeRatePct` and `revenuePerVisit` in `gold_rep_productivity`, and persists via `saveDbStore`.
  2. **Order History & OOS Feed (`GET /api/orders`):**
     - Supports `?chillerCode=`, `?agentId=`, `?branch=`, and `?hasOos=true|false` filters with strict RBAC/territory isolation (`agent` sees own orders only; `supervisor` sees team/branch orders).
     - Feeds recurring SKU OOS patterns into the Management by Exception (EBM) feed as restock/merchandising alerts.
  3. **Offline Outbox & Validation:**
     - Supports queuing in-visit orders in the offline outbox with `idempotencyKey` deduplication (`POST /api/sync/batch`) when connectivity is unavailable.
     - Rejects empty/invalid payloads (`qty <= 0`, negative `unitPrice`, or unknown `chillerCode`) with `400`/`404` and inline validation feedback.
  4. **UI, Themes & Arabic RTL:**
     - Accessible from `FormFillerDialog` (embedded "Order & OOS" step) and `Customer360Drawer` (**Log Replenishment Order** CTA) using `AppTokens.of(context)` across Dark, Light, and Outdoor themes, with `>= 44x44` touch targets and `Directionality.ltr` on SKU codes, quantities, and currency totals in `Locale('ar')`.

---

## Sprint 15 Stories (`v4.5-rc` — Supervisor 1:1 Coaching & Commission Tier Engine)

### `[STORY-030]` Supervisor 1:1 Coaching & Commission Tier Engine (`v4.5-rc`)
- **Sprint:** Sprint 15 (`v4.5-rc`)
- **Linked PO Goal:** `v4.5` Supervisor Coaching Hub & Target/Commission Engine ([VISION_AND_ROADMAP.md §11.4, §11.5](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** [ARCHITECTURE_DECISIONS.md `ADR-011` §3](../04-tech-lead/ARCHITECTURE_DECISIONS.md) (`POST /api/workforce/coaching`, `GET /api/workforce/coaching`, `GET /api/workforce/commissions`, `dbStore.coaching_notes`, `lake_bronze` `'coaching_event'`), `DashboardViewScreen` (`Workforce 360°`)
- **As a** Branch Supervisor, Regional Manager, Operations Admin, System Owner, or Field Sales Agent, **I want** structured 1:1 supervisor coaching logs with 30-day Coaching Uplift tracking alongside a transparent, tier-based Commission Engine gated by geofence compliance, **so that** underperforming reps receive actionable coaching and monthly incentive payouts are calculated automatically without disputes.
- **Acceptance Criteria:**
  1. **1:1 Supervisor Coaching Logs (`POST /api/workforce/coaching` & `GET /api/workforce/coaching`):**
     - `POST` requires `requireRoles('owner', 'admin', 'regional_manager', 'supervisor')` and enforces branch/team scoping (`supervisor` can only coach reps in their `supervised_agent_ids` / `branch`; `403` otherwise).
     - Captures `agentId`, `topic`, `observation`, `actionItem`, `dueDate`, and optional `chillerCode` / `status` (`open` | `completed`), persisting to `dbStore.coaching_notes`, appending `'coaching_event'` to `dbStore.lake_bronze`, and incrementing `coachingCount` in `gold_rep_productivity`.
     - Computes **30-Day Coaching Uplift** (`postCoachingScore - preCoachingBaseline`) in `GET /api/workforce/coaching` and rep scorecards.
  2. **Automated Commission Tier Engine (`GET /api/workforce/commissions`):**
     - Requires `requireAuth`; `agent` views only their own commission breakdown (`403` if querying another `agentId`), `supervisor` views their team/branch, and `owner`/`admin`/`regional_manager` view fleet or branch-filtered payouts.
     - Evaluates configurable attainment brackets (`< 80%`: `0x`, `80–99.9%`: `1.0x`, `100–114.9%`: `1.25x`, `>= 115%`: `1.5x`) modulated by the **Geofence Compliance Gate** (`geofenceCompliancePct >= 85%` required for full multiplier; below-gate reps see an explicit `"Geofence Gate Unmet"` indicator and capped/held payout preview).
  3. **Coaching Hub & Payout Estimator UI (`DashboardViewScreen`):**
     - Supervisors see a **1:1 Coaching Hub** panel to log ride-along notes, track overdue action items, and review Coaching Uplift.
     - Reps and leaders see a **Commission Tier Estimator** card showing current attainment %, active tier multiplier, geofence gate status, and projected monthly payout.
  4. **Edge Cases, Themes & Arabic RTL:**
     - Zero target/quota or zero visits resolves safely without `NaN` or division-by-zero; all cards use `AppTokens.of(context)` across Dark, Light, and Outdoor themes with `Directionality.ltr` on attainment %, multipliers, dates, and currency figures in `Locale('ar')`.

---

## Sprint 16 Stories (`v4.5-ga` — Geospatial Heatmaps & Self-Service Data Lake Explorer)

### `[STORY-031]` Geospatial Heatmaps & Self-Service Data Lake Explorer (`v4.5-ga`)
- **Sprint:** Sprint 16 (`v4.5-ga`)
- **Linked PO Goal:** `v4.5` Self-Service Data Lake Explorer & Control Tower Geospatial Heatmaps ([VISION_AND_ROADMAP.md §11.4, §11.5](../01-product-owner/VISION_AND_ROADMAP.md), [ADR-010 §2 & ADR-011 §3](../04-tech-lead/ARCHITECTURE_DECISIONS.md))
- **UI/UX & Architecture Spec:** `GET /api/analytics/heatmap?metric=revenue|density|gaps`, `POST /api/datalake/query`, `MapViewScreen` (Heatmap overlay), `DashboardViewScreen` (Data Lake Explorer & Export)
- **As a** System Owner, Regional Manager, Operations Admin, or Branch Supervisor, **I want** geospatial density/revenue/gap heatmaps on the map and a governed Self-Service Data Lake Explorer over Gold marts with CSV/JSON export, **so that** leaders can pinpoint territory white-space or service gaps visually and slice 360° marts on demand without engineering support.
- **Acceptance Criteria:**
  1. **Geospatial Heatmap Aggregation (`GET /api/analytics/heatmap?metric=revenue|density|gaps`):**
     - Requires `requireAuth` and respects territory isolation (`agent` scoped to own chillers; `supervisor` / branch-scoped `regional_manager` scoped to branch/team; `owner`/`admin` global with optional `?branch=`).
     - Aggregates valid `silver.master_chillers` coordinates into deterministic `0.01°` (`~1.1 km`) grid cells (`cellId = latBin_lngBin`), returning `centerLat`, `centerLng`, `assetCount`, `totalRevenue`, `gapCount`, and normalized `intensity` (`0..1`). (Upgrades cleanly to PostGIS `ST_HexagonGrid` + Redis 5-min cache per `ADR-002` / `ADR-003`).
     - `MapViewScreen` provides a **Heatmap Overlay** toggle with `Revenue` | `Density` | `Gaps` metric selector and semantic intensity legend.
  2. **Self-Service Data Lake Explorer (`POST /api/datalake/query`):**
     - Requires `requireAuth` + `requireRoles('owner', 'admin', 'regional_manager', 'supervisor')` (`agent` and `technician` receive `403 Forbidden`).
     - Accepts declarative JSON queries (`{ mart: 'gold_rep_productivity' | 'gold_branch_performance' | 'gold_asset_lifecycle', select: [...], filters: {...}, sortBy, sortDir, limit }`) validated against strict per-mart column allowlists (zero arbitrary JS/SQL evaluation; `400 Bad Request` on invalid mart or disallowed column).
     - Enforces `supervisor` branch/team predicate injection server-side so supervisors cannot query outside their authorized scope.
  3. **Export, Themes & Arabic RTL:**
     - Explorer results support 1-click **CSV / JSON Export** and saved preset views (`GET/POST /api/analytics/views`) for scheduled executive packs.
     - Heatmap controls and Explorer tables use `AppTokens.of(context)` across Dark, Light, and Outdoor themes, with `Directionality.ltr` on coordinates, counts, percentages, and currency cells in `Locale('ar')`.

---

## Sprint 17 Stories (`v5.0-alpha` — Configurable Approval & Workflow Engine)

### `[STORY-032]` Configurable Approval Workflow Engine & My Approvals Inbox (`v5.0-alpha`)
- **Sprint:** Sprint 17 (`v5.0-alpha`)
- **Linked PO Goal:** `v5.0` Configurable Approval & Workflow Engine ([VISION_AND_ROADMAP.md §12.3, §12.5](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** `workflow_definitions`, `workflow_instances`, `approval_tasks`, `delegation_rules`, `GET/POST /api/workflows/*`, `GET/POST /api/approvals/*`, `DashboardViewScreen` (**My Approvals Inbox** & **Workflow Rules Builder**)
- **As a** System Owner, Regional Manager / Operations Admin, or Branch Supervisor, **I want** a no-code `If → Then` approval workflow rule builder with SLA countdowns, proxy delegation, and a unified **My Approvals Inbox**, **so that** procurement, cross-branch relocation, and scrap requests route automatically with 100% audit compliance and zero stalled email chains.
- **Acceptance Criteria:**
  1. **No-Code `If → Then` Rule Builder (`workflow_definitions`):**
     - `owner` and `admin` (and branch-scoped `regional_manager`) can create, edit, enable/disable, and reorder routing rules based on **Total Amount** thresholds, **Branch / Region**, **Request Type** (`chiller_procurement`, `cross_branch_relocation`, `scrap_write_off`, `budget_override`), and **Requester Role**.
     - Supports **Serial** (sequential step-by-step), **Parallel** (all designated approvers required simultaneously), and **FYI** (notify-only) stages.
  2. **Unified My Approvals Inbox & 1-Click Decisions (`GET /api/approvals/inbox`, `POST /api/approvals/:taskId/decision`):**
     - Surfaces pending approval tasks scoped strictly to the authenticated approver (or active proxy delegate), showing requester, branch, request type, total amount, ROI/budget context, and rule matched.
     - Approvers can execute **`Approve`**, **`Reject`** (mandatory reason), or **`Request Info`** (returns to requester without cancelling the workflow) in one click.
  3. **Business-Hours SLA Timers & Auto-Escalation:**
     - Each stage enforces configurable SLA thresholds (e.g., `24h` warning reminder → `48h` auto-escalation to next-tier manager or backup group) and displays live countdown badges (`"14h left"`, `"Escalated"`) on inbox cards.
  4. **Out-of-Office Proxy Delegation (`delegation_rules`) & Self-Approval Guardrail:**
     - Users can configure date-bounded proxy delegations (`startDate → endDate`, scoped by request category).
     - Server-side guardrail strictly **blocks a delegate from approving their own submitted requests** (`403 Forbidden`) and stamps all proxy decisions as `"Approved by [Delegate] on behalf of [Approver]"`.
  5. **Immutable Bronze Audit Trail & Arabic RTL:**
     - Every submission, rule evaluation, delegation, SLA escalation, comment, and decision appends an immutable `'approval_event'` to `dbStore.lake_bronze` (exportable as a compliance PDF).
     - Inbox cards, SLA badges, and rule builders use `AppTokens.of(context)` across Dark, Light, and Outdoor themes, with `Directionality.ltr` on amounts, SLA timers, and timestamps in `Locale('ar')`.

---

## Sprint 18 Stories (`v5.0-beta` — Guided Chiller Requisition, 1-Click PO & Serialized Goods Receipt)

### `[STORY-033]` Guided Chiller Requisition, 1-Click PO & Serialized Goods Receipt (`v5.0-beta`)
- **Sprint:** Sprint 18 (`v5.0-beta`)
- **Linked PO Goal:** `v5.0` End-to-End Chiller Procurement Pipeline Stages 1–4 ([VISION_AND_ROADMAP.md §12.2, §12.5](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** `procurement_requisitions`, `purchase_orders`, `goods_receipts`, `asset_passports`, `POST /api/procurement/requisitions`, `POST /api/procurement/orders`, `POST /api/procurement/receipts`, Guided **New Chiller Request Wizard** & **Receive Delivery** flow
- **As a** Branch Supervisor, Regional Manager / Operations Admin, System Owner, or Maintenance Technician, **I want** a 3-step Guided Chiller Request wizard with live branch budget checks, 1-click Purchase Order generation, and mobile QR/Barcode serialized Goods Receipt, **so that** every new chiller is budget-approved, PO-tracked, and serial-tagged from the moment it arrives at the warehouse.
- **Acceptance Criteria:**
  1. **3-Step Guided Requisition Wizard ("New Chiller Request"):**
     - Accessible to `supervisor`, `regional_manager`, `admin`, and `owner` (branch-scoped for `supervisor` and `regional_manager`).
     - Walks the requester through 3 plain-English steps: **Step 1: Select Chillers** (model/capacity, quantity `> 0`, target branch) → **Step 2: Justification & Budget** (business rationale, target white-space outlets, and live **Branch Budget Remaining** preview) → **Step 3: Review & Submit**.
     - Submitting creates a `procurement_requisition` and automatically triggers the `STORY-032` Approval Workflow Engine.
  2. **1-Click Purchase Order (`POST /api/procurement/orders`):**
     - Once a requisition reaches `Approved`, `owner`, `admin`, or `regional_manager` can convert it in 1 click into a branded **Purchase Order (PO)** (`PO-YYYY-NNNN`) with vendor details, expected delivery date, and committed CapEx locked against the branch budget.
     - Supports partial and full vendor fulfillment tracking and printable/exportable PO summary.
  3. **Serialized Goods Receipt & Asset Passport Minting (`POST /api/procurement/receipts`):**
     - Receiving a delivery against an open PO enforces **unique QR/Barcode Serial Number scan/entry** and **arrival condition photo** (`arrived_good` | `damaged`) for **every** physical unit before receipt can be posted (`400 Bad Request` on missing/duplicate serials or missing photo).
     - Posting a valid Goods Receipt automatically mints an immutable **Asset Passport** (`asset_passports`) linking `serialNumber`, `poId`, `unitCost`, `vendorWarrantyMonths`, and initial `warehouse_staged` status, and appends `'procurement_event'` to `dbStore.lake_bronze`.
  4. **Offline Resilience, Themes & Arabic RTL:**
     - Mobile Goods Receipt queues safely in the Offline Outbox (`idempotencyKey`) if warehouse signal is weak; all wizard steps and receipt forms use `AppTokens.of(context)` with `>= 44x44` touch targets and `Directionality.ltr` on PO numbers, serial codes, quantities, and currency totals in `Locale('ar')`.

---

## Sprint 19 Stories (`v5.0-ga` — Warehouse-to-Field GPS Deployment, Lifecycle Governance & Zero-Training UX)

### `[STORY-034]` Warehouse-to-Field GPS Deployment & Asset Lifecycle Governance (`v5.0-ga`)
- **Sprint:** Sprint 19 (`v5.0-ga`)
- **Linked PO Goal:** `v5.0` End-to-End Chiller Procurement & Asset Lifecycle Stages 5–8 ([VISION_AND_ROADMAP.md §12.2, §12.5](../01-product-owner/VISION_AND_ROADMAP.md), [ARCHITECTURE_DECISIONS.md `ADR-011`](../04-tech-lead/ARCHITECTURE_DECISIONS.md))
- **UI/UX & Architecture Spec:** `asset_ledger`, `asset_events` state machine (`procurement -> deployment -> maintenance -> relocation -> disposal`), Warehouse Staging Pool UI, Field Deployment Sheet, Scrap Write-Off Modal
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, Field Sales Rep, or Maintenance Technician, **I want** a live Warehouse Staging Pool, GPS-verified Warehouse-to-Field Deployment, and approval-gated Relocation and Scrap Write-Off workflows, **so that** every chiller maintains an unbroken digital thread from warehouse arrival through field ROI to controlled disposal.
- **Acceptance Criteria:**
  1. **Warehouse Staging Pool (`GET /api/assets/staging`):**
     - Lists all `warehouse_staged` serialized chillers by branch warehouse, model, serial number, PO reference, and **Days-in-Storage** aging badge (highlighting idle stock `> 14 days`).
  2. **Warehouse-to-Field GPS Deployment (`POST /api/assets/:serial/deploy`):**
     - `supervisor`, `regional_manager`, `admin`, `owner` (or assigned `agent` / `technician` executing installation) binds a staged chiller to a specific **Outlet GPS (`lat`, `lng`)**, **Customer/Outlet**, and **Assigned Sales Rep**, requiring an **installation photo sign-off**.
     - Transitions the Asset Passport to `deployed`, creates/updates the live chiller record on `Map View` and `silver.master_chillers`, activates the **CapEx Depreciation Schedule**, and appends an immutable `asset_event` to `dbStore.lake_bronze`.
  3. **Controlled Relocation & Scrap Write-Off Governance:**
     - **Store-to-Store Relocation (`POST /api/assets/:serial/relocate`):** Preserves full `SCD Type 2` location history; cross-branch relocations automatically route through the `STORY-032` Approval Workflow Engine before updating branch ownership.
     - **Photo-Verified Scrap / Write-Off (`POST /api/assets/:serial/dispose`):** Requires `technician` / `supervisor` condition photo evidence and routes through multi-level approval based on remaining **Net Book Value (NBV)** before archiving the Asset Passport to terminal `scrap` / `write_off` state (`409 Conflict` on invalid state transitions).
  4. **RBAC, Themes & Arabic RTL:**
     - Strictly enforces branch/territory scoping for `supervisor`, `agent`, and `technician`; all lifecycle timelines and cards use `AppTokens.of(context)` across Dark, Light, and Outdoor themes with `Directionality.ltr` on serials, GPS coordinates, NBV currency, and dates in `Locale('ar')`.

### `[STORY-035]` Zero-Training Descriptive UX (`"?"` KPI Popovers, 5-Step `WorkflowProgressStepper`, `ContextualHintBanner`) (`v5.0-ga`)
- **Sprint:** Sprint 19 (`v5.0-ga`)
- **Linked PO Goal:** `v5.0` Guided, Descriptive UX Principles ("Zero-Jargon Enterprise") ([VISION_AND_ROADMAP.md §12.4, §12.5](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** Shared UI components (`KpiInfoPopover`, `WorkflowProgressStepper`, `ContextualHintBanner`) across `DashboardViewScreen`, Procurement Wizards, My Approvals Inbox, and Asset Lifecycle views
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, Field Sales Rep, or Maintenance Technician, **I want** plain-English labels, inline `"?"` KPI explainers, a 5-step `"Track Like a Package"` `WorkflowProgressStepper`, and role-aware `ContextualHintBanner` guidance across all screens, **so that** any team member can complete procurement, approval, and field execution tasks in under 60 seconds with zero ERP training.
- **Acceptance Criteria:**
  1. **Plain-English `"?"` KPI Popovers (`KpiInfoPopover`):**
     - Every KPI card, budget-remaining indicator, SLA badge, and decision control renders an accessible `(?)` trigger (`>= 44x44` hit target, keyboard-focusable, `Esc` dismissible).
     - Opening the popover displays a plain-English definition, calculation formula (where applicable), and *"Why am I seeing this?"* action guidance with zero SAP/Oracle jargon.
  2. **5-Step `WorkflowProgressStepper` ("Track Like a Package"):**
     - Renders a visual 5-step progress banner (**1. Requisition → 2. Approval → 3. Purchase Order → 4. Goods Receipt → 5. Field Deployment**) on every procurement and lifecycle detail view.
     - Displays exact current owner, rule rationale (e.g., *"Waiting on Regional Manager — Total ($6,200) exceeds Branch limit ($5,000)"*), and live SLA countdown (`"14h left"`).
  3. **Role-Aware `ContextualHintBanner`:**
     - Displays concise, dismissible/collapsible plain-English next-step hints tailored to the user's active role and current screen state (e.g., *"Scan each chiller's QR serial tag and take an arrival photo to mint its Asset Passport"*).
  4. **Bilingual EN / عربي RTL & Theme Parity:**
     - All popovers, stepper connectors, and hint banners mirror cleanly in `Locale('ar')` (`RTL`), preserve `Directionality.ltr` on embedded numeric values/codes, and adapt to Dark, Light, and Outdoor Field Contrast themes (`AppTokens.of(context)`).

---

## Wave 2 Stories (`SPR-22` – `SPR-24` / `v5.3` – `v5.5` — Inventory, Credit & Trade Promotions)

### `[STORY-038]` Smart Inventory, Warehouse Transfer & Spare-Parts Management (`v5.3`)
- **Sprint:** Sprint 22 (`SPR-22` / `v5.3`)
- **Linked PO Goal:** `v5.3` Smart Inventory, Warehouse Transfer & Spare-Parts Management ([VISION_AND_ROADMAP.md §13.2, §13.3](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** Multi-Warehouse Stock & Spare-Parts Ledger (`warehouse_stock`, `stock_transfers`, `parts_consumptions`, `cycle_counts`), `/api/inventory/*`, `v5.0` Approval Workflow integration, `lake_bronze` (`'inventory_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, or Maintenance Technician, **I want** a unified multi-warehouse chiller & spare-parts ledger with guided inter-branch transfers, technician van-stock consumption linked to repair tickets, and cycle-count reconciliation, **so that** field repairs never stall waiting for parts and warehouse stock accuracy stays `>= 99%`.
- **Acceptance Criteria:**
  1. **Multi-Warehouse Stock & Staging Ledger (`GET /api/inventory/stock`, `POST /api/inventory/stock`):**
     - Tracks ready-to-deploy chillers and critical spare parts (compressors, thermostats, fans, LED strips, door gaskets) per branch warehouse with `onHandQty`, `reservedQty`, `minReorderThreshold`, and `unitCost`.
     - Automatically flags low-stock items (`onHandQty <= minReorderThreshold`) and surfaces replenishment alerts in branch dashboards and the Management by Exception (EBM) feed.
  2. **Guided Inter-Branch Warehouse Transfers (`POST /api/inventory/transfers`, `POST /api/inventory/transfers/:id/dispatch`, `POST /api/inventory/transfers/:id/receive`):**
     - Enforces a 3-step transfer pipeline: **1. Request** (source warehouse, destination warehouse, serial numbers or part SKUs & quantities) → **2. Dispatch** (serial/qty scan confirmation; decrements source stock and marks `in_transit`) → **3. Destination Goods Receipt** (confirms received serials/quantities, increments destination stock, and flags any quantity or damage discrepancy).
     - Tracks in-transit aging (highlighting delayed transfers) and routes cross-branch transfers exceeding policy thresholds through the `STORY-032` Approval Workflow Engine.
  3. **Technician Van Stock & Repair Parts Consumption (`POST /api/inventory/consume`):**
     - Technicians allocate spare parts from branch warehouse or assigned van stock directly to an open Maintenance SLA Ticket (`ticketId` / `chillerCode`) during repair resolution.
     - Automatically decrements stock, updates the chiller's cumulative maintenance **TCO** (`tcoMaintenanceCost`), and triggers low-stock reorder alerts when thresholds are crossed.
  4. **Cycle Count & Shrinkage Reconciliation (`POST /api/inventory/cycle-counts`):**
     - Supports mobile QR/barcode cycle-count submissions comparing physical vs. system quantities; variances outside tolerance automatically create an approval task in the `STORY-032` Workflow Engine before posting stock adjustments.
     - Every stock receipt, transfer, consumption, and cycle-count adjustment appends an immutable `'inventory_event'` to `dbStore.lake_bronze` and persists via `saveDbStore`.
  5. **RBAC, Offline Resilience, Themes & Arabic RTL:**
     - `owner`, `admin`, and `regional_manager` manage global/regional warehouses; `supervisor` and `technician` are strictly scoped to their assigned branch warehouse / van stock; `agent` receives `403 Forbidden` on inventory mutations.
     - Supports offline queuing (`idempotencyKey`) for technician parts consumption and warehouse receiving; all cards and tables use `AppTokens.of(context)` across Dark, Light, and Outdoor themes with `Directionality.ltr` on SKUs, serial numbers, quantities, and currency costs in `Locale('ar')`.

### `[STORY-039]` Customer Credit Limits, DSO Aging & Field Collections (`v5.4`)
- **Sprint:** Sprint 23 (`SPR-23` / `v5.4`)
- **Linked PO Goal:** `v5.4` Customer Credit Limits, DSO Aging & Invoice Collection Engine ([VISION_AND_ROADMAP.md §13.2, §13.3](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** Outlet Credit & DSO Ledger (`customer_credit_profiles`, `credit_invoices`, `field_collections`, `credit_overrides`), `/api/credit/*`, `POST /api/orders` credit-hold check, `Customer360Drawer` Credit & Aging section, `v4.5` EOD Shift Settlement reconciliation, `lake_bronze` (`'collection_event'`, `'credit_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, or Field Sales Agent, **I want** per-outlet credit limits with automated Credit-Hold checks, live DSO aging buckets, on-site field collection capture with photo receipts, and approval-gated credit overrides, **so that** working capital is protected, overdue balances are visible at the moment of order capture, and branch DSO drops by `15–20%`.
- **Acceptance Criteria:**
  1. **Outlet Credit Profile & Hard/Soft Credit-Hold Enforcement (`GET /api/credit/profiles`, `POST /api/credit/profiles`):**
     - Stores per-outlet `creditLimit`, `paymentTerms` (`COD` | `Net-15` | `Net-30` | `Net-60`), `outstandingBalance`, `creditStatus` (`good` | `warning` | `credit_hold`), and `holdPolicy` (`soft_warn` | `hard_block`).
     - During in-visit order capture (`POST /api/orders`), automatically evaluates `outstandingBalance + orderTotal > creditLimit` or overdue `90+ Days` invoices: `hard_block` rejects with `409 Conflict` (`creditHold: true`) unless an active approved override exists; `soft_warn` permits submission with a logged credit-warning flag.
  2. **DSO Aging Buckets & Overdue Radar (`GET /api/credit/aging`):**
     - Computes live **`0–30`**, **`31–60`**, **`61–90`**, and **`90+ Days`** aging buckets plus weighted **DSO (Days Sales Outstanding)** by outlet, rep, and branch.
     - Surfaces the outlet credit utilization bar and aging breakdown inside `Customer360Drawer` and feeds high-risk `61–90` / `90+ Days` accounts into the Management by Exception (EBM) feed.
  3. **Field Collection & Receipt Capture (`POST /api/credit/collections`, `GET /api/credit/collections`):**
     - Field Sales Agents and Supervisors log on-site **`cash`**, **`check`**, or **`bank_transfer`** collections (`amount > 0`, `paymentMethod`, `referenceNumber`, optional invoice allocation, and **photo receipt proof**).
     - Immediately reduces `outstandingBalance` / recalculates `creditStatus`, appends an immutable `'collection_event'` to `dbStore.lake_bronze`, and surfaces total collected cash/checks inside the rep's **EOD Shift Settlement (`STORY-028`)** summary.
  4. **Approval-Gated Credit Override (`POST /api/credit/overrides`):**
     - Allows a Field Sales Agent or Branch Supervisor to request a temporary, date-bounded credit-limit extension or one-time hold release with business justification.
     - Automatically routes into the `STORY-032` Approval Workflow Engine (Finance / `regional_manager` / `owner`) with full DSO aging context, enforcing the self-approval block (`403 Forbidden`).
  5. **RBAC, Offline Resilience, Themes & Arabic RTL:**
     - `agent` is strictly scoped to assigned outlets (`403 Forbidden` on unassigned outlets or credit-limit edits); `supervisor` is branch-scoped; `owner`, `admin`, and `regional_manager` manage global/regional credit policies; `technician` receives `403 Forbidden` on credit/collection endpoints.
     - Field collections queue safely in the Offline Outbox (`idempotencyKey`); all credit bars, aging tables, and collection receipts use `AppTokens.of(context)` across Dark, Light, and Outdoor themes with `Directionality.ltr` on currency amounts, DSO days, and receipt references in `Locale('ar')`.

### `[STORY-040]` Trade Promotions, Rebates & Display Contract Compliance (`v5.5`)
- **Sprint:** Sprint 24 (`SPR-24` / `v5.5`)
- **Linked PO Goal:** `v5.5` Trade Promotions, Rebates & Display Contract Compliance ([VISION_AND_ROADMAP.md §13.2, §13.3](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** Trade Promo & Rebate Engine (`trade_promotions`, `rebate_contracts`, `display_audits`, `gold_promo_roi`), `/api/promotions/*`, `POST /api/orders` auto-promo pricing, `FormFillerDialog` / `Customer360Drawer` Display Compliance & Rebate Tracker, `lake_bronze` (`'promo_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, or Field Sales Agent, **I want** a configurable trade promotion & scheme builder, contractual volume-rebate attainment tracking, geo-stamped photo display-compliance audits that gate rebate payouts, and a Promo ROI analytics mart, **so that** trade spend delivers measurable incremental lift and rebate payouts are released only for verified in-store execution.
- **Acceptance Criteria:**
  1. **Trade Promotion & Scheme Builder (`GET /api/promotions/schemes`, `POST /api/promotions/schemes`):**
     - `owner`, `admin`, and `regional_manager` can create, edit, and activate/deactivate time-bound schemes (`startDate` → `endDate`) supporting **Percentage / Fixed Discounts**, **Free Goods (`Buy X Get Y`)**, and **Seasonal Bundles**, scoped by `branch`, `channel`, or `outletTier`.
     - During in-visit order capture (`POST /api/orders`), eligible active promotions are auto-evaluated and applied with an itemized discount / free-goods breakdown (never exceeding configured promo caps).
  2. **Volume Rebate & Contract Tracker (`GET /api/promotions/contracts`, `POST /api/promotions/contracts`):**
     - Tracks outlet contractual commitments (e.g., quarterly case or revenue targets tied to chiller placement or tiered rebate percentages) with live **Attainment %**, accrued rebate value, and remaining gap to next tier inside `Customer360Drawer` and branch dashboards.
  3. **Display & POSM Contract Compliance Audit (`POST /api/promotions/compliance`):**
     - Structured checklist verifying paid end-caps, cooler branding, planogram adherence, and promotional price tags with mandatory **geo-stamped photo proof** (`<= 100m` geofence verification recorded).
     - Computes a deterministic `complianceStatus` (`compliant` | `non_compliant`) that **gates rebate payout approval**: submitting a rebate payout claim routes through the `STORY-032` Approval Workflow Engine and blocks automatic release (`409 Conflict` / flagged hold) if verified display compliance is missing or failed.
  4. **Promo ROI Analytics Mart (`GET /api/promotions/roi`, `gold_promo_roi`):**
     - Compares baseline vs. incremental sales lift against total trade-promo discounts and rebate accruals by campaign, branch, and outlet segment, surfacing **Promo ROI %** and **Display Compliance Rate %** in Executive BI views.
     - Appends immutable `'promo_event'` records to `dbStore.lake_bronze` on scheme creation, compliance audit submission, and rebate claim decisions.
  5. **RBAC, Themes & Arabic RTL:**
     - `owner`, `admin`, and `regional_manager` manage schemes, contracts, and ROI analytics; `supervisor` reviews branch compliance and rebate attainment; `agent` views eligible promos for assigned outlets and submits on-site display compliance audits; `technician` receives `403 Forbidden` on promotion/rebate endpoints.
     - All promo badges, attainment progress bars, and compliance checklists use `AppTokens.of(context)` across Dark, Light, and Outdoor themes with `>= 44x44` touch targets and `Directionality.ltr` on discount %, target quantities, dates, and currency amounts in `Locale('ar')`.


---

## Wave 1 Stories (Sprints 20–21 / `v5.1`–`v5.2` — AI Copilot & Automated WhatsApp/SMS Approval Bot)

### `[STORY-036]` AI Copilot & Natural-Language Executive Q&A ("Ask Your Data Lake") (`SPR-20` / `v5.1`)
- **Sprint:** Sprint 20 (`SPR-20` / `v5.1`)
- **Linked PO Goal:** `v5.1` AI Copilot & Natural-Language Executive Q&A ([VISION_AND_ROADMAP.md §13.2](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** `POST /api/copilot/ask`, `GET /api/copilot/prompts`, `POST /api/copilot/pins`, `DashboardViewScreen` (**"Ask Bassem AI"** slide-over Copilot Drawer)
- **As a** System Owner, Regional Manager / Operations Admin, or Branch Supervisor, **I want** a conversational **"Ask Bassem AI"** Data Lake Copilot drawer that answers plain-English and Arabic business questions with inline charts, tables, and data-lineage citations, **so that** I can get governed, role-scoped executive and branch insights in under 5 seconds without waiting on manual analyst reports.
- **Acceptance Criteria:**
  1. **Conversational Lakehouse Copilot Drawer (`"Ask Bassem AI"`):**
     - Accessible from `DashboardViewScreen` via a persistent **"Ask Bassem AI"** trigger button (`>= 44x44` hit target), opening a slide-over drawer on desktop (`>= 768px`) and a full-height modal bottom sheet on mobile (`< 768px`).
     - Supports plain-English and Arabic (`EN` / `عربي`) natural-language questions (e.g., *"Which Cairo branches dropped >15% MoM on chiller ROI?"*, *"Show top 10 overdue maintenance tickets this week"*, *"Who are my top 5 reps by strike rate?"*).
     - Displays curated, role-specific **Prompt Starter Chips** and allows pinning recurring Q&A cards to a **Saved Executive Briefings** list.
  2. **Governed Read-Only Semantic Query Planner & Strict RBAC (`POST /api/copilot/ask`):**
     - Requires `requireAuth` + `requireRoles('owner', 'admin', 'regional_manager', 'supervisor')` (`agent` and `technician` receive `403 Forbidden`).
     - Translates user questions into a deterministic, read-only semantic query plan over governed Gold/Silver marts (`gold_rep_productivity`, `gold_branch_performance`, `gold_asset_lifecycle`, `silver.master_chillers`, `service_tickets`, `approval_requests`) using strict column and metric allowlists—**zero raw SQL execution, zero arbitrary JS eval, and prompt-injection resistance** (rejects/neutralizes attempts to override RBAC scope or leak unauthorized tables).
     - Enforces mandatory server-side branch/team predicate injection for `supervisor` and branch-scoped `regional_manager` personas so cross-branch data leakage is impossible (`0%` cross-scope exposure).
  3. **Inline Visual Answers, Data Lineage Citations & 1-Click Drill-Down:**
     - Every response renders a concise narrative answer paired with structured inline visuals where applicable (KPI callout cards, ranked summary table, or trend/bar visualization).
     - Every response includes mandatory **"Data Lineage & Filters Used"** citation pills displaying the exact Gold/Silver mart queried, freshness timestamp, and active RBAC/branch filters.
     - Provides 1-click **"Open in BI Canvas"** (applies matching filters to `CrossFilterPillBar`) and **"Export CSV"** actions directly on the answer card.
  4. **Performance, Auditability, Themes & Arabic RTL:**
     - Resolves in `< 5 seconds` (deterministic semantic planner `< 300ms`) and handles ambiguous or out-of-domain prompts gracefully with suggested valid questions rather than `500` errors.
     - Appends a lightweight `'copilot_query'` audit event (actor, role, matched intent, scope filters, latency) to `dbStore.lake_bronze`.
     - Drawer, message bubbles, citation pills, and inline tables use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes, with `Directionality.ltr` on chiller codes, percentages, currency totals, and timestamps in `Locale('ar')`.

### `[STORY-037]` Automated WhatsApp / SMS Field Alerts & Signed Approval Bot (`SPR-21` / `v5.2`)
- **Sprint:** Sprint 21 (`SPR-21` / `v5.2`)
- **Linked PO Goal:** `v5.2` Automated WhatsApp / SMS Field Alerts & Approval Bot ([VISION_AND_ROADMAP.md §13.2](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** `POST /api/notifications/dispatch`, `GET /api/notifications/logs`, `GET/PUT /api/notifications/preferences`, `POST /api/notifications/broadcast`, `POST /api/notifications/whatsapp/webhook`, Notification Preferences & Broadcast Console (`DashboardViewScreen` / Settings)
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, Field Sales Rep, or Maintenance Technician, **I want** automated WhatsApp and SMS field alerts (SLA breaches, re-opened audits, maintenance dispatches, morning briefings) and a 1-tap signed WhatsApp Approval Bot, **so that** urgent field issues are acknowledged in under 15 minutes and mobile approvals complete without constant app polling.
- **Acceptance Criteria:**
  1. **Event-Driven WhatsApp Business & SMS Notification Gateway (`POST /api/notifications/dispatch`, `GET /api/notifications/logs`):**
     - Supports configurable automated triggers for **SLA Breaches (`>24h` / `>48h`)**, **Re-opened Visit Audits**, **Urgent Maintenance Dispatches**, **Morning `"My Day"` Route Summaries**, and **Pending Approval Requests**.
     - Automatically falls back to **SMS** when WhatsApp delivery fails or times out, recording full delivery receipt status (`queued`, `sent`, `delivered`, `fallback_sms`, `failed`) in `dbStore.notification_logs`.
  2. **Interactive Signed WhatsApp Approval Bot (`POST /api/notifications/whatsapp/webhook`):**
     - Delivers structured approval summaries (requester, branch, request type, total amount, SLA deadline) to eligible approvers with **1-tap `Approve` / `Reject` / `Request Info`** actions backed by short-lived, single-use **HMAC-SHA256 signed action tokens** bound to `(approvalId, approverUserId, stageIndex, nonce, expiresAt)`.
     - Webhook endpoint verifies HMAC signature using timing-safe comparison (`crypto.timingSafeEqual`), rejects expired/replayed/tampered tokens (`401`/`403`/`409`), and enforces the exact `STORY-032` **self-approval prohibition (`403 Forbidden`)** and active proxy delegation checks.
     - Every WhatsApp bot decision advances/finalizes the linked approval request and appends an immutable `'workflow_event'` (`channel: 'whatsapp_bot'`) to `dbStore.lake_bronze`.
  3. **Escalation, Quiet-Hours Governance & Role Preferences (`GET/PUT /api/notifications/preferences`):**
     - Every authenticated user can manage their channel preferences (`whatsapp`, `sms`, `in_app`) and **Quiet-Hours / Business-Hours** delivery window.
     - Non-critical notifications (e.g., morning briefings, FYI updates) are deferred until business hours resume, while critical **SLA Breach** and **Scrap/Emergency** escalations bypass quiet hours according to governance policy.
  4. **Targeted Branch/Team Broadcast Announcements (`POST /api/notifications/broadcast`):**
     - `owner`, `admin`, and `regional_manager` (branch-scoped when assigned) can send targeted WhatsApp/SMS announcements (e.g., urgent price change or promo launch) filtered by `branch` and/or `role`, tracking recipient delivery and read-acknowledgment counts (`agent`, `technician`, and `supervisor` cannot send fleet-wide broadcasts -> `403 Forbidden`).
  5. **Security, Privacy, Themes & Arabic RTL:**
     - Recipient phone numbers are masked in non-owner delivery logs, and webhook secrets/tokens are never exposed in API responses or logs.
     - Notification Preferences, Delivery Logs, and Broadcast UI components use `AppTokens.of(context)` across Dark, Light, and Outdoor themes (`>= 44x44` touch targets), and WhatsApp/SMS message templates support bilingual `EN` and `عربي` (`RTL`) with `Directionality.ltr` on amounts, phone numbers, chiller codes, and SLA timers.

---

## Wave 3 Stories (`SPR-25` – `SPR-27` / `v5.6` – `v5.8` — Predictive Churn, Live IoT Telemetry & Multi-Country Localization)

### `[STORY-041]` Predictive Churn & Outlet Retention Playbooks (`SPR-25` / `v5.6`)
- **Sprint:** Sprint 25 (`SPR-25` / `v5.6`)
- **Linked PO Goal:** `v5.6` Predictive Churn & Outlet Retention Playbooks ([VISION_AND_ROADMAP.md §13.2, §13.3](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** Churn Risk Scoring Engine & Retention Playbooks (`churn_scores`, `retention_playbooks`, `gold_churn_retention`), `/api/retention/*` (`GET /api/retention/scores`, `POST /api/retention/playbooks`, `PATCH /api/retention/playbooks/:id`, `GET /api/retention/summary`), `Customer360Drawer` Churn Risk & Drivers card, `DashboardViewScreen` Win-Back & Save-Rate Dashboard, `lake_bronze` (`'retention_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, or Field Sales Agent, **I want** automated outlet churn-risk scoring with explainable risk drivers, 1-click guided retention playbooks, and a Win-Back & Save-Rate dashboard, **so that** field teams intervene proactively before at-risk outlets stop ordering or switch to competitors (targeting a `25%` churn reduction and `>= 40%` win-back rate).
- **Acceptance Criteria:**
  1. **Outlet Churn Risk Scoring Engine (`GET /api/retention/scores`):**
     - Computes deterministic/statistical churn risk scores (`0–100`) and risk tiers (`Low`, `Watchlist`, `High Risk`) over governed Gold & Silver Lakehouse signals: order frequency drop, declining YTD sales trajectory, rising OOS or competitor shelf-purity breaches, unresolved maintenance SLA tickets, and overdue DSO aging (`61–90` / `90+ Days`).
     - Supports filtering by `branch`, `riskTier`, and `agentId`, resolving in `< 200ms` with graceful handling of missing or sparse historical signals (zero `NaN` scores).
  2. **Explainable Risk Driver Chips:**
     - Every `High Risk` and `Watchlist` outlet surfaces plain-English (and Arabic) reason chips (e.g., *"No order in 28 days"*, *"Chiller purity fell to 62%"*, *"2 open maintenance tickets"*, *"DSO > 60 days"*) inside `Customer360Drawer` and the Management by Exception (EBM) feed, ensuring full transparency into why an outlet is flagged.
  3. **1-Click Automated Retention Playbooks (`POST /api/retention/playbooks`, `PATCH /api/retention/playbooks/:id`):**
     - Enables `owner`, `admin`, `regional_manager`, and `supervisor` to launch guided retention workflows with 1 click—automatically injecting a priority retention stop into the assigned rep's `"My Day"` route, optionally dispatching a Technician tune-up ticket (`STORY-016`), or attaching a targeted win-back promotion (`STORY-040`).
     - Tracks playbook lifecycle (`open` → `in_progress` → `saved` | `churned`) with outcome notes and appends immutable `'retention_event'` records to `dbStore.lake_bronze` (persisted via `saveDbStore`).
  4. **Win-Back & Save-Rate Dashboard (`GET /api/retention/summary`):**
     - Displays active `High Risk` / `Watchlist` counts, saved outlets, save-rate `%`, retained monthly revenue, and playbook effectiveness ranked by branch and supervisor, with 1-click drill-down to `Customer360Drawer`.
  5. **RBAC, Themes & Arabic RTL:**
     - `owner`, `admin`, and `regional_manager` view and manage global/regional churn scores and playbooks; `supervisor` is strictly branch/team-scoped; `agent` views churn risk chips and executes assigned retention stops on their own assigned outlets (`403 Forbidden` on unassigned outlets or cross-branch playbooks); `technician` receives `403 Forbidden` on commercial churn endpoints (seeing only linked maintenance tune-up tickets).
     - All risk pills, driver chips, and save-rate cards use `AppTokens.of(context)` across Dark, Light, and Outdoor themes (`>= 44x44` touch targets) with `Directionality.ltr` on scores, day counts, percentages, and currency amounts in `Locale('ar')`.

### `[STORY-042]` Live Fleet Telemetry & IoT Chiller Temperature / Door-Open Alerts (`SPR-26` / `v5.7`)
- **Sprint:** Sprint 26 (`SPR-26` / `v5.7`)
- **Linked PO Goal:** `v5.7` Live Fleet Telemetry & IoT Chiller Temperature / Door-Open Alerts ([VISION_AND_ROADMAP.md §13.2, §13.3](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** IoT Telemetry Pipeline (`iot_telemetry`, `iot_alerts`, `gold_iot_health`), `POST /api/iot/telemetry` (HMAC/API-key authenticated MQTT/Webhook ingest), `GET /api/iot/chillers/:chillerCode/telemetry`, `GET /api/iot/alerts`, `POST /api/iot/alerts/:id/acknowledge`, `MapViewScreen` Live Telemetry Overlay, `Customer360Drawer` 24h/7d Telemetry Charts, `lake_bronze` (`'iot_telemetry_event'`, `'iot_alert_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, Maintenance Technician, or Field Sales Agent, **I want** live IoT chiller telemetry ingestion (cabinet temperature, compressor power/voltage, door-open frequency, GPS heartbeat), automated cold-chain and tamper alerts, and door-open vs. sales velocity correlation, **so that** cooling failures are detected `60%` faster, spoilage drops by `30%`, and unplugged or unauthorized relocated chillers are flagged immediately.
- **Acceptance Criteria:**
  1. **IoT Telemetry Ingestion Pipeline (`POST /api/iot/telemetry`):**
     - Accepts authenticated MQTT bridge / HTTP webhook payloads (`chillerCode`, `deviceId`, `tempC`, `compressorOn`, `voltageV`, `doorOpenCount`, `lat`, `lng`, `recordedAt`), validates sensor bounds (`400 Bad Request` on malformed payloads; `401`/`403` on missing or invalid HMAC signature / gateway key verified via `crypto.timingSafeEqual`), updates latest chiller telemetry state + time-series buffer, and appends `'iot_telemetry_event'` to `dbStore.lake_bronze`.
  2. **Real-Time Cold-Chain, Power & Geofence Tamper Alerts (`GET /api/iot/alerts`, `POST /api/iot/alerts/:id/acknowledge`):**
     - Evaluates configurable alert thresholds on ingest: sustained high temperature (`tempC > 8°C` for `> 45 min`), sustained power/voltage loss, offline heartbeat timeout, or unexpected GPS movement outside the outlet's registered geofence (`> 150m`).
     - Automatically triggers WhatsApp/SMS/in-app notifications (`STORY-037`), auto-creates or links a Maintenance SLA Ticket (`STORY-016`) for cooling/power faults, appends `'iot_alert_event'` to `dbStore.lake_bronze`, and surfaces active breaches in the Management by Exception (EBM) feed.
  3. **Live Telemetry Map Overlay & Customer 360 Charts (`GET /api/iot/chillers/:chillerCode/telemetry`):**
     - Adds a **`Telemetry`** pin mode on `MapViewScreen` displaying color-coded temperature/online health badges (`Optimal 2–6°C` emerald, `Warning 6–8°C` amber, `Breach > 8°C / Power Loss` red, `Offline` slate).
     - Renders `24h` and `7d` cabinet temperature and door-open activity charts inside `Customer360Drawer` / Asset Passport with threshold reference lines.
  4. **Door-Open vs. Sales Velocity Correlation:**
     - Correlates door-open counts against recent order/invoice velocity to flag **High Footfall / Low Sales** outlets (stockout or competitor leakage alert for Field Sales Reps) and **Zero Door-Opens / Unplugged "Ghost" Chillers** (feeding directly into the Predictive Relocation Watchlist).
  5. **RBAC, Security, Themes & Arabic RTL:**
     - Gateway/webhook secrets are never exposed in API responses or logs; `owner`, `admin`, and `regional_manager` view fleet/regional telemetry and configure alert thresholds; `supervisor` and `technician` are branch-scoped (`technician` can acknowledge and resolve linked cooling/power alerts); `agent` has read-only telemetry visibility for assigned outlets (`403 Forbidden` on unassigned chillers or threshold mutations).
     - All telemetry charts, map badges, and alert cards use `AppTokens.of(context)` across Dark, Light, and Outdoor themes (`>= 44x44` touch targets) with `Directionality.ltr` on temperatures (`°C`), voltages (`V`), coordinates, and timestamps in `Locale('ar')`.

### `[STORY-043]` Multi-Country / Multi-Currency & Full Arabic Localization Pack (`SPR-27` / `v5.8`)
- **Sprint:** Sprint 27 (`SPR-27` / `v5.8`)
- **Linked PO Goal:** `v5.8` Multi-Country / Multi-Currency & Full Arabic Localization Pack ([VISION_AND_ROADMAP.md §13.2, §13.3](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** Multi-Currency & Country Profile Engine (`country_profiles`, `fx_rates`, `localization_bundles`), `/api/localization/*` (`GET/POST /api/localization/countries`, `GET/PUT /api/localization/fx-rates`, `GET /api/localization/convert`), Executive Base-Currency Consolidation Switcher (`DashboardViewScreen`), Country → Region → Branch → Sub-District Hierarchy, 100% Arabic (`عربي`) RTL Localization Pack & Arabic-Font Executive PDF Export
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, Field Sales Agent, or Maintenance Technician operating across MENA and international markets, **I want** native multi-currency ledgers with dated FX consolidation, per-country tax/VAT and workweek SLA profiles, and 100% Arabic (`عربي`) RTL localization across every screen, chart, Copilot response, WhatsApp template, and PDF export, **so that** new country subsidiaries can onboard in under 1 day with zero language or currency friction.
- **Acceptance Criteria:**
  1. **Multi-Currency Ledger & Dated FX Consolidation (`GET/PUT /api/localization/fx-rates`, `GET /api/localization/convert`):**
     - Stores outlet, order, credit, rebate, procurement, and ROI transactions in local currency (`EGP`, `SAR`, `AED`, `KWD`, `USD`, etc.) alongside dated FX rate tables (`effectiveDate`, `fromCurrency`, `toCurrency`, `rate`).
     - Provides an executive **Reporting Currency Switcher** on `DashboardViewScreen` and Executive BI views to consolidate multi-country revenue, DSO, CapEx, and ROI into a selected base reporting currency using deterministic dated rates without mutating underlying local-currency records.
  2. **Country Tax/VAT, Fiscal & Workweek SLA Profiles (`GET/POST /api/localization/countries`):**
     - Configures per-country `countryCode`, `currencyCode`, `vatRatePct`, `workweekDays` (e.g., `Sun–Thu` for MENA vs. `Mon–Fri` for Europe/Americas, automatically governing Business-Hours SLA clocks in `STORY-016` and `STORY-032`), phone country code, and locale-aware number/date formatting.
  3. **Country → Region → Branch → Sub-District Hierarchy:**
     - Extends master-data rollups, cross-filtering, and executive benchmarking to support **Country → Region → Branch → Sub-District** drill-down while preserving 100% backward compatibility for single-country datasets.
  4. **100% Arabic (`عربي`) Full RTL Localization Pack:**
     - Completes full bilingual `EN` / `عربي` coverage across every module—including Executive BI charts, Approval & Procurement Wizards, Data Lake Explorer, AI Copilot (`"Ask Bassem AI"`) answers, WhatsApp/SMS templates, Inventory/Credit/Promotions, Churn Playbooks, IoT Telemetry cards, and **Arabic-font executive/audit PDF exports**.
     - Enforces automatic directional mirroring (`EdgeInsetsDirectional`, `AlignmentDirectional`) while locking `Directionality.ltr` on chiller codes, SKUs, serial numbers, GPS coordinates, phone numbers, and numeric KPIs/currency amounts.
  5. **RBAC, Auditability & Themes:**
     - `owner` and `admin` manage country profiles and FX rate tables (`regional_manager`, `supervisor`, `agent`, and `technician` have read access scoped to their assigned country/branch and receive `403 Forbidden` on FX or country-profile mutations).
     - All FX and country-profile mutations append `'localization_event'` to `dbStore.lake_bronze` and persist via `saveDbStore`. All currency switchers, country selectors, and localized badges use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes (`>= 44x44` touch targets).

---

## Wave 4 Stories (`SPR-28` – `SPR-29` / `v5.9` – `v6.0` — Self-Service Report Designer, PostGIS Multi-Tenant SaaS & Enterprise SSO)

### `[STORY-044]` Self-Service Report Designer & Scheduled Executive PDF Packs (`SPR-28` / `v5.9`)
- **Sprint:** Sprint 28 (`SPR-28` / `v5.9`)
- **Linked PO Goal:** `v5.9` Self-Service Report Designer & Scheduled Executive PDF Packs ([VISION_AND_ROADMAP.md §13.2, §13.3](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** Custom Report Template Builder & Scheduled Pack Engine (`report_templates`, `report_schedules`, `report_runs`), `/api/reports/*` (`GET/POST/DELETE /api/reports/templates`, `POST /api/reports/templates/:id/preview`, `POST /api/reports/templates/:id/export`, `GET/POST/DELETE /api/reports/schedules`, `POST /api/reports/schedules/:id/run`), `DashboardViewScreen` (**Report Designer & Scheduled Packs** workspace), `lake_bronze` (`'report_template_event'`, `'report_schedule_event'`, `'report_delivery_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, or Branch Supervisor, **I want** a self-service report template builder over governed Gold/Silver Data Lakehouse marts with custom calculated KPI formulas, XSS-safe printable HTML/PDF executive packs, CSV/JSON exports, and automated daily/weekly delivery schedules, **so that** leadership eliminates manual PowerPoint/Excel board decks (`90%` less prep time) and receives consistent, bilingual executive packs on time.
- **Acceptance Criteria:**
  1. **Custom Report Template Builder (`GET/POST/DELETE /api/reports/templates`, `POST /api/reports/templates/:id/preview`):**
     - Enables creating, saving, cloning, and previewing custom report templates over governed Gold/Silver Lakehouse marts (`gold_branch_performance`, `gold_rep_productivity`, `gold_asset_lifecycle`, `gold_promo_roi`, `gold_churn_retention`, `silver.master_chillers`).
     - Supports selectable columns (validated against strict per-mart allowlists—zero arbitrary SQL/JS evaluation), dynamic filters (`territory`, `branch`, `country`, `dateRange`), sorting/grouping, and safe **Custom Calculated KPI Formulas** (e.g., `revenue_per_chiller`, `promo_lift_pct`, `visit_conversion_rate`) with optional traffic-light conditional thresholds (`Green` / `Amber` / `Red`).
  2. **XSS-Safe Printable HTML/PDF Executive Pack & CSV/JSON Export (`POST /api/reports/templates/:id/export`):**
     - Generates branded, printable **HTML/PDF executive packs** (cover header, summary KPI cards, formatted data tables, lineage timestamp) as well as **CSV** and **JSON** exports.
     - Strictly HTML-escapes all dynamic template titles, filter values, notes, and cell strings (**zero XSS / script injection**) and supports **bilingual `EN` / `عربي` (`RTL`) headers** with `LTR`-locked numeric KPIs, chiller codes, and dates.
  3. **Automated Daily/Weekly Executive Pack Scheduling (`GET/POST/DELETE /api/reports/schedules`, `POST /api/reports/schedules/:id/run`):**
     - Configures recurring delivery schedules (`cadence: 'daily' | 'weekly' | 'monthly'`, `deliveryTime`, `recipients[]`, `channel: 'email' | 'whatsapp' | 'both'`, `format: 'pdf' | 'csv' | 'json'`, `locale: 'en' | 'ar'`).
     - Supports on-demand test runs (`Run Now`) and logs every template mutation, schedule change, and pack dispatch as an immutable event in `dbStore.lake_bronze` (persisted via `saveDbStore`).
  4. **Role-Based Access, Scope Enforcement & Sharing Governance:**
     - Accessible to `owner`, `admin`, `regional_manager`, and `supervisor` (`agent` and `technician` receive `403 Forbidden`).
     - Enforces mandatory server-side branch/team predicate injection for `supervisor` and branch-scoped `regional_manager` personas on both live previews and scheduled pack executions so cross-branch data leakage is impossible; `Executive Official` shared templates can only be published/deleted by `owner` or `admin`.
  5. **Themes & Arabic RTL Parity:**
     - All builder controls, formula chips, schedule cards, and preview tables use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes (`>= 44x44` touch targets) with full Arabic (`RTL`) mirroring and `Directionality.ltr` on formulas, currency amounts, percentages, and timestamps.

### `[STORY-045]` Full PostgreSQL/PostGIS Production Cutover, Multi-Tenant SaaS & Enterprise SSO SAML/OIDC (`SPR-29` / `v6.0`)
- **Sprint:** Sprint 29 (`SPR-29` / `v6.0`)
- **Linked PO Goal:** `v6.0` Full PostgreSQL/PostGIS Production Cutover, Multi-Tenant SaaS & Enterprise SSO (SAML/OIDC) ([VISION_AND_ROADMAP.md §13.2, §13.3](../01-product-owner/VISION_AND_ROADMAP.md), [ARCHITECTURE_DECISIONS.md `ADR-002`](../04-tech-lead/ARCHITECTURE_DECISIONS.md))
- **UI/UX & Architecture Spec:** Multi-Tenant SaaS Registry, Enterprise SSO Configurator & PostGIS Cutover Readiness (`saas_tenants`, `sso_providers`, `db_cutover_checks`), `/api/enterprise/*` (`GET/POST/PATCH /api/enterprise/tenants`, `GET/POST/PATCH /api/enterprise/sso/providers`, `POST /api/enterprise/sso/test`, `GET /api/enterprise/db/readiness`, `POST /api/enterprise/db/dry-run`), `DashboardViewScreen` (**Enterprise SaaS, SSO & PostGIS Readiness** Console), `lake_bronze` (`'tenant_event'`, `'sso_config_event'`, `'db_cutover_event'`)
- **As a** System Owner or Enterprise Operations Admin, **I want** a multi-tenant SaaS organization registry with strict tenant isolation metadata, an Enterprise SSO (SAML 2.0 / OIDC) identity provider configurator with secret masking and SCIM readiness, and a PostgreSQL/PostGIS production cutover readiness dashboard, **so that** Bassem Sales Platform scales across multiple enterprise organizations with strict Row-Level Security (`RLS`), zero-downtime spatial database migration, and 1-click corporate SSO governance.
- **Acceptance Criteria:**
  1. **Multi-Tenant SaaS Organization Registry (`GET/POST/PATCH /api/enterprise/tenants`):**
     - Manages isolated enterprise tenant organizations with mandatory `tenant_id` (unique immutable slug), `name`, `planTier` (`starter` | `growth` | `enterprise`), `status` (`active` | `suspended` | `provisioning`), `defaultCountry`, `defaultCurrency`, custom branding metadata, feature-flag entitlements, and **Row-Level Security (`RLS`) readiness** status.
     - Validates uniqueness (`409 Conflict` on duplicate `tenant_id`) and enforces strict tenant isolation boundaries so tenant-scoped operations cannot cross tenant partitions.
  2. **Enterprise SSO Configuration — SAML 2.0 & OIDC (`GET/POST/PATCH /api/enterprise/sso/providers`, `POST /api/enterprise/sso/test`):**
     - Configures corporate identity providers (`protocol: 'saml2' | 'oidc'`, e.g., Microsoft Entra ID, Okta, Google Workspace) with `tenant_id`, `issuerUrl`, `metadataUrl` / `discoveryUrl`, `clientId` / `entityId`, `clientSecret` / signing certificate, `roleMappings`, MFA enforcement toggle, and **SCIM 2.0 provisioning readiness** status.
     - **Strict Secret Masking on Read:** API `GET` responses and audit logs **never** return raw `clientSecret`, private keys, or SCIM bearer tokens—returning only masked indicators (e.g., `hasClientSecret: true`, `secretPreview: '••••abcd'`).
     - Rejects non-HTTPS issuer/metadata URLs in production mode (`400 Bad Request`) and provides a non-destructive metadata/configuration validation endpoint (`POST /api/enterprise/sso/test`).
  3. **PostgreSQL / PostGIS Production Cutover Readiness Dashboard (`GET /api/enterprise/db/readiness`, `POST /api/enterprise/db/dry-run`):**
     - Surfaces real-time production cutover telemetry: PostgreSQL + PostGIS schema DDL parity, GiST spatial index readiness (`ST_DWithin` geofencing, heatmaps, lasso queries), **Row-Level Security (`RLS`)** policy verification per table, **HA / Point-in-Time Recovery (PITR)** backup status, connection-pool health, and **zero-downtime dual-write / migration adapter** dry-run checks.
     - Displays clear pass/warn/fail readiness checklists and record parity counts without exposing raw database connection strings or credentials.
  4. **Strict `owner` / `admin` Governance & Immutable Audit Trail:**
     - Strictly restricted to `owner` and `admin` roles (`regional_manager`, `supervisor`, `agent`, and `technician` receive `403 Forbidden`; destructive tenant suspension or cutover activation requires `owner`).
     - Every tenant creation/update, SSO provider change, and database dry-run appends an immutable `'tenant_event'`, `'sso_config_event'`, or `'db_cutover_event'` to `dbStore.lake_bronze` (persisted via `saveDbStore`) with actor, timestamp, and sanitized metadata.
  5. **Themes & Arabic RTL Parity:**
     - Enterprise Tenant Registry, SSO Configurator, and PostGIS Readiness cards use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes (`>= 44x44` touch targets) with Arabic (`RTL`) layout parity and `Directionality.ltr` on `tenant_id` slugs, URLs, protocols, and readiness metrics.

---

## Sprints 30–31 Stories (`SPR-30` – `SPR-31` / `v6.1` – `v6.2` — Admin User & Role Assignment + Role Permission Matrix)

### `[STORY-046]` Admin User & Role Management Console (`SPR-30` / `v6.1`)
- **Sprint:** Sprint 30 (`SPR-30` / `v6.1`)
- **Linked PO Goal:** `v6.1` Admin-Controlled User Directory, 5-Tier Role Assignment & Territory Scoping ([VISION_AND_ROADMAP.md](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** Admin User & Role Management Console (`/api/users`, `/api/users/:id`, `/api/users/:id/reset-password`, `/api/users/:id/status`), `SalesAgentsScreen` / Admin User & Role Console, `lake_bronze` (`'user_admin_event'`)
- **As a** System Owner or Regional Manager / Operations Admin, **I want** a centralized Admin User & Role Management Console to create accounts, assign any of the 5 hierarchy roles, scope branches and supervised sales reps, reset passwords, and soft-deactivate accounts with strict privilege-escalation guardrails, **so that** access provisioning is 100% admin-controlled, auditable, and aligned with real-world territory hierarchies.
- **Acceptance Criteria:**
  1. **Admin-Controlled User Creation & 5-Tier Role Selection (`POST /api/users`, `PUT/PATCH /api/users/:id`):**
     - Enables `owner` and `admin` / `regional_manager` to create, view, search, filter, and edit user accounts across all 5 platform tiers: **`owner`** (System Owner), **`admin` / `regional_manager`** (Regional Manager / Admin), **`supervisor`** (Branch Supervisor), **`agent`** (Field Sales Rep), and **`technician`** (Maintenance Technician).
     - Validates unique email/username (`409 Conflict` on duplicates) and enforces strong initial password rules (minimum 8 characters with uppercase, lowercase, digit, and special character; hashed with PBKDF2 SHA-512 + unique per-user salt).
  2. **Branch & Supervised-Rep Territory Assignment:**
     - Allows assigning a **`branch` / `area`** scope for `regional_manager`, `supervisor`, `agent`, and `technician` accounts, and selecting explicit **`team_agent_ids` (supervised reps)** for `supervisor` accounts so territory isolation and audit review queues populate automatically.
  3. **Admin Password Reset & Soft-Deactivation (`POST /api/users/:id/reset-password`, `PATCH /api/users/:id/status`):**
     - Admins/Owners can reset a user's password on demand (enforcing password complexity and immediately invalidating legacy credentials).
     - Supports **soft-deactivation** (`status: 'active' | 'inactive'`), blocking deactivated users from authenticating (`403 Forbidden` on login and active session checks) while preserving 100% of historical visits, orders, chillers, and audit attribution (no destructive hard-delete).
  4. **Strict Privilege-Escalation Protection:**
     - **Non-owners cannot create, edit, promote to, reset the password of, or deactivate an `owner` account** (`403 Forbidden` enforced server-side and reflected in UI role pickers by hiding/disabling the `owner` option for non-owners).
     - Prevents an admin from self-escalating their own role or deactivating the last active `owner` account (`409 Conflict` / `403 Forbidden`).
     - `supervisor`, `agent`, and `technician` roles receive `403 Forbidden` on user-management mutations.
  5. **Immutable Bronze Audit Logging, Themes & Arabic RTL Parity:**
     - Every user creation, role change, branch/team reassignment, password reset, and soft-deactivation/reactivation appends an immutable `'user_admin_event'` (actor, target user ID, changed fields—never raw passwords—and timestamp) to `dbStore.lake_bronze` and persists via `saveDbStore`.
     - All directory cards, role badges, scope pickers, and confirmation dialogs use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes (`>= 44x44` touch targets) with Arabic (`RTL`) layout parity and `Directionality.ltr` on emails, usernames, phone numbers, and timestamps.

### `[STORY-047]` Configurable Role & Permission Matrix (`SPR-31` / `v6.2`)
- **Sprint:** Sprint 31 (`SPR-31` / `v6.2`)
- **Linked PO Goal:** `v6.2` Dynamic Role × Module × Action Governance & Policy Matrix ([VISION_AND_ROADMAP.md](../01-product-owner/VISION_AND_ROADMAP.md))
- **UI/UX & Architecture Spec:** Role & Permission Matrix Engine (`role_permissions`), `GET /api/permissions/matrix`, `PUT /api/permissions/matrix`, `POST /api/permissions/matrix/reset`, `GET /api/auth/me` (resolved `permissions` payload), Admin Permission Matrix UI, `lake_bronze` (`'permission_matrix_event'`)
- **As a** System Owner or Regional Manager / Operations Admin, **I want** an interactive Role × Module × Action permission matrix persisted to cloud storage and returned on `/api/auth/me` with an immutable `owner` safety guardrail and 1-click reset-to-default policy, **so that** operational capabilities can be tailored to company governance without code deployments while guaranteeing owners can never be locked out.
- **Acceptance Criteria:**
  1. **Interactive Role × Module × Action Permission Matrix (`GET/PUT /api/permissions/matrix`):**
     - Displays and persists granular boolean toggles across every configurable role (`owner`, `admin` / `regional_manager`, `supervisor`, `agent`, `technician`) × platform module (e.g., Dashboard/BI, Map & Routing, Master Uploads, Data Table, Territory Assignment, Visit Audits, Forms Manager, Maintenance/IoT, Procurement & Approvals, Inventory, Credit & Collections, Promotions, Reports, User & Permission Admin) × 6 standard actions: **`view`**, **`create`**, **`edit`**, **`approve`**, **`delete`**, and **`export`**.
     - Validates role keys, module keys, and action keys against strict server-side allowlists (`400 Bad Request` on unknown keys or non-boolean values).
  2. **Cloud Storage Persistence & `/api/auth/me` Hydration:**
     - Saves all matrix updates durably via `saveDbStore` (cloud storage / Vercel Blob) so policy changes survive cold starts and serverless restarts.
     - `GET /api/auth/me` includes the authenticated user's resolved `permissions` object for their active role so the Flutter frontend dynamically adapts visible tabs, action buttons, and export controls immediately after refresh/login, while backend routes continue enforcing authoritative server-side checks.
  3. **Immutable `owner` Safety Guardrail:**
     - The `owner` role is permanently locked to full `true` permissions across all modules and actions; any API attempt to revoke or modify `owner` permissions is rejected server-side (`403 Forbidden` / `400 Bad Request`), and `owner` checkboxes render locked/read-only in the UI with a clear safety tooltip so administrators can never lock themselves out.
     - Only `owner` and `admin` / `regional_manager` can view/update the matrix (`supervisor`, `agent`, and `technician` receive `403 Forbidden` on matrix mutation endpoints).
  4. **Reset-to-Default Policy (`POST /api/permissions/matrix/reset`):**
     - Provides a confirmation-gated **Reset to Defaults** action that restores the baseline factory permission matrix for all non-owner roles (while preserving immutable `owner` full access) and persists immediately via `saveDbStore`.
  5. **Immutable Bronze Audit Trail, Themes & Arabic RTL Parity:**
     - Every matrix update and reset-to-default appends an immutable `'permission_matrix_event'` (actor, role, module/action diff or `'reset_to_defaults'`, timestamp) to `dbStore.lake_bronze`.
     - Matrix grid, sticky role/module headers, toggle switches, and locked `owner` badges use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes (`>= 44x44` touch targets) with Arabic (`RTL`) layout parity and `Directionality.ltr` on role/module keys and timestamps.

---

## Wave A Stories (`SPR-32` – `SPR-33` / `v6.3` – `v6.4` — Governed SKU Catalog, Locked Channel Pricing, Hard Credit-Hold & Invoice-Level Collections)

### `[STORY-048]` Governed SKU Master, Channel Price Lists, Multi-SKU Order Cart & Hard Credit-Hold Gate (`SPR-32` / `v6.3`)
- **Sprint:** Sprint 32 (`SPR-32` / `v6.3`)
- **Linked PO Goal:** `v6.3` Governed SKU Master, Channel Price Lists, Multi-SKU Order & Active FOC/Promo Engine, Hard Credit-Hold Enforcement ([VISION_AND_ROADMAP.md §15.2](../01-product-owner/VISION_AND_ROADMAP.md), [ARCHITECTURE_DECISIONS.md `ADR-014`](../04-tech-lead/ARCHITECTURE_DECISIONS.md))
- **UI/UX & Architecture Spec:** `dbStore.sku_master`, `dbStore.channel_price_lists`, `/api/catalog/*` (`GET/POST/PATCH /api/catalog/skus`, `GET/POST/PATCH /api/catalog/price-lists`, `POST /api/catalog/price-quote`), hardened `POST /api/orders` (server-authoritative pricing, active FOC/promo evaluation, `409 CREDIT_HOLD_BLOCKED`, single-use `price_override` & `credit_hold_release` approval tokens), Catalog & Price Lists Management UI, Multi-SKU Order Cart (`Customer360Drawer` / Visit Flow), `lake_bronze` (`'catalog_event'`, `'order_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, or Field Sales Rep, **I want** a governed SKU Master with multi-UOM conversions, effective-dated Channel Price Lists, a fast Multi-SKU Order Cart with automatic FOC/promo evaluation, and a server-enforced Hard Credit-Hold gate with approval-based overrides, **so that** every commercial order maintains 100% price-list integrity, deterministic VAT and promotion math, and real-time working-capital protection with zero unauthorized price tampering.
- **Acceptance Criteria:**
  1. **Governed SKU Master & Multi-UOM Conversions (`GET/POST/PATCH /api/catalog/skus`):**
     - Manages centralized product master records (`skuCode`, EN `name`, AR `nameAr`, `brand`, `category`, `barcode`, `baseUom`, `uomConversions: { piece, pack, case }`, `unitCost`, `baseListPrice`, `vatRatePct`, `shelfLifeDays`, `isMsl`, `isActive`).
     - Enforces unique `skuCode` (`409 Conflict` on duplicates) and validates positive UOM conversion factors (`400 Bad Request` on unknown/inactive SKU, invalid UOM, or `qty <= 0`).
     - Mutations are restricted to `owner`, `admin`, and `regional_manager` (`supervisor`, `agent`, and `technician` receive `403 Forbidden`), while all authenticated users can read active catalog entries.
  2. **Effective-Dated Channel Price Lists & Price Quote Preview (`GET/POST/PATCH /api/catalog/price-lists`, `POST /api/catalog/price-quote`):**
     - Configures effective-dated (`effectiveFrom`, `effectiveTo`), priority-ordered price lists per commercial channel (`traditional_trade`, `modern_trade`, `horeca`, `wholesale`, `key_account`, `all`) and `branch`.
     - Resolves unit prices deterministically in order: active `(channel, branch)` → `(channel, 'ALL')` → `('all', 'ALL')` by highest `priority` (converting UOMs via `uomConversions` when another UOM is listed) → fallback to `round2(sku.baseListPrice * uomConversions[uom])`.
     - `POST /api/catalog/price-quote` executes a deterministic dry-run returning `{ items[], grossAmount, promoDiscount, netBeforeTax, vatAmount, grandTotal, appliedPromoIds[] }` along with eligible FOC free-goods quantities.
  3. **Server-Authoritative Multi-SKU Order Cart & Active FOC/Promo Engine (`POST /api/orders`):**
     - Unconditionally ignores any client-submitted `unitPrice`, `lineTotal`, `discountAmount`, `vatAmount`, or `totalAmount`—recomputing every line server-side from authoritative `sku_master`, `channel_price_lists`, active `dbStore.promotions` (`Buy X Get Y` FOC and volume slab discounts), and SKU `vatRatePct`.
     - **Controlled Price Override Exception:** Accepts a custom `unitPrice` *only* when the request supplies an `approved`, unexpired, unconsumed `priceOverrideApprovalId` in `dbStore.approval_requests` (`requestType: 'price_override'`, matching `chillerCode`, `skuCode`, and `approvedUnitPrice`); invalid, expired, mismatched, or replayed tokens return `403 Forbidden` (`errorCode: 'PRICE_OVERRIDE_INVALID'`). Valid tokens are consumed atomically (`consumedByOrderId = order.id`).
  4. **Hard Credit-Hold Gate (`409 CREDIT_HOLD_BLOCKED`) & Single-Use Workflow Release:**
     - Evaluates outlet `credit_accounts` exposure (`projectedExposure = round2(currentBalance + order.grandTotal)`) before committing orders.
     - Hard-blocks with HTTP **`409 Conflict`** (`errorCode: 'CREDIT_HOLD_BLOCKED'`) and exact exposure breakdown (`currentBalance`, `creditLimit`, `orderAmount`, `projectedExposure`, `overdue90Plus`, `manualCreditHold`, `creditHoldReason`) whenever `manualCreditHold === true` (including bounced-PDC auto-freeze), `(agingBuckets['90+'] || 0) > 0`, or (`paymentTerms !== 'cash'` and `creditLimit > 0 && projectedExposure > creditLimit`).
     - Permits a single-use bypass *only* when `creditHoldReleaseId` matches an `approved`, unexpired, unconsumed `dbStore.approval_requests` record (`requestType: 'credit_hold_release'`, matching outlet, `approvedMaxOrderAmount >= order.grandTotal`), atomically stamping `consumedByOrderId = order.id` and appending `'order_event'` (`action: 'credit_hold_bypassed'`) to `dbStore.lake_bronze`.
  5. **RBAC, Immutable Audit Trail, Themes & Arabic RTL Parity:**
     - `technician` receives `403 Forbidden` on commercial order creation; `agent` and `supervisor` remain strictly territory/branch-scoped (`403 Forbidden` on unassigned outlets).
     - All SKU/price-list changes, orders, price overrides, and credit-hold bypasses append immutable events to `dbStore.lake_bronze` and persist via `saveDbStore`.
     - Catalog Console, Multi-SKU Order Cart, FOC badges, and Credit-Hold banners use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes (`>= 44x44` touch targets) with Arabic (`RTL`) layout parity and `Directionality.ltr` on SKU codes, barcodes, unit prices, VAT %, and currency totals.

### `[STORY-049]` Invoice-Level Cash/Cheque Collections, PDC Bounce Auto-Freeze & Egypt ETA QR Receipts (`SPR-33` / `v6.4`)
- **Sprint:** Sprint 33 (`SPR-33` / `v6.4`)
- **Linked PO Goal:** `v6.4` Invoice-Level Cash/Cheque Collections, PDC Bounce Auto-Freeze, Egypt ETA E-Invoice QR Metadata & Mobile Collect UI ([VISION_AND_ROADMAP.md §15.2](../01-product-owner/VISION_AND_ROADMAP.md), [ARCHITECTURE_DECISIONS.md `ADR-014`](../04-tech-lead/ARCHITECTURE_DECISIONS.md))
- **UI/UX & Architecture Spec:** `dbStore.invoices` (with `etaInvoiceMeta.tlvBase64Qr`), `GET /api/finance/invoices`, `GET /api/finance/invoices/:id`, invoice-allocated `POST /api/finance/collections`, `PATCH /api/finance/collections/:id/pdc-status`, Mobile Collect UI & Egypt ETA QR Receipt Viewer (`Customer360Drawer` / Finance & Collections workspace), `lake_bronze` (`'invoice_event'`, `'finance_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, or Field Sales Rep, **I want** auto-issued immutable invoices with Egypt ETA e-Invoice TLV QR metadata, strict invoice-level Cash/Cheque/PDC field collections, and atomic PDC bounce auto-freeze governance, **so that** every collected pound reconciles against exact open invoices, bounced cheques immediately freeze credit risk, and outlets receive compliant digital/printable tax receipts.
- **Acceptance Criteria:**
  1. **Auto-Issued Immutable Invoices & Egypt ETA E-Invoice QR Metadata (`GET /api/finance/invoices`, `GET /api/finance/invoices/:id`):**
     - Every confirmed order automatically creates an immutable `dbStore.invoices` record (`invoiceNumber: 'INV-YYYYMMDD-XXXX'`, `orderId`, `grossAmount`, `promoDiscount`, `netBeforeTax`, `vatAmount`, `grandTotal`, `paidAmount`, `balanceDue`, `status: 'issued' | 'partially_paid' | 'paid'`, `dueDate`) and updates `credit_accounts.currentBalance` and `agingBuckets['0-30']` for credit orders.
     - Deterministically generates compliant **Egypt ETA** invoice metadata (`etaUuid`, `taxRegistrationNumber`, `sellerName`, `issuedAtIso`, `grandTotal`, `vatAmount`, and 5-tag **`tlvBase64Qr`** encoding Seller Name, Seller TRN, ISO-8601 Timestamp, Total Incl. VAT, and VAT Amount) rendered as a scannable QR code on digital and printable receipts.
  2. **Strict Invoice-Level Field Collections (`POST /api/finance/collections`):**
     - Supports `cash`, `cheque` (PDC), `bank_transfer`, and `mobile_wallet` collections allocated explicitly against one or more open invoices (`allocations: [{ invoiceId, amount }]`), rejecting any allocation exceeding an invoice's `balanceDue` (`400 Bad Request`) so zero unapplied cash is posted.
     - For immediately settled methods (`cash`, `bank_transfer`, `mobile_wallet`), atomically updates each target invoice's `paidAmount`, `balanceDue`, and `status` (`partially_paid` | `paid`) and decrements `credit_accounts.currentBalance` (FIFO oldest aging bucket `'90+' -> '61-90' -> '31-60' -> '0-30'`).
  3. **Post-Dated Cheque (PDC) Lifecycle & Bounce Auto-Freeze (`PATCH /api/finance/collections/:id/pdc-status`):**
     - Collections with `paymentMethod === 'cheque'` mandate `chequeNumber`, `bankName`, and `maturityDate`, record `pdcStatus: 'pending'`, and **do not** reduce `credit_accounts.currentBalance` or `invoices.balanceDue` while pending (incrementing `account.pendingPdcAmount` instead).
     - `pending -> cleared` (`owner`, `admin`, `regional_manager`): decrements `pendingPdcAmount`, reduces `currentBalance` FIFO across aging buckets, allocates payment to target/oldest open invoices, and stamps `clearedAt`.
     - `pending -> bounced` (`owner`, `admin`, `regional_manager`): decrements `pendingPdcAmount`, preserves `currentBalance` and invoice `balanceDue`, **atomically auto-freezes the outlet** (`manualCreditHold = true`, `creditHoldReason = 'PDC_BOUNCED'`, increments `bouncedChequeCount`), appends `'finance_event'` (`action: 'pdc_bounced_auto_freeze'`) to `dbStore.lake_bronze`, and surfaces a `'critical'` exception alert for Finance & Branch Supervisors.
     - Any attempt to transition out of terminal states (`cleared` or `bounced`) returns **`409 Conflict`** (`errorCode: 'PDC_STATE_TERMINAL'`).
  4. **Mobile Collect UI & Printable/Shareable ETA QR Receipt:**
     - Inside `Customer360Drawer` and the Visit Flow, reps view aging-sorted open invoices with 1-tap **`Collect Full`** / **`Collect Partial`** allocation, live remaining-balance preview, PDC cheque metadata & photo proof capture, and instant receipt share/print displaying the scannable Egypt ETA QR code.
  5. **RBAC, Immutable Audit Trail, Themes & Arabic RTL Parity:**
     - `agent` can view open invoices and record collections strictly for assigned outlets (`403 Forbidden` on unassigned outlets or PDC clearance/bounce transitions); `supervisor` is branch-scoped; `owner`, `admin`, and `regional_manager` manage PDC clearance/bounce transitions; `technician` receives `403 Forbidden`.
     - All invoice issuances, collections, and PDC state changes append immutable events to `dbStore.lake_bronze` and persist via `saveDbStore`.
     - Invoice cards, PDC status pills (`Pending` amber, `Cleared` emerald, `Bounced` red), allocation inputs, and ETA QR receipt dialogs use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes (`>= 44x44` touch targets) with Arabic (`RTL`) layout parity and `Directionality.ltr` on invoice numbers, TRN, cheque numbers, dates, and currency amounts.

---

## Wave B Stories (`SPR-34` – `SPR-35` / `v6.5` – `v6.6` — Day 1–6 PJP Beat Plans, True Field KPIs, Quota Commissions, Van Stock, RTV & EOD Settlement)

### `[STORY-050]` Day 1–6 PJP Beat Plans, True Field KPIs, Quota-Based Commissions, Chiller QR Check-In & Accompanied 7-Steps Coaching (`SPR-34` / `v6.5`)
- **Sprint:** Sprint 34 (`SPR-34` / `v6.5`)
- **Linked PO Goal:** `v6.5` Day 1–6 PJP Beat Plans, True Field KPIs, Target Cascading, Quota-Based Commissions, Chiller QR Check-In, No-Order Reasons & Accompanied 7-Steps Coaching ([VISION_AND_ROADMAP.md §15.2](../01-product-owner/VISION_AND_ROADMAP.md), [ARCHITECTURE_DECISIONS.md `ADR-014` §3](../04-tech-lead/ARCHITECTURE_DECISIONS.md))
- **UI/UX & Architecture Spec:** `dbStore.pjp_beats`, `dbStore.sales_targets`, `dbStore.no_order_logs`, `dbStore.outlet_onboarding_requests`, `/api/pjp/*` (`GET/POST /api/pjp/beats`, `PUT /api/pjp/beats/:id`, `GET /api/pjp/today`, `GET/POST /api/pjp/targets`, `POST/GET /api/pjp/no-order`, `POST/GET /api/pjp/outlets/onboard`), `GET /api/workforce/commissions?period=YYYY-MM`, `POST /api/workforce/coaching` (Accompanied 7-Steps of the Call Scorecard), `backend/services/dataLake.js` (True FMCG KPIs), PJP Beat Plan & Targets UI, Fast No-Order Sheet, New Outlet Onboarding Wizard, `lake_bronze` (`'pjp_event'`, `'no_order_event'`, `'outlet_onboarding_event'`, `'coaching_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, or Field Sales Rep, **I want** structured Day 1–6 Permanent Journey Plans (PJP) with Chiller QR Check-In, mandatory No-Order Reason capture, approval-gated New Outlet Onboarding, true FMCG productivity KPIs, quota-based net-revenue commissions, and Accompanied 7-Steps supervisor coaching scorecards, **so that** every rep executes a disciplined daily route, non-buying visits yield actionable market intelligence, incentives reflect true quota attainment, and supervisors coach field execution systematically.
- **Acceptance Criteria:**
  1. **Day 1–6 PJP Beat Plans & Today's Sequenced Route (`GET/POST /api/pjp/beats`, `PUT /api/pjp/beats/:id`, `GET /api/pjp/today`):**
     - Configures weekly, bi-weekly (`biweekly_odd`, `biweekly_even`), and monthly Permanent Journey Plans across `dayOfWeek` (`1..6`, aligned to tenant workweek) with explicit outlet `sequence` (`>= 1`), `chillerCode`, `customerName`, and `isActive` status.
     - `GET /api/pjp/today` (`?date=YYYY-MM-DD`, `?agentId=`) resolves the rep's active beats matching `dayOfWeek` and ISO week parity, sorts ascending by `sequence`, clearly distinguishes **Planned PJP Calls** from **Ad-Hoc / Off-Route Calls**, and enriches each stop with live `visitStatus` (`pending`, `ordered`, `no_order`, `audited`).
     - Beat mutations are restricted to `owner`, `admin`, `regional_manager`, and branch-scoped `supervisor` (`agent` and `technician` receive `403 Forbidden` on writes; `agent` reads own beats only).
  2. **Chiller QR Check-In, Mandatory No-Order Reasons & New Outlet Onboarding (`POST/GET /api/pjp/no-order`, `POST/GET /api/pjp/outlets/onboard`):**
     - Supports **Chiller QR Check-In** on arrival to verify physical presence and asset serial number alongside the 100m GPS geofence check; any scanned serial mismatch automatically flags an asset-relocation exception for Supervisor review.
     - A visit closed without a confirmed order requires a structured **`no_order_logs`** entry with a mandatory `reasonCode` (`shop_closed`, `owner_absent`, `sufficient_stock`, `price_objection`, `competitor_promo`, `credit_hold`, `other`), optional notes, and 100m geofence verification (`checkInLat`, `checkInLng`, `checkInDistanceM`, `geofenceVerified`), appending `'no_order_event'` to `dbStore.lake_bronze`.
     - **New Outlet Onboarding (`POST /api/pjp/outlets/onboard`):** Field reps or supervisors submit new prospects (`outletName`, `channel`, `phone`, `taxNumber`, `lat`, `lng`, `photoUrl`, `requestedCreditLimit`), creating an `outlet_onboarding_requests` record linked to an `approval_requests` workflow (`requestType: 'outlet_onboarding'`). Upon approval, the system automatically provisions the outlet in `dbStore.chillers`, initializes `dbStore.credit_accounts`, and optionally appends a `pjp_beats` entry.
  3. **True FMCG Field KPIs (`backend/services/dataLake.js`, `GET /api/productivity/360`):**
     - Deterministically computes and exposes across rep, supervisor, and branch rollups:
       - **Beat Adherence / Coverage %:** `P > 0 ? round2((V_planned / P) * 100) : null`
       - **Eco-Calls (Productive Calls):** distinct outlets with `>= 1` confirmed order (`grandTotal > 0`)
       - **Strike Rate %:** `V > 0 ? round2((E / V) * 100) : 0` (where `V` is distinct outlets visited across `form_responses`, `orders`, and `no_order_logs`)
       - **Drop Size (Value & Cases):** `O > 0 ? round2(sum(order.netBeforeTax) / O) : 0` and `O > 0 ? round2(sum(order.totalCases) / O) : 0`
       - **LPPC (Lines Per Productive Call):** `O > 0 ? round2(L / O) : 0`
  4. **Top-Down Sales Targets & Quota-Based Commissions (`GET/POST /api/pjp/targets`, `GET /api/workforce/commissions?period=YYYY-MM`):**
     - Supports cascading monthly `sales_targets` (`period: 'YYYY-MM'`, `agentId`, `branch`, `revenueTarget`, `volumeTargetCases`, `ecoCallsTarget`, `strikeRateTargetPct`, `baseCommissionEgp`, `skuTargets[]`).
     - Commission calculation looks up the exact `(agentId, period)` target row—**never fabricating a target** (if absent, returns `hasTarget: false, attainmentPct: null, projectedPayoutEgp: 0`).
     - Computes `attainmentPct = round2((actualNetRevenue / revenueTarget) * 100)` strictly on **net invoiced revenue** (excluding cancelled orders and deducting RTV credit notes), applies tiered multipliers (`< 80%: 0.0x`, `80–99.9%: 1.0x`, `100–114.9%: 1.25x`, `>= 115%: 1.5x`), enforces the `geofenceCompliancePct >= 85%` compliance gate (`gatePassed: false` applies `0.5x` holdback), and deducts `bouncedPdcPenalty` for unresolved bounced PDCs in the period.
  5. **Accompanied 7-Steps of the Call Coaching, RBAC & RTL Parity (`POST /api/workforce/coaching`):**
     - Enables `supervisor`, `regional_manager`, `admin`, and `owner` to log structured accompanied ride-along scorecards grading all **7 FMCG Call Steps** (`1. Pre-Call Prep`, `2. Greeting & Relationship`, `3. Stock & Chiller Audit`, `4. Presentation & Pitch`, `5. Objection Handling`, `6. Order & Collection Close`, `7. Merchandising & Next-Call Plan`) with coaching notes, follow-up actions, and historical trend tracking per rep (persisted in `dbStore.coaching_notes` + `lake_bronze`).
     - `technician` receives `403 Forbidden` on PJP, targets, commissions, and commercial coaching endpoints. All PJP beat cards, No-Order sheets, target gauges, and 7-Steps coaching scorecards use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes (`>= 44x44` touch targets) with Arabic (`RTL`) layout parity and `Directionality.ltr` on chiller codes, dates, coordinates, currency amounts, and KPI percentages.

### `[STORY-051]` Finished-Goods Van Stock Load-Out, Live Deduction, Returns/Expired RTV Credit Notes & EOD Cash/Stock Settlement (`SPR-35` / `v6.6`)
- **Sprint:** Sprint 35 (`SPR-35` / `v6.6`)
- **Linked PO Goal:** `v6.6` Finished-Goods Van Stock Load-Out, Live Deduction, Returns/Expired (RTV Credit Notes) & EOD Cash/Stock Settlement ([VISION_AND_ROADMAP.md §15.2](../01-product-owner/VISION_AND_ROADMAP.md), [ARCHITECTURE_DECISIONS.md `ADR-014` §4](../04-tech-lead/ARCHITECTURE_DECISIONS.md))
- **UI/UX & Architecture Spec:** `dbStore.van_loadouts`, `dbStore.van_stock`, `dbStore.sales_returns`, `dbStore.eod_settlements`, `/api/van-sales/*` (`POST/GET /api/van-sales/loadouts`, `GET /api/van-sales/stock`, `POST/GET /api/van-sales/returns`, `POST/GET /api/van-sales/eod-settlement`, `PATCH /api/van-sales/eod-settlement/:id/verify`), hardened `POST /api/orders` (`orderType: 'van_sale'`, `409 INSUFFICIENT_VAN_STOCK`), Van Stock & Load-Out Console, RTV Returns Capture UI, EOD Cash & Stock Settlement Screen, `lake_bronze` (`'van_sales_event'`, `'return_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, Branch Supervisor, or Field Sales Rep, **I want** morning finished-goods van load-outs with dual sign-off, atomic FEFO-guided live van-stock deduction on every van sale, segregated Good vs. Bad/Expired RTV returns with automatic Credit Notes, and mandatory End-of-Day (EOD) stock and cash reconciliation, **so that** Direct-Store-Delivery (DSD) vans achieve near-100% inventory and cash accountability with zero negative-stock invoices and zero re-sale of damaged or expired goods.
- **Acceptance Criteria:**
  1. **Morning Finished-Goods Van Load-Out & Dual Sign-Off (`POST/GET /api/van-sales/loadouts`, `GET /api/van-sales/stock`):**
     - Issues morning finished-goods stock (`skuCode`, `uom`, `qtyLoaded`, `basePiecesLoaded`, `batchNo`, `expiryDate`) from the branch warehouse to a rep's `vehicleCode` and live `dbStore.van_stock` ledger (`status: 'issued' | 'active' | 'settled'`), confirmed with dual digital sign-off (Warehouse Keeper / Supervisor + Field Sales Rep).
     - Maintains a per-`(agentId, skuCode)` live ledger (`openingPieces`, `loadedPieces`, `soldPieces`, `rtvGoodPieces`, `rtvBadPieces`, `closingPieces`) enforcing the strict conservation invariant `closingPieces === openingPieces + loadedPieces - soldPieces + rtvGoodPieces`.
  2. **Atomic Live Van-Stock Deduction & Zero-Negative-Stock Gate (`POST /api/orders` with `orderType: 'van_sale'`):**
     - Before committing any van-sale order, verifies `van_stock.closingPieces >= requestedBasePieces` for every line item (FEFO-guided by earliest `expiryDate`).
     - If any SKU has insufficient stock, atomically rejects the entire order with HTTP **`409 Conflict`** (`errorCode: 'INSUFFICIENT_VAN_STOCK'`) returning `{ skuCode, availablePieces, requestedPieces }` so zero negative-stock invoices can ever be posted. On commit, increments `soldPieces` and recomputes `closingPieces`.
  3. **Segregated Good vs. Bad/Expired Returns & Automatic RTV Credit Notes (`POST/GET /api/van-sales/returns`):**
     - Captures outlet returns with `returnNumber` (`RTV-YYYYMMDD-XXXX`), linked `invoiceId` / `orderId`, `stockType` (`'good' | 'bad'`), `reasonCode` (`expired`, `damaged_transit`, `near_expiry`, `customer_refusal`, `quality_defect`), batch/expiry metadata, and photo proof for damaged/expired items, resolving unit prices strictly server-side from the original invoice or `channel_price_lists`.
     - **Strict Quarantine Invariant:** `'good'` returns increment `van_stock.rtvGoodPieces` and re-enter sellable `closingPieces`; `'bad'` (damaged/expired) returns increment `van_stock.rtvBadPieces` **only** and NEVER re-enter sellable `closingPieces`.
     - Automatically issues a formal **Credit Note** (`CN-YYYYMMDD-XXXX`), deducts `creditNoteAmount` from `credit_accounts.currentBalance` (floored at `0`), updates linked `invoice.creditNoteApplied` and `balanceDue`, and records `arDeducted: true`.
  4. **Mandatory EOD Cash & Stock Settlement & Discrepancy Lock (`POST/GET /api/van-sales/eod-settlement`, `PATCH /api/van-sales/eod-settlement/:id/verify`):**
     - Reconciles per-SKU `expectedClosingPieces` (`van_stock.closingPieces`) against `physicalCountPieces` (`variancePieces`, `varianceValueEgp`) AND compares today's expected cash and PDC cheque collections (`cashExpected`, `chequeExpected`) against `cashDeposited`, `chequeHandedOver`, and `bankDepositRef` (`cashVarianceEgp`, `totalVarianceEgp`).
     - Any non-zero stock variance (`variancePieces !== 0`) or cash variance (`Math.abs(cashVarianceEgp) > 1`) automatically sets `status: 'discrepancy_flagged'`, appends `'van_sales_event'` (`action: 'eod_discrepancy'`) to `dbStore.lake_bronze`, surfaces a `'high'` exception alert in `analyticsEngine`, and locks shift closure until a `supervisor`, `regional_manager`, `admin`, or `owner` reviews and verifies via `PATCH /api/van-sales/eod-settlement/:id/verify`.
  5. **RBAC, Immutable Audit Trail, Themes & Arabic RTL Parity:**
     - `agent` can view own van stock, submit returns for assigned outlets, and submit own EOD settlement (`403 Forbidden` on issuing load-outs or self-verifying EOD settlements); `supervisor` is branch-scoped for load-outs and EOD verification; `owner`, `admin`, and `regional_manager` have full operational oversight; `technician` receives `403 Forbidden`.
     - All load-outs, van-stock deductions, RTV credit notes, EOD settlements, and verifications append immutable events to `dbStore.lake_bronze` and persist via `saveDbStore`.
     - Van Load-Out tables, live Van Stock cards, Good/Bad RTV badges, Credit Note receipts, and EOD variance banners use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes (`>= 44x44` touch targets) with Arabic (`RTL`) layout parity and `Directionality.ltr` on SKU codes, batch numbers, expiry dates, RTV/CN numbers, quantities, and currency variances.

---

## Wave C Stories (`SPR-36` – `SPR-37` / `v6.7` – `v7.0` — Gross-to-Net Waterfall, Distribution KPIs, Real CapEx NBV, Full Offline Sales Sync & Supervisor 3-Tab Cockpit)

### `[STORY-052]` Gross-to-Net Waterfall, Distribution KPIs (ND%/WD%/MSL), Real Incremental Promo ROI, Chiller CapEx NBV/Contract Retrieval & Daily Exception Approvals (`SPR-36` / `v6.7`)
- **Sprint:** Sprint 36 (`SPR-36` / `v6.7`)
- **Linked PO Goal:** `v6.7` Gross-to-Net (GTN) Waterfall, Distribution KPIs (`ND%`, `WD%`, `MSL`), Real Incremental Promo ROI, Real Chiller CapEx NBV/Contract Retrieval & Daily Exception Approvals ([VISION_AND_ROADMAP.md §15.2](../01-product-owner/VISION_AND_ROADMAP.md), [ARCHITECTURE_DECISIONS.md `ADR-014` §5](../04-tech-lead/ARCHITECTURE_DECISIONS.md))
- **UI/UX & Architecture Spec:** `GET /api/analytics/gross-to-net`, `backend/services/analyticsEngine.js` (GTN Waterfall, Distribution KPIs, Chiller 60-Month NBV & Contract Breach Detection), `backend/routes/promotions.js` (Real Attributed Promo ROI), `backend/routes/integrations.js` (GL-ready AR/COGS/Depreciation Journals), `backend/routes/reports.js`, Daily Exception Approvals Center (`dbStore.approval_requests`), GTN & Distribution NRM Dashboard UI, `lake_bronze` (`'approval_event'`, `'chiller_retrieval_event'`, `'gl_export_event'`)
- **As a** System Owner, Regional Manager / Operations Admin, or Branch Supervisor, **I want** a real ledger-driven Gross-to-Net (GTN) margin waterfall, Numeric/Weighted Distribution (`ND%`/`WD%`) and Must-Stock List (`MSL`) KPIs, true incremental Promotion ROI, 60-month straight-line Chiller CapEx NBV with placement-contract retrieval governance, and a unified Daily Exception Approvals Center, **so that** commercial leadership manages net revenue, trade spend, CapEx asset productivity, and daily operational exceptions using 100% verified financial and transactional data with zero fabricated ratios.
- **Acceptance Criteria:**
  1. **Zero Fabricated Numbers Invariant & Gross-to-Net (GTN) Margin Waterfall (`GET /api/analytics/gross-to-net`):**
     - Computes the exact 6-step financial bridge strictly from verified transactional and master ledgers, sliceable by `branch`, `channel`, `brand`, and `skuCode`:
       1. `Gross Sales` = `sum(order.grossAmount)` (server-locked list price)
       2. `(-) On-Invoice Trade Promos` = `sum(order.promoDiscount)` (strictly traced to `order.appliedPromoIds[]`)
       3. `(-) RTV / Credit Notes` = `sum(sales_returns.creditNoteAmount)`
       4. `(=) Net Revenue (Ex-VAT)` = `Gross Sales - Trade Promos - Credit Notes`
       5. `(-) COGS` = `sum(line.basePieces * sku_master.unitCost)`
       6. `(=) Gross Margin` = `Net Revenue - COGS` and `grossMarginPct = netRevenue > 0 ? round2((grossMargin / netRevenue) * 100) : null`.
     - **Strict Data-Honesty Guardrail:** Never invents hardcoded cost ratios, synthetic promo lift percentages, or estimated chiller costs; whenever SKU `unitCost` or chiller `unitCost` inputs are missing, affected margin/NBV metrics return `null` alongside an explicit `dataCompleteness: { missingUnitCostSkus, missingChillerCostCount }` diagnostic.
  2. **Distribution Execution KPIs (`ND%`, `WD%`, `MSL` Compliance %):**
     - Deterministically computes and exposes across branch, channel, brand, and SKU rollups:
       - **Numeric Distribution (`ND%`):** percentage of active universe outlets invoicing a SKU/brand during the selected period.
       - **Weighted Distribution (`WD%`):** percentage of total category/universe net sales volume represented by outlets carrying the SKU.
       - **Must-Stock List (`MSL`) Compliance %:** percentage of channel-mandated core SKUs (`sku_master.isMsl === true`) invoiced per active outlet.
  3. **Real Incremental Promotion ROI (`backend/routes/promotions.js`):**
     - Attributes order revenue and discounts strictly to orders where `order.appliedPromoIds.includes(promo.id)` (zero synthetic multipliers).
     - Computes `actualSpend = sum(line.promoDiscount for promo.id)`, `attributedNetRevenue`, `attributedCogs`, `attributedGrossMargin = attributedNetRevenue - attributedCogs`, `roiPct = actualSpend > 0 ? round2(((attributedGrossMargin - actualSpend) / actualSpend) * 100) : null`, and `budgetUtilizationPct = promo.budget > 0 ? round2((actualSpend / promo.budget) * 100) : null`, clearly distinguishing margin-accretive vs. margin-dilutive schemes.
  4. **Real Chiller 60-Month NBV Depreciation, Placement Contract Retrieval & GL Journals (`analyticsEngine.js`, `reports.js`, `integrations.js`):**
     - Uses actual `chiller.unitCost` (`null` if unset) to compute 60-month straight-line depreciation: `monthlyDepreciation = round2(unitCost / 60)`, `monthsInService = max(0, fullMonthsBetween(deployedAt, now))`, `accumulatedDepreciation = round2(min(unitCost, monthlyDepreciation * monthsInService))`, and `netBookValue = round2(max(0, unitCost - accumulatedDepreciation))`.
     - Evaluates each chiller's `placementContract: { minMonthlyCases, minMonthlyRevenueEgp, startDate, termMonths }` against trailing 30-day actuals; flags `contractBreach: true`, emits `'chiller_underutilization'` recovery candidates in `analyticsEngine.js` & `reports.js`, enables 1-click routing into the **Chiller Retrieval / Relocation Approval Workflow**, and exports GL-ready AR/COGS/Depreciation journal entries via `integrations.js`.
  5. **Daily Exception Approvals Center, RBAC, Immutable Audit Trail & RTL Parity:**
     - Consolidates all high-priority commercial exceptions—**Credit-Limit Overrides**, **High-Value RTV Credit Notes**, **EOD Cash/Stock Variances**, **Off-Route Calls**, and **Chiller Retrievals**—into a unified managerial approval inbox with SLA timers, full financial context, and 1-tap `Approve` / `Reject` actions logged immutably to `dbStore.lake_bronze`.
     - `owner`, `admin`, and `regional_manager` access full/branch-scoped GTN, Promo ROI, CapEx NBV, GL exports, and exception approvals; `supervisor` is branch-scoped for Distribution KPIs and eligible branch exceptions; `agent` and `technician` receive `403 Forbidden` on executive GTN/CapEx/GL endpoints. All waterfall charts, KPI badges, NBV tables, and approval cards use `AppTokens.of(context)` across Dark, Light, and Outdoor Field Contrast themes (`>= 44x44` touch targets) with Arabic (`RTL`) layout parity and `Directionality.ltr` on SKU codes, chiller codes, currency values, and percentages.

### `[STORY-053]` Full Offline Sales Sync (`order`, `return`, `collection`, `no_order`), 100% Arabic Street UX & Supervisor 3-Tab Cockpit (`SPR-37` / `v7.0`)
- **Sprint:** Sprint 37 (`SPR-37` / `v7.0`)
- **Linked PO Goal:** `v7.0` Full Offline Sales Sync (`order`, `return`, `collection`, `no_order`), 100% Arabic Street UX, Supervisor 3-Tab Cockpit & Living User Guide Update ([VISION_AND_ROADMAP.md §15.2](../01-product-owner/VISION_AND_ROADMAP.md), [ARCHITECTURE_DECISIONS.md `ADR-014` §6](../04-tech-lead/ARCHITECTURE_DECISIONS.md))
- **UI/UX & Architecture Spec:** `backend/routes/sync.js`, `backend/services/syncOperations.js`, extended `POST /api/sync/batch` (`'form_response'`, `'condition'`, `'order'`, `'return'`, `'collection'`, `'no_order'`), `dbStore.idempotency_keys` (24h TTL per `userId`), extended `GET /api/sync/pull?since=<iso>`, Flutter Offline Sales Outbox (`IndexedDB`/local store), 100% Arabic Street Localization (`عربي ميداني`), Supervisor 3-Tab Command Cockpit, Living User Guide (`docs/USER_GUIDE.md` & `docs/USER_GUIDE.pdf`), `lake_bronze` (`'sync_batch_event'`)
- **As a** Field Sales Rep, Branch Supervisor, Regional Manager / Operations Admin, or System Owner, **I want** full offline-first synchronization across orders, returns, collections, and no-order logs with strict idempotency and item-level conflict handling, authentic 100% Arabic street-sales UX, a high-velocity 3-tab Supervisor Command Cockpit, and a complete Living User Guide, **so that** field teams execute zero-signal routes with zero data loss or duplicate postings, navigate effortlessly in natural Arabic, and supervisors clear daily exceptions and coaching sign-offs in under 3 taps.
- **Acceptance Criteria:**
  1. **Extended Offline Sales Sync Batch (`POST /api/sync/batch` via `backend/services/syncOperations.js`):**
     - Expands `operations[].type` beyond `'form_response'` and `'condition'` to process all 4 field commercial transaction types through shared server-authoritative domain services:
       - `'order'` → `processOrderCreation(dbStore, req.user, payload)` (enforcing locked server pricing, `409 CREDIT_HOLD_BLOCKED`, single-use `credit_hold_release` / `price_override` tokens, `409 INSUFFICIENT_VAN_STOCK`, and auto-invoice + Egypt ETA QR).
       - `'return'` → `processSalesReturn(dbStore, req.user, payload)` (Good/Bad van-stock quarantine routing + automatic RTV Credit Note AR deduction).
       - `'collection'` → `processPaymentCollection(dbStore, req.user, payload)` (invoice-allocated immediate AR deduction for cash/transfer/wallet; cheques enter `pdcStatus: 'pending'`).
       - `'no_order'` → `processNoOrderLog(dbStore, req.user, payload)` (mandatory `reasonCode` + 100m geofence validation).
  2. **Strict Idempotency, Partial-Success Isolation & Extended Delta Pull (`GET /api/sync/pull?since=<iso>`):**
     - Every queued operation MUST supply a client UUID `idempotencyKey` persisted per `userId` in `dbStore.idempotency_keys` (24h TTL). Replaying an already-processed key returns `{ status: 'duplicate', statusCode: 200, resourceId }` without double-invoicing, double-deducting van stock, or double-posting AR collections.
     - Enforces item-level batch isolation: a `409 CREDIT_HOLD_BLOCKED` or `409 INSUFFICIENT_VAN_STOCK` conflict on one operation returns `{ index, type, idempotencyKey, status: 'conflict', statusCode: 409, errorCode, details }` while allowing valid `collection`, `return`, or `no_order` operations in the same batch to commit cleanly.
     - Client Offline Outbox displays live queue status badges (`Synced`, `Pending`, `Needs Review`) and surfaces actionable conflict resolution cards on reconnect.
     - `GET /api/sync/pull?since=<iso>` returns role- and territory-scoped commercial delta slices (`skus`, `priceLists`, `pjpBeats`, `vanStock`, `creditLimits`) so reps operate offline with current catalog pricing, daily beat sequence, van stock, and credit exposure.
  3. **100% Arabic Street UX (`عربي ميداني`) & Field Ergonomics:**
     - Delivers complete native Egyptian/MENA field localization across all commercial SFA, Van-Sales, Collections, PJP, NRM, and Sync screens using natural street-sales terminology (e.g., `تحصيل فاتورة`, `مرتجع تالف/منتهي الصلاحية`, `جرد العربية`, `خط السير`, `سبب عدم البيع`, `بونص / مجاني`) with zero untranslated English field labels.
     - Enforces full RTL layout mirroring, `Directionality.ltr` on SKU/chiller codes, invoice/cheque numbers, GPS coordinates, dates, and currency amounts, Outdoor Field Contrast legibility, and 1-handed thumb-zone controls (`>= 44x44` touch targets).
  4. **Supervisor 3-Tab Command Cockpit:**
     - Organizes the Branch Supervisor workspace into 3 focused, high-velocity tabs accessible on mobile and web:
       1. **Live Team & PJP Pulse:** real-time rep GPS coverage, Beat Adherence %, Eco-Calls, Strike Rate %, Drop Size, and LPPC.
       2. **Daily Exceptions & Approvals:** unified clearance queue for Credit-Limit Overrides, Bounced PDCs, High-Value RTVs, Off-Route Calls, and EOD Cash/Stock Variances (`<3 taps` to inspect and approve/reject).
       3. **7-Steps Coaching & EOD Sign-Off:** quick launch of Accompanied 7-Steps ride-along scorecards alongside End-of-Day shift and van cash/stock settlement verification.
  5. **Living User Guide Parity, RBAC & Immutable Audit Trail:**
     - Updates `docs/USER_GUIDE.md` (and exportable `docs/USER_GUIDE.pdf`) with product-focused documentation and explicit **`Who Uses This:`** role mappings covering GTN Waterfall, Distribution KPIs, Chiller Contract ROI, Offline Sales Sync, Arabic Field UX, and the Supervisor 3-Tab Cockpit—with **zero** sprint, wave, or version tags anywhere in the guide.
     - Offline sync endpoints strictly enforce the authenticated user's RBAC and territory scope (preventing cross-territory or cross-role offline injection); every sync batch summary and conflict appends an immutable `'sync_batch_event'` to `dbStore.lake_bronze` and persists via `saveDbStore`.





