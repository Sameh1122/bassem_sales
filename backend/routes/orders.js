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
import {
  round2,
  normalizeChannel,
  evaluateCartPricing,
  buildEgyptEtaTlvQr,
  generateInvoiceNumber,
  generateEtaUuid,
  DEFAULT_SELLER_NAME,
  DEFAULT_SELLER_TRN
} from '../services/pricingEngine.js';
import {
  checkVanStockAvailability,
  deductVanStockForOrder
} from '../services/vanStockService.js';

const router = express.Router();

function canSupervisorManageAgent(store, user, agentId) {
  if (isAdminRole(user)) return true;
  if (!user || user.role !== 'supervisor') return false;
  const numId = Number(agentId);
  if (!Number.isFinite(numId) || numId <= 0) return false;
  const supervised = getSupervisedAgentIdSet(user);
  if (supervised.has(numId)) return true;
  const agentObj = (store.agents || []).find(a => Number(a.id) === numId) ||
    (store.users || []).find(u => Number(u.agent_id) === numId);
  if (!agentObj) return false;
  const uBranch = (user.branch || '').toString().trim().toLowerCase();
  const aBranch = (agentObj.branch || '').toString().trim().toLowerCase();
  return Boolean(uBranch && aBranch && aBranch === uBranch);
}

function findChillerByCode(store, chillerCode) {
  const target = (chillerCode ?? '').toString().trim().toLowerCase();
  if (!target) return null;
  return (store.chillers || []).find(
    c => (c.chiller_code || c.chillerCode || '').toString().trim().toLowerCase() === target
  ) || null;
}

function findCreditAccount(store, { customerCode, chillerCode, customerName }) {
  const accounts = store.credit_accounts || [];
  const cc = (customerCode ?? '').toString().trim().toLowerCase();
  const ch = (chillerCode ?? '').toString().trim().toLowerCase();
  const cn = (customerName ?? '').toString().trim().toLowerCase();

  if (cc) {
    const byCustomer = accounts.find(a => (a.customerCode || '').toString().trim().toLowerCase() === cc);
    if (byCustomer) return byCustomer;
  }
  if (ch) {
    const byChiller = accounts.find(
      a => (a.chillerCode || '').toString().trim().toLowerCase() === ch ||
           (a.customerCode || '').toString().trim().toLowerCase() === ch
    );
    if (byChiller) return byChiller;
  }
  if (cn) {
    const byName = accounts.find(a => (a.customerName || '').toString().trim().toLowerCase() === cn);
    if (byName) return byName;
  }
  return null;
}

function validatePriceOverrideApproval(store, approvalId, { chillerCode, nowMs }) {
  const apr = (store.approval_requests || []).find(a => a.id === approvalId);
  if (!apr) return { valid: false, reason: 'Price override approval request not found.' };
  if (apr.requestType !== 'price_override') return { valid: false, reason: 'Approval request is not of type price_override.' };
  if (apr.status !== 'approved') return { valid: false, reason: `Approval request status is '${apr.status}', not 'approved'.` };
  if (apr.consumedAt || apr.consumedByOrderId) return { valid: false, reason: 'Price override approval has already been consumed.' };
  if (apr.expiresAt && Number.isFinite(Date.parse(apr.expiresAt)) && Date.parse(apr.expiresAt) <= nowMs) {
    return { valid: false, reason: 'Price override approval has expired.' };
  }

  const meta = apr.entityMeta || {};
  if (meta.chillerCode && chillerCode && meta.chillerCode.toString().trim().toLowerCase() !== chillerCode.toLowerCase()) {
    return { valid: false, reason: 'Price override approval does not match this outlet/chillerCode.' };
  }

  const overrideMap = new Map();
  if (meta.skuCode && Number.isFinite(Number(meta.approvedUnitPrice)) && Number(meta.approvedUnitPrice) >= 0) {
    overrideMap.set(meta.skuCode.toString().trim().toLowerCase(), round2(meta.approvedUnitPrice));
  }
  if (Array.isArray(meta.items)) {
    for (const it of meta.items) {
      if (it?.skuCode && Number.isFinite(Number(it.approvedUnitPrice)) && Number(it.approvedUnitPrice) >= 0) {
        overrideMap.set(it.skuCode.toString().trim().toLowerCase(), round2(it.approvedUnitPrice));
      }
    }
  }

  return { valid: true, approval: apr, overrideMap };
}

function validateCreditHoldReleaseApproval(store, approvalId, { chillerCode, customerCode, grandTotal, nowMs }) {
  const apr = (store.approval_requests || []).find(a => a.id === approvalId);
  if (!apr) return { valid: false, reason: 'Credit hold release approval not found.' };
  if (apr.requestType !== 'credit_hold_release') return { valid: false, reason: 'Approval request is not of type credit_hold_release.' };
  if (apr.status !== 'approved') return { valid: false, reason: `Approval request status is '${apr.status}', not 'approved'.` };
  if (apr.consumedAt || apr.consumedByOrderId) return { valid: false, reason: 'Credit hold release approval has already been consumed.' };
  if (apr.expiresAt && Number.isFinite(Date.parse(apr.expiresAt)) && Date.parse(apr.expiresAt) <= nowMs) {
    return { valid: false, reason: 'Credit hold release approval has expired.' };
  }

  const meta = apr.entityMeta || {};
  if (meta.chillerCode && chillerCode && meta.chillerCode.toString().trim().toLowerCase() !== chillerCode.toLowerCase()) {
    return { valid: false, reason: 'Credit hold release approval does not match this chillerCode.' };
  }
  if (meta.customerCode && customerCode && meta.customerCode.toString().trim().toLowerCase() !== customerCode.toLowerCase()) {
    return { valid: false, reason: 'Credit hold release approval does not match this customerCode.' };
  }
  const maxApproved = parseNumericValue(meta.approvedMaxOrderAmount);
  if (maxApproved !== null && maxApproved > 0 && grandTotal > maxApproved) {
    return { valid: false, reason: `Order total (${grandTotal}) exceeds approved max release amount (${maxApproved}).` };
  }

  return { valid: true, approval: apr };
}

router.post(
  '/',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'agent'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const cleanChillerCode = (body.chillerCode ?? body.chiller_code ?? '').toString().trim();
    if (!cleanChillerCode) {
      return res.status(400).json({
        success: false,
        error: 'chillerCode is required.'
      });
    }

    if (body.items !== undefined && !Array.isArray(body.items)) {
      return res.status(400).json({
        success: false,
        error: 'items must be an array.'
      });
    }

    const rawOos = body.oosSkus ?? body.oos_skus;
    if (rawOos !== undefined && !Array.isArray(rawOos)) {
      return res.status(400).json({
        success: false,
        error: 'oosSkus must be an array.'
      });
    }

    const chiller = findChillerByCode(dbStore, cleanChillerCode);
    const cleanCustomerCode = (body.customerCode ?? body.customer_code ?? chiller?.customer_code ?? chiller?.raw_data?.['Customer Code'] ?? '').toString().trim();
    const cleanCustomerName = (body.customerName ?? body.customer_name ?? chiller?.customer_name ?? '').toString().trim();
    const cleanBranch = (body.branch ?? chiller?.branch ?? req.user.branch ?? '').toString().trim();
    const channel = normalizeChannel(body.channel ?? chiller?.customer_type ?? 'traditional_trade');
    const paymentTerms = (body.paymentTerms ?? body.payment_terms ?? 'credit').toString().trim().toLowerCase();

    const accessTarget = chiller || {
      chiller_code: cleanChillerCode,
      customer_name: cleanCustomerName,
      branch: cleanBranch
    };

    if (!canUserAccessChiller(accessTarget, req.user, dbStore)) {
      return res.status(403).json({
        success: false,
        error: 'Access forbidden. Chiller is outside your assigned territory.'
      });
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    for (const item of rawItems) {
      const parsedQty = Number(parseNumericValue(item?.qty ?? item?.quantity));
      if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
        return res.status(400).json({
          success: false,
          error: 'Each order item must have a positive quantity (qty > 0).'
        });
      }
    }

    const posmRaw = body.posmCompliant ?? body.posm_compliant;
    const posmCompliant = posmRaw === undefined ? true : Boolean(posmRaw);
    const now = new Date();
    const nowMs = now.getTime();
    const nowIso = now.toISOString();

    // Validate optional price override approval token
    const priceOverrideApprovalId = (body.priceOverrideApprovalId ?? body.price_override_approval_id ?? '').toString().trim();
    let priceOverrideApproval = null;
    let priceOverrideMap = null;
    if (priceOverrideApprovalId) {
      const check = validatePriceOverrideApproval(dbStore, priceOverrideApprovalId, {
        chillerCode: cleanChillerCode,
        nowMs
      });
      if (!check.valid) {
        return res.status(403).json({
          success: false,
          code: 'PRICE_OVERRIDE_INVALID',
          errorCode: 'PRICE_OVERRIDE_INVALID',
          error: check.reason
        });
      }
      priceOverrideApproval = check.approval;
      priceOverrideMap = check.overrideMap;
    }

    // Server-authoritative pricing & promo engine
    let pricing = null;
    if (rawItems.length > 0) {
      // SPR-38: enforceCatalog: false is restricted to Admin roles only
      const enforceCatalog = !isAdminRole(req.user) ? true : body.enforceCatalog !== false;
      const catalogSkuSet = new Set((dbStore.sku_master || []).map(s => (s.skuCode || '').toLowerCase()));
      const hasCatalogSku = rawItems.some(it => {
        const code = (it?.skuCode ?? it?.sku_code ?? it?.sku ?? '').toString().trim().toLowerCase();
        return catalogSkuSet.has(code);
      });

      if (enforceCatalog || hasCatalogSku) {
        pricing = evaluateCartPricing(dbStore, {
          channel,
          branch: cleanBranch || 'ALL',
          items: rawItems,
          posmCompliant,
          priceOverrideMap,
          nowMs
        });
        if (pricing.error) {
          return res.status(pricing.statusCode || 400).json({
            success: false,
            error: pricing.error
          });
        }
      } else {
        // Explicit enforceCatalog: false with non-catalog legacy items
        const legacyItems = rawItems.map(item => {
          const skuCode = (item?.skuCode ?? item?.sku_code ?? item?.sku ?? '').toString().trim();
          const skuName = (item?.skuName ?? item?.sku_name ?? item?.name ?? skuCode).toString().trim();
          const qty = Number(parseNumericValue(item?.qty ?? item?.quantity));
          const unitPrice = Math.max(0, Number(parseNumericValue(item?.unitPrice ?? item?.unit_price ?? item?.price) ?? 0));
          return {
            skuCode,
            skuName,
            uom: 'case',
            qty,
            unitPrice: round2(unitPrice),
            lineTotal: round2(qty * unitPrice),
            isFoc: false
          };
        });
        const subtotal = round2(legacyItems.reduce((s, i) => s + i.lineTotal, 0));
        pricing = {
          channel,
          currency: 'EGP',
          priceListId: null,
          paymentTermsDays: 14,
          items: legacyItems,
          lineCount: legacyItems.length,
          totalCases: round2(legacyItems.reduce((s, i) => s + i.qty, 0)),
          grossAmount: subtotal,
          onInvoiceDiscount: 0,
          promoDiscount: 0,
          focValue: 0,
          netSalesValue: subtotal,
          netBeforeTax: subtotal,
          vatAmount: 0,
          grandTotal: subtotal,
          totalAmount: subtotal,
          totalCogs: 0,
          grossMargin: subtotal,
          grossMarginPct: subtotal > 0 ? 100 : null,
          appliedPromoIds: [],
          appliedPromos: []
        };
      }
    } else {
      // OOS / POSM-only visit order (empty cart)
      pricing = {
        channel,
        currency: 'EGP',
        priceListId: null,
        paymentTermsDays: 14,
        items: [],
        lineCount: 0,
        totalCases: 0,
        grossAmount: 0,
        onInvoiceDiscount: 0,
        promoDiscount: 0,
        focValue: 0,
        netSalesValue: 0,
        netBeforeTax: 0,
        vatAmount: 0,
        grandTotal: 0,
        totalAmount: 0,
        totalCogs: 0,
        grossMargin: 0,
        grossMarginPct: null,
        appliedPromoIds: [],
        appliedPromos: []
      };
    }

    // Live Van Stock Gate (Sprint 35 & SPR-38: check Van Stock BEFORE Credit Hold so reps immediately know if the truck is out of stock)
    const orderType = (body.orderType ?? body.order_type ?? 'presale').toString().trim().toLowerCase();
    const shouldDeductVanStock = orderType === 'van_sale' || body.deductVanStock === true || body.deduct_van_stock === true;
    const hasExplicitAgentId = body.agentId !== undefined && body.agentId !== null && String(body.agentId).trim() !== '';
    const resolvedAgentId = req.user.role === 'agent'
      ? (req.user.agentId ?? null)
      : (hasExplicitAgentId ? Number(body.agentId) : (req.user.agentId ?? null));

    if (req.user.role === 'supervisor' && hasExplicitAgentId) {
      if (!canSupervisorManageAgent(dbStore, req.user, resolvedAgentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Target agentId is outside your supervised team or branch.'
        });
      }
    }

    if (shouldDeductVanStock && pricing.items.length > 0) {
      const vanAgentId = resolvedAgentId ?? req.user.id;
      const stockCheck = checkVanStockAvailability(dbStore, vanAgentId, pricing.items);
      if (!stockCheck.ok) {
        return res.status(409).json({
          success: false,
          code: 'INSUFFICIENT_VAN_STOCK',
          errorCode: 'INSUFFICIENT_VAN_STOCK',
          error: `Insufficient van stock for SKU '${stockCheck.shortage.skuCode}': requested ${stockCheck.shortage.requestedPieces} pcs, available ${stockCheck.shortage.availablePieces} pcs.`,
          details: stockCheck.shortage,
          shortages: stockCheck.shortages
        });
      }
    }

    // HARD Credit-Hold Gate (cash bypasses limit/90+ holds unless manual/PDC_BOUNCED hold is active)
    const creditAccount = findCreditAccount(dbStore, {
      customerCode: cleanCustomerCode,
      chillerCode: cleanChillerCode,
      customerName: cleanCustomerName
    });

    let creditOverrideApproval = null;
    if (creditAccount && pricing.grandTotal > 0) {
      const currentBalance = round2(Math.max(0, Number(creditAccount.currentBalance) || 0));
      const creditLimit = round2(Math.max(0, Number(creditAccount.creditLimit) || 0));
      const overdue90Plus = round2(Math.max(0, Number(creditAccount.agingBuckets?.['90+']) || 0));
      const projectedExposure = round2(currentBalance + pricing.grandTotal);
      const isManualHold = creditAccount.manualCreditHold === true;
      const isOverLimit = creditLimit > 0 && projectedExposure > creditLimit;
      const isOverdue90 = overdue90Plus > 0;
      const isCash = paymentTerms === 'cash';

      const shouldBlock = isManualHold || (!isCash && (isOverLimit || isOverdue90));
      if (shouldBlock) {
        const creditOverrideId = (
          body.creditOverrideApprovalId ??
          body.credit_override_approval_id ??
          body.creditHoldReleaseId ??
          body.credit_hold_release_id ??
          ''
        ).toString().trim();

        if (!creditOverrideId) {
          const accountSummary = {
            accountId: creditAccount.id,
            customerCode: creditAccount.customerCode,
            customerName: creditAccount.customerName,
            creditLimit,
            currentBalance,
            orderAmount: pricing.grandTotal,
            projectedExposure,
            overdue90Plus,
            manualCreditHold: isManualHold,
            creditHoldReason: creditAccount.holdReason || creditAccount.creditHoldReason || (isOverLimit ? 'OVER_CREDIT_LIMIT' : (isOverdue90 ? 'OVERDUE_90_PLUS' : 'MANUAL_HOLD'))
          };
          return res.status(409).json({
            success: false,
            code: 'CREDIT_HOLD_BLOCKED',
            errorCode: 'CREDIT_HOLD_BLOCKED',
            error: `Order blocked: outlet '${creditAccount.customerName || creditAccount.customerCode}' is on credit hold (exposure ${projectedExposure} EGP vs limit ${creditLimit} EGP). Request a credit_hold_release approval to proceed.`,
            accountSummary,
            details: accountSummary
          });
        }

        const releaseCheck = validateCreditHoldReleaseApproval(dbStore, creditOverrideId, {
          chillerCode: cleanChillerCode,
          customerCode: creditAccount.customerCode || cleanCustomerCode,
          grandTotal: pricing.grandTotal,
          nowMs
        });
        if (!releaseCheck.valid) {
          return res.status(403).json({
            success: false,
            code: 'CREDIT_OVERRIDE_INVALID',
            errorCode: 'CREDIT_OVERRIDE_INVALID',
            error: releaseCheck.reason
          });
        }
        creditOverrideApproval = releaseCheck.approval;
      }
    }

    // Track whether the rep had an active shift when booking this order (SPR-38 / SPR-40)
    const activeShift = (dbStore.shift_logs || []).find(s =>
      s.status === 'active' &&
      ((resolvedAgentId != null && Number(s.agentId) === Number(resolvedAgentId)) ||
       (s.userId != null && Number(s.userId) === Number(req.user.id)))
    );
    const shiftActive = Boolean(activeShift);
    const policies = dbStore.commercial_policies || {};
    if (policies.requireActiveShiftForOrders === true && req.user.role === 'agent' && !shiftActive) {
      return res.status(403).json({
        success: false,
        code: 'SHIFT_NOT_ACTIVE',
        errorCode: 'SHIFT_NOT_ACTIVE',
        error: 'Order blocked: you must start your daily shift before booking orders.'
      });
    }

    // SPR-40 S3: Promo Margin-Floor Guardrail
    const marginFloorPct = Number.isFinite(Number(policies.promoMarginFloorPct)) ? Number(policies.promoMarginFloorPct) : 15;
    const hasPromos = Array.isArray(pricing.appliedPromoIds) && pricing.appliedPromoIds.length > 0;
    const marginFloorBreached = Boolean(
      hasPromos && pricing.grossMarginPct !== null && pricing.grossMarginPct < marginFloorPct
    );
    if (marginFloorBreached && policies.enforcePromoMarginFloor === true && !priceOverrideApproval) {
      return res.status(409).json({
        success: false,
        code: 'PROMO_MARGIN_FLOOR_BREACHED',
        errorCode: 'PROMO_MARGIN_FLOOR_BREACHED',
        error: `Order blocked: stacked promotions reduced gross margin to ${pricing.grossMarginPct}% (below ${marginFloorPct}% floor).`,
        grossMarginPct: pricing.grossMarginPct,
        marginFloorPct
      });
    }

    // SPR-40 S4: Modern Trade / Key Account Off-Invoice Rebate Accrual
    const mtRebatePct = Number.isFinite(Number(policies.modernTradeOffInvoiceRebatePct)) ? Number(policies.modernTradeOffInvoiceRebatePct) : 3.0;
    const offInvoiceRebateAccrual = (pricing.channel === 'modern_trade' || pricing.channel === 'key_account')
      ? round2((pricing.netSalesValue || 0) * (mtRebatePct / 100))
      : 0;

    const normalizedOos = (rawOos || [])
      .map(s => (s ?? '').toString().trim())
      .filter(Boolean);
    const promoNotes = (body.promoNotes ?? body.promo_notes ?? body.notes ?? '').toString().trim() || null;
    const resolvedCustomerCode = cleanCustomerCode || creditAccount?.customerCode || chiller?.chiller_code || cleanChillerCode;

    const orderId = `ord_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    const order = {
      id: orderId,
      orderType,
      shiftActive,
      vanStockDeducted: false,
      chillerCode: chiller?.chiller_code || cleanChillerCode,
      customerCode: resolvedCustomerCode,
      customerName: cleanCustomerName || creditAccount?.customerName || resolvedCustomerCode,
      branch: cleanBranch,
      channel: pricing.channel,
      paymentTerms,
      priceListId: pricing.priceListId,
      formResponseId: body.formResponseId ?? body.form_response_id ?? null,
      userId: req.user.id,
      agentId: resolvedAgentId,
      agentName: req.user.name || req.user.username || req.user.email,
      items: pricing.items,
      lineCount: pricing.lineCount,
      totalCases: pricing.totalCases,
      grossAmount: pricing.grossAmount,
      onInvoiceDiscount: pricing.onInvoiceDiscount,
      promoDiscount: pricing.onInvoiceDiscount,
      focValue: pricing.focValue,
      netSalesValue: pricing.netSalesValue,
      netBeforeTax: pricing.netSalesValue,
      vatAmount: pricing.vatAmount,
      grandTotal: pricing.grandTotal,
      totalAmount: pricing.grandTotal,
      totalCogs: pricing.totalCogs,
      grossMargin: pricing.grossMargin,
      grossMarginPct: pricing.grossMarginPct,
      marginFloorBreached,
      marginFloorPct,
      offInvoiceRebateAccrual,
      appliedPromoIds: pricing.appliedPromoIds,
      appliedPromos: pricing.appliedPromos,
      ...(priceOverrideApproval ? { priceOverrideApprovalId: priceOverrideApproval.id } : {}),
      ...(creditOverrideApproval ? { creditHoldBypassApprovalId: creditOverrideApproval.id } : {}),
      oosSkus: normalizedOos,
      posmCompliant,
      promoNotes,
      invoiceId: null,
      invoiceNumber: null,
      createdAt: nowIso
    };

    // Atomically deduct van stock on confirm
    if (shouldDeductVanStock && pricing.items.length > 0) {
      const vanAgentId = resolvedAgentId ?? req.user.id;
      const deduction = deductVanStockForOrder(dbStore, vanAgentId, pricing.items, nowIso);
      if (deduction.ok) {
        order.vanStockDeducted = true;
        order.vanStockDeduction = deduction.deducted;
      }
    }

    // Consume single-use approvals atomically
    if (priceOverrideApproval) {
      priceOverrideApproval.consumedAt = nowIso;
      priceOverrideApproval.consumedByOrderId = order.id;
    }
    if (creditOverrideApproval) {
      creditOverrideApproval.consumedAt = nowIso;
      creditOverrideApproval.consumedByOrderId = order.id;
    }

    // Auto-generate immutable invoice & update AR ledger
    let invoice = null;
    if (order.grandTotal > 0) {
      const invoiceNumber = generateInvoiceNumber(dbStore, now);
      const termsDays = paymentTerms === 'cash' ? 0 : (Number(pricing.paymentTermsDays) || 14);
      const dueDateIso = new Date(nowMs + termsDays * 86400000).toISOString();
      const etaQrPayload = buildEgyptEtaTlvQr({
        sellerName: DEFAULT_SELLER_NAME,
        trn: DEFAULT_SELLER_TRN,
        timestampIso: nowIso,
        grandTotal: order.grandTotal,
        vatAmount: order.vatAmount
      });

      invoice = {
        id: `inv_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        invoiceNumber,
        orderId: order.id,
        chillerCode: order.chillerCode,
        customerCode: order.customerCode,
        customerName: order.customerName,
        branch: order.branch,
        agentId: order.agentId,
        currency: 'EGP',
        subtotal: order.netSalesValue,
        grossAmount: order.grossAmount,
        onInvoiceDiscount: order.onInvoiceDiscount,
        promoDiscount: order.onInvoiceDiscount,
        creditNoteApplied: 0,
        netBeforeTax: order.netSalesValue,
        vatAmount: order.vatAmount,
        grandTotal: order.grandTotal,
        paidAmount: 0,
        remainingAmount: order.grandTotal,
        balanceDue: order.grandTotal,
        status: 'open',
        trn: DEFAULT_SELLER_TRN,
        etaQrPayload,
        etaInvoiceMeta: {
          etaUuid: generateEtaUuid(),
          taxRegistrationNumber: DEFAULT_SELLER_TRN,
          sellerName: DEFAULT_SELLER_NAME,
          issuedAtIso: nowIso,
          grandTotal: order.grandTotal,
          vatAmount: order.vatAmount,
          tlvBase64Qr: etaQrPayload,
          status: 'generated'
        },
        issuedAt: nowIso,
        dueDate: dueDateIso
      };

      dbStore.invoices.push(invoice);
      order.invoiceId = invoice.id;
      order.invoiceNumber = invoice.invoiceNumber;

      // Update AR credit account balance & 0-30 aging bucket
      if (creditAccount && paymentTerms !== 'cash') {
        creditAccount.currentBalance = round2((Number(creditAccount.currentBalance) || 0) + invoice.grandTotal);
        if (!creditAccount.agingBuckets || typeof creditAccount.agingBuckets !== 'object') {
          creditAccount.agingBuckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
        }
        creditAccount.agingBuckets['0-30'] = round2((Number(creditAccount.agingBuckets['0-30']) || 0) + invoice.grandTotal);
        creditAccount.updatedAt = nowIso;
      }
    }

    dbStore.orders.push(order);

    appendBronzeEvent(
      dbStore,
      'order_event',
      {
        action: creditOverrideApproval ? 'credit_hold_bypassed' : 'order_created',
        orderId: order.id,
        invoiceNumber: order.invoiceNumber,
        chillerCode: order.chillerCode,
        customerCode: order.customerCode,
        customerName: order.customerName,
        branch: order.branch,
        channel: order.channel,
        agentId: order.agentId,
        grossAmount: order.grossAmount,
        onInvoiceDiscount: order.onInvoiceDiscount,
        netSalesValue: order.netSalesValue,
        vatAmount: order.vatAmount,
        totalAmount: order.grandTotal,
        totalCogs: order.totalCogs,
        grossMargin: order.grossMargin,
        appliedPromoIds: order.appliedPromoIds,
        itemCount: order.items.length,
        oosSkus: order.oosSkus,
        posmCompliant: order.posmCompliant
      },
      req.user,
      {
        source: 'api/orders',
        idempotencyKey: `order_${order.id}`
      }
    );

    req.auditEvent.category = 'orders';
    req.auditEvent.action = 'In-Visit Order Recorded';
    req.auditEvent.details = `Recorded order ${order.id} (${order.invoiceNumber || 'no-inv'}) for ${order.chillerCode} (${order.lineCount} lines, ${order.grandTotal} EGP, margin=${order.grossMargin} EGP)`;
    req.auditEvent.metadata = { orderId: order.id, invoiceNumber: order.invoiceNumber, chillerCode: order.chillerCode, totalAmount: order.grandTotal };

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      order,
      ...(invoice ? { invoice } : {})
    });
  }
);

router.get('/', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  let orders = [...(dbStore.orders || [])];

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      orders = orders.filter(o => {
        if (o.userId === req.user.id) return true;
        if (req.user.agentId != null && Number(o.agentId) === Number(req.user.agentId)) return true;
        const chiller = findChillerByCode(dbStore, o.chillerCode);
        return chiller ? canUserAccessChiller(chiller, req.user, dbStore) : false;
      });
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
      orders = orders.filter(o => {
        if (o.agentId != null && supervised.has(Number(o.agentId))) return true;
        if (userBranch && (o.branch || '').toString().trim().toLowerCase() === userBranch) return true;
        const chiller = findChillerByCode(dbStore, o.chillerCode);
        return chiller ? canUserAccessChiller(chiller, req.user, dbStore) : false;
      });
    } else {
      orders = [];
    }
  }

  const chillerFilter = (req.query.chillerCode ?? '').toString().trim().toLowerCase();
  const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
  const agentIdFilter = req.query.agentId !== undefined ? Number(req.query.agentId) : null;
  const oosOnly = String(req.query.oosOnly || '').toLowerCase() === 'true';

  if (chillerFilter) {
    orders = orders.filter(o => (o.chillerCode || '').toLowerCase() === chillerFilter);
  }
  if (branchFilter && branchFilter !== 'all') {
    orders = orders.filter(o => (o.branch || '').toString().trim().toLowerCase() === branchFilter);
  }
  if (agentIdFilter !== null && Number.isFinite(agentIdFilter)) {
    orders = orders.filter(o => Number(o.agentId) === agentIdFilter);
  }
  if (oosOnly) {
    orders = orders.filter(o => Array.isArray(o.oosSkus) && o.oosSkus.length > 0);
  }

  orders.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  const totalAmount = round2(orders.reduce((s, o) => s + (Number(o.grandTotal ?? o.totalAmount) || 0), 0));
  const oosEvents = orders.filter(o => Array.isArray(o.oosSkus) && o.oosSkus.length > 0).length;
  const posmCompliantCount = orders.filter(o => o.posmCompliant !== false).length;
  const posmCompliancePct = orders.length > 0
    ? Math.round((posmCompliantCount / orders.length) * 1000) / 10
    : 100;

  return res.json({
    success: true,
    total: orders.length,
    summary: {
      totalAmount,
      oosEvents,
      posmCompliancePct
    },
    orders
  });
});

export default router;
