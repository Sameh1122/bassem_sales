import express from 'express';
import crypto from 'crypto';
import { requireAuth, requireRoles, isAdminRole } from '../middleware/auth.js';
import {
  dbStore,
  ensureSyncStoreFields,
  ensureFreshCloudSync,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';
import {
  canUserAccessChiller,
  getSupervisedAgentIdSet,
  parseNumericValue
} from '../services/chillerHelpers.js';
import { appendBronzeEvent } from '../services/dataLake.js';

const router = express.Router();

const VALID_PAYMENT_METHODS = new Set(['cash', 'bank_transfer', 'cheque', 'check', 'pdc', 'pos_card', 'mobile_wallet']);

function isPdcMethod(rawMethod) {
  const m = (rawMethod ?? '').toString().trim().toLowerCase();
  return m === 'cheque' || m === 'check' || m === 'pdc';
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function findChillerByCode(store, chillerCode) {
  const target = (chillerCode ?? '').toString().trim().toLowerCase();
  if (!target) return null;
  return (store.chillers || []).find(
    c => (c.chiller_code || c.chillerCode || '').toString().trim().toLowerCase() === target
  ) || null;
}

function normalizeAgingBuckets(raw = {}, currentBalance = 0) {
  const b0 = parseNumericValue(raw['0-30'] ?? raw['0_30'] ?? raw.bucket0_30 ?? raw.d0_30);
  const b31 = parseNumericValue(raw['31-60'] ?? raw['31_60'] ?? raw.bucket31_60 ?? raw.d31_60);
  const b61 = parseNumericValue(raw['61-90'] ?? raw['61_90'] ?? raw.bucket61_90 ?? raw.d61_90);
  const b90 = parseNumericValue(raw['90+'] ?? raw.bucket90Plus ?? raw.d90_plus);

  const hasAny = b0 !== null || b31 !== null || b61 !== null || b90 !== null;
  if (!hasAny) {
    return {
      '0-30': round2(Math.max(0, currentBalance)),
      '31-60': 0,
      '61-90': 0,
      '90+': 0
    };
  }
  return {
    '0-30': round2(Math.max(0, b0 ?? 0)),
    '31-60': round2(Math.max(0, b31 ?? 0)),
    '61-90': round2(Math.max(0, b61 ?? 0)),
    '90+': round2(Math.max(0, b90 ?? 0))
  };
}

function computeDsoDays(buckets) {
  const b0 = Number(buckets['0-30']) || 0;
  const b31 = Number(buckets['31-60']) || 0;
  const b61 = Number(buckets['61-90']) || 0;
  const b90 = Number(buckets['90+']) || 0;
  const total = b0 + b31 + b61 + b90;
  if (total <= 0) return 0;
  // Weighted midpoint days across standard DSO aging buckets
  const weighted = b0 * 15 + b31 * 45 + b61 * 75 + b90 * 105;
  return Math.round(weighted / total);
}

function enrichAccount(acc) {
  const creditLimit = round2(Math.max(0, Number(acc.creditLimit) || 0));
  const currentBalance = round2(Math.max(0, Number(acc.currentBalance) || 0));
  const pendingPdcAmount = round2(Math.max(0, Number(acc.pendingPdcAmount) || 0));
  const agingBuckets = normalizeAgingBuckets(acc.agingBuckets || {}, currentBalance);
  const overLimit = creditLimit > 0 ? currentBalance > creditLimit : currentBalance > 0;
  const has90Plus = (agingBuckets['90+'] || 0) > 0;
  const creditHold = acc.manualCreditHold === true || overLimit || has90Plus;
  const availableCredit = round2(Math.max(0, creditLimit - currentBalance));
  const utilizationPct = creditLimit > 0 ? Math.round((currentBalance / creditLimit) * 1000) / 10 : 0;
  const dsoDays = computeDsoDays(agingBuckets);

  return {
    ...acc,
    creditLimit,
    currentBalance,
    pendingPdcAmount,
    availableCredit,
    utilizationPct,
    agingBuckets,
    dsoDays,
    creditHold,
    holdReason: acc.holdReason || acc.creditHoldReason || null,
    bouncedChequeCount: Number(acc.bouncedChequeCount) || 0
  };
}

function applyPaymentToCreditAccount(targetAccount, amount, nowIso) {
  if (!targetAccount) return null;
  const prevBalance = round2(Math.max(0, Number(targetAccount.currentBalance) || 0));
  const newBalance = round2(Math.max(0, prevBalance - amount));
  targetAccount.currentBalance = newBalance;

  // Apply payment to aging buckets oldest-first (90+ -> 61-90 -> 31-60 -> 0-30)
  const buckets = normalizeAgingBuckets(targetAccount.agingBuckets || {}, prevBalance);
  let remaining = amount;
  for (const key of ['90+', '61-90', '31-60', '0-30']) {
    if (remaining <= 0) break;
    const applied = Math.min(buckets[key], remaining);
    buckets[key] = round2(Math.max(0, buckets[key] - applied));
    remaining = round2(Math.max(0, remaining - applied));
  }
  targetAccount.agingBuckets = buckets;
  // Auto-release manual hold only if balance drops to 0 and hold was not from a bounced PDC
  if (newBalance === 0 && targetAccount.manualCreditHold === true && targetAccount.holdReason !== 'PDC_BOUNCED') {
    targetAccount.manualCreditHold = false;
  }
  targetAccount.updatedAt = nowIso;
  return enrichAccount(targetAccount);
}

function invoiceBelongsToCustomer(inv, { customerCode, chillerCode }) {
  if (!inv) return false;
  const cc = (customerCode || '').toString().trim().toLowerCase();
  const ch = (chillerCode || '').toString().trim().toLowerCase();
  const invCc = (inv.customerCode || '').toString().trim().toLowerCase();
  const invCh = (inv.chillerCode || '').toString().trim().toLowerCase();
  if (!cc && !ch) return false;
  if (cc && invCc && invCc !== cc) return false;
  if (ch && invCh && invCh !== ch) return false;
  return Boolean((cc && invCc === cc) || (ch && invCh === ch));
}

function canUserAccessInvoice(inv, user, store) {
  if (!inv || !user) return false;
  if (isAdminRole(user)) return true;
  if (user.role === 'agent') {
    if (user.agentId != null && inv.agentId != null && Number(inv.agentId) === Number(user.agentId)) return true;
    const chiller = findChillerByCode(store, inv.chillerCode);
    return chiller ? canUserAccessChiller(chiller, user, store) : false;
  }
  if (user.role === 'supervisor') {
    const ub = (user.branch || '').toString().trim().toLowerCase();
    const supervised = getSupervisedAgentIdSet(user);
    if (ub && inv.branch && inv.branch.toString().trim().toLowerCase() === ub) return true;
    if (inv.agentId != null && supervised.has(Number(inv.agentId))) return true;
    const chiller = findChillerByCode(store, inv.chillerCode);
    return chiller ? canUserAccessChiller(chiller, user, store) : false;
  }
  return false;
}

function allocatePaymentToInvoices(store, { customerCode, chillerCode, invoiceId, invoiceNumber, allocations, amount, nowIso }) {
  const invoices = store.invoices || [];
  const updated = [];

  const applyToInvoice = (inv, payAmt) => {
    if (!inv || payAmt <= 0) return 0;
    const currentRem = round2(Math.max(0, Number(inv.remainingAmount ?? inv.balanceDue ?? inv.grandTotal) || 0));
    if (currentRem <= 0) return 0;
    const applied = round2(Math.min(currentRem, payAmt));
    inv.paidAmount = round2((Number(inv.paidAmount) || 0) + applied);
    inv.remainingAmount = round2(Math.max(0, currentRem - applied));
    inv.balanceDue = inv.remainingAmount;
    inv.status = inv.remainingAmount <= 0 ? 'paid' : (inv.paidAmount > 0 ? 'partial' : 'open');
    inv.updatedAt = nowIso;
    if (!updated.includes(inv)) updated.push(inv);
    return applied;
  };

  let remaining = round2(Math.max(0, amount));

  if (Array.isArray(allocations) && allocations.length > 0) {
    for (const alloc of allocations) {
      if (remaining <= 0) break;
      const targetId = (alloc?.invoiceId ?? alloc?.invoice_id ?? '').toString().trim();
      const allocAmt = round2(Math.max(0, Number(alloc?.amount) || 0));
      if (!targetId || allocAmt <= 0) continue;
      const inv = invoices.find(i => i.id === targetId || i.invoiceNumber === targetId);
      if (inv && invoiceBelongsToCustomer(inv, { customerCode, chillerCode })) {
        const applied = applyToInvoice(inv, Math.min(allocAmt, remaining));
        remaining = round2(Math.max(0, remaining - applied));
      }
    }
    return updated;
  }

  if (invoiceId) {
    const inv = invoices.find(i => i.id === invoiceId || i.invoiceNumber === invoiceId);
    if (inv && invoiceBelongsToCustomer(inv, { customerCode, chillerCode })) {
      const applied = applyToInvoice(inv, remaining);
      remaining = round2(Math.max(0, remaining - applied));
    }
  } else if (invoiceNumber) {
    const inv = invoices.find(i => (i.invoiceNumber || '').toLowerCase() === invoiceNumber.toLowerCase());
    if (inv && invoiceBelongsToCustomer(inv, { customerCode, chillerCode })) {
      const applied = applyToInvoice(inv, remaining);
      remaining = round2(Math.max(0, remaining - applied));
    }
  }

  // FIFO allocation to remaining open/partial invoices for this customer
  if (remaining > 0 && (customerCode || chillerCode)) {
    const cc = (customerCode || '').toLowerCase();
    const ch = (chillerCode || '').toLowerCase();
    const openInvoices = invoices
      .filter(i => {
        if (i.status === 'paid' || (Number(i.remainingAmount ?? i.balanceDue) || 0) <= 0) return false;
        const matchCc = cc && (i.customerCode || '').toLowerCase() === cc;
        const matchCh = ch && (i.chillerCode || '').toLowerCase() === ch;
        return matchCc || matchCh;
      })
      .sort((a, b) => Date.parse(a.issuedAt || 0) - Date.parse(b.issuedAt || 0));

    for (const inv of openInvoices) {
      if (remaining <= 0) break;
      const applied = applyToInvoice(inv, remaining);
      remaining = round2(Math.max(0, remaining - applied));
    }
  }

  return updated;
}

function enrichInvoice(inv, nowMs = Date.now()) {
  const remainingAmount = round2(Math.max(0, Number(inv.remainingAmount ?? inv.balanceDue ?? inv.grandTotal) || 0));
  const dueMs = inv.dueDate ? Date.parse(inv.dueDate) : null;
  const daysPastDue = (inv.status === 'paid' || remainingAmount <= 0 || !Number.isFinite(dueMs))
    ? 0
    : Math.max(0, Math.floor((nowMs - dueMs) / 86400000));
  return {
    ...inv,
    remainingAmount,
    balanceDue: remainingAmount,
    daysPastDue
  };
}

// GET /api/finance/credit-limits (requireAuth, role-scoped)
router.get('/credit-limits', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  let accounts = (dbStore.credit_accounts || []).map(enrichAccount);

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'supervisor') {
      const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
      const supervised = getSupervisedAgentIdSet(req.user);
      accounts = accounts.filter(a => {
        if (userBranch && (a.branch || '').toLowerCase() === userBranch) return true;
        if (a.agentId != null && supervised.has(Number(a.agentId))) return true;
        const chiller = findChillerByCode(dbStore, a.chillerCode);
        return chiller ? canUserAccessChiller(chiller, req.user, dbStore) : false;
      });
    } else if (req.user.role === 'agent') {
      accounts = accounts.filter(a => {
        if (req.user.agentId != null && Number(a.agentId) === Number(req.user.agentId)) return true;
        const chiller = findChillerByCode(dbStore, a.chillerCode);
        return chiller ? canUserAccessChiller(chiller, req.user, dbStore) : false;
      });
    } else {
      accounts = [];
    }
  }

  const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
  const creditHoldOnly = String(req.query.creditHoldOnly ?? req.query.credit_hold_only ?? '').toLowerCase() === 'true';
  const customerCodeFilter = (req.query.customerCode ?? '').toString().trim().toLowerCase();
  const search = (req.query.search ?? '').toString().trim().toLowerCase();

  if (branchFilter && branchFilter !== 'all') {
    accounts = accounts.filter(a => (a.branch || '').toLowerCase() === branchFilter);
  }
  if (creditHoldOnly) {
    accounts = accounts.filter(a => a.creditHold);
  }
  if (customerCodeFilter) {
    accounts = accounts.filter(a => (a.customerCode || '').toLowerCase() === customerCodeFilter);
  }
  if (search) {
    accounts = accounts.filter(a =>
      (a.customerCode || '').toLowerCase().includes(search) ||
      (a.customerName || '').toLowerCase().includes(search) ||
      (a.chillerCode || '').toLowerCase().includes(search)
    );
  }

  accounts.sort((a, b) => {
    if (a.creditHold !== b.creditHold) return a.creditHold ? -1 : 1;
    return (b.currentBalance || 0) - (a.currentBalance || 0);
  });

  const agingTotals = {
    '0-30': round2(accounts.reduce((s, a) => s + (a.agingBuckets['0-30'] || 0), 0)),
    '31-60': round2(accounts.reduce((s, a) => s + (a.agingBuckets['31-60'] || 0), 0)),
    '61-90': round2(accounts.reduce((s, a) => s + (a.agingBuckets['61-90'] || 0), 0)),
    '90+': round2(accounts.reduce((s, a) => s + (a.agingBuckets['90+'] || 0), 0))
  };

  const totalCreditLimit = round2(accounts.reduce((s, a) => s + a.creditLimit, 0));
  const totalOutstanding = round2(accounts.reduce((s, a) => s + a.currentBalance, 0));
  const creditHoldCount = accounts.filter(a => a.creditHold).length;
  const avgDsoDays = computeDsoDays(agingTotals);

  return res.json({
    success: true,
    total: accounts.length,
    summary: {
      totalAccounts: accounts.length,
      totalCreditLimit,
      totalOutstanding,
      creditHoldCount,
      avgDsoDays,
      agingTotals
    },
    accounts
  });
});

// POST /api/finance/credit-limits
router.post(
  '/credit-limits',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const customerCode = (body.customerCode ?? body.customer_code ?? '').toString().trim();
    const chillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim();
    const chiller = chillerCode ? findChillerByCode(dbStore, chillerCode) : null;
    const customerName = (body.customerName ?? body.customer_name ?? chiller?.customer_name ?? '').toString().trim();
    const branch = (body.branch ?? chiller?.branch ?? req.user.branch ?? 'CE').toString().trim();

    if (!customerCode && !customerName && !chillerCode) {
      return res.status(400).json({
        success: false,
        error: 'customerCode, customerName, or chillerCode is required.'
      });
    }

    const creditLimitNum = parseNumericValue(body.creditLimit ?? body.credit_limit);
    const currentBalanceNum = parseNumericValue(body.currentBalance ?? body.current_balance ?? 0);

    if (creditLimitNum === null || !Number.isFinite(creditLimitNum) || creditLimitNum < 0) {
      return res.status(400).json({
        success: false,
        error: 'creditLimit must be a non-negative number.'
      });
    }
    if (currentBalanceNum === null || !Number.isFinite(currentBalanceNum) || currentBalanceNum < 0) {
      return res.status(400).json({
        success: false,
        error: 'currentBalance must be a non-negative number.'
      });
    }

    const normalizedBuckets = normalizeAgingBuckets(body.agingBuckets ?? body.aging_buckets ?? {}, currentBalanceNum);
    const manualCreditHold = body.creditHold === true || body.manualCreditHold === true;
    const agentId = body.agentId !== undefined && body.agentId !== null ? Number(body.agentId) : null;
    const nowIso = new Date().toISOString();

    const resolvedCustomerCode = customerCode || chillerCode || `CUST-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    let existing = null;
    if (body.id) {
      existing = dbStore.credit_accounts.find(a => a.id === String(body.id));
    } else if (customerCode) {
      existing = dbStore.credit_accounts.find(a => (a.customerCode || '').toLowerCase() === customerCode.toLowerCase());
    } else if (chillerCode) {
      existing = dbStore.credit_accounts.find(a => (a.chillerCode || '').toLowerCase() === chillerCode.toLowerCase());
    }

    let account;
    let statusCode = 201;

    if (existing) {
      if (!isAdminRole(req.user)) {
        const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
        const acctBranch = (existing.branch || '').toString().trim().toLowerCase();
        if (userBranch && acctBranch && userBranch !== acctBranch) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Cannot modify credit limits outside your branch.'
          });
        }
        if (userBranch && branch && branch.toLowerCase() !== userBranch) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Cannot reassign a credit account to another branch.'
          });
        }
      }
      statusCode = 200;
      if (customerName) existing.customerName = customerName;
      if (chillerCode) existing.chillerCode = chillerCode;
      if (branch) existing.branch = branch;
      if (agentId !== null && Number.isFinite(agentId)) existing.agentId = agentId;
      existing.creditLimit = round2(creditLimitNum);
      existing.currentBalance = round2(currentBalanceNum);
      existing.agingBuckets = normalizedBuckets;
      if (body.creditHold !== undefined || body.manualCreditHold !== undefined) {
        existing.manualCreditHold = manualCreditHold;
      }
      existing.updatedAt = nowIso;
      existing.updatedBy = req.user.name || req.user.username || req.user.email;
      account = enrichAccount(existing);
    } else {
      if (!isAdminRole(req.user)) {
        const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
        if (userBranch && branch && branch.toLowerCase() !== userBranch) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Cannot create credit accounts outside your branch.'
          });
        }
      }
      const record = {
        id: `crd_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        customerCode: resolvedCustomerCode,
        customerName: customerName || resolvedCustomerCode,
        chillerCode: chillerCode || null,
        branch,
        agentId: agentId !== null && Number.isFinite(agentId) ? agentId : null,
        creditLimit: round2(creditLimitNum),
        currentBalance: round2(currentBalanceNum),
        agingBuckets: normalizedBuckets,
        manualCreditHold,
        createdBy: req.user.name || req.user.username || req.user.email,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      dbStore.credit_accounts.push(record);
      account = enrichAccount(record);
    }

    appendBronzeEvent(
      dbStore,
      'credit_limit_event',
      {
        accountId: account.id,
        customerCode: account.customerCode,
        customerName: account.customerName,
        branch: account.branch,
        creditLimit: account.creditLimit,
        currentBalance: account.currentBalance,
        creditHold: account.creditHold,
        dsoDays: account.dsoDays
      },
      req.user,
      { source: 'api/finance/credit-limits' }
    );

    req.auditEvent.category = 'finance';
    req.auditEvent.action = statusCode === 201 ? 'Credit Limit Created' : 'Credit Limit Updated';
    req.auditEvent.details = `Account ${account.customerCode}: limit=${account.creditLimit}, balance=${account.currentBalance}, hold=${account.creditHold}`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(statusCode).json({
      success: true,
      account
    });
  }
);

// POST /api/finance/collections
router.post(
  '/collections',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const accountId = (body.accountId ?? body.account_id ?? '').toString().trim();
    const customerCode = (body.customerCode ?? body.customer_code ?? '').toString().trim();
    const chillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim();
    const invoiceId = (body.invoiceId ?? body.invoice_id ?? '').toString().trim() || null;
    const allocations = Array.isArray(body.allocations) ? body.allocations : null;
    const rawInvoiceNumber = (body.invoiceNumber ?? body.invoice_number ?? '').toString().trim();
    const amountNum = parseNumericValue(body.amount);
    const rawMethod = (body.paymentMethod ?? body.payment_method ?? 'cash').toString().trim().toLowerCase();
    const isPdc = isPdcMethod(rawMethod);
    const paymentMethod = isPdc ? 'cheque' : (VALID_PAYMENT_METHODS.has(rawMethod) ? rawMethod : 'cash');
    const receiptNumber = (body.receiptNumber ?? body.receipt_number ?? '').toString().trim() || `RCP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const notes = (body.notes ?? '').toString().trim() || null;

    const chequeNumber = (body.chequeNumber ?? body.cheque_number ?? '').toString().trim();
    const bankName = (body.bankName ?? body.bank_name ?? '').toString().trim();
    const maturityDate = (body.maturityDate ?? body.maturity_date ?? '').toString().trim();

    if (!accountId && !customerCode && !chillerCode) {
      return res.status(400).json({
        success: false,
        error: 'accountId, customerCode, or chillerCode is required.'
      });
    }
    if (amountNum === null || !Number.isFinite(amountNum) || amountNum <= 0) {
      return res.status(400).json({
        success: false,
        error: 'amount must be a positive number.'
      });
    }
    if (isPdc && (!chequeNumber || !bankName || !maturityDate)) {
      return res.status(400).json({
        success: false,
        error: 'chequeNumber, bankName, and maturityDate are required for cheque/PDC payments.'
      });
    }

    // Locate credit account if present
    let targetAccount = null;
    if (accountId) {
      targetAccount = dbStore.credit_accounts.find(a => a.id === accountId) || null;
    } else if (customerCode) {
      targetAccount = dbStore.credit_accounts.find(a => (a.customerCode || '').toLowerCase() === customerCode.toLowerCase()) || null;
    } else if (chillerCode) {
      targetAccount = dbStore.credit_accounts.find(a => (a.chillerCode || '').toLowerCase() === chillerCode.toLowerCase()) || null;
    }

    const resolvedChillerCode = chillerCode || targetAccount?.chillerCode || '';
    const chiller = resolvedChillerCode ? findChillerByCode(dbStore, resolvedChillerCode) : null;
    // Authoritative branch comes from targetAccount/chiller first so client body.branch cannot spoof scoping
    const resolvedBranch = (targetAccount?.branch ?? chiller?.branch ?? body.branch ?? req.user.branch ?? '').toString().trim();
    const resolvedCustomerCode = targetAccount?.customerCode || customerCode || resolvedChillerCode;
    const resolvedCustomerName = (body.customerName ?? body.customer_name ?? targetAccount?.customerName ?? chiller?.customer_name ?? resolvedCustomerCode).toString().trim();

    // Territory scoping for agents & supervisors
    if (!isAdminRole(req.user)) {
      if (req.user.role === 'agent') {
        const ownsViaAgentId =
          targetAccount &&
          req.user.agentId != null &&
          targetAccount.agentId != null &&
          Number(targetAccount.agentId) === Number(req.user.agentId);
        const ownsViaChiller = chiller ? canUserAccessChiller(chiller, req.user, dbStore) : false;
        if (!ownsViaAgentId && !ownsViaChiller) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Outlet is outside your assigned territory.'
          });
        }
      } else if (req.user.role === 'supervisor') {
        const ub = (req.user.branch || '').toString().trim().toLowerCase();
        const supervised = getSupervisedAgentIdSet(req.user);
        const inBranch = !ub || !resolvedBranch || resolvedBranch.toLowerCase() === ub;
        const inTeam = targetAccount?.agentId != null && supervised.has(Number(targetAccount.agentId));
        const inChiller = chiller ? canUserAccessChiller(chiller, req.user, dbStore) : false;
        if (!inBranch && !inTeam && !inChiller) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Outlet is outside your supervised branch.'
          });
        }
      }
    }

    const amount = round2(amountNum);
    const nowIso = new Date().toISOString();

    // Validate explicit allocations[] sum & cross-customer/cross-territory ownership
    if (Array.isArray(allocations) && allocations.length > 0) {
      let allocTotal = 0;
      for (const alloc of allocations) {
        const targetId = (alloc?.invoiceId ?? alloc?.invoice_id ?? '').toString().trim();
        const allocAmtNum = parseNumericValue(alloc?.amount);
        if (!targetId || allocAmtNum === null || !Number.isFinite(allocAmtNum) || allocAmtNum <= 0) {
          return res.status(400).json({
            success: false,
            error: 'Each allocation entry must include a valid invoiceId and a positive amount (> 0).'
          });
        }
        allocTotal = round2(allocTotal + round2(allocAmtNum));
      }
      if (allocTotal > amount) {
        return res.status(400).json({
          success: false,
          error: `Total allocated amount (${allocTotal}) exceeds collection amount (${amount}).`
        });
      }
      for (const alloc of allocations) {
        const targetId = (alloc?.invoiceId ?? alloc?.invoice_id ?? '').toString().trim();
        const inv = (dbStore.invoices || []).find(i => i.id === targetId || i.invoiceNumber === targetId);
        if (!inv) {
          return res.status(404).json({
            success: false,
            error: `Allocated invoice '${targetId}' not found.`
          });
        }
        if (
          !invoiceBelongsToCustomer(inv, { customerCode: resolvedCustomerCode, chillerCode: resolvedChillerCode }) ||
          !canUserAccessInvoice(inv, req.user, dbStore)
        ) {
          return res.status(403).json({
            success: false,
            error: `Access forbidden. Invoice '${inv.invoiceNumber || inv.id}' does not belong to this customer or your territory.`
          });
        }
      }
    }

    const matchedInv = invoiceId
      ? (dbStore.invoices || []).find(i => i.id === invoiceId || i.invoiceNumber === invoiceId)
      : (rawInvoiceNumber ? (dbStore.invoices || []).find(i => (i.invoiceNumber || '').toLowerCase() === rawInvoiceNumber.toLowerCase()) : null);

    if (matchedInv) {
      if (
        !invoiceBelongsToCustomer(matchedInv, { customerCode: resolvedCustomerCode, chillerCode: resolvedChillerCode }) ||
        !canUserAccessInvoice(matchedInv, req.user, dbStore)
      ) {
        return res.status(403).json({
          success: false,
          error: `Access forbidden. Invoice '${matchedInv.invoiceNumber || matchedInv.id}' does not belong to this customer or your territory.`
        });
      }
    }

    const invoiceNumber = rawInvoiceNumber || matchedInv?.invoiceNumber || `INV-${Date.now().toString().slice(-6)}`;

    let updatedAccount = null;
    let updatedInvoices = [];
    let chequeRecord = null;
    const collectionId = `col_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;

    if (isPdc) {
      // PDC Ledger Invariant: pending PDC increments pendingPdcAmount WITHOUT reducing currentBalance or invoice balances
      if (targetAccount) {
        targetAccount.pendingPdcAmount = round2((Number(targetAccount.pendingPdcAmount) || 0) + amount);
        targetAccount.updatedAt = nowIso;
        updatedAccount = enrichAccount(targetAccount);
      }

      chequeRecord = {
        id: `pdc_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        collectionId,
        accountId: targetAccount?.id || null,
        customerCode: resolvedCustomerCode,
        customerName: resolvedCustomerName,
        chillerCode: resolvedChillerCode || null,
        branch: resolvedBranch,
        invoiceId: matchedInv?.id || invoiceId,
        invoiceNumber,
        allocations,
        chequeNumber,
        bankName,
        maturityDate,
        amount,
        status: 'pending',
        collectedByUserId: req.user.id,
        collectedByAgentId: req.user.agentId ?? null,
        collectedByName: req.user.name || req.user.username || req.user.email,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      dbStore.pdc_cheques.push(chequeRecord);
    } else {
      if (targetAccount) {
        updatedAccount = applyPaymentToCreditAccount(targetAccount, amount, nowIso);
      }
      updatedInvoices = allocatePaymentToInvoices(dbStore, {
        customerCode: resolvedCustomerCode,
        chillerCode: resolvedChillerCode,
        invoiceId: matchedInv?.id || invoiceId,
        invoiceNumber: rawInvoiceNumber || matchedInv?.invoiceNumber || null,
        allocations,
        amount,
        nowIso
      });
    }

    const collection = {
      id: collectionId,
      accountId: targetAccount?.id || null,
      customerCode: resolvedCustomerCode,
      customerName: resolvedCustomerName,
      chillerCode: resolvedChillerCode || null,
      branch: resolvedBranch,
      invoiceId: matchedInv?.id || invoiceId,
      invoiceNumber,
      receiptNumber,
      amount,
      paymentMethod,
      ...(isPdc ? {
        pdcStatus: 'pending',
        chequeId: chequeRecord.id,
        chequeNumber,
        bankName,
        maturityDate
      } : {}),
      notes,
      collectedByUserId: req.user.id,
      collectedByAgentId: req.user.agentId ?? null,
      collectedByName: req.user.name || req.user.username || req.user.email,
      balanceAfter: updatedAccount ? updatedAccount.currentBalance : null,
      createdAt: nowIso
    };

    dbStore.collections.push(collection);

    appendBronzeEvent(
      dbStore,
      'collection_event',
      {
        collectionId: collection.id,
        accountId: collection.accountId,
        customerCode: collection.customerCode,
        chillerCode: collection.chillerCode,
        branch: collection.branch,
        invoiceNumber: collection.invoiceNumber,
        receiptNumber: collection.receiptNumber,
        amount: collection.amount,
        paymentMethod: collection.paymentMethod,
        pdcStatus: isPdc ? 'pending' : null,
        chequeId: chequeRecord?.id || null,
        balanceAfter: collection.balanceAfter
      },
      req.user,
      {
        source: 'api/finance/collections',
        idempotencyKey: `collection_${collection.id}`
      }
    );

    req.auditEvent.category = 'finance';
    req.auditEvent.action = isPdc ? 'PDC Cheque Recorded (Pending)' : 'Collection Recorded';
    req.auditEvent.details = `Collected ${collection.amount} (${collection.paymentMethod}) for ${collection.customerCode} (Receipt ${collection.receiptNumber})`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      collection,
      ...(chequeRecord ? { cheque: chequeRecord } : {}),
      updatedAccount,
      updatedInvoices
    });
  }
);

// GET /api/finance/collections
router.get(
  '/collections',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    let list = [...(dbStore.collections || [])];

    if (!isAdminRole(req.user)) {
      if (req.user.role === 'agent') {
        list = list.filter(
          c =>
            Number(c.collectedByUserId) === Number(req.user.id) ||
            (req.user.agentId != null && Number(c.collectedByAgentId) === Number(req.user.agentId))
        );
      } else if (req.user.role === 'supervisor') {
        const ub = (req.user.branch || '').toString().trim().toLowerCase();
        const supervised = getSupervisedAgentIdSet(req.user);
        list = list.filter(
          c =>
            (ub && (c.branch || '').toLowerCase() === ub) ||
            (c.collectedByAgentId != null && supervised.has(Number(c.collectedByAgentId))) ||
            Number(c.collectedByUserId) === Number(req.user.id)
        );
      }
    }

    const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
    const customerCodeFilter = (req.query.customerCode ?? '').toString().trim().toLowerCase();
    const methodFilter = (req.query.paymentMethod ?? '').toString().trim().toLowerCase();

    if (branchFilter && branchFilter !== 'all') {
      list = list.filter(c => (c.branch || '').toLowerCase() === branchFilter);
    }
    if (customerCodeFilter) {
      list = list.filter(c => (c.customerCode || '').toLowerCase() === customerCodeFilter);
    }
    if (methodFilter && methodFilter !== 'all') {
      list = list.filter(c => (c.paymentMethod || '').toLowerCase() === methodFilter);
    }

    list.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

    const totalCollected = round2(list.reduce((s, c) => s + (Number(c.amount) || 0), 0));

    return res.json({
      success: true,
      total: list.length,
      summary: {
        totalCollected,
        count: list.length
      },
      collections: list
    });
  }
);

// GET /api/finance/invoices (requireAuth, territory-scoped)
router.get(
  '/invoices',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const nowMs = Date.now();
    let list = (dbStore.invoices || []).map(inv => enrichInvoice(inv, nowMs));

    if (!isAdminRole(req.user)) {
      if (req.user.role === 'agent') {
        list = list.filter(inv => {
          if (req.user.agentId != null && Number(inv.agentId) === Number(req.user.agentId)) return true;
          const chiller = findChillerByCode(dbStore, inv.chillerCode);
          return chiller ? canUserAccessChiller(chiller, req.user, dbStore) : false;
        });
      } else if (req.user.role === 'supervisor') {
        const ub = (req.user.branch || '').toString().trim().toLowerCase();
        const supervised = getSupervisedAgentIdSet(req.user);
        list = list.filter(inv => {
          if (ub && (inv.branch || '').toLowerCase() === ub) return true;
          if (inv.agentId != null && supervised.has(Number(inv.agentId))) return true;
          const chiller = findChillerByCode(dbStore, inv.chillerCode);
          return chiller ? canUserAccessChiller(chiller, req.user, dbStore) : false;
        });
      }
    }

    const statusFilter = (req.query.status ?? '').toString().trim().toLowerCase();
    const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
    const customerCodeFilter = (req.query.customerCode ?? '').toString().trim().toLowerCase();
    const chillerCodeFilter = (req.query.chillerCode ?? '').toString().trim().toLowerCase();

    if (statusFilter && statusFilter !== 'all') {
      list = list.filter(inv => (inv.status || '').toLowerCase() === statusFilter);
    }
    if (branchFilter && branchFilter !== 'all') {
      list = list.filter(inv => (inv.branch || '').toLowerCase() === branchFilter);
    }
    if (customerCodeFilter) {
      list = list.filter(inv => (inv.customerCode || '').toLowerCase() === customerCodeFilter);
    }
    if (chillerCodeFilter) {
      list = list.filter(inv => (inv.chillerCode || '').toLowerCase() === chillerCodeFilter);
    }

    list.sort((a, b) => Date.parse(b.issuedAt || 0) - Date.parse(a.issuedAt || 0));

    const openCount = list.filter(i => i.status === 'open').length;
    const partialCount = list.filter(i => i.status === 'partial').length;
    const paidCount = list.filter(i => i.status === 'paid').length;
    const totalRemaining = round2(list.reduce((s, i) => s + (Number(i.remainingAmount) || 0), 0));
    const totalInvoiced = round2(list.reduce((s, i) => s + (Number(i.grandTotal) || 0), 0));

    return res.json({
      success: true,
      total: list.length,
      summary: {
        openCount,
        partialCount,
        paidCount,
        totalRemaining,
        totalInvoiced
      },
      invoices: list
    });
  }
);

// GET /api/finance/cheques (requireAuth, territory-scoped)
router.get(
  '/cheques',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    let list = [...(dbStore.pdc_cheques || [])];

    if (!isAdminRole(req.user)) {
      if (req.user.role === 'agent') {
        list = list.filter(c =>
          Number(c.collectedByUserId) === Number(req.user.id) ||
          (req.user.agentId != null && Number(c.collectedByAgentId) === Number(req.user.agentId))
        );
      } else if (req.user.role === 'supervisor') {
        const ub = (req.user.branch || '').toString().trim().toLowerCase();
        const supervised = getSupervisedAgentIdSet(req.user);
        list = list.filter(c =>
          (ub && (c.branch || '').toLowerCase() === ub) ||
          (c.collectedByAgentId != null && supervised.has(Number(c.collectedByAgentId))) ||
          Number(c.collectedByUserId) === Number(req.user.id)
        );
      }
    }

    const statusFilter = (req.query.status ?? '').toString().trim().toLowerCase();
    const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
    const customerCodeFilter = (req.query.customerCode ?? '').toString().trim().toLowerCase();
    const chillerCodeFilter = (req.query.chillerCode ?? '').toString().trim().toLowerCase();

    if (statusFilter && statusFilter !== 'all') {
      list = list.filter(c => (c.status || '').toLowerCase() === statusFilter);
    }
    if (branchFilter && branchFilter !== 'all') {
      list = list.filter(c => (c.branch || '').toLowerCase() === branchFilter);
    }
    if (customerCodeFilter) {
      list = list.filter(c => (c.customerCode || '').toLowerCase() === customerCodeFilter);
    }
    if (chillerCodeFilter) {
      list = list.filter(c => (c.chillerCode || '').toLowerCase() === chillerCodeFilter);
    }

    list.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

    const pendingList = list.filter(c => c.status === 'pending');
    const summary = {
      pendingCount: pendingList.length,
      pendingAmount: round2(pendingList.reduce((s, c) => s + (Number(c.amount) || 0), 0)),
      clearedCount: list.filter(c => c.status === 'cleared').length,
      bouncedCount: list.filter(c => c.status === 'bounced').length
    };

    return res.json({
      success: true,
      total: list.length,
      summary,
      cheques: list
    });
  }
);

async function handlePdcStatusTransition(req, res) {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const id = (req.params.id ?? '').toString().trim();
  const nextStatus = (req.body?.status ?? '').toString().trim().toLowerCase();
  const reason = (req.body?.reason ?? '').toString().trim() || null;

  if (nextStatus !== 'cleared' && nextStatus !== 'bounced') {
    return res.status(400).json({
      success: false,
      error: "status must be 'cleared' or 'bounced'."
    });
  }

  const cheque = (dbStore.pdc_cheques || []).find(c => c.id === id || c.collectionId === id);
  if (!cheque) {
    return res.status(404).json({
      success: false,
      error: `PDC cheque '${id}' not found.`
    });
  }

  if (!isAdminRole(req.user) && req.user.role === 'supervisor') {
    const ub = (req.user.branch || '').toString().trim().toLowerCase();
    const cb = (cheque.branch || '').toString().trim().toLowerCase();
    if (ub && cb && ub !== cb) {
      return res.status(403).json({
        success: false,
        error: 'Access forbidden. Cannot update PDC cheques outside your branch.'
      });
    }
  }

  if (cheque.status === 'cleared' || cheque.status === 'bounced') {
    return res.status(409).json({
      success: false,
      code: 'PDC_STATE_TERMINAL',
      errorCode: 'PDC_STATE_TERMINAL',
      error: `PDC cheque '${cheque.chequeNumber}' is already in terminal state '${cheque.status}'.`
    });
  }

  const nowIso = new Date().toISOString();
  const targetAccount = cheque.accountId
    ? dbStore.credit_accounts.find(a => a.id === cheque.accountId)
    : dbStore.credit_accounts.find(
        a =>
          (cheque.customerCode && (a.customerCode || '').toLowerCase() === cheque.customerCode.toLowerCase()) ||
          (cheque.chillerCode && (a.chillerCode || '').toLowerCase() === cheque.chillerCode.toLowerCase())
      );

  const linkedCollection = (dbStore.collections || []).find(c => c.id === cheque.collectionId);
  const amount = round2(Math.max(0, Number(cheque.amount) || 0));
  let updatedAccount = null;
  let updatedInvoices = [];

  if (nextStatus === 'cleared') {
    cheque.status = 'cleared';
    cheque.clearedAt = nowIso;
    cheque.updatedAt = nowIso;
    cheque.updatedByUserId = req.user.id;
    if (linkedCollection) linkedCollection.pdcStatus = 'cleared';

    if (targetAccount) {
      targetAccount.pendingPdcAmount = round2(Math.max(0, (Number(targetAccount.pendingPdcAmount) || 0) - amount));
      updatedAccount = applyPaymentToCreditAccount(targetAccount, amount, nowIso);
    }

    updatedInvoices = allocatePaymentToInvoices(dbStore, {
      customerCode: cheque.customerCode,
      chillerCode: cheque.chillerCode,
      invoiceId: cheque.invoiceId,
      invoiceNumber: cheque.invoiceNumber,
      allocations: cheque.allocations,
      amount,
      nowIso
    });

    if (linkedCollection && updatedAccount) {
      linkedCollection.balanceAfter = updatedAccount.currentBalance;
    }

    appendBronzeEvent(
      dbStore,
      'pdc_cleared',
      {
        chequeId: cheque.id,
        chequeNumber: cheque.chequeNumber,
        collectionId: cheque.collectionId,
        customerCode: cheque.customerCode,
        chillerCode: cheque.chillerCode,
        branch: cheque.branch,
        amount,
        balanceAfter: updatedAccount?.currentBalance ?? null
      },
      req.user,
      { source: 'api/finance/cheques' }
    );

    req.auditEvent.category = 'finance';
    req.auditEvent.action = 'PDC Cheque Cleared';
    req.auditEvent.details = `PDC ${cheque.chequeNumber} (${amount} EGP) cleared for ${cheque.customerCode}`;
  } else {
    // pending -> bounced: AUTO-FREEZE customer credit account!
    cheque.status = 'bounced';
    cheque.bouncedAt = nowIso;
    cheque.bounceReason = reason || 'Cheque returned unpaid';
    cheque.updatedAt = nowIso;
    cheque.updatedByUserId = req.user.id;
    if (linkedCollection) linkedCollection.pdcStatus = 'bounced';

    if (targetAccount) {
      targetAccount.pendingPdcAmount = round2(Math.max(0, (Number(targetAccount.pendingPdcAmount) || 0) - amount));
      targetAccount.manualCreditHold = true;
      targetAccount.holdReason = 'PDC_BOUNCED';
      targetAccount.creditHoldReason = 'PDC_BOUNCED';
      targetAccount.bouncedChequeCount = (Number(targetAccount.bouncedChequeCount) || 0) + 1;
      targetAccount.updatedAt = nowIso;
      updatedAccount = enrichAccount(targetAccount);
    }

    appendBronzeEvent(
      dbStore,
      'pdc_bounced',
      {
        action: 'pdc_bounced_auto_freeze',
        chequeId: cheque.id,
        chequeNumber: cheque.chequeNumber,
        bankName: cheque.bankName,
        collectionId: cheque.collectionId,
        customerCode: cheque.customerCode,
        chillerCode: cheque.chillerCode,
        branch: cheque.branch,
        amount,
        bounceReason: cheque.bounceReason,
        manualCreditHold: true,
        holdReason: 'PDC_BOUNCED'
      },
      req.user,
      { source: 'api/finance/cheques' }
    );

    req.auditEvent.category = 'finance';
    req.auditEvent.action = 'PDC Cheque Bounced (Auto-Freeze)';
    req.auditEvent.details = `PDC ${cheque.chequeNumber} (${amount} EGP) bounced for ${cheque.customerCode}; account auto-frozen (PDC_BOUNCED).`;
  }

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  return res.json({
    success: true,
    cheque,
    updatedAccount,
    updatedInvoices
  });
}

router.post(
  '/cheques/:id/status',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  handlePdcStatusTransition
);

router.patch(
  '/collections/:id/pdc-status',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  handlePdcStatusTransition
);

export default router;
