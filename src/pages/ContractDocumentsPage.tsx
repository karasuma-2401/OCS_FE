import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LinkedContractModal } from '@/components/shop/customers/LinkedContractModal';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCog,
  FileText,
  PackageCheck,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { barcodeApi, type BarcodeLabelProduct } from '@/api/barcode';
import { BarcodePrintDialog } from '@/components/shop/BarcodeLabels';
import { getContractDetail, listContracts, type ContractListItem, type ContractDetail } from '@/api/contracts';
import { ContractTermsRequestsPanel } from '@/components/shop/ContractTermsRequestsPanel';
import { ListFilterChips, type ListFilterChip } from '@/components/shop/ListFilterChips';
import { ShopSummaryStrip, type ShopSummaryCard } from '@/components/shop/ShopSummaryStrip';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { formatVndPrice } from '@/components/shop/UnifiedContractSheet';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Combobox,
  DatePicker,
  DetailIconButton,
  DetailPanel,
  DetailSplitLayout,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  SkeletonLoading,
  Table,
  type BadgeVariant,
  type TableColumn,
} from '@/components/shared';
import { ContractPageLayout } from '@/components/shop/ContractPageLayout';
import { UnifiedContractSheet } from '@/components/shop/UnifiedContractSheet';

const PAGE_SIZE = 20;
const MAX_SUMMARY_PAGES = 10;

type ContractQuickFilter = 'all' | 'Active' | 'Completed' | 'Cancelled';

interface ContractSummaryCounts {
  total: number;
  active: number;
  completed: number;
  cancelled: number;
}

const statusLabels: Record<string, string> = {
  Active: 'Đang hiệu lực',
  Completed: 'Đã hoàn tất',
  Cancelled: 'Đã hủy',
};

const statusVariants: Record<string, BadgeVariant> = {
  Active: 'success',
  Completed: 'info',
  Cancelled: 'danger',
};

function resolveCustomerName(item: ContractListItem): string {
  const extra = item as ContractListItem & {
    CustomerName?: string | null;
    customerNameSnapshot?: string | null;
    CustomerNameSnapshot?: string | null;
  };
  return (
    item.customerName ||
    extra.CustomerName ||
    extra.customerNameSnapshot ||
    extra.CustomerNameSnapshot ||
    'Khách hàng'
  );
}

function formatFilterDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return day && month && year ? `${day}/${month}/${year}` : isoDate;
}

export function ContractListPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const linkedContractId = params.get('contractId');
  const { hasRole, hasPermission } = useAuth();
  const permitted = hasRole('Admin') || hasRole('Manager');
  const canReceive =
    hasRole('Admin') ||
    (hasPermission('appointments.staff.reception') && hasPermission('customers.read'));

  // Bộ lọc & phân trang (theo chuẩn trang Quản lý kho)
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [dateKey, setDateKey] = useState(0);

  // Dữ liệu danh sách & thống kê KPI
  const [items, setItems] = useState<ContractListItem[]>([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  const [summary, setSummary] = useState<ContractSummaryCounts | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  // Chọn dòng & Panel trượt chi tiết bên phải (theo chuẩn InventoryManagement)
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ContractDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [panelClosing, setPanelClosing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [panelLabels, setPanelLabels] = useState<BarcodeLabelProduct[] | null>(null);

  const detailRef = useRef<HTMLElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  // Debounce live search 300ms giống InventoryManagement
  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === query) return;
    const timer = window.setTimeout(() => {
      setPage(1);
      setQuery(trimmed);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, query]);

  const hasFilter = Boolean(query || status || fromDate || toDate);

  const activeQuickFilter = useMemo<ContractQuickFilter | null>(() => {
    if (query || fromDate || toDate) return null;
    if (!status) return 'all';
    if (status === 'Active' || status === 'Completed' || status === 'Cancelled') {
      return status;
    }
    return null;
  }, [query, status, fromDate, toDate]);

  const handleQuickFilter = (filter: ContractQuickFilter) => {
    setPage(1);
    setSearch('');
    setQuery('');
    setFromDate('');
    setToDate('');
    setDateKey(k => k + 1);
    setHighlightedId(null);
    setSelectedId(null);
    setStatus(filter === 'all' ? '' : filter);
  };

  const handleResetFilters = () => {
    setSearch('');
    setQuery('');
    setStatus('');
    setFromDate('');
    setToDate('');
    setDateKey(k => k + 1);
    setPage(1);
    setHighlightedId(null);
    setSelectedId(null);
  };

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setQuery(search.trim());
  };

  const selectContract = useCallback(
    (contractId: string) => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setPanelClosing(false);
      setHighlightedId(contractId);
      if (contractId === selectedId) {
        if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
          const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          detailRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
          detailRef.current?.focus({ preventScroll: true });
        }
        return;
      }
      setSelectedId(contractId);
    },
    [selectedId],
  );

  const closeDetailPanel = useCallback(() => {
    if (!selectedId || panelClosing) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setSelectedId(null);
      setPanelClosing(false);
      document.getElementById('contract-search')?.focus();
      return;
    }
    setPanelClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setSelectedId(null);
      setPanelClosing(false);
      document.getElementById('contract-search')?.focus();
    }, 190);
  }, [selectedId, panelClosing]);

  const copyContractCode = (code: string, id: string) => {
    void navigator.clipboard?.writeText(code);
    setCopiedId(id);
    toast.info(`Đã sao chép mã hợp đồng ${code}`);
    window.setTimeout(() => {
      setCopiedId(curr => (curr === id ? null : curr));
    }, 1500);
  };

  // Tải thống kê KPI tổng quan
  useEffect(() => {
    if (!permitted) {
      setSummaryLoading(false);
      return;
    }
    let active = true;
    setSummaryLoading(prev => (summary === null ? true : prev));
    (async () => {
      try {
        const all: ContractListItem[] = [];
        for (let p = 1; p <= MAX_SUMMARY_PAGES; p++) {
          const batch = await listContracts({ page: p });
          all.push(...batch);
          if (batch.length < PAGE_SIZE) break;
        }
        if (!active) return;
        setSummary({
          total: all.length,
          active: all.filter(x => (x.status || 'Active') === 'Active').length,
          completed: all.filter(x => x.status === 'Completed').length,
          cancelled: all.filter(x => x.status === 'Cancelled').length,
        });
      } catch {
        // Giữ yên nếu lỗi tạm thời; lỗi chính xử lý ở bảng danh sách
      } finally {
        if (active) setSummaryLoading(false);
      }
    })();
    return () => { active = false; };
  }, [permitted, retry]);

  // Tải danh sách hợp đồng theo bộ lọc & phân trang
  useEffect(() => {
    if (!permitted) return;
    let active = true;
    setLoading(true);
    setError('');
    listContracts({
      page,
      query: query || undefined,
      status: status || undefined,
      fromDate: fromDate ? `${fromDate}T00:00:00Z` : undefined,
      toDate: toDate ? `${toDate}T23:59:59Z` : undefined,
    })
      .then(data => {
        if (!active) return;
        setItems(data);
        setHasLoadedOnce(true);
        setHighlightedId(prev => (prev && data.some(x => x.id === prev) ? prev : null));
      })
      .catch(() => {
        if (active) setError('Không thể tải danh sách hợp đồng.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [page, permitted, retry, query, status, fromDate, toDate]);

  // Tải chi tiết hợp đồng cho Panel bên phải
  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let active = true;
    setDetail(curr => (curr?.id === selectedId ? curr : null));
    setDetailError('');
    setDetailLoading(true);
    getContractDetail(selectedId)
      .then(data => {
        if (active) setDetail(data);
      })
      .catch(err => {
        if (active) {
          setDetailError(err instanceof Error ? err.message : 'Không thể tải chi tiết hợp đồng.');
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => { active = false; };
  }, [selectedId, retry]);

  useEffect(() => {
    if (!selectedId || typeof window === 'undefined' || !window.matchMedia('(max-width: 1023px)').matches) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    detailRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    detailRef.current?.focus({ preventScroll: true });
  }, [selectedId]);

  if (!permitted) return <Navigate to="/unauthorized" replace />;

  const summaryCards: ShopSummaryCard<ContractQuickFilter>[] = [
    {
      id: 'all',
      label: 'Tổng hợp đồng',
      value: summary?.total,
      hint: 'Tất cả hợp đồng đã lập',
      icon: FileText,
      tone: 'bg-brand-pink-light text-brand-highlight',
    },
    {
      id: 'Active',
      label: 'Đang hiệu lực',
      value: summary?.active,
      hint: 'Đang trong kỳ hạn ký gửi',
      icon: CheckCircle2,
      tone: 'bg-state-success-soft text-state-success',
    },
    {
      id: 'Completed',
      label: 'Đã hoàn tất',
      value: summary?.completed,
      hint: 'Đã kết thúc / tất toán',
      icon: PackageCheck,
      tone: 'bg-state-info-soft text-state-info',
    },
    {
      id: 'Cancelled',
      label: 'Đã hủy',
      value: summary?.cancelled,
      hint: 'Hợp đồng đã ngừng hiệu lực',
      icon: AlertTriangle,
      tone: 'bg-state-danger-soft text-state-danger',
    },
  ];

  const chips: ListFilterChip[] = [
    ...(query
      ? [{ id: 'query', label: `Từ khóa: “${query}”`, onRemove: () => { setSearch(''); setQuery(''); setPage(1); } }]
      : []),
    ...(status
      ? [{ id: 'status', label: `Trạng thái: ${statusLabels[status] || status}`, onRemove: () => { setStatus(''); setPage(1); setHighlightedId(null); setSelectedId(null); } }]
      : []),
    ...(fromDate
      ? [{ id: 'fromDate', label: `Từ ngày: ${formatFilterDate(fromDate)}`, onRemove: () => { setFromDate(''); setDateKey(k => k + 1); setPage(1); } }]
      : []),
    ...(toDate
      ? [{ id: 'toDate', label: `Đến ngày: ${formatFilterDate(toDate)}`, onRemove: () => { setToDate(''); setDateKey(k => k + 1); setPage(1); } }]
      : []),
  ];

  const columns: TableColumn<ContractListItem>[] = [
    {
      key: 'contractNumber',
      header: 'Mã hợp đồng',
      cellClassName: 'w-52',
      render: item => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              copyContractCode(item.contractNumber, item.id);
            }}
            title="Sao chép mã hợp đồng"
            aria-label={`Sao chép mã hợp đồng ${item.contractNumber}`}
            className="inline-flex items-center gap-1 rounded bg-surface-dashboard px-2 py-0.5 font-mono text-xs font-semibold text-brand-ink transition hover:bg-brand-pink-light hover:text-brand-highlight focus-visible:outline-2 focus-visible:outline-brand-highlight"
          >
            <span>{item.contractNumber}</span>
            {copiedId === item.id ? (
              <Check size={11} className="animate-inv-pop text-state-success" aria-hidden="true" />
            ) : (
              <Copy size={10} className="text-muted" aria-hidden="true" />
            )}
          </button>
          {copiedId === item.id && (
            <span className="animate-inv-pop rounded-full bg-state-success-soft px-1.5 py-0.5 text-[10px] font-bold text-state-success-strong">
              Đã chép!
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Khách hàng',
      render: item => (
        <span className="font-bold text-brand-ink">
          {resolveCustomerName(item)}
        </span>
      ),
    },
    {
      key: 'signedAt',
      header: 'Ngày ký',
      cellClassName: 'w-44 whitespace-nowrap text-xs tabular-nums text-text-secondary',
      render: item => new Date(item.signedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      headerClassName: 'w-36 text-center',
      cellClassName: 'w-36 text-center whitespace-nowrap',
      render: item => {
        const statusKey = item.status || 'Active';
        return (
          <Badge variant={statusVariants[statusKey] || 'neutral'}>
            {statusLabels[statusKey] || statusKey}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: <span className="sr-only">Chi tiết</span>,
      headerClassName: 'w-14 text-right',
      cellClassName: 'w-14 text-right whitespace-nowrap',
      render: item => (
        <DetailIconButton
          label={`Xem chi tiết hợp đồng ${item.contractNumber}`}
          onClick={() => selectContract(item.id)}
        />
      ),
    },
  ];

  const totalCountEstimate =
    !hasFilter && summary
      ? summary.total
      : !query && !fromDate && !toDate && status && summary
        ? status === 'Active'
          ? summary.active
          : status === 'Completed'
            ? summary.completed
            : status === 'Cancelled'
              ? summary.cancelled
              : undefined
        : undefined;

  const totalPages =
    totalCountEstimate !== undefined
      ? Math.max(1, Math.ceil(totalCountEstimate / PAGE_SIZE))
      : items.length < PAGE_SIZE
        ? page
        : page + 1;

  const activeDetail = detail?.id === selectedId ? detail : null;

  return (
    <ContractPageLayout
      title="Quản lý hợp đồng"
      description="Tra cứu hợp đồng đã lập, theo dõi hiệu lực ký gửi và quản lý mẫu hợp đồng."
      icon={<FileText size={24} aria-hidden="true" />}
      headerActions={
        <>
          <Button
            variant="outline"
            size="md"
            startIcon={<FileCog size={16} aria-hidden="true" />}
            className="border-brand-lavender bg-white enabled:hover:border-brand-highlight"
            onClick={() => navigate('/shop/contracts/template')}
          >
            Mẫu hợp đồng
          </Button>
          {canReceive && (
            <Button
              size="md"
              startIcon={<Plus size={16} aria-hidden="true" />}
              onClick={() => navigate('/shop/reception/new?direct=1')}
            >
              Tiếp nhận ký gửi
            </Button>
          )}
        </>
      }
    >
      {linkedContractId && (
        <LinkedContractModal
          id={linkedContractId}
          onClose={() =>
            setParams(
              current => {
                const next = new URLSearchParams(current);
                next.delete('contractId');
                return next;
              },
              { replace: true },
            )
          }
        />
      )}

      <div className="space-y-5">
        {/* Dải KPI tương tác giống trang Quản lý kho */}
        <ShopSummaryStrip
          cards={summaryCards}
          loading={summaryLoading}
          gridClassName="grid-cols-2 xl:grid-cols-4"
          activeQuickFilter={activeQuickFilter}
          onSelectQuickFilter={handleQuickFilter}
          ariaLabel="Thống kê nhanh hợp đồng"
          loadingLabel="Đang tải thống kê hợp đồng…"
        />

        {error && hasLoadedOnce && (
          <AlertBanner
            variant="error"
            title="Không thể cập nhật danh sách"
            message={error}
            action={{ label: 'Thử lại', onClick: () => setRetry(value => value + 1) }}
            onClose={() => setError('')}
          />
        )}

        <DetailSplitLayout open={Boolean(selectedId)}>
          <Card className="min-w-0 !bg-white !p-0">
            {/* Header & Bộ lọc theo chuẩn InventoryManagement */}
            <div className="border-b border-border px-4 py-5 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-brand-ink">Danh sách hợp đồng</h3>
                  {!loading && !error && (
                    <p className="mt-0.5 text-xs text-text-secondary">
                      Hiển thị{' '}
                      <span className="font-semibold tabular-nums text-brand-ink">
                        {items.length}
                      </span>
                      {totalCountEstimate !== undefined && (
                        <>
                          {' '}/{' '}
                          <span className="font-semibold tabular-nums text-brand-ink">
                            {totalCountEstimate.toLocaleString('vi-VN')}
                          </span>
                        </>
                      )}{' '}
                      hợp đồng{hasFilter ? ' phù hợp bộ lọc' : ''}
                    </p>
                  )}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Làm mới danh sách hợp đồng"
                  disabled={loading}
                  onClick={() => setRetry(value => value + 1)}
                  startIcon={
                    <RefreshCw
                      size={14}
                      aria-hidden="true"
                      className={loading ? 'animate-spin motion-reduce:animate-none' : ''}
                    />
                  }
                >
                  Làm mới
                </Button>
              </div>

              {/* Thanh tìm kiếm giống InventoryManagement */}
              <form onSubmit={submitSearch} className="mt-4 flex flex-wrap gap-2">
                <div className="min-w-[220px] flex-1">
                  <Input
                    id="contract-search"
                    aria-label="Tìm theo mã hợp đồng hoặc khách hàng"
                    startAdornment={<Search size={18} aria-hidden="true" />}
                    endAdornment={
                      search ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch('');
                            setQuery('');
                            setPage(1);
                          }}
                          aria-label="Xóa từ khóa tìm kiếm"
                          className="rounded-md p-1 text-muted hover:bg-surface-dashboard hover:text-brand-ink"
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      ) : undefined
                    }
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Mã hợp đồng, tên hoặc số điện thoại khách hàng…"
                    autoComplete="off"
                  />
                </div>
                <Button type="submit" size="md">
                  Tìm kiếm
                </Button>
              </form>

              {/* Bộ lọc 3 cột */}
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Combobox
                  label="Trạng thái hợp đồng"
                  value={status}
                  onChange={val => {
                    setStatus(val);
                    setPage(1);
                    setHighlightedId(null);
                    setSelectedId(null);
                  }}
                  options={[
                    { value: '', label: 'Tất cả trạng thái' },
                    { value: 'Active', label: 'Đang hiệu lực' },
                    { value: 'Completed', label: 'Đã hoàn tất' },
                    { value: 'Cancelled', label: 'Đã hủy' },
                  ]}
                />
                <DatePicker
                  key={`from-${dateKey}`}
                  label="Từ ngày ký"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={val => {
                    setFromDate(val);
                    setPage(1);
                  }}
                />
                <DatePicker
                  key={`to-${dateKey}`}
                  label="Đến ngày ký"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={val => {
                    setToDate(val);
                    setPage(1);
                  }}
                />
              </div>

              <ListFilterChips filters={chips} onReset={handleResetFilters} />
            </div>

            {/* Thanh tiến trình mảnh khi tải lại bộ lọc mà không xóa bảng */}
            <div className="relative h-0.5 w-full overflow-hidden bg-transparent" aria-hidden="true">
              {loading && hasLoadedOnce && (
                <div className="animate-inv-progress-indeterminate h-full w-1/3 rounded-full bg-brand-pink" />
              )}
            </div>

            {loading && !hasLoadedOnce ? (
              <SkeletonLoading
                variant="table"
                columns={5}
                count={5}
                className="p-5 sm:p-6"
                label="Đang tải danh sách hợp đồng..."
              />
            ) : error && !hasLoadedOnce ? (
              <div className="p-5">
                <ErrorState
                  title="Không thể tải danh sách hợp đồng"
                  description={error}
                  onRetry={() => setRetry(value => value + 1)}
                />
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                className="rounded-none border-0 !bg-white py-14 shadow-none"
                icon={<FileText size={24} aria-hidden="true" />}
                title={hasFilter ? 'Không tìm thấy hợp đồng phù hợp' : 'Chưa có hợp đồng nào'}
                description={
                  hasFilter
                    ? 'Thử từ khóa khác hoặc xóa bộ lọc để xem lại toàn bộ hợp đồng.'
                    : 'Chưa có hợp đồng nào được tạo trong hệ thống. Khi nhân viên lập hợp đồng mới tại quầy, hợp đồng sẽ xuất hiện tại đây.'
                }
                action={
                  hasFilter ? (
                    <Button variant="outline" size="sm" onClick={handleResetFilters}>
                      Xóa bộ lọc
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className={`transition-opacity duration-150 ${loading ? 'pointer-events-none opacity-60' : 'opacity-100'}`}>
                <p className="px-4 py-2 text-right text-xs text-muted sm:hidden">
                  Vuốt ngang để xem bảng
                </p>
                <div
                  onDoubleClick={e => {
                    const rowEl = (e.target as HTMLElement).closest('tr');
                    if (!rowEl) return;
                    const rowIndex = Array.from(rowEl.parentElement?.children ?? []).indexOf(rowEl);
                    const target = items[rowIndex];
                    if (target) selectContract(target.id);
                  }}
                >
                  <Table
                    className="rounded-none border-0 !bg-white"
                    columns={columns}
                    data={items}
                    rowKey="id"
                    selectedRowKey={highlightedId ?? selectedId}
                    selectionAppearance="accent"
                    onRowClick={item => setHighlightedId(item.id)}
                    emptyTitle="Không tìm thấy hợp đồng"
                    emptyMessage="Thử thay đổi từ khóa hoặc bộ lọc."
                  />
                </div>

                {totalPages > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-4 sm:px-6">
                    <p className="text-xs text-text-secondary">
                      Trang{' '}
                      <strong className="tabular-nums text-brand-ink">{page}</strong>
                      {' '}/ {totalPages}
                      {totalCountEstimate !== undefined && (
                        <>
                          {' '}·{' '}
                          <strong className="tabular-nums text-brand-ink">
                            {totalCountEstimate.toLocaleString('vi-VN')}
                          </strong>{' '}
                          hợp đồng
                        </>
                      )}
                    </p>
                    <Pagination
                      page={page}
                      totalPages={totalPages}
                      loading={loading}
                      onPageChange={nextPage => {
                        setPage(nextPage);
                        setHighlightedId(null);
                      }}
                      aria-label="Phân trang danh sách hợp đồng"
                    />
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Panel trượt chi tiết bên phải có cuộn độc lập giống InventoryDetailPanel */}
          {selectedId && (
            <DetailPanel
              panelRef={detailRef}
              title="Chi tiết hợp đồng"
              description="Thông tin ký kết, sản phẩm ký gửi và thao tác in ấn"
              className={`border border-border shadow-sm ${panelClosing ? 'animate-inv-panel-out' : 'animate-inv-panel-in'}`}
              onClose={closeDetailPanel}
            >
              <div className="space-y-4 p-5 text-sm">
                {detailLoading && !activeDetail ? (
                  <SkeletonLoading variant="detail" label="Đang tải chi tiết hợp đồng..." />
                ) : detailError && !activeDetail ? (
                  <ErrorState
                    title="Không thể tải chi tiết"
                    description={detailError}
                    onRetry={() => setRetry(v => v + 1)}
                  />
                ) : activeDetail ? (
                  <>
                    {/* Header mã HĐ & Trạng thái */}
                    <div className="rounded-xl bg-brand-pink-surface/60 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                            Hợp đồng ký gửi
                          </p>
                          <div className="mt-1 flex items-center gap-1.5">
                            <span className="font-mono text-base font-bold text-brand-ink">
                              {activeDetail.contractNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyContractCode(activeDetail.contractNumber, `panel-${activeDetail.id}`)}
                              aria-label={`Sao chép mã ${activeDetail.contractNumber}`}
                              className="rounded-md p-1 text-muted transition hover:bg-brand-pink-light hover:text-brand-highlight"
                            >
                              {copiedId === `panel-${activeDetail.id}` ? (
                                <Check size={13} className="animate-inv-pop text-state-success" aria-hidden="true" />
                              ) : (
                                <Copy size={13} aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                        <Badge variant={statusVariants[activeDetail.status || 'Active'] || 'neutral'}>
                          {statusLabels[activeDetail.status || 'Active'] || activeDetail.status}
                        </Badge>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <Button
                          size="sm"
                          onClick={() => navigate(`/shop/contracts/${activeDetail.id}`)}
                          startIcon={<ExternalLink size={14} aria-hidden="true" />}
                        >
                          Xem & In A4
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setPanelLabels(
                              activeDetail.products.map(p => ({
                                id: p.id,
                                name: p.name,
                                barcode: p.barcode,
                                listedPrice: p.listedPrice,
                                size: p.size || undefined,
                                brand: p.brandName || undefined,
                                condition: p.conditionPercentage ? `${p.conditionPercentage}%` : undefined,
                              })),
                            )
                          }
                          startIcon={<Tag size={14} aria-hidden="true" />}
                        >
                          In tem ({activeDetail.products.length})
                        </Button>
                      </div>
                    </div>

                    {/* Thông tin khách hàng */}
                    <section className="rounded-xl border border-border p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-muted">
                        Khách hàng ký gửi
                      </h4>
                      <p className="mt-1.5 font-bold text-brand-ink">
                        {activeDetail.customerName || 'Khách hàng'}
                      </p>
                      <dl className="mt-2.5 space-y-1.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted">Số điện thoại</dt>
                          <dd className="font-mono font-semibold text-ink">{activeDetail.customerPhone || '—'}</dd>
                        </div>
                        {activeDetail.customerEmail && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-muted">Email</dt>
                            <dd className="truncate font-medium text-ink">{activeDetail.customerEmail}</dd>
                          </div>
                        )}
                        {activeDetail.bankAccountNumber && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-muted">Tài khoản nhận</dt>
                            <dd className="text-right font-mono font-semibold text-ink">
                              {activeDetail.bankCode ? `${activeDetail.bankCode} · ` : ''}
                              {activeDetail.bankAccountNumber}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </section>

                    {/* Thời hạn & Nhân viên */}
                    <section className="rounded-xl border border-border p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-muted">
                        Thông tin hiệu lực
                      </h4>
                      <dl className="mt-2.5 space-y-1.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted">Ngày ký</dt>
                          <dd className="tabular-nums font-semibold text-ink">
                            {new Date(activeDetail.signedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted">Ngày hết hạn</dt>
                          <dd className="tabular-nums font-semibold text-ink">
                            {new Date(activeDetail.endsAt).toLocaleDateString('vi-VN')}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted">Khi hết hạn</dt>
                          <dd className="font-semibold text-brand-ink">
                            {activeDetail.expiryHandling === 'Donate' ? 'Quyên góp từ thiện' : 'Trả lại khách hàng'}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted">Nhân viên lập</dt>
                          <dd className="font-medium text-ink">{activeDetail.employeeName}</dd>
                        </div>
                      </dl>
                    </section>

                    {/* Danh sách sản phẩm trong hợp đồng */}
                    <section className="rounded-xl border border-border p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold uppercase tracking-wide text-muted">
                          Sản phẩm ({activeDetail.products.length})
                        </h4>
                        <span className="text-xs font-bold tabular-nums text-brand-highlight">
                          {formatVndPrice(
                            activeDetail.products.reduce((sum, p) => sum + (p.listedPrice || 0), 0),
                          )}
                        </span>
                      </div>
                      {activeDetail.products.length === 0 ? (
                        <p className="mt-2 text-xs text-muted">Chưa có sản phẩm trong hợp đồng.</p>
                      ) : (
                        <ul className="mt-3 divide-y divide-border/70">
                          {activeDetail.products.map(prod => (
                            <li key={prod.id || prod.barcode} className="py-2.5 first:pt-0 last:pb-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-semibold text-brand-ink text-xs leading-snug">
                                  {prod.name}
                                </p>
                                <span className="shrink-0 text-xs font-bold tabular-nums text-brand-highlight">
                                  {formatVndPrice(prod.listedPrice)}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-muted">
                                <span className="font-mono font-semibold text-text-secondary">{prod.barcode}</span>
                                {prod.brandName ? ` · ${prod.brandName}` : ''}
                                {prod.size ? ` · Size ${prod.size}` : ''}
                                {prod.agreedCommissionRate != null ? ` · HH ${prod.agreedCommissionRate}%` : ''}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </>
                ) : null}
              </div>
            </DetailPanel>
          )}
        </DetailSplitLayout>

        <ContractTermsRequestsPanel />
      </div>

      <BarcodePrintDialog
        open={panelLabels !== null}
        items={panelLabels || []}
        onClose={() => setPanelLabels(null)}
      />
    </ContractPageLayout>
  );
}

export function ContractPdfPage() {
  const { id = '' } = useParams();
  const { hasPermission, hasRole } = useAuth();
  const canManage = hasRole('Admin') || hasRole('Manager');
  const permitted = canManage || hasRole('Staff') || (hasPermission('appointments.staff.reception') && hasPermission('customers.read'));

  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  const [labels, setLabels] = useState<BarcodeLabelProduct[] | null>(null);
  const [labelsLoading, setLabelsLoading] = useState(false);
  const [labelsError, setLabelsError] = useState('');

  useEffect(() => {
    if (!permitted || !id) return;
    let active = true;
    setLoading(true);
    setError('');

    getContractDetail(id)
      .then(data => {
        if (active) setContract(data);
      })
      .catch(err => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Không thể tải thông tin chi tiết hợp đồng.';
        setError(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [id, permitted, retry]);

  if (!permitted) return <Navigate to="/unauthorized" replace />;

  const handlePrint = async () => {
    const sheet = document.getElementById('contract-printable-sheet');
    if (!sheet) {
      window.print();
      return;
    }

    try {
      const images = Array.from(sheet.querySelectorAll<HTMLImageElement>('img'));
      await Promise.race([
        Promise.all(images.map(image => image.decode().catch(() => {}))),
        new Promise(resolve => setTimeout(resolve, 800)),
      ]);
      await Promise.race([
        document.fonts.ready.catch(() => {}),
        new Promise(resolve => setTimeout(resolve, 500)),
      ]);

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.setAttribute('aria-hidden', 'true');
      document.body.appendChild(iframe);

      const frameDoc = iframe.contentWindow?.document;
      if (!frameDoc) {
        window.print();
        return;
      }

      const styleSheets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
        .map(el => el.outerHTML)
        .join('\n');

      frameDoc.open();
      frameDoc.write(`
        <!DOCTYPE html>
        <html lang="vi">
          <head>
            <meta charset="utf-8" />
            <title>Hợp đồng ký gửi - #${contract?.contractNumber || 'OCS'}</title>
            <link rel="preconnect" href="https://fonts.googleapis.com">
            <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
            <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap" rel="stylesheet">
            ${styleSheets}
            <style>
              @page {
                size: A4 portrait;
                margin: 8mm 10mm;
              }
              *, *::before, *::after {
                box-sizing: border-box;
              }
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: #ffffff !important;
                color: #000000 !important;
                font-family: "Be Vietnam Pro", system-ui, -apple-system, sans-serif !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              #contract-printable-sheet {
                margin: 0 !important;
                padding: 0 !important;
                border: none !important;
                box-shadow: none !important;
                width: 100% !important;
                max-width: 100% !important;
                position: static !important;
              }
              table {
                width: 100% !important;
                border-collapse: collapse !important;
                page-break-inside: auto;
              }
              tr {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
              .signature-block {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
            </style>
          </head>
          <body>
            ${sheet.outerHTML}
          </body>
        </html>
      `);
      frameDoc.close();

      iframe.contentWindow?.focus();
      setTimeout(() => {
        try {
          iframe.contentWindow?.print();
        } finally {
          setTimeout(() => {
            if (document.body.contains(iframe)) {
              document.body.removeChild(iframe);
            }
          }, 1500);
        }
      }, 300);
    } catch {
      window.print();
    }
  };

  const handleOpenLabels = () => {
    if (contract && contract.products.length > 0) {
      setLabels(contract.products.map(p => ({
        id: p.id,
        name: p.name,
        barcode: p.barcode,
        listedPrice: p.listedPrice,
        size: p.size || undefined,
        brand: p.brandName || undefined,
        condition: p.conditionPercentage ? `${p.conditionPercentage}%` : undefined,
      })));
    } else {
      setLabelsLoading(true);
      setLabelsError('');
      barcodeApi.contractProducts(id)
        .then(setLabels)
        .catch(() => setLabelsError('Không thể tải sản phẩm để in barcode.'))
        .finally(() => setLabelsLoading(false));
    }
  };

  const contractStatus = contract?.status || 'Active';

  return (
    <ContractPageLayout
      title="Chi tiết & In hợp đồng"
      description="Xem và in hợp đồng ký gửi thời trang trực tiếp qua giao diện web chuẩn khổ giấy A4."
      backTo={canManage ? '/shop/contracts' : '/shop/consignment'}
      backLabel={canManage ? 'Quản lý hợp đồng' : 'Tiếp nhận ký gửi'}
    >
      {/* CSS @media print chuyên dụng cho văn bản hợp đồng chuẩn A4 */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm 15mm;
          }
          body {
            background: white !important;
            color: black !important;
          }
          body * {
            visibility: hidden !important;
          }
          #contract-printable-sheet, #contract-printable-sheet * {
            visibility: visible !important;
          }
          #contract-printable-sheet {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            border: none !important;
            box-shadow: none !important;
            overflow: visible !important;
          }
          #contract-printable-sheet tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          #contract-printable-sheet .signature-block {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {loading ? (
        <Card className="!bg-white">
          <SkeletonLoading variant="detail" label="Đang tải chi tiết hợp đồng..." />
        </Card>
      ) : error ? (
        <ErrorState
          title="Không thể tải hợp đồng"
          description={error}
          onRetry={() => setRetry(val => val + 1)}
          className="!bg-white"
        />
      ) : !contract ? (
        <Card className="!bg-white">
          <EmptyState
            icon={<FileText size={36} className="text-brand-highlight" aria-hidden="true" />}
            title="Không tìm thấy hợp đồng"
            description="Không tìm thấy thông tin hợp đồng theo mã yêu cầu."
            className="border-0 !bg-white shadow-none"
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Action Toolbar */}
          <Card className="!bg-white !p-4 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-sm font-extrabold text-brand-ink">
                  HĐ #{contract.contractNumber}
                </span>
                <Badge variant={statusVariants[contractStatus] || 'neutral'}>
                  {statusLabels[contractStatus] || contractStatus}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  loading={labelsLoading}
                  onClick={handleOpenLabels}
                  startIcon={<Tag size={16} aria-hidden="true" />}
                >
                  In barcode sản phẩm ({contract.products.length})
                </Button>

                <Button
                  variant="primary"
                  onClick={() => void handlePrint()}
                  startIcon={<Printer size={16} aria-hidden="true" />}
                >
                  In hợp đồng (Khổ A4)
                </Button>
              </div>
            </div>
          </Card>

          {labelsError && (
            <AlertBanner
              variant="error"
              description={labelsError}
              onClose={() => setLabelsError('')}
              className="print:hidden"
            />
          )}

          {/* Printable Web Contract Sheet */}
          <UnifiedContractSheet
            contractNumber={contract.contractNumber}
            title={contract.title}
            organizationName={contract.organizationName}
            headerText={contract.headerText}
            footerText={contract.footerText}
            signedAt={contract.signedAt}
            endsAt={contract.endsAt}
            expiryHandling={contract.expiryHandling}
            employeeName={contract.employeeName}
            employeeTitle={contract.employeeTitle}
            employeePhone={contract.employeePhone}
            customerName={contract.customerName}
            customerPhone={contract.customerPhone}
            customerEmail={contract.customerEmail}
            customerIdentity={contract.customerIdentity}
            customerAddress={contract.customerAddress}
            bankCode={contract.bankCode}
            bankAccountNumber={contract.bankAccountNumber}
            bankAccountHolderName={contract.bankAccountHolderName}
            products={contract.products}
            terms={contract.terms}
            signatureDataUrl={contract.customerSignatureDataUrl}
            printableId="contract-printable-sheet"
          />

          {/* Barcode Print Modal */}
          <BarcodePrintDialog
            open={labels !== null}
            items={labels || []}
            onClose={() => setLabels(null)}
          />
        </div>
      )}
    </ContractPageLayout>
  );
}
