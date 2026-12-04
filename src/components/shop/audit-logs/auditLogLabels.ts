import type { BadgeVariant } from '@/components/shared';
import type { ComboboxOption } from '@/components/shared';

export type AuditCategory = 'all' | 'finance' | 'security' | 'operations' | 'system';

export interface EntityMeta {
  label: string;
  category: Exclude<AuditCategory, 'all'>;
}

export const ENTITY_META: Record<string, EntityMeta> = {
  FinancialTransaction: { label: 'Giao dịch tài chính', category: 'finance' },
  Payout: { label: 'Lệnh chi quyết toán', category: 'finance' },
  PayoutDetail: { label: 'Chi tiết lệnh chi', category: 'finance' },
  SaleInvoice: { label: 'Hóa đơn bán hàng', category: 'finance' },
  SaleInvoiceLine: { label: 'Dòng hóa đơn bán', category: 'finance' },
  EarlyWithdrawal: { label: 'Phiếu rút hàng sớm', category: 'finance' },
  EarlyWithdrawalItem: { label: 'Sản phẩm rút sớm', category: 'finance' },
  Buyout: { label: 'Phiếu thu mua đứt', category: 'finance' },

  SystemParameter: { label: 'Cấu hình hệ thống', category: 'security' },
  Role: { label: 'Vai trò', category: 'security' },
  Permission: { label: 'Quyền chức năng', category: 'security' },
  RolePermission: { label: 'Phân quyền vai trò', category: 'security' },
  AccountRole: { label: 'Vai trò tài khoản', category: 'security' },
  Account: { label: 'Tài khoản', category: 'security' },
  EmployeeProfile: { label: 'Hồ sơ nhân viên', category: 'security' },

  ConsignmentContract: { label: 'Hợp đồng ký gửi', category: 'operations' },
  ConsignmentDocument: { label: 'Tài liệu ký gửi', category: 'operations' },
  Product: { label: 'Sản phẩm', category: 'operations' },
  ProductImage: { label: 'Hình ảnh sản phẩm', category: 'operations' },
  BuyoutInspection: { label: 'Kiểm định thu mua', category: 'operations' },
  BuyoutProposalItem: { label: 'Hạng mục đề xuất mua', category: 'operations' },
  Appointment: { label: 'Lịch hẹn', category: 'operations' },
  AppointmentTimeSlot: { label: 'Khung giờ hẹn', category: 'operations' },
  IncidentReport: { label: 'Biên bản sự cố', category: 'operations' },
  ExpiryProcessing: { label: 'Xử lý hết hạn', category: 'operations' },
  ExpiryProcessingItem: { label: 'Món xử lý hết hạn', category: 'operations' },
  Brand: { label: 'Thương hiệu', category: 'operations' },
  Category: { label: 'Danh mục sản phẩm', category: 'operations' },
  StorageLocation: { label: 'Vị trí lưu kho', category: 'operations' },
  CustomerProfile: { label: 'Hồ sơ khách hàng', category: 'operations' },

  Notification: { label: 'Thông báo hệ thống', category: 'system' },
};

export const AUDIT_ENTITY_TYPE_OPTIONS: ComboboxOption[] = [
  { value: '', label: 'Tất cả đối tượng' },
  ...Object.entries(ENTITY_META).map(([value, meta]) => ({
    value,
    label: meta.label,
  })),
];

export const AUDIT_ACTION_OPTIONS: ComboboxOption[] = [
  { value: '', label: 'Tất cả hành động' },
  { value: 'Create', label: 'Tạo mới' },
  { value: 'Update', label: 'Cập nhật' },
  { value: 'Delete', label: 'Xóa / Thu hồi' },
  { value: 'PermissionGranted', label: 'Cấp quyền' },
  { value: 'PermissionRevoked', label: 'Thu hồi quyền' },
  { value: 'RoleAssigned', label: 'Gán vai trò' },
  { value: 'RoleRevoked', label: 'Thu hồi vai trò' },
];

export const AUDIT_ACTOR_TYPE_OPTIONS: ComboboxOption[] = [
  { value: '', label: 'Tất cả tác nhân' },
  { value: 'User', label: 'Người dùng' },
  { value: 'System', label: 'Hệ thống tự động' },
  { value: 'Anonymous', label: 'Khách chưa đăng nhập' },
];

export const AUDIT_CATEGORY_LABELS: Record<AuditCategory, string> = {
  all: 'Tất cả sự kiện',
  finance: 'Giao dịch & Tài chính',
  security: 'Cấu hình & Phân quyền',
  operations: 'Nghiệp vụ cửa hàng',
  system: 'Hệ thống & Thông báo',
};

export function getEntityLabel(entityType: string): string {
  return ENTITY_META[entityType]?.label ?? entityType;
}

export function getActorTypeLabel(actorType: string): string {
  switch (actorType) {
    case 'User':
      return 'Nhân sự / Tài khoản';
    case 'System':
      return 'Hệ thống tự động';
    case 'Anonymous':
      return 'Truy cập ẩn danh';
    default:
      return actorType;
  }
}

export interface ActionPresentation {
  label: string;
  verb: string;
  variant: BadgeVariant;
}

const EXACT_ACTIONS: Record<string, ActionPresentation> = {
  PermissionGranted: { label: 'Cấp quyền', verb: 'đã cấp quyền chức năng cho', variant: 'brand' },
  PermissionRevoked: { label: 'Thu hồi quyền', verb: 'đã thu hồi quyền chức năng của', variant: 'danger' },
  RoleAssigned: { label: 'Gán vai trò', verb: 'đã gán vai trò cho', variant: 'brand' },
  RoleRevoked: { label: 'Thu hồi vai trò', verb: 'đã thu hồi vai trò của', variant: 'danger' },
  UpdatePayment: { label: 'Đổi TK nhận tiền', verb: 'đã cập nhật tài khoản nhận tiền cho', variant: 'payment' },
  UpdateServiceFee: { label: 'Đổi phí dịch vụ', verb: 'đã điều chỉnh phí dịch vụ của', variant: 'warning' },
  PasswordChanged: { label: 'Đổi mật khẩu', verb: 'đã đổi mật khẩu cho', variant: 'warning' },
  AccountLocked: { label: 'Khóa tài khoản', verb: 'đã khóa', variant: 'danger' },
  AccountUnlocked: { label: 'Mở khóa tài khoản', verb: 'đã mở khóa', variant: 'success' },
  ApprovalConfigUpdated: { label: 'Đổi cấu hình duyệt', verb: 'đã cập nhật cấu hình tự duyệt của', variant: 'warning' },
  Create: { label: 'Tạo mới', verb: 'đã tạo mới', variant: 'success' },
  Update: { label: 'Cập nhật', verb: 'đã cập nhật', variant: 'info' },
  Delete: { label: 'Xóa', verb: 'đã xóa', variant: 'danger' },
};

export function getActionPresentation(action: string, entityType: string): ActionPresentation {
  const exact = EXACT_ACTIONS[action];
  if (exact) return exact;

  const isFinance = ENTITY_META[entityType]?.category === 'finance';
  const isConfig = entityType === 'SystemParameter';
  const isNotification = entityType === 'Notification';

  if (action.endsWith('Deleted') || action.startsWith('Delete') || action.includes('Revoked') || action.includes('Reject')) {
    return { label: 'Xóa / Hủy', verb: 'đã xóa', variant: 'danger' };
  }
  if (action.endsWith('Created') || action.startsWith('Create')) {
    if (isFinance) {
      return { label: 'Tạo giao dịch', verb: 'đã khởi tạo', variant: 'payment' };
    }
    return { label: 'Tạo mới', verb: 'đã tạo mới', variant: 'success' };
  }
  if (action.endsWith('Updated') || action.startsWith('Update')) {
    if (isNotification) {
      return { label: 'Cập nhật thông báo', verb: 'đã cập nhật trạng thái', variant: 'neutral' };
    }
    if (isConfig) {
      return { label: 'Sửa tham số', verb: 'đã điều chỉnh', variant: 'warning' };
    }
    if (isFinance) {
      return { label: 'Cập nhật tài chính', verb: 'đã cập nhật', variant: 'info' };
    }
    return { label: 'Cập nhật', verb: 'đã cập nhật', variant: 'info' };
  }

  return { label: action, verb: 'đã thao tác trên', variant: 'neutral' };
}

const SOURCE_EXACT: Record<string, string> = {
  'EarlyWithdrawals.InitiateVietQr': 'Rút hàng sớm · Khởi tạo VietQR',
  'EarlyWithdrawals.ConfirmPayment': 'Rút hàng sớm · Xác nhận thanh toán',
  'EarlyWithdrawals.Approve': 'Rút hàng sớm · Duyệt yêu cầu',
  'EarlyWithdrawals.Handover': 'Rút hàng sớm · Bàn giao hàng',
  'Notifications.MarkAsRead': 'Thông báo · Đánh dấu đã đọc',
  'Notifications.MarkAllAsRead': 'Thông báo · Đánh dấu đọc tất cả',
  'SystemConfig.Update': 'Cấu hình hệ thống · Lưu tham số',
  'SystemConfigController.Update': 'Cấu hình hệ thống · Lưu tham số',
  'RolePermissions.Update': 'Phân quyền · Cập nhật quyền vai trò',
  'Roles.UpdatePermissions': 'Phân quyền · Cập nhật quyền vai trò',
  'Buyouts.Create': 'Thu mua đứt · Tạo phiếu mới',
  'Buyouts.Approve': 'Thu mua đứt · Duyệt phiếu',
  'Buyouts.Reject': 'Thu mua đứt · Từ chối phiếu',
  'Buyouts.Pay': 'Thu mua đứt · Chi tiền mua đứt',
  'Buyouts.UpdateApprovalConfig': 'Thu mua đứt · Đổi ngưỡng tự duyệt',
  'Settlements.CreatePayout': 'Quyết toán · Lập lệnh chi',
  'Settlements.ApprovePayout': 'Quyết toán · Duyệt lệnh chi',
  'Settlements.TransferPayout': 'Quyết toán · Xác nhận chuyển khoản',
  'Settlements.ConfirmPayout': 'Quyết toán · Hoàn tất lệnh chi',
  'Hangfire.PayoutAutoConfirm': 'Tác vụ nền · Tự xác nhận tất toán',
  'Pos.Checkout': 'Bán hàng POS · Thanh toán hóa đơn',
};

const SOURCE_CONTROLLER_LABELS: Record<string, string> = {
  EarlyWithdrawals: 'Rút hàng sớm',
  Notifications: 'Thông báo',
  SystemConfig: 'Cấu hình hệ thống',
  SystemConfigController: 'Cấu hình hệ thống',
  RolePermissions: 'Phân quyền',
  Roles: 'Vai trò & quyền',
  Accounts: 'Quản lý tài khoản',
  Profile: 'Hồ sơ cá nhân',
  Auth: 'Xác thực & phiên',
  Buyouts: 'Thu mua đứt',
  Settlements: 'Quyết toán',
  Payouts: 'Lệnh chi',
  Contracts: 'Hợp đồng ký gửi',
  Products: 'Kho sản phẩm',
  Inventory: 'Kho hàng',
  Pos: 'Bán hàng POS',
  Sales: 'Bán hàng',
  Incidents: 'Biên bản sự cố',
  Expiry: 'Xử lý hết hạn',
  Appointments: 'Lịch hẹn',
  Hangfire: 'Tác vụ nền',
};

const SOURCE_ACTION_LABELS: Record<string, string> = {
  Create: 'Tạo mới',
  Update: 'Cập nhật',
  Delete: 'Xóa',
  Approve: 'Phê duyệt',
  Reject: 'Từ chối',
  Pay: 'Thanh toán / Chi tiền',
  Cancel: 'Hủy bỏ',
  MarkAsRead: 'Đánh dấu đã đọc',
  InitiateVietQr: 'Khởi tạo VietQR',
  UpdateRoles: 'Đổi vai trò',
  UpdatePermissions: 'Đổi quyền chức năng',
  UpdateStatus: 'Đổi trạng thái',
  ChangePassword: 'Đổi mật khẩu',
};

export function getSourceLabel(source: string): string {
  if (!source) return 'Không xác định';
  if (SOURCE_EXACT[source]) return SOURCE_EXACT[source];

  const [ctrl, act] = source.split('.');
  if (ctrl && act) {
    const ctrlLabel = SOURCE_CONTROLLER_LABELS[ctrl] ?? ctrl.replace(/Controller$/, '');
    const actLabel = SOURCE_ACTION_LABELS[act] ?? act;
    return `${ctrlLabel} · ${actLabel}`;
  }
  return SOURCE_CONTROLLER_LABELS[source] ?? source;
}

const FIELD_LABELS: Record<string, string> = {
  Status: 'Trạng thái',
  ApprovalStatus: 'Trạng thái duyệt',
  PaymentStatus: 'Trạng thái thanh toán',
  PaymentMethod: 'Phương thức thanh toán',
  PaymentReference: 'Mã tham chiếu thanh toán',
  BankCode: 'Mã ngân hàng',
  BankAccountNumber: 'Số tài khoản ngân hàng',
  BankAccountHolder: 'Chủ tài khoản',
  BankAccountHolderName: 'Chủ tài khoản',
  BankTransactionReference: 'Mã giao dịch ngân hàng',
  ProviderName: 'Đơn vị thanh toán',
  ProofUrl: 'Chứng từ chuyển khoản',
  Amount: 'Số tiền',
  TotalAmount: 'Tổng số tiền',
  TotalPurchasePrice: 'Tổng giá thu mua',
  ListedPrice: 'Giá niêm yết',
  PurchasePrice: 'Giá thu mua',
  AgreedListedPrice: 'Giá niêm yết thỏa thuận',
  SalePrice: 'Giá bán',
  CompensationAmount: 'Số tiền bồi thường',
  TotalPenaltyAmount: 'Tổng phí phạt rút sớm',
  PenaltyAmount: 'Phí rút sớm',
  PenaltyRate: 'Tỷ lệ phí rút sớm',
  AgreedCommissionRate: 'Tỷ lệ hoa hồng',
  DefaultCommissionRate: 'Hoa hồng mặc định',
  AppliedApprovalThreshold: 'Ngưỡng tự duyệt áp dụng',
  ApprovalConfigurationVersion: 'Phiên bản cấu hình duyệt',
  ApprovalDecisionReason: 'Lý do quyết định duyệt',
  ApprovalDecidedAt: 'Thời điểm quyết định duyệt',
  IsAutoApproved: 'Tự động duyệt',
  IsActive: 'Đang hoạt động',
  IsRead: 'Đã đọc',
  IsReleased: 'Đã giải ngân',
  Key: 'Khóa cấu hình',
  Value: 'Giá trị cấu hình',
  Description: 'Mô tả',
  Note: 'Ghi chú',
  Reason: 'Lý do',
  RejectionReason: 'Lý do từ chối',
  DecisionNote: 'Ghi chú quyết định',
  ReviewNote: 'Ghi chú duyệt',
  InspectionNotes: 'Ghi chú kiểm định',
  ContractNumber: 'Số hợp đồng',
  BuyoutNumber: 'Mã phiếu mua đứt',
  PayoutNumber: 'Mã lệnh chi',
  InvoiceNumber: 'Số hóa đơn',
  Barcode: 'Mã vạch sản phẩm',
  Name: 'Tên',
  Code: 'Mã',
  Size: 'Kích cỡ',
  Tier: 'Hạng thương hiệu',
  AgreedBrandTier: 'Hạng thương hiệu thỏa thuận',
  ConditionPercentage: 'Độ mới (%)',
  Type: 'Loại',
  SourceType: 'Nguồn sản phẩm',
  AccountType: 'Loại tài khoản',
  FullName: 'Họ và tên',
  Username: 'Tên đăng nhập',
  Email: 'Email',
  PhoneNumber: 'Số điện thoại',
  IdentityNumber: 'CCCD / CMND',
  Address: 'Địa chỉ',
  JobTitle: 'Chức danh',
  RoleId: 'Mã vai trò',
  PermissionId: 'Mã quyền',
  AccountId: 'Mã tài khoản',
  CustomerId: 'Mã khách hàng',
  ProductId: 'Mã sản phẩm',
  ContractId: 'Mã hợp đồng',
  PayoutId: 'Mã lệnh chi',
  BuyoutId: 'Mã phiếu mua đứt',
  EarlyWithdrawalId: 'Mã phiếu rút sớm',
  SaleInvoiceId: 'Mã hóa đơn bán',
  StorageLocationId: 'Vị trí lưu kho',
  OccurredAt: 'Thời điểm phát sinh',
  SignedAt: 'Ngày ký hợp đồng',
  EndsAt: 'Ngày hết hạn',
  ExpiresAt: 'Thời điểm hết hạn',
  ApprovedAt: 'Thời điểm duyệt',
  RejectedAt: 'Thời điểm từ chối',
  PaidAt: 'Thời điểm thanh toán',
  TransferredAt: 'Thời điểm chuyển khoản',
  AutoConfirmAt: 'Hạn tự xác nhận',
  CustomerConfirmedAt: 'Khách xác nhận lúc',
  CompletedAt: 'Thời điểm hoàn tất',
  HandedOverAt: 'Thời điểm bàn giao',
  RequestedAt: 'Thời điểm yêu cầu',
  SentAt: 'Thời điểm gửi',
  Title: 'Tiêu đề',
  Content: 'Nội dung',
  ExpiryHandling: 'Phương án khi hết hạn',
};

const ENUM_VALUE_LABELS: Record<string, string> = {
  Pending: 'Chờ xử lý',
  AwaitingPayment: 'Chờ thanh toán',
  Approved: 'Đã duyệt',
  Rejected: 'Đã từ chối',
  Transferred: 'Đã chuyển khoản',
  Completed: 'Đã hoàn tất',
  Cancelled: 'Đã hủy',
  Active: 'Đang hoạt động',
  Inactive: 'Ngưng hoạt động',
  Suspended: 'Tạm khóa',
  Locked: 'Đã khóa',
  Paid: 'Đã thanh toán',
  Unpaid: 'Chưa thanh toán',
  Failed: 'Thất bại',
  Expired: 'Đã hết hạn',
  VietQR: 'Chuyển khoản VietQR',
  BankTransfer: 'Chuyển khoản ngân hàng',
  Cash: 'Tiền mặt',
  EarlyWithdrawalFee: 'Phí rút hàng sớm',
  Sale: 'Thu tiền bán hàng',
  Payout: 'Chi tiền quyết toán',
  Buyout: 'Chi tiền mua đứt',
  NoBrand: 'Không thương hiệu',
  LocalBrand: 'Local Brand',
  Commercial: 'Thương mại',
  Luxury: 'Cao cấp',
  Return: 'Trả lại khách',
  Donate: 'Quyên góp',
  Internal: 'Nội bộ',
  Customer: 'Khách hàng',
};

const CURRENCY_FIELDS = new Set([
  'Amount',
  'TotalAmount',
  'TotalPurchasePrice',
  'ListedPrice',
  'PurchasePrice',
  'AgreedListedPrice',
  'SalePrice',
  'CompensationAmount',
  'TotalPenaltyAmount',
  'PenaltyAmount',
  'AppliedApprovalThreshold',
]);

const PERCENT_FIELDS = new Set([
  'PenaltyRate',
  'AgreedCommissionRate',
  'DefaultCommissionRate',
  'EarlyWithdrawalFeeRate',
  'ConditionPercentage',
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

export function getFieldLabel(field: string): string {
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  // Try PascalCase normalization if camelCase
  const pascal = field.length > 0 ? field[0].toUpperCase() + field.slice(1) : field;
  return FIELD_LABELS[pascal] ?? field;
}

export interface FormattedAuditValue {
  text: string;
  isEmpty: boolean;
  isRedacted: boolean;
}

export function formatAuditValue(field: string, value: unknown): FormattedAuditValue {
  if (value === null || value === undefined || value === '') {
    return { text: 'Trống', isEmpty: true, isRedacted: false };
  }

  if (value === '[REDACTED]') {
    return { text: 'Đã ẩn bảo mật', isEmpty: false, isRedacted: true };
  }

  if (typeof value === 'boolean') {
    return { text: value ? 'Có' : 'Không', isEmpty: false, isRedacted: false };
  }

  const pascalField = field.length > 0 ? field[0].toUpperCase() + field.slice(1) : field;

  if (typeof value === 'number') {
    if (CURRENCY_FIELDS.has(pascalField)) {
      return {
        text: `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value)} ₫`,
        isEmpty: false,
        isRedacted: false,
      };
    }
    if (PERCENT_FIELDS.has(pascalField)) {
      return { text: `${value}%`, isEmpty: false, isRedacted: false };
    }
    return { text: value.toLocaleString('vi-VN'), isEmpty: false, isRedacted: false };
  }

  if (typeof value === 'string') {
    if (ENUM_VALUE_LABELS[value]) {
      return { text: ENUM_VALUE_LABELS[value], isEmpty: false, isRedacted: false };
    }
    if (ISO_DATE_RE.test(value)) {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) {
        return {
          text: new Intl.DateTimeFormat('vi-VN', {
            dateStyle: 'short',
            timeStyle: 'medium',
            timeZone: 'Asia/Ho_Chi_Minh',
          }).format(parsed),
          isEmpty: false,
          isRedacted: false,
        };
      }
    }
    return { text: value, isEmpty: false, isRedacted: false };
  }

  try {
    return { text: JSON.stringify(value), isEmpty: false, isRedacted: false };
  } catch {
    return { text: String(value), isEmpty: false, isRedacted: false };
  }
}

export interface AuditDiffEntry {
  field: string;
  label: string;
  oldValue: FormattedAuditValue;
  newValue: FormattedAuditValue;
}

export function parseAuditChanges(raw: string): AuditDiffEntry[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return [];
    }
    const entries: AuditDiffEntry[] = [];
    for (const [field, change] of Object.entries(parsed as Record<string, unknown>)) {
      if (change && typeof change === 'object' && !Array.isArray(change) && ('old' in change || 'new' in change)) {
        const pair = change as { old?: unknown; new?: unknown };
        entries.push({
          field,
          label: getFieldLabel(field),
          oldValue: formatAuditValue(field, pair.old),
          newValue: formatAuditValue(field, pair.new),
        });
      } else {
        entries.push({
          field,
          label: getFieldLabel(field),
          oldValue: formatAuditValue(field, null),
          newValue: formatAuditValue(field, change),
        });
      }
    }
    return entries;
  } catch {
    return [];
  }
}

export function formatActorInitials(name: string | null, actorType: string): string {
  if (actorType === 'System') return 'HT';
  if (!name?.trim()) return '?';
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function formatShortEntityId(entityId: string): string {
  if (!entityId) return '—';
  if (entityId.length <= 18) return entityId;
  return `${entityId.slice(0, 8)}…${entityId.slice(-4)}`;
}

export function formatDateTimeParts(iso: string): { time: string; date: string; full: string } {
  const dateObj = new Date(iso);
  if (Number.isNaN(dateObj.getTime())) {
    return { time: '—', date: '—', full: iso };
  }
  const time = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(dateObj);
  const date = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(dateObj);
  const full = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(dateObj);
  return { time, date, full };
}

export function toLocalIsoDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).formatToParts(date);
  const year = parts.find(p => p.type === 'year')?.value ?? '2026';
  const month = parts.find(p => p.type === 'month')?.value ?? '01';
  const day = parts.find(p => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}
