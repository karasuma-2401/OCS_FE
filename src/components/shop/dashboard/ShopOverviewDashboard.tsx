import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight, CalendarDays, CheckCheck, LayoutDashboard,
  RefreshCw, ShoppingCart, TrendingDown, TrendingUp,
} from 'lucide-react';
import type { PosRevenueDetail } from '@/api/reports';
import { canAccessScreen, screenPaths, type ShopNavId } from '@/auth/permissions';
import {
  AlertBanner, Button, EmptyState, ErrorState, Skeleton, SkeletonLoading,
} from '@/components/shared';
import { useAuth } from '@/context/AuthContext';
import { DashboardRevenueChart } from './DashboardRevenueChart';
import {
  activeAppointments, averageOrderValue, formatMoney, getDashboardAccess,
  getDashboardRange, loadOperationsSectionData, loadReportSectionData,
  revenueChange, totalEstimatedItems, vietnamGreeting, vietnamToday,
  type DashboardData, type DashboardPeriod,
} from './dashboardData';

const periods: { id: DashboardPeriod; label: string }[] = [
  { id: 'today', label: 'Hôm nay' },
  { id: '7days', label: '7 ngày qua' },
  { id: 'month', label: 'Tháng này' },
];

const sheetClass = 'overflow-hidden rounded-2xl border border-[#E9E2E6] bg-white shadow-[0_1px_2px_rgba(40,37,46,0.03)]';
const linkClass = 'inline-flex items-center gap-1 text-xs font-semibold text-brand-highlight transition-colors hover:text-[#28252E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-highlight';

function paymentDotClass(method: string): string {
  if (method === 'Cash') return 'bg-brand-blue';
  if (method === 'VietQr') return 'bg-brand-pink';
  return 'bg-brand-lavender';
}

function formatShortTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '—';
  }
}

export function ShopOverviewDashboard() {
  const { user, hasRole } = useAuth();
  const navigate = useNavigate();
  const permissions = user?.permissions ?? [];
  const access = getDashboardAccess(permissions);
  const canOpen = (id: ShopNavId) => canAccessScreen(permissions, id);
  const today = vietnamToday();

  const [period, setPeriod] = useState<DashboardPeriod>('7days');
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<DashboardData | null>(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [opsLoading, setOpsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const range = useMemo(() => getDashboardRange(period, today), [period, today]);
  const reload = () => setRefresh(value => value + 1);
  const lastUserIdRef = useRef(user?.id);

  useEffect(() => {
    if (lastUserIdRef.current !== user?.id) {
      lastUserIdRef.current = user?.id;
      setData(null);
    }
  }, [user?.id]);

  // Independent report loading: changing period never reloads inventory or appointments
  useEffect(() => {
    let active = true;
    if (!access.reports) {
      setReportLoading(false);
      return;
    }
    setReportLoading(true);
    setLoadError(false);
    void loadReportSectionData(range, access.reports)
      .then(reportResult => {
        if (!active) return;
        setData(prev => ({
          overview: reportResult.overview,
          comparison: reportResult.comparison,
          payments: reportResult.payments,
          inventory: prev?.inventory ?? { data: null, error: null },
          appointments: prev?.appointments ?? { data: null, error: null },
          updatedAt: reportResult.updatedAt,
        }));
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setReportLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, access.reports, refresh, user?.id]);

  // Independent operations loading (inventory + today's appointments)
  useEffect(() => {
    let active = true;
    if (!access.inventory && !access.appointments) {
      setOpsLoading(false);
      return;
    }
    setOpsLoading(true);
    setLoadError(false);
    void loadOperationsSectionData(
      { inventory: access.inventory, appointments: access.appointments },
      today,
    )
      .then(opsResult => {
        if (!active) return;
        setData(prev => ({
          overview: prev?.overview ?? { data: null, error: null },
          comparison: prev?.comparison ?? { data: null, error: null },
          payments: prev?.payments ?? { data: null, error: null },
          inventory: opsResult.inventory,
          appointments: opsResult.appointments,
          updatedAt: opsResult.updatedAt,
        }));
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setOpsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [today, access.inventory, access.appointments, refresh, user?.id]);

  const anyLoading = reportLoading || opsLoading;
  const overview = access.reports ? data?.overview.data : null;
  const comparisonOverview = access.reports ? data?.comparison.data : null;
  const payments = access.reports ? data?.payments.data : null;
  const inventory = access.inventory ? data?.inventory.data : null;
  const appointments = access.appointments ? data?.appointments.data : null;

  const pendingAppointments = useMemo(
    () => activeAppointments(appointments ?? []),
    [appointments],
  );
  const checkedInCount = useMemo(
    () => pendingAppointments.filter(item => item.status === 'CheckedIn').length,
    [pendingAppointments],
  );
  const validTodayAppointmentsCount = useMemo(
    () => (appointments ?? []).filter(item => item.status !== 'Cancelled' && item.status !== 'NoShow').length,
    [appointments],
  );
  const estimatedIntakeItems = useMemo(
    () => totalEstimatedItems(pendingAppointments),
    [pendingAppointments],
  );

  const comparison =
    overview && comparisonOverview
      ? revenueChange(overview.posRevenue, comparisonOverview.posRevenue)
      : null;
  const aov = overview ? averageOrderValue(overview.posRevenue, overview.posInvoiceCount) : null;
  const recentTransactions: PosRevenueDetail[] = payments?.details?.items?.slice(0, 5) ?? [];

  const shortDate = (iso: string) => iso.split('-').reverse().join('/');
  const updatedTime = data?.updatedAt ? formatShortTime(data.updatedAt) : null;
  const greetingName = user?.fullName?.trim().split(/\s+/).at(-1);
  const formattedToday = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${today}T00:00:00+07:00`));

  const canOpenExpiry = canOpen('expiry') || hasRole('Admin');
  const expiryHref = canOpenExpiry ? screenPaths.expiry : `${screenPaths.inventory}?status=Expired`;

  const tasks: {
    id: string;
    title: string;
    description: string;
    count: number;
    href: string;
    dotClass: string;
    countClass: string;
  }[] = [];

  if (access.inventory && inventory) {
    if (inventory.expiredCount > 0) {
      tasks.push({
        id: 'expired',
        title: 'Hàng ký gửi đã hết hạn',
        description: 'Xác nhận trả khách hoặc xử lý hàng quá hạn ký gửi.',
        count: inventory.expiredCount,
        href: expiryHref,
        dotClass: 'bg-state-danger-icon',
        countClass: 'text-state-danger',
      });
    }
    if (inventory.pendingProcessingCount > 0) {
      const detailParts: string[] = [];
      if ((inventory.pendingApprovalCount ?? 0) > 0) {
        detailParts.push(`${inventory.pendingApprovalCount} chờ duyệt`);
      }
      if ((inventory.readyToOfferCount ?? 0) > 0) {
        detailParts.push(`${inventory.readyToOfferCount} sẵn sàng mở bán`);
      }
      tasks.push({
        id: 'processing',
        title: 'Sản phẩm chờ xử lý',
        description:
          detailParts.length > 0
            ? `${detailParts.join(' · ')} — hoàn thiện và mở bán.`
            : 'Hoàn thiện thông tin, xếp vị trí và mở bán.',
        count: inventory.pendingProcessingCount,
        href: `${screenPaths.inventory}?status=PendingProcessing`,
        dotClass: 'bg-state-warning-icon',
        countClass: 'text-state-warning-strong',
      });
    }
    if (inventory.unassignedLocationCount > 0) {
      tasks.push({
        id: 'location',
        title: 'Sản phẩm chưa có vị trí',
        description: 'Gán mã kệ để tra cứu và lấy hàng nhanh tại quầy.',
        count: inventory.unassignedLocationCount,
        href: `${screenPaths.inventory}?unassigned=true`,
        dotClass: 'bg-state-info-icon',
        countClass: 'text-state-info',
      });
    }
  }
  if (access.reports && overview && overview.pendingPosTransactionCount > 0) {
    tasks.push({
      id: 'payment',
      title: 'Giao dịch chờ thanh toán',
      description: 'Đối soát các giao dịch POS chưa hoàn tất.',
      count: overview.pendingPosTransactionCount,
      href: canOpen('pos') ? screenPaths.pos : screenPaths.reports,
      dotClass: 'bg-state-warning-icon',
      countClass: 'text-state-warning-strong',
    });
  }

  const taskErrors = [
    access.inventory && data?.inventory.error,
    access.reports && data?.overview.error,
  ].filter(Boolean) as string[];
  const hasTaskData = (access.inventory && !!inventory) || (access.reports && !!overview);
  const hasAnyDataAccess = access.reports || access.inventory || access.appointments;

  // Inventory bar proportions
  const invTotal = inventory?.totalCount ?? 0;
  const invOnSale = inventory?.onSaleCount ?? 0;
  const invPending = inventory?.pendingProcessingCount ?? 0;
  const invExpired = inventory?.expiredCount ?? 0;
  const invUnassigned = inventory?.unassignedLocationCount ?? 0;
  const invOnSalePct = invTotal > 0 ? Math.round((invOnSale / invTotal) * 100) : 0;
  const invBarBase = Math.max(invTotal, invOnSale + invPending + invExpired, 1);
  const invBarSegments = [
    { key: 'onSale', value: invOnSale, color: 'bg-state-success-icon' },
    { key: 'pending', value: invPending, color: 'bg-state-warning-icon' },
    { key: 'expired', value: invExpired, color: 'bg-state-danger-icon' },
  ].filter(seg => seg.value > 0);

  const hasLeftColumn = access.reports || access.inventory;
  const hasRightColumn = access.appointments || access.reports;
  const gridColsClass =
    hasLeftColumn && hasRightColumn
      ? access.reports
        ? 'xl:grid-cols-12'
        : 'xl:grid-cols-12'
      : '';
  const leftSpanClass = access.reports ? 'xl:col-span-8' : 'xl:col-span-7';
  const rightSpanClass = access.reports ? 'xl:col-span-4' : 'xl:col-span-5';

  return (
    <div className="space-y-5">
      {/* Clean Top Bar */}
      <header className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#756A72]">
            <time dateTime={today} className="font-medium capitalize">
              {formattedToday}
            </time>
            <span aria-hidden="true">·</span>
            <span role="status" className="inline-flex items-center gap-1.5">
              <span
                className={`size-1.5 rounded-full ${
                  anyLoading
                    ? 'animate-pulse bg-brand-pink'
                    : loadError
                      ? 'bg-state-danger-icon'
                      : 'bg-state-success-icon'
                }`}
                aria-hidden="true"
              />
              {anyLoading
                ? 'Đang đồng bộ…'
                : loadError
                  ? 'Cập nhật chưa thành công'
                  : updatedTime
                    ? `Cập nhật ${updatedTime}`
                    : 'Sẵn sàng'}
            </span>
          </div>
          <h2 className="mt-1 text-[clamp(1.4rem,2vw,1.75rem)] font-bold leading-tight tracking-[-0.03em] text-[#28252E]">
            {vietnamGreeting()}, {greetingName || 'bạn'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {access.reports && (
            <div
              role="group"
              aria-label="Khoảng thời gian báo cáo"
              className="inline-flex items-center rounded-xl border border-[#E9E2E6] bg-white p-0.5"
            >
              {periods.map(item => {
                const active = period === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (period !== item.id) setPeriod(item.id);
                    }}
                    className={`min-h-8.5 cursor-pointer rounded-[10px] px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-highlight ${
                      active
                        ? 'bg-[#28252E] text-white'
                        : 'text-[#61575F] hover:text-[#28252E]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          <Button
            variant="outline"
            size="md"
            className="!min-h-9.5 !border-[#E9E2E6] !bg-white !px-3 !text-xs !font-semibold !text-[#28252E] hover:!border-[#D8CDD3] hover:!bg-[#FAF7F9]"
            startIcon={<RefreshCw size={14} className={anyLoading ? 'animate-spin' : ''} aria-hidden="true" />}
            loading={anyLoading}
            loadingText="Đang tải"
            onClick={reload}
          >
            Làm mới
          </Button>

          {canOpen('pos') && (
            <Button
              size="md"
              className="!min-h-9.5 !bg-[#28252E] !px-3.5 !text-xs !font-semibold !text-white hover:!bg-[#3B3544]"
              startIcon={<ShoppingCart size={15} className="text-brand-pink" aria-hidden="true" />}
              onClick={() => navigate(screenPaths.pos)}
            >
              Mở POS
            </Button>
          )}
        </div>
      </header>

      {loadError && (
        <ErrorState
          title="Không thể tải tổng quan"
          description="Vui lòng thử tải lại dữ liệu cửa hàng."
          onRetry={reload}
        />
      )}

      {/* Unified Atelier 8 / 4 Grid */}
      {hasAnyDataAccess && (
        <div className={`grid items-start gap-5 ${gridColsClass}`}>
          {/* LEFT WORKSPACE: Financial Performance + Unified Inventory & Action Queue */}
          {hasLeftColumn && (
            <div className={`min-w-0 space-y-5 ${hasRightColumn ? leftSpanClass : ''}`}>
              {/* Sheet 1: Unified KPI Rail + Revenue Chart (Stripe/Shopify style, 1 seamless surface) */}
              {access.reports && (
                <section className={sheetClass} aria-label="Hiệu suất kinh doanh">
                  {/* Unified Metric Strip with 1px hairline dividers */}
                  <div
                    className={`grid grid-cols-2 divide-y divide-[#EFE9EC] border-b border-[#EFE9EC] lg:grid-cols-4 lg:divide-x lg:divide-y-0 ${
                      reportLoading && overview ? 'opacity-65 transition-opacity' : ''
                    }`}
                    aria-busy={reportLoading}
                  >
                    {/* Primary Metric: POS Revenue */}
                    <div className="relative p-4 sm:p-5">
                      <span
                        className="absolute inset-x-0 top-0 h-0.5 bg-brand-highlight"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-medium text-[#756A72]">Doanh thu POS</p>
                      {reportLoading && !overview ? (
                        <div className="mt-2.5 space-y-2">
                          <Skeleton className="h-7 w-3/4" />
                          <Skeleton className="h-3.5 w-1/2" />
                        </div>
                      ) : (
                        <>
                          <p className="mt-2 text-[clamp(1.25rem,1.8vw,1.55rem)] font-bold leading-none tracking-[-0.03em] tabular-nums text-[#28252E]">
                            {overview ? formatMoney(overview.posRevenue) : '—'}
                          </p>
                          <p className="mt-2 text-xs">
                            {comparison !== null ? (
                              <span
                                className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                                  comparison < 0
                                    ? 'text-state-danger'
                                    : comparison > 0
                                      ? 'text-state-success'
                                      : 'text-[#756A72]'
                                }`}
                              >
                                {comparison < 0 ? (
                                  <TrendingDown size={13} aria-hidden="true" />
                                ) : (
                                  <TrendingUp size={13} aria-hidden="true" />
                                )}
                                {`${comparison > 0 ? '+' : ''}${comparison.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% so với kỳ trước`}
                              </span>
                            ) : (
                              <span className="text-[#8A7F87]">
                                {data?.comparison.error
                                  ? 'Chưa tải được kỳ trước'
                                  : 'Kỳ trước chưa có doanh thu'}
                              </span>
                            )}
                          </p>
                        </>
                      )}
                    </div>

                    {/* Invoices & AOV */}
                    <div className="p-4 sm:p-5">
                      <p className="text-xs font-medium text-[#756A72]">Hóa đơn đã thu</p>
                      {reportLoading && !overview ? (
                        <div className="mt-2.5 space-y-2">
                          <Skeleton className="h-7 w-1/2" />
                          <Skeleton className="h-3.5 w-2/3" />
                        </div>
                      ) : (
                        <>
                          <p className="mt-2 text-[clamp(1.25rem,1.8vw,1.55rem)] font-bold leading-none tracking-[-0.03em] tabular-nums text-[#28252E]">
                            {overview ? overview.posInvoiceCount.toLocaleString('vi-VN') : '—'}
                          </p>
                          <p className="mt-2 truncate text-xs text-[#756A72] tabular-nums">
                            {aov !== null ? `TB ${formatMoney(aov)} / đơn` : `${shortDate(range.from)} – ${shortDate(range.to)}`}
                          </p>
                        </>
                      )}
                    </div>

                    {/* Consignment Commission */}
                    <div className="p-4 sm:p-5">
                      <p className="text-xs font-medium text-[#756A72]">Hoa hồng ký gửi</p>
                      {reportLoading && !overview ? (
                        <div className="mt-2.5 space-y-2">
                          <Skeleton className="h-7 w-2/3" />
                          <Skeleton className="h-3.5 w-1/2" />
                        </div>
                      ) : (
                        <>
                          <p className="mt-2 text-[clamp(1.25rem,1.8vw,1.55rem)] font-bold leading-none tracking-[-0.03em] tabular-nums text-[#28252E]">
                            {overview ? formatMoney(overview.completedCommission ?? 0) : '—'}
                          </p>
                          <p className="mt-2 text-xs text-[#756A72] tabular-nums">
                            {overview
                              ? `${(overview.completedPayoutCount ?? 0).toLocaleString('vi-VN')} lệnh quyết toán`
                              : 'Trong kỳ đã chọn'}
                          </p>
                        </>
                      )}
                    </div>

                    {/* Buyout Resale Profit */}
                    <div className="p-4 sm:p-5">
                      <p className="text-xs font-medium text-[#756A72]">Lãi hàng thu mua</p>
                      {reportLoading && !overview ? (
                        <div className="mt-2.5 space-y-2">
                          <Skeleton className="h-7 w-2/3" />
                          <Skeleton className="h-3.5 w-1/2" />
                        </div>
                      ) : (
                        <>
                          <p className="mt-2 text-[clamp(1.25rem,1.8vw,1.55rem)] font-bold leading-none tracking-[-0.03em] tabular-nums text-[#28252E]">
                            {overview ? formatMoney(overview.buyoutResaleProfit ?? 0) : '—'}
                          </p>
                          <p className="mt-2 text-xs text-[#756A72] tabular-nums">
                            {overview
                              ? `${(overview.soldBuyoutProductCount ?? 0).toLocaleString('vi-VN')} món bán lại`
                              : 'Trong kỳ đã chọn'}
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Integrated Chart Body */}
                  <div className="p-5 sm:p-6">
                    {reportLoading && !overview ? (
                      <SkeletonLoading
                        variant="detail"
                        className="min-h-56"
                        label="Đang tải biểu đồ doanh thu…"
                      />
                    ) : data?.overview.error && !overview ? (
                      <ErrorState
                        title="Chưa tải được doanh thu"
                        description={data.overview.error}
                        onRetry={reload}
                      />
                    ) : overview ? (
                      <div className={reportLoading ? 'opacity-60 transition-opacity' : ''}>
                        <DashboardRevenueChart
                          key={`${range.from}-${range.to}`}
                          series={overview.series}
                        />
                      </div>
                    ) : null}
                  </div>

                  {/* Subtle Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE9EC] bg-[#FCFAFB] px-5 py-3 text-xs text-[#756A72] sm:px-6">
                    <span>
                      So sánh với kỳ {shortDate(range.previousFrom)} – {shortDate(range.previousTo)} · Kỳ hiện tại đang ghi nhận
                    </span>
                    <Link to={screenPaths.reports} className={linkClass}>
                      Xem báo cáo chi tiết <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                </section>
              )}

              {/* Sheet 2: Unified Inventory Health + Action Queue (zero duplication, zero nested cards) */}
              {(access.inventory || access.reports) && (
                <section className={sheetClass} aria-label="Kho hàng và công việc cần xử lý">
                  {/* Top Half: Inventory Pipeline (only when inventory permitted) */}
                  {access.inventory && (
                    <div className="border-b border-[#EFE9EC] p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[15px] font-bold tracking-[-0.015em] text-[#28252E]">
                          Sức khỏe kho hàng
                        </h3>
                        <Link to={screenPaths.inventory} className={linkClass}>
                          Quản lý kho <ArrowUpRight size={13} aria-hidden="true" />
                        </Link>
                      </div>

                      {opsLoading && !inventory ? (
                        <div className="mt-4 space-y-3" aria-busy="true">
                          <Skeleton className="h-7 w-1/3" />
                          <Skeleton className="h-2 w-full rounded-full" />
                        </div>
                      ) : data?.inventory.error ? (
                        <div className="mt-3">
                          <AlertBanner
                            variant="warning"
                            message={data.inventory.error}
                            action={{ label: 'Thử lại', onClick: reload }}
                          />
                        </div>
                      ) : inventory ? (
                        <div className="mt-4 space-y-3.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
                            <div className="flex items-baseline gap-2">
                              <span className="text-2xl font-bold leading-none tracking-[-0.03em] tabular-nums text-[#28252E]">
                                {invOnSale.toLocaleString('vi-VN')}
                              </span>
                              <span className="text-xs text-[#756A72]">
                                sản phẩm đang bán / {invTotal.toLocaleString('vi-VN')} trong kho ({invOnSalePct}%)
                              </span>
                            </div>

                            {/* Clean inline clickable breakdown — no nested boxes */}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                              <Link
                                to={`${screenPaths.inventory}?status=OnSale`}
                                className="inline-flex items-center gap-1.5 text-[#5D535B] hover:text-brand-highlight"
                              >
                                <span className="size-1.5 rounded-full bg-state-success-icon" aria-hidden="true" />
                                Đang bán <strong className="tabular-nums text-[#28252E]">{invOnSale.toLocaleString('vi-VN')}</strong>
                              </Link>
                              <Link
                                to={`${screenPaths.inventory}?status=PendingProcessing`}
                                className="inline-flex items-center gap-1.5 text-[#5D535B] hover:text-brand-highlight"
                              >
                                <span className="size-1.5 rounded-full bg-state-warning-icon" aria-hidden="true" />
                                Chờ xử lý <strong className="tabular-nums text-[#28252E]">{invPending.toLocaleString('vi-VN')}</strong>
                              </Link>
                              <Link
                                to={`${screenPaths.inventory}?unassigned=true`}
                                className="inline-flex items-center gap-1.5 text-[#5D535B] hover:text-brand-highlight"
                              >
                                <span className="size-1.5 rounded-full bg-state-info-icon" aria-hidden="true" />
                                Chưa xếp kệ <strong className="tabular-nums text-[#28252E]">{invUnassigned.toLocaleString('vi-VN')}</strong>
                              </Link>
                              <Link
                                to={expiryHref}
                                className={`inline-flex items-center gap-1.5 hover:text-state-danger ${
                                  invExpired > 0 ? 'font-medium text-state-danger' : 'text-[#5D535B]'
                                }`}
                              >
                                <span className="size-1.5 rounded-full bg-state-danger-icon" aria-hidden="true" />
                                Hết hạn <strong className="tabular-nums">{invExpired.toLocaleString('vi-VN')}</strong>
                              </Link>
                            </div>
                          </div>

                          <div
                            className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-[#F2EDF0]"
                            aria-hidden="true"
                          >
                            {invBarSegments.map(seg => (
                              <span
                                key={seg.key}
                                className={`${seg.color} first:rounded-l-full last:rounded-r-full`}
                                style={{ width: `${Math.max(1.5, (seg.value / invBarBase) * 100)}%` }}
                              />
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* Bottom Half: Prioritized Action Queue */}
                  <div className="p-5 sm:p-6">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="text-[15px] font-bold tracking-[-0.015em] text-[#28252E]">
                        Cần xử lý
                      </h3>
                      <span className="text-xs font-medium text-[#756A72] tabular-nums">
                        {opsLoading && !hasTaskData
                          ? 'Đang kiểm tra…'
                          : taskErrors.length > 0
                            ? 'Chưa đủ dữ liệu'
                            : tasks.length > 0
                              ? `${tasks.length} nhóm việc`
                              : 'Không có tồn đọng'}
                      </span>
                    </div>

                    {opsLoading && !hasTaskData ? (
                      <SkeletonLoading variant="list" count={2} label="Đang kiểm tra công việc…" />
                    ) : (
                      <>
                        {!access.inventory &&
                          taskErrors.map((error, index) => (
                            <AlertBanner
                              key={index}
                              variant="warning"
                              className="mb-3"
                              message={error}
                              action={{ label: 'Thử lại', onClick: reload }}
                            />
                          ))}
                        {tasks.length > 0 ? (
                          <ul className="-mx-2 divide-y divide-[#F3EEF1]">
                            {tasks.map(task => (
                              <li key={task.id}>
                                <Link
                                  to={task.href}
                                  className="group flex items-center gap-3 rounded-xl px-2.5 py-3 transition-colors hover:bg-[#FAF6F8] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-highlight motion-reduce:transition-none"
                                >
                                  <span
                                    className={`size-2 shrink-0 rounded-full ${task.dotClass}`}
                                    aria-hidden="true"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-[#28252E] group-hover:text-brand-highlight">
                                      {task.title}
                                    </p>
                                    <p className="mt-0.5 truncate text-xs text-[#756A72]">
                                      {task.description}
                                    </p>
                                  </div>
                                  <span className={`shrink-0 text-sm font-bold tabular-nums ${task.countClass}`}>
                                    {task.count.toLocaleString('vi-VN')}
                                  </span>
                                  <ArrowUpRight
                                    size={14}
                                    aria-hidden="true"
                                    className="shrink-0 text-[#9B8F97] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-highlight motion-reduce:transition-none"
                                  />
                                </Link>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          hasTaskData &&
                          !taskErrors.length && (
                            <div className="flex items-center gap-3 rounded-xl bg-[#FAF7F9] px-4 py-3.5 text-sm">
                              <CheckCheck size={18} className="shrink-0 text-state-success" aria-hidden="true" />
                              <div>
                                <p className="font-semibold text-[#28252E]">
                                  Các nhóm việc đang theo dõi đã xử lý xong
                                </p>
                                <p className="text-xs text-[#756A72]">
                                  Không có công việc tồn đọng trong dữ liệu bạn được phép xem.
                                </p>
                              </div>
                            </div>
                          )
                        )}
                        {tasks.length > 1 && (
                          <p className="mt-2.5 text-[11px] text-[#8A7F87]">
                            Một sản phẩm có thể thuộc nhiều nhóm việc; các số lượng không cộng dồn.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* RIGHT RAIL: Today's Appointments + Payment Breakdown & Recent POS Sales */}
          {hasRightColumn && (
            <div className={`min-w-0 space-y-5 ${hasLeftColumn ? rightSpanClass : ''}`}>
              {/* Sheet 3: Today's Appointments (unified summary + agenda, zero duplicate banner) */}
              {access.appointments && (
                <section className={sheetClass} aria-label="Lịch hẹn hôm nay">
                  <div className="border-b border-[#EFE9EC] p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[15px] font-bold tracking-[-0.015em] text-[#28252E]">
                        Lịch hẹn hôm nay
                      </h3>
                      <Link to={screenPaths.consignment} className={linkClass}>
                        Tiếp nhận <ArrowUpRight size={13} aria-hidden="true" />
                      </Link>
                    </div>

                    {/* Compact 3-column inline summary separated by hairlines */}
                    {!opsLoading && !data?.appointments.error && (
                      <div className="mt-3.5 grid grid-cols-3 divide-x divide-[#EFE9EC] text-left">
                        <div className="pr-3">
                          <span className="block text-[11px] text-[#756A72]">Tổng lịch</span>
                          <span
                            className={`mt-0.5 block text-lg font-bold leading-tight tabular-nums ${
                              validTodayAppointmentsCount > 0 ? 'text-[#28252E]' : 'text-[#A69BA2]'
                            }`}
                          >
                            {validTodayAppointmentsCount.toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <div className="px-3">
                          <span className="block text-[11px] text-[#756A72]">Tại quầy</span>
                          <span
                            className={`mt-0.5 block text-lg font-bold leading-tight tabular-nums ${
                              checkedInCount > 0 ? 'text-state-success' : 'text-[#A69BA2]'
                            }`}
                          >
                            {checkedInCount.toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <div className="pl-3">
                          <span className="block text-[11px] text-[#756A72]">Món dự kiến</span>
                          <span
                            className={`mt-0.5 block text-lg font-bold leading-tight tabular-nums ${
                              estimatedIntakeItems > 0 ? 'text-brand-highlight' : 'text-[#A69BA2]'
                            }`}
                          >
                            {estimatedIntakeItems.toLocaleString('vi-VN')}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-5">
                    {opsLoading && !appointments ? (
                      <SkeletonLoading variant="list" count={3} label="Đang tải lịch hẹn hôm nay…" />
                    ) : data?.appointments.error ? (
                      <ErrorState
                        title="Chưa tải được lịch hẹn"
                        description={data.appointments.error}
                        onRetry={reload}
                      />
                    ) : pendingAppointments.length > 0 ? (
                      <>
                        <ul className="-mx-2 divide-y divide-[#F3EEF1]">
                          {pendingAppointments.slice(0, 5).map(item => {
                            const isCheckedIn = item.status === 'CheckedIn';
                            return (
                              <li key={item.id}>
                                <Link
                                  to={`${screenPaths.consignment}?appointmentId=${encodeURIComponent(item.id)}`}
                                  className="group flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-[#FAF6F8] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-highlight motion-reduce:transition-none"
                                >
                                  <time className="w-11 shrink-0 text-xs font-bold tabular-nums text-[#28252E]">
                                    {item.startTime.slice(0, 5)}
                                  </time>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold text-[#28252E] group-hover:text-brand-highlight">
                                      {item.customerName}
                                    </p>
                                    <p className="mt-0.5 text-xs text-[#756A72]">
                                      {item.estimatedItemCount} sản phẩm dự kiến
                                    </p>
                                  </div>
                                  <span
                                    className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold ${
                                      isCheckedIn ? 'text-state-success' : 'text-brand-highlight'
                                    }`}
                                  >
                                    <span
                                      className={`size-1.5 rounded-full ${
                                        isCheckedIn ? 'bg-state-success-icon' : 'bg-brand-pink'
                                      }`}
                                      aria-hidden="true"
                                    />
                                    {isCheckedIn ? 'Đã đến quầy' : 'Đã đặt lịch'}
                                  </span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                        {pendingAppointments.length > 5 && (
                          <p className="mt-3 border-t border-[#EFE9EC] pt-2.5 text-xs text-[#756A72]">
                            Còn {pendingAppointments.length - 5} lịch hẹn khác trong hôm nay.
                          </p>
                        )}
                      </>
                    ) : (
                      <div className="py-5 text-center">
                        <CalendarDays size={20} className="mx-auto text-[#B5A9B1]" aria-hidden="true" />
                        <p className="mt-2 text-sm font-semibold text-[#28252E]">
                          {validTodayAppointmentsCount > 0
                            ? 'Đã tiếp nhận xong lịch hẹn hôm nay'
                            : 'Hôm nay chưa có lịch hẹn chờ'}
                        </p>
                        <p className="mt-1 text-xs text-[#756A72]">
                          Quầy tiếp nhận đang rảnh — bạn có thể xem các lịch sắp tới ở mục Tiếp nhận ký gửi.
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Sheet 4: Cashflow Breakdown + Recent POS Transactions (Stripe Payment Rail) */}
              {access.reports && (
                <section className={sheetClass} aria-label="Thanh toán và giao dịch gần nhất">
                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[15px] font-bold tracking-[-0.015em] text-[#28252E]">
                        Thanh toán trong kỳ
                      </h3>
                      {payments && payments.refundedAmount > 0 && (
                        <span className="text-xs font-medium text-state-warning-strong tabular-nums">
                          Hoàn {formatMoney(payments.refundedAmount)}
                        </span>
                      )}
                    </div>

                    {reportLoading && !payments ? (
                      <div className="mt-4">
                        <SkeletonLoading variant="list" count={3} label="Đang tải cơ cấu thanh toán…" />
                      </div>
                    ) : data?.payments.error && !payments ? (
                      <div className="mt-3">
                        <ErrorState
                          title="Chưa tải được thanh toán"
                          description={data.payments.error}
                          onRetry={reload}
                        />
                      </div>
                    ) : payments && payments.totalRevenue > 0 ? (
                      <div className={`mt-4 ${reportLoading ? 'opacity-60 transition-opacity' : ''}`}>
                        {/* Clean slim proportional bar */}
                        <div
                          className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-[#F2EDF0]"
                          aria-hidden="true"
                        >
                          {payments.breakdown.map(method => (
                            <span
                              key={method.method}
                              className={`${paymentDotClass(method.method)} first:rounded-l-full last:rounded-r-full`}
                              style={{
                                width: `${Math.max(0, Math.min(100, (method.amount / payments.totalRevenue) * 100))}%`,
                              }}
                            />
                          ))}
                        </div>

                        <dl className="mt-3.5 space-y-2.5 text-xs">
                          {payments.breakdown.map(method => {
                            const pct = (method.amount / payments.totalRevenue) * 100;
                            return (
                              <div key={method.method} className="flex items-center justify-between gap-2">
                                <dt className="inline-flex items-center gap-2 text-[#5D535B]">
                                  <span
                                    className={`size-2 shrink-0 rounded-full ${paymentDotClass(method.method)}`}
                                    aria-hidden="true"
                                  />
                                  <span>{method.label}</span>
                                  <span className="tabular-nums text-[#8A7F87]">
                                    {pct.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
                                  </span>
                                </dt>
                                <dd className="font-semibold tabular-nums text-[#28252E]">
                                  {formatMoney(method.amount)}
                                </dd>
                              </div>
                            );
                          })}
                        </dl>

                        {/* Recent POS Transactions directly underneath separated by hairline */}
                        {recentTransactions.length > 0 && (
                          <div className="mt-5 border-t border-[#EFE9EC] pt-4">
                            <div className="mb-2 flex items-center justify-between">
                              <span className="text-xs font-semibold text-[#28252E]">
                                Giao dịch gần nhất
                              </span>
                              <span className="text-[11px] text-[#8A7F87]">
                                {recentTransactions.length} đơn mới
                              </span>
                            </div>
                            <ul className="divide-y divide-[#F3EEF1]">
                              {recentTransactions.map(tx => (
                                <li
                                  key={tx.transactionId}
                                  className="flex items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={`size-1.5 shrink-0 rounded-full ${paymentDotClass(tx.paymentMethod)}`}
                                        aria-hidden="true"
                                      />
                                      <span className="truncate font-semibold tabular-nums text-[#28252E]">
                                        {tx.invoiceNumber}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 pl-3 text-[11px] text-[#8A7F87]">
                                      {formatShortTime(tx.occurredAt)} · {tx.itemCount} món
                                    </p>
                                  </div>
                                  <span className="shrink-0 font-semibold tabular-nums text-[#28252E]">
                                    {formatMoney(tx.amount)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="py-6 text-center">
                        <p className="text-sm font-semibold text-[#28252E]">Chưa có khoản thu</p>
                        <p className="mt-1 text-xs text-[#756A72]">
                          Cơ cấu thanh toán và hóa đơn mới sẽ hiển thị khi có giao dịch thành công.
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {!hasAnyDataAccess && (
        <EmptyState
          icon={<LayoutDashboard size={24} aria-hidden="true" />}
          title="Tổng quan chưa có dữ liệu để hiển thị"
          description="Dữ liệu sẽ xuất hiện khi tài khoản được cấp quyền xem kho, lịch hẹn hoặc báo cáo. Bạn vẫn có thể mở các chức năng được cấp quyền từ thanh điều hướng."
        />
      )}
    </div>
  );
}
