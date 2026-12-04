import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { FileCheck2, RefreshCw } from 'lucide-react';
import { parseProblemDetails } from '@/api/auth';
import { contractTermsApi, type ContractTermsRequest } from '@/api/contractTerms';
import { AlertBanner, Badge, Button, Card, EmptyState, SkeletonLoading } from '@/components/shared';

const textareaClass =
  'mt-1.5 w-full rounded-xl border border-border bg-surface-default px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand-pink-focus focus:outline-none focus:ring-2 focus:ring-brand-pink/25 disabled:cursor-not-allowed disabled:bg-surface-subtle';

export function ContractTermsRequestsPanel() {
  const [items, setItems] = useState<ContractTermsRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [terms, setTerms] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await contractTermsApi.pending());
    } catch {
      setError('Không thể tải yêu cầu điều khoản.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (item: ContractTermsRequest, approve: boolean) => {
    const note = (notes[item.id] || '').trim();
    const text = (terms[item.id] || '').trim();
    if (approve && !text) {
      setError('Nhập điều khoản được duyệt.');
      return;
    }
    if (!approve && !note) {
      setError('Nhập lý do từ chối.');
      return;
    }
    setBusy(item.id);
    setError('');
    setNotice('');
    try {
      if (approve) await contractTermsApi.approveWeb(item.id, item.version, text, note);
      else await contractTermsApi.reject(item.id, item.version, note);
      setNotice(approve ? 'Đã duyệt điều khoản riêng cho yêu cầu này.' : 'Đã từ chối yêu cầu.');
      await load();
    } catch (failure) {
      const data = axios.isAxiosError(failure) ? (failure.response?.data as { errors?: string[] } | undefined) : undefined;
      const problem = parseProblemDetails(failure);
      setError(data?.errors?.join(' ') || problem.detail || problem.title || 'Không thể xử lý yêu cầu.');
    } finally {
      setBusy('');
    }
  };

  return (
    <Card
      title="Yêu cầu điều chỉnh điều khoản"
      description="Xem xét từng yêu cầu điều khoản riêng trước khi nhân viên tạo hợp đồng."
      actions={
        <Button
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void load()}
          startIcon={<RefreshCw size={14} aria-hidden="true" className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />}
        >
          Làm mới
        </Button>
      }
      className="mt-5 !bg-white"
    >
      {error && (
        <AlertBanner
          variant="error"
          description={error}
          onClose={() => setError('')}
          className="mb-4"
        />
      )}
      {notice && (
        <AlertBanner
          variant="success"
          description={notice}
          onClose={() => setNotice('')}
          className="mb-4"
        />
      )}
      {loading ? (
        <SkeletonLoading variant="list" count={2} label="Đang tải yêu cầu điều khoản..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 size={32} className="text-brand-highlight" aria-hidden="true" />}
          title="Không có yêu cầu đang chờ"
          description="Khi nhân viên gửi đề nghị điều chỉnh điều khoản hợp đồng từ quầy tiếp nhận, yêu cầu sẽ hiển thị tại đây."
          className="border-0 !bg-white py-8 shadow-none"
        />
      ) : (
        <div className="space-y-4">
          {items.map(item => (
            <section key={item.id} className="space-y-3.5 rounded-xl border border-border bg-brand-pink-surface/35 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-brand-ink">
                  {item.requestedByName || 'Nhân viên'}
                  <span className="ml-2 text-xs font-normal text-muted">
                    · {new Date(item.createdAt).toLocaleString('vi-VN')}
                  </span>
                </p>
                <Badge variant="warning">Chờ duyệt</Badge>
              </div>
              <p className="whitespace-pre-wrap rounded-lg border border-border/70 bg-surface-default p-3 text-sm text-ink">
                {item.reason}
              </p>
              <label className="block text-xs font-semibold text-brand-ink">
                Điều khoản riêng
                <textarea
                  className={textareaClass}
                  rows={5}
                  disabled={Boolean(busy)}
                  placeholder="Nhập toàn văn điều khoản riêng được duyệt cho hợp đồng này..."
                  value={terms[item.id] || ''}
                  onChange={event => setTerms(current => ({ ...current, [item.id]: event.target.value }))}
                />
              </label>
              <label className="block text-xs font-semibold text-brand-ink">
                Ghi chú duyệt hoặc lý do từ chối
                <textarea
                  className={textareaClass}
                  rows={2}
                  maxLength={2000}
                  disabled={Boolean(busy)}
                  placeholder="Nhập ghi chú cho nhân viên (bắt buộc nếu từ chối)..."
                  value={notes[item.id] || ''}
                  onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  loading={busy === item.id}
                  disabled={Boolean(busy)}
                  onClick={() => void decide(item, true)}
                >
                  Duyệt điều khoản
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={Boolean(busy)}
                  onClick={() => void decide(item, false)}
                >
                  Từ chối
                </Button>
              </div>
            </section>
          ))}
        </div>
      )}
    </Card>
  );
}
