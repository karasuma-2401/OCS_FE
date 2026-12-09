import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, ClipboardList, Clock3, FileText, Plus, RefreshCw, Search, Send, ShieldCheck, Upload, X } from 'lucide-react';
import { incidentsApi, type IncidentProduct, type IncidentReport, type IncidentStatus, type IncidentType } from '@/api/incidents';
import { parseProblemDetails } from '@/api/auth';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { screenPaths } from '@/auth/permissions';
import { AlertBanner, Badge, Button, Card, Combobox, EmptyState, ErrorState, Input, Modal, PageHeaderCard, SkeletonLoading, Table, TableDetailButton, type BadgeVariant } from '@/components/shared';
import { DecimalMoneyInput, parseDecimalMoney, toDecimalMoneyInput } from '@/components/shop/ContractMoneyInput';
import { ShopSummaryStrip, type ShopSummaryCard } from '@/components/shop/ShopSummaryStrip';
import type { PagedResponse } from '@/api/products';
import { Pagination } from '@/components/shared';
import { getActionPresentation, getActorTypeLabel, parseAuditChanges } from '@/components/shop/audit-logs/auditLogLabels';

const money = (value: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value) + ' ₫';
const dateTime = (value: string | null) => value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(value)) : '—';
const statusText: Record<IncidentStatus, string> = {
  Pending: 'Chờ quản lý duyệt',
  NeedsRecheck: 'Chờ nhân viên bổ sung',
  Approved: 'Đã duyệt · chờ lập chi',
  Compensated: 'Đã duyệt chi',
};
const statusVariant: Record<IncidentStatus, BadgeVariant> = {
  Pending: 'warning', NeedsRecheck: 'warning', Approved: 'info', Compensated: 'info',
};
const resolveIncidentBadge = (item: IncidentReport): { label: string; variant: BadgeVariant } => {
  if (item.status === 'Approved' || item.status === 'Compensated') {
    if (item.payoutStatus === 'Completed') return { label: 'Đã bồi thường', variant: 'success' };
    if (item.payoutStatus === 'Transferred') return { label: 'Đã chuyển · chờ xác nhận', variant: 'payment' };
    if (item.payoutStatus === 'Approved') return { label: 'Đã duyệt chi · chờ chuyển khoản', variant: 'info' };
    if (item.payoutStatus === 'Pending') return { label: 'Đã duyệt · chờ duyệt chi', variant: 'info' };
    if (item.payoutStatus === 'Rejected') return { label: 'Lệnh chi bị từ chối', variant: 'danger' };
  }
  return { label: statusText[item.status], variant: statusVariant[item.status] };
};
const payoutStateText: Record<NonNullable<IncidentReport['payoutStatus']>, string> = {
  Pending: 'Chờ duyệt chi',
  Approved: 'Đã duyệt · chờ chuyển khoản',
  Transferred: 'Đã chuyển · chờ xác nhận',
  Completed: 'Đã hoàn tất',
  Rejected: 'Đã từ chối',
};
const typeText: Record<IncidentType, string> = { Damaged: 'Hư hỏng', Lost: 'Thất lạc', TagSwapped: 'Nhầm tem' };
type IncidentFilter = 'all' | IncidentStatus;
type IncidentCounts = Record<IncidentFilter, number>;
const incidentFilters: IncidentFilter[] = ['all', 'Pending', 'NeedsRecheck', 'Approved', 'Compensated'];
const incidentPageSize = 20;
const hiddenHistoryFields = new Set(['ProductId', 'CreatedByEmployeeId', 'ApprovedByEmployeeId', 'EvidenceUrls']);
const productStatusText: Record<string, string> = {
  PendingProcessing: 'Chờ xử lý',
  OnSale: 'Đang bán',
  Sold: 'Đã bán',
  IncidentPending: 'Đang xác minh sự cố',
  Expired: 'Hết hạn',
  Donated: 'Đã quyên góp',
  Returned: 'Đã trả lại',
  EarlyWithdrawn: 'Đã rút trước hạn',
  Compensated: 'Đã bồi thường',
  Cancelled: 'Đã hủy',
};
const textareaClass = 'mt-1.5 w-full rounded-control border border-border bg-white px-3 py-2 text-sm text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-highlight';
const errorText = (error: unknown) => {
  const problem = parseProblemDetails(error);
  const fieldError = Object.values(problem.errors ?? {}).flat().find(message => typeof message === 'string' && message.trim());
  return problem.detail || fieldError || problem.title || 'Không thể thực hiện thao tác. Vui lòng thử lại.';
};

function EvidenceImage({ url }: { url: string }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = '';
    let active = true;
    setSrc('');
    setFailed(false);
    void incidentsApi.readEvidence(url).then(blob => {
      if (!active) return;
      current = URL.createObjectURL(blob);
      setSrc(current);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (current) URL.revokeObjectURL(current); };
  }, [url]);
  return src
    ? <a href={src} target="_blank" rel="noreferrer"><img src={src} alt="Ảnh chứng cứ sự cố" className="h-24 w-24 rounded-card border border-border object-cover" /></a>
    : <span className="grid h-24 w-24 place-items-center rounded-card bg-surface-dashboard px-2 text-center text-xs text-muted">{failed ? 'Không tải được ảnh chứng cứ' : 'Đang tải ảnh…'}</span>;
}

function EvidenceStrip({ urls, onRemove }: { urls: string[]; onRemove?: (index: number) => void }) {
  return <div className="flex flex-wrap gap-3">{urls.map((url, index) =>
    <div className="relative" key={url + index}>
      <EvidenceImage url={url} />
      {onRemove && <button type="button" onClick={() => onRemove(index)} className="absolute -right-2 -top-2 rounded-full border border-border bg-white p-1 text-state-danger shadow-sm" aria-label="Bỏ ảnh"><X size={14} /></button>}
    </div>
  )}</div>;
}

function EvidenceUpload({ label, busy, onUpload }: { label: string; busy: boolean; onUpload: (event: ChangeEvent<HTMLInputElement>) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  return <div>
    <span className="block text-xs font-bold uppercase tracking-wide text-ink">{label}</span>
    <div className="mt-1.5 flex items-center gap-3 rounded-control border border-border bg-white px-3 py-2">
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={onUpload} className="sr-only" aria-label={label} tabIndex={-1} />
      <Button variant="outline" size="sm" disabled={busy} onClick={() => inputRef.current?.click()} startIcon={<Upload size={15} />}>Chọn ảnh</Button>
      <span className="text-xs text-muted">JPEG, PNG hoặc WebP</span>
    </div>
  </div>;
}

export function IncidentManagement() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const isCreatePage = location.pathname === `${screenPaths.incidents}/new`;
  const linkedBarcode = searchParams.get('barcode')?.trim() ?? '';
  const selectedId = isCreatePage ? null : searchParams.get('report');
  const canCreate = hasPermission('incidents.create');
  const canReview = hasPermission('incidents.review');
  const canViewSettlement = hasPermission('settlements.read');
  const [data, setData] = useState<PagedResponse<IncidentReport> | null>(null);
  const [counts, setCounts] = useState<IncidentCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [selected, setSelected] = useState<IncidentReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailRefresh, setDetailRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<IncidentFilter>('all');
  const [page, setPage] = useState(1);
  const listRequest = useRef(0);
  const countsRequest = useRef(0);
  const [barcode, setBarcode] = useState(linkedBarcode);
  const [product, setProduct] = useState<IncidentProduct | null>(null);
  const [type, setType] = useState<IncidentType>('Damaged');
  const [description, setDescription] = useState('');
  const [newEvidence, setNewEvidence] = useState<string[]>([]);
  const [compensation, setCompensation] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [recheckReason, setRecheckReason] = useState('');
  const [resubmissionDescription, setResubmissionDescription] = useState('');

  useEffect(() => {
    if (search.trim() === query) return;
    const timer = window.setTimeout(() => { setPage(1); setQuery(search.trim()); }, 300);
    return () => window.clearTimeout(timer);
  }, [search, query]);

  const load = useCallback(async () => {
    const request = ++listRequest.current;
    setLoading(true); setError('');
    try {
      const result = await incidentsApi.list({ page, pageSize: incidentPageSize, q: query || undefined, status: status === 'all' ? undefined : status });
      if (request === listRequest.current) setData(result);
    } catch (cause) { if (request === listRequest.current) setError(errorText(cause)); }
    finally { if (request === listRequest.current) setLoading(false); }
  }, [page, query, status]);
  const loadCounts = useCallback(async () => {
    const request = ++countsRequest.current;
    setCountsLoading(true);
    try {
      const totals = await Promise.all(incidentFilters.map(async filter => {
        const result = await incidentsApi.list({ page: 1, pageSize: 1, status: filter === 'all' ? undefined : filter });
        return [filter, result.totalCount] as const;
      }));
      if (request === countsRequest.current) setCounts(Object.fromEntries(totals) as IncidentCounts);
    } catch { /* The main list shows the actionable error; keep the last known counters. */ }
    finally { if (request === countsRequest.current) setCountsLoading(false); }
  }, []);
  useEffect(() => { if (!isCreatePage) void load(); }, [isCreatePage, load]);
  useEffect(() => { if (!isCreatePage) void loadCounts(); }, [isCreatePage, loadCounts]);

  const summaryCards: ShopSummaryCard<IncidentFilter>[] = [
    { id: 'all', label: 'Tổng biên bản', value: counts?.all, hint: 'Tất cả sự cố', icon: FileText, tone: 'bg-brand-pink-light text-brand-highlight' },
    { id: 'Pending', label: 'Chờ quản lý duyệt', value: counts?.Pending, hint: 'Cần xem chứng cứ', icon: Clock3, tone: 'bg-state-warning-soft text-state-warning' },
    { id: 'NeedsRecheck', label: 'Chờ bổ sung', value: counts?.NeedsRecheck, hint: 'Nhân viên cần cập nhật', icon: RefreshCw, tone: 'bg-state-info-soft text-state-info' },
    { id: 'Approved', label: 'Đã duyệt bồi thường', value: counts?.Approved, hint: 'Chờ xử lý lệnh chi', icon: ShieldCheck, tone: 'bg-state-success-soft text-state-success' },
    { id: 'Compensated', label: 'Đã duyệt chi', value: counts?.Compensated, hint: 'Theo dõi tại Quyết toán', icon: Check, tone: 'bg-brand-lavender/40 text-brand-ink' },
  ];
  const selectStatus = (next: IncidentFilter) => { setStatus(next); setPage(1); };

  useEffect(() => {
    if (!selectedId) { setSelected(null); return; }
    let active = true;
    setSelected(null);
    setDetailError('');
    setDetailLoading(true);
    void incidentsApi.detail(selectedId)
      .then(report => {
        if (!active) return;
        setSelected(report);
        setReviewNote('');
        setRecheckReason('');
        setCompensation(toDecimalMoneyInput(report.agreedPrice));
        setResubmissionDescription(report.description);
        setNewEvidence([]);
      })
      .catch(cause => { if (active) setDetailError(errorText(cause)); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selectedId, detailRefresh]);

  useEffect(() => {
    if (!isCreatePage || !canCreate || !linkedBarcode) return;
    let active = true;
    setBarcode(linkedBarcode);
    setBusy(true);
    setError('');
    setProduct(null);
    void incidentsApi.findProduct(linkedBarcode)
      .then(found => {
        if (!active) return;
        setProduct(found);
        setNewEvidence([]);
        setDescription('');
      })
      .catch(cause => { if (active) setError(errorText(cause)); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [isCreatePage, canCreate, linkedBarcode]);

  const openDetail = (id: string) => {
    setError('');
    setNotice('');
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      next.set('report', id);
      return next;
    });
  };
  const closeDetail = () => {
    setError('');
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      next.delete('report');
      return next;
    });
  };
  const refreshSelected = async (updated: IncidentReport, message: string) => {
    setSelected(updated);
    setNotice(message);
    setDetailRefresh(current => current + 1);
    await Promise.all([load(), loadCounts()]);
  };
  const lookup = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setProduct(null);
    try { setProduct(await incidentsApi.findProduct(barcode)); setNewEvidence([]); setDescription(''); }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  };
  const uploadEvidence = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []); event.target.value = '';
    if (!files.length || busy) return;
    const existingCount = isCreatePage ? 0 : selected?.evidenceUrls.length ?? 0;
    if (existingCount + newEvidence.length + files.length > 10) {
      toast.error('Tối đa 10 ảnh cho mỗi biên bản, bao gồm cả ảnh đã gửi.');
      return;
    }
    setBusy(true); setError('');
    try {
      const results = await Promise.allSettled(files.map(file => incidentsApi.upload(file)));
      const uploaded = results.flatMap(result => result.status === 'fulfilled' ? [result.value.url] : []);
      setNewEvidence(current => [...current, ...uploaded]);
      const failed = results.find(result => result.status === 'rejected');
      if (failed) toast.error(errorText(failed.reason));
    }
    finally { setBusy(false); }
  };
  const create = async (event: FormEvent) => {
    event.preventDefault(); if (!product || product.status !== 'OnSale' || busy) return;
    setBusy(true); setError('');
    try {
      const created = await incidentsApi.create({ productId: product.id, type, description, evidenceUrls: newEvidence });
      setProduct(null); setBarcode(''); setNewEvidence([]);
      setNotice('Đã gửi biên bản. Sản phẩm được tạm giữ cho tới khi quản lý xử lý.');
      navigate(`${screenPaths.incidents}?report=${encodeURIComponent(created.id)}`);
    } catch (cause) {
      setError(errorText(cause));
      if (parseProblemDetails(cause).status === 409) {
        try { setProduct(await incidentsApi.findProduct(product.barcode)); }
        catch { setProduct(null); }
      }
    }
    finally { setBusy(false); }
  };
  const resubmit = async (event: FormEvent) => {
    event.preventDefault(); if (!selected || busy) return;
    setBusy(true); setError('');
    try {
      const updated = await incidentsApi.resubmit(selected.id, { description: resubmissionDescription, evidenceUrls: newEvidence });
      setNewEvidence([]);
      await refreshSelected(updated, 'Đã gửi thông tin bổ sung cho quản lý.');
    }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  };
  const approve = async (event: FormEvent) => {
    event.preventDefault(); if (!selected || busy) return;
    const amount = parseDecimalMoney(compensation);
    if (amount === null || amount <= 0 || amount > selected.agreedPrice) {
      setError(`Số tiền bồi thường phải lớn hơn 0 và tối đa ${money(selected.agreedPrice)}.`);
      return;
    }
    if (amount < selected.agreedPrice && !reviewNote.trim()) {
      setError('Cần ghi lý do khi bồi thường thấp hơn giá đã thỏa thuận.');
      return;
    }
    setBusy(true); setError('');
    try {
      const updated = await incidentsApi.approve(selected.id, amount, reviewNote);
      setReviewNote('');
      await refreshSelected(
        updated,
        updated.payoutNumber
          ? `Đã duyệt mức bồi thường và lập lệnh chi ${updated.payoutNumber} (${payoutStateText[updated.payoutStatus ?? 'Pending']}).`
          : 'Đã duyệt biên bản. Khoản bồi thường sẽ xuất hiện trong quyết toán.',
      );
    }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  };
  const requestRecheck = async (event: FormEvent) => {
    event.preventDefault(); if (!selected || busy) return;
    setBusy(true); setError('');
    try {
      const updated = await incidentsApi.requestRecheck(selected.id, recheckReason);
      setRecheckReason('');
      await refreshSelected(updated, 'Đã yêu cầu nhân viên kiểm tra và bổ sung. Sản phẩm vẫn được tạm giữ.');
    }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  };

  if (isCreatePage && !canCreate) return <Navigate to="/unauthorized" replace />;

  return <section className="space-y-5" aria-labelledby="incidents-heading">
    <PageHeaderCard
      icon={<AlertTriangle size={24} />}
      title={isCreatePage ? 'Lập biên bản sự cố' : 'Danh sách biên bản sự cố'}
      titleId="incidents-heading"
      description={isCreatePage ? 'Tra cứu sản phẩm ký gửi đang bán và ghi nhận sự cố.' : 'Tra cứu biên bản, xem chứng cứ và xử lý bồi thường.'}
      actions={isCreatePage
        ? <Button variant="outline" onClick={() => navigate(screenPaths.incidents)} startIcon={<ClipboardList size={16} />}>Danh sách biên bản</Button>
        : canCreate ? <Button onClick={() => navigate(`${screenPaths.incidents}/new`)} startIcon={<Plus size={16} />}>Tạo biên bản</Button> : undefined}
    />
    {notice && !selectedId && <AlertBanner variant="success" message={notice} onClose={() => setNotice('')} />}
    {error && !selectedId && <AlertBanner variant="error" message={error} />}
    {isCreatePage ? (
      <Card className="!bg-white" title="Tra cứu sản phẩm" description="Tra cứu sản phẩm ký gửi đang bán trước khi ghi nhận sự cố.">
          <form onSubmit={lookup} className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1"><Input label="Barcode sản phẩm" value={barcode} disabled={busy} className="disabled:!bg-paper disabled:!opacity-100" onChange={event => { setBarcode(event.target.value); setProduct(null); }} placeholder="Quét hoặc nhập barcode" /></div>
            <Button type="submit" disabled={busy || !barcode.trim()} startIcon={<Search size={16} />}>Tra cứu</Button>
          </form>
          {product && <form onSubmit={create} className="mt-4 space-y-4 rounded-card border border-brand-lavender/40 bg-brand-pink-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="font-bold text-brand-ink">{product.name}</p><p className="text-xs text-muted">{product.barcode} · Hợp đồng {product.contractNumber ?? '—'} · {product.customerName ?? 'Khách ký gửi'}</p><p className="mt-1 text-sm text-ink">Giá thỏa thuận: <strong>{money(product.listedPrice)}</strong></p></div>
              <Badge variant={product.status === 'OnSale' ? 'success' : 'warning'}>{productStatusText[product.status] ?? product.status}</Badge>
            </div>
            {product.status !== 'OnSale' ? <AlertBanner variant="warning" message={'Chỉ có thể lập biên bản cho sản phẩm ký gửi đang bán. Sản phẩm này hiện ở trạng thái “' + (productStatusText[product.status] ?? product.status) + '”.'} /> : <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Combobox
                label="Loại sự cố"
                value={type}
                onChange={value => setType(value as IncidentType)}
                options={[
                  { value: 'Damaged', label: 'Hư hỏng' },
                  { value: 'Lost', label: 'Thất lạc' },
                  { value: 'TagSwapped', label: 'Nhầm tem' },
                ]}
              />
              <EvidenceUpload label="Ảnh chứng cứ (tối đa 10 ảnh)" busy={busy} onUpload={uploadEvidence} />
            </div>
            <label className="block text-xs font-bold uppercase tracking-wide text-ink">Mô tả<textarea value={description} onChange={event => setDescription(event.target.value)} maxLength={2000} rows={3} className={textareaClass} placeholder="Mô tả tình trạng và thời điểm phát hiện" /></label>
            {newEvidence.length > 0 && <EvidenceStrip urls={newEvidence} onRemove={index => setNewEvidence(current => current.filter((_, i) => i !== index))} />}
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setProduct(null)}>Hủy</Button><Button type="submit" disabled={busy || !description.trim() || !newEvidence.length} startIcon={<Send size={15} />}>Gửi biên bản</Button></div>
            </>}
          </form>}
      </Card>
    ) : (
      <>
        <ShopSummaryStrip cards={summaryCards} loading={countsLoading} activeQuickFilter={status} onSelectQuickFilter={selectStatus} ariaLabel="Thống kê nhanh sự cố" loadingLabel="Đang tải thống kê sự cố…" />

        <Card className="min-w-0 !bg-white !p-0">
          <div className="border-b border-border px-4 py-5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-brand-ink">Danh sách biên bản</h2>
                {data && <p className="mt-0.5 text-xs text-text-secondary">Hiển thị <span className="font-semibold tabular-nums text-brand-ink">{data.items.length}</span> / <span className="font-semibold tabular-nums text-brand-ink">{data.totalCount.toLocaleString('vi-VN')}</span> biên bản{query || status !== 'all' ? ' phù hợp bộ lọc' : ''}</p>}
              </div>
              <Button variant="outline" size="sm" disabled={loading} onClick={() => { void load(); void loadCounts(); }} startIcon={<RefreshCw size={14} className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />}>Làm mới</Button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
              <Input id="incident-search" aria-label="Tìm biên bản sự cố" value={search} onChange={event => setSearch(event.target.value)} startAdornment={<Search size={17} />} endAdornment={search ? <button type="button" aria-label="Xóa từ khóa tìm kiếm" onClick={() => { setSearch(''); setQuery(''); setPage(1); }} className="rounded-md p-1 text-muted hover:bg-surface-dashboard hover:text-brand-ink"><X size={15} /></button> : undefined} placeholder="Barcode, sản phẩm, hợp đồng, khách hàng…" />
            <Combobox
              ariaLabel="Trạng thái biên bản"
              value={status}
              onChange={value => selectStatus(value as IncidentFilter)}
              options={[
                { value: 'all', label: 'Tất cả trạng thái' },
                { value: 'Pending', label: 'Chờ duyệt' },
                { value: 'NeedsRecheck', label: 'Chờ bổ sung' },
                { value: 'Approved', label: 'Đã duyệt bồi thường' },
                { value: 'Compensated', label: 'Đã duyệt chi' },
              ]}
            />
          </div>
        </div>
          {loading && !data ? <SkeletonLoading variant="table" columns={7} count={4} label="Đang tải biên bản..." /> : (
            <Table
              className="!rounded-t-none !rounded-b-2xl !border-0 !bg-white"
              rowKey="id"
              data={data?.items ?? []}
              selectedRowKey={selectedId}
              onRowClick={item => openDetail(item.id)}
              emptyTitle="Chưa có biên bản phù hợp"
              emptyMessage="Thử thay đổi bộ lọc hoặc tạo biên bản mới."
              columns={[
                {
                  key: 'product',
                  header: 'Sản phẩm',
                  render: item => (
                    <div className="min-w-56">
                      <p className="font-bold text-brand-ink">{item.productName}</p>
                      <p className="mt-0.5 text-xs text-muted">{item.productBarcode} · {typeText[item.type]}</p>
                      <p className="mt-1 text-xs text-text-secondary">{item.contractNumber ?? 'Chưa có số hợp đồng'} · {item.customerName ?? 'Khách ký gửi'}</p>
                      <p className="mt-1 text-xs text-muted">{dateTime(item.approvedAt || item.createdAt)}</p>
                    </div>
                  ),
                },
                {
                  key: 'compensation',
                  header: 'Bồi thường',
                  headerClassName: 'text-right',
                  cellClassName: 'text-right whitespace-nowrap',
                  render: item => (
                    <div>
                      <strong className="tabular-nums text-brand-ink">{item.compensationAmount > 0 ? money(item.compensationAmount) : 'Chưa duyệt'}</strong>
                      <p className="text-xs text-muted">Giá thỏa thuận: {money(item.agreedPrice)}</p>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Trạng thái',
                  render: item => {
                    const badge = resolveIncidentBadge(item);
                    return <div className="space-y-1.5"><Badge variant={badge.variant}>{badge.label}</Badge>{item.payoutNumber && (canViewSettlement && item.payoutId ? <button type="button" onClick={event => { event.stopPropagation(); navigate(`${screenPaths.settlement}?payout=${encodeURIComponent(item.payoutId!)}`); }} className="block max-w-44 truncate text-left text-xs font-semibold text-brand-ink hover:underline" title={`Xem lệnh chi ${item.payoutNumber}`}>{item.payoutNumber}</button> : <p className="max-w-44 truncate text-xs text-muted" title={item.payoutNumber}>{item.payoutNumber}</p>)}</div>;
                  },
                },
                {
                  key: 'action',
                  header: 'Thao tác',
                  render: item => <TableDetailButton onClick={() => openDetail(item.id)} />,
                },
              ]}
            />
          )}
          {data && data.totalPages > 1 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-4 sm:px-6">
            <p className="text-xs text-text-secondary">Trang {page} / {data.totalPages} · {data.totalCount.toLocaleString('vi-VN')} biên bản</p>
            <Pagination page={page} totalPages={data.totalPages} onPageChange={setPage} loading={loading} />
          </div>}
        </Card>
        <Modal
          open={Boolean(selectedId)}
          title="Chi tiết biên bản"
          description={selected?.id === selectedId ? `${selected.productBarcode} · ${resolveIncidentBadge(selected).label}` : 'Chứng cứ và lịch sử xử lý'}
          onClose={closeDetail}
          disabled={busy}
          error={error || undefined}
          className="!w-[calc(100vw-2rem)] !max-w-3xl !overflow-hidden !rounded-card [&>header]:!rounded-t-card"
          contentClassName="!bg-white"
        >
          {notice && <AlertBanner variant="success" message={notice} onClose={() => setNotice('')} className="mb-4" />}
            {detailLoading || (!detailError && selected?.id !== selectedId) ? <SkeletonLoading variant="list" count={3} label="Đang tải biên bản..." />
              : detailError ? <ErrorState title="Không thể tải biên bản" description={detailError} onRetry={() => setDetailRefresh(current => current + 1)} />
              : selected?.id === selectedId ? <IncidentDetail report={selected} busy={busy} canCreate={canCreate} canReview={canReview} canViewSettlement={canViewSettlement} onOpenPayout={payoutId => navigate(`${screenPaths.settlement}?payout=${encodeURIComponent(payoutId)}`)} compensation={compensation} reviewNote={reviewNote} recheckReason={recheckReason} resubmissionDescription={resubmissionDescription} onResubmissionDescription={setResubmissionDescription} onCompensation={setCompensation} onReviewNote={setReviewNote} onRecheckReason={setRecheckReason} onApprove={approve} onRequestRecheck={requestRecheck} onResubmit={resubmit} onUpload={uploadEvidence} evidence={newEvidence} onRemoveEvidence={index => setNewEvidence(current => current.filter((_, i) => i !== index))} />
              : <EmptyState title="Không tìm thấy biên bản" description="Chọn biên bản khác trong danh sách." icon={<ClipboardList size={22} />} />}
        </Modal>
      </>
    )}
  </section>;
}

function IncidentDetail(props: {
  report: IncidentReport; busy: boolean; canCreate: boolean; canReview: boolean; canViewSettlement: boolean; onOpenPayout: (payoutId: string) => void;
  compensation: string; reviewNote: string; recheckReason: string; resubmissionDescription: string;
  evidence: string[]; onCompensation: (value: string) => void; onReviewNote: (value: string) => void;
  onResubmissionDescription: (value: string) => void; onRecheckReason: (value: string) => void;
  onApprove: (event: FormEvent) => void; onRequestRecheck: (event: FormEvent) => void; onResubmit: (event: FormEvent) => void;
  onUpload: (event: ChangeEvent<HTMLInputElement>) => void; onRemoveEvidence: (index: number) => void;
}) {
  const { report, busy } = props;
  const recheck = report.status === 'NeedsRecheck' && props.canCreate;
  const pending = report.status === 'Pending' && props.canReview;
  const badge = resolveIncidentBadge(report);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h3 className="text-lg font-bold text-brand-ink">{report.productName}</h3><p className="text-xs text-muted">{report.productBarcode} · Hợp đồng {report.contractNumber ?? '—'} · {report.customerName ?? 'Khách ký gửi'} · {typeText[report.type]}</p></div>
      <Badge variant={badge.variant}>{badge.label}</Badge>
    </div>
    <div className="space-y-1 rounded-card border border-border bg-surface-dashboard p-4 text-sm text-ink">
      <p><strong>Biên bản:</strong> {report.description}</p>
      <p><strong>Giá thỏa thuận:</strong> {money(report.agreedPrice)}</p>
      {report.compensationAmount > 0 && <p><strong>Mức bồi thường:</strong> {money(report.compensationAmount)}</p>}
      {report.approvedByEmployeeId && <p><strong>Người duyệt:</strong> {report.approvedByName || report.approvedByEmployeeId} {report.approvedAt ? `· ${dateTime(report.approvedAt)}` : ''}</p>}
      {report.reviewNote && <p><strong>Ghi chú:</strong> {report.reviewNote}</p>}
    </div>
    {report.payoutNumber && report.payoutStatus && (
      <AlertBanner
        variant="info"
        message={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Đã gắn với lệnh chi <strong>{report.payoutNumber}</strong> ({payoutStateText[report.payoutStatus]}).
            </span>
            {props.canViewSettlement && report.payoutId && (
              <Button size="sm" variant="outline" onClick={() => props.onOpenPayout(report.payoutId!)}>
                Xem lệnh chi tại Quyết toán →
              </Button>
            )}
          </div>
        }
      />
    )}
    <div><h4 className="mb-2 text-sm font-bold text-ink">Ảnh chứng cứ</h4><EvidenceStrip urls={report.evidenceUrls} /></div>
    {recheck && <form onSubmit={props.onResubmit} className="space-y-3 rounded-card border border-brand-lavender/40 bg-brand-pink-surface p-4">
      <h4 className="font-bold text-brand-ink">Bổ sung theo yêu cầu quản lý</h4>
      <label className="block text-xs font-bold uppercase tracking-wide text-ink">Mô tả cập nhật<textarea value={props.resubmissionDescription} onChange={event => props.onResubmissionDescription(event.target.value)} maxLength={2000} rows={2} className={textareaClass} /></label>
      <EvidenceUpload label={`Thêm ảnh chứng cứ (đã chọn ${report.evidenceUrls.length + props.evidence.length}/10)`} busy={busy} onUpload={props.onUpload} />
      {props.evidence.length > 0 && <EvidenceStrip urls={props.evidence} onRemove={props.onRemoveEvidence} />}
      <Button type="submit" disabled={busy || !props.resubmissionDescription.trim()} startIcon={<Send size={15} />}>Gửi bổ sung</Button>
    </form>}
    {pending && <div className="space-y-4 border-t border-border pt-4">
      <form onSubmit={props.onApprove} className="space-y-3">
        <h4 className="flex items-center gap-2 font-bold text-brand-ink"><ShieldCheck size={17} /> Duyệt bồi thường</h4>
        <DecimalMoneyInput
          label={'Số tiền (tối đa ' + money(report.agreedPrice) + ')'}
          value={props.compensation}
          onChange={props.onCompensation}
          placeholder="Nhập mức bồi thường"
          helperText="Tự động thêm dấu chấm ngăn cách; có thể xóa hết để nhập lại."
          error={(() => {
            const parsed = parseDecimalMoney(props.compensation);
            if (!props.compensation) return undefined;
            if (parsed === null || parsed <= 0 || parsed > report.agreedPrice) {
              return `Số tiền phải lớn hơn 0 và tối đa ${money(report.agreedPrice)}.`;
            }
            return undefined;
          })()}
        />
        <Input label="Lý do nếu bồi thường thấp hơn giá thỏa thuận" value={props.reviewNote} onChange={event => props.onReviewNote(event.target.value)} maxLength={1000} />
        <Button type="submit" disabled={busy || !props.compensation} startIcon={<Check size={15} />}>Duyệt mức bồi thường</Button>
      </form>
      <form onSubmit={props.onRequestRecheck} className="space-y-3 border-t border-border pt-4">
        <label className="block text-xs font-bold uppercase tracking-wide text-ink">Yêu cầu kiểm tra lại<textarea value={props.recheckReason} onChange={event => props.onRecheckReason(event.target.value)} maxLength={1000} rows={2} className={textareaClass} placeholder="Nêu thông tin hoặc ảnh cần nhân viên bổ sung" /></label>
        <Button type="submit" variant="outline" disabled={busy || !props.recheckReason.trim()} startIcon={<RefreshCw size={15} />}>Yêu cầu kiểm tra lại</Button>
      </form>
    </div>}
    {report.history && <div className="border-t border-border pt-4">
      <h4 className="mb-2 text-sm font-bold text-ink">Lịch sử thao tác</h4>
      <ol className="space-y-2">{report.history.map(event => {
        const changes = parseAuditChanges(event.changes).filter(change => !hiddenHistoryFields.has(change.field));
        return <li key={event.id} className="rounded-card border border-border bg-surface-dashboard p-3 text-xs">
        <p className="font-semibold text-ink">{getActionPresentation(event.action, 'IncidentReport').label} · {dateTime(event.occurredAt)}</p>
        <p className="mt-0.5 text-muted">{event.reason || getActorTypeLabel(event.actorType)}</p>
        {changes.length > 0 && <details className="mt-2">
          <summary className="cursor-pointer font-semibold text-brand-ink">Xem chi tiết thay đổi</summary>
          <dl className="mt-2 space-y-1 border-t border-border pt-2">
            {changes.map(change => <div key={change.field} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-2"><dt className="text-muted">{change.label}</dt><dd className="break-words text-ink">{change.field === 'Type' ? typeText[change.newValue.text as IncidentType] ?? change.newValue.text : change.newValue.text}</dd></div>)}
          </dl>
        </details>}
      </li>})}</ol>
    </div>}
  </div>;
}
