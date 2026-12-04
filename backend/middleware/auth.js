import { extractUserFromReq } from '../utils/security.js';
import { dbStore } from '../services/storage.js';

export const ADMIN_ROLES = new Set(['owner', 'admin', 'regional_manager']);

export function isAdminRole(user) {
  return Boolean(user && ADMIN_ROLES.has(user.role));
}

export function attachUser(req, res, next) {
  const tokenUser = extractUserFromReq(req);
  if (tokenUser && Array.isArray(dbStore.users)) {
    const liveUser = dbStore.users.find(u => Number(u.id) === Number(tokenUser.id));
    if (liveUser) {
      if (liveUser.active === false) {
        req.user = null;
        req.userDeactivated = true;
        return next();
      }
      tokenUser.role = liveUser.role;
      if (liveUser.branch !== undefined) tokenUser.branch = liveUser.branch;
      if (Array.isArray(liveUser.supervised_agent_ids)) {
        tokenUser.supervisedAgentIds = liveUser.supervised_agent_ids;
      }
    }
  }
  req.user = tokenUser;
  next();
}

export function requireAuth(req, res, next) {
  if (req.userDeactivated) {
    return res.status(403).json({ success: false, error: 'Account has been deactivated by an administrator.' });
  }
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required. Please login.' });
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (req.userDeactivated) {
    return res.status(403).json({ success: false, error: 'Account has been deactivated by an administrator.' });
  }
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required. Please login.' });
  }
  if (!isAdminRole(req.user)) {
    return res.status(403).json({ success: false, error: 'Access forbidden. Administrator privileges required.' });
  }
  next();
}

export function requireOwner(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required. Please login.' });
  }
  if (req.user.role !== 'owner') {
    return res.status(403).json({ success: false, error: 'Access forbidden. System Owner privileges required.' });
  }
  next();
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required. Please login.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Access forbidden. Insufficient role permissions.' });
    }
    next();
  };
}
