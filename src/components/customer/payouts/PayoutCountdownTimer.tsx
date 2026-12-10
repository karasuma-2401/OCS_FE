import React, { useEffect, useState } from 'react';
import { Clock, AlertTriangle, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { getConfirmationTimeRemaining } from '@/types/customerPayout';
import { payoutDateTime } from '@/utils/customerPayouts';

interface PayoutCountdownTimerProps {
  transferredAt?: string | null;
  autoConfirmAt?: string | null;
  status: string;
  disputeStatus?: string | null;
  compact?: boolean;
  className?: string;
}

export const PayoutCountdownTimer: React.FC<PayoutCountdownTimerProps> = ({
  transferredAt,
  autoConfirmAt,
  status,
  disputeStatus,
  compact = false,
  className = '',
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    // Only tick if status is Transferred and dispute is not open
    if (status !== 'Transferred' || disputeStatus === 'Open') return;

    const timer = setInterval(() => {
      setNow(new Date());
    }, 30_000); // Check every 30 seconds

    return () => clearInterval(timer);
  }, [status, disputeStatus]);

  if (!transferredAt && !autoConfirmAt) {
    return null;
  }

  const remaining = getConfirmationTimeRemaining(transferredAt, now, autoConfirmAt);

  if (!remaining) {
    return null;
  }

  // 1. If dispute is Open -> Countdown is paused
  if (disputeStatus === 'Open') {
    if (compact) {
      return (
        <span className={`inline-flex items-center gap-1 text-xs font-semibold text-state-warning-strong ${className}`}>
          <ShieldAlert size={14} className="shrink-0 text-state-warning-icon" />
          <span>Tạm dừng (đang khiếu nại)</span>
        </span>
      );
    }

    return (
      <div
        className={`flex items-start gap-3 rounded-xl border border-state-warning-border bg-state-warning-soft p-3.5 text-xs text-state-warning-strong ${className}`}
        role="status"
        aria-live="polite"
      >
        <ShieldAlert size={18} className="mt-0.5 shrink-0 text-state-warning-icon" />
        <div className="space-y-1">
          <p className="font-bold text-state-warning-strong">Thời hạn xác nhận tạm dừng do có khiếu nại</p>
          <p className="leading-relaxed text-state-warning-strong/90">
            Hệ thống không tự động hoàn tất quyết toán trong khi cửa hàng đang xem xét khiếu nại của bạn.
            Thời hạn xác nhận ban đầu: <strong>{payoutDateTime(remaining.deadline.toISOString())}</strong>.
          </p>
        </div>
      </div>
    );
  }

  // 2. If status is Completed -> already completed
  if (status === 'Completed') {
    if (compact) {
      return (
        <span className={`inline-flex items-center gap-1 text-xs font-medium text-state-success-strong ${className}`}>
          <CheckCircle2 size={13} className="shrink-0 text-state-success" />
          <span>Đã hoàn tất</span>
        </span>
      );
    }
    return null;
  }

  // 3. If remaining expired
  if (remaining.isExpired) {
    if (compact) {
      return (
        <span className={`inline-flex items-center gap-1 text-xs font-semibold text-muted ${className}`}>
          <Clock size={13} className="shrink-0 text-muted" />
          <span>Hết hạn xác nhận (đang chờ đồng bộ)</span>
        </span>
      );
    }

    return (
      <div
        className={`flex items-start gap-3 rounded-xl border border-border bg-surface-subtle p-3.5 text-xs text-ink ${className}`}
        role="status"
      >
        <Clock size={18} className="mt-0.5 shrink-0 text-muted" />
        <div className="space-y-1">
          <p className="font-bold text-ink">Đã hết thời hạn xác nhận</p>
          <p className="leading-relaxed text-muted">
            Thời hạn xác nhận đã kết thúc vào <strong>{payoutDateTime(remaining.deadline.toISOString())}</strong>.
            Hệ thống sẽ tự động hoàn tất quyết toán nếu không nhận được khiếu nại.
          </p>
        </div>
      </div>
    );
  }

  // 4. Active countdown (< 12 hours is urgent)
  const isUrgent = remaining.totalHoursRemaining < 12;

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
          isUrgent ? 'text-state-warning-strong' : 'text-brand-ink'
        } ${className}`}
      >
        <Clock size={13} className={isUrgent ? 'text-state-warning-icon animate-pulse' : 'text-brand-pink-focus'} />
        <span>{remaining.formattedText}</span>
      </span>
    );
  }

  return (
    <div
      className={`flex items-start gap-3 rounded-xl border p-3.5 text-xs ${
        isUrgent
          ? 'border-state-warning-border bg-state-warning-soft text-state-warning-strong'
          : 'border-brand-lavender/60 bg-brand-pink-surface/60 text-brand-ink'
      } ${className}`}
      role="status"
    >
      {isUrgent ? (
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-state-warning-icon animate-bounce" />
      ) : (
        <Clock size={18} className="mt-0.5 shrink-0 text-brand-pink-focus" />
      )}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">Thời hạn xác nhận:</span>
          <span
            className={`inline-block rounded-md px-2 py-0.5 font-bold tabular-nums ${
              isUrgent ? 'bg-state-warning-muted text-state-warning-strong' : 'bg-brand-lavender/40 text-brand-highlight'
            }`}
          >
            {remaining.formattedText}
          </span>
        </div>
        <p className="leading-relaxed text-muted">
          Hạn chót: <strong>{payoutDateTime(remaining.deadline.toISOString())}</strong>.
          Sau thời gian này, hệ thống sẽ tự động ghi nhận hoàn tất nếu bạn không gửi khiếu nại.
        </p>
      </div>
    </div>
  );
};
