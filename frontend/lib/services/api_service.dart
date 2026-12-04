import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import 'storage.dart';

class ApiService {
  static String? _token;
  static Map<String, dynamic>? _currentUser;

  static void initAuth() {
    _token = getLocalStorage('auth_token');
    final userJson = getLocalStorage('auth_user');
    if (userJson != null && userJson.isNotEmpty) {
      try {
        _currentUser = jsonDecode(userJson) as Map<String, dynamic>;
      } catch (_) {
        _currentUser = null;
      }
    }
  }

  static bool get isLoggedIn => _token != null && _token!.isNotEmpty && _currentUser != null;
  static bool get isOwner => _currentUser != null && _currentUser!['role'] == 'owner';
  static bool get isRegionalManager => _currentUser != null && _currentUser!['role'] == 'regional_manager';
  static bool get isAdmin => _currentUser != null && (_currentUser!['role'] == 'admin' || _currentUser!['role'] == 'owner' || _currentUser!['role'] == 'regional_manager');
  static bool get isSupervisor => _currentUser != null && _currentUser!['role'] == 'supervisor';
  static bool get isAgent => _currentUser != null && _currentUser!['role'] == 'agent';
  static bool get isTechnician => _currentUser != null && _currentUser!['role'] == 'technician';
  static Map<String, dynamic>? get currentUser => _currentUser;
  static String? get currentRole => _currentUser?['role']?.toString();
  static String? get token => _token;

  static Map<String, String> get _headers => {
    'Content-Type': 'application/json',
    if (_token != null && _token!.isNotEmpty) 'Authorization': 'Bearer $_token',
  };

  static Map<String, String> get _authHeaders => {
    if (_token != null && _token!.isNotEmpty) 'Authorization': 'Bearer $_token',
  };

  static String get baseUrl {
    final Uri currentUri = Uri.base;
    if (currentUri.host == 'localhost' || currentUri.host == '127.0.0.1') {
      if (currentUri.port != 5000) {
        return 'http://localhost:5000/api';
      }
    }
    return '/api';
  }

  static dynamic _safeJsonDecode(String body) {
    try {
      final trimmed = body.trim();
      if (trimmed.startsWith('<')) {
        return {'error': 'Server error (HTML returned instead of JSON)'};
      }
      return jsonDecode(trimmed);
    } catch (e) {
      return {'error': 'Failed to parse JSON response: $e'};
    }
  }

  // ==========================================
  // Authentication Methods
  // ==========================================

  static Future<Map<String, dynamic>> login(String email, String password) async {
    final response = await http.post(
      Uri.parse('$baseUrl/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email.trim(), 'password': password}),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      _token = decoded['token'];
      _currentUser = Map<String, dynamic>.from(decoded['user'] ?? {});
      setLocalStorage('auth_token', _token ?? '');
      setLocalStorage('auth_user', jsonEncode(_currentUser));
      // Invalidate cache on login
      _cachedChillers = null;
      removeLocalStorage('chillers_dataset');
      return Map<String, dynamic>.from(decoded);
    }
    final error = decoded is Map && decoded['error'] != null ? decoded['error'] : 'Login failed (${response.statusCode})';
    throw Exception(error);
  }

  static void logout() {
    _token = null;
    _currentUser = null;
    setLocalStorage('auth_token', '');
    setLocalStorage('auth_user', '');
    _cachedChillers = null;
    removeLocalStorage('chillers_dataset');
  }

  static Future<bool> validateSession() async {
    if (!isLoggedIn) return false;
    try {
      final response = await http.get(Uri.parse('$baseUrl/auth/me'), headers: _authHeaders);
      if (response.statusCode == 200) {
        final decoded = _safeJsonDecode(response.body);
        if (decoded is Map && decoded['success'] == true && decoded['user'] != null) {
          _currentUser = Map<String, dynamic>.from(decoded['user']);
          setLocalStorage('auth_user', jsonEncode(_currentUser));
          return true;
        }
      }
    } catch (_) {}
    logout();
    return false;
  }

  static Future<Map<String, dynamic>> changePassword(String currentPassword, String newPassword) async {
    final response = await http.post(
      Uri.parse('$baseUrl/auth/change-password'),
      headers: _headers,
      body: jsonEncode({'currentPassword': currentPassword, 'newPassword': newPassword}),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    final error = decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to change password';
    throw Exception(error);
  }

  static Future<Map<String, dynamic>> resetAgentPassword(int agentId, String newPassword) async {
    final response = await http.post(
      Uri.parse('$baseUrl/auth/reset-agent-password'),
      headers: _headers,
      body: jsonEncode({'agentId': agentId, 'newPassword': newPassword}),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    final error = decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to set agent password';
    throw Exception(error);
  }

  // ==========================================
  // Columns Definitions
  // ==========================================

  static Future<List<dynamic>> getColumns() async {
    final response = await http.get(Uri.parse('$baseUrl/columns'), headers: _authHeaders);
    if (response.statusCode == 200) {
      final data = _safeJsonDecode(response.body);
      if (data is Map && data.containsKey('columns')) {
        return data['columns'] ?? [];
      }
    }
    throw Exception('Failed to fetch column definitions');
  }

  static Future<bool> addColumn({
    required String keyName,
    required String displayLabel,
    required String dataType,
    required bool isRequired,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/columns'),
      headers: _headers,
      body: jsonEncode({
        'key_name': keyName,
        'display_label': displayLabel,
        'data_type': dataType,
        'is_required': isRequired,
        'is_active': 1,
      }),
    );
    return response.statusCode == 200;
  }

  static Future<bool> toggleColumnStatus(int id, {bool? isActive, bool? isRequired}) async {
    final Map<String, dynamic> body = {'id': id};
    if (isActive != null) body['is_active'] = isActive;
    if (isRequired != null) body['is_required'] = isRequired;
    final response = await http.post(
      Uri.parse('$baseUrl/columns/toggle'),
      headers: _headers,
      body: jsonEncode(body),
    );
    return response.statusCode == 200;
  }

  static Future<Map<String, dynamic>> uploadExcelFile(Uint8List bytes, String filename) async {
    return parseExcelFile(bytes, filename);
  }

  // ==========================================
  // Excel Parsing & Ingest
  // ==========================================

  static Future<Map<String, dynamic>> parseExcelFile(Uint8List bytes, String filename) async {
    final request = http.MultipartRequest('POST', Uri.parse('$baseUrl/excel/parse'));
    request.headers.addAll(_authHeaders);
    request.files.add(http.MultipartFile.fromBytes('file', bytes, filename: filename));

    final streamedResponse = await request.send();
    final response = await http.Response.fromStream(streamedResponse);

    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map<String, dynamic>) {
      return decoded;
    }
    final errorMsg = (decoded is Map && decoded['error'] != null) ? decoded['error'] : 'Failed to parse file (${response.statusCode})';
    throw Exception(errorMsg);
  }

  static Future<Map<String, dynamic>> loadScratchSample() async {
    final response = await http.get(Uri.parse('$baseUrl/excel/scratch-sample'), headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map<String, dynamic>) {
      return decoded;
    }
    final errorMsg = (decoded is Map && decoded['error'] != null) ? decoded['error'] : 'Failed to load scratch sample (${response.statusCode})';
    throw Exception(errorMsg);
  }

  static List<dynamic>? _cachedChillers;

  static Future<Map<String, dynamic>> confirmUpload({
    required String filename,
    required List<dynamic> rows,
    bool bypassValidation = false,
    bool onlyThisBatch = false,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/excel/confirm'),
      headers: _headers,
      body: jsonEncode({
        'filename': filename,
        'rows': rows,
        'bypassValidation': bypassValidation,
        'onlyThisBatch': false,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map<String, dynamic>) {
      if (decoded['chillers'] != null && decoded['chillers'] is List) {
        _cachedChillers = List<dynamic>.from(decoded['chillers']);
      } else {
        final List<dynamic> validList = bypassValidation
            ? rows
            : rows.where((r) => r['isValid'] != false).toList();

        _cachedChillers = validList.map((r) {
          final Map<String, dynamic> raw = (r['rowObj'] is Map)
              ? Map<String, dynamic>.from(r['rowObj'])
              : ((r['rawData'] is Map) ? Map<String, dynamic>.from(r['rawData']) : <String, dynamic>{});
          return {
            'id': r['rowIndex'] ?? (_cachedChillers?.length ?? 0) + 1,
            'chillerCode': r['chillerCode'] ?? '',
            'batchId': decoded['batchId'] ?? 1,
            'latitude': r['latitude'],
            'longitude': r['longitude'],
            'customerType': r['customerType'] ?? 'Retail',
            'efficiency': r['efficiency'] ?? 'Performing',
            'branch': r['branch'] ?? '',
            'chillerType': r['chillerType'] ?? '',
            'chillerStatus': r['chillerStatus'] ?? '',
            'condition': r['condition'] ?? '',
            'customerName': r['customerName'] ?? '',
            'rawData': raw,
          };
        }).toList();
      }

      if (_cachedChillers != null && _cachedChillers!.isNotEmpty) {
        setLocalStorage('chillers_dataset', jsonEncode(_cachedChillers));
      }

      return decoded;
    }
    final errorMsg = (decoded is Map && decoded['error'] != null) ? decoded['error'] : 'Failed to confirm upload (${response.statusCode})';
    throw Exception(errorMsg);
  }

  // ==========================================
  // Chillers & Map Data
  // ==========================================

  static Future<List<dynamic>> fetchChillers({
    String efficiency = 'All',
    String customerType = 'All',
    String search = '',
    dynamic batchId = 'All',
    String? incomplete,
    bool forceApi = false,
  }) async {
    final bool hasBatchFilter = batchId != null && batchId != 'All' && batchId != 'all';
    // If user is Agent, ALWAYS forceApi so the server applies their restricted assigned set!
    final bool hasIncompleteFilter = incomplete != null && incomplete.trim().isNotEmpty && incomplete != 'none';
    final bool shouldForce = forceApi || isAgent || hasIncompleteFilter;

    if (!shouldForce && !hasBatchFilter && _cachedChillers != null && _cachedChillers!.isNotEmpty) {
      return _filterLocalChillers(_cachedChillers!, efficiency, customerType, search, batchId);
    }

    final uri = Uri.parse('$baseUrl/chillers').replace(queryParameters: {
      if (efficiency != 'All') 'efficiency': efficiency,
      if (customerType != 'All') 'customerType': customerType,
      if (search.isNotEmpty) 'search': search,
      if (hasBatchFilter) 'batchId': batchId.toString(),
      if (hasIncompleteFilter) 'incomplete': incomplete.trim(),
    });

    try {
      final response = await http.get(uri, headers: _authHeaders);
      if (response.statusCode == 200) {
        final data = _safeJsonDecode(response.body);
        if (data is Map && data.containsKey('chillers')) {
          final List<dynamic> fetched = data['chillers'] ?? [];
          if (!hasBatchFilter && !hasIncompleteFilter && !isAgent) {
            _cachedChillers = fetched;
            setLocalStorage('chillers_dataset', jsonEncode(fetched));
          }
          return _filterLocalChillers(fetched, efficiency, customerType, search, batchId);
        }
      }
    } catch (_) {
      // Fallback
    }

    if (!isAgent && _cachedChillers != null && _cachedChillers!.isNotEmpty) {
      return _filterLocalChillers(_cachedChillers!, efficiency, customerType, search, batchId);
    }

    if (!isAgent) {
      final stored = getLocalStorage('chillers_dataset');
      if (stored != null && stored.isNotEmpty) {
        try {
          final decodedStored = jsonDecode(stored);
          if (decodedStored is List && decodedStored.isNotEmpty) {
            _cachedChillers = decodedStored;
            return _filterLocalChillers(_cachedChillers!, efficiency, customerType, search, batchId);
          }
        } catch (_) {}
      }
    }

    return [];
  }

  static List<dynamic> _filterLocalChillers(
    List<dynamic> all,
    String efficiency,
    String customerType,
    String search, [
    dynamic batchId = 'All',
  ]) {
    final bool hasBatchFilter = batchId != null && batchId != 'All' && batchId != 'all';
    final int? filterBatchId = hasBatchFilter ? int.tryParse(batchId.toString()) : null;

    return all.where((c) {
      if (filterBatchId != null) {
        final bId = c['batchId'] ?? c['batch_id'];
        if (bId != null && bId != filterBatchId) return false;
      }
      if (efficiency != 'All') {
        final eff = (c['efficiency'] ?? '').toString().toLowerCase();
        if (eff != efficiency.toLowerCase()) return false;
      }
      if (customerType != 'All') {
        final type = (c['customerType'] ?? '').toString().toLowerCase();
        if (type != customerType.toLowerCase()) return false;
      }
      if (search.isNotEmpty) {
        final term = search.toLowerCase();
        final code = (c['chillerCode'] ?? '').toString().toLowerCase();
        final cust = (c['customerName'] ?? '').toString().toLowerCase();
        final branch = (c['branch'] ?? '').toString().toLowerCase();
        if (!code.contains(term) && !cust.contains(term) && !branch.contains(term)) {
          return false;
        }
      }
      return true;
    }).toList();
  }

  // ==========================================
  // Batches & Delta
  // ==========================================

  static Future<List<dynamic>> fetchBatches() async {
    final response = await http.get(Uri.parse('$baseUrl/batches'), headers: _authHeaders);
    if (response.statusCode == 200) {
      final data = _safeJsonDecode(response.body);
      if (data is Map && data.containsKey('batches')) {
        return data['batches'] ?? [];
      }
    }
    throw Exception('Failed to fetch upload batches');
  }

  static Future<Map<String, dynamic>> deleteBatch(int batchId) async {
    final response = await http.delete(Uri.parse('$baseUrl/batches/$batchId'), headers: _headers);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map<String, dynamic>) {
      _cachedChillers = null;
      removeLocalStorage('chillers_dataset');
      return decoded;
    }
    final errorMsg = (decoded is Map && decoded['error'] != null)
        ? decoded['error']
        : 'Failed to delete batch #$batchId (${response.statusCode})';
    throw Exception(errorMsg);
  }

  static Future<Map<String, dynamic>> fetchDelta(int startBatchId, int endBatchId) async {
    final uri = Uri.parse('$baseUrl/delta').replace(queryParameters: {
      'startBatchId': startBatchId.toString(),
      'endBatchId': endBatchId.toString(),
    });

    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map<String, dynamic>) {
      return decoded;
    }
    throw Exception('Failed to compare delta batches');
  }

  static Future<bool> clearChillers() async {
    _cachedChillers = [];
    final response = await http.delete(Uri.parse('$baseUrl/chillers/clear'), headers: _headers);
    return response.statusCode == 200;
  }

  // ==========================================
  // Sales Agents Methods
  // ==========================================

  static Future<List<dynamic>> fetchAgents() async {
    final response = await http.get(Uri.parse('$baseUrl/agents'), headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded.containsKey('agents')) {
      return decoded['agents'] ?? [];
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to fetch sales agents');
  }

  static Future<Map<String, dynamic>> createAgent({
    required String name,
    required String area,
    String phone = '',
    String email = '',
    String password = '',
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/agents'),
      headers: _headers,
      body: jsonEncode({
        'name': name,
        'area': area,
        'phone': phone,
        'email': email,
        if (password.isNotEmpty) 'password': password,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map<String, dynamic>) {
      return decoded;
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create sales agent');
  }

  static Future<Map<String, dynamic>> updateAgent({
    required int id,
    required String name,
    required String area,
    String phone = '',
    String email = '',
  }) async {
    final response = await http.put(
      Uri.parse('$baseUrl/agents/$id'),
      headers: _headers,
      body: jsonEncode({
        'name': name,
        'area': area,
        'phone': phone,
        'email': email,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map<String, dynamic>) {
      return decoded;
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to update sales agent');
  }

  static Future<bool> deleteAgent(int id) async {
    final response = await http.delete(Uri.parse('$baseUrl/agents/$id'), headers: _headers);
    return response.statusCode == 200;
  }

  // ==========================================
  // Location Assignments Methods
  // ==========================================

  static Future<Map<String, dynamic>> fetchLatestBatchChillers({
    String search = '',
    String agentId = 'All',
    String assignmentStatus = 'all',
    String batchId = 'all',
  }) async {
    final uri = Uri.parse('$baseUrl/chillers/latest-batch').replace(queryParameters: {
      if (search.isNotEmpty) 'search': search,
      if (agentId != 'All') 'agentId': agentId,
      if (assignmentStatus != 'all') 'assignmentStatus': assignmentStatus,
      if (batchId.isNotEmpty) 'batchId': batchId,
    });

    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map<String, dynamic>) {
      return decoded;
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to fetch latest batch chillers');
  }

  static Future<Map<String, dynamic>> assignLocations({
    required int agentId,
    List<String>? chillerCodes,
    List<String>? customerNames,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/assignments'),
      headers: _headers,
      body: jsonEncode({
        'agent_id': agentId,
        if (chillerCodes != null) 'chiller_codes': chillerCodes,
        if (customerNames != null) 'customer_names': customerNames,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map<String, dynamic>) {
      return decoded;
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to assign locations');
  }

  static Future<bool> unassignLocation({String? customerName, String? chillerCode}) async {
    final response = await http.delete(
      Uri.parse('$baseUrl/assignments'),
      headers: _headers,
      body: jsonEncode({
        if (customerName != null) 'customer_name': customerName,
        if (chillerCode != null) 'chiller_code': chillerCode,
      }),
    );
    return response.statusCode == 200;
  }

  // ==========================================
  // Dynamic Forms & Audit Visits Methods
  // ==========================================

  static Future<List<Map<String, dynamic>>> fetchForms() async {
    final response = await http.get(Uri.parse('$baseUrl/forms'), headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return List<Map<String, dynamic>>.from(decoded['forms'] ?? []);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to fetch forms');
  }

  static Future<Map<String, dynamic>> fetchFormById(int formId) async {
    final response = await http.get(Uri.parse('$baseUrl/forms/$formId'), headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded['form'] ?? {});
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to fetch form');
  }

  static Future<Map<String, dynamic>> createForm({
    required String title,
    String description = '',
    required List<Map<String, dynamic>> fields,
    List<int> assignedAgentIds = const [],
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/forms'),
      headers: _headers,
      body: jsonEncode({
        'title': title,
        'description': description,
        'fields': fields,
        'assigned_agent_ids': assignedAgentIds,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 201 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded['form'] ?? {});
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create form');
  }

  static Future<Map<String, dynamic>> updateForm({
    required int formId,
    required String title,
    String description = '',
    required List<Map<String, dynamic>> fields,
    List<int> assignedAgentIds = const [],
  }) async {
    final response = await http.put(
      Uri.parse('$baseUrl/forms/$formId'),
      headers: _headers,
      body: jsonEncode({
        'title': title,
        'description': description,
        'fields': fields,
        'assigned_agent_ids': assignedAgentIds,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded['form'] ?? {});
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to update form');
  }

  static Future<bool> deleteForm(int formId) async {
    final response = await http.delete(
      Uri.parse('$baseUrl/forms/$formId'),
      headers: _headers,
    );
    return response.statusCode == 200;
  }

  static Future<Map<String, dynamic>> assignForm({
    required int formId,
    required List<int> assignedAgentIds,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/forms/$formId/assign'),
      headers: _headers,
      body: jsonEncode({'assigned_agent_ids': assignedAgentIds}),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded['form'] ?? {});
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to assign form');
  }

  static Future<String> uploadAttachment({
    required String base64Data,
    String filename = 'photo.jpg',
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/forms/upload-attachment'),
      headers: _headers,
      body: jsonEncode({
        'base64Data': base64Data,
        'filename': filename,
      }),
    );
    if (response.statusCode == 413) {
      throw Exception('Photo file is too large for cloud upload (exceeds cloud payload limit). Please select a smaller photo.');
    }
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['url'] != null) {
      return decoded['url'] as String;
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to upload attachment');
  }

  static Future<Map<String, dynamic>> submitFormResponse({
    required int formId,
    required String chillerCode,
    required String customerName,
    required Map<String, dynamic> answers,
    List<dynamic> attachments = const [],
    double? checkInLat,
    double? checkInLng,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/form-responses'),
      headers: _headers,
      body: jsonEncode({
        'form_id': formId,
        'chiller_code': chillerCode,
        'customer_name': customerName,
        'answers': answers,
        'attachments': attachments,
        if (checkInLat != null && checkInLng != null) 'checkInLat': checkInLat,
        if (checkInLat != null && checkInLng != null) 'checkInLng': checkInLng,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 201 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded['response'] ?? {});
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to submit form response');
  }

  static Future<List<Map<String, dynamic>>> fetchFormResponses({
    String status = 'All',
    String search = '',
    String chillerCode = '',
    int? formId,
  }) async {
    final uri = Uri.parse('$baseUrl/form-responses').replace(queryParameters: {
      if (status != 'All') 'status': status,
      if (search.isNotEmpty) 'search': search,
      if (chillerCode.isNotEmpty) 'chiller_code': chillerCode,
      if (formId != null) 'form_id': formId.toString(),
    });
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return List<Map<String, dynamic>>.from(decoded['responses'] ?? []);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to fetch form responses');
  }

  static Future<Map<String, dynamic>> reviewFormResponse({
    required int responseId,
    required String status,
    String adminFeedback = '',
  }) async {
    final response = await http.put(
      Uri.parse('$baseUrl/form-responses/$responseId/review'),
      headers: _headers,
      body: jsonEncode({
        'status': status,
        'admin_feedback': adminFeedback,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded['response'] ?? {});
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to review form response');
  }

  // ==========================================
  // System Audit Logs Methods (Owner Only)
  // ==========================================

  static Future<Map<String, dynamic>> fetchSystemLogs({
    String? level,
    String? category,
    String? search,
    int? statusCode,
    int page = 1,
    int limit = 50,
  }) async {
    final queryParams = <String, String>{
      'page': page.toString(),
      'limit': limit.toString(),
    };
    if (level != null && level.isNotEmpty && level != 'all') queryParams['level'] = level;
    if (category != null && category.isNotEmpty && category != 'all') queryParams['category'] = category;
    if (search != null && search.isNotEmpty) queryParams['search'] = search;
    if (statusCode != null) queryParams['statusCode'] = statusCode.toString();

    final uri = Uri.parse('$baseUrl/logs').replace(queryParameters: queryParams);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to fetch system logs');
  }

  static Future<void> clearSystemLogs() async {
    final response = await http.delete(Uri.parse('$baseUrl/logs'), headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode != 200) {
      throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to clear system logs');
    }
  }

  static Future<String> exportSystemLogs({String format = 'json'}) async {
    final response = await http.get(Uri.parse('$baseUrl/logs/export?format=$format'), headers: _authHeaders);
    if (response.statusCode == 200) {
      return response.body;
    }
    throw Exception('Failed to export system logs');
  }

  static Future<bool> getLoggingStatus() async {
    final response = await http.get(Uri.parse('$baseUrl/logs/status'), headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return decoded['enabled'] == true;
    }
    return true;
  }

  static Future<bool> toggleLogging(bool enabled) async {
    final response = await http.post(
      Uri.parse('$baseUrl/logs/toggle'),
      headers: _headers,
      body: jsonEncode({'enabled': enabled}),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return decoded['enabled'] == true;
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to toggle logging');
  }

  // ==========================================
  // Rep KPI Summary
  // ==========================================

  static Future<Map<String, dynamic>> fetchRepKpi({String? branch}) async {
    final uri = (branch != null && branch.isNotEmpty && branch != 'All')
        ? Uri.parse('$baseUrl/stats/rep-kpi').replace(queryParameters: {'branch': branch})
        : Uri.parse('$baseUrl/stats/rep-kpi');
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to fetch Rep KPI stats');
  }

  static Future<Map<String, dynamic>> fetchChiller360(dynamic id) async {
    final encodedId = Uri.encodeComponent(id.toString());
    final response = await http.get(
      Uri.parse('$baseUrl/chillers/$encodedId/360'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load Customer 360 details (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchDailyRoute({
    double? lat,
    double? lng,
    String? branch,
    String? visitDay,
    int limit = 25,
    bool pendingOnly = true,
  }) async {
    final params = <String, String>{
      'limit': limit.toString(),
      'pendingOnly': pendingOnly.toString(),
    };
    if (lat != null && lng != null && lat != 0.0 && lng != 0.0) {
      params['lat'] = lat.toString();
      params['lng'] = lng.toString();
    }
    if (branch != null && branch.isNotEmpty && branch != 'All') {
      params['branch'] = branch;
    }
    if (visitDay != null && visitDay.isNotEmpty && visitDay != 'All') {
      params['visitDay'] = visitDay;
    }
    final uri = Uri.parse('$baseUrl/routes/daily').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to generate daily route');
  }

  // ==========================================
  // Role-Tailored Dashboard & Condition Update
  // ==========================================

  static Future<Map<String, dynamic>> fetchDashboardStats({String? branch, int? batchId}) async {
    final params = <String, String>{};
    if (branch != null && branch.isNotEmpty && branch != 'All') {
      params['branch'] = branch;
    }
    if (batchId != null) {
      params['batchId'] = batchId.toString();
    }
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/stats/dashboard')
        : Uri.parse('$baseUrl/stats/dashboard').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load dashboard stats (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchBiAnalytics({
    String? branch,
    String? district,
    String? condition,
    String? efficiency,
    String period = 'mom',
  }) async {
    final params = <String, String>{'period': period};
    if (branch != null && branch.isNotEmpty && branch != 'All') {
      params['branch'] = branch;
    }
    if (district != null && district.isNotEmpty && district != 'All') {
      params['district'] = district;
    }
    if (condition != null && condition.isNotEmpty && condition != 'All') {
      params['condition'] = condition;
    }
    if (efficiency != null && efficiency.isNotEmpty && efficiency != 'All') {
      params['efficiency'] = efficiency;
    }
    final uri = Uri.parse('$baseUrl/analytics/bi').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load BI analytics (${response.statusCode})');
  }

  // ==========================================
  // AI Insights & Predictive Relocation (Sprint 8)
  // ==========================================

  static Future<Map<String, dynamic>> fetchInsightsAnomalies({String? branch, int? batchId}) async {
    final params = <String, String>{};
    if (branch != null && branch.isNotEmpty && branch != 'All') {
      params['branch'] = branch;
    }
    if (batchId != null) {
      params['batchId'] = batchId.toString();
    }
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/insights/anomalies')
        : Uri.parse('$baseUrl/insights/anomalies').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load AI insights (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> analyzeAudit({
    required Map<String, dynamic> answers,
    List<dynamic>? attachments,
    String? chillerCode,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/insights/analyze-audit'),
      headers: _headers,
      body: jsonEncode({
        'answers': answers,
        'attachments': attachments ?? const [],
        if (chillerCode != null && chillerCode.isNotEmpty) 'chillerCode': chillerCode,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to analyze audit (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> updateChillerCondition(
    dynamic idOrCode,
    String condition, {
    String? notes,
  }) async {
    final encodedId = Uri.encodeComponent(idOrCode.toString());
    final body = <String, dynamic>{'condition': condition};
    if (notes != null && notes.trim().isNotEmpty) {
      body['notes'] = notes.trim();
    }
    final response = await http.patch(
      Uri.parse('$baseUrl/chillers/$encodedId/condition'),
      headers: _headers,
      body: jsonEncode(body),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      _cachedChillers = null;
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to update chiller condition (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> pullSync({String? since}) async {
    final uri = Uri.parse('$baseUrl/sync/pull').replace(
      queryParameters: {
        if (since != null && since.trim().isNotEmpty) 'since': since.trim(),
      },
    );
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Sync pull failed (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> pushSyncBatch(
    List<Map<String, dynamic>> operations, {
    String? idempotencyKey,
  }) async {
    final headers = Map<String, String>.from(_headers);
    if (idempotencyKey != null && idempotencyKey.trim().isNotEmpty) {
      headers['Idempotency-Key'] = idempotencyKey.trim();
    }
    final response = await http.post(
      Uri.parse('$baseUrl/sync/batch'),
      headers: headers,
      body: jsonEncode({'operations': operations}),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      _cachedChillers = null;
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Sync batch failed (${response.statusCode})');
  }

  static String getAuditReportUrl(dynamic responseId, {String format = 'html'}) {
    final encodedId = Uri.encodeComponent(responseId.toString());
    return '$baseUrl/form-responses/$encodedId/report?format=${Uri.encodeComponent(format)}';
  }

  static Future<String> fetchAuditReportHtml(dynamic responseId) async {
    final response = await http.get(
      Uri.parse(getAuditReportUrl(responseId, format: 'html')),
      headers: _authHeaders,
    );
    if (response.statusCode == 200) {
      return response.body;
    }
    final decoded = _safeJsonDecode(response.body);
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load audit report (${response.statusCode})');
  }

  // ==========================================
  // Sprint 6: SLA Ticketing
  // ==========================================

  static Future<List<Map<String, dynamic>>> fetchTickets({
    String? status,
    String? priority,
    String? chillerCode,
  }) async {
    final params = <String, String>{};
    if (status != null && status.isNotEmpty && status != 'all') {
      params['status'] = status;
    }
    if (priority != null && priority.isNotEmpty && priority != 'all') {
      params['priority'] = priority;
    }
    if (chillerCode != null && chillerCode.isNotEmpty) {
      params['chillerCode'] = chillerCode;
    }
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/tickets')
        : Uri.parse('$baseUrl/tickets').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      final list = decoded['tickets'] as List<dynamic>? ?? [];
      return list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load tickets (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createTicket({
    required String chillerCode,
    String? condition,
    String? priority,
    String? reason,
    dynamic assignedTo,
  }) async {
    final body = <String, dynamic>{
      'chillerCode': chillerCode,
      if (condition != null && condition.isNotEmpty) 'condition': condition,
      if (priority != null && priority.isNotEmpty) 'priority': priority,
      if (reason != null && reason.isNotEmpty) 'reason': reason,
      if (assignedTo != null) 'assignedTo': assignedTo,
    };
    final response = await http.post(
      Uri.parse('$baseUrl/tickets'),
      headers: _headers,
      body: jsonEncode(body),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded['ticket'] ?? decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create ticket (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> updateTicket(
    dynamic ticketId, {
    String? status,
    dynamic assignedTo,
    String? resolutionNote,
  }) async {
    final encodedId = Uri.encodeComponent(ticketId.toString());
    final body = <String, dynamic>{
      if (status != null && status.isNotEmpty) 'status': status,
      if (assignedTo != null) 'assignedTo': assignedTo,
      if (resolutionNote != null) 'resolutionNote': resolutionNote,
    };
    final response = await http.patch(
      Uri.parse('$baseUrl/tickets/$encodedId'),
      headers: _headers,
      body: jsonEncode(body),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded['ticket'] ?? decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to update ticket (${response.statusCode})');
  }

  // ==========================================
  // Sprint 7: Gamification & Bulk Territory Rebalance
  // ==========================================

  static Future<Map<String, dynamic>> fetchGamification({String? branch}) async {
    final params = <String, String>{};
    if (branch != null && branch.isNotEmpty && branch != 'All') {
      params['branch'] = branch;
    }
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/stats/gamification')
        : Uri.parse('$baseUrl/stats/gamification').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load gamification stats (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> bulkAssign({
    required int agentId,
    required List<Map<String, dynamic>> items,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/assignments/bulk'),
      headers: _headers,
      body: jsonEncode({
        'agentId': agentId,
        'items': items,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      _cachedChillers = null;
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Bulk assignment failed (${response.statusCode})');
  }

  // ==========================================
  // Sprint 10: Enterprise ERP / DMS Webhooks & Executive ROI
  // ==========================================

  static Future<Map<String, dynamic>> fetchRoiMetrics({String? branch}) async {
    final params = <String, String>{};
    if (branch != null && branch.isNotEmpty && branch != 'All') {
      params['branch'] = branch;
    }
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/integrations/roi')
        : Uri.parse('$baseUrl/integrations/roi').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load Executive ROI (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> triggerErpSync({
    String source = 'DMS/ERP',
    String mode = 'incremental',
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/integrations/erp-sync'),
      headers: _headers,
      body: jsonEncode({
        'source': source,
        'mode': mode,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'ERP sync failed (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchWebhooks() async {
    final response = await http.get(
      Uri.parse('$baseUrl/integrations/webhooks'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load webhooks (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createWebhook({
    required String name,
    required String url,
    required List<String> events,
    String? signingSecret,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/integrations/webhooks'),
      headers: _headers,
      body: jsonEncode({
        'name': name,
        'url': url,
        'events': events,
        if (signingSecret != null && signingSecret.isNotEmpty) 'signingSecret': signingSecret,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create webhook (${response.statusCode})');
  }

  // ==========================================
  // Sprint 13: Medallion Data Lakehouse, 360° Productivity & Shifts
  // ==========================================

  static Future<Map<String, dynamic>> fetchDataLakeSummary() async {
    final response = await http.get(
      Uri.parse('$baseUrl/datalake/summary'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load data lake summary (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> materializeDataLake({
    List<String>? layers,
    bool backfillFromStore = true,
  }) async {
    final body = <String, dynamic>{
      'backfillFromStore': backfillFromStore,
      if (layers != null) 'layers': layers,
    };
    final response = await http.post(
      Uri.parse('$baseUrl/datalake/materialize'),
      headers: _headers,
      body: jsonEncode(body),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to materialize data lake (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchProductivity360({
    String? date,
    String? branch,
    int? agentId,
  }) async {
    final params = <String, String>{};
    if (date != null && date.isNotEmpty) {
      params['date'] = date;
    }
    if (branch != null && branch.isNotEmpty && branch != 'All') {
      params['branch'] = branch;
    }
    if (agentId != null) {
      params['agentId'] = agentId.toString();
    }
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/productivity/360')
        : Uri.parse('$baseUrl/productivity/360').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load 360 productivity (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> submitShiftAction({
    required String action,
    double? lat,
    double? lng,
    String? note,
  }) async {
    final body = <String, dynamic>{
      'action': action,
      if (lat != null) 'lat': lat,
      if (lng != null) 'lng': lng,
      if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
    };
    final response = await http.post(
      Uri.parse('$baseUrl/workforce/shifts'),
      headers: _headers,
      body: jsonEncode(body),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Shift action failed (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchShifts({
    String? date,
    String? branch,
    String? status,
    int? agentId,
  }) async {
    final params = <String, String>{};
    if (date != null && date.isNotEmpty) params['date'] = date;
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    if (status != null && status.isNotEmpty && status != 'all') params['status'] = status;
    if (agentId != null) params['agentId'] = agentId.toString();
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/workforce/shifts')
        : Uri.parse('$baseUrl/workforce/shifts').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load shifts (${response.statusCode})');
  }

  // ==========================================
  // Sprint 14-16: Orders, Coaching, Commissions, Heatmaps & Data Lake Explorer
  // ==========================================

  static Future<Map<String, dynamic>> submitOrder({
    required String chillerCode,
    String? customerCode,
    String? customerName,
    String? branch,
    String? channel,
    String? paymentTerms,
    dynamic formResponseId,
    List<Map<String, dynamic>> items = const [],
    double? totalAmount,
    List<String> oosSkus = const [],
    bool posmCompliant = true,
    String? promoNotes,
    String? creditOverrideApprovalId,
    String? priceOverrideApprovalId,
  }) async {
    final body = <String, dynamic>{
      'chillerCode': chillerCode,
      if (customerCode != null && customerCode.isNotEmpty) 'customerCode': customerCode,
      if (customerName != null && customerName.isNotEmpty) 'customerName': customerName,
      if (branch != null && branch.isNotEmpty) 'branch': branch,
      if (channel != null && channel.isNotEmpty) 'channel': channel,
      if (paymentTerms != null && paymentTerms.isNotEmpty) 'paymentTerms': paymentTerms,
      if (formResponseId != null) 'formResponseId': formResponseId,
      'items': items,
      if (totalAmount != null) 'totalAmount': totalAmount,
      'oosSkus': oosSkus,
      'posmCompliant': posmCompliant,
      if (promoNotes != null && promoNotes.trim().isNotEmpty) 'promoNotes': promoNotes.trim(),
      if (creditOverrideApprovalId != null && creditOverrideApprovalId.trim().isNotEmpty)
        'creditOverrideApprovalId': creditOverrideApprovalId.trim(),
      if (priceOverrideApprovalId != null && priceOverrideApprovalId.trim().isNotEmpty)
        'priceOverrideApprovalId': priceOverrideApprovalId.trim(),
    };
    final response = await http.post(
      Uri.parse('$baseUrl/orders'),
      headers: _headers,
      body: jsonEncode(body),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    final errCode = decoded is Map ? (decoded['code'] ?? decoded['errorCode'])?.toString() : null;
    final errMsg = decoded is Map && decoded['error'] != null
        ? decoded['error'].toString()
        : 'Failed to submit order (${response.statusCode})';
    throw Exception(errCode != null && errCode.isNotEmpty ? '[$errCode] $errMsg' : errMsg);
  }

  static Future<Map<String, dynamic>> fetchOrders({
    String? chillerCode,
    String? branch,
    int? agentId,
    bool oosOnly = false,
  }) async {
    final params = <String, String>{};
    if (chillerCode != null && chillerCode.isNotEmpty) params['chillerCode'] = chillerCode;
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    if (agentId != null) params['agentId'] = agentId.toString();
    if (oosOnly) params['oosOnly'] = 'true';
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/orders')
        : Uri.parse('$baseUrl/orders').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load orders (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> submitCoachingNote({
    required int agentId,
    required String topic,
    String? actionItem,
    String? dueDate,
    String? notes,
    int? rating,
  }) async {
    final body = <String, dynamic>{
      'agentId': agentId,
      'topic': topic,
      if (actionItem != null && actionItem.trim().isNotEmpty) 'actionItem': actionItem.trim(),
      if (dueDate != null && dueDate.trim().isNotEmpty) 'dueDate': dueDate.trim(),
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      if (rating != null) 'rating': rating,
    };
    final response = await http.post(
      Uri.parse('$baseUrl/workforce/coaching'),
      headers: _headers,
      body: jsonEncode(body),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to submit coaching note (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchCoachingNotes({int? agentId}) async {
    final params = <String, String>{};
    if (agentId != null) params['agentId'] = agentId.toString();
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/workforce/coaching')
        : Uri.parse('$baseUrl/workforce/coaching').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load coaching notes (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchCommissions({
    String? branch,
    int? agentId,
  }) async {
    final params = <String, String>{};
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    if (agentId != null) params['agentId'] = agentId.toString();
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/workforce/commissions')
        : Uri.parse('$baseUrl/workforce/commissions').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load commissions (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchHeatmap({
    String metric = 'density',
    String? branch,
  }) async {
    final params = <String, String>{'metric': metric};
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    final uri = Uri.parse('$baseUrl/analytics/heatmap').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load heatmap (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> queryDataLakeMart({
    required String mart,
    String? branch,
    List<String>? select,
    Map<String, dynamic>? filters,
    String? sortBy,
    String sortOrder = 'desc',
    int limit = 50,
  }) async {
    final body = <String, dynamic>{
      'mart': mart,
      'sortOrder': sortOrder,
      'limit': limit,
      if (branch != null && branch.isNotEmpty && branch != 'All') 'branch': branch,
      if (select != null && select.isNotEmpty) 'select': select,
      if (filters != null && filters.isNotEmpty) 'filters': filters,
      if (sortBy != null && sortBy.isNotEmpty) 'sortBy': sortBy,
    };
    final response = await http.post(
      Uri.parse('$baseUrl/datalake/query'),
      headers: _headers,
      body: jsonEncode(body),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to query data lake mart (${response.statusCode})');
  }

  // ==========================================
  // Sprints 17-19: Workflow Engine & Procurement
  // ==========================================

  static Future<List<Map<String, dynamic>>> fetchWorkflowRules({
    String? requestType,
    String? branch,
    bool activeOnly = false,
  }) async {
    final params = <String, String>{};
    if (requestType != null && requestType.isNotEmpty) params['requestType'] = requestType;
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    if (activeOnly) params['activeOnly'] = 'true';
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/workflows/rules')
        : Uri.parse('$baseUrl/workflows/rules').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      final list = decoded['rules'] as List<dynamic>? ?? [];
      return list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load workflow rules (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createWorkflowRule(Map<String, dynamic> ruleData) async {
    final response = await http.post(
      Uri.parse('$baseUrl/workflows/rules'),
      headers: _headers,
      body: jsonEncode(ruleData),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded['rule'] ?? decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create workflow rule (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchApprovals({
    String status = 'pending',
    String? requestType,
    bool includeMine = false,
  }) async {
    final params = <String, String>{'status': status};
    if (requestType != null && requestType.isNotEmpty) params['requestType'] = requestType;
    if (includeMine) params['includeMine'] = 'true';
    final uri = Uri.parse('$baseUrl/workflows/approvals').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load approvals (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> decideApproval(
    String approvalId, {
    required String decision,
    String? comment,
  }) async {
    final encodedId = Uri.encodeComponent(approvalId);
    final response = await http.post(
      Uri.parse('$baseUrl/workflows/approvals/$encodedId/decide'),
      headers: _headers,
      body: jsonEncode({
        'decision': decision,
        if (comment != null && comment.trim().isNotEmpty) 'comment': comment.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to submit approval decision (${response.statusCode})');
  }

  static Future<List<Map<String, dynamic>>> fetchDelegations({
    int? userId,
    bool activeOnly = false,
  }) async {
    final params = <String, String>{};
    if (userId != null) params['userId'] = userId.toString();
    if (activeOnly) params['activeOnly'] = 'true';
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/workflows/delegations')
        : Uri.parse('$baseUrl/workflows/delegations').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      final list = decoded['delegations'] as List<dynamic>? ?? [];
      return list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load delegations (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createDelegation({
    required int delegateUserId,
    required String startDate,
    required String endDate,
    List<String>? workflowCategories,
    String? reason,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/workflows/delegations'),
      headers: _headers,
      body: jsonEncode({
        'delegateUserId': delegateUserId,
        'startDate': startDate,
        'endDate': endDate,
        if (workflowCategories != null) 'workflowCategories': workflowCategories,
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded['delegation'] ?? decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create delegation (${response.statusCode})');
  }

  static Future<List<Map<String, dynamic>>> fetchRequisitions({
    String? status,
    String? branch,
    bool mineOnly = false,
  }) async {
    final params = <String, String>{};
    if (status != null && status.isNotEmpty && status != 'all') params['status'] = status;
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    if (mineOnly) params['mineOnly'] = 'true';
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/procurement/requisitions')
        : Uri.parse('$baseUrl/procurement/requisitions').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      final list = decoded['requisitions'] as List<dynamic>? ?? [];
      return list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load requisitions (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createRequisition(Map<String, dynamic> payload) async {
    final response = await http.post(
      Uri.parse('$baseUrl/procurement/requisitions'),
      headers: _headers,
      body: jsonEncode(payload),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create requisition (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> issuePurchaseOrder(
    String requisitionId, {
    String? vendorName,
    String? expectedDeliveryDate,
    String? poNotes,
  }) async {
    final encodedId = Uri.encodeComponent(requisitionId);
    final response = await http.post(
      Uri.parse('$baseUrl/procurement/requisitions/$encodedId/issue-po'),
      headers: _headers,
      body: jsonEncode({
        if (vendorName != null && vendorName.trim().isNotEmpty) 'vendorName': vendorName.trim(),
        if (expectedDeliveryDate != null && expectedDeliveryDate.isNotEmpty) 'expectedDeliveryDate': expectedDeliveryDate,
        if (poNotes != null && poNotes.trim().isNotEmpty) 'poNotes': poNotes.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to issue PO (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> receiveGoods(
    String requisitionId, {
    required List<String> serialNumbers,
    String? warehouseLocation,
    String? condition,
    String? arrivalNotes,
  }) async {
    final encodedId = Uri.encodeComponent(requisitionId);
    final response = await http.post(
      Uri.parse('$baseUrl/procurement/requisitions/$encodedId/receive'),
      headers: _headers,
      body: jsonEncode({
        'serialNumbers': serialNumbers,
        if (warehouseLocation != null && warehouseLocation.trim().isNotEmpty) 'warehouseLocation': warehouseLocation.trim(),
        if (condition != null && condition.trim().isNotEmpty) 'condition': condition.trim(),
        if (arrivalNotes != null && arrivalNotes.trim().isNotEmpty) 'arrivalNotes': arrivalNotes.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      _cachedChillers = null;
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to receive goods (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> deployWarehouseChiller({
    required String chillerCode,
    required String customerName,
    String? branch,
    required double latitude,
    required double longitude,
    int? assignedAgentId,
    String? requisitionId,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/procurement/deploy'),
      headers: _headers,
      body: jsonEncode({
        'chillerCode': chillerCode,
        'customerName': customerName,
        if (branch != null && branch.trim().isNotEmpty) 'branch': branch.trim(),
        'latitude': latitude,
        'longitude': longitude,
        if (assignedAgentId != null) 'assignedAgentId': assignedAgentId,
        if (requisitionId != null && requisitionId.trim().isNotEmpty) 'requisitionId': requisitionId.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      _cachedChillers = null;
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to deploy chiller (${response.statusCode})');
  }

  // ==========================================
  // Sprint 20: AI Copilot ("Ask Your Data Lake")
  // ==========================================

  static Future<Map<String, dynamic>> askCopilot(
    String question, {
    String? branch,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/copilot/ask'),
      headers: _headers,
      body: jsonEncode({
        'question': question.trim(),
        if (branch != null && branch.trim().isNotEmpty && branch != 'All') 'branch': branch.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Copilot query failed (${response.statusCode})');
  }

  // ==========================================
  // Sprint 21: Automated WhatsApp / SMS Field Alerts & Approval Bot
  // ==========================================

  static Future<Map<String, dynamic>> dispatchFieldAlert({
    String channel = 'whatsapp',
    String template = 'sla_nudge',
    int? recipientUserId,
    int? recipientAgentId,
    String? recipientName,
    String? recipientPhone,
    String? branch,
    String? chillerCode,
    String? ticketId,
    String? approvalId,
    String? message,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/messaging/dispatch'),
      headers: _headers,
      body: jsonEncode({
        'channel': channel,
        'template': template,
        if (recipientUserId != null) 'recipientUserId': recipientUserId,
        if (recipientAgentId != null) 'recipientAgentId': recipientAgentId,
        if (recipientName != null && recipientName.trim().isNotEmpty) 'recipientName': recipientName.trim(),
        if (recipientPhone != null && recipientPhone.trim().isNotEmpty) 'recipientPhone': recipientPhone.trim(),
        if (branch != null && branch.trim().isNotEmpty && branch != 'All') 'branch': branch.trim(),
        if (chillerCode != null && chillerCode.trim().isNotEmpty) 'chillerCode': chillerCode.trim(),
        if (ticketId != null && ticketId.trim().isNotEmpty) 'ticketId': ticketId.trim(),
        if (approvalId != null && approvalId.trim().isNotEmpty) 'approvalId': approvalId.trim(),
        if (message != null && message.trim().isNotEmpty) 'message': message.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to dispatch alert (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchMessageLogs({
    String? channel,
    String? template,
    int limit = 25,
  }) async {
    final params = <String, String>{
      'limit': limit.toString(),
    };
    if (channel != null && channel.trim().isNotEmpty && channel != 'all') {
      params['channel'] = channel.trim();
    }
    if (template != null && template.trim().isNotEmpty && template != 'all') {
      params['template'] = template.trim();
    }
    final uri = Uri.parse('$baseUrl/messaging/logs').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load message logs (${response.statusCode})');
  }

  // ==========================================
  // Sprint 25 (v5.6): Predictive Churn & Retention Playbooks
  // ==========================================

  static Future<Map<String, dynamic>> fetchChurnRisk({
    String? branch,
    int limit = 25,
  }) async {
    final params = <String, String>{
      'limit': limit.toString(),
    };
    if (branch != null && branch.trim().isNotEmpty && branch != 'All') {
      params['branch'] = branch.trim();
    }
    final uri = Uri.parse('$baseUrl/insights/churn-risk').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load churn risk (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> assignRetentionPlaybook({
    required String chillerCode,
    String? customerName,
    String? branch,
    required String playbookType,
    int? assignedAgentId,
    String? notes,
    num? churnRiskScore,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/insights/retention-playbooks'),
      headers: _headers,
      body: jsonEncode({
        'chillerCode': chillerCode.trim(),
        if (customerName != null && customerName.trim().isNotEmpty) 'customerName': customerName.trim(),
        if (branch != null && branch.trim().isNotEmpty && branch != 'All') 'branch': branch.trim(),
        'playbookType': playbookType,
        if (assignedAgentId != null) 'assignedAgentId': assignedAgentId,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
        if (churnRiskScore != null) 'churnRiskScore': churnRiskScore,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to assign retention playbook (${response.statusCode})');
  }

  // ==========================================
  // Sprint 26 (v5.7): IoT Chiller Telemetry & Cold-Chain Alerts
  // ==========================================

  static Future<Map<String, dynamic>> fetchIotAlerts({String? branch}) async {
    final params = <String, String>{};
    if (branch != null && branch.trim().isNotEmpty && branch != 'All') {
      params['branch'] = branch.trim();
    }
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/iot/alerts')
        : Uri.parse('$baseUrl/iot/alerts').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load IoT alerts (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> ingestIotTelemetry({
    required String chillerCode,
    required double tempC,
    int doorOpenCount = 0,
    bool powerOn = true,
    String? recordedAt,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/iot/telemetry'),
      headers: _headers,
      body: jsonEncode({
        'chillerCode': chillerCode.trim(),
        'tempC': tempC,
        'doorOpenCount': doorOpenCount,
        'powerOn': powerOn,
        if (recordedAt != null && recordedAt.isNotEmpty) 'recordedAt': recordedAt,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to ingest IoT telemetry (${response.statusCode})');
  }

  // ==========================================
  // Sprint 27 (v5.8): Multi-Country / Multi-Currency & Localization
  // ==========================================

  static Future<Map<String, dynamic>> fetchLocalizationConfig() async {
    final response = await http.get(
      Uri.parse('$baseUrl/localization/config'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load localization config (${response.statusCode})');
  }

  // ==========================================
  // Wave 2 — Sprint 22: Smart Inventory & Spare Parts
  // ==========================================
  static Future<Map<String, dynamic>> fetchInventoryParts({
    String? branch,
    String? category,
    String? locationType,
    bool lowStockOnly = false,
  }) async {
    final params = <String, String>{};
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    if (category != null && category.isNotEmpty && category != 'all') params['category'] = category;
    if (locationType != null && locationType.isNotEmpty && locationType != 'all') {
      params['locationType'] = locationType;
    }
    if (lowStockOnly) params['lowStockOnly'] = 'true';
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/inventory/parts')
        : Uri.parse('$baseUrl/inventory/parts').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load inventory parts (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createWarehouseTransfer({
    String? partId,
    String? partCode,
    String? partName,
    required String fromBranch,
    required String toBranch,
    required int quantity,
    String? notes,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/inventory/transfers'),
      headers: _headers,
      body: jsonEncode({
        if (partId != null && partId.trim().isNotEmpty) 'partId': partId.trim(),
        if (partCode != null && partCode.trim().isNotEmpty) 'partCode': partCode.trim(),
        if (partName != null && partName.trim().isNotEmpty) 'partName': partName.trim(),
        'fromBranch': fromBranch.trim(),
        'toBranch': toBranch.trim(),
        'quantity': quantity,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create warehouse transfer (${response.statusCode})');
  }

  // ==========================================
  // Wave 2 — Sprint 23: Credit Limits, DSO Aging & Collections
  // ==========================================
  static Future<Map<String, dynamic>> fetchCreditAccounts({
    String? branch,
    bool creditHoldOnly = false,
  }) async {
    final params = <String, String>{};
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    if (creditHoldOnly) params['creditHoldOnly'] = 'true';
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/finance/credit-limits')
        : Uri.parse('$baseUrl/finance/credit-limits').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load credit accounts (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> recordCollection({
    String? accountId,
    String? customerCode,
    String? chillerCode,
    String? customerName,
    required double amount,
    String paymentMethod = 'cash',
    String? invoiceId,
    String? invoiceNumber,
    List<Map<String, dynamic>>? allocations,
    String? chequeNumber,
    String? bankName,
    String? maturityDate,
    String? receiptNumber,
    String? notes,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/finance/collections'),
      headers: _headers,
      body: jsonEncode({
        if (accountId != null && accountId.trim().isNotEmpty) 'accountId': accountId.trim(),
        if (customerCode != null && customerCode.trim().isNotEmpty) 'customerCode': customerCode.trim(),
        if (chillerCode != null && chillerCode.trim().isNotEmpty) 'chillerCode': chillerCode.trim(),
        if (customerName != null && customerName.trim().isNotEmpty) 'customerName': customerName.trim(),
        'amount': amount,
        'paymentMethod': paymentMethod,
        if (invoiceId != null && invoiceId.trim().isNotEmpty) 'invoiceId': invoiceId.trim(),
        if (invoiceNumber != null && invoiceNumber.trim().isNotEmpty) 'invoiceNumber': invoiceNumber.trim(),
        if (allocations != null && allocations.isNotEmpty) 'allocations': allocations,
        if (chequeNumber != null && chequeNumber.trim().isNotEmpty) 'chequeNumber': chequeNumber.trim(),
        if (bankName != null && bankName.trim().isNotEmpty) 'bankName': bankName.trim(),
        if (maturityDate != null && maturityDate.trim().isNotEmpty) 'maturityDate': maturityDate.trim(),
        if (receiptNumber != null && receiptNumber.trim().isNotEmpty) 'receiptNumber': receiptNumber.trim(),
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to record collection (${response.statusCode})');
  }

  // ==========================================
  // Wave 2 — Sprint 24: Trade Promotions & Rebates
  // ==========================================
  static Future<Map<String, dynamic>> fetchPromotions({
    String? branch,
    bool activeOnly = false,
  }) async {
    final params = <String, String>{};
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    if (activeOnly) params['activeOnly'] = 'true';
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/promotions')
        : Uri.parse('$baseUrl/promotions').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load promotions (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchPromotionRoi() async {
    final response = await http.get(
      Uri.parse('$baseUrl/promotions/roi'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load promotion ROI (${response.statusCode})');
  }

  // ==========================================
  // Wave 4 — Sprint 28: Self-Service Report Designer & Scheduled Packs
  // ==========================================
  static Future<Map<String, dynamic>> fetchReportTemplates() async {
    final response = await http.get(
      Uri.parse('$baseUrl/reports/templates'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load report templates (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createReportTemplate({
    required String name,
    required String mart,
    required List<String> columns,
    Map<String, dynamic>? filters,
    String formula = 'none',
    String language = 'en',
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/reports/templates'),
      headers: _headers,
      body: jsonEncode({
        'name': name.trim(),
        'mart': mart.trim(),
        'columns': columns,
        if (filters != null && filters.isNotEmpty) 'filters': filters,
        'formula': formula,
        'language': language,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create report template (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> generateReportPack({
    String? templateId,
    String? mart,
    List<String>? columns,
    Map<String, dynamic>? filters,
    String format = 'html',
    String language = 'en',
    String? title,
    String? formula,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/reports/generate'),
      headers: _headers,
      body: jsonEncode({
        if (templateId != null && templateId.trim().isNotEmpty) 'templateId': templateId.trim(),
        if (mart != null && mart.trim().isNotEmpty) 'mart': mart.trim(),
        if (columns != null && columns.isNotEmpty) 'columns': columns,
        if (filters != null && filters.isNotEmpty) 'filters': filters,
        'format': format,
        'language': language,
        if (title != null && title.trim().isNotEmpty) 'title': title.trim(),
        if (formula != null && formula.trim().isNotEmpty) 'formula': formula.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to generate report pack (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchReportSchedules() async {
    final response = await http.get(
      Uri.parse('$baseUrl/reports/schedules'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load report schedules (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createReportSchedule({
    required String templateId,
    String cadence = 'weekly',
    required List<String> recipients,
    String format = 'pdf',
    bool active = true,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/reports/schedules'),
      headers: _headers,
      body: jsonEncode({
        'templateId': templateId.trim(),
        'cadence': cadence,
        'recipients': recipients,
        'format': format,
        'active': active,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create report schedule (${response.statusCode})');
  }

  // ==========================================
  // Wave 4 — Sprint 29: Multi-Tenant SaaS, Enterprise SSO & Postgres Readiness
  // ==========================================
  static Future<Map<String, dynamic>> fetchEnterpriseTenants() async {
    final response = await http.get(
      Uri.parse('$baseUrl/enterprise/tenants'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load tenants (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createEnterpriseTenant({
    required String name,
    String? code,
    String plan = 'enterprise',
    String countryCode = 'EG',
    String currency = 'EGP',
    bool rlsEnabled = true,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/enterprise/tenants'),
      headers: _headers,
      body: jsonEncode({
        'name': name.trim(),
        if (code != null && code.trim().isNotEmpty) 'code': code.trim(),
        'plan': plan,
        'countryCode': countryCode,
        'currency': currency,
        'rlsEnabled': rlsEnabled,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to register tenant (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchEnterpriseSso() async {
    final response = await http.get(
      Uri.parse('$baseUrl/enterprise/sso'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load SSO configs (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> saveEnterpriseSso({
    String? tenantId,
    required String protocol,
    required String providerName,
    required String issuerUrl,
    String? metadataUrl,
    String? clientId,
    String? clientSecret,
    String? signingCert,
    bool scimEnabled = false,
    bool enabled = true,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/enterprise/sso'),
      headers: _headers,
      body: jsonEncode({
        if (tenantId != null && tenantId.trim().isNotEmpty) 'tenantId': tenantId.trim(),
        'protocol': protocol,
        'providerName': providerName.trim(),
        'issuerUrl': issuerUrl.trim(),
        if (metadataUrl != null && metadataUrl.trim().isNotEmpty) 'metadataUrl': metadataUrl.trim(),
        if (clientId != null && clientId.trim().isNotEmpty) 'clientId': clientId.trim(),
        if (clientSecret != null && clientSecret.trim().isNotEmpty) 'clientSecret': clientSecret.trim(),
        if (signingCert != null && signingCert.trim().isNotEmpty) 'signingCert': signingCert.trim(),
        'scimEnabled': scimEnabled,
        'enabled': enabled,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to save SSO config (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchEnterpriseReadiness() async {
    final response = await http.get(
      Uri.parse('$baseUrl/enterprise/readiness'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load enterprise readiness (${response.statusCode})');
  }

  // ==========================================
  // Sprints 30 & 31: Admin IAM & Role Permission Matrix
  // ==========================================

  static Future<Map<String, dynamic>> fetchAdminUsers() async {
    final response = await http.get(
      Uri.parse('$baseUrl/admin/users'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load admin users (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createAdminUser({
    required String name,
    required String email,
    required String password,
    required String role,
    String? branch,
    int? agentId,
    List<int>? supervisedAgentIds,
    bool active = true,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/admin/users'),
      headers: _headers,
      body: jsonEncode({
        'name': name.trim(),
        'email': email.trim(),
        'password': password,
        'role': role,
        if (branch != null && branch.trim().isNotEmpty) 'branch': branch.trim(),
        if (agentId != null) 'agentId': agentId,
        if (supervisedAgentIds != null) 'supervisedAgentIds': supervisedAgentIds,
        'active': active,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to create user (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> updateAdminUser(
    dynamic userId, {
    String? name,
    String? email,
    String? role,
    String? branch,
    int? agentId,
    List<int>? supervisedAgentIds,
    bool? active,
    String? newPassword,
  }) async {
    final encodedId = Uri.encodeComponent(userId.toString());
    final body = <String, dynamic>{};
    if (name != null) body['name'] = name.trim();
    if (email != null) body['email'] = email.trim();
    if (role != null) body['role'] = role;
    if (branch != null) body['branch'] = branch.trim().isEmpty ? null : branch.trim();
    if (agentId != null) body['agentId'] = agentId;
    if (supervisedAgentIds != null) body['supervisedAgentIds'] = supervisedAgentIds;
    if (active != null) body['active'] = active;
    if (newPassword != null && newPassword.isNotEmpty) body['newPassword'] = newPassword;

    final response = await http.patch(
      Uri.parse('$baseUrl/admin/users/$encodedId'),
      headers: _headers,
      body: jsonEncode(body),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to update user (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> deactivateAdminUser(dynamic userId) async {
    final encodedId = Uri.encodeComponent(userId.toString());
    final response = await http.delete(
      Uri.parse('$baseUrl/admin/users/$encodedId'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to deactivate user (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchPermissionMatrix() async {
    final response = await http.get(
      Uri.parse('$baseUrl/admin/permissions'),
      headers: _authHeaders,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load permission matrix (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> updateRolePermissions(
    String role,
    Map<String, Map<String, bool>> permissions,
  ) async {
    final encodedRole = Uri.encodeComponent(role);
    final response = await http.put(
      Uri.parse('$baseUrl/admin/permissions/$encodedRole'),
      headers: _headers,
      body: jsonEncode({'permissions': permissions}),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to save role permissions (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> resetPermissionMatrix() async {
    final response = await http.post(
      Uri.parse('$baseUrl/admin/permissions/reset'),
      headers: _headers,
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to reset permission matrix (${response.statusCode})');
  }

  // ==========================================
  // Wave A (Sprints 32-33 / v6.3-v6.4): Governed Catalog, Locked Pricing, Invoices & PDCs
  // ==========================================

  static Future<List<Map<String, dynamic>>> fetchCatalogSkus({
    String? category,
    String? brand,
    bool? isMustStock,
    String? search,
  }) async {
    final params = <String, String>{};
    if (category != null && category.isNotEmpty && category != 'All') params['category'] = category;
    if (brand != null && brand.isNotEmpty && brand != 'All') params['brand'] = brand;
    if (isMustStock != null) params['isMustStock'] = isMustStock.toString();
    if (search != null && search.trim().isNotEmpty) params['search'] = search.trim();
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/catalog/skus')
        : Uri.parse('$baseUrl/catalog/skus').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      final list = decoded['skus'] as List<dynamic>? ?? [];
      return list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load catalog SKUs (${response.statusCode})');
  }

  static Future<List<Map<String, dynamic>>> fetchPriceLists({
    String? channel,
    String? branch,
  }) async {
    final params = <String, String>{};
    if (channel != null && channel.isNotEmpty && channel != 'all') params['channel'] = channel;
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/catalog/price-lists')
        : Uri.parse('$baseUrl/catalog/price-lists').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      final list = decoded['priceLists'] as List<dynamic>? ?? [];
      return list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load price lists (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> quoteOrderCart({
    String channel = 'traditional_trade',
    String? branch,
    required List<Map<String, dynamic>> items,
    bool posmCompliant = true,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/catalog/quote'),
      headers: _headers,
      body: jsonEncode({
        'channel': channel,
        if (branch != null && branch.isNotEmpty) 'branch': branch,
        'items': items,
        'posmCompliant': posmCompliant,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to quote order cart (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchInvoices({
    String? status,
    String? customerCode,
    String? chillerCode,
    String? branch,
  }) async {
    final params = <String, String>{};
    if (status != null && status.isNotEmpty && status != 'all') params['status'] = status;
    if (customerCode != null && customerCode.isNotEmpty) params['customerCode'] = customerCode;
    if (chillerCode != null && chillerCode.isNotEmpty) params['chillerCode'] = chillerCode;
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/finance/invoices')
        : Uri.parse('$baseUrl/finance/invoices').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load invoices (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchCheques({
    String? status,
    String? branch,
    String? customerCode,
    String? chillerCode,
  }) async {
    final params = <String, String>{};
    if (status != null && status.isNotEmpty && status != 'all') params['status'] = status;
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    if (customerCode != null && customerCode.isNotEmpty) params['customerCode'] = customerCode;
    if (chillerCode != null && chillerCode.isNotEmpty) params['chillerCode'] = chillerCode;
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/finance/cheques')
        : Uri.parse('$baseUrl/finance/cheques').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load PDC cheques (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> updateChequeStatus(
    String chequeId, {
    required String status,
    String? reason,
  }) async {
    final encodedId = Uri.encodeComponent(chequeId);
    final response = await http.post(
      Uri.parse('$baseUrl/finance/cheques/$encodedId/status'),
      headers: _headers,
      body: jsonEncode({
        'status': status,
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    final errCode = decoded is Map ? (decoded['code'] ?? decoded['errorCode'])?.toString() : null;
    final errMsg = decoded is Map && decoded['error'] != null
        ? decoded['error'].toString()
        : 'Failed to update cheque status (${response.statusCode})';
    throw Exception(errCode != null && errCode.isNotEmpty ? '[$errCode] $errMsg' : errMsg);
  }

  // ==========================================
  // Wave B (Sprints 34-35 / v6.5-v6.6): PJP Beat Plans, Sales Targets, Van Stock, RTV & EOD Settlement
  // ==========================================

  static Future<Map<String, dynamic>> fetchPjpToday({
    String? date,
    int? agentId,
    int? dayOfWeek,
  }) async {
    final params = <String, String>{};
    if (date != null && date.isNotEmpty) params['date'] = date;
    if (agentId != null) params['agentId'] = agentId.toString();
    if (dayOfWeek != null) params['dayOfWeek'] = dayOfWeek.toString();
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/pjp/today')
        : Uri.parse('$baseUrl/pjp/today').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load daily PJP route (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createPjpBeat({
    required int agentId,
    String? branch,
    required int dayOfWeek,
    String frequency = 'weekly',
    required List<Map<String, dynamic>> stops,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/pjp/beats'),
      headers: _headers,
      body: jsonEncode({
        'agentId': agentId,
        if (branch != null && branch.trim().isNotEmpty) 'branch': branch.trim(),
        'dayOfWeek': dayOfWeek,
        'frequency': frequency,
        'stops': stops,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to save PJP beat (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> logNoOrder({
    required String chillerCode,
    String? customerName,
    required String reasonCode,
    String? photoUrl,
    double? lat,
    double? lng,
    String? qrCodeScanned,
    String? notes,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/pjp/no-order'),
      headers: _headers,
      body: jsonEncode({
        'chillerCode': chillerCode.trim(),
        if (customerName != null && customerName.trim().isNotEmpty) 'customerName': customerName.trim(),
        'reasonCode': reasonCode,
        if (photoUrl != null && photoUrl.trim().isNotEmpty) 'photoUrl': photoUrl.trim(),
        if (lat != null) 'lat': lat,
        if (lng != null) 'lng': lng,
        if (qrCodeScanned != null && qrCodeScanned.trim().isNotEmpty) 'qrCodeScanned': qrCodeScanned.trim(),
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to log no-order visit (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> submitNewOutlet({
    required String outletName,
    String? ownerName,
    String? phone,
    String? branch,
    String channel = 'traditional_trade',
    String? taxId,
    String? commercialReg,
    double? lat,
    double? lng,
    String? storefrontPhotoUrl,
    bool requestChiller = false,
    double? requestedCreditLimit,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/pjp/outlets'),
      headers: _headers,
      body: jsonEncode({
        'outletName': outletName.trim(),
        if (ownerName != null && ownerName.trim().isNotEmpty) 'ownerName': ownerName.trim(),
        if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim(),
        if (branch != null && branch.trim().isNotEmpty) 'branch': branch.trim(),
        'channel': channel,
        if (taxId != null && taxId.trim().isNotEmpty) 'taxId': taxId.trim(),
        if (commercialReg != null && commercialReg.trim().isNotEmpty) 'commercialReg': commercialReg.trim(),
        if (lat != null) 'lat': lat,
        if (lng != null) 'lng': lng,
        if (storefrontPhotoUrl != null && storefrontPhotoUrl.trim().isNotEmpty) 'storefrontPhotoUrl': storefrontPhotoUrl.trim(),
        'requestChiller': requestChiller,
        if (requestedCreditLimit != null) 'requestedCreditLimit': requestedCreditLimit,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to submit new outlet (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchSalesTargets({
    String? period,
    int? agentId,
    String? branch,
  }) async {
    final params = <String, String>{};
    if (period != null && period.isNotEmpty) params['period'] = period;
    if (agentId != null) params['agentId'] = agentId.toString();
    if (branch != null && branch.isNotEmpty && branch != 'All') params['branch'] = branch;
    final uri = params.isEmpty
        ? Uri.parse('$baseUrl/workforce/targets')
        : Uri.parse('$baseUrl/workforce/targets').replace(queryParameters: params);
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load sales targets (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> saveSalesTarget({
    required int agentId,
    String? branch,
    required String period,
    required double targetNsv,
    double? targetCases,
    int? targetEcoCalls,
    List<String>? focusSkuCodes,
    double? baseCommissionEgp,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/workforce/targets'),
      headers: _headers,
      body: jsonEncode({
        'agentId': agentId,
        if (branch != null && branch.trim().isNotEmpty) 'branch': branch.trim(),
        'period': period,
        'targetNsv': targetNsv,
        if (targetCases != null) 'targetCases': targetCases,
        if (targetEcoCalls != null) 'targetEcoCalls': targetEcoCalls,
        if (focusSkuCodes != null) 'focusSkuCodes': focusSkuCodes,
        if (baseCommissionEgp != null) 'baseCommissionEgp': baseCommissionEgp,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to save sales target (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> fetchVanStock({int? agentId}) async {
    final uri = agentId != null
        ? Uri.parse('$baseUrl/van-sales/stock').replace(queryParameters: {'agentId': agentId.toString()})
        : Uri.parse('$baseUrl/van-sales/stock');
    final response = await http.get(uri, headers: _authHeaders);
    final decoded = _safeJsonDecode(response.body);
    if (response.statusCode == 200 && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to load van stock (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> createVanLoadout({
    required int agentId,
    String? vehicleCode,
    String? branch,
    String? loadoutDate,
    required List<Map<String, dynamic>> items,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/van-sales/loadout'),
      headers: _headers,
      body: jsonEncode({
        'agentId': agentId,
        if (vehicleCode != null && vehicleCode.trim().isNotEmpty) 'vehicleCode': vehicleCode.trim(),
        if (branch != null && branch.trim().isNotEmpty) 'branch': branch.trim(),
        if (loadoutDate != null && loadoutDate.isNotEmpty) 'loadoutDate': loadoutDate,
        'items': items,
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to issue van load-out (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> submitSalesReturn({
    required String chillerCode,
    String? customerName,
    String? invoiceId,
    required List<Map<String, dynamic>> items,
    String? notes,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/van-sales/returns'),
      headers: _headers,
      body: jsonEncode({
        'chillerCode': chillerCode.trim(),
        if (customerName != null && customerName.trim().isNotEmpty) 'customerName': customerName.trim(),
        if (invoiceId != null && invoiceId.trim().isNotEmpty) 'invoiceId': invoiceId.trim(),
        'items': items,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to submit sales return (${response.statusCode})');
  }

  static Future<Map<String, dynamic>> submitEodSettlement({
    int? agentId,
    String? settlementDate,
    String? loadoutId,
    required List<Map<String, dynamic>> physicalStock,
    required double cashHandedOver,
    double chequesHandedOver = 0,
    double bankDepositSlipsAmount = 0,
    String? bankDepositRef,
    String? notes,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/van-sales/eod-settlement'),
      headers: _headers,
      body: jsonEncode({
        if (agentId != null) 'agentId': agentId,
        if (settlementDate != null && settlementDate.isNotEmpty) 'settlementDate': settlementDate,
        if (loadoutId != null && loadoutId.isNotEmpty) 'loadoutId': loadoutId,
        'physicalStock': physicalStock,
        'cashHandedOver': cashHandedOver,
        'chequesHandedOver': chequesHandedOver,
        'bankDepositSlipsAmount': bankDepositSlipsAmount,
        if (bankDepositRef != null && bankDepositRef.trim().isNotEmpty) 'bankDepositRef': bankDepositRef.trim(),
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to submit EOD settlement (${response.statusCode})');
  }

  /// Sprint 39 (v7.2): Return all remaining van stock to the depot.
  static Future<Map<String, dynamic>> unloadVanToDepot({
    int? agentId,
    String? notes,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/van-sales/unload'),
      headers: _headers,
      body: jsonEncode({
        if (agentId != null) 'agentId': agentId,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      }),
    );
    final decoded = _safeJsonDecode(response.body);
    if ((response.statusCode == 200 || response.statusCode == 201) && decoded is Map && decoded['success'] == true) {
      return Map<String, dynamic>.from(decoded);
    }
    throw Exception(decoded is Map && decoded['error'] != null ? decoded['error'] : 'Failed to unload van to depot (${response.statusCode})');
  }
}

