import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { customerRecordTarget } from './customerNavigation';
import { customerWorkspaceApi, type CustomerOverview, type CustomerHistoryKind, type CustomerHistoryRow, type CustomerPage } from '@/api/customerWorkspace';
import { Badge, Button, Card, ErrorState, Input, Modal, Pagination, Skeleton, Table, type TableColumn } from '@/components/shared';
import { CustomerDetailsSkeleton } from './CustomerSkeletons';
import { accountStatuses, date, historyTabs, money, statusText, statusTone } from './customerPresentation';

export function CustomerDetails({ id, onClose, initialTab, initialPage = 1, onOpenRecord }: { id: string; onClose: () => void; initialTab?: string | null; initialPage?: number; onOpenRecord: (target: string, tab: CustomerHistoryKind, page: number) => void }) {
  const { user } = useAuth();
  const [overview, setOverview] = useState<CustomerOverview | null>(null);
  const [history, setHistory] = useState<CustomerPage<CustomerHistoryRow> | null>(null);
  const [tab, setTab] = useState<CustomerHistoryKind>(historyTabs.find(item => item.id === initialTab)?.id ?? 'contracts');
  const [page, setPage] = useState(initialPage);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [selectedRow, setSelectedRow] = useState<string | null>(null);
  const loadedHistory = useRef('');
  useEffect(() => {
    const controller = new AbortController(); setOverview(null); setHistory(null); setError(''); setHistoryError('');
    Promise.all([customerWorkspaceApi.overview(id, controller.signal), customerWorkspaceApi.history(id, tab, page, controller.signal)])
      .then(([customer, rows]) => { if (!controller.signal.aborted) { loadedHistory.current = `${id}:${tab}:${page}`; setOverview(customer); setHistory(rows); } })
      .catch(() => { if (!controller.signal.aborted) setError('Không thể tải hồ sơ khách hàng. Vui lòng thử lại.'); });
    return () => controller.abort();
  }, [id, attempt]);
  useEffect(() => {
    if (!overview) return;
    const key = `${id}:${tab}:${page}`;
    if (loadedHistory.current === key) return;
    const controller = new AbortController(); setHistory(null); setHistoryError('');
    customerWorkspaceApi.history(id, tab, page, controller.signal).then(rows => { if (!controller.signal.aborted) { loadedHistory.current = key; setHistory(rows); } })
      .catch(() => { if (!controller.signal.aborted) setHistoryError('Không thể tải lịch sử. Vui lòng thử lại.'); });
    return () => controller.abort();
  }, [id, tab, page, overview]);
  const selectedTab = historyTabs.find(item => item.id === tab)!;
  const columns: TableColumn<CustomerHistoryRow>[] = [
    { key: 'title', header: 'Thông tin', render: row => <div className="max-w-sm"><p className="font-semibold text-ink">{row.title}</p>{row.reference && <p className="mt-1 text-xs text-muted">{row.reference}</p>}{row.itemCount != null && <p className="mt-1 text-xs text-muted">{row.itemCount} món / dòng</p>}{row.note && <p className="mt-2 whitespace-pre-wrap break-words text-xs text-text-secondary">{row.note}</p>}</div> },
    { key: 'status', header: 'Trạng thái', render: row => <Badge variant={statusTone(row.status)}>{statusText(row.status)}</Badge> },
    { key: 'at', header: tab === 'contracts' ? 'Ngày ký' : 'Ngày lập', render: row => date(row.at) },
    ...(selectedTab.amount ? [{ key: 'amount', header: selectedTab.amount, render: (row: CustomerHistoryRow) => row.amount == null ? '—' : <span className="font-semibold tabular-nums">{money(row.amount)}</span> }] : []),
    ...(selectedTab.end ? [{ key: 'end', header: selectedTab.end, render: (row: CustomerHistoryRow) => date(row.endAt) }] : []),
    { key: 'action', header: 'Thao tác', render: row => {
      const target = customerRecordTarget(tab, row, user?.permissions ?? [], user?.roles ?? []);
      return target ? <Button variant="outline" size="sm" endIcon={<ArrowUpRight size={14} aria-hidden="true" />} onClick={() => onOpenRecord(target, tab, page)}>Xem chi tiết</Button> : <span className="text-xs text-muted">Chưa có quyền truy cập</span>;
    } },
  ];
  return <Modal open onClose={onClose} title={!overview && !error ? <><span className="sr-only">Hồ sơ khách hàng</span><Skeleton className="h-7 w-56" /></> : overview?.fullName || 'Hồ sơ khách hàng'} description="Thông tin và lịch sử giao dịch tại cửa hàng." className="!max-w-6xl" footer={<Button variant="outline" onClick={onClose}>Đóng</Button>}>
    {error ? <ErrorState title="Không thể tải hồ sơ" description={error} onRetry={() => setAttempt(v => v + 1)} /> : !overview ? <CustomerDetailsSkeleton /> : <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-pink-surface p-4"><div><p className="font-bold text-brand-ink">{overview.fullName}</p><p className="mt-1 text-sm text-text-secondary">{overview.phoneNumber} · {overview.email || 'Chưa có email'}</p></div><Badge variant={statusTone(overview.status)}>{accountStatuses[overview.status] || overview.status}</Badge></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{[
        ['Hợp đồng ký gửi', overview.contractCount], ['Sản phẩm đã tiếp nhận', overview.productCount], ['Hàng ký gửi đang bán', overview.onSaleCount], ['Hàng ký gửi đã bán', overview.soldCount], ['Phiếu thu mua', overview.buyoutCount],
      ].map(([label, value]) => <div key={label} className="rounded-xl border border-border p-3"><p className="text-xs text-muted">{label}</p><p className="mt-2 text-xl font-bold text-brand-highlight">{value}</p></div>)}</div>
      <Card title="Thông tin hồ sơ" className="!bg-white !shadow-none">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[
          ['Họ và tên', overview.fullName], ['Số điện thoại', overview.phoneNumber], ['Email', overview.email], ['Giấy tờ định danh', overview.identityNumber], ['Địa chỉ', overview.address], ['Ngày tạo hồ sơ', date(overview.createdAt)], ['Ngân hàng', overview.bankCode], ['Số tài khoản', overview.bankAccountNumber], ['Chủ tài khoản', overview.bankAccountHolderName],
        ].map(([label, value]) => <Input key={label} label={label} value={value || 'Chưa cập nhật'} readOnly />)}</div>
      </Card>
      <Card title="Tổng hợp tài chính" description="Các khoản được tách theo nghiệp vụ và trạng thái chi trả." className="!bg-white !shadow-none">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[
          ['Doanh số hàng ký gửi', overview.money.salesRevenue], ['Hoa hồng cửa hàng', overview.money.commission], ['Giải ngân chờ chuyển', overview.money.pendingPayout], ['Đã chuyển · chờ xác nhận', overview.money.transferredPayout], ['Giải ngân hoàn tất', overview.money.completedPayout], ['Thu mua đã chi', overview.money.buyoutPaid], ['Phí rút hàng đã thu', overview.money.withdrawalFees], ['Bồi thường đã chi', overview.money.compensation],
        ].map(([label, value]) => <div key={label} className="rounded-xl bg-white p-3"><dt className="text-xs text-muted">{label}</dt><dd className="mt-2 font-bold tabular-nums text-brand-highlight">{money(Number(value))}</dd></div>)}</dl>
        <p className="mt-3 text-xs text-muted">Bồi thường đã nằm trong giải ngân đã chuyển / hoàn tất. Doanh số chỉ gồm hóa đơn đã thanh toán; các chỉ số không cộng thành một tổng chung.</p>
      </Card>
      <section aria-label="Lịch sử khách hàng" className="overflow-hidden rounded-2xl border border-border">
        <div className="flex gap-2 overflow-x-auto border-b border-border p-3" role="tablist" aria-label="Nhóm lịch sử">{historyTabs.map((item, index) => <Button key={item.id} role="tab" tabIndex={tab === item.id ? 0 : -1} aria-selected={tab === item.id} aria-controls="customer-history" id={`customer-tab-${item.id}`} size="sm" variant={tab === item.id ? 'primary' : 'ghost'} onKeyDown={event => {
          const next = event.key === 'ArrowRight' ? (index + 1) % historyTabs.length : event.key === 'ArrowLeft' ? (index + historyTabs.length - 1) % historyTabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? historyTabs.length - 1 : null;
          if (next !== null) { event.preventDefault(); setTab(historyTabs[next].id); setPage(1); document.getElementById(`customer-tab-${historyTabs[next].id}`)?.focus(); }
        }} onClick={() => { setTab(item.id); setPage(1); }}>{item.label}</Button>)}</div>
        <div id="customer-history" role="tabpanel" aria-labelledby={`customer-tab-${tab}`}>
          {historyError ? <ErrorState title="Không thể tải lịch sử" description={historyError} onRetry={() => setAttempt(v => v + 1)} /> : <Table columns={columns} data={history?.items || []} rowKey={row => `${row.id}-${row.reference}-${row.at}`} selectedRowKey={selectedRow} selectionAppearance="accent" onRowClick={row => setSelectedRow(`${row.id}-${row.reference}-${row.at}`)} loading={!history} className="rounded-none border-0 !bg-white" emptyTitle="Chưa có lịch sử" emptyMessage={`Khách hàng chưa có dữ liệu ${selectedTab.label.toLocaleLowerCase('vi-VN')}.`} />}
          {history && history.totalCount > 0 && <div className="space-y-2 border-t border-border p-3"><p className="text-center text-xs text-muted">{history.totalCount} bản ghi</p><Pagination page={page} totalPages={Math.ceil(history.totalCount / history.pageSize)} onPageChange={setPage} /></div>}
        </div>
      </section>
    </div>}
  </Modal>;
}
