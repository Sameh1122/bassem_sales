import express from 'express';
import { requireAuth, isAdminRole } from '../middleware/auth.js';
import { dbStore, ensureFreshCloudSync } from '../services/storage.js';
import { getSupervisedAgentIdSet } from '../services/chillerHelpers.js';
import { computeProductivity360 } from '../services/dataLake.js';

const router = express.Router();

router.get('/360', requireAuth, async (req, res) => {
  await ensureFreshCloudSync();

  const rawDate = (req.query.date ?? '').toString().trim();
  if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid date format. Expected YYYY-MM-DD.'
    });
  }

  const rawPeriod = (req.query.period ?? '').toString().trim();
  if (rawPeriod && !/^\d{4}-\d{2}$/.test(rawPeriod)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid period format. Expected YYYY-MM.'
    });
  }

  const branchParam = (req.query.branch ?? '').toString().trim();
  const branchFilter = branchParam && branchParam.toLowerCase() !== 'all' ? branchParam : null;
  const rawAgentId = req.query.agentId !== undefined ? Number(req.query.agentId) : null;
  if (req.query.agentId !== undefined && (!Number.isFinite(rawAgentId) || rawAgentId <= 0)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid agentId parameter.'
    });
  }

  let effectiveAgentId = rawAgentId;
  let effectiveBranch = branchFilter;
  let allowedAgentIds = null;

  if (!isAdminRole(req.user)) {
    if (req.user.role === 'agent') {
      if (rawAgentId !== null && rawAgentId !== Number(req.user.agentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Agents can only view their own productivity scorecard.'
        });
      }
      effectiveAgentId = req.user.agentId;
      effectiveBranch = null;
    } else if (req.user.role === 'supervisor') {
      const supervised = getSupervisedAgentIdSet(req.user);
      if (rawAgentId !== null && !supervised.has(rawAgentId)) {
        return res.status(403).json({
          success: false,
          error: 'Access forbidden. Requested agent is outside your supervision scope.'
        });
      }
      if (supervised.size > 0) {
        allowedAgentIds = supervised;
      } else if (req.user.branch) {
        effectiveBranch = req.user.branch;
      } else {
        allowedAgentIds = new Set();
      }
    } else if (req.user.role === 'technician') {
      if (req.user.branch) {
        effectiveBranch = req.user.branch;
      } else {
        allowedAgentIds = new Set();
      }
    } else {
      allowedAgentIds = new Set();
    }
  }

  const result = computeProductivity360(dbStore, {
    date: rawDate || null,
    period: rawPeriod || null,
    branchFilter: effectiveBranch,
    agentIdFilter: effectiveAgentId,
    allowedAgentIds
  });

  return res.json({
    success: true,
    ...result
  });
});

export default router;
