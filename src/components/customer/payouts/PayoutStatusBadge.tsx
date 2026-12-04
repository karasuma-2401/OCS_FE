import React from 'react';
import { Badge } from '@/components/shared/Badge';
import { getPayoutStatusDisplay } from '@/utils/customerPayouts';
import type { PayoutStatus, PayoutDisputeStatus } from '@/types/customerPayout';
import { AlertCircle, CheckCircle2, Clock, Hourglass } from 'lucide-react';

interface PayoutStatusBadgeProps {
  status: PayoutStatus | string;
  disputeStatus?: PayoutDisputeStatus | string | null;
  className?: string;
  showIcon?: boolean;
}

export const PayoutStatusBadge: React.FC<PayoutStatusBadgeProps> = ({
  status,
  disputeStatus,
  className = '',
  showIcon = true,
}) => {
  const display = getPayoutStatusDisplay(status, disputeStatus);

  const renderIcon = () => {
    if (!showIcon) return null;
    if (status === 'Transferred' && disputeStatus === 'Open') {
      return <AlertCircle size={13} className="shrink-0 text-state-warning" aria-hidden="true" />;
    }
    if (status === 'Transferred') {
      return <Hourglass size={13} className="shrink-0 text-brand-pink-focus animate-pulse" aria-hidden="true" />;
    }
    if (status === 'Completed') {
      return <CheckCircle2 size={13} className="shrink-0 text-state-success" aria-hidden="true" />;
    }
    return <Clock size={13} className="shrink-0 opacity-70" aria-hidden="true" />;
  };

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <Badge variant={display.variant} className="inline-flex items-center gap-1.5 font-medium">
        {renderIcon()}
        <span>{display.label}</span>
      </Badge>
    </span>
  );
};
