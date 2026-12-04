import 'dart:math' as math;
import 'dart:ui' show FontFeature;
import 'package:flutter/material.dart';
import '../services/storage.dart';
import '../theme/app_tokens.dart';

/// Shared elevated card container built 100% on [AppTokens].
class DashboardCard extends StatelessWidget {
  final Widget child;
  final String? title;
  final String? subtitle;
  final Widget? trailing;
  final EdgeInsetsGeometry? padding;
  final VoidCallback? onTap;
  final Color? topAccentColor;

  const DashboardCard({
    super.key,
    required this.child,
    this.title,
    this.subtitle,
    this.trailing,
    this.padding,
    this.onTap,
    this.topAccentColor,
  });

  @override
  Widget build(BuildContext context) {
    final t = AppTokens.of(context);
    final isLight = !t.isHighContrast && Theme.of(context).brightness == Brightness.light;
    final bool isMobile = MediaQuery.of(context).size.width < 768;
    final effectivePadding = padding ?? EdgeInsets.all(isMobile ? t.spaceLg : 20);

    final bool hasHeader = (title != null && title!.isNotEmpty) ||
        (subtitle != null && subtitle!.isNotEmpty) ||
        trailing != null;

    final Widget innerChild = hasHeader
        ? Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (title != null && title!.isNotEmpty)
                          Text(title!, style: t.sectionTitle),
                        if (subtitle != null && subtitle!.isNotEmpty) ...[
                          SizedBox(height: t.spaceXs),
                          Text(subtitle!, style: t.caption),
                        ],
                      ],
                    ),
                  ),
                  if (trailing != null) ...[
                    SizedBox(width: t.spaceSm),
                    trailing!,
                  ],
                ],
              ),
              SizedBox(height: t.spaceMd),
              child,
            ],
          )
        : child;

    Widget content = Padding(
      padding: effectivePadding,
      child: innerChild,
    );

    if (topAccentColor != null) {
      content = Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            height: 3,
            decoration: BoxDecoration(
              color: topAccentColor,
              borderRadius: BorderRadius.vertical(top: Radius.circular(t.radiusLg)),
            ),
          ),
          content,
        ],
      );
    }

    return Container(
      decoration: BoxDecoration(
        color: t.surfaceElevated,
        borderRadius: BorderRadius.circular(t.radiusLg),
        border: Border.all(color: t.borderSubtle, width: t.borderWidth),
        boxShadow: isLight
            ? [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.04),
                  blurRadius: 12,
                  offset: const Offset(0, 4),
                ),
              ]
            : null,
      ),
      child: onTap != null
          ? Material(
              color: Colors.transparent,
              borderRadius: BorderRadius.circular(t.radiusLg),
              child: InkWell(
                borderRadius: BorderRadius.circular(t.radiusLg),
                onTap: onTap,
                child: content,
              ),
            )
          : content,
    );
  }
}

/// Executive / operational KPI card with tabular figures, plain-English subtitle,
/// and an optional "?" formula/meaning popover.
class HeroKpiCard extends StatelessWidget {
  final String label;
  final String value;
  final String? subtitle;
  final String? plainDescription;
  final String? formulaText;
  final String? thresholdsSummary;
  final String? dataSourceText;
  final String? badgeText;
  final Color? badgeColor;
  final IconData icon;
  final Color accent;
  final VoidCallback? onTap;

  const HeroKpiCard({
    super.key,
    required this.label,
    required this.value,
    required this.icon,
    required this.accent,
    this.subtitle,
    this.plainDescription,
    this.formulaText,
    this.thresholdsSummary,
    this.dataSourceText,
    this.badgeText,
    this.badgeColor,
    this.onTap,
  });

  void _showHelpPopover(BuildContext context) {
    final t = AppTokens.of(context);
    final isMobile = MediaQuery.of(context).size.width < 768;
    final meaning = plainDescription ?? subtitle ?? label;

    Widget buildBody() {
      return Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 18, color: accent),
              SizedBox(width: t.spaceSm),
              Expanded(
                child: Text(label, style: t.cardTitle),
              ),
            ],
          ),
          SizedBox(height: t.spaceMd),
          Text('What it measures', style: t.eyebrow),
          SizedBox(height: t.spaceXs),
          Text(meaning, style: t.bodyDefault),
          if (formulaText != null && formulaText!.isNotEmpty) ...[
            SizedBox(height: t.spaceMd),
            Text('Formula', style: t.eyebrow),
            SizedBox(height: t.spaceXs),
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(t.spaceSm),
              decoration: BoxDecoration(
                color: t.canvasBg,
                borderRadius: BorderRadius.circular(t.radiusSm),
                border: Border.all(color: t.borderSubtle, width: t.borderWidth),
              ),
              child: Directionality(
                textDirection: TextDirection.ltr,
                child: Text(
                  formulaText!,
                  style: t.caption.copyWith(color: t.textPrimary, fontFamily: 'monospace'),
                ),
              ),
            ),
          ],
          if (thresholdsSummary != null && thresholdsSummary!.isNotEmpty) ...[
            SizedBox(height: t.spaceMd),
            Text('Thresholds', style: t.eyebrow),
            SizedBox(height: t.spaceXs),
            Text(thresholdsSummary!, style: t.caption.copyWith(color: t.textPrimary)),
          ],
          if (dataSourceText != null && dataSourceText!.isNotEmpty) ...[
            SizedBox(height: t.spaceMd),
            Text(dataSourceText!, style: t.caption.copyWith(color: t.textMuted)),
          ],
        ],
      );
    }

    if (isMobile) {
      showModalBottomSheet<void>(
        context: context,
        backgroundColor: t.surfaceElevated,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(t.radiusLg)),
        ),
        builder: (ctx) => Padding(
          padding: EdgeInsets.all(t.spaceLg),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  margin: EdgeInsets.only(bottom: t.spaceMd),
                  decoration: BoxDecoration(
                    color: t.borderSubtle,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              buildBody(),
              SizedBox(height: t.spaceLg),
              SizedBox(
                height: 44,
                child: FilledButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  child: const Text('Got it'),
                ),
              ),
            ],
          ),
        ),
      );
      return;
    }

    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: t.surfaceElevated,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(t.radiusMd),
          side: BorderSide(color: t.borderSubtle, width: t.borderWidth),
        ),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 340),
          child: Padding(
            padding: EdgeInsets.all(t.spaceLg),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                buildBody(),
                SizedBox(height: t.spaceMd),
                Align(
                  alignment: AlignmentDirectional.centerEnd,
                  child: TextButton(
                    onPressed: () => Navigator.of(ctx).pop(),
                    child: const Text('Close'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = AppTokens.of(context);
    final effectiveBadgeColor = badgeColor ?? accent;
    final hasHelp = (plainDescription != null && plainDescription!.isNotEmpty) ||
        (formulaText != null && formulaText!.isNotEmpty);
    final bool isMobile = MediaQuery.of(context).size.width < 768;

    return Semantics(
      button: onTap != null,
      label: '$label: $value${plainDescription != null ? ', $plainDescription' : (subtitle != null ? ', $subtitle' : '')}',
      child: DashboardCard(
        padding: EdgeInsets.all(t.spaceLg),
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Expanded(
                  child: Text(
                    label.toUpperCase(),
                    style: t.eyebrow.copyWith(color: t.textSecondary),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                if (hasHelp)
                  Tooltip(
                    message: formulaText != null && formulaText!.isNotEmpty
                        ? '${plainDescription ?? subtitle ?? label}\n$formulaText'
                        : (plainDescription ?? subtitle ?? label),
                    waitDuration: const Duration(milliseconds: 200),
                    decoration: BoxDecoration(
                      color: t.surfaceHeader,
                      borderRadius: BorderRadius.circular(t.radiusMd),
                      border: Border.all(color: t.accentPrimary.withValues(alpha: 0.4), width: 1),
                    ),
                    textStyle: t.caption.copyWith(color: t.textPrimary),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(22),
                      onTap: () => _showHelpPopover(context),
                      child: SizedBox(
                        width: 44,
                        height: 44,
                        child: Center(
                          child: Icon(
                            Icons.help_outline_rounded,
                            size: 16,
                            color: t.textMuted,
                          ),
                        ),
                      ),
                    ),
                  ),
                if (!hasHelp) SizedBox(width: t.spaceSm),
                Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    color: accent.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(t.radiusSm),
                  ),
                  child: Icon(icon, size: 18, color: accent),
                ),
              ],
            ),
            SizedBox(height: t.spaceSm),
            Directionality(
              textDirection: TextDirection.ltr,
              child: Text(
                value,
                style: TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.w700,
                  height: 1.1,
                  fontFeatures: const [FontFeature.tabularFigures()],
                  color: t.textPrimary,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
            if (plainDescription != null && plainDescription!.isNotEmpty) ...[
              SizedBox(height: t.spaceXs),
              Text(
                plainDescription!,
                style: t.caption.copyWith(fontSize: 12, color: t.textSecondary),
                maxLines: isMobile ? 2 : 1,
                overflow: TextOverflow.ellipsis,
              ),
            ],
            SizedBox(height: t.spaceSm),
            Wrap(
              spacing: t.spaceSm,
              runSpacing: t.spaceXs,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                if (badgeText != null && badgeText!.isNotEmpty)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(
                      color: effectiveBadgeColor.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(t.radiusPill),
                    ),
                    child: Directionality(
                      textDirection: TextDirection.ltr,
                      child: Text(
                        badgeText!,
                        style: t.caption.copyWith(
                          color: effectiveBadgeColor,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                if (subtitle != null && subtitle!.isNotEmpty)
                  Text(
                    subtitle!,
                    style: t.caption,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Smooth rounded-cap progress ring painter.
class ProgressRingPainter extends CustomPainter {
  final double progress; // 0.0 to 1.0
  final Color trackColor;
  final Color activeColor;
  final double strokeWidth;

  const ProgressRingPainter({
    required this.progress,
    required this.trackColor,
    required this.activeColor,
    this.strokeWidth = 9.0,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = (math.min(size.width, size.height) - strokeWidth) / 2;
    if (radius <= 0) return;

    final trackPaint = Paint()
      ..color = trackColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round;

    final activePaint = Paint()
      ..color = activeColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round;

    canvas.drawCircle(center, radius, trackPaint);

    final clamped = progress.clamp(0.0, 1.0);
    if (clamped > 0) {
      final sweepAngle = 2 * math.pi * clamped;
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        -math.pi / 2,
        sweepAngle,
        false,
        activePaint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant ProgressRingPainter oldDelegate) {
    return oldDelegate.progress != progress ||
        oldDelegate.trackColor != trackColor ||
        oldDelegate.activeColor != activeColor ||
        oldDelegate.strokeWidth != strokeWidth;
  }
}

/// Data item for [MiniBarChart].
class MiniBarItem {
  final String label;
  final double value; // 0-100
  final String valueLabel;
  final String? tooltipText;

  const MiniBarItem({
    required this.label,
    required this.value,
    required this.valueLabel,
    this.tooltipText,
  });
}

/// Pure Flutter horizontal bar chart with threshold coloring and interactive selection.
class MiniBarChart extends StatelessWidget {
  final List<MiniBarItem> items;
  final String? selectedLabel;
  final ValueChanged<String>? onSelect;

  const MiniBarChart({
    super.key,
    required this.items,
    this.selectedLabel,
    this.onSelect,
  });

  Color _colorForValue(double v, AppTokens t) {
    if (v >= 85) return t.success;
    if (v >= 65) return t.accentPrimary;
    return t.warning;
  }

  @override
  Widget build(BuildContext context) {
    final t = AppTokens.of(context);
    if (items.isEmpty) {
      return Padding(
        padding: EdgeInsets.symmetric(vertical: t.spaceXl),
        child: Center(
          child: Text('No branch performance data available', style: t.caption),
        ),
      );
    }

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: items.map((item) {
        final isSelected = selectedLabel != null &&
            selectedLabel!.toLowerCase() == item.label.toLowerCase();
        final barColor = _colorForValue(item.value, t);
        final fraction = (item.value / 100.0).clamp(0.0, 1.0);

        return Padding(
          padding: EdgeInsets.only(bottom: t.spaceSm),
          child: Tooltip(
            message: item.tooltipText ?? '${item.label}: ${item.valueLabel}',
            child: Semantics(
              button: onSelect != null,
              label: '${item.label}: ${item.valueLabel}',
              child: InkWell(
                borderRadius: BorderRadius.circular(t.radiusSm),
                onTap: onSelect != null ? () => onSelect!(item.label) : null,
                child: Container(
                  padding: EdgeInsets.symmetric(horizontal: t.spaceSm, vertical: 6),
                  decoration: BoxDecoration(
                    color: isSelected ? t.accentPrimary.withValues(alpha: 0.08) : Colors.transparent,
                    borderRadius: BorderRadius.circular(t.radiusSm),
                    border: isSelected
                        ? Border.all(color: t.accentPrimary, width: 1.5)
                        : Border.all(color: Colors.transparent, width: 1.5),
                  ),
                  child: Row(
                    children: [
                      SizedBox(
                        width: 92,
                        child: Text(
                          item.label,
                          style: t.bodyDefault.copyWith(
                            fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      SizedBox(width: t.spaceSm),
                      Expanded(
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(t.radiusSm),
                          child: Container(
                            height: 12,
                            color: t.borderSubtle.withValues(alpha: 0.4),
                            alignment: AlignmentDirectional.centerStart,
                            child: FractionallySizedBox(
                              widthFactor: fraction,
                              child: Container(
                                height: 12,
                                decoration: BoxDecoration(
                                  color: barColor,
                                  borderRadius: BorderRadius.circular(t.radiusSm),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                      SizedBox(width: t.spaceMd),
                      SizedBox(
                        width: 54,
                        child: Directionality(
                          textDirection: TextDirection.ltr,
                          child: Text(
                            item.valueLabel,
                            textAlign: TextAlign.end,
                            style: t.metricNum.copyWith(
                              fontSize: 12.5,
                              color: barColor,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        );
      }).toList(),
    );
  }
}

/// Segment descriptor for [DonutChartPainter].
class DonutSegment {
  final String label;
  final int count;
  final Color color;

  const DonutSegment({
    required this.label,
    required this.count,
    required this.color,
  });
}

/// Pure Flutter donut chart painter.
class DonutChartPainter extends CustomPainter {
  final List<DonutSegment> segments;
  final Color emptyTrackColor;
  final double strokeWidth;

  const DonutChartPainter({
    required this.segments,
    required this.emptyTrackColor,
    this.strokeWidth = 18.0,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = (math.min(size.width, size.height) - strokeWidth) / 2;
    if (radius <= 0) return;

    final total = segments.fold<int>(0, (sum, s) => sum + s.count);
    final rect = Rect.fromCircle(center: center, radius: radius);

    if (total <= 0) {
      final trackPaint = Paint()
        ..color = emptyTrackColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = strokeWidth;
      canvas.drawCircle(center, radius, trackPaint);
      return;
    }

    double startAngle = -math.pi / 2;
    const gapRadians = 0.04;
    final nonZero = segments.where((s) => s.count > 0).toList();
    final totalGap = nonZero.length > 1 ? gapRadians * nonZero.length : 0.0;
    final availableSweep = math.max(0.0, (2 * math.pi) - totalGap);

    for (final seg in nonZero) {
      final sweep = availableSweep * (seg.count / total);
      final paint = Paint()
        ..color = seg.color
        ..style = PaintingStyle.stroke
        ..strokeWidth = strokeWidth
        ..strokeCap = StrokeCap.butt;
      canvas.drawArc(rect, startAngle, sweep, false, paint);
      startAngle += sweep + (nonZero.length > 1 ? gapRadians : 0.0);
    }
  }

  @override
  bool shouldRepaint(covariant DonutChartPainter oldDelegate) {
    return oldDelegate.segments != segments ||
        oldDelegate.emptyTrackColor != emptyTrackColor ||
        oldDelegate.strokeWidth != strokeWidth;
  }
}

/// Single point in the historical + 90-day forecast series.
class ForecastPoint {
  final String label;
  final double value;
  final double? lowBand;
  final double? highBand;
  final bool isProjected;

  const ForecastPoint({
    required this.label,
    required this.value,
    this.lowBand,
    this.highBand,
    this.isProjected = false,
  });
}

/// Pure-Flutter [CustomPainter] rendering historical solid line,
/// projected dashed line, and translucent P10-P90 confidence band.
class ForecastLinePainter extends CustomPainter {
  final List<ForecastPoint> points;
  final Color historicalColor;
  final Color forecastColor;
  final Color gridColor;
  final Color labelColor;
  final int? selectedIndex;

  const ForecastLinePainter({
    required this.points,
    required this.historicalColor,
    required this.forecastColor,
    required this.gridColor,
    required this.labelColor,
    this.selectedIndex,
  });

  @override
  void paint(Canvas canvas, Size size) {
    if (points.isEmpty) return;

    const double leftPad = 8;
    const double rightPad = 12;
    const double topPad = 14;
    const double bottomPad = 24;
    final double chartW = math.max(10, size.width - leftPad - rightPad);
    final double chartH = math.max(10, size.height - topPad - bottomPad);

    double maxVal = 1;
    for (final p in points) {
      maxVal = math.max(maxVal, p.value);
      if (p.highBand != null) maxVal = math.max(maxVal, p.highBand!);
    }
    maxVal *= 1.12;

    double xFor(int idx) {
      if (points.length == 1) return leftPad + chartW / 2;
      return leftPad + (idx / (points.length - 1)) * chartW;
    }

    double yFor(double v) {
      final ratio = (v / maxVal).clamp(0.0, 1.0);
      return topPad + chartH - (ratio * chartH);
    }

    // Horizontal dashed gridlines at 0%, 50%, 100%
    final gridPaint = Paint()
      ..color = gridColor
      ..strokeWidth = 1.0;
    for (final frac in [0.0, 0.5, 1.0]) {
      final y = topPad + chartH * (1.0 - frac);
      _drawDashedLine(canvas, Offset(leftPad, y), Offset(leftPad + chartW, y), gridPaint, dash: 4, gap: 4);
    }

    final int firstProjIdx = points.indexWhere((p) => p.isProjected);
    final int lastHistIdx = firstProjIdx > 0 ? firstProjIdx - 1 : (firstProjIdx == 0 ? -1 : points.length - 1);

    // Today divider
    if (lastHistIdx >= 0 && firstProjIdx > 0) {
      final todayX = xFor(lastHistIdx);
      final todayPaint = Paint()
        ..color = labelColor.withValues(alpha: 0.45)
        ..strokeWidth = 1.0;
      _drawDashedLine(canvas, Offset(todayX, topPad), Offset(todayX, topPad + chartH), todayPaint, dash: 3, gap: 3);
    }

    // Translucent confidence band for projected points
    if (firstProjIdx >= 0) {
      final bandPath = Path();
      final int anchorIdx = lastHistIdx >= 0 ? lastHistIdx : firstProjIdx;
      final anchorY = yFor(points[anchorIdx].value);
      bandPath.moveTo(xFor(anchorIdx), anchorY);

      for (int i = firstProjIdx; i < points.length; i++) {
        final hi = points[i].highBand ?? points[i].value;
        bandPath.lineTo(xFor(i), yFor(hi));
      }
      for (int i = points.length - 1; i >= firstProjIdx; i--) {
        final lo = points[i].lowBand ?? points[i].value;
        bandPath.lineTo(xFor(i), yFor(lo));
      }
      bandPath.lineTo(xFor(anchorIdx), anchorY);
      bandPath.close();

      final bandPaint = Paint()
        ..color = forecastColor.withValues(alpha: 0.16)
        ..style = PaintingStyle.fill;
      canvas.drawPath(bandPath, bandPaint);
    }

    // Historical solid line + subtle area fill
    if (lastHistIdx >= 0) {
      final histPath = Path();
      final areaPath = Path();
      for (int i = 0; i <= lastHistIdx; i++) {
        final x = xFor(i);
        final y = yFor(points[i].value);
        if (i == 0) {
          histPath.moveTo(x, y);
          areaPath.moveTo(x, topPad + chartH);
          areaPath.lineTo(x, y);
        } else {
          histPath.lineTo(x, y);
          areaPath.lineTo(x, y);
        }
      }
      areaPath.lineTo(xFor(lastHistIdx), topPad + chartH);
      areaPath.close();

      final areaPaint = Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            historicalColor.withValues(alpha: 0.18),
            historicalColor.withValues(alpha: 0.0),
          ],
        ).createShader(Rect.fromLTWH(leftPad, topPad, chartW, chartH));
      canvas.drawPath(areaPath, areaPaint);

      final histPaint = Paint()
        ..color = historicalColor
        ..strokeWidth = 2.5
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;
      canvas.drawPath(histPath, histPaint);
    }

    // Projected dashed line
    if (firstProjIdx >= 0) {
      final projPaint = Paint()
        ..color = forecastColor
        ..strokeWidth = 2.5
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round;

      final int startIdx = lastHistIdx >= 0 ? lastHistIdx : firstProjIdx;
      for (int i = startIdx; i < points.length - 1; i++) {
        final p1 = Offset(xFor(i), yFor(points[i].value));
        final p2 = Offset(xFor(i + 1), yFor(points[i + 1].value));
        _drawDashedLine(canvas, p1, p2, projPaint, dash: 6, gap: 4);
      }
    }

    // Dots & X-axis labels
    for (int i = 0; i < points.length; i++) {
      final x = xFor(i);
      final y = yFor(points[i].value);
      final isProj = points[i].isProjected;
      final isSel = selectedIndex == i;
      final dotColor = isProj ? forecastColor : historicalColor;

      if (isSel) {
        final guidePaint = Paint()
          ..color = dotColor.withValues(alpha: 0.4)
          ..strokeWidth = 1.0;
        canvas.drawLine(Offset(x, topPad), Offset(x, topPad + chartH), guidePaint);
        canvas.drawCircle(Offset(x, y), 6.0, Paint()..color = dotColor.withValues(alpha: 0.25));
      }

      canvas.drawCircle(Offset(x, y), isSel ? 4.0 : 3.0, Paint()..color = dotColor);

      final tp = TextPainter(
        text: TextSpan(
          text: points[i].label,
          style: TextStyle(
            color: isSel ? dotColor : labelColor,
            fontSize: 10,
            fontWeight: isSel ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset((x - tp.width / 2).clamp(0, size.width - tp.width), topPad + chartH + 6));
    }
  }

  void _drawDashedLine(Canvas canvas, Offset start, Offset end, Paint paint, {double dash = 5, double gap = 4}) {
    final dx = end.dx - start.dx;
    final dy = end.dy - start.dy;
    final dist = math.sqrt(dx * dx + dy * dy);
    if (dist <= 0) return;
    final ux = dx / dist;
    final uy = dy / dist;
    double progress = 0;
    while (progress < dist) {
      final segEnd = math.min(progress + dash, dist);
      canvas.drawLine(
        Offset(start.dx + ux * progress, start.dy + uy * progress),
        Offset(start.dx + ux * segEnd, start.dy + uy * segEnd),
        paint,
      );
      progress += dash + gap;
    }
  }

  @override
  bool shouldRepaint(covariant ForecastLinePainter oldDelegate) {
    return oldDelegate.points != points ||
        oldDelegate.historicalColor != historicalColor ||
        oldDelegate.forecastColor != forecastColor ||
        oldDelegate.gridColor != gridColor ||
        oldDelegate.labelColor != labelColor ||
        oldDelegate.selectedIndex != selectedIndex;
  }
}

/// 5-step progress tracker + "Where Is This Now & What Happens Next?" strip.
class WorkflowProgressStepper extends StatefulWidget {
  final List<String> steps;
  final int currentStepIndex;
  final String? currentOwnerRole;
  final int? slaRemainingMinutes;
  final String slaStatus;
  final String? nextActionText;
  final bool isRejected;
  final String? actionLabel;
  final VoidCallback? onAction;

  const WorkflowProgressStepper({
    super.key,
    this.steps = const ['Requested', 'Manager Approval', 'PO Issued', 'Goods Receipt', 'Deployed'],
    required this.currentStepIndex,
    this.currentOwnerRole,
    this.slaRemainingMinutes,
    this.slaStatus = 'on_track',
    this.nextActionText,
    this.isRejected = false,
    this.actionLabel,
    this.onAction,
  });

  @override
  State<WorkflowProgressStepper> createState() => _WorkflowProgressStepperState();
}

class _WorkflowProgressStepperState extends State<WorkflowProgressStepper> {
  bool _expandedMobile = false;

  String _formatRole(String? role) {
    switch (role) {
      case 'owner':
        return 'System Owner';
      case 'admin':
        return 'Administrator';
      case 'regional_manager':
        return 'Regional Manager';
      case 'supervisor':
        return 'Branch Supervisor';
      case 'technician':
        return 'Field Technician';
      case 'agent':
        return 'Sales Agent';
      default:
        return role ?? 'Completed';
    }
  }

  String _formatSlaCountdown(int? minutes) {
    if (minutes == null) return 'No SLA';
    if (minutes <= 0) {
      final over = minutes.abs();
      final h = over ~/ 60;
      final m = over % 60;
      return 'Overdue by ${h}h ${m}m';
    }
    final h = minutes ~/ 60;
    final m = minutes % 60;
    if (widget.slaStatus == 'warning') {
      return 'Due in ${h}h ${m}m';
    }
    return '${h}h ${m}m left';
  }

  Color _slaColor(AppTokens t) {
    if (widget.isRejected || widget.slaStatus == 'breached') return t.danger;
    if (widget.slaStatus == 'warning') return t.caution;
    return t.success;
  }

  @override
  Widget build(BuildContext context) {
    final t = AppTokens.of(context);
    final isMobile = MediaQuery.of(context).size.width < 768;
    final steps = widget.steps.isNotEmpty
        ? widget.steps
        : const ['Requested', 'Manager Approval', 'PO Issued', 'Goods Receipt', 'Deployed'];
    final safeIdx = widget.currentStepIndex.clamp(0, steps.length - 1);
    final slaColor = _slaColor(t);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (!isMobile)
          Row(
            children: List.generate(steps.length * 2 - 1, (i) {
              if (i.isOdd) {
                final stepBefore = i ~/ 2;
                final completed = stepBefore < safeIdx && !widget.isRejected;
                return Expanded(
                  child: Container(
                    height: 2,
                    margin: const EdgeInsets.only(bottom: 18),
                    color: completed ? t.success : t.borderSubtle,
                  ),
                );
              }
              final idx = i ~/ 2;
              final isDone = idx < safeIdx || (idx == steps.length - 1 && safeIdx == steps.length - 1 && !widget.isRejected && widget.currentOwnerRole == null);
              final isActive = idx == safeIdx && !isDone;
              final activeColor = widget.isRejected
                  ? t.danger
                  : (widget.slaStatus == 'breached' ? t.danger : t.accentPrimary);

              return Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: isActive ? 30 : 28,
                    height: isActive ? 30 : 28,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: isDone
                          ? t.success
                          : (isActive ? activeColor : t.canvasBg),
                      border: Border.all(
                        color: isDone
                            ? t.success
                            : (isActive ? activeColor : t.borderSubtle),
                        width: 1.5,
                      ),
                      boxShadow: isActive
                          ? [
                              BoxShadow(
                                color: activeColor.withValues(alpha: 0.22),
                                spreadRadius: 4,
                              )
                            ]
                          : null,
                    ),
                    child: Center(
                      child: isDone
                          ? const Icon(Icons.check_rounded, size: 16, color: Colors.white)
                          : Text(
                              '${idx + 1}',
                              style: t.caption.copyWith(
                                color: isActive ? Colors.white : t.textMuted,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                    ),
                  ),
                  SizedBox(height: t.spaceXs),
                  Text(
                    steps[idx],
                    style: t.caption.copyWith(
                      fontSize: 11,
                      fontWeight: isActive ? FontWeight.w700 : (isDone ? FontWeight.w600 : FontWeight.w400),
                      color: isActive ? activeColor : (isDone ? t.textPrimary : t.textMuted),
                    ),
                  ),
                ],
              );
            }),
          )
        else
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Step ${safeIdx + 1} of ${steps.length} • ${steps[safeIdx]}',
                      style: t.caption.copyWith(
                        fontWeight: FontWeight.w700,
                        color: widget.isRejected ? t.danger : t.accentPrimary,
                      ),
                    ),
                  ),
                  InkWell(
                    onTap: () => setState(() => _expandedMobile = !_expandedMobile),
                    borderRadius: BorderRadius.circular(t.radiusSm),
                    child: SizedBox(
                      height: 44,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text('Details', style: t.caption.copyWith(color: t.accentPrimary)),
                            Icon(
                              _expandedMobile ? Icons.expand_less_rounded : Icons.expand_more_rounded,
                              size: 18,
                              color: t.accentPrimary,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              Row(
                children: List.generate(steps.length, (idx) {
                  final filled = idx <= safeIdx;
                  return Expanded(
                    child: Container(
                      height: 4,
                      margin: EdgeInsetsDirectional.only(end: idx < steps.length - 1 ? 4 : 0),
                      decoration: BoxDecoration(
                        color: filled
                            ? (widget.isRejected ? t.danger : (idx < safeIdx ? t.success : t.accentPrimary))
                            : t.borderSubtle,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  );
                }),
              ),
              if (_expandedMobile) ...[
                SizedBox(height: t.spaceSm),
                ...List.generate(steps.length, (idx) {
                  final done = idx < safeIdx;
                  final active = idx == safeIdx;
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 2),
                    child: Row(
                      children: [
                        Icon(
                          done ? Icons.check_circle_rounded : (active ? Icons.radio_button_checked : Icons.radio_button_unchecked),
                          size: 15,
                          color: done ? t.success : (active ? t.accentPrimary : t.textMuted),
                        ),
                        SizedBox(width: t.spaceSm),
                        Text(
                          '${idx + 1}. ${steps[idx]}',
                          style: t.caption.copyWith(
                            color: active ? t.textPrimary : t.textSecondary,
                            fontWeight: active ? FontWeight.w700 : FontWeight.w400,
                          ),
                        ),
                      ],
                    ),
                  );
                }),
              ],
            ],
          ),
        SizedBox(height: t.spaceMd),
        // "Where Is This Now & What Happens Next?" Strip
        Container(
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
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.person_outline_rounded, size: 14, color: t.textSecondary),
                  SizedBox(width: t.spaceXs),
                  Text(
                    widget.currentOwnerRole != null
                        ? 'With: ${_formatRole(widget.currentOwnerRole)}'
                        : (widget.isRejected ? 'Closed (Rejected)' : 'Completed'),
                    style: t.caption.copyWith(color: t.textPrimary, fontWeight: FontWeight.w700),
                  ),
                  if (widget.slaRemainingMinutes != null && !widget.isRejected && widget.currentOwnerRole != null) ...[
                    SizedBox(width: t.spaceSm),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                      decoration: BoxDecoration(
                        color: slaColor.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(t.radiusPill),
                        border: Border.all(color: slaColor.withValues(alpha: 0.5), width: 1),
                      ),
                      child: Directionality(
                        textDirection: TextDirection.ltr,
                        child: Text(
                          _formatSlaCountdown(widget.slaRemainingMinutes),
                          style: t.caption.copyWith(
                            color: slaColor,
                            fontWeight: FontWeight.w700,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
              if (widget.nextActionText != null && widget.nextActionText!.isNotEmpty)
                Text(
                  widget.nextActionText!,
                  style: t.caption.copyWith(color: t.textSecondary, fontSize: 12),
                ),
              if (widget.actionLabel != null && widget.onAction != null)
                SizedBox(
                  height: isMobile ? 44 : 36,
                  child: FilledButton.icon(
                    onPressed: widget.onAction,
                    icon: const Icon(Icons.arrow_forward_rounded, size: 16),
                    label: Text(widget.actionLabel!),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Dismissible zero-training contextual hint banner persisted per userId + screenKey.
class ContextualHintBanner extends StatefulWidget {
  final String userId;
  final String screenKey;
  final String whyText;
  final String nextText;
  final String? actionLabel;
  final VoidCallback? onAction;

  const ContextualHintBanner({
    super.key,
    required this.userId,
    required this.screenKey,
    required this.whyText,
    required this.nextText,
    this.actionLabel,
    this.onAction,
  });

  @override
  State<ContextualHintBanner> createState() => _ContextualHintBannerState();
}

class _ContextualHintBannerState extends State<ContextualHintBanner> {
  late bool _dismissed;

  String get _storageKey => 'hint_dismissed_${widget.userId}_${widget.screenKey}';

  @override
  void initState() {
    super.initState();
    _dismissed = getLocalStorage(_storageKey) == 'true';
  }

  void _dismiss() {
    setLocalStorage(_storageKey, 'true');
    setState(() => _dismissed = true);
  }

  @override
  Widget build(BuildContext context) {
    if (_dismissed) return const SizedBox.shrink();
    final t = AppTokens.of(context);

    return Container(
      padding: EdgeInsets.symmetric(horizontal: t.spaceLg, vertical: t.spaceMd),
      decoration: BoxDecoration(
        color: t.accentPrimary.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(t.radiusMd),
        border: Border.all(color: t.accentPrimary.withValues(alpha: 0.30), width: 1),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.lightbulb_outline_rounded, size: 20, color: t.accentPrimary),
          SizedBox(width: t.spaceMd),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(
                        text: "Why you're seeing this: ",
                        style: t.caption.copyWith(fontWeight: FontWeight.w700, color: t.textPrimary),
                      ),
                      TextSpan(
                        text: widget.whyText,
                        style: t.caption.copyWith(color: t.textSecondary),
                      ),
                    ],
                  ),
                ),
                SizedBox(height: t.spaceXs),
                Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(
                        text: 'What to do next: ',
                        style: t.caption.copyWith(fontWeight: FontWeight.w700, color: t.accentPrimary),
                      ),
                      TextSpan(
                        text: widget.nextText,
                        style: t.caption.copyWith(fontWeight: FontWeight.w600, color: t.textPrimary),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (widget.actionLabel != null && widget.onAction != null)
            TextButton(
              onPressed: widget.onAction,
              child: Text(widget.actionLabel!),
            ),
          InkWell(
            onTap: _dismiss,
            borderRadius: BorderRadius.circular(22),
            child: SizedBox(
              width: 44,
              height: 44,
              child: Icon(Icons.close_rounded, size: 18, color: t.textSecondary),
            ),
          ),
        ],
      ),
    );
  }
}
