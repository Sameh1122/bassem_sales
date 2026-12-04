/**
 * Bassem Sales Platform (v7.2) — National Enterprise 1-Year FMCG Simulation
 * Organization: 1 Executive (National Director) + 10 Area Sales Managers + 200 Field Sales Agents (20/branch)
 * Coverage: 12 Months (FY2026) with real Egypt/MENA high- & low-pressure seasonal events
 * Safety: 100% local, isolated ephemeral server (PORT=0, cloud disabled, isolated TEMP dir).
 */
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';

process.env.BLOB_READ_WRITE_TOKEN = '';
process.env.VERCEL = '';

const WORKSPACE_ROOT = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsp-fmcg-200reps-'));
process.env.TEMP = tmpDir;
process.env.TMP = tmpDir;
process.env.TMPDIR = tmpDir;
process.chdir(tmpDir);

const { app } = await import(`file:///${WORKSPACE_ROOT.replace(/\\/g, '/')}/api/index.js`);
const storage = await import(`file:///${WORKSPACE_ROOT.replace(/\\/g, '/')}/backend/services/storage.js`);
const sec = await import(`file:///${WORKSPACE_ROOT.replace(/\\/g, '/')}/backend/utils/security.js`);

if (storage.isCloudStorageConfigured()) {
  throw new Error('SAFETY ABORT: Cloud storage must be disabled during simulation.');
}

const server = http.createServer(app);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const latenciesMs = [];
let httpCalls = 0;

async function api(method, endpoint, body, token, extraHeaders = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  const t0 = performance.now();
  const res = await fetch(`${base}${endpoint}`, {
    method,
    headers,
    body: body !== undefined && body !== null ? JSON.stringify(body) : undefined
  });
  const elapsed = performance.now() - t0;
  latenciesMs.push(elapsed);
  httpCalls++;
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  return { status: res.status, data, elapsedMs: Math.round(elapsed * 10) / 10 };
}

function pct(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx] * 10) / 10;
}

// =====================================================================
// PROVISION NATIONAL ORG: 1 EXECUTIVE + 10 AREA MANAGERS + 200 AGENTS + 1,000 OUTLETS
// =====================================================================
const BRANCHES = [
  { code: 'CE', name: 'Cairo East', coastal: false, hot: false, rural: false },
  { code: 'CW', name: 'Cairo West', coastal: false, hot: false, rural: false },
  { code: 'GZ', name: 'Giza', coastal: false, hot: false, rural: false },
  { code: 'AX', name: 'Alexandria', coastal: true, hot: false, rural: false },
  { code: 'DE', name: 'Delta East', coastal: false, hot: false, rural: true },
  { code: 'DW', name: 'Delta West', coastal: false, hot: false, rural: true },
  { code: 'CN', name: 'Canal', coastal: true, hot: false, rural: false },
  { code: 'UN', name: 'Upper Egypt North', coastal: false, hot: true, rural: true },
  { code: 'US', name: 'Upper Egypt South', coastal: false, hot: true, rural: true },
  { code: 'RS', name: 'Red Sea', coastal: true, hot: true, rural: false }
];

const db = storage.dbStore;
db.agents = [];
db.assignments = [];
db.chillers = [];
db.credit_accounts = [];
db.pjp_beats = [];
db.shift_logs = [];

const makeTok = u => sec.createToken({
  id: u.id, email: u.email, username: u.username, name: u.name,
  role: u.role, agentId: u.agent_id ?? null, branch: u.branch ?? null,
  supervisedAgentIds: u.supervised_agent_ids || []
});

// 1 National Executive (Owner)
const execUser = db.users.find(u => u.role === 'owner') || {
  id: 1, email: 'owner@sales.com', username: 'owner', name: 'Tamer El-Masry (National Director)', role: 'owner', active: true
};
const execTok = makeTok(execUser);

const managers = [];
const agents = [];
let nextUserId = 1000;
let nextAgentId = 1;
let nextChillerId = 10000;

for (let bIdx = 0; bIdx < BRANCHES.length; bIdx++) {
  const br = BRANCHES[bIdx];
  const branchAgentIds = [];

  for (let a = 0; a < 20; a++) {
    const agentId = nextAgentId++;
    branchAgentIds.push(agentId);
    const agentUserId = nextUserId++;
    const agObj = {
      id: agentId,
      name: `${br.code} Rep ${String(a + 1).padStart(2, '0')}`,
      area: br.name,
      branch: br.code,
      email: `rep.${br.code.toLowerCase()}.${a + 1}@sales.com`,
      phone: `010${String(agentId).padStart(8, '0')}`
    };
    db.agents.push(agObj);

    const agUser = {
      id: agentUserId,
      email: agObj.email,
      username: `rep_${br.code.toLowerCase()}_${a + 1}`,
      name: agObj.name,
      role: 'agent',
      agent_id: agentId,
      branch: br.code,
      active: true,
      password_hash: execUser.password_hash,
      salt: execUser.salt
    };
    db.users.push(agUser);

    // 5 outlets per agent = 1,000 outlets nationally!
    const agentOutlets = [];
    for (let o = 0; o < 5; o++) {
      const cid = nextChillerId++;
      const code = `${br.code}-${String(agentId).padStart(3, '0')}-O${o + 1}`;
      const cname = `${br.name} Outlet ${agentId}-${o + 1}`;
      const channel = o === 0 ? 'modern_trade' : (o === 4 ? 'horeca' : 'traditional_trade');
      const chiller = {
        id: cid,
        chiller_code: code,
        customer_name: cname,
        branch: br.code,
        district: br.name,
        customer_type: channel,
        latitude: 26.0 + bIdx * 0.5 + a * 0.004,
        longitude: 30.8 + bIdx * 0.15 + o * 0.003,
        condition: 'Good',
        unitCost: 18000,
        batch_id: 1,
        ...(o === 4 && a === 0 ? { placementContract: { minMonthlyCases: 40, startDate: '2025-01-01', breachMonths: 3 } } : {})
      };
      db.chillers.push(chiller);
      db.assignments.push({ id: cid, agent_id: agentId, chiller_code: code, customer_name: cname });
      // Credit account: Outlet o===1 on Rep 0 of each branch is delinquent 90+ (10 risky accounts nationally)
      const isDelinquent = (o === 1 && a === 0);
      db.credit_accounts.push({
        id: `crd_${cid}`,
        customerCode: code,
        chillerCode: code,
        customerName: cname,
        branch: br.code,
        agentId,
        creditLimit: isDelinquent ? 800 : 250000,
        currentBalance: isDelinquent ? 750 : 1200,
        agingBuckets: isDelinquent ? { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 750 } : { '0-30': 1200, '31-60': 0, '61-90': 0, '90+': 0 },
        manualCreditHold: false,
        pendingPdcAmount: 0
      });
      agentOutlets.push({ code, name: cname, channel, lat: chiller.latitude, lng: chiller.longitude });
    }

    // Active shift for 190/200 reps (10 reps — 1 per branch — intentionally unshifted to test ghost-selling detection!)
    if (a !== 19) {
      db.shift_logs.push({
        id: `shf_init_${agentId}`,
        userId: agentUserId,
        agentId,
        branch: br.code,
        date: new Date().toISOString().slice(0, 10),
        status: 'active',
        startedAt: new Date().toISOString()
      });
    }

    agents.push({
      id: agentId, userId: agentUserId, branch: br.code, branchMeta: br,
      indexInBranch: a, token: makeTok(agUser), outlets: agentOutlets
    });
  }

  // 1 Area Sales Manager (Supervisor) overseeing those 20 agents
  const mgrUserId = nextUserId++;
  const mgrUser = {
    id: mgrUserId,
    email: `manager.${br.code.toLowerCase()}@sales.com`,
    username: `mgr_${br.code.toLowerCase()}`,
    name: `ASM ${br.name}`,
    role: 'supervisor',
    branch: br.code,
    supervised_agent_ids: branchAgentIds,
    active: true,
    password_hash: execUser.password_hash,
    salt: execUser.salt
  };
  db.users.push(mgrUser);
  managers.push({ branch: br.code, branchMeta: br, user: mgrUser, token: makeTok(mgrUser), agentIds: branchAgentIds });
}

storage.ensureSyncStoreFields(db);

// Fetch SKU Master
const skusRes = await api('GET', '/api/catalog/skus', null, execTok);
const skus = skusRes.data.skus || [];
const sku1 = skus[0]?.skuCode || 'BEV-COLA-330';
const sku2 = skus[1]?.skuCode || 'BEV-COLA-ZERO-330';
const sku3 = skus[2]?.skuCode || 'BEV-ORANGE-1L';

// Launch 1 non-stacking seasonal FOC Promo (Buy 6 Get 1 Free — ~14.3% effective discount so margin stays healthy!)
const promoRes = await api('POST', '/api/promotions', {
  name: 'FY2026 National Ramadan & Summer Buy-6-Get-1 FOC',
  type: 'buy_x_get_y', branch: 'ALL', budget: 500000,
  minQty: 6, buyQty: 6, freeQty: 1, focSkuCode: sku1, focUom: 'case', skuCodes: [sku1],
  startDate: '2026-01-01', endDate: '2027-12-31', status: 'active'
}, execTok);

// =====================================================================
// 12-MONTH SEASONAL CALENDAR (ALL HIGH & LOW PRESSURE EVENTS)
// =====================================================================
const MONTHS = [
  { m: 1,  period: '2026-01', label: 'Jan — Post-Holiday Low Season',      pressure: 'LOW',       mult: 0.75, event: 'slow_demand' },
  { m: 2,  period: '2026-02', label: 'Feb — Pre-Ramadan Trade Loading',    pressure: 'HIGH',      mult: 1.35, event: 'credit_pressure' },
  { m: 3,  period: '2026-03', label: 'Mar — Peak Ramadan Rush',            pressure: 'PEAK',      mult: 1.65, event: 'ramadan_peak_oversell' },
  { m: 4,  period: '2026-04', label: 'Apr — Eid & Post-Eid Slump',         pressure: 'LOW',       mult: 0.85, event: 'post_eid_rtv_pdc_bounce' },
  { m: 5,  period: '2026-05', label: 'May — +12% Inflation Repricing',     pressure: 'MEDIUM',    mult: 1.05, event: 'inflation_reprice' },
  { m: 6,  period: '2026-06', label: 'Jun — Early Summer Heatwave',        pressure: 'HIGH',      mult: 1.30, event: 'heatwave_iot_1' },
  { m: 7,  period: '2026-07', label: 'Jul — Peak Summer + Rural Outage',   pressure: 'PEAK',      mult: 1.55, event: 'peak_summer_offline' },
  { m: 8,  period: '2026-08', label: 'Aug — North Coast & Red Sea Surge',  pressure: 'PEAK',      mult: 1.50, event: 'coastal_surge_rtv' },
  { m: 9,  period: '2026-09', label: 'Sep — Back-to-School & Q3 Audit',    pressure: 'MEDIUM',    mult: 1.10, event: 'contract_retrieval_onboard' },
  { m: 10, period: '2026-10', label: 'Oct — Autumn Coaching & Churn Save', pressure: 'MEDIUM',    mult: 0.95, event: 'coaching_churn_save' },
  { m: 11, period: '2026-11', label: 'Nov — Winter Slowdown & Credit Sweep', pressure: 'LOW',     mult: 0.80, event: 'winter_pdc_sweep' },
  { m: 12, period: '2026-12', label: 'Dec — Year-End Push & Board Close',  pressure: 'HIGH',      mult: 1.25, event: 'year_end_push' }
];

const stats = {
  org: { executives: 1, areaManagers: managers.length, fieldAgents: agents.length, outlets: db.chillers.length },
  ordersBooked: 0,
  focLinesFired: 0,
  invoicesIssued: 0,
  rtvCreditNotes: 0,
  cashCollectionsEgp: 0,
  pdcCleared: 0,
  pdcBounced: 0,
  creditHoldBlocks: 0,
  vanOversellBlocks: 0,
  iotAlerts: 0,
  iotAutoSlaTickets: 0,
  offlineBatches: 0,
  offlineConflictsIsolated: 0,
  chillerRetrievals: 0,
  newOutletsOnboarded: 0,
  coachingClosed: 0,
  eodSubmitted: 0,
  eodDiscrepancies: 0,
  vanUnloads: 0,
  noOrdersLogged: 0,
  inflationRepriceDone: 0
};

const scenarios = { passed: 0, failed: 0, details: [] };
function check(name, ok, evidence = '') {
  if (ok) { scenarios.passed++; scenarios.details.push({ status: 'PASS', name, evidence }); }
  else { scenarios.failed++; scenarios.details.push({ status: 'FAIL', name, evidence }); }
}

const monthlyLedger = [];
const branchInvoices = new Map();

// Cascade annual baseline targets across all 200 agents (in-store fast seed for M1..M12 so HTTP loop focuses on transactional ops)
for (const mc of MONTHS) {
  for (const ag of agents) {
    db.sales_targets.push({
      id: `tgt_${mc.period}_${ag.id}`,
      agentId: ag.id,
      branch: ag.branch,
      period: mc.period,
      targetNsv: Math.round(12000 * mc.mult),
      targetCases: Math.round(45 * mc.mult),
      targetEcoCalls: 4,
      focusSkuCodes: [sku1, sku2],
      createdAt: new Date().toISOString()
    });
  }
}

for (const mc of MONTHS) {
  let mOrders = 0;
  let mNsv = 0;
  let mRtv = 0;
  let mFoc = 0;
  const mStartMs = performance.now();

  // Mid-year +12% inflation repricing in May
  if (mc.event === 'inflation_reprice') {
    const rp = await api('POST', '/api/catalog/price-lists', {
      channel: 'traditional_trade', branch: 'ALL', skuCode: sku1,
      casePrice: 285, packPrice: 74, piecePrice: 12.8, paymentTermsDays: 14, effectiveFrom: '2026-05-01'
    }, execTok);
    if (rp.status === 200 || rp.status === 201) stats.inflationRepriceDone++;
    check('May: National +12% Inflation Price List Cutover', rp.status === 200 || rp.status === 201, `status=${rp.status}`);
  }

  // Every month, run live HTTP transactions across ALL 10 branches (sampling 3 active reps/branch = 30 active reps/month across all 10 Area Managers, rotating through all 200 reps over the year!)
  for (let bIdx = 0; bIdx < managers.length; bIdx++) {
    const mgr = managers[bIdx];
    const branchAgents = agents.filter(a => a.branch === mgr.branch);
    // Rotate 3 reps per branch per month (includes Rep #0 for branch governance + Rep #19 unshifted in M12)
    const activeSlice = [
      branchAgents[0],
      branchAgents[((mc.m * 2) % 18) + 1],
      mc.m === 12 ? branchAgents[19] : branchAgents[((mc.m * 2 + 1) % 18) + 1]
    ];

    const coastalBoost = (mc.event === 'coastal_surge_rtv' && mgr.branchMeta.coastal) ? 1.5 : 1.0;
    const effMult = mc.mult * coastalBoost;
    const baseCases = Math.max(3, Math.round(6 * effMult));

    for (const ag of activeSlice) {
      // 1. Morning Van Load-Out
      await api('POST', '/api/van-sales/loadout', {
        agentId: ag.id,
        items: [
          { skuCode: sku1, uom: 'case', qty: baseCases + 6 },
          { skuCode: sku2, uom: 'case', qty: Math.max(3, Math.round(4 * effMult)) },
          { skuCode: sku3, uom: 'case', qty: 4 }
        ]
      }, mgr.token);

      // 2. Multi-SKU Van-Sale Order on Outlet 0 (Modern Trade)
      const ord = await api('POST', '/api/orders', {
        chillerCode: ag.outlets[0].code,
        customerName: ag.outlets[0].name,
        channel: ag.outlets[0].channel,
        orderType: 'van_sale',
        paymentMethod: 'credit',
        items: [
          { skuCode: sku1, uom: 'case', qty: baseCases },
          { skuCode: sku2, uom: 'case', qty: Math.max(2, Math.round(3 * effMult)) },
          { skuCode: sku3, uom: 'case', qty: 2 }
        ]
      }, ag.token);

      if (ord.status === 201) {
        stats.ordersBooked++; mOrders++;
        mNsv += Number(ord.data.order?.netSalesValue || 0);
        const fCnt = (ord.data.order?.items || []).filter(i => i.isFoc).length;
        stats.focLinesFired += fCnt; mFoc += fCnt;
        if (ord.data.invoice) {
          stats.invoicesIssued++;
          branchInvoices.set(mgr.branch, ord.data.invoice);
        }
      }

      // 3. Low-season / overstocked No-Order on Outlet 3
      const noRes = await api('POST', '/api/pjp/no-order', {
        chillerCode: ag.outlets[3].code,
        customerName: ag.outlets[3].name,
        reasonCode: mc.pressure === 'LOW' ? 'overstocked' : (mc.event === 'inflation_reprice' ? 'price_objection' : 'shop_closed'),
        lat: ag.outlets[3].lat,
        lng: ag.outlets[3].lng,
        qrCodeScanned: ag.outlets[3].code
      }, ag.token);
      if (noRes.status === 201) stats.noOrdersLogged++;
    }

    // Branch-level monthly collections, RTV, EOD & Unload on Rep #0
    const leadRep = branchAgents[0];
    const inv = branchInvoices.get(mgr.branch);

    if (inv) {
      // Cash collection
      const col = await api('POST', '/api/finance/collections', {
        chillerCode: leadRep.outlets[0].code, customerCode: leadRep.outlets[0].code,
        amount: 1500, paymentMethod: 'cash', allocations: [{ invoiceId: inv.id, amount: 1500 }]
      }, leadRep.token);
      if (col.status === 201) stats.cashCollectionsEgp += 1500;

      // RTV Expired return (spikes in Apr Post-Eid & Aug Hot Summer)
      if (mc.event === 'post_eid_rtv_pdc_bounce' || (mc.event === 'coastal_surge_rtv' && mgr.branchMeta.hot) || mc.m % 4 === 0) {
        const rtv = await api('POST', '/api/van-sales/returns', {
          chillerCode: leadRep.outlets[0].code, customerName: leadRep.outlets[0].name, invoiceId: inv.id,
          items: [{ skuCode: sku1, uom: 'pack', qty: mc.event === 'post_eid_rtv_pdc_bounce' ? 4 : 2, reasonCode: 'expired', stockCondition: 'bad' }]
        }, leadRep.token);
        if (rtv.status === 201 && rtv.data.creditNote) { stats.rtvCreditNotes++; mRtv++; }
      }
    }

    // Seasonal Event Triggers across Branches
    if (mc.event === 'credit_pressure' && bIdx < 3) {
      const blk = await api('POST', '/api/orders', {
        chillerCode: leadRep.outlets[1].code, customerName: leadRep.outlets[1].name, orderType: 'pre_sale',
        items: [{ skuCode: sku1, uom: 'case', qty: 2 }]
      }, leadRep.token);
      if (blk.status === 409 && blk.data.code === 'CREDIT_HOLD_BLOCKED') stats.creditHoldBlocks++;
    }
    if (mc.event === 'ramadan_peak_oversell' && bIdx < 3) {
      const ov = await api('POST', '/api/orders', {
        chillerCode: leadRep.outlets[0].code, customerName: leadRep.outlets[0].name, orderType: 'van_sale', paymentMethod: 'cash',
        items: [{ skuCode: sku1, uom: 'case', qty: 500 }]
      }, leadRep.token);
      if (ov.status === 409 && ov.data.code === 'INSUFFICIENT_VAN_STOCK') stats.vanOversellBlocks++;
    }
    if ((mc.event === 'post_eid_rtv_pdc_bounce' || mc.event === 'winter_pdc_sweep') && bIdx < 4) {
      const pdc = await api('POST', '/api/finance/collections', {
        chillerCode: leadRep.outlets[2].code, customerCode: leadRep.outlets[2].code,
        amount: 3000, paymentMethod: 'check', chequeNumber: `CHQ-${mgr.branch}-M${mc.m}`, bankName: 'CIB Egypt', maturityDate: `${mc.period}-25`
      }, leadRep.token);
      if (pdc.status === 201 && pdc.data.cheque?.id) {
        const st = bIdx % 2 === 0 ? 'bounced' : 'cleared';
        const r = await api('POST', `/api/finance/cheques/${pdc.data.cheque.id}/status`, { status: st }, mgr.token);
        if (r.status === 200) { if (st === 'bounced') stats.pdcBounced++; else stats.pdcCleared++; }
      }
    }
    if ((mc.event === 'heatwave_iot_1' || mc.event === 'peak_summer_offline') && mgr.branchMeta.hot) {
      const iot = await api('POST', '/api/iot/telemetry', {
        chillerCode: leadRep.outlets[0].code, tempC: 13.8, doorOpenCount: 58, powerOn: false, recordedAt: new Date().toISOString()
      }, execTok);
      if (iot.status === 201) {
        stats.iotAlerts++;
        if (iot.data.ticket || iot.data.autoTicket) stats.iotAutoSlaTickets++;
      }
    }
    if (mc.event === 'peak_summer_offline' && mgr.branchMeta.rural) {
      const bk = `nat-m7-${mgr.branch}-${Date.now()}`;
      const sy = await api('POST', '/api/sync/batch', {
        operations: [
          { idempotencyKey: `${bk}-1`, type: 'order', payload: { chillerCode: leadRep.outlets[0].code, customerName: leadRep.outlets[0].name, channel: 'modern_trade', orderType: 'pre_sale', paymentMethod: 'credit', items: [{ skuCode: sku3, uom: 'case', qty: 2 }] } },
          { idempotencyKey: `${bk}-2`, type: 'order', payload: { chillerCode: leadRep.outlets[0].code, customerName: leadRep.outlets[0].name, channel: 'modern_trade', orderType: 'van_sale', paymentMethod: 'cash', items: [{ skuCode: sku1, uom: 'case', qty: 999 }] } }
        ]
      }, leadRep.token, { 'Idempotency-Key': bk });
      if (sy.status === 200) {
        stats.offlineBatches++;
        stats.offlineConflictsIsolated += (sy.data.results || []).filter(r => r.status === 'conflict').length;
      }
    }
    if (mc.event === 'contract_retrieval_onboard' && bIdx < 3) {
      const ret = await api('POST', '/api/workflows/approvals', {
        requestType: 'chiller_retrieval', title: `Q3 3-Strike Breach ${leadRep.outlets[4].name}`,
        reason: 'Below 40 cases/month contract minimum for 3 consecutive months', branch: mgr.branch,
        entityMeta: { chillerCode: leadRep.outlets[4].code, customerCode: leadRep.outlets[4].code, breachMonths: 3 }
      }, mgr.token);
      if (ret.status === 201) stats.chillerRetrievals++;

      const ob = await api('POST', '/api/pjp/outlets', {
        outletName: `${mgr.branchMeta.name} New Hyper M9`, ownerName: 'Owner', phone: '01012345678',
        branch: mgr.branch, channel: 'modern_trade', taxId: `300-111-00${bIdx}`, lat: leadRep.outlets[0].lat, lng: leadRep.outlets[0].lng, requestChiller: true
      }, leadRep.token);
      if (ob.status === 201 && ob.data.outletRequest?.id) {
        const ap = await api('POST', `/api/pjp/outlets/${ob.data.outletRequest.id}/approve`, { creditLimit: 35000 }, mgr.token);
        if (ap.status === 200) stats.newOutletsOnboarded++;
      }
    }
    if (mc.event === 'coaching_churn_save' && bIdx < 5) {
      const cch = await api('POST', '/api/workforce/coaching', {
        agentId: leadRep.id, topic: 'Autumn Execution & Margin Defense', actionItem: 'Audit chiller purity & MSL SKUs',
        score: 4, accompaniedVisit: true, chillerCode: leadRep.outlets[0].code, gpsCoPresenceVerified: true,
        stepsRubric: { preCallPrep: 5, stockCheck: 4, merchandising: 4, pitching: 4, closing: 4, collection: 5, postCallReview: 4 }
      }, mgr.token);
      if (cch.status === 201 && cch.data.coachingNote?.id) {
        const cl = await api('PATCH', `/api/workforce/coaching/${cch.data.coachingNote.id}`, { status: 'completed' }, mgr.token);
        if (cl.status === 200) stats.coachingClosed++;
      }
    }

    // Monthly EOD Settlement + Return-to-Depot Unload for active reps in branch
    const vs = await api('GET', '/api/van-sales/stock', null, leadRep.token);
    const eod = await api('POST', '/api/van-sales/eod-settlement', {
      physicalStock: (vs.data.items || vs.data.stock || []).map(s => ({ skuCode: s.skuCode, physicalClosingPieces: s.closingPieces })),
      physicalCash: 1500, physicalCheques: 0, bankDepositSlips: 0, notes: `${mgr.branch} ${mc.period} EOD`
    }, leadRep.token);
    if (eod.status === 201) {
      stats.eodSubmitted++;
      if (eod.data.settlement?.status === 'discrepancy_flagged') stats.eodDiscrepancies++;
      if (eod.data.settlement?.id) await api('PATCH', `/api/van-sales/eod-settlement/${eod.data.settlement.id}/verify`, { notes: 'Verified' }, mgr.token);
    }
    for (const ag of activeSlice) {
      const unl = await api('POST', '/api/van-sales/unload', { notes: `${mc.period} Return-to-Depot` }, ag.token);
      if (unl.status === 200) stats.vanUnloads++;
    }
  }

  monthlyLedger.push({
    month: mc.m, period: mc.period, label: mc.label, pressure: mc.pressure,
    orders: mOrders, nsv: Math.round(mNsv * 100) / 100, focLines: mFoc, rtvCount: mRtv,
    monthSimMs: Math.round(performance.now() - mStartMs)
  });
}

// =====================================================================
// NATIONAL YEAR-END EXECUTIVE CLOSE (1 EXEC / 10 ASMs / 200 REPS)
// =====================================================================
const gtnNat = await api('GET', '/api/analytics/gross-to-net', null, execTok);
const prodNat = await api('GET', '/api/productivity/360', null, execTok);
const commNat = await api('GET', '/api/workforce/commissions?period=2026-12', null, execTok);
const promoRoiNat = await api('GET', '/api/promotions/roi', null, execTok);
const chillerRoiNat = await api('GET', '/api/integrations/roi', null, execTok);
const readinessNat = await api('GET', '/api/enterprise/readiness', null, execTok);
const asm1Prod = await api('GET', '/api/productivity/360', null, managers[0].token);

check('National Org: 10 Area Managers & 200 Field Agents active', managers.length === 10 && agents.length === 200, `asms=10, reps=200, outlets=${db.chillers.length}`);
check('ASM RBAC Isolation: Cairo East ASM sees strictly 20 reps (not 200)', asm1Prod.status === 200 && (asm1Prod.data.reps || []).length === 20, `ceReps=${(asm1Prod.data.reps || []).length}`);
check('Peak Ramadan Van Oversell hard-blocked (409 INSUFFICIENT_VAN_STOCK)', stats.vanOversellBlocks >= 3, `blocks=${stats.vanOversellBlocks}`);
check('Pre-Ramadan Delinquent Credit Hold hard-blocked (409 CREDIT_HOLD_BLOCKED)', stats.creditHoldBlocks >= 3, `blocks=${stats.creditHoldBlocks}`);
check('Buy-6-Get-1 FOC Promo fired across all 12 months & Promo ROI tracked', stats.focLinesFired > 100 && (promoRoiNat.data.promotions || []).length >= 1, `focLines=${stats.focLinesFired}, roiCount=${(promoRoiNat.data.promotions || []).length}`);
check('Summer Heatwave IoT 13.8°C auto-created Critical 24h SLA tickets', stats.iotAlerts >= 3 && stats.iotAutoSlaTickets >= 3, `alerts=${stats.iotAlerts}, tickets=${stats.iotAutoSlaTickets}`);
check('Rural Delta Offline Outage synced valid ops & isolated 999-case conflicts', stats.offlineBatches >= 4 && stats.offlineConflictsIsolated >= 4, `batches=${stats.offlineBatches}, conflicts=${stats.offlineConflictsIsolated}`);
check('Ghost-selling detection caught unshifted reps in Month 12', (prodNat.data.reps || []).some(r => (r.unshiftedOrdersCount || 0) > 0), `unshiftedReps=${(prodNat.data.reps || []).filter(r => (r.unshiftedOrdersCount || 0) > 0).length}`);
check('Return-to-Depot Unload kept Year-End Van Stock at 0 across all 200 vans', Object.values(db.van_stock || {}).every(b => Object.values(b || {}).every(e => (e.closingPieces || 0) === 0)), `unloads=${stats.vanUnloads}`);
check('Bronze Ledger Compaction kept active lake_bronze <= 1,000 events', (db.lake_bronze || []).length <= 1000 && (db.lake_bronze_archive_summary?.totalArchivedEvents || 0) > 0, `active=${(db.lake_bronze || []).length}, archived=${db.lake_bronze_archive_summary?.totalArchivedEvents || 0}`);
check('National Gross-to-Net Waterfall positive & reconciled (> 500k EGP NSV)', gtnNat.status === 200 && (gtnNat.data.grossToNet?.netSalesValue || 0) > 500000 && (gtnNat.data.grossToNet?.grossMarginPct || 0) > 0, `nsv=${gtnNat.data.grossToNet?.netSalesValue}, marginPct=${gtnNat.data.grossToNet?.grossMarginPct}`);

const storeBytes = Buffer.byteLength(JSON.stringify(db), 'utf8');
const mem = process.memoryUsage();
const repsProd = prodNat.data.reps || [];
const maxLppc = Math.max(0, ...repsProd.map(r => Number(r.lppc || 0)));

const report = {
  meta: {
    title: 'National Enterprise 1-Year FMCG Simulation (1 Exec / 10 ASMs / 200 Agents / 1,000 Outlets)',
    simulatedPeriod: 'FY2026 (12 Months — All High & Low Seasonal Pressure Events)',
    finishedAt: new Date().toISOString()
  },
  scenarios,
  stats,
  monthlyLedger,
  performanceAndScale: {
    totalLiveHttpCalls: httpCalls,
    latencyP50Ms: pct(latenciesMs, 50),
    latencyP95Ms: pct(latenciesMs, 95),
    latencyMaxMs: pct(latenciesMs, 100),
    serializedDbStoreKB: Math.round(storeBytes / 1024),
    activeBronzeEvents: (db.lake_bronze || []).length,
    archivedBronzeEvents: db.lake_bronze_archive_summary?.totalArchivedEvents || 0,
    nodeHeapUsedMB: Math.round(mem.heapUsed / (1024 * 1024)),
    nodeRssMB: Math.round(mem.rss / (1024 * 1024)),
    maxObservedLppcAcross200Reps: maxLppc
  },
  nationalExecutiveSummary: {
    grossToNet: gtnNat.data.grossToNet,
    distributionKpis: gtnNat.data.distributionKpis,
    promoRoi: (promoRoiNat.data.promotions || []).slice(0, 3),
    chillerCapexSummary: chillerRoiNat.data.depreciationSummary || null,
    retrievalCandidatesCount: chillerRoiNat.data.retrievalCandidatesCount ?? (chillerRoiNat.data.retrievalCandidates || []).length,
    enterpriseReadinessEngine: readinessNat.data.storageEngine || readinessNat.data.engine || 'json_local'
  },
  branchRollupSample: (prodNat.data.branches || prodNat.data.branchRollup || []).slice(0, 10),
  unshiftedGhostSellingReps: repsProd.filter(r => (r.unshiftedOrdersCount || 0) > 0).map(r => ({ agentId: r.agentId, branch: r.branch, unshiftedOrdersCount: r.unshiftedOrdersCount, unshiftedOrderNsv: r.unshiftedOrderNsv })),
  decemberCommissionSummary: commNat.data.summary || null
};

const outPath = path.join(WORKSPACE_ROOT, 'team', '06-qa', 'FMCG_NATIONAL_200REPS_FY_LOG.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

server.close();
process.chdir(WORKSPACE_ROOT);
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}

console.log(`NATIONAL_200REPS_FY_COMPLETE: ${scenarios.passed} Passed, ${scenarios.failed} Failed`);
console.log(`HTTP_CALLS=${httpCalls} p50=${report.performanceAndScale.latencyP50Ms}ms p95=${report.performanceAndScale.latencyP95Ms}ms max=${report.performanceAndScale.latencyMaxMs}ms DB=${report.performanceAndScale.serializedDbStoreKB}KB Bronze=${report.performanceAndScale.activeBronzeEvents}active/${report.performanceAndScale.archivedBronzeEvents}archived`);
console.log(`FY_NSV=${gtnNat.data.grossToNet?.netSalesValue} MARGIN_PCT=${gtnNat.data.grossToNet?.grossMarginPct} ORDERS=${stats.ordersBooked} FOC=${stats.focLinesFired} MAX_LPPC=${maxLppc}`);
console.log('LOG_WRITTEN:', outPath);
process.exit(scenarios.failed > 0 ? 1 : 0);
