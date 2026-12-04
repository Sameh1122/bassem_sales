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
import { parseNumericValue } from '../services/chillerHelpers.js';
import { appendBronzeEvent } from '../services/dataLake.js';

const router = express.Router();

const VALID_CATEGORIES = new Set([
  'thermostat',
  'compressor',
  'led_strip',
  'gasket',
  'fan_motor',
  'relay',
  'other'
]);

const VALID_LOCATIONS = new Set(['warehouse', 'van']);

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function enrichPart(part) {
  const stockQty = Math.max(0, Number(part.stockQty) || 0);
  const minThreshold = Math.max(0, Number(part.minThreshold) || 0);
  const unitCost = round2(Math.max(0, Number(part.unitCost) || 0));
  const isLowStock = stockQty <= minThreshold;
  return {
    ...part,
    stockQty,
    minThreshold,
    unitCost,
    stockValue: round2(stockQty * unitCost),
    isLowStock
  };
}

// GET /api/inventory/parts (requireAuth)
router.get('/parts', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  let parts = (dbStore.inventory_parts || []).map(enrichPart);

  // Role scoping: supervisors see their branch or global/unassigned; admins & technicians see full fleet/van stock
  if (!isAdminRole(req.user)) {
    const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
    if (req.user.role === 'supervisor' && userBranch) {
      parts = parts.filter(p => {
        const pb = (p.branch || '').toString().trim().toLowerCase();
        return !pb || pb === 'all' || pb === 'central' || pb === userBranch;
      });
    } else if (req.user.role === 'agent' && userBranch) {
      parts = parts.filter(p => {
        const pb = (p.branch || '').toString().trim().toLowerCase();
        return !pb || pb === 'all' || pb === userBranch;
      });
    }
  }

  const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
  const categoryFilter = (req.query.category ?? '').toString().trim().toLowerCase();
  const locationFilter = (req.query.locationType ?? req.query.location_type ?? '').toString().trim().toLowerCase();
  const lowStockOnly = String(req.query.lowStockOnly ?? req.query.low_stock_only ?? '').toLowerCase() === 'true';
  const search = (req.query.search ?? '').toString().trim().toLowerCase();

  if (branchFilter && branchFilter !== 'all') {
    parts = parts.filter(p => (p.branch || '').toString().trim().toLowerCase() === branchFilter);
  }
  if (categoryFilter && categoryFilter !== 'all') {
    parts = parts.filter(p => (p.category || '').toString().trim().toLowerCase() === categoryFilter);
  }
  if (locationFilter && locationFilter !== 'all') {
    parts = parts.filter(p => (p.locationType || 'warehouse').toLowerCase() === locationFilter);
  }
  if (lowStockOnly) {
    parts = parts.filter(p => p.isLowStock);
  }
  if (search) {
    parts = parts.filter(p =>
      (p.partCode || '').toLowerCase().includes(search) ||
      (p.name || '').toLowerCase().includes(search) ||
      (p.category || '').toLowerCase().includes(search) ||
      (p.branch || '').toLowerCase().includes(search)
    );
  }

  parts.sort((a, b) => {
    if (a.isLowStock !== b.isLowStock) return a.isLowStock ? -1 : 1;
    return (a.name || '').localeCompare(b.name || '');
  });

  const totalUnits = parts.reduce((sum, p) => sum + p.stockQty, 0);
  const warehouseUnits = parts.filter(p => p.locationType !== 'van').reduce((sum, p) => sum + p.stockQty, 0);
  const vanStockUnits = parts.filter(p => p.locationType === 'van').reduce((sum, p) => sum + p.stockQty, 0);
  const lowStockItems = parts.filter(p => p.isLowStock);
  const totalValue = round2(parts.reduce((sum, p) => sum + p.stockValue, 0));

  return res.json({
    success: true,
    total: parts.length,
    summary: {
      totalSkus: parts.length,
      totalUnits,
      warehouseUnits,
      vanStockUnits,
      lowStockCount: lowStockItems.length,
      totalValue,
      lowStockAlerts: lowStockItems.slice(0, 10).map(p => ({
        id: p.id,
        partCode: p.partCode,
        name: p.name,
        branch: p.branch,
        locationType: p.locationType,
        stockQty: p.stockQty,
        minThreshold: p.minThreshold
      }))
    },
    parts
  });
});

// POST /api/inventory/parts
router.post(
  '/parts',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor', 'technician'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const name = (body.name ?? body.partName ?? '').toString().trim();
    const rawCode = (body.partCode ?? body.part_code ?? '').toString().trim();
    const rawCategory = (body.category ?? 'other').toString().trim().toLowerCase().replace(/\s+/g, '_');
    const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'other';
    const rawLocation = (body.locationType ?? body.location_type ?? 'warehouse').toString().trim().toLowerCase();
    const locationType = VALID_LOCATIONS.has(rawLocation) ? rawLocation : 'warehouse';
    const branch = (body.branch ?? req.user.branch ?? 'Central').toString().trim() || 'Central';
    const stockQtyNum = parseNumericValue(body.stockQty ?? body.stock_qty ?? body.quantity);
    const minThresholdNum = parseNumericValue(body.minThreshold ?? body.min_threshold);
    const unitCostNum = parseNumericValue(body.unitCost ?? body.unit_cost);

    if (!name && !body.id && !rawCode) {
      return res.status(400).json({
        success: false,
        error: 'name (or existing part id/partCode) is required.'
      });
    }
    if (stockQtyNum === null || !Number.isFinite(stockQtyNum) || stockQtyNum < 0) {
      return res.status(400).json({
        success: false,
        error: 'stockQty must be a non-negative number.'
      });
    }
    const minThreshold = minThresholdNum !== null && Number.isFinite(minThresholdNum) && minThresholdNum >= 0
      ? Math.round(minThresholdNum)
      : 5;
    const unitCost = unitCostNum !== null && Number.isFinite(unitCostNum) && unitCostNum >= 0
      ? round2(unitCostNum)
      : 0;
    const assignedTechnicianId = body.assignedTechnicianId ?? body.assigned_technician_id ?? (locationType === 'van' && req.user.role === 'technician' ? req.user.id : null);
    const notes = (body.notes ?? '').toString().trim() || null;

    const nowIso = new Date().toISOString();
    let existing = null;
    if (body.id) {
      existing = dbStore.inventory_parts.find(p => p.id === String(body.id));
    } else if (rawCode) {
      existing = dbStore.inventory_parts.find(
        p =>
          (p.partCode || '').toLowerCase() === rawCode.toLowerCase() &&
          (p.branch || '').toLowerCase() === branch.toLowerCase() &&
          (p.locationType || 'warehouse').toLowerCase() === locationType
      );
    }

    let part;
    let statusCode = 201;

    if (existing) {
      if (!isAdminRole(req.user)) {
        const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
        const partBranch = (existing.branch || '').toString().trim().toLowerCase();
        if (userBranch && partBranch && userBranch !== partBranch) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Cannot modify inventory belonging to another branch.'
          });
        }
        if (
          req.user.role === 'technician' &&
          existing.locationType === 'van' &&
          existing.assignedTechnicianId != null &&
          Number(existing.assignedTechnicianId) !== Number(req.user.id)
        ) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Technicians can only modify their own van stock.'
          });
        }
      }
      statusCode = 200;
      if (name) existing.name = name;
      if (body.category !== undefined) existing.category = category;
      existing.stockQty = Math.round(stockQtyNum);
      if (minThresholdNum !== null) existing.minThreshold = minThreshold;
      if (unitCostNum !== null) existing.unitCost = unitCost;
      if (assignedTechnicianId !== null) existing.assignedTechnicianId = assignedTechnicianId;
      if (notes !== null) existing.notes = notes;
      existing.updatedAt = nowIso;
      existing.updatedBy = req.user.name || req.user.username || req.user.email;
      part = enrichPart(existing);
    } else {
      if (!isAdminRole(req.user)) {
        const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
        if (userBranch && branch.toLowerCase() !== userBranch) {
          return res.status(403).json({
            success: false,
            error: 'Access forbidden. Cannot create inventory in another branch.'
          });
        }
      }
      const partCode = rawCode || `PRT-${category.slice(0, 3).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const record = {
        id: `prt_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        partCode,
        name: name || partCode,
        category,
        branch,
        locationType,
        assignedTechnicianId,
        stockQty: Math.round(stockQtyNum),
        minThreshold,
        unitCost,
        notes,
        createdBy: req.user.name || req.user.username || req.user.email,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      dbStore.inventory_parts.push(record);
      part = enrichPart(record);
    }

    appendBronzeEvent(
      dbStore,
      'inventory_event',
      {
        action: statusCode === 201 ? 'part_created' : 'part_updated',
        partId: part.id,
        partCode: part.partCode,
        name: part.name,
        category: part.category,
        branch: part.branch,
        locationType: part.locationType,
        stockQty: part.stockQty,
        minThreshold: part.minThreshold,
        isLowStock: part.isLowStock
      },
      req.user,
      { source: 'api/inventory/parts' }
    );

    req.auditEvent.category = 'inventory';
    req.auditEvent.action = statusCode === 201 ? 'Spare Part Added' : 'Spare Part Updated';
    req.auditEvent.details = `${part.partCode} (${part.name}) at ${part.branch}/${part.locationType}: qty=${part.stockQty}`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(statusCode).json({
      success: true,
      lowStockAlert: part.isLowStock,
      part
    });
  }
);

// POST /api/inventory/transfers
router.post(
  '/transfers',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    const body = req.body || {};
    const fromBranch = (body.fromBranch ?? body.from_branch ?? '').toString().trim();
    const toBranch = (body.toBranch ?? body.to_branch ?? '').toString().trim();
    const partId = (body.partId ?? body.part_id ?? '').toString().trim();
    const partCodeInput = (body.partCode ?? body.part_code ?? '').toString().trim();
    const partNameInput = (body.partName ?? body.part_name ?? '').toString().trim();
    const qtyNum = parseNumericValue(body.quantity ?? body.qty);
    const notes = (body.notes ?? body.reason ?? '').toString().trim() || null;

    if (!fromBranch || !toBranch) {
      return res.status(400).json({
        success: false,
        error: 'fromBranch and toBranch are required.'
      });
    }
    if (fromBranch.toLowerCase() === toBranch.toLowerCase()) {
      return res.status(400).json({
        success: false,
        error: 'fromBranch and toBranch must be different branches.'
      });
    }
    if (!partId && !partCodeInput && !partNameInput) {
      return res.status(400).json({
        success: false,
        error: 'partId, partCode, or partName is required.'
      });
    }
    if (qtyNum === null || !Number.isInteger(qtyNum) || qtyNum <= 0) {
      return res.status(400).json({
        success: false,
        error: 'quantity must be a positive integer.'
      });
    }

    // Enforce branch scoping for non-admin transfer dispatch
    if (!isAdminRole(req.user)) {
      const userBranch = (req.user.branch || '').toString().trim().toLowerCase();
      if (userBranch && fromBranch.toLowerCase() !== userBranch) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Supervisors can only dispatch transfers from their own branch.'
        });
      }
    }

    // Locate source part if tracked in inventory_parts
    let sourcePart = null;
    if (partId) {
      sourcePart = dbStore.inventory_parts.find(p => p.id === partId) || null;
      if (sourcePart && (sourcePart.branch || '').toLowerCase() !== fromBranch.toLowerCase()) {
        return res.status(403).json({
          success: false,
          error: `Source part ${sourcePart.partCode} belongs to branch ${sourcePart.branch}, not ${fromBranch}.`
        });
      }
    } else if (partCodeInput) {
      sourcePart = dbStore.inventory_parts.find(
        p =>
          (p.partCode || '').toLowerCase() === partCodeInput.toLowerCase() &&
          (p.branch || '').toLowerCase() === fromBranch.toLowerCase()
      ) || null;
    }

    if (sourcePart && Number(sourcePart.stockQty) < qtyNum) {
      return res.status(409).json({
        success: false,
        error: `Insufficient stock in ${fromBranch} for ${sourcePart.partCode} (available: ${sourcePart.stockQty}, requested: ${qtyNum}).`
      });
    }

    const nowIso = new Date().toISOString();
    const resolvedCode = sourcePart?.partCode || partCodeInput || `PRT-TRF-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const resolvedName = sourcePart?.name || partNameInput || resolvedCode;
    const resolvedCategory = sourcePart?.category || (body.category ?? 'other').toString().trim().toLowerCase();

    if (sourcePart) {
      sourcePart.stockQty = Math.max(0, Number(sourcePart.stockQty) - qtyNum);
      sourcePart.updatedAt = nowIso;

      // Credit destination branch warehouse stock
      let destPart = dbStore.inventory_parts.find(
        p =>
          (p.partCode || '').toLowerCase() === resolvedCode.toLowerCase() &&
          (p.branch || '').toLowerCase() === toBranch.toLowerCase() &&
          (p.locationType || 'warehouse') === 'warehouse'
      );
      if (destPart) {
        destPart.stockQty = Number(destPart.stockQty || 0) + qtyNum;
        destPart.updatedAt = nowIso;
      } else {
        dbStore.inventory_parts.push({
          id: `prt_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
          partCode: resolvedCode,
          name: resolvedName,
          category: resolvedCategory,
          branch: toBranch,
          locationType: 'warehouse',
          assignedTechnicianId: null,
          stockQty: qtyNum,
          minThreshold: sourcePart.minThreshold ?? 5,
          unitCost: sourcePart.unitCost ?? 0,
          notes: `Transferred from ${fromBranch}`,
          createdBy: req.user.name || req.user.username || req.user.email,
          createdAt: nowIso,
          updatedAt: nowIso
        });
      }
    }

    const transfer = {
      id: `trf_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      partId: sourcePart?.id || partId || null,
      partCode: resolvedCode,
      partName: resolvedName,
      category: resolvedCategory,
      fromBranch,
      toBranch,
      quantity: qtyNum,
      status: 'completed',
      notes,
      initiatedByUserId: req.user.id,
      initiatedByName: req.user.name || req.user.username || req.user.email,
      createdAt: nowIso
    };

    dbStore.warehouse_transfers.push(transfer);

    appendBronzeEvent(
      dbStore,
      'warehouse_transfer_event',
      {
        transferId: transfer.id,
        partCode: transfer.partCode,
        partName: transfer.partName,
        fromBranch: transfer.fromBranch,
        toBranch: transfer.toBranch,
        quantity: transfer.quantity,
        status: transfer.status
      },
      req.user,
      {
        source: 'api/inventory/transfers',
        idempotencyKey: `transfer_${transfer.id}`
      }
    );

    req.auditEvent.category = 'inventory';
    req.auditEvent.action = 'Warehouse Transfer Executed';
    req.auditEvent.details = `Transferred ${transfer.quantity}x ${transfer.partCode} from ${transfer.fromBranch} to ${transfer.toBranch}`;

    saveDbStore(dbStore);
    await persistToBlobIfConfigured(dbStore);

    return res.status(201).json({
      success: true,
      transfer
    });
  }
);

// GET /api/inventory/transfers
router.get(
  '/transfers',
  requireAuth,
  requireRoles('owner', 'admin', 'regional_manager', 'supervisor'),
  async (req, res) => {
    await ensureFreshCloudSync();
    ensureSyncStoreFields(dbStore);

    let transfers = [...(dbStore.warehouse_transfers || [])];

    if (!isAdminRole(req.user) && req.user.branch) {
      const ub = req.user.branch.toString().trim().toLowerCase();
      transfers = transfers.filter(
        t =>
          (t.fromBranch || '').toLowerCase() === ub ||
          (t.toBranch || '').toLowerCase() === ub
      );
    }

    const branchFilter = (req.query.branch ?? '').toString().trim().toLowerCase();
    const partCodeFilter = (req.query.partCode ?? '').toString().trim().toLowerCase();
    if (branchFilter && branchFilter !== 'all') {
      transfers = transfers.filter(
        t =>
          (t.fromBranch || '').toLowerCase() === branchFilter ||
          (t.toBranch || '').toLowerCase() === branchFilter
      );
    }
    if (partCodeFilter) {
      transfers = transfers.filter(t => (t.partCode || '').toLowerCase() === partCodeFilter);
    }

    transfers.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

    return res.json({
      success: true,
      total: transfers.length,
      transfers
    });
  }
);

export default router;
