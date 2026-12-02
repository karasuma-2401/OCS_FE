import { Button, Card, Input, SkeletonLoading } from '@/components/shared';

export interface BuyoutApprovalDraft { enabled: boolean; threshold: string }

export function BuyoutApprovalConfigPanel({ canUpdate, draft, onChange, loading, saving, error, onRetry }: {
  canUpdate: boolean;
  draft: BuyoutApprovalDraft | null;
  onChange: (draft: BuyoutApprovalDraft) => void;
  loading: boolean;
  saving: boolean;
  error: string;
  onRetry: () => void;
}) {
  const { enabled = false, threshold = '' } = draft ?? {};
  const display = (value: string) => { const [whole, fraction] = value.split(','); return whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (fraction === undefined ? '' : `,${fraction}`); };
  return <Card title="Tự duyệt thu mua đứt" className="!bg-white !p-4 sm:!p-5">
    {loading ? <SkeletonLoading variant="list" count={2} label="Đang tải cấu hình..." /> : <div className="space-y-3">
      {error && <div role="alert" className="rounded-xl border border-state-danger-border bg-state-danger-soft p-3 text-sm text-state-danger">{error} <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onRetry}>Tải lại</Button></div>}
      {draft && <><div className="grid items-start gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink">Trạng thái tự duyệt</p>
          <div className={`flex h-11 items-center gap-3 rounded-xl border px-3.5 ${enabled ? 'border-brand-pink/50 bg-brand-pink-surface' : 'border-border bg-surface-dashboard/50'}`}>
          <button type="button" role="switch" aria-checked={enabled} aria-label="Tự duyệt thu mua đứt" disabled={!canUpdate || saving} onClick={() => { if (canUpdate && !saving) onChange({ enabled: !enabled, threshold }); }} className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-highlight focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${enabled ? 'bg-brand-highlight' : 'bg-text-muted/40'}`}>
            <span aria-hidden="true" className={`size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${enabled ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
          <p className="text-sm font-semibold text-ink">{enabled ? 'Đang bật' : 'Đang tắt'}</p>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">{enabled ? 'Tự duyệt khi giá mua trong ngưỡng và giá bán dự kiến ≥ giá mua.' : 'Các phiếu thu mua mới cần được duyệt thủ công.'}</p>
        </div>
        <Input label="Ngưỡng giá mua (₫)" className="h-11" type="text" inputMode="decimal" value={display(threshold)} onChange={event => { if (!canUpdate || saving) return; const [whole, ...fraction] = event.target.value.replace(/\./g, '').replace(/[^\d,]/g, '').split(','); onChange({ enabled, threshold: fraction.length ? `${whole},${fraction.join('').slice(0, 2)}` : whole }); }} placeholder="Nhập ngưỡng giá mua" disabled={!canUpdate || saving} />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs leading-relaxed text-muted">Áp dụng cho phiếu mới; vẫn cần xác nhận đã chi tiền.</p>
      {!canUpdate && <p className="text-xs text-muted">Bạn chỉ có quyền xem cấu hình tự duyệt.</p>}</div></>}
    </div>}
  </Card>;
}
