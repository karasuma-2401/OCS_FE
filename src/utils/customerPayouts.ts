import type { PayoutStatus, PayoutDisputeStatus } from '@/types/customerPayout';
import type { BadgeVariant } from '@/components/shared/Badge';

export const payoutMoney = (value: number | null | undefined): string => {
  if (value == null || Number.isNaN(value)) return '0 ₫';
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value)} ₫`;
};

export const payoutDate = (value: string | null | undefined): string => {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
};

export const payoutDateTime = (value: string | null | undefined): string => {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        dateStyle: 'short',
        timeStyle: 'short',
      });
};

export interface PayoutStatusDisplay {
  label: string;
  variant: BadgeVariant;
  description: string;
  badgeTone: 'warning' | 'info' | 'payment' | 'success' | 'danger' | 'neutral';
}

export function getPayoutStatusDisplay(
  status: PayoutStatus | string,
  disputeStatus?: PayoutDisputeStatus | string | null
): PayoutStatusDisplay {
  if (status === 'Transferred' && disputeStatus === 'Open') {
    return {
      label: 'Đang khiếu nại',
      variant: 'warning',
      badgeTone: 'warning',
      description: 'Đang tạm dừng tự động hoàn tất để chờ cửa hàng xử lý khiếu nại.',
    };
  }

  if (status === 'Transferred') {
    if (disputeStatus === 'Resolved') {
      return {
        label: 'Khiếu nại đã giải quyết · Chờ xác nhận',
        variant: 'info',
        badgeTone: 'info',
        description: 'Cửa hàng đã phản hồi khiếu nại. Vui lòng kiểm tra lại tài khoản và bấm Đã nhận tiền.',
      };
    }
    return {
      label: 'Chờ bạn xác nhận',
      variant: 'payment',
      badgeTone: 'payment',
      description: 'Cửa hàng đã chuyển khoản thành công. Vui lòng đối soát và bấm Đã nhận tiền trước hạn hiển thị trên lệnh.',
    };
  }

  if (status === 'Completed') {
    return {
      label: 'Đã hoàn tất',
      variant: 'success',
      badgeTone: 'success',
      description: 'Khoản tiền giải ngân đã được xác nhận hoàn tất thành công.',
    };
  }

  if (status === 'Approved') {
    return {
      label: 'Đã duyệt · Chờ chuyển tiền',
      variant: 'info',
      badgeTone: 'info',
      description: 'Cửa hàng đã duyệt lệnh giải ngân và đang tiến hành chuyển tiền vào tài khoản của bạn.',
    };
  }

  if (status === 'Rejected') {
    return {
      label: 'Đã từ chối',
      variant: 'danger',
      badgeTone: 'danger',
      description: 'Lệnh giải ngân bị từ chối xem xét.',
    };
  }

  return {
    label: 'Chờ xử lý',
    variant: 'neutral',
    badgeTone: 'neutral',
    description: 'Lệnh giải ngân đang trong quá trình lập phiếu và đối soát.',
  };
}

export interface LineTypeDisplay {
  name: string;
  sign: '+' | '-';
  colorClass: string;
  badgeVariant: BadgeVariant;
}

export function getLineTypeDisplay(type: string): LineTypeDisplay {
  switch (type) {
    case 'SaleProceeds':
      return {
        name: 'Tiền bán hàng',
        sign: '+',
        colorClass: 'text-state-success font-semibold',
        badgeVariant: 'success',
      };
    case 'Compensation':
      return {
        name: 'Bồi thường sự cố',
        sign: '+',
        colorClass: 'text-brand-highlight font-semibold',
        badgeVariant: 'info',
      };
    case 'Commission':
      return {
        name: 'Chiết khấu hoa hồng',
        sign: '-',
        colorClass: 'text-state-warning-strong font-semibold',
        badgeVariant: 'warning',
      };
    case 'ServiceFee':
      return {
        name: 'Phí dịch vụ',
        sign: '-',
        colorClass: 'text-state-danger font-semibold',
        badgeVariant: 'danger',
      };
    default:
      return {
        name: type,
        sign: '+',
        colorClass: 'text-ink font-semibold',
        badgeVariant: 'neutral',
      };
  }
}

export function parsePayoutError(error: unknown): string {
  const response = (
    error as {
      response?: {
        status?: number;
        data?: {
          title?: string;
          detail?: string;
          message?: string;
          errors?: Record<string, string[]>;
        };
      };
    }
  )?.response;

  if (response?.status === 401) return 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.';
  if (response?.status === 403) return 'Bạn không có quyền thực hiện thao tác trên lệnh giải ngân này.';
  if (response?.status === 409) {
    return (
      response.data?.detail ||
      response.data?.title ||
      'Trạng thái lệnh giải ngân đã thay đổi hoặc có xung đột dữ liệu. Vui lòng tải lại trang.'
    );
  }
  if (response?.status && response.status >= 500) {
    return 'Hệ thống máy chủ tạm thời bận. Vui lòng thử lại sau giây lát.';
  }

  const detail = response?.data?.detail || response?.data?.message || response?.data?.title;
  if (detail) return detail;

  if (response?.data?.errors) {
    const messages = Object.values(response.data.errors).flat();
    if (messages.length > 0) return messages.join('; ');
  }

  const requestError = error as { code?: string; message?: string } | null;
  if (!response && ['ECONNABORTED', 'ETIMEDOUT'].includes(requestError?.code ?? '')) {
    return 'Yêu cầu mất quá nhiều thời gian. Vui lòng thử lại.';
  }
  if (!response && (requestError?.code === 'ERR_NETWORK' || /^(Network Error|Failed to fetch|Load failed)$/i.test(requestError?.message ?? ''))) {
    return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra đường truyền mạng và thử lại.';
  }

  if (error instanceof Error && error.message) return error.message;

  return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra đường truyền mạng và thử lại.';
}
