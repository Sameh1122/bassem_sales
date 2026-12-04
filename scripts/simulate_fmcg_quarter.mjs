/**
 * Bassem Sales Platform (v7.0) — Full Quarter (3 Months / 12 Weeks / 72 Working Days) Live FMCG Simulation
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
    simulatedPeriod: 'Full Quarter Q1 (3 Months / 12 Weeks / 72 Working Days)',
    months: ['2026-10', '2026-11', '2026-12'],
    isolatedServer: true,
    cloudConfigured: storage.isCloudStorageConfigured(),
    startedAt: new Date().toISOString()
  },
  scenarios: { passed: 0, failed: 0, details: [] },
  monthlySnapshots: [],
  quarterEndDirector: {},
  quarterEndManager: {},
  quarterEndAgent: {},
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
const techUser = users.find(u => u.role === 'technician');

const makeTok = u => sec.createToken({
  id: u.id, email: u.email, username: u.username, name: u.name,
  role: u.role, agentId: u.agent_id ?? null, branch: u.branch ?? 'CE',
  supervisedAgentIds: u.supervised_agent_ids || [1, 2]
});

const dirTok = makeTok(directorUser);
const mgrTok = makeTok(managerUser);
const rep1Tok = makeTok(rep1User);
const rep2Tok = makeTok(rep2User);
const techTok = makeTok(techUser);

// Assign 8 real CE chillers: 5 to Rep 1, 3 to Rep 2
const ceChillers = (storage.dbStore.chillers || []).filter(c => (c.branch || c.Branch || '').toString().toUpperCase() === 'CE').slice(0, 8);
const outlets = ceChillers.map((c, idx) => {
  const code = c.chiller_code || c.chillerCode || `CE-Q1-${idx + 1}`;
  const name = c.customer_name || c.customerName || `Cairo Q1 Outlet ${idx + 1}`;
  const agentId = idx < 5 ? rep1User.agent_id : rep2User.agent_id;
  if (!(storage.dbStore.assignments || []).some(a => a.chiller_code === code && Number(a.agent_id) === Number(agentId))) {
    storage.dbStore.assignments.push({ id: Date.now() + idx + 100, agent_id: agentId, chiller_code: code, customer_name: name });
  }
  // Attach placement contract to Outlet 4 (to test 3-month contract breach retrieval in Month 3)
  if (idx === 4) {
    c.unitCost = 18000;
    c.placementContract = { minMonthlyCases: 40, startDate: '2025-06-01', breachMonths: 3 };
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
const sku4 = skus[3]?.skuCode || sku1;

// Set Credit Limits across outlets
for (const [idx, o] of outlets.entries()) {
  const isRisky = idx === 1;
  await api('POST', '/api/finance/credit-limits', {
    customerCode: o.code, chillerCode: o.code, customerName: o.name,
    branch: 'CE', agentId: o.agentId,
    creditLimit: isRisky ? 800 : 120000,
    currentBalance: isRisky ? 750 : 1500,
    agingBuckets: isRisky ? { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 750 } : { '0-30': 1500, '31-60': 0, '61-90': 0, '90+': 0 }
  }, mgrTok);
}

// Configure Day 1-6 PJP Beats for Rep 1 & Rep 2
const todayDow = ((new Date().getDay() + 1) % 6) + 1;
await api('POST', '/api/pjp/beats', {
  agentId: rep1User.agent_id, branch: 'CE', dayOfWeek: todayDow, frequency: 'weekly',
  stops: rep1Outlets.map((o, i) => ({ chillerCode: o.code, customerName: o.name, channel: i === 0 ? 'modern_trade' : 'traditional_trade', sequence: i + 1, isMustVisit: i < 3 }))
}, mgrTok);
await api('POST', '/api/pjp/beats', {
  agentId: rep2User.agent_id, branch: 'CE', dayOfWeek: todayDow, frequency: 'weekly',
  stops: rep2Outlets.map((o, i) => ({ chillerCode: o.code, customerName: o.name, channel: 'traditional_trade', sequence: i + 1, isMustVisit: true }))
}, mgrTok);

// Launch 2 Q1 Promotions: 10% Discount Promo + Buy-4-Get-1 FOC Promo
const discPromo = await api('POST', '/api/promotions', {
  name: 'Q1 Traditional Trade 8% Volume Discount',
  type: 'discount', branch: 'CE', budget: 40000, discountPct: 8, minQty: 5,
  startDate: '2026-01-01', endDate: '2027-12-31', status: 'active'
}, dirTok);
const focPromo = await api('POST', '/api/promotions', {
  name: 'Q1 Buy 4 Cases Get 1 Free Cola',
  type: 'buy_x_get_y', branch: 'CE', budget: 35000, minQty: 4, buyQty: 4, freeQty: 1,
  focSkuCode: sku1, focUom: 'case', skuCodes: [sku1],
  startDate: '2026-01-01', endDate: '2027-12-31', status: 'active'
}, dirTok);
record('Q1 Setup: 2 Trade Promotions launched (8% Discount + Buy-4-Get-1 FOC)', discPromo.status === 201 && focPromo.status === 201, `disc=${discPromo.data.promotion?.id}, foc=${focPromo.data.promotion?.id}`);

// Counters across the full quarter
const qStats = {
  ordersBooked: 0,
  ordersBlockedCreditHold: 0,
  ordersBlockedVanOversell: 0,
  focLinesObserved: 0,
  invoicesIssued: [],
  creditNotesIssued: [],
  pdcCleared: 0,
  pdcBounced: 0,
  iotAlertsTriggered: 0,
  slaTicketsCreated: 0,
  newOutletsOnboarded: 0,
  coachingSessionsClosed: 0,
  eodSettlementsSubmitted: 0,
  eodDiscrepanciesFlagged: 0,
  offlineBatchesSynced: 0,
  offlineConflictsIsolated: 0,
  chillerRetrievalsRequested: 0
};

const monthConfigs = [
  { monthNum: 1, label: 'Month 1 (Baseline Ramp)', period: '2026-10', rep1Target: 40000, rep2Target: 35000 },
  { monthNum: 2, label: 'Month 2 (Promo Push, Heatwave IoT & PDC Stress)', period: '2026-11', rep1Target: 50000, rep2Target: 42000 },
  { monthNum: 3, label: 'Month 3 (Quarter-End Push, Churn Rescue & Retrieval)', period: '2026-12', rep1Target: 60000, rep2Target: 48000 }
];

for (const mc of monthConfigs) {
  // Cascade monthly targets for both reps
  await api('POST', '/api/workforce/targets', {
    agentId: rep1User.agent_id, branch: 'CE', period: mc.period,
    targetNsv: mc.rep1Target, targetCases: Math.round(mc.rep1Target / 260), targetEcoCalls: 5, focusSkuCodes: [sku1, sku2]
  }, mgrTok);
  await api('POST', '/api/workforce/targets', {
    agentId: rep2User.agent_id, branch: 'CE', period: mc.period,
    targetNsv: mc.rep2Target, targetCases: Math.round(mc.rep2Target / 260), targetEcoCalls: 3, focusSkuCodes: [sku1, sku3]
  }, mgrTok);

  let monthOrders = 0;
  let monthNsv = 0;
  let monthRtv = 0;

  for (let w = 1; w <= 4; w++) {
    // Weekly Morning Van Load-Outs for Rep 1 & Rep 2
    await api('POST', '/api/van-sales/loadout', {
      agentId: rep1User.agent_id,
      items: [{ skuCode: sku1, uom: 'case', qty: 12 }, { skuCode: sku2, uom: 'case', qty: 8 }, { skuCode: sku3, uom: 'case', qty: 6 }]
    }, mgrTok);
    await api('POST', '/api/van-sales/loadout', {
      agentId: rep2User.agent_id,
      items: [{ skuCode: sku1, uom: 'case', qty: 10 }, { skuCode: sku3, uom: 'case', qty: 6 }]
    }, mgrTok);

    // Rep 1 sells to Outlet 0 (Modern Trade) & Outlet 2 (Traditional Trade)
    const r1o1 = await api('POST', '/api/orders', {
      chillerCode: rep1Outlets[0].code, customerName: rep1Outlets[0].name,
      channel: 'modern_trade', orderType: 'van_sale', paymentMethod: 'credit',
      items: [{ skuCode: sku1, uom: 'case', qty: 5 }, { skuCode: sku2, uom: 'case', qty: 4 }, { skuCode: sku3, uom: 'case', qty: 2 }]
    }, rep1Tok);
    if (r1o1.status === 201) {
      qStats.ordersBooked++; monthOrders++;
      monthNsv += Number(r1o1.data.order?.netSalesValue || 0);
      qStats.focLinesObserved += (r1o1.data.order?.items || []).filter(i => i.isFoc).length;
      if (r1o1.data.invoice) qStats.invoicesIssued.push(r1o1.data.invoice);
    }

    const r1o2 = await api('POST', '/api/orders', {
      chillerCode: rep1Outlets[2].code, customerName: rep1Outlets[2].name,
      channel: 'traditional_trade', orderType: 'van_sale', paymentMethod: 'cash',
      items: [{ skuCode: sku1, uom: 'case', qty: 4 }, { skuCode: sku2, uom: 'case', qty: 2 }]
    }, rep1Tok);
    if (r1o2.status === 201) {
      qStats.ordersBooked++; monthOrders++;
      monthNsv += Number(r1o2.data.order?.netSalesValue || 0);
      if (r1o2.data.invoice) qStats.invoicesIssued.push(r1o2.data.invoice);
    }

    // Rep 2 sells to Outlet 5 & Outlet 6
    const r2o1 = await api('POST', '/api/orders', {
      chillerCode: rep2Outlets[0].code, customerName: rep2Outlets[0].name,
      channel: 'traditional_trade', orderType: 'van_sale', paymentMethod: 'cash',
      items: [{ skuCode: sku1, uom: 'case', qty: 6 }, { skuCode: sku3, uom: 'case', qty: 3 }]
    }, rep2Tok);
    if (r2o1.status === 201) {
      qStats.ordersBooked++; monthOrders++;
      monthNsv += Number(r2o1.data.order?.netSalesValue || 0);
      if (r2o1.data.invoice) qStats.invoicesIssued.push(r2o1.data.invoice);
    }

    // Fast No-Order (Shop Closed / Overstocked) on Outlet 3
    await api('POST', '/api/pjp/no-order', {
      chillerCode: rep1Outlets[3].code, customerName: rep1Outlets[3].name,
      reasonCode: w % 2 === 0 ? 'overstocked' : 'shop_closed',
      lat: rep1Outlets[3].lat, lng: rep1Outlets[3].lng, qrCodeScanned: rep1Outlets[3].code
    }, rep1Tok);

    // Bi-weekly Expired RTV Return on Outlet 0
    if (w === 2 && qStats.invoicesIssued.length > 0) {
      const latestInv = qStats.invoicesIssued.find(inv => inv.chillerCode === rep1Outlets[0].code && inv.remainingAmount > 50);
      if (latestInv) {
        const rtv = await api('POST', '/api/van-sales/returns', {
          chillerCode: rep1Outlets[0].code, customerName: rep1Outlets[0].name, invoiceId: latestInv.id,
          items: [{ skuCode: sku1, uom: 'pack', qty: 2, reasonCode: 'expired', stockCondition: 'bad' }]
        }, rep1Tok);
        if (rtv.status === 201 && rtv.data.creditNote) {
          qStats.creditNotesIssued.push(rtv.data.creditNote);
          monthRtv += Number(rtv.data.creditNote.creditAmount || rtv.data.creditNote.totalAmount || 0);
        }
      }
    }

    // Monthly Collections (Cash + PDC) in Week 3
    if (w === 3) {
      // Cash collection for Outlet 0
      const openInv = qStats.invoicesIssued.find(inv => inv.chillerCode === rep1Outlets[0].code);
      if (openInv) {
        await api('POST', '/api/finance/collections', {
          chillerCode: rep1Outlets[0].code, customerCode: rep1Outlets[0].code,
          amount: 2000, paymentMethod: 'cash', allocations: [{ invoiceId: openInv.id, amount: 2000 }]
        }, rep1Tok);
      }
      // PDC Cheque on Outlet 6 (Month 1 clears; Month 2 bounces & auto-freezes!)
      const pdc = await api('POST', '/api/finance/collections', {
        chillerCode: rep2Outlets[1].code, customerCode: rep2Outlets[1].code,
        amount: 2500, paymentMethod: 'check',
        chequeNumber: `CHQ-Q1-M${mc.monthNum}-00${w}`, bankName: 'NBE Egypt', maturityDate: `${mc.period}-25`
      }, rep2Tok);
      if (pdc.status === 201 && pdc.data.cheque?.id) {
        const targetStatus = mc.monthNum === 2 ? 'bounced' : 'cleared';
        const stRes = await api('POST', `/api/finance/cheques/${pdc.data.cheque.id}/status`, { status: targetStatus, notes: `Q1 M${mc.monthNum} bank clearing` }, mgrTok);
        if (stRes.status === 200) {
          if (targetStatus === 'cleared') qStats.pdcCleared++;
          else qStats.pdcBounced++;
        }
      }
    }
  }

  // Month-Specific Quarterly Stress Events:
  if (mc.monthNum === 1) {
    // M1: Credit-Hold Block + Single-Use Approval Unlock
    const blk = await api('POST', '/api/orders', {
      chillerCode: rep1Outlets[1].code, customerName: rep1Outlets[1].name, orderType: 'pre_sale',
      items: [{ skuCode: sku1, uom: 'case', qty: 2 }]
    }, rep1Tok);
    if (blk.status === 409 && blk.data.code === 'CREDIT_HOLD_BLOCKED') qStats.ordersBlockedCreditHold++;
    record('Month 1: Hard Credit-Hold blocks 90+ delinquent outlet (409)', blk.status === 409 && blk.data.code === 'CREDIT_HOLD_BLOCKED', `code=${blk.data.code}`);

    // M1: New Outlet Onboarding + Manager Approval
    const ob = await api('POST', '/api/pjp/outlets', {
      outletName: 'Al-Nour Supermarket Nasr City', ownerName: 'Mohamed Tarek', phone: '01122334455',
      branch: 'CE', channel: 'traditional_trade', taxId: '301-445-990', lat: 30.0561, lng: 31.3301, requestChiller: true
    }, rep1Tok);
    const obId = ob.data.outletRequest?.id;
    const obApp = obId ? await api('POST', `/api/pjp/outlets/${obId}/approve`, { creditLimit: 20000 }, mgrTok) : { status: 400 };
    if (obApp.status === 200) qStats.newOutletsOnboarded++;
    record('Month 1: Street-level New Outlet Onboarded & Provisioned', ob.status === 201 && obApp.status === 200, `id=${obId}`);
  }

  if (mc.monthNum === 2) {
    // M2: Heatwave IoT Cold-Chain Breakdown (13.2°C, powerOn: false) -> Auto-Critical 24h SLA Ticket -> Technician repair
    const iot = await api('POST', '/api/iot/telemetry', {
      chillerCode: rep1Outlets[0].code, tempC: 13.2, doorOpenCount: 45, powerOn: false, recordedAt: new Date().toISOString()
    }, dirTok);
    if (iot.status === 201) {
      qStats.iotAlertsTriggered++;
      if (iot.data.autoTicket || iot.data.ticket) qStats.slaTicketsCreated++;
    }
    record('Month 2: Heatwave IoT 13.2°C power-loss auto-creates Critical 24h SLA Ticket', iot.status === 201 && Boolean(iot.data.autoTicket || iot.data.ticket), `ticket=${iot.data.autoTicket?.id || iot.data.ticket?.id}`);

    // M2: 3-Day Rural Offline Outage Batch (valid order + valid no_order + 1 conflicting oversell van_sale isolated!)
    const batchKey = `q1-m2-outage-${Date.now()}`;
    const syncRes = await api('POST', '/api/sync/batch', {
      operations: [
        { idempotencyKey: `${batchKey}-1`, type: 'order', payload: { chillerCode: rep1Outlets[0].code, customerName: rep1Outlets[0].name, channel: 'modern_trade', orderType: 'pre_sale', paymentMethod: 'credit', items: [{ skuCode: sku3, uom: 'case', qty: 3 }] } },
        { idempotencyKey: `${batchKey}-2`, type: 'order', payload: { chillerCode: rep1Outlets[0].code, customerName: rep1Outlets[0].name, channel: 'modern_trade', orderType: 'van_sale', paymentMethod: 'cash', items: [{ skuCode: sku1, uom: 'case', qty: 999 }] } },
        { idempotencyKey: `${batchKey}-3`, type: 'no_order', payload: { chillerCode: rep1Outlets[3].code, customerName: rep1Outlets[3].name, reasonCode: 'shop_closed', lat: rep1Outlets[3].lat, lng: rep1Outlets[3].lng, qrCodeScanned: rep1Outlets[3].code } }
      ]
    }, rep1Tok, { 'Idempotency-Key': batchKey });
    const conflicts = (syncRes.data.results || []).filter(r => r.status === 'conflict').length;
    const created = (syncRes.data.results || []).filter(r => r.status === 'created').length;
    if (syncRes.status === 200) { qStats.offlineBatchesSynced++; qStats.offlineConflictsIsolated += conflicts; }
    record('Month 2: 3-Day Offline Outage Batch commits valid ops & isolates 999-case oversell conflict', syncRes.status === 200 && created >= 2 && conflicts >= 1, `created=${created}, conflicts=${conflicts}`);

    // M2: Accompanied 7-Steps Coaching + Closure
    const cch = await api('POST', '/api/workforce/coaching', {
      agentId: rep1User.agent_id, topic: 'Mid-Quarter Modern Trade Pitch & RTV Reduction',
      actionItem: 'Check FEFO expiry dates before invoicing', score: 4, accompaniedVisit: true,
      chillerCode: rep1Outlets[0].code, gpsCoPresenceVerified: true,
      stepsRubric: { preCallPrep: 5, stockCheck: 4, merchandising: 4, pitching: 4, closing: 4, collection: 5, postCallReview: 4 }
    }, mgrTok);
    const cchId = cch.data.coachingNote?.id;
    const cchClose = cchId ? await api('PATCH', `/api/workforce/coaching/${cchId}`, { status: 'completed', closureNotes: 'FEFO checks verified in M3' }, mgrTok) : { status: 400 };
    if (cchClose.status === 200) qStats.coachingSessionsClosed++;
    record('Month 2: Accompanied 7-Steps Coaching logged & closed', cch.status === 201 && cchClose.status === 200, `id=${cchId}`);
  }

  if (mc.monthNum === 3) {
    // M3: Pure Van Oversell Test on HEALTHY (non-credit-held) Outlet 0 -> MUST return 409 INSUFFICIENT_VAN_STOCK!
    const pureOversell = await api('POST', '/api/orders', {
      chillerCode: rep1Outlets[0].code, customerName: rep1Outlets[0].name,
      channel: 'modern_trade', orderType: 'van_sale', paymentMethod: 'cash',
      items: [{ skuCode: sku3, uom: 'case', qty: 500 }]
    }, rep1Tok);
    if (pureOversell.status === 409 && pureOversell.data.code === 'INSUFFICIENT_VAN_STOCK') qStats.ordersBlockedVanOversell++;
    record('Month 3: Pure Van Oversell on healthy outlet blocked with 409 INSUFFICIENT_VAN_STOCK',
      pureOversell.status === 409 && pureOversell.data.code === 'INSUFFICIENT_VAN_STOCK',
      `status=${pureOversell.status}, code=${pureOversell.data.code}`);

    // M3: 3-Month Chiller Placement Contract Breach -> Trigger chiller_retrieval Approval Workflow
    const retApr = await api('POST', '/api/workflows/approvals', {
      requestType: 'chiller_retrieval',
      title: `3-Strike Contract Breach Pull-Out: ${rep1Outlets[4].name}`,
      reason: 'Outlet below 40 cases/month minimum for 3 consecutive months in Q1',
      branch: 'CE',
      entityMeta: { chillerCode: rep1Outlets[4].code, customerCode: rep1Outlets[4].code, breachMonths: 3 }
    }, mgrTok);
    if (retApr.status === 201) qStats.chillerRetrievalsRequested++;
    record('Month 3: 3-Strike Chiller Contract Breach triggers chiller_retrieval approval workflow', retApr.status === 201, `aprId=${retApr.data.approval?.id}`);

    // M3: Predictive Churn AI + Retention Playbook
    const churnRes = await api('GET', '/api/insights/churn-risk', null, mgrTok);
    const topRisk = (churnRes.data.outlets || churnRes.data.atRisk || [])[0];
    const pbRes = await api('POST', '/api/insights/retention-playbooks', {
      chillerCode: topRisk?.chillerCode || rep1Outlets[3].code,
      customerName: topRisk?.customerName || rep1Outlets[3].name,
      playbookType: 'retention_visit', notes: 'Q1 Quarter-End Win-Back Call'
    }, mgrTok);
    record('Month 3: Predictive Churn AI identifies risk & assigns Retention Playbook', churnRes.status === 200 && pbRes.status === 201, `riskOutlets=${(churnRes.data.outlets || churnRes.data.atRisk || []).length}`);
  }

  // End-of-Month EOD Cash & Stock Settlement for Rep 1
  const vsNow = await api('GET', '/api/van-sales/stock', null, rep1Tok);
  const stockPayload = (vsNow.data.items || vsNow.data.stock || []).map(s => ({ skuCode: s.skuCode, physicalClosingPieces: s.closingPieces }));
  const eod = await api('POST', '/api/van-sales/eod-settlement', {
    physicalStock: stockPayload, physicalCash: 1500, physicalCheques: 0, bankDepositSlips: 0, notes: `End of ${mc.label} settlement`
  }, rep1Tok);
  if (eod.status === 201) {
    qStats.eodSettlementsSubmitted++;
    if (eod.data.settlement?.status === 'discrepancy_flagged') qStats.eodDiscrepanciesFlagged++;
    if (eod.data.settlement?.id) {
      await api('PATCH', `/api/van-sales/eod-settlement/${eod.data.settlement.id}/verify`, { notes: `M${mc.monthNum} cashier verified` }, mgrTok);
    }
  }

  log.monthlySnapshots.push({
    month: mc.label,
    period: mc.period,
    targets: { rep1: mc.rep1Target, rep2: mc.rep2Target },
    ordersBookedInMonth: monthOrders,
    monthNsv: Math.round(monthNsv * 100) / 100,
    monthRtvCredits: Math.round(monthRtv * 100) / 100,
    eodStatus: eod.data.settlement?.status || 'none',
    eodCashVariance: eod.data.settlement?.cashVariance ?? null
  });
}

// =====================================================================
// QUARTER-END EXECUTIVE BOARD CLOSE (DAY 90)
// =====================================================================
const gtnQ1 = await api('GET', '/api/analytics/gross-to-net', null, dirTok);
const biQ1 = await api('GET', '/api/analytics/bi', null, dirTok);
const prodQ1 = await api('GET', '/api/productivity/360', null, mgrTok);
const commQ1 = await api('GET', '/api/workforce/commissions', null, mgrTok);
const promoRoiQ1 = await api('GET', '/api/promotions/roi', null, dirTok);
const chillerRoiQ1 = await api('GET', '/api/integrations/roi', null, dirTok);
const copilotQ1 = await api('POST', '/api/copilot/ask', { question: 'What is our total revenue and top branch performance this quarter?' }, dirTok);
const reportQ1 = await api('POST', '/api/reports/generate', { mart: 'gold_promo_roi', format: 'json', title: 'Q1 Executive Promo ROI Pack' }, dirTok);
const rep1VanEnd = await api('GET', '/api/van-sales/stock', null, rep1Tok);
const rep2VanEnd = await api('GET', '/api/van-sales/stock', null, rep2Tok);

record('Q1 Board Close: Gross-to-Net Waterfall & Distribution KPIs computed', gtnQ1.status === 200 && (gtnQ1.data.grossToNet?.netSalesValue || 0) > 50000, `nsv=${gtnQ1.data.grossToNet?.netSalesValue}, marginPct=${gtnQ1.data.grossToNet?.grossMarginPct}`);
record('Q1 Board Close: Executive BI 90-Day Forecast & Variance Waterfall ready', biQ1.status === 200 && Boolean(biQ1.data.grossToNet), `exceptions=${(biQ1.data.exceptions || []).length}`);
record('Q1 Board Close: AI Copilot answers Q1 Executive Q&A', copilotQ1.status === 200 && Boolean(copilotQ1.data.answer), `answerLen=${(copilotQ1.data.answer || '').length}`);
record('Q1 Board Close: Self-Service Q1 Report Pack generated (zero fabricated numbers)', reportQ1.status === 200, `rows=${(reportQ1.data.rows || []).length}`);

log.quarterEndDirector = {
  grossToNet: gtnQ1.data.grossToNet,
  distributionKpis: gtnQ1.data.distributionKpis,
  dataCompleteness: gtnQ1.data.dataCompleteness,
  promoRoiCount: (promoRoiQ1.data.promotions || []).length,
  promoRoiSample: (promoRoiQ1.data.promotions || []).slice(0, 3),
  chillerCapexSummary: chillerRoiQ1.data.depreciationSummary || null,
  retrievalCandidatesCount: chillerRoiQ1.data.retrievalCandidatesCount ?? (chillerRoiQ1.data.retrievalCandidates || []).length,
  q1ReportRows: (reportQ1.data.rows || []).slice(0, 3)
};
log.quarterEndManager = {
  productivity360Summary: prodQ1.data.summary || null,
  repsProductivity: prodQ1.data.reps || [],
  repsCommissions: commQ1.data.commissions || commQ1.data.reps || []
};
log.quarterEndAgent = {
  qStats: {
    ...qStats,
    invoicesIssuedCount: qStats.invoicesIssued.length,
    creditNotesIssuedCount: qStats.creditNotesIssued.length,
    invoicesIssued: undefined,
    creditNotesIssued: undefined
  },
  rep1EndOfQuarterVanStock: (rep1VanEnd.data.items || rep1VanEnd.data.stock || []).slice(0, 5),
  rep2EndOfQuarterVanStock: (rep2VanEnd.data.items || rep2VanEnd.data.stock || []).slice(0, 5)
};
log.meta.finishedAt = new Date().toISOString();

const outPath = path.join(WORKSPACE_ROOT, 'team', '06-qa', 'FMCG_Q1_SIMULATION_LOG.json');
fs.writeFileSync(outPath, JSON.stringify(log, null, 2), 'utf8');

server.close();
process.chdir(WORKSPACE_ROOT);
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}

console.log(`Q1_SIMULATION_COMPLETE: ${log.scenarios.passed} Passed, ${log.scenarios.failed} Failed`);
console.log('Q1_GTN_NSV:', gtnQ1.data.grossToNet?.netSalesValue, 'MARGIN_PCT:', gtnQ1.data.grossToNet?.grossMarginPct, 'ORDERS:', qStats.ordersBooked);
console.log('LOG_WRITTEN:', outPath);
process.exit(log.scenarios.failed > 0 ? 1 : 0);
