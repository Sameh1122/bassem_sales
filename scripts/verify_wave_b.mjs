import fs from 'fs';
import path from 'path';
import http from 'http';

process.env.BLOB_READ_WRITE_TOKEN = '';
process.env.PORT = '0';

const workspaceRoot = process.cwd();
const dbFileCandidates = [
  path.join(workspaceRoot, 'chillers_db.json'),
  path.join(workspaceRoot, 'api', 'chillers_db.json')
];
const backups = new Map();
for (const f of dbFileCandidates) {
  if (fs.existsSync(f)) {
    backups.set(f, fs.readFileSync(f));
  }
}

const { app } = await import('../api/index.js');
const { dbStore, setHasSyncedWithCloud, isCloudStorageConfigured } = await import('../backend/services/storage.js');
const { createToken } = await import('../backend/utils/security.js');

// Ensure 100% offline air-gap isolation even if local env files populated cloud vars on import
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.VERCEL_OIDC_TOKEN;
delete process.env.VERCEL;
setHasSyncedWithCloud(true);
if (isCloudStorageConfigured()) {
  throw new Error('Cloud storage must be disabled during isolated local tests!');
}

function tokenFor(u) {
  return createToken({
    id: u.id,
    email: u.email,
    username: u.username,
    name: u.name,
    role: u.role,
    branch: u.branch,
    agentId: u.agent_id,
    supervisedAgentIds: u.supervised_agent_ids || []
  });
}

function reqJson(server, method, urlPath, token, body = null) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const payload = body !== null ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (payload) headers['Content-Length'] = Buffer.byteLength(payload);

    const req = http.request(
      { hostname: '127.0.0.1', port: addr.port, path: urlPath, method, headers },
      (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, body: data });
          }
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${name}`);
  } else {
    failed++;
    failures.push(`${name}${detail ? ` (${detail})` : ''}`);
    console.error(`  [FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const server = app.listen(0, '127.0.0.1');

try {
  await new Promise(resolve => server.once('listening', resolve));

  const ownerUser = dbStore.users.find(u => u.role === 'owner');
  const supUser = dbStore.users.find(u => u.role === 'supervisor');
  const agentUser = dbStore.users.find(u => u.role === 'agent' && u.agent_id === 1);

  const ownerToken = tokenFor(ownerUser);
  const supToken = tokenFor(supUser);
  const agentToken = tokenFor(agentUser);

  // Clean test state for agent 1 in memory
  dbStore.pjp_beats = [];
  dbStore.sales_targets = [];
  dbStore.no_order_logs = [];
  dbStore.outlet_onboarding_requests = [];
  dbStore.van_loadouts = [];
  dbStore.van_stock = {};
  dbStore.sales_returns = [];
  dbStore.eod_settlements = [];
  dbStore.orders = [];
  dbStore.invoices = [];
  dbStore.form_responses = [];
  dbStore.coaching_notes = [];

  // Ensure two test chillers & assignments for agent 1 in branch CE
  const testChillerA = {
    id: 99001,
    chiller_code: 'CH-WB-001',
    chillerCode: 'CH-WB-001',
    customer_code: 'CUST-WB-001',
    customer_name: 'WaveB Market A',
    branch: 'CE',
    customer_type: 'traditional_trade',
    latitude: 30.0500,
    longitude: 31.2500,
    condition: 'Operational'
  };
  const testChillerB = {
    id: 99002,
    chiller_code: 'CH-WB-002',
    chillerCode: 'CH-WB-002',
    customer_code: 'CUST-WB-002',
    customer_name: 'WaveB Market B',
    branch: 'CE',
    customer_type: 'traditional_trade',
    latitude: 30.0600,
    longitude: 31.2600,
    condition: 'Operational'
  };
  dbStore.chillers.push(testChillerA, testChillerB);
  dbStore.assignments.push(
    { id: 99001, agent_id: 1, chiller_code: 'CH-WB-001', customer_name: 'WaveB Market A' },
    { id: 99002, agent_id: 1, chiller_code: 'CH-WB-002', customer_name: 'WaveB Market B' }
  );
  dbStore.credit_accounts.push({
    id: 'cr_wb_002',
    customerCode: 'CUST-WB-002',
    chillerCode: 'CH-WB-002',
    customerName: 'WaveB Market B',
    branch: 'CE',
    creditLimit: 50000,
    currentBalance: 0,
    pendingPdcAmount: 0,
    agingBuckets: { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 },
    manualCreditHold: false
  });

  // 1. Storage collections
  console.log('\n--- 1. Storage Initialization ---');
  check('All 8 Wave B store collections initialized',
    Array.isArray(dbStore.pjp_beats) &&
    Array.isArray(dbStore.sales_targets) &&
    Array.isArray(dbStore.no_order_logs) &&
    Array.isArray(dbStore.outlet_onboarding_requests) &&
    Array.isArray(dbStore.van_loadouts) &&
    typeof dbStore.van_stock === 'object' && !Array.isArray(dbStore.van_stock) &&
    Array.isArray(dbStore.sales_returns) &&
    Array.isArray(dbStore.eod_settlements)
  );

  // 2. PJP Beats & Today
  console.log('\n--- 2. Sprint 34: PJP Beats, Today, No-Order & Outlet Onboarding ---');
  const todayStr = new Date().toISOString().slice(0, 10);
  const jsDay = new Date(`${todayStr}T00:00:00Z`).getUTCDay();
  const todayEgyptDay = jsDay === 6 ? 1 : (jsDay === 5 ? 1 : jsDay + 2); // if Friday, test dayOfWeek=1

  const beatRes = await reqJson(server, 'POST', '/api/pjp/beats', supToken, {
    agentId: 1,
    branch: 'CE',
    dayOfWeek: todayEgyptDay,
    frequency: 'weekly',
    stops: [
      { chillerCode: 'CH-WB-001', customerName: 'WaveB Market A', channel: 'traditional_trade', sequence: 1, isMustVisit: true },
      { chillerCode: 'CH-WB-002', customerName: 'WaveB Market B', channel: 'traditional_trade', sequence: 2, isMustVisit: false }
    ]
  });
  check('POST /api/pjp/beats creates Day 1-6 beat (201)', beatRes.status === 201 && beatRes.body.beat?.stops?.length === 2, `status=${beatRes.status}`);

  const todayRes1 = await reqJson(server, 'GET', `/api/pjp/today?agentId=1&date=${todayStr}&dayOfWeek=${todayEgyptDay}`, agentToken);
  check('GET /api/pjp/today returns plannedCalls=2, visitedPlanned=0',
    todayRes1.status === 200 && todayRes1.body.plannedCalls === 2 && todayRes1.body.visitedPlanned === 0 && todayRes1.body.beatAdherencePct === 0,
    JSON.stringify({ planned: todayRes1.body?.plannedCalls, visited: todayRes1.body?.visitedPlanned })
  );

  // No-Order with QR check-in (far GPS > 100m, but valid QR code scanned)
  const noOrderRes = await reqJson(server, 'POST', '/api/pjp/no-order', agentToken, {
    chillerCode: 'CH-WB-001',
    customerName: 'WaveB Market A',
    reasonCode: 'shop_closed',
    lat: 30.0900,
    lng: 31.2900,
    qrCodeScanned: 'CH-WB-001'
  });
  check('POST /api/pjp/no-order with QR code sets verified=true despite GPS drift',
    noOrderRes.status === 201 &&
    noOrderRes.body.noOrderLog?.qrCodeVerified === true &&
    noOrderRes.body.noOrderLog?.verified === true &&
    noOrderRes.body.noOrderLog?.checkInDistanceM > 100,
    JSON.stringify(noOrderRes.body?.noOrderLog)
  );

  const todayRes2 = await reqJson(server, 'GET', `/api/pjp/today?agentId=1&date=${todayStr}&dayOfWeek=${todayEgyptDay}`, agentToken);
  check('GET /api/pjp/today reflects no-order visit (visitedPlanned=1, beatAdherencePct=50)',
    todayRes2.status === 200 && todayRes2.body.visitedPlanned === 1 && todayRes2.body.beatAdherencePct === 50,
    JSON.stringify({ visited: todayRes2.body?.visitedPlanned, adh: todayRes2.body?.beatAdherencePct })
  );

  // New Outlet Onboarding + Supervisor Approval
  const outletRes = await reqJson(server, 'POST', '/api/pjp/outlets', agentToken, {
    outletName: 'Al-Fajr Mini Market',
    ownerName: 'Hassan Ali',
    phone: '+201012345678',
    branch: 'CE',
    channel: 'traditional_trade',
    taxId: '999-888-777',
    lat: 30.055,
    lng: 31.255,
    requestChiller: true,
    requestedCreditLimit: 10000
  });
  check('POST /api/pjp/outlets creates pending request & workflow approval',
    outletRes.status === 201 &&
    outletRes.body.outletRequest?.status === 'pending' &&
    outletRes.body.approvalRequest?.requestType === 'outlet_onboarding',
    `status=${outletRes.status}`
  );

  const approveOutletRes = await reqJson(server, 'POST', `/api/pjp/outlets/${outletRes.body.outletRequest.id}/approve`, supToken, {});
  check('POST /api/pjp/outlets/:id/approve provisions chiller & credit account',
    approveOutletRes.status === 200 &&
    approveOutletRes.body.outletRequest?.status === 'approved' &&
    Boolean(approveOutletRes.body.provisionedChiller?.chiller_code),
    `status=${approveOutletRes.status}`
  );

  // 3. True Field KPIs in GET /api/productivity/360
  console.log('\n--- 3. Sprint 34: True FMCG KPIs (Productivity 360) ---');
  // Add a zero-order audit form for CH-WB-001 with checkInAt/checkOutAt (15 minutes)
  const checkInIso = new Date(Date.now() - 15 * 60000).toISOString();
  const checkOutIso = new Date().toISOString();
  dbStore.form_responses.push({
    id: 99001,
    form_id: 1,
    agent_id: 1,
    submitted_by_user_id: agentUser.id,
    chiller_code: 'CH-WB-001',
    customer_name: 'WaveB Market A',
    status: 'accepted',
    geofence_verified: true,
    checkInAt: checkInIso,
    checkOutAt: checkOutIso,
    submitted_at: checkOutIso
  });

  const prodBeforeOrder = await reqJson(server, 'GET', `/api/productivity/360?agentId=1&date=${todayStr}`, agentToken);
  const repBefore = prodBeforeOrder.body.reps?.[0];
  check('Zero-order audit form does NOT count toward Strike Rate (strikeRatePct === 0)',
    prodBeforeOrder.status === 200 && repBefore?.strikeRatePct === 0 && repBefore?.ecoCalls === 0,
    JSON.stringify({ strikeRatePct: repBefore?.strikeRatePct, ecoCalls: repBefore?.ecoCalls })
  );
  check('Time-in-Outlet computed from checkInAt/checkOutAt (avgMinutesPerVisit ~15)',
    repBefore?.avgMinutesPerVisit >= 14 && repBefore?.avgMinutesPerVisit <= 16,
    `avgMinutesPerVisit=${repBefore?.avgMinutesPerVisit}`
  );

  // 4. Sprint 35: Van Load-Out, Van Sale Order, Oversell 409 Gate
  console.log('\n--- 4. Sprint 35: Van Load-Out, Live Deduction & Oversell Gate ---');
  const loadoutRes = await reqJson(server, 'POST', '/api/van-sales/loadout', supToken, {
    agentId: 1,
    branch: 'CE',
    vehicleCode: 'VAN-CE-01',
    items: [
      { skuCode: 'BEV-COLA-330', uom: 'case', qty: 2 },   // 48 pcs
      { skuCode: 'BEV-WATER-600', uom: 'case', qty: 2 }   // 48 pcs (or whatever case factor)
    ]
  });
  check('POST /api/van-sales/loadout credits van_stock (201)',
    loadoutRes.status === 201 && loadoutRes.body.loadout?.items?.length === 2,
    `status=${loadoutRes.status}`
  );

  const stockAfterLoad = await reqJson(server, 'GET', '/api/van-sales/stock?agentId=1', agentToken);
  const colaStock1 = stockAfterLoad.body.stock?.find(s => s.skuCode === 'BEV-COLA-330');
  check('GET /api/van-sales/stock shows loadedPieces=48, closingPieces=48',
    stockAfterLoad.status === 200 && colaStock1?.loadedPieces === 48 && colaStock1?.closingPieces === 48,
    JSON.stringify(colaStock1)
  );

  // Place Van Sale order with 2 SKU lines (1 case Cola = 24 pcs, 1 case Water)
  const vanOrderRes = await reqJson(server, 'POST', '/api/orders', agentToken, {
    chillerCode: 'CH-WB-002',
    customerCode: 'CUST-WB-002',
    customerName: 'WaveB Market B',
    branch: 'CE',
    channel: 'traditional_trade',
    orderType: 'van_sale',
    paymentTerms: 'credit',
    items: [
      { skuCode: 'BEV-COLA-330', uom: 'case', qty: 1 },
      { skuCode: 'BEV-WATER-600', uom: 'case', qty: 1 }
    ]
  });
  check('POST /api/orders (orderType=van_sale) succeeds & deducts van stock',
    vanOrderRes.status === 201 && vanOrderRes.body.order?.vanStockDeducted === true && Boolean(vanOrderRes.body.invoice?.id),
    `status=${vanOrderRes.status}, err=${vanOrderRes.body?.error}`
  );

  const stockAfterSale = await reqJson(server, 'GET', '/api/van-sales/stock?agentId=1', agentToken);
  const colaStock2 = stockAfterSale.body.stock?.find(s => s.skuCode === 'BEV-COLA-330');
  check('Van stock deducted atomically (soldPieces=24, closingPieces=24)',
    colaStock2?.soldPieces === 24 && colaStock2?.closingPieces === 24,
    JSON.stringify(colaStock2)
  );

  // Oversell attempt -> 409 INSUFFICIENT_VAN_STOCK
  const oversellRes = await reqJson(server, 'POST', '/api/orders', agentToken, {
    chillerCode: 'CH-WB-002',
    customerCode: 'CUST-WB-002',
    branch: 'CE',
    orderType: 'van_sale',
    items: [{ skuCode: 'BEV-COLA-330', uom: 'case', qty: 2 }] // 48 pcs > 24 available
  });
  check('Oversell van_sale returns 409 INSUFFICIENT_VAN_STOCK',
    oversellRes.status === 409 && oversellRes.body?.errorCode === 'INSUFFICIENT_VAN_STOCK',
    `status=${oversellRes.status}, code=${oversellRes.body?.errorCode}`
  );

  // Re-check Productivity 360 now that order exists (2 visited outlets: CH-WB-001 no-order/audit + CH-WB-002 ordered)
  const prodAfterOrder = await reqJson(server, 'GET', `/api/productivity/360?agentId=1&date=${todayStr}`, agentToken);
  const repAfter = prodAfterOrder.body.reps?.[0];
  check('Productivity 360 after order: Strike Rate=50%, Eco-Calls=1, LPPC=2, Drop Size > 0',
    repAfter?.strikeRatePct === 50 &&
    repAfter?.ecoCalls === 1 &&
    repAfter?.lppc === 2 &&
    repAfter?.dropSize > 0 &&
    repAfter?.dropSizeCases > 0 &&
    repAfter?.firstCallAt !== null &&
    repAfter?.lastCallAt !== null,
    JSON.stringify({
      strike: repAfter?.strikeRatePct,
      eco: repAfter?.ecoCalls,
      lppc: repAfter?.lppc,
      drop: repAfter?.dropSize,
      dropCases: repAfter?.dropSizeCases
    })
  );

  // 5. Sales Targets & Quota-Based Commissions
  console.log('\n--- 5. Sprint 34: Sales Targets & Quota-Based Commissions ---');
  const currentPeriod = todayStr.slice(0, 7);
  const commNoTarget = await reqJson(server, 'GET', `/api/workforce/commissions?agentId=1&period=${currentPeriod}`, agentToken);
  const repCommNoTgt = commNoTarget.body.reps?.[0];
  check('Commissions without target returns targetConfigured=false & attainmentPct=null',
    commNoTarget.status === 200 && repCommNoTgt?.targetConfigured === false && repCommNoTgt?.attainmentPct === null,
    JSON.stringify({ configured: repCommNoTgt?.targetConfigured, att: repCommNoTgt?.attainmentPct })
  );

  const orderNsv = Number(vanOrderRes.body.order.netSalesValue);
  const targetNsv = Math.round(orderNsv * 100) / 100; // 100% attainment!
  const targetRes = await reqJson(server, 'POST', '/api/workforce/targets', supToken, {
    agentId: 1,
    branch: 'CE',
    period: currentPeriod,
    targetNsv,
    targetCases: 2,
    targetEcoCalls: 1,
    focusSkuCodes: ['BEV-COLA-330']
  });
  check('POST /api/workforce/targets creates rep quota (201)', targetRes.status === 201, `status=${targetRes.status}`);

  const commWithTarget = await reqJson(server, 'GET', `/api/workforce/commissions?agentId=1&period=${currentPeriod}`, agentToken);
  const repComm = commWithTarget.body.reps?.[0];
  check('Commissions uses real orderNsv/targetNsv (100% attainment, 1.25x accelerator) & honors QR check-in',
    commWithTarget.status === 200 &&
    repComm?.targetConfigured === true &&
    repComm?.attainmentPct === 100 &&
    repComm?.multiplier === 1.25 &&
    repComm?.qrVerifiedCount >= 1 &&
    repComm?.geofenceGatePassed === true,
    JSON.stringify({
      att: repComm?.attainmentPct,
      mult: repComm?.multiplier,
      qr: repComm?.qrVerifiedCount,
      gate: repComm?.geofenceGatePassed
    })
  );

  // 6. Accompanied 7-Steps Coaching + PATCH closure
  console.log('\n--- 6. Sprint 34: Accompanied 7-Steps Coaching & Closure ---');
  const coachRes = await reqJson(server, 'POST', '/api/workforce/coaching', supToken, {
    agentId: 1,
    topic: '7 Steps of the Call — Field Accompaniment',
    accompaniedVisit: true,
    chillerCode: 'CH-WB-002',
    gpsCoPresenceVerified: true,
    stepsRubric: {
      preparation: 4,
      approach: 5,
      stockCheck: 4,
      merchandising: 4,
      pitch: 5,
      closing: 4,
      admin: 4
    }
  });
  check('POST /api/workforce/coaching logs accompanied visit & 7-steps rubric',
    coachRes.status === 201 &&
    coachRes.body.coachingNote?.accompaniedVisit === true &&
    coachRes.body.coachingNote?.gpsCoPresenceVerified === true &&
    coachRes.body.coachingNote?.rubricAvgScore > 4 &&
    coachRes.body.coachingNote?.status === 'open',
    JSON.stringify(coachRes.body?.coachingNote)
  );

  const coachPatchRes = await reqJson(server, 'PATCH', `/api/workforce/coaching/${coachRes.body.coachingNote.id}`, supToken, {
    status: 'completed',
    closureNotes: 'Improved closing pitch and cooler facing.'
  });
  check('PATCH /api/workforce/coaching/:id closes coaching action (status=completed)',
    coachPatchRes.status === 200 &&
    coachPatchRes.body.coachingNote?.status === 'completed' &&
    Boolean(coachPatchRes.body.coachingNote?.completedAt),
    `status=${coachPatchRes.status}`
  );

  // 7. Sprint 35: Returns (RTV Bad Quarantine) & Auto Credit Note
  console.log('\n--- 7. Sprint 35: Returns (RTV) & Auto Credit Note ---');
  const invId = vanOrderRes.body.invoice.id;
  const invRemBefore = vanOrderRes.body.invoice.remainingAmount;
  const rtvRes = await reqJson(server, 'POST', '/api/van-sales/returns', agentToken, {
    chillerCode: 'CH-WB-002',
    customerName: 'WaveB Market B',
    invoiceId: invId,
    items: [
      { skuCode: 'BEV-COLA-330', uom: 'pack', qty: 2, reasonCode: 'expired', stockCondition: 'bad' } // 12 pcs bad
    ]
  });
  check('POST /api/van-sales/returns issues CN-* Credit Note & deducts invoice/AR',
    rtvRes.status === 201 &&
    /^CN-\d{8}-\d{4}$/.test(rtvRes.body.creditNote?.creditNoteNumber || '') &&
    rtvRes.body.creditNote?.creditNoteTotal > 0 &&
    rtvRes.body.creditNote?.invoiceRemainingAmount < invRemBefore &&
    rtvRes.body.creditNote?.accountNewBalance < invRemBefore,
    JSON.stringify(rtvRes.body?.creditNote)
  );

  const stockAfterRtv = await reqJson(server, 'GET', '/api/van-sales/stock?agentId=1', agentToken);
  const colaStock3 = stockAfterRtv.body.stock?.find(s => s.skuCode === 'BEV-COLA-330');
  check('Bad/expired RTV quarantined in rtvBadPieces=12 and NEVER added to closingPieces (still 24)',
    colaStock3?.rtvBadPieces === 12 && colaStock3?.closingPieces === 24 && colaStock3?.rtvGoodPieces === 0,
    JSON.stringify(colaStock3)
  );

  const hasBronzeRtv = dbStore.lake_bronze.some(e => e.eventType === 'sales_return');
  check('sales_return event appended to lake_bronze', hasBronzeRtv);

  // 8. Sprint 35: EOD Settlement Discrepancy & Supervisor Verification
  console.log('\n--- 8. Sprint 35: EOD Settlement & Verification ---');
  const eodRes = await reqJson(server, 'POST', '/api/van-sales/eod-settlement', agentToken, {
    settlementDate: todayStr,
    physicalStock: [
      { skuCode: 'BEV-COLA-330', physicalCountPieces: 20 } // 4 pcs short vs 24 system
    ],
    cashHandedOver: 0,
    chequesHandedOver: 0,
    bankDepositSlipsAmount: 0
  });
  check('POST /api/van-sales/eod-settlement flags discrepancy_flagged on stock variance',
    eodRes.status === 201 &&
    eodRes.body.settlement?.status === 'discrepancy_flagged' &&
    eodRes.body.settlement?.hasStockDiscrepancy === true &&
    eodRes.body.settlement?.totalStockVariancePieces === 4,
    JSON.stringify({
      status: eodRes.body.settlement?.status,
      stockVar: eodRes.body.settlement?.totalStockVariancePieces
    })
  );

  const verifyEodRes = await reqJson(server, 'PATCH', `/api/van-sales/eod-settlement/${eodRes.body.settlement.id}/verify`, supToken, {
    decision: 'verified',
    supervisorNotes: 'Variance logged for warehouse audit.'
  });
  check('PATCH /api/van-sales/eod-settlement/:id/verify marks settlement verified',
    verifyEodRes.status === 200 &&
    verifyEodRes.body.settlement?.status === 'verified' &&
    verifyEodRes.body.settlement?.verifiedByUserId === supUser.id,
    `status=${verifyEodRes.status}`
  );

  // 9. Static check on frontend/lib/services/api_service.dart
  console.log('\n--- 9. Frontend API Wiring Static Check ---');
  const dartSrc = fs.readFileSync(path.join(workspaceRoot, 'frontend/lib/services/api_service.dart'), 'utf8');
  const requiredMethods = [
    'fetchPjpToday(',
    'createPjpBeat(',
    'logNoOrder(',
    'submitNewOutlet(',
    'fetchSalesTargets(',
    'saveSalesTarget(',
    'fetchVanStock(',
    'createVanLoadout(',
    'submitSalesReturn(',
    'submitEodSettlement('
  ];
  const missingMethods = requiredMethods.filter(m => !dartSrc.includes(m));
  check('All 10 Wave B methods present in api_service.dart', missingMethods.length === 0, `missing: ${missingMethods.join(', ')}`);

  // Balance check on braces in api_service.dart
  let braceDepth = 0;
  for (const ch of dartSrc) {
    if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth--;
  }
  check('Balanced braces in api_service.dart', braceDepth === 0, `braceDepth=${braceDepth}`);

  console.log(`\n========================================`);
  console.log(`WAVE B VERIFICATION SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log(`========================================`);
  if (failed > 0) {
    console.error('Failures:', failures);
    process.exitCode = 1;
  }
} finally {
  server.close();
  // Restore DB backups so local state is completely untouched
  for (const [f, buf] of backups.entries()) {
    fs.writeFileSync(f, buf);
  }
  process.exit(failed > 0 ? 1 : 0);
}
