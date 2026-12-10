import React, { useState } from 'react';
import { CheckCircle2, Building2, AlertCircle } from 'lucide-react';
import type { CustomerPayoutDto } from '@/types/customerPayout';
import { customerPayoutsApi } from '@/api/customerPayouts';
import { payoutMoney, parsePayoutError } from '@/utils/customerPayouts';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { Input } from '@/components/shared/Input';

interface ConfirmReceivedModalProps {
  open: boolean;
  payout: CustomerPayoutDto | null;
  onClose: () => void;
  onSuccess: (updated: CustomerPayoutDto) => void;
}

export const ConfirmReceivedModal: React.FC<ConfirmReceivedModalProps> = ({
  open,
  payout,
  onClose,
  onSuccess,
}) => {
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!payout) return null;

  const handleConfirm = async () => {
    if (loading) return;
    if (note.trim().length > 1000) {
      setError('Ghi chú xác nhận tối đa 1.000 ký tự.');
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const updated = await customerPayoutsApi.confirm(payout.id, {
        confirmationNote: note.trim() || undefined,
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
      title="Xác nhận đã nhận tiền giải ngân"
      description={`Lệnh giải ngân ${payout.payoutNumber} thuộc hợp đồng ${payout.contractNumber}`}
      className="!max-w-md"
      disabled={loading}
      error={error}
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            Xem lại
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleConfirm}
            loading={loading}
            startIcon={<CheckCircle2 size={16} />}
          >
            Xác nhận đã nhận tiền
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Amount display card */}
        <div className="rounded-2xl border border-brand-lavender/40 bg-brand-pink-surface p-4 text-center">
          <p className="text-xs font-semibold text-text-secondary">
            Số tiền đã nhận vào tài khoản
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-brand-highlight">
            {payoutMoney(payout.totalAmount)}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            Vui lòng đối chiếu với số dư tài khoản ngân hàng của bạn trước khi xác nhận.
          </p>
        </div>

        {/* Bank info box */}
        <div className="rounded-xl border border-border bg-paper p-3.5 space-y-2 text-xs">
          <p className="font-bold text-ink flex items-center gap-1.5">
            <Building2 size={14} className="text-brand-highlight" />
            <span>Tài khoản thụ hưởng ghi nhận</span>
          </p>
          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border">
            <div>
              <span className="text-muted">Ngân hàng:</span>
              <p className="font-semibold text-ink">{payout.bankCode || '—'}</p>
            </div>
            <div>
              <span className="text-muted">Số tài khoản:</span>
              <p className="font-semibold text-ink font-mono">{payout.bankAccountNumber || '—'}</p>
            </div>
            <div className="col-span-2">
              <span className="text-muted">Chủ tài khoản:</span>
              <p className="font-semibold text-ink uppercase">{payout.bankAccountHolder || '—'}</p>
            </div>
          </div>
        </div>

        {/* Optional note */}
        <div>
          <label htmlFor="confirm-note" className="block text-xs font-bold text-ink mb-1.5">
            Ghi chú xác nhận (tùy chọn)
          </label>
          <Input
            id="confirm-note"
            placeholder="Ví dụ: Đã nhận đủ tiền lúc 10h sáng, cảm ơn shop!"
            value={note}
            maxLength={1000}
            helperText="Tối đa 1.000 ký tự."
            onChange={(e) => { setNote(e.target.value); setError(null); }}
            disabled={loading}
          />
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-surface-dashboard/70 p-3 text-[11px] text-muted leading-relaxed">
          <AlertCircle size={15} className="shrink-0 mt-0.5 text-brand-highlight" />
          <span>
            Sau khi xác nhận, lệnh giải ngân sẽ chuyển sang trạng thái <strong>Đã hoàn tất</strong> và
            không thể thay đổi.
          </span>
        </div>
      </div>
    </Modal>
  );
};
