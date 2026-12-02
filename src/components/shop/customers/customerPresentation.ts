import type { BadgeVariant } from '@/components/shared';
import type { CustomerHistoryKind } from '@/api/customerWorkspace';

export const money = (value: number) => `${value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ₫`;
export const date = (value: string | null) => value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(value)) : '—';
export const accountStatuses: Record<string, string> = { Active: 'Đang hoạt động', PendingActivation: 'Chờ kích hoạt', Locked: 'Đã khóa', Deactivated: 'Ngừng hoạt động' };
const common: Record<string, string> = { Active: 'Đang hiệu lực', Completed: 'Hoàn tất', Cancelled: 'Đã hủy', Pending: 'Chờ xử lý', Approved: 'Đã duyệt', Rejected: 'Từ chối', Paid: 'Đã chi tiền', Transferred: 'Đã chuyển tiền', OnSale: 'Đang bán', Sold: 'Đã bán', Expired: 'Hết hạn', Donated: 'Đã quyên góp', Returned: 'Đã trả khách', EarlyWithdrawn: 'Đã rút sớm', Compensated: 'Đã bồi thường', IncidentPending: 'Chờ xử lý sự cố', PendingProcessing: 'Chờ xử lý', Scheduled: 'Đã đặt lịch', CheckedIn: 'Đã đến', NoShow: 'Không đến', Handled: 'Đã xử lý', HandedOver: 'Đã bàn giao', AwaitingCollection: 'Chờ nhận hàng', Confirmed: 'Đã xác nhận', Unclaimed: 'Chưa nhận hàng' };
export function statusText(value: string) { return common[value] || value; }
export function statusTone(value: string): BadgeVariant {
  if (['Active', 'Completed', 'Paid', 'Transferred', 'Handled', 'HandedOver', 'Confirmed'].includes(value)) return 'success';
  if (['Rejected', 'Locked', 'IncidentPending'].includes(value)) return 'danger';
  if (['Pending', 'PendingActivation', 'PendingProcessing', 'Expired', 'Unclaimed'].includes(value)) return 'warning';
  if (['OnSale', 'Approved', 'Scheduled', 'CheckedIn'].includes(value)) return 'info';
  return 'neutral';
}
export const historyTabs: { id: CustomerHistoryKind; label: string; amount?: string; end?: string }[] = [
  { id: 'contracts', label: 'Hợp đồng', end: 'Hết hạn' },
  { id: 'products', label: 'Sản phẩm', amount: 'Giá niêm yết' },
  { id: 'payouts', label: 'Giải ngân', amount: 'Số tiền giải ngân', end: 'Ngày chi / hoàn tất' },
  { id: 'buyouts', label: 'Thu mua đứt', amount: 'Giá thu mua', end: 'Ngày chi tiền' },
  { id: 'appointments', label: 'Lịch hẹn' },
  { id: 'withdrawals', label: 'Rút hàng sớm', amount: 'Phí rút hàng', end: 'Ngày bàn giao' },
  { id: 'expiry', label: 'Hàng hết hạn', end: 'Ngày xử lý' },
  { id: 'incidents', label: 'Sự cố', amount: 'Mức bồi thường', end: 'Ngày duyệt' },
];
