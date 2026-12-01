import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import * as XLSX from 'xlsx';
import {
  BarChart3,
  Download,
  Banknote,
  QrCode,
  Clock,
  Receipt,
} from 'lucide-react';
import {
  reportsApi,
  type OverviewSeriesPoint,
  type PosRevenueDetail,
  type PosRevenueReport,
  type ReportGroupBy,
  type ReportOverview,
} from '@/api/reports';
import {
  Badge,
  Button,
  Card,
  Combobox,
  DatePicker,
  EmptyState,
  ErrorState,
  Modal,
  PageHeaderCard,
  Pagination,
  Table,
  TableDetailButton,
  type ComboboxOption,
  type TableColumn,
} from '@/components/shared';
import { ShopSummaryStrip, useAnimatedNumber, type ShopSummaryCard } from './ShopSummaryStrip';

type DatePreset = 'today' | '7days' | 'month' | 'custom';
type ReportSummaryId = 'pos' | 'cash' | 'vietqr' | 'pending';

const PAYMENT_METHOD_OPTIONS: ComboboxOption[] = [
  { value: '', label: 'Tất cả phương thức' },
  { value: 'Cash', label: 'Tiền mặt' },
  { value: 'VietQr', label: 'VietQR' },
];

function vnTodayIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find(p => p.type === 'year')?.value ?? '2026';
  const m = parts.find(p => p.type === 'month')?.value ?? '01';
  const d = parts.find(p => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function monthStartIso(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

function money(value: number): string {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value)} ₫`;
}

function dateTime(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value));
}

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      currentRow.push(currentField);
      if (currentRow.some(cell => cell.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      if (currentRow.some(cell => cell.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some(cell => cell.length > 0)) rows.push(currentRow);
  }
  return rows;
}

function formatPaymentMethodLabel(method: string): string {
  if (method === 'Cash') return 'Tiền mặt';
  if (method === 'VietQr') return 'VietQR';
  return method;
}

export const ReportsDashboard: React.FC = () => {
  const navigate = useNavigate();
  const today = useMemo(() => vnTodayIso(), []);
  const [preset, setPreset] = useState<DatePreset>('today');
  const [from, setFrom] = useState<string>(today);
  const [to, setTo] = useState<string>(today);
  const [groupBy, setGroupBy] = useState<ReportGroupBy>('hour');
  const [paymentMethod, setPaymentMethod] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const pageSize = 10;

  const [overview, setOverview] = useState<ReportOverview | null>(null);
  const [posReport, setPosReport] = useState<PosRevenueReport | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [exporting, setExporting] = useState<boolean>(false);
  const [detailRow, setDetailRow] = useState<PosRevenueDetail | null>(null);
  const chartsSectionRef = useRef<HTMLDivElement>(null);
  const transactionsSectionRef = useRef<HTMLDivElement>(null);
  const loadSeqRef = useRef(0);

  const groupByOptions = useMemo<ComboboxOption[]>(() => {
    const options: ComboboxOption[] = [];
    if (from === to) {
      options.push({ value: 'hour', label: 'Khung giờ' });
    }
    options.push(
      { value: 'day', label: 'Theo ngày' },
      { value: 'week', label: 'Theo tuần' },
      { value: 'month', label: 'Theo tháng' },
    );
    return options;
  }, [from, to]);

  const applyPreset = (next: DatePreset) => {
    setPreset(next);
    setPage(1);
    if (next === 'today') {
      setFrom(today);
      setTo(today);
      setGroupBy('hour');
    } else if (next === '7days') {
      setFrom(shiftIsoDate(today, -6));
      setTo(today);
      setGroupBy('day');
    } else if (next === 'month') {
      setFrom(monthStartIso(today));
      setTo(today);
      setGroupBy('day');
    }
  };

  const loadData = useCallback(async () => {
    if (from > to) {
      setError('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.');
      setLoading(false);
      return;
    }
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError('');
    const effectiveGroupBy: ReportGroupBy = groupBy === 'hour' && from !== to ? 'day' : groupBy;
    const baseParams = { from, to, groupBy: effectiveGroupBy };

    try {
      const [ov, pos] = await Promise.all([
        reportsApi.overview(baseParams),
        reportsApi.posRevenue({ ...baseParams, paymentMethod: paymentMethod || undefined, page, pageSize }),
      ]);
      if (seq !== loadSeqRef.current) return;
      setOverview(ov);
      setPosReport(pos);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      if (isAxiosError(err) && err.response?.status === 403) {
        setError('Bạn không có quyền xem dữ liệu báo cáo tài chính.');
      } else if (isAxiosError(err)) {
        const status = err.response?.status;
        const detail = (err.response?.data as { title?: string; detail?: string; message?: string } | undefined)?.title
          || (err.response?.data as { detail?: string } | undefined)?.detail
          || err.message;
        setError(`Không thể tải dữ liệu báo cáo tài chính${status ? ` (HTTP ${status})` : ''}: ${detail}`);
      } else {
        setError('Không thể tải dữ liệu báo cáo tài chính. Vui lòng bấm Thử lại.');
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [from, groupBy, page, paymentMethod, to]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const effectiveGroupBy: ReportGroupBy = groupBy === 'hour' && from !== to ? 'day' : groupBy;
      const csvBlob = await reportsApi.exportCsv('pos', {
        from,
        to,
        groupBy: effectiveGroupBy,
        paymentMethod: paymentMethod || undefined,
      });
      const csvText = await csvBlob.text();
      const parsed = parseCsvRows(csvText);
      const dataRows = parsed.slice(1);

      const detailSheetRows: Array<Array<string | number>> = [
        ['Mã hóa đơn', 'Thời gian (UTC+7)', 'Phương thức', 'Số tiền (VND)', 'Số sản phẩm', 'Thu ngân'],
        ...dataRows.map(cols => [
          cols[0] ?? '',
          cols[1] ?? '',
          formatPaymentMethodLabel(cols[2] ?? ''),
          Number(cols[3] ?? 0) || 0,
          Number(cols[4] ?? 0) || 0,
          cols[5] ?? '',
        ]),
      ];

      const wb = XLSX.utils.book_new();
      const detailWs = XLSX.utils.aoa_to_sheet(detailSheetRows);
      detailWs['!cols'] = [
        { wch: 20 },
        { wch: 22 },
        { wch: 16 },
        { wch: 18 },
        { wch: 14 },
        { wch: 24 },
      ];
      XLSX.utils.book_append_sheet(wb, detailWs, 'Chi tiết giao dịch');

      if (posReport) {
        const cash = posReport.breakdown.find(b => b.method === 'Cash');
        const vietQr = posReport.breakdown.find(b => b.method === 'VietQr');
        const summaryRows: Array<Array<string | number>> = [
          ['BÁO CÁO DOANH THU POS', ''],
          ['Từ ngày', posReport.from],
          ['Đến ngày', posReport.to],
          ['Tổng doanh thu POS (VND)', posReport.totalRevenue],
          ['Tổng lợi nhuận shop (VND)', (overview?.completedCommission ?? 0) + (overview?.buyoutResaleProfit ?? 0)],
          ['Số hóa đơn đã thu', posReport.invoiceCount],
          ['Tiền mặt (VND)', cash?.amount ?? 0],
          ['VietQR (VND)', vietQr?.amount ?? 0],
          ['Hoàn tiền trong kỳ (VND)', posReport.refundedAmount],
          ['', ''],
          ['Kỳ', 'Tiền mặt (VND)', 'VietQR (VND)', 'Khác (VND)', 'Tổng doanh thu (VND)'],
          ...posReport.series.map(s => [
            s.label,
            s.posCashRevenue,
            s.posVietQrRevenue,
            s.posOtherRevenue,
            s.posTotalRevenue,
          ]),
        ];
        const summaryWs = XLSX.utils.aoa_to_sheet(summaryRows);
        summaryWs['!cols'] = [
          { wch: 26 },
          { wch: 20 },
          { wch: 20 },
          { wch: 18 },
          { wch: 22 },
        ];
        XLSX.utils.book_append_sheet(wb, summaryWs, 'Tổng hợp theo kỳ');
      }

      const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
      const excelBlob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(excelBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bao-cao-doanh-thu-pos-${from}-${to}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError('Xuất file Excel thất bại. Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  };

  const posColumns: TableColumn<PosRevenueDetail>[] = [
    { key: 'invoiceNumber', header: 'Mã hóa đơn', render: r => <span className="font-semibold text-ink">{r.invoiceNumber}</span> },
    { key: 'occurredAt', header: 'Thời gian', render: r => <span className="text-xs text-muted tabular-nums">{dateTime(r.occurredAt)}</span> },
    {
      key: 'paymentMethod',
      header: 'Phương thức',
      render: r => (
        <Badge variant={r.paymentMethod === 'VietQr' ? 'payment' : 'info'}>
          {formatPaymentMethodLabel(r.paymentMethod)}
        </Badge>
      ),
    },
    { key: 'itemCount', header: 'SL SP', render: r => <span className="tabular-nums">{r.itemCount}</span> },
    { key: 'amount', header: 'Số tiền', render: r => <span className="font-bold text-ink tabular-nums">{money(r.amount)}</span> },
    { key: 'cashierName', header: 'Thu ngân', render: r => <span className="text-xs text-muted">{r.cashierName || '—'}</span> },
    { key: 'actions', header: '', render: r => <TableDetailButton onClick={() => setDetailRow(r)} /> },
  ];

  const cashTotal = useMemo(
    () => (overview ? overview.series.reduce((sum, s) => sum + s.posCashRevenue, 0) : undefined),
    [overview],
  );
  const vietQrTotal = useMemo(
    () => (overview ? overview.series.reduce((sum, s) => sum + s.posVietQrRevenue, 0) : undefined),
    [overview],
  );

  return (
    <div className="space-y-4">
      <PageHeaderCard
        icon={<BarChart3 size={24} aria-hidden="true" />}
        title="Báo Cáo Doanh Thu POS"
        description="Theo dõi doanh thu POS, lợi nhuận thu được, cơ cấu thanh toán và chi tiết hóa đơn theo thời gian."
        actions={
          <Button
            variant="outline"
            onClick={() => void handleExportExcel()}
            loading={exporting}
            disabled={loading}
            startIcon={<Download size={16} />}
          >
            Xuất Excel
          </Button>
        }
      />

      {/* Filter Bar */}
      <Card className="!bg-white !p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['today', 'Hôm nay'],
                ['7days', '7 ngày qua'],
                ['month', 'Tháng này'],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                size="sm"
                variant={preset === id ? 'primary' : 'outline'}
                onClick={() => applyPreset(id)}
              >
                {label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="w-40">
              <DatePicker
                label="Từ ngày"
                value={from}
                max={to}
                onChange={next => {
                  const nextFrom = next || (to < today ? to : today);
                  setPreset('custom');
                  setFrom(nextFrom);
                  if (nextFrom !== to && groupBy === 'hour') {
                    setGroupBy('day');
                  }
                  setPage(1);
                }}
              />
            </div>
            <div className="w-40">
              <DatePicker
                label="Đến ngày"
                value={to}
                min={from}
                onChange={next => {
                  const nextTo = next || (from > today ? from : today);
                  setPreset('custom');
                  setTo(nextTo);
                  if (from !== nextTo && groupBy === 'hour') {
                    setGroupBy('day');
                  }
                  setPage(1);
                }}
              />
            </div>
            <div className="w-40">
              <Combobox
                label="Chu kỳ"
                value={from !== to && groupBy === 'hour' ? 'day' : groupBy}
                options={groupByOptions}
                onChange={val => {
                  setGroupBy(val as ReportGroupBy);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </div>
      </Card>

      {error && <ErrorState description={error} onRetry={() => void loadData()} />}

      <ShopSummaryStrip<ReportSummaryId>
        gridClassName="grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
        loading={loading && !overview}
        activeQuickFilter={null}
        onSelectQuickFilter={id => {
          if (id === 'pos') {
            setPaymentMethod('');
            setPage(1);
            chartsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } else if (id === 'cash') {
            setPaymentMethod('Cash');
            setPage(1);
            transactionsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } else if (id === 'vietqr') {
            setPaymentMethod('VietQr');
            setPage(1);
            transactionsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } else if (id === 'pending') {
            navigate('/shop/pos?tab=vietqr');
          }
        }}
        ariaLabel="Chỉ số doanh thu POS"
        loadingLabel="Đang tổng hợp dữ liệu doanh thu POS..."
        cards={
          [
            {
              id: 'pos',
              label: 'Tổng doanh thu POS',
              value: overview?.posRevenue,
              formatValue: money,
              icon: Receipt,
              tone: 'bg-brand-pink-light text-brand-highlight',
            },
            {
              id: 'cash',
              label: 'Tiền mặt',
              value: cashTotal,
              formatValue: money,
              icon: Banknote,
              tone: 'bg-state-info-soft text-brand-blue',
            },
            {
              id: 'vietqr',
              label: 'Chuyển khoản',
              value: vietQrTotal,
              formatValue: money,
              icon: QrCode,
              tone: 'bg-brand-pink-light text-brand-pink',
            },
            {
              id: 'pending',
              label: 'Cần xử lý / Hoàn tiền',
              value: overview?.pendingPosTransactionCount,
              formatValue: v => `${v} giao dịch`,
              icon: Clock,
              tone: 'bg-state-warning-soft text-state-warning-icon',
            },
          ] satisfies ShopSummaryCard<ReportSummaryId>[]
        }
      />

      {overview && posReport ? (
        <PosReportSection
          overview={overview}
          cashTotal={cashTotal ?? 0}
          vietQrTotal={vietQrTotal ?? 0}
          report={posReport}
          paymentMethod={paymentMethod}
          onPaymentMethodChange={val => {
            setPaymentMethod(val);
            setPage(1);
          }}
          columns={posColumns}
          page={page}
          onPageChange={setPage}
          loading={loading}
          chartsSectionRef={chartsSectionRef}
          transactionsSectionRef={transactionsSectionRef}
        />
      ) : null}

      {/* Detail Modal */}
      <Modal
        open={detailRow !== null}
        onClose={() => setDetailRow(null)}
        title={detailRow ? `Chi tiết hóa đơn ${detailRow.invoiceNumber}` : ''}
      >
        {detailRow && (
          <div className="space-y-2 text-sm text-ink">
            <p>Mã hóa đơn: <strong>{detailRow.invoiceNumber}</strong></p>
            <p>Thời gian thu: {dateTime(detailRow.occurredAt)}</p>
            <p>Phương thức: {formatPaymentMethodLabel(detailRow.paymentMethod)}</p>
            <p>Số sản phẩm: {detailRow.itemCount}</p>
            <p>Thu ngân: {detailRow.cashierName || '—'}</p>
            <p>Số tiền: <strong className="text-brand-highlight">{money(detailRow.amount)}</strong></p>
          </div>
        )}
      </Modal>
    </div>
  );
};

function PosReportSection({
  overview,
  cashTotal,
  vietQrTotal,
  report,
  paymentMethod,
  onPaymentMethodChange,
  columns,
  page,
  onPageChange,
  loading,
  chartsSectionRef,
  transactionsSectionRef,
}: {
  overview: ReportOverview;
  cashTotal: number;
  vietQrTotal: number;
  report: PosRevenueReport;
  paymentMethod: string;
  onPaymentMethodChange: (v: string) => void;
  columns: TableColumn<PosRevenueDetail>[];
  page: number;
  onPageChange: (p: number) => void;
  loading: boolean;
  chartsSectionRef: React.RefObject<HTMLDivElement | null>;
  transactionsSectionRef: React.RefObject<HTMLDivElement | null>;
}) {
  const peak = overview.series.reduce<OverviewSeriesPoint | null>(
    (best, cur) => (!best || cur.posTotalRevenue > best.posTotalRevenue ? cur : best),
    null,
  );
  const peakPct =
    peak && overview.posRevenue > 0
      ? ((peak.posTotalRevenue * 100) / overview.posRevenue).toFixed(1)
      : '0.0';

  const cashPct = overview.posRevenue > 0 ? Math.round((cashTotal * 1000) / overview.posRevenue) / 10 : 0;
  const qrPct = overview.posRevenue > 0 ? Math.round((vietQrTotal * 1000) / overview.posRevenue) / 10 : 0;

  const animCashAmount = useAnimatedNumber(cashTotal, 620) ?? 0;
  const animQrAmount = useAnimatedNumber(vietQrTotal, 620) ?? 0;

  return (
    <div className="space-y-4">
      <div ref={chartsSectionRef} className="grid gap-4 lg:grid-cols-3 scroll-mt-4">
        {/* Stacked Bar + Total Line Chart */}
        <Card
          className="lg:col-span-2 !bg-white !p-5"
          title="Doanh thu POS theo thời gian"
          actions={
            peak && peak.posTotalRevenue > 0 ? (
              <Badge variant="info">{`${peak.label}: ${peakPct}%`}</Badge>
            ) : undefined
          }
        >
          <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-brand-blue" /> Tiền mặt
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-brand-pink" /> VietQR
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-brand-highlight" /> Tổng doanh thu
            </span>
          </div>
          <PosStackedChart series={overview.series} />
        </Card>

        {/* Donut / Breakdown Card */}
        <Card className="!bg-white !p-5" title="Cơ cấu thu tiền">
          <div className="flex flex-col items-center gap-4">
            <PaymentDonutChart
              totalRevenue={overview.posRevenue}
              cashPct={cashPct}
              qrPct={qrPct}
            />
            <div className="w-full space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                  <span className="h-2 w-2 rounded-full bg-brand-blue" />
                  Tiền mặt · {cashPct}%
                </span>
                <span className="tabular-nums text-muted">{money(animCashAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                  <span className="h-2 w-2 rounded-full bg-brand-pink" />
                  VietQR · {qrPct}%
                </span>
                <span className="tabular-nums text-muted">{money(animQrAmount)}</span>
              </div>
              <div className="border-t border-border pt-2 flex justify-between font-bold text-ink">
                <span>Đối chiếu khớp</span>
                <span className="tabular-nums">{money(animCashAmount + animQrAmount)}</span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Details Table */}
      <div ref={transactionsSectionRef} className="scroll-mt-4">
        <Card
          className="!bg-white !p-4"
          title="Giao dịch và hóa đơn"
          actions={
            <div className="w-48">
              <Combobox
                ariaLabel="Lọc theo phương thức thanh toán"
                value={paymentMethod}
                options={PAYMENT_METHOD_OPTIONS}
                onChange={onPaymentMethodChange}
              />
            </div>
          }
        >
          <Table
            columns={columns}
            data={report.details.items}
            rowKey="transactionId"
            loading={loading}
            emptyTitle="Chưa có giao dịch POS thành công trong kỳ"
          />
          <Pagination
            className="mt-4"
            page={page}
            totalPages={Math.ceil(report.details.totalCount / report.details.pageSize)}
            onPageChange={onPageChange}
          />
        </Card>
      </div>
    </div>
  );
}

interface DonutAnimState {
  cashPct: number;
  qrPct: number;
  otherPct: number;
  centerPct: number;
}

function PaymentDonutChart({
  totalRevenue,
  cashPct,
  qrPct,
}: {
  totalRevenue: number;
  cashPct: number;
  qrPct: number;
}) {
  const target: DonutAnimState = useMemo(() => {
    if (totalRevenue <= 0) {
      return { cashPct: 0, qrPct: 0, otherPct: 0, centerPct: 0 };
    }
    return {
      cashPct,
      qrPct,
      otherPct: Math.max(0, 100 - cashPct - qrPct),
      centerPct: 100,
    };
  }, [totalRevenue, cashPct, qrPct]);

  const currentRef = useRef<DonutAnimState>({ cashPct: 0, qrPct: 0, otherPct: 0, centerPct: 0 });
  const [display, setDisplay] = useState<DonutAnimState>(currentRef.current);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    const start = currentRef.current;
    if (
      start.cashPct === target.cashPct &&
      start.qrPct === target.qrPct &&
      start.otherPct === target.otherPct &&
      start.centerPct === target.centerPct
    ) {
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const durationMs = 700;

    const step = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const next: DonutAnimState = {
        cashPct: start.cashPct + (target.cashPct - start.cashPct) * eased,
        qrPct: start.qrPct + (target.qrPct - start.qrPct) * eased,
        otherPct: start.otherPct + (target.otherPct - start.otherPct) * eased,
        centerPct: start.centerPct + (target.centerPct - start.centerPct) * eased,
      };
      currentRef.current = next;
      setDisplay(next);
      if (elapsed < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentRef.current = target;
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [target]);

  const size = 136;
  const center = size / 2;
  const radius = 50;
  const strokeWidth = 20;
  const circumference = 2 * Math.PI * radius;

  const cashLen = (display.cashPct / 100) * circumference;
  const qrLen = (display.qrPct / 100) * circumference;
  const otherLen = (display.otherPct / 100) * circumference;
  const centerPct = Math.round(display.centerPct);

  return (
    <div className="relative flex h-[136px] w-[136px] items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label="Biểu đồ tròn cơ cấu thu tiền"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="var(--color-surface-subtle)"
          strokeWidth={strokeWidth}
        />
        {cashLen > 0.05 && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--color-brand-blue)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${cashLen} ${circumference}`}
            strokeDashoffset={0}
            transform={`rotate(-90 ${center} ${center})`}
          />
        )}
        {qrLen > 0.05 && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--color-brand-pink)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${qrLen} ${circumference}`}
            strokeDashoffset={-cashLen}
            transform={`rotate(-90 ${center} ${center})`}
          />
        )}
        {otherLen > 0.1 && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--color-brand-lavender)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${otherLen} ${circumference}`}
            strokeDashoffset={-(cashLen + qrLen)}
            transform={`rotate(-90 ${center} ${center})`}
          />
        )}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-bold text-ink tabular-nums">
        {centerPct}%
      </div>
    </div>
  );
}

function buildMonotoneSpline(points: Array<{ x: number; y: number }>, baseY: number): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x},${points[0].y}`;

  const n = points.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const ddx = points[i + 1].x - points[i].x || 1;
    const ddy = points[i + 1].y - points[i].y;
    dx.push(ddx);
    dy.push(ddy);
    slopes.push(ddy / ddx);
  }

  const tangents = new Array<number>(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
    }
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

function formatCompactMoney(value: number): string {
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}Tr`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return `${Math.round(value)}`;
}

interface BarAnimBucket {
  bucketKey: string;
  label: string;
  cashH: number;
  qrH: number;
  totalH: number;
  totalRevenue: number;
}

interface BarAnimSnapshot {
  buckets: BarAnimBucket[];
  maxVal: number;
}

function PosStackedChart({ series }: { series: OverviewSeriesPoint[] }) {
  const w = 640;
  const h = 215;
  const padX = 42;
  const padY = 26;
  const chartW = w - padX * 2;
  const chartH = h - padY * 2;
  const baseY = padY + chartH;

  const targetSnapshot: BarAnimSnapshot = useMemo(() => {
    const maxVal = Math.max(...series.map(s => s.posTotalRevenue), 1);
    return {
      maxVal,
      buckets: series.map(s => ({
        bucketKey: s.bucketKey,
        label: s.label,
        cashH: (s.posCashRevenue / maxVal) * chartH,
        qrH: (s.posVietQrRevenue / maxVal) * chartH,
        totalH: (s.posTotalRevenue / maxVal) * chartH,
        totalRevenue: s.posTotalRevenue,
      })),
    };
  }, [series, chartH]);

  const currentRef = useRef<BarAnimSnapshot>({ buckets: [], maxVal: 1 });
  const [display, setDisplay] = useState<BarAnimSnapshot>(targetSnapshot);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || series.length === 0) {
      currentRef.current = targetSnapshot;
      setDisplay(targetSnapshot);
      return;
    }

    const prev = currentRef.current;
    const prevHadData = prev.buckets.some(b => b.totalH > 0.5);
    const targetHasData = targetSnapshot.buckets.some(b => b.totalH > 0.5);
    const drainingToZero = prevHadData && !targetHasData;

    const startBuckets: BarAnimBucket[] = drainingToZero
      ? prev.buckets
      : targetSnapshot.buckets.map((tb, idx) => {
          const matched = prev.buckets[idx];
          return matched
            ? { ...matched, bucketKey: tb.bucketKey, label: tb.label }
            : { bucketKey: tb.bucketKey, label: tb.label, cashH: 0, qrH: 0, totalH: 0, totalRevenue: 0 };
        });
    const endBuckets: BarAnimBucket[] = drainingToZero
      ? prev.buckets.map(b => ({ ...b, cashH: 0, qrH: 0, totalH: 0, totalRevenue: 0 }))
      : targetSnapshot.buckets;

    const startMax = prevHadData ? prev.maxVal : targetSnapshot.maxVal;
    const endMax = drainingToZero ? prev.maxVal : targetSnapshot.maxVal;

    let rafId = 0;
    const startTime = performance.now();
    const durationMs = drainingToZero ? 520 : 680;

    const step = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const nextBuckets: BarAnimBucket[] = endBuckets.map((eb, idx) => {
        const sb = startBuckets[idx] ?? eb;
        return {
          bucketKey: eb.bucketKey,
          label: eb.label,
          cashH: sb.cashH + (eb.cashH - sb.cashH) * eased,
          qrH: sb.qrH + (eb.qrH - sb.qrH) * eased,
          totalH: sb.totalH + (eb.totalH - sb.totalH) * eased,
          totalRevenue: sb.totalRevenue + (eb.totalRevenue - sb.totalRevenue) * eased,
        };
      });
      const nextMax = startMax + (endMax - startMax) * eased;
      const nextSnap: BarAnimSnapshot = { buckets: nextBuckets, maxVal: nextMax };
      currentRef.current = nextSnap;
      setDisplay(nextSnap);
      if (elapsed < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentRef.current = targetSnapshot;
        setDisplay(targetSnapshot);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetSnapshot, series.length]);

  if (series.length === 0) {
    return <EmptyState title="Chưa có dữ liệu biểu đồ trong khoảng thời gian này" />;
  }

  const activeBuckets = display.buckets.length > 0 ? display.buckets : targetSnapshot.buckets;
  const activeMax = display.maxVal > 0 ? display.maxVal : 1;
  const step = chartW / activeBuckets.length;
  const barW = Math.min(26, step * 0.52);

  const curvePoints = activeBuckets.map((s, idx) => ({
    x: padX + idx * step + step / 2,
    y: baseY - s.totalH,
  }));
  const linePath = buildMonotoneSpline(curvePoints, baseY);
  const areaPath =
    curvePoints.length > 1
      ? `${linePath} L ${curvePoints[curvePoints.length - 1].x.toFixed(2)},${baseY.toFixed(2)} L ${curvePoints[0].x.toFixed(2)},${baseY.toFixed(2)} Z`
      : '';

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h + 24}`} className="w-full min-w-[460px]" role="img" aria-label="Biểu đồ doanh thu POS">
        <defs>
          <linearGradient id="posAreaPink" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="var(--color-brand-pink)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--color-brand-pink)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map(ratio => {
          const y = padY + chartH * (1 - ratio);
          return (
            <g key={ratio}>
              <line x1={padX} y1={y} x2={w - padX} y2={y} stroke="var(--color-border)" strokeDasharray="3 3" />
              <text x={4} y={y + 4} fontSize="10" fill="var(--color-muted)">
                {Math.round(((activeMax * ratio) / 1_000_000) * 10) / 10}Tr
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#posAreaPink)" />}

        {activeBuckets.map((s, idx) => {
          const x = padX + idx * step + (step - barW) / 2;
          const cashH = Math.max(0, s.cashH);
          const qrH = Math.max(0, s.qrH);
          const yCash = baseY - cashH;
          const yQr = yCash - qrH;
          const topY = Math.min(yCash, yQr);
          return (
            <g key={`${s.bucketKey}-${idx}`}>
              {cashH > 0.3 && (
                <rect x={x} y={yCash} width={barW} height={cashH} rx={4} fill="var(--color-brand-blue)" />
              )}
              {qrH > 0.3 && (
                <rect x={x} y={yQr} width={barW} height={qrH} rx={4} fill="var(--color-brand-pink)" />
              )}
              {s.totalRevenue > 1 && s.totalH > 1 && (
                <text
                  x={padX + idx * step + step / 2}
                  y={Math.max(12, topY - 6)}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="var(--color-brand-highlight)"
                >
                  {formatCompactMoney(s.totalRevenue)}
                </text>
              )}
              <text
                x={padX + idx * step + step / 2}
                y={h + 12}
                textAnchor="middle"
                fontSize={activeBuckets.length > 15 ? '9' : '10'}
                fill="var(--color-muted)"
              >
                {activeBuckets.length > 12 && /^\d{2}\/\d{2}$/.test(s.label)
                  ? s.label.slice(0, 2)
                  : s.label}
              </text>
            </g>
          );
        })}

        {activeBuckets.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--color-brand-highlight)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </div>
  );
}
