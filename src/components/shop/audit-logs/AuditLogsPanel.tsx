import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Banknote,
  Bell,
  BellOff,
  Download,
  History,
  Layers,
  Package,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { auditLogsApi, type AuditLogItem, type PagedAuditLogs } from '@/api/auditLogs';
import {
  Badge,
  Button,
  Card,
  Combobox,
  DatePicker,
  ErrorState,
  Input,
  PageHeaderCard,
  Pagination,
  Table,
  TableDetailButton,
  Toast,
  type TableColumn,
} from '@/components/shared';
import { ListFilterChips, type ListFilterChip } from '@/components/shop/ListFilterChips';
import { ShopSummaryStrip, type ShopSummaryCard } from '@/components/shop/ShopSummaryStrip';
import { AuditLogDetailDrawer } from './AuditLogDetailDrawer';
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_ACTOR_TYPE_OPTIONS,
  AUDIT_CATEGORY_LABELS,
  AUDIT_ENTITY_TYPE_OPTIONS,
  formatActorInitials,
  formatDateTimeParts,
  formatShortEntityId,
  getActionPresentation,
  getActorTypeLabel,
  getEntityLabel,
  getSourceLabel,
  toLocalIsoDate,
  type AuditCategory,
} from './auditLogLabels';

type TimePreset = 'today' | '7d' | '30d' | 'all' | 'custom';

const PAGE_SIZE = 15;

function computePresetRange(preset: Exclude<TimePreset, 'custom'>): { from: string; to: string } {
  if (preset === 'all') return { from: '', to: '' };
  const now = new Date();
  const to = toLocalIsoDate(now);
  if (preset === 'today') return { from: to, to };
  const days = preset === '7d' ? 6 : 29;
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: toLocalIsoDate(start), to };
}

export function AuditLogsPanel() {
  const [data, setData] = useState<PagedAuditLogs | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const [category, setCategory] = useState<AuditCategory>('all');
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [actorType, setActorType] = useState('');
  const [correlationId, setCorrelationId] = useState('');
  const [includeNotifications, setIncludeNotifications] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [timePreset, setTimePreset] = useState<TimePreset>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditLogItem | null>(null);
  const requestIdRef = useRef(0);

  // Debounce free-text search by 300ms to avoid firing a query on every keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError('');
    try {
      const res = await auditLogsApi.search({
        from: from || undefined,
        to: to || undefined,
        category: category !== 'all' ? category : undefined,
        entityType: entityType || undefined,
        action: action || undefined,
        actorType: actorType || undefined,
        correlationId: correlationId || undefined,
        includeNotifications,
        search: debouncedSearch || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      if (reqId === requestIdRef.current) {
        setData(res);
      }
    } catch {
      if (reqId === requestIdRef.current) {
        setError('Không thể tải nhật ký quản trị. Vui lòng thử lại.');
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [
    action,
    actorType,
    category,
    correlationId,
    debouncedSearch,
    entityType,
    from,
    includeNotifications,
    page,
    to,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyTimePreset = (preset: Exclude<TimePreset, 'custom'>) => {
    const range = computePresetRange(preset);
    setTimePreset(preset);
    setFrom(range.from);
    setTo(range.to);
    setPage(1);
  };

  const handleSelectCategory = (next: AuditCategory) => {
    setCategory(current => (current === next && next !== 'all' ? 'all' : next));
    setPage(1);
  };

  const resetFilters = () => {
    setCategory('all');
    setEntityType('');
    setAction('');
    setActorType('');
    setCorrelationId('');
    setIncludeNotifications(false);
    setSearchInput('');
    setDebouncedSearch('');
    setTimePreset('all');
    setFrom('');
    setTo('');
    setPage(1);
  };

  const handleExportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    setToastMsg('');
    try {
      const exportData = await auditLogsApi.search({
        from: from || undefined,
        to: to || undefined,
        category: category !== 'all' ? category : undefined,
        entityType: entityType || undefined,
        action: action || undefined,
        actorType: actorType || undefined,
        correlationId: correlationId || undefined,
        includeNotifications,
        search: debouncedSearch || undefined,
        page: 1,
        pageSize: 500,
      });

      const rows = exportData.items.map(item => {
        const dt = formatDateTimeParts(item.occurredAt);
        const actionMeta = getActionPresentation(item.action, item.entityType);
        return {
          'Thời gian (GMT+7)': dt.full,
          'Người / Tác nhân':
            item.actorName || (item.actorType === 'System' ? 'Hệ thống tự động' : 'Ẩn danh'),
          'Loại tác nhân': getActorTypeLabel(item.actorType),
          'Hành động': actionMeta.label,
          'Mã hành động': item.action,
          'Đối tượng': getEntityLabel(item.entityType),
          'Tên / Mã đối tượng': item.entityDisplayName || item.entityId,
          'ID đối tượng': item.entityId,
          'Nguồn thao tác': getSourceLabel(item.source),
          'Địa chỉ IP': item.ipAddress || 'Hệ thống nội bộ',
          'Lý do': item.reason || '',
          'Mã phiên (Correlation ID)': item.correlationId || '',
          'Chi tiết thay đổi (JSON)': item.changes,
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'NhatKyQuanTri');
      const stamp = toLocalIsoDate(new Date());
      XLSX.writeFile(workbook, `ocs-nhat-ky-quan-tri-${stamp}.xlsx`);
      setToastMsg(
        `Đã xuất ${rows.length.toLocaleString('vi-VN')} bản ghi nhật ký ra file Excel.`,
      );
    } catch {
      setError('Không thể xuất file Excel. Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  };

  const summary = data?.summary;
  const hiddenNotificationCount = summary?.hiddenNotificationCount ?? 0;

  const summaryCards: ShopSummaryCard<AuditCategory>[] = useMemo(
    () =>
      [
        {
          id: 'all' as const,
          label: 'Tổng sự kiện quản trị',
          value: summary?.totalCount,
          hint: 'Đã lọc nhiễu thông báo',
          icon: Activity,
          tone: 'bg-brand-pink-light text-brand-highlight',
        },
        {
          id: 'finance' as const,
          label: 'Giao dịch & Tài chính',
          value: summary?.financeCount,
          hint: 'VietQR, lệnh chi, mua đứt',
          icon: Banknote,
          tone: 'bg-state-payment-soft text-state-payment',
        },
        {
          id: 'security' as const,
          label: 'Cấu hình & Phân quyền',
          value: summary?.securityCount,
          hint: 'Tham số, vai trò, tài khoản',
          icon: ShieldCheck,
          tone: 'bg-state-warning-soft text-state-warning',
        },
        {
          id: 'operations' as const,
          label: 'Nghiệp vụ cửa hàng',
          value: summary?.operationsCount,
          hint: 'Hợp đồng, kho, sự cố',
          icon: Package,
          tone: 'bg-state-info-soft text-state-info',
        },
      ].map(card => ({
        ...card,
        value: error ? undefined : card.value,
      })),
    [summary, error],
  );

  const advancedActiveCount =
    (entityType ? 1 : 0) +
    (action ? 1 : 0) +
    (actorType ? 1 : 0) +
    (timePreset === 'custom' && (from || to) ? 1 : 0);

  const filterChips: ListFilterChip[] = useMemo(() => {
    const chips: ListFilterChip[] = [];
    if (category !== 'all') {
      chips.push({
        id: 'category',
        label: `Nhóm: ${AUDIT_CATEGORY_LABELS[category]}`,
        onRemove: () => {
          setCategory('all');
          setPage(1);
        },
      });
    }
    if (debouncedSearch) {
      chips.push({
        id: 'search',
        label: `Từ khóa: “${debouncedSearch}”`,
        onRemove: () => {
          setSearchInput('');
          setDebouncedSearch('');
          setPage(1);
        },
      });
    }
    if (entityType) {
      chips.push({
        id: 'entityType',
        label: `Đối tượng: ${getEntityLabel(entityType)}`,
        onRemove: () => {
          setEntityType('');
          setPage(1);
        },
      });
    }
    if (action) {
      const actionOpt = AUDIT_ACTION_OPTIONS.find(o => o.value === action);
      chips.push({
        id: 'action',
        label: `Hành động: ${actionOpt?.label ?? action}`,
        onRemove: () => {
          setAction('');
          setPage(1);
        },
      });
    }
    if (actorType) {
      chips.push({
        id: 'actorType',
        label: `Tác nhân: ${getActorTypeLabel(actorType)}`,
        onRemove: () => {
          setActorType('');
          setPage(1);
        },
      });
    }
    if (from || to) {
      const rangeText =
        from && to ? `${from} → ${to}` : from ? `Từ ${from}` : `Đến ${to}`;
      chips.push({
        id: 'dateRange',
        label: `Thời gian: ${rangeText}`,
        onRemove: () => {
          setFrom('');
          setTo('');
          setTimePreset('all');
          setPage(1);
        },
      });
    }
    if (correlationId) {
      chips.push({
        id: 'correlation',
        label: `Cùng phiên: ${formatShortEntityId(correlationId)}`,
        onRemove: () => {
          setCorrelationId('');
          setPage(1);
        },
      });
    }
    if (includeNotifications) {
      chips.push({
        id: 'notifications',
        label: 'Đang hiện log thông báo cũ',
        onRemove: () => {
          setIncludeNotifications(false);
          setPage(1);
        },
      });
    }
    return chips;
  }, [
    action,
    actorType,
    category,
    correlationId,
    debouncedSearch,
    entityType,
    from,
    includeNotifications,
    to,
  ]);

  const columns: TableColumn<AuditLogItem>[] = useMemo(
    () => [
      {
        key: 'occurredAt',
        header: 'Thời gian',
        cellClassName: 'whitespace-nowrap',
        render: row => {
          const dt = formatDateTimeParts(row.occurredAt);
          return (
            <div className="text-xs tabular-nums">
              <p className="font-semibold text-ink">{dt.time}</p>
              <p className="text-muted">{dt.date}</p>
            </div>
          );
        },
      },
      {
        key: 'actor',
        header: 'Người / Tác nhân',
        cellClassName: 'whitespace-nowrap',
        render: row => {
          const isSystem = row.actorType === 'System';
          const displayName =
            row.actorName || (isSystem ? 'Hệ thống tự động' : 'Ẩn danh');
          return (
            <div className="flex items-center gap-2.5 text-xs">
              <span
                aria-hidden="true"
                className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  isSystem
                    ? 'bg-state-neutral-soft text-state-neutral'
                    : 'bg-brand-pink-light text-brand-highlight'
                }`}
              >
                {formatActorInitials(row.actorName, row.actorType)}
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-ink">{displayName}</p>
                <p className="text-muted">{getActorTypeLabel(row.actorType)}</p>
              </div>
            </div>
          );
        },
      },
      {
        key: 'action',
        header: 'Hành động',
        cellClassName: 'whitespace-nowrap',
        render: row => {
          const presentation = getActionPresentation(row.action, row.entityType);
          return (
            <div className="flex flex-col items-start gap-1">
              <Badge variant={presentation.variant}>{presentation.label}</Badge>
              {row.relatedCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-highlight">
                  <Layers size={11} aria-hidden="true" />+{row.relatedCount} cùng phiên
                </span>
              )}
            </div>
          );
        },
      },
      {
        key: 'entity',
        header: 'Đối tượng & Mô tả',
        render: row => (
          <div className="max-w-[300px] text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-brand-ink">
                {getEntityLabel(row.entityType)}
              </span>
              <span className="truncate font-mono text-[11px] text-muted">
                {row.entityDisplayName || formatShortEntityId(row.entityId)}
              </span>
            </div>
            {row.reason && (
              <p className="mt-0.5 truncate text-muted" title={row.reason}>
                {row.reason}
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'source',
        header: 'Nguồn & IP',
        render: row => (
          <div className="max-w-[240px] text-xs">
            <p className="truncate font-medium text-ink" title={row.source}>
              {getSourceLabel(row.source)}
            </p>
            <p className="font-mono text-[11px] text-muted">
              {row.ipAddress || 'Hệ thống nội bộ'}
            </p>
          </div>
        ),
      },
      {
        key: 'actions',
        header: '',
        cellClassName: 'text-right whitespace-nowrap',
        render: row => <TableDetailButton onClick={() => setSelected(row)} />,
      },
    ],
    [],
  );

  const totalPages = data ? Math.ceil(data.totalCount / data.pageSize) : 0;

  return (
    <div className="space-y-4">
      <PageHeaderCard
        icon={<History size={24} aria-hidden="true" />}
        title="Nhật ký quản trị hệ thống"
        description="Theo dõi các thay đổi quan trọng về cấu hình, phân quyền, tài khoản và giao dịch tài chính."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={includeNotifications ? 'primary' : 'outline'}
              size="sm"
              startIcon={
                includeNotifications ? (
                  <Bell size={15} aria-hidden="true" />
                ) : (
                  <BellOff size={15} aria-hidden="true" />
                )
              }
              onClick={() => {
                setIncludeNotifications(prev => !prev);
                setPage(1);
              }}
            >
              {includeNotifications
                ? 'Đang hiện log thông báo cũ'
                : hiddenNotificationCount > 0
                  ? `Ẩn ${hiddenNotificationCount.toLocaleString('vi-VN')} log thông báo`
                  : 'Ẩn log thông báo cũ'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={exporting}
              loadingText="Đang xuất..."
              startIcon={<Download size={15} aria-hidden="true" />}
              disabled={loading || (data?.totalCount ?? 0) === 0}
              onClick={() => void handleExportExcel()}
            >
              Xuất Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              startIcon={<RotateCcw size={15} aria-hidden="true" />}
              onClick={() => void load()}
              disabled={loading}
            >
              Làm mới
            </Button>
          </div>
        }
      />

      {toastMsg && (
        <Toast
          variant="success"
          message={toastMsg}
          onClose={() => setToastMsg('')}
          className="max-w-none"
        />
      )}

      {/* OCS Native Click-to-Filter Summary Strip */}
      <ShopSummaryStrip
        cards={summaryCards}
        loading={loading && !data}
        activeQuickFilter={category}
        onSelectQuickFilter={handleSelectCategory}
        ariaLabel="Tổng quan nhật ký quản trị theo nhóm"
        loadingLabel="Đang tải thống kê nhật ký quản trị..."
        gridClassName="grid-cols-2 lg:grid-cols-4"
      />

      {/* Ergonomic Filter Card */}
      <Card className="!bg-white !p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <Input
              aria-label="Tìm kiếm nhật ký quản trị"
              placeholder="Tìm theo mã đối tượng, người thực hiện, nguồn, IP, lý do..."
              value={searchInput}
              startAdornment={<Search size={16} aria-hidden="true" />}
              onChange={e => setSearchInput(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['today', 'Hôm nay'],
                ['7d', '7 ngày'],
                ['30d', '30 ngày'],
                ['all', 'Tất cả'],
              ] as const
            ).map(([presetId, label]) => (
              <Button
                key={presetId}
                size="sm"
                variant={timePreset === presetId ? 'primary' : 'outline'}
                onClick={() => applyTimePreset(presetId)}
              >
                {label}
              </Button>
            ))}

            <Button
              size="sm"
              variant={showAdvanced || advancedActiveCount > 0 ? 'primary' : 'outline'}
              startIcon={<SlidersHorizontal size={14} aria-hidden="true" />}
              onClick={() => setShowAdvanced(prev => !prev)}
            >
              Bộ lọc nâng cao{advancedActiveCount > 0 ? ` (${advancedActiveCount})` : ''}
            </Button>
          </div>
        </div>

        {showAdvanced && (
          <div className="animate-inv-fade-in mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <Combobox
              label="Đối tượng"
              value={entityType}
              options={AUDIT_ENTITY_TYPE_OPTIONS}
              onChange={value => {
                setEntityType(value);
                setPage(1);
              }}
            />
            <Combobox
              label="Hành động"
              value={action}
              options={AUDIT_ACTION_OPTIONS}
              onChange={value => {
                setAction(value);
                setPage(1);
              }}
            />
            <Combobox
              label="Tác nhân"
              value={actorType}
              options={AUDIT_ACTOR_TYPE_OPTIONS}
              onChange={value => {
                setActorType(value);
                setPage(1);
              }}
            />
            <DatePicker
              label="Từ ngày"
              value={from}
              max={to || undefined}
              onChange={value => {
                setFrom(value);
                setTimePreset(value || to ? 'custom' : 'all');
                setPage(1);
              }}
            />
            <DatePicker
              label="Đến ngày"
              value={to}
              min={from || undefined}
              onChange={value => {
                setTo(value);
                setTimePreset(from || value ? 'custom' : 'all');
                setPage(1);
              }}
            />
          </div>
        )}

        <ListFilterChips filters={filterChips} onReset={resetFilters} />
      </Card>

      {error && <ErrorState description={error} onRetry={() => void load()} />}

      {/* Full-Width Audit Table */}
      {(!error || data) && (
        <Card className="!bg-white !p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>
              {data ? (
                <>
                  Hiển thị <strong className="text-brand-ink">{data.items.length}</strong> /{' '}
                  <strong className="text-brand-ink">
                    {data.totalCount.toLocaleString('vi-VN')}
                  </strong>{' '}
                  bản ghi phù hợp
                </>
              ) : (
                'Đang tải dữ liệu nhật ký...'
              )}
            </span>
            <span className="hidden sm:inline">
              Bấm vào bất kỳ dòng nào để xem chi tiết thay đổi Trước / Sau
            </span>
          </div>

          <Table
            columns={columns}
            data={data?.items ?? []}
            rowKey="id"
            loading={loading}
            onRowClick={row => setSelected(row)}
            selectedRowKey={selected?.id ?? null}
            emptyTitle="Chưa có bản ghi nhật ký phù hợp"
            emptyMessage="Thử đổi mốc thời gian hoặc xóa bớt điều kiện lọc để xem thêm."
          />

          {data && totalPages > 1 && (
            <Pagination
              className="mt-4"
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          )}
        </Card>
      )}

      {/* Slide-Over Forensic Detail Drawer */}
      <AuditLogDetailDrawer
        log={selected}
        onClose={() => setSelected(null)}
        onSelectLog={next => setSelected(next)}
        onFilterByCorrelation={corr => {
          setCorrelationId(corr);
          setPage(1);
        }}
      />
    </div>
  );
}
