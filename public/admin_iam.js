/* Bassem Sales Platform — Live Admin IAM & Role Permission Matrix Console */
(function () {
  'use strict';

  const API_BASE = '/api';
  const ADMIN_ROLES = new Set(['owner', 'admin', 'regional_manager']);
  const ROLE_LABELS = {
    owner: 'Owner',
    admin: 'Administrator',
    regional_manager: 'Regional Manager',
    supervisor: 'Branch Supervisor',
    agent: 'Field Sales Rep',
    technician: 'Maintenance Technician'
  };

  const state = {
    open: false,
    activeTab: 'users',
    token: null,
    currentUser: null,
    users: [],
    roles: [],
    branches: ['CE', 'Alex', 'Delta', 'Upper Egypt', 'Giza'],
    agents: [],
    modules: [],
    actions: ['view', 'create', 'edit', 'approve', 'delete', 'export'],
    matrix: {},
    selectedMatrixRole: 'supervisor',
    searchQuery: '',
    showForm: false,
    editingUser: null,
    loading: false
  };

  function escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function readStoredToken() {
    const keys = ['bsp_iam_token', 'flutter.auth_token', 'auth_token'];
    for (const k of keys) {
      try {
        let raw = window.localStorage.getItem(k);
        if (!raw) continue;
        raw = raw.trim();
        if (raw.startsWith('"') && raw.endsWith('"')) {
          try { raw = JSON.parse(raw); } catch (_) {}
        }
        if (typeof raw === 'string' && raw.split('.').length === 3) {
          return raw;
        }
      } catch (_) {}
    }
    return null;
  }

  function showToast(message, type) {
    const existing = document.getElementById('bsp-iam-toast');
    if (existing) existing.remove();
    const el = document.createElement('div');
    el.id = 'bsp-iam-toast';
    el.className = 'iam-toast ' + (type || 'info');
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 3600);
  }

  async function apiFetch(path, options) {
    const opts = Object.assign({ method: 'GET' }, options || {});
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (state.token) {
      headers['Authorization'] = 'Bearer ' + state.token;
    }
    const res = await fetch(API_BASE + path, {
      method: opts.method,
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    let data = {};
    try {
      data = await res.json();
    } catch (_) {}
    if (!res.ok || data.success === false) {
      const err = new Error(data.error || ('Request failed (' + res.status + ')'));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function verifySession() {
    state.token = readStoredToken();
    if (!state.token) {
      state.currentUser = null;
      return false;
    }
    try {
      const res = await apiFetch('/auth/me');
      if (res.user && ADMIN_ROLES.has(res.user.role)) {
        state.currentUser = res.user;
        return true;
      }
      state.currentUser = null;
      return false;
    } catch (_) {
      state.currentUser = null;
      return false;
    }
  }

  async function loadAllData() {
    state.loading = true;
    renderModalBody();
    try {
      const [usersRes, permsRes] = await Promise.all([
        apiFetch('/admin/users'),
        apiFetch('/admin/permissions')
      ]);
      state.users = usersRes.users || [];
      state.roles = usersRes.roles || permsRes.roles || [];
      state.branches = usersRes.branches || state.branches;
      state.agents = usersRes.agents || [];
      state.modules = permsRes.modules || [];
      state.actions = permsRes.actions || state.actions;
      state.matrix = permsRes.matrix || {};
    } catch (err) {
      showToast(err.message || 'Failed to load admin IAM data', 'error');
    } finally {
      state.loading = false;
      renderModal();
    }
  }

  async function openConsole() {
    state.open = true;
    const backdrop = document.getElementById('bsp-iam-backdrop');
    if (backdrop) backdrop.classList.add('open');
    const ok = await verifySession();
    renderModal();
    if (ok) {
      await loadAllData();
    }
  }

  function closeConsole() {
    state.open = false;
    state.showForm = false;
    state.editingUser = null;
    const backdrop = document.getElementById('bsp-iam-backdrop');
    if (backdrop) backdrop.classList.remove('open');
  }

  function renderHeader() {
    const userBadge = state.currentUser
      ? `<span class="iam-user-pill">${escapeHtml(state.currentUser.name || state.currentUser.email)} (${escapeHtml(state.currentUser.role)})</span>
         <button class="iam-btn iam-btn-sm" id="iam-signout-btn" type="button">Sign Out</button>`
      : '';
    return `
      <div class="iam-header">
        <div class="iam-header-title">
          <div class="iam-header-badge">🛡️</div>
          <div>
            <h2>Admin IAM &amp; Permission Matrix</h2>
            <div class="iam-header-sub">Admin-Managed Users, Custom Roles &amp; Module Permissions</div>
          </div>
        </div>
        <div class="iam-header-actions">
          ${userBadge}
          <button class="iam-btn iam-btn-sm" id="iam-close-btn" type="button">✕ Close</button>
        </div>
      </div>
    `;
  }

  function renderLoginView() {
    return `
      <div class="iam-login-card">
        <h3>Administrator Sign-In</h3>
        <p>Sign in with an Owner, Admin, or Regional Manager account to manage users and role permissions.</p>
        <form id="iam-login-form">
          <div class="iam-field">
            <label for="iam-login-email">Email or Username</label>
            <input id="iam-login-email" class="iam-input" type="text" placeholder="admin@sales.com" required />
          </div>
          <div class="iam-field">
            <label for="iam-login-password">Password</label>
            <input id="iam-login-password" class="iam-input" type="password" placeholder="Enter password" required />
          </div>
          <button type="submit" class="iam-btn iam-btn-primary" style="width:100%;justify-content:center;margin-top:6px;">Sign In to Admin Console</button>
        </form>
      </div>
    `;
  }

  function renderUserForm() {
    if (!state.showForm) return '';
    const u = state.editingUser;
    const isEdit = Boolean(u);
    const currentRole = isEdit ? u.role : 'agent';
    const currentBranch = isEdit ? (u.branch || '') : '';
    const currentSupIds = new Set(isEdit && Array.isArray(u.supervisedAgentIds) ? u.supervisedAgentIds.map(Number) : []);
    const isOwnerActor = state.currentUser && state.currentUser.role === 'owner';

    const availableRoles = (state.roles && state.roles.length > 0)
      ? state.roles.filter(r => isOwnerActor || r.key !== 'owner')
      : [
          ...(isOwnerActor ? [{ key: 'owner', label: 'Owner' }] : []),
          { key: 'admin', label: 'Administrator' },
          { key: 'regional_manager', label: 'Regional Manager' },
          { key: 'supervisor', label: 'Branch Supervisor' },
          { key: 'agent', label: 'Field Sales Rep' },
          { key: 'technician', label: 'Maintenance Technician' }
        ];
    const roleOptions = availableRoles
      .map(r => `<option value="${escapeHtml(r.key)}" ${currentRole === r.key ? 'selected' : ''}>${escapeHtml(r.label || ROLE_LABELS[r.key] || r.key)}${r.isSystem === false ? ' (Custom)' : ''}</option>`)
      .join('');

    const branchOptions = ['<option value="">— Global / None —</option>']
      .concat(state.branches.map(b => `<option value="${escapeHtml(b)}" ${currentBranch === b ? 'selected' : ''}>${escapeHtml(b)}</option>`))
      .join('');

    const agentsChecklist = state.agents.length === 0
      ? '<span style="font-size:12px;color:#94a3b8;">No agents available yet.</span>'
      : state.agents.map(a => `
          <label class="iam-agent-chip">
            <input type="checkbox" class="iam-sup-agent-cb" value="${escapeHtml(a.id)}" ${currentSupIds.has(Number(a.id)) ? 'checked' : ''} />
            <span>${escapeHtml(a.name)}${a.area ? ' (' + escapeHtml(a.area) + ')' : ''}</span>
          </label>
        `).join('');

    return `
      <div class="iam-form-panel">
        <h4>${isEdit ? 'Edit User: ' + escapeHtml(u.name) : '+ Create New User'}</h4>
        <form id="iam-user-form">
          <div class="iam-form-grid">
            <div class="iam-field">
              <label for="iam-f-name">Full Name</label>
              <input id="iam-f-name" class="iam-input" type="text" required value="${escapeHtml(isEdit ? u.name : '')}" placeholder="e.g. Karim Hassan" />
            </div>
            <div class="iam-field">
              <label for="iam-f-email">Email Address</label>
              <input id="iam-f-email" class="iam-input" type="email" required value="${escapeHtml(isEdit ? u.email : '')}" placeholder="karim@sales.com" />
            </div>
            <div class="iam-field">
              <label for="iam-f-password">${isEdit ? 'New Password (leave blank to keep)' : 'Password (8+ chars, upper, lower, number, symbol)'}</label>
              <input id="iam-f-password" class="iam-input" type="password" ${isEdit ? '' : 'required'} placeholder="e.g. Sales@2026!" />
            </div>
            <div class="iam-field">
              <label for="iam-f-role">Role</label>
              <select id="iam-f-role" class="iam-select">${roleOptions}</select>
            </div>
            <div class="iam-field">
              <label for="iam-f-branch">Branch</label>
              <select id="iam-f-branch" class="iam-select">${branchOptions}</select>
            </div>
            ${isEdit ? `
            <div class="iam-field">
              <label for="iam-f-active">Account Status</label>
              <select id="iam-f-active" class="iam-select">
                <option value="true" ${u.active !== false ? 'selected' : ''}>Active</option>
                <option value="false" ${u.active === false ? 'selected' : ''}>Disabled</option>
              </select>
            </div>` : ''}
          </div>
          <div class="iam-field" id="iam-sup-agents-wrap" style="display:${currentRole === 'supervisor' ? 'flex' : 'none'};margin-top:6px;">
            <label>Supervised Field Reps (Branch Supervisor Scope)</label>
            <div class="iam-agents-box">${agentsChecklist}</div>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
            <button type="button" class="iam-btn" id="iam-cancel-form-btn">Cancel</button>
            <button type="submit" class="iam-btn iam-btn-primary">${isEdit ? 'Save Changes' : 'Create User'}</button>
          </div>
        </form>
      </div>
    `;
  }

  function renderUsersTab() {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = state.users.filter(u =>
      !q ||
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.role || '').toLowerCase().includes(q) ||
      (u.branch || '').toLowerCase().includes(q)
    );
    const activeCount = state.users.filter(u => u.active !== false).length;
    const isOwnerActor = state.currentUser && state.currentUser.role === 'owner';

    const rows = filtered.map(u => {
      const roleClass = 'iam-role-' + escapeHtml(u.role);
      const roleLabel = ROLE_LABELS[u.role] || u.role;
      const canEdit = u.role !== 'owner' || isOwnerActor;
      const isSelf = state.currentUser && String(state.currentUser.id) === String(u.id);
      return `
        <tr>
          <td><strong>${escapeHtml(u.name)}</strong></td>
          <td>${escapeHtml(u.email)}</td>
          <td><span class="iam-role-badge ${roleClass}">${escapeHtml(roleLabel)}</span></td>
          <td>${escapeHtml(u.branch || '—')}</td>
          <td>${u.active !== false ? '<span class="iam-status-active">● Active</span>' : '<span class="iam-status-disabled">● Disabled</span>'}</td>
          <td style="white-space:nowrap;">
            <button type="button" class="iam-btn iam-btn-sm iam-edit-user-btn" data-id="${escapeHtml(u.id)}" ${canEdit ? '' : 'disabled title="Owner accounts can only be edited by System Owner"'}>Edit</button>
            ${u.active !== false && !isSelf && canEdit ? `<button type="button" class="iam-btn iam-btn-sm iam-btn-danger iam-deactivate-user-btn" data-id="${escapeHtml(u.id)}" style="margin-left:4px;">Deactivate</button>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="iam-toolbar">
        <div class="iam-kpis">
          <div class="iam-kpi">Total Users<strong>${state.users.length}</strong></div>
          <div class="iam-kpi">Active<strong>${activeCount}</strong></div>
          <div class="iam-kpi">Disabled<strong>${state.users.length - activeCount}</strong></div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <input id="iam-user-search" class="iam-input" type="search" placeholder="Search name, email, role..." value="${escapeHtml(state.searchQuery)}" style="width:220px;" />
          <button type="button" class="iam-btn iam-btn-primary" id="iam-add-user-btn">+ Add User</button>
        </div>
      </div>
      ${renderUserForm()}
      <div class="iam-table-wrap">
        <table class="iam-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Branch</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${rows || '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px;">No matching users found.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderMatrixTab() {
    const allRoles = (state.roles && state.roles.length > 0)
      ? state.roles
      : ['owner', 'admin', 'regional_manager', 'supervisor', 'agent', 'technician'].map(k => ({ key: k, label: ROLE_LABELS[k] || k, isSystem: true }));
    const selectedRole = state.selectedMatrixRole;
    const selectedRoleObj = allRoles.find(r => r.key === selectedRole) || { key: selectedRole, label: ROLE_LABELS[selectedRole] || selectedRole, isSystem: true };
    const roleMatrix = state.matrix[selectedRole] || {};
    const isOwnerActor = state.currentUser && state.currentUser.role === 'owner';
    const roleLocked = selectedRole === 'owner' && !isOwnerActor;

    const pills = allRoles.map(r => `
      <button type="button" class="iam-role-pill ${selectedRole === r.key ? 'active' : ''}" data-role="${escapeHtml(r.key)}">
        ${escapeHtml(r.label || ROLE_LABELS[r.key] || r.key)}${r.isSystem === false ? ' ✦' : ''}
      </button>
    `).join('');

    const cloneOptions = ['<option value="none">Blank (All Unchecked)</option>']
      .concat(allRoles.filter(r => r.key !== 'owner').map(r => `<option value="${escapeHtml(r.key)}" ${r.key === 'agent' ? 'selected' : ''}>Copy from ${escapeHtml(r.label || r.key)}</option>`))
      .join('');

    const newRoleFormHtml = state.showNewRoleForm ? `
      <div class="iam-form-panel" style="margin-bottom:14px;">
        <h4>+ Create Custom Role</h4>
        <form id="iam-new-role-form">
          <div class="iam-form-grid">
            <div class="iam-field">
              <label for="iam-r-label">Role Name</label>
              <input id="iam-r-label" class="iam-input" type="text" required placeholder="e.g. Finance Controller" />
            </div>
            <div class="iam-field">
              <label for="iam-r-key">Role Key (optional, auto-generated)</label>
              <input id="iam-r-key" class="iam-input" type="text" placeholder="e.g. finance_controller" />
            </div>
            <div class="iam-field">
              <label for="iam-r-clone">Starting Permissions Template</label>
              <select id="iam-r-clone" class="iam-select">${cloneOptions}</select>
            </div>
            <div class="iam-field">
              <label for="iam-r-desc">Description</label>
              <input id="iam-r-desc" class="iam-input" type="text" placeholder="Brief role purpose" />
            </div>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px;">
            <button type="button" class="iam-btn" id="iam-cancel-role-btn">Cancel</button>
            <button type="submit" class="iam-btn iam-btn-primary">Create Role</button>
          </div>
        </form>
      </div>
    ` : '';

    const actionHeaders = state.actions.map(a => `<th style="text-align:center;">${escapeHtml(a)}</th>`).join('');
    const rows = state.modules.map(mod => {
      const perms = roleMatrix[mod.key] || {};
      const checks = state.actions.map(act => {
        const checked = Boolean(perms[act]);
        const isOwnerAdminLock = selectedRole === 'owner' && mod.key === 'user_admin' && (act === 'view' || act === 'edit');
        const disabled = roleLocked || isOwnerAdminLock;
        return `
          <td style="text-align:center;">
            <input type="checkbox" class="iam-matrix-check" data-mod="${escapeHtml(mod.key)}" data-act="${escapeHtml(act)}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
          </td>
        `;
      }).join('');
      return `
        <tr>
          <td>
            <span class="iam-cat-pill">${escapeHtml(mod.category || 'Core')}</span>
            <strong>${escapeHtml(mod.label)}</strong>
          </td>
          ${checks}
        </tr>
      `;
    }).join('');

    return `
      <div class="iam-toolbar">
        <div class="iam-role-pills">${pills}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="iam-btn" id="iam-new-role-btn">+ New Role</button>
          ${selectedRoleObj.isSystem === false ? '<button type="button" class="iam-btn" id="iam-delete-role-btn" style="border-color:rgba(239,68,68,0.5);color:#fca5a5;">🗑 Delete Role</button>' : ''}
          <button type="button" class="iam-btn" id="iam-reset-matrix-btn">↺ Reset Defaults</button>
          <button type="button" class="iam-btn iam-btn-primary" id="iam-save-matrix-btn" ${roleLocked ? 'disabled' : ''}>💾 Save Matrix</button>
        </div>
      </div>
      ${newRoleFormHtml}
      ${roleLocked ? '<div style="margin-bottom:10px;padding:8px 12px;border-radius:8px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);color:#fde68a;font-size:12px;">Owner permissions are protected and can only be edited by a System Owner.</div>' : ''}
      <div class="iam-table-wrap" style="max-height:480px;overflow-y:auto;">
        <table class="iam-table">
          <thead>
            <tr>
              <th>Platform Module (${state.modules.length})</th>
              ${actionHeaders}
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderModalBody() {
    const bodyEl = document.getElementById('bsp-iam-body');
    if (!bodyEl) return;
    if (!state.currentUser) {
      bodyEl.innerHTML = renderLoginView();
      bindLoginEvents();
      return;
    }
    if (state.loading) {
      bodyEl.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">Loading Admin IAM Console...</div>';
      return;
    }
    bodyEl.innerHTML = state.activeTab === 'users' ? renderUsersTab() : renderMatrixTab();
    bindBodyEvents();
  }

  function renderModal() {
    const modal = document.getElementById('bsp-iam-modal');
    if (!modal) return;
    const tabsHtml = state.currentUser ? `
      <div class="iam-tabs">
        <button type="button" class="iam-tab ${state.activeTab === 'users' ? 'active' : ''}" data-tab="users">👥 Users &amp; Roles (${state.users.length})</button>
        <button type="button" class="iam-tab ${state.activeTab === 'matrix' ? 'active' : ''}" data-tab="matrix">🔐 Permission Matrix (${state.modules.length} Modules)</button>
      </div>
    ` : '';
    modal.innerHTML = `${renderHeader()}${tabsHtml}<div class="iam-body" id="bsp-iam-body"></div>`;
    bindChromeEvents();
    renderModalBody();
  }

  function bindChromeEvents() {
    const closeBtn = document.getElementById('iam-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', closeConsole);

    const signoutBtn = document.getElementById('iam-signout-btn');
    if (signoutBtn) {
      signoutBtn.addEventListener('click', () => {
        try {
          window.localStorage.removeItem('bsp_iam_token');
          window.localStorage.removeItem('auth_token');
          window.localStorage.removeItem('flutter.auth_token');
        } catch (_) {}
        state.token = null;
        state.currentUser = null;
        closeConsole();
        syncLauncherVisibility();
        window.location.reload();
      });
    }

    document.querySelectorAll('#bsp-iam-modal .iam-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.getAttribute('data-tab');
        renderModal();
      });
    });
  }

  function bindLoginEvents() {
    const form = document.getElementById('iam-login-form');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('iam-login-email').value.trim();
      const password = document.getElementById('iam-login-password').value;
      try {
        const res = await apiFetch('/auth/login', {
          method: 'POST',
          body: { email, password }
        });
        if (!res.user || !ADMIN_ROLES.has(res.user.role)) {
          showToast('Administrator, Regional Manager, or Owner role is required.', 'error');
          return;
        }
        state.token = res.token;
        state.currentUser = res.user;
        try { window.localStorage.setItem('bsp_iam_token', res.token); } catch (_) {}
        showToast('Signed in as ' + (res.user.name || res.user.email), 'success');
        renderModal();
        await loadAllData();
      } catch (err) {
        showToast(err.message || 'Sign-in failed', 'error');
      }
    });
  }

  function bindBodyEvents() {
    if (state.activeTab === 'users') {
      const searchInput = document.getElementById('iam-user-search');
      if (searchInput) {
        searchInput.addEventListener('input', (e) => {
          state.searchQuery = e.target.value;
          renderModalBody();
          const refreshed = document.getElementById('iam-user-search');
          if (refreshed) {
            refreshed.focus();
            refreshed.setSelectionRange(refreshed.value.length, refreshed.value.length);
          }
        });
      }

      const addBtn = document.getElementById('iam-add-user-btn');
      if (addBtn) {
        addBtn.addEventListener('click', () => {
          state.editingUser = null;
          state.showForm = true;
          renderModalBody();
        });
      }

      const cancelBtn = document.getElementById('iam-cancel-form-btn');
      if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
          state.showForm = false;
          state.editingUser = null;
          renderModalBody();
        });
      }

      const roleSelect = document.getElementById('iam-f-role');
      if (roleSelect) {
        roleSelect.addEventListener('change', () => {
          const wrap = document.getElementById('iam-sup-agents-wrap');
          if (wrap) wrap.style.display = roleSelect.value === 'supervisor' ? 'flex' : 'none';
        });
      }

      const userForm = document.getElementById('iam-user-form');
      if (userForm) {
        userForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = document.getElementById('iam-f-name').value.trim();
          const email = document.getElementById('iam-f-email').value.trim();
          const password = document.getElementById('iam-f-password').value;
          const role = document.getElementById('iam-f-role').value;
          const branch = document.getElementById('iam-f-branch').value || null;
          const supIds = Array.from(document.querySelectorAll('.iam-sup-agent-cb:checked')).map(cb => Number(cb.value));

          try {
            if (state.editingUser) {
              const activeEl = document.getElementById('iam-f-active');
              const payload = {
                name,
                email,
                role,
                branch,
                supervisedAgentIds: role === 'supervisor' ? supIds : [],
                active: activeEl ? activeEl.value === 'true' : true
              };
              if (password) payload.newPassword = password;
              await apiFetch('/admin/users/' + encodeURIComponent(state.editingUser.id), {
                method: 'PATCH',
                body: payload
              });
              showToast('User updated successfully', 'success');
            } else {
              await apiFetch('/admin/users', {
                method: 'POST',
                body: {
                  name,
                  email,
                  password,
                  role,
                  branch,
                  supervisedAgentIds: role === 'supervisor' ? supIds : []
                }
              });
              showToast('User created successfully', 'success');
            }
            state.showForm = false;
            state.editingUser = null;
            await loadAllData();
          } catch (err) {
            showToast(err.message || 'Operation failed', 'error');
          }
        });
      }

      document.querySelectorAll('.iam-edit-user-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          const found = state.users.find(u => String(u.id) === String(id));
          if (found) {
            state.editingUser = found;
            state.showForm = true;
            renderModalBody();
          }
        });
      });

      document.querySelectorAll('.iam-deactivate-user-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          try {
            await apiFetch('/admin/users/' + encodeURIComponent(id), { method: 'DELETE' });
            showToast('User deactivated', 'success');
            await loadAllData();
          } catch (err) {
            showToast(err.message || 'Failed to deactivate user', 'error');
          }
        });
      });
    } else {
      document.querySelectorAll('.iam-role-pill').forEach(btn => {
        btn.addEventListener('click', () => {
          state.selectedMatrixRole = btn.getAttribute('data-role');
          renderModalBody();
        });
      });

      document.querySelectorAll('.iam-matrix-check').forEach(cb => {
        cb.addEventListener('change', () => {
          const mod = cb.getAttribute('data-mod');
          const act = cb.getAttribute('data-act');
          const rk = state.selectedMatrixRole;
          if (!state.matrix[rk]) state.matrix[rk] = {};
          if (!state.matrix[rk][mod]) state.matrix[rk][mod] = {};
          state.matrix[rk][mod][act] = cb.checked;
        });
      });

      const saveBtn = document.getElementById('iam-save-matrix-btn');
      if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
          const rk = state.selectedMatrixRole;
          try {
            const res = await apiFetch('/admin/permissions/' + encodeURIComponent(rk), {
              method: 'PUT',
              body: { permissions: state.matrix[rk] }
            });
            if (res.matrix) state.matrix = res.matrix;
            showToast('Saved permission matrix for ' + (ROLE_LABELS[rk] || rk), 'success');
          } catch (err) {
            showToast(err.message || 'Failed to save permission matrix', 'error');
          }
        });
      }

      const newRoleBtn = document.getElementById('iam-new-role-btn');
      if (newRoleBtn) {
        newRoleBtn.addEventListener('click', () => {
          state.showNewRoleForm = !state.showNewRoleForm;
          renderModalBody();
        });
      }

      const cancelRoleBtn = document.getElementById('iam-cancel-role-btn');
      if (cancelRoleBtn) {
        cancelRoleBtn.addEventListener('click', () => {
          state.showNewRoleForm = false;
          renderModalBody();
        });
      }

      const newRoleForm = document.getElementById('iam-new-role-form');
      if (newRoleForm) {
        newRoleForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const label = (document.getElementById('iam-r-label')?.value || '').trim();
          const key = (document.getElementById('iam-r-key')?.value || '').trim();
          const cloneFromRole = document.getElementById('iam-r-clone')?.value || 'agent';
          const description = (document.getElementById('iam-r-desc')?.value || '').trim();
          try {
            const res = await apiFetch('/admin/roles', {
              method: 'POST',
              body: { label, key: key || undefined, cloneFromRole, description }
            });
            if (res.roles) state.roles = res.roles;
            if (res.matrix) state.matrix = res.matrix;
            if (res.role && res.role.key) state.selectedMatrixRole = res.role.key;
            state.showNewRoleForm = false;
            renderModalBody();
            showToast('Custom role "' + label + '" created!', 'success');
          } catch (err) {
            showToast(err.message || 'Failed to create role', 'error');
          }
        });
      }

      const deleteRoleBtn = document.getElementById('iam-delete-role-btn');
      if (deleteRoleBtn) {
        deleteRoleBtn.addEventListener('click', async () => {
          const rk = state.selectedMatrixRole;
          try {
            const res = await apiFetch('/admin/roles/' + encodeURIComponent(rk), { method: 'DELETE' });
            if (res.roles) state.roles = res.roles;
            if (res.matrix) state.matrix = res.matrix;
            state.selectedMatrixRole = 'supervisor';
            renderModalBody();
            showToast('Custom role deleted', 'success');
          } catch (err) {
            showToast(err.message || 'Failed to delete role', 'error');
          }
        });
      }

      const resetBtn = document.getElementById('iam-reset-matrix-btn');
      if (resetBtn) {
        resetBtn.addEventListener('click', async () => {
          try {
            const res = await apiFetch('/admin/permissions/reset', { method: 'POST' });
            if (res.matrix) state.matrix = res.matrix;
            renderModalBody();
            showToast('Permission matrix reset to factory defaults', 'success');
          } catch (err) {
            showToast(err.message || 'Failed to reset permission matrix', 'error');
          }
        });
      }
    }
  }

  function parseJwtPayload(tok) {
    try {
      const parts = String(tok || '').split('.');
      if (parts.length !== 3) return null;
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = atob(b64.padEnd(b64.length + (4 - (b64.length % 4)) % 4, '='));
      return JSON.parse(json);
    } catch (_) {
      return null;
    }
  }

  function isActiveAdminTokenPresent() {
    const tok = readStoredToken();
    if (!tok) return false;
    const payload = parseJwtPayload(tok);
    if (!payload || !ADMIN_ROLES.has(payload.role)) return false;
    if (payload.exp && Date.now() / 1000 > payload.exp) return false;
    return true;
  }

  function syncLauncherVisibility() {
    const btn = document.getElementById('bsp-iam-launcher');
    if (!btn) return;
    btn.style.display = isActiveAdminTokenPresent() ? 'inline-flex' : 'none';
  }

  function init() {
    if (document.getElementById('bsp-iam-launcher')) return;

    const launcher = document.createElement('button');
    launcher.id = 'bsp-iam-launcher';
    launcher.type = 'button';
    launcher.style.display = 'none';
    launcher.innerHTML = '<span>🛡️</span><span>Users &amp; Roles</span>';
    launcher.addEventListener('click', openConsole);
    document.body.appendChild(launcher);

    const backdrop = document.createElement('div');
    backdrop.id = 'bsp-iam-backdrop';
    backdrop.innerHTML = '<div id="bsp-iam-modal" role="dialog" aria-modal="true" aria-label="Admin Users and Permission Matrix"></div>';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeConsole();
    });
    document.body.appendChild(backdrop);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.open) closeConsole();
    });

    syncLauncherVisibility();
    window.addEventListener('storage', syncLauncherVisibility);
    setInterval(syncLauncherVisibility, 1200);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
