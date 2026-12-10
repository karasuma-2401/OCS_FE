import React, { useState } from 'react';
import { Send, ShieldAlert, Check } from 'lucide-react';
import type { CustomerPayoutDto } from '@/types/customerPayout';
import { customerPayoutsApi } from '@/api/customerPayouts';
import { parsePayoutError } from '@/utils/customerPayouts';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';

interface DisputePayoutModalProps {
  open: boolean;
  payout: CustomerPayoutDto | null;
  onClose: () => void;
  onSuccess: (updated: CustomerPayoutDto) => void;
}

const COMMON_REASONS = [
  'Chưa nhận được tiền vào tài khoản ngân hàng',
  'Số tiền thực nhận không khớp với bảng kê giải ngân',
  'Sai số tài khoản hoặc ngân hàng thụ hưởng',
  'Cần đối chiếu lại khoản chiết khấu hoặc phí cấn trừ',
];

export const DisputePayoutModal: React.FC<DisputePayoutModalProps> = ({
  open,
  payout,
  onClose,
  onSuccess,
}) => {
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!payout) return null;

  const handleSelectChip = (text: string) => {
    if (loading || reason.includes(text)) return;
    const next = reason.trim() ? `${reason.trim()}\n- ${text}` : text;
    if (next.length > 1000) {
      setError('Lý do khiếu nại tối đa 1000 ký tự.');
      return;
    }
    setReason(next);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!reason.trim()) {
      setError('Vui lòng nhập lý do khiếu nại để cửa hàng kiểm tra và hỗ trợ bạn.');
      return;
    }
    if (reason.trim().length > 1000) {
      setError('Lý do khiếu nại tối đa 1000 ký tự.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const updated = await customerPayoutsApi.dispute(payout.id, {
        reason: reason.trim(),
      });
      onSuccess(updated);
      onClose();
    } catch (err) {
      setError(parsePayoutError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Gửi khiếu nại lệnh giải ngân"
      description={`Lệnh ${payout.payoutNumber} · Hợp đồng ${payout.contractNumber}`}
      className="!max-w-lg"
      disabled={loading}
      error={error}
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            Hủy bỏ
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={handleSubmit}
            loading={loading}
            disabled={!reason.trim()}
            startIcon={<Send size={15} />}
          >
            Gửi khiếu nại
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Advisory notice */}
        <div className="flex items-start gap-3 rounded-xl border border-state-warning-border bg-state-warning-soft p-3.5 text-xs text-state-warning-strong">
          <ShieldAlert size={18} className="shrink-0 mt-0.5 text-state-warning-icon" />
          <div className="space-y-1">
            <p className="font-bold text-state-warning-strong">Quy trình xử lý khiếu nại</p>
            <p className="leading-relaxed text-state-warning-strong/90">
              Khi bạn gửi khiếu nại, thời hạn tự động hoàn tất sẽ được{' '}
              <strong>tạm dừng ngay lập tức</strong>. Bộ phận kế toán của cửa hàng sẽ liên hệ ngân
              hàng đối soát chứng từ và phản hồi cho bạn trong thời gian sớm nhất.
            </p>
          </div>
        </div>

        {/* Suggestion chips */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-text-secondary">Gợi ý lý do khiếu nại nhanh:</label>
          <div className="flex flex-wrap gap-1.5">
            {COMMON_REASONS.map((chipText) => {
              const isSelected = reason.includes(chipText);
              return (
                <button
                  type="button"
                  key={chipText}
                  onClick={() => handleSelectChip(chipText)}
                  disabled={loading}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition ${
                    isSelected
                      ? 'border-state-warning-border bg-state-warning-muted font-semibold text-state-warning-strong'
                      : 'border-border bg-white text-muted hover:border-brand-highlight/50 hover:text-ink'
                  }`}
                >
                  {isSelected && <Check size={12} className="text-state-warning-strong" />}
                  <span>{chipText}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Reason textarea */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <label htmlFor="dispute-reason" className="block text-xs font-semibold text-text-secondary">
              Mô tả chi tiết nội dung khiếu nại <span className="text-state-danger">*</span>
            </label>
            <span
              className={`shrink-0 text-[11px] font-mono tabular-nums ${
                reason.length > 1000 ? 'text-state-danger font-bold' : 'text-muted'
              }`}
            >
              {reason.length}/1000 ký tự
            </span>
          </div>
          <textarea
            id="dispute-reason"
            rows={4}
            maxLength={1000}
            value={reason}
            onChange={(e) => { setReason(e.target.value); setError(null); }}
            disabled={loading}
            placeholder="Vui lòng cung cấp chi tiết: Ví dụ số tiền nhận được thiếu so với bảng kê, hoặc chưa thấy giao dịch vào tài khoản lúc..."
            className="w-full rounded-control border border-border bg-white p-3 text-xs text-ink placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-highlight disabled:opacity-50"
          />
        </div>
      </form>
    </Modal>
  );
};
