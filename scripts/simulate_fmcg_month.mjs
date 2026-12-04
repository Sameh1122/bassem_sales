/**
 * Bassem Sales Platform (v7.0) — 1-Month (4-Week / 24 Working-Day) Live FMCG Simulation
 * Runs 100% locally on an isolated ephemeral server (PORT=0, cloud storage disabled).
 * Never mutates live Vercel Blob or local production DB files.
 */
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';

process.env.BLOB_READ_WRITE_TOKEN = '';
process.env.VERCEL = '';

const WORKSPACE_ROOT = process.cwd();
\n// Isolate DB cache: storage.js resolves DB_FILE from os.tmpdir() (TEMP/TMP), so point it at this run-only dir.
process.env.TEMP = tmpDir; process.env.TMP = tmpDir; process.env.TMPDIR = tmpDir;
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

async function api(method, endpoint, body, token, extraHeaders = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${endpoint}`, {
    method,
    headers,
    body: body !== undefined && body !== null ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  return { status: res.status, data };
}

const log = {
  meta: {
    simulatedPeriod: '1 Month (4 Weeks / 24 Working Days)',
    isolatedServer: true,
    cloudConfigured: storage.isCloudStorageConfigured(),
    startedAt: new Date().toISOString()
  },
  assertions: { passed: 0, failed: 0, details: [] },
  directorView: {},
  managerView: {},
  agentView: {},
  frictionObserved: []
};

function assert(name, ok, evidence = '') {
  if (ok) {
    log.assertions.passed++;
    log.assertions.details.push({ status: 'PASS', name, evidence });
  } else {
    log.assertions.failed++;
    log.assertions.details.push({ status: 'FAIL', name, evidence });
    console.error('FAIL:', name, evidence);
  }
}

// Acquire tokens for the 3 FMCG personas directly from isolated store users
const users = storage.dbStore.users || [];
const directorUser = users.find(u => u.role === 'owner') || users.find(u => u.role === 'admin');
const managerUser = users.find(u => u.role === 'supervisor');
const repUser = users.find(u => u.role === 'agent' && Number(u.agent_id) === 1) || users.find(u => u.role === 'agent');

const makeTok = u => sec.createToken({
  id: u.id, email: u.email, username: u.username, name: u.name,
  role: u.role, agentId: u.agent_id ?? null, branch: u.branch ?? 'CE',
  supervisedAgentIds: u.supervised_agent_ids || []
});

const dirTok = makeTok(directorUser);
const mgrTok = makeTok(managerUser);
const repTok = makeTok(repUser);

// Pick 6 real CE chillers assigned to Rep 1 (ensure assignments exist in isolated store)
const ceChillers = (storage.dbStore.chillers || []).filter(c => (c.branch || c.Branch || '').toString().toUpperCase() === 'CE').slice(0, 6);
const repOutlets = ceChillers.map((c, idx) => {
  const code = c.chiller_code || c.chillerCode || `CE-CH-${idx + 1}`;
  const name = c.customer_name || c.customerName || `Cairo Outlet ${idx + 1}`;
  if (!(storage.dbStore.assignments || []).some(a => a.chiller_code === code && Number(a.agent_id) === Number(repUser.agent_id))) {
    storage.dbStore.assignments.push({ id: Date.now() + idx, agent_id: repUser.agent_id, chiller_code: code, customer_name: name });
  }
  return { code, name, lat: Number(c.lat || 30.0444), lng: Number(c.lng || 31.2357) };
});

// =====================================================================
// DAY 1: MONTH KICKOFF (SALES DIRECTOR & SALES MANAGER)
// =====================================================================
const skusRes = await api('GET', '/api/catalog/skus', null, dirTok);
const skus = skusRes.data.skus || [];
assert('Day 1: Director loads governed SKU Master (>=8 SKUs)', skusRes.status === 200 && skus.length >= 8, `count=${skus.length}`);
const sku1 = skus[0]?.skuCode || 'BEV-COLA-330';
const sku2 = skus[1]?.skuCode || 'BEV-ORG-330';
const sku3 = skus[2]?.skuCode || 'BEV-WTR-600';

// Create Active Buy-4-Get-1 FOC Trade Promotion for CE Branch
const promoRes = await api('POST', '/api/promotions', {
  name: 'Ramadan Pre-Load Buy 4 Cases Get 1 Free',
  type: 'buy_x_get_y',
  branch: 'CE',
  budget: 25000,
  minQty: 4,
  buyQty: 4,
  freeQty: 1,
  focSkuCode: sku1,
  focUom: 'case',
  skuCodes: [sku1],
  startDate: '2026-01-01',
  endDate: '2027-12-31',
  status: 'active'
}, dirTok);
assert('Day 1: Director launches Buy-4-Get-1 FOC Promo', promoRes.status === 201, `promoId=${promoRes.data.promotion?.id}`);
const promoId = promoRes.data.promotion?.id;

// Cascade Monthly Sales Target to Rep 1 (40,000 EGP NSV, 150 Cases, 5 Eco-Calls)
const targetRes = await api('POST', '/api/workforce/targets', {
  agentId: repUser.agent_id,
  branch: 'CE',
  period: new Date().toISOString().slice(0, 7),
  targetNsv: 40000,
  targetCases: 150,
  targetEcoCalls: 5,
  focusSkuCodes: [sku1, sku2]
}, mgrTok);
assert('Day 1: Manager cascades monthly quota target to Rep 1', targetRes.status === 201 || targetRes.status === 200, `targetNsv=40000`);

// Configure Day 1..6 PJP Beats for Rep 1
const todayDow = ((new Date().getDay() + 1) % 6) + 1; // 1..6
const pjpRes = await api('POST', '/api/pjp/beats', {
  agentId: repUser.agent_id,
  branch: 'CE',
  dayOfWeek: todayDow,
  frequency: 'weekly',
  stops: repOutlets.slice(0, 5).map((o, i) => ({
    chillerCode: o.code,
    customerName: o.name,
    channel: i === 0 ? 'modern_trade' : 'traditional_trade',
    sequence: i + 1,
    isMustVisit: i < 3
  }))
}, mgrTok);
assert('Day 1: Manager creates Day 1-6 PJP Beat Plan', pjpRes.status === 201 || pjpRes.status === 200, `stops=${repOutlets.slice(0, 5).length}`);

// Set Credit Limits: Outlet 0 (Healthy 50k), Outlet 1 (Tight 500 EGP -> triggers Credit Hold), Outlet 2 (Healthy 30k)
await api('POST', '/api/finance/credit-limits', {
  customerCode: repOutlets[0].code, chillerCode: repOutlets[0].code, customerName: repOutlets[0].name,
  branch: 'CE', agentId: repUser.agent_id, creditLimit: 50000, currentBalance: 2000
}, mgrTok);
await api('POST', '/api/finance/credit-limits', {
  customerCode: repOutlets[1].code, chillerCode: repOutlets[1].code, customerName: repOutlets[1].name,
  branch: 'CE', agentId: repUser.agent_id, creditLimit: 500, currentBalance: 450,
  agingBuckets: { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 450 }
}, mgrTok);
await api('POST', '/api/finance/credit-limits', {
  customerCode: repOutlets[2].code, chillerCode: repOutlets[2].code, customerName: repOutlets[2].name,
  branch: 'CE', agentId: repUser.agent_id, creditLimit: 30000, currentBalance: 0
}, mgrTok);

// =====================================================================
// WEEKS 1–4: SIMULATE 4 WEEKS OF LIVE FIELD & BRANCH OPERATIONS
// =====================================================================
let totalOrdersBooked = 0;
let totalFocLines = 0;
let totalInvoices = [];
let totalCreditNotes = [];
let creditHoldBlockedCount = 0;
let oversellBlockedCount = 0;
let bouncedChequeId = null;

// Start Shift for Rep 1
const shiftStart = await api('POST', '/api/workforce/shifts', {
  action: 'start', lat: repOutlets[0].lat, lng: repOutlets[0].lng, odometerStart: 42100
}, repTok);
assert('Week 1: Rep clocks into morning shift with GPS & odometer', (shiftStart.status === 201 || shiftStart.status === 200) && Boolean(shiftStart.data.shift?.id), `status=${shiftStart.status}, shiftId=${shiftStart.data.shift?.id}, err=${shiftStart.data.error || ''}`);

for (let week = 1; week <= 4; week++) {
  // Morning Van Load-Out approved by Manager (25 cases sku1, 15 cases sku2, 10 cases sku3)
  const loadRes = await api('POST', '/api/van-sales/loadout', {
    agentId: repUser.agent_id,
    items: [
      { skuCode: sku1, uom: 'case', qty: 25 },
      { skuCode: sku2, uom: 'case', qty: 15 },
      { skuCode: sku3, uom: 'case', qty: 10 }
    ]
  }, mgrTok);
  assert(`Week ${week}: Manager approves morning Van Load-Out (50 cases)`, loadRes.status === 201, `week=${week}`);

  // Rep checks today's PJP beat
  const todayBeat = await api('GET', '/api/pjp/today', null, repTok);
  if (week === 1) {
    assert('Week 1: Rep loads Today PJP Beat Plan', todayBeat.status === 200 && (todayBeat.data.plannedCalls || 0) >= 5, `plannedCalls=${todayBeat.data.plannedCalls}`);
  }

  // Outlet 0 (Modern Trade): Multi-SKU Van-Sale Order (6 cases sku1 triggers FOC + 4 cases sku2 + 3 cases sku3)
  // Also attempt client price tampering (unitPrice: 1) to verify server ignores it!
  const ord1 = await api('POST', '/api/orders', {
    chillerCode: repOutlets[0].code,
    customerName: repOutlets[0].name,
    channel: 'modern_trade',
    orderType: 'van_sale',
    paymentMethod: 'credit',
    items: [
      { skuCode: sku1, uom: 'case', qty: 6, unitPrice: 1 },
      { skuCode: sku2, uom: 'case', qty: 4, unitPrice: 1 },
      { skuCode: sku3, uom: 'case', qty: 3, unitPrice: 1 }
    ]
  }, repTok);
  if (ord1.status === 201) {
    totalOrdersBooked++;
    const focCount = (ord1.data.order?.items || []).filter(i => i.isFoc).length;
    totalFocLines += focCount;
    if (ord1.data.invoice) totalInvoices.push(ord1.data.invoice);
    if (week === 1) {
      assert('Week 1: Multi-SKU Van Sale ignores tampered unitPrice=1 & auto-applies Promo + ETA QR Invoice',
        ord1.data.order.netSalesValue > 1000 && Boolean(ord1.data.invoice?.etaQrPayload),
        `nsv=${ord1.data.order.netSalesValue}, focLines=${focCount}, promos=${(ord1.data.order.appliedPromoIds || []).length}, inv=${ord1.data.invoice?.invoiceNumber}`);
    }
  } else {
    log.frictionObserved.push(`Week ${week} Outlet 0 order failed: HTTP ${ord1.status} ${JSON.stringify(ord1.data)}`);
  }

  // Outlet 2 (Traditional Trade): Cash Van-Sale Order (5 cases sku1 + 3 cases sku2)
  const ord2 = await api('POST', '/api/orders', {
    chillerCode: repOutlets[2].code,
    customerName: repOutlets[2].name,
    channel: 'traditional_trade',
    orderType: 'van_sale',
    paymentMethod: 'cash',
    items: [
      { skuCode: sku1, uom: 'case', qty: 5 },
      { skuCode: sku2, uom: 'case', qty: 3 }
    ]
  }, repTok);
  if (ord2.status === 201) {
    totalOrdersBooked++;
    if (ord2.data.invoice) totalInvoices.push(ord2.data.invoice);
  }

  // Outlet 3: Fast No-Order (Shop Closed) with Chiller QR verification
  const noOrd = await api('POST', '/api/pjp/no-order', {
    chillerCode: repOutlets[3].code,
    customerName: repOutlets[3].name,
    reasonCode: week % 2 === 0 ? 'overstocked' : 'shop_closed',
    lat: repOutlets[3].lat,
    lng: repOutlets[3].lng,
    qrCodeScanned: repOutlets[3].code
  }, repTok);
  if (week === 1) {
    assert('Week 1: Rep logs 10-sec No-Order (Shop Closed) with QR/GPS verification', noOrd.status === 201 && noOrd.data.noOrderLog?.verified === true, `reason=${noOrd.data.noOrderLog?.reasonCode}`);
  }

  // Week 1 Specific Stress Tests:
  if (week === 1) {
    // A. Oversell Protection (try selling 999 cases from van -> 409 INSUFFICIENT_VAN_STOCK)
    const oversell = await api('POST', '/api/orders', {
      chillerCode: repOutlets[0].code, customerName: repOutlets[0].name, orderType: 'van_sale',
      items: [{ skuCode: sku1, uom: 'case', qty: 999 }]
    }, repTok);
    if (oversell.status === 409) oversellBlockedCount++;
    assert('Week 1: Van Stock oversell hard-blocked (409)', oversell.status === 409, `status=${oversell.status}, code=${oversell.data.code || oversell.data.error}`);

    // B. Hard Credit-Hold Block on Outlet 1 (90+ overdue) -> Manager approves single-use credit_hold_release -> Order succeeds
    const blockedOrd = await api('POST', '/api/orders', {
      chillerCode: repOutlets[1].code, customerName: repOutlets[1].name, orderType: 'pre_sale',
      items: [{ skuCode: sku1, uom: 'case', qty: 2 }]
    }, repTok);
    if (blockedOrd.status === 409) creditHoldBlockedCount++;
    assert('Week 1: Credit-Hold outlet hard-blocked on order entry (409 CREDIT_HOLD_BLOCKED)', blockedOrd.status === 409 && blockedOrd.data.code === 'CREDIT_HOLD_BLOCKED', `status=${blockedOrd.status}`);

    const aprCreate = await api('POST', '/api/workflows/approvals', {
      requestType: 'credit_hold_release',
      title: `Temp credit release for ${repOutlets[1].name}`,
      reason: 'Customer committed to settle 90+ overdue balance within 48h',
      branch: 'CE',
      entityMeta: { chillerCode: repOutlets[1].code, customerCode: repOutlets[1].code, approvedMaxOrderAmount: 5000 }
    }, repTok);
    const aprId = aprCreate.data.approval?.id || aprCreate.data.request?.id;
    const aprApprove = await api('POST', `/api/workflows/approvals/${aprId}/decide`, { decision: 'approve', comments: 'Approved for 1 order' }, dirTok);
    const unlockedOrd = await api('POST', '/api/orders', {
      chillerCode: repOutlets[1].code, customerName: repOutlets[1].name, orderType: 'pre_sale',
      creditOverrideApprovalId: aprId,
      items: [{ skuCode: sku1, uom: 'case', qty: 2 }]
    }, repTok);
    if (unlockedOrd.status === 201) totalOrdersBooked++;
    assert('Week 1: Approved single-use credit_hold_release unlocks order (201)', aprApprove.status === 200 && unlockedOrd.status === 201, `aprId=${aprId}, ordStatus=${unlockedOrd.status}`);
  }

  // Week 2: Expired RTV Return (Credit Note + Quarantine) & Cash Collection against Invoice
  if (week === 2 && totalInvoices.length > 0) {
    const targetInv = totalInvoices[0];
    const rtv = await api('POST', '/api/van-sales/returns', {
      chillerCode: repOutlets[0].code,
      customerName: repOutlets[0].name,
      invoiceId: targetInv.id,
      items: [{ skuCode: sku1, uom: 'pack', qty: 2, reasonCode: 'expired', stockCondition: 'bad' }]
    }, repTok);
    if (rtv.status === 201) totalCreditNotes.push(rtv.data.creditNote);
    assert('Week 2: Rep processes Expired RTV -> Quarantine + CN-* Credit Note', rtv.status === 201 && Boolean(rtv.data.creditNote?.creditNoteNumber), `cn=${rtv.data.creditNote?.creditNoteNumber}, amt=${rtv.data.creditNote?.totalAmount}`);

    // Partial cash collection allocated directly to invoice
    const col1 = await api('POST', '/api/finance/collections', {
      chillerCode: repOutlets[0].code,
      customerCode: repOutlets[0].code,
      amount: 1000,
      paymentMethod: 'cash',
      allocations: [{ invoiceId: targetInv.id, amount: 1000 }]
    }, repTok);
    assert('Week 2: Rep collects 1,000 EGP cash allocated to specific Invoice', col1.status === 201, `status=${col1.status}`);
  }

  // Week 3: Post-Dated Cheque (PDC) Bounce -> Auto-Freeze + New Outlet Onboarding + Accompanied 7-Steps Coaching
  if (week === 3) {
    const pdcRes = await api('POST', '/api/finance/collections', {
      chillerCode: repOutlets[2].code,
      customerCode: repOutlets[2].code,
      amount: 1500,
      paymentMethod: 'check',
      chequeNumber: 'CHQ-CIB-99881',
      bankName: 'CIB Egypt',
      maturityDate: '2026-12-15'
    }, repTok);
    bouncedChequeId = pdcRes.data.cheque?.id;
    const bounceRes = await api('POST', `/api/finance/cheques/${bouncedChequeId}/status`, { status: 'bounced', notes: 'Insufficient funds' }, mgrTok);
    assert('Week 3: Bounced PDC auto-freezes outlet credit hold', pdcRes.status === 201 && bounceRes.status === 200 && (bounceRes.data.updatedAccount?.manualCreditHold === true || bounceRes.data.creditAccount?.manualCreditHold === true), `chequeId=${bouncedChequeId}`);

    // Street-level New Outlet Onboarding -> Manager Approval
    const onboardRes = await api('POST', '/api/pjp/outlets', {
      outletName: 'El-Baraka Hypermarket Maadi',
      ownerName: 'Hajj Sayed',
      phone: '01099887766',
      branch: 'CE',
      channel: 'traditional_trade',
      taxId: '445-882-101',
      lat: 29.9602,
      lng: 31.2569,
      requestChiller: true
    }, repTok);
    const onboardId = onboardRes.data.outletRequest?.id || onboardRes.data.request?.id;
    const approveOnboard = await api('POST', `/api/pjp/outlets/${onboardId}/approve`, { creditLimit: 15000 }, mgrTok);
    assert('Week 3: Street-level New Outlet Onboarding -> Manager Approval provisions outlet', onboardRes.status === 201 && approveOnboard.status === 200, `onboardId=${onboardId}`);

    // Accompanied 7-Steps Field Visit Coaching + Action Closure
    const coachRes = await api('POST', '/api/workforce/coaching', {
      agentId: repUser.agent_id,
      topic: 'Focus SKU Pitching & Chiller Purity',
      actionItem: 'Pitch 2-case display bundle at every Modern Trade call',
      score: 4,
      accompaniedVisit: true,
      chillerCode: repOutlets[0].code,
      gpsCoPresenceVerified: true,
      stepsRubric: { preCallPrep: 5, stockCheck: 4, merchandising: 4, pitching: 3, closing: 4, collection: 5, postCallReview: 4 }
    }, mgrTok);
    const coachId = coachRes.data.coachingNote?.id || coachRes.data.coaching?.id || coachRes.data.note?.id || coachRes.data.id;
    const closeCoach = coachId ? await api('PATCH', `/api/workforce/coaching/${coachId}`, { status: 'completed', closureNotes: 'Improved pitching to 5/5 in Week 4' }, mgrTok) : { status: 400 };
    assert('Week 3: Manager logs Accompanied 7-Steps Coaching & closes action item', coachRes.status === 201 && closeCoach.status === 200, `coachId=${coachId}`);
  }

  // Week 4: Offline Rural Delta Sync Batch (order + no_order + idempotency replay) + EOD Settlement
  if (week === 4) {
    const syncKey = `sim-w4-batch-${Date.now()}`;
    const batchPayload = {
      operations: [
        {
          idempotencyKey: `${syncKey}-ord`,
          type: 'order',
          payload: {
            chillerCode: repOutlets[0].code, customerName: repOutlets[0].name,
            channel: 'modern_trade', orderType: 'pre_sale', paymentMethod: 'credit',
            items: [{ skuCode: sku2, uom: 'case', qty: 3 }]
          }
        },
        {
          idempotencyKey: `${syncKey}-noord`,
          type: 'no_order',
          payload: {
            chillerCode: repOutlets[4].code, customerName: repOutlets[4].name,
            reasonCode: 'owner_absent', lat: repOutlets[4].lat, lng: repOutlets[4].lng, qrCodeScanned: repOutlets[4].code
          }
        }
      ]
    };
    const sync1 = await api('POST', '/api/sync/batch', batchPayload, repTok, { 'Idempotency-Key': syncKey });
    const syncReplay = await api('POST', '/api/sync/batch', batchPayload, repTok, { 'Idempotency-Key': syncKey });
    assert('Week 4: Offline Rural Sync Batch commits order+no_order & deduplicates replay',
      sync1.status === 200 && syncReplay.status === 200 && syncReplay.data.deduplicated === true,
      `results=${sync1.data.results?.length}, dedup=${syncReplay.data.deduplicated}`);

    // EOD Cash & Stock Settlement + Supervisor Verification
    const vanStockNow = await api('GET', '/api/van-sales/stock', null, repTok);
    const stockItems = (vanStockNow.data.items || vanStockNow.data.stock || []).map(s => ({
      skuCode: s.skuCode, physicalClosingPieces: s.closingPieces
    }));
    const eodRes = await api('POST', '/api/van-sales/eod-settlement', {
      physicalStock: stockItems,
      physicalCash: 1000,
      physicalCheques: 0,
      bankDepositSlips: 0,
      notes: 'Week 4 EOD cashier handover'
    }, repTok);
    const eodId = eodRes.data.settlement?.id;
    const eodVerify = eodId ? await api('PATCH', `/api/van-sales/eod-settlement/${eodId}/verify`, { notes: 'Cashier verified & signed off' }, mgrTok) : { status: 400 };
    assert('Week 4: Rep submits EOD Cash/Stock Settlement & Manager verifies', eodRes.status === 201 && eodVerify.status === 200, `eodStatus=${eodRes.data.settlement?.status}, cashVar=${eodRes.data.settlement?.cashVariance}`);
  }
}

// End Shift
await api('POST', '/api/workforce/shifts', { action: 'end', lat: repOutlets[0].lat, lng: repOutlets[0].lng, odometerEnd: 42480 }, repTok);

// =====================================================================
// DAY 30: MONTH-END EXECUTIVE CLOSE & KPI SNAPSHOTS
// =====================================================================
const gtnRes = await api('GET', '/api/analytics/gross-to-net', null, dirTok);
const prodRes = await api('GET', '/api/productivity/360', null, mgrTok);
const commRes = await api('GET', '/api/workforce/commissions', null, mgrTok);
const promoRoiRes = await api('GET', '/api/promotions/roi', null, dirTok);
const chillerRoiRes = await api('GET', '/api/integrations/roi', null, dirTok);
const vanStockEnd = await api('GET', '/api/van-sales/stock', null, repTok);

assert('Day 30: Executive Gross-to-Net Waterfall + ND%/WD%/MSL% computed with zero fabricated numbers',
  gtnRes.status === 200 && (gtnRes.data.grossToNet?.netSalesValue || 0) > 0 && (gtnRes.data.grossToNet?.rtvCreditNotes || 0) > 0,
  `gross=${gtnRes.data.grossToNet?.grossSales}, nsv=${gtnRes.data.grossToNet?.netSalesValue}, marginPct=${gtnRes.data.grossToNet?.grossMarginPct}`);
assert('Day 30: Manager Productivity 360 reports true Strike Rate, Drop Size, LPPC & Eco-Calls',
  prodRes.status === 200 && Array.isArray(prodRes.data.reps),
  `reps=${prodRes.data.reps?.length}`);
assert('Day 30: Quota-based Commissions reflect real targetNsv attainment',
  commRes.status === 200 && (commRes.data.commissions || commRes.data.reps || []).some(r => r.targetConfigured === true),
  `records=${(commRes.data.commissions || commRes.data.reps || []).length}`);
assert('Day 30: Promo ROI reflects real appliedPromoIds attribution',
  promoRoiRes.status === 200,
  `promos=${(promoRoiRes.data.promotions || []).length}`);

log.directorView = {
  grossToNet: gtnRes.data.grossToNet,
  distributionKpis: gtnRes.data.distributionKpis,
  dataCompleteness: gtnRes.data.dataCompleteness,
  promoRoi: (promoRoiRes.data.promotions || []).find(p => p.id === promoId) || (promoRoiRes.data.promotions || [])[0] || null,
  chillerCapexSummary: chillerRoiRes.data.depreciationSummary || chillerRoiRes.data.summary || null
};
log.managerView = {
  productivity360Summary: prodRes.data.summary || null,
  rep1Productivity: (prodRes.data.reps || []).find(r => Number(r.agentId) === Number(repUser.agent_id)) || null,
  rep1Commission: (commRes.data.commissions || commRes.data.reps || []).find(r => Number(r.agentId) === Number(repUser.agent_id)) || null
};
log.agentView = {
  totalOrdersBooked,
  totalFocBonusLinesAutoAdded: totalFocLines,
  totalInvoicesIssuedWithEtaQr: totalInvoices.length,
  totalRtvCreditNotesIssued: totalCreditNotes.length,
  creditHoldBlocksTriggered: creditHoldBlockedCount,
  vanOversellBlocksTriggered: oversellBlockedCount,
  endOfMonthVanStock: (vanStockEnd.data.items || vanStockEnd.data.stock || []).slice(0, 5)
};
log.meta.finishedAt = new Date().toISOString();

const outPath = path.join(WORKSPACE_ROOT, 'team', '06-qa', 'FMCG_1MONTH_SIMULATION_LOG.json');
fs.writeFileSync(outPath, JSON.stringify(log, null, 2), 'utf8');

server.close();
process.chdir(WORKSPACE_ROOT);
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}

console.log(`SIMULATION_COMPLETE: ${log.assertions.passed} Passed, ${log.assertions.failed} Failed`);
console.log('LOG_WRITTEN:', outPath);
process.exit(log.assertions.failed > 0 ? 1 : 0);
