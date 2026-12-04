import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../theme/app_tokens.dart';

class AdminUsersViewScreen extends StatefulWidget {
  const AdminUsersViewScreen({super.key});

  @override
  State<AdminUsersViewScreen> createState() => _AdminUsersViewScreenState();
}

class _AdminUsersViewScreenState extends State<AdminUsersViewScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;

  bool _loading = true;
  bool _savingMatrix = false;
  String? _error;

  List<Map<String, dynamic>> _users = [];
  List<String> _branches = ['CE', 'Alex', 'Delta', 'Upper Egypt', 'Giza'];
  List<Map<String, dynamic>> _agents = [];

  List<Map<String, dynamic>> _modules = [];
  List<String> _actions = ['view', 'create', 'edit', 'approve', 'delete', 'export'];
  Map<String, Map<String, Map<String, bool>>> _matrix = {};
  String _selectedRole = 'supervisor';
  String _searchQuery = '';

  static const Map<String, String> _roleLabels = {
    'owner': 'Owner',
    'admin': 'Administrator',
    'regional_manager': 'Regional Manager',
    'supervisor': 'Branch Supervisor',
    'agent': 'Field Sales Rep',
    'technician': 'Maintenance Technician',
  };

  static const List<String> _roleOrder = [
    'owner',
    'admin',
    'regional_manager',
    'supervisor',
    'agent',
    'technician',
  ];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _loadAll();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadAll() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        ApiService.fetchAdminUsers(),
        ApiService.fetchPermissionMatrix(),
      ]);
      final usersRes = results[0];
      final permsRes = results[1];

      final rawUsers = (usersRes['users'] as List<dynamic>? ?? []);
      final rawBranches = (usersRes['branches'] as List<dynamic>? ?? []);
      final rawAgents = (usersRes['agents'] as List<dynamic>? ?? []);
      final rawModules = (permsRes['modules'] as List<dynamic>? ?? []);
      final rawActions = (permsRes['actions'] as List<dynamic>? ?? []);
      final rawMatrix = (permsRes['matrix'] as Map<dynamic, dynamic>? ?? {});

      final parsedMatrix = <String, Map<String, Map<String, bool>>>{};
      for (final entry in rawMatrix.entries) {
        final roleKey = entry.key.toString();
        final roleMap = <String, Map<String, bool>>{};
        if (entry.value is Map) {
          for (final modEntry in (entry.value as Map).entries) {
            final modKey = modEntry.key.toString();
            final actMap = <String, bool>{};
            if (modEntry.value is Map) {
              for (final actEntry in (modEntry.value as Map).entries) {
                actMap[actEntry.key.toString()] = actEntry.value == true;
              }
            }
            roleMap[modKey] = actMap;
          }
        }
        parsedMatrix[roleKey] = roleMap;
      }

      if (!mounted) return;
      setState(() {
        _users = rawUsers.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        if (rawBranches.isNotEmpty) {
          _branches = rawBranches.map((e) => e.toString()).toList();
        }
        _agents = rawAgents.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _modules = rawModules.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        if (rawActions.isNotEmpty) {
          _actions = rawActions.map((e) => e.toString()).toList();
        }
        _matrix = parsedMatrix;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  void _showSnack(String message, {bool isError = false}) {
    if (!mounted) return;
    final t = AppTokens.of(context);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? t.danger : t.success,
      ),
    );
  }

  Color _roleColor(String role, AppTokens t) {
    switch (role) {
      case 'owner':
        return t.achievement;
      case 'admin':
      case 'regional_manager':
        return t.accentPrimary;
      case 'supervisor':
        return t.caution;
      case 'agent':
        return t.success;
      case 'technician':
      default:
        return t.warning;
    }
  }

  Future<void> _openUserDialog({Map<String, dynamic>? existing}) async {
    final t = AppTokens.of(context);
    final isEdit = existing != null;
    final nameCtrl = TextEditingController(text: existing?['name']?.toString() ?? '');
    final emailCtrl = TextEditingController(text: existing?['email']?.toString() ?? '');
    final passCtrl = TextEditingController();
    String selectedRole = existing?['role']?.toString() ?? 'agent';
    String selectedBranch = existing?['branch']?.toString() ?? '';
    bool active = existing == null ? true : (existing['active'] != false);
    final selectedSupIds = <int>{
      ...((existing?['supervisedAgentIds'] as List<dynamic>? ?? [])
          .map((e) => int.tryParse(e.toString()) ?? 0)
          .where((id) => id > 0)),
    };

    final assignableRoles = ApiService.isOwner
        ? _roleOrder
        : _roleOrder.where((r) => r != 'owner').toList();

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: t.surfaceElevated,
          title: Text(
            isEdit ? 'Edit User' : 'Add New User',
            style: t.sectionTitle,
          ),
          content: SizedBox(
            width: 460,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TextField(
                    controller: nameCtrl,
                    style: t.bodyDefault,
                    decoration: const InputDecoration(labelText: 'Full Name'),
                  ),
                  SizedBox(height: t.spaceSm),
                  TextField(
                    controller: emailCtrl,
                    style: t.bodyDefault,
                    decoration: const InputDecoration(labelText: 'Email Address'),
                  ),
                  SizedBox(height: t.spaceSm),
                  TextField(
                    controller: passCtrl,
                    obscureText: true,
                    style: t.bodyDefault,
                    decoration: InputDecoration(
                      labelText: isEdit
                          ? 'New Password (optional)'
                          : 'Password (8+ chars, upper/lower/num/symbol)',
                    ),
                  ),
                  SizedBox(height: t.spaceMd),
                  DropdownButtonFormField<String>(
                    value: assignableRoles.contains(selectedRole)
                        ? selectedRole
                        : assignableRoles.first,
                    decoration: const InputDecoration(labelText: 'Role'),
                    items: assignableRoles
                        .map((r) => DropdownMenuItem(
                              value: r,
                              child: Text(_roleLabels[r] ?? r),
                            ))
                        .toList(),
                    onChanged: (v) {
                      if (v != null) setDialogState(() => selectedRole = v);
                    },
                  ),
                  SizedBox(height: t.spaceSm),
                  DropdownButtonFormField<String>(
                    value: _branches.contains(selectedBranch) ? selectedBranch : '',
                    decoration: const InputDecoration(labelText: 'Branch'),
                    items: [
                      const DropdownMenuItem(value: '', child: Text('Global / None')),
                      ..._branches.map((b) => DropdownMenuItem(value: b, child: Text(b))),
                    ],
                    onChanged: (v) => setDialogState(() => selectedBranch = v ?? ''),
                  ),
                  if (isEdit) ...[
                    SizedBox(height: t.spaceSm),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text('Account Active', style: t.bodyDefault),
                      value: active,
                      onChanged: (v) => setDialogState(() => active = v),
                    ),
                  ],
                  if (selectedRole == 'supervisor' && _agents.isNotEmpty) ...[
                    SizedBox(height: t.spaceSm),
                    Text('Supervised Agents', style: t.caption),
                    SizedBox(height: t.spaceXs),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: _agents.map((a) {
                        final id = int.tryParse(a['id'].toString()) ?? 0;
                        final checked = selectedSupIds.contains(id);
                        return FilterChip(
                          label: Text(a['name']?.toString() ?? 'Agent $id'),
                          selected: checked,
                          onSelected: (v) {
                            setDialogState(() {
                              if (v) {
                                selectedSupIds.add(id);
                              } else {
                                selectedSupIds.remove(id);
                              }
                            });
                          },
                        );
                      }).toList(),
                    ),
                  ],
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: () async {
                try {
                  if (isEdit) {
                    await ApiService.updateAdminUser(
                      existing['id'],
                      name: nameCtrl.text,
                      email: emailCtrl.text,
                      role: selectedRole,
                      branch: selectedBranch,
                      active: active,
                      supervisedAgentIds:
                          selectedRole == 'supervisor' ? selectedSupIds.toList() : const [],
                      newPassword: passCtrl.text.isNotEmpty ? passCtrl.text : null,
                    );
                  } else {
                    await ApiService.createAdminUser(
                      name: nameCtrl.text,
                      email: emailCtrl.text,
                      password: passCtrl.text,
                      role: selectedRole,
                      branch: selectedBranch.isEmpty ? null : selectedBranch,
                      supervisedAgentIds:
                          selectedRole == 'supervisor' ? selectedSupIds.toList() : const [],
                    );
                  }
                  if (ctx.mounted) Navigator.of(ctx).pop(true);
                } catch (e) {
                  _showSnack(e.toString(), isError: true);
                }
              },
              child: Text(isEdit ? 'Save Changes' : 'Create User'),
            ),
          ],
        ),
      ),
    );

    nameCtrl.dispose();
    emailCtrl.dispose();
    passCtrl.dispose();

    if (saved == true) {
      _showSnack(isEdit ? 'User updated successfully' : 'User created successfully');
      await _loadAll();
    }
  }

  Future<void> _deactivateUser(Map<String, dynamic> user) async {
    try {
      await ApiService.deactivateAdminUser(user['id']);
      _showSnack('User ${user['name']} deactivated');
      await _loadAll();
    } catch (e) {
      _showSnack(e.toString(), isError: true);
    }
  }

  Future<void> _saveMatrix() async {
    final rolePerms = _matrix[_selectedRole];
    if (rolePerms == null) return;
    setState(() => _savingMatrix = true);
    try {
      await ApiService.updateRolePermissions(_selectedRole, rolePerms);
      _showSnack('Saved permissions for ${_roleLabels[_selectedRole] ?? _selectedRole}');
    } catch (e) {
      _showSnack(e.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _savingMatrix = false);
    }
  }

  Future<void> _resetMatrix() async {
    setState(() => _savingMatrix = true);
    try {
      await ApiService.resetPermissionMatrix();
      _showSnack('Permission matrix reset to factory defaults');
      await _loadAll();
    } catch (e) {
      _showSnack(e.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _savingMatrix = false);
    }
  }

  Widget _buildUsersTab(AppTokens t) {
    final q = _searchQuery.trim().toLowerCase();
    final filtered = _users.where((u) {
      if (q.isEmpty) return true;
      return (u['name']?.toString().toLowerCase().contains(q) ?? false) ||
          (u['email']?.toString().toLowerCase().contains(q) ?? false) ||
          (u['role']?.toString().toLowerCase().contains(q) ?? false) ||
          (u['branch']?.toString().toLowerCase().contains(q) ?? false);
    }).toList();

    return Column(
      children: [
        Padding(
          padding: EdgeInsets.all(t.spaceLg),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  style: t.bodyDefault,
                  decoration: InputDecoration(
                    hintText: 'Search users by name, email, role, or branch...',
                    prefixIcon: const Icon(Icons.search, size: 18),
                    filled: true,
                    fillColor: t.surfaceElevated,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(t.radiusMd),
                      borderSide: BorderSide(color: t.borderSubtle),
                    ),
                    isDense: true,
                  ),
                  onChanged: (v) => setState(() => _searchQuery = v),
                ),
              ),
              SizedBox(width: t.spaceMd),
              ElevatedButton.icon(
                onPressed: () => _openUserDialog(),
                icon: const Icon(Icons.person_add_alt_1, size: 18),
                label: const Text('Add User'),
              ),
            ],
          ),
        ),
        Expanded(
          child: ListView.separated(
            padding: EdgeInsets.symmetric(horizontal: t.spaceLg, vertical: t.spaceSm),
            itemCount: filtered.length,
            separatorBuilder: (_, __) => SizedBox(height: t.spaceSm),
            itemBuilder: (context, index) {
              final u = filtered[index];
              final role = u['role']?.toString() ?? 'agent';
              final active = u['active'] != false;
              final branch = u['branch']?.toString();
              final canEdit = role != 'owner' || ApiService.isOwner;
              final roleColor = _roleColor(role, t);

              return Container(
                padding: EdgeInsets.all(t.spaceMd),
                decoration: BoxDecoration(
                  color: t.surfaceElevated,
                  borderRadius: BorderRadius.circular(t.radiusMd),
                  border: Border.all(color: t.borderSubtle, width: t.borderWidth),
                ),
                child: Row(
                  children: [
                    CircleAvatar(
                      backgroundColor: roleColor.withValues(alpha: 0.18),
                      child: Icon(Icons.person, color: roleColor, size: 20),
                    ),
                    SizedBox(width: t.spaceMd),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(u['name']?.toString() ?? 'Unnamed', style: t.cardTitle),
                          Text(u['email']?.toString() ?? '', style: t.caption),
                          SizedBox(height: t.spaceXs),
                          Wrap(
                            spacing: 8,
                            runSpacing: 4,
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                decoration: BoxDecoration(
                                  color: roleColor.withValues(alpha: 0.16),
                                  borderRadius: BorderRadius.circular(t.radiusPill),
                                ),
                                child: Text(
                                  _roleLabels[role] ?? role,
                                  style: t.caption.copyWith(color: roleColor, fontWeight: FontWeight.w700),
                                ),
                              ),
                              if (branch != null && branch.isNotEmpty)
                                Text('Branch: $branch', style: t.caption),
                              Text(
                                active ? 'Active' : 'Disabled',
                                style: t.caption.copyWith(
                                  color: active ? t.success : t.danger,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Edit User',
                      onPressed: canEdit ? () => _openUserDialog(existing: u) : null,
                      icon: Icon(Icons.edit_outlined, color: canEdit ? t.accentPrimary : t.textMuted),
                    ),
                    if (active && canEdit)
                      IconButton(
                        tooltip: 'Deactivate User',
                        onPressed: () => _deactivateUser(u),
                        icon: Icon(Icons.person_off_outlined, color: t.danger),
                      ),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildMatrixTab(AppTokens t) {
    final roleMatrix = _matrix[_selectedRole] ?? {};
    final isLocked = _selectedRole == 'owner' && !ApiService.isOwner;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: EdgeInsets.all(t.spaceLg),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              ..._roleOrder.map((r) => ChoiceChip(
                    label: Text(_roleLabels[r] ?? r),
                    selected: _selectedRole == r,
                    onSelected: (_) => setState(() => _selectedRole = r),
                  )),
              const SizedBox(width: 12),
              OutlinedButton.icon(
                onPressed: _savingMatrix ? null : _resetMatrix,
                icon: const Icon(Icons.restart_alt, size: 18),
                label: const Text('Reset Defaults'),
              ),
              ElevatedButton.icon(
                onPressed: (_savingMatrix || isLocked) ? null : _saveMatrix,
                icon: const Icon(Icons.save_outlined, size: 18),
                label: Text(_savingMatrix ? 'Saving...' : 'Save Matrix'),
              ),
            ],
          ),
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: EdgeInsets.symmetric(horizontal: t.spaceLg),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: DataTable(
                headingRowColor: WidgetStatePropertyAll(t.surfaceHeader),
                columns: [
                  DataColumn(label: Text('Module (${_modules.length})', style: t.cardTitle)),
                  ..._actions.map((a) => DataColumn(
                        label: Text(a.toUpperCase(), style: t.caption),
                      )),
                ],
                rows: _modules.map((m) {
                  final modKey = m['key']?.toString() ?? '';
                  final modLabel = m['label']?.toString() ?? modKey;
                  final modPerms = roleMatrix[modKey] ?? {};

                  return DataRow(
                    cells: [
                      DataCell(Text(modLabel, style: t.bodyDefault)),
                      ..._actions.map((act) {
                        final val = modPerms[act] == true;
                        final ownerAdminLock = _selectedRole == 'owner' &&
                            modKey == 'user_admin' &&
                            (act == 'view' || act == 'edit');
                        return DataCell(
                          Checkbox(
                            value: val,
                            onChanged: (isLocked || ownerAdminLock)
                                ? null
                                : (next) {
                                    setState(() {
                                      _matrix.putIfAbsent(_selectedRole, () => {});
                                      _matrix[_selectedRole]!.putIfAbsent(modKey, () => {});
                                      _matrix[_selectedRole]![modKey]![act] = next == true;
                                    });
                                  },
                          ),
                        );
                      }),
                    ],
                  );
                }).toList(),
              ),
            ),
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = AppTokens.of(context);

    return Scaffold(
      backgroundColor: t.canvasBg,
      appBar: AppBar(
        backgroundColor: t.surfaceHeader,
        title: Text('Users, Roles & Permission Matrix', style: t.sectionTitle),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _loadAll,
            icon: const Icon(Icons.refresh),
          ),
        ],
        bottom: TabBar(
          controller: _tabController,
          tabs: [
            Tab(text: 'Users & Roles (${_users.length})'),
            Tab(text: 'Permission Matrix (${_modules.length})'),
          ],
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(_error!, style: t.bodyDefault.copyWith(color: t.danger)),
                      SizedBox(height: t.spaceMd),
                      ElevatedButton(onPressed: _loadAll, child: const Text('Retry')),
                    ],
                  ),
                )
              : TabBarView(
                  controller: _tabController,
                  children: [
                    _buildUsersTab(t),
                    _buildMatrixTab(t),
                  ],
                ),
    );
  }
}
