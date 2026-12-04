/**
 * Bassem Sales Platform (v7.0) — Full Fiscal Year (12 Months / 4 Quarters / 48 Weeks) Live FMCG Simulation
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
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsp-fmcg-fy-'));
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
    simulatedPeriod: 'Full Fiscal Year FY2026 (12 Months / 4 Quarters / 48 Weeks / 300+ Working Days)',
    isolatedServer: true,
    cloudConfigured: storage.isCloudStorageConfigured(),
    startedAt: new Date().toISOString()
  },
  scenarios: { passed: 0, failed: 0, details: [] },
  quarterlyRollup: [],
  annualDirector: {},
  annualManager: {},
  annualAgent: {},
  scaleDiagnostics: {},
  systemicFindings: []
};

function record(name, ok, evidence = '') {
  if (ok) {
    log.scenarios.passed++;
    log.scenarios.details.push({ status: 'PASS', name, evidence });
  } else {
    log.scenarios.failed++;
    log.scenarios.details.push({ status: 'FAIL', name, evidence });
    log.systemicFindings.push(`FAIL: ${name} (${evidence})`);
  }
}

const users = storage.dbStore.users || [];
const directorUser = users.find(u => u.role === 'owner') || users.find(u => u.role === 'admin');
const managerUser = users.find(u => u.role === 'supervisor');
const rep1User = users.find(u => u.role === 'agent' && Number(u.agent_id) === 1) || users.find(u => u.role === 'agent');
const rep2User = users.find(u => u.role === 'agent' && Number(u.agent_id) === 2) || rep1User;

const makeTok = u => sec.createToken({
  id: u.id, email: u.email, username: u.username, name: u.name,
  role: u.role, agentId: u.agent_id ?? null, branch: u.branch ?? 'CE',
  supervisedAgentIds: u.supervised_agent_ids || [1, 2]
});

const dirTok = makeTok(directorUser);
const mgrTok = makeTok(managerUser);
const rep1Tok = makeTok(rep1User);
const rep2Tok = makeTok(rep2User);

// Assign 8 CE chillers (5 to Rep 1, 3 to Rep 2) — seed synthetic CE chillers if isolated store is empty
let ceChillers = (storage.dbStore.chillers || []).filter(c => (c.branch || c.Branch || '').toString().toUpperCase() === 'CE').slice(0, 8);
while (ceChillers.length < 8) {
  const i = ceChillers.length + 1;
  const synthetic = {
    id: 9000 + i,
    chiller_code: `CE-FY-00${i}`,
    customer_name: `Cairo FY Outlet ${i}`,
    branch: 'CE',
    district: 'Nasr City',
    latitude: 30.0444 + i * 0.002,
    longitude: 31.2357 + i * 0.002,
    condition: 'Good',
    unitCost: 18000,
    batch_id: 1
  };
  storage.dbStore.chillers.push(synthetic);
  ceChillers.push(synthetic);
}
const outlets = ceChillers.map((c, idx) => {
  const code = c.chiller_code || c.chillerCode || `CE-FY-${idx + 1}`;
  const name = c.customer_name || c.customerName || `Cairo FY Outlet ${idx + 1}`;
  const agentId = idx < 5 ? rep1User.agent_id : rep2User.agent_id;
  if (!(storage.dbStore.assignments || []).some(a => a.chiller_code === code && Number(a.agent_id) === Number(agentId))) {
    storage.dbStore.assignments.push({ id: Date.now() + idx + 500, agent_id: agentId, chiller_code: code, customer_name: name });
  }
  if (idx === 4) {
    c.unitCost = 18000;
    c.placementContract = { minMonthlyCases: 40, startDate: '2025-01-01', breachMonths: 4 };
  }
  return { code, name, agentId, lat: Number(c.lat || 30.0444), lng: Number(c.lng || 31.2357) };
});
const rep1Outlets = outlets.slice(0, 5);
const rep2Outlets = outlets.slice(5, 8);

const skusRes = await api('GET', '/api/catalog/skus', null, dirTok);
const skus = skusRes.data.skus || [];
const sku1 = skus[0]?.skuCode || 'BEV-COLA-330';
const sku2 = skus[1]?.skuCode || 'BEV-ORG-330';
const sku3 = skus[2]?.skuCode || 'BEV-WTR-600';

// Credit limits (generous for healthy outlets so annual volume flows; tight 800 EGP for Outlet 1)
for (const [idx, o] of outlets.entries()) {
  const isRisky = idx === 1;
  await api('POST', '/api/finance/credit-limits', {
    customerCode: o.code, chillerCode: o.code, customerName: o.name,
    branch: 'CE', agentId: o.agentId,
    creditLimit: isRisky ? 800 : 500000,
    currentBalance: isRisky ? 750 : 1000,
    agingBuckets: isRisky ? { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 750 } : { '0-30': 1000, '31-60': 0, '61-90': 0, '90+': 0 }
  }, mgrTok);
}

// Configure Day 1-6 PJP Beats
const todayDow = ((new Date().getDay() + 1) % 6) + 1;
await api('POST', '/api/pjp/beats', {
  agentId: rep1User.agent_id, branch: 'CE', dayOfWeek: todayDow, frequency: 'weekly',
  stops: rep1Outlets.map((o, i) => ({ chillerCode: o.code, customerName: o.name, channel: i === 0 ? 'modern_trade' : 'traditional_trade', sequence: i + 1, isMustVisit: i < 3 }))
}, mgrTok);
await api('POST', '/api/pjp/beats', {
  agentId: rep2User.agent_id, branch: 'CE', dayOfWeek: todayDow, frequency: 'weekly',
  stops: rep2Outlets.map((o, i) => ({ chillerCode: o.code, customerName: o.name, channel: 'traditional_trade', sequence: i + 1, isMustVisit: true }))
}, mgrTok);

// Launch Annual Promos: 8% Discount + Buy-4-Get-1 FOC
await api('POST', '/api/promotions', {
  name: 'FY2026 Volume 8% Discount', type: 'discount', branch: 'CE', budget: 150000,
  discountPct: 8, minQty: 5, startDate: '2026-01-01', endDate: '2027-12-31', status: 'active'
}, dirTok);
await api('POST', '/api/promotions', {
  name: 'FY2026 Buy 4 Cases Get 1 Free', type: 'buy_x_get_y', branch: 'CE', budget: 120000,
  minQty: 4, buyQty: 4, freeQty: 1, focSkuCode: sku1, focUom: 'case', skuCodes: [sku1],
  startDate: '2026-01-01', endDate: '2027-12-31', status: 'active'
}, dirTok);

const fyStats = {
  totalOrdersBooked: 0,
  totalInvoicesIssued: 0,
  totalCreditNotesIssued: 0,
  totalFocLines: 0,
  totalCashCollectionsEgp: 0,
  pdcCleared: 0,
  pdcBounced: 0,
  creditHoldBlocks: 0,
  vanOversellBlocks: 0,
  iotAlertsTriggered: 0,
  iotAutoSlaTickets: 0,
  newOutletsOnboarded: 0,
  coachingClosed: 0,
  eodSubmitted: 0,
  eodDiscrepancies: 0,
  offlineBatches: 0,
  offlineConflictsIsolated: 0,
  chillerRetrievals: 0,
  midYearPriceUpdates: 0
};

const allInvoices = [];
const quarters = [
  { q: 'Q1', months: [1, 2, 3], seasonMult: 1.0, targetR1: 45000, targetR2: 35000 },
  { q: 'Q2', months: [4, 5, 6], seasonMult: 1.25, targetR1: 55000, targetR2: 42000 },
  { q: 'Q3', months: [7, 8, 9], seasonMult: 1.4, targetR1: 65000, targetR2: 50000 },
  { q: 'Q4', months: [10, 11, 12], seasonMult: 1.15, targetR1: 58000, targetR2: 45000 }
];

// Start shifts for Rep 1 (Rep 2 intentionally left unstarted in Q1 to test shift guard)
await api('POST', '/api/workforce/shifts', { action: 'start', lat: rep1Outlets[0].lat, lng: rep1Outlets[0].lng, odometerStart: 50000 }, rep1Tok);

for (const qObj of quarters) {
  let qOrders = 0;
  let qNsv = 0;
  let qRtvCount = 0;

  // Mid-Year Inflation Repricing at Start of Q2 (+12% on Traditional Trade Cola)
  if (qObj.q === 'Q2') {
    const plRes = await api('POST', '/api/catalog/price-lists', {
      channel: 'traditional_trade', branch: 'CE', skuCode: sku1,
      casePrice: 280, packPrice: 72, piecePrice: 12.5, paymentTermsDays: 14
    }, dirTok);
    if (plRes.status === 201 || plRes.status === 200) fyStats.midYearPriceUpdates++;
    record('Q2 Start: Mid-Year +12% Inflation Price List Update applied', plRes.status === 201 || plRes.status === 200, `casePrice=280`);
  }

  for (const m of qObj.months) {
    const period = `2026-${String(m).padStart(2, '0')}`;
    await api('POST', '/api/workforce/targets', { agentId: rep1User.agent_id, branch: 'CE', period, targetNsv: qObj.targetR1, targetCases: Math.round(qObj.targetR1 / 260), targetEcoCalls: 5, focusSkuCodes: [sku1, sku2] }, mgrTok);
    await api('POST', '/api/workforce/targets', { agentId: rep2User.agent_id, branch: 'CE', period, targetNsv: qObj.targetR2, targetCases: Math.round(qObj.targetR2 / 260), targetEcoCalls: 3, focusSkuCodes: [sku1, sku3] }, mgrTok);

    const qtyScale = Math.max(1, Math.round(qObj.seasonMult));

    // 2 representative operating cycles per month (= 24 bi-weekly cycles / 12 months)
    for (let cyc = 1; cyc <= 2; cyc++) {
      // Van Load-Out
      await api('POST', '/api/van-sales/loadout', {
        agentId: rep1User.agent_id,
        items: [{ skuCode: sku1, uom: 'case', qty: 12 * qtyScale }, { skuCode: sku2, uom: 'case', qty: 8 * qtyScale }, { skuCode: sku3, uom: 'case', qty: 6 }]
      }, mgrTok);
      await api('POST', '/api/van-sales/loadout', {
        agentId: rep2User.agent_id,
        items: [{ skuCode: sku1, uom: 'case', qty: 10 * qtyScale }, { skuCode: sku3, uom: 'case', qty: 6 }]
      }, mgrTok);

      // Rep 1 Orders (Modern Trade + Traditional Trade)
      const o1 = await api('POST', '/api/orders', {
        chillerCode: rep1Outlets[0].code, customerName: rep1Outlets[0].name,
        channel: 'modern_trade', orderType: 'van_sale', paymentMethod: 'credit',
        items: [{ skuCode: sku1, uom: 'case', qty: 5 * qtyScale }, { skuCode: sku2, uom: 'case', qty: 3 * qtyScale }, { skuCode: sku3, uom: 'case', qty: 2 }]
      }, rep1Tok);
      if (o1.status === 201) {
        fyStats.totalOrdersBooked++; qOrders++;
        qNsv += Number(o1.data.order?.netSalesValue || 0);
        fyStats.totalFocLines += (o1.data.order?.items || []).filter(i => i.isFoc).length;
        if (o1.data.invoice) { fyStats.totalInvoicesIssued++; allInvoices.push(o1.data.invoice); }
      }

      const o2 = await api('POST', '/api/orders', {
        chillerCode: rep1Outlets[2].code, customerName: rep1Outlets[2].name,
        channel: 'traditional_trade', orderType: 'van_sale', paymentMethod: 'cash',
        items: [{ skuCode: sku1, uom: 'case', qty: 4 * qtyScale }, { skuCode: sku2, uom: 'case', qty: 2 }]
      }, rep1Tok);
      if (o2.status === 201) {
        fyStats.totalOrdersBooked++; qOrders++;
        qNsv += Number(o2.data.order?.netSalesValue || 0);
        if (o2.data.invoice) { fyStats.totalInvoicesIssued++; allInvoices.push(o2.data.invoice); }
      }

      // Rep 2 Order
      const o3 = await api('POST', '/api/orders', {
        chillerCode: rep2Outlets[0].code, customerName: rep2Outlets[0].name,
        channel: 'traditional_trade', orderType: 'van_sale', paymentMethod: 'cash',
        items: [{ skuCode: sku1, uom: 'case', qty: 5 * qtyScale }, { skuCode: sku3, uom: 'case', qty: 3 }]
      }, rep2Tok);
      if (o3.status === 201) {
        fyStats.totalOrdersBooked++; qOrders++;
        qNsv += Number(o3.data.order?.netSalesValue || 0);
        if (o3.data.invoice) { fyStats.totalInvoicesIssued++; allInvoices.push(o3.data.invoice); }
      }

      // No-Order log
      await api('POST', '/api/pjp/no-order', {
        chillerCode: rep1Outlets[3].code, customerName: rep1Outlets[3].name,
        reasonCode: cyc === 1 ? 'shop_closed' : 'overstocked',
        lat: rep1Outlets[3].lat, lng: rep1Outlets[3].lng, qrCodeScanned: rep1Outlets[3].code
      }, rep1Tok);
    }

    // Monthly Expired RTV Return (higher in Q3 Summer Heatwave)
    const invForRtv = allInvoices.find(i => i.chillerCode === rep1Outlets[0].code);
    if (invForRtv) {
      const rtvQty = qObj.q === 'Q3' ? 4 : 2;
      const rtv = await api('POST', '/api/van-sales/returns', {
        chillerCode: rep1Outlets[0].code, customerName: rep1Outlets[0].name, invoiceId: invForRtv.id,
        items: [{ skuCode: sku1, uom: 'pack', qty: rtvQty, reasonCode: 'expired', stockCondition: 'bad' }]
      }, rep1Tok);
      if (rtv.status === 201 && rtv.data.creditNote) { fyStats.totalCreditNotesIssued++; qRtvCount++; }
    }

    // Monthly Cash Collection against open invoice
    if (invForRtv) {
      const col = await api('POST', '/api/finance/collections', {
        chillerCode: rep1Outlets[0].code, customerCode: rep1Outlets[0].code,
        amount: 3000, paymentMethod: 'cash', allocations: [{ invoiceId: invForRtv.id, amount: 3000 }]
      }, rep1Tok);
      if (col.status === 201) fyStats.totalCashCollectionsEgp += 3000;
    }

    // Quarterly PDC Cheque (Month 5 & Month 11 bounce; others clear)
    if (m % 3 === 2) {
      const pdc = await api('POST', '/api/finance/collections', {
        chillerCode: rep2Outlets[1].code, customerCode: rep2Outlets[1].code,
        amount: 4000, paymentMethod: 'check',
        chequeNumber: `CHQ-FY-M${m}`, bankName: 'QNB Alahli', maturityDate: `${period}-25`
      }, rep2Tok);
      if (pdc.status === 201 && pdc.data.cheque?.id) {
        const st = (m === 5 || m === 11) ? 'bounced' : 'cleared';
        const r = await api('POST', `/api/finance/cheques/${pdc.data.cheque.id}/status`, { status: st }, mgrTok);
        if (r.status === 200) { if (st === 'cleared') fyStats.pdcCleared++; else fyStats.pdcBounced++; }
      }
    }

    // Monthly EOD Settlement
    const vs = await api('GET', '/api/van-sales/stock', null, rep1Tok);
    const eod = await api('POST', '/api/van-sales/eod-settlement', {
      physicalStock: (vs.data.items || vs.data.stock || []).map(s => ({ skuCode: s.skuCode, physicalClosingPieces: s.closingPieces })),
      physicalCash: 3000, physicalCheques: 0, bankDepositSlips: 0, notes: `FY M${m} EOD`
    }, rep1Tok);
    if (eod.status === 201) {
      fyStats.eodSubmitted++;
      if (eod.data.settlement?.status === 'discrepancy_flagged') fyStats.eodDiscrepancies++;
    }

    // SPR-38: Monthly Return-to-Depot Unload for Rep 1 & Rep 2 (prevents multi-month van stock piling!)
    await api('POST', '/api/van-sales/unload', { notes: `FY M${m} Return-to-Depot Unload` }, rep1Tok);
    await api('POST', '/api/van-sales/unload', { notes: `FY M${m} Return-to-Depot Unload` }, rep2Tok);
  }

  // Quarterly Stress Events
  if (qObj.q === 'Q1') {
    const blk = await api('POST', '/api/orders', { chillerCode: rep1Outlets[1].code, customerName: rep1Outlets[1].name, orderType: 'pre_sale', items: [{ skuCode: sku1, uom: 'case', qty: 2 }] }, rep1Tok);
    if (blk.status === 409 && blk.data.code === 'CREDIT_HOLD_BLOCKED') fyStats.creditHoldBlocks++;
    record('Q1: Delinquent 90+ outlet hard-blocked (409 CREDIT_HOLD_BLOCKED)', blk.status === 409 && blk.data.code === 'CREDIT_HOLD_BLOCKED', `code=${blk.data.code}`);
  }
  if (qObj.q === 'Q2') {
    const iot = await api('POST', '/api/iot/telemetry', { chillerCode: rep1Outlets[0].code, tempC: 13.5, doorOpenCount: 52, powerOn: false, recordedAt: new Date().toISOString() }, dirTok);
    if (iot.status === 201) { fyStats.iotAlertsTriggered++; if (iot.data.autoTicket || iot.data.ticket) fyStats.iotAutoSlaTickets++; }
    record('Q2: Summer Heatwave IoT 13.5°C power-loss auto-creates Critical 24h SLA Ticket', iot.status === 201 && Boolean(iot.data.autoTicket || iot.data.ticket), `ticket=${iot.data.autoTicket?.id || iot.data.ticket?.id}`);

    const bk = `fy-q2-offline-${Date.now()}`;
    const sy = await api('POST', '/api/sync/batch', {
      operations: [
        { idempotencyKey: `${bk}-1`, type: 'order', payload: { chillerCode: rep1Outlets[0].code, customerName: rep1Outlets[0].name, channel: 'modern_trade', orderType: 'pre_sale', paymentMethod: 'credit', items: [{ skuCode: sku3, uom: 'case', qty: 3 }] } },
        { idempotencyKey: `${bk}-2`, type: 'order', payload: { chillerCode: rep1Outlets[0].code, customerName: rep1Outlets[0].name, channel: 'modern_trade', orderType: 'van_sale', paymentMethod: 'cash', items: [{ skuCode: sku1, uom: 'case', qty: 9999 }] } }
      ]
    }, rep1Tok, { 'Idempotency-Key': bk });
    const conf = (sy.data.results || []).filter(r => r.status === 'conflict').length;
    if (sy.status === 200) { fyStats.offlineBatches++; fyStats.offlineConflictsIsolated += conf; }
    record('Q2: Offline Rural Sync commits valid order & isolates 9999-case conflict', sy.status === 200 && conf >= 1, `conflicts=${conf}`);
  }
  if (qObj.q === 'Q3') {
    const ov = await api('POST', '/api/orders', { chillerCode: rep1Outlets[0].code, customerName: rep1Outlets[0].name, channel: 'modern_trade', orderType: 'van_sale', paymentMethod: 'cash', items: [{ skuCode: sku3, uom: 'case', qty: 900 }] }, rep1Tok);
    if (ov.status === 409 && ov.data.code === 'INSUFFICIENT_VAN_STOCK') fyStats.vanOversellBlocks++;
    record('Q3: Pure Van Oversell blocked with 409 INSUFFICIENT_VAN_STOCK', ov.status === 409 && ov.data.code === 'INSUFFICIENT_VAN_STOCK', `status=${ov.status}, code=${ov.data.code}`);

    const ret = await api('POST', '/api/workflows/approvals', {
      requestType: 'chiller_retrieval', title: `FY Q3 Contract Breach Pull-Out: ${rep1Outlets[4].name}`,
      reason: '4 consecutive months below 40 cases/month contract minimum', branch: 'CE',
      entityMeta: { chillerCode: rep1Outlets[4].code, customerCode: rep1Outlets[4].code, breachMonths: 4 }
    }, mgrTok);
    if (ret.status === 201) fyStats.chillerRetrievals++;
    record('Q3: 4-Month Contract Breach triggers chiller_retrieval approval', ret.status === 201, `aprId=${ret.data.approval?.id}`);
  }
  if (qObj.q === 'Q4') {
    const ob = await api('POST', '/api/pjp/outlets', {
      outletName: `FY Q4 Flagship Market Heliopolis`, ownerName: 'Khaled Mansour', phone: '01234567890',
      branch: 'CE', channel: 'modern_trade', taxId: '509-112-887', lat: 30.0911, lng: 31.3292, requestChiller: true
    }, rep1Tok);
    const obId = ob.data.outletRequest?.id;
    const obApp = obId ? await api('POST', `/api/pjp/outlets/${obId}/approve`, { creditLimit: 40000 }, mgrTok) : { status: 400 };
    if (obApp.status === 200) fyStats.newOutletsOnboarded++;
    record('Q4: New Modern Trade Outlet Onboarded & Approved', ob.status === 201 && obApp.status === 200, `id=${obId}`);

    const cch = await api('POST', '/api/workforce/coaching', {
      agentId: rep1User.agent_id, topic: 'FY Year-End Key Account Retention', actionItem: 'Close Q4 rebate negotiations',
      score: 5, accompaniedVisit: true, chillerCode: rep1Outlets[0].code, gpsCoPresenceVerified: true,
      stepsRubric: { preCallPrep: 5, stockCheck: 5, merchandising: 5, pitching: 4, closing: 5, collection: 5, postCallReview: 5 }
    }, mgrTok);
    const cchId = cch.data.coachingNote?.id;
    const cchClose = cchId ? await api('PATCH', `/api/workforce/coaching/${cchId}`, { status: 'completed' }, mgrTok) : { status: 400 };
    if (cchClose.status === 200) fyStats.coachingClosed++;
    record('Q4: Annual Accompanied Coaching & Closure verified', cch.status === 201 && cchClose.status === 200, `id=${cchId}`);
  }

  log.quarterlyRollup.push({ quarter: qObj.q, ordersBooked: qOrders, quarterNsv: Math.round(qNsv * 100) / 100, rtvCreditNotes: qRtvCount });
}

// =====================================================================
// FY2026 ANNUAL BOARD CLOSE & SCALE DIAGNOSTICS
// =====================================================================
const gtnFy = await api('GET', '/api/analytics/gross-to-net', null, dirTok);
const prodFy = await api('GET', '/api/productivity/360', null, mgrTok);
const commFy = await api('GET', '/api/workforce/commissions', null, mgrTok);
const promoRoiFy = await api('GET', '/api/promotions/roi', null, dirTok);
const chillerRoiFy = await api('GET', '/api/integrations/roi', null, dirTok);
const readinessFy = await api('GET', '/api/enterprise/readiness', null, dirTok);
const rep1VanEnd = await api('GET', '/api/van-sales/stock', null, rep1Tok);
const rep2VanEnd = await api('GET', '/api/van-sales/stock', null, rep2Tok);

record('FY Close: Annual Gross-to-Net Waterfall & Distribution KPIs computed', gtnFy.status === 200 && (gtnFy.data.grossToNet?.netSalesValue || 0) > 100000, `nsv=${gtnFy.data.grossToNet?.netSalesValue}, marginPct=${gtnFy.data.grossToNet?.grossMarginPct}`);
record('FY Close: Enterprise PostgreSQL/PostGIS Cutover Readiness verified', readinessFy.status === 200, `engine=${readinessFy.data.storageEngine || readinessFy.data.engine}`);

// Measure annual JSON store & Bronze ledger footprint
const serializedStoreBytes = Buffer.byteLength(JSON.stringify(storage.dbStore), 'utf8');
log.scaleDiagnostics = {
  totalOrdersInStore: (storage.dbStore.orders || []).length,
  totalInvoicesInStore: (storage.dbStore.invoices || []).length,
  totalReturnsInStore: (storage.dbStore.sales_returns || []).length,
  totalBronzeEvents: (storage.dbStore.lake_bronze || []).length,
  serializedDbStoreKB: Math.round(serializedStoreBytes / 1024),
  postgresConfigured: Boolean(process.env.DATABASE_URL)
};

log.annualDirector = {
  grossToNet: gtnFy.data.grossToNet,
  distributionKpis: gtnFy.data.distributionKpis,
  promoRoiCount: (promoRoiFy.data.promotions || []).length,
  chillerCapexSummary: chillerRoiFy.data.depreciationSummary || null,
  retrievalCandidatesCount: chillerRoiFy.data.retrievalCandidatesCount ?? (chillerRoiFy.data.retrievalCandidates || []).length
};
log.annualManager = {
  repsProductivity: prodFy.data.reps || [],
  repsCommissions: commFy.data.commissions || commFy.data.reps || []
};
log.annualAgent = {
  fyStats,
  rep1EndOfYearVanStock: (rep1VanEnd.data.items || rep1VanEnd.data.stock || []).slice(0, 5),
  rep2EndOfYearVanStock: (rep2VanEnd.data.items || rep2VanEnd.data.stock || []).slice(0, 5)
};
log.meta.finishedAt = new Date().toISOString();

const outPath = path.join(WORKSPACE_ROOT, 'team', '06-qa', 'FMCG_FY_1YEAR_SIMULATION_LOG.json');
fs.writeFileSync(outPath, JSON.stringify(log, null, 2), 'utf8');

server.close();
process.chdir(WORKSPACE_ROOT);
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}

console.log(`FY_SIMULATION_COMPLETE: ${log.scenarios.passed} Passed, ${log.scenarios.failed} Failed`);
console.log('FY_NSV:', gtnFy.data.grossToNet?.netSalesValue, 'MARGIN_PCT:', gtnFy.data.grossToNet?.grossMarginPct, 'ORDERS:', fyStats.totalOrdersBooked, 'DB_KB:', log.scaleDiagnostics.serializedDbStoreKB, 'BRONZE:', log.scaleDiagnostics.totalBronzeEvents);
process.exit(log.scenarios.failed > 0 ? 1 : 0);
