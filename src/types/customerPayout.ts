export interface SettlementLineDto {
  type: string;
  description: string;
  amount: number;
  productId?: string | null;
  incidentReportId?: string | null;
}

export type PayoutStatus = 'Pending' | 'Approved' | 'Rejected' | 'Transferred' | 'Completed';
export type PayoutDisputeStatus = 'Open' | 'Resolved' | 'Rejected';

export interface CustomerPayoutDto {
  id: string;
  payoutNumber: string;
  contractId: string;
  contractNumber: string;
  customerName?: string | null;
  customerPhone?: string | null;
  bankCode?: string | null;
  bankAccountNumber?: string | null;
  bankAccountHolder?: string | null;
  totalAmount: number;
  status: PayoutStatus | string;
  proofUrl?: string | null;
  bankTransactionReference?: string | null;
  createdAt: string;
  approvedAt?: string | null;
  transferredAt?: string | null;
  autoConfirmAt?: string | null;
  customerConfirmedAt?: string | null;
  completedAt?: string | null;
  lines: SettlementLineDto[];
  createdByEmployeeId?: string | null;
  approvedByEmployeeId?: string | null;
  rejectedByEmployeeId?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  createdByName?: string | null;
  approvedByName?: string | null;
  rejectedByName?: string | null;
  disputedAt?: string | null;
  disputeReason?: string | null;
  disputeStatus?: PayoutDisputeStatus | string | null;
  disputeResolvedAt?: string | null;
  disputeResolutionNote?: string | null;
  disputeResolvedByEmployeeId?: string | null;
  disputeResolvedByName?: string | null;
}

export interface CustomerPayoutConfirmation {
  confirmationNote?: string;
}

export interface SubmitPayoutDisputeRequest {
  reason: string;
}

export const CONFIRMATION_WINDOW_HOURS = 48;

/**
 * Calculates remaining confirmation time in milliseconds.
 * Use the deadline saved by the server; retain the default for legacy responses.
 */
export function getConfirmationDeadline(transferredAt: string | null | undefined, autoConfirmAt?: string | null): Date | null {
  if (autoConfirmAt) {
    const deadline = new Date(autoConfirmAt);
    if (!Number.isNaN(deadline.getTime())) return deadline;
  }
  if (!transferredAt) return null;
  const transferred = new Date(transferredAt);
  if (Number.isNaN(transferred.getTime())) return null;
  return new Date(transferred.getTime() + CONFIRMATION_WINDOW_HOURS * 60 * 60 * 1000);
}

export interface ConfirmationTimeRemaining {
  deadline: Date;
  isExpired: boolean;
  totalHoursRemaining: number;
  days: number;
  hours: number;
  minutes: number;
  formattedText: string;
}

export function getConfirmationTimeRemaining(
  transferredAt: string | null | undefined,
  now: Date = new Date(),
  autoConfirmAt?: string | null
): ConfirmationTimeRemaining | null {
  const deadline = getConfirmationDeadline(transferredAt, autoConfirmAt);
  if (!deadline) return null;

  const diffMs = deadline.getTime() - now.getTime();
  const isExpired = diffMs <= 0;

  if (isExpired) {
    return {
      deadline,
      isExpired: true,
      totalHoursRemaining: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      formattedText: 'Đã hết hạn xác nhận',
    };
  }

  const totalMinutes = Math.floor(diffMs / (60 * 1000));
  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  let formattedText = '';
  if (days > 0) {
    formattedText = `Còn ${days} ngày ${hours} giờ`;
  } else if (totalHours > 0) {
    formattedText = `Còn ${totalHours} giờ ${minutes} phút`;
  } else {
    formattedText = minutes > 0 ? `Còn ${minutes} phút` : 'Còn dưới 1 phút';
  }

  return {
    deadline,
    isExpired: false,
    totalHoursRemaining: totalHours,
    days,
    hours,
    minutes,
    formattedText,
  };
}
