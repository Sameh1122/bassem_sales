import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../services/location_service.dart';
import '../services/url_launcher.dart';
import '../theme/app_tokens.dart';
import '../l10n/app_strings.dart';
import '../widgets/geofence_pill.dart';
import '../widgets/app_feedback.dart';
import '../widgets/dashboard_widgets.dart';
import 'customer_360_drawer.dart';
import 'form_filler_dialog.dart';

class DashboardViewScreen extends StatefulWidget {
  final void Function({String? branchFilter, bool routeMode})? onOpenMap;
  final VoidCallback? onOpenTable;
  final VoidCallback? onOpenUpload;
  final VoidCallback? onOpenAssign;
  final VoidCallback? onOpenResponses;

  const DashboardViewScreen({
    super.key,
    this.onOpenMap,
    this.onOpenTable,
    this.onOpenUpload,
    this.onOpenAssign,
    this.onOpenResponses,
  });

  @override
  State<DashboardViewScreen> createState() => DashboardViewScreenState();
}

class DashboardViewScreenState extends State<DashboardViewScreen> {
  bool _isLoading = true;
  bool _isRefreshing = false;
  String? _errorMsg;
  DateTime? _lastSynced;

  Map<String, dynamic>? _stats;
  Map<String, dynamic>? _insights;
  Map<String, dynamic>? _roiData;
  List<Map<String, dynamic>> _chillers = [];
  List<Map<String, dynamic>> _pendingResponses = [];
  List<Map<String, dynamic>> _tickets = [];
  Map<String, dynamic>? _gamification;
  bool _isSyncingErp = false;
  Map<String, dynamic>? _datalakeSummary;
  Map<String, dynamic>? _productivity360;
  Map<String, dynamic>? _activeShift;
  bool _isShiftSubmitting = false;
  bool _isMaterializingLake = false;
  Map<String, dynamic>? _commissionsData;
  List<Map<String, dynamic>> _coachingNotes = [];
  Map<String, dynamic>? _heatmapData;
  String _heatmapMetric = 'density';
  bool _isHeatmapLoading = false;
  Map<String, dynamic>? _martQueryResult;
  String _selectedMart = 'gold_rep_productivity';
  bool _isMartQueryLoading = false;
  List<Map<String, dynamic>> _pendingApprovals = [];
  Map<String, dynamic> _approvalCounts = {};
  List<Map<String, dynamic>> _delegations = [];
  List<Map<String, dynamic>> _requisitions = [];
  bool _isWorkflowActionBusy = false;
  Map<String, dynamic>? _inventoryData;
  Map<String, dynamic>? _creditData;
  Map<String, dynamic>? _promotionsData;
  Map<String, dynamic>? _promotionsRoiData;
  Map<String, dynamic>? _churnData;
  Map<String, dynamic>? _iotAlertsData;
  Map<String, dynamic>? _localizationConfig;
  String _selectedCurrency = 'EGP';
  bool _isAssigningPlaybook = false;
  bool _isSimulatingIot = false;
  Map<String, dynamic>? _reportTemplatesData;
  Map<String, dynamic>? _reportSchedulesData;
  String _reportDesignerMart = 'gold_branch_kpi';
  String _reportDesignerFormat = 'html';
  bool _isGeneratingReport = false;
  Map<String, dynamic>? _lastGeneratedReport;
  Map<String, dynamic>? _enterpriseTenantsData;
  Map<String, dynamic>? _enterpriseSsoData;
  Map<String, dynamic>? _enterpriseReadinessData;

  // Interactive UI state
  int _dashboardSubMode = 0; // 0 = Overview, 1 = BI & Forecast
  Map<String, dynamic>? _biData;
  bool _isBiLoading = false;
  String _biPeriod = 'mom'; // mom | qoq | yoy
  String? _selectedBranch;
  String? _selectedDistrict;
  String? _selectedCondition;
  String? _selectedEfficiency;
  String _exceptionSeverityFilter = 'all'; // all | critical | warning | watch
  int? _selectedForecastIdx;
  int _branchMetricMode = 0; // 0 = YTD Ach %, 1 = Visit Rate %
  int _healthMode = 0; // 0 = Condition, 1 = Efficiency
  int _watchlistMode = 0; // 0 = At-Risk, 1 = Top Performing
  int _insightsTab = 0; // 0 = Relocation, 1 = Revenue Drop, 2 = Purity/OOS
  int _supervisorTab = 0; // 0 = Morning Huddle, 1 = Live Exceptions, 2 = Team & EOD
  String _agentFilter = 'All'; // All, Re-opened, Maintenance, Unvisited
  String _techFilter = 'All'; // All, Scrap, Requires Maintenance
  double? _liveLat;
  double? _liveLng;

  @override
  void initState() {
    super.initState();
    _loadDashboard();
    _acquireLiveGps();
  }

  Future<void> _acquireLiveGps() async {
    if (!ApiService.isAgent && !ApiService.isTechnician) return;
    try {
      final loc = await getCurrentUserLocation();
      if (mounted) {
        setState(() {
          _liveLat = loc.latitude;
          _liveLng = loc.longitude;
        });
      }
    } catch (_) {}
  }

  double? _distanceToChiller(Map<String, dynamic> c) {
    if (_liveLat == null || _liveLng == null) return null;
    final rawLat = c['latitude'];
    final rawLng = c['longitude'];
    final cLat = rawLat is num ? rawLat.toDouble() : double.tryParse(rawLat?.toString() ?? '');
    final cLng = rawLng is num ? rawLng.toDouble() : double.tryParse(rawLng?.toString() ?? '');
    if (cLat == null || cLng == null || (cLat == 0 && cLng == 0)) return null;
    return GeofenceCheckInPill.calculateDistanceMeters(_liveLat!, _liveLng!, cLat, cLng);
  }

  Future<void> reload({bool showSpinner = false}) async {
    await _loadDashboard(showSpinner: showSpinner);
  }

  Future<void> _loadDashboard({bool showSpinner = false}) async {
    if (!mounted) return;
    setState(() {
      if (_stats == null || showSpinner) {
        _isLoading = true;
      } else {
        _isRefreshing = true;
      }
      _errorMsg = null;
    });

    try {
      final statsFuture = ApiService.fetchDashboardStats(branch: _selectedBranch);
      final chillersFuture = ApiService.fetchChillers().catchError((_) => <dynamic>[]);
      final responsesFuture = (ApiService.isSupervisor || ApiService.isAdmin)
          ? ApiService.fetchFormResponses(status: 'submitted').catchError((_) => <Map<String, dynamic>>[])
          : Future.value(<Map<String, dynamic>>[]);
      final ticketsFuture = ApiService.fetchTickets().catchError((_) => <Map<String, dynamic>>[]);
      final gamificationFuture = ApiService.fetchGamification(branch: _selectedBranch).catchError((_) => <String, dynamic>{});
      final insightsFuture = (!ApiService.isAgent && !ApiService.isTechnician)
          ? ApiService.fetchInsightsAnomalies(branch: _selectedBranch).catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final roiFuture = ApiService.isAdmin
          ? ApiService.fetchRoiMetrics(branch: _selectedBranch).catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final biFuture = (!ApiService.isAgent && !ApiService.isTechnician)
          ? ApiService.fetchBiAnalytics(
              branch: _selectedBranch,
              district: _selectedDistrict,
              condition: _selectedCondition,
              efficiency: _selectedEfficiency,
              period: _biPeriod,
            ).catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final datalakeFuture = (ApiService.isAdmin || ApiService.isSupervisor)
          ? ApiService.fetchDataLakeSummary().catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final prod360Future = ApiService.fetchProductivity360(branch: _selectedBranch)
          .catchError((_) => <String, dynamic>{});
      final shiftsFuture = ApiService.fetchShifts()
          .catchError((_) => <String, dynamic>{});
      final commissionsFuture = !ApiService.isTechnician
          ? ApiService.fetchCommissions(branch: _selectedBranch).catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final coachingFuture = !ApiService.isTechnician
          ? ApiService.fetchCoachingNotes().catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final heatmapFuture = (ApiService.isAdmin || ApiService.isSupervisor)
          ? ApiService.fetchHeatmap(metric: _heatmapMetric, branch: _selectedBranch).catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final approvalsFuture = ApiService.fetchApprovals(status: 'pending')
          .catchError((_) => <String, dynamic>{});
      final delegationsFuture = ApiService.fetchDelegations(activeOnly: true)
          .catchError((_) => <Map<String, dynamic>>[]);
      final requisitionsFuture = ApiService.fetchRequisitions(branch: _selectedBranch)
          .catchError((_) => <Map<String, dynamic>>[]);
      final inventoryFuture = ApiService.fetchInventoryParts(branch: _selectedBranch)
          .catchError((_) => <String, dynamic>{});
      final creditFuture = !ApiService.isTechnician
          ? ApiService.fetchCreditAccounts(branch: _selectedBranch).catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final promotionsFuture = !ApiService.isTechnician
          ? ApiService.fetchPromotions(branch: _selectedBranch).catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final promotionsRoiFuture = (!ApiService.isAgent && !ApiService.isTechnician)
          ? ApiService.fetchPromotionRoi().catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final churnFuture = (ApiService.isAdmin || ApiService.isSupervisor)
          ? ApiService.fetchChurnRisk(branch: _selectedBranch, limit: 10).catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final iotFuture = (ApiService.isAdmin || ApiService.isSupervisor || ApiService.isTechnician)
          ? ApiService.fetchIotAlerts(branch: _selectedBranch).catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final localizationFuture = ApiService.fetchLocalizationConfig()
          .catchError((_) => <String, dynamic>{});
      final reportTemplatesFuture = (ApiService.isAdmin || ApiService.isSupervisor)
          ? ApiService.fetchReportTemplates().catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final reportSchedulesFuture = (ApiService.isAdmin || ApiService.isSupervisor)
          ? ApiService.fetchReportSchedules().catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final enterpriseTenantsFuture = ApiService.isAdmin
          ? ApiService.fetchEnterpriseTenants().catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final enterpriseSsoFuture = ApiService.isAdmin
          ? ApiService.fetchEnterpriseSso().catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});
      final enterpriseReadinessFuture = ApiService.isAdmin
          ? ApiService.fetchEnterpriseReadiness().catchError((_) => <String, dynamic>{})
          : Future.value(<String, dynamic>{});

      final results = await Future.wait([
        statsFuture,
        chillersFuture,
        responsesFuture,
        ticketsFuture,
        gamificationFuture,
        insightsFuture,
        roiFuture,
        biFuture,
        datalakeFuture,
        prod360Future,
        shiftsFuture,
        commissionsFuture,
        coachingFuture,
        heatmapFuture,
        approvalsFuture,
        delegationsFuture,
        requisitionsFuture,
        inventoryFuture,
        creditFuture,
        promotionsFuture,
        promotionsRoiFuture,
        churnFuture,
        iotFuture,
        localizationFuture,
        reportTemplatesFuture,
        reportSchedulesFuture,
        enterpriseTenantsFuture,
        enterpriseSsoFuture,
        enterpriseReadinessFuture,
      ]);
      if (!mounted) return;

      setState(() {
        _stats = results[0] as Map<String, dynamic>;
        _chillers = (results[1] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _pendingResponses = List<Map<String, dynamic>>.from(results[2] as List);
        _tickets = List<Map<String, dynamic>>.from(results[3] as List);
        final gam = results[4] as Map<String, dynamic>;
        _gamification = gam.isNotEmpty ? gam : null;
        _insights = results[5] as Map<String, dynamic>;
        final roiMap = results[6] as Map<String, dynamic>;
        _roiData = roiMap.isNotEmpty ? roiMap : null;
        final biMap = results[7] as Map<String, dynamic>;
        if (biMap.isNotEmpty) _biData = biMap;
        final lakeMap = results[8] as Map<String, dynamic>;
        _datalakeSummary = lakeMap.isNotEmpty ? lakeMap : null;
        final prodMap = results[9] as Map<String, dynamic>;
        _productivity360 = prodMap.isNotEmpty ? prodMap : null;
        final shiftsMap = results[10] as Map<String, dynamic>;
        _activeShift = shiftsMap['activeShift'] is Map
            ? Map<String, dynamic>.from(shiftsMap['activeShift'] as Map)
            : null;
        final commMap = results[11] as Map<String, dynamic>;
        _commissionsData = commMap.isNotEmpty ? commMap : null;
        final coachMap = results[12] as Map<String, dynamic>;
        _coachingNotes = List<Map<String, dynamic>>.from(
          (coachMap['coachingNotes'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)),
        );
        final heatMap = results[13] as Map<String, dynamic>;
        _heatmapData = heatMap.isNotEmpty ? heatMap : null;
        final aprMap = results[14] as Map<String, dynamic>;
        _pendingApprovals = List<Map<String, dynamic>>.from(
          (aprMap['approvals'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
        );
        _approvalCounts = Map<String, dynamic>.from(aprMap['counts'] as Map? ?? {});
        _delegations = List<Map<String, dynamic>>.from(results[15] as List);
        _requisitions = List<Map<String, dynamic>>.from(results[16] as List);
        final invMap = results[17] as Map<String, dynamic>;
        _inventoryData = invMap.isNotEmpty ? invMap : null;
        final crdMap = results[18] as Map<String, dynamic>;
        _creditData = crdMap.isNotEmpty ? crdMap : null;
        final prmMap = results[19] as Map<String, dynamic>;
        _promotionsData = prmMap.isNotEmpty ? prmMap : null;
        final prmRoiMap = results[20] as Map<String, dynamic>;
        _promotionsRoiData = prmRoiMap.isNotEmpty ? prmRoiMap : null;
        final churnMap = results[21] as Map<String, dynamic>;
        _churnData = churnMap.isNotEmpty ? churnMap : null;
        final iotMap = results[22] as Map<String, dynamic>;
        _iotAlertsData = iotMap.isNotEmpty ? iotMap : null;
        final locMap = results[23] as Map<String, dynamic>;
        if (locMap.isNotEmpty) {
          _localizationConfig = locMap;
        }
        final rptTplMap = results[24] as Map<String, dynamic>;
        _reportTemplatesData = rptTplMap.isNotEmpty ? rptTplMap : null;
        final rptSchMap = results[25] as Map<String, dynamic>;
        _reportSchedulesData = rptSchMap.isNotEmpty ? rptSchMap : null;
        final entTenantsMap = results[26] as Map<String, dynamic>;
        _enterpriseTenantsData = entTenantsMap.isNotEmpty ? entTenantsMap : null;
        final entSsoMap = results[27] as Map<String, dynamic>;
        _enterpriseSsoData = entSsoMap.isNotEmpty ? entSsoMap : null;
        final entReadyMap = results[28] as Map<String, dynamic>;
        _enterpriseReadinessData = entReadyMap.isNotEmpty ? entReadyMap : null;
        _lastSynced = DateTime.now();
        _isLoading = false;
        _isRefreshing = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _errorMsg = e.toString().replaceFirst('Exception: ', '');
        _isLoading = false;
        _isRefreshing = false;
      });
    }
  }

  String _greetingText() {
    final hour = DateTime.now().hour;
    final user = ApiService.currentUser ?? {};
    final fullName = (user['name'] ?? user['username'] ?? 'Team').toString().trim();
    final firstName = fullName.split(RegExp(r'\s+')).first;
    if (hour < 12) return 'Good morning, $firstName';
    if (hour < 17) return 'Good afternoon, $firstName';
    return 'Good evening, $firstName';
  }

  String _roleEyebrow() {
    if (ApiService.isOwner) return AppStrings.tr(context, 'dash_executive_overview');
    if (ApiService.isRegionalManager) return AppStrings.tr(context, 'dash_regional_command');
    if (ApiService.isAdmin) return AppStrings.tr(context, 'dash_operations_command');
    if (ApiService.isSupervisor) return AppStrings.tr(context, 'dash_branch_supervisor');
    if (ApiService.isTechnician) return AppStrings.tr(context, 'dash_maintenance_queue');
    return AppStrings.tr(context, 'dash_my_field_day');
  }

  String _formatSyncLabel() {
    if (_lastSynced == null) return 'Syncing...';
    final diff = DateTime.now().difference(_lastSynced!);
    if (diff.inSeconds < 60) return 'Updated just now';
    return 'Updated ${diff.inMinutes}m ago';
  }

  double _currencyDivisorFromEgp(String currency) {
    final fxRates = _localizationConfig?['fxRates'];
    if (fxRates is Map && fxRates[currency] is Map) {
      final raw = fxRates[currency]['fxToEgp'];
      if (raw is num && raw > 0) return raw.toDouble();
    }
    switch (currency) {
      case 'SAR':
        return 13.2;
      case 'AED':
        return 13.48;
      case 'USD':
        return 49.5;
      case 'EGP':
      default:
        return 1.0;
    }
  }

  String _formatCompactCurrency(num val) {
    final converted = val / _currencyDivisorFromEgp(_selectedCurrency);
    final prefix = _selectedCurrency == 'USD' ? '\$' : '$_selectedCurrency ';
    if (converted >= 1000000) return '$prefix${(converted / 1000000).toStringAsFixed(2)}M';
    if (converted >= 1000) return '$prefix${(converted / 1000).toStringAsFixed(1)}K';
    return '$prefix${converted.toStringAsFixed(0)}';
  }

  String _formatCompactCurrencyRaw(num val) {
    if (val >= 1000000) return '${(val / 1000000).toStringAsFixed(2)}M';
    if (val >= 1000) return '${(val / 1000).toStringAsFixed(1)}K';
    return val.toStringAsFixed(0);
  }

  @override
  Widget build(BuildContext context) {
    final t = AppTokens.of(context);
    final bool isMobile = MediaQuery.of(context).size.width < 768;

    return Container(
      color: t.canvasBg,
      child: Column(
        children: [
          if (_isRefreshing)
            LinearProgressIndicator(
              minHeight: 2,
              color: t.accentPrimary,
              backgroundColor: t.accentPrimary.withValues(alpha: 0.15),
            ),
          Expanded(
            child: RefreshIndicator(
              color: t.accentPrimary,
              onRefresh: () => _loadDashboard(),
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: EdgeInsetsDirectional.symmetric(
                  horizontal: isMobile ? t.spaceLg : t.spaceXl,
                  vertical: t.spaceLg,
                ),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 1360),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _buildGreetingHeader(t, isMobile),
                        if (!ApiService.isAgent && !ApiService.isTechnician) ...[
                          SizedBox(height: t.spaceMd),
                          _buildSubModeSwitcher(t),
                          _buildCrossFilterPillBar(t),
                        ],
                        if (_errorMsg != null) ...[
                          SizedBox(height: t.spaceLg),
                          _buildErrorBanner(t),
                        ],
                        SizedBox(height: t.spaceXl),
                        if (_isLoading && _stats == null)
                          _buildLoadingSkeleton(t, isMobile)
                        else if (_stats == null)
                          AppEmptyState(
                            icon: Icons.cloud_off_outlined,
                            title: 'Dashboard unavailable',
                            subtitle: _errorMsg ?? 'Could not load dashboard metrics.',
                            primaryLabel: 'Retry',
                            onPrimaryPressed: () => _loadDashboard(showSpinner: true),
                          )
                        else
                          _buildRoleBody(t, isMobile),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildGreetingHeader(AppTokens t, bool isMobile) {
    final user = ApiService.currentUser ?? {};
    final branch = user['branch']?.toString();
    final area = user['agentArea']?.toString();
    final contextParts = <String>[
      if (_selectedBranch != null) 'Filter: $_selectedBranch'
      else if (branch != null && branch.isNotEmpty) 'Branch: $branch'
      else if (area != null && area.isNotEmpty) area,
      _formatSyncLabel(),
    ];

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(_roleEyebrow(), style: t.eyebrow),
              SizedBox(height: t.spaceXs),
              Text(_greetingText(), style: t.displayTitle),
              SizedBox(height: t.spaceXs),
              Text(contextParts.join(' • '), style: t.caption),
            ],
          ),
        ),
        if (!ApiService.isAgent && !ApiService.isTechnician) ...[
          _buildCurrencySelector(t),
          SizedBox(width: t.spaceSm),
        ],
        if (_selectedBranch != null) ...[
          ActionChip(
            label: Text('Branch: $_selectedBranch', style: t.caption.copyWith(color: t.accentPrimary)),
            avatar: Icon(Icons.close, size: 14, color: t.accentPrimary),
            backgroundColor: t.accentPrimary.withValues(alpha: 0.12),
            side: BorderSide(color: t.accentPrimary.withValues(alpha: 0.4)),
            onPressed: () {
              setState(() => _selectedBranch = null);
              _loadDashboard();
            },
          ),
          SizedBox(width: t.spaceSm),
        ],
        Semantics(
          button: true,
          label: 'Refresh dashboard',
          child: IconButton(
            constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
            tooltip: 'Refresh Dashboard',
            icon: Icon(Icons.refresh_rounded, color: t.textSecondary),
            onPressed: _isRefreshing ? null : () => _loadDashboard(),
          ),
        ),
      ],
    );
  }

  Widget _buildErrorBanner(AppTokens t) {
    return Container(
      padding: EdgeInsets.all(t.spaceMd),
      decoration: BoxDecoration(
        color: t.danger.withValues(alpha: 0.10),
        borderRadius: BorderRadius.circular(t.radiusMd),
        border: BorderDirectional(
          start: BorderSide(color: t.danger, width: 4),
          top: BorderSide(color: t.danger.withValues(alpha: 0.3)),
          end: BorderSide(color: t.danger.withValues(alpha: 0.3)),
          bottom: BorderSide(color: t.danger.withValues(alpha: 0.3)),
        ),
      ),
      child: Row(
        children: [
          Icon(Icons.error_outline, color: t.danger, size: 20),
          SizedBox(width: t.spaceMd),
          Expanded(
            child: Text(_errorMsg!, style: t.bodyDefault),
          ),
          TextButton(
            onPressed: () => _loadDashboard(showSpinner: true),
            child: Text('Retry', style: TextStyle(color: t.danger, fontWeight: FontWeight.w700)),
          ),
        ],
      ),
    );
  }

  Widget _buildLoadingSkeleton(AppTokens t, bool isMobile) {
    return Column(
      children: [
        GridView.count(
          crossAxisCount: isMobile ? 2 : 4,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          crossAxisSpacing: t.spaceLg,
          mainAxisSpacing: t.spaceLg,
          childAspectRatio: isMobile ? 1.35 : 1.7,
          children: List.generate(
            4,
            (_) => AppSkeleton.box(height: 110, borderRadius: t.radiusLg),
          ),
        ),
        SizedBox(height: t.spaceXl),
        AppSkeleton.box(height: 240, borderRadius: t.radiusLg),
        SizedBox(height: t.spaceLg),
        AppSkeleton.box(height: 220, borderRadius: t.radiusLg),
      ],
    );
  }

  Widget _buildRoleBody(AppTokens t, bool isMobile) {
    final kpis = Map<String, dynamic>.from(_stats?['kpis'] ?? {});
    final int totalAssets = (kpis['totalAssets'] as num?)?.toInt() ?? 0;

    if (totalAssets == 0) {
      return AppEmptyState(
        icon: Icons.inventory_2_outlined,
        title: 'No chillers in your scope yet',
        subtitle: ApiService.isAdmin
            ? 'Upload your Master Excel dataset to populate fleet analytics and maps.'
            : 'No chillers are currently assigned to your scope. Contact your administrator.',
        primaryLabel: ApiService.isAdmin && widget.onOpenUpload != null ? 'Upload Master Excel' : null,
        onPrimaryPressed: ApiService.isAdmin ? widget.onOpenUpload : null,
      );
    }

    Widget workspace;
    if (ApiService.isTechnician) {
      workspace = _buildTechnicianWorkspace(t, isMobile);
    } else if (ApiService.isAgent) {
      workspace = _buildAgentWorkspace(t, isMobile);
    } else if (_dashboardSubMode == 1) {
      workspace = _buildBiForecastWorkspace(t, isMobile);
    } else if (ApiService.isSupervisor) {
      workspace = _buildSupervisorWorkspace(t, isMobile);
    } else {
      workspace = _buildExecutiveWorkspace(t, isMobile);
    }

    final userId = (ApiService.currentUser?['id'] ?? 'guest').toString();
    final role = ApiService.currentRole ?? 'user';
    final hintWhy = ApiService.isAgent
        ? 'Your daily route is prioritized so urgent chillers and pending visits appear first.'
        : (ApiService.isTechnician
            ? 'Open repair tickets and maintenance alerts are sorted by SLA urgency.'
            : 'Live fleet KPIs, pending approvals, and chiller procurement status are summarized below.');
    final hintNext = ApiService.isAgent
        ? 'Start your shift and tap any assigned outlet to log a visit audit.'
        : (ApiService.isTechnician
            ? 'Select an open SLA ticket to log repairs or receive incoming warehouse chillers.'
            : 'Review pending approvals or launch a 3-step chiller requisition in under 60 seconds.');

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ContextualHintBanner(
          userId: userId,
          screenKey: 'dashboard_$role',
          whyText: hintWhy,
          nextText: hintNext,
          actionLabel: !ApiService.isTechnician ? 'New Chiller Request' : null,
          onAction: !ApiService.isTechnician ? () => _showProcurementWizardDialog() : null,
        ),
        SizedBox(height: t.spaceLg),
        workspace,
      ],
    );
  }

  // ===========================================================================
  // ROLE 1: OWNER / REGIONAL MANAGER / ADMIN COMMAND CENTER
  // ===========================================================================

  Widget _buildExecutiveWorkspace(AppTokens t, bool isMobile) {
    final kpis = Map<String, dynamic>.from(_stats?['kpis'] ?? {});
    final int totalAssets = (kpis['totalAssets'] as num?)?.toInt() ?? 0;
    final int visitedCount = (kpis['visitedCount'] as num?)?.toInt() ?? 0;
    final double completionRate = (kpis['completionRate'] as num?)?.toDouble() ?? 0.0;
    final double avgAch = (kpis['avgAchievement'] as num?)?.toDouble() ?? 0.0;
    final num ytdTotal = (kpis['ytdInvoiceTotal'] as num?) ?? 0;
    final int maintAlerts = ((kpis['requiresMaintenance'] as num?)?.toInt() ?? 0) +
        ((kpis['scrapCount'] as num?)?.toInt() ?? 0);

    final branches = List<Map<String, dynamic>>.from(
      (_stats?['branchLeaderboard'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)),
    );
    final agents = List<Map<String, dynamic>>.from(
      (_stats?['agentLeaderboard'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)),
    );

    final Color achColor = avgAch >= 85 ? t.success : (avgAch >= 65 ? t.caution : t.danger);
    final double width = MediaQuery.of(context).size.width;
    final int kpiCols = width >= 1100 ? 4 : 2;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        GridView.count(
          crossAxisCount: kpiCols,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          crossAxisSpacing: isMobile ? t.spaceMd : t.spaceLg,
          mainAxisSpacing: isMobile ? t.spaceMd : t.spaceLg,
          childAspectRatio: isMobile ? 1.25 : 1.65,
          children: [
            HeroKpiCard(
              label: 'Total Assets',
              value: '$totalAssets',
              plainDescription: 'Active chillers tracked across all territories',
              formulaText: 'Count(Chillers in scope) with YTD invoiced revenue',
              thresholdsSummary: 'Tap card to inspect full asset table',
              dataSourceText: 'Source: Master Fleet Store • Live',
              subtitle: 'Across ${branches.length} branches',
              badgeText: 'YTD ${_formatCompactCurrency(ytdTotal)}',
              badgeColor: t.accentPrimary,
              icon: Icons.ac_unit_rounded,
              accent: t.accentPrimary,
              onTap: widget.onOpenTable,
            ),
            HeroKpiCard(
              label: 'YTD Achievement',
              value: '${avgAch.toStringAsFixed(1)}%',
              plainDescription: 'Average % of monthly sales target reached',
              formulaText: 'Mean(Actual Sales / Monthly Target × 100)',
              thresholdsSummary: '>= 85% On Target • 65–84% Near • < 65% Below',
              dataSourceText: 'Source: Fleet KPIs • Live',
              subtitle: 'Fleet mean',
              badgeText: avgAch >= 85 ? 'On Target' : (avgAch >= 65 ? 'Near Target' : 'Below Target'),
              badgeColor: achColor,
              icon: Icons.trending_up_rounded,
              accent: t.achievement,
            ),
            HeroKpiCard(
              label: 'Active Visit Rate',
              value: '${completionRate.toStringAsFixed(1)}%',
              plainDescription: '% of fleet chillers audited by field reps',
              formulaText: '(Visited Chillers / Total Chillers) × 100',
              thresholdsSummary: '>= 90% Good • 75–89% Watch • < 75% Action',
              dataSourceText: 'Source: Field Visit Audits • Live',
              subtitle: '$visitedCount of $totalAssets visited',
              icon: Icons.verified_outlined,
              accent: t.success,
              onTap: () => widget.onOpenMap?.call(branchFilter: _selectedBranch),
            ),
            HeroKpiCard(
              label: 'Maint. Alerts',
              value: '$maintAlerts',
              plainDescription: 'Units needing repair or scrap inspection',
              formulaText: 'Count(Requires Maintenance) + Count(Scrap)',
              thresholdsSummary: '0 Healthy • >= 1 Needs Action',
              dataSourceText: 'Source: Fleet Condition Monitor • Live',
              subtitle: 'Maint. + Scrap',
              badgeText: maintAlerts > 0 ? 'Needs Action' : 'Healthy',
              badgeColor: maintAlerts > 0 ? t.danger : t.success,
              icon: Icons.build_circle_outlined,
              accent: maintAlerts > 0 ? t.warning : t.success,
              onTap: () => widget.onOpenMap?.call(branchFilter: _selectedBranch),
            ),
          ],
        ),
        SizedBox(height: t.spaceXl),
        // Sprint 37 (v7.0): 3-Tab Supervisor Cockpit (Morning Huddle | Live Exceptions | Team & EOD)
        DashboardCard(
          child: Wrap(
            spacing: t.spaceSm,
            runSpacing: t.spaceSm,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              SegmentedButton<int>(
                segments: [
                  ButtonSegment<int>(
                    value: 0,
                    icon: const Icon(Icons.wb_sunny_outlined, size: 18),
                    label: Text(AppStrings.tr(context, 'sup_tab_huddle')),
                  ),
                  ButtonSegment<int>(
                    value: 1,
                    icon: const Icon(Icons.notification_important_outlined, size: 18),
                    label: Text('${AppStrings.tr(context, 'sup_tab_exceptions')}${_pendingApprovals.isNotEmpty ? ' (${_pendingApprovals.length})' : ''}'),
                  ),
                  ButtonSegment<int>(
                    value: 2,
                    icon: const Icon(Icons.groups_outlined, size: 18),
                    label: Text(AppStrings.tr(context, 'sup_tab_team_eod')),
                  ),
                ],
                selected: {_supervisorTab},
                onSelectionChanged: (sel) {
                  if (sel.isNotEmpty) setState(() => _supervisorTab = sel.first);
                },
              ),
            ],
          ),
        ),
        SizedBox(height: t.spaceXl),
        if (_supervisorTab == 0) ...[
          if (width >= 900)
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: _buildPendingReviewsCard(t)),
                SizedBox(width: t.spaceLg),
                Expanded(child: _buildTeamProgressCard(t, agents)),
              ],
            )
          else ...[
            _buildPendingReviewsCard(t),
            SizedBox(height: t.spaceLg),
            _buildTeamProgressCard(t, agents),
          ],
          SizedBox(height: t.spaceXl),
          _buildTradePromotionsCard(t, isMobile),
          SizedBox(height: t.spaceXl),
          _buildAiInsightsCard(t),
          SizedBox(height: t.spaceXl),
          _buildChurnRetentionCard(t, isMobile),
          SizedBox(height: t.spaceXl),
          if (width >= 900)
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(flex: 5, child: _buildDataCompletenessCard(t)),
                SizedBox(width: t.spaceLg),
                Expanded(flex: 7, child: _buildDistrictRollupsCard(t)),
              ],
            )
          else ...[
            _buildDataCompletenessCard(t),
            SizedBox(height: t.spaceLg),
            _buildDistrictRollupsCard(t),
          ],
        ] else if (_supervisorTab == 1) ...[
          _buildApprovalsInboxCard(t),
          SizedBox(height: t.spaceXl),
          _buildCreditAndDsoCard(t, isMobile),
          SizedBox(height: t.spaceXl),
          _buildIotColdChainCard(t, isMobile),
          SizedBox(height: t.spaceXl),
          _buildSlaTicketsCard(t),
          SizedBox(height: t.spaceXl),
          _buildProcurementLifecycleCard(t, isMobile),
          SizedBox(height: t.spaceXl),
          _buildInventoryPartsCard(t, isMobile),
        ] else ...[
          _buildProductivity360Card(t, isMobile),
          SizedBox(height: t.spaceXl),
          _buildCoachingAndCommissionCard(t, isMobile),
          SizedBox(height: t.spaceXl),
          _buildMedallionLakehouseCard(t, isMobile),
          SizedBox(height: t.spaceXl),
          _buildHeatmapAndExplorerCard(t, isMobile),
          SizedBox(height: t.spaceXl),
          _buildReportDesignerCard(t, isMobile),
          SizedBox(height: t.spaceXl),
          _buildGamificationCard(t),
        ],
      ],
    );
  }

Widget _buildSupervisorWorkspace(AppTokens t, bool isMobile) {
    return _buildExecutiveWorkspace(t, isMobile);
  }

  Widget _buildDailyShiftBanner(AppTokens t, bool isMobile) {
    final bool isActive = _activeShift != null && (_activeShift!['status']?.toString() ?? 'active') == 'active';
    final startedAt = _activeShift?['startedAt']?.toString() ?? _activeShift?['started_at']?.toString();
    return DashboardCard(
      topAccentColor: isActive ? t.success : t.warning,
      child: Wrap(
        spacing: t.spaceMd,
        runSpacing: t.spaceSm,
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(isActive ? Icons.play_circle_filled_rounded : Icons.pause_circle_outline_rounded,
                  color: isActive ? t.success : t.warning, size: 22),
              SizedBox(width: t.spaceSm),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    isActive
                        ? AppStrings.tr(context, 'field_shift_active')
                        : AppStrings.tr(context, 'field_shift_inactive'),
                    style: t.sectionTitle,
                  ),
                  if (startedAt != null && startedAt.isNotEmpty)
                    Text('Started: $startedAt', style: t.caption),
                ],
              ),
            ],
          ),
          ElevatedButton.icon(
            onPressed: _isShiftSubmitting
                ? null
                : () async {
                    setState(() => _isShiftSubmitting = true);
                    try {
                      await ApiService.submitShiftAction(
                        action: isActive ? 'end' : 'start',
                        lat: _liveLat,
                        lng: _liveLng,
                      );
                      await _loadDashboard(isRefresh: true);
                    } catch (e) {
                      if (mounted) {
                        AppToast.show(context, message: e.toString().replaceFirst('Exception: ', ''), type: AppToastType.error);
                      }
                    } finally {
                      if (mounted) setState(() => _isShiftSubmitting = false);
                    }
                  },
            icon: Icon(isActive ? Icons.stop_circle_outlined : Icons.play_arrow_rounded, size: 18),
            label: Text(isActive ? AppStrings.tr(context, 'field_end_shift') : AppStrings.tr(context, 'field_start_shift')),
          ),
        ],
      ),
    );
  }

  Widget _buildAiInsightsCard(AppTokens t) {
    final summary = Map<String, dynamic>.from(_insights?['summary'] ?? {});
    final reloc = (summary['relocationCandidatesCount'] as num?)?.toInt() ?? 0;
    final drops = (summary['revenueDropsCount'] as num?)?.toInt() ?? 0;
    final purity = (summary['purityAlertsCount'] as num?)?.toInt() ?? 0;
    return DashboardCard(
      title: 'AI Commercial & Asset Insights',
      child: Wrap(
        spacing: t.spaceMd,
        runSpacing: t.spaceSm,
        children: [
          _buildWave2MetricTile(t, label: 'Relocation Candidates', value: '$reloc', accent: t.warning, isMobile: false),
          _buildWave2MetricTile(t, label: 'Revenue Drops', value: '$drops', accent: t.danger, isMobile: false),
          _buildWave2MetricTile(t, label: 'Purity / OOS Alerts', value: '$purity', accent: t.accentPrimary, isMobile: false),
        ],
      ),
    );
  }

  Widget _buildDataCompletenessCard(AppTokens t) {
    final kpis = Map<String, dynamic>.from(_stats?['kpis'] ?? {});
    final total = (kpis['totalAssets'] as num?)?.toInt() ?? 0;
    final visited = (kpis['visitedCount'] as num?)?.toInt() ?? 0;
    final pct = total > 0 ? ((visited / total) * 100).toStringAsFixed(1) : '0.0';
    return DashboardCard(
      title: 'Fleet Data Completeness',
      child: Wrap(
        spacing: t.spaceMd,
        runSpacing: t.spaceSm,
        children: [
          _buildWave2MetricTile(t, label: 'Total Fleet', value: '$total', accent: t.accentPrimary, isMobile: false),
          _buildWave2MetricTile(t, label: 'Audited Outlets', value: '$visited', accent: t.success, isMobile: false),
          _buildWave2MetricTile(t, label: 'Coverage', value: '$pct%', accent: t.achievement, isMobile: false),
        ],
      ),
    );
  }

  Widget _buildDistrictRollupsCard(AppTokens t) {
    final branches = List<Map<String, dynamic>>.from(
      (_stats?['branchLeaderboard'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)),
    );
    return DashboardCard(
      title: 'Branch & District Rollups',
      child: branches.isEmpty
          ? Text('No branch rollups available.', style: t.caption)
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: branches.take(5).map((b) {
                final name = (b['branch'] ?? 'Unassigned').toString();
                final cnt = (b['totalAssets'] ?? b['count'] ?? 0).toString();
                final ach = ((b['avgAchievement'] as num?)?.toDouble() ?? 0.0).toStringAsFixed(1);
                return Padding(
                  padding: EdgeInsets.only(bottom: t.spaceXs),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(name, style: t.bodyDefault),
                      Text('$cnt assets • $ach%', style: t.caption),
                    ],
                  ),
                );
              }).toList(),
            ),
    );
  }

  Widget _buildProductivity360Card(AppTokens t, bool isMobile) {
    final summary = Map<String, dynamic>.from(_productivity360?['summary'] ?? {});
    final strike = ((summary['avgStrikeRatePct'] as num?)?.toDouble() ?? 0.0).toStringAsFixed(1);
    final drop = ((summary['avgDropSize'] as num?)?.toDouble() ?? 0.0).toStringAsFixed(0);
    final lppc = ((summary['avgLppc'] as num?)?.toDouble() ?? 0.0).toStringAsFixed(1);
    final adhere = ((summary['avgRouteAdherencePct'] as num?)?.toDouble() ?? 0.0).toStringAsFixed(1);
    return DashboardCard(
      title: 'Sales Productivity 360°',
      child: Wrap(
        spacing: t.spaceMd,
        runSpacing: t.spaceSm,
        children: [
          _buildWave2MetricTile(t, label: 'Strike Rate', value: '$strike%', accent: t.success, isMobile: isMobile),
          _buildWave2MetricTile(t, label: 'Avg Drop Size', value: '$drop EGP', accent: t.accentPrimary, isMobile: isMobile),
          _buildWave2MetricTile(t, label: 'LPPC', value: lppc, accent: t.achievement, isMobile: isMobile),
          _buildWave2MetricTile(t, label: 'Route Adherence', value: '$adhere%', accent: t.warning, isMobile: isMobile),
        ],
      ),
    );
  }

  Widget _buildCoachingAndCommissionCard(AppTokens t, bool isMobile) {
    final summary = Map<String, dynamic>.from(_commissionsData?['summary'] ?? {});
    final payout = ((summary['totalPayout'] as num?)?.toDouble() ?? 0.0).toStringAsFixed(0);
    final gatePass = (summary['gatePassCount'] as num?)?.toInt() ?? 0;
    final repCount = (summary['repCount'] as num?)?.toInt() ?? 0;
    return DashboardCard(
      title: 'Coaching & Commission Ledger',
      child: Wrap(
        spacing: t.spaceMd,
        runSpacing: t.spaceSm,
        children: [
          _buildWave2MetricTile(t, label: 'Total Payout', value: '$payout EGP', accent: t.success, isMobile: isMobile),
          _buildWave2MetricTile(t, label: 'Gate Passed', value: '$gatePass / $repCount', accent: t.accentPrimary, isMobile: isMobile),
          _buildWave2MetricTile(t, label: 'Coaching Logs', value: '${_coachingNotes.length}', accent: t.achievement, isMobile: isMobile),
        ],
      ),
    );
  }

  Widget _buildMedallionLakehouseCard(AppTokens t, bool isMobile) {
    final counts = Map<String, dynamic>.from(_datalakeSummary?['counts'] ?? _datalakeSummary ?? {});
    final bronze = (counts['bronzeEvents'] ?? counts['bronze'] ?? 0).toString();
    final silver = (counts['silverRecords'] ?? counts['silver'] ?? 0).toString();
    final gold = (counts['goldMarts'] ?? counts['gold'] ?? 0).toString();
    return DashboardCard(
      title: 'Medallion Data Lakehouse',
      child: Wrap(
        spacing: t.spaceMd,
        runSpacing: t.spaceSm,
        children: [
          _buildWave2MetricTile(t, label: 'Bronze Events', value: bronze, accent: t.warning, isMobile: isMobile),
          _buildWave2MetricTile(t, label: 'Silver Normalized', value: silver, accent: t.accentPrimary, isMobile: isMobile),
          _buildWave2MetricTile(t, label: 'Gold KPI Marts', value: gold, accent: t.success, isMobile: isMobile),
        ],
      ),
    );
  }

  Widget _buildHeatmapAndExplorerCard(AppTokens t, bool isMobile) {
    final points = (_heatmapData?['points'] as List?)?.length ?? 0;
    return DashboardCard(
      title: 'Territory Heatmap & Mart Explorer',
      child: Wrap(
        spacing: t.spaceMd,
        runSpacing: t.spaceSm,
        children: [
          _buildWave2MetricTile(t, label: 'Heatmap Clusters', value: '$points', accent: t.accentPrimary, isMobile: isMobile),
          _buildWave2MetricTile(t, label: 'Active Metric', value: _heatmapMetric.toUpperCase(), accent: t.achievement, isMobile: isMobile),
        ],
      ),
    );
  }


  Widget _buildPendingReviewsCard(AppTokens t) {
    final queue = _pendingResponses.take(6).toList();
    return DashboardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  Text('Pending Audit Reviews', style: t.sectionTitle),
                  SizedBox(width: t.spaceSm),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(
                      color: (queue.isEmpty ? t.success : t.warning).withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(t.radiusPill),
                    ),
                    child: Directionality(
                      textDirection: TextDirection.ltr,
                      child: Text(
                        '${_pendingResponses.length}',
                        style: t.caption.copyWith(
                          color: queue.isEmpty ? t.success : t.warning,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              if (widget.onOpenResponses != null)
                TextButton(
                  onPressed: widget.onOpenResponses,
                  child: Text('View All', style: TextStyle(color: t.accentPrimary)),
                ),
            ],
          ),
          SizedBox(height: t.spaceMd),
          if (queue.isEmpty)
            Container(
              padding: EdgeInsets.all(t.spaceLg),
              decoration: BoxDecoration(
                color: t.success.withValues(alpha: 0.10),
                borderRadius: BorderRadius.circular(t.radiusMd),
              ),
              child: Row(
                children: [
                  Icon(Icons.check_circle_outline, color: t.success),
                  SizedBox(width: t.spaceMd),
                  Expanded(
                    child: Text('All caught up! No pending reviews in your team.', style: t.bodyDefault),
                  ),
                ],
              ),
            )
          else
            ...queue.map((resp) {
              final respId = resp['id'];
              return Container(
                margin: EdgeInsets.only(bottom: t.spaceMd),
                padding: EdgeInsets.all(t.spaceMd),
                decoration: BoxDecoration(
                  color: t.canvasBg,
                  borderRadius: BorderRadius.circular(t.radiusMd),
                  border: Border.all(color: t.borderSubtle, width: t.borderWidth),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            (resp['customer_name'] ?? 'Customer').toString(),
                            style: t.cardTitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: Text((resp['chiller_code'] ?? '').toString(), style: t.caption),
                        ),
                      ],
                    ),
                    SizedBox(height: t.spaceXs),
                    Text(
                      'Rep: ${resp['agent_name'] ?? 'Agent'} • ${resp['form_title'] ?? 'Audit'}',
                      style: t.caption,
                    ),
                    SizedBox(height: t.spaceMd),
                    Wrap(
                      spacing: t.spaceSm,
                      runSpacing: t.spaceSm,
                      children: [
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: t.success,
                            foregroundColor: Colors.white,
                            minimumSize: const Size(0, 40),
                          ),
                          icon: const Icon(Icons.check_rounded, size: 16),
                          label: const Text('Approve'),
                          onPressed: () async {
                            try {
                              await ApiService.reviewFormResponse(
                                responseId: respId is int ? respId : int.parse(respId.toString()),
                                status: 'accepted',
                              );
                              if (!mounted) return;
                              AppToast.show(context, type: AppToastType.success, message: 'Audit approved');
                              _loadDashboard();
                            } catch (e) {
                              if (!mounted) return;
                              AppToast.show(context, type: AppToastType.error, message: e.toString().replaceFirst('Exception: ', ''));
                            }
                          },
                        ),
                        OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            foregroundColor: t.warning,
                            side: BorderSide(color: t.warning),
                            minimumSize: const Size(0, 40),
                          ),
                          icon: const Icon(Icons.flag_outlined, size: 16),
                          label: const Text('Flag'),
                          onPressed: () => _showFlagReasonDialog(respId),
                        ),
                      ],
                    ),
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }

  Future<void> _showFlagReasonDialog(dynamic responseId) async {
    final t = AppTokens.of(context);
    final ctrl = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: t.surfaceElevated,
        title: Text('Flag Audit for Correction', style: t.sectionTitle),
        content: TextField(
          controller: ctrl,
          maxLines: 3,
          style: t.bodyDefault,
          decoration: const InputDecoration(
            hintText: 'What needs correction?',
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: t.warning),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Re-open'),
          ),
        ],
      ),
    );
    if (confirmed == true) {
      try {
        await ApiService.reviewFormResponse(
          responseId: responseId is int ? responseId : int.parse(responseId.toString()),
          status: 'reopened',
          adminFeedback: ctrl.text.trim(),
        );
        if (!mounted) return;
        AppToast.show(context, type: AppToastType.warning, message: 'Audit flagged and re-opened');
        _loadDashboard();
      } catch (e) {
        if (!mounted) return;
        AppToast.show(context, type: AppToastType.error, message: e.toString().replaceFirst('Exception: ', ''));
      }
    }
    ctrl.dispose();
  }

  Widget _buildTeamProgressCard(AppTokens t, List<Map<String, dynamic>> agents) {
    return DashboardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Team Rep Progress', style: t.sectionTitle),
          SizedBox(height: t.spaceXs),
          Text('Current Cycle Coverage', style: t.caption),
          SizedBox(height: t.spaceLg),
          if (agents.isEmpty)
            Text('No supervised agents configured.', style: t.caption)
          else
            ...agents.map((a) {
              final name = (a['agentName'] ?? 'Agent').toString();
              final visited = (a['visitedCount'] as num?)?.toInt() ?? 0;
              final assigned = (a['assignedCount'] as num?)?.toInt() ?? 0;
              final pct = (a['completionRate'] as num?)?.toDouble() ?? 0.0;
              final ach = (a['avgAchievement'] as num?)?.toDouble() ?? 0.0;
              final barColor = pct >= 80 ? t.success : (pct >= 40 ? t.accentPrimary : t.warning);

              return Padding(
                padding: EdgeInsets.only(bottom: t.spaceLg),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        CircleAvatar(
                          radius: 14,
                          backgroundColor: t.accentPrimary.withValues(alpha: 0.16),
                          child: Text(
                            name.isNotEmpty ? name[0].toUpperCase() : 'A',
                            style: t.caption.copyWith(color: t.accentPrimary, fontWeight: FontWeight.w700),
                          ),
                        ),
                        SizedBox(width: t.spaceSm),
                        Expanded(child: Text(name, style: t.cardTitle, overflow: TextOverflow.ellipsis)),
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: Text('$visited / $assigned (${pct.toStringAsFixed(0)}%)', style: t.metricNum.copyWith(fontSize: 12.5)),
                        ),
                      ],
                    ),
                    SizedBox(height: t.spaceSm),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(t.radiusPill),
                      child: LinearProgressIndicator(
                        value: (pct / 100).clamp(0.0, 1.0),
                        minHeight: 8,
                        backgroundColor: t.borderSubtle,
                        color: barColor,
                      ),
                    ),
                    SizedBox(height: t.spaceXs),
                    Directionality(
                      textDirection: TextDirection.ltr,
                      child: Text('Avg Ach: ${ach.toStringAsFixed(1)}%', style: t.caption),
                    ),
                  ],
                ),
              );
            }),
          if (widget.onOpenAssign != null) ...[
            SizedBox(height: t.spaceSm),
            Wrap(
              spacing: t.spaceSm,
              runSpacing: t.spaceSm,
              children: [
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: t.accentPrimary,
                    side: BorderSide(color: t.accentPrimary),
                    minimumSize: const Size(0, 44),
                  ),
                  icon: const Icon(Icons.swap_horiz_rounded),
                  label: const Text('Rebalance Territories'),
                  onPressed: widget.onOpenAssign,
                ),
                FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: t.accentPrimary,
                    foregroundColor: Colors.white,
                    minimumSize: const Size(0, 44),
                  ),
                  icon: const Icon(Icons.bolt_rounded),
                  label: const Text('Bulk Assign Unassigned'),
                  onPressed: () => _showBulkAssignUnassignedDialog(agents),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  // ===========================================================================
  // ROLE 3: FIELD SALES REP ("MY DAY")
  // ===========================================================================

  Future<void> _openEodHandoverDialog(AppTokens t) async {
    final cashCtrl = TextEditingController(text: '0');
    final chequesCtrl = TextEditingController(text: '0');
    final depositCtrl = TextEditingController(text: '0');
    final notesCtrl = TextEditingController();
    bool saving = false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          backgroundColor: t.surfaceElevated,
          title: Text(AppStrings.tr(context, 'field_eod_settlement'), style: t.sectionTitle),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: cashCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Physical Cash (EGP)')),
              const SizedBox(height: 8),
              TextField(controller: chequesCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Cheques / PDC (EGP)')),
              const SizedBox(height: 8),
              TextField(controller: depositCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Bank Deposit Slips (EGP)')),
              const SizedBox(height: 8),
              TextField(controller: notesCtrl, decoration: const InputDecoration(labelText: 'Notes')),
            ],
          ),
          actions: [
            TextButton(onPressed: saving ? null : () => Navigator.of(ctx).pop(), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: saving ? null : () async {
                setDlg(() => saving = true);
                try {
                  final res = await ApiService.submitEodSettlement(
                    physicalStock: const [],
                    cashHandedOver: double.tryParse(cashCtrl.text.trim()) ?? 0,
                    chequesHandedOver: double.tryParse(chequesCtrl.text.trim()) ?? 0,
                    bankDepositSlipsAmount: double.tryParse(depositCtrl.text.trim()) ?? 0,
                    notes: notesCtrl.text.trim().isEmpty ? null : notesCtrl.text.trim(),
                  );
                  if (ctx.mounted) Navigator.of(ctx).pop();
                  if (mounted) {
                    final v = res['settlement']?['cashVariance'] ?? 0;
                    AppToast.show(context, message: 'EOD submitted (cash variance: $v EGP)', type: AppToastType.success);
                  }
                } catch (e) {
                  setDlg(() => saving = false);
                  if (mounted) AppToast.show(context, message: e.toString().replaceFirst('Exception: ', ''), type: AppToastType.error);
                }
              },
              child: Text(saving ? 'Submitting...' : 'Submit EOD'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _unloadVanToDepot() async {
    try {
      final res = await ApiService.unloadVanToDepot(notes: 'Field EOD Return-to-Depot Unload');
      if (mounted) {
        final good = res['unload']?['totalGoodReturnedPieces'] ?? 0;
        final bad = res['unload']?['totalBadReturnedPieces'] ?? 0;
        AppToast.show(context, message: 'Unloaded to depot: $good good pcs, $bad bad pcs', type: AppToastType.success);
      }
    } catch (e) {
      if (mounted) AppToast.show(context, message: e.toString().replaceFirst('Exception: ', ''), type: AppToastType.error);
    }
  }

  Future<void> _openNewOutletDialog(AppTokens t) async {
    final nameCtrl = TextEditingController();
    final ownerCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final taxCtrl = TextEditingController();
    String channel = 'traditional_trade';
    bool reqChiller = true;
    bool saving = false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          backgroundColor: t.surfaceElevated,
          title: Text(AppStrings.tr(context, 'field_new_outlet'), style: t.sectionTitle),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Outlet Name')),
              const SizedBox(height: 8),
              TextField(controller: ownerCtrl, decoration: const InputDecoration(labelText: 'Owner Name')),
              const SizedBox(height: 8),
              TextField(controller: phoneCtrl, decoration: const InputDecoration(labelText: 'Phone')),
              const SizedBox(height: 8),
              TextField(controller: taxCtrl, decoration: const InputDecoration(labelText: 'Tax ID (optional)')),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                value: channel,
                decoration: const InputDecoration(labelText: 'Trade Channel'),
                items: const [
                  DropdownMenuItem(value: 'traditional_trade', child: Text('Traditional Trade')),
                  DropdownMenuItem(value: 'modern_trade', child: Text('Modern Trade')),
                  DropdownMenuItem(value: 'horeca', child: Text('HoReCa')),
                  DropdownMenuItem(value: 'wholesale', child: Text('Wholesale')),
                ],
                onChanged: (v) => setDlg(() => channel = v ?? 'traditional_trade'),
              ),
              CheckboxListTile(
                value: reqChiller,
                onChanged: (v) => setDlg(() => reqChiller = v ?? true),
                title: const Text('Request New Chiller'),
                contentPadding: EdgeInsets.zero,
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: saving ? null : () => Navigator.of(ctx).pop(), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: saving ? null : () async {
                if (nameCtrl.text.trim().isEmpty) return;
                setDlg(() => saving = true);
                try {
                  await ApiService.submitNewOutlet(
                    outletName: nameCtrl.text.trim(),
                    ownerName: ownerCtrl.text.trim(),
                    phone: phoneCtrl.text.trim(),
                    channel: channel,
                    taxId: taxCtrl.text.trim().isEmpty ? null : taxCtrl.text.trim(),
                    requestChiller: reqChiller,
                  );
                  if (ctx.mounted) Navigator.of(ctx).pop();
                  if (mounted) AppToast.show(context, message: 'New outlet submitted for supervisor approval', type: AppToastType.success);
                } catch (e) {
                  setDlg(() => saving = false);
                  if (mounted) AppToast.show(context, message: e.toString().replaceFirst('Exception: ', ''), type: AppToastType.error);
                }
              },
              child: Text(saving ? 'Submitting...' : 'Submit Outlet'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildAgentWorkspace(AppTokens t, bool isMobile) {
    final kpis = Map<String, dynamic>.from(_stats?['kpis'] ?? {});
    final int assigned = (kpis['totalAssets'] as num?)?.toInt() ?? 0;
    final int visited = (kpis['visitedCount'] as num?)?.toInt() ?? 0;
    final int pending = (kpis['pendingCount'] as num?)?.toInt() ?? 0;
    final double rate = (kpis['completionRate'] as num?)?.toDouble() ?? 0.0;

    final prioritized = _prioritizeAgentStops(_chillers);
    final nextStop = prioritized.isNotEmpty ? prioritized.first : null;
    final filtered = prioritized.where((c) {
      final status = (c['visitStatus'] ?? 'not_visited').toString().toLowerCase();
      final cond = (c['condition'] ?? '').toString().toLowerCase();
      if (_agentFilter == 'Re-opened') return status == 'reopened';
      if (_agentFilter == 'Maintenance') return cond.contains('maint') || cond.contains('scrap');
      if (_agentFilter == 'Unvisited') return status == 'not_visited';
      return true;
    }).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildDailyShiftBanner(t, isMobile),
        SizedBox(height: t.spaceMd),
        Wrap(
          spacing: t.spaceSm,
          runSpacing: t.spaceSm,
          children: [
            OutlinedButton.icon(
              onPressed: () => _openEodHandoverDialog(t),
              icon: Icon(Icons.fact_check_outlined, size: 16, color: t.accentPrimary),
              label: Text(AppStrings.tr(context, 'field_eod_settlement')),
            ),
            OutlinedButton.icon(
              onPressed: () => _unloadVanToDepot(),
              icon: Icon(Icons.local_shipping_outlined, size: 16, color: t.warning),
              label: const Text('Unload to Depot'),
            ),
            OutlinedButton.icon(
              onPressed: () => _openNewOutletDialog(t),
              icon: Icon(Icons.add_business_outlined, size: 16, color: t.success),
              label: Text(AppStrings.tr(context, 'field_new_outlet')),
            ),
          ],
        ),
        SizedBox(height: t.spaceLg),
        DashboardCard(
          topAccentColor: t.accentPrimary,
          child: Wrap(
            spacing: t.spaceXl,
            runSpacing: t.spaceLg,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('TODAY\'S PROGRESS', style: t.eyebrow),
                  SizedBox(height: t.spaceMd),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _statPill('Assigned', '$assigned', t.accentPrimary, t),
                      SizedBox(width: t.spaceMd),
                      _statPill('Visited', '$visited', t.success, t),
                      SizedBox(width: t.spaceMd),
                      _statPill('Pending', '$pending', t.warning, t),
                    ],
                  ),
                ],
              ),
              SizedBox(
                width: 96,
                height: 96,
                child: CustomPaint(
                  painter: ProgressRingPainter(
                    progress: rate / 100.0,
                    trackColor: t.borderSubtle,
                    activeColor: t.success,
                  ),
                  child: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: Text('${rate.toStringAsFixed(0)}%', style: t.sectionTitle),
                        ),
                        Text('Done', style: t.caption),
                      ],
                    ),
                  ),
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (nextStop != null)
                    Container(
                      width: isMobile ? double.infinity : 280,
                      padding: EdgeInsets.all(t.spaceMd),
                      margin: EdgeInsets.only(bottom: t.spaceMd),
                      decoration: BoxDecoration(
                        color: t.canvasBg,
                        borderRadius: BorderRadius.circular(t.radiusMd),
                        border: Border.all(color: t.borderSubtle, width: t.borderWidth),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('NEXT PRIORITY STOP', style: t.eyebrow),
                          SizedBox(height: t.spaceXs),
                          Text(
                            (nextStop['customerName'] ?? 'Customer').toString(),
                            style: t.cardTitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          Directionality(
                            textDirection: TextDirection.ltr,
                            child: Text(
                              '${nextStop['chillerCode'] ?? ''} • ${nextStop['condition'] ?? 'Operational'}',
                              style: t.caption,
                            ),
                          ),
                        ],
                      ),
                    ),
                  Wrap(
                    spacing: t.spaceSm,
                    runSpacing: t.spaceSm,
                    children: [
                      FilledButton.icon(
                        style: FilledButton.styleFrom(
                          backgroundColor: t.accentPrimary,
                          minimumSize: const Size(0, 48),
                        ),
                        icon: const Icon(Icons.route_rounded),
                        label: const Text('Start Route'),
                        onPressed: () => widget.onOpenMap?.call(routeMode: true),
                      ),
                      if (nextStop != null)
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: t.success,
                            foregroundColor: Colors.white,
                            minimumSize: const Size(0, 48),
                          ),
                          icon: const Icon(Icons.edit_note_rounded),
                          label: const Text('Log Visit'),
                          onPressed: () => _openFormFiller(nextStop),
                        ),
                    ],
                  ),
                ],
              ),
            ],
          ),
        ),
        SizedBox(height: t.spaceXl),
        DashboardCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: t.spaceSm,
                runSpacing: t.spaceSm,
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text('${AppStrings.tr(context, 'field_priority_stops')} (${filtered.length})', style: t.sectionTitle),
                  Wrap(
                    spacing: t.spaceXs,
                    children: ['All', 'Re-opened', 'Maintenance', 'Unvisited'].map((f) {
                      final selected = _agentFilter == f;
                      return ChoiceChip(
                        label: Text(f),
                        selected: selected,
                        onSelected: (_) => setState(() => _agentFilter = f),
                      );
                    }).toList(),
                  ),
                ],
              ),
              SizedBox(height: t.spaceMd),
              if (filtered.isEmpty)
                Padding(
                  padding: EdgeInsets.symmetric(vertical: t.spaceLg),
                  child: Text('No stops match this filter.', style: t.caption),
                )
              else
                ...filtered.map((c) {
                  final status = (c['visitStatus'] ?? 'not_visited').toString().toLowerCase();
                  final cond = (c['condition'] ?? 'Operational').toString();
                  final isReopened = status == 'reopened';
                  final isMaint = cond.toLowerCase().contains('maint') || cond.toLowerCase().contains('scrap');
                  final accent = isReopened ? t.warning : (isMaint ? t.danger : t.accentPrimary);

                  return Container(
                    margin: EdgeInsets.only(bottom: t.spaceSm),
                    decoration: BoxDecoration(
                      color: t.canvasBg,
                      borderRadius: BorderRadius.circular(t.radiusMd),
                      border: BorderDirectional(
                        start: BorderSide(color: accent, width: 4),
                        top: BorderSide(color: t.borderSubtle),
                        end: BorderSide(color: t.borderSubtle),
                        bottom: BorderSide(color: t.borderSubtle),
                      ),
                    ),
                    child: ListTile(
                      onTap: () => showCustomer360Drawer(context, chiller: c, onAuditSubmitted: _loadDashboard),
                      title: Text((c['customerName'] ?? 'Customer').toString(), style: t.cardTitle),
                      subtitle: Directionality(
                        textDirection: TextDirection.ltr,
                        child: Text(
                          '${c['chillerCode'] ?? ''} • ${isReopened ? 'Re-opened: ${c['adminFeedback'] ?? 'Check feedback'}' : cond}',
                          style: t.caption.copyWith(color: isReopened ? t.warning : t.textSecondary),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
                            tooltip: 'Log Visit',
                            icon: Icon(Icons.edit_note_rounded, color: t.success),
                            onPressed: () => _openFormFiller(c),
                          ),
                          if (c['latitude'] != null && c['longitude'] != null)
                            IconButton(
                              constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
                              tooltip: 'Navigate',
                              icon: Icon(Icons.navigation_rounded, color: t.accentPrimary),
                              onPressed: () => openExternalUrl(
                                'https://www.google.com/maps/dir/?api=1&destination=${c['latitude']},${c['longitude']}',
                              ),
                            ),
                        ],
                      ),
                    ),
                  );
                }),
            ],
          ),
        ),
        SizedBox(height: t.spaceXl),
        _buildProductivity360Card(t, isMobile),
        SizedBox(height: t.spaceXl),
        _buildCoachingAndCommissionCard(t, isMobile),
      ],
    );
  }

  List<Map<String, dynamic>> _prioritizeAgentStops(List<Map<String, dynamic>> items) {
    final copy = [...items];
    int score(Map<String, dynamic> c) {
      final status = (c['visitStatus'] ?? 'not_visited').toString().toLowerCase();
      final cond = (c['condition'] ?? '').toString().toLowerCase();
      if (status == 'reopened') return 0;
      if (cond.contains('scrap') || cond.contains('maint')) return 1;
      if (status == 'not_visited') return 2;
      return 3;
    }

    copy.sort((a, b) => score(a).compareTo(score(b)));
    return copy;
  }

  void _openFormFiller(Map<String, dynamic> chiller) {
    showDialog(
      context: context,
      builder: (_) => FormFillerDialog(
        chiller: chiller,
        onSubmitted: () => _loadDashboard(),
      ),
    );
  }

  Widget _statPill(String label, String value, Color color, AppTokens t) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Directionality(
          textDirection: TextDirection.ltr,
          child: Text(value, style: t.displayTitle.copyWith(color: color)),
        ),
        Text(label, style: t.caption),
      ],
    );
  }

  // ===========================================================================
  // ROLE 4: TECHNICIAN MAINTENANCE QUEUE
  // ===========================================================================

  Widget _buildTechnicianWorkspace(AppTokens t, bool isMobile) {
    final kpis = Map<String, dynamic>.from(_stats?['kpis'] ?? {});
    final int scrapCount = (kpis['scrapCount'] as num?)?.toInt() ?? 0;
    final int reqMaint = (kpis['requiresMaintenance'] as num?)?.toInt() ?? 0;
    final int activeOp = (kpis['activeOperational'] as num?)?.toInt() ?? 0;
    final int totalAssets = (kpis['totalAssets'] as num?)?.toInt() ?? 0;
    final double opPct = totalAssets > 0 ? (activeOp / totalAssets * 100) : 100.0;

    final queue = List<Map<String, dynamic>>.from(
      (_stats?['maintenanceQueue'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)),
    );

    final filtered = queue.where((item) {
      final cond = (item['condition'] ?? '').toString();
      if (_techFilter == 'Scrap') return cond == 'Scrap';
      if (_techFilter == 'Requires Maintenance') return cond == 'Requires Maintenance';
      return true;
    }).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildDailyShiftBanner(t, isMobile),
        SizedBox(height: t.spaceLg),
        GridView.count(
          crossAxisCount: isMobile ? 2 : 3,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          crossAxisSpacing: t.spaceLg,
          mainAxisSpacing: t.spaceLg,
          childAspectRatio: isMobile ? 1.3 : 1.85,
          children: [
            HeroKpiCard(
              label: 'Critical / Scrap',
              value: '$scrapCount',
              plainDescription: 'Chillers marked Scrap requiring immediate replacement or write-off',
              formulaText: 'Count(Chillers where condition = Scrap)',
              thresholdsSummary: '0 Healthy • >= 1 Urgent Action',
              dataSourceText: 'Source: Field Maintenance Queue • Live',
              icon: Icons.dangerous_outlined,
              accent: t.danger,
            ),
            HeroKpiCard(
              label: 'Requires Maintenance',
              value: '$reqMaint',
              plainDescription: 'Chillers flagged for technical repair or servicing',
              formulaText: 'Count(Chillers where condition = Requires Maintenance)',
              thresholdsSummary: '0 Clear • >= 1 Dispatch Technician',
              dataSourceText: 'Source: Field Maintenance Queue • Live',
              icon: Icons.build_circle_outlined,
              accent: t.warning,
            ),
            HeroKpiCard(
              label: 'Fleet Operational',
              value: '${opPct.toStringAsFixed(1)}%',
              plainDescription: 'Share of fleet chillers operating normally without open faults',
              formulaText: '(Operational Chillers / Total Chillers) × 100',
              thresholdsSummary: '>= 95% Healthy • 85–94% Watch • < 85% Critical',
              dataSourceText: 'Source: Master Fleet Store • Live',
              subtitle: '$activeOp of $totalAssets OK',
              icon: Icons.check_circle_outline,
              accent: t.success,
            ),
          ],
        ),
        SizedBox(height: t.spaceXl),
        _buildSlaTicketsCard(t),
        SizedBox(height: t.spaceXl),
        _buildProcurementLifecycleCard(t, isMobile),
        SizedBox(height: t.spaceXl),
        _buildInventoryPartsCard(t, isMobile),
        SizedBox(height: t.spaceXl),
        DashboardCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: t.spaceSm,
                runSpacing: t.spaceSm,
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text('Maintenance & Scrap Work Queue', style: t.sectionTitle),
                  Wrap(
                    spacing: t.spaceXs,
                    children: ['All', 'Scrap', 'Requires Maintenance'].map((f) {
                      return ChoiceChip(
                        label: Text(f == 'All' ? 'All Open (${queue.length})' : f),
                        selected: _techFilter == f,
                        onSelected: (_) => setState(() => _techFilter = f),
                      );
                    }).toList(),
                  ),
                ],
              ),
              SizedBox(height: t.spaceLg),
              if (filtered.isEmpty)
                Container(
                  padding: EdgeInsets.all(t.spaceLg),
                  decoration: BoxDecoration(
                    color: t.success.withValues(alpha: 0.10),
                    borderRadius: BorderRadius.circular(t.radiusMd),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.check_circle_outline, color: t.success),
                      SizedBox(width: t.spaceMd),
                      Expanded(
                        child: Text('All caught up! No chillers require maintenance in this filter.', style: t.bodyDefault),
                      ),
                    ],
                  ),
                )
              else
                ...filtered.map((item) {
                  final cond = (item['condition'] ?? 'Requires Maintenance').toString();
                  final isScrap = cond == 'Scrap';
                  final urgencyColor = isScrap ? t.danger : t.warning;
                  final lat = item['latitude'];
                  final lng = item['longitude'];

                  return Container(
                    margin: EdgeInsets.only(bottom: t.spaceMd),
                    padding: EdgeInsets.all(t.spaceMd),
                    decoration: BoxDecoration(
                      color: t.canvasBg,
                      borderRadius: BorderRadius.circular(t.radiusMd),
                      border: BorderDirectional(
                        start: BorderSide(color: urgencyColor, width: 4),
                        top: BorderSide(color: t.borderSubtle),
                        end: BorderSide(color: t.borderSubtle),
                        bottom: BorderSide(color: t.borderSubtle),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                (item['customerName'] ?? 'Customer').toString(),
                                style: t.cardTitle,
                              ),
                            ),
                            if (_distanceToChiller(item) != null) ...[
                              GeofenceCheckInPill(distanceMeters: _distanceToChiller(item)),
                              const SizedBox(width: 6),
                            ],
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: urgencyColor.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(t.radiusPill),
                              ),
                              child: Text(
                                cond,
                                style: t.caption.copyWith(color: urgencyColor, fontWeight: FontWeight.w700),
                              ),
                            ),
                          ],
                        ),
                        SizedBox(height: t.spaceXs),
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: Text(
                            '${item['chillerCode'] ?? ''} • ${item['branch'] ?? 'Unassigned'}',
                            style: t.caption,
                          ),
                        ),
                        if ((item['customerAddress'] ?? '').toString().isNotEmpty) ...[
                          SizedBox(height: t.spaceXs),
                          Text(item['customerAddress'].toString(), style: t.caption, maxLines: 1, overflow: TextOverflow.ellipsis),
                        ],
                        SizedBox(height: t.spaceMd),
                        Wrap(
                          spacing: t.spaceSm,
                          runSpacing: t.spaceSm,
                          children: [
                            FilledButton.icon(
                              style: FilledButton.styleFrom(
                                backgroundColor: t.success,
                                foregroundColor: Colors.white,
                                minimumSize: const Size(0, 44),
                              ),
                              icon: const Icon(Icons.build_rounded, size: 18),
                              label: const Text('Mark Operational / Log Repair'),
                              onPressed: () => _showRepairLogDialog(item),
                            ),
                            if (lat != null && lng != null)
                              OutlinedButton.icon(
                                style: OutlinedButton.styleFrom(
                                  foregroundColor: t.accentPrimary,
                                  side: BorderSide(color: t.accentPrimary),
                                  minimumSize: const Size(0, 44),
                                ),
                                icon: const Icon(Icons.directions_rounded, size: 18),
                                label: const Text('Navigate'),
                                onPressed: () => openExternalUrl(
                                  'https://www.google.com/maps/dir/?api=1&destination=$lat,$lng',
                                ),
                              ),
                            IconButton(
                              constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
                              tooltip: 'Customer 360°',
                              icon: Icon(Icons.info_outline_rounded, color: t.textSecondary),
                              onPressed: () => showCustomer360Drawer(context, chiller: item, onAuditSubmitted: _loadDashboard),
                            ),
                          ],
                        ),
                      ],
                    ),
                  );
                }),
            ],
          ),
        ),
      ],
    );
  }

  Future<void> _showRepairLogDialog(Map<String, dynamic> item) async {
    final t = AppTokens.of(context);
    String selectedCondition = 'Operational';
    final notesCtrl = TextEditingController();
    bool isSaving = false;

    await showDialog(
      context: context,
      barrierDismissible: !isSaving,
      builder: (ctx) => StatefulBuilder(
        builder: (dCtx, setDialogState) => AlertDialog(
          backgroundColor: t.surfaceElevated,
          title: Text('Log Repair / Update Condition', style: t.sectionTitle),
          content: SizedBox(
            width: 380,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: Text('${item['chillerCode'] ?? ''} — ${item['customerName'] ?? ''}', style: t.caption),
                ),
                SizedBox(height: t.spaceMd),
                DropdownButtonFormField<String>(
                  initialValue: selectedCondition,
                  decoration: const InputDecoration(
                    labelText: 'New Condition',
                    border: OutlineInputBorder(),
                  ),
                  items: const [
                    DropdownMenuItem(value: 'Operational', child: Text('Operational')),
                    DropdownMenuItem(value: 'Requires Maintenance', child: Text('Requires Maintenance')),
                    DropdownMenuItem(value: 'Scrap', child: Text('Scrap')),
                  ],
                  onChanged: (v) {
                    if (v != null) setDialogState(() => selectedCondition = v);
                  },
                ),
                SizedBox(height: t.spaceMd),
                TextField(
                  controller: notesCtrl,
                  maxLines: 3,
                  style: t.bodyDefault,
                  decoration: const InputDecoration(
                    labelText: 'Repair Notes (Optional)',
                    hintText: 'Compressor serviced, thermostat calibrated...',
                    border: OutlineInputBorder(),
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: isSaving ? null : () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: t.success, foregroundColor: Colors.white),
              onPressed: isSaving
                  ? null
                  : () async {
                      setDialogState(() => isSaving = true);
                      try {
                        final idOrCode = item['id'] ?? item['chillerCode'];
                        await ApiService.updateChillerCondition(
                          idOrCode,
                          selectedCondition,
                          notes: notesCtrl.text.trim(),
                        );
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (!mounted) return;
                        AppToast.show(
                          context,
                          type: AppToastType.success,
                          message: 'Condition updated to $selectedCondition',
                        );
                        _loadDashboard();
                      } catch (e) {
                        setDialogState(() => isSaving = false);
                        if (!mounted) return;
                        AppToast.show(
                          context,
                          type: AppToastType.error,
                          message: e.toString().replaceFirst('Exception: ', ''),
                        );
                      }
                    },
              child: isSaving
                  ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Text('Save Update'),
            ),
          ],
        ),
      ),
    );
    notesCtrl.dispose();
  }

  Future<void> _updateTicketStatus(Map<String, dynamic> ticket, String nextStatus) async {
    try {
      await ApiService.updateTicket(ticket['id'], status: nextStatus);
      if (!mounted) return;
      AppToast.show(
        context,
        type: AppToastType.success,
        message: 'Ticket #${ticket['id']} marked $nextStatus',
      );
      _loadDashboard();
    } catch (e) {
      if (!mounted) return;
      AppToast.show(
        context,
        type: AppToastType.error,
        message: e.toString().replaceFirst('Exception: ', ''),
      );
    }
  }

  Widget _buildSlaTicketsCard(AppTokens t) {
    final activeTickets = _tickets.where((tk) => tk['status'] != 'resolved').toList();
    final resolvedCount = _tickets.where((tk) => tk['status'] == 'resolved').length;

    return DashboardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: t.spaceSm,
            runSpacing: t.spaceSm,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('SLA Service Tickets', style: t.sectionTitle),
                  SizedBox(height: t.spaceXs),
                  Text(
                    '${activeTickets.length} active • $resolvedCount resolved',
                    style: t.caption,
                  ),
                ],
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: (activeTickets.isNotEmpty ? t.warning : t.success).withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(t.radiusPill),
                ),
                child: Text(
                  activeTickets.isNotEmpty ? '${activeTickets.length} Open SLA' : 'All Resolved',
                  style: t.caption.copyWith(
                    color: activeTickets.isNotEmpty ? t.warning : t.success,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: t.spaceLg),
          if (_tickets.isEmpty)
            Text('No SLA tickets logged yet.', style: t.caption)
          else
            ..._tickets.take(6).map((tk) {
              final status = (tk['status'] ?? 'open').toString();
              final priority = (tk['priority'] ?? 'high').toString();
              final isCritical = priority == 'critical';
              final priorityColor = isCritical ? t.danger : t.warning;
              final statusColor = status == 'resolved'
                  ? t.success
                  : (status == 'in_progress' ? t.accentPrimary : t.caution);
              final slaHours = (tk['sla_hours'] as num?)?.toInt() ?? (isCritical ? 24 : 72);

              return Container(
                margin: EdgeInsets.only(bottom: t.spaceMd),
                padding: EdgeInsets.all(t.spaceMd),
                decoration: BoxDecoration(
                  color: t.canvasBg,
                  borderRadius: BorderRadius.circular(t.radiusMd),
                  border: Border.all(color: t.borderSubtle),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: t.spaceSm,
                      runSpacing: t.spaceXs,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          '${tk['chiller_code'] ?? 'Chiller'} • ${(tk['customer_name'] ?? '').toString().isNotEmpty ? tk['customer_name'] : (tk['branch'] ?? '')}',
                          style: t.cardTitle,
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: priorityColor.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(t.radiusPill),
                          ),
                          child: Text(
                            '${priority.toUpperCase()} (${slaHours}h)',
                            style: t.caption.copyWith(color: priorityColor, fontWeight: FontWeight.w700),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: statusColor.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(t.radiusPill),
                          ),
                          child: Text(
                            status.replaceAll('_', ' ').toUpperCase(),
                            style: t.caption.copyWith(color: statusColor, fontWeight: FontWeight.w700),
                          ),
                        ),
                      ],
                    ),
                    if ((tk['reason'] ?? '').toString().isNotEmpty) ...[
                      SizedBox(height: t.spaceXs),
                      Text(tk['reason'].toString(), style: t.caption, maxLines: 2, overflow: TextOverflow.ellipsis),
                    ],
                    if (status != 'resolved') ...[
                      SizedBox(height: t.spaceSm),
                      Wrap(
                        spacing: t.spaceSm,
                        children: [
                          if (status == 'open')
                            OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                foregroundColor: t.accentPrimary,
                                side: BorderSide(color: t.accentPrimary),
                                minimumSize: const Size(0, 36),
                              ),
                              icon: const Icon(Icons.play_arrow_rounded, size: 16),
                              label: const Text('Start'),
                              onPressed: () => _updateTicketStatus(tk, 'in_progress'),
                            ),
                          FilledButton.icon(
                            style: FilledButton.styleFrom(
                              backgroundColor: t.success,
                              foregroundColor: Colors.white,
                              minimumSize: const Size(0, 36),
                            ),
                            icon: const Icon(Icons.check_rounded, size: 16),
                            label: const Text('Resolve'),
                            onPressed: () => _updateTicketStatus(tk, 'resolved'),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }

  Widget _buildGamificationCard(AppTokens t) {
    final perfectCount = (_gamification?['perfectChillersCount'] as num?)?.toInt() ?? 0;
    final totalEvaluated = (_gamification?['totalEvaluated'] as num?)?.toInt() ?? 0;
    final perfectRate = (_gamification?['perfectRate'] as num?)?.toDouble() ?? 0.0;
    final leaderboard = List<Map<String, dynamic>>.from(
      (_gamification?['leaderboard'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
    );

    return DashboardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: t.spaceSm,
            runSpacing: t.spaceSm,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Perfect Chiller & Rep Leaderboard', style: t.sectionTitle),
                  SizedBox(height: t.spaceXs),
                  Text('Operational + Performing + Audited', style: t.caption),
                ],
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                decoration: BoxDecoration(
                  color: t.achievement.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(t.radiusPill),
                ),
                child: Directionality(
                  textDirection: TextDirection.ltr,
                  child: Text(
                    '$perfectCount / $totalEvaluated Perfect (${perfectRate.toStringAsFixed(1)}%)',
                    style: t.caption.copyWith(color: t.achievement, fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: t.spaceLg),
          if (leaderboard.isEmpty)
            Text('No leaderboard data available for this scope.', style: t.caption)
          else
            ...leaderboard.take(5).toList().asMap().entries.map((entry) {
              final rank = entry.key + 1;
              final rep = entry.value;
              final name = (rep['name'] ?? 'Rep').toString();
              final area = (rep['area'] ?? '').toString();
              final points = (rep['points'] as num?)?.toInt() ?? 0;
              final streak = (rep['streakDays'] as num?)?.toInt() ?? 0;
              final perfect = (rep['perfectCount'] as num?)?.toInt() ?? 0;
              final visited = (rep['visitedCount'] as num?)?.toInt() ?? 0;
              final assigned = (rep['assignedCount'] as num?)?.toInt() ?? 0;

              return Container(
                margin: EdgeInsets.only(bottom: t.spaceSm),
                padding: EdgeInsets.all(t.spaceMd),
                decoration: BoxDecoration(
                  color: t.canvasBg,
                  borderRadius: BorderRadius.circular(t.radiusMd),
                  border: Border.all(color: rank == 1 ? t.achievement.withValues(alpha: 0.45) : t.borderSubtle),
                ),
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 15,
                      backgroundColor: (rank == 1 ? t.achievement : t.accentPrimary).withValues(alpha: 0.18),
                      child: Text(
                        '#$rank',
                        style: t.caption.copyWith(
                          color: rank == 1 ? t.achievement : t.accentPrimary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    SizedBox(width: t.spaceMd),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(name, style: t.cardTitle, overflow: TextOverflow.ellipsis),
                          Text(
                            '${area.isNotEmpty ? '$area • ' : ''}$perfect Perfect • $visited/$assigned Visited',
                            style: t.caption,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ],
                      ),
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: Text('$points pts', style: t.metricNum.copyWith(color: t.achievement, fontSize: 13.5)),
                        ),
                        if (streak > 0)
                          Directionality(
                            textDirection: TextDirection.ltr,
                            child: Text('${streak}d streak', style: t.caption.copyWith(color: t.success)),
                          ),
                      ],
                    ),
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }

  Future<void> _showBulkAssignUnassignedDialog(List<Map<String, dynamic>> agents) async {
    final t = AppTokens.of(context);
    final unassigned = _chillers.where((c) => (c['assignedAgentName'] ?? '').toString().trim().isEmpty).toList();
    if (unassigned.isEmpty) {
      AppToast.show(context, type: AppToastType.info, message: 'No unassigned chillers found in your scope.');
      return;
    }

    int? selectedAgentId = agents.isNotEmpty ? (agents.first['agentId'] as num?)?.toInt() : null;
    if (selectedAgentId == null) {
      try {
        final fetched = await ApiService.fetchAgents();
        if (fetched.isNotEmpty) {
          selectedAgentId = (fetched.first['id'] as num?)?.toInt();
        }
      } catch (_) {}
    }

    if (selectedAgentId == null || !mounted) {
      if (mounted) {
        AppToast.show(context, type: AppToastType.warning, message: 'No supervised sales agents available.');
      }
      return;
    }

    int batchCount = unassigned.length > 10 ? 10 : unassigned.length;
    bool isSubmitting = false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Bulk Assign Unassigned Chillers'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '${unassigned.length} unassigned chiller(s) available in scope. Assign up to $batchCount chiller(s) atomically:',
                style: t.bodyDefault,
              ),
              SizedBox(height: t.spaceMd),
              if (agents.isNotEmpty)
                DropdownButtonFormField<int>(
                  value: selectedAgentId,
                  decoration: const InputDecoration(labelText: 'Target Sales Rep', border: OutlineInputBorder()),
                  items: agents
                      .where((a) => a['agentId'] != null)
                      .map((a) => DropdownMenuItem<int>(
                            value: (a['agentId'] as num).toInt(),
                            child: Text((a['agentName'] ?? 'Agent').toString()),
                          ))
                      .toList(),
                  onChanged: isSubmitting ? null : (val) => setDialogState(() => selectedAgentId = val),
                ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: isSubmitting ? null : () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: t.accentPrimary, foregroundColor: Colors.white),
              onPressed: isSubmitting || selectedAgentId == null
                  ? null
                  : () async {
                      setDialogState(() => isSubmitting = true);
                      try {
                        final items = unassigned.take(batchCount).map((c) => {
                              'chillerCode': (c['chillerCode'] ?? '').toString(),
                              'customerName': (c['customerName'] ?? '').toString(),
                            }).toList();
                        final res = await ApiService.bulkAssign(agentId: selectedAgentId!, items: items);
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (!mounted) return;
                        AppToast.show(
                          context,
                          type: AppToastType.success,
                          message: (res['message'] ?? 'Bulk assigned successfully').toString(),
                        );
                        _loadDashboard();
                      } catch (e) {
                        setDialogState(() => isSubmitting = false);
                        if (!mounted) return;
                        AppToast.show(
                          context,
                          type: AppToastType.error,
                          message: e.toString().replaceFirst('Exception: ', ''),
                        );
                      }
                    },
              child: isSubmitting
                  ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : Text('Assign $batchCount'),
            ),
          ],
        ),
      ),
    );
  }

  // ===========================================================================
  // SPRINT 12: NEXT-LEVEL BI, CROSS-FILTERING, VARIANCE, 90D FORECAST & EBM
  // ===========================================================================

  bool get _hasActiveCrossFilters =>
      (_selectedBranch != null && _selectedBranch!.isNotEmpty) ||
      (_selectedDistrict != null && _selectedDistrict!.isNotEmpty) ||
      (_selectedCondition != null && _selectedCondition!.isNotEmpty) ||
      (_selectedEfficiency != null && _selectedEfficiency!.isNotEmpty);

  Future<void> _loadBiAnalytics() async {
    if (!mounted) return;
    setState(() => _isBiLoading = true);
    try {
      final bi = await ApiService.fetchBiAnalytics(
        branch: _selectedBranch,
        district: _selectedDistrict,
        condition: _selectedCondition,
        efficiency: _selectedEfficiency,
        period: _biPeriod,
      );
      if (!mounted) return;
      setState(() {
        _biData = bi;
        _selectedForecastIdx = null;
        _isBiLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _isBiLoading = false);
      AppToast.show(
        context,
        type: AppToastType.error,
        message: e.toString().replaceFirst('Exception: ', ''),
      );
    }
  }

  void _clearAllCrossFilters() {
    setState(() {
      _selectedBranch = null;
      _selectedDistrict = null;
      _selectedCondition = null;
      _selectedEfficiency = null;
      _selectedForecastIdx = null;
    });
    _loadDashboard();
  }

  Widget _buildSubModeSwitcher(AppTokens t) {
    return Align(
      alignment: AlignmentDirectional.centerStart,
      child: Container(
        padding: EdgeInsets.all(t.spaceXs),
        decoration: BoxDecoration(
          color: t.surfaceElevated,
          borderRadius: BorderRadius.circular(t.radiusPill),
          border: Border.all(color: t.borderSubtle, width: t.borderWidth),
        ),
        child: SegmentedButton<int>(
          showSelectedIcon: false,
          segments: const [
            ButtonSegment<int>(
              value: 0,
              icon: Icon(Icons.dashboard_rounded, size: 16),
              label: Text('Overview'),
            ),
            ButtonSegment<int>(
              value: 1,
              icon: Icon(Icons.insights_rounded, size: 16),
              label: Text('BI & Forecast'),
            ),
          ],
          selected: {_dashboardSubMode},
          onSelectionChanged: (sel) {
            final next = sel.first;
            setState(() => _dashboardSubMode = next);
            if (next == 1 && _biData == null) {
              _loadBiAnalytics();
            }
          },
        ),
      ),
    );
  }

  Widget _buildCrossFilterPillBar(AppTokens t) {
    if (!_hasActiveCrossFilters) return const SizedBox.shrink();

    final summary = Map<String, dynamic>.from(_biData?['summary'] ?? {});
    final int matched = (summary['totalAssets'] as num?)?.toInt() ?? _chillers.length;
    final int scoped = (summary['scopedTotalAssets'] as num?)?.toInt() ?? matched;

    final chips = <Widget>[];
    void addChip(String dim, String? val, VoidCallback onRemove) {
      if (val == null || val.isEmpty) return;
      chips.add(
        InputChip(
          label: Text('$dim: $val', style: t.caption.copyWith(color: t.accentPrimary, fontWeight: FontWeight.w600)),
          deleteIcon: Icon(Icons.close_rounded, size: 14, color: t.accentPrimary),
          onDeleted: onRemove,
          backgroundColor: t.accentPrimary.withValues(alpha: 0.14),
          side: BorderSide(color: t.accentPrimary.withValues(alpha: 0.45)),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(t.radiusPill)),
          materialTapTargetSize: MaterialTapTargetSize.padded,
        ),
      );
    }

    addChip('Branch', _selectedBranch, () {
      setState(() => _selectedBranch = null);
      _loadDashboard();
    });
    addChip('District', _selectedDistrict, () {
      setState(() => _selectedDistrict = null);
      _loadBiAnalytics();
    });
    addChip('Condition', _selectedCondition, () {
      setState(() => _selectedCondition = null);
      _loadBiAnalytics();
    });
    addChip('Efficiency', _selectedEfficiency, () {
      setState(() => _selectedEfficiency = null);
      _loadBiAnalytics();
    });

    return Padding(
      padding: EdgeInsets.only(top: t.spaceMd),
      child: Container(
        decoration: BoxDecoration(
          color: t.surfaceElevated,
          borderRadius: BorderRadius.circular(t.radiusMd),
          border: Border.all(color: t.borderSubtle, width: t.borderWidth),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_isBiLoading || _isRefreshing)
              ClipRRect(
                borderRadius: BorderRadius.vertical(top: Radius.circular(t.radiusMd)),
                child: LinearProgressIndicator(minHeight: 2, color: t.accentPrimary, backgroundColor: Colors.transparent),
              ),
            Padding(
              padding: EdgeInsetsDirectional.symmetric(horizontal: t.spaceMd, vertical: t.spaceSm),
              child: Wrap(
                spacing: t.spaceSm,
                runSpacing: t.spaceSm,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.filter_list_rounded, size: 16, color: t.accentPrimary),
                      SizedBox(width: t.spaceXs),
                      Text('ACTIVE FILTERS', style: t.eyebrow),
                      SizedBox(width: t.spaceSm),
                      Container(
                        padding: EdgeInsets.symmetric(horizontal: t.spaceSm, vertical: 2),
                        decoration: BoxDecoration(
                          color: t.surfaceHeader,
                          borderRadius: BorderRadius.circular(t.radiusPill),
                        ),
                        child: Text('$matched / $scoped assets', style: t.caption),
                      ),
                    ],
                  ),
                  ...chips,
                  TextButton(
                    onPressed: _clearAllCrossFilters,
                    style: TextButton.styleFrom(foregroundColor: t.danger),
                    child: const Text('Clear All', style: TextStyle(fontWeight: FontWeight.w600)),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildBiForecastWorkspace(AppTokens t, bool isMobile) {
    if (_isBiLoading && _biData == null) {
      return _buildLoadingSkeleton(t, isMobile);
    }

    final bi = _biData ?? {};
    final summary = Map<String, dynamic>.from(bi['summary'] ?? {});
    final int totalAssets = (summary['totalAssets'] as num?)?.toInt() ?? 0;
    final num ytdRevenue = (summary['ytdRevenue'] as num?) ?? 0;
    final double avgAch = (summary['avgAchievement'] as num?)?.toDouble() ?? 0;
    final double completionRate = (summary['completionRate'] as num?)?.toDouble() ?? 0;
    final double width = MediaQuery.of(context).size.width;
    final int kpiCols = width >= 1100 ? 4 : 2;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildDimensionSliceBar(t, bi),
        SizedBox(height: t.spaceLg),
        GridView.count(
          crossAxisCount: kpiCols,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          crossAxisSpacing: isMobile ? t.spaceMd : t.spaceLg,
          mainAxisSpacing: isMobile ? t.spaceMd : t.spaceLg,
          childAspectRatio: isMobile ? 1.25 : 1.65,
          children: [
            HeroKpiCard(
              label: 'Filtered Assets',
              value: '$totalAssets',
              plainDescription: 'Chillers matching your active BI branch, district, and health filters',
              formulaText: 'Count(Chillers matching active cross-filters)',
              thresholdsSummary: 'Tap card to open filtered asset table',
              dataSourceText: 'Source: BI Analytics Engine • Live',
              subtitle: 'Active month: ${summary['activeMonth'] ?? 'N/A'}',
              badgeText: 'YTD ${_formatCompactCurrency(ytdRevenue)}',
              badgeColor: t.accentPrimary,
              icon: Icons.ac_unit_rounded,
              accent: t.accentPrimary,
              onTap: widget.onOpenTable,
            ),
            HeroKpiCard(
              label: 'YTD Achievement',
              value: '${avgAch.toStringAsFixed(1)}%',
              plainDescription: 'Mean sales target attainment across filtered chillers',
              formulaText: 'Mean(Actual Sales / Monthly Target × 100) in filtered scope',
              thresholdsSummary: '>= 85% On Target • 65–84% At Risk • < 65% Behind',
              dataSourceText: 'Source: BI Analytics Engine • Live',
              subtitle: 'Filtered fleet mean',
              badgeText: avgAch >= 85 ? 'On Target' : (avgAch >= 65 ? 'At Risk' : 'Behind'),
              badgeColor: avgAch >= 85 ? t.success : (avgAch >= 65 ? t.caution : t.danger),
              icon: Icons.trending_up_rounded,
              accent: avgAch >= 85 ? t.success : t.caution,
            ),
            HeroKpiCard(
              label: 'Visit Coverage',
              value: '${completionRate.toStringAsFixed(1)}%',
              plainDescription: 'Percentage of filtered chillers audited in the current cycle',
              formulaText: '(Visited Filtered Chillers / Filtered Chillers) × 100',
              thresholdsSummary: '>= 80% Healthy • < 80% Needs Focus',
              dataSourceText: 'Source: Field Visit Audits • Live',
              subtitle: '${summary['visitedCount'] ?? 0} of $totalAssets visited',
              badgeText: completionRate >= 80 ? 'Healthy' : 'Needs Focus',
              badgeColor: completionRate >= 80 ? t.success : t.warning,
              icon: Icons.fact_check_outlined,
              accent: t.achievement,
            ),
            HeroKpiCard(
              label: 'Maint. & Scrap',
              value: '${((summary['requiresMaintenance'] as num?)?.toInt() ?? 0) + ((summary['scrapCount'] as num?)?.toInt() ?? 0)}',
              plainDescription: 'Filtered units flagged for maintenance or scrap replacement',
              formulaText: 'Count(Requires Maintenance) + Count(Scrap) in filtered scope',
              thresholdsSummary: '0 Healthy • >= 1 SLA Watch',
              dataSourceText: 'Source: Fleet Condition Monitor • Live',
              subtitle: '${summary['requiresMaintenance'] ?? 0} maint • ${summary['scrapCount'] ?? 0} scrap',
              badgeText: 'SLA Watch',
              badgeColor: t.warning,
              icon: Icons.build_circle_outlined,
              accent: t.warning,
            ),
          ],
        ),
        SizedBox(height: t.spaceXl),
        _buildVarianceAndForecastCard(t, isMobile, bi),
        SizedBox(height: t.spaceXl),
        _buildExceptionFeedCard(t, isMobile, bi),
      ],
    );
  }

  Widget _buildDimensionSliceBar(AppTokens t, Map<String, dynamic> bi) {
    final dims = Map<String, dynamic>.from(bi['dimensions'] ?? {});
    final branches = List<Map<String, dynamic>>.from((dims['byBranch'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)));
    final districts = List<Map<String, dynamic>>.from((dims['byDistrict'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)));
    final conditions = List<Map<String, dynamic>>.from((dims['byCondition'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)));
    final efficiencies = List<Map<String, dynamic>>.from((dims['byEfficiency'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)));

    Widget buildDropdown({
      required String label,
      required String? current,
      required List<Map<String, dynamic>> items,
      required void Function(String?) onChanged,
    }) {
      return SizedBox(
        width: 210,
        child: DropdownButtonFormField<String>(
          value: items.any((i) => i['value']?.toString() == current) ? current : null,
          isExpanded: true,
          decoration: InputDecoration(
            labelText: label,
            isDense: true,
            contentPadding: EdgeInsets.symmetric(horizontal: t.spaceMd, vertical: t.spaceSm),
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(t.radiusMd)),
          ),
          items: [
            DropdownMenuItem<String>(value: null, child: Text('All $label', style: t.bodyDefault)),
            ...items.take(25).map((item) {
              final val = (item['value'] ?? '').toString();
              final lbl = (item['label'] ?? val).toString();
              final cnt = item['count'] ?? 0;
              return DropdownMenuItem<String>(
                value: val,
                child: Text('$lbl ($cnt)', overflow: TextOverflow.ellipsis, style: t.bodyDefault),
              );
            }),
          ],
          onChanged: onChanged,
        ),
      );
    }

    return DashboardCard(
      padding: EdgeInsets.all(t.spaceMd),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('CROSS-FILTER DIMENSIONS', style: t.eyebrow),
          SizedBox(height: t.spaceSm),
          Wrap(
            spacing: t.spaceMd,
            runSpacing: t.spaceSm,
            children: [
              buildDropdown(
                label: 'Branch',
                current: _selectedBranch,
                items: branches,
                onChanged: (v) {
                  setState(() => _selectedBranch = v);
                  _loadDashboard();
                },
              ),
              buildDropdown(
                label: 'District',
                current: _selectedDistrict,
                items: districts,
                onChanged: (v) {
                  setState(() => _selectedDistrict = v);
                  _loadBiAnalytics();
                },
              ),
              buildDropdown(
                label: 'Condition',
                current: _selectedCondition,
                items: conditions,
                onChanged: (v) {
                  setState(() => _selectedCondition = v);
                  _loadBiAnalytics();
                },
              ),
              buildDropdown(
                label: 'Efficiency',
                current: _selectedEfficiency,
                items: efficiencies,
                onChanged: (v) {
                  setState(() => _selectedEfficiency = v);
                  _loadBiAnalytics();
                },
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildVarianceAndForecastCard(AppTokens t, bool isMobile, Map<String, dynamic> bi) {
    final variance = Map<String, dynamic>.from(bi['variance'] ?? {});
    final forecast = Map<String, dynamic>.from(bi['forecast90d'] ?? {});
    final bool hasBaseline = variance['hasBaseline'] == true;
    final String currLabel = (variance['currentLabel'] ?? 'Current').toString();
    final String prevLabel = (variance['previousLabel'] ?? 'Prior').toString();
    final num currTotal = (variance['currentTotal'] as num?) ?? 0;
    final double? deltaPct = (variance['deltaPct'] as num?)?.toDouble();
    final drivers = List<Map<String, dynamic>>.from(
      (variance['waterfallDrivers'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)),
    );

    final String status = (forecast['status'] ?? 'at_risk').toString();
    final Color statusColor = status == 'on_track' ? t.success : (status == 'at_risk' ? t.caution : t.danger);
    final String statusLabel = status == 'on_track' ? 'On Track' : (status == 'at_risk' ? 'At Risk' : 'Behind Pace');
    final num proj90Total = (forecast['projected90dTotal'] as num?) ?? 0;
    final bool hasHistory = forecast['hasEnoughHistory'] == true;

    final histMonths = List<Map<String, dynamic>>.from(
      (forecast['historicalMonths'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)),
    );
    final projMonths = List<Map<String, dynamic>>.from(
      (forecast['projectedMonths'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)),
    );

    final chartPoints = <ForecastPoint>[
      for (final h in histMonths)
        ForecastPoint(
          label: (h['label'] ?? '').toString(),
          value: ((h['actual'] as num?) ?? 0).toDouble(),
          isProjected: false,
        ),
      for (final p in projMonths)
        ForecastPoint(
          label: (p['label'] ?? '').toString(),
          value: ((p['projected'] as num?) ?? 0).toDouble(),
          lowBand: ((p['lowBand'] as num?) ?? 0).toDouble(),
          highBand: ((p['highBand'] as num?) ?? 0).toDouble(),
          isProjected: true,
        ),
    ];

    final Color deltaColor = deltaPct == null
        ? t.textMuted
        : (deltaPct > 0 ? t.success : (deltaPct < 0 ? t.danger : t.textMuted));
    final String deltaPrefix = deltaPct == null ? '●' : (deltaPct > 0 ? '▲ +' : (deltaPct < 0 ? '▼ ' : '● '));

    return DashboardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: t.spaceMd,
            runSpacing: t.spaceSm,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text('PACE & FORECAST', style: t.eyebrow),
                      SizedBox(width: t.spaceSm),
                      Container(
                        padding: EdgeInsets.symmetric(horizontal: t.spaceSm, vertical: 2),
                        decoration: BoxDecoration(
                          color: statusColor.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(t.radiusPill),
                          border: Border.all(color: statusColor.withValues(alpha: 0.4)),
                        ),
                        child: Text(statusLabel, style: t.caption.copyWith(color: statusColor, fontWeight: FontWeight.w700)),
                      ),
                    ],
                  ),
                  SizedBox(height: t.spaceXs),
                  Text('Period Variance & 90-Day Projection', style: t.sectionTitle),
                ],
              ),
              SegmentedButton<String>(
                showSelectedIcon: false,
                segments: const [
                  ButtonSegment(value: 'mom', label: Text('MoM')),
                  ButtonSegment(value: 'qoq', label: Text('QoQ')),
                  ButtonSegment(value: 'yoy', label: Text('YoY')),
                ],
                selected: {_biPeriod},
                onSelectionChanged: (sel) {
                  setState(() => _biPeriod = sel.first);
                  _loadBiAnalytics();
                },
              ),
            ],
          ),
          SizedBox(height: t.spaceLg),
          Wrap(
            spacing: t.spaceXl,
            runSpacing: t.spaceMd,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Current ($currLabel)', style: t.caption),
                  SizedBox(height: 2),
                  Directionality(
                    textDirection: TextDirection.ltr,
                    child: Text(_formatCompactCurrency(currTotal), style: t.metricNum.copyWith(fontSize: 24)),
                  ),
                  SizedBox(height: 4),
                  Directionality(
                    textDirection: TextDirection.ltr,
                    child: Text(
                      hasBaseline && deltaPct != null
                          ? '$deltaPrefix${deltaPct.toStringAsFixed(1)}% vs $prevLabel'
                          : 'No $prevLabel baseline',
                      style: t.caption.copyWith(color: deltaColor, fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('90-Day Projected Total', style: t.caption),
                  SizedBox(height: 2),
                  Directionality(
                    textDirection: TextDirection.ltr,
                    child: Text(_formatCompactCurrency(proj90Total), style: t.metricNum.copyWith(fontSize: 24, color: t.achievement)),
                  ),
                  SizedBox(height: 4),
                  Text('Run-rate: ${_formatCompactCurrency((forecast['monthlyRunRate'] as num?) ?? 0)}/mo', style: t.caption),
                ],
              ),
            ],
          ),
          if (drivers.isNotEmpty) ...[
            SizedBox(height: t.spaceMd),
            Text('WATERFALL DRIVERS', style: t.eyebrow),
            SizedBox(height: t.spaceXs),
            Wrap(
              spacing: t.spaceSm,
              runSpacing: t.spaceXs,
              children: drivers.map((d) {
                final type = (d['type'] ?? '').toString();
                final amt = (d['amount'] as num?) ?? 0;
                final Color c = type == 'increase'
                    ? t.success
                    : (type == 'decrease' ? t.danger : (type == 'total' ? t.accentPrimary : t.textMuted));
                final sign = (type == 'increase' && amt >= 0) ? '+' : '';
                return Container(
                  padding: EdgeInsets.symmetric(horizontal: t.spaceSm, vertical: t.spaceXs),
                  decoration: BoxDecoration(
                    color: c.withValues(alpha: 0.10),
                    borderRadius: BorderRadius.circular(t.radiusSm),
                    border: Border.all(color: c.withValues(alpha: 0.35)),
                  ),
                  child: Directionality(
                    textDirection: TextDirection.ltr,
                    child: Text(
                      '${d['label']}: $sign${_formatCompactCurrency(amt)}',
                      style: t.caption.copyWith(color: c, fontWeight: FontWeight.w600),
                    ),
                  ),
                );
              }).toList(),
            ),
          ],
          SizedBox(height: t.spaceLg),
          if (!hasHistory || chartPoints.isEmpty)
            Container(
              height: isMobile ? 150 : 180,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: t.canvasBg,
                borderRadius: BorderRadius.circular(t.radiusMd),
                border: Border.all(color: t.borderSubtle),
              ),
              child: Text(
                'Need at least 2 billing periods to project 90-day run-rate.',
                style: t.bodyDefault.copyWith(color: t.textMuted),
              ),
            )
          else
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (_selectedForecastIdx != null && _selectedForecastIdx! < chartPoints.length)
                  Padding(
                    padding: EdgeInsets.only(bottom: t.spaceXs),
                    child: Builder(
                      builder: (_) {
                        final pt = chartPoints[_selectedForecastIdx!];
                        final bandText = pt.isProjected && pt.lowBand != null && pt.highBand != null
                            ? ' (80% Band: ${_formatCompactCurrency(pt.lowBand!)} – ${_formatCompactCurrency(pt.highBand!)})'
                            : '';
                        return Text(
                          '${pt.label} • ${pt.isProjected ? "Projected" : "Actual"}: ${_formatCompactCurrency(pt.value)}$bandText',
                          style: t.caption.copyWith(color: pt.isProjected ? t.achievement : t.accentPrimary, fontWeight: FontWeight.w700),
                        );
                      },
                    ),
                  ),
                LayoutBuilder(
                  builder: (context, constraints) {
                    return GestureDetector(
                      onTapDown: (details) => _selectForecastAt(details.localPosition.dx, constraints.maxWidth, chartPoints.length),
                      onPanUpdate: (details) => _selectForecastAt(details.localPosition.dx, constraints.maxWidth, chartPoints.length),
                      child: SizedBox(
                        height: isMobile ? 180 : 210,
                        width: double.infinity,
                        child: CustomPaint(
                          painter: ForecastLinePainter(
                            points: chartPoints,
                            historicalColor: t.accentPrimary,
                            forecastColor: t.achievement,
                            gridColor: t.borderSubtle,
                            labelColor: t.textMuted,
                            selectedIndex: _selectedForecastIdx,
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ],
            ),
        ],
      ),
    );
  }

  void _selectForecastAt(double dx, double width, int count) {
    if (count <= 0 || width <= 0) return;
    final idx = ((dx / width) * (count - 1)).round().clamp(0, count - 1);
    if (_selectedForecastIdx != idx) {
      setState(() => _selectedForecastIdx = idx);
    }
  }

  Widget _buildExceptionFeedCard(AppTokens t, bool isMobile, Map<String, dynamic> bi) {
    final exSummary = Map<String, dynamic>.from(bi['exceptionSummary'] ?? {});
    final allExceptions = List<Map<String, dynamic>>.from(
      (bi['exceptions'] as List? ?? []).map((e) => Map<String, dynamic>.from(e)),
    );
    final filteredExceptions = _exceptionSeverityFilter == 'all'
        ? allExceptions
        : allExceptions.where((e) => (e['severity'] ?? '').toString() == _exceptionSeverityFilter).toList();

    Widget buildSeverityChip(String key, String label, int count, Color color) {
      final selected = _exceptionSeverityFilter == key;
      return FilterChip(
        selected: selected,
        label: Text('$label ($count)'),
        selectedColor: color.withValues(alpha: 0.16),
        checkmarkColor: color,
        side: BorderSide(color: selected ? color : t.borderSubtle),
        onSelected: (_) => setState(() => _exceptionSeverityFilter = key),
      );
    }

    return DashboardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: t.spaceMd,
            runSpacing: t.spaceSm,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('EXCEPTION-BASED MANAGEMENT', style: t.eyebrow),
                  SizedBox(height: t.spaceXs),
                  Text('Actionable Exception Feed', style: t.sectionTitle),
                ],
              ),
              Wrap(
                spacing: t.spaceXs,
                runSpacing: t.spaceXs,
                children: [
                  buildSeverityChip('all', 'All', (exSummary['total'] as num?)?.toInt() ?? allExceptions.length, t.accentPrimary),
                  buildSeverityChip('critical', 'Critical', (exSummary['critical'] as num?)?.toInt() ?? 0, t.danger),
                  buildSeverityChip('warning', 'Warning', (exSummary['warning'] as num?)?.toInt() ?? 0, t.warning),
                  buildSeverityChip('watch', 'Watch', (exSummary['watch'] as num?)?.toInt() ?? 0, t.caution),
                ],
              ),
            ],
          ),
          SizedBox(height: t.spaceLg),
          if (filteredExceptions.isEmpty)
            Container(
              padding: EdgeInsets.all(t.spaceLg),
              decoration: BoxDecoration(
                color: t.canvasBg,
                borderRadius: BorderRadius.circular(t.radiusMd),
                border: Border.all(color: t.borderSubtle),
              ),
              child: Row(
                children: [
                  Icon(Icons.check_circle_outline_rounded, color: t.success, size: 22),
                  SizedBox(width: t.spaceSm),
                  Expanded(
                    child: Text('All clear — no active exceptions in this scope.', style: t.bodyDefault),
                  ),
                ],
              ),
            )
          else
            Column(
              children: filteredExceptions.take(20).map((ex) {
                final sev = (ex['severity'] ?? 'watch').toString();
                final Color sevColor = sev == 'critical' ? t.danger : (sev == 'warning' ? t.warning : t.caution);
                final IconData sevIcon = sev == 'critical'
                    ? Icons.error_outline_rounded
                    : (sev == 'warning' ? Icons.warning_amber_rounded : Icons.visibility_outlined);
                final String typeLabel = (ex['type'] ?? '').toString().replaceAll('_', ' ').toUpperCase();
                final String code = (ex['chillerCode'] ?? '').toString();
                final String cust = (ex['customerName'] ?? '').toString();
                final String branch = (ex['branch'] ?? '').toString();
                final String district = (ex['district'] ?? '').toString();

                return Container(
                  margin: EdgeInsets.only(bottom: t.spaceSm),
                  padding: EdgeInsets.all(t.spaceMd),
                  decoration: BoxDecoration(
                    color: t.canvasBg,
                    borderRadius: BorderRadius.circular(t.radiusMd),
                    border: BorderDirectional(
                      start: BorderSide(color: sevColor, width: 4),
                      top: BorderSide(color: t.borderSubtle),
                      end: BorderSide(color: t.borderSubtle),
                      bottom: BorderSide(color: t.borderSubtle),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: t.spaceSm,
                        runSpacing: t.spaceXs,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Icon(sevIcon, size: 16, color: sevColor),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                            decoration: BoxDecoration(
                              color: sevColor.withValues(alpha: 0.14),
                              borderRadius: BorderRadius.circular(t.radiusSm),
                            ),
                            child: Text(sev.toUpperCase(), style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: sevColor)),
                          ),
                          Text(typeLabel, style: t.eyebrow),
                          if (ex['metricLabel'] != null)
                            Directionality(
                              textDirection: TextDirection.ltr,
                              child: Text(
                                ex['metricLabel'].toString(),
                                style: t.metricNum.copyWith(fontSize: 13, color: sevColor),
                              ),
                            ),
                        ],
                      ),
                      SizedBox(height: t.spaceXs),
                      Text('$cust — ${ex['message'] ?? ''}', style: t.cardTitle),
                      SizedBox(height: 2),
                      Text('Branch: $branch • District: $district • Chiller: $code', style: t.caption),
                      SizedBox(height: t.spaceSm),
                      Wrap(
                        spacing: t.spaceSm,
                        runSpacing: t.spaceXs,
                        children: [
                          OutlinedButton.icon(
                            icon: const Icon(Icons.person_search_outlined, size: 16),
                            label: const Text('Investigate 360°'),
                            onPressed: () {
                              final matched = _chillers.firstWhere(
                                (c) => (c['chillerCode'] ?? '').toString() == code,
                                orElse: () => <String, dynamic>{
                                  'id': ex['chillerId'],
                                  'chillerCode': code,
                                  'customerName': cust,
                                  'branch': branch,
                                  'condition': ex['condition'] ?? 'Operational',
                                },
                              );
                              showCustomer360Drawer(context, chiller: matched, onAuditSubmitted: _loadDashboard);
                            },
                          ),
                          OutlinedButton.icon(
                            icon: const Icon(Icons.build_circle_outlined, size: 16),
                            label: const Text('Create Ticket'),
                            onPressed: () => _openCreateTicketFromException(t, ex),
                          ),
                        ],
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
        ],
      ),
    );
  }

  Future<void> _openCreateTicketFromException(AppTokens t, Map<String, dynamic> ex) async {
    final code = (ex['chillerCode'] ?? '').toString();
    final sev = (ex['severity'] ?? 'warning').toString();
    final reasonCtrl = TextEditingController(text: (ex['message'] ?? '').toString());
    String priority = sev == 'critical' ? 'high' : (sev == 'warning' ? 'medium' : 'low');
    bool submitting = false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlgState) => AlertDialog(
          title: Text('Create SLA Ticket ($code)'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              DropdownButtonFormField<String>(
                value: priority,
                decoration: const InputDecoration(labelText: 'Priority', border: OutlineInputBorder()),
                items: const [
                  DropdownMenuItem(value: 'high', child: Text('High')),
                  DropdownMenuItem(value: 'medium', child: Text('Medium')),
                  DropdownMenuItem(value: 'low', child: Text('Low')),
                ],
                onChanged: (v) => setDlgState(() => priority = v ?? 'medium'),
              ),
              SizedBox(height: t.spaceMd),
              TextField(
                controller: reasonCtrl,
                maxLines: 3,
                decoration: const InputDecoration(labelText: 'Issue Summary', border: OutlineInputBorder()),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: submitting ? null : () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: t.accentPrimary, foregroundColor: Colors.white),
              onPressed: submitting
                  ? null
                  : () async {
                      setDlgState(() => submitting = true);
                      try {
                        await ApiService.createTicket(
                          chillerCode: code,
                          condition: (ex['condition'] ?? 'Requires Maintenance').toString(),
                          priority: priority,
                          reason: reasonCtrl.text.trim(),
                        );
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (!mounted) return;
                        AppToast.show(context, type: AppToastType.success, message: 'Ticket created for $code');
                        _loadDashboard();
                      } catch (e) {
                        setDlgState(() => submitting = false);
                        if (!mounted) return;
                        AppToast.show(
                          context,
                          type: AppToastType.error,
                          message: e.toString().replaceFirst('Exception: ', ''),
                        );
                      }
                    },
              child: submitting
                  ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Text('Submit Ticket'),
            ),
          ],
        ),
      ),
    );
    reasonCtrl.dispose();
  }

  // ===========================================================================
  // SPRINTS 17-19: APPROVALS INBOX, PROCUREMENT LIFECYCLE & GUIDED WIZARD
  // ===========================================================================

  Widget _buildApprovalsInboxCard(AppTokens t) {
    final pendingCount = (_approvalCounts['pending'] as num?)?.toInt() ?? _pendingApprovals.length;
    final warningCount = (_approvalCounts['warning'] as num?)?.toInt() ?? 0;
    final breachedCount = (_approvalCounts['breached'] as num?)?.toInt() ?? 0;

    return DashboardCard(
      topAccentColor: breachedCount > 0 ? t.danger : t.accentPrimary,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(Icons.fact_check_outlined, color: t.accentPrimary, size: 20),
              SizedBox(width: t.spaceSm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('My Pending Approvals', style: t.sectionTitle),
                    Text(
                      'Review CapEx & asset requests assigned to your role or proxy delegation',
                      style: t.caption,
                    ),
                  ],
                ),
              ),
              Wrap(
                spacing: t.spaceSm,
                runSpacing: t.spaceXs,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: (breachedCount > 0 ? t.danger : t.accentPrimary).withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(t.radiusPill),
                    ),
                    child: Text(
                      '$pendingCount pending${warningCount > 0 ? ' • $warningCount due soon' : ''}${breachedCount > 0 ? ' • $breachedCount overdue' : ''}',
                      style: t.caption.copyWith(
                        color: breachedCount > 0 ? t.danger : t.accentPrimary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  OutlinedButton.icon(
                    onPressed: _isWorkflowActionBusy ? null : _showDelegationDialog,
                    icon: const Icon(Icons.swap_horiz_rounded, size: 16),
                    label: const Text('Delegate'),
                  ),
                ],
              ),
            ],
          ),
          if (_delegations.isNotEmpty) ...[
            SizedBox(height: t.spaceSm),
            Container(
              padding: EdgeInsets.symmetric(horizontal: t.spaceMd, vertical: t.spaceSm),
              decoration: BoxDecoration(
                color: t.achievement.withValues(alpha: 0.10),
                borderRadius: BorderRadius.circular(t.radiusSm),
                border: Border.all(color: t.achievement.withValues(alpha: 0.35), width: t.borderWidth),
              ),
              child: Row(
                children: [
                  Icon(Icons.supervisor_account_outlined, size: 16, color: t.achievement),
                  SizedBox(width: t.spaceSm),
                  Expanded(
                    child: Text(
                      'Active proxy delegation (${_delegations.length}): ${_delegations.first['delegateName'] ?? 'User #${_delegations.first['delegateUserId']}'} • ${_delegations.first['startDate']} → ${_delegations.first['endDate']}',
                      style: t.caption.copyWith(color: t.textPrimary, fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            ),
          ],
          SizedBox(height: t.spaceMd),
          if (_pendingApprovals.isEmpty)
            Container(
              padding: EdgeInsets.all(t.spaceLg),
              decoration: BoxDecoration(
                color: t.canvasBg,
                borderRadius: BorderRadius.circular(t.radiusMd),
                border: Border.all(color: t.borderSubtle, width: t.borderWidth),
              ),
              child: Row(
                children: [
                  Icon(Icons.verified_outlined, color: t.success, size: 22),
                  SizedBox(width: t.spaceMd),
                  Expanded(
                    child: Text(
                      'Approval inbox is clear — no pending requests require your decision right now.',
                      style: t.bodyDefault.copyWith(color: t.textSecondary),
                    ),
                  ),
                ],
              ),
            )
          else
            ..._pendingApprovals.take(5).map((apr) {
              final id = (apr['id'] ?? '').toString();
              final title = (apr['title'] ?? apr['requestType'] ?? id).toString();
              final requester = (apr['requesterName'] ?? 'Requester').toString();
              final branch = (apr['branch'] ?? '-').toString();
              final amount = (apr['totalAmount'] as num?)?.toDouble() ?? 0;
              final slaStatus = (apr['slaStatus'] ?? 'on_track').toString();
              final slaMins = (apr['slaRemainingMinutes'] as num?)?.toInt();
              final isDelegated = apr['isDelegatedToMe'] == true;
              final slaColor = slaStatus == 'breached'
                  ? t.danger
                  : (slaStatus == 'warning' ? t.caution : t.success);

              return Container(
                margin: EdgeInsets.only(bottom: t.spaceSm),
                padding: EdgeInsets.all(t.spaceMd),
                decoration: BoxDecoration(
                  color: t.canvasBg,
                  borderRadius: BorderRadius.circular(t.radiusMd),
                  border: Border.all(color: t.borderSubtle, width: t.borderWidth),
                ),
                child: Wrap(
                  spacing: t.spaceMd,
                  runSpacing: t.spaceSm,
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(title, style: t.cardTitle),
                            if (isDelegated) ...[
                              SizedBox(width: t.spaceSm),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                decoration: BoxDecoration(
                                  color: t.achievement.withValues(alpha: 0.16),
                                  borderRadius: BorderRadius.circular(t.radiusPill),
                                ),
                                child: Text(
                                  'Proxy Delegate',
                                  style: t.caption.copyWith(color: t.achievement, fontWeight: FontWeight.w700),
                                ),
                              ),
                            ],
                          ],
                        ),
                        SizedBox(height: 2),
                        Text(
                          'By $requester • Branch $branch • ${amount.toStringAsFixed(0)}',
                          style: t.caption,
                        ),
                      ],
                    ),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (slaMins != null) ...[
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: slaColor.withValues(alpha: 0.14),
                              borderRadius: BorderRadius.circular(t.radiusPill),
                            ),
                            child: Directionality(
                              textDirection: TextDirection.ltr,
                              child: Text(
                                slaMins <= 0
                                    ? 'Overdue ${slaMins.abs()}m'
                                    : '${slaMins ~/ 60}h ${slaMins % 60}m left',
                                style: t.caption.copyWith(color: slaColor, fontWeight: FontWeight.w700),
                              ),
                            ),
                          ),
                          SizedBox(width: t.spaceSm),
                        ],
                        OutlinedButton(
                          onPressed: _isWorkflowActionBusy ? null : () => _decideApproval(apr, 'reject'),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: t.danger,
                            side: BorderSide(color: t.danger.withValues(alpha: 0.6)),
                          ),
                          child: const Text('Reject'),
                        ),
                        SizedBox(width: t.spaceSm),
                        FilledButton(
                          onPressed: _isWorkflowActionBusy ? null : () => _decideApproval(apr, 'approve'),
                          child: const Text('Approve'),
                        ),
                      ],
                    ),
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }

  Future<void> _decideApproval(Map<String, dynamic> apr, String decision) async {
    final id = (apr['id'] ?? '').toString();
    if (id.isEmpty) return;
    setState(() => _isWorkflowActionBusy = true);
    try {
      await ApiService.decideApproval(id, decision: decision);
      if (!mounted) return;
      AppToast.show(
        context,
        type: AppToastType.success,
        message: decision == 'approve' ? 'Request approved.' : 'Request rejected.',
      );
      await _loadDashboard();
    } catch (e) {
      if (!mounted) return;
      AppToast.show(
        context,
        type: AppToastType.error,
        message: e.toString().replaceFirst('Exception: ', ''),
      );
    } finally {
      if (mounted) setState(() => _isWorkflowActionBusy = false);
    }
  }

  Widget _buildProcurementLifecycleCard(AppTokens t, bool isMobile) {
    return DashboardCard(
      topAccentColor: t.success,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: t.spaceMd,
            runSpacing: t.spaceSm,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.local_shipping_outlined, color: t.success, size: 20),
                  SizedBox(width: t.spaceSm),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Asset Procurement & Lifecycle', style: t.sectionTitle),
                      Text(
                        '5-step tracking from Requisition → Approval → PO → Warehouse Receipt → Field Deployment',
                        style: t.caption,
                      ),
                    ],
                  ),
                ],
              ),
              FilledButton.icon(
                onPressed: () => _showProcurementWizardDialog(),
                icon: const Icon(Icons.add_rounded, size: 18),
                label: const Text('New Procurement Request'),
              ),
            ],
          ),
          SizedBox(height: t.spaceMd),
          if (_requisitions.isEmpty)
            Container(
              padding: EdgeInsets.all(t.spaceLg),
              decoration: BoxDecoration(
                color: t.canvasBg,
                borderRadius: BorderRadius.circular(t.radiusMd),
                border: Border.all(color: t.borderSubtle, width: t.borderWidth),
              ),
              child: Column(
                children: [
                  Icon(Icons.inventory_2_outlined, size: 36, color: t.accentPrimary),
                  SizedBox(height: t.spaceSm),
                  Text('No chiller requests yet', style: t.cardTitle),
                  SizedBox(height: t.spaceXs),
                  Text(
                    'Create your first chiller requisition in under 60 seconds using a pre-filled quick template.',
                    style: t.caption,
                    textAlign: TextAlign.center,
                  ),
                  SizedBox(height: t.spaceMd),
                  FilledButton(
                    onPressed: () => _showProcurementWizardDialog(),
                    child: const Text('Start Guided Request'),
                  ),
                ],
              ),
            )
          else
            ..._requisitions.take(4).map((req) {
              final meta = Map<String, dynamic>.from(req['stepperMeta'] as Map? ?? {});
              final steps = List<String>.from(meta['steps'] as List? ?? const ['Requested', 'Manager Approval', 'PO Issued', 'Goods Receipt', 'Deployed']);
              final stepIdx = (meta['currentStepIndex'] as num?)?.toInt() ?? (req['currentStepIndex'] as num?)?.toInt() ?? 1;
              final status = (req['status'] ?? 'Manager Approval').toString();
              final approvalStatus = (req['approvalStatus'] ?? 'pending').toString();
              final isRejected = status == 'Rejected';

              String? actionLabel;
              VoidCallback? onAction;
              if (!isRejected) {
                if (status == 'Manager Approval' && approvalStatus == 'approved' && ApiService.isAdmin) {
                  actionLabel = 'Issue PO';
                  onAction = () => _showIssuePoDialog(req);
                } else if (status == 'PO Issued') {
                  actionLabel = 'Receive Serials';
                  onAction = () => _showReceiveGoodsDialog(req);
                } else if (status == 'Goods Receipt' && (ApiService.isAdmin || ApiService.isSupervisor)) {
                  actionLabel = 'Deploy to Field';
                  onAction = () => _showDeployChillerDialog(req);
                }
              }

              return Container(
                margin: EdgeInsets.only(bottom: t.spaceMd),
                padding: EdgeInsets.all(t.spaceMd),
                decoration: BoxDecoration(
                  color: t.surfaceHeader.withValues(alpha: 0.45),
                  borderRadius: BorderRadius.circular(t.radiusMd),
                  border: Border.all(color: t.borderSubtle, width: t.borderWidth),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            '${req['quantity']}× ${req['chillerModel']} • Branch ${req['branch']}${req['targetOutlet'] != null ? ' → ${req['targetOutlet']}' : ''}',
                            style: t.cardTitle,
                          ),
                        ),
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: Text(
                            '${((req['totalAmount'] as num?) ?? 0).toStringAsFixed(0)}',
                            style: t.metricNum.copyWith(color: t.accentPrimary),
                          ),
                        ),
                      ],
                    ),
                    SizedBox(height: t.spaceMd),
                    WorkflowProgressStepper(
                      steps: steps,
                      currentStepIndex: stepIdx,
                      currentOwnerRole: meta['currentOwnerRole']?.toString(),
                      slaRemainingMinutes: (meta['slaRemainingMinutes'] as num?)?.toInt(),
                      slaStatus: (meta['slaStatus'] ?? 'on_track').toString(),
                      nextActionText: meta['nextActionText']?.toString(),
                      isRejected: isRejected,
                      actionLabel: actionLabel,
                      onAction: onAction,
                    ),
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }

  Future<void> _showProcurementWizardDialog({String? initialOutlet, String? initialBranch}) async {
    final t = AppTokens.of(context);
    int step = 0;
    String? appliedTemplate;
    final branchCtrl = TextEditingController(text: initialBranch ?? _selectedBranch ?? (ApiService.currentUser?['branch'] ?? 'CE').toString());
    final outletCtrl = TextEditingController(text: initialOutlet ?? '');
    final modelCtrl = TextEditingController(text: 'CoolMax 400L');
    final reasonCtrl = TextEditingController();
    final deliveryDateCtrl = TextEditingController(
      text: DateTime.now().add(const Duration(days: 5)).toIso8601String().substring(0, 10),
    );
    int quantity = 1;
    double unitCost = 3100;
    String requestType = 'new_placement';
    String priority = 'Normal';
    bool siteReadyConfirmed = true;
    bool needsSiteSurvey = false;
    String? validationError;
    bool submitting = false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlgState) {
          final estimatedTotal = quantity * unitCost;

          void applyTemplate(String name, String reqType, String model, int qty, String prio, String reason) {
            setDlgState(() {
              appliedTemplate = name;
              requestType = reqType;
              modelCtrl.text = model;
              quantity = qty;
              priority = prio;
              unitCost = model.contains('800L') ? 4500 : 3100;
              if (reasonCtrl.text.trim().isEmpty) reasonCtrl.text = reason;
              if (prio == 'Urgent') {
                deliveryDateCtrl.text = DateTime.now().add(const Duration(days: 2)).toIso8601String().substring(0, 10);
              }
              validationError = null;
            });
          }

          bool validateStep(int currentStep) {
            if (currentStep == 0) {
              if (outletCtrl.text.trim().isEmpty) {
                setDlgState(() => validationError = 'Please choose the store or outlet that will receive this chiller.');
                return false;
              }
              if (quantity < 1 || quantity > 10) {
                setDlgState(() => validationError = 'Enter between 1 and 10 chillers. For bulk orders over 10, contact Fleet Operations.');
                return false;
              }
              if (reasonCtrl.text.trim().isEmpty) {
                setDlgState(() => validationError = 'Add a short note explaining why this outlet needs a chiller (e.g., high summer sales or broken unit).');
                return false;
              }
            } else if (currentStep == 1) {
              final parsedDate = DateTime.tryParse(deliveryDateCtrl.text.trim());
              final today = DateTime.now();
              final todayStart = DateTime(today.year, today.month, today.day);
              if (parsedDate == null || parsedDate.isBefore(todayStart)) {
                setDlgState(() => validationError = 'Delivery date cannot be in the past. Earliest standard delivery is tomorrow.');
                return false;
              }
              if (!siteReadyConfirmed && !needsSiteSurvey) {
                setDlgState(() => validationError = "Please confirm the outlet has power & space ready, or select 'Needs Site Survey' so Logistics is prepared.");
                return false;
              }
            }
            setDlgState(() => validationError = null);
            return true;
          }

          return Dialog(
            backgroundColor: t.surfaceElevated,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(t.radiusLg),
              side: BorderSide(color: t.borderSubtle, width: t.borderWidth),
            ),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 680),
              child: SingleChildScrollView(
                padding: EdgeInsets.all(t.spaceXl),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('NEW CHILLER PROCUREMENT REQUEST', style: t.eyebrow),
                            SizedBox(height: t.spaceXs),
                            Text('Step ${step + 1} of 3 • ${step == 0 ? 'Outlet & Need' : (step == 1 ? 'Delivery & Readiness' : 'Review & Submit')}', style: t.sectionTitle),
                          ],
                        ),
                        IconButton(
                          onPressed: () => Navigator.pop(ctx),
                          icon: const Icon(Icons.close_rounded),
                        ),
                      ],
                    ),
                    SizedBox(height: t.spaceMd),
                    if (step == 0) ...[
                      Text('START FASTER WITH A TEMPLATE', style: t.eyebrow),
                      SizedBox(height: t.spaceSm),
                      Wrap(
                        spacing: t.spaceSm,
                        runSpacing: t.spaceSm,
                        children: [
                          ChoiceChip(
                            label: const Text('Standard 400L Outlet Chiller'),
                            selected: appliedTemplate == 'std',
                            onSelected: (_) => applyTemplate('std', 'new_placement', 'CoolMax 400L', 1, 'Normal', 'New outlet chiller placement'),
                          ),
                          ChoiceChip(
                            label: const Text('Urgent Broken Unit Swap'),
                            selected: appliedTemplate == 'urgent',
                            onSelected: (_) => applyTemplate('urgent', 'replacement', 'CoolMax 400L', 1, 'Urgent', 'Urgent replacement for faulty chiller'),
                          ),
                          ChoiceChip(
                            label: const Text('Summer Peak Expansion (2+ Units)'),
                            selected: appliedTemplate == 'summer',
                            onSelected: (_) => applyTemplate('summer', 'expansion', 'CoolMax 800L Dual', 2, 'Normal', 'High-volume seasonal demand'),
                          ),
                        ],
                      ),
                      SizedBox(height: t.spaceMd),
                      TextField(
                        controller: outletCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Target Store / Outlet Name *',
                          hintText: 'e.g. Al-Noor Hypermarket',
                        ),
                      ),
                      SizedBox(height: t.spaceMd),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: branchCtrl,
                              decoration: const InputDecoration(labelText: 'Branch / Territory *'),
                            ),
                          ),
                          SizedBox(width: t.spaceMd),
                          Expanded(
                            child: TextField(
                              controller: modelCtrl,
                              decoration: const InputDecoration(labelText: 'Chiller Model *'),
                            ),
                          ),
                        ],
                      ),
                      SizedBox(height: t.spaceMd),
                      Row(
                        children: [
                          Text('Quantity:', style: t.cardTitle),
                          SizedBox(width: t.spaceMd),
                          IconButton(
                            onPressed: quantity > 1 ? () => setDlgState(() => quantity -= 1) : null,
                            icon: const Icon(Icons.remove_circle_outline_rounded),
                          ),
                          Text('$quantity', style: t.metricNum),
                          IconButton(
                            onPressed: quantity < 10 ? () => setDlgState(() => quantity += 1) : null,
                            icon: const Icon(Icons.add_circle_outline_rounded),
                          ),
                          const Spacer(),
                          Directionality(
                            textDirection: TextDirection.ltr,
                            child: Text(
                              'Est. CapEx: ${estimatedTotal.toStringAsFixed(0)}',
                              style: t.metricNum.copyWith(color: t.accentPrimary),
                            ),
                          ),
                        ],
                      ),
                      SizedBox(height: t.spaceSm),
                      TextField(
                        controller: reasonCtrl,
                        maxLines: 2,
                        decoration: const InputDecoration(
                          labelText: 'Why is this chiller needed? *',
                          hintText: 'e.g. High summer beverage demand or faulty compressor',
                        ),
                      ),
                    ] else if (step == 1) ...[
                      TextField(
                        controller: deliveryDateCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Requested Delivery Date (YYYY-MM-DD) *',
                        ),
                      ),
                      SizedBox(height: t.spaceMd),
                      SwitchListTile(
                        title: const Text('Outlet has grounded 220V power & 1m² floor clearance'),
                        value: siteReadyConfirmed,
                        onChanged: (v) => setDlgState(() => siteReadyConfirmed = v),
                      ),
                      SwitchListTile(
                        title: const Text('Needs Pre-Install Site Survey'),
                        value: needsSiteSurvey,
                        onChanged: (v) => setDlgState(() => needsSiteSurvey = v),
                      ),
                    ] else ...[
                      Container(
                        padding: EdgeInsets.all(t.spaceMd),
                        decoration: BoxDecoration(
                          color: t.canvasBg,
                          borderRadius: BorderRadius.circular(t.radiusMd),
                          border: Border.all(color: t.borderSubtle, width: t.borderWidth),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Outlet: ${outletCtrl.text.trim()} (Branch ${branchCtrl.text.trim()})', style: t.bodyDefault),
                            Text('Asset: $quantity× ${modelCtrl.text.trim()} • Est. ${estimatedTotal.toStringAsFixed(0)}', style: t.bodyDefault),
                            Text('Target Delivery: ${deliveryDateCtrl.text.trim()} • Priority: $priority', style: t.bodyDefault),
                            Text('Reason: ${reasonCtrl.text.trim()}', style: t.caption),
                          ],
                        ),
                      ),
                      SizedBox(height: t.spaceMd),
                      Text('WHAT HAPPENS NEXT?', style: t.eyebrow),
                      SizedBox(height: t.spaceSm),
                      WorkflowProgressStepper(
                        currentStepIndex: 1,
                        currentOwnerRole: estimatedTotal > 5000 ? 'regional_manager' : 'regional_manager',
                        slaRemainingMinutes: 24 * 60,
                        nextActionText: estimatedTotal > 5000
                            ? 'Requires Regional Manager + System Owner approval (> \$5,000), then PO & Warehouse receipt.'
                            : 'Requires Regional Manager approval, then PO & Warehouse receipt.',
                      ),
                    ],
                    if (validationError != null) ...[
                      SizedBox(height: t.spaceMd),
                      Row(
                        children: [
                          Icon(Icons.error_outline_rounded, size: 16, color: t.danger),
                          SizedBox(width: t.spaceXs),
                          Expanded(
                            child: Text(
                              validationError!,
                              style: t.caption.copyWith(color: t.danger, fontWeight: FontWeight.w600),
                            ),
                          ),
                        ],
                      ),
                    ],
                    SizedBox(height: t.spaceLg),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        if (step > 0)
                          TextButton(
                            onPressed: submitting ? null : () => setDlgState(() => step -= 1),
                            child: const Text('Back'),
                          ),
                        SizedBox(width: t.spaceSm),
                        if (step < 2)
                          FilledButton(
                            onPressed: () {
                              if (validateStep(step)) setDlgState(() => step += 1);
                            },
                            child: const Text('Continue'),
                          )
                        else
                          FilledButton.icon(
                            onPressed: submitting
                                ? null
                                : () async {
                                    setDlgState(() => submitting = true);
                                    try {
                                      await ApiService.createRequisition({
                                        'branch': branchCtrl.text.trim(),
                                        'targetOutlet': outletCtrl.text.trim(),
                                        'chillerModel': modelCtrl.text.trim(),
                                        'quantity': quantity,
                                        'unitCost': unitCost,
                                        'requestType': requestType,
                                        'priority': priority,
                                        'justification': reasonCtrl.text.trim(),
                                        'requestedDeliveryDate': deliveryDateCtrl.text.trim(),
                                        'siteReadyConfirmed': siteReadyConfirmed,
                                        'needsSiteSurvey': needsSiteSurvey,
                                      });
                                      if (ctx.mounted) Navigator.pop(ctx);
                                      if (!mounted) return;
                                      AppToast.show(context, type: AppToastType.success, message: 'Procurement request submitted!');
                                      _loadDashboard();
                                    } catch (e) {
                                      setDlgState(() {
                                        submitting = false;
                                        validationError = e.toString().replaceFirst('Exception: ', '');
                                      });
                                    }
                                  },
                            icon: submitting
                                ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                                : const Icon(Icons.check_rounded, size: 18),
                            label: Text(submitting ? 'Submitting Request...' : 'Submit Request'),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
    branchCtrl.dispose();
    outletCtrl.dispose();
    modelCtrl.dispose();
    reasonCtrl.dispose();
    deliveryDateCtrl.dispose();
  }

  Future<void> _showIssuePoDialog(Map<String, dynamic> req) async {
    final vendorCtrl = TextEditingController(text: 'CoolTech Egypt');
    final notesCtrl = TextEditingController();
    bool busy = false;
    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlgState) => AlertDialog(
          title: const Text('Issue Purchase Order (PO)'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: vendorCtrl, decoration: const InputDecoration(labelText: 'Vendor Name')),
              const SizedBox(height: 12),
              TextField(controller: notesCtrl, decoration: const InputDecoration(labelText: 'PO Notes (Optional)')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      setDlgState(() => busy = true);
                      try {
                        await ApiService.issuePurchaseOrder(
                          (req['id'] ?? '').toString(),
                          vendorName: vendorCtrl.text.trim(),
                          poNotes: notesCtrl.text.trim(),
                        );
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (!mounted) return;
                        AppToast.show(context, type: AppToastType.success, message: 'Purchase Order issued!');
                        _loadDashboard();
                      } catch (e) {
                        setDlgState(() => busy = false);
                        if (!mounted) return;
                        AppToast.show(context, type: AppToastType.error, message: e.toString().replaceFirst('Exception: ', ''));
                      }
                    },
              child: const Text('Issue PO'),
            ),
          ],
        ),
      ),
    );
    vendorCtrl.dispose();
    notesCtrl.dispose();
  }

  Future<void> _showReceiveGoodsDialog(Map<String, dynamic> req) async {
    final serialsCtrl = TextEditingController();
    final whCtrl = TextEditingController(text: '${req['branch']} Central Warehouse');
    bool busy = false;
    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlgState) => AlertDialog(
          title: const Text('Serialized Goods Receipt'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: serialsCtrl,
                decoration: const InputDecoration(
                  labelText: 'Serial Numbers (comma-separated)',
                  hintText: 'e.g. CH-2026-9001, CH-2026-9002',
                ),
              ),
              const SizedBox(height: 12),
              TextField(controller: whCtrl, decoration: const InputDecoration(labelText: 'Warehouse Location')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      final serials = serialsCtrl.text
                          .split(',')
                          .map((s) => s.trim())
                          .where((s) => s.isNotEmpty)
                          .toList();
                      if (serials.isEmpty) return;
                      setDlgState(() => busy = true);
                      try {
                        await ApiService.receiveGoods(
                          (req['id'] ?? '').toString(),
                          serialNumbers: serials,
                          warehouseLocation: whCtrl.text.trim(),
                        );
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (!mounted) return;
                        AppToast.show(context, type: AppToastType.success, message: 'Received ${serials.length} unit(s) into Warehouse Pool!');
                        _loadDashboard();
                      } catch (e) {
                        setDlgState(() => busy = false);
                        if (!mounted) return;
                        AppToast.show(context, type: AppToastType.error, message: e.toString().replaceFirst('Exception: ', ''));
                      }
                    },
              child: const Text('Confirm Receipt'),
            ),
          ],
        ),
      ),
    );
    serialsCtrl.dispose();
    whCtrl.dispose();
  }

  Future<void> _showDeployChillerDialog(Map<String, dynamic> req) async {
    final serials = List<String>.from(req['serialNumbers'] as List? ?? []);
    final deployed = List<String>.from(req['deployedSerials'] as List? ?? []);
    final available = serials.where((s) => !deployed.contains(s)).toList();
    final serialCtrl = TextEditingController(text: available.isNotEmpty ? available.first : '');
    final outletCtrl = TextEditingController(text: (req['targetOutlet'] ?? '').toString());
    final latCtrl = TextEditingController(text: '30.0561');
    final lngCtrl = TextEditingController(text: '31.3301');
    bool busy = false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlgState) => AlertDialog(
          title: const Text('Deploy Warehouse Chiller to Field'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: serialCtrl, decoration: const InputDecoration(labelText: 'Chiller Serial / Code')),
              const SizedBox(height: 10),
              TextField(controller: outletCtrl, decoration: const InputDecoration(labelText: 'Target Customer / Outlet')),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(child: TextField(controller: latCtrl, decoration: const InputDecoration(labelText: 'Latitude'))),
                  const SizedBox(width: 8),
                  Expanded(child: TextField(controller: lngCtrl, decoration: const InputDecoration(labelText: 'Longitude'))),
                ],
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      final lat = double.tryParse(latCtrl.text.trim());
                      final lng = double.tryParse(lngCtrl.text.trim());
                      if (serialCtrl.text.trim().isEmpty || outletCtrl.text.trim().isEmpty || lat == null || lng == null) {
                        return;
                      }
                      setDlgState(() => busy = true);
                      try {
                        await ApiService.deployWarehouseChiller(
                          chillerCode: serialCtrl.text.trim(),
                          customerName: outletCtrl.text.trim(),
                          branch: (req['branch'] ?? '').toString(),
                          latitude: lat,
                          longitude: lng,
                          requisitionId: (req['id'] ?? '').toString(),
                        );
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (!mounted) return;
                        AppToast.show(context, type: AppToastType.success, message: 'Chiller deployed to ${outletCtrl.text.trim()}!');
                        _loadDashboard();
                      } catch (e) {
                        setDlgState(() => busy = false);
                        if (!mounted) return;
                        AppToast.show(context, type: AppToastType.error, message: e.toString().replaceFirst('Exception: ', ''));
                      }
                    },
              child: const Text('Deploy Now'),
            ),
          ],
        ),
      ),
    );
    serialCtrl.dispose();
    outletCtrl.dispose();
    latCtrl.dispose();
    lngCtrl.dispose();
  }

  Future<void> _showDelegationDialog() async {
    final t = AppTokens.of(context);
    final now = DateTime.now();
    final startCtrl = TextEditingController(text: now.toIso8601String().substring(0, 10));
    final endCtrl = TextEditingController(text: now.add(const Duration(days: 7)).toIso8601String().substring(0, 10));
    final delegateIdCtrl = TextEditingController();
    final reasonCtrl = TextEditingController();
    List<Map<String, dynamic>> agents = [];
    int? selectedDelegateId;
    bool loadingUsers = true;
    bool busy = false;
    String? validationError;

    try {
      final raw = await ApiService.fetchAgents();
      agents = raw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      if (agents.isNotEmpty) {
        final firstId = (agents.first['id'] as num?)?.toInt();
        selectedDelegateId = firstId;
        if (firstId != null) delegateIdCtrl.text = firstId.toString();
      }
    } catch (_) {}
    loadingUsers = false;

    if (!mounted) {
      startCtrl.dispose();
      endCtrl.dispose();
      delegateIdCtrl.dispose();
      reasonCtrl.dispose();
      return;
    }

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlgState) => AlertDialog(
          backgroundColor: t.surfaceElevated,
          title: const Text('Delegate Approvals'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Assign a temporary proxy to act on pending approvals while you are away.',
                  style: t.caption,
                ),
                SizedBox(height: t.spaceMd),
                if (!loadingUsers && agents.isNotEmpty) ...[
                  DropdownButtonFormField<int>(
                    value: selectedDelegateId,
                    decoration: const InputDecoration(labelText: 'Delegate User'),
                    items: agents
                        .where((a) => a['id'] != null)
                        .map((a) {
                          final id = (a['id'] as num).toInt();
                          final name = (a['fullName'] ?? a['username'] ?? 'User #$id').toString();
                          final role = (a['role'] ?? '').toString();
                          return DropdownMenuItem<int>(
                            value: id,
                            child: Text(role.isNotEmpty ? '$name ($role)' : name),
                          );
                        })
                        .toList(),
                    onChanged: (val) {
                      setDlgState(() {
                        selectedDelegateId = val;
                        if (val != null) delegateIdCtrl.text = val.toString();
                      });
                    },
                  ),
                  SizedBox(height: t.spaceSm),
                ],
                TextField(
                  controller: delegateIdCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Delegate User ID',
                    hintText: 'e.g. 2',
                  ),
                ),
                SizedBox(height: t.spaceSm),
                TextField(
                  controller: startCtrl,
                  decoration: const InputDecoration(labelText: 'Start Date (YYYY-MM-DD)'),
                ),
                SizedBox(height: t.spaceSm),
                TextField(
                  controller: endCtrl,
                  decoration: const InputDecoration(labelText: 'End Date (YYYY-MM-DD)'),
                ),
                SizedBox(height: t.spaceSm),
                TextField(
                  controller: reasonCtrl,
                  decoration: const InputDecoration(labelText: 'Reason (Optional)'),
                ),
                if (validationError != null) ...[
                  SizedBox(height: t.spaceSm),
                  Text(
                    validationError!,
                    style: t.caption.copyWith(color: t.danger),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: busy ? null : () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      final uid = int.tryParse(delegateIdCtrl.text.trim()) ?? selectedDelegateId;
                      if (uid == null || uid <= 0) {
                        setDlgState(() => validationError = 'Enter a valid delegate user ID.');
                        return;
                      }
                      if (DateTime.tryParse(startCtrl.text.trim()) == null ||
                          DateTime.tryParse(endCtrl.text.trim()) == null) {
                        setDlgState(() => validationError = 'Use valid YYYY-MM-DD dates.');
                        return;
                      }
                      setDlgState(() {
                        busy = true;
                        validationError = null;
                      });
                      try {
                        await ApiService.createDelegation(
                          delegateUserId: uid,
                          startDate: startCtrl.text.trim(),
                          endDate: endCtrl.text.trim(),
                          reason: reasonCtrl.text.trim(),
                        );
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (!mounted) return;
                        AppToast.show(
                          context,
                          type: AppToastType.success,
                          message: 'Approval delegation created.',
                        );
                        _loadDashboard();
                      } catch (e) {
                        setDlgState(() {
                          busy = false;
                          validationError = e.toString().replaceFirst('Exception: ', '');
                        });
                      }
                    },
              child: Text(busy ? 'Saving...' : 'Save Delegation'),
            ),
          ],
        ),
      ),
    );
    startCtrl.dispose();
    endCtrl.dispose();
    delegateIdCtrl.dispose();
    reasonCtrl.dispose();
  }

  Widget _buildWave2MetricTile(
    AppTokens t, {
    required String label,
    required String value,
    required Color accent,
    required bool isMobile,
  }) {
    return Container(
      width: isMobile ? double.infinity : 170,
      padding: EdgeInsets.all(t.spaceMd),
      decoration: BoxDecoration(
        color: t.surfaceHeader,
        borderRadius: BorderRadius.circular(t.radiusMd),
        border: Border.all(color: t.borderSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: TextStyle(color: t.textSecondary, fontSize: 12, fontWeight: FontWeight.w500),
          ),
          SizedBox(height: t.spaceXs),
          Text(
            value,
            style: TextStyle(color: accent, fontSize: 20, fontWeight: FontWeight.w700),
          ),
        ],
      ),
    );
  }

  Widget _buildInventoryPartsCard(AppTokens t, bool isMobile) {
    final summary = Map<String, dynamic>.from(_inventoryData?['summary'] as Map? ?? {});
    final alerts = (_inventoryData?['summary'] is Map
            ? (_inventoryData!['summary']['lowStockAlerts'] as List? ?? [])
            : [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    final int totalSkus = (summary['totalSkus'] as num?)?.toInt() ?? 0;
    final int warehouseUnits = (summary['warehouseUnits'] as num?)?.toInt() ?? 0;
    final int vanUnits = (summary['vanStockUnits'] as num?)?.toInt() ?? 0;
    final int lowStockCount = (summary['lowStockCount'] as num?)?.toInt() ?? 0;

    return DashboardCard(
      title: 'Inventory & Spare Parts',
      subtitle: 'Tracks branch warehouse stock and technician van kits (thermostats, compressors, LED strips, gaskets) with low-stock alerts.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: t.spaceMd,
            runSpacing: t.spaceMd,
            children: [
              _buildWave2MetricTile(
                t,
                label: 'Tracked SKUs',
                value: '$totalSkus',
                accent: t.accentPrimary,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: 'Warehouse Units',
                value: '$warehouseUnits',
                accent: t.textPrimary,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: 'Van Stock Units',
                value: '$vanUnits',
                accent: t.success,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: 'Low-Stock Alerts',
                value: '$lowStockCount',
                accent: lowStockCount > 0 ? t.danger : t.success,
                isMobile: isMobile,
              ),
            ],
          ),
          if (alerts.isNotEmpty) ...[
            SizedBox(height: t.spaceMd),
            Wrap(
              spacing: t.spaceSm,
              runSpacing: t.spaceSm,
              children: alerts.take(4).map((a) {
                return Chip(
                  avatar: Icon(Icons.warning_amber_rounded, size: 16, color: t.danger),
                  label: Text(
                    '${a['name'] ?? a['partCode']}: ${a['stockQty']}/${a['minThreshold']} (${a['branch'] ?? ''})',
                    style: TextStyle(color: t.textPrimary, fontSize: 12),
                  ),
                  backgroundColor: t.surfaceHeader,
                  side: BorderSide(color: t.danger.withValues(alpha: 0.4)),
                );
              }).toList(),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildCreditAndDsoCard(AppTokens t, bool isMobile) {
    final summary = Map<String, dynamic>.from(_creditData?['summary'] as Map? ?? {});
    final aging = Map<String, dynamic>.from(summary['agingTotals'] as Map? ?? {});
    final double totalOutstanding = (summary['totalOutstanding'] as num?)?.toDouble() ?? 0.0;
    final int creditHoldCount = (summary['creditHoldCount'] as num?)?.toInt() ?? 0;
    final int avgDsoDays = (summary['avgDsoDays'] as num?)?.toInt() ?? 0;
    final double overdue90 = (aging['90+'] as num?)?.toDouble() ?? 0.0;

    return DashboardCard(
      title: 'Credit Limits & DSO Aging',
      subtitle: 'Monitors outlet credit exposure, overdue 0-30 / 31-60 / 61-90 / 90+ aging buckets, and automatic credit holds.',
      child: Wrap(
        spacing: t.spaceMd,
        runSpacing: t.spaceMd,
        children: [
          _buildWave2MetricTile(
            t,
            label: 'Total Outstanding',
            value: '${totalOutstanding.toStringAsFixed(0)} EGP',
            accent: t.accentPrimary,
            isMobile: isMobile,
          ),
          _buildWave2MetricTile(
            t,
            label: 'Average DSO',
            value: '$avgDsoDays days',
            accent: avgDsoDays > 60 ? t.warning : t.success,
            isMobile: isMobile,
          ),
          _buildWave2MetricTile(
            t,
            label: '90+ Days Overdue',
            value: '${overdue90.toStringAsFixed(0)} EGP',
            accent: overdue90 > 0 ? t.danger : t.success,
            isMobile: isMobile,
          ),
          _buildWave2MetricTile(
            t,
            label: 'Accounts on Hold',
            value: '$creditHoldCount',
            accent: creditHoldCount > 0 ? t.danger : t.success,
            isMobile: isMobile,
          ),
        ],
      ),
    );
  }

  // ===========================================================================
  // WAVE 3: SPRINTS 25–27 (CHURN, IOT COLD-CHAIN, MULTI-CURRENCY & L10N)
  // ===========================================================================

  Widget _buildCurrencySelector(AppTokens t) {
    const currencies = ['EGP', 'SAR', 'AED', 'USD'];
    final fxRates = _localizationConfig?['fxRates'];
    num? activeVat;
    if (fxRates is Map && fxRates[_selectedCurrency] is Map) {
      activeVat = fxRates[_selectedCurrency]['vatRate'] as num?;
    } else {
      activeVat = _selectedCurrency == 'EGP'
          ? 14
          : (_selectedCurrency == 'SAR'
              ? 15
              : (_selectedCurrency == 'AED' ? 5 : 0));
    }

    return Container(
      padding: EdgeInsets.symmetric(horizontal: t.spaceSm, vertical: 4),
      decoration: BoxDecoration(
        color: t.surfaceElevated,
        borderRadius: BorderRadius.circular(t.radiusPill),
        border: Border.all(color: t.borderSubtle),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.public_rounded, size: 15, color: t.accentPrimary),
          SizedBox(width: t.spaceXs),
          for (final curr in currencies)
            InkWell(
              borderRadius: BorderRadius.circular(t.radiusPill),
              onTap: () {
                if (_selectedCurrency != curr) {
                  setState(() => _selectedCurrency = curr);
                }
              },
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: _selectedCurrency == curr
                      ? t.accentPrimary.withValues(alpha: 0.18)
                      : Colors.transparent,
                  borderRadius: BorderRadius.circular(t.radiusPill),
                ),
                child: Text(
                  curr,
                  style: t.caption.copyWith(
                    fontWeight: _selectedCurrency == curr ? FontWeight.w700 : FontWeight.w500,
                    color: _selectedCurrency == curr ? t.accentPrimary : t.textSecondary,
                  ),
                ),
              ),
            ),
          if (activeVat != null) ...[
            SizedBox(width: t.spaceXs),
            Text(
              '${AppStrings.tr(context, 'dash_vat')} ${activeVat.toStringAsFixed(0)}%',
              style: t.caption.copyWith(color: t.textMuted, fontSize: 10.5),
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _handleAssignPlaybook(Map<String, dynamic> outlet) async {
    if (_isAssigningPlaybook) return;
    final chillerCode = (outlet['chillerCode'] ?? '').toString();
    if (chillerCode.isEmpty) return;
    final playbookType = (outlet['recommendedPlaybook'] ?? 'retention_visit').toString();
    setState(() => _isAssigningPlaybook = true);
    try {
      await ApiService.assignRetentionPlaybook(
        chillerCode: chillerCode,
        customerName: (outlet['customerName'] ?? '').toString(),
        branch: (outlet['branch'] ?? '').toString(),
        playbookType: playbookType,
        churnRiskScore: outlet['churnRiskScore'] as num?,
        notes: 'Assigned from Predictive Churn & Retention dashboard',
      );
      if (mounted) {
        AppToast.show(
          context,
          message: '${AppStrings.tr(context, 'churn_assigned')}: $chillerCode ($playbookType)',
          type: AppToastType.success,
        );
      }
      await _loadDashboard();
    } catch (e) {
      if (mounted) {
        AppToast.show(
          context,
          message: e.toString().replaceFirst('Exception: ', ''),
          type: AppToastType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _isAssigningPlaybook = false);
    }
  }

  Widget _buildChurnRetentionCard(AppTokens t, bool isMobile) {
    final summary = Map<String, dynamic>.from(_churnData?['summary'] as Map? ?? {});
    final outlets = List<Map<String, dynamic>>.from(
      (_churnData?['outlets'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
    );
    final int criticalCount = (summary['criticalCount'] as num?)?.toInt() ?? 0;
    final int highCount = (summary['highCount'] as num?)?.toInt() ?? 0;
    final double avgRisk = (summary['avgChurnRisk'] as num?)?.toDouble() ?? 0.0;
    final int activePlaybooks = (summary['activePlaybooksCount'] as num?)?.toInt() ?? 0;

    return DashboardCard(
      title: AppStrings.tr(context, 'churn_title'),
      subtitle: AppStrings.tr(context, 'churn_subtitle'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: t.spaceMd,
            runSpacing: t.spaceMd,
            children: [
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'churn_critical'),
                value: '$criticalCount',
                accent: criticalCount > 0 ? t.danger : t.success,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'churn_high'),
                value: '$highCount',
                accent: highCount > 0 ? t.warning : t.success,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'churn_avg_risk'),
                value: '${avgRisk.toStringAsFixed(1)}/100',
                accent: avgRisk >= 50 ? t.warning : t.accentPrimary,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'churn_active_playbooks'),
                value: '$activePlaybooks',
                accent: t.achievement,
                isMobile: isMobile,
              ),
            ],
          ),
          SizedBox(height: t.spaceMd),
          if (outlets.isEmpty)
            Text(AppStrings.tr(context, 'churn_empty'), style: t.caption)
          else
            Column(
              children: outlets.take(5).map((o) {
                final score = (o['churnRiskScore'] as num?)?.toInt() ?? 0;
                final code = (o['chillerCode'] ?? '').toString();
                final cust = (o['customerName'] ?? code).toString();
                final branch = (o['branch'] ?? '').toString();
                final recPlaybook = (o['recommendedPlaybook'] ?? 'retention_visit').toString();
                final activePb = o['activePlaybook'];
                final drivers = List<Map<String, dynamic>>.from(
                  (o['drivers'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
                );
                final scoreColor = score >= 70
                    ? t.danger
                    : (score >= 45 ? t.warning : t.caution);

                return Container(
                  margin: EdgeInsets.only(bottom: t.spaceSm),
                  padding: EdgeInsets.all(t.spaceMd),
                  decoration: BoxDecoration(
                    color: t.canvasBg,
                    borderRadius: BorderRadius.circular(t.radiusMd),
                    border: Border.all(color: t.borderSubtle),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      Container(
                        width: 48,
                        height: 48,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: scoreColor.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(t.radiusSm),
                          border: Border.all(color: scoreColor.withValues(alpha: 0.5)),
                        ),
                        child: Text(
                          '$score',
                          style: t.metricNum.copyWith(color: scoreColor, fontSize: 16),
                        ),
                      ),
                      SizedBox(width: t.spaceMd),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '$cust${branch.isNotEmpty ? ' • $branch' : ''}',
                              style: t.cardTitle,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            SizedBox(height: t.spaceXs),
                            Wrap(
                              spacing: 6,
                              runSpacing: 4,
                              children: drivers.map((d) {
                                final dCode = (d['code'] ?? '').toString();
                                final label = AppStrings.tr(
                                  context,
                                  'driver_$dCode',
                                  fallback: (d['label'] ?? dCode).toString(),
                                );
                                return Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: t.surfaceElevated,
                                    borderRadius: BorderRadius.circular(t.radiusSm),
                                    border: Border.all(color: t.borderSubtle),
                                  ),
                                  child: Text(label, style: t.caption.copyWith(fontSize: 10.5)),
                                );
                              }).toList(),
                            ),
                          ],
                        ),
                      ),
                      SizedBox(width: t.spaceSm),
                      if (activePb is Map)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          decoration: BoxDecoration(
                            color: t.success.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(t.radiusPill),
                          ),
                          child: Text(
                            AppStrings.tr(context, 'churn_assigned'),
                            style: t.caption.copyWith(color: t.success, fontWeight: FontWeight.w700),
                          ),
                        )
                      else
                        FilledButton.tonal(
                          onPressed: _isAssigningPlaybook ? null : () => _handleAssignPlaybook(o),
                          child: Text(
                            AppStrings.tr(
                              context,
                              'playbook_$recPlaybook',
                              fallback: AppStrings.tr(context, 'churn_assign_playbook'),
                            ),
                          ),
                        ),
                    ],
                  ),
                );
              }).toList(),
            ),
        ],
      ),
    );
  }

  Future<void> _handleSimulateIotReading() async {
    if (_isSimulatingIot) return;
    setState(() => _isSimulatingIot = true);
    try {
      final sampleCode = _chillers.isNotEmpty
          ? (_chillers.first['chiller_code'] ?? _chillers.first['chillerCode'] ?? 'CH-IOT-001').toString()
          : 'CH-IOT-001';
      await ApiService.ingestIotTelemetry(
        chillerCode: sampleCode,
        tempC: 4.4,
        doorOpenCount: 4,
        powerOn: true,
      );
      if (mounted) {
        AppToast.show(
          context,
          message: 'Telemetry logged for $sampleCode (4.4 °C, Power ON)',
          type: AppToastType.success,
        );
      }
      await _loadDashboard();
    } catch (e) {
      if (mounted) {
        AppToast.show(
          context,
          message: e.toString().replaceFirst('Exception: ', ''),
          type: AppToastType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _isSimulatingIot = false);
    }
  }

  Widget _buildIotColdChainCard(AppTokens t, bool isMobile) {
    final summary = Map<String, dynamic>.from(_iotAlertsData?['summary'] as Map? ?? {});
    final alerts = List<Map<String, dynamic>>.from(
      (_iotAlertsData?['alerts'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
    );
    final int monitored = (summary['monitoredUnits'] as num?)?.toInt() ?? 0;
    final int critical = (summary['criticalCount'] as num?)?.toInt() ?? 0;
    final int powerOutages = (summary['powerOutageCount'] as num?)?.toInt() ?? 0;
    final num? avgTemp = summary['avgTempC'] as num?;
    final double healthPct = (summary['fleetHealthPct'] as num?)?.toDouble() ?? 100.0;

    return DashboardCard(
      title: AppStrings.tr(context, 'iot_title'),
      subtitle: AppStrings.tr(context, 'iot_subtitle'),
      trailing: OutlinedButton.icon(
        onPressed: _isSimulatingIot ? null : _handleSimulateIotReading,
        icon: Icon(Icons.sensors_rounded, size: 16, color: t.accentPrimary),
        label: Text(AppStrings.tr(context, 'iot_log_test')),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: t.spaceMd,
            runSpacing: t.spaceMd,
            children: [
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'iot_monitored'),
                value: '$monitored',
                accent: t.accentPrimary,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'iot_avg_temp'),
                value: avgTemp != null ? '${avgTemp.toStringAsFixed(1)} °C' : '—',
                accent: (avgTemp != null && avgTemp > 8) ? t.danger : t.success,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'iot_critical_alerts'),
                value: '$critical',
                accent: critical > 0 ? t.danger : t.success,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'iot_power_outages'),
                value: '$powerOutages',
                accent: powerOutages > 0 ? t.danger : t.textPrimary,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'iot_health'),
                value: '${healthPct.toStringAsFixed(1)}%',
                accent: healthPct >= 90 ? t.success : (healthPct >= 75 ? t.warning : t.danger),
                isMobile: isMobile,
              ),
            ],
          ),
          SizedBox(height: t.spaceMd),
          if (alerts.isEmpty)
            Text(AppStrings.tr(context, 'iot_empty'), style: t.caption)
          else
            Column(
              children: alerts.take(5).map((a) {
                final code = (a['chillerCode'] ?? '').toString();
                final cust = (a['customerName'] ?? '').toString();
                final temp = (a['tempC'] as num?)?.toDouble();
                final powerOn = a['powerOn'] != false;
                final doorCount = (a['doorOpenCount'] as num?)?.toInt() ?? 0;
                final sev = (a['severity'] ?? 'warning').toString();
                final sevColor = sev == 'critical' ? t.danger : t.warning;

                return Container(
                  margin: EdgeInsets.only(bottom: t.spaceSm),
                  padding: EdgeInsets.all(t.spaceMd),
                  decoration: BoxDecoration(
                    color: sevColor.withValues(alpha: 0.08),
                    borderRadius: BorderRadius.circular(t.radiusMd),
                    border: Border.all(color: sevColor.withValues(alpha: 0.35)),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        powerOn ? Icons.thermostat_rounded : Icons.power_off_rounded,
                        color: sevColor,
                        size: 22,
                      ),
                      SizedBox(width: t.spaceMd),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              cust.isNotEmpty ? '$code • $cust' : code,
                              style: t.cardTitle,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            SizedBox(height: t.spaceXs),
                            Text(
                              'Temp: ${temp?.toStringAsFixed(1) ?? '-'} °C  •  Power: ${powerOn ? 'ON' : 'OFF'}  •  Doors: $doorCount',
                              style: t.caption,
                            ),
                          ],
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        decoration: BoxDecoration(
                          color: sevColor.withValues(alpha: 0.16),
                          borderRadius: BorderRadius.circular(t.radiusPill),
                        ),
                        child: Text(
                          sev.toUpperCase(),
                          style: t.caption.copyWith(color: sevColor, fontWeight: FontWeight.w700),
                        ),
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
        ],
      ),
    );
  }

  Widget _buildTradePromotionsCard(AppTokens t, bool isMobile) {
    final promoSummary = Map<String, dynamic>.from(_promotionsData?['summary'] as Map? ?? {});
    final roiSummary = Map<String, dynamic>.from(_promotionsRoiData?['summary'] as Map? ?? {});
    final int activeCount = (promoSummary['activeCount'] as num?)?.toInt() ?? 0;
    final int eligibleOrders = (roiSummary['totalEligibleOrders'] as num?)?.toInt() ?? 0;
    final double avgUptakePct = (roiSummary['avgUptakePct'] as num?)?.toDouble() ?? 0.0;
    final double blendedRoiPct = (roiSummary['blendedRoiPct'] as num?)?.toDouble() ?? 0.0;

    return DashboardCard(
      title: 'Trade Promotions & ROI',
      subtitle: 'Tracks active discount and rebate schemes, outlet uptake, POSM compliance, and estimated promotional return.',
      child: Wrap(
        spacing: t.spaceMd,
        runSpacing: t.spaceMd,
        children: [
          _buildWave2MetricTile(
            t,
            label: 'Active Schemes',
            value: '$activeCount',
            accent: t.accentPrimary,
            isMobile: isMobile,
          ),
          _buildWave2MetricTile(
            t,
            label: 'Eligible Orders',
            value: '$eligibleOrders',
            accent: t.textPrimary,
            isMobile: isMobile,
          ),
          _buildWave2MetricTile(
            t,
            label: 'Avg Outlet Uptake',
            value: '${avgUptakePct.toStringAsFixed(1)}%',
            accent: t.achievement,
            isMobile: isMobile,
          ),
          _buildWave2MetricTile(
            t,
            label: 'Blended Promo ROI',
            value: '${blendedRoiPct.toStringAsFixed(1)}%',
            accent: blendedRoiPct >= 100 ? t.success : t.warning,
            isMobile: isMobile,
          ),
        ],
      ),
    );
  }

  Future<void> _handleGenerateReportPack() async {
    if (_isGeneratingReport) return;
    setState(() => _isGeneratingReport = true);
    try {
      final res = await ApiService.generateReportPack(
        mart: _reportDesignerMart,
        format: _reportDesignerFormat,
        language: AppStrings.isArabic(context) ? 'ar' : 'en',
        filters: _selectedBranch != null ? {'branch': _selectedBranch} : null,
      );
      if (!mounted) return;
      setState(() {
        _lastGeneratedReport = res;
        _isGeneratingReport = false;
      });
      AppToast.show(
        context,
        message: 'Generated ${_reportDesignerFormat.toUpperCase()} pack (${res['rowCount'] ?? 0} rows)',
        type: AppToastType.success,
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _isGeneratingReport = false);
      AppToast.show(
        context,
        message: e.toString().replaceFirst('Exception: ', ''),
        type: AppToastType.error,
      );
    }
  }

  Future<void> _handleSaveQuickTemplate() async {
    if (_isGeneratingReport) return;
    setState(() => _isGeneratingReport = true);
    try {
      final marts = List<Map<String, dynamic>>.from(
        (_reportTemplatesData?['marts'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
      );
      final selected = marts.firstWhere(
        (m) => m['id'] == _reportDesignerMart,
        orElse: () => {'columns': ['branch', 'totalYtdRevenue']},
      );
      final cols = List<String>.from((selected['columns'] as List? ?? ['branch']).take(4).map((e) => e.toString()));
      await ApiService.createReportTemplate(
        name: 'Exec Pack (${_reportDesignerMart.replaceAll('_', ' ')})',
        mart: _reportDesignerMart,
        columns: cols,
        filters: _selectedBranch != null ? {'branch': _selectedBranch} : null,
        language: AppStrings.isArabic(context) ? 'ar' : 'en',
      );
      final refreshed = await ApiService.fetchReportTemplates().catchError((_) => <String, dynamic>{});
      if (!mounted) return;
      setState(() {
        if (refreshed.isNotEmpty) _reportTemplatesData = refreshed;
        _isGeneratingReport = false;
      });
      AppToast.show(
        context,
        message: 'Report template saved to Data Lakehouse catalog',
        type: AppToastType.success,
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _isGeneratingReport = false);
      AppToast.show(
        context,
        message: e.toString().replaceFirst('Exception: ', ''),
        type: AppToastType.error,
      );
    }
  }

  Widget _buildReportDesignerCard(AppTokens t, bool isMobile) {
    final templates = List<Map<String, dynamic>>.from(
      (_reportTemplatesData?['templates'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
    );
    final marts = List<Map<String, dynamic>>.from(
      (_reportTemplatesData?['marts'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
    );
    final schedules = List<Map<String, dynamic>>.from(
      (_reportSchedulesData?['schedules'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
    );
    final activeSchedules = schedules.where((s) => s['active'] != false).length;

    const martChoices = [
      ('gold_branch_kpi', 'Branch KPIs'),
      ('gold_rep_productivity', 'Rep 360°'),
      ('silver_chiller_assets', 'Chiller Fleet'),
      ('gold_promo_roi', 'Promo ROI'),
    ];
    const formatChoices = ['html', 'csv', 'json'];

    return DashboardCard(
      title: AppStrings.tr(context, 'reports_title'),
      subtitle: AppStrings.tr(context, 'reports_subtitle'),
      trailing: Wrap(
        spacing: t.spaceSm,
        runSpacing: t.spaceXs,
        children: [
          OutlinedButton.icon(
            onPressed: _isGeneratingReport ? null : _handleSaveQuickTemplate,
            icon: const Icon(Icons.bookmark_add_outlined, size: 16),
            label: Text(AppStrings.tr(context, 'reports_new_template')),
          ),
          FilledButton.icon(
            onPressed: _isGeneratingReport ? null : _handleGenerateReportPack,
            icon: _isGeneratingReport
                ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.picture_as_pdf_outlined, size: 16),
            label: Text(AppStrings.tr(context, 'reports_generate_now')),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: t.spaceMd,
            runSpacing: t.spaceMd,
            children: [
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'reports_templates'),
                value: '${templates.length}',
                accent: t.accentPrimary,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'reports_schedules'),
                value: '$activeSchedules',
                accent: t.success,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'reports_marts'),
                value: '${marts.isNotEmpty ? marts.length : 4}',
                accent: t.achievement,
                isMobile: isMobile,
              ),
            ],
          ),
          SizedBox(height: t.spaceMd),
          Wrap(
            spacing: t.spaceSm,
            runSpacing: t.spaceSm,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              ...martChoices.map((m) {
                final selected = _reportDesignerMart == m.$1;
                return ChoiceChip(
                  label: Text(m.$2),
                  selected: selected,
                  onSelected: (_) => setState(() => _reportDesignerMart = m.$1),
                );
              }),
              const SizedBox(width: 8),
              ...formatChoices.map((fmt) {
                final selected = _reportDesignerFormat == fmt;
                return ChoiceChip(
                  label: Text(fmt.toUpperCase()),
                  selected: selected,
                  onSelected: (_) => setState(() => _reportDesignerFormat = fmt),
                );
              }),
            ],
          ),
          if (_lastGeneratedReport != null) ...[
            SizedBox(height: t.spaceMd),
            Container(
              padding: EdgeInsets.all(t.spaceMd),
              decoration: BoxDecoration(
                color: t.success.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(t.radiusMd),
                border: Border.all(color: t.success.withValues(alpha: 0.35)),
              ),
              child: Row(
                children: [
                  Icon(Icons.check_circle_outline, color: t.success, size: 20),
                  SizedBox(width: t.spaceSm),
                  Expanded(
                    child: Text(
                      'Latest Pack: ${_lastGeneratedReport!['title']} • ${(_lastGeneratedReport!['format'] ?? '').toString().toUpperCase()} • ${_lastGeneratedReport!['rowCount'] ?? 0} rows',
                      style: t.caption.copyWith(color: t.textPrimary, fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (templates.isNotEmpty) ...[
            SizedBox(height: t.spaceMd),
            ...templates.take(3).map((tpl) {
              return Container(
                margin: EdgeInsets.only(bottom: t.spaceXs),
                padding: EdgeInsets.symmetric(horizontal: t.spaceMd, vertical: t.spaceSm),
                decoration: BoxDecoration(
                  color: t.canvasBg,
                  borderRadius: BorderRadius.circular(t.radiusSm),
                  border: Border.all(color: t.borderSubtle),
                ),
                child: Row(
                  children: [
                    Icon(Icons.description_outlined, size: 16, color: t.accentPrimary),
                    SizedBox(width: t.spaceSm),
                    Expanded(
                      child: Text(
                        '${tpl['name'] ?? 'Template'} (${tpl['mart'] ?? ''})',
                        style: t.caption.copyWith(color: t.textPrimary, fontWeight: FontWeight.w600),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Text(
                      (tpl['language'] ?? 'en').toString().toUpperCase(),
                      style: t.caption.copyWith(color: t.accentPrimary, fontWeight: FontWeight.w700),
                    ),
                  ],
                ),
              );
            }),
          ],
        ],
      ),
    );
  }

  Widget _buildEnterpriseSaasCard(AppTokens t, bool isMobile) {
    final tenants = List<Map<String, dynamic>>.from(
      (_enterpriseTenantsData?['tenants'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
    );
    final ssoProviders = List<Map<String, dynamic>>.from(
      (_enterpriseSsoData?['providers'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
    );
    final readiness = _enterpriseReadinessData ?? {};
    final int readinessPct = (readiness['readinessScorePct'] as num?)?.toInt() ?? 0;
    final dryRun = Map<String, dynamic>.from(readiness['dryRun'] as Map? ?? {});
    final int totalDryRunRows = (dryRun['totalRows'] as num?)?.toInt() ?? 0;
    final String engineLabel = (readiness['storageEngine'] ?? 'vercel_blob_or_local_json').toString();
    final checklist = List<Map<String, dynamic>>.from(
      (readiness['checklist'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
    );

    return DashboardCard(
      title: AppStrings.tr(context, 'enterprise_title'),
      subtitle: AppStrings.tr(context, 'enterprise_subtitle'),
      trailing: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: t.accentPrimary.withValues(alpha: 0.14),
          borderRadius: BorderRadius.circular(t.radiusPill),
        ),
        child: Text(
          engineLabel == 'postgresql_postgis' ? 'POSTGRESQL + POSTGIS' : 'JSON/BLOB • PG READY',
          style: t.caption.copyWith(color: t.accentPrimary, fontWeight: FontWeight.w700),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: t.spaceMd,
            runSpacing: t.spaceMd,
            children: [
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'enterprise_tenants'),
                value: '${tenants.length}',
                accent: t.accentPrimary,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'enterprise_sso'),
                value: '${ssoProviders.length}',
                accent: t.achievement,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'enterprise_readiness'),
                value: '$readinessPct%',
                accent: readinessPct >= 80 ? t.success : t.warning,
                isMobile: isMobile,
              ),
              _buildWave2MetricTile(
                t,
                label: AppStrings.tr(context, 'enterprise_dry_run_rows'),
                value: '$totalDryRunRows',
                accent: t.textPrimary,
                isMobile: isMobile,
              ),
            ],
          ),
          if (checklist.isNotEmpty) ...[
            SizedBox(height: t.spaceMd),
            Wrap(
              spacing: t.spaceSm,
              runSpacing: t.spaceSm,
              children: checklist.map((item) {
                final bool passed = item['status'] == 'pass';
                final Color c = passed ? t.success : t.warning;
                return Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: c.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(t.radiusPill),
                    border: Border.all(color: c.withValues(alpha: 0.35)),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        passed ? Icons.verified_rounded : Icons.schedule_rounded,
                        size: 14,
                        color: c,
                      ),
                      const SizedBox(width: 6),
                      Text(
                        (item['label'] ?? '').toString(),
                        style: t.caption.copyWith(color: t.textPrimary, fontWeight: FontWeight.w600),
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
          ],
          if (tenants.isNotEmpty) ...[
            SizedBox(height: t.spaceMd),
            ...tenants.take(3).map((ten) {
              final rls = ten['rlsEnabled'] != false;
              return Container(
                margin: EdgeInsets.only(bottom: t.spaceXs),
                padding: EdgeInsets.symmetric(horizontal: t.spaceMd, vertical: t.spaceSm),
                decoration: BoxDecoration(
                  color: t.canvasBg,
                  borderRadius: BorderRadius.circular(t.radiusSm),
                  border: Border.all(color: t.borderSubtle),
                ),
                child: Row(
                  children: [
                    Icon(Icons.domain_rounded, size: 16, color: t.accentPrimary),
                    SizedBox(width: t.spaceSm),
                    Expanded(
                      child: Text(
                        '${ten['name'] ?? ''} (${ten['countryCode'] ?? 'EG'} • ${ten['currency'] ?? 'EGP'})',
                        style: t.caption.copyWith(color: t.textPrimary, fontWeight: FontWeight.w600),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Text(
                      rls ? 'RLS ON' : 'RLS OFF',
                      style: t.caption.copyWith(
                        color: rls ? t.success : t.warning,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              );
            }),
          ],
        ],
      ),
    );
  }
}

