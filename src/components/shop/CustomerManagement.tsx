import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { RefreshCw, Search, Users, UserCheck, PackageCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { customerWorkspaceApi, type CustomerDirectory, type CustomerRow, type CustomerHistoryKind } from '@/api/customerWorkspace';
import { Badge, Button, Card, Combobox, ErrorState, Input, PageHeaderCard, Pagination, SkeletonLoading, Table, TableDetailButton, type TableColumn } from '@/components/shared';
import { CustomerPageSkeleton } from './customers/CustomerSkeletons';
import { CustomerDetails } from './customers/CustomerDetails';
import { ShopSummaryStrip, type ShopSummaryCard } from './ShopSummaryStrip';
import { ListFilterChips, type ListFilterChip } from './ListFilterChips';
import { accountStatuses, date, money, statusTone } from './customers/customerPresentation';
import { positivePage } from './customers/customerNavigation';

export function CustomerManagement() {
  const { hasPermission } = useAuth();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const permitted = hasPermission('customers.read');
  const [search, setSearch] = useState(params.get('draft') ?? params.get('q') ?? '');
  const [filter, setFilter] = useState({ query: params.get('q') ?? '', status: params.get('status') ?? '', page: positivePage(params.get('page')), activeContract: params.get('activeContract') === '1' });
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<CustomerDirectory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(params.get('customerId'));
  const [detailId, setDetailId] = useState<string | null>(params.get('customerId'));
  const openRecord = (target: string, tab: CustomerHistoryKind, historyPage: number) => {
    if (!detailId) return;
    const sourceParams = new URLSearchParams({ customerId: detailId, tab, historyPage: String(historyPage), page: String(filter.page), q: filter.query, status: filter.status, activeContract: filter.activeContract ? '1' : '0', draft: search });
    const source = `${location.pathname}?${sourceParams}`;
    navigate(source, { replace: true });
    const destination = new URL(target, window.location.origin);
    destination.searchParams.set('customerReturn', source);
    navigate(destination.pathname + destination.search);
  };
  const chips: ListFilterChip[] = [
    ...(filter.query ? [{ id: 'query', label: `Tìm: ${filter.query}`, onRemove: () => { setSearch(''); setFilter(v => ({ ...v, query: '', page: 1 })); } }] : []),
    ...(filter.status ? [{ id: 'status', label: accountStatuses[filter.status] || filter.status, onRemove: () => setFilter(v => ({ ...v, status: '', page: 1 })) }] : []),
    ...(filter.activeContract ? [{ id: 'contract', label: 'Có hợp đồng đang hiệu lực', onRemove: () => setFilter(v => ({ ...v, activeContract: false, page: 1 })) }] : []),
  ];
  const summaryCards: ShopSummaryCard<'all' | 'active' | 'consigning'>[] = [
    { id: 'all', label: 'Tổng khách hàng', value: result?.totalCustomers, hint: 'Tất cả hồ sơ khách hàng', icon: Users, tone: 'bg-brand-pink-light text-brand-highlight' },
    { id: 'active', label: 'Đang hoạt động', value: result?.activeCustomers, hint: 'Tài khoản đang hoạt động', icon: UserCheck, tone: 'bg-state-success-soft text-state-success' },
    { id: 'consigning', label: 'Đang ký gửi', value: result?.consigningCustomers, hint: 'Có hợp đồng đang hiệu lực', icon: PackageCheck, tone: 'bg-state-info-soft text-state-info' },
  ];
  useEffect(() => {
    if (!permitted) return;
    const controller = new AbortController(); setLoading(true); setError('');
    customerWorkspaceApi.list(filter, controller.signal).then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(() => { if (!controller.signal.aborted) setError('Không thể tải danh sách khách hàng. Vui lòng thử lại.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filter, attempt, permitted]);
  const columns: TableColumn<CustomerRow>[] = [
    { key: 'name', header: 'Khách hàng', render: row => <div><p className="font-bold text-ink">{row.fullName}</p><p className="mt-1 text-xs text-muted">{row.phoneNumber}</p>{row.email && <p className="mt-1 text-xs text-muted">{row.email}</p>}</div> },
    { key: 'status', header: 'Trạng thái', render: row => <Badge variant={statusTone(row.status)}>{accountStatuses[row.status] || row.status}</Badge> },
    { key: 'contracts', header: 'Ký gửi', render: row => <div><p className="font-semibold">{row.contractCount} hợp đồng</p><p className="mt-1 text-xs text-muted">{row.onSaleCount} hàng ký gửi đang bán</p><p className="mt-1 text-xs text-muted">{row.productCount} sản phẩm tiếp nhận</p></div> },
    { key: 'paid', header: 'Giải ngân đã chuyển', render: row => <span className="font-bold tabular-nums text-brand-highlight">{money(row.paidOut)}</span> },
    { key: 'created', header: 'Ngày tạo', render: row => date(row.createdAt) },
    { key: 'actions', header: '', render: row => <TableDetailButton onClick={() => { setSelected(row.id); setDetailId(row.id); }} /> },
  ];
  if (!permitted) return <ErrorState title="Chưa có quyền xem khách hàng" description="Tài khoản cần được cấp quyền xem hồ sơ khách hàng." />;
  return <div className="space-y-5">
    {loading && !result ? <CustomerPageSkeleton /> : <>
    <PageHeaderCard icon={<Users size={24} aria-hidden="true" />} title="Khách hàng" description="Tra cứu hồ sơ, sản phẩm và lịch sử giao dịch của từng khách hàng." />
    <ShopSummaryStrip cards={summaryCards} loading={loading} gridClassName="grid-cols-1 sm:grid-cols-3" activeQuickFilter={filter.query ? null : filter.activeContract ? 'consigning' : filter.status === 'Active' ? 'active' : filter.status ? null : 'all'} onSelectQuickFilter={value => {
      setSearch(''); setSelected(null);
      setFilter({ query: '', status: value === 'active' ? 'Active' : '', page: 1, activeContract: value === 'consigning' });
    }} ariaLabel="Thống kê nhanh khách hàng" loadingLabel="Đang tải thống kê khách hàng…" />
    <Card className="overflow-hidden !bg-white !p-0">
      <div className="border-b border-border p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold text-ink">Danh sách khách hàng</h2>{!loading && !error && <p className="mt-1 text-xs text-muted">{result?.customers.totalCount.toLocaleString('vi-VN')} khách hàng phù hợp</p>}</div><Button variant="outline" size="sm" disabled={loading} startIcon={<RefreshCw size={14} aria-hidden="true" />} onClick={() => setAttempt(v => v + 1)}>Làm mới</Button></div>
        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); setFilter(v => ({ ...v, query: search.trim(), page: 1 })); }}>
          <div className="min-w-52 flex-1"><Input label="Tìm khách hàng" placeholder="Họ tên, số điện thoại hoặc email…" value={search} onChange={e => setSearch(e.target.value)} maxLength={200} startAdornment={<Search size={17} aria-hidden="true" />} /></div>
          <div className="w-full sm:w-52"><Combobox label="Trạng thái" value={filter.status} onChange={status => setFilter(v => ({ ...v, status, page: 1, activeContract: false }))} options={[{ value: '', label: 'Tất cả trạng thái' }, ...Object.entries(accountStatuses).map(([value, label]) => ({ value, label }))]} /></div>
          <Button type="submit">Tìm kiếm</Button>
        </form>
        <ListFilterChips filters={chips} onReset={() => { setSearch(''); setFilter({ query: '', status: '', page: 1, activeContract: false }); }} />
      </div>
      {loading ? <SkeletonLoading variant="table" columns={6} count={5} className="p-5 sm:p-6" label="Đang tải danh sách khách hàng…" /> : error ? <ErrorState title="Không thể tải danh sách" description={error} onRetry={() => setAttempt(v => v + 1)} /> : <>
        <Table columns={columns} data={result?.customers.items || []} rowKey="id" selectedRowKey={selected} selectionAppearance="accent" onRowClick={row => setSelected(row.id)} className="rounded-none border-0 !bg-white" emptyTitle="Không tìm thấy khách hàng" emptyMessage="Thử thay đổi từ khóa hoặc trạng thái." />
      </>}
      {result && !error && result.customers.totalCount > 0 && <div className="border-t border-border p-4"><Pagination page={filter.page} totalPages={Math.ceil(result.customers.totalCount / result.customers.pageSize)} loading={loading} onPageChange={page => setFilter(v => ({ ...v, page }))} /></div>}
    </Card>
    </>}
    {detailId && <CustomerDetails key={detailId} id={detailId} initialTab={params.get('tab')} initialPage={positivePage(params.get('historyPage'))} onOpenRecord={openRecord} onClose={() => { setDetailId(null); if (params.has('customerId')) navigate(location.pathname, { replace: true }); }} />}
  </div>;
}
