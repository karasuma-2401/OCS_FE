import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Send, X } from 'lucide-react';
import { parseProblemDetails } from '@/api/auth';
import { contractTermsApi, type ContractTermsRequest } from '@/api/contractTerms';
import { AlertBanner, Button } from '@/components/shared';

export function ContractTermsSection({
  draftKey,
  customerPhone,
  onChange,
}: {
  draftKey: string;
  customerPhone: string;
  onChange: (request: ContractTermsRequest | null, ready: boolean) => void;
}) {
  const [item, setItem] = useState<ContractTermsRequest | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const callback = useRef(onChange);
  callback.current = onChange;

  const update = (value: ContractTermsRequest | null) => {
    setItem(value);
    callback.current(value, true);
  };

  useEffect(() => {
    let active = true;
    callback.current(null, false);
    void contractTermsApi
      .mine(draftKey)
      .then(value => {
        if (active) {
          setItem(value);
          callback.current(value, true);
        }
      })
      .catch(() => {
        if (active) {
          setError('Không thể kiểm tra yêu cầu điều khoản. Hãy tải lại trang.');
          callback.current(null, false);
        }
      });
    return () => {
      active = false;
    };
  }, [draftKey]);

  const refresh = async () => {
    setBusy(true);
    setError('');
    try {
      update(await contractTermsApi.mine(draftKey));
    } catch {
      setError('Không thể kiểm tra yêu cầu điều khoản.');
      callback.current(null, false);
    } finally {
      setBusy(false);
    }
  };

  const request = async () => {
    if (!reason.trim()) {
      setError('Nhập nội dung khách đề nghị điều chỉnh.');
      return;
    }
    if (!/^0\d{9}$/.test(customerPhone.trim())) {
      setError('Chọn khách hàng có số điện thoại hợp lệ trước khi gửi yêu cầu.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      update(await contractTermsApi.request(draftKey, reason.trim(), customerPhone.trim()));
      setReason('');
    } catch (failure) {
      const problem = parseProblemDetails(failure);
      setError(problem.detail || problem.title || 'Không thể gửi yêu cầu.');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!item) return;
    setBusy(true);
    setError('');
    try {
      update(await contractTermsApi.cancel(item.id, item.version));
    } catch (failure) {
      const problem = parseProblemDetails(failure);
      setError(problem.detail || problem.title || 'Không thể hủy yêu cầu.');
    } finally {
      setBusy(false);
    }
  };

  const active = item?.status === 'Pending' || item?.status === 'Approved';

  return (
    <section className="space-y-3 rounded-xl border border-border bg-brand-pink-surface/30 p-4">
      <div>
        <h2 className="text-base font-bold text-brand-ink">Điều khoản hợp đồng</h2>
        <p className="mt-0.5 text-xs text-muted">Xem điều khoản cùng khách trước khi xác nhận.</p>
      </div>

      {item?.status === 'Pending' && (
        <AlertBanner
          variant="warning"
          compact
          description="Yêu cầu đang chờ quản lý xử lý. Tạm thời chưa thể tạo hoặc xem trước hợp đồng."
        />
      )}
      {item?.status === 'Approved' && (
        <AlertBanner
          variant="success"
          compact
          description={`Quản lý đã duyệt mẫu riêng. Hãy xem nội dung mới cùng khách và ký lại trước khi tạo.${item.decisionNote ? ` Ghi chú: ${item.decisionNote}` : ''}`}
        />
      )}
      {item?.status === 'Rejected' && (
        <AlertBanner
          variant="error"
          compact
          description={`Yêu cầu bị từ chối.${item.decisionNote ? ` ${item.decisionNote}` : ''}`}
        />
      )}

      {active && (
        <p className="whitespace-pre-wrap rounded-lg border border-border/70 bg-surface-default p-3 text-xs text-text-secondary">
          <strong className="font-semibold text-brand-ink">Nội dung đã gửi:</strong> {item.reason}. Nếu đổi khách, hãy hủy yêu cầu và gửi lại.
        </p>
      )}

      {!active && (
        <div className="space-y-2.5">
          <label className="block text-xs font-semibold text-brand-ink">
            Khách muốn thay đổi điều khoản?
            <textarea
              className="mt-1.5 w-full rounded-xl border border-border bg-surface-default px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand-pink-focus focus:outline-none focus:ring-2 focus:ring-brand-pink/25"
              rows={3}
              maxLength={2000}
              value={reason}
              onChange={event => setReason(event.target.value)}
              placeholder="Ghi nội dung khách đề nghị để quản lý xem xét"
            />
          </label>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void request()}
            startIcon={<Send size={14} aria-hidden="true" />}
          >
            Gửi quản lý xem xét
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="ghost"
          size="sm"
          loading={busy}
          onClick={() => void refresh()}
          startIcon={<RefreshCw size={14} aria-hidden="true" />}
        >
          Kiểm tra kết quả
        </Button>
        {active && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void cancel()}
            startIcon={<X size={14} aria-hidden="true" />}
          >
            Hủy yêu cầu
          </Button>
        )}
      </div>

      {error && (
        <AlertBanner
          variant="error"
          compact
          description={error}
          onClose={() => setError('')}
        />
      )}
    </section>
  );
}
