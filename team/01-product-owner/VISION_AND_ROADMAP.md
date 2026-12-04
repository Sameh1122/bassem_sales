# Product Vision & Roadmap — Bassem Sales Platform

**Owner:** Product Owner (PO)  
**Baseline:** `v5.0` (Sprints 1–19 Delivered: 5-Tier RBAC, Medallion Data Lakehouse, 360° Sales Productivity, Approval Workflow Engine & Asset Procurement Lifecycle)  
**Reference:** [../../docs/BRD.md](../../docs/BRD.md) | [../BOARD.md](../BOARD.md) | [COMPETITIVE_BENCHMARK.md](./COMPETITIVE_BENCHMARK.md)  
**Last Updated:** 2026-11-20

---

## 1. North Star Vision & 5-Tier FMCG Sales Hierarchy

### 1.1 North Star Vision
> **Turn every commercial chiller into a high-performing revenue engine and every field action into a role-tailored, data-backed workflow—making Bassem Sales Platform the #1 FMCG Field Sales & Asset Intelligence Platform.**

FMCG distributors lose millions annually to idle or underperforming coolers, fragmented Excel workflows, generic one-size-fits-all screens, and delayed maintenance turnaround. Bassem Sales Platform eliminates that gap by uniting **role-tailored operational workspaces**, **centralized real-time analytics**, **geospatial asset intelligence**, and **closed-loop field & service execution** in one secure command center.

### 1.2 Realistic 5-Tier FMCG Sales & Asset Hierarchy

To mirror real-world FMCG distribution operations, the platform evolves from a 2-role (`admin` / `agent`) model into a **5-tier Role-Based Access Control (RBAC)** hierarchy (preserving `admin` as a backward-compatible alias for `regional_manager`):

| Tier | Role Key | Title | Operational Scope | Primary Mission |
| :--- | :--- | :--- | :--- | :--- |
| **1** | `owner` | **VP / Executive Owner** | National / All Branches | Capital ROI, national YTD vs. Target attainment, branch benchmarking, and strategic fleet health. |
| **2** | `regional_manager` *(alias: `admin`)* | **Regional / Multi-Branch Manager** | Assigned Region / Multi-Branch | Master Excel ingestion & batch delta auditing, cross-branch target tracking, form governance, and user/role administration. |
| **3** | `supervisor` | **Branch / Team Lead** | Single Branch / Assigned Team | Daily visit audit review (Approve / Re-open), SLA compliance, branch rep coaching, and local territory balancing. |
| **4** | `agent` | **Field Sales Rep** *(e.g., Omnia)* | Assigned Store Accounts | Guided **"My Day"** store route, quick on-site chiller audits, photo capture, and personal sales/visit target attainment. |
| **5** | `technician` | **Asset Maintenance / Service Tech** | Assigned Maintenance & Scrap Queue | Triaging `Requires Maintenance` & `Scrap` chillers, executing field repairs, logging parts/notes, and digital repair sign-offs. |

### 1.3 Value Proposition by Role

| Role | Why They Love Bassem Sales Platform | Core Business Outcome |
| :--- | :--- | :--- |
| **`owner`** | Opens an Executive Command Center showing national YTD vs. Target %, Branch Leaderboards, and Top/Bottom chiller ROI in seconds. | **>40% higher asset utilization** and data-driven capital redeployment. |
| **`regional_manager`** | Ingests master spreadsheets with instant delta diffs, governs dynamic audit forms, and tracks multi-branch SLA and revenue pacing. | **Zero spreadsheet version chaos** and 100% cross-branch visibility. |
| **`supervisor`** | Reviews rep visit audits in a dedicated SLA queue with lightbox photo inspection and rebalances branch chillers in clicks. | **50% faster audit turnaround** and balanced rep workloads. |
| **`agent`** | Lands directly on **"My Day"**—a clean mobile route of *only* their assigned stores with 1-tap directions, quick audit forms, and live KPIs. | **+25–35% more store visits/day** and zero cross-territory clutter. |
| **`technician`** | Works from a focused Service & Scrap Queue with SLA timers, GPS routing to broken units, and instant digital repair sign-off. | **40% faster chiller Mean Time to Repair (MTTR)** and fewer lost assets. |

---

## 2. Current Foundation (`P1`–`P5` Delivered: `v2.6.8`)

The platform has a production-hardened, live-QA-verified foundation (`67/67` live assertions passed, `0` console/HTTP errors):

1. **Modular Backend & Enterprise Security (`P3` / `ADR-001`, `ADR-005`)**: Decomposed Express API (`api/routes/`, `api/services/`, `api/middleware/`, `api/utils/`), PBKDF2 (100k SHA-512), timing-safe comparisons, dual rate-limiting brute-force defense, OWASP headers, `CORS_ORIGINS` allowlist, and Change Password UI (`STORY-002`).
2. **Multi-Batch Spreadsheet Ingestion & Delta Auditing**: Parses `.xlsx`, `.xls`, and `.csv` up to 25MB across 36+ dynamic FMCG columns with DDE formula-injection neutralization, drag-and-drop `Errors Only` preview, and `Before → After` Batch Delta cards.
3. **Interactive Geospatial & Table Intelligence**: OpenStreetMap/Leaflet map with `Efficiency | Condition` pin coloring, live GPS `"My Location"`, sticky-pinned Data Table with 3-level multi-sort, density toggle, and compound value-frequency filters.
4. **Dynamic Form Builder & Visual Audit Review**: Configurable audit forms (`text`, `choose`, `attachments`) integrated into map pins, turning pins green on submission, plus `AuditPhotoGallery` 1x–4x zoom lightbox.
5. **Field-First Design System & Localization (`P4`–`P5`)**: `app_tokens.dart` (Dark / Light / Outdoor High-Contrast Field Mode), mobile thumb-zone `NavigationBar`, `AppSkeleton`/`AppEmptyState`/`AppToast`, and `EN / عربي` RTL support with WCAG AA readiness.
6. **Field Execution Accelerators**: Rep KPI Summary Strip (`ROAD-04`), Customer 360 Drawer with Jan–Dec sparkline & Next Best Action (`ROAD-02`), and Smart Daily Route Planner (`ROAD-03`).

---

## 3. Role Features, Permissions & Tailored Workspaces

### 3.1 Role-Based Permissions Matrix (Daily Work Capabilities)

| Capability / Module | `owner` | `regional_manager` (`admin`) | `supervisor` | `agent` | `technician` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Data Visibility Scope** | National (All) | Assigned Branches / All | Single Branch | Own Assigned Accounts | Maintenance / Scrap Queue |
| **Central Analytics & KPIs** | National + Branch Leaderboard | Multi-Branch + Target Tracking | Branch + Rep Leaderboard | Personal YTD & Visit Strip | Service SLA & MTTR Strip |
| **Master Excel Upload & Batch Delta** | View Summaries | Full Upload + Confirm + Diff | View Branch Deltas | — | — |
| **Territory & Agent Assignment** | View All | Cross-Branch Assign / Reassign | Balance Branch Territories | — | — |
| **User & Role Management** | Full Governance | Manage Branch/Field Users | View Branch Team | — | — |
| **Dynamic Form Builder** | View | Create / Edit / Assign Forms | Request / View | — | — |
| **Field Visit Execution ("My Day")** | — | — | Optional Spot-Check | Guided Route + Quick Audit | — |
| **Visit Audit Review (Approve/Re-open)** | Escalations | Multi-Branch Review | Primary Daily Queue | View Own Feedback | — |
| **Maintenance / Scrap Queue & Sign-off** | View Fleet Health | Escalations & Scrap Approval | Flag / Monitor Branch | Flag Issue During Visit | Execute Repair + Sign-off |

### 3.2 Role-Tailored UI/UX Landing Workspaces

Every user lands on a **purpose-built, high-clarity workspace** tailored to their daily job—never a generic table dump:

1. **`owner` → Executive Command Center**:
   - **Hero Strip:** National YTD Revenue vs. Target %, Active Fleet Utilization %, Capital at Risk (Inactive/Scrap value).
   - **Core Panels:** Interactive Branch Leaderboard (sortable by Attainment %, Coverage %, Efficiency %), Asset Condition & Efficiency distribution charts, and Top 10 / Bottom 10 Performing Chillers.
2. **`regional_manager` (`admin`) → Regional Operations Console**:
   - **Hero Strip:** Multi-Branch Target Pacing, Latest Batch Delta summary (`+Added / -Eliminated / ~Modified`), and Escalated Audit SLA count.
   - **Core Panels:** Branch Comparison cards, quick-launch Excel Batch Ingestion & Delta Diffs, Dynamic Form Builder, and Cross-Branch Territory & User Governance.
3. **`supervisor` → Branch Team Lead Hub**:
   - **Hero Strip:** Branch YTD vs. Target %, Pending Visit Audit Reviews (with SLA aging badges), and Today's Active Reps in Field.
   - **Core Panels:** **Visit Audit Review Queue** (1-click Approve / Re-open with `AuditPhotoGallery`), Branch Rep Coverage Leaderboard, and Map/Table Territory Balancer to reassign accounts between branch reps.
4. **`agent` → "My Day" Field Execution Workspace**:
   - **Hero Strip:** Personal YTD Attainment %, Today's Route Progress (`X / Y` stops completed), and Pending Re-opened Audits.
   - **Core Panels:** **"My Day" Guided Route** (sequenced by proximity & urgency with 1-tap Google Maps handoff), Map + Bottom-Sheet pin preview, Quick Audit Form submission, and Customer 360 Drawer.
5. **`technician` → Service & Maintenance Dispatch Workspace**:
   - **Hero Strip:** Open Maintenance Tickets, SLA Breaching Soon (`<24h`), and Units Repaired This Week.
   - **Core Panels:** Prioritized **Maintenance & Scrap Queue** (`Open → Dispatched → In Progress → Resolved`), Map view of broken/scrap chillers, Repair Log & Parts checklist, and **Digital Repair Sign-Off** (photo + updated condition verification).

---

## 4. Central Analytics & Dashboard Numbers

Rich, role-scoped analytics are promoted to the center of the platform experience—turning raw 36-column chiller spreadsheets and field audits into actionable numbers:

1. **YTD vs. Target %**:
   - Live aggregation of `YTD` invoice revenue against branch/rep targets, with pace status (`On Track ≥95%`, `At Risk 80–94%`, `Behind <80%`) and Jan–Dec monthly trajectory.
2. **Branch Leaderboard**:
   - Ranked comparison across branches on **YTD Attainment %**, **Visit Audit Completion %**, **Chiller Performing %**, and **Avg. Audit SLA Time**.
3. **Asset Condition & Efficiency Distribution**:
   - Visual breakdown of the fleet across `Condition` (`Good`, `Fair`, `Poor`, `Scrap`) and `Month Ach. Status` (`Performing` vs. `Underperforming`), with 1-click drill-down to filtered map pins and table rows.
4. **Visit Audit SLA & Review Queue**:
   - Real-time operational funnel: `Submitted Today` → `Pending Review` → `Approved` vs. `Re-opened` → `SLA Breached (>24h)`, ensuring zero field audits sit unreviewed.
5. **Top & Bottom Performing Chillers**:
   - Side-by-side spotlight of **Top 10 Revenue Chillers** (protect & replicate) and **Bottom 10 "Ghost / At-Risk" Chillers** (`Condition = Good` with near-zero YTD, or high-value outlets with `Maintenance/Scrap` flags) for immediate supervisor or technician action.

---

## 5. Key Differentiators to Become #1

1. **5-Tier Role-Tailored Workspaces**: Zero generic clutter—every persona from VP (`owner`) to `technician` sees only the KPIs, queues, and actions that drive their daily work.
2. **Centralized, Drill-Down Asset Analytics**: Real-time YTD pacing, Branch Leaderboards, Audit SLAs, and Top/Bottom chiller spotlights wired directly to map & table filters.
3. **Closed-Loop Field & Service Execution**: Seamless handoff from `agent` audit flag → `supervisor` review → `technician` repair sign-off → `owner` fleet ROI recovery.
4. **Offline-First Mobile / PWA Field Mode**: Local IndexedDB queue for zero-signal retail backrooms, 100m GPS check-in geofencing, and geo-stamped photo watermarking.
5. **AI-Powered Chiller & Retail Execution Intelligence**: Computer-vision "Purity" (competitor intrusion), OOS & POSM checks, and predictive chiller relocation recommendations.
6. **Enterprise Ecosystem & Multi-Tenant Scale**: Scheduled ERP/DMS/WhatsApp sync and multi-tenant PostgreSQL/PostGIS isolation.

---

## 6. Refocused Phased Product Roadmap (`P6`–`P9`)

```mermaid
flowchart LR
    P6["P6 (v2.7.0): 5-Tier RBAC,\nRole Workspaces & Analytics"] --> P7["P7 (v2.8.0): Offline PWA,\nGeofence & SLA Ops"]
    P7 --> P8["P8 (v3.0.0): AI Vision\nPurity, OOS & Relocation"]
    P8 --> P9["P9 (v3.2.0): Enterprise\nERP/DMS & Multi-Tenant"]
```

### Phase 6 (`P6` / `v2.7.0`) — 5-Tier RBAC, Role-Tailored Workspaces & Central Analytics *(Next Sprint Focus)*
- **Objective:** Transform the platform from a 2-role tool into a true 5-tier FMCG sales & asset operations suite with role-tailored landing workspaces and central analytics dashboards.
- **Key Deliverables:**
  - **5-Tier RBAC & Auth Model (`RBAC-01`):** Support `owner`, `regional_manager` (backward-compatible with `admin`), `supervisor`, `agent`, and `technician` in JWT claims, API middleware, and branch/queue scoping.
  - **Central Analytics API & Dashboard Engine (`DASH-01..05`):** Backend aggregation endpoints and interactive Flutter widgets for **YTD vs. Target %**, **Branch Leaderboard**, **Asset Condition & Efficiency Distribution**, **Visit Audit SLA/Review Queue**, and **Top/Bottom Performing Chillers**.
  - **Role-Tailored Landing Workspaces (`UX-10..14`):** Dedicated landing views and navigation shells for Executive Command Center (`owner`), Regional Ops Console (`regional_manager`), Branch Team Lead Hub (`supervisor`), "My Day" Field Workspace (`agent`), and Service Dispatch Queue (`technician`).
  - **Supervisor & Technician Daily Workflows (`OPS-10..12`):** Supervisor Visit Audit Approve/Re-open queue + Branch Territory Balancer; Technician Maintenance/Scrap Queue + Repair Log & Digital Sign-Off.
- **Measurable Success Metrics:**
  - **100% role-scoped data isolation** across all 5 tiers (verified by automated RBAC regression tests).
  - **<300ms** analytics aggregation response time for dashboards up to 10,000 chillers.
  - **<3 taps** from login to primary daily action for every role (`agent` route start, `supervisor` audit review, `technician` repair sign-off).

### Phase 7 (`P7` / `v2.8.0`) — Offline-First Field Resilience, Geofencing & SLA Gamification
- **Objective:** Guarantee zero lost field data in cellular dead zones, enforce physical visit authenticity, and automate SLA escalations & rep engagement.
- **Key Deliverables:**
  - **Offline-First PWA & Local Sync Queue (`ROAD-05`):** Service Worker + IndexedDB caching of assigned chillers, "My Day" route, and technician repair queue with conflict-safe auto-sync on reconnect.
  - **100m GPS Check-In Geofencing (`ROAD-11`) & Photo Watermarking:** Verify `agent` and `technician` proximity within 100m on check-in and overlay Chiller Code, GPS, user ID, and timestamp on audit/repair photos.
  - **Automated Maintenance/Scrap SLA Timers (`ROAD-06`):** Auto-escalate overdue tickets (`>24h` / `>48h`) to `supervisor` and `regional_manager` queues.
  - **"Perfect Chiller" Scorecards (`ROAD-07`), Streaks & Map-Lasso Reassignment:** Composite store scorecards, rep visit streaks, and polygon map-lasso bulk territory rebalancing for Supervisors.
  - **1-Click Visual Audit & Fleet PDF Export:** Branded executive/branch PDF report with KPIs and watermarked photos.
- **Measurable Success Metrics:**
  - **0% lost field audits/repairs** in offline zones (`100%` queue sync recovery).
  - **>=95% verified on-site check-ins** within 100m geofence.
  - **40% faster** chiller MTTR and **80% faster** supervisor territory rebalancing.

### Phase 8 (`P8` / `v3.0.0`) — AI Chiller & Retail Execution Intelligence
- **Objective:** Turn field photos and YTD sales history into automated compliance scoring and predictive revenue-uplift actions.
- **Key Deliverables:**
  - **AI Chiller "Purity" Competitor Detection (`ROAD-09`):** Computer-vision analysis of audit photos to detect competitor products and calculate shelf-purity %.
  - **OOS & POSM Compliance:** Automated detection of Out-of-Stock shelves, missing branding stickers, and blurry photo rejection at capture time.
  - **Predictive Chiller Relocation Engine (`ROAD-08`):** Identify low-ROI "Ghost" chillers (`Condition = Good` with low/declining YTD) and recommend high-potential nearby outlets.
- **Measurable Success Metrics:**
  - **>=85% precision/recall** on automated Purity, OOS, and POSM classification.
  - **>40% fleet ROI uplift** on relocated chillers within 90 days.
  - **70% reduction** in manual supervisor photo-review workload.

### Phase 9 (`P9` / `v3.2.0`) — Enterprise Ecosystem, ERP/DMS & Multi-Tenant Scale
- **Objective:** Connect Bassem Sales Platform to distributor ERP/DMS systems and scale to multi-organization enterprise deployments.
- **Key Deliverables:**
  - **Scheduled ERP / DMS API & Webhook Sync (`ROAD-10`):** Bidirectional sync for invoices, stock, and restock triggers while preserving immutable Batch Delta snapshots.
  - **WhatsApp & Push Alert Automation:** Automated SLA breach alerts, audit re-open notifications, and morning "My Day" briefings.
  - **Executive ROI & Fleet Depreciation Console:** Chiller payback period, maintenance cost-to-serve vs. YTD revenue, and branch asset health index.
  - **Multi-Tenant Organization Isolation (PostgreSQL + PostGIS, `ADR-002`):** Full tenant-scoped partitioning, custom branding, and enterprise SSO.
- **Measurable Success Metrics:**
  - **99.9% scheduled ERP sync reliability** with zero manual Excel bottlenecks.
  - **<15 minute** SLA breach alert-to-acknowledgment via WhatsApp/push.
  - **100% tenant data isolation** across enterprise deployments.

---

## 7. Prioritized Enhancement Backlog (`P6`–`P9` Handoff Matrix)

| Phase | Target Release | ID | Initiative | Lead Squad | Primary Business Outcome |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **P6** | `v2.7.0` | `RBAC-01`, `DASH-01..05`, `UX-10..14`, `OPS-10..12` | 5-Tier Sales Hierarchy, Central Analytics Engine, Role-Tailored Workspaces, Supervisor Review & Tech Repair Sign-off | PO + BA + SA + UI/UX + Dev + QA | Role-focused daily clarity, central KPI visibility & closed-loop maintenance |
| **P7** | `v2.8.0` | `ROAD-05..07`, `ROAD-11` | Offline-First PWA Queue, 100m Geofencing, Watermarked Photos, SLA Escalation, Map-Lasso & Audit PDF | SA + Dev + QA | Zero lost field data, 95%+ verified visits & 40% faster MTTR |
| **P8** | `v3.0.0` | `ROAD-08`, `ROAD-09` | AI Chiller "Purity", OOS & POSM Vision Audit, Predictive Chiller Relocation Engine | SA + AI/ML + Dev | >40% ROI uplift on relocated chillers & 70% less manual review |
| **P9** | `v3.2.0` | `ROAD-10`, `ADR-002` | Scheduled ERP/DMS/WhatsApp Sync, Executive ROI Console, Multi-Tenant PostgreSQL/PostGIS | SA + DevOps + Dev | Zero manual Excel bottlenecks & enterprise multi-tenant scale |

---

## 8. `v4.0` — The 360° "Manage Everything" Enterprise Command Center (Sprints 12–15)

### 8.1 `v4.0` Product Vision
> **Evolve Bassem Sales Platform from a chiller-audit & field-execution tool into the single "Manage Everything" FMCG Control Tower—uniting Next-Level Embedded BI with Full 360° Commercial, Asset Lifecycle, Workforce, and Customer/Credit Operations.**

While `P6`–`P9` establish offline field resilience, AI vision, and ERP connectivity, **`v4.0` (Sprints 12–15)** delivers the **executive & operational brain** modeled on Salesforce Revenue Intelligence / Tableau Pulse, SAP Analytics Cloud, Anaplan, and FMCG Control Towers. Every stakeholder—from VP/Owner to Branch Supervisor, Finance, Service Lead, and Field Rep—operates from one unified, interactive, exception-driven command center.

### 8.2 Next-Level Analytics & Embedded BI Pillars

| Pillar | Capability | What It Delivers |
| :--- | :--- | :--- |
| **1. Time-Series Variance & Forecasting** | `MoM / QoQ / YoY` variance %, pace-to-goal run-rate, and trend projections | Replaces static YTD totals with forward-looking *"On Track / At Risk / Projected Finish"* intelligence across national, branch, rep, and chiller levels. |
| **2. Exception-Based Management (EBM)** | Automated anomaly detection & ranked exception feeds with 1-click action triggers | Surfaces *only* what needs intervention (>20% MoM drops, Ghost chillers, overdue SLAs, credit/order stalls) and launches workflows directly from the alert. |
| **3. Geospatial Heatmaps & White Space** | Density heatmaps (revenue, underperformance, maintenance clusters) + territory overlays | Reveals geographic pockets of saturation, high-failure zones, and unserved retail white-space for smarter chiller placement. |
| **4. Cross-Filtering & "Drill Anywhere"** | Bidirectional widget linking + non-hierarchical dynamic slicing | Clicking any chart bar, heatmap zone, or KPI card filters the entire workspace in real time; users can pivot across *any* dimension (Branch → Rep → SKU/Tier → Model → Month). |
| **5. Custom KPI & Report Builder** | Self-service metric composer, saved role presets, and drag-and-drop dashboard layouts | Empowers `owner`, `regional_manager`, and `supervisor` personas to build custom views without engineering tickets. |
| **6. Scheduled Executive Digests** | Automated daily/weekly PDF, Email & WhatsApp briefings | Pushes pace-to-goal summaries, top exceptions, and fleet ROI snapshots directly to leadership inboxes before morning standups. |

### 8.3 Full 360° Operational Scope ("Manage Everything")

1. **Commercial & Revenue 360°:**
   - Unified view of **Primary vs. Secondary Sales**, **YTD / QoQ / MoM Quota Attainment**, **Trade Promo & Discount ROI**, and **Target/Quota Allocation** across National → Region → Branch → Rep → Outlet.
2. **Asset Lifecycle 360° (Procurement → Depreciation → Disposal):**
   - Complete **Commercial Asset Lifecycle Management (CALM)** ledger: **Procurement & CapEx** (unit cost, vendor, warranty) → **Warehouse & Deployment** (serial/QR/GPS tag) → **Active Field Operations & TCO** (maintenance parts, technician labor, downtime) → **Straight-Line / Accelerated Depreciation** (net book value vs. YTD revenue lift) → **Relocation or Scrap Write-off** (eliminating 5–15% annual fleet shrinkage).
3. **Workforce, Coaching & Incentive 360°:**
   - **Rep & Technician Scorecards** combining visit coverage %, audit approval rate, route adherence, "Perfect Chiller" compliance, and MTTR—paired with **1:1 Supervisor Coaching Logs**, **Automated Commission / Incentive Tier Attainment**, and **Branch Leaderboards**.
4. **Customer & Order/Credit 360°:**
   - Rich **Outlet 360° Profile** linking chiller fleet health with **Order History & Restock Cadence**, **Credit Limit vs. Outstanding Balance / Aging (DSO)**, **Visit & Photo Audit Timeline**, and **Automated Credit-Hold / Upsell Next Best Actions**.

### 8.4 `v4.0` Phased Delivery Roadmap (Sprints 12–15)

```mermaid
flowchart LR
    S12["Sprint 12 (v4.0-alpha): Interactive BI Engine,\nVariance/Forecasting & Cross-Filtering"] --> S13["Sprint 13 (v4.0-beta): Geospatial Heatmaps,\nEBM Alerts & Custom KPI/Digest Builder"]
    S13 --> S14["Sprint 14 (v4.0-rc): Asset Lifecycle 360\n(CapEx-Depreciation) & Commercial 360"]
    S14 --> S15["Sprint 15 (v4.0-ga): Workforce/Incentive 360\n& Customer Order/Credit 360"]
```

| Sprint | Release Milestone | Core Deliverables | Key Business Outcomes |
| :---: | :--- | :--- | :--- |
| **Sprint 12** | `v4.0-alpha` | **Next-Gen BI Core:** `MoM/QoQ/YoY` variance & run-rate forecasting API; bidirectional **Cross-Filtering** & **Drill-Anywhere** analytical canvas; unified **Commercial & Revenue 360°** (quota pacing + branch/rep/outlet drill-down). | **<300ms** multidimensional slicing; executives spot revenue variance & pace-to-goal in 1 click without Excel exports. |
| **Sprint 13** | `v4.0-beta` | **Control Tower Intelligence:** **Geospatial Heatmaps** (revenue, OOS/maintenance hotspots, white-space); **Exception-Based Management (EBM)** ranked action feed; **Custom KPI/Report Builder** & **Scheduled Executive Digests** (PDF/Email/WhatsApp). | **60% faster** anomaly-to-action turnaround; zero manual weekly reporting overhead for regional managers. |
| **Sprint 14** | `v4.0-rc` | **Asset Lifecycle 360° (CALM):** Procurement/CapEx registry, warranty & TCO ledger, automated **Depreciation Schedule** (Net Book Value vs. Sales-to-Cooler Lift ROI), shrinkage/ghost-asset audit alerts, and end-of-life Scrap/Relocation workflow. | **50% reduction in fleet shrinkage**; data-driven CapEx vs. relocation decisions protecting capital ROI. |
| **Sprint 15** | `v4.0-ga` | **Workforce & Customer 360°:** **Workforce/Coaching/Incentive 360°** (commission tiers, coaching notes, Perfect Chiller scorecards) + **Customer & Order/Credit 360°** (order cadence, credit limit/DSO aging, credit-hold NBA) + full `v4.0` GA hardening. | **100% closed-loop visibility** from rep incentive & coaching to store credit health and chiller ROI in one platform. |

### 8.5 Solution Architect (SA) Handoff Priorities for Sprint 12
To kick off **Sprint 12** immediately, the Solution Architect should focus on:
1. **Analytical Query & Aggregation Layer (`ADR`):** Designing an indexed/materialized analytical query engine (supporting `MoM/QoQ/YoY` period comparisons, dynamic `GROUP BY` / `Drill-Anywhere` dimensions, and cross-filter predicate pushdown under `<300ms`).
2. **Unified 360° Domain Data Model:** Extending the chiller/batch/audit schema cleanly to accommodate **Asset Financial Ledger** (CapEx, purchase date, useful life, TCO), **Targets/Incentives**, and **Customer Order/Credit** entities without breaking backward compatibility with existing Excel batch ingestion.
3. **Widget & Filter State Architecture (Flutter):** Defining a reactive cross-filter state controller so charts, heatmaps, KPI strips, and data tables stay synchronized across desktop and mobile viewports.

---

## 11. `v4.5` — Data Lakehouse, 360° Sales Productivity & Daily Operations Ecosystem (Sprints 13–16)

### 11.1 Strategic Direction & North Star
> **Evolve Bassem Sales Platform from a periodic batch-sheet & chiller-audit app into an immutable FMCG Data Lakehouse and end-to-end Daily Sales Operations Ecosystem—where every shift, store visit, replenishment order, coaching session, and chiller event flows into a Bronze → Silver → Gold Medallion Lakehouse to power a true 360° View of Sales Productivity.**

Following **Sprint 12 (`v4.0-alpha` — Next-Level BI & Management by Exception)**, the platform now has an interactive BI canvas. To unlock **enterprise-grade historical intelligence**, **zero-loss operational auditing**, and **full daily field-to-executive execution**, `v4.5` (Sprints 13–16) introduces three foundational shifts:
1. **Data Lake Mentality (Bronze → Silver → Gold Medallion):** Moving from mutable, overwrite-prone transactional spreadsheets to an append-only, schema-aware Lakehouse with full time-travel and cross-domain joins.
2. **360° View of Sales Productivity:** Unifying attendance, route adherence, order conversion, revenue per visit, geofence trust, audit quality, and coaching uplift into a single governed scorecard for every rep, supervisor, and branch.
3. **Full Daily Sales Operations Ecosystem:** Closing the operational gaps between morning shift start, in-store order/promo capture, supervisor coaching & commissions, and self-service executive data exploration.

---

### 11.2 Data Lake Mentality (Bronze → Silver → Gold Medallion Architecture)

Transactional spreadsheets and point-in-time state tables lose history whenever a row is overwritten, a rep is reassigned, or a batch is re-uploaded. Adopting a **Medallion Lakehouse** architecture guarantees **zero data loss**, **full historical time-travel**, and **cross-domain intelligence** across ERP invoices, chiller telemetry/audits, GPS check-ins, orders, and coaching logs.

```mermaid
flowchart LR
    B["Bronze Layer\n(Immutable Raw Events & Batches)"] --> S["Silver Layer\n(Mastered & Conformed Entities)"]
    S --> G["Gold Layer\n(360° Productivity & Executive Marts)"]
```

| Medallion Tier | Purpose & Governance | Core Datasets & Entities | Key Capabilities Unlocked |
| :--- | :--- | :--- | :--- |
| **Bronze** *(Raw & Immutable)* | Append-only landing zone; preserves exact source payloads, timestamps, actor IDs, and ingestion metadata with **zero overwrites**. | `raw_excel_batches`, `raw_shift_events`, `raw_visit_checkins`, `raw_audit_submissions`, `raw_order_captures`, `raw_erp_webhooks` | **Zero Data Loss**, full auditability, replayable ingestion pipelines, and exact point-in-time debugging. |
| **Silver** *(Mastered & Conformed)* | Deduplicated, validated, and slowly-changing (`SCD Type 2`) master entities with standardized IDs, geo-coordinates, and referential integrity. | `dim_outlets_master`, `dim_chillers_master`, `dim_reps_hierarchy`, `dim_sku_catalog`, `fact_visits_conformed`, `fact_orders_conformed` | **Cross-Domain Joins** (linking chiller health + store orders + rep shifts), clean entity resolution, and historical territory/ownership **Time-Travel**. |
| **Gold** *(360° Analytics Marts)* | Pre-aggregated, role-scoped, query-optimized analytical marts powering `<300ms` dashboards, scorecards, and self-service exploration. | `mart_sales_productivity_360`, `mart_branch_executive_kpi`, `mart_commission_attainment`, `mart_chiller_roi_lifecycle` | **360° Productivity Scorecards**, `MoM/QoQ/YoY` trend slicing, automated commission calculations, and governed Self-Service BI. |

---

### 11.3 360° View of Sales Productivity (Scorecard & Metric Definitions)

Every **Field Sales Rep (`agent`)**, **Branch Supervisor (`supervisor`)**, and **Branch / Region (`regional_manager` / `owner`)** is evaluated on a balanced, tamper-resistant **Sales Productivity 360° Scorecard** computed in the Gold layer:

| KPI | Formula / Definition | Operational Purpose | Target Benchmark |
| :--- | :--- | :--- | :--- |
| **Shift Adherence %** | `(On-Time Morning Check-Ins + Completed EOD Settlements) / Scheduled Workdays × 100` | Measures daily discipline, shift start punctuality, and end-of-day closing compliance. | **≥ 95%** |
| **Planned vs. Actual Visits** | `(Completed Planned Route Visits / Total Planned Route Stops) × 100` | Tracks daily route execution fidelity and identifies skipped or rescheduled accounts. | **≥ 90%** |
| **Strike Rate / Order Conversion %** | `(Visits Resulting in a Replenishment Order / Total Completed Visits) × 100` | Connects physical store presence to commercial selling effectiveness. | **≥ 65%** |
| **Revenue per Visit** | `Total Captured Order & Invoice Revenue / Total Completed Visits` | Measures commercial yield per field stop and surfaces high-value vs. low-yield routes. | **+15% vs. Branch Baseline** |
| **Avg Time-on-Site** | `Mean(Check-Out Timestamp − Check-In Timestamp)` across valid visits | Distinguishes rushed "drive-by" check-ins from genuine merchandising, audit, and selling time. | **12–22 min / store** |
| **Geofence Compliance %** | `(Check-Ins & Check-Outs Verified Within 100m of Outlet GPS / Total Visits) × 100` | Ensures physical visit authenticity and eliminates remote/spoofed check-ins. | **≥ 95%** |
| **Chiller Purity / Audit Quality** | Composite of `AI Purity %`, `OOS/POSM Score`, and `First-Pass Supervisor Approval %` | Safeguards cooler space against competitor intrusion and enforces visual audit standards. | **≥ 88% Purity / ≥ 90% Approval** |
| **Coaching Uplift** | `Post-Coaching 30-Day Productivity Score − Pre-Coaching 30-Day Baseline` | Quantifies the ROI of 1:1 supervisor field coaching on rep conversion and audit quality. | **+10 pts within 30 days** |

---

### 11.4 Full Daily Sales Operations Ecosystem (High-Value Capabilities)

To turn the 360° Scorecard from passive reporting into a daily operating system, `v4.5` introduces four integrated operational pillars:

1. **Daily Shift & Attendance Lifecycle:**
   - **Morning Check-In:** Rep starts shift with GPS + selfie/device verification, triggering Bronze `shift_started` event.
   - **Route Lock:** "My Day" planned stops lock at shift start (with supervisor override for ad-hoc urgent stops).
   - **In-Visit Check-In / Check-Out:** 100m geofence-verified entry and exit timestamps automatically compute `Avg Time-on-Site` and `Geofence Compliance %`.
   - **End-of-Day (EOD) Settlement:** Guided EOD summary reconciling cash/credit collections, submitted orders, completed chiller audits, and pending exceptions before shift close.
2. **Unified In-Visit Order & Promo Execution:**
   - **Replenishment Order Capture:** Reps capture SKU-level replenishment orders directly inside the store visit flow—linked to the outlet's chiller performance and credit status.
   - **SKU Out-of-Stock (OOS) & POSM/Promo Compliance:** Structured checklist + photo proof alongside the chiller audit, feeding both `Chiller Purity` and `Strike Rate`.
3. **Supervisor Coaching & Target/Commission Engine:**
   - **Live Rep-vs-Target Pacing:** Real-time daily/monthly quota pacing bars for every rep and branch.
   - **1:1 Field Coaching Logs:** Supervisors log structured coaching observations, action items, and follow-up dates during ride-alongs or audit reviews, automatically tracking **Coaching Uplift** over the next 30 days.
   - **Automated Bonus / Commission Tier Calculator:** Configurable multi-tier incentive rules (e.g., weighting Revenue Attainment + Strike Rate + Chiller Purity + Geofence Compliance) with transparent rep payout previews.
4. **Self-Service Data Lake Explorer & Scheduled Digests:**
   - **Data Lake Explorer:** Governed query & pivot workspace over **Gold** and **Silver** marts—allowing `owner`, `regional_manager`, and `supervisor` users to filter, slice, save custom views, and inspect historical time-travel snapshots.
   - **Export & Scheduled Executive Packs:** 1-click CSV/XLSX/PDF export and scheduled daily/weekly Email or WhatsApp executive digest packs.

---

### 11.5 Phased Delivery Roadmap (Sprints 13–16)

```mermaid
flowchart LR
    S13["Sprint 13 (v4.5-alpha):\nMedallion Data Lakehouse &\nDaily Shift Lifecycle"] --> S14["Sprint 14 (v4.5-beta):\nIn-Visit Order/Promo &\n360 Productivity Scorecard"]
    S14 --> S15["Sprint 15 (v4.5-rc):\nSupervisor Coaching &\nCommission Engine"]
    S15 --> S16["Sprint 16 (v4.5-ga):\nSelf-Service Lake Explorer &\nScheduled Executive Packs"]
```

| Sprint | Release Milestone | Concrete Features & Deliverables | Primary Business Outcome |
| :---: | :--- | :--- | :--- |
| **Sprint 13** *(Immediate Start)* | `v4.5-alpha` | **1. Medallion Lakehouse Core (`Bronze → Silver → Gold`):** Immutable Bronze event/batch store, Silver conformed masters (`outlets`, `chillers`, `reps`, `visits`), and time-travel snapshot tables.<br>**2. Daily Shift & Attendance Lifecycle:** Morning Check-In, Route Lock, 100m Geofenced In-Visit Check-In/Out timers, and End-of-Day (EOD) Cash/Order/Audit Settlement flow. | **Zero data loss** across all field & batch events; **≥95% Shift Adherence** and verified `Avg Time-on-Site` tracking from day one. |
| **Sprint 14** | `v4.5-beta` | **1. Unified In-Visit Order & Promo Execution:** In-visit SKU Replenishment Order capture, OOS logging, and POSM/Promo compliance checklist integrated with chiller audits.<br>**2. Sales Productivity 360° Scorecard (`Gold Mart`):** Live rep, supervisor, and branch scorecards computing all 8 KPIs (`Shift Adherence %`, `Planned vs. Actual`, `Strike Rate`, `Revenue/Visit`, `Time-on-Site`, `Geofence %`, `Purity/Quality`, `Coaching Uplift`). | **+15–20% Strike Rate** by unifying order capture with chiller visits; single-pane 360° visibility of field productivity. |
| **Sprint 15** | `v4.5-rc` | **1. Supervisor Coaching Hub:** 1:1 field coaching logs, ride-along checklists, follow-up reminders, and automated **30-day Coaching Uplift** measurement.<br>**2. Target & Commission Engine:** Live rep-vs-target pacing, configurable bonus/commission tier rules, and transparent rep payout estimator with supervisor/finance approval. | **+10 pt Coaching Uplift** in underperforming reps and **100% automated, dispute-free** monthly incentive calculations. |
| **Sprint 16** | `v4.5-ga` | **1. Self-Service Data Lake Explorer:** Interactive Silver/Gold mart browser with dynamic dimension slicing, saved custom views, and historical time-travel comparisons.<br>**2. Scheduled Executive Packs:** Automated daily/weekly PDF/XLSX/WhatsApp/Email digests for leadership + full `v4.5` GA security & load hardening. | **Zero ad-hoc Excel reporting bottlenecks**; executives and regional managers receive governed 360° packs automatically. |

### 11.6 Immediate Sprint 13 Kickoff Checklist (For PM & Squads)
To start **Sprint 13** immediately:
1. **Solution Architect (SA):** Define the Bronze/Silver/Gold schema & event ingestion contract (append-only `bronze_events`, conformed `silver_*` tables, and `shift_sessions` / `visit_logs` APIs) with backward compatibility for existing `v4.0-alpha` BI endpoints.
2. **Business Analyst (BA):** Author user stories and acceptance criteria for **Morning Check-In → Route Lock → In-Visit Check-In/Out → EOD Settlement** and Bronze/Silver data retention rules.
3. **UI/UX Designer:** Design the mobile-first **Shift & EOD Settlement** flow and **In-Visit Timer / Geofence Badge** inside the `"My Day"` agent workspace.
4. **QA Lead:** Prepare regression & E2E test scenarios for offline/online shift transitions, geofence boundary enforcement, and zero-loss Bronze event persistence.

---

## 12. `v5.0` — Asset Procurement, Approval Workflows & Guided Descriptive UX (Sprints 17–19)

### 12.1 `v5.0` Strategic Vision
> **Deliver SAP- and Oracle-grade procurement governance, end-to-end chiller asset acquisition, and rule-based approval automation—wrapped in consumer-grade, plain-English guided UX so any branch manager, warehouse clerk, or field supervisor can execute complex workflows in under 60 seconds with zero ERP training.**

With `v4.0` (360° Command Center) and `v4.5` (Medallion Data Lakehouse & Daily Sales Operations), Bassem Sales Platform controls **field execution, revenue analytics, and post-deployment chiller ROI**. **`v5.0` (Sprints 17–19)** closes the upstream and governance loop: bringing **Requisition-to-Disposal Asset Procurement** and a **Configurable Approval & Workflow Engine** natively into Bassem, eliminating external spreadsheets, email approval chains, and SAP/Oracle usability friction.

---

### 12.2 End-to-End Chiller Procurement & Asset Lifecycle Pipeline

Every commercial chiller follows a single, unbroken digital thread from initial budget request to end-of-life disposal:

```mermaid
flowchart LR
    PR["1. Guided\nRequisition"] --> APP["2. Multi-Level\nBudget Approval"]
    APP --> PO["3. Purchase Order\n& Vendor Dispatch"]
    PO --> GR["4. Goods Receipt &\nQR/Serial Tagging"]
    GR --> WH["5. Warehouse\nStaging Pool"]
    WH --> DEP["6. Field Chiller\nDeployment"]
    DEP --> MNT["7. Maintenance /\nRelocation"]
    MNT --> DIS["8. Controlled\nDisposal / Scrap"]
```

| Stage | Primary Actor(s) | Core Capabilities & Controls | Lakehouse / Asset Impact |
| :--- | :--- | :--- | :--- |
| **1. Guided Requisition** | `supervisor`, `regional_manager` | Step-by-step **New Chiller Request Wizard** selecting branch, chiller model/capacity, quantity, business justification, and target white-space outlets. | Creates immutable `procurement_requisition` draft with live branch budget-remaining check. |
| **2. Multi-Level Budget Approval** | `regional_manager`, Finance, `owner` | Automated routing by **amount threshold, role, and branch**; approvers see ROI justification, current branch fleet utilization, and 1-click Approve / Reject / Request Info. | Logs every decision, rule matched, and timestamp in Bronze audit trail. |
| **3. Purchase Order (PO)** | Procurement / `regional_manager` | 1-click conversion of approved requisition to branded **Purchase Order** (PDF + vendor email/portal link) with expected delivery date and SLA tracking. | Locks committed CapEx against branch budget; tracks partial/full vendor fulfillment. |
| **4. Goods Receipt & Serial Tagging** | Warehouse Clerk | Mobile-friendly **Receive Delivery** flow requiring **QR/Barcode Serial Scan** + arrival condition photo for every physical unit before receipt can be posted. | Auto-mints a unique **Asset Passport** linking PO cost, vendor warranty, and serial number. |
| **5. Warehouse Staging** | Warehouse Clerk, `supervisor` | Live **Ready-to-Deploy Pool** showing tagged chillers by branch warehouse, model, and days-in-storage aging alerts. | Prevents idle warehouse stock; tracks pre-deployment holding days. |
| **6. Field Chiller Deployment** | `supervisor`, `agent`, `technician` | Assigns serialized chiller to a specific **Outlet GPS & Rep Territory** with installation photo sign-off—turning the pin live on the map. | Activates **CapEx Depreciation Schedule** and links chiller to outlet Jan–Dec sales lift. |
| **7. Maintenance & Relocation** | `agent`, `supervisor`, `technician` | Seamless **Repair Ticket** (from rep audit or EBM anomaly) or **Store-to-Store Relocation** workflow with approval if moving across branches. | Updates Asset TCO ledger, tracks MTTR, and preserves full location history (`SCD Type 2`). |
| **8. Disposal / Scrap** | `technician`, `supervisor`, `owner` | Photo-verified **Scrap / Write-Off Request** requiring multi-level sign-off based on remaining Net Book Value before removing asset from active fleet. | Records GL write-off value, prevents unauthorized shrinkage, and archives Asset Passport. |

---

### 12.3 Configurable Approval & Workflow Engine

Modeled on the rigor of **SAP S/4HANA Flexible Workflow** and **Oracle BPM Worklist (AMX)**—without the technical complexity:

1. **No-Code Rule-Based Routing:**
   - Visual `If → Then` rule builder supporting conditions on **Total Amount**, **Branch / Region**, **Request Type** (Chiller Procurement, Cross-Branch Relocation, Scrap Write-Off, Budget Override), and **Requester Role**.
   - Supports **Serial** (step-by-step), **Parallel** (e.g., Regional Manager + Finance simultaneously), and **FYI** (notify-only) stages.
2. **SLA Escalation Timers & Automated Nudges:**
   - Configurable **Business-Hours SLA** per approval step (e.g., `24h` warning reminder → `48h` auto-escalation to next-tier manager or backup group).
   - Live countdown badges (`"14h left"`) on every pending inbox item, paired with In-App, Email, and WhatsApp notifications.
3. **Out-of-Office Delegation (Proxy Rules):**
   - Date-bounded **Vacation / Proxy Delegation** (`Start Date → End Date`, scoped by workflow category).
   - Built-in governance guardrail: **a delegate cannot self-approve their own submitted requests**, and all proxy actions display `"Approved by [Delegate] on behalf of [Approver]"`.
4. **Immutable Audit Trail (Bronze-Backed):**
   - Every submission, rule evaluation, delegation, SLA escalation, comment, and approval/rejection is appended to an **immutable Bronze audit log**—exportable as a 1-click compliance PDF for Finance and external auditors.

---

### 12.4 Guided, Descriptive UX Principles ("Zero-Jargon Enterprise")

To eliminate the steep learning curve of legacy ERPs like SAP and Oracle, every `v5.0` screen adheres to four non-negotiable UX rules:

| UX Principle | What Legacy ERPs Do (Avoid) | What Bassem `v5.0` Delivers |
| :--- | :--- | :--- |
| **1. Plain-English Labels** | Cryptic codes (`AAC = A`, `MIGO`, `PorReqApproval`, `ABAVN`). | Clear human language: *"New Chiller Request"*, *"Confirm Warehouse Delivery"*, *"Retire Broken Chiller"*. |
| **2. Step-by-Step Wizards** | Dense 40-field single-page forms with hidden mandatory tabs. | 3-to-4 step **Guided Wizards** (*1. Select Chillers → 2. Justification & Budget → 3. Review & Submit*) with live inline validation. |
| **3. Clear Status Explainers** | Generic `"In Process"` or `"Pending"` badges with zero context. | **"Track Like a Package" Timeline Banner:** *"Waiting on **Ahmed (Regional Manager)** — Required because total ($6,200) exceeds Branch limit ($5,000). **14h left** before auto-escalation to VP."* |
| **4. Inline Contextual Help** | External 200-page PDF manuals and helpdesk tickets. | Built-in `(?)` tooltips, live budget-impact previews, and *"Why am I seeing this?"* explainers right beside every decision point. |

---

### 12.5 `v5.0` Phased Delivery Roadmap (Sprints 17–19)

```mermaid
flowchart LR
    S17["Sprint 17 (v5.0-alpha):\nApproval & Workflow Engine\n(Rules, SLAs, Delegation, Audit)"] --> S18["Sprint 18 (v5.0-beta):\nRequisition, PO & Serialized\nGoods Receipt Pipeline"]
    S18 --> S19["Sprint 19 (v5.0-ga):\nWarehouse-to-Field Deployment,\nScrap Governance & Guided UX"]
```

| Sprint | Release Milestone | Concrete Features & Deliverables | Primary Business Outcome |
| :---: | :--- | :--- | :--- |
| **Sprint 17** | `v5.0-alpha` | **1. Configurable Workflow & Approval Engine:** No-code `If/Then` rule builder (threshold, role, branch), Serial/Parallel/FYI stages, and unified **My Approvals Inbox**.<br>**2. SLA Timers, Delegation & Audit Trail:** Business-hours SLA countdowns, auto-escalation, date-bounded Out-of-Office proxy delegation (with self-approval block), and immutable Bronze audit ledger. | **65% faster** approval cycle times; **100% audit compliance** with zero lost or stalled email approvals. |
| **Sprint 18** | `v5.0-beta` | **1. Guided Requisition & PO Pipeline:** 3-step *New Chiller Request* wizard with live branch budget check, automated approval routing, and 1-click branded **Purchase Order** generation.<br>**2. Mobile Goods Receipt & Serial Tagging:** QR/Barcode serial scan + arrival condition photo enforcement during receiving, auto-minting each chiller's **Asset Passport**. | **100% serial-tracked** chiller CapEx from day of arrival; zero unrecorded or duplicate asset entries. |
| **Sprint 19** | `v5.0-ga` | **1. Warehouse-to-Field & Scrap Governance:** Warehouse Ready-to-Deploy pool, GPS/Outlet deployment binding (activating depreciation & revenue lift), and approval-gated **Relocation & Scrap Write-Off** flows.<br>**2. Guided Descriptive UX Polish:** *"Track Like a Package"* status explainers, inline `(?)` tooltips, and EN/AR RTL localization across all procurement & approval screens. | **Zero ERP training required** (<60s task completion); unbroken digital thread from **PR → PO → GR → Field ROI → Disposal**. |

### 12.6 Immediate Handoff Priorities for `v5.0` Kickoff
1. **Solution Architect (SA):** Design the generic `workflow_definitions`, `workflow_instances`, `approval_tasks`, `delegation_rules`, and `procurement_orders` / `asset_passports` schema with append-only Bronze audit events.
2. **Business Analyst (BA):** Define default branch budget thresholds, SLA escalation matrices, and mandatory serial-tagging validation rules for Goods Receipt and Scrap Write-Off.
3. **UI/UX Designer:** Prototype the **Guided Chiller Request Wizard**, **My Approvals Inbox** with live SLA badges, and **"Track Like a Package" Status Explainer** banner.
4. **QA Lead:** Prepare end-to-end test matrices covering threshold routing, SLA auto-escalation, proxy delegation guardrails (blocking self-approval), and serial-number enforcement at Goods Receipt.

---

## 13. Upcoming 10-Sprint Vision (`Sprints 20–29` / `v5.1` → `v6.0` — Autonomous AI & Full-Enterprise FMCG Ecosystem)

### 13.1 Strategic Vision (`v5.1` → `v6.0`)
> **Transform Bassem Sales Platform from a governed operational command center (`v5.0`) into an Autonomous AI & Full-Enterprise FMCG Ecosystem (`v6.0`)—where executives query the Data Lakehouse in plain language, field & approval workflows execute automatically over WhatsApp/SMS, IoT chillers self-report anomalies, commercial finance & trade promotions run end-to-end, and multi-country enterprises scale seamlessly on multi-tenant PostgreSQL/PostGIS with Enterprise SSO.**

Having delivered the **Medallion Data Lakehouse (`v4.5`)** and **SAP/Oracle-grade Approval & Asset Procurement (`v5.0`)**, Bassem Sales Platform now sits on a rich, immutable operational backbone. Over the next **10 sprints (`Sprints 20–29`)**, we will unlock four compounding enterprise moats:
1. **Autonomous AI & Conversational Execution (`Sprints 20–21`, `25`):** Natural-language Data Lake Q&A, zero-friction WhatsApp/SMS field alerts & 1-tap approvals, and predictive outlet churn prevention.
2. **End-to-End Commercial, Inventory & Credit Operations (`Sprints 22–24`):** Spare-parts & warehouse transfer control, customer credit limits & DSO aging collections, and trade promotions/rebate contract compliance.
3. **Connected IoT Fleet & Global Localization (`Sprints 26–27`):** Real-time chiller temperature/door-open telemetry and multi-country, multi-currency, full Arabic RTL/localization readiness.
4. **Enterprise Self-Service & Cloud-Scale SaaS (`Sprints 28–29`):** Drag-and-drop executive report designer with scheduled PDF packs, culminating in `v6.0` production PostgreSQL/PostGIS cutover, multi-tenant isolation, and SAML/OIDC Enterprise SSO.

```mermaid
flowchart LR
    W1["Wave 1 (S20–S21 | v5.1–v5.2):\nAI Copilot & WhatsApp/SMS\nApproval Bot"] --> W2["Wave 2 (S22–S24 | v5.3–v5.5):\nSmart Inventory, Credit/DSO\n& Trade Promotions"]
    W2 --> W3["Wave 3 (S25–S27 | v5.6–v5.8):\nPredictive Churn, IoT Telemetry\n& Multi-Country / Arabic Pack"]
    W3 --> W4["Wave 4 (S28–S29 | v5.9–v6.0):\nSelf-Service Report Designer &\nPostGIS Multi-Tenant SaaS + SSO"]
```

---

### 13.2 Sprint-by-Sprint Blueprint (`Sprints 20–29`)

#### Sprint 20 (`v5.1`) — AI Copilot & Natural-Language Executive Q&A ("Ask Your Data Lake")
- **Business Goal:** Eliminate ad-hoc analyst bottlenecks by allowing `owner`, `regional_manager`, and `supervisor` personas to interrogate the Bronze/Silver/Gold Data Lakehouse in plain English or Arabic and receive governed, role-scoped answers with live charts in seconds.
- **Key Features:**
  - **Conversational Lakehouse Copilot Drawer:** Persistent `"Ask Bassem AI"` panel supporting natural-language questions (e.g., *"Which Cairo branches dropped >15% MoM on chiller ROI?"*, *"Show top 10 overdue maintenance tickets this week"*).
  - **Governed Text-to-Query Translation:** Safe, read-only semantic query planner executing exclusively against role-scoped Gold/Silver marts with strict RBAC tenant/branch filtering and zero raw SQL injection risk.
  - **Inline Visual Answers & Citations:** Auto-renders KPI callouts, ranked tables, or trend sparklines alongside **"Data Lineage & Filters Used"** pills and 1-click **"Open in BI Canvas"** or **"Export CSV"** actions.
  - **Executive Prompt Starters & Saved Briefings:** Curated role-specific prompt chips and pinned Q&A cards for recurring Monday leadership reviews.
- **Measurable Outcome:** **80% reduction** in ad-hoc reporting requests; executives get verified, role-scoped answers in **<5 seconds** with **100% RBAC isolation**.

#### Sprint 21 (`v5.2`) — Automated WhatsApp / SMS Field Alerts & Approval Bot
- **Business Goal:** Meet busy field reps, technicians, and executives where they already work—accelerating approval turnaround and SLA response times without requiring constant app polling.
- **Key Features:**
  - **WhatsApp Business & SMS Notification Gateway:** Configurable event triggers for SLA breaches (`>24h`), re-opened visit audits, urgent maintenance dispatches, and morning `"My Day"` route summaries.
  - **Interactive WhatsApp Approval Bot:** Approvers receive structured requisition/relocation/scrap summaries with **1-tap `Approve` / `Reject` / `Request Info`** reply actions verified via signed session tokens and logged directly into the Bronze workflow audit trail.
  - **Escalation & Quiet-Hours Governance:** Per-role notification preferences, business-hours delivery windows, automatic SMS fallback when WhatsApp is undelivered, and full delivery receipt tracking.
  - **Broadcast Announcements:** Regional managers can send targeted branch/team field alerts (e.g., urgent price change or promo launch) with read-acknowledgment tracking.
- **Measurable Outcome:** **<15 minute** median SLA alert-to-acknowledgment time; **50% faster** executive approval cycle time on mobile.

#### Sprint 22 (`v5.3`) — Smart Inventory, Warehouse Transfer & Spare-Parts Management
- **Business Goal:** Prevent field repair delays and eliminate untracked warehouse stock by uniting chiller staging inventory, inter-branch transfers, and technician spare-parts consumption in one serialized ledger.
- **Key Features:**
  - **Multi-Warehouse Stock & Staging Ledger:** Real-time visibility of ready-to-deploy chillers and critical spare parts (compressors, thermostats, fans, LED strips, door gaskets) by branch warehouse with min/max reorder alerts.
  - **Guided Inter-Branch Warehouse Transfers:** 3-step transfer workflow (`Request → Dispatch with Serial/Qty Scan → Destination Goods Receipt`) with in-transit aging tracking and discrepancy flagging.
  - **Technician Van Stock & Parts Consumption:** Technicians allocate spare parts directly to repair tickets during digital sign-off, automatically updating Asset TCO (`v4.0`) and triggering low-stock replenishment alerts.
  - **Cycle Count & Shrinkage Reconciliation:** Mobile barcode/QR cycle-count checklists with variance approval routing into the `v5.0` Workflow Engine.
- **Measurable Outcome:** **35% reduction** in "waiting-for-parts" chiller downtime (MTTR); **≥99% warehouse & spare-parts inventory accuracy**.

#### Sprint 23 (`v5.4`) — Customer Credit Limits, DSO Aging & Invoice Collection Engine
- **Business Goal:** Protect distributor working capital and reduce bad debt by embedding real-time credit governance, Days Sales Outstanding (DSO) aging, and field invoice collection directly into the rep visit & order workflow.
- **Key Features:**
  - **Outlet Credit Profile & Hard/Soft Limits:** Per-outlet credit limit, payment terms (`COD`, `Net-15`, `Net-30`, `Net-60`), live credit exposure bar, and automated **Credit-Hold** enforcement during in-visit order capture.
  - **DSO Aging Buckets & Overdue Radar:** Live `0–30 / 31–60 / 61–90 / 90+ Days` aging ledger by outlet, rep, and branch—surfaced in the Customer 360 Drawer and Exception-Based Management (EBM) feed.
  - **Field Collection & Receipt Capture:** Reps log cash, check, or bank-transfer collections on-site with photo receipt proof, auto-reconciling into the **EOD Shift Settlement (`v4.5`)**.
  - **Approval-Gated Credit Override:** Temporary credit-limit extension requests route automatically through the `v5.0` Approval Engine to Finance / Regional Manager with full aging context.
- **Measurable Outcome:** **15–20% reduction** in branch DSO within 90 days; **100% visibility** of overdue balances at the moment of order capture.

#### Sprint 24 (`v5.5`) — Trade Promotions, Rebates & Display Contract Compliance
- **Business Goal:** Maximize trade-spend ROI by digitizing promotional schemes, volume rebates, and paid chiller/display contracts—and verifying physical in-store execution with photo proof.
- **Key Features:**
  - **Trade Promotion & Scheme Builder:** Configure time-bound discounts, free-goods (`Buy X Get Y`), and seasonal bundle schemes scoped by branch, channel, or outlet tier—auto-applied during in-visit order capture.
  - **Volume Rebate & Contract Tracker:** Track outlet contractual volume commitments (e.g., quarterly case targets in exchange for chiller placement or rebate tiers) with live attainment progress bars.
  - **Display & POSM Contract Compliance:** Structured audit checklists with geo-stamped photo verification for paid end-caps, cooler branding, and promotional pricing tags—gating rebate payout approval.
  - **Promo ROI Analytics Mart (`Gold`):** Compares incremental sales lift against trade spend and rebate accruals by campaign, branch, and outlet segment.
- **Measurable Outcome:** **+18% trade-promotion ROI**; **≥92% verified display & branding compliance** before rebate payouts are released.

#### Sprint 25 (`v5.6`) — Predictive Churn & Outlet Retention Playbooks
- **Business Goal:** Shift field teams from reactive firefighting to proactive revenue protection by predicting at-risk outlets before they stop ordering or switch to competitors.
- **Key Features:**
  - **Outlet Churn Risk Scoring Engine:** Weekly ML/statistical scoring over Gold & Silver Lakehouse signals (order frequency drop, declining YTD trajectory, rising OOS/competitor purity breaches, unresolved maintenance tickets, and overdue DSO).
  - **Explainable Risk Drivers:** Every `High Risk` or `Watchlist` outlet displays plain-English reason chips (e.g., *"No order in 28 days"*, *"Chiller purity fell to 62%"*, *"2 open maintenance tickets"*).
  - **Automated Retention Playbooks:** 1-click launch of guided retention workflows—auto-injecting priority visits into the rep's `"My Day"` route, dispatching a technician tune-up, or proposing a targeted win-back promo.
  - **Win-Back & Save-Rate Dashboard:** Tracks saved outlets, retained monthly revenue, and playbook effectiveness by branch and supervisor.
- **Measurable Outcome:** **25% reduction** in active outlet churn; **≥40% win-back rate** on flagged at-risk high-value accounts.

#### Sprint 26 (`v5.7`) — Live Fleet Telemetry & IoT Chiller Temperature / Door-Open Alerts
- **Business Goal:** Enable real-time, 24/7 cold-chain protection and usage intelligence by connecting smart IoT chiller sensors directly to Bassem's map, Lakehouse, and automated maintenance dispatch.
- **Key Features:**
  - **IoT Telemetry Ingestion Pipeline (MQTT / Webhook → Bronze):** Ingests live cabinet temperature, compressor power/voltage status, door-open frequency, and GPS heartbeat pings from connected coolers.
  - **Real-Time Cold-Chain & Anomaly Alerts:** Triggers instant WhatsApp/in-app alerts and auto-creates maintenance tickets on threshold breaches (e.g., `Temp > 8°C for >45 min`, sustained power loss, or unexpected GPS movement outside outlet geofence).
  - **Live Telemetry Map Overlay & Asset Passport Chart:** Color-coded temperature/online health badges on the geospatial map plus 24h/7d temperature and door-open activity charts inside Customer 360.
  - **Door-Open vs. Sales Velocity Correlation:** Surfaces high-footfall outlets (high door opens, low sales = stockout/competitor leakage) vs. unplugged "ghost" chillers for immediate relocation.
- **Measurable Outcome:** **60% faster** detection of cooling failures; **30% reduction** in product spoilage and unauthorized chiller relocation/unplugging.

#### Sprint 27 (`v5.8`) — Multi-Country / Multi-Currency & Full Arabic Localization Pack
- **Business Goal:** Unlock regional MENA and international FMCG expansion by making currency, tax/VAT, fiscal calendars, and bilingual EN/AR user experiences first-class native capabilities.
- **Key Features:**
  - **Multi-Currency Ledger & FX Consolidation:** Outlet and branch transactions stored in local currency (`EGP`, `SAR`, `AED`, `KWD`, `USD`, etc.) with dated FX rate tables and executive toggle to view consolidated national/group dashboards in a base reporting currency.
  - **Country Tax, Fiscal & Number Formatting Profiles:** Per-country VAT/tax rules, workweek settings (`Sun–Thu` vs. `Mon–Fri` for SLA clocks), phone/address formats, and locale-aware number/date formatting.
  - **100% Arabic (`عربي`) Full RTL Localization Pack:** Complete bilingual coverage across all `v2.5`–`v5.7` screens—including BI charts, Approval Wizards, Data Lake Explorer, AI Copilot responses, WhatsApp templates, and Arabic-font executive PDF exports.
  - **Region-Scoped Master Data:** Country → Region → Branch → Sub-District hierarchy with cross-border executive benchmarking.
- **Measurable Outcome:** **100% Arabic RTL & multi-currency readiness** across all modules; **<1 day** onboarding for a new country subsidiary.

#### Sprint 28 (`v5.9`) — Self-Service Report Designer & Scheduled Executive PDF Packs
- **Business Goal:** Give leadership and operations managers total reporting autonomy—eliminating recurring manual PowerPoint/Excel board decks with branded, automated executive packs.
- **Key Features:**
  - **Drag-and-Drop Report & Dashboard Designer:** Visual canvas for composing custom tables, KPI cards, variance charts, and photo-audit grids directly from governed Gold/Silver Lakehouse marts.
  - **Calculated Metrics & Conditional Formatting:** No-code formula builder (e.g., `Revenue / Active Chillers`, `Promo Lift %`) with traffic-light threshold rules (`Red / Amber / Green`).
  - **Scheduled Branded Executive PDF & XLSX Packs:** Cron-based scheduler (`Daily 07:30`, `Weekly Monday`, `Month-End Close`) generating multi-page branded PDF board packs (with cover page, executive summary, branch scorecards, and exception tables) delivered via Email & WhatsApp.
  - **Report Governance & Sharing Library:** Role-scoped template library (`Personal`, `Branch`, `Executive Official`) with version history and delivery audit logs.
- **Measurable Outcome:** **90% reduction** in manual weekly/monthly management deck preparation; **100% on-time** automated executive pack delivery.

#### Sprint 29 (`v6.0`) — Full PostgreSQL/PostGIS Production Cutover, Multi-Tenant SaaS & Enterprise SSO (SAML/OIDC)
- **Business Goal:** Graduate Bassem Sales Platform to full enterprise SaaS scale—delivering cloud-native spatial database performance, strict multi-tenant isolation, and zero-friction corporate identity governance.
- **Key Features:**
  - **Full PostgreSQL + PostGIS Production Cutover (`ADR-002`):** Zero-downtime migration from file/blob persistence to indexed PostgreSQL/PostGIS with native spatial queries (`ST_DWithin` geofencing, heatmaps, polygon lasso), connection pooling, read replicas, and automated PITR backups.
  - **Multi-Tenant SaaS Isolation & Tenant Admin Console:** Strict Row-Level Security (`RLS`) tenant partitioning, custom tenant branding (logo, theme accent, domain), feature-flag entitlements, and per-tenant usage metering.
  - **Enterprise SSO (SAML 2.0 & OIDC) + SCIM Provisioning:** Native integration with Microsoft Entra ID (Azure AD), Okta, and Google Workspace—supporting SSO login, automated role-group mapping, MFA enforcement, and instant offboarding.
  - **Enterprise Observability & Load Certification:** Production SLA monitoring, OpenTelemetry tracing, automated DR failover drills, and security/pen-test sign-off for `v6.0 GA`.
- **Measurable Outcome:** **100% PostgreSQL/PostGIS RLS tenant isolation**, **99.95% uptime SLA readiness**, **<200ms p95** spatial/BI query latency at **100,000+ chillers**, and **1-click Enterprise SSO** onboarding.

---

### 13.3 `v5.1` → `v6.0` Summary Matrix (`Sprints 20–29`)

| Sprint | Release | Theme | Lead Squad | Measurable Business Outcome |
| :---: | :---: | :--- | :--- | :--- |
| **Sprint 20** | `v5.1` | AI Copilot & Natural-Language Executive Q&A ("Ask Your Data Lake") | SA + Dev + UI/UX + QA | **80% fewer** ad-hoc reporting requests; **<5s** RBAC-safe answers. |
| **Sprint 21** | `v5.2` | Automated WhatsApp / SMS Field Alerts & Approval Bot | SA + Dev + Sec + QA | **<15 min** SLA alert ack; **50% faster** mobile approvals. |
| **Sprint 22** | `v5.3` | Smart Inventory, Warehouse Transfer & Spare-Parts Management | BA + Dev + UI/UX + QA | **35% less** parts-wait MTTR; **≥99%** stock accuracy. |
| **Sprint 23** | `v5.4` | Customer Credit Limits, DSO Aging & Invoice Collection Engine | BA + SA + Dev + QA | **15–20% DSO reduction** in 90 days; live credit-hold control. |
| **Sprint 24** | `v5.5` | Trade Promotions, Rebates & Display Contract Compliance | BA + Dev + UI/UX + QA | **+18% promo ROI**; **≥92%** verified display compliance. |
| **Sprint 25** | `v5.6` | Predictive Churn & Outlet Retention Playbooks | SA + Dev + UI/UX + QA | **25% lower** outlet churn; **≥40%** at-risk win-back rate. |
| **Sprint 26** | `v5.7` | Live Fleet Telemetry & IoT Chiller Temperature / Door-Open Alerts | SA + Dev + DevOps + QA | **60% faster** cooling-failure detection; **30% less** spoilage. |
| **Sprint 27** | `v5.8` | Multi-Country / Multi-Currency & Full Arabic Localization Pack | BA + UI/UX + Dev + QA | **100% Arabic RTL** & FX consolidation; **<1 day** country launch. |
| **Sprint 28** | `v5.9` | Self-Service Report Designer & Scheduled Executive PDF Packs | UI/UX + Dev + QA | **90% less** manual board-deck prep; automated scheduled packs. |
| **Sprint 29** | `v6.0` | Full PostgreSQL/PostGIS Cutover, Multi-Tenant SaaS & Enterprise SSO | SA + DevOps + Sec + Dev + QA | **100% RLS isolation**, **99.95% SLA**, **<200ms p95** @ 100k+ chillers. |

### 13.4 Immediate Sprint 20 Kickoff Priorities
1. **Tarek (SA):** Author `ADR` for the read-only **Semantic Data Lake Query Layer** (`POST /api/copilot/ask`) enforcing RBAC branch/role filters and deterministic Gold/Silver mart grounding.
2. **Salma (BA):** Curate the top 25 executive & supervisor natural-language Q&A intents (EN + AR) with expected KPI definitions and RBAC boundary acceptance criteria.
3. **Youssef (UI/UX):** Design the slide-over **"Ask Bassem AI"** Copilot drawer with inline KPI/chart cards, lineage citation pills, and 1-click BI drill-down.
4. **Rami (Sec) & Hana (QA):** Define prompt-injection, cross-tenant/cross-branch data-leakage, and latency (`<5s`) verification test suites.

---

## 14. Identity, Access Governance & RBAC Administration (`Sprints 30–31` / `v6.1`–`v6.2`)

### 14.1 Strategic Rationale
With `v6.0` delivering full multi-module FMCG operations across 20 platform domains, enterprise customers require **centralized, self-service identity governance** without relying on engineering deployments or hardcoded user tables. Every user assignment, role promotion, territory linkage, and module-level permission change must flow strictly through authorized Administrators—backed by strict privilege guardrails and immutable audit logging.

---

### 14.2 Detailed Sprint Breakdown (`Sprints 30–31`)

#### Sprint 30 (`SPR-30` / `v6.1`) — Admin User & Role Management Console
- **Business Goal:** Give leadership and regional administrators complete, governed control over user onboarding, role assignment, branch/agent linkage, credential resets, and account lifecycle—eliminating manual backend user provisioning and unauthorized self-elevation.
- **Key Features:**
  - **Admin-Only Governance Gate:** Strictly restricted to `owner`, `admin`, and `regional_manager` roles; all user creation, role reassignment, and scope changes go exclusively through the Admin Console (zero self-service role escalation).
  - **Full User Lifecycle Management:**
    - **Create User:** Provision new accounts with full name, email/username, initial password, and role selection across all 5 platform roles (`owner`, `admin`/`regional_manager`, `supervisor`, `agent`, `technician`).
    - **Organizational & Territory Linkage:** Assign home `branch`, link field reps to their `agent_id`, and assign supervisors their `supervised_agent_ids` scope for automatic row-level data filtering.
    - **Edit Profile & Role:** Update user display metadata, branch assignment, role tier, and supervised agent lists with instant session/token reflection.
    - **Password Reset & Account Status:** Admin-triggered secure password reset (bcrypt hashed) and 1-click account **Deactivate / Reactivate** toggle with immediate login revocation for deactivated accounts.
  - **Non-Negotiable Privilege Guardrails:**
    - Non-owner admins (`admin` / `regional_manager`) **cannot** create, modify, reset passwords for, or deactivate `owner` accounts.
    - **Self-Deactivation Block:** No administrator can deactivate their own active account or strip their own admin/owner access.
    - **Last Active Owner Protection:** System blocks demoting or deactivating the last remaining active `owner` account to prevent permanent tenant lockout.
    - **Auditability:** Every user lifecycle mutation emits a structured event to the Bronze audit trail (`actor`, `target_user`, `action`, `before/after diff`, `timestamp`).
- **Measurable Outcome:** **<2 minute** new-hire onboarding from Admin UI; **100% elimination** of manual config/seed edits for user & role management; **0 privilege-escalation defects** verified by Security & QA.

#### Sprint 31 (`SPR-31` / `v6.2`) — Configurable Role & Permission Matrix Engine
- **Business Goal:** Replace static, hardcoded role checks with a live, configurable **Role × Module × Action Permission Matrix**—allowing organizations to tailor operational boundaries per role while preserving rock-solid `owner` lockout immunity and full compliance traceability.
- **Key Features:**
  - **Live Interactive Role × Module Permission Matrix:**
    - Covers all **20 platform modules**: `dashboard`, `map`, `uploads`, `territory`, `agents`, `data_table`, `forms`, `tickets`, `bi_analytics`, `datalake`, `workforce_orders`, `workflows_procurement`, `copilot_messaging`, `inventory`, `finance_credit`, `promotions`, `churn_iot`, `localization_reports`, `enterprise_saas`, `user_admin`.
    - Granular **6-action capability toggles** per module and role: `view`, `create`, `edit`, `approve`, `delete`, `export`.
    - Interactive UI matrix with role tabs/columns, module search/grouping, bulk row/column toggles, and clear visual diff indicators before saving.
  - **Cloud Persistence & Live Client Hydration:**
    - Matrix configuration persisted durably in cloud storage (**Vercel Blob**) with deterministic default fallback.
    - Effective user permissions surfaced directly in `GET /api/auth/me` so both backend route guards and Flutter Web UI controls (tabs, buttons, export actions) dynamically enforce live permissions without redeployment.
  - **Safety, Recovery & Governance Controls:**
    - **Immutable `owner` Lockout Protection:** The `owner` role retains irrevocable full permissions (especially on `user_admin`)—preventing accidental self-lockout from the permission console.
    - **1-Click Reset-to-Defaults:** Restore any single role or the entire matrix back to factory-certified RBAC baselines with confirmation guardrail.
    - **Full Bronze Audit Trail:** Every matrix save or reset records actor, timestamp, changed `(role, module, action)` tuples, and previous/new boolean states in the Bronze Data Lakehouse.
- **Measurable Outcome:** **100% live RBAC configurability** across all 20 modules × 6 actions (`120` granular capabilities per role); **0 downtime** permission updates; **100% audit coverage** on all access-policy mutations.

---

### 14.3 `v6.1` → `v6.2` Summary Matrix (`Sprints 30–31`)

| Sprint | Release | Theme | Lead Squad | Measurable Business Outcome |
| :---: | :---: | :--- | :--- | :--- |
| **Sprint 30 (`SPR-30`)** | `v6.1` | Admin User & Role Management Console | SA + Dev + UI/UX + Sec + QA | **<2 min** admin user onboarding; **100% Admin-controlled** lifecycle with owner/self-lockout guardrails. |
| **Sprint 31 (`SPR-31`)** | `v6.2` | Configurable Role & Permission Matrix Engine | SA + Dev + UI/UX + Sec + QA | **20 modules × 6 actions** live cloud-persisted matrix via `GET /api/auth/me` with Bronze audit & reset-to-defaults. |

### 14.4 Immediate Sprints 30–31 Kickoff Priorities
1. **Salma (BA):** Define user stories & acceptance criteria for Admin User Lifecycle (`SPR-30`) and the 20×6 Role Permission Matrix (`SPR-31`), including all negative/guardrail cases.
2. **Tarek (SA):** Specify API contracts (`/api/admin/users/*`, `/api/admin/permissions`, `GET /api/auth/me` effective permissions schema), Vercel Blob persistence model, and Bronze audit event schema.
3. **Youssef (UI/UX):** Design the **Admin Access & Governance** workspace (User Directory + Create/Edit Modal + Interactive Role × Module Permission Matrix).
4. **Rami (Sec) & Hana (QA):** Enforce and verify privilege-escalation prevention, `owner` immutability, last-owner protection, deactivated-user token rejection, and Bronze audit completeness.

---

## 15. Enterprise FMCG Commercial SFA/DMS & Net Revenue Management (`Sprints 32–37` / `v6.3` → `v7.0`)

### 15.1 Strategic Rationale & Zero-Shortcut Commercial Governance
With `v6.2` establishing enterprise-grade chiller asset intelligence, Data Lakehouse analytics, and configurable RBAC governance, the next decisive leap (`v6.3` → `v7.0`) transforms **Bassem Sales Platform** into a **Tier-1 Enterprise FMCG Commercial SFA/DMS & Net Revenue Management (NRM)** system engineered for high-velocity Egypt & MENA distribution (`Traditional Trade / Baqala`, `Modern Trade`, `HoReCa`, and `Wholesale`).

To compete head-to-head with Tier-1 FMCG platforms (SAP Consumer Products, Ivy Mobility, NewsPage, SalesFlo), **zero commercial shortcuts** are permitted. Every sprint in `SPR-32`–`SPR-37` enforces six non-negotiable business rules across both API and mobile execution layers:

1. **Zero Free-Text Pricing or Ad-Hoc Discounts:** Every order line resolves strictly from the governed **SKU Master**, the outlet's assigned **Channel Price List** (`Traditional`, `Modern Trade`, `HoReCa`, `Wholesale`), and active **FOC/Promo Schemes**. Manual unit-price overrides are hard-blocked at the API layer.
2. **Hard Credit-Hold Enforcement:** If `current_ar_exposure + order_net_total > credit_limit`, OR any open invoice exceeds the overdue-days hold threshold, OR the outlet has an unresolved **bounced PDC**, order confirmation is hard-blocked (`409 CREDIT_HOLD`) unless an audited workflow override approval is attached.
3. **Strict Invoice-Level Collections & PDC Bounce Auto-Freeze:** Every cash, cheque/PDC, or transfer collection must allocate explicitly against open invoice(s) (no unallocated lump-sum receipts). Marking a PDC as **Bounced** immediately auto-freezes the outlet's credit status and alerts Finance & the Branch Supervisor.
4. **Atomic Van-Stock Conservation (Zero Negative Stock):** Finished-goods van sales atomically decrement loaded van stock per SKU/batch. Selling beyond available van stock is hard-blocked. Returns and expired goods (`RTV`) enter a segregated quarantine bucket (never re-sold as sellable stock) and automatically issue formal **RTV Credit Notes**.
5. **Verified Field Execution & Net-Collected Commissions:** Productive calls require GPS geofence + **Chiller QR Check-In** (or audited exception), non-buying calls mandate a structured **No-Order Reason**, and quota-based rep commissions compute strictly on **net invoiced/collected revenue** (net of RTV returns & credit notes).
6. **True Financial & CapEx Accounting (Zero Mock Formulas):** Gross-to-Net (**GTN**) Waterfall, **Incremental Promo ROI**, and **Chiller CapEx NBV / Contract Retrieval** calculate strictly from real transaction ledgers, baseline sales velocity, and asset depreciation schedules.

---

### 15.2 Detailed Sprint Breakdown (`Sprints 32–37`)

#### Sprint 32 (`SPR-32` / `v6.3`) — Governed SKU Master, Channel Price Lists, Multi-SKU Order & Active FOC/Promo Engine, Hard Credit-Hold Enforcement
- **Business Goal:** Replace single-line/ad-hoc order capture with an enterprise-governed commercial ordering engine that enforces channel pricing integrity, automated trade promotions/FOC, and real-time credit protection on every transaction.
- **Key Features:**
  - **Governed SKU Master:** Centralized product catalog with `sku_code`, EN/AR names, `brand`, `category`, `barcode/EAN`, `base_uom` (`Piece/Bottle`) & `pack_uom` (`Case/Carton` conversion factor), `vat_rate` (e.g., `14%` Egypt VAT), `is_msl` (Must-Stock List flag), and active lifecycle status.
  - **Channel Price Lists (`Traditional`, `Modern Trade`, `HoReCa`, `Wholesale`):** Effective-dated price tiers (`valid_from` / `valid_to`) per channel and SKU with automatic price resolution based on the outlet's assigned commercial channel—zero manual price editing by field reps.
  - **Multi-SKU Order Capture & Active FOC/Promo Engine:** Fast multi-line cart supporting Case/Unit UOM entry, live subtotal + VAT calculation, and deterministic evaluation of active **FOC (`Buy X Get Y` free goods)** and **Volume Slab Discounts** with itemized promo lines on the order summary.
  - **Hard Credit-Hold Enforcement:** Real-time pre-submission credit gate checking `credit_limit`, live `ar_exposure`, overdue aging threshold, and `credit_frozen` flag. Blocks unauthorized over-limit orders with a structured **Request Credit Override** escalation into the Approval Workflow Engine.
- **Zero-Shortcut Rules:** Backend recomputes all prices, VAT, and FOC quantities server-side from authoritative masters (never trusts client-submitted unit prices or discount totals); `CREDIT_HOLD` returns HTTP `409` with exact exposure breakdown.
- **Commercial KPIs & Measurable Outcomes:** **100% price-list governance** (`0` unauthorized price overrides); **100% hard credit-hold enforcement** at order capture; **<45 seconds** average multi-SKU order entry time; **100% deterministic FOC/promo accuracy**.

#### Sprint 33 (`SPR-33` / `v6.4`) — Invoice-Level Cash/Cheque Collections, PDC Bounce Auto-Freeze, Egypt ETA E-Invoice QR Metadata & Mobile Collect UI
- **Business Goal:** Close the order-to-cash loop in the field with invoice-accurate collections, instant bad-cheque containment, and Egyptian Tax Authority (ETA) compliant e-invoice QR metadata on every field receipt.
- **Key Features:**
  - **Invoice-Level Cash & Cheque/PDC Collections:** Allocate full or partial payments directly against specific open invoices (`Cash`, `Cheque/PDC`, `Bank Transfer`, `Mobile Wallet`) with mandatory cheque number, bank name, maturity date, and photo proof for non-cash instruments.
  - **PDC Lifecycle & Bounce Auto-Freeze:** Track Post-Dated Cheques through `Received → Deposited → Cleared | Bounced`. Flagging any cheque as **Bounced** atomically reverses the invoice settlement, sets `outlet.credit_frozen = true`, logs a Finance/Supervisor exception alert, and blocks further credit orders until cleared.
  - **Egypt ETA E-Invoice QR Metadata:** Auto-generate compliant **Egypt ETA** invoice metadata on every confirmed invoice (`seller_trn` / Tax Registration Number, `invoice_uuid`, `issue_timestamp`, `total_incl_vat`, `vat_amount`, and TLV Base64 QR payload) rendered as a scannable QR code on digital/printable receipts.
  - **Mobile Collect UI:** Dedicated field collection screen inside Customer 360 & Visit Flow displaying aging-sorted open invoices, 1-tap `Collect Full / Partial` allocation, live remaining balance preview, and instant receipt share/print.
- **Zero-Shortcut Rules:** Collections cannot exceed open invoice balance; bounced PDC reversal is atomic and immutable in the Bronze audit log; ETA QR payload strictly validates seller TRN and VAT math before issuance.
- **Commercial KPIs & Measurable Outcomes:** **18–22% reduction** in branch DSO within 90 days; **100% invoice-allocated collections** (`0` unapplied cash); **<1 minute** bounce-to-credit-freeze latency; **100% ETA QR metadata compliance** on issued invoices.

#### Sprint 34 (`SPR-34` / `v6.5`) — Day 1–6 PJP Beat Plans, True Field KPIs, Target Cascading, Quota-Based Commissions, Chiller QR Check-In, No-Order Reasons & Accompanied 7-Steps Coaching
- **Business Goal:** Professionalize daily street execution with structured Permanent Journey Plans (PJP), true FMCG sales productivity metrics, fair quota-driven incentives, and disciplined supervisor field coaching.
- **Key Features:**
  - **Day 1–6 PJP Beat Plans:** Configurable weekly/bi-weekly Permanent Journey Plans (`Day 1 / Sat` through `Day 6 / Thu`) assigning every rep an ordered daily outlet sequence, clearly distinguishing **Planned PJP Calls** from **Ad-Hoc / Off-Route Calls**.
  - **True FMCG Field KPIs:** Live rep, supervisor, and branch calculation of:
    - **Coverage / Eco-Calls %:** `Unique Planned Outlets Visited / Total Planned Outlets`
    - **Strike Rate %:** `Productive Calls (Orders) / Total Completed Visits`
    - **Drop Size:** `Net Invoiced Revenue / Productive Calls`
    - **LPPC (Lines Per Productive Call):** `Total Distinct Order Lines / Productive Calls`
  - **Top-Down Target Cascading & Quota-Based Commissions:** Cascade monthly volume/value targets (`National → Region → Branch → Supervisor → Rep → Category/MSL`) and compute **Quota-Based Commissions** with attainment tiers (e.g., `<80% = 0%`, `80–99% = Pro-Rata`, `100%+ = Accelerator`) gated strictly by **net collected/invoiced attainment**.
  - **Chiller QR Check-In & Mandatory No-Order Reasons:** Scan outlet chiller QR sticker on arrival to verify physical presence and asset serial; any visit closed without an order requires a structured **No-Order Reason** (`Shop Closed`, `Owner Absent`, `Overstocked`, `Credit Hold`, `Price/Promo Objection`, `Competitor Exclusivity`).
  - **Accompanied 7-Steps of the Call Coaching:** Structured Supervisor ride-along scorecard grading all 7 FMCG call steps (`1. Pre-Call Prep`, `2. Greeting & Relationship`, `3. Stock & Chiller Audit`, `4. Presentation & Pitch`, `5. Objection Handling`, `6. Order & Collection Close`, `7. Merchandising & Next-Call Plan`) with coaching notes and historical trend tracking per rep.
- **Zero-Shortcut Rules:** Commission engine excludes cancelled orders and deducts RTV credit notes; visits cannot be closed without either a confirmed order or a valid No-Order Reason code; Chiller QR mismatch flags an asset-relocation exception automatically.
- **Commercial KPIs & Measurable Outcomes:** **≥85% PJP adherence**; **+12% Strike Rate** improvement; **≥4.5 LPPC** across active reps; **100% non-buying calls** captured with structured reason codes; **≥2 accompanied 7-steps coaching visits/rep/month**.

#### Sprint 35 (`SPR-35` / `v6.6`) — Finished-Goods Van Stock Load-Out, Live Deduction, Returns/Expired (RTV Credit Notes) & EOD Cash/Stock Settlement
- **Business Goal:** Deliver full Direct-Store-Delivery (DSD) / Van-Sales inventory and cash accountability from morning warehouse load-out to end-of-day settlement—eliminating stock leakage and cash discrepancies.
- **Key Features:**
  - **Morning Finished-Goods Van Stock Load-Out:** Branch warehouse issues SKU/case/unit quantities with `batch_no` and `expiry_date` to a rep's van ledger, confirmed via dual digital sign-off (Warehouse Keeper + Field Rep).
  - **Atomic Live Van Stock Deduction:** Every confirmed van-sale order/invoice atomically deducts sellable SKU quantities from the rep's live van ledger (FEFO-guided by earliest expiry) with strict zero-negative-stock enforcement.
  - **Returns & Expired Goods (`RTV Credit Notes`):** Field capture of outlet returns categorized strictly as `Sellable Return` (re-enters sellable van stock) vs. `Damaged / Expired` (quarantined in separate non-sellable RTV bucket with batch/expiry/photo proof), automatically posting an **RTV Credit Note** against the outlet's AR ledger.
  - **EOD Cash & Stock Settlement:** Mandatory end-of-day reconciliation screen verifying `Opening Load - Net Van Sales + Sellable Returns - Closing Physical Stock = Variance` AND `Cash Collected + PDCs = Expected Handover`. Any non-zero stock or cash variance locks shift closure until Supervisor/Cashier exception approval.
- **Zero-Shortcut Rules:** Zero negative van stock allowed; damaged/expired RTV quantities can never be re-sold; shift cannot close with unapproved stock or cash variance.
- **Commercial KPIs & Measurable Outcomes:** **≥99.5% van-stock reconciliation accuracy**; **0 negative-stock invoices**; **100% daily EOD cash & stock sign-off**; **≥30% reduction** in untracked expiry and return shrinkage.

#### Sprint 36 (`SPR-36` / `v6.7`) — Gross-to-Net (GTN) Waterfall, Distribution KPIs (ND%, WD%, MSL), Real Incremental Promo ROI, Real Chiller CapEx NBV/Contract Retrieval & Daily Exception Approvals
- **Business Goal:** Equip commercial leadership and Net Revenue Management (NRM) teams with true financial margin visibility, distribution execution analytics, real CapEx asset governance, and a centralized daily exception approval engine.
- **Key Features:**
  - **Gross-to-Net (GTN) Revenue Waterfall:** Interactive financial bridge breaking down `Gross Sales → Channel/Invoice Discounts → FOC / Free-Goods Cost → Trade Rebates → RTV / Returns → Net Revenue` sliceable by Branch, Channel, Brand, and SKU.
  - **Distribution KPIs (`ND%`, `WD%`, `MSL`):**
    - **Numeric Distribution (`ND%`):** `% of Active Universe Outlets purchasing a SKU/Brand in period`
    - **Weighted Distribution (`WD%`):** `% of Total Category/Universe Sales Volume represented by outlets carrying the SKU`
    - **Must-Stock List (`MSL`) Compliance %:** `% of channel-mandated core SKUs invoiced per active outlet`
  - **Real Incremental Promo ROI:** Computes true campaign profitability `((Incremental Net Margin vs. Pre-Promo Baseline) - Total Promo/FOC Cost) / Total Promo Cost` from actual Gold sales & promo ledgers—highlighting margin-accretive vs. margin-dilutive schemes.
  - **Real Chiller CapEx NBV & Contract Retrieval:** Tracks each chiller's `acquisition_cost`, `depreciation_months`, current **Net Book Value (`NBV`)**, and contractual monthly volume commitment; automatically flags underperforming chillers (`<60%` contractual target for 2+ consecutive months) into a formal **Retrieval / Relocation Approval Workflow**.
  - **Daily Exception Approvals Center:** Unified managerial approval inbox consolidating **Credit-Limit Overrides**, **High-Value RTV Credit Notes**, **EOD Cash/Stock Variances**, **Off-Route Calls**, and **Chiller Retrievals** with SLA timers and 1-tap approve/reject audit logging.
- **Zero-Shortcut Rules:** All GTN, ND/WD/MSL, Promo ROI, and Chiller NBV metrics compute strictly from verified transactional & asset ledgers—zero synthetic multipliers or hardcoded placeholders.
- **Commercial KPIs & Measurable Outcomes:** **100% Gross-to-Net margin transparency**; **≥80% MSL compliance** across active outlets; **+20% trade-promo ROI efficiency**; **≥95% retrieval/redeployment action** on non-compliant CapEx chillers; **<4-hour** daily exception approval SLA.

#### Sprint 37 (`SPR-37` / `v7.0`) — Full Offline Sales Sync (`order`, `return`, `collection`, `no_order`), 100% Arabic Street UX, Supervisor 3-Tab Cockpit & Living User Guide Update
- **Business Goal:** Graduate the platform to **`v7.0 GA`**—bulletproof in zero-signal rural/basement outlets, effortless in authentic Arabic street UX, laser-focused for Supervisors, and 100% documented in the Living User Guide.
- **Key Features:**
  - **Full Offline Sales Sync Outbox (`order`, `return`, `collection`, `no_order`):** Local persistent IndexedDB/SQLite outbox queuing all 4 field commercial transactions with deterministic client `idempotency_key` UUIDs, automatic background replay on reconnect, server-side conflict resolution (stock/credit limit changes while offline), and transparent sync-queue badges (`Synced / Pending / Needs Review`).
  - **100% Arabic Street UX (`عربي ميداني`):** Complete native Egyptian/MENA field localization across all `v6.3`–`v7.0` commercial workflows—using natural street-sales terminology (e.g., `تحصيل فاتورة`, `مرتجع تالف/منتهي الصلاحية`, `جرد العربية`, `خط السير`, `سبب عدم البيع`, `بونص / مجاني`), full RTL mirroring, high-contrast outdoor legibility, and 1-handed thumb-zone actions.
  - **Supervisor 3-Tab Command Cockpit:** Streamlined mobile & web supervisor workspace organized into 3 high-velocity tabs:
    1. **Live Team & PJP Pulse** (Rep GPS coverage, Strike Rate, Drop Size, LPPC, Eco-Calls)
    2. **Daily Exceptions & Approvals** (Credit Overrides, Bounced PDCs, RTV, EOD Variances)
    3. **7-Steps Coaching & EOD Sign-Off** (Accompanied coaching scorecards + daily shift/van settlement approval)
  - **Living User Guide Update (`docs/USER_GUIDE.md` & `docs/USER_GUIDE.pdf`):** Clean, product-focused documentation covering all commercial SFA/DMS, Van Sales, Collections, NRM/GTN, and Offline Sync capabilities with explicit **`Who Uses This:`** role mappings and zero sprint/version jargon.
- **Zero-Shortcut Rules:** Offline replay guarantees exactly-once processing via `idempotency_key` (zero duplicate invoices or double-deducted van stock); zero untranslated English strings in Arabic street mode.
- **Commercial KPIs & Measurable Outcomes:** **100% zero-data-loss offline execution** across `order`, `return`, `collection`, and `no_order`; **100% Arabic Street UX parity** (`0` untranslated field labels); **<3 taps** for Supervisor exception clearance; **100% Living User Guide coverage** for `v7.0 GA`.

---

### 15.3 `v6.3` → `v7.0` Summary Matrix (`Sprints 32–37`)

| Sprint | Release | Theme | Lead Squad | Measurable Business Outcome |
| :---: | :---: | :--- | :--- | :--- |
| **Sprint 32 (`SPR-32`)** | `v6.3` | Governed SKU Master, Channel Price Lists, Multi-SKU Order & Active FOC/Promo Engine, Hard Credit-Hold | Karim (PO), Salma (BA), Tarek (SA), Omar (Dev), Youssef (UI/UX), Hana (QA) | **100% price-list compliance**; **100% hard credit-hold** (`409`); **<45s** multi-SKU + FOC order entry. |
| **Sprint 33 (`SPR-33`)** | `v6.4` | Invoice-Level Cash/Cheque Collections, PDC Bounce Auto-Freeze, Egypt ETA E-Invoice QR & Mobile Collect UI | Karim (PO), Salma (BA), Tarek (SA), Omar (Dev), Youssef (UI/UX), Rami (Sec), Hana (QA) | **18–22% DSO reduction**; **<1 min** PDC bounce-to-freeze; **100% Egypt ETA QR** receipt compliance. |
| **Sprint 34 (`SPR-34`)** | `v6.5` | Day 1–6 PJP Beat Plans, True Field KPIs (Strike Rate, Drop Size, LPPC, Eco-Calls), Targets, Commissions, Chiller QR, No-Order & 7-Steps Coaching | Karim (PO), Salma (BA), Tarek (SA), Omar (Dev), Youssef (UI/UX), Hana (QA) | **≥85% PJP adherence**; **+12% Strike Rate**; **≥4.5 LPPC**; **100% structured No-Order** & coaching audit. |
| **Sprint 35 (`SPR-35`)** | `v6.6` | Finished-Goods Van Stock Load-Out, Live Deduction, Returns/Expired (RTV Credit Notes) & EOD Cash/Stock Settlement | Salma (BA), Tarek (SA), Omar (Dev), Youssef (UI/UX), Hana (QA) | **≥99.5% van stock accuracy**; **0 negative-stock** sales; **100% EOD cash/stock sign-off**; **-30% shrinkage**. |
| **Sprint 36 (`SPR-36`)** | `v6.7` | Gross-to-Net (GTN) Waterfall, Distribution KPIs (ND%, WD%, MSL), Real Incremental Promo ROI, Chiller CapEx NBV/Retrieval & Daily Exception Approvals | Karim (PO), Salma (BA), Tarek (SA), Omar (Dev), Youssef (UI/UX), Hana (QA) | **100% GTN margin visibility**; **≥80% MSL**; **+20% promo ROI**; **≥95% CapEx retrieval**; **<4h** approval SLA. |
| **Sprint 37 (`SPR-37`)** | `v7.0` | Full Offline Sales Sync (`order`, `return`, `collection`, `no_order`), 100% Arabic Street UX, Supervisor 3-Tab Cockpit & Living User Guide | Tarek (SA), Omar (Dev), Youssef (UI/UX), Salma (BA), Rami (Sec), Hana (QA), Ziad (DevOps) | **0% offline data loss** (idempotent sync); **100% Arabic Street UX**; **<3-tap** Supervisor Cockpit; **`v7.0 GA` Guide**. |

### 15.4 Immediate `SPR-32` & `SPR-33` Kickoff Priorities
1. **Salma (BA):** Finalize acceptance criteria & edge-case matrices for `SPR-32` (SKU UOM conversions, 4-channel price lists, FOC slab evaluation, `409 CREDIT_HOLD` override flow) and `SPR-33` (invoice-level allocation, PDC bounce auto-freeze, Egypt ETA TLV QR payload validation).
2. **Tarek (SA):** Author API contracts & data schemas for `/api/catalog/*`, `/api/orders/*` (server-side price/FOC/credit enforcement), `/api/collections/*`, `/api/pdc/*`, and Egypt ETA QR generator service.
3. **Omar (Dev) & Youssef (UI/UX):** Build the Multi-SKU Order + Active FOC Cart, Credit Exposure Guard banner, and Mobile Collect UI with ETA QR receipt view.
4. **Rami (Sec) & Hana (QA):** Verify zero client-side price tampering, atomic credit-hold & PDC bounce-freeze enforcement, and ETA QR TLV integrity before `v6.3`–`v6.4` sign-off.




