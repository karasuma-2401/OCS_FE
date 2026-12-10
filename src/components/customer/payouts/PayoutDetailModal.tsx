import React from 'react';
import {
  Building2,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { CustomerPayoutDto } from '@/types/customerPayout';
import { payoutMoney, payoutDateTime } from '@/utils/customerPayouts';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { PayoutStatusBadge } from './PayoutStatusBadge';
import { PayoutCountdownTimer } from './PayoutCountdownTimer';
import { PayoutProofViewer } from './PayoutProofViewer';
import { PayoutStatementTable } from './PayoutStatementTable';

interface PayoutDetailModalProps {
  open: boolean;
  payout: CustomerPayoutDto | null;
  onClose: () => void;
  onOpenConfirm: (payout: CustomerPayoutDto) => void;
  onOpenDispute: (payout: CustomerPayoutDto) => void;
}

export const PayoutDetailModal: React.FC<PayoutDetailModalProps> = ({
  open,
  payout,
  onClose,
  onOpenConfirm,
  onOpenDispute,
}) => {
  if (!payout) return null;

  const canConfirm = payout.status === 'Transferred';
  const canDispute = payout.status === 'Transferred' && payout.disputeStatus !== 'Open';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Chi tiết giải ngân ${payout.payoutNumber}`}
      description={`Hợp đồng ký gửi: ${payout.contractNumber} · Tạo lúc ${payoutDateTime(payout.createdAt)}`}
      className="!max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <Button variant="outline" size="sm" onClick={onClose}>
            Đóng
          </Button>

          <div className="flex items-center gap-2">
            {canDispute && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenDispute(payout)}
                startIcon={<ShieldAlert size={15} className="text-state-warning-icon" />}
                className="border-state-warning-border text-state-warning-strong hover:bg-state-warning-soft"
              >
                Khiếu nại
              </Button>
            )}

            {canConfirm && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onOpenConfirm(payout)}
                startIcon={<CheckCircle2 size={16} />}
              >
                Tôi đã nhận tiền
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Status & Deadline Header Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-lavender/40 bg-brand-pink-surface p-4">
          <div>
            <span className="text-xs font-semibold text-text-secondary">
              Mã lệnh giải ngân
            </span>
            <p className="text-lg font-bold tabular-nums text-brand-ink">{payout.payoutNumber}</p>
          </div>
          <PayoutStatusBadge status={payout.status} disputeStatus={payout.disputeStatus} />
        </div>

        {/* Confirmation deadline */}
        <PayoutCountdownTimer
          transferredAt={payout.transferredAt}
          autoConfirmAt={payout.autoConfirmAt}
          status={payout.status}
          disputeStatus={payout.disputeStatus}
        />

        {/* Processing Result Display (Kết quả xử lý) */}
        {payout.status === 'Completed' && (
          <div className="flex items-start gap-3 rounded-xl border border-state-success-border bg-state-success-soft p-3.5 text-xs text-state-success-strong">
            <CheckCircle2 size={18} className="shrink-0 mt-0.5 text-state-success" />
            <div className="space-y-1">
              <p className="font-bold text-state-success-strong">Kết quả xử lý: Đã hoàn tất quyết toán</p>
              {payout.customerConfirmedAt ? (
                <p className="leading-relaxed text-state-success-strong/90">
                  Bạn đã xác nhận nhận tiền thành công vào lúc{' '}
                  <strong>{payoutDateTime(payout.customerConfirmedAt)}</strong>.
                </p>
              ) : (
                <p className="leading-relaxed text-state-success-strong/90">
                  Khoản giải ngân đã được hệ thống tự động xác nhận hoàn tất vào lúc{' '}
                  <strong>{payoutDateTime(payout.completedAt)}</strong> theo thời hạn xác nhận của lệnh chi.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Dispute Details & Resolution Result (Kết quả xử lý khiếu nại) */}
        {payout.disputedAt && (
          <div className="space-y-3 rounded-xl border border-state-warning-border bg-state-warning-soft p-4 text-xs text-state-warning-strong">
            <div className="flex items-center justify-between border-b border-state-warning-border/70 pb-2">
              <span className="flex items-center gap-1.5 font-bold text-state-warning-strong">
                <ShieldAlert size={16} className="text-state-warning-icon" />
                <span>Thông tin khiếu nại của bạn</span>
              </span>
              <Badge
                variant={
                  payout.disputeStatus === 'Resolved'
                    ? 'success'
                    : payout.disputeStatus === 'Rejected'
                    ? 'danger'
                    : 'warning'
                }
                className="text-[11px]"
              >
                {payout.disputeStatus === 'Resolved'
                  ? 'Đã giải quyết'
                  : payout.disputeStatus === 'Rejected'
                  ? 'Từ chối giải quyết'
                  : 'Đang xử lý'}
              </Badge>
            </div>

            <div>
              <p className="text-muted">
                Thời gian gửi: <strong>{payoutDateTime(payout.disputedAt)}</strong>
              </p>
              <p className="mt-1 font-medium text-ink bg-white rounded-lg p-2.5 border border-border leading-relaxed whitespace-pre-wrap">
                {payout.disputeReason}
              </p>
            </div>

            {/* Resolution outcome */}
            {payout.disputeResolvedAt && (
              <div className="mt-3 rounded-lg border border-state-success-border bg-white p-3 space-y-1 text-state-success-strong">
                <div className="flex items-center gap-1.5 font-bold text-state-success-strong">
                  <ShieldCheck size={16} className="text-state-success" />
                  <span>Kết quả giải quyết từ cửa hàng:</span>
                </div>
                <p className="text-[11px] text-muted">
                  Giải quyết lúc: <strong>{payoutDateTime(payout.disputeResolvedAt)}</strong>
                  {payout.disputeResolvedByName && ` bởi ${payout.disputeResolvedByName}`}
                </p>
                {payout.disputeResolutionNote && (
                  <p className="mt-1 text-xs text-ink leading-relaxed">
                    {payout.disputeResolutionNote}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Banking and Payout Summary */}
        <section aria-label="Thông tin thanh toán" className="grid gap-4 sm:grid-cols-2">
          {/* Amount Card */}
          <div className="rounded-xl border border-brand-lavender/40 bg-paper p-4 space-y-1">
            <span className="text-xs text-muted">Số tiền giải ngân thực nhận</span>
            <p className="text-2xl font-bold tabular-nums text-brand-highlight">
              {payoutMoney(payout.totalAmount)}
            </p>
            <p className="text-[11px] text-muted">
              {payout.transferredAt
                ? `Đã chuyển khoản: ${payoutDateTime(payout.transferredAt)}`
                : 'Chưa chuyển khoản'}
            </p>
          </div>

          {/* Bank Account Info Card */}
          <div className="rounded-xl border border-border bg-paper p-4 space-y-2 text-xs">
            <span className="font-bold text-ink flex items-center gap-1.5">
              <Building2 size={15} className="text-brand-highlight" />
              <span>Tài khoản nhận tiền</span>
            </span>
            <div className="space-y-1 text-ink">
              <p>
                <span className="text-muted">Ngân hàng: </span>
                <strong>{payout.bankCode || '—'}</strong>
              </p>
              <p>
                <span className="text-muted">Số tài khoản: </span>
                <strong className="font-mono">{payout.bankAccountNumber || '—'}</strong>
              </p>
              <p>
                <span className="text-muted">Chủ tài khoản: </span>
                <strong className="uppercase">{payout.bankAccountHolder || '—'}</strong>
              </p>
            </div>
          </div>
        </section>

        {/* Statement Table (Bảng kê giải ngân) */}
        <PayoutStatementTable lines={payout.lines} totalAmount={payout.totalAmount} />

        {/* Real Proof Viewer (Chứng từ chuyển khoản thực tế) */}
        <section aria-label="Chứng từ chuyển khoản">
          <PayoutProofViewer
            payoutId={payout.id}
            payoutNumber={payout.payoutNumber}
            bankTransactionReference={payout.bankTransactionReference}
          />
        </section>
      </div>
    </Modal>
  );
};
