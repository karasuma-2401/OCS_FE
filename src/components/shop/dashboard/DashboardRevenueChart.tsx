import { useId, useMemo, useState } from 'react';
import type { OverviewSeriesPoint } from '@/api/reports';
import { EmptyState } from '@/components/shared';
import { formatCompactVnd, formatMoney } from './dashboardData';

type ChartViewMode = 'total' | 'split';

function buildMonotonePath(points: ReadonlyArray<{ x: number; y: number }>, baseY: number): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;

  const n = points.length;
  const dx: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const stepX = points[i + 1].x - points[i].x || 1;
    dx.push(stepX);
    slopes.push((points[i + 1].y - points[i].y) / stepX);
  }

  const tangents = new Array<number>(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    tangents[i] = slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
  }

  let d = `M ${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const seg = dx[i] / 3;
    const cp1x = points[i].x + seg;
    const cp1y = Math.min(baseY, points[i].y + tangents[i] * seg);
    const cp2x = points[i + 1].x - seg;
    const cp2y = Math.min(baseY, points[i + 1].y - tangents[i + 1] * seg);
    d += ` C ${cp1x.toFixed(2)},${cp1y.toFixed(2)} ${cp2x.toFixed(2)},${cp2y.toFixed(2)} ${points[i + 1].x.toFixed(2)},${points[i + 1].y.toFixed(2)}`;
  }
  return d;
}

export function DashboardRevenueChart({ series }: { series: OverviewSeriesPoint[] }) {
  const uid = useId().replace(/:/g, '');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [mode, setMode] = useState<ChartViewMode>('total');

  const maxValue = useMemo(
    () => Math.max(0, ...series.map(point => point.posTotalRevenue)),
    [series],
  );

  const peakPoint = useMemo(
    () =>
      series.reduce<OverviewSeriesPoint | undefined>(
        (best, point) => (!best || point.posTotalRevenue > best.posTotalRevenue ? point : best),
        undefined,
      ),
    [series],
  );

  const hasMethodBreakdown = useMemo(
    () =>
      series.some(
        point =>
          (point.posCashRevenue ?? 0) > 0 ||
          (point.posVietQrRevenue ?? 0) > 0 ||
          (point.posOtherRevenue ?? 0) > 0,
      ),
    [series],
  );

  const activeKey = hoveredKey ?? selectedKey ?? peakPoint?.bucketKey ?? null;
  const activePoint = series.find(point => point.bucketKey === activeKey) ?? peakPoint;

  if (series.length === 0 || maxValue === 0) {
    return (
      <EmptyState
        className="min-h-56 border-0 bg-transparent py-10"
        title="Chưa có doanh thu trong kỳ"
        description="Biểu đồ sẽ tự động hiển thị ngay khi cửa hàng có giao dịch POS thành công."
      />
    );
  }

  const chartHeight = 204;
  const topPad = 18;
  const bottomPad = 4;
  const plotHeight = chartHeight - topPad - bottomPad;
  const baseY = topPad + plotHeight;
  const niceMax = maxValue > 0 ? maxValue : 1;
  const vbWidth = 640;
  const colStep = vbWidth / Math.max(series.length, 1);
  const barWidth = Math.min(28, Math.max(7, colStep * 0.42));

  const nodes = series.map((point, index) => {
    const cx = colStep * index + colStep / 2;
    const totalRatio = Math.max(0, Math.min(1, point.posTotalRevenue / niceMax));
    const totalH = point.posTotalRevenue > 0 ? Math.max(3, totalRatio * plotHeight) : 0;
    const y = baseY - totalH;

    const cashVal = Math.max(0, point.posCashRevenue ?? 0);
    const qrVal = Math.max(0, point.posVietQrRevenue ?? 0);
    const otherVal = Math.max(0, point.posOtherRevenue ?? 0);
    const sumMethods = cashVal + qrVal + otherVal;
    const methodScale = sumMethods > 0 ? totalH / sumMethods : 0;

    return {
      point,
      index,
      cx,
      y,
      totalH,
      cashH: cashVal * methodScale,
      qrH: qrVal * methodScale,
      otherH: otherVal * methodScale,
    };
  });

  const linePath = buildMonotonePath(
    nodes.map(node => ({ x: node.cx, y: node.y })),
    baseY,
  );
  const areaPath =
    nodes.length > 1
      ? `${linePath} L ${nodes[nodes.length - 1].cx.toFixed(2)},${baseY} L ${nodes[0].cx.toFixed(2)},${baseY} Z`
      : '';

  const labelStep = series.length <= 10 ? 1 : Math.ceil(series.length / 7);
  const activeNode = nodes.find(node => node.point.bucketKey === activePoint?.bucketKey) ?? nodes[0];
  const isPeakActive = Boolean(peakPoint && activePoint && peakPoint.bucketKey === activePoint.bucketKey);

  return (
    <div className="space-y-4">
      {/* Unboxed inline readout & minimal mode switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1"
          aria-live="polite"
          aria-atomic="true"
        >
          <span className="text-xs font-semibold text-[#756A72]">
            {activePoint?.label}
          </span>
          <span className="text-base font-bold tracking-tight tabular-nums text-[#28252E]">
            {formatMoney(activePoint?.posTotalRevenue ?? 0)}
          </span>
          {isPeakActive && (
            <span className="text-[11px] font-semibold text-brand-highlight">
              · Cao nhất kỳ
            </span>
          )}
          {activePoint && hasMethodBreakdown && (
            <div className="flex flex-wrap items-center gap-3 pl-1 text-xs text-[#756A72]">
              {(activePoint.posCashRevenue ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span className="size-1.5 rounded-full bg-brand-blue" aria-hidden="true" />
                  Tiền mặt {formatMoney(activePoint.posCashRevenue)}
                </span>
              )}
              {(activePoint.posVietQrRevenue ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span className="size-1.5 rounded-full bg-brand-pink" aria-hidden="true" />
                  VietQR {formatMoney(activePoint.posVietQrRevenue)}
                </span>
              )}
            </div>
          )}
        </div>

        {hasMethodBreakdown && (
          <div
            role="group"
            aria-label="Chế độ hiển thị biểu đồ"
            className="inline-flex shrink-0 items-center gap-1 text-xs"
          >
            <button
              type="button"
              aria-pressed={mode === 'total'}
              onClick={() => setMode('total')}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors ${
                mode === 'total'
                  ? 'bg-[#F5EEF2] text-brand-highlight'
                  : 'text-[#756A72] hover:text-[#28252E]'
              }`}
            >
              Tổng thu
            </button>
            <button
              type="button"
              aria-pressed={mode === 'split'}
              onClick={() => setMode('split')}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors ${
                mode === 'split'
                  ? 'bg-[#F5EEF2] text-brand-highlight'
                  : 'text-[#756A72] hover:text-[#28252E]'
              }`}
            >
              Tiền mặt / QR
            </button>
          </div>
        )}
      </div>

      {/* Plot area */}
      <div className="flex gap-3">
        {/* Y-axis labels */}
        <div
          className="flex shrink-0 flex-col justify-between pb-6 pt-3 text-right text-[11px] font-medium tabular-nums text-[#8A7F87]"
          style={{ width: '38px', height: `${chartHeight + 24}px` }}
          aria-hidden="true"
        >
          <span>{formatCompactVnd(niceMax)}</span>
          <span>{formatCompactVnd(niceMax / 2)}</span>
          <span>0</span>
        </div>

        {/* SVG + Interactive overlay */}
        <div className="min-w-0 flex-1 overflow-x-auto pb-1">
          <div
            className="relative"
            style={{ minWidth: series.length > 14 ? `${series.length * 30}px` : undefined }}
            onMouseLeave={() => setHoveredKey(null)}
          >
            <svg
              viewBox={`0 0 ${vbWidth} ${chartHeight}`}
              preserveAspectRatio="none"
              className="block w-full overflow-visible"
              style={{ height: `${chartHeight}px` }}
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={`${uid}-area`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8D536C" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#8D536C" stopOpacity="0.00" />
                </linearGradient>
              </defs>

              {/* Hairline horizontal gridlines */}
              {[0, 0.5, 1].map(step => {
                const gy = topPad + plotHeight * step;
                return (
                  <line
                    key={step}
                    x1={0}
                    x2={vbWidth}
                    y1={gy}
                    y2={gy}
                    stroke="#E9E2E6"
                    strokeOpacity={step === 1 ? 1 : 0.75}
                    strokeDasharray={step === 1 ? undefined : '3 4'}
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}

              {/* Vertical guide on active bucket */}
              {activeNode && (
                <line
                  x1={activeNode.cx}
                  x2={activeNode.cx}
                  y1={topPad}
                  y2={baseY}
                  stroke="#8D536C"
                  strokeOpacity={0.22}
                  strokeDasharray="2 3"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              )}

              {/* Mode: Total — clean Stripe-inspired area + spline + understated bar */}
              {mode === 'total' && (
                <>
                  {areaPath && <path d={areaPath} fill={`url(#${uid}-area)`} />}
                  {nodes.map(node => {
                    const isActive = node.point.bucketKey === activePoint?.bucketKey;
                    if (node.totalH <= 0) return null;
                    return (
                      <rect
                        key={node.point.bucketKey}
                        x={node.cx - barWidth / 2}
                        y={node.y}
                        width={barWidth}
                        height={node.totalH}
                        rx={Math.min(4, barWidth / 2)}
                        fill={isActive ? '#8D536C' : '#F3DFE8'}
                        fillOpacity={isActive ? 0.22 : 0.75}
                      />
                    );
                  })}
                  {nodes.length > 1 && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#8D536C"
                      strokeWidth={2}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </>
              )}

              {/* Mode: Split by payment method */}
              {mode === 'split' &&
                nodes.map(node => {
                  const isActive = node.point.bucketKey === activePoint?.bucketKey;
                  if (node.totalH <= 0) return null;
                  const x = node.cx - barWidth / 2;
                  const cashY = baseY - node.cashH;
                  const qrY = cashY - node.qrH;
                  const otherY = qrY - node.otherH;
                  return (
                    <g key={node.point.bucketKey} opacity={isActive ? 1 : 0.72}>
                      {node.cashH > 0 && (
                        <rect
                          x={x}
                          y={cashY}
                          width={barWidth}
                          height={node.cashH}
                          rx={node.qrH <= 0 && node.otherH <= 0 ? 4 : 1.5}
                          fill="var(--color-brand-blue)"
                        />
                      )}
                      {node.qrH > 0 && (
                        <rect
                          x={x}
                          y={qrY}
                          width={barWidth}
                          height={node.qrH}
                          rx={node.otherH <= 0 ? 4 : 1.5}
                          fill="var(--color-brand-pink)"
                        />
                      )}
                      {node.otherH > 0 && (
                        <rect
                          x={x}
                          y={otherY}
                          width={barWidth}
                          height={node.otherH}
                          rx={4}
                          fill="var(--color-brand-lavender)"
                        />
                      )}
                    </g>
                  );
                })}
            </svg>

            {/* Crisp circular HTML nodes for spline points */}
            {mode === 'total' && (
              <div
                className="pointer-events-none absolute inset-x-0 top-0"
                style={{ height: `${chartHeight}px` }}
                aria-hidden="true"
              >
                {nodes.map(node => {
                  const isActive = node.point.bucketKey === activePoint?.bucketKey;
                  if (!isActive && node.point.posTotalRevenue <= 0) return null;
                  const leftPct = ((node.index + 0.5) / series.length) * 100;
                  const topPct = (node.y / chartHeight) * 100;
                  return (
                    <span
                      key={`dot-${node.point.bucketKey}`}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-150 motion-reduce:transition-none ${
                        isActive
                          ? 'size-2.5 border-2 border-white bg-[#28252E] ring-2 ring-[#8D536C]/35'
                          : 'size-1.5 border border-[#8D536C] bg-white'
                      }`}
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    />
                  );
                })}
              </div>
            )}

            {/* Synchronized accessible interactive columns + X-axis labels */}
            <div
              className="absolute inset-x-0 top-0 flex"
              style={{ height: `${chartHeight + 24}px` }}
              role="group"
              aria-label="Doanh thu theo thời gian"
            >
              {series.map((point, index) => {
                const isActive = point.bucketKey === activePoint?.bucketKey;
                const showLabel =
                  index % labelStep === 0 || index === series.length - 1;
                return (
                  <button
                    key={point.bucketKey}
                    type="button"
                    onMouseEnter={() => setHoveredKey(point.bucketKey)}
                    onFocus={() => setSelectedKey(point.bucketKey)}
                    onClick={() => setSelectedKey(point.bucketKey)}
                    aria-pressed={isActive}
                    aria-label={`${point.label}: ${formatMoney(point.posTotalRevenue)}`}
                    className="group flex flex-1 cursor-pointer flex-col items-center justify-end rounded-md focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-highlight"
                  >
                    <span
                      className={`mt-auto pt-2 text-[11px] leading-none tabular-nums transition-colors ${
                        isActive
                          ? 'font-bold text-[#28252E]'
                          : 'font-medium text-[#8A7F87] group-hover:text-brand-highlight'
                      }`}
                      aria-hidden="true"
                    >
                      {showLabel ? point.label : ''}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="h-6" aria-hidden="true" />
          </div>
        </div>
      </div>

      {mode === 'split' && (
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#756A72]">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-brand-blue" aria-hidden="true" /> Tiền mặt
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-brand-pink" aria-hidden="true" /> VietQR
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-brand-lavender" aria-hidden="true" /> Khác
          </span>
        </div>
      )}
    </div>
  );
}
