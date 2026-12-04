import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../services/location_service.dart';
import '../services/storage.dart';
import '../services/url_launcher.dart';
import '../theme/app_tokens.dart';
import '../l10n/app_strings.dart';
import '../widgets/app_feedback.dart';
import 'form_filler_dialog.dart';
import '../widgets/audit_photo_gallery.dart';

Future<void> showCustomer360Drawer(
  BuildContext context, {
  required Map<String, dynamic> chiller,
  double? distanceMeters,
  AppLocation? userPosition,
  VoidCallback? onAuditSubmitted,
}) {
  final isMobile = MediaQuery.of(context).size.width < 600;
  if (isMobile) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => DraggableScrollableSheet(
        initialChildSize: 0.85,
        maxChildSize: 0.95,
        minChildSize: 0.5,
        builder: (_, scrollController) => Container(
          decoration: const BoxDecoration(
            color: Color(0xFF1E293B),
            borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
          ),
          child: Column(
            children: [
              const SizedBox(height: 8),
              Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: Colors.white24,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              const SizedBox(height: 4),
              Expanded(
                child: _Customer360Content(
                  chiller: chiller,
                  distanceMeters: distanceMeters,
                  userPosition: userPosition,
                  onAuditSubmitted: onAuditSubmitted,
                  scrollController: scrollController,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  return showGeneralDialog(
    context: context,
    barrierDismissible: true,
    barrierLabel: 'Close Customer 360',
    barrierColor: Colors.black54,
    transitionDuration: const Duration(milliseconds: 220),
    pageBuilder: (ctx, _, __) {
      return Align(
        alignment: Alignment.centerRight,
        child: Material(
          color: Colors.transparent,
          child: Container(
            width: 440,
            height: double.infinity,
            decoration: BoxDecoration(
              color: const Color(0xFF1E293B),
              border: Border(
                left: BorderSide(color: Colors.cyan.withValues(alpha: 0.35)),
              ),
              boxShadow: const [
                BoxShadow(color: Colors.black54, blurRadius: 24),
              ],
            ),
            child: _Customer360Content(
              chiller: chiller,
              distanceMeters: distanceMeters,
              userPosition: userPosition,
              onAuditSubmitted: onAuditSubmitted,
            ),
          ),
        ),
      );
    },
    transitionBuilder: (ctx, anim, _, child) {
      final curved = CurvedAnimation(parent: anim, curve: Curves.easeOutCubic);
      return SlideTransition(
        position: Tween<Offset>(
          begin: const Offset(1.0, 0.0),
          end: Offset.zero,
        ).animate(curved),
        child: child,
      );
    },
  );
}

class _Customer360Content extends StatefulWidget {
  final Map<String, dynamic> chiller;
  final double? distanceMeters;
  final AppLocation? userPosition;
  final VoidCallback? onAuditSubmitted;
  final ScrollController? scrollController;

  const _Customer360Content({
    required this.chiller,
    this.distanceMeters,
    this.userPosition,
    this.onAuditSubmitted,
    this.scrollController,
  });

  @override
  State<_Customer360Content> createState() => _Customer360ContentState();
}

class _Customer360ContentState extends State<_Customer360Content> {
  bool _isLoading = true;
  String? _error;
  Map<String, dynamic>? _data360;
  bool _showAllAudits = false;
  String? _exportingAuditId;

  Future<void> _exportAuditPdf(dynamic responseId, String chillerCode, String submittedAt) async {
    if (responseId == null) return;
    final idStr = responseId.toString();
    if (_exportingAuditId == idStr) return;
    setState(() => _exportingAuditId = idStr);
    try {
      final html = await ApiService.fetchAuditReportHtml(responseId);
      final safeCode = (chillerCode.isNotEmpty ? chillerCode : idStr).replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '_');
      final safeDate = submittedAt.length >= 10 ? submittedAt.substring(0, 10) : 'report';
      downloadBlob('Audit_${safeCode}_$safeDate.html', html, mimeType: 'text/html;charset=utf-8;');
      if (mounted) {
        AppToast.show(context, type: AppToastType.success, message: 'Visual Audit PDF exported.');
      }
    } catch (e) {
      if (mounted) {
        AppToast.show(
          context,
          type: AppToastType.error,
          message: 'PDF export failed.',
          actionLabel: 'Retry',
          onAction: () => _exportAuditPdf(responseId, chillerCode, submittedAt),
        );
      }
    } finally {
      if (mounted) setState(() => _exportingAuditId = null);
    }
  }
  final Set<String> _expandedAuditDates = {};

  @override
  void initState() {
    super.initState();
    _load360();
  }

  Future<void> _load360() async {
    final targetId = widget.chiller['id'] ?? widget.chiller['chillerCode'];
    if (targetId == null) {
      setState(() {
        _isLoading = false;
        _error = 'Missing chiller identifier.';
      });
      return;
    }
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final res = await ApiService.fetchChiller360(targetId);
      if (mounted) {
        setState(() {
          _data360 = res;
          _isLoading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isLoading = false;
          _error = e.toString().replaceAll('Exception:', '').trim();
        });
      }
    }
  }

  Color _getMarkerColor(String efficiency) {
    final eff = efficiency.trim().toLowerCase();
    if (eff.contains('performing') && !eff.contains('non') && !eff.contains('under')) {
      return const Color(0xFF10B981);
    } else if (eff.contains('non') || eff.contains('under') || eff.contains('critical')) {
      return const Color(0xFFEF4444);
    } else if (eff.contains('zero')) {
      return const Color(0xFFF59E0B);
    }
    return const Color(0xFF6B7280);
  }

  double _toDouble(dynamic val, [double def = 0.0]) {
    if (val == null) return def;
    if (val is num) return val.toDouble();
    return double.tryParse(val.toString()) ?? def;
  }

  String _formatDistance(double meters) {
    if (meters < 1000) return '${meters.round()} m';
    return '${(meters / 1000.0).toStringAsFixed(2)} km';
  }

  String _formatNumber(num val) {
    final rounded = val.round();
    final str = rounded.toString();
    final buf = StringBuffer();
    int count = 0;
    for (int i = str.length - 1; i >= 0; i--) {
      if (str[i] == '-') {
        buf.write('-');
        continue;
      }
      if (count > 0 && count % 3 == 0) buf.write(',');
      buf.write(str[i]);
      count++;
    }
    return buf.toString().split('').reversed.join();
  }

  void _openGoogleMaps(double lat, double lng) {
    final String url;
    if (widget.userPosition != null) {
      url = 'https://www.google.com/maps/dir/?api=1&origin=${widget.userPosition!.latitude},${widget.userPosition!.longitude}&destination=$lat,$lng';
    } else {
      url = 'https://www.google.com/maps/dir/?api=1&destination=$lat,$lng';
    }
    openExternalUrl(url);
  }

  void _openAuditForm(Map<String, dynamic> chiller) {
    showDialog(
      context: context,
      builder: (fCtx) => FormFillerDialog(
        chiller: chiller,
        onSubmitted: () {
          _load360();
          widget.onAuditSubmitted?.call();
        },
      ),
    );
  }

  Future<void> _openCollectPaymentDialog(Map<String, dynamic> chiller) async {
    final chillerCode = (chiller['chillerCode'] ?? '').toString().trim();
    final customerCode = (chiller['customerCode'] ?? chillerCode).toString().trim();
    final customerName = (chiller['customerName'] ?? chillerCode).toString().trim();

    List<Map<String, dynamic>> openInvoices = [];
    try {
      final invRes = await ApiService.fetchInvoices(chillerCode: chillerCode);
      openInvoices = (invRes['invoices'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .where((inv) => inv['status'] != 'paid' && _toDouble(inv['remainingAmount']) > 0)
          .toList();
    } catch (_) {
      openInvoices = [];
    }

    if (!mounted) return;

    String? selectedInvoiceId = openInvoices.isNotEmpty ? openInvoices.first['id']?.toString() : null;
    String paymentMethod = 'cash';
    final amountController = TextEditingController(
      text: openInvoices.isNotEmpty ? _toDouble(openInvoices.first['remainingAmount']).toStringAsFixed(2) : '',
    );
    final chequeNoController = TextEditingController();
    final bankNameController = TextEditingController();
    final maturityController = TextEditingController(
      text: DateTime.now().add(const Duration(days: 30)).toIso8601String().substring(0, 10),
    );
    final notesController = TextEditingController();
    bool isSubmitting = false;
    String? dialogError;

    await showDialog(
      context: context,
      builder: (dCtx) {
        return StatefulBuilder(
          builder: (ctx, setDialogState) {
            final isCheque = paymentMethod == 'cheque';
            return AlertDialog(
              backgroundColor: const Color(0xFF1E293B),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              title: Row(
                children: [
                  const Icon(Icons.payments_outlined, color: Color(0xFF10B981), size: 22),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Collect Payment', style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold)),
                        Text('$customerName ($chillerCode)', style: const TextStyle(color: Colors.white60, fontSize: 11)),
                      ],
                    ),
                  ),
                ],
              ),
              content: SizedBox(
                width: 400,
                child: SingleChildScrollView(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (dialogError != null)
                        Container(
                          margin: const EdgeInsets.only(bottom: 10),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEF4444).withValues(alpha: 0.15),
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: const Color(0xFFEF4444)),
                          ),
                          child: Text(dialogError!, style: const TextStyle(color: Colors.white, fontSize: 12)),
                        ),
                      DropdownButtonFormField<String?>(
                        value: selectedInvoiceId,
                        isExpanded: true,
                        dropdownColor: const Color(0xFF0F172A),
                        style: const TextStyle(color: Colors.white, fontSize: 12),
                        decoration: const InputDecoration(
                          labelText: 'Open Invoice (Optional — FIFO if none)',
                          labelStyle: TextStyle(color: Colors.white60, fontSize: 12),
                          isDense: true,
                          border: OutlineInputBorder(),
                        ),
                        items: [
                          const DropdownMenuItem<String?>(
                            value: null,
                            child: Text('Auto-Allocate FIFO (Oldest Open Invoice)'),
                          ),
                          ...openInvoices.map((inv) {
                            final invId = inv['id']?.toString();
                            final invNum = inv['invoiceNumber']?.toString() ?? invId ?? '';
                            final rem = _toDouble(inv['remainingAmount']).toStringAsFixed(2);
                            return DropdownMenuItem<String?>(
                              value: invId,
                              child: Text('$invNum — Due: $rem EGP', overflow: TextOverflow.ellipsis),
                            );
                          }),
                        ],
                        onChanged: (val) {
                          setDialogState(() {
                            selectedInvoiceId = val;
                            if (val != null) {
                              final picked = openInvoices.where((i) => i['id']?.toString() == val).toList();
                              if (picked.isNotEmpty) {
                                amountController.text = _toDouble(picked.first['remainingAmount']).toStringAsFixed(2);
                              }
                            }
                          });
                        },
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: amountController,
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        style: const TextStyle(color: Colors.white, fontSize: 13),
                        decoration: const InputDecoration(
                          labelText: 'Collection Amount (EGP)',
                          labelStyle: TextStyle(color: Colors.white60, fontSize: 12),
                          isDense: true,
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 10),
                      DropdownButtonFormField<String>(
                        value: paymentMethod,
                        dropdownColor: const Color(0xFF0F172A),
                        style: const TextStyle(color: Colors.white, fontSize: 13),
                        decoration: const InputDecoration(
                          labelText: 'Payment Method',
                          labelStyle: TextStyle(color: Colors.white60, fontSize: 12),
                          isDense: true,
                          border: OutlineInputBorder(),
                        ),
                        items: const [
                          DropdownMenuItem(value: 'cash', child: Text('Cash')),
                          DropdownMenuItem(value: 'cheque', child: Text('Cheque / PDC')),
                          DropdownMenuItem(value: 'bank_transfer', child: Text('Bank Transfer')),
                        ],
                        onChanged: (val) {
                          if (val != null) setDialogState(() => paymentMethod = val);
                        },
                      ),
                      if (isCheque) ...[
                        const SizedBox(height: 10),
                        TextField(
                          controller: chequeNoController,
                          style: const TextStyle(color: Colors.white, fontSize: 13),
                          decoration: const InputDecoration(
                            labelText: 'Cheque Number *',
                            labelStyle: TextStyle(color: Colors.white60, fontSize: 12),
                            isDense: true,
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          controller: bankNameController,
                          style: const TextStyle(color: Colors.white, fontSize: 13),
                          decoration: const InputDecoration(
                            labelText: 'Bank Name *',
                            labelStyle: TextStyle(color: Colors.white60, fontSize: 12),
                            hintText: 'e.g. CIB Egypt, NBE, QNB',
                            hintStyle: TextStyle(color: Colors.white30, fontSize: 12),
                            isDense: true,
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          controller: maturityController,
                          style: const TextStyle(color: Colors.white, fontSize: 13),
                          decoration: const InputDecoration(
                            labelText: 'Maturity Date (YYYY-MM-DD) *',
                            labelStyle: TextStyle(color: Colors.white60, fontSize: 12),
                            isDense: true,
                            border: OutlineInputBorder(),
                          ),
                        ),
                      ],
                      const SizedBox(height: 10),
                      TextField(
                        controller: notesController,
                        style: const TextStyle(color: Colors.white, fontSize: 13),
                        decoration: const InputDecoration(
                          labelText: 'Notes (Optional)',
                          labelStyle: TextStyle(color: Colors.white60, fontSize: 12),
                          isDense: true,
                          border: OutlineInputBorder(),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              actions: [
                TextButton(
                  onPressed: isSubmitting ? null : () => Navigator.of(dCtx).pop(),
                  child: const Text('Cancel', style: TextStyle(color: Colors.white60)),
                ),
                ElevatedButton.icon(
                  onPressed: isSubmitting
                      ? null
                      : () async {
                          final amt = double.tryParse(amountController.text.trim()) ?? 0;
                          if (amt <= 0) {
                            setDialogState(() => dialogError = 'Enter a valid positive amount.');
                            return;
                          }
                          if (isCheque &&
                              (chequeNoController.text.trim().isEmpty ||
                                  bankNameController.text.trim().isEmpty ||
                                  maturityController.text.trim().isEmpty)) {
                            setDialogState(() => dialogError = 'Cheque number, bank name, and maturity date are required.');
                            return;
                          }
                          setDialogState(() {
                            isSubmitting = true;
                            dialogError = null;
                          });
                          try {
                            final res = await ApiService.recordCollection(
                              chillerCode: chillerCode,
                              customerCode: customerCode,
                              customerName: customerName,
                              amount: amt,
                              paymentMethod: paymentMethod,
                              invoiceId: selectedInvoiceId,
                              chequeNumber: isCheque ? chequeNoController.text.trim() : null,
                              bankName: isCheque ? bankNameController.text.trim() : null,
                              maturityDate: isCheque ? maturityController.text.trim() : null,
                              notes: notesController.text.trim(),
                            );
                            final receipt = res['collection']?['receiptNumber']?.toString() ?? 'Recorded';
                            if (dCtx.mounted) Navigator.of(dCtx).pop();
                            if (mounted) {
                              _load360();
                              AppToast.show(
                                context,
                                type: AppToastType.success,
                                message: isCheque
                                    ? 'PDC Cheque recorded (Pending) — Receipt $receipt'
                                    : 'Payment of ${amt.toStringAsFixed(2)} EGP collected — Receipt $receipt',
                              );
                            }
                          } catch (e) {
                            setDialogState(() {
                              isSubmitting = false;
                              dialogError = e.toString().replaceFirst('Exception: ', '');
                            });
                          }
                        },
                  icon: isSubmitting
                      ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.black))
                      : const Icon(Icons.check_circle_outline, size: 16, color: Colors.black),
                  label: Text(
                    isSubmitting ? 'Saving...' : 'Confirm Collection',
                    style: const TextStyle(color: Colors.black, fontWeight: FontWeight.bold),
                  ),
                  style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF10B981)),
                ),
              ],
            );
          },
        );
      },
    );

    amountController.dispose();
    chequeNoController.dispose();
    bankNameController.dispose();
    maturityController.dispose();
    notesController.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final Map<String, dynamic> chiller = _data360?['chiller'] is Map
        ? Map<String, dynamic>.from(_data360!['chiller'])
        : widget.chiller;
    final rawData = chiller['rawData'] is Map ? Map<String, dynamic>.from(chiller['rawData']) : <String, dynamic>{};

    final String code = (chiller['chillerCode'] ?? 'N/A').toString();
    final String customerName = (chiller['customerName'] ?? 'N/A').toString();
    final String branch = (chiller['branch'] ?? 'N/A').toString();
    final String efficiency = (chiller['efficiency'] ?? 'N/A').toString();
    final String customerType = (chiller['customerType'] ?? 'N/A').toString();
    final String status = (chiller['chillerStatus'] ?? 'N/A').toString();
    final String condition = (chiller['condition'] ?? rawData['Condiiton'] ?? rawData['Condition'] ?? 'N/A').toString();
    final String chillerType = (chiller['chillerType'] ?? rawData['Chiller Type'] ?? 'N/A').toString();
    final String serial = (rawData['Serial Number'] ?? 'N/A').toString();
    final String assignedRep = (chiller['assignedAgentName'] ?? rawData['SR Name'] ?? 'Unassigned').toString();
    final double lat = _toDouble(chiller['latitude'], 30.0444);
    final double lng = _toDouble(chiller['longitude'], 31.2357);

    final String visitStatus = (chiller['visitStatus'] ?? 'not_visited').toString();
    final bool isReopened = visitStatus == 'reopened';
    final bool isAccepted = visitStatus == 'accepted';
    final bool isSubmitted = visitStatus == 'submitted';

    final Color effColor = _getMarkerColor(efficiency);

    return Column(
      children: [
        // A. Sticky Header
        Container(
          padding: const EdgeInsets.fromLTRB(16, 14, 12, 12),
          decoration: const BoxDecoration(
            color: Color(0xFF0F172A),
            border: Border(bottom: BorderSide(color: Colors.white12)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: effColor.withValues(alpha: 0.2),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Icon(Icons.ac_unit, color: effColor, size: 22),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          customerName,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.bold,
                            fontSize: 16,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '$code • $branch',
                          style: const TextStyle(color: Colors.white70, fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close, color: Colors.white70),
                    onPressed: () => Navigator.of(context).pop(),
                    tooltip: 'Close',
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  if (isAccepted)
                    _buildBadge('✅ Verified', const Color(0xFF10B981))
                  else if (isSubmitted)
                    _buildBadge('⏳ Submitted', const Color(0xFF06B6D4))
                  else if (isReopened)
                    _buildBadge('⚠️ Re-opened', const Color(0xFFF97316))
                  else
                    _buildBadge('⭕ Not Visited', Colors.white54),
                  _buildBadge(efficiency, effColor),
                  _buildBadge(customerType, const Color(0xFF06B6D4)),
                  if (widget.distanceMeters != null)
                    _buildBadge('📍 ${_formatDistance(widget.distanceMeters!)}', const Color(0xFF38BDF8)),
                ],
              ),
            ],
          ),
        ),

        // Scrollable Body
        Expanded(
          child: SingleChildScrollView(
            controller: widget.scrollController,
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (_error != null)
                  Container(
                    margin: const EdgeInsets.only(bottom: 14),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: const Color(0xFFEF4444).withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: const Color(0xFFEF4444)),
                    ),
                    child: Row(
                      children: [
                        const Icon(Icons.error_outline, color: Color(0xFFEF4444), size: 18),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(_error!, style: const TextStyle(color: Colors.white, fontSize: 12)),
                        ),
                        TextButton(
                          onPressed: _load360,
                          child: const Text('Retry', style: TextStyle(color: Colors.cyanAccent)),
                        ),
                      ],
                    ),
                  ),

                // B. Next Best Action (NBA) Guided Selling Card
                if (_isLoading)
                  _buildSkeletonBox(height: 92)
                else if (_data360?['nextBestAction'] is Map)
                  _buildNbaCard(Map<String, dynamic>.from(_data360!['nextBestAction']), chiller),
                const SizedBox(height: 16),

                // C. Chiller Asset Metadata & GPS Card
                _buildMetadataCard(
                  status: status,
                  condition: condition,
                  chillerType: chillerType,
                  efficiency: efficiency,
                  serial: serial,
                  assignedRep: assignedRep,
                  lat: lat,
                  lng: lng,
                ),
                const SizedBox(height: 16),

                // D. Jan-Dec Invoice Trend & Summary
                if (_isLoading)
                  _buildSkeletonBox(height: 160)
                else if (_data360?['invoiceSummary'] is Map)
                  _buildInvoiceSection(Map<String, dynamic>.from(_data360!['invoiceSummary'])),
                const SizedBox(height: 16),

                // E. Recent Visit Audit History
                if (_isLoading)
                  _buildSkeletonBox(height: 110)
                else
                  _buildVisitHistorySection(
                    (_data360?['visitHistory'] as List<dynamic>?) ?? [],
                  ),
                const SizedBox(height: 12),

                // Collapsible All Row Attributes
                Container(
                  decoration: BoxDecoration(
                    color: const Color(0xFF0F172A),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: Colors.white12),
                  ),
                  child: Theme(
                    data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                    child: ExpansionTile(
                      title: Text(
                        'All Row Attributes (${rawData.length} Columns)',
                        style: const TextStyle(color: Color(0xFF06B6D4), fontWeight: FontWeight.bold, fontSize: 13),
                      ),
                      iconColor: Colors.cyan,
                      collapsedIconColor: Colors.white54,
                      childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
                      children: rawData.entries.map((entry) {
                        return Padding(
                          padding: const EdgeInsets.symmetric(vertical: 4),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              SizedBox(
                                width: 150,
                                child: Text(
                                  entry.key,
                                  style: const TextStyle(color: Colors.white60, fontSize: 11, fontWeight: FontWeight.w600),
                                ),
                              ),
                              Expanded(
                                child: Text(
                                  entry.value?.toString() ?? '-',
                                  style: const TextStyle(color: Colors.white, fontSize: 11),
                                ),
                              ),
                            ],
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),

        // F. Sticky Footer
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          decoration: const BoxDecoration(
            color: Color(0xFF0F172A),
            border: Border(top: BorderSide(color: Colors.white12)),
          ),
          child: Row(
            children: [
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: () => _openAuditForm(chiller),
                  icon: Icon(
                    isReopened
                        ? Icons.replay
                        : isAccepted
                            ? Icons.verified
                            : Icons.assignment_turned_in,
                    size: 18,
                    color: Colors.black,
                  ),
                  label: Text(
                    isReopened
                        ? 'Resubmit Visit Audit'
                        : isAccepted
                            ? 'Update Audit Form'
                            : 'Complete Visit (Fill Form)',
                    style: const TextStyle(color: Colors.black, fontWeight: FontWeight.bold, fontSize: 13),
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: isAccepted
                        ? const Color(0xFF10B981)
                        : isReopened
                            ? const Color(0xFFF97316)
                            : const Color(0xFF06B6D4),
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton.icon(
                onPressed: () => _openCollectPaymentDialog(chiller),
                icon: const Icon(Icons.payments_outlined, color: Color(0xFF10B981), size: 17),
                label: Text(AppStrings.tr(context, 'field_collect_payment'), style: const TextStyle(color: Color(0xFF10B981), fontWeight: FontWeight.bold, fontSize: 12)),
                style: OutlinedButton.styleFrom(
                  side: const BorderSide(color: Color(0xFF10B981)),
                  padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 12),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton.icon(
                onPressed: () => _openGoogleMaps(lat, lng),
                icon: const Icon(Icons.directions, color: Color(0xFF4285F4), size: 18),
                label: const Text('Maps', style: TextStyle(color: Color(0xFF4285F4), fontWeight: FontWeight.bold)),
                style: OutlinedButton.styleFrom(
                  side: const BorderSide(color: Color(0xFF4285F4)),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                ),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
          child: Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => _openRtvReturnDialog(chiller),
                  icon: const Icon(Icons.assignment_return_outlined, color: Color(0xFFF59E0B), size: 16),
                  label: Text(AppStrings.tr(context, 'field_returns_rtv'), style: const TextStyle(color: Color(0xFFF59E0B), fontWeight: FontWeight.bold, fontSize: 12)),
                  style: OutlinedButton.styleFrom(
                    side: const BorderSide(color: Color(0xFFF59E0B)),
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => _openNoOrderDialog(chiller),
                  icon: const Icon(Icons.store_mall_directory_outlined, color: Color(0xFFEF4444), size: 16),
                  label: Text(AppStrings.tr(context, 'field_no_order'), style: const TextStyle(color: Color(0xFFEF4444), fontWeight: FontWeight.bold, fontSize: 12)),
                  style: OutlinedButton.styleFrom(
                    side: const BorderSide(color: Color(0xFFEF4444)),
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Future<void> _openRtvReturnDialog(Map<String, dynamic> chiller) async {
    final code = (chiller['chiller_code'] ?? chiller['chillerCode'] ?? '').toString().trim();
    final name = (chiller['customer_name'] ?? chiller['customerName'] ?? code).toString().trim();
    final skuCtrl = TextEditingController(text: 'BEV-COLA-330');
    final qtyCtrl = TextEditingController(text: '1');
    String uom = 'pack';
    String reason = 'expired';
    String condition = 'bad';
    bool saving = false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          backgroundColor: const Color(0xFF111C33),
          title: Text(AppStrings.tr(context, 'field_returns_rtv'), style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold)),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: skuCtrl, style: const TextStyle(color: Colors.white), decoration: const InputDecoration(labelText: 'SKU Code', labelStyle: TextStyle(color: Colors.white70))),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(child: TextField(controller: qtyCtrl, keyboardType: TextInputType.number, style: const TextStyle(color: Colors.white), decoration: const InputDecoration(labelText: 'Qty', labelStyle: TextStyle(color: Colors.white70)))),
                  const SizedBox(width: 8),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      value: uom,
                      dropdownColor: const Color(0xFF111C33),
                      style: const TextStyle(color: Colors.white),
                      items: const [
                        DropdownMenuItem(value: 'piece', child: Text('Piece')),
                        DropdownMenuItem(value: 'pack', child: Text('Pack')),
                        DropdownMenuItem(value: 'case', child: Text('Case')),
                      ],
                      onChanged: (v) => setDlg(() => uom = v ?? 'pack'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                value: reason,
                dropdownColor: const Color(0xFF111C33),
                style: const TextStyle(color: Colors.white),
                decoration: const InputDecoration(labelText: 'Return Reason', labelStyle: TextStyle(color: Colors.white70)),
                items: const [
                  DropdownMenuItem(value: 'expired', child: Text('Expired (Quarantine)')),
                  DropdownMenuItem(value: 'damaged', child: Text('Damaged (Quarantine)')),
                  DropdownMenuItem(value: 'good_return', child: Text('Good Return')),
                ],
                onChanged: (v) => setDlg(() {
                  reason = v ?? 'expired';
                  condition = reason == 'good_return' ? 'good' : 'bad';
                }),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: saving ? null : () => Navigator.of(ctx).pop(), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: saving ? null : () async {
                final qty = int.tryParse(qtyCtrl.text.trim()) ?? 0;
                if (qty <= 0 || skuCtrl.text.trim().isEmpty) return;
                setDlg(() => saving = true);
                try {
                  final res = await ApiService.submitSalesReturn(
                    chillerCode: code,
                    customerName: name,
                    items: [{'skuCode': skuCtrl.text.trim(), 'uom': uom, 'qty': qty, 'reasonCode': reason, 'stockCondition': condition}],
                  );
                  if (ctx.mounted) Navigator.of(ctx).pop();
                  if (mounted) {
                    final cn = res['creditNote']?['creditNoteNumber']?.toString() ?? 'Recorded';
                    AppToast.show(context, message: 'RTV Credit Note $cn created', type: AppToastType.success);
                  }
                } catch (e) {
                  setDlg(() => saving = false);
                  if (mounted) AppToast.show(context, message: e.toString().replaceFirst('Exception: ', ''), type: AppToastType.error);
                }
              },
              child: Text(saving ? 'Saving...' : 'Submit RTV'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openNoOrderDialog(Map<String, dynamic> chiller) async {
    final code = (chiller['chiller_code'] ?? chiller['chillerCode'] ?? '').toString().trim();
    final name = (chiller['customer_name'] ?? chiller['customerName'] ?? code).toString().trim();
    String reason = 'shop_closed';
    final notesCtrl = TextEditingController();
    bool saving = false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          backgroundColor: const Color(0xFF111C33),
          title: Text(AppStrings.tr(context, 'field_no_order'), style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold)),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                value: reason,
                dropdownColor: const Color(0xFF111C33),
                style: const TextStyle(color: Colors.white),
                decoration: const InputDecoration(labelText: 'Reason', labelStyle: TextStyle(color: Colors.white70)),
                items: const [
                  DropdownMenuItem(value: 'shop_closed', child: Text('Shop Closed')),
                  DropdownMenuItem(value: 'owner_absent', child: Text('Owner Absent')),
                  DropdownMenuItem(value: 'overstocked', child: Text('Overstocked')),
                  DropdownMenuItem(value: 'price_objection', child: Text('Price Objection')),
                ],
                onChanged: (v) => setDlg(() => reason = v ?? 'shop_closed'),
              ),
              const SizedBox(height: 8),
              TextField(controller: notesCtrl, style: const TextStyle(color: Colors.white), decoration: const InputDecoration(labelText: 'Notes (optional)', labelStyle: TextStyle(color: Colors.white70))),
            ],
          ),
          actions: [
            TextButton(onPressed: saving ? null : () => Navigator.of(ctx).pop(), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: saving ? null : () async {
                setDlg(() => saving = true);
                try {
                  await ApiService.logNoOrder(
                    chillerCode: code,
                    customerName: name,
                    reasonCode: reason,
                    notes: notesCtrl.text.trim().isEmpty ? null : notesCtrl.text.trim(),
                    qrCodeScanned: code,
                  );
                  if (ctx.mounted) Navigator.of(ctx).pop();
                  if (mounted) AppToast.show(context, message: 'No-Order visit logged ($reason)', type: AppToastType.success);
                } catch (e) {
                  setDlg(() => saving = false);
                  if (mounted) AppToast.show(context, message: e.toString().replaceFirst('Exception: ', ''), type: AppToastType.error);
                }
              },
              child: Text(saving ? 'Saving...' : 'Log No-Order'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildBadge(String text, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        border: Border.all(color: color.withValues(alpha: 0.45)),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(text, style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.bold)),
    );
  }

  Widget _buildSkeletonBox({required double height}) {
    return Container(
      height: height,
      width: double.infinity,
      decoration: BoxDecoration(
        color: const Color(0xFF0F172A),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.white12),
      ),
      child: const Center(
        child: SizedBox(
          width: 20,
          height: 20,
          child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFF06B6D4)),
        ),
      ),
    );
  }

  Widget _buildNbaCard(Map<String, dynamic> nba, Map<String, dynamic> chiller) {
    final String priority = (nba['priority'] ?? 'low').toString().toLowerCase();
    final String actionCode = (nba['actionCode'] ?? '').toString();
    final Color severityColor = actionCode == 'reopened_audit'
        ? const Color(0xFFF97316)
        : priority == 'high'
            ? const Color(0xFFEF4444)
            : priority == 'medium'
                ? const Color(0xFF06B6D4)
                : const Color(0xFF10B981);

    return Container(
      decoration: BoxDecoration(
        color: severityColor.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: severityColor, width: 1.5),
      ),
      child: IntrinsicHeight(
        child: Row(
          children: [
            Container(
              width: 4,
              decoration: BoxDecoration(
                color: severityColor,
                borderRadius: const BorderRadius.only(
                  topLeft: Radius.circular(10),
                  bottomLeft: Radius.circular(10),
                ),
              ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          priority == 'high' ? Icons.warning_amber_rounded : Icons.auto_awesome,
                          color: severityColor,
                          size: 14,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          'NEXT BEST ACTION',
                          style: TextStyle(
                            color: severityColor,
                            fontSize: 10,
                            fontWeight: FontWeight.bold,
                            letterSpacing: 0.8,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      (nba['title'] ?? 'Review Account').toString(),
                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 14),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      (nba['reason'] ?? '').toString(),
                      style: const TextStyle(color: Colors.white70, fontSize: 12),
                    ),
                    const SizedBox(height: 8),
                    InkWell(
                      onTap: () => _openAuditForm(chiller),
                      child: Text(
                        '${nba['suggestedAction'] ?? 'Take Action'} →',
                        style: TextStyle(color: severityColor, fontWeight: FontWeight.bold, fontSize: 12),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildMetadataCard({
    required String status,
    required String condition,
    required String chillerType,
    required String efficiency,
    required String serial,
    required String assignedRep,
    required double lat,
    required double lng,
  }) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFF0F172A),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.white12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Asset Metadata & GPS', style: TextStyle(color: Color(0xFF06B6D4), fontWeight: FontWeight.bold, fontSize: 13)),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(child: _metaItem('Chiller Status', status)),
              Expanded(child: _metaItem('Condition', condition)),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: _metaItem('Chiller Type', chillerType)),
              Expanded(child: _metaItem('Month Ach. Status', efficiency)),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: _metaItem('Serial / Asset ID', serial)),
              Expanded(child: _metaItem('Assigned Rep', assignedRep)),
            ],
          ),
          const Divider(color: Colors.white12, height: 20),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  'GPS: ${lat.toStringAsFixed(4)}, ${lng.toStringAsFixed(4)}',
                  style: const TextStyle(color: Colors.white70, fontSize: 12),
                ),
              ),
              ElevatedButton.icon(
                onPressed: () => _openGoogleMaps(lat, lng),
                icon: const Icon(Icons.navigation_rounded, size: 15, color: Colors.white),
                label: const Text('Directions', style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold)),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF4285F4),
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  minimumSize: Size.zero,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _metaItem(String label, String value) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(color: Colors.white38, fontSize: 10, fontWeight: FontWeight.w600)),
        const SizedBox(height: 2),
        Text(value.isEmpty ? '-' : value, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
      ],
    );
  }

  Widget _buildInvoiceSection(Map<String, dynamic> summary) {
    final List<dynamic> months = (summary['months'] as List<dynamic>?) ?? [];
    final double ytd = _toDouble(summary['ytd'], 0.0);
    final double avg = _toDouble(summary['avgPerMonth'], 0.0);
    final double? deltaPct = summary['latestMonthDeltaPct'] != null ? _toDouble(summary['latestMonthDeltaPct']) : null;
    final String? comparedMonthsLabel = summary['comparedMonthsLabel']?.toString();

    double maxAmt = 0.0;
    for (final m in months) {
      final a = _toDouble((m as Map)['amount'], 0.0);
      if (a > maxAmt) maxAmt = a;
    }

    int lastNonZeroIdx = -1;
    for (int i = months.length - 1; i >= 0; i--) {
      if (_toDouble((months[i] as Map)['amount'], 0.0) > 0) {
        lastNonZeroIdx = i;
        break;
      }
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text('Jan–Dec Invoice Trend', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 13)),
            _buildBadge('YTD: ${_formatNumber(ytd)}', const Color(0xFF06B6D4)),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(child: _statBox('YTD Total', _formatNumber(ytd), Colors.white)),
            const SizedBox(width: 8),
            Expanded(child: _statBox('Avg / Month', _formatNumber(avg), const Color(0xFF06B6D4))),
            const SizedBox(width: 8),
            Expanded(
              child: _statBox(
                'MoM Change',
                deltaPct == null ? 'N/A' : '${deltaPct >= 0 ? '+' : ''}${deltaPct.toStringAsFixed(1)}%',
                deltaPct == null
                    ? Colors.white38
                    : deltaPct >= 0
                        ? const Color(0xFF10B981)
                        : const Color(0xFFEF4444),
                subLabel: (deltaPct != null && comparedMonthsLabel != null && comparedMonthsLabel.isNotEmpty)
                    ? comparedMonthsLabel
                    : null,
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        if (maxAmt <= 0)
          Container(
            height: 48,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: const Color(0xFF0F172A),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: Colors.white12),
            ),
            child: const Text(
              'No Jan–Dec invoice history available for this record.',
              style: TextStyle(color: Colors.white38, fontSize: 12),
            ),
          )
        else
          Container(
            height: 108,
            padding: const EdgeInsets.fromLTRB(10, 12, 10, 8),
            decoration: BoxDecoration(
              color: const Color(0xFF0F172A),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: Colors.white12),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: List.generate(months.length, (i) {
                final m = months[i] as Map;
                final double amt = _toDouble(m['amount'], 0.0);
                final String label = (m['month'] ?? '').toString();
                final double ratio = maxAmt > 0 ? (amt / maxAmt) : 0.0;
                final bool isPeak = amt > 0 && amt == maxAmt;
                final bool isDrop = i == lastNonZeroIdx && deltaPct != null && deltaPct <= -20;

                final Color barColor = amt <= 0
                    ? Colors.white12
                    : isDrop
                        ? const Color(0xFFEF4444)
                        : isPeak
                            ? const Color(0xFF10B981)
                            : const Color(0xFF06B6D4);

                return Expanded(
                  child: Tooltip(
                    message: '$label: ${_formatNumber(amt)}',
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        Container(
                          height: math.max(4.0, ratio * 64.0),
                          margin: const EdgeInsets.symmetric(horizontal: 2),
                          decoration: BoxDecoration(
                            color: barColor,
                            borderRadius: BorderRadius.circular(3),
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          label.isNotEmpty ? label.substring(0, 1) : '',
                          style: const TextStyle(color: Colors.white54, fontSize: 9),
                        ),
                      ],
                    ),
                  ),
                );
              }),
            ),
          ),
      ],
    );
  }

  Widget _statBox(String label, String value, Color valueColor, {String? subLabel}) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: const Color(0xFF0F172A),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: Colors.white12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(color: Colors.white54, fontSize: 10)),
          const SizedBox(height: 2),
          Row(
            children: [
              Text(value, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: valueColor, fontWeight: FontWeight.bold, fontSize: 13)),
              if (subLabel != null && subLabel.isNotEmpty) ...[
                const SizedBox(width: 5),
                Flexible(
                  child: Text(
                    subLabel,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.white54, fontSize: 10, fontWeight: FontWeight.w500),
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildAuditCard(Map audit) {
    final String st = (audit['status'] ?? 'submitted').toString();
    final Color dotColor = st == 'accepted'
        ? const Color(0xFF10B981)
        : st == 'reopened'
            ? const Color(0xFFF97316)
            : const Color(0xFF06B6D4);
    final String submittedAt = (audit['submittedAt'] ?? '').toString();
    final String shortDate = submittedAt.length >= 10 ? submittedAt.substring(0, 10) : submittedAt;
    final String feedback = (audit['adminFeedback'] ?? '').toString();
    final List<dynamic> attachments = (audit['attachments'] is List)
        ? List<dynamic>.from(audit['attachments'] as List)
        : const <dynamic>[];
    final auditId = audit['id'];
    final chillerCodeStr = (widget.chiller['chillerCode'] ?? widget.chiller['chiller_code'] ?? '').toString();

    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: const Color(0xFF0F172A),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: Colors.white12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  '${audit['formTitle'] ?? 'Visit Audit'} • $shortDate',
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600, fontSize: 12),
                ),
              ),
              _buildBadge(st.toUpperCase(), dotColor),
              if (auditId != null)
                IconButton(
                  icon: _exportingAuditId == auditId.toString()
                      ? SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: AppTokens.of(context).accentPrimary))
                      : Icon(Icons.picture_as_pdf_outlined, size: 18, color: AppTokens.of(context).accentPrimary),
                  tooltip: 'Export Visual Audit PDF',
                  constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
                  onPressed: _exportingAuditId == auditId.toString()
                      ? null
                      : () => _exportAuditPdf(auditId, chillerCodeStr, submittedAt),
                ),
            ],
          ),
          if ((audit['agentName'] ?? '').toString().isNotEmpty) ...[
            const SizedBox(height: 4),
            Text('By: ${audit['agentName']}', style: const TextStyle(color: Colors.white54, fontSize: 11)),
          ],
          if (attachments.isNotEmpty) ...[
            const SizedBox(height: 8),
            AuditPhotoGallery(
              columns: 3,
              photos: attachments.map((att) => AuditPhotoItem.fromAttachment(
                att,
                fallbackTimestamp: submittedAt,
                fallbackAgentName: audit['agentName']?.toString(),
                fallbackChillerCode: (widget.chiller['chillerCode'] ?? widget.chiller['chiller_code'])?.toString(),
                fallbackLat: (audit['checkInLat'] ?? audit['check_in_lat'] ?? audit['agentLat']) is num ? ((audit['checkInLat'] ?? audit['check_in_lat'] ?? audit['agentLat']) as num).toDouble() : null,
                fallbackLng: (audit['checkInLng'] ?? audit['check_in_lng'] ?? audit['agentLng']) is num ? ((audit['checkInLng'] ?? audit['check_in_lng'] ?? audit['agentLng']) as num).toDouble() : null,
                checkInDistanceM: (audit['checkInDistanceM'] ?? audit['check_in_distance_m']) is num ? ((audit['checkInDistanceM'] ?? audit['check_in_distance_m']) as num).toInt() : null,
                geofenceVerified: (audit['geofenceVerified'] ?? audit['geofence_verified']) is bool ? (audit['geofenceVerified'] ?? audit['geofence_verified']) as bool : null,
              )).toList(),
            ),
          ],
          if (st == 'reopened' && feedback.isNotEmpty) ...[
            const SizedBox(height: 6),
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: const Color(0xFFF97316).withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(6),
                border: Border.all(color: const Color(0xFFF97316).withValues(alpha: 0.6)),
              ),
              child: Text('Feedback: $feedback', style: const TextStyle(color: Color(0xFFF97316), fontSize: 11)),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildVisitHistorySection(List<dynamic> history) {
    // Group audits by shortDate (preserving newest-first order) so >3 same-day audits collapse
    final Map<String, List<Map>> groupedByDate = {};
    final List<String> dateOrder = [];
    for (final item in history) {
      final audit = item as Map;
      final String submittedAt = (audit['submittedAt'] ?? '').toString();
      final String shortDate = submittedAt.length >= 10 ? submittedAt.substring(0, 10) : (submittedAt.isEmpty ? 'Unknown' : submittedAt);
      if (!groupedByDate.containsKey(shortDate)) {
        groupedByDate[shortDate] = [];
        dateOrder.add(shortDate);
      }
      groupedByDate[shortDate]!.add(audit);
    }

    // Build display entries: either a single audit Map or a collapsed date-group Map
    final List<Map<String, dynamic>> entries = [];
    for (final dateKey in dateOrder) {
      final items = groupedByDate[dateKey]!;
      if (items.length > 3) {
        entries.add({'isGroup': true, 'date': dateKey, 'items': items});
      } else {
        for (final audit in items) {
          entries.add({'isGroup': false, 'audit': audit});
        }
      }
    }

    final visibleEntries = _showAllAudits ? entries : entries.take(5).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Row(
              children: [
                const Text('Recent Visit Audits', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 13)),
                const SizedBox(width: 8),
                _buildBadge('${history.length}', const Color(0xFF06B6D4)),
              ],
            ),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (history.isNotEmpty && (history.first is Map) && (history.first as Map)['id'] != null)
                  OutlinedButton.icon(
                    onPressed: _exportingAuditId == (history.first as Map)['id'].toString()
                        ? null
                        : () {
                            final latest = history.first as Map;
                            final code = (widget.chiller['chillerCode'] ?? widget.chiller['chiller_code'] ?? '').toString();
                            _exportAuditPdf(latest['id'], code, (latest['submittedAt'] ?? '').toString());
                          },
                    icon: _exportingAuditId == (history.first as Map)['id'].toString()
                        ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.picture_as_pdf_outlined, size: 15),
                    label: Text(_exportingAuditId == (history.first as Map)['id'].toString() ? 'Generating PDF...' : 'Export Visual Audit PDF', style: const TextStyle(fontSize: 11)),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTokens.of(context).accentPrimary,
                      side: BorderSide(color: AppTokens.of(context).accentPrimary.withValues(alpha: 0.6)),
                      minimumSize: const Size(0, 36),
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                      tapTargetSize: MaterialTapTargetSize.padded,
                    ),
                  ),
                if (entries.length > 5)
                  TextButton(
                    onPressed: () => setState(() => _showAllAudits = !_showAllAudits),
                    child: Text(_showAllAudits ? 'Show less' : 'Show all (${history.length})', style: const TextStyle(color: Colors.cyanAccent, fontSize: 11)),
                  ),
              ],
            ),
          ],
        ),
        const SizedBox(height: 8),
        if (history.isEmpty)
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFF0F172A),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: Colors.white12),
            ),
            child: const Row(
              children: [
                Icon(Icons.history, color: Colors.white38, size: 18),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    "No visit audits recorded yet. Tap 'Complete Visit' below to log the first audit.",
                    style: TextStyle(color: Colors.white54, fontSize: 12),
                  ),
                ),
              ],
            ),
          )
        else
          ...visibleEntries.map((entry) {
            if (entry['isGroup'] != true) {
              return _buildAuditCard(entry['audit'] as Map);
            }
            final String dateKey = entry['date'] as String;
            final List<Map> groupItems = entry['items'] as List<Map>;
            final bool isExpanded = _expandedAuditDates.contains(dateKey);

            return Container(
              margin: const EdgeInsets.only(bottom: 8),
              decoration: BoxDecoration(
                color: const Color(0xFF0F172A),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: Colors.white12),
              ),
              child: Column(
                children: [
                  InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: () => setState(() {
                      if (isExpanded) {
                        _expandedAuditDates.remove(dateKey);
                      } else {
                        _expandedAuditDates.add(dateKey);
                      }
                    }),
                    child: Padding(
                      padding: const EdgeInsets.all(10),
                      child: Row(
                        children: [
                          const Icon(Icons.layers_outlined, color: Color(0xFF06B6D4), size: 16),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              '$dateKey • ${groupItems.length} visit audits',
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600, fontSize: 12),
                            ),
                          ),
                          _buildBadge('${groupItems.length}x', const Color(0xFF06B6D4)),
                          const SizedBox(width: 6),
                          Icon(
                            isExpanded ? Icons.expand_less : Icons.expand_more,
                            color: Colors.white54,
                            size: 18,
                          ),
                        ],
                      ),
                    ),
                  ),
                  if (isExpanded)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(10, 0, 10, 4),
                      child: Column(
                        children: groupItems.map(_buildAuditCard).toList(),
                      ),
                    ),
                ],
              ),
            );
          }),
      ],
    );
  }
}
