import React, { useEffect, useState } from 'react';
import { Clock, AlertTriangle, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { getConfirmationTimeRemaining } from '@/types/customerPayout';
import { payoutDateTime } from '@/utils/customerPayouts';

interface PayoutCountdownTimerProps {
  transferredAt?: string | null;
  status: string;
  disputeStatus?: string | null;
  compact?: boolean;
  className?: string;
}

export const PayoutCountdownTimer: React.FC<PayoutCountdownTimerProps> = ({
  transferredAt,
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

  if (!transferredAt) {
    return null;
  }

  const remaining = getConfirmationTimeRemaining(transferredAt, now);

  if (!remaining) {
    return null;
  }

  // 1. If dispute is Open -> Countdown is paused
  if (disputeStatus === 'Open') {
    if (compact) {
      return (
        <span className={`inline-flex items-center gap-1 text-xs font-semibold text-amber-700 ${className}`}>
          <ShieldAlert size={14} className="shrink-0 text-amber-600" />
          <span>Tạm dừng (đang khiếu nại)</span>
        </span>
      );
    }

    return (
      <div
        className={`flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 ${className}`}
        role="status"
        aria-live="polite"
      >
        <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-600" />
        <div className="space-y-1">
          <p className="font-bold text-amber-950">Thời hạn xác nhận tạm dừng do có khiếu nại</p>
          <p className="leading-relaxed text-amber-800">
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
        <span className={`inline-flex items-center gap-1 text-xs font-medium text-emerald-700 ${className}`}>
          <CheckCircle2 size={13} className="shrink-0 text-emerald-600" />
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
        <span className={`inline-flex items-center gap-1 text-xs font-semibold text-gray-600 ${className}`}>
          <Clock size={13} className="shrink-0 text-gray-500" />
          <span>Hết hạn xác nhận (đang chờ đồng bộ)</span>
        </span>
      );
    }

    return (
      <div
        className={`flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-xs text-gray-800 ${className}`}
        role="status"
      >
        <Clock size={18} className="mt-0.5 shrink-0 text-gray-500" />
        <div className="space-y-1">
          <p className="font-bold text-gray-900">Đã hết thời hạn 48 giờ tự xác nhận</p>
          <p className="leading-relaxed text-gray-600">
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
        className={`inline-flex items-center gap-1 text-xs font-semibold ${
          isUrgent ? 'text-amber-800' : 'text-brand-ink'
        } ${className}`}
      >
        <Clock size={13} className={isUrgent ? 'text-amber-600 animate-pulse' : 'text-brand-pink-focus'} />
        <span>{remaining.formattedText}</span>
      </span>
    );
  }

  return (
    <div
      className={`flex items-start gap-3 rounded-xl border p-3.5 text-xs ${
        isUrgent
          ? 'border-amber-300 bg-amber-50/90 text-amber-950'
          : 'border-brand-lavender/60 bg-brand-pink-surface/60 text-brand-ink'
      } ${className}`}
      role="status"
    >
      {isUrgent ? (
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600 animate-bounce" />
      ) : (
        <Clock size={18} className="mt-0.5 shrink-0 text-brand-pink-focus" />
      )}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">Thời hạn xác nhận:</span>
          <span
            className={`inline-block rounded-md px-2 py-0.5 font-extrabold ${
              isUrgent ? 'bg-amber-200/80 text-amber-900' : 'bg-brand-lavender/40 text-brand-highlight'
            }`}
          >
            {remaining.formattedText}
          </span>
        </div>
        <p className="leading-relaxed text-muted">
          Hạn chót: <strong>{payoutDateTime(remaining.deadline.toISOString())}</strong> (48 giờ sau khi chuyển khoản).
          Sau thời gian này, hệ thống sẽ tự động ghi nhận hoàn tất nếu bạn không gửi khiếu nại.
        </p>
      </div>
    </div>
  );
};
