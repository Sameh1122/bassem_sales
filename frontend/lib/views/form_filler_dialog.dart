import 'dart:convert';
import 'dart:typed_data';
import 'dart:ui' as ui;
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:file_picker/file_picker.dart';
import '../services/api_service.dart';
import '../services/location_service.dart';
import '../services/offline_sync_service.dart';
import '../l10n/app_strings.dart';
import '../widgets/app_feedback.dart';
import '../widgets/geofence_pill.dart';

class FormFillerDialog extends StatefulWidget {
  final Map<String, dynamic> chiller;
  final VoidCallback onSubmitted;

  const FormFillerDialog({
    super.key,
    required this.chiller,
    required this.onSubmitted,
  });

  @override
  State<FormFillerDialog> createState() => _FormFillerDialogState();
}

class _FormFillerDialogState extends State<FormFillerDialog> {
  final _formKey = GlobalKey<FormState>();
  final Map<String, GlobalKey> _fieldKeys = {};
  bool _attemptedSubmit = false;
  bool _isLoadingForms = true;
  bool _isSubmitting = false;
  List<Map<String, dynamic>> _forms = [];
  Map<String, dynamic>? _selectedForm;

  // Form answer states keyed by field ID
  final Map<String, dynamic> _answers = {};
  final Map<String, TextEditingController> _textControllers = {};
  final List<String> _attachmentUrls = [];
  final Map<String, Map<String, dynamic>> _attachmentMeta = {};
  bool _isUploadingAttachment = false;
  double? _checkInLat;
  double? _checkInLng;
  double? _distanceMeters;
  bool _isLocatingGps = true;

  // Wave A (SPR-32): Multi-SKU Governed Catalog Cart & Server-Locked Pricing
  bool _orderSectionExpanded = false;
  bool _captureOrder = false;
  List<Map<String, dynamic>> _catalogSkus = [];
  bool _isLoadingCatalog = false;
  bool _isQuotingCart = false;
  bool _isLoadingLastOrder = false;
  Map<String, dynamic>? _liveQuote;
  String? _orderErrorBanner;
  String _selectedChannel = 'traditional_trade';
  final List<Map<String, dynamic>> _cartLines = [];
  final TextEditingController _oosSkusController = TextEditingController();
  final TextEditingController _promoNotesController = TextEditingController();
  bool _posmCompliant = true;

  @override
  void initState() {
    super.initState();
    _loadAvailableForms();
    _loadCatalogSkus();
    _acquireGps();
  }

  Future<void> _loadCatalogSkus() async {
    if (mounted) setState(() => _isLoadingCatalog = true);
    try {
      final skus = await ApiService.fetchCatalogSkus();
      if (mounted) {
        setState(() {
          _catalogSkus = skus;
          _isLoadingCatalog = false;
          if (_cartLines.isEmpty && _catalogSkus.isNotEmpty) {
            _cartLines.add({
              'skuCode': _catalogSkus.first['skuCode']?.toString() ?? '',
              'uom': 'case',
              'qty': 1,
            });
          }
        });
      }
    } catch (_) {
      if (mounted) setState(() => _isLoadingCatalog = false);
    }
  }

  Future<void> _refreshLiveQuote() async {
    final validItems = _cartLines
        .where((l) => (l['skuCode']?.toString() ?? '').isNotEmpty && ((l['qty'] as int?) ?? 0) > 0)
        .map((l) => {
              'skuCode': l['skuCode'].toString(),
              'uom': l['uom']?.toString() ?? 'case',
              'qty': (l['qty'] as int?) ?? 1,
            })
        .toList();
    if (validItems.isEmpty) {
      if (mounted) setState(() => _liveQuote = null);
      return;
    }
    if (mounted) setState(() => _isQuotingCart = true);
    try {
      final quote = await ApiService.quoteOrderCart(
        channel: _selectedChannel,
        branch: widget.chiller['branch']?.toString(),
        items: validItems,
        posmCompliant: _posmCompliant,
      );
      if (mounted) {
        setState(() {
          _liveQuote = quote;
          _isQuotingCart = false;
          _orderErrorBanner = null;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isQuotingCart = false;
          _orderErrorBanner = e.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  Future<void> _repeatLastOrder() async {
    final chillerCode = (widget.chiller['chillerCode'] ?? '').toString().trim();
    if (chillerCode.isEmpty) return;
    setState(() {
      _isLoadingLastOrder = true;
      _orderErrorBanner = null;
    });
    try {
      final res = await ApiService.fetchOrders(chillerCode: chillerCode);
      final orders = (res['orders'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (orders.isEmpty) {
        if (mounted) {
          setState(() => _isLoadingLastOrder = false);
          AppToast.show(context, type: AppToastType.warning, message: 'No previous orders found for this outlet.');
        }
        return;
      }
      final lastOrder = orders.first;
      final rawItems = (lastOrder['items'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .where((it) => it['isFoc'] != true && (it['skuCode']?.toString() ?? '').isNotEmpty)
          .toList();
      if (rawItems.isEmpty) {
        if (mounted) {
          setState(() => _isLoadingLastOrder = false);
          AppToast.show(context, type: AppToastType.warning, message: 'Last order had no repeatable SKU lines.');
        }
        return;
      }
      if (mounted) {
        setState(() {
          _captureOrder = true;
          _orderSectionExpanded = true;
          _cartLines
            ..clear()
            ..addAll(rawItems.map((it) => {
                  'skuCode': it['skuCode'].toString(),
                  'uom': (it['uom']?.toString() ?? 'case').toLowerCase(),
                  'qty': (it['qty'] is num) ? (it['qty'] as num).toInt().clamp(1, 9999) : 1,
                }));
          _isLoadingLastOrder = false;
        });
        await _refreshLiveQuote();
        if (mounted) {
          AppToast.show(context, type: AppToastType.success, message: 'Loaded ${_cartLines.length} line(s) from last order.');
        }
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isLoadingLastOrder = false;
          _orderErrorBanner = e.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  Future<void> _acquireGps() async {
    if (mounted) setState(() => _isLocatingGps = true);
    try {
      final loc = await getCurrentUserLocation();
      final rawLat = widget.chiller['latitude'];
      final rawLng = widget.chiller['longitude'];
      final cLat = rawLat is num ? rawLat.toDouble() : double.tryParse(rawLat?.toString() ?? '');
      final cLng = rawLng is num ? rawLng.toDouble() : double.tryParse(rawLng?.toString() ?? '');
      double? dist;
      if (cLat != null && cLng != null && !(cLat == 0 && cLng == 0)) {
        dist = GeofenceCheckInPill.calculateDistanceMeters(loc.latitude, loc.longitude, cLat, cLng);
      }
      if (mounted) {
        setState(() {
          _checkInLat = loc.latitude;
          _checkInLng = loc.longitude;
          _distanceMeters = dist;
          _isLocatingGps = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _isLocatingGps = false);
    }
  }

  @override
  void dispose() {
    for (var controller in _textControllers.values) {
      controller.dispose();
    }
    _oosSkusController.dispose();
    _promoNotesController.dispose();
    super.dispose();
  }

  Future<void> _loadAvailableForms() async {
    setState(() => _isLoadingForms = true);
    try {
      final forms = await ApiService.fetchForms();
      if (mounted) {
        setState(() {
          _forms = forms;
          _isLoadingForms = false;
          if (_forms.isNotEmpty) {
            _selectForm(_forms.first);
          }
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isLoadingForms = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to load forms: $e'), backgroundColor: Colors.redAccent),
        );
      }
    }
  }

  void _selectForm(Map<String, dynamic> form) {
    setState(() {
      _selectedForm = form;
      _answers.clear();
      _textControllers.clear();
      _fieldKeys.clear();
      _attachmentUrls.clear();

      final fields = List<Map<String, dynamic>>.from(form['fields'] ?? []);
      for (var f in fields) {
        final id = f['id']?.toString() ?? '';
        final type = f['type']?.toString() ?? 'text';
        if (type == 'text') {
          _textControllers[id] = TextEditingController();
        } else if (type == 'choose') {
          final options = List<String>.from(f['options'] ?? []);
          _answers[id] = options.isNotEmpty ? options.first : '';
        }
      }
    });
  }

  Future<Uint8List> _optimizeImageBytes(Uint8List originalBytes, String extension) async {
    final ext = extension.toLowerCase();
    // Non-image files (like PDF)
    if (ext == 'pdf') {
      if (originalBytes.lengthInBytes > 3.0 * 1024 * 1024) {
        throw Exception('PDF document exceeds maximum upload limit of 3.0 MB');
      }
      return originalBytes;
    }

    // If image is already compact (< 800 KB), no downscaling needed
    if (originalBytes.lengthInBytes <= 800 * 1024) {
      return originalBytes;
    }

    try {
      // Decode and downscale to max 1280px width
      final codec = await ui.instantiateImageCodec(
        originalBytes,
        targetWidth: 1280,
      );
      final frame = await codec.getNextFrame();
      final byteData = await frame.image.toByteData(format: ui.ImageByteFormat.png);
      if (byteData != null) {
        final resized = byteData.buffer.asUint8List();
        if (resized.lengthInBytes < originalBytes.lengthInBytes) {
          return resized;
        }
      }
    } catch (_) {
      // Fallback: check if original is within safe boundary
      if (originalBytes.lengthInBytes > 3.0 * 1024 * 1024) {
        throw Exception('Image is too large for upload (exceeds 3.0 MB). Please select a smaller photo.');
      }
    }
    return originalBytes;
  }

  Future<void> _pickAndUploadAttachment() async {
    try {
      final result = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['jpg', 'png', 'jpeg', 'webp', 'pdf'],
        withData: true,
      );

      if (result == null || result.files.isEmpty) return;
      final file = result.files.first;
      if (file.bytes == null) {
        throw Exception('Could not read file data from device');
      }

      setState(() => _isUploadingAttachment = true);

      final ext = file.extension?.toLowerCase() ?? 'jpg';
      final optimizedBytes = await _optimizeImageBytes(file.bytes!, ext);

      // Verify payload boundary (Base64 expands by 33%, keeping JSON well under Vercel's 4.5 MB gateway limit)
      if (optimizedBytes.lengthInBytes > 3.0 * 1024 * 1024) {
        throw Exception('File is too large for cloud upload (maximum 3.0 MB)');
      }

      final mimeType = ext == 'pdf' ? 'application/pdf' : (ext == 'png' ? 'image/png' : 'image/jpeg');
      final base64Str = 'data:$mimeType;base64,${base64Encode(optimizedBytes)}';

      final url = await ApiService.uploadAttachment(
        base64Data: base64Str,
        filename: file.name,
      );

      if (mounted) {
        final chillerCode = (widget.chiller['chillerCode'] ?? '').toString();
        final agentName = (ApiService.currentUser?['name'] ?? ApiService.currentUser?['username'] ?? 'Field Rep').toString();
        setState(() {
          _attachmentUrls.add(url);
          _attachmentMeta[url] = {
            'url': url,
            'filename': file.name,
            'watermark': {
              'capturedAt': DateTime.now().toUtc().toIso8601String(),
              if (_checkInLat != null) 'lat': _checkInLat,
              if (_checkInLng != null) 'lng': _checkInLng,
              'agentName': agentName,
              if (chillerCode.isNotEmpty) 'chillerCode': chillerCode,
            },
          };
          _isUploadingAttachment = false;
        });
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Attachment uploaded successfully'), backgroundColor: Color(0xFF10B981)),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isUploadingAttachment = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Attachment upload failed: $e'), backgroundColor: Colors.redAccent),
        );
      }
    }
  }

  void _scrollToField(String fieldId) {
    final ctx = _fieldKeys[fieldId]?.currentContext;
    if (ctx != null) {
      Scrollable.ensureVisible(
        ctx,
        duration: const Duration(milliseconds: 280),
        curve: Curves.easeOutCubic,
        alignment: 0.15,
      );
    }
  }

  Future<void> _submitForm() async {
    if (_selectedForm == null) return;
    setState(() => _attemptedSubmit = true);
    final isFormValid = _formKey.currentState?.validate() ?? true;

    final fields = List<Map<String, dynamic>>.from(_selectedForm!['fields'] ?? []);
    final Map<String, dynamic> finalAnswers = {};

    // Validate required fields and auto-scroll to first invalid field
    for (var f in fields) {
      final id = f['id']?.toString() ?? '';
      final label = f['label']?.toString() ?? 'Field';
      final isRequired = f['required'] == true;
      final type = f['type']?.toString() ?? 'text';

      if (type == 'text') {
        final val = _textControllers[id]?.text.trim() ?? '';
        if (isRequired && val.isEmpty) {
          _scrollToField(id);
          AppToast.show(context, type: AppToastType.warning, message: 'Please fill required field: $label');
          return;
        }
        finalAnswers[id] = val;
      } else if (type == 'choose') {
        final val = _answers[id]?.toString().trim() ?? '';
        if (isRequired && val.isEmpty) {
          _scrollToField(id);
          AppToast.show(context, type: AppToastType.warning, message: 'Please select an option for: $label');
          return;
        }
        finalAnswers[id] = val;
      } else if (type == 'attachments') {
        if (isRequired && _attachmentUrls.isEmpty) {
          _scrollToField(id);
          AppToast.show(context, type: AppToastType.warning, message: 'Please attach at least one photo for: $label');
          return;
        }
        finalAnswers[id] = _attachmentUrls;
      }
    }

    if (!isFormValid) {
      if (fields.isNotEmpty) {
        _scrollToField(fields.first['id']?.toString() ?? '');
      }
      AppToast.show(context, type: AppToastType.warning, message: 'Please fix the highlighted fields before submitting.');
      return;
    }

    setState(() => _isSubmitting = true);

    try {
      final chillerCode = (widget.chiller['chillerCode'] ?? '').toString();
      final customerName = (widget.chiller['customerName'] ?? '').toString();
      final formId = _selectedForm!['id'] is int ? _selectedForm!['id'] as int : (int.tryParse(_selectedForm!['id'].toString()) ?? 0);

      final structuredAttachments = _attachmentUrls.map((u) => _attachmentMeta[u] ?? u).toList();
      await ApiService.submitFormResponse(
        formId: formId,
        chillerCode: chillerCode,
        customerName: customerName,
        answers: finalAnswers,
        attachments: structuredAttachments,
        checkInLat: _checkInLat,
        checkInLng: _checkInLng,
      );

      if (_captureOrder) {
        final oosList = _oosSkusController.text
            .split(',')
            .map((e) => e.trim())
            .where((e) => e.isNotEmpty)
            .toList();
        final items = _cartLines
            .where((l) => (l['skuCode']?.toString() ?? '').trim().isNotEmpty && ((l['qty'] as int?) ?? 0) > 0)
            .map((l) => <String, dynamic>{
                  'skuCode': l['skuCode'].toString().trim(),
                  'uom': (l['uom']?.toString() ?? 'case').toLowerCase(),
                  'qty': (l['qty'] as int?) ?? 1,
                })
            .toList();
        try {
          await ApiService.submitOrder(
            chillerCode: chillerCode,
            customerCode: widget.chiller['customerCode']?.toString(),
            customerName: customerName,
            branch: widget.chiller['branch']?.toString(),
            channel: _selectedChannel,
            items: items,
            oosSkus: oosList,
            posmCompliant: _posmCompliant,
            promoNotes: _promoNotesController.text.trim(),
          );
        } catch (orderErr) {
          final msg = orderErr.toString().replaceFirst('Exception: ', '');
          final orderErrLower = orderErr.toString().toLowerCase();
          final isBusinessErr = msg.contains('CREDIT_HOLD_BLOCKED') ||
              msg.contains('INSUFFICIENT_VAN_STOCK') ||
              orderErrLower.contains('409') ||
              orderErrLower.contains('400') ||
              orderErrLower.contains('403') ||
              orderErrLower.contains('422');
          final isOrderNetworkErr = !isBusinessErr &&
              (orderErrLower.contains('socket') ||
                  orderErrLower.contains('clientexception') ||
                  orderErrLower.contains('failed host') ||
                  orderErrLower.contains('xmlhttprequest') ||
                  orderErrLower.contains('network') ||
                  orderErrLower.contains('failed to fetch') ||
                  orderErrLower.contains('timeout') ||
                  !OfflineSyncService.instance.isOnline);
          if (isOrderNetworkErr) {
            // Sprint 39 (v7.2): never lose the cart - queue the order for background sync.
            await OfflineSyncService.instance.enqueueOrder(
              chillerCode: chillerCode,
              customerName: customerName,
              items: items,
              customerCode: widget.chiller['customerCode']?.toString(),
              branch: widget.chiller['branch']?.toString(),
              channel: _selectedChannel,
              posmCompliant: _posmCompliant,
              notes: _promoNotesController.text.trim(),
            );
            OfflineSyncService.instance.setOnline(false);
            if (mounted) {
              setState(() => _isSubmitting = false);
              Navigator.of(context).pop();
              widget.onSubmitted();
              AppToast.show(
                context,
                type: AppToastType.warning,
                message: AppStrings.tr(context, 'field_order_saved_offline'),
              );
            }
            return;
          }
          if (mounted) {
            setState(() {
              _isSubmitting = false;
              _orderSectionExpanded = true;
              _orderErrorBanner = msg;
            });
            AppToast.show(
              context,
              type: AppToastType.error,
              message: msg.contains('CREDIT_HOLD_BLOCKED')
                  ? '${AppStrings.tr(context, 'field_order_blocked_credit')}: $msg'
                  : '${AppStrings.tr(context, 'field_order_failed')}: $msg',
            );
          }
          return;
        }
      }

      OfflineSyncService.instance.setOnline(true);
      if (mounted) {
        setState(() => _isSubmitting = false);
        Navigator.of(context).pop();
        widget.onSubmitted();
        AppToast.show(context, type: AppToastType.success, message: AppStrings.tr(context, 'field_visit_submitted'));
      }
    } catch (e) {
      final errStr = e.toString().toLowerCase();
      final isNetworkErr = errStr.contains('socket') || errStr.contains('clientexception') || errStr.contains('failed host') || errStr.contains('xmlhttprequest') || errStr.contains('network') || errStr.contains('failed to fetch') || !OfflineSyncService.instance.isOnline;
      if (isNetworkErr) {
        final chillerCode = (widget.chiller['chillerCode'] ?? '').toString();
        final customerName = (widget.chiller['customerName'] ?? '').toString();
        final formId = _selectedForm!['id'] is int ? _selectedForm!['id'] as int : (int.tryParse(_selectedForm!['id'].toString()) ?? 0);
        final structuredAttachments = _attachmentUrls.map((u) => _attachmentMeta[u] ?? u).toList();
        await OfflineSyncService.instance.enqueueFormResponse(
          formId: formId,
          chillerCode: chillerCode,
          customerName: customerName,
          answers: finalAnswers,
          attachments: structuredAttachments,
          checkInLat: _checkInLat,
          checkInLng: _checkInLng,
          checkInDistanceM: _distanceMeters?.round(),
          geofenceVerified: _distanceMeters != null ? _distanceMeters! <= 100 : null,
        );
        OfflineSyncService.instance.setOnline(false);
        if (mounted) {
          setState(() => _isSubmitting = false);
          Navigator.of(context).pop();
          widget.onSubmitted();
          AppToast.show(context, type: AppToastType.warning, message: AppStrings.tr(context, 'field_visit_saved_offline'));
        }
      } else if (mounted) {
        setState(() => _isSubmitting = false);
        AppToast.show(context, type: AppToastType.error, message: '${AppStrings.tr(context, 'field_visit_failed')}: $e', actionLabel: AppStrings.tr(context, 'field_retry'), onAction: _submitForm);
      }
    }
  }

  Widget _buildOrderCaptureSection() {
    final quoteItems = (_liveQuote?['items'] as List<dynamic>? ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();

    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFF0F172A),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: _orderErrorBanner != null
              ? const Color(0xFFEF4444)
              : (_captureOrder ? const Color(0xFF06B6D4) : Colors.white12),
        ),
      ),
      child: Column(
        children: [
          InkWell(
            onTap: () {
              setState(() => _orderSectionExpanded = !_orderSectionExpanded);
              if (_orderSectionExpanded && _captureOrder && _liveQuote == null) {
                _refreshLiveQuote();
              }
            },
            borderRadius: BorderRadius.circular(10),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              child: Row(
                children: [
                  const Icon(Icons.shopping_cart_checkout, color: Color(0xFF06B6D4), size: 18),
                  const SizedBox(width: 8),
                  const Expanded(
                    child: Text(
                      'In-Visit Order Cart (Server-Locked Pricing)',
                      style: TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600),
                    ),
                  ),
                  Switch(
                    value: _captureOrder,
                    activeColor: const Color(0xFF06B6D4),
                    onChanged: (v) {
                      setState(() {
                        _captureOrder = v;
                        if (v) _orderSectionExpanded = true;
                      });
                      if (v) _refreshLiveQuote();
                    },
                  ),
                  Icon(
                    _orderSectionExpanded ? Icons.expand_less : Icons.expand_more,
                    color: Colors.white60,
                  ),
                ],
              ),
            ),
          ),
          if (_orderSectionExpanded) ...[
            const Divider(color: Colors.white12, height: 1),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (_orderErrorBanner != null)
                    Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEF4444).withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: const Color(0xFFEF4444)),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(Icons.gpp_bad, color: Color(0xFFEF4444), size: 18),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              _orderErrorBanner!,
                              style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w500),
                            ),
                          ),
                          IconButton(
                            padding: EdgeInsets.zero,
                            constraints: const BoxConstraints(),
                            icon: const Icon(Icons.close, color: Colors.white70, size: 16),
                            onPressed: () => setState(() => _orderErrorBanner = null),
                          ),
                        ],
                      ),
                    ),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          value: _selectedChannel,
                          dropdownColor: const Color(0xFF1E293B),
                          style: const TextStyle(color: Colors.white, fontSize: 12),
                          decoration: const InputDecoration(
                            labelText: 'Price Channel',
                            labelStyle: TextStyle(color: Colors.white60, fontSize: 11),
                            isDense: true,
                            border: OutlineInputBorder(),
                          ),
                          items: [
                            DropdownMenuItem(value: 'traditional_trade', child: Text(AppStrings.tr(context, 'field_channel_traditional'))),
                            DropdownMenuItem(value: 'modern_trade', child: Text(AppStrings.tr(context, 'field_channel_modern'))),
                            DropdownMenuItem(value: 'horeca', child: Text(AppStrings.tr(context, 'field_channel_horeca'))),
                            DropdownMenuItem(value: 'wholesale', child: Text(AppStrings.tr(context, 'field_channel_wholesale'))),
                          ],
                          onChanged: (val) {
                            if (val == null) return;
                            setState(() {
                              _selectedChannel = val;
                              _captureOrder = true;
                            });
                            _refreshLiveQuote();
                          },
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton.icon(
                        onPressed: _isLoadingLastOrder ? null : _repeatLastOrder,
                        icon: _isLoadingLastOrder
                            ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2))
                            : const Icon(Icons.replay, size: 15, color: Color(0xFF38BDF8)),
                        label: Text(AppStrings.tr(context, 'field_repeat_last'), style: TextStyle(fontSize: 11, color: Color(0xFF38BDF8))),
                        style: OutlinedButton.styleFrom(
                          side: const BorderSide(color: Color(0xFF38BDF8)),
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  if (_isLoadingCatalog)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 8),
                      child: LinearProgressIndicator(color: Color(0xFF06B6D4)),
                    )
                  else ...[
                    ...List.generate(_cartLines.length, (idx) {
                      final line = _cartLines[idx];
                      final selectedSku = line['skuCode']?.toString() ?? '';
                      final selectedUom = line['uom']?.toString() ?? 'case';
                      final qty = (line['qty'] as int?) ?? 1;
                      final skuCodes = _catalogSkus.map((s) => s['skuCode']?.toString() ?? '').toList();
                      final dropdownVal = skuCodes.contains(selectedSku)
                          ? selectedSku
                          : (skuCodes.isNotEmpty ? skuCodes.first : null);

                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Row(
                          children: [
                            Expanded(
                              flex: 3,
                              child: DropdownButtonFormField<String>(
                                value: dropdownVal,
                                isExpanded: true,
                                dropdownColor: const Color(0xFF1E293B),
                                style: const TextStyle(color: Colors.white, fontSize: 12),
                                decoration: const InputDecoration(
                                  labelText: 'SKU',
                                  labelStyle: TextStyle(color: Colors.white60, fontSize: 11),
                                  isDense: true,
                                  border: OutlineInputBorder(),
                                ),
                                items: _catalogSkus.map((sku) {
                                  final code = sku['skuCode']?.toString() ?? '';
                                  final name = sku['nameEn']?.toString() ?? sku['name']?.toString() ?? code;
                                  return DropdownMenuItem<String>(
                                    value: code,
                                    child: Text('$code — $name', overflow: TextOverflow.ellipsis),
                                  );
                                }).toList(),
                                onChanged: (val) {
                                  if (val == null) return;
                                  setState(() {
                                    _cartLines[idx]['skuCode'] = val;
                                    _captureOrder = true;
                                  });
                                  _refreshLiveQuote();
                                },
                              ),
                            ),
                            const SizedBox(width: 6),
                            SizedBox(
                              width: 82,
                              child: DropdownButtonFormField<String>(
                                value: selectedUom,
                                dropdownColor: const Color(0xFF1E293B),
                                style: const TextStyle(color: Colors.white, fontSize: 12),
                                decoration: const InputDecoration(
                                  labelText: 'UOM',
                                  labelStyle: TextStyle(color: Colors.white60, fontSize: 11),
                                  isDense: true,
                                  border: OutlineInputBorder(),
                                ),
                                items: [
                                  DropdownMenuItem(value: 'case', child: Text(AppStrings.tr(context, 'field_uom_case'))),
                                  DropdownMenuItem(value: 'pack', child: Text(AppStrings.tr(context, 'field_uom_pack'))),
                                  DropdownMenuItem(value: 'piece', child: Text(AppStrings.tr(context, 'field_uom_piece'))),
                                ],
                                onChanged: (val) {
                                  if (val == null) return;
                                  setState(() {
                                    _cartLines[idx]['uom'] = val;
                                    _captureOrder = true;
                                  });
                                  _refreshLiveQuote();
                                },
                              ),
                            ),
                            const SizedBox(width: 6),
                            Container(
                              decoration: BoxDecoration(
                                border: Border.all(color: Colors.white24),
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  InkWell(
                                    onTap: qty > 1
                                        ? () {
                                            setState(() {
                                              _cartLines[idx]['qty'] = qty - 1;
                                              _captureOrder = true;
                                            });
                                            _refreshLiveQuote();
                                          }
                                        : null,
                                    child: const Padding(
                                      padding: EdgeInsets.all(6),
                                      child: Icon(Icons.remove, size: 14, color: Colors.white70),
                                    ),
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.symmetric(horizontal: 6),
                                    child: Text('$qty', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold)),
                                  ),
                                  InkWell(
                                    onTap: () {
                                      setState(() {
                                        _cartLines[idx]['qty'] = qty + 1;
                                        _captureOrder = true;
                                      });
                                      _refreshLiveQuote();
                                    },
                                    child: const Padding(
                                      padding: EdgeInsets.all(6),
                                      child: Icon(Icons.add, size: 14, color: Color(0xFF06B6D4)),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (_cartLines.length > 1)
                              IconButton(
                                padding: const EdgeInsets.only(left: 4),
                                constraints: const BoxConstraints(),
                                icon: const Icon(Icons.delete_outline, color: Colors.redAccent, size: 18),
                                onPressed: () {
                                  setState(() => _cartLines.removeAt(idx));
                                  _refreshLiveQuote();
                                },
                              ),
                          ],
                        ),
                      );
                    }),
                    Row(
                      children: [
                        TextButton.icon(
                          onPressed: _catalogSkus.isEmpty
                              ? null
                              : () {
                                  setState(() {
                                    _captureOrder = true;
                                    _cartLines.add({
                                      'skuCode': _catalogSkus.first['skuCode']?.toString() ?? '',
                                      'uom': 'case',
                                      'qty': 1,
                                    });
                                  });
                                  _refreshLiveQuote();
                                },
                          icon: const Icon(Icons.add_circle_outline, size: 16, color: Color(0xFF06B6D4)),
                          label: Text(AppStrings.tr(context, 'field_add_line'), style: TextStyle(color: Color(0xFF06B6D4), fontSize: 12)),
                        ),
                        const Spacer(),
                        TextButton.icon(
                          onPressed: _isQuotingCart ? null : _refreshLiveQuote,
                          icon: const Icon(Icons.lock_outline, size: 14, color: Color(0xFF10B981)),
                          label: Text(
                            _isQuotingCart ? 'Pricing...' : 'Server-Locked Quote',
                            style: const TextStyle(color: Color(0xFF10B981), fontSize: 11),
                          ),
                        ),
                      ],
                    ),
                    if (_liveQuote != null)
                      Container(
                        margin: const EdgeInsets.only(top: 4, bottom: 10),
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: const Color(0xFF1E293B),
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: const Color(0xFF10B981).withValues(alpha: 0.4)),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            ...quoteItems.map((it) {
                              final isFoc = it['isFoc'] == true;
                              return Padding(
                                padding: const EdgeInsets.symmetric(vertical: 2),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        '${it['skuCode']} (${it['qty']} ${it['uom']})',
                                        style: TextStyle(
                                          color: isFoc ? const Color(0xFF10B981) : Colors.white70,
                                          fontSize: 11,
                                        ),
                                      ),
                                    ),
                                    Text(
                                      isFoc
                                          ? 'FOC BONUS'
                                          : '${it['unitPrice']} × ${it['qty']} = ${it['grossLineTotal']} EGP',
                                      style: TextStyle(
                                        color: isFoc ? const Color(0xFF10B981) : Colors.white,
                                        fontSize: 11,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ],
                                ),
                              );
                            }),
                            const Divider(color: Colors.white12, height: 12),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(AppStrings.tr(context, 'field_gross_disc_vat'), style: TextStyle(color: Colors.white60, fontSize: 11)),
                                Text(
                                  '${_liveQuote!['grossAmount']} / -${_liveQuote!['onInvoiceDiscount']} / +${_liveQuote!['vatAmount']} EGP',
                                  style: const TextStyle(color: Colors.white70, fontSize: 11),
                                ),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(AppStrings.tr(context, 'field_grand_total_locked'), style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold)),
                                Text(
                                  '${_liveQuote!['grandTotal']} EGP',
                                  style: const TextStyle(color: Color(0xFF10B981), fontSize: 13, fontWeight: FontWeight.bold),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                  ],
                  const SizedBox(height: 6),
                  TextField(
                    controller: _oosSkusController,
                    style: const TextStyle(color: Colors.white, fontSize: 13),
                    decoration: const InputDecoration(
                      labelText: 'Out-of-Stock SKUs (comma-separated)',
                      labelStyle: TextStyle(color: Colors.white60, fontSize: 12),
                      hintText: 'e.g. BEV-COLA-330, BEV-ORANGE-1L',
                      hintStyle: TextStyle(color: Colors.white30, fontSize: 12),
                      isDense: true,
                      border: OutlineInputBorder(),
                    ),
                    onChanged: (_) {
                      if (!_captureOrder) setState(() => _captureOrder = true);
                    },
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'POSM & Promo Display Compliant',
                          style: TextStyle(color: Colors.white70, fontSize: 12),
                        ),
                      ),
                      Switch(
                        value: _posmCompliant,
                        activeColor: const Color(0xFF10B981),
                        onChanged: (v) {
                          setState(() => _posmCompliant = v);
                          if (_captureOrder) _refreshLiveQuote();
                        },
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: _promoNotesController,
                    style: const TextStyle(color: Colors.white, fontSize: 13),
                    decoration: const InputDecoration(
                      labelText: 'Promo / Merchandising Notes',
                      labelStyle: TextStyle(color: Colors.white60, fontSize: 12),
                      isDense: true,
                      border: OutlineInputBorder(),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final chillerCode = widget.chiller['chillerCode'] ?? 'N/A';
    final customerName = widget.chiller['customerName'] ?? 'Unknown Customer';
    final customerAddress = widget.chiller['customerAddress'] ?? widget.chiller['branch'] ?? '';
    final visitStatus = widget.chiller['visitStatus'] ?? 'not_visited';
    final adminFeedback = widget.chiller['adminFeedback'];
    final isReopened = visitStatus == 'reopened';

    return AlertDialog(
      backgroundColor: const Color(0xFF1E293B),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      title: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: const Color(0xFF06B6D4).withOpacity(0.2),
              borderRadius: BorderRadius.circular(8),
            ),
            child: const Icon(Icons.assignment_turned_in, color: Color(0xFF06B6D4)),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isReopened ? 'Resubmit Visit Audit' : 'Complete Location Visit',
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18),
                ),
                Text(
                  '$customerName ($chillerCode)',
                  style: const TextStyle(color: Colors.white70, fontSize: 13),
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
        ],
      ),
      content: SizedBox(
        width: math.min(540.0, MediaQuery.of(context).size.width - 32),
        height: math.min(580.0, MediaQuery.of(context).size.height * 0.75),
        child: _isLoadingForms
            ? const Center(child: CircularProgressIndicator(color: Color(0xFF06B6D4)))
            : _forms.isEmpty
                ? const Center(
                    child: Text(
                      'No audit forms have been assigned yet.\nPlease contact your administrator.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Colors.white60),
                    ),
                  )
                : SingleChildScrollView(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: GeofenceCheckInPill(
                            distanceMeters: _distanceMeters,
                            isLocating: _isLocatingGps,
                            onRetry: _acquireGps,
                            showNonBlockingNote: true,
                          ),
                        ),
                        // Re-opened Alert Banner
                        if (isReopened && adminFeedback != null && adminFeedback.toString().isNotEmpty) ...[
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF97316).withOpacity(0.15),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: const Color(0xFFF97316)),
                            ),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Icon(Icons.warning_amber_rounded, color: Color(0xFFF97316), size: 22),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      const Text(
                                        'Re-opened by Admin for Review',
                                        style: TextStyle(color: Color(0xFFF97316), fontWeight: FontWeight.bold, fontSize: 13),
                                      ),
                                      const SizedBox(height: 4),
                                      Text(
                                        adminFeedback.toString(),
                                        style: const TextStyle(color: Colors.white, fontSize: 13),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 16),
                        ],

                        // Location Details Info Box
                        Container(
                          padding: const EdgeInsets.all(12),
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
                                  const Icon(Icons.storefront, color: Colors.cyan, size: 16),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      customerName,
                                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 14),
                                    ),
                                  ),
                                ],
                              ),
                              if (customerAddress.isNotEmpty) ...[
                                const SizedBox(height: 4),
                                Row(
                                  children: [
                                    const Icon(Icons.place_outlined, color: Colors.white54, size: 15),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        customerAddress,
                                        style: const TextStyle(color: Colors.white60, fontSize: 12),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(height: 16),

                        // Form Selector (if more than 1 form available)
                        if (_forms.length > 1) ...[
                          Text(AppStrings.tr(context, 'field_select_audit_form'), style: TextStyle(color: Colors.white70, fontSize: 13, fontWeight: FontWeight.w600)),
                          const SizedBox(height: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            decoration: BoxDecoration(
                              color: const Color(0xFF0F172A),
                              borderRadius: BorderRadius.circular(8),
                              border: Border.all(color: Colors.white24),
                            ),
                            child: DropdownButtonHideUnderline(
                              child: DropdownButton<Map<String, dynamic>>(
                                isExpanded: true,
                                dropdownColor: const Color(0xFF1E293B),
                                value: _selectedForm,
                                items: _forms.map((f) {
                                  return DropdownMenuItem<Map<String, dynamic>>(
                                    value: f,
                                    child: Text(f['title'] ?? 'Untitled Form', style: const TextStyle(color: Colors.white)),
                                  );
                                }).toList(),
                                onChanged: (f) {
                                  if (f != null) _selectForm(f);
                                },
                              ),
                            ),
                          ),
                          const SizedBox(height: 16),
                        ],

                        // Form Description
                        if (_selectedForm != null && (_selectedForm!['description'] ?? '').toString().isNotEmpty) ...[
                          Text(
                            _selectedForm!['description'].toString(),
                            style: const TextStyle(color: Colors.white60, fontSize: 12, fontStyle: FontStyle.italic),
                          ),
                          const SizedBox(height: 16),
                        ],

                        const Divider(color: Colors.white12),
                        const SizedBox(height: 8),

                        // Dynamic Fields List
                        if (_selectedForm != null)
                          Form(
                            key: _formKey,
                            autovalidateMode: _attemptedSubmit ? AutovalidateMode.onUserInteraction : AutovalidateMode.disabled,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: _buildDynamicFields(),
                            ),
                          ),
                        const SizedBox(height: 16),
                        _buildOrderCaptureSection(),
                      ],
                    ),
                  ),
      ),
      actions: [
        TextButton(
          onPressed: _isSubmitting ? null : () => Navigator.of(context).pop(),
          child: Text(AppStrings.tr(context, 'field_cancel'), style: TextStyle(color: Colors.white60)),
        ),
        ElevatedButton.icon(
          onPressed: (_isSubmitting || _isLoadingForms || _forms.isEmpty) ? null : _submitForm,
          icon: _isSubmitting
              ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(color: Colors.black, strokeWidth: 2))
              : const Icon(Icons.check_circle, size: 18),
          label: Text(_isSubmitting ? 'Submitting...' : 'Submit Visit Audit'),
          style: ElevatedButton.styleFrom(
            backgroundColor: const Color(0xFF06B6D4),
            foregroundColor: Colors.black,
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
          ),
        ),
      ],
    );
  }

  List<Widget> _buildDynamicFields() {
    final fields = List<Map<String, dynamic>>.from(_selectedForm!['fields'] ?? []);
    if (fields.isEmpty) {
      return [
        const Padding(
          padding: EdgeInsets.symmetric(vertical: 20),
          child: Center(
            child: Text('This form has no fields defined.', style: TextStyle(color: Colors.white60)),
          ),
        ),
      ];
    }

    final List<Widget> widgets = [];

    for (var f in fields) {
      final id = f['id']?.toString() ?? '';
      final label = f['label']?.toString() ?? 'Field';
      final type = f['type']?.toString() ?? 'text';
      final isRequired = f['required'] == true;
      final options = List<String>.from(f['options'] ?? []);

      widgets.add(
        Padding(
          key: _fieldKeys.putIfAbsent(id, () => GlobalKey()),
          padding: const EdgeInsets.only(bottom: 18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      label + (isRequired ? ' *' : ''),
                      style: TextStyle(
                        color: isRequired ? Colors.white : Colors.white70,
                        fontWeight: FontWeight.w600,
                        fontSize: 13,
                      ),
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: Colors.white10,
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: Text(
                      type.toUpperCase(),
                      style: const TextStyle(color: Colors.white54, fontSize: 10, fontWeight: FontWeight.bold),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),

              if (type == 'text') ...[
                TextFormField(
                  controller: _textControllers[id],
                  maxLines: label.toLowerCase().contains('note') || label.toLowerCase().contains('comment') ? 3 : 1,
                  style: const TextStyle(color: Colors.white, fontSize: 14),
                  validator: isRequired
                      ? (val) => (val == null || val.trim().isEmpty) ? '$label is required' : null
                      : null,
                  decoration: InputDecoration(
                    hintText: 'Enter $label...',
                    hintStyle: const TextStyle(color: Colors.white38, fontSize: 13),
                    filled: true,
                    fillColor: const Color(0xFF0F172A),
                    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: const BorderSide(color: Colors.white12)),
                    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: const BorderSide(color: Colors.white12)),
                    focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: const BorderSide(color: Color(0xFF06B6D4))),
                    errorBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: const BorderSide(color: Color(0xFFEF4444), width: 1.5)),
                    focusedErrorBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: const BorderSide(color: Color(0xFFEF4444), width: 1.5)),
                    errorStyle: const TextStyle(color: Color(0xFFEF4444), fontSize: 11.5),
                  ),
                ),
              ] else if (type == 'choose') ...[
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: options.map((opt) {
                    final isSelected = _answers[id] == opt;
                    return ChoiceChip(
                      label: Text(opt),
                      selected: isSelected,
                      selectedColor: const Color(0xFF06B6D4),
                      backgroundColor: const Color(0xFF0F172A),
                      labelStyle: TextStyle(
                        color: isSelected ? Colors.black : Colors.white70,
                        fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
                        fontSize: 12,
                      ),
                      onSelected: (selected) {
                        if (selected) {
                          setState(() => _answers[id] = opt);
                        }
                      },
                    );
                  }).toList(),
                ),
              ] else if (type == 'attachments') ...[
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    OutlinedButton.icon(
                      onPressed: _isUploadingAttachment ? null : _pickAndUploadAttachment,
                      icon: _isUploadingAttachment
                          ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(color: Colors.cyan, strokeWidth: 2))
                          : const Icon(Icons.add_a_photo, size: 16),
                      label: Text(_isUploadingAttachment ? 'Uploading...' : 'Take/Upload Photo'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: const Color(0xFF06B6D4),
                        side: const BorderSide(color: Color(0xFF06B6D4)),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                    ),
                    if (_attachmentUrls.isNotEmpty) ...[
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: _attachmentUrls.map((url) {
                          return Stack(
                            children: [
                              Container(
                                width: 72,
                                height: 72,
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(8),
                                  border: Border.all(color: Colors.white24),
                                  color: const Color(0xFF0F172A),
                                ),
                                clipBehavior: Clip.antiAlias,
                                child: url.startsWith('/uploads')
                                    ? Image.network(
                                        url,
                                        fit: BoxFit.cover,
                                        errorBuilder: (_, __, ___) => const Icon(Icons.insert_drive_file, color: Colors.white60),
                                      )
                                    : const Icon(Icons.image, color: Colors.cyan),
                              ),
                              Positioned(
                                top: 2,
                                right: 2,
                                child: GestureDetector(
                                  onTap: () {
                                    setState(() => _attachmentUrls.remove(url));
                                  },
                                  child: Container(
                                    padding: const EdgeInsets.all(2),
                                    decoration: const BoxDecoration(
                                      color: Colors.redAccent,
                                      shape: BoxShape.circle,
                                    ),
                                    child: const Icon(Icons.close, color: Colors.white, size: 14),
                                  ),
                                ),
                              ),
                            ],
                          );
                        }).toList(),
                      ),
                    ],
                  ],
                ),
              ],
            ],
          ),
        ),
      );
    }

    return widgets;
  }
}
