# Architecture Decisions & Technical Scalability Blueprint

**Owner:** Solution Architect / Tech Lead  
**Baseline:** `v2.5.0` (Express API + Flutter Web + Vercel Blob)  
**Last Updated:** 2026-11-19  
**References:** [docs/SAD.md](../../docs/SAD.md) · [team/BOARD.md](../BOARD.md) · [api/index.js](../../api/index.js) · [vercel.json](../../vercel.json) · [package.json](../../package.json)

---

## 1. Executive Summary & Current State Assessment (`v2.5.0`)

The Bassem Sales Platform (`v2.5.0`) has proven product-market fit for FMCG chiller intelligence and field audit operations, passing `34/34` QA remediation checks. However, its current architecture cannot scale to an **enterprise #1 field sales platform** (thousands of concurrent reps, 100k+ assets, multi-region tenants, and unreliable cellular connectivity) due to four structural bottlenecks:

| Area | Current State (`v2.5.0`) | Enterprise Bottleneck / Risk |
| :--- | :--- | :--- |
| **API Monolith** | Single [api/index.js](../../api/index.js) (`2,423` lines, `~90.8 KB`) mixing HTTP routing, auth, Excel parsing, business logic, and persistence. | High cognitive load, tight coupling, difficult unit testing, and risk of regression across 32+ endpoints. |
| **Persistence & Cold Sync** | In-memory `dbStore` backed by local JSON (`chillers_db.json`) and full-snapshot Vercel Blob sync (`syncWithCloudStorage()`). | **~894ms cold-start sync**; `saveDbStore()` writes synchronously to disk and fires `saveDatabaseToBlob()` without `await`, causing **last-write-wins data loss** across concurrent serverless invocations and `O(N)` full-dataset memory scans. |
| **Geospatial & Media** | In-memory lat/lng filtering; audit photos stored under `public/uploads` or ephemeral `/tmp/uploads` on Vercel. | Cannot perform spatial radius/polygon queries at scale; `/tmp/uploads` is lost on serverless container recycle. |
| **Frontend Build Coupling** | Flutter Web (`frontend/lib/`) compiled into static `public/` served by Express/Vercel. | Requires local Flutter SDK for every UI fix (currently blocking `DEV-05` / `DEV-06` in [team/BOARD.md](../BOARD.md)); `Cache-Control: max-age=0, must-revalidate` in [vercel.json](../../vercel.json) forces revalidation on every asset. |
| **Security & Multi-Tenancy** | Ephemeral `JWT_SECRET` fallback in prod if env var missing; open `cors()`; in-memory rate limiter; `DEFAULT_USERS` hash overwrite on load; single-tenant data model. | Serverless cold starts invalidate JWTs or reset rate-limit counters; no `tenant_id` isolation for B2B SaaS onboarding. |

---

## 2. Architecture Decision Records (ADRs)

| ADR ID | Date | Decision | Impacted Components | Status |
| :--- | :--- | :--- | :--- | :--- |
| **ADR-001** | 2026-11-19 | Decompose `api/index.js` into modular domain services & repositories | `api/`, `server.js` | Proposed |
| **ADR-002** | 2026-11-19 | Migrate JSON/Blob `dbStore` to PostgreSQL + PostGIS (Neon/Supabase) & Object Storage | Persistence, Geospatial, Uploads | Proposed |
| **ADR-003** | 2026-11-19 | Introduce Upstash Redis for distributed rate-limiting, caching & locks | Middleware, Auth, Chiller Queries | Proposed |
| **ADR-004** | 2026-11-19 | Adopt Delta-Sync + Outbox Offline-First Engine & Real-Time Push for Field Reps | Flutter Client, Sync API, Notifications | Proposed |
| **ADR-005** | 2026-11-19 | Enforce Multi-Tenant RLS, Strict JWT/CORS & Signed Upload URLs | Auth, DB Schema, Storage | Proposed |
| **ADR-006** | 2026-11-19 | Decouple Flutter Web builds via CI/CD & enable PWA asset caching | `.github/workflows/`, `vercel.json`, `public/` | Proposed |
| **ADR-007** | 2026-11-19 | Sprint 2 API Contracts: Enhanced Rep KPI, Customer 360 & NBA, Smart Daily Route Planner | `api/index.js`, Flutter Client | Accepted |
| **ADR-008** | 2026-11-19 | Hierarchical Sales RBAC, Dashboard Analytics & Technician Condition Updates | `api/middleware/auth.js`, `api/services/storage.js`, `api/services/chillerHelpers.js`, `api/routes/*` | Accepted |
| **ADR-009** | 2026-11-19 | P6 (`v2.7.0`): Offline-First Delta Sync, 100m GPS Geofencing, Geo-Stamped Photos & Audit Export | `api/routes/sync.js`, `api/routes/forms.js`, `api/routes/chillers.js`, `api/services/storage.js`, Flutter Client | Accepted |
| **ADR-010** | 2026-11-19 | `v4.0` (Sprints 12–15): Next-Level BI, Predictive Analytics & 360° Control Tower Architecture | `api/routes/analytics.js`, `api/services/analyticsEngine.js`, `api/services/storage.js`, Flutter BI Canvas | Accepted (Sprint 12) / Proposed (S13–15) |
| **ADR-011** | 2026-11-19 | `v4.1`–`v4.4` (Sprints 13–16): Medallion Data Lakehouse, 360° Sales Productivity & Field Workforce | `backend/services/dataLake.js`, `backend/routes/datalake.js`, `backend/routes/workforce.js`, `backend/routes/orders.js` | Accepted |
| **ADR-012** | 2026-11-20 | `v5.0` (Sprints 17–19): Configurable Approval Workflow Engine, Asset Procurement Lifecycle & Zero-Training UX | `backend/routes/workflows.js`, `backend/routes/procurement.js`, `backend/services/workflowHelpers.js` | Accepted |
| **ADR-014** | 2026-12-03 | `v6.0` (`SPR-32`–`SPR-37`): Enterprise FMCG Commercial Data Model, Locked Pricing, Van-Stock Ledger, PJP Beat Engine & Gross-to-Net Waterfall | `backend/routes/catalog.js`, `orders.js`, `finance.js`, `pjp.js`, `vanSales.js`, `promotions.js`, `sync.js`, `backend/services/analyticsEngine.js`, `dataLake.js`, `syncOperations.js` | Accepted |

---

### ADR-001: Modular Backend Decomposition
- **Context:** `api/index.js` (`2,423` lines) contains all middleware, crypto, Excel ingestion, delta calculation, and 32+ routes in one file, making isolated testing and parallel team development slow.
- **Decision:** Refactor into a layered, domain-driven Express architecture:
  - `src/app.js` (Express app factory + global security/CORS/error middleware)
  - `src/routes/` (`auth.routes.js`, `chillers.routes.js`, `batches.routes.js`, `agents.routes.js`, `forms.routes.js`, `audit.routes.js`)
  - `src/services/` (business rules: `excelIngest.service.js`, `delta.service.js`, `assignment.service.js`)
  - `src/repositories/` (data access interfaces so JSON-to-Postgres migration happens behind stable contracts)
  - `api/index.js` becomes a thin Vercel serverless export wrapping `src/app.js`.
- **Consequences:** Enables fast Vitest/Jest unit & supertest integration suites; allows multiple developers to work concurrently without merge conflicts.

### ADR-002: PostgreSQL + PostGIS & Dedicated Object Storage
- **Context:** Full-JSON serialization to Vercel Blob (`syncWithCloudStorage`) does not scale past a few thousand records, causes ~894ms cold-start latency, and risks silent overwrites under concurrent writes.
- **Decision:**
  1. **Relational + Geospatial DB:** Migrate to **Managed PostgreSQL** (Neon Serverless Postgres or Supabase) with **PostGIS** enabled.
     - Core tables: `tenants`, `users`, `agents`, `batches`, `chillers` (with `GEOGRAPHY(Point, 4326)` + `GIST` spatial index), `chiller_history`, `assignments`, `forms`, `form_responses`, `audit_logs`.
     - Use `pg` connection pooling (`@neondatabase/serverless` or `pg-pool` with Supavisor/PgBouncer) for serverless compatibility.
  2. **Binary Media:** Use **Vercel Blob / S3-compatible storage** *exclusively* for binary assets (visit audit photos, raw Excel batch archives), never for transactional JSON state.
- **Consequences:** Eliminates cold-start full-DB downloads, supports ACID transactions for batch imports & assignments, and enables sub-20ms spatial queries (`ST_DWithin` for "Surrounding Store Radar").

### ADR-003: Distributed Redis & Edge Caching
- **Context:** Current dual-tier login rate limiting (`checkRateLimit` in `api/index.js`) uses an in-memory `Map`, which resets on every serverless cold start and does not share state across instances.
- **Decision:** Add **Upstash Redis** (HTTP-based serverless Redis):
  - **Rate Limiting & Lockouts:** Sliding-window counters per IP and user identifier.
  - **Hot Read Cache:** Cache `/api/columns`, `/api/forms/assigned`, and territory KPIs with short TTLs + event-driven invalidation on batch confirm.
  - **Idempotency Keys:** Store `Idempotency-Key` headers (`24h` TTL) for offline sync submissions to prevent duplicate visit audits.
- **Consequences:** Consistent brute-force protection across all serverless regions and reduced Postgres read load.

### ADR-004: Offline-First Sync & Real-Time Push for Field Reps
- **Context:** Field sales reps operate in low-connectivity retail/warehouse zones; `Browser LocalStorage` is size-limited (~5MB) and lacks structured conflict resolution.
- **Decision:**
  1. **Client Local Store:** Upgrade Flutter client storage from `LocalStorage` to **SQLite (`drift`) / IndexedDB** (on Web) for structured offline querying and spatial filtering.
  2. **Delta Sync Protocol:** Add `GET /api/sync/pull?since=<cursor>` returning only changed chillers, assignments, and forms (`updated_at > cursor` + `deleted_at` tombstones).
  3. **Transactional Outbox:** Queue offline visit audits (`form_responses`) and photo uploads locally with client-generated UUIDs and `Idempotency-Key` headers; flush automatically on reconnect with exponential backoff.
  4. **Real-Time Push:** Use **Server-Sent Events (SSE) / Supabase Realtime** (for active web sessions) + **FCM / Web Push** for background alerts (new territory assignment, audit review feedback).
- **Consequences:** Zero lost field audits in dead zones; 90%+ reduction in mobile payload sizes compared to full `/api/chillers` fetches.

### ADR-005: Security & Multi-Tenant Readiness
- **Context:** Enterprise B2B customers require strict tenant isolation, auditable access, and zero-trust credential handling.
- **Decision:**
  1. **Multi-Tenancy:** Add `tenant_id` to all domain tables and enforce **PostgreSQL Row-Level Security (RLS)** via session context (`SET LOCAL app.tenant_id = ...`), guaranteeing zero cross-tenant data leakage even if an application query misses a `WHERE` clause.
  2. **Auth Hardening:** Fail-fast startup if `JWT_SECRET` is missing in production (remove ephemeral `crypto.randomBytes` fallback); issue short-lived access tokens (`15m`) + rotating refresh tokens (`7d`); remove `DEFAULT_USERS` password overwrite from runtime startup.
  3. **CORS & Uploads:** Replace open `cors()` with an explicit `ALLOWED_ORIGINS` allowlist; issue pre-signed upload URLs for audit photos with MIME/magic-byte validation.
- **Consequences:** Ready for SOC 2 / enterprise security reviews and multi-organization onboarding.

### ADR-006: Decoupled Flutter Web CI/CD & PWA Caching
- **Context:** Local backend/ops work is blocked from updating UI when Flutter SDK is absent (`DEV-05`, `DEV-06`), and `vercel.json` disables browser caching for static assets.
- **Decision:**
  1. **CI Build Pipeline:** Add a GitHub Actions workflow (`.github/workflows/build-web.yml`) using `subosito/flutter-action` to run `flutter test` and `flutter build web --release`, committing or deploying `public/` artifacts automatically.
  2. **Edge Caching:** Update `vercel.json` so hashed Flutter assets (`/assets/*`, `*.js`, `*.wasm`) use `Cache-Control: public, max-age=31536000, immutable`, while `index.html` and `flutter_service_worker.js` remain `max-age=0, must-revalidate`.
- **Consequences:** Instant repeat loads for field reps on 3G/4G and zero local Flutter SDK dependency for backend/PM teams.

### ADR-007: Sprint 2 API Contracts & Business Logic (Rep KPI v2, Customer 360 & NBA, Smart Daily Route Planner)
- **Context:** Sprint 2 delivers `DEV-08` (enhanced Rep KPIs with `avgAchievement`, admin/owner `branchRollups[]`, and `branch` filter), `ROAD-02` (Customer 360 Drawer + Next Best Action Guided Selling), and `ROAD-03` (Smart Daily Route Planner) against the current `dbStore` + `raw_data_json` data model in [api/index.js](../../api/index.js), while keeping contracts compatible with `ADR-001` service extraction and `ADR-002` PostGIS migration.
- **Decision:** Implement the following three endpoints in `api/index.js` (with shared territory-scoping helper for `req.user.role === 'agent'` via `dbStore.assignments` matching `chiller_code` or case-insensitive `customer_name`):

  1. **Enhanced `GET /api/stats/rep-kpi`**
     - **Auth & Sync:** `requireAuth` (`agent`, `admin`, `owner`); preserve 30s `syncWithCloudStorage()` guard.
     - **Query Params:** `branch` (optional string; case-insensitive match on `r.branch`; ignored when omitted or `'All'`/`'all'`).
     - **Territory Scope:** Agents are restricted to their assigned chillers before any KPI aggregation or branch filtering.
     - **`avgAchievement` Calculation:** For each chiller in scope, extract a numeric percentage from `rawData` keys (`Month Ach.`, `Month Ach %`, `Achievement`, `Achievement %`, `Ach %`) or parse numeric `%` from `r.efficiency`; if no numeric % is present, map `r.efficiency` (`Performing` → `100`, `Underperforming` → `50`, `Critical` / `At Risk` → `25`). Average across scored chillers and round to 1 decimal place (`0` if empty).
     - **`branchRollups[]` (Admin/Owner Only):** When `req.user.role === 'admin' || req.user.role === 'owner'`, compute per-branch rollups across all chillers *prior* to applying `?branch=` (so the UI branch selector always lists every branch), sorted by `assignedCount` descending:
       `{ branch, assignedCount, visitedCount, pendingCount, completionRate, avgAchievement }` (empty `branch` normalized to `'Unassigned'`). Omit `branchRollups` for `agent` callers.
     - **Response (`200 OK`):**
       ```json
       {
         "success": true,
         "scope": "territory",
         "branchFilter": "All",
         "assignedCount": 42,
         "visitedCount": 28,
         "pendingCount": 14,
         "completionRate": 66.7,
         "avgAchievement": 84.2,
         "branchRollups": [
           { "branch": "Cairo", "assignedCount": 20, "visitedCount": 15, "pendingCount": 5, "completionRate": 75.0, "avgAchievement": 88.5 }
         ]
       }
       ```

  2. **Customer 360 & Next Best Action: `GET /api/chillers/:id/360`**
     - **Auth & Lookup:** `requireAuth`; sync cloud storage if stale. Match `:id` against `r.id` (string/numeric) or `r.chiller_code` (case-insensitive). Return `404` if not found.
     - **Territory Enforcement:** If `req.user.role === 'agent'` and the chiller is not in `assignedCodes` / `assignedNames`, return `403` (`Access denied: Chiller is not assigned to your territory`).
     - **Monthly Jan–Dec Invoice Summary (`invoiceSummary`):** Parse `raw_data_json` / `rawData` and extract the 12 calendar months (`Jan`..`Dec`) matching `/^(jan|feb|mar|apr|may|jun|june|jul|july|aug|sep|oct|nov|dec)\b.*invoice/i` (aligning with `DEFAULT_COLUMNS` `Jan 2026 Invoice`–`Dec 2026 Invoice`):
       - `months`: 12 items `[{ "month": "Jan", "label": "Jan 2026 Invoice", "amount": 12500 }, ...]` (default `0`).
       - `ytd`: numeric `rawData['YTD']` (fallback: sum of `months`).
       - `avgPerMonth`: numeric `rawData['Average / Month']` (fallback: `ytd / nonZeroMonthCount`).
       - `latestMonthDeltaPct`: `%` change between the last two non-zero months (`null` if `< 2` non-zero months).
     - **Visit Audit History (`visitHistory`):** All `dbStore.form_responses` matching `chiller_code` or case-insensitive `customer_name`, sorted newest-first by `submitted_at`, returning `{ id, formId, formTitle, status, agentName, adminFeedback, submittedAt, reviewedAt, answers, attachments }`.
     - **Rule-Based Next Best Action (`nextBestAction`):** Evaluate rules in strict priority order:
       1. `reopened_audit` (`priority: "high"`): Latest visit status is `'reopened'` → `"Resolve Reopened Audit"` (surface `adminFeedback`).
       2. `overdue_visit` (`priority: "high"`): `visitStatus === 'not_visited'` (or last visit > 30 days) AND `efficiency` is `'Underperforming'` / `'Critical'` → `"Priority Recovery Visit"`.
       3. `revenue_drop` (`priority: "medium"`): `latestMonthDeltaPct !== null && latestMonthDeltaPct <= -20` → `"Investigate Sales Drop & Check Stock"`.
       4. `pending_visit` (`priority: "medium"`): `visitStatus === 'not_visited'` → `"Schedule Routine Chiller Audit"`.
       5. `healthy_upsell` (`priority: "low"`): Default → `"Maintain & Cross-Sell New SKUs"`.
       - Shape: `{ actionCode, title, reason, priority, suggestedAction }`.
     - **Response (`200 OK`):** `{ success: true, chiller: { ... }, invoiceSummary, visitHistory, nextBestAction }`.

  3. **Smart Daily Route Planner: `GET /api/routes/daily`**
     - **Auth & Query Params:** `requireAuth`; optional `lat` (float), `lng` (float), `branch` (string), `visitDay` (string, matched against `rawData['Visit Day']`), `limit` (int, default `25`, max `50`).
     - **Territory & Coordinate Guard:** Restrict `agent` to assigned chillers. Exclude records lacking valid non-zero finite `latitude`/`longitude` and report `skippedNoCoordsCount`.
     - **Priority Weighting:** Score each stop: `reopened` (`+100`), `not_visited` (`+60`), `Underperforming`/`Critical` efficiency (`+40`), `submitted`/`accepted` (`+10`).
     - **Nearest-Neighbor / Priority-Weighted Ordering:**
       - Start from `(lat, lng)` if both valid query params are supplied; otherwise start at the highest-`priorityScore` stop.
       - Greedily select the next unvisited stop minimizing `weightedCost = haversineKm(current, candidate) / (1 + candidate.priorityScore / 100)` (Earth radius `6371 km`).
       - Compute `legDistanceKm`, `cumulativeKm`, `totalEstimatedKm` (rounded to 2 decimals), and `estimatedDriveMinutes` (`Math.round((totalEstimatedKm / 30) * 60)` at `30 km/h` urban average).
     - **Response (`200 OK`):**
       ```json
       {
         "success": true,
         "scope": "territory",
         "origin": { "lat": 30.0444, "lng": 31.2357 },
         "totalStops": 12,
         "skippedNoCoordsCount": 1,
         "totalEstimatedKm": 18.45,
         "estimatedDriveMinutes": 37,
         "stops": [
           {
             "order": 1,
             "id": 101,
             "chillerCode": "CH-001",
             "customerName": "Al-Noor Market",
             "customerAddress": "12 Tahrir St",
             "branch": "Cairo",
             "latitude": 30.05,
             "longitude": 31.24,
             "visitStatus": "not_visited",
             "efficiency": "Underperforming",
             "priorityScore": 100,
             "priorityReason": "Unvisited + Underperforming",
             "legDistanceKm": 1.24,
             "cumulativeKm": 1.24
           }
         ]
       }
       ```
- **Consequences:** Provides an unambiguous contract for Sprint 2 (`DEV-08`, `ROAD-02`, `ROAD-03`) in `api/index.js` and Flutter UI, and maps 1:1 to `kpi.service.js`, `customer360.service.js`, and `routing.service.js` under `ADR-001` / `ADR-002` (PostGIS `ST_Distance`).

### ADR-008: Hierarchical Sales RBAC, Role-Tailored Dashboard Analytics & Technician Condition Updates
- **Context:** Following `ADR-001` modularization (`api/middleware/auth.js`, `api/services/storage.js`, `api/services/chillerHelpers.js`, `api/routes/*`), the platform only models `owner`, `admin`, and `agent`. Enterprise field operations require a 5-tier sales & maintenance hierarchy (`owner`, `regional_manager`, `supervisor`, `agent`, `technician`), a unified role-scoped dashboard analytics endpoint (`GET /api/stats/dashboard`), and a dedicated asset condition update workflow (`PATCH /api/chillers/:id/condition`) without breaking any existing `owner@sales.com`, `admin@sales.com`, `omnia@sales.com`, or `mina@sales.com` auth/RBAC tests.
- **Decision:**

  1. **Backward-Compatible Hierarchical RBAC (`api/middleware/auth.js`, `api/services/storage.js`, `api/services/chillerHelpers.js`, `api/routes/*`)**
     - **Supported Roles & Hierarchy:**
       - `owner`: Global system owner (all chillers, all branches, user/admin management, audit logs).
       - `regional_manager`: Alias/peer to `admin` with full cross-branch operational & administrative privileges (cannot access Owner-only `/api/logs*` endpoints).
       - `supervisor`: Branch/team lead scoped to assigned `branch` and/or `supervisedAgentIds`. Can view scoped chillers, manage/review scoped form responses, and update chiller conditions within their scope.
       - `agent`: Field sales rep strictly scoped to their assigned chillers (`agentId` via `dbStore.assignments`).
       - `technician`: Field maintenance role with read access to chillers (scoped to `branch` if set, otherwise all assets) and write access to `PATCH /api/chillers/:id/condition`. Denied access to admin batch imports, user/agent management, and form reviews.
     - **Middleware Extensions (`api/middleware/auth.js`):**
       - Preserve `attachUser`, `requireAuth`, `requireAdmin`, and `requireOwner` exports and signatures.
       - Add `ADMIN_ROLES = new Set(['owner', 'admin', 'regional_manager'])` and `isAdminRole(user)` helper. Update `requireAdmin` to allow `owner`, `admin`, and `regional_manager`.
       - Add `requireRoles(...allowedRoles)` middleware factory returning `401` if unauthenticated and `403` if `!allowedRoles.includes(req.user.role)`.
     - **JWT & User Profile (`api/routes/auth.js`):**
       - Include optional `branch: user.branch || null` and `supervisedAgentIds: Array.isArray(user.supervised_agent_ids) ? user.supervised_agent_ids : []` in JWT claims and `/api/auth/login` + `/api/auth/me` responses, keeping all existing fields (`id`, `email`, `username`, `name`, `role`, `agentId`, `agentArea`) unchanged.
     - **Unified Territory & Branch Scoping (`api/services/chillerHelpers.js`):**
       - Extend `filterRowsByTerritory(rows, user, store)` and add `canUserAccessChiller(row, user, store)`:
         - `owner`, `admin`, `regional_manager`: full access (all rows).
         - `supervisor`: match if `(row.branch || '').trim().toLowerCase() === (user.branch || '').trim().toLowerCase()` (when `user.branch` is set) **OR** chiller is assigned to any `agentId` in `user.supervisedAgentIds`. Fail-closed (`[]`) if neither is configured.
         - `agent`: existing `getAgentAssignedSets(user.agentId, store)` logic.
         - `technician`: if `user.branch` is set, filter to matching `branch`; otherwise return all rows for field maintenance visibility.
       - Update `api/routes/chillers.js`, `api/routes/agents.js`, and `api/routes/forms.js` to use `isAdminRole(req.user)` / `filterRowsByTerritory()` / `requireRoles(...)` instead of raw `req.user.role === 'agent'` or `requireAdmin` where `supervisor` / `regional_manager` / `technician` access is intended.
     - **Seeded Demo/Test Accounts (`DEFAULT_USERS` in `api/services/storage.js`):**
       - Preserve `owner@sales.com` (`id: 0`), `admin@sales.com` (`id: 1`), `omnia@sales.com` (`id: 2`, `agent_id: 1`), and `mina@sales.com` (`id: 3`, `agent_id: 2`) with their exact IDs, salts, and PBKDF2-SHA512 hashes.
       - Add two new `DEFAULT_USERS` entries with precomputed PBKDF2-SHA512 (100k iterations) `salt` and `password_hash`:
         - `supervisor@sales.com` (`id: 4`, `username: 'supervisor'`, `name: 'Branch Supervisor'`, `role: 'supervisor'`, `agent_id: null`, `branch: 'Cairo'`, `supervised_agent_ids: [1, 2]`).
         - `tech@sales.com` (`id: 5`, `username: 'tech'`, `name: 'Field Technician'`, `role: 'technician'`, `agent_id: null`, `branch: null`, `supervised_agent_ids: []`).
       - `syncWithCloudStorage()` merges `DEFAULT_USERS` by email, ensuring existing cloud snapshots automatically receive `supervisor@sales.com` and `tech@sales.com` without mutating existing test accounts.

  2. **Role-Tailored Dashboard Analytics (`GET /api/stats/dashboard`)**
     - **Auth & Sync:** `requireAuth` (all roles) + `await ensureFreshCloudSync()`.
     - **Query Params:** Optional `branch` (case-insensitive; ignored when omitted or `'All'`/`'all'`) and `batchId` (optional; defaults to current `dbStore.chillers`, or historical/filtered batch when specified).
     - **Scoping:** Apply `filterRowsByTerritory(rows, req.user, dbStore)` first, then apply `?branch=` filter (intersecting with supervisor/agent scope).
     - **KPI & Breakdown Rules:**
       - Normalize `condition`: `'Requires Maintenance'` (case-insensitive / includes `'maint'`), `'Scrap'` (case-insensitive `'scrap'`), `'Operational'` (explicit `'operational'` or default when non-empty/active; track unset separately in `conditionBreakdown.unknown` while counting active non-maintenance/non-scrap assets in `activeOperational` or explicit `'Operational'` — specifically: `requiresMaintenance` = condition matches `maint`, `scrapCount` = condition matches `scrap`, `activeOperational` = `totalAssets - requiresMaintenance - scrapCount`).
       - `ytdInvoiceTotal`: sum of numeric `rawData['YTD']` (fallback: sum of `Jan`..`Dec` invoice columns) across scoped rows, rounded to 2 decimals.
       - `efficiencyBuckets`: `{ performing, underperforming, critical, other }` derived from normalized `r.efficiency`.
       - `branchLeaderboard[]`: per-branch rollup `{ branch, totalAssets, visitedCount, pendingCount, completionRate, avgAchievement, ytdInvoiceTotal, requiresMaintenance }`, sorted by `avgAchievement` desc then `totalAssets` desc.
       - `agentLeaderboard[]`: per-agent rollup `{ agentId, agentName, area, assignedCount, visitedCount, pendingCount, completionRate, avgAchievement }`, sorted by `completionRate` desc then `visitedCount` desc (`owner`/`admin`/`regional_manager`: all agents; `supervisor`: `supervisedAgentIds` or agents with chillers in `user.branch`; `agent`: self only; `technician`: `[]`).
       - `pendingReviewsCount`: count of `dbStore.form_responses` with `status === 'submitted'` within the caller's scoped chillers (`0` for `agent` and `technician`).
       - `maintenanceQueue[]`: scoped chillers where normalized condition is `'Requires Maintenance'` or `'Scrap'`, mapped to `{ id, chillerCode, customerName, customerAddress, branch, condition, efficiency, latitude, longitude, lastUpdated }` (`Requires Maintenance` sorted first).
     - **Response (`200 OK`):**
       ```json
       {
         "success": true,
         "role": "supervisor",
         "scope": "branch",
         "branchFilter": "All",
         "kpis": {
           "totalAssets": 42,
           "activeOperational": 35,
           "requiresMaintenance": 5,
           "scrapCount": 2,
           "visitedCount": 28,
           "pendingCount": 14,
           "completionRate": 66.7,
           "avgAchievement": 84.2,
           "ytdInvoiceTotal": 1245000.5
         },
         "conditionBreakdown": { "operational": 35, "requiresMaintenance": 5, "scrap": 2 },
         "efficiencyBuckets": { "performing": 24, "underperforming": 12, "critical": 6, "other": 0 },
         "branchLeaderboard": [],
         "agentLeaderboard": [],
         "pendingReviewsCount": 4,
         "maintenanceQueue": []
       }
       ```

  3. **Technician / Supervisor Condition Update (`PATCH /api/chillers/:id/condition`)**
     - **Auth & Scope:** `requireAuth` + `requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'technician')` (returns `403` for `agent`). Run `await ensureFreshCloudSync()` before lookup.
     - **Lookup & Territory Guard:** Match `:id` against `String(r.id)` or case-insensitive `r.chiller_code` / `r.chillerCode` (`404` if missing). If `req.user.role === 'supervisor'` and `!canUserAccessChiller(chiller, req.user, dbStore)`, return `403`.
     - **Validation:** `req.body.condition` must strictly match one of `'Operational'`, `'Requires Maintenance'`, or `'Scrap'` (`400` otherwise). Optional `req.body.notes` (string, trimmed, max 500 chars).
     - **Mutation, Audit & Persistence:**
       - Record `previousCondition = chiller.condition || 'Operational'`.
       - Update `chiller.condition = condition`, `chiller.condition_updated_at = new Date().toISOString()`, `chiller.condition_updated_by = req.user.email || req.user.username`, and sync `Condiiton` / `Condition` inside `raw_data_json` if present.
       - Populate `req.auditEvent` (`category: 'chiller'`, `action: 'CHILLER_CONDITION_UPDATED'`, `details`, `metadata: { chillerId: chiller.id, chillerCode, previousCondition, newCondition: condition, notes }`).
       - Persist via `saveDbStore(dbStore)` **and** `await persistToBlobIfConfigured(dbStore)` before returning `200 OK` with `{ success: true, message: 'Chiller condition updated', chiller: formatChillerRecord(chiller, dbStore) }`.
- **Consequences:** Enables hierarchical enterprise sales & maintenance workflows with zero breaking changes to existing `owner`, `admin`, and `agent` contracts, and maps cleanly to PostgreSQL RLS role claims (`app.role`, `app.branch`, `app.tenant_id`) in Phase 4 (`ADR-005`).

### ADR-009: P6 (`v2.7.0`) — Offline-First Field Resilience & Trust
- **Context:** Field sales reps and technicians operate in low-connectivity retail/warehouse zones where full `/api/chillers` fetches waste bandwidth and dropped requests risk lost visit audits. Additionally, enterprise audit trust requires verifying physical presence at the store (100m GPS geofence), tamper-evident geo-stamped photo evidence, and a 1-click printable/PDF audit report for supervisors and customers. This ADR concretizes `ADR-004` on top of the modular `v2.6.x` Express architecture (`api/routes/*`, `api/services/storage.js`, `api/services/chillerHelpers.js`) while remaining 100% forward-compatible with PostgreSQL + PostGIS (`ADR-002`) and Upstash Redis (`ADR-003`).
- **Decision:**

  1. **Offline-First Delta Sync & Outbox (`api/routes/sync.js`, mounted under `/api`)**
     - **Storage Extensions (`api/services/storage.js`):**
       - Ensure `dbStore.idempotency_keys` (array of `{ key, userId, createdAt, statusCode, result }`, pruned past `24h` TTL) and `dbStore.tombstones` (`{ chillers: [], forms: [], assignments: [] }` storing `{ id, deletedAt }`) are initialized on load/sync.
       - Ensure mutating routes stamp `updated_at` (ISO-8601) on `chillers`, `forms`, and `assignments` so cursor-based delta queries are deterministic.
     - **Delta Pull: `GET /api/sync/pull?since=<iso>`**
       - **Auth & Sync:** `requireAuth` (all roles) + `await ensureFreshCloudSync()`.
       - **Query Params:** `since` (optional ISO-8601 timestamp). If omitted/empty, performs a full bootstrap sync (`isFullSync: true`). If provided and invalid (`Number.isNaN(Date.parse(since))`), return `400 Bad Request`.
       - **Cursor & Consistency:** Capture `serverTime = new Date().toISOString()` *before* filtering records so clients use `serverTime` as their next `since` cursor without missing concurrent writes.
       - **Territory Scoping & Filtering:**
         - `chillers`: Apply `filterRowsByTerritory(dbStore.chillers || [], req.user, dbStore)`, filter where `(r.updated_at || r.condition_updated_at || r.created_at)` is `> since` (or include all when `isFullSync` or record lacks timestamps), and map via `formatChillerRecord(r, dbStore)`.
         - `forms`: If `req.user.role === 'agent'`, include forms where `assigned_agent_ids` is empty or contains `req.user.agentId`; otherwise all forms. Filter by `(f.updated_at || f.created_at) > since`.
         - `assignments`: Scope by role (`agent`: `as.agent_id === req.user.agentId`; `supervisor`: `supervisedAgentIds` or matching chiller in `user.branch`; `owner`/`admin`/`regional_manager`: all; `technician`: `[]`). Filter by `(as.updated_at || as.assigned_at || as.created_at) > since`.
         - `tombstones`: Return `{ chillerCodes, formIds, assignmentIds }` deleted after `since` (empty arrays on full sync).
       - **Response (`200 OK`):**
         ```json
         {
           "success": true,
           "serverTime": "2026-11-19T15:20:50.000Z",
           "since": "2026-11-18T10:00:00.000Z",
           "isFullSync": false,
           "counts": { "chillers": 3, "forms": 1, "assignments": 2 },
           "chillers": [],
           "forms": [],
           "assignments": [],
           "tombstones": { "chillerCodes": [], "formIds": [], "assignmentIds": [] }
         }
         ```
     - **Transactional Outbox Flush: `POST /api/sync/batch`**
       - **Auth & Sync:** `requireAuth` + `requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent', 'technician')` + `await ensureFreshCloudSync()`.
       - **Idempotency (`Idempotency-Key`):**
         - Support optional request header `Idempotency-Key` for batch-level deduplication (`userId + ':' + headerKey`) **and** per-operation `idempotencyKey` (required string per item, max 128 chars) for item-level deduplication.
         - If the batch-level `Idempotency-Key` already exists in `dbStore.idempotency_keys` (within `24h` TTL) for the same `req.user.id`, return `200 OK` with `{ success: true, deduplicated: true, ...cachedResult }`.
         - If an individual item's `idempotencyKey` was already processed, skip re-execution and return `{ index, type, idempotencyKey, status: 'duplicate', statusCode: 200, resourceId }` in `results[]`.
       - **Request Body:**
         ```json
         {
           "operations": [
             {
               "type": "form_response",
               "idempotencyKey": "550e8400-e29b-41d4-a716-446655440000",
               "clientTimestamp": "2026-11-19T14:00:00.000Z",
               "payload": {
                 "form_id": 1,
                 "chiller_code": "CH-001",
                 "customer_name": "Al-Noor Market",
                 "answers": { "Cleanliness": "Good" },
                 "attachments": [],
                 "checkInLat": 30.0444,
                 "checkInLng": 31.2357
               }
             },
             {
               "type": "condition",
               "idempotencyKey": "550e8400-e29b-41d4-a716-446655440001",
               "clientTimestamp": "2026-11-19T14:05:00.000Z",
               "payload": {
                 "chillerId": "CH-001",
                 "condition": "Requires Maintenance",
                 "notes": "Compressor noise"
               }
             }
           ]
         }
         ```
       - **Validation & Partial-Success Execution:**
         - `operations` must be a non-empty array with `1..50` items (`400 Bad Request` otherwise).
         - Supported `type` values: `'form_response'` (accepting `'form-responses'` / `'form-response'` aliases) and `'condition'`. Unknown types yield item-level `status: 'error', statusCode: 400`.
         - Each item executes the exact RBAC, territory-scoping, geofence computation, and validation rules of `POST /api/form-responses` or `PATCH /api/chillers/:id/condition` (so `technician` gets item-level `403` on `form_response`, and `agent` gets item-level `403` on `condition`).
         - Persist once via `saveDbStore(dbStore)` and `await persistToBlobIfConfigured(dbStore)` if `succeededCount > 0`.
       - **Response (`200 OK`):**
         ```json
         {
           "success": true,
           "deduplicated": false,
           "serverTime": "2026-11-19T15:21:00.000Z",
           "processedCount": 2,
           "succeededCount": 2,
           "duplicateCount": 0,
           "failedCount": 0,
           "results": [
             { "index": 0, "type": "form_response", "idempotencyKey": "...", "status": "created", "statusCode": 201, "resourceId": 1732029660000, "checkInDistanceM": 42, "geofenceVerified": true },
             { "index": 1, "type": "condition", "idempotencyKey": "...", "status": "updated", "statusCode": 200, "resourceId": "CH-001" }
           ]
         }
         ```

  2. **100m GPS Check-In Geofencing (`POST /api/form-responses` & `sync/batch`)**
     - **Optional Request Fields:** `checkInLat` (number) and `checkInLng` (number) on `POST /api/form-responses` (and `form_response` batch payloads).
     - **Non-Breaking Backward Compatibility:**
       - If **neither** `checkInLat` nor `checkInLng` is supplied (`undefined`, `null`, or `''`), submission proceeds normally with `checkInLat: null`, `checkInLng: null`, `checkInDistanceM: null`, `geofenceVerified: null`.
       - If **only one** coordinate is supplied, or if either is non-finite / outside WGS84 bounds (`lat` in `[-90, 90]`, `lng` in `[-180, 180]`), return `400 Bad Request`.
     - **Distance & Verification Calculation:**
       - Resolve target chiller in `dbStore.chillers` by `chiller_code` (or case-insensitive `customer_name`).
       - If the chiller has valid non-zero finite `latitude` and `longitude`, compute `checkInDistanceM = Math.round(haversineKm(checkInLat, checkInLng, chillerLat, chillerLng) * 1000)` and `geofenceVerified = checkInDistanceM <= 100`.
       - If the chiller lacks valid coordinates, set `checkInDistanceM = null` and `geofenceVerified = null`.
       - **Soft-Flag Policy:** A check-in `> 100m` (`geofenceVerified: false`) is **accepted** (not rejected) so legitimate audits with GPS drift or relocated chillers are never blocked, while surfacing the `OUT OF RANGE` badge to supervisors/admins.
     - **Stored & Returned Fields:** Persist `check_in_lat`, `check_in_lng`, `check_in_distance_m`, `geofence_verified` on the `form_responses` record and expose camelCase aliases `checkInLat`, `checkInLng`, `checkInDistanceM`, `geofenceVerified` in API responses.

  3. **Geo-Stamped Photo Watermarking & 1-Click Audit Export**
     - **Attachment Metadata Schema (`attachments[]`):**
       - Preserve backward compatibility with legacy string URLs/data-URIs in `attachments[]`, while supporting structured geo-stamped attachment objects:
         ```json
         {
           "url": "/uploads/attach_1732028400_a1b2c3d4.jpg",
           "filename": "attach_1732028400_a1b2c3d4.jpg",
           "watermark": {
             "capturedAt": "2026-11-19T14:02:15.000Z",
             "lat": 30.044412,
             "lng": 31.235711,
             "agentName": "أمنية",
             "chillerCode": "CH-001"
           }
         }
         ```
       - **Client + Server Responsibility:** The Flutter client renders the visible geo-stamp watermark (`agentName · chillerCode · lat, lng · capturedAt`) onto the captured photo prior to upload and attaches the structured `watermark` object. `POST /api/form-responses` validates/normalizes each `attachments[]` item, preserving string entries and sanitizing `watermark` fields (`capturedAt`, `lat`, `lng`, `agentName`, `chillerCode`) on object entries.
     - **1-Click Audit Export: `GET /api/form-responses/:id/report`**
       - **Auth & Territory Guard:** `requireAuth` + `requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent')` + `await ensureFreshCloudSync()`. Lookup response by `String(r.id) === String(req.params.id)` (`404` if missing). Enforce `agent` (`r.agent_id === req.user.agentId`) and `supervisor` (`supervisedAgentIds` or `canUserAccessChiller`) scope (`403` otherwise).
       - **Query Param:** `format` (`'html'` default; `'json'` optional for structured export consumers).
       - **HTML/PDF Printable Output (`format=html`):**
         - Returns `200 OK` with `Content-Type: text/html; charset=utf-8` containing a self-contained, print-optimized (`@media print` + `window.print()` "Print / Save as PDF" button) audit dossier:
           1. **Header & Status:** Report ID, Form Title, Status badge (`submitted` / `accepted` / `reopened`), `submitted_at`, `reviewed_at`.
           2. **Asset & Customer Context:** `chillerCode`, `customerName`, `branch`, `customerAddress`, `condition`, `efficiency`.
           3. **Field Trust & Geofence Verification:** `agentName`, `checkInLat`/`checkInLng`, `checkInDistanceM`, and badge (`VERIFIED <= 100m`, `OUT OF RANGE (>100m)`, or `NO GPS`).
           4. **Audit Q&A Table:** All `answers` key-value pairs.
           5. **Geo-Stamped Photo Evidence:** Each attachment image rendered with its `watermark` metadata (`capturedAt`, `lat`, `lng`, `agentName`, `chillerCode`).
           6. **Review Decision:** `admin_feedback`, `reviewed_by`, `reviewed_at`.
         - **Security:** All dynamic text MUST be HTML-escaped (`escapeHtml`) and attachment `url` values restricted to safe schemes (`https://`, `http://`, `/uploads/`, `data:image/`) to prevent stored XSS.
- **Consequences:** Delivers zero-loss offline field operations, verifiable on-site check-ins, tamper-evident photo evidence, and 1-click executive/customer audit exports, while mapping directly to `ADR-002` Postgres tables (`idempotency_keys`, `tombstones`, `GEOGRAPHY(Point, 4326)`) and `ADR-003` Redis idempotency cache.

### ADR-010: Next-Level BI, Predictive Analytics & 360° Control Tower Architecture (`v4.0` / Sprints 12–15)
- **Context:** Per the Product Owner's `v4.0` "Manage Everything" vision (`VISION_AND_ROADMAP.md` §8, `COMPETITIVE_BENCHMARK.md` §6), Bassem Sales Platform must evolve from static YTD cards into an interactive, exception-driven FMCG Control Tower featuring multidimensional cross-filtering, `MoM/QoQ/YoY` variance waterfalls, 90-day revenue forecasting, geospatial heatmaps, saved executive views/digests, and full 360° Asset Lifecycle, Workforce, and Customer/Credit ledgers. The Sprint 12 engine must execute in `<300ms` over the current modular Express + `dbStore` + `chillerHelpers.js` stack while mapping cleanly to PostgreSQL + PostGIS (`ADR-002`) and Upstash Redis (`ADR-003`).
- **Decision:**

  1. **Sprint 12 Analytics Engine (`api/routes/analytics.js` + `api/services/analyticsEngine.js`, mounted under `/api`)**
     - **Route & Auth:** `GET /api/analytics/bi` protected by `requireAuth` (all roles: `owner`, `regional_manager`, `admin`, `supervisor`, `agent`, `technician`) + `await ensureFreshCloudSync()`.
     - **Territory & Multi-Dimensional Slice-and-Dice Filtering:**
       - Always apply `filterRowsByTerritory(rows, req.user, dbStore)` **first** to guarantee role-based data isolation.
       - Support optional `batchId` (default: current `dbStore.chillers`; if numeric `batchId` provided, pull from `dbStore.history` or filter `batch_id`).
       - Support bidirectional cross-filtering query params (all case-insensitive; `'All'`/`'all'` or omitted = no filter):
         - `branch`: matches `(r.branch || '').trim() || 'Unassigned'`.
         - `district`: matches `extractDistrictName(r, rawData)`.
         - `condition`: `'Operational' | 'Requires Maintenance' | 'Scrap'` (matched via `normalizeCondition(r.condition)`).
         - `efficiency`: `'performing' | 'underperforming' | 'critical' | 'other'` (matched via `classifyEfficiencyBucket(r, rawData)`).
         - `period`: `'mom' | 'qoq' | 'yoy'` (default `'mom'`; return `400 Bad Request` if any other non-empty value is supplied).
       - **Cross-Filter Facets (`facets`):** Return available dimension counts (`branches[]`, `districts[]`, `conditions[]`, `efficiency[]`) computed from the caller's territory-scoped dataset so Flutter widgets can render interactive cross-filter chips and highlight active slices without losing unselected options.
     - **Period-over-Period Variance & Waterfall Deltas (`variance`):**
       - Extract the 12-month invoice series (`Jan`..`Dec`) from `raw_data_json` / `rawData` matching `/^(jan|feb|mar|apr|may|jun|june|jul|july|aug|sep|oct|nov|dec)\b.*invoice/i` across the filtered rows.
       - Identify the latest active (non-zero) month index `m` (`0..11`).
       - Compute period totals (`currentTotal`, `previousTotal`, `deltaAmount`, `deltaPct`):
         - `mom`: month `m` vs month `m - 1` (`null` if `m < 1`).
         - `qoq`: trailing 3-month window `[m-2..m]` vs prior 3-month window `[m-5..m-3]` (`null` if `m < 5`).
         - `yoy`: current YTD sum vs prior-year baseline (`rawData['Prev Year YTD']` / `rawData['LY YTD']` or prior-year batch in `dbStore.history`; set `hasBaseline: false` and `deltaPct: null` if absent—never fabricate prior-year data).
       - **Waterfall Breakdown (`waterfall[]`):** Ordered array starting with `{ label: 'Prior Period', type: 'base', amount: previousTotal, deltaPct: null }`, followed by the top 5 branches by absolute variance (`{ label: branchName, type: delta >= 0 ? 'increase' : 'decrease', amount: delta, deltaPct }`), an `'Other Branches'` rollup if `>5` branches exist, and `{ label: 'Current Period', type: 'total', amount: currentTotal, deltaPct }`.
     - **90-Day Revenue Forecast (`forecast90d[]` & `paceToGoal`):**
       - Run least-squares linear regression (`y = a + b * t`) over the active non-zero monthly totals `t = 0..k-1`, modulated by a bounded seasonal index (`clamp(monthTotal / meanMonthly, 0.75, 1.35)`).
       - Project the next 3 months (`M+1`, `M+2`, `M+3`, representing 90 days) with an 80% confidence band (`z = 1.28 * residualStdErr * sqrt(1 + 1/n)`):
         `{ monthOffset, label, projected, lowerBound, upperBound }` (clamped `>= 0`).
       - Compute `paceToGoal`: `{ currentYtd, monthlyRunRate, projected90dTotal, projectedAnnualized, status }` (`'on_track'` if slope `>= 0` and avgAchievement `>= 90`, `'at_risk'` if `70..89.9`, else `'critical'`).
     - **Management by Exception Feed (`exceptions[]`):**
       - Automatically scan filtered chillers, `dbStore.form_responses`, and `dbStore.tickets` (if present) to generate severity-ranked alerts (`severityScore` `1..100`, sorted descending, capped at top `50`), plus `exceptionSummary: { total, critical, high, medium, low, byType }`:
         1. `revenue_drop`: Latest non-zero month dropped `>= 20%` vs prior month (`severity: 'critical'` / score `90` if `>= 40%` drop; `'high'` / score `75` if `20–39.9%`).
         2. `sla_breach`: Asset with `condition === 'Requires Maintenance'` or open ticket/reopened audit exceeding `24h` (`'high'` / score `80`) or `48h` (`'critical'` / score `95`).
         3. `silent_territory`: Assigned chiller with `visitStatus === 'not_visited'` and no form response in `>= 30` days (`'high'` / score `70` if `underperforming`/`critical`, else `'medium'` / score `55`).
         4. `data_gap`: Asset failing `isMissingGps(r)`, `isUnspecifiedCondition(r, rawData)`, or `isUnknownEfficiency(r, rawData)` (`'low'` / score `35`, or `'medium'` / score `50` if missing GPS + high YTD).
       - Each item includes `recommendedAction: { actionType, label, targetEndpoint, payload }` for 1-click corrective execution (`schedule_visit`, `open_ticket`, `review_audit`, `update_metadata`).
     - **Response (`200 OK`):**
       ```json
       {
         "success": true,
         "generatedAt": "2026-11-19T16:40:00.000Z",
         "scope": "global",
         "filters": {
           "branch": "All",
           "district": "All",
           "condition": "All",
           "efficiency": "All",
           "period": "mom",
           "batchId": null
         },
         "summary": {
           "totalAssets": 1420,
           "ytdRevenue": 18450200.5,
           "avgAchievement": 86.4,
           "completionRate": 74.2,
           "activeMonth": "Oct"
         },
         "facets": {
           "branches": [{ "value": "Cairo", "count": 480 }],
           "districts": [{ "value": "Nasr City", "count": 110 }],
           "conditions": [{ "value": "Operational", "count": 1290 }],
           "efficiency": [{ "value": "performing", "count": 820 }]
         },
         "variance": {
           "period": "mom",
           "hasBaseline": true,
           "currentLabel": "Oct",
           "previousLabel": "Sep",
           "currentTotal": 2150400.0,
           "previousTotal": 2010000.0,
           "deltaAmount": 140400.0,
           "deltaPct": 6.99,
           "waterfall": [
             { "label": "Sep", "type": "base", "amount": 2010000.0, "deltaPct": null },
             { "label": "Cairo", "type": "increase", "amount": 95000.0, "deltaPct": 11.2 },
             { "label": "Alexandria", "type": "decrease", "amount": -18500.0, "deltaPct": -4.1 },
             { "label": "Oct", "type": "total", "amount": 2150400.0, "deltaPct": 6.99 }
           ]
         },
         "forecast90d": [
           { "monthOffset": 1, "label": "Nov", "projected": 2215000.0, "lowerBound": 1980000.0, "upperBound": 2450000.0 },
           { "monthOffset": 2, "label": "Dec", "projected": 2290000.0, "lowerBound": 2010000.0, "upperBound": 2570000.0 },
           { "monthOffset": 3, "label": "Jan+1", "projected": 2180000.0, "lowerBound": 1890000.0, "upperBound": 2470000.0 }
         ],
         "paceToGoal": {
           "currentYtd": 18450200.5,
           "monthlyRunRate": 1845020.05,
           "projected90dTotal": 6685000.0,
           "projectedAnnualized": 22890200.5,
           "status": "at_risk"
         },
         "exceptionSummary": {
           "total": 42,
           "critical": 6,
           "high": 14,
           "medium": 12,
           "low": 10,
           "byType": { "revenue_drop": 11, "sla_breach": 9, "silent_territory": 12, "data_gap": 10 }
         },
         "exceptions": [
           {
             "id": "exc_rev_CH-042",
             "type": "revenue_drop",
             "severity": "critical",
             "severityScore": 90,
             "chillerCode": "CH-042",
             "customerName": "Al-Noor Hyper",
             "branch": "Cairo",
             "district": "Nasr City",
             "metricValue": -44.5,
             "message": "Monthly invoice dropped 44.5% (Sep -> Oct)",
             "detectedAt": "2026-11-19T16:40:00.000Z",
             "recommendedAction": {
               "actionType": "schedule_visit",
               "label": "Dispatch Priority Audit",
               "targetEndpoint": "/api/chillers/CH-042/360",
               "payload": { "chillerCode": "CH-042" }
             }
           }
         ]
       }
       ```

  2. **Sprint 13–15 Architecture Blueprint (`v4.0-beta` to `v4.0-ga`)**
     - **Geospatial Heatmap / Hexbin Aggregation (`GET /api/analytics/heatmap?metric=revenue|density|gaps`):**
       - **Sprint 13 (`dbStore`):** Snap valid `(latitude, longitude)` points to deterministic `~1.1 km` (`0.01°` lat/lng) hex/grid cells (`cellId = latBin_lngBin`), aggregating `assetCount`, `totalRevenue`, `gapCount` (missing visits + maintenance + underperforming), and `intensity` (`0..1` normalized).
       - **Postgres/PostGIS (`ADR-002`):** Replace JS binning with `ST_HexagonGrid(0.01, ...)` / `ST_SnapToGrid` over `GEOGRAPHY(Point, 4326)` with Redis (`ADR-003`) 5-minute TTL cache keyed by `tenant_id:role:branch:metric`.
     - **Saved Views & Scheduled Executive Digests (`GET/POST /api/analytics/views`):**
       - Persist user/role-scoped BI presets (`{ id, name, ownerUserId, sharedWithRoles[], filters, layoutWidgets[], digestSchedule: { enabled, frequency: 'daily'|'weekly', channels: ['in_app','email','whatsapp'], recipients[] } }`) in `dbStore.analytics_views` (migrating to `analytics_views` Postgres table).
       - Trigger scheduled digest jobs via Vercel Cron / worker calling `analyticsEngine.buildBiSnapshot(view.filters)` and dispatching PDF/WhatsApp/Email payloads.
     - **Asset Lifecycle Ledger (`CALM` — Sprint 14):**
       - Introduce `asset_ledger` + `asset_events` state machine enforcing valid transitions: `procurement -> deployment -> maintenance -> relocation -> disposal` (with `scrap` / `write_off` terminal states).
       - Track `capexCost`, `purchaseDate`, `usefulLifeMonths` (default `60`), `salvageValue`, cumulative `tcoMaintenanceCost`, straight-line `netBookValue`, and `assetRoiPct = ((ytdRevenueLift - tcoMaintenanceCost) / capexCost) * 100`.
     - **Workforce Commission & Shift Engine (Sprint 15):**
       - Add `commission_tiers` (bracketed attainment thresholds e.g. `80% / 100% / 115%` -> payout multiplier), `shift_logs` (check-in/out GPS + route adherence), and `coaching_notes` (`supervisor -> agent` 1:1 action items) feeding Rep & Technician 360° scorecards.
     - **Commercial & Customer 360° Control Tower (Sprint 15):**
       - Extend outlet profile with `customer_credit_profiles` (`creditLimit`, `outstandingBalance`, `dsoDays`, `agingBuckets: { d0_30, d31_60, d61_90, d90_plus }`, `orderCadenceDays`) and automated `credit_hold` / `restock_upsell` Next Best Actions unified inside `GET /api/chillers/:id/360`.
- **Consequences:** Unblocks immediate Sprint 12 development with exact, backward-compatible REST contracts on the existing `api/routes/` + `chillerHelpers.js` foundation, while establishing a clean migration path to PostGIS hexbins, Redis caching, and full 360° ERP/CALM ledgers in Sprints 13–15.

---

### ADR-011: Medallion Data Lakehouse (Bronze/Silver/Gold), 360° Sales Productivity & Daily Operations Ecosystem (`v4.1` / Sprints 13–16)
- **Context:** With `ADR-010` establishing the BI & Control Tower layer, the platform still computes KPIs directly over mutable `dbStore.chillers` and `dbStore.form_responses` arrays without an immutable event lineage, entity deduplication, or pre-aggregated workforce/asset marts. To scale into a #1 enterprise FMCG sales & field-operations platform across Sprints 13–16, we need a **Medallion Data Lakehouse (Bronze → Silver → Gold)** inside `dbStore` (`ensureSyncStoreFields`) that powers real-time **360° Sales Productivity Scorecards**, **Daily Shift Operations**, **In-Visit Order/OOS Capture**, **Coaching & Commissions**, **Geospatial Heatmaps**, and **Self-Service Mart Queries**, while mapping 1:1 to PostgreSQL/PostGIS (`ADR-002`) and Redis (`ADR-003`).
- **Decision:**

  1. **Medallion Data Lakehouse Architecture (`api/services/dataLake.js`, `api/routes/datalake.js`)**
     - **Store Initialization (`ensureSyncStoreFields` in `api/services/storage.js`):**
       - `dbStore.lake_bronze`: `[]` (append-only immutable event/batch log, capped/archived on Postgres migration).
       - `dbStore.lake_silver`: `{ master_outlets: [], master_chillers: [], master_reps: [], lastMaterializedAt: null }`
       - `dbStore.lake_gold`: `{ gold_rep_productivity: [], gold_branch_performance: [], gold_asset_lifecycle: [], lastMaterializedAt: null }`
       - `dbStore.shift_logs`: `[]`, `dbStore.orders`: `[]`, `dbStore.coaching_notes`: `[]`
     - **Bronze Layer (`dbStore.lake_bronze`):**
       - Immutable, append-only ingestion log (`appendBronzeEvent({ eventType, source, schemaVersion, payload, actorUserId, idempotencyKey })`).
       - Supported `eventType` values: `'excel_row'`, `'audit_event'`, `'shift_event'`, `'order_event'`, `'condition_event'`, `'coaching_event'`.
       - Standard envelope:
         ```json
         {
           "eventId": "brz_1763571914000_a1b2c3",
           "eventType": "shift_event",
           "source": "api/workforce/shifts",
           "schemaVersion": "1.0.0",
           "ingestedAt": "2026-11-19T17:05:14.000Z",
           "actorUserId": 2,
           "idempotencyKey": "shift_2_2026-11-19_start",
           "payload": {}
         }
         ```
       - Deduplicates on `idempotencyKey` when provided; never mutates or deletes existing Bronze records.
     - **Silver Layer (`dbStore.lake_silver` — Cleansed & Conformed Master Entities):**
       - `master_outlets`: Deduplicated by normalized `(customerName + branch)` / `outletKey`; tracks `outletKey`, `customerName`, `branch`, `district`, `lat`, `lng`, `chillerCodes[]`, `totalYtdRevenue`, `completenessFlags: { hasGps, hasDistrict, hasActiveChiller, completenessScore }`.
       - `master_chillers`: Deduplicated by `chillerCode` (uppercase trimmed); merges latest `dbStore.chillers` + `lake_bronze` `'excel_row'` / `'condition_event'` updates; attaches `normalizedCondition`, `efficiencyBucket`, `ytdRevenue`, `completenessFlags: { hasGps, hasCondition, hasEfficiency, hasAssignee, completenessScore }`.
       - `master_reps`: Conformed from `dbStore.users` (`role === 'agent'`) + `dbStore.agents`; tracks `agentId`, `userId`, `name`, `branch`, `assignedChillerCount`, `completenessFlags: { hasBranch, hasAssignments, completenessScore }`.
     - **Gold Layer (`dbStore.lake_gold` — Materialized 360° Marts):**
       - `gold_rep_productivity`: Per-rep metrics (`agentId`, `agentName`, `branch`, `plannedVisits`, `actualVisits`, `routeAdherencePct`, `strikeRatePct`, `revenuePerVisit`, `geofenceCompliancePct`, `avgMinutesPerVisit`, `shiftStatus`, `coachingCount`, `productivityScore`, `updatedAt`).
       - `gold_branch_performance`: Per-branch rollup (`branch`, `repCount`, `chillerCount`, `totalYtdRevenue`, `avgAchievementPct`, `routeAdherencePct`, `geofenceCompliancePct`, `maintenanceBacklogCount`, `avgProductivityScore`, `updatedAt`).
       - `gold_asset_lifecycle`: Per-chiller operational & financial mart (`chillerCode`, `outletKey`, `branch`, `normalizedCondition`, `ytdRevenue`, `visitCount`, `lastVisitAt`, `openTicketCount`, `maintenanceEventsCount`, `healthScore`, `updatedAt`).

  2. **Sprint 13 API Contracts (Immediate Implementation Scope)**
     - **A. Lakehouse Summary: `GET /api/datalake/summary`**
       - **Auth & Scope:** `requireAuth` + `requireRoles('owner', 'admin', 'regional_manager', 'supervisor')` + `await ensureFreshCloudSync()`.
         - `owner` / `admin` / `regional_manager`: global lakehouse counts and lineage.
         - `supervisor`: Silver/Gold counts filtered to `req.user.branch` and `supervised_agent_ids` (`scope: 'supervisor'`), while `schemaHealth` reflects global store schema integrity.
       - **Response (`200 OK`):**
         ```json
         {
           "success": true,
           "scope": "global",
           "bronze": {
             "totalEvents": 1420,
             "byEventType": {
               "excel_row": 980,
               "audit_event": 310,
               "shift_event": 85,
               "order_event": 0,
               "condition_event": 45
             },
             "latestIngestedAt": "2026-11-19T17:05:14.000Z"
           },
           "silver": {
             "master_outlets": 412,
             "master_chillers": 520,
             "master_reps": 18,
             "avgCompletenessScore": 91.4,
             "lastMaterializedAt": "2026-11-19T17:00:00.000Z"
           },
           "gold": {
             "gold_rep_productivity": 18,
             "gold_branch_performance": 6,
             "gold_asset_lifecycle": 520,
             "lastMaterializedAt": "2026-11-19T17:00:00.000Z"
           },
           "lineage": {
             "freshnessStatus": "fresh",
             "staleAfterMinutes": 60,
             "minutesSinceMaterialization": 5
           },
           "schemaHealth": {
             "status": "healthy",
             "schemaVersion": "1.0.0",
             "invalidRecords": 0,
             "warnings": []
           }
         }
         ```
     - **B. Materialize Silver & Gold Marts: `POST /api/datalake/materialize`**
       - **Auth:** `requireAdmin` (`owner`, `admin`, `regional_manager`) + `await ensureFreshCloudSync()`.
       - **Request Body (optional):** `{ "layers": ["silver", "gold"], "backfillFromStore": true }` (defaults to rebuilding both Silver and Gold; if `backfillFromStore !== false` and `lake_bronze` lacks baseline snapshots, seeds initial Bronze events idempotently from current `dbStore.chillers`, `dbStore.form_responses`, and `dbStore.shift_logs`).
       - **Persistence:** Calls `saveDbStore(dbStore)` after materialization.
       - **Response (`200 OK`):**
         ```json
         {
           "success": true,
           "materializedAt": "2026-11-19T17:05:14.000Z",
           "durationMs": 42,
           "counts": {
             "bronze": 1420,
             "silver": { "master_outlets": 412, "master_chillers": 520, "master_reps": 18 },
             "gold": { "gold_rep_productivity": 18, "gold_branch_performance": 6, "gold_asset_lifecycle": 520 }
           }
         }
         ```
     - **C. 360° Sales Productivity Scorecard: `GET /api/productivity/360`**
       - **Auth & Role Scoping:** `requireAuth` + `await ensureFreshCloudSync()`.
         - `agent`: forced to own `req.user.agentId` (`403` if querying another `agentId`).
         - `supervisor`: scoped to `supervised_agent_ids` / `req.user.branch`.
         - `owner` / `admin` / `regional_manager`: global, optionally filtered by `branch` or `agentId`.
       - **Query Params:** `?date=YYYY-MM-DD` (default: today UTC), `?branch=<name>`, `?agentId=<id>`.
       - **KPI Definitions (deterministic from `dbStore` + `lake_gold`):**
         - `plannedVisits`: count of chillers/outlets assigned to the rep (or daily route target).
         - `actualVisits`: count of unique `chillerCode` form responses submitted by rep in the active window.
         - `routeAdherencePct`: `plannedVisits > 0 ? round((actualVisits / plannedVisits) * 100, 1) : 0` (capped at `100` for score weighting).
         - `strikeRatePct`: `%` of `actualVisits` that resulted in an order (`dbStore.orders`) or `'accepted'`/`'submitted'` productive audit with positive YTD/invoice activity (`0` if `actualVisits === 0`).
         - `revenuePerVisit`: `actualVisits > 0 ? round(attributedYtdOrPeriodRevenue / actualVisits, 2) : 0`.
         - `geofenceCompliancePct`: `%` of `actualVisits` with valid GPS where `checkInDistanceM <= 100` (`null` or `0` if no GPS check-ins).
         - `avgMinutesPerVisit`: mean duration (minutes) between shift/visit check-in and submission (`0` if unavailable).
         - `shiftStatus`: `'not_started' | 'active' | 'completed'` derived from `dbStore.shift_logs` for `date`.
         - `coachingCount`: count of `dbStore.coaching_notes` for the rep.
         - `productivityScore`: weighted `0–100` composite: `0.35 * min(routeAdherencePct, 100) + 0.25 * strikeRatePct + 0.25 * geofenceCompliancePct + 0.15 * (shiftStatus !== 'not_started' ? 100 : 0)`.
       - **Response (`200 OK`):**
         ```json
         {
           "success": true,
           "date": "2026-11-19",
           "summary": {
             "repCount": 2,
             "avgProductivityScore": 84.5,
             "avgRouteAdherencePct": 88.0,
             "avgGeofenceCompliancePct": 92.5,
             "activeShifts": 1
           },
           "reps": [
             {
               "agentId": 1,
               "agentName": "أمنية",
               "branch": "CE",
               "plannedVisits": 25,
               "actualVisits": 22,
               "routeAdherencePct": 88.0,
               "strikeRatePct": 77.3,
               "revenuePerVisit": 4250.5,
               "geofenceCompliancePct": 95.5,
               "avgMinutesPerVisit": 18.4,
               "shiftStatus": "active",
               "coachingCount": 2,
               "productivityScore": 89.0
             }
           ],
           "branches": [
             {
               "branch": "CE",
               "repCount": 2,
               "plannedVisits": 50,
               "actualVisits": 41,
               "routeAdherencePct": 82.0,
               "geofenceCompliancePct": 92.5,
               "avgProductivityScore": 84.5
             }
           ]
         }
         ```
     - **D. Daily Workforce Shifts: `POST /api/workforce/shifts` & `GET /api/workforce/shifts`**
       - **Auth:** `requireAuth` + `await ensureFreshCloudSync()`.
       - **`POST /api/workforce/shifts`** (Start or End Shift):
         - **Request Body:**
           ```json
           {
             "action": "start",
             "lat": 30.0444,
             "lng": 31.2357,
             "odometerKm": 45120,
             "notes": "Morning route start - Nasr City"
           }
           ```
         - **Validation:** `action` MUST be `'start'` or `'end'` (`400` otherwise). Reject duplicate `'start'` if an open shift already exists for today (`409 Conflict`), and reject `'end'` if no active shift exists (`400 Bad Request`).
         - **Side Effects:** Updates/creates record in `dbStore.shift_logs`, appends `'shift_event'` to `dbStore.lake_bronze`, triggers lightweight Gold rep productivity refresh, and calls `saveDbStore(dbStore)`.
         - **End-of-Day Summary (`action: 'end'`):** Computes `durationMinutes`, `distanceKm` (`endOdometerKm - startOdometerKm` if both provided), `visitsCompletedToday`, and `geofenceComplianceTodayPct`, returning `{ success: true, shift: { ... }, eodSummary: { ... } }` (`201 Created` on `start`, `200 OK` on `end`).
       - **`GET /api/workforce/shifts`** (Shift History & Active Status):
         - **Query Params:** `?date=YYYY-MM-DD`, `?agentId=<id>`, `?branch=<name>`, `?status=active|completed`.
         - **Role Scoping:** `agent`/`technician` see own shifts only; `supervisor` sees `supervised_agent_ids`/branch; `ADMIN_ROLES` see all.
         - **Response (`200 OK`):** `{ success: true, total: <n>, activeShift: <object|null>, shifts: [...] }`.

  3. **Sprints 14–16 Blueprint (`v4.2` – `v4.4` Roadmap)**
     - **Sprint 14 — In-Visit Order & SKU OOS Capture (`POST /api/orders`, `GET /api/orders`):**
       - Capture line-item SKU orders (`skuCode`, `qty`, `unitPrice`) and Out-of-Stock (`oosSkus[]`) flags during chiller visits, linked to `chillerCode` + `formResponseId`.
       - Appends `'order_event'` to `lake_bronze`, updates `strikeRatePct` and `revenuePerVisit` in `gold_rep_productivity`, and feeds restock alerts into `analyticsEngine` exceptions.
     - **Sprint 15 — Supervisor Coaching & Commission Calculator (`POST /api/workforce/coaching`, `GET /api/workforce/commissions`):**
       - `POST /api/workforce/coaching` (`requireRoles('owner', 'admin', 'regional_manager', 'supervisor')`): logs 1:1 coaching notes (`agentId`, `topic`, `actionItem`, `dueDate`) into `dbStore.coaching_notes` + `lake_bronze` (`'coaching_event'`), incrementing `coachingCount` in `gold_rep_productivity`.
       - `GET /api/workforce/commissions` (`requireAuth`, role-scoped): applies configurable attainment brackets (`<80%: 0x`, `80–99%: 1.0x`, `100–114%: 1.25x`, `>=115%: 1.5x`) modulated by `geofenceCompliancePct` gate (`>=85%`) to compute projected monthly payout.
     - **Sprint 16 — Geospatial Heatmaps & Self-Service Mart Query Builder:**
       - `GET /api/analytics/heatmap?metric=revenue|density|gaps` (`requireAuth`, territory-scoped): `0.01°` (`~1.1km`) grid binning over `silver.master_chillers` in `dbStore`, upgrading to PostGIS `ST_HexagonGrid` + Redis 5-min cache (`ADR-002` / `ADR-003`).
       - `POST /api/datalake/query` (`requireRoles('owner', 'admin', 'regional_manager', 'supervisor')`): declarative JSON query builder (`{ mart: 'gold_rep_productivity' | 'gold_branch_performance' | 'gold_asset_lifecycle', select: [...], filters: {...}, sortBy, limit }`) with strict column allowlists (no arbitrary JS/SQL eval) and CSV/JSON export.
- **Consequences:** Establishes an immutable audit-grade Medallion Data Lakehouse in `dbStore` with zero new infrastructure dependencies for Sprint 13, delivers exact API contracts for `datalake`, `productivity/360`, and `workforce/shifts`, and provides a clean 1:1 migration path to PostgreSQL/PostGIS (`ADR-002`) and Redis (`ADR-003`) across Sprints 14–16.

---

### ADR-012: Configurable Approval Workflow Engine, End-to-End Asset Procurement Lifecycle & Zero-Training Descriptive UX (`v5.0` / Sprints 17–19)
- **Context:** With `ADR-011` delivering the Medallion Data Lakehouse, 360° Sales Productivity, and daily field operations (`v4.1`–`v4.5`), Bassem Sales Platform still lacks native upstream **CapEx Procurement & Asset Lifecycle** (Requisition → Approval → PO → Serialized Goods Receipt → Warehouse Pool → Field Deployment) and a **Configurable Approval & Workflow Engine**. As defined in PO's [`VISION_AND_ROADMAP.md` §12](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/team/01-product-owner/VISION_AND_ROADMAP.md#L337-L424) and UI/UX's [`DESIGN_NOTES.md` §13](file:///c:/Users/skamal/Documents/antigravity/gallant-maxwell/team/03-ui-ux/DESIGN_NOTES.md#L1104-L1287), `v5.0` (Sprints 17–19) must deliver SAP/Oracle-grade governance and asset tracking wrapped in zero-training, plain-English guided UX.
- **Decision:**

  1. **Store Initialization & Lakehouse Integration (`api/services/storage.js`, `api/services/dataLake.js`)**
     - **`ensureSyncStoreFields(store)` & `loadDbStore()` additions:**
       - `dbStore.workflow_rules`: `[]` — configurable `If → Then` approval routing rules.
       - `dbStore.approval_requests`: `[]` — active & historical approval instances with SLA timers and stage history.
       - `dbStore.delegations`: `[]` — date-bounded Out-of-Office proxy delegations.
       - `dbStore.procurement_requisitions`: `[]` — end-to-end PR → PO → GR → Deployment records.
     - **Bronze Event Types (`appendBronzeEvent`):**
       - `'workflow_event'`: rule creation/updates, approval decisions (`approve`/`reject`), SLA breaches, and proxy delegation changes.
       - `'procurement_event'`: requisition creation, PO issuance, serialized Goods Receipt (`serialNumbers[]`), and warehouse-to-field chiller deployment.

  2. **Approval & Workflow Engine (`api/routes/workflows.js`, mounted at `/api/workflows` in `api/index.js`)**
     - **A. Configurable Approval Rules: `GET /api/workflows/rules` & `POST /api/workflows/rules`**
       - **Auth:** `requireAdmin` (`owner`, `admin`, `regional_manager`) + `await ensureFreshCloudSync()`.
       - **`GET /api/workflows/rules`:**
         - Query params: `?requestType=procurement|relocation|scrap|budget_override`, `?branch=<name>`, `?activeOnly=true|false`.
         - Response (`200 OK`): `{ success: true, total: <n>, rules: [...] }`.
       - **`POST /api/workflows/rules`:**
         - Request Body:
           ```json
           {
             "name": "Regional CapEx > $5,000",
             "requestType": "procurement",
             "branch": "*",
             "requesterRole": "*",
             "minAmount": 5000,
             "maxAmount": null,
             "approverRoles": ["regional_manager", "owner"],
             "mode": "serial",
             "slaHours": 24,
             "escalationRole": "owner",
             "isActive": true
           }
           ```
         - Validation: `name`, `requestType`, and non-empty `approverRoles[]` are required (`400 Bad Request` otherwise); `mode` defaults to `'serial'` (`'serial' | 'parallel'`); `slaHours` defaults to `24`.
         - Side Effects: Persists rule in `dbStore.workflow_rules`, appends `'workflow_event'` (`action: 'rule_created'`) to `dbStore.lake_bronze`, calls `saveDbStore(dbStore)`.
         - Response (`201 Created`): `{ success: true, rule: { id, ... } }`.
     - **B. My Pending Approvals Inbox: `GET /api/workflows/approvals`**
       - **Auth & Scoping:** `requireAuth` + `await ensureFreshCloudSync()`.
         - Returns approvals scoped to caller's `req.user.role`, `req.user.branch` (non-admin roles restricted to own branch), **or** any active date-bounded proxy delegation (`dbStore.delegations` where `delegateUserId === req.user.id`, `isActive === true`, and `startDate <= now <= endDate` matching the request category).
         - Query params: `?status=pending|approved|rejected|all` (default `'pending'`), `?requestType=<type>`, `?includeMine=true|false`.
         - Enriches each item with live SLA fields: `slaDeadlineAt`, `slaRemainingMinutes`, `slaStatus` (`'on_track' | 'warning' | 'breached'`, where `'warning'` is `<= 25%` SLA remaining), `isDelegatedToMe`, `delegatedFromUserId`.
         - Response (`200 OK`):
           ```json
           {
             "success": true,
             "total": 1,
             "counts": { "pending": 1, "warning": 0, "breached": 0 },
             "approvals": [
               {
                 "id": "apr_1763580000_a1b2",
                 "requestType": "procurement",
                 "entityId": "pr_1763580000_x9y8",
                 "requesterUserId": 5,
                 "requesterName": "Omar Hassan",
                 "branch": "CE",
                 "totalAmount": 6200,
                 "status": "pending",
                 "currentStageIndex": 0,
                 "stages": [{ "role": "regional_manager", "status": "pending" }],
                 "slaDeadlineAt": "2026-11-20T21:00:00.000Z",
                 "slaRemainingMinutes": 860,
                 "slaStatus": "on_track",
                 "isDelegatedToMe": false,
                 "delegatedFromUserId": null
               }
             ]
           }
           ```
     - **C. Decide Approval: `POST /api/workflows/approvals/:id/decide`**
       - **Auth & Guardrails:** `requireAuth` + `await ensureFreshCloudSync()`.
         - Request Body: `{ "decision": "approve" | "reject", "comment": "Optional rationale" }`.
         - **Self-Approval Guardrail:** `Number(approval.requesterUserId) === Number(req.user.id)` MUST return `403 Forbidden` (`"Self-approval is prohibited: requester cannot decide their own request."`), even when acting via proxy delegation.
         - **Eligibility Check:** Caller must hold the active stage's `requiredRole` (within branch scope or `owner`/`admin`), OR hold an active date-bounded proxy delegation for an eligible approver (`403 Forbidden` otherwise).
         - **State Check:** `404` if not found; `409 Conflict` if already `'approved'` or `'rejected'`.
         - **SLA & Audit:** Computes `slaBreached = Date.now() > Date.parse(approval.slaDeadlineAt)`. On `'approve'`, advances `currentStageIndex` if serial stages remain; once all stages approve (or immediately on `'reject'`), finalizes `status` (`'approved' | 'rejected'`), updates linked `procurement_requisitions` record, appends `'workflow_event'` (`action: 'approval_decided'`) to `dbStore.lake_bronze`, and calls `saveDbStore(dbStore)`.
         - Response (`200 OK`): `{ success: true, approval: {...}, slaBreached: false, actedAsDelegateForUserId: null }`.
     - **D. Date-Bounded Proxy Delegations: `POST /api/workflows/delegations` & `GET /api/workflows/delegations`**
       - **Auth:** `requireAuth` + `await ensureFreshCloudSync()`.
       - **`POST /api/workflows/delegations`:**
         - Request Body: `{ "delegateUserId": 4, "startDate": "2026-11-20T00:00:00.000Z", "endDate": "2026-11-27T23:59:59.000Z", "workflowCategories": ["procurement"], "reason": "Annual leave" }`.
         - Validation: `delegateUserId` must exist in `dbStore.users` and `!== req.user.id` (`400` on self-delegation); `endDate > startDate` (`400`).
         - Side Effects: Saves delegation in `dbStore.delegations`, appends `'workflow_event'` (`action: 'delegation_created'`) to `dbStore.lake_bronze`, calls `saveDbStore(dbStore)`.
         - Response (`201 Created`): `{ success: true, delegation: {...} }`.
       - **`GET /api/workflows/delegations`:**
         - `ADMIN_ROLES` see all (filterable by `?userId=` & `?activeOnly=true`); non-admins see delegations where `delegatorUserId === req.user.id || delegateUserId === req.user.id`.
         - Response (`200 OK`): `{ success: true, total: <n>, delegations: [...] }`.

  3. **End-to-End Asset Procurement Lifecycle (`api/routes/procurement.js`, mounted at `/api/procurement` in `api/index.js`)**
     - **5-Step Canonical Status Pipeline (aligned with `DESIGN_NOTES.md §13.2` `WorkflowProgressStepper`):**
       - `0: 'Requested'` → `1: 'Manager Approval'` → `2: 'PO Issued'` → `3: 'Goods Receipt'` → `4: 'Deployed'` (terminal failure state: `'Rejected'`).
       - Every requisition response includes `stepperMeta: { steps: ['Requested', 'Manager Approval', 'PO Issued', 'Goods Receipt', 'Deployed'], currentStepIndex, currentOwnerRole, slaDeadlineAt, slaStatus, nextActionText }` so the Flutter UI renders plain-English status & countdowns without client-side rule duplication.
     - **A. Create & List Purchase Requisitions: `POST /api/procurement/requisitions` & `GET /api/procurement/requisitions`**
       - **Auth:** `requireAuth` + `await ensureFreshCloudSync()`.
       - **`POST /api/procurement/requisitions`:**
         - Request Body:
           ```json
           {
             "branch": "CE",
             "chillerModel": "CoolMax 400L",
             "quantity": 2,
             "unitCost": 3100,
             "requestType": "new_placement",
             "targetOutlet": "Al-Noor Hypermarket",
             "justification": "High summer beverage demand",
             "requestedDeliveryDate": "2026-11-26",
             "siteReadyConfirmed": true,
             "needsSiteSurvey": false
           }
           ```
         - Validation: `branch`, `chillerModel`, `quantity` (`1..50`), `unitCost` (`>= 0`), and `justification` required (`400 Bad Request`).
         - Auto-Computation: Computes `totalAmount = quantity * unitCost`, evaluates `dbStore.workflow_rules` (default fallback if no custom rule matches: `totalAmount > 5000` → `['regional_manager', 'owner']`, else `['regional_manager']`, `slaHours: 24`), creates linked `approval_request` in `dbStore.approval_requests`, sets `status: 'Manager Approval'` (`currentStepIndex: 1`, `approvalStatus: 'pending'`), appends `'procurement_event'` (`action: 'requisition_created'`) to `lake_bronze`, and calls `saveDbStore(dbStore)`.
         - Response (`201 Created`): `{ success: true, requisition: {...}, approvalRequest: {...} }`.
       - **`GET /api/procurement/requisitions`:**
         - Scoping: `ADMIN_ROLES` see all; `supervisor`/`agent`/`technician` see own branch or own `requesterUserId`. Supports `?status=`, `?branch=`, `?mineOnly=true`.
         - Response (`200 OK`): `{ success: true, total: <n>, requisitions: [...] }`.
     - **B. 1-Click Purchase Order Issuance: `POST /api/procurement/requisitions/:id/issue-po`**
       - **Auth:** `requireRoles('owner', 'admin', 'regional_manager')` + `await ensureFreshCloudSync()`.
       - Request Body (optional): `{ "vendorName": "CoolTech Egypt", "expectedDeliveryDate": "2026-11-28", "poNotes": "Standard warranty 24m" }`.
       - Guardrails: `404` if not found; `409 Conflict` if `approvalStatus !== 'approved'` or PO already issued.
       - Side Effects: Generates `poNumber` (`PO-YYYYMMDD-XXXX`), sets `status: 'PO Issued'` (`currentStepIndex: 2`), attaches `po` metadata, appends `'procurement_event'` (`action: 'po_issued'`) to `lake_bronze`, calls `saveDbStore(dbStore)`.
       - Response (`200 OK`): `{ success: true, requisition: {...}, po: {...} }`.
     - **C. Serialized Goods Receipt & Warehouse Pool Registration: `POST /api/procurement/requisitions/:id/receive`**
       - **Auth:** `requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'technician')` + `await ensureFreshCloudSync()`.
       - Request Body: `{ "serialNumbers": ["CH-2026-9001", "CH-2026-9002"], "warehouseLocation": "Cairo Central WH", "condition": "Good", "arrivalNotes": "Inspected intact" }`.
       - Validation & Guardrails: `serialNumbers` must be a non-empty array of unique strings (`400`), total received count cannot exceed `requisition.quantity` (`400`), requisition must be in `'PO Issued'` or partial `'Goods Receipt'` (`409`), and any serial already present in `dbStore.chillers` returns `409 Conflict`.
       - Side Effects: For each serial, auto-registers a chiller in `dbStore.chillers` (`chiller_code`, `chillerCode`, `customer_name: 'Warehouse Pool (' + branch + ')'`, `branch`, `model: requisition.chillerModel`, `condition`, `status: 'warehouse_pool'`, `deploymentStatus: 'warehouse_pool'`, `requisitionId`, `poNumber`, `unitCost`, `latitude: null`, `longitude: null`), advances requisition to `status: 'Goods Receipt'` (`currentStepIndex: 3`), appends `'procurement_event'` (`action: 'goods_received'`) to `lake_bronze`, and calls `saveDbStore(dbStore)`.
       - Response (`200 OK`): `{ success: true, requisition: {...}, registeredChillers: [...] }`.
     - **D. Warehouse-to-Field Chiller Deployment: `POST /api/procurement/deploy`**
       - **Auth:** `requireRoles('owner', 'admin', 'regional_manager', 'supervisor')` + `await ensureFreshCloudSync()`.
       - Request Body: `{ "chillerCode": "CH-2026-9001", "customerName": "Al-Noor Hypermarket", "branch": "CE", "latitude": 30.0561, "longitude": 31.3301, "assignedAgentId": 1, "requisitionId": "pr_..." }`.
       - Validation & Guardrails: `chillerCode`, `customerName`, and numeric `latitude`/`longitude` required (`400`); chiller must exist in `dbStore.chillers` (`404`) and have `deploymentStatus === 'warehouse_pool'` (`409 Conflict` if already deployed).
       - Side Effects: Updates chiller in `dbStore.chillers` (`customer_name`, `customerName`, `branch`, `latitude`, `longitude`, `assigned_agent_id`, `status: 'active'`, `deploymentStatus: 'deployed'`, `deployedAt`, `deployedByUserId`); if all serials on linked `requisitionId` are deployed, advances requisition to `status: 'Deployed'` (`currentStepIndex: 4`); appends `'procurement_event'` (`action: 'chiller_deployed'`) to `lake_bronze`; calls `saveDbStore(dbStore)`.
       - Response (`200 OK`): `{ success: true, chiller: {...}, requisition: {...|null} }`.

  4. **Zero-Training Descriptive UX Integration (`DESIGN_NOTES.md §13`)**
     - **Backend-Driven Stepper Context:** `stepperMeta` on `/api/workflows/approvals` and `/api/procurement/requisitions` directly feeds `WorkflowProgressStepper` (`currentStepIndex`, `currentOwnerRole`, `slaRemainingMinutes`, `slaStatus`, `nextActionText`).
     - **Offline Outbox & Draft Safety:** `ProcurementWizardDialog` queues `POST /api/procurement/requisitions` into `OfflineSyncService` when offline and preserves in-progress drafts in `StorageService`.
     - **Theme & RTL Compliance:** All new Procurement & Approval views use `AppTokens` (`dark`, `light`, `outdoor`) and `Directionality.ltr` for numeric metrics/SLAs.
- **Consequences:** Delivers configurable SAP/Oracle-grade approval governance and unbroken requisition-to-deployment asset lineage inside `dbStore` + `lake_bronze`, with exact API contracts enabling immediate parallel implementation across Sprints 17–19 and seamless 1:1 migration to PostgreSQL (`ADR-002`) tables (`workflow_rules`, `approval_requests`, `delegations`, `procurement_requisitions`).

---

### ADR-014: Enterprise FMCG Commercial Data Model, Locked Pricing, Van-Stock Ledger, PJP Beat Engine & Gross-to-Net Waterfall (`v6.0` / `SPR-32`–`SPR-37`)
- **Date:** 2026-12-03
- **Author:** Tarek (Principal Solutions Architect — Enterprise FMCG Systems)
- **Status:** Accepted
- **Context:** Bassem Sales Platform (`v5.x`) has mature chiller telemetry, hierarchical RBAC, Medallion Data Lakehouse, and approval workflows, but its commercial execution layer still exhibits critical FMCG enterprise gaps: (1) `POST /api/orders` currently accepts arbitrary client-supplied `unitPrice` and `totalAmount` without SKU master or channel price-list enforcement; (2) `credit_accounts` computes `creditHold` passively without blocking new orders, lacks an immutable `invoices` AR ledger, lacks Egypt ETA E-Invoice QR metadata, and treats post-dated cheques (PDCs) as immediately settled; (3) rep KPIs (`Strike Rate %`, `Drop Size`, `LPPC`, `Eco-Calls`) and `commissions` lack structured PJP beat schedules, monthly `sales_targets`, and `no_order_logs`; (4) van-sales operations lack loadout-to-EOD stock and cash reconciliation or Good/Bad RTV credit notes; (5) Gross-to-Net margin, trade promo ROI, and chiller 60-month NBV depreciation must eliminate all fabricated/synthetic figures; and (6) offline batch sync (`POST /api/sync/batch`) only supports `form_response` and `condition`. `ADR-014` defines the canonical data contracts, state machines, and non-negotiable invariants across `SPR-32`–`SPR-37` on the modular Express + `dbStore` + `lake_bronze` stack, designed for 1:1 migration to PostgreSQL (`ADR-002`).

- **Decision:**

  #### 1. Master Data & Locked Pricing (`SPR-32` — `backend/routes/catalog.js`, mounted at `/api/catalog`)
  - **Store Collections (`ensureSyncStoreFields` in `backend/services/storage.js`):**
    - `dbStore.sku_master`:
      ```json
      {
        "id": "sku_001",
        "skuCode": "BEV-COLA-330",
        "name": "Cola Can 330ml",
        "nameAr": "كولا كان 330 مل",
        "brand": "Bassem Cola",
        "category": "CSD",
        "barcode": "6221234567890",
        "baseUom": "piece",
        "uomConversions": { "piece": 1, "pack": 6, "case": 24 },
        "unitCost": 8.50,
        "baseListPrice": 12.00,
        "vatRatePct": 14,
        "shelfLifeDays": 365,
        "isActive": true,
        "updatedAt": "2026-12-03T18:00:00.000Z"
      }
      ```
    - `dbStore.channel_price_lists`:
      ```json
      {
        "id": "pl_tt_cairo_2026",
        "name": "Traditional Trade — Cairo Q4",
        "channel": "traditional_trade",
        "branch": "Cairo",
        "currency": "EGP",
        "effectiveFrom": "2026-10-01",
        "effectiveTo": "2026-12-31",
        "priority": 10,
        "isActive": true,
        "items": [
          { "skuCode": "BEV-COLA-330", "uom": "case", "listPrice": 276.00, "minOrderQty": 1, "maxDiscountPct": 10 }
        ],
        "updatedAt": "2026-12-03T18:00:00.000Z"
      }
      ```
      - Supported `channel` values: `'traditional_trade' | 'modern_trade' | 'horeca' | 'wholesale' | 'key_account' | 'all'`.
  - **UOM Conversion Invariant (`case` / `pack` / `piece`):**
    - Every order/return/loadout line item specifies `{ skuCode, uom: 'piece' | 'pack' | 'case', qty }`.
    - `basePieces = qty * sku.uomConversions[uom]`. Unknown `skuCode`, inactive SKU, unknown `uom`, missing conversion factor (`<= 0`), or `qty <= 0` MUST return `400 Bad Request`.
    - Price resolution order: (a) active `channel_price_lists` matching `(channel, branch)` (then `(channel, 'ALL')`, then `('all', 'ALL')`) sorted by `priority` desc, matching exact `(skuCode, uom)` → `listPrice`; (b) if only another UOM is listed on the matched price list, convert via `round2((listedPrice / uomConversions[listedUom]) * uomConversions[uom])`; (c) fallback to `round2(sku.baseListPrice * uomConversions[uom])`.
  - **Server-Authoritative Pricing Invariant (Zero Client Price Tampering):**
    - On `POST /api/orders` and offline sync `order` operations, the server **MUST unconditionally ignore** any client-supplied `unitPrice`, `lineTotal`, `discountAmount`, `vatAmount`, and `totalAmount`.
    - Server computes per line: `grossLineTotal = round2(qty * resolvedUnitPrice)`, applies eligible active `dbStore.promotions` (`appliedPromoIds[]`), derives `netLineTotal = round2(grossLineTotal - promoDiscount)`, `vatAmount = round2(netLineTotal * (sku.vatRatePct / 100))`, and `lineGrandTotal = round2(netLineTotal + vatAmount)`.
    - **Controlled Price Override Exception:** A custom `unitPrice` is accepted **only** when the request supplies `priceOverrideApprovalId` referencing a record in `dbStore.approval_requests` where `requestType === 'price_override'`, `status === 'approved'`, `entityMeta.chillerCode === order.chillerCode`, `entityMeta.skuCode === line.skuCode`, `entityMeta.approvedUnitPrice === requestedUnitPrice`, `expiresAt > now`, and `consumedByOrderId == null`. Any invalid, expired, mismatched, or already-consumed token MUST return `403 Forbidden` (`errorCode: 'PRICE_OVERRIDE_INVALID'`). Upon order creation, stamp `consumedByOrderId = order.id` atomically.
  - **API Contracts (`backend/routes/catalog.js`):**
    - `GET /api/catalog/skus` (`requireAuth`; `?category=`, `?activeOnly=true`, `?search=`)
    - `POST /api/catalog/skus` & `PATCH /api/catalog/skus/:skuCode` (`requireRoles('owner', 'admin', 'regional_manager')`)
    - `GET /api/catalog/price-lists` (`requireAuth`; `?channel=`, `?branch=`, `?activeOnly=true`)
    - `POST /api/catalog/price-lists` & `PATCH /api/catalog/price-lists/:id` (`requireRoles('owner', 'admin', 'regional_manager')`)
    - `POST /api/catalog/price-quote` (`requireAuth`): deterministic dry-run pricing & promo engine returning `{ items[], grossAmount, promoDiscount, netBeforeTax, vatAmount, grandTotal, appliedPromoIds[] }`.

  #### 2. Order-to-Cash & Hard Credit Hold (`SPR-33` — `backend/routes/orders.js`, `backend/routes/finance.js`)
  - **Store Collections:**
    - `dbStore.invoices`:
      ```json
      {
        "id": "inv_1764785000_ab12",
        "invoiceNumber": "INV-20261203-0042",
        "orderId": "ord_1764785000_cd34",
        "chillerCode": "CH-001",
        "customerCode": "CUST-1001",
        "customerName": "Al-Noor Market",
        "branch": "Cairo",
        "agentId": 1,
        "currency": "EGP",
        "grossAmount": 2760.00,
        "promoDiscount": 138.00,
        "creditNoteApplied": 0,
        "netBeforeTax": 2622.00,
        "vatAmount": 367.08,
        "grandTotal": 2989.08,
        "paidAmount": 0,
        "balanceDue": 2989.08,
        "status": "issued",
        "issuedAt": "2026-12-03T18:10:00.000Z",
        "dueDate": "2027-01-02T18:10:00.000Z",
        "etaInvoiceMeta": {
          "etaUuid": "e2b9f3a0-...",
          "taxRegistrationNumber": "100-200-300",
          "sellerName": "Bassem FMCG Distribution SAE",
          "issuedAtIso": "2026-12-03T18:10:00.000Z",
          "grandTotal": 2989.08,
          "vatAmount": 367.08,
          "tlvBase64Qr": "<Base64 TLV Tag1..Tag5>",
          "status": "generated"
        }
      }
      ```
  - **Hard Credit Hold Invariant (`409 CREDIT_HOLD_BLOCKED`):**
    - Inside `POST /api/orders` (after server pricing computes `grandTotal`), resolve the outlet's `credit_accounts` record by `customerCode` or `chillerCode`.
    - Evaluate `projectedExposure = round2(account.currentBalance + order.grandTotal)`.
    - **HARD BLOCK:** Unless `paymentTerms === 'cash'` AND `account.manualCreditHold !== true`, block the order with HTTP **`409 Conflict`** and `errorCode: 'CREDIT_HOLD_BLOCKED'` whenever ANY of the following is true:
      1. `account.manualCreditHold === true` (including auto-freeze from bounced PDC),
      2. `(account.agingBuckets['90+'] || 0) > 0`,
      3. `account.creditLimit > 0 && projectedExposure > account.creditLimit`.
    - Error payload: `{ success: false, errorCode: 'CREDIT_HOLD_BLOCKED', error: '...', details: { customerCode, currentBalance, creditLimit, orderAmount, projectedExposure, overdue90Plus, manualCreditHold, creditHoldReason } }`.
    - **Workflow Bypass Token (`credit_hold_release`):** Allow a single-use bypass **only** if `req.body.creditHoldReleaseId` matches an `approved` `dbStore.approval_requests` record with `requestType === 'credit_hold_release'`, matching `customerCode`/`chillerCode`, `Number(entityMeta.approvedMaxOrderAmount) >= order.grandTotal`, `expiresAt > now`, and `consumedByOrderId == null`. Consume atomically (`consumedByOrderId = order.id`), stamp `order.creditHoldBypassApprovalId`, and emit `'order_event'` (`action: 'credit_hold_bypassed'`) to `lake_bronze`.
  - **Auto-Invoice & Egypt ETA E-Invoice QR Metadata:**
    - Every confirmed order automatically creates an immutable `dbStore.invoices` record, increments `credit_accounts.currentBalance` and `agingBuckets['0-30']` by `invoice.grandTotal` (for credit orders), and generates `etaInvoiceMeta.tlvBase64Qr` using deterministic 5-tag TLV encoding (`Tag 1`: Seller Name, `Tag 2`: Seller TRN, `Tag 3`: ISO-8601 Timestamp, `Tag 4`: Invoice Total with VAT, `Tag 5`: VAT Total) — ready for Egypt ETA e-Invoicing submission (`GET /api/finance/invoices`, `GET /api/finance/invoices/:id`).
  - **Post-Dated Cheque (PDC) State Machine (`backend/routes/finance.js`):**
    - Collections with `paymentMethod === 'cheque'` MUST record `pdcStatus: 'pending'`, `chequeNumber`, `bankName`, and `maturityDate`.
    - **Ledger Invariant:** A `'pending'` PDC MUST **NOT** decrement `credit_accounts.currentBalance` or `invoices.balanceDue`; it increments `account.pendingPdcAmount` until cleared.
    - **Transition Endpoint:** `PATCH /api/finance/collections/:id/pdc-status` (`requireRoles('owner', 'admin', 'regional_manager')`, body `{ status: 'cleared' | 'bounced', reason? }`):
      - `pending -> cleared`: Decrements `pendingPdcAmount`, decrements `credit_accounts.currentBalance` (FIFO oldest aging bucket `'90+' -> '61-90' -> '31-60' -> '0-30'`), allocates payment to oldest open `invoices` (`paidAmount`, `balanceDue`, `status: 'partially_paid' | 'paid'`), stamps `clearedAt`.
      - `pending -> bounced`: Decrements `pendingPdcAmount`, leaves `currentBalance` intact, **AUTO-FREEZES** the customer (`account.manualCreditHold = true`, `account.creditHoldReason = 'PDC_BOUNCED'`, `account.bouncedChequeCount = (account.bouncedChequeCount || 0) + 1`), stamps `bouncedAt` + `bounceReason`, appends `'finance_event'` (`action: 'pdc_bounced_auto_freeze'`) to `lake_bronze`, and surfaces a `'critical'` exception in `analyticsEngine`.
      - Transitions out of terminal states (`cleared` or `bounced`) MUST return `409 Conflict` (`errorCode: 'PDC_STATE_TERMINAL'`).

  #### 3. PJP Beat Plans & True KPI Formulas (`SPR-34` — `backend/routes/pjp.js`, `backend/services/dataLake.js`, `backend/routes/workforce.js`)
  - **Store Collections:**
    - `dbStore.pjp_beats`: `{ id, agentId, branch, dayOfWeek (1..6, Mon=1..Sat=6 or Sat=1..Thu=6 per tenant calendar), frequency ('weekly' | 'biweekly_odd' | 'biweekly_even' | 'monthly'), sequence (int >= 1), chillerCode, customerName, isActive, updatedAt }`
    - `dbStore.sales_targets`: `{ id, period ('YYYY-MM'), agentId, branch, revenueTarget, volumeTargetCases, ecoCallsTarget, strikeRateTargetPct, baseCommissionEgp, skuTargets: [{ skuCode, targetCases }], updatedAt }`
    - `dbStore.no_order_logs`: `{ id, agentId, userId, chillerCode, customerName, branch, visitDate ('YYYY-MM-DD'), reasonCode ('shop_closed' | 'owner_absent' | 'sufficient_stock' | 'price_objection' | 'competitor_promo' | 'credit_hold' | 'other'), notes, checkInLat, checkInLng, checkInDistanceM, geofenceVerified, createdAt }`
    - `dbStore.outlet_onboarding_requests`: `{ id, requesterUserId, agentId, branch, outletName, channel, phone, taxNumber, lat, lng, photoUrl, requestedCreditLimit, status ('pending' | 'approved' | 'rejected'), approvalRequestId, createdChillerCode, createdAt }`
  - **API Contracts (`backend/routes/pjp.js`, mounted at `/api/pjp`):**
    - `GET /api/pjp/beats` & `POST /api/pjp/beats` & `PUT /api/pjp/beats/:id` (`requireRoles('owner', 'admin', 'regional_manager', 'supervisor')` for mutations; `requireAuth` scoped for reads).
    - `GET /api/pjp/today` (`requireAuth`, `?date=YYYY-MM-DD`, `?agentId=`): filters active `pjp_beats` matching `dayOfWeek` and ISO week parity (`weekly`, `biweekly_odd`, `biweekly_even`, `monthly`), sorts by `sequence` asc, and enriches each stop with live `visitStatus` (`'pending' | 'ordered' | 'no_order' | 'audited'`).
    - `GET /api/pjp/targets` & `POST /api/pjp/targets` (`requireRoles('owner', 'admin', 'regional_manager', 'supervisor')` for write).
    - `POST /api/pjp/no-order` & `GET /api/pjp/no-order` (`requireAuth`; computes 100m geofence via `computeGeofence`, appends `'no_order_event'` to `lake_bronze`).
    - `POST /api/pjp/outlets/onboard` & `GET /api/pjp/outlets/onboard`: creates `outlet_onboarding_requests` + `approval_requests` (`requestType: 'outlet_onboarding'`); upon approval, auto-provisions the outlet in `dbStore.chillers`, initializes `dbStore.credit_accounts`, and optionally appends a `pjp_beats` entry.
  - **Exact Enterprise FMCG KPI Formulas (`backend/services/dataLake.js` & `backend/routes/workforce.js`):**
    - Let $P$ = scheduled `pjp_beats` calls in period; $V$ = distinct outlets visited in period (`form_responses` $\cup$ `orders` $\cup$ `no_order_logs`); $E$ = **Eco-Calls (Productive Calls)** = distinct outlets with $\ge 1$ confirmed order (`grandTotal > 0`); $O$ = total confirmed orders; $L$ = total distinct `skuCode` lines across $O$.
    - $\text{Beat Adherence \%} = P > 0 \ ? \ \text{round2}((V_{\text{planned}} / P) \times 100) \ : \ \text{null}$
    - $\text{Strike Rate \%} = V > 0 \ ? \ \text{round2}((E / V) \times 100) \ : \ 0$
    - $\text{Drop Size (Value)} = O > 0 \ ? \ \text{round2}(\sum \text{order.netBeforeTax} / O) \ : \ 0$
    - $\text{Drop Size (Cases)} = O > 0 \ ? \ \text{round2}(\sum \text{order.totalCases} / O) \ : \ 0$
    - $\text{LPPC (Lines Per Productive Call)} = O > 0 \ ? \ \text{round2}(L / O) \ : \ 0$
    - **Quota-Based Commissions (`GET /api/workforce/commissions?period=YYYY-MM`):**
      - Look up exact `dbStore.sales_targets` row for `(agentId, period)`. If absent, return `hasTarget: false, attainmentPct: null, projectedPayoutEgp: 0` (never fabricate a target).
      - $\text{attainmentPct} = \text{round2}((\text{actualNetRevenue} / \text{revenueTarget}) \times 100)$.
      - Tiered multiplier: `< 80% -> 0.0x`, `80–99.9% -> 1.0x`, `100–114.9% -> 1.25x`, `>= 115% -> 1.5x`.
      - Gate & clawback: require `geofenceCompliancePct >= 85%` (else `gatePassed: false`, `0.5x` holdback) and deduct `bouncedPdcPenalty` if agent has unresolved bounced PDCs in the period.

  #### 4. Van-Sales Stock, RTV & EOD Settlement (`SPR-35` — `backend/routes/vanSales.js`, mounted at `/api/van-sales`)
  - **Store Collections:**
    - `dbStore.van_loadouts`: `{ id, agentId, vehicleCode, branch, loadoutDate ('YYYY-MM-DD'), status ('issued' | 'active' | 'settled'), items: [{ skuCode, uom, qtyLoaded, basePiecesLoaded }], issuedByUserId, issuedAt }`
    - `dbStore.van_stock`: Per-`(agentId, skuCode)` live ledger `{ agentId, skuCode, openingPieces, loadedPieces, soldPieces, rtvGoodPieces, rtvBadPieces, closingPieces, updatedAt }` with invariant `closingPieces === openingPieces + loadedPieces - soldPieces + rtvGoodPieces` (bad/damaged returns are quarantined in `rtvBadPieces` and NEVER re-enter sellable `closingPieces`).
    - `dbStore.sales_returns`: `{ id, returnNumber ('RTV-YYYYMMDD-XXXX'), invoiceId, orderId, chillerCode, customerCode, agentId, branch, stockType ('good' | 'bad'), reasonCode ('expired' | 'damaged_transit' | 'near_expiry' | 'customer_refusal' | 'quality_defect'), items: [{ skuCode, uom, qty, basePieces, unitPrice, lineTotal }], creditNoteNumber ('CN-YYYYMMDD-XXXX'), creditNoteAmount, arDeducted: true, createdAt }`
    - `dbStore.eod_settlements`: `{ id, agentId, branch, settlementDate ('YYYY-MM-DD'), loadoutId, stockReconciliation: [{ skuCode, expectedClosingPieces, physicalCountPieces, variancePieces, varianceValueEgp }], cashExpected, cashDeposited, chequeExpected, chequeHandedOver, bankDepositRef, cashVarianceEgp, totalVarianceEgp, status ('submitted' | 'verified' | 'discrepancy_flagged'), verifiedByUserId, createdAt }`
  - **Van-Stock & RTV Invariants:**
    - **Stock Deduction Gate:** On `POST /api/orders` with `orderType === 'van_sale'`, verify `van_stock.closingPieces >= requestedBasePieces` for every line item **before** committing; if any SKU is short, reject with `409 Conflict` (`errorCode: 'INSUFFICIENT_VAN_STOCK'`, returning `{ skuCode, availablePieces, requestedPieces }`). On commit, increment `soldPieces` and recompute `closingPieces`.
    - **RTV Good vs Bad & Auto Credit Note (`POST /api/van-sales/returns`):** Validates `stockType` (`'good' | 'bad'`) and server-authoritative unit price (from original invoice or `channel_price_lists`). If `'good'`, increments `van_stock.rtvGoodPieces` & `closingPieces`; if `'bad'`, increments `van_stock.rtvBadPieces` only. Automatically issues a Credit Note (`CN-*`), reduces `credit_accounts.currentBalance` by `creditNoteAmount` (floored at `0`), and updates linked `invoice.creditNoteApplied` & `balanceDue`.
    - **EOD Settlement (`POST /api/van-sales/eod-settlement`):** Compares `van_stock.closingPieces` against `physicalCountPieces` per SKU and compares today's cash/cheque collections against `cashDeposited` + `chequeHandedOver`. Any `variancePieces !== 0` or `Math.abs(cashVarianceEgp) > 1` sets `status: 'discrepancy_flagged'`, logs `'van_sales_event'` (`action: 'eod_discrepancy'`) to `lake_bronze`, and raises a `'high'` exception in `analyticsEngine`. Supervisor/Admin verifies via `PATCH /api/van-sales/eod-settlement/:id/verify`.

  #### 5. Gross-to-Net Waterfall & Real ROI (`SPR-36` — `analyticsEngine.js`, `promotions.js`, `integrations.js`, `reports.js`)
  - **Zero Fabricated Numbers Invariant:** No endpoint in `analyticsEngine.js`, `promotions.js`, `integrations.js`, or `reports.js` may invent hardcoded cost ratios, synthetic promo lift percentages, or estimated chiller costs. Missing cost/baseline inputs MUST return `null` with an explicit `dataCompleteness: { missingUnitCostSkus, missingChillerCostCount }` diagnostic.
  - **Gross-to-Net Margin Waterfall (`GET /api/analytics/gross-to-net`):**
    1. `Gross Sales` = $\sum \text{order.grossAmount}$ (server-locked list price)
    2. `(-) On-Invoice Trade Promos` = $\sum \text{order.promoDiscount}$ (strictly traced to `order.appliedPromoIds[]`)
    3. `(-) RTV / Credit Notes` = $\sum \text{sales\_returns.creditNoteAmount}$
    4. `(=) Net Revenue (Ex-VAT)` = $\text{Gross Sales} - \text{Trade Promos} - \text{Credit Notes}$
    5. `(-) COGS` = $\sum (\text{line.basePieces} \times \text{sku\_master.unitCost})$
    6. `(=) Gross Margin` = $\text{Net Revenue} - \text{COGS}$ and `grossMarginPct = netRevenue > 0 ? round2((grossMargin / netRevenue) * 100) : null`.
  - **Real Promotion ROI (`backend/routes/promotions.js`):**
    - Attribute orders strictly where `order.appliedPromoIds.includes(promo.id)`.
    - Compute `actualSpend = sum(line.promoDiscount for promo.id)`, `attributedNetRevenue`, `attributedCogs`, `attributedGrossMargin = attributedNetRevenue - attributedCogs`, `roiPct = actualSpend > 0 ? round2(((attributedGrossMargin - actualSpend) / actualSpend) * 100) : null`, and `budgetUtilizationPct = promo.budget > 0 ? round2((actualSpend / promo.budget) * 100) : null`.
  - **Real Chiller 60-Month NBV Depreciation & Placement Contract Enforcement (`analyticsEngine.js`, `reports.js`, `integrations.js`):**
    - Use actual `chiller.unitCost` (from procurement/asset master; `null` if unset).
    - Straight-line 60-month depreciation: `monthlyDepreciation = round2(unitCost / 60)`, `monthsInService = max(0, fullMonthsBetween(deployedAt, now))`, `accumulatedDepreciation = round2(min(unitCost, monthlyDepreciation * monthsInService))`, `netBookValue = round2(max(0, unitCost - accumulatedDepreciation))`.
    - **Minimum-Volume Placement Contracts:** Support `placementContract: { minMonthlyCases, minMonthlyRevenueEgp, startDate, termMonths }` on each chiller. Flag `contractBreach: true` when trailing 30-day actuals fall below contract minimums, emitting `'chiller_underutilization'` recovery candidates in `analyticsEngine.js` & `reports.js`, and exporting GL-ready AR/COGS/Depreciation journals via `integrations.js`.

  #### 6. Offline Sales Sync (`SPR-37` — `backend/routes/sync.js`, `backend/services/syncOperations.js`)
  - **Extended `POST /api/sync/batch` Operation Types:**
    - Expand `operations[].type` from `['form_response', 'condition']` to:
      - `'form_response'` (existing)
      - `'condition'` (existing)
      - `'order'` → delegates to shared `processOrderCreation(dbStore, req.user, payload)` (enforcing locked server pricing, `409 CREDIT_HOLD_BLOCKED`, `credit_hold_release` / `price_override` tokens, `409 INSUFFICIENT_VAN_STOCK`, auto-invoice + ETA QR).
      - `'return'` → delegates to shared `processSalesReturn(dbStore, req.user, payload)` (Good/Bad van-stock routing + Credit Note AR deduction).
      - `'collection'` → delegates to shared `processPaymentCollection(dbStore, req.user, payload)` (cash/transfer immediate AR deduction; cheque starts as `pdcStatus: 'pending'`).
      - `'no_order'` → delegates to shared `processNoOrderLog(dbStore, req.user, payload)` (mandatory `reasonCode` + 100m geofence check).
  - **Idempotency & Partial-Success Contract:**
    - Every operation MUST include a client UUID `idempotencyKey` (stored per `userId` in `dbStore.idempotency_keys` with 24h TTL). Duplicate keys return `{ status: 'duplicate', statusCode: 200, resourceId }` without re-mutating stock or AR.
    - Item-level isolation: a `409 CREDIT_HOLD_BLOCKED` or `409 INSUFFICIENT_VAN_STOCK` on one operation returns `{ index, type, idempotencyKey, status: 'conflict', statusCode: 409, errorCode, details }` while allowing valid `collection` / `no_order` operations in the same batch to commit.
  - **Delta Pull Extension (`GET /api/sync/pull?since=<iso>`):**
    - Add delta-synced commercial slices (`skus`, `priceLists`, `pjpBeats`, `vanStock`, `creditLimits`, all role/territory-scoped) so field reps operate with accurate offline catalog pricing, daily beat sequence, live van inventory, and outlet credit visibility.

- **Consequences:** Transforms Bassem Sales Platform into a true end-to-end Enterprise FMCG Commercial Execution & Van-Sales ERP/SFA platform with zero client-side price manipulation, enforced credit governance, Egypt ETA E-Invoice readiness, auditable van-stock & cash settlement, honest Gross-to-Net margin/ROI analytics, and full offline field order-to-cash resilience—while preserving 100% compatibility with existing `v5.x` tests and `ADR-002` PostgreSQL migration.

---

## 3. Target Enterprise Architecture

```mermaid
flowchart TB
    subgraph FieldClients["Field & Admin Clients (Flutter Web PWA / Mobile)"]
        UI["Flutter UI (Map, Audit Forms, KPIs)"]
        Outbox["Offline Outbox + Local SQLite/IndexedDB"]
        SW["Service Worker + Web Push"]
    end

    subgraph Edge["Vercel Edge / CDN"]
        Static["Immutable Static Assets (public/)"]
        API_GW["API Gateway (/api/*)"]
    end

    subgraph Backend["Modular Node.js / Express Services"]
        AuthMod["Auth & Tenant Context Middleware"]
        SyncMod["Delta Sync & Outbox Processor"]
        IngestMod["Excel/CSV Ingestion Worker"]
        GeoMod["Geospatial & Territory Service"]
    end

    subgraph Data["Managed Data & Cache Plane"]
        PG["PostgreSQL + PostGIS (RLS Multi-Tenant)"]
        Redis["Upstash Redis (Rate Limit, Cache, Idempotency)"]
        Blob["Object Storage (Audit Photos, Excel Archives)"]
    end

    UI --> Outbox
    Outbox <-->|Delta Pull / Idempotent Push| API_GW
    UI -->|Static Assets| Static
    API_GW --> AuthMod
    AuthMod --> Redis
    AuthMod --> SyncMod
    AuthMod --> IngestMod
    AuthMod --> GeoMod
    SyncMod --> PG
    IngestMod --> PG
    GeoMod --> PG
    IngestMod --> Blob
    SyncMod --> Blob
```

---

## 4. Phased Migration Roadmap

| Phase | Target | Key Deliverables | Success Metric |
| :--- | :--- | :--- | :--- |
| **Phase 1: Stabilize & Decouple** | `v2.6.0` | Modularize `api/index.js` behind repository interfaces; enforce `JWT_SECRET` & CORS allowlist; add GitHub Actions Flutter Web build + immutable asset caching; add Vitest API test suite. | Zero-downtime refactor; CI builds `public/` automatically; `100%` endpoint parity. |
| **Phase 2: Postgres + PostGIS** | `v2.7.0` | Provision Neon/Supabase Postgres + PostGIS; run one-time migration script from `chillers_db.json`; move audit photos to Vercel Blob/S3; remove `syncWithCloudStorage()` & `dbStore`. | Cold-start latency `< 100ms` (down from `~894ms`); zero concurrent write data loss. |
| **Phase 3: Offline-First & Redis** | `v2.8.0` | Add Upstash Redis rate-limiting & idempotency; implement `/api/sync/pull` cursor sync + client outbox queue; enable SSE/WebPush for assignment alerts. | Full offline audit capability; `90%` smaller sync payloads. |
| **Phase 4: Enterprise Multi-Tenant** | `v3.0.0` | Enable `tenant_id` + Postgres RLS across all tables; tenant onboarding & RBAC; dedicated background worker for 100k+ row Excel imports. | Support `100+` enterprise tenants & `10k+` concurrent field reps. |
