import express from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  getClientIp,
  checkRateLimit,
  recordFailedAttempt,
  clearFailedAttempts,
  verifyPassword,
  validateComplexPassword,
  hashPassword,
  createToken
} from '../utils/security.js';
import { dbStore, DEFAULT_USERS, DEFAULT_ROLE_PERMISSIONS, ensureSyncStoreFields, saveDbStore } from '../services/storage.js';

const router = express.Router();

router.post(['/auth/login', '/login'], (req, res) => {
  const emailInput = req.body.email || req.body.username;
  const password = req.body.password;

  if (!emailInput || !password) {
    return res.status(400).json({ success: false, error: 'Email and password are required' });
  }

  const cleanIdentifier = emailInput.trim().toLowerCase();
  const clientIp = getClientIp(req);

  console.log(`[AUTH LOGIN] Attempt for '${cleanIdentifier}', from IP '${clientIp}'`);

  // Rate limiting check on both IP and account identifier
  const ipCheck = checkRateLimit(`ip:${clientIp}`);
  if (ipCheck.limited) {
    console.warn(`[AUTH LOGIN] IP rate-limited: ${clientIp}`);
    return res.status(429).json({
      success: false,
      error: `Too many failed attempts from your IP. Please try again in ${ipCheck.minutesLeft} minute(s).`
    });
  }

  const userCheck = checkRateLimit(`user:${cleanIdentifier}`);
  if (userCheck.limited) {
    console.warn(`[AUTH LOGIN] User rate-limited: ${cleanIdentifier}`);
    return res.status(429).json({
      success: false,
      error: `Account temporarily locked due to multiple failed attempts. Please try again in ${userCheck.minutesLeft} minute(s).`
    });
  }

  let user = (dbStore.users || []).find(u =>
    (u.email && u.email.toLowerCase() === cleanIdentifier) ||
    (u.username && u.username.toLowerCase() === cleanIdentifier)
  );

  const defaultUser = DEFAULT_USERS.find(d =>
    d.email.toLowerCase() === cleanIdentifier || d.username.toLowerCase() === cleanIdentifier
  );

  if (!user && defaultUser) {
    user = { ...defaultUser };
    if (!Array.isArray(dbStore.users)) dbStore.users = [];
    dbStore.users.push(user);
    saveDbStore(dbStore);
  }

  if (!user) {
    console.warn(`[AUTH LOGIN FAILED] Unknown user: '${cleanIdentifier}'`);
    recordFailedAttempt(`ip:${clientIp}`);
    recordFailedAttempt(`user:${cleanIdentifier}`);
    req.auditEvent.category = 'auth';
    req.auditEvent.action = 'AUTH_LOGIN_FAILED';
    req.auditEvent.details = `Login failed: user '${cleanIdentifier}' not found`;
    return res.status(401).json({ success: false, error: 'Invalid email or password' });
  }

  if (user.active === false) {
    console.warn(`[AUTH LOGIN BLOCKED] Deactivated account: '${cleanIdentifier}'`);
    req.auditEvent.category = 'auth';
    req.auditEvent.action = 'AUTH_LOGIN_BLOCKED';
    req.auditEvent.details = `Login blocked: deactivated account '${user.email}'`;
    return res.status(403).json({ success: false, error: 'Account has been deactivated by an administrator' });
  }

  const isMatch = verifyPassword(password, user.password_hash, user.salt) ||
                  (typeof password === 'string' && verifyPassword(password.trim(), user.password_hash, user.salt));

  if (!isMatch) {
    console.warn(`[AUTH LOGIN FAILED] Password mismatch for: '${cleanIdentifier}'`);
    recordFailedAttempt(`ip:${clientIp}`);
    recordFailedAttempt(`user:${cleanIdentifier}`);
    req.auditEvent.category = 'auth';
    req.auditEvent.action = 'AUTH_LOGIN_FAILED';
    req.auditEvent.details = `Login failed: incorrect password for '${cleanIdentifier}'`;
    return res.status(401).json({ success: false, error: 'Invalid email or password' });
  }

  console.log(`[AUTH LOGIN SUCCESS] Authenticated as '${user.email}' (${user.role})`);
  req.auditEvent.category = 'auth';
  req.auditEvent.action = 'AUTH_LOGIN_SUCCESS';
  req.auditEvent.details = `User '${user.email}' (${user.role}) logged in successfully`;

  // Clear failed attempt records on successful login
  clearFailedAttempts(`ip:${clientIp}`);
  clearFailedAttempts(`user:${cleanIdentifier}`);

  ensureSyncStoreFields(dbStore);
  const branch = user.branch || null;
  const supervisedAgentIds = Array.isArray(user.supervised_agent_ids) ? user.supervised_agent_ids : [];
  const permissions = (dbStore.role_permissions && dbStore.role_permissions[user.role])
    || DEFAULT_ROLE_PERMISSIONS[user.role]
    || {};

  const token = createToken({
    id: user.id,
    email: user.email,
    username: user.username,
    name: user.name,
    role: user.role,
    agentId: user.agent_id,
    branch,
    supervisedAgentIds
  });

  const linkedAgent = user.agent_id ? (dbStore.agents || []).find(a => a.id === user.agent_id) : null;

  res.json({
    success: true,
    message: 'Login successful',
    token,
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      role: user.role,
      active: user.active !== false,
      agentId: user.agent_id,
      agentArea: linkedAgent ? linkedAgent.area : null,
      branch,
      supervisedAgentIds,
      permissions
    }
  });
});

router.get(['/auth/me', '/me'], (req, res) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }
  ensureSyncStoreFields(dbStore);
  const user = (dbStore.users || []).find(u => u.id === req.user.id);
  if (user && user.active === false) {
    return res.status(403).json({ success: false, error: 'Account has been deactivated by an administrator' });
  }
  const effectiveRole = (user && user.role) || req.user.role;
  const effectiveAgentId = user ? user.agent_id : req.user.agentId;
  const linkedAgent = effectiveAgentId ? (dbStore.agents || []).find(a => a.id === effectiveAgentId) : null;
  const branch = (user && user.branch) || req.user.branch || null;
  const supervisedAgentIds = (user && Array.isArray(user.supervised_agent_ids))
    ? user.supervised_agent_ids
    : (Array.isArray(req.user.supervisedAgentIds) ? req.user.supervisedAgentIds : []);
  const permissions = (dbStore.role_permissions && dbStore.role_permissions[effectiveRole])
    || DEFAULT_ROLE_PERMISSIONS[effectiveRole]
    || {};
  res.json({
    success: true,
    user: {
      id: req.user.id,
      email: user ? user.email : req.user.email,
      username: user ? user.username : req.user.username,
      name: user ? user.name : req.user.name,
      role: effectiveRole,
      active: user ? user.active !== false : true,
      agentId: effectiveAgentId,
      agentArea: linkedAgent ? linkedAgent.area : null,
      branch,
      supervisedAgentIds,
      permissions
    }
  });
});

router.post('/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ success: false, error: 'Current password and new password are required' });
  }

  const user = (dbStore.users || []).find(u => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, error: 'User not found' });
  }

  if (!verifyPassword(currentPassword, user.password_hash, user.salt)) {
    return res.status(400).json({ success: false, error: 'Current password is incorrect' });
  }

  const complexity = validateComplexPassword(newPassword);
  if (!complexity.valid) {
    return res.status(400).json({ success: false, error: complexity.error });
  }

  const { hash, salt } = hashPassword(newPassword);
  user.password_hash = hash;
  user.salt = salt;
  saveDbStore(dbStore);

  res.json({ success: true, message: 'Password updated successfully' });
});

router.post('/auth/reset-agent-password', requireAdmin, (req, res) => {
  const { agentId, newPassword } = req.body;
  if (!agentId || !newPassword) {
    return res.status(400).json({ success: false, error: 'Agent ID and new password are required' });
  }

  const complexity = validateComplexPassword(newPassword);
  if (!complexity.valid) {
    return res.status(400).json({ success: false, error: complexity.error });
  }

  const parsedAgentId = parseInt(agentId);
  const agent = (dbStore.agents || []).find(a => a.id === parsedAgentId);
  if (!agent) {
    return res.status(404).json({ success: false, error: 'Agent not found' });
  }

  let user = (dbStore.users || []).find(u => u.agent_id === parsedAgentId);
  const { hash, salt } = hashPassword(newPassword);

  if (!user) {
    const baseUsername = agent.name.toLowerCase().replace(/[^a-z0-9]/g, '.').replace(/\.+/g, '.');
    user = {
      id: Date.now(),
      username: baseUsername,
      name: agent.name,
      role: 'agent',
      agent_id: agent.id,
      password_hash: hash,
      salt,
      created_at: new Date().toISOString()
    };
    dbStore.users.push(user);
  } else {
    user.password_hash = hash;
    user.salt = salt;
  }

  saveDbStore(dbStore);
  res.json({
    success: true,
    message: `Password for agent '${agent.name}' set successfully`,
    username: user.username
  });
});

export default router;
