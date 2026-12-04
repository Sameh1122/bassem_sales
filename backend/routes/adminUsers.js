import express from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { validateComplexPassword, hashPassword } from '../utils/security.js';
import {
  dbStore,
  VALID_ROLES,
  ROLE_METADATA,
  PERMISSION_MODULES,
  PERMISSION_ACTIONS,
  cloneDefaultRolePermissions,
  ensureSyncStoreFields,
  ensureFreshCloudSync,
  saveDbStore,
  persistToBlobIfConfigured
} from '../services/storage.js';
import { appendBronzeEvent } from '../services/dataLake.js';

const router = express.Router();

// All Admin IAM & Permission Matrix routes strictly require authenticated Admin+
router.use(requireAuth, requireAdmin);

const VALID_ROLE_SET = new Set(VALID_ROLES);
const RESERVED_ROLE_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'all', 'none', 'default', 'system']);
const CUSTOM_ROLE_KEY_REGEX = /^[a-z][a-z0-9_]{1,31}$/;
const VALID_MODULE_SET = new Set(PERMISSION_MODULES.map(m => m.key));
const VALID_ACTION_SET = new Set(PERMISSION_ACTIONS);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function getAllRoles() {
  const sys = ROLE_METADATA.map(r => ({ ...r, isSystem: true }));
  const custom = (dbStore.custom_roles || []).map(r => ({ ...r, isSystem: false }));
  return [...sys, ...custom];
}

function isKnownRole(roleKey) {
  if (!roleKey || RESERVED_ROLE_KEYS.has(roleKey)) return false;
  if (VALID_ROLE_SET.has(roleKey)) return true;
  return (dbStore.custom_roles || []).some(r => r.key === roleKey);
}

function buildBlankRoleMatrix() {
  const m = {};
  for (const mod of PERMISSION_MODULES) {
    m[mod.key] = {};
    for (const act of PERMISSION_ACTIONS) m[mod.key][act] = false;
  }
  return m;
}

function sanitizeUser(u) {
  if (!u) return null;
  const linkedAgent = u.agent_id != null
    ? (dbStore.agents || []).find(a => a.id === u.agent_id)
    : null;
  return {
    id: u.id,
    name: u.name || '',
    email: u.email || '',
    username: u.username || '',
    role: u.role || 'agent',
    active: u.active !== false,
    branch: u.branch || null,
    agentId: u.agent_id != null ? u.agent_id : null,
    agentName: linkedAgent ? linkedAgent.name : null,
    supervisedAgentIds: Array.isArray(u.supervised_agent_ids) ? [...u.supervised_agent_ids] : [],
    createdAt: u.created_at || null,
    updatedAt: u.updated_at || u.created_at || null
  };
}

function collectBranches() {
  const set = new Set(['CE', 'Alex', 'Delta', 'Upper Egypt', 'Giza']);
  for (const c of (dbStore.chillers || [])) {
    const b = (c.branch || c.Branch || '').toString().trim();
    if (b) set.add(b);
  }
  for (const u of (dbStore.users || [])) {
    const b = (u.branch || '').toString().trim();
    if (b) set.add(b);
  }
  return Array.from(set).sort();
}

function countActiveOwners(excludeUserId = null) {
  return (dbStore.users || []).filter(u =>
    u.role === 'owner' &&
    u.active !== false &&
    (excludeUserId === null || String(u.id) !== String(excludeUserId))
  ).length;
}

function nextNumericId(list, floor = 1) {
  let max = floor - 1;
  for (const item of (list || [])) {
    const n = Number(item && item.id);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

function normalizeSupervisedIds(raw) {
  if (!Array.isArray(raw)) return [];
  const unique = new Set();
  for (const v of raw) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) unique.add(n);
  }
  return Array.from(unique);
}

// ==========================================
// Sprint 30: User & Role Management
// ==========================================

// GET /api/admin/users
router.get('/users', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const users = (dbStore.users || []).map(sanitizeUser);
  const activeCount = users.filter(u => u.active).length;
  const agents = (dbStore.agents || []).map(a => ({
    id: a.id,
    name: a.name,
    area: a.area || '',
    email: a.email || a.login_email || ''
  }));

  return res.json({
    success: true,
    total: users.length,
    activeCount,
    users,
    roles: getAllRoles(),
    branches: collectBranches(),
    agents
  });
});

// POST /api/admin/users
router.post('/users', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const name = (body.name ?? '').toString().trim();
  const email = (body.email ?? '').toString().trim().toLowerCase();
  const password = body.password;
  const role = (body.role ?? '').toString().trim().toLowerCase();
  const branch = body.branch != null && String(body.branch).trim() !== ''
    ? String(body.branch).trim()
    : null;
  const active = body.active !== undefined ? Boolean(body.active) : true;
  const supervisedAgentIds = normalizeSupervisedIds(body.supervisedAgentIds ?? body.supervised_agent_ids);

  if (!name || name.length > 120) {
    return res.status(400).json({ success: false, error: 'A valid user name (1–120 characters) is required.' });
  }
  if (!email || !EMAIL_REGEX.test(email)) {
    return res.status(400).json({ success: false, error: 'A valid email address is required.' });
  }
  if (!isKnownRole(role)) {
    return res.status(400).json({
      success: false,
      error: `Invalid role '${role}'. Allowed roles: ${getAllRoles().map(r => r.key).join(', ')}.`
    });
  }

  // Security Guardrail: only System Owner can create another Owner
  if (role === 'owner' && req.user.role !== 'owner') {
    return res.status(403).json({
      success: false,
      error: 'Only a System Owner can create an Owner account.'
    });
  }

  const complexity = validateComplexPassword(password);
  if (!complexity.valid) {
    return res.status(400).json({ success: false, error: complexity.error });
  }

  const existing = (dbStore.users || []).find(
    u => u.email && u.email.toLowerCase() === email
  );
  if (existing) {
    return res.status(409).json({
      success: false,
      error: `A user with email '${email}' already exists.`
    });
  }

  let agentId = body.agentId !== undefined && body.agentId !== null && body.agentId !== ''
    ? Number(body.agentId)
    : null;
  if (agentId !== null && (!Number.isFinite(agentId) || agentId <= 0)) {
    return res.status(400).json({ success: false, error: 'agentId must be a valid positive number.' });
  }

  const nowIso = new Date().toISOString();
  let createdAgent = null;

  // Auto-create a linked dbStore.agents record when creating a Field Sales Rep without an explicit agentId
  if (role === 'agent' && agentId === null) {
    if (!Array.isArray(dbStore.agents)) dbStore.agents = [];
    const newAgentId = nextNumericId(dbStore.agents, 1);
    createdAgent = {
      id: newAgentId,
      name,
      area: branch || 'General Territory',
      phone: (body.phone ?? '').toString().trim(),
      email,
      login_email: email,
      created_at: nowIso
    };
    dbStore.agents.push(createdAgent);
    agentId = newAgentId;
  }

  const baseUsername = email.split('@')[0].replace(/[^a-z0-9._-]/g, '') || `user_${Date.now()}`;
  const { hash, salt } = hashPassword(password);

  const newUser = {
    id: nextNumericId(dbStore.users, 1),
    name,
    email,
    username: baseUsername,
    role,
    active,
    branch,
    agent_id: agentId,
    supervised_agent_ids: role === 'supervisor' ? supervisedAgentIds : [],
    salt,
    password_hash: hash,
    created_at: nowIso,
    updated_at: nowIso
  };

  if (!Array.isArray(dbStore.users)) dbStore.users = [];
  dbStore.users.push(newUser);

  appendBronzeEvent(dbStore, 'user_admin_event', {
    action: 'create_user',
    targetUserId: newUser.id,
    targetEmail: newUser.email,
    targetRole: newUser.role,
    branch: newUser.branch,
    autoCreatedAgentId: createdAgent ? createdAgent.id : null
  }, req.user);

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'user_admin';
  req.auditEvent.action = 'ADMIN_USER_CREATED';
  req.auditEvent.details = `Created user '${newUser.email}' with role '${newUser.role}'`;

  return res.status(201).json({
    success: true,
    message: `User '${newUser.name}' created successfully.`,
    user: sanitizeUser(newUser),
    createdAgent
  });
});

// PATCH /api/admin/users/:id
router.patch('/users/:id', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const targetId = String(req.params.id);
  const user = (dbStore.users || []).find(u => String(u.id) === targetId);
  if (!user) {
    return res.status(404).json({ success: false, error: `User '${targetId}' not found.` });
  }

  const body = req.body || {};

  // Security Guardrail: non-owners cannot edit an existing owner account
  if (user.role === 'owner' && req.user.role !== 'owner') {
    return res.status(403).json({
      success: false,
      error: 'Only a System Owner can modify an Owner account.'
    });
  }

  // Validate incoming role if provided
  let nextRole = user.role;
  if (body.role !== undefined) {
    const candidateRole = String(body.role).trim().toLowerCase();
    if (!isKnownRole(candidateRole)) {
      return res.status(400).json({
        success: false,
        error: `Invalid role '${candidateRole}'. Allowed roles: ${getAllRoles().map(r => r.key).join(', ')}.`
      });
    }
    // Security Guardrail: non-owners cannot promote any user to owner
    if (candidateRole === 'owner' && req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        error: 'Only a System Owner can promote a user to Owner.'
      });
    }
    nextRole = candidateRole;
  }

  // Validate active flag & self-lockout / last-owner guardrails
  const nextActive = body.active !== undefined ? Boolean(body.active) : (user.active !== false);
  if (nextActive === false && String(user.id) === String(req.user.id)) {
    return res.status(400).json({
      success: false,
      error: 'You cannot deactivate your own account.'
    });
  }
  if (user.role === 'owner' && (nextRole !== 'owner' || nextActive === false)) {
    if (countActiveOwners(user.id) < 1) {
      return res.status(400).json({
        success: false,
        error: 'Cannot demote or deactivate the last active System Owner.'
      });
    }
  }

  // Validate name if provided
  if (body.name !== undefined) {
    const trimmedName = String(body.name).trim();
    if (!trimmedName || trimmedName.length > 120) {
      return res.status(400).json({ success: false, error: 'Name must be 1–120 characters.' });
    }
    user.name = trimmedName;
  }

  // Validate email if provided
  if (body.email !== undefined) {
    const nextEmail = String(body.email).trim().toLowerCase();
    if (!nextEmail || !EMAIL_REGEX.test(nextEmail)) {
      return res.status(400).json({ success: false, error: 'A valid email address is required.' });
    }
    const duplicate = (dbStore.users || []).find(
      u => String(u.id) !== String(user.id) && u.email && u.email.toLowerCase() === nextEmail
    );
    if (duplicate) {
      return res.status(409).json({
        success: false,
        error: `Another user with email '${nextEmail}' already exists.`
      });
    }
    user.email = nextEmail;
  }

  // Validate newPassword if provided
  if (body.newPassword !== undefined && body.newPassword !== null && String(body.newPassword).length > 0) {
    const complexity = validateComplexPassword(body.newPassword);
    if (!complexity.valid) {
      return res.status(400).json({ success: false, error: complexity.error });
    }
    const { hash, salt } = hashPassword(body.newPassword);
    user.password_hash = hash;
    user.salt = salt;
  }

  // Apply role, branch, agentId, supervisedAgentIds, active
  user.role = nextRole;
  user.active = nextActive;

  if (body.branch !== undefined) {
    user.branch = body.branch !== null && String(body.branch).trim() !== ''
      ? String(body.branch).trim()
      : null;
  }

  if (body.agentId !== undefined) {
    if (body.agentId === null || body.agentId === '') {
      user.agent_id = null;
    } else {
      const parsedAgentId = Number(body.agentId);
      if (!Number.isFinite(parsedAgentId) || parsedAgentId <= 0) {
        return res.status(400).json({ success: false, error: 'agentId must be a valid positive number.' });
      }
      user.agent_id = parsedAgentId;
    }
  }

  if (body.supervisedAgentIds !== undefined || body.supervised_agent_ids !== undefined) {
    user.supervised_agent_ids = normalizeSupervisedIds(body.supervisedAgentIds ?? body.supervised_agent_ids);
  }

  user.updated_at = new Date().toISOString();

  appendBronzeEvent(dbStore, 'user_admin_event', {
    action: 'update_user',
    targetUserId: user.id,
    targetEmail: user.email,
    targetRole: user.role,
    active: user.active,
    branch: user.branch,
    passwordReset: Boolean(body.newPassword)
  }, req.user);

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'user_admin';
  req.auditEvent.action = 'ADMIN_USER_UPDATED';
  req.auditEvent.details = `Updated user '${user.email}' (role=${user.role}, active=${user.active})`;

  return res.json({
    success: true,
    message: `User '${user.name}' updated successfully.`,
    user: sanitizeUser(user)
  });
});

// DELETE /api/admin/users/:id (soft-deactivate)
router.delete('/users/:id', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const targetId = String(req.params.id);
  const user = (dbStore.users || []).find(u => String(u.id) === targetId);
  if (!user) {
    return res.status(404).json({ success: false, error: `User '${targetId}' not found.` });
  }

  // Security Guardrails
  if (user.role === 'owner' && req.user.role !== 'owner') {
    return res.status(403).json({
      success: false,
      error: 'Only a System Owner can deactivate an Owner account.'
    });
  }
  if (String(user.id) === String(req.user.id)) {
    return res.status(400).json({
      success: false,
      error: 'You cannot deactivate your own account.'
    });
  }
  if (user.role === 'owner' && countActiveOwners(user.id) < 1) {
    return res.status(400).json({
      success: false,
      error: 'Cannot deactivate the last active System Owner.'
    });
  }

  user.active = false;
  user.updated_at = new Date().toISOString();

  appendBronzeEvent(dbStore, 'user_admin_event', {
    action: 'deactivate_user',
    targetUserId: user.id,
    targetEmail: user.email,
    targetRole: user.role
  }, req.user);

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'user_admin';
  req.auditEvent.action = 'ADMIN_USER_DEACTIVATED';
  req.auditEvent.details = `Soft-deactivated user '${user.email}'`;

  return res.json({
    success: true,
    message: `User '${user.name}' has been deactivated.`,
    user: sanitizeUser(user)
  });
});

// ==========================================
// Sprint 31: Configurable Role & Permission Matrix
// ==========================================

// GET /api/admin/roles
router.get('/roles', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);
  return res.json({ success: true, roles: getAllRoles() });
});

// POST /api/admin/roles (Create custom role + initial permissions)
router.post('/roles', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const body = req.body || {};
  const label = (body.label ?? body.name ?? '').toString().trim();
  const rawKey = (body.key ?? label)
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const description = (body.description ?? '').toString().trim().slice(0, 240);
  const cloneFromRole = (body.cloneFromRole ?? 'agent').toString().trim().toLowerCase();

  if (!label || label.length > 60) {
    return res.status(400).json({ success: false, error: 'Role label (1–60 characters) is required.' });
  }
  if (!CUSTOM_ROLE_KEY_REGEX.test(rawKey) || RESERVED_ROLE_KEYS.has(rawKey)) {
    return res.status(400).json({
      success: false,
      error: 'Role key must start with a letter and contain 2–32 lowercase letters, numbers, or underscores.'
    });
  }
  if (isKnownRole(rawKey)) {
    return res.status(409).json({ success: false, error: `Role '${rawKey}' already exists.` });
  }

  let initialPerms = buildBlankRoleMatrix();
  if (cloneFromRole && cloneFromRole !== 'none' && isKnownRole(cloneFromRole) && dbStore.role_permissions[cloneFromRole]) {
    initialPerms = JSON.parse(JSON.stringify(dbStore.role_permissions[cloneFromRole]));
    // Never auto-grant user_admin to newly created custom roles by default unless explicitly toggled later
    if (initialPerms.user_admin) {
      for (const act of PERMISSION_ACTIONS) initialPerms.user_admin[act] = false;
    }
  }

  const newRole = {
    key: rawKey,
    label,
    description: description || `Custom role (${label})`,
    isSystem: false,
    createdAt: new Date().toISOString(),
    createdBy: req.user.email || req.user.username
  };

  if (!Array.isArray(dbStore.custom_roles)) dbStore.custom_roles = [];
  dbStore.custom_roles.push(newRole);
  dbStore.role_permissions[rawKey] = initialPerms;

  appendBronzeEvent(dbStore, 'custom_role_created', {
    roleKey: rawKey,
    label,
    cloneFromRole
  }, req.user);

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'user_admin';
  req.auditEvent.action = 'CUSTOM_ROLE_CREATED';
  req.auditEvent.details = `Created custom role '${label}' (${rawKey})`;

  return res.status(201).json({
    success: true,
    message: `Custom role '${label}' created successfully.`,
    role: newRole,
    roles: getAllRoles(),
    matrix: dbStore.role_permissions
  });
});

// DELETE /api/admin/roles/:key (Delete unused custom role)
router.delete('/roles/:key', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const key = String(req.params.key || '').trim().toLowerCase();
  if (VALID_ROLE_SET.has(key)) {
    return res.status(403).json({ success: false, error: `Built-in system role '${key}' cannot be deleted.` });
  }
  const idx = (dbStore.custom_roles || []).findIndex(r => r.key === key);
  if (idx === -1) {
    return res.status(404).json({ success: false, error: `Custom role '${key}' not found.` });
  }
  const assignedUsers = (dbStore.users || []).filter(u => u.role === key && u.active !== false);
  if (assignedUsers.length > 0) {
    return res.status(409).json({
      success: false,
      error: `Cannot delete role '${key}' while ${assignedUsers.length} active user(s) are assigned to it. Reassign them first.`
    });
  }

  const [removed] = dbStore.custom_roles.splice(idx, 1);
  delete dbStore.role_permissions[key];

  appendBronzeEvent(dbStore, 'custom_role_deleted', { roleKey: key, label: removed.label }, req.user);
  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  return res.json({
    success: true,
    message: `Custom role '${removed.label}' deleted.`,
    roles: getAllRoles(),
    matrix: dbStore.role_permissions
  });
});

// GET /api/admin/permissions
router.get('/permissions', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  return res.json({
    success: true,
    modules: PERMISSION_MODULES,
    actions: PERMISSION_ACTIONS,
    roles: getAllRoles(),
    matrix: dbStore.role_permissions
  });
});

// PUT /api/admin/permissions/:role
router.put('/permissions/:role', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const role = String(req.params.role || '').trim().toLowerCase();
  if (!isKnownRole(role)) {
    return res.status(400).json({
      success: false,
      error: `Unknown role '${role}'. Allowed roles: ${getAllRoles().map(r => r.key).join(', ')}.`
    });
  }
  if (!dbStore.role_permissions[role]) {
    dbStore.role_permissions[role] = buildBlankRoleMatrix();
  }

  // Security Guardrail: owner permissions are protected
  if (role === 'owner' && req.user.role !== 'owner') {
    return res.status(403).json({
      success: false,
      error: 'Owner role permissions are protected and cannot be modified by non-owners.'
    });
  }

  const incoming = (req.body && req.body.permissions && typeof req.body.permissions === 'object')
    ? req.body.permissions
    : req.body;

  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    return res.status(400).json({
      success: false,
      error: 'Request body must be a JSON object mapping module keys to action booleans.'
    });
  }

  const moduleEntries = Object.entries(incoming);
  if (moduleEntries.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'At least one module permission entry is required.'
    });
  }

  // Strict allowlist validation on all module keys, action keys, and boolean values
  for (const [modKey, actionsObj] of moduleEntries) {
    if (!VALID_MODULE_SET.has(modKey)) {
      return res.status(400).json({
        success: false,
        error: `Unknown module key '${modKey}'.`
      });
    }
    if (!actionsObj || typeof actionsObj !== 'object' || Array.isArray(actionsObj)) {
      return res.status(400).json({
        success: false,
        error: `Permissions for module '${modKey}' must be an object of boolean flags.`
      });
    }
    for (const [actKey, flag] of Object.entries(actionsObj)) {
      if (!VALID_ACTION_SET.has(actKey)) {
        return res.status(400).json({
          success: false,
          error: `Unknown action '${actKey}' for module '${modKey}'. Allowed: ${PERMISSION_ACTIONS.join(', ')}.`
        });
      }
      if (typeof flag !== 'boolean') {
        return res.status(400).json({
          success: false,
          error: `Action '${actKey}' on module '${modKey}' must be a boolean.`
        });
      }
    }
  }

  // Owner lockout protection: cannot revoke owner user_admin.view or user_admin.edit
  if (role === 'owner' && incoming.user_admin) {
    if (incoming.user_admin.view === false || incoming.user_admin.edit === false) {
      return res.status(403).json({
        success: false,
        error: 'Owner role permissions are protected: user_admin.view and user_admin.edit cannot be disabled.'
      });
    }
  }

  // Merge validated updates into dbStore.role_permissions[role]
  const currentRoleMatrix = dbStore.role_permissions[role];
  for (const [modKey, actionsObj] of moduleEntries) {
    for (const [actKey, flag] of Object.entries(actionsObj)) {
      currentRoleMatrix[modKey][actKey] = flag;
    }
  }

  appendBronzeEvent(dbStore, 'permission_matrix_updated', {
    action: 'update_role_permissions',
    targetRole: role,
    updatedModules: moduleEntries.map(([k]) => k)
  }, req.user);

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'user_admin';
  req.auditEvent.action = 'PERMISSION_MATRIX_UPDATED';
  req.auditEvent.details = `Updated permission matrix for role '${role}' (${moduleEntries.length} module(s))`;

  return res.json({
    success: true,
    message: `Permissions for role '${role}' updated successfully.`,
    role,
    permissions: dbStore.role_permissions[role],
    matrix: dbStore.role_permissions
  });
});

// POST /api/admin/permissions/reset
router.post('/permissions/reset', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);

  const prevOwnerPerms = dbStore.role_permissions?.owner
    ? JSON.parse(JSON.stringify(dbStore.role_permissions.owner))
    : null;
  dbStore.role_permissions = cloneDefaultRolePermissions();
  if (req.user.role !== 'owner' && prevOwnerPerms) {
    dbStore.role_permissions.owner = prevOwnerPerms;
  }

  appendBronzeEvent(dbStore, 'permission_matrix_updated', {
    action: 'reset_defaults',
    targetRole: 'all'
  }, req.user);

  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);

  req.auditEvent.category = 'user_admin';
  req.auditEvent.action = 'PERMISSION_MATRIX_RESET';
  req.auditEvent.details = `Reset role permission matrix to factory defaults`;

  return res.json({
    success: true,
    message: 'Role permission matrix reset to factory defaults.',
    matrix: dbStore.role_permissions
  });
});

// ==========================================
// SPR-40: Commercial Policy Guardrails (Admin-Managed)
// ==========================================
router.get('/commercial-policies', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);
  return res.json({ success: true, policies: dbStore.commercial_policies });
});

router.put('/commercial-policies', async (req, res) => {
  await ensureFreshCloudSync();
  ensureSyncStoreFields(dbStore);
  const body = req.body || {};
  const pol = dbStore.commercial_policies;
  if (typeof body.requireActiveShiftForOrders === 'boolean') pol.requireActiveShiftForOrders = body.requireActiveShiftForOrders;
  if (typeof body.blockLoadoutOnUnresolvedEod === 'boolean') pol.blockLoadoutOnUnresolvedEod = body.blockLoadoutOnUnresolvedEod;
  if (typeof body.enforcePromoMarginFloor === 'boolean') pol.enforcePromoMarginFloor = body.enforcePromoMarginFloor;
  if (body.eodCashToleranceEgp !== undefined && Number.isFinite(Number(body.eodCashToleranceEgp)) && Number(body.eodCashToleranceEgp) >= 0) {
    pol.eodCashToleranceEgp = Math.round(Number(body.eodCashToleranceEgp) * 100) / 100;
  }
  if (body.promoMarginFloorPct !== undefined && Number.isFinite(Number(body.promoMarginFloorPct)) && Number(body.promoMarginFloorPct) >= 0 && Number(body.promoMarginFloorPct) <= 80) {
    pol.promoMarginFloorPct = Math.round(Number(body.promoMarginFloorPct) * 10) / 10;
  }
  if (body.modernTradeOffInvoiceRebatePct !== undefined && Number.isFinite(Number(body.modernTradeOffInvoiceRebatePct)) && Number(body.modernTradeOffInvoiceRebatePct) >= 0 && Number(body.modernTradeOffInvoiceRebatePct) <= 30) {
    pol.modernTradeOffInvoiceRebatePct = Math.round(Number(body.modernTradeOffInvoiceRebatePct) * 10) / 10;
  }
  appendBronzeEvent(dbStore, 'commercial_policy_updated', { policies: { ...pol } }, req.user);
  saveDbStore(dbStore);
  await persistToBlobIfConfigured(dbStore);
  return res.json({ success: true, policies: pol });
});

export default router;
