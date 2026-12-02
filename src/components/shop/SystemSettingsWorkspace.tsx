import React, { useCallback, useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { History, RotateCcw, Save, Settings2, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { systemConfigApi, type SystemConfig } from '@/api/systemConfig';
import { buyoutsApi, type BuyoutApprovalConfig } from '@/api/buyouts';
import { parseProblemDetails } from '@/api/auth';
import { auditLogsApi, type AuditLogItem, type PagedAuditLogs } from '@/api/auditLogs';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Combobox,
  DatePicker,
  ErrorState,
  Input,
  Modal,
  PageHeaderCard,
  Pagination,
  SkeletonLoading,
  Table,
  TableDetailButton,
  Toast,
  type ComboboxOption,
  type TableColumn,
} from '@/components/shared';
import { FunctionPermissions } from './FunctionPermissions';
import { BuyoutApprovalConfigPanel, type BuyoutApprovalDraft } from './buyout/BuyoutApprovalConfigPanel';

type SettingsSubTab = 'permissions' | 'parameters' | 'audit-logs';

function dateTime(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value));
}

function formatChanges(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export const SystemSettingsWorkspace: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManagePermissions = hasPermission('permissions.manage');
  const canReadSettings = hasPermission('settings.read');
  const canUpdateSettings = hasPermission('settings.update');
  const canReadAuditLogs = hasPermission('audit_logs.read');

  const availableTabs: Array<{ id: SettingsSubTab; label: string; icon: React.ReactNode }> = [
    ...(canManagePermissions ? [{ id: 'permissions' as const, label: 'Phân quyền chức năng', icon: <ShieldCheck size={15} /> }] : []),
    ...(canReadSettings ? [{ id: 'parameters' as const, label: 'Cấu hình tham số', icon: <SlidersHorizontal size={15} /> }] : []),
    ...(canReadAuditLogs ? [{ id: 'audit-logs' as const, label: 'Nhật ký quản trị', icon: <History size={15} /> }] : []),
  ];

  const [subTab, setSubTab] = useState<SettingsSubTab>(availableTabs[0]?.id ?? 'permissions');

  if (availableTabs.length === 0) {
    return (
      <Card className="!bg-white p-6">
        <p role="alert" className="text-sm text-state-danger">
          Bạn chưa được cấp quyền truy cập khu vực cấu hình hệ thống.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {availableTabs.map(tab => (
          <Button
            key={tab.id}
            size="sm"
            variant={subTab === tab.id ? 'primary' : 'outline'}
            startIcon={tab.icon}
            onClick={() => setSubTab(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {subTab === 'permissions' && canManagePermissions && <FunctionPermissions />}
      {subTab === 'parameters' && canReadSettings && <SystemParametersPanel canUpdate={canUpdateSettings} />}
      {subTab === 'audit-logs' && canReadAuditLogs && <AuditLogsPanel />}
    </div>
  );
};

interface SystemConfigDraft {
  consignmentDurationDays: string;
  earlyWithdrawalFeeRate: string;
  payoutAutoConfirmHours: string;
  commissionTierRates: {
    noBrand: string;
    localBrand: string;
    commercial: string;
    luxury: string;
  };
  version: string;
}

const toDraft = (cfg: SystemConfig): SystemConfigDraft => ({
  consignmentDurationDays: String(cfg.consignmentDurationDays),
  earlyWithdrawalFeeRate: String(cfg.earlyWithdrawalFeeRate),
  payoutAutoConfirmHours: String(cfg.payoutAutoConfirmHours),
  commissionTierRates: {
    noBrand: String(cfg.commissionTierRates.noBrand),
    localBrand: String(cfg.commissionTierRates.localBrand),
    commercial: String(cfg.commissionTierRates.commercial),
    luxury: String(cfg.commissionTierRates.luxury),
  },
  version: cfg.version,
});

const parseDraftNumber = (raw: string): number => {
  const trimmed = raw.trim();
  if (!trimmed) return Number.NaN;
  return Number(trimmed);
};

const toConfig = (d: SystemConfigDraft): SystemConfig => ({
  consignmentDurationDays: parseDraftNumber(d.consignmentDurationDays),
  earlyWithdrawalFeeRate: parseDraftNumber(d.earlyWithdrawalFeeRate),
  payoutAutoConfirmHours: parseDraftNumber(d.payoutAutoConfirmHours),
  commissionTierRates: {
    noBrand: parseDraftNumber(d.commissionTierRates.noBrand),
    localBrand: parseDraftNumber(d.commissionTierRates.localBrand),
    commercial: parseDraftNumber(d.commissionTierRates.commercial),
    luxury: parseDraftNumber(d.commissionTierRates.luxury),
  },
  version: d.version,
});

const toApprovalDraft = (config: BuyoutApprovalConfig): BuyoutApprovalDraft => ({
  enabled: config.enabled,
  threshold: config.threshold === null ? '' : String(config.threshold).replace('.', ','),
});

function SystemParametersPanel({ canUpdate }: { canUpdate: boolean }) {
  const { user, hasPermission } = useAuth();
  const canReadBuyoutConfig = hasPermission('products.read');
  const canUpdateBuyoutConfig = hasPermission('products.approve') && Boolean(user?.roles?.some(role => role === 'Manager' || role === 'Admin'));
  const [serverConfig, setServerConfig] = useState<SystemConfig | null>(null);
  const [draft, setDraft] = useState<SystemConfigDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [approvalConfig, setApprovalConfig] = useState<BuyoutApprovalConfig | null>(null);
  const [approvalDraft, setApprovalDraft] = useState<BuyoutApprovalDraft | null>(null);
  const [approvalLoading, setApprovalLoading] = useState(canReadBuyoutConfig);
  const [approvalError, setApprovalError] = useState('');
  const [needsReload, setNeedsReload] = useState(false);

  const loadApproval = useCallback(async () => {
    if (!canReadBuyoutConfig) return;
    setApprovalLoading(true);
    setApprovalError('');
    try {
      const data = await buyoutsApi.approvalConfig();
      setApprovalConfig(data);
      setApprovalDraft(toApprovalDraft(data));
    } catch {
      setApprovalConfig(null);
      setApprovalDraft(null);
      setApprovalError('Không thể tải cấu hình tự duyệt thu mua đứt.');
    } finally {
      setApprovalLoading(false);
    }
  }, [canReadBuyoutConfig]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await systemConfigApi.get();
      setServerConfig(data);
      setDraft(toDraft(data));
    } catch {
      setError('Không thể tải cấu hình tham số hệ thống. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void loadApproval();
  }, [load, loadApproval]);

  const validateDraft = (cfg: SystemConfig): string | null => {
    if (!Number.isInteger(cfg.consignmentDurationDays) || cfg.consignmentDurationDays < 1 || cfg.consignmentDurationDays > 365) {
      return 'Thời hạn ký gửi mặc định phải là số nguyên từ 1 đến 365 ngày.';
    }
    if (!Number.isInteger(cfg.payoutAutoConfirmHours) || cfg.payoutAutoConfirmHours < 1 || cfg.payoutAutoConfirmHours > 720) {
      return 'Thời gian Auto-confirm tất toán phải là số nguyên từ 1 đến 720 giờ.';
    }
    if (Number.isNaN(cfg.earlyWithdrawalFeeRate) || cfg.earlyWithdrawalFeeRate < 0 || cfg.earlyWithdrawalFeeRate > 100) {
      return 'Phí rút sớm mặc định phải nằm trong khoảng 0–100%.';
    }
    const tierValues = Object.values(cfg.commissionTierRates);
    if (tierValues.some(v => Number.isNaN(v) || v < 0 || v > 100)) {
      return 'Tỷ lệ hoa hồng theo hạng phải nằm trong khoảng 0–100%.';
    }
    return null;
  };

  const systemDirty = canUpdate &&
    serverConfig !== null &&
    draft !== null &&
    JSON.stringify(toDraft(serverConfig)) !== JSON.stringify(draft);
  const approvalDirty = canReadBuyoutConfig && canUpdateBuyoutConfig && approvalConfig !== null && approvalDraft !== null &&
    JSON.stringify(toApprovalDraft(approvalConfig)) !== JSON.stringify(approvalDraft);
  const dirty = systemDirty || approvalDirty;

  const handleSave = async () => {
    if (!dirty || saving || loading || approvalLoading || needsReload) return;
    const parsed = draft ? toConfig(draft) : null;
    const numericThreshold = approvalDraft?.threshold ? Number(approvalDraft.threshold.replace(',', '.')) : null;
    const validationError = systemDirty && parsed ? validateDraft(parsed) : null;
    if (validationError) {
      setError(validationError);
      setConfirmOpen(false);
      return;
    }
    if (approvalDirty && ((approvalDraft?.enabled && numericThreshold === null) ||
      (numericThreshold !== null && (!Number.isFinite(numericThreshold) || numericThreshold <= 0 || !Number.isSafeInteger(Math.round(numericThreshold * 100)))))) {
      setError('Ngưỡng tự duyệt phải lớn hơn 0 và có tối đa hai chữ số thập phân.');
      setConfirmOpen(false);
      return;
    }

    setSaving(true);
    setError('');
    setToastMsg('');
    let savedAny = false;
    try {
      if (systemDirty && parsed) {
        const saved = await systemConfigApi.update(parsed);
        setServerConfig(saved);
        setDraft(toDraft(saved));
        savedAny = true;
      }
      if (approvalDirty && approvalDraft && approvalConfig) {
        const saved = await buyoutsApi.updateApprovalConfig({ enabled: approvalDraft.enabled, threshold: numericThreshold, expectedVersion: approvalConfig.version, reason: null });
        setApprovalConfig(saved);
        setApprovalDraft(toApprovalDraft(saved));
      }
      setConfirmOpen(false);
      setToastMsg('Đã lưu cấu hình hệ thống và ghi nhận vào nhật ký quản trị.');
    } catch (err) {
      setConfirmOpen(false);
      const problem = parseProblemDetails(err);
      const prefix = savedAny ? 'Đã lưu một phần cấu hình. ' : '';
      if (problem.status === 409 || problem.status === 0) {
        setNeedsReload(true);
        setError(prefix + (problem.status === 409 ? 'Cấu hình vừa được thay đổi ở nơi khác. Vui lòng bấm Tải lại để lấy phiên bản mới nhất.' : 'Chưa xác định được kết quả lưu. Vui lòng bấm Tải lại để kiểm tra trước khi lưu tiếp.'));
      } else if (isAxiosError(err)) {
        const msg = (err.response?.data as { title?: string } | undefined)?.title || err.message;
        setError(`${prefix}Không thể lưu cấu hình: ${msg}`);
      } else {
        setError(prefix + 'Không thể lưu cấu hình hệ thống.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeaderCard
        icon={<Settings2 size={24} aria-hidden="true" />}
        title="Cấu hình tham số hệ thống"
        description="Thiết lập thời hạn ký gửi, hoa hồng, phí rút sớm, thời gian xác nhận tất toán và tự duyệt thu mua đứt."
        actions={
          <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" startIcon={<RotateCcw size={15} />} onClick={() => { setNeedsReload(false); setToastMsg(''); void load(); void loadApproval(); }} disabled={loading || approvalLoading || saving}>
            Tải lại
          </Button>
          {(canUpdate || (canReadBuyoutConfig && canUpdateBuyoutConfig)) && <>
            <Button variant="outline" size="sm" disabled={!dirty || saving || loading || approvalLoading} onClick={() => {
              if (serverConfig) setDraft(toDraft(serverConfig));
              if (approvalConfig) setApprovalDraft(toApprovalDraft(approvalConfig));
            }}>Hủy thay đổi</Button>
            <Button size="sm" disabled={!dirty || saving || loading || approvalLoading || needsReload} loading={saving} startIcon={<Save size={15} />} onClick={() => setConfirmOpen(true)}>Lưu cấu hình</Button>
          </>}
          </div>
        }
      />

      {toastMsg && <Toast variant="success" message={toastMsg} onClose={() => setToastMsg('')} />}
      {error && <AlertBanner variant="error" message={error} />}

      {loading && !draft ? (
        <SkeletonLoading variant="cards" count={2} label="Đang tải cấu hình hệ thống..." />
      ) : draft ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="!bg-white !p-5" title="Thời hạn & Thanh toán">
            <div className="space-y-4">
              <Input
                type="number"
                label="Thời hạn ký gửi mặc định (ngày)"
                helperText="Áp dụng gợi ý khi lập hợp đồng ký gửi mới (1 – 365 ngày)."
                min={1}
                max={365}
                disabled={!canUpdate || saving}
                value={draft.consignmentDurationDays}
                onChange={e => setDraft({ ...draft, consignmentDurationDays: e.target.value })}
              />
              <Input
                type="number"
                step="0.5"
                label="Phí rút hàng sớm mặc định (%)"
                helperText="Tỷ lệ phần trăm tính trên giá niêm yết khi rút sớm (0 – 100%)."
                min={0}
                max={100}
                disabled={!canUpdate || saving}
                value={draft.earlyWithdrawalFeeRate}
                onChange={e => setDraft({ ...draft, earlyWithdrawalFeeRate: e.target.value })}
              />
              <Input
                type="number"
                label="Thời gian Auto-confirm tất toán (giờ)"
                helperText="Số giờ sau khi chuyển khoản để Hangfire tự hoàn tất nếu không có khiếu nại mở (1 – 720 giờ)."
                min={1}
                max={720}
                disabled={!canUpdate || saving}
                value={draft.payoutAutoConfirmHours}
                onChange={e => setDraft({ ...draft, payoutAutoConfirmHours: e.target.value })}
              />
            </div>
          </Card>

          <Card className="!bg-white !p-5" title="Hoa hồng mặc định theo hạng thương hiệu (%)">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                type="number"
                step="0.5"
                label="Không thương hiệu (NoBrand)"
                min={0}
                max={100}
                disabled={!canUpdate || saving}
                value={draft.commissionTierRates.noBrand}
                onChange={e =>
                  setDraft({
                    ...draft,
                    commissionTierRates: { ...draft.commissionTierRates, noBrand: e.target.value },
                  })
                }
              />
              <Input
                type="number"
                step="0.5"
                label="Local Brand"
                min={0}
                max={100}
                disabled={!canUpdate || saving}
                value={draft.commissionTierRates.localBrand}
                onChange={e =>
                  setDraft({
                    ...draft,
                    commissionTierRates: { ...draft.commissionTierRates, localBrand: e.target.value },
                  })
                }
              />
              <Input
                type="number"
                step="0.5"
                label="Thương mại (Commercial)"
                min={0}
                max={100}
                disabled={!canUpdate || saving}
                value={draft.commissionTierRates.commercial}
                onChange={e =>
                  setDraft({
                    ...draft,
                    commissionTierRates: { ...draft.commissionTierRates, commercial: e.target.value },
                  })
                }
              />
              <Input
                type="number"
                step="0.5"
                label="Cao cấp (Luxury)"
                min={0}
                max={100}
                disabled={!canUpdate || saving}
                value={draft.commissionTierRates.luxury}
                onChange={e =>
                  setDraft({
                    ...draft,
                    commissionTierRates: { ...draft.commissionTierRates, luxury: e.target.value },
                  })
                }
              />
            </div>

          </Card>
        </div>
      ) : null}

      {canReadBuyoutConfig && <BuyoutApprovalConfigPanel canUpdate={canUpdateBuyoutConfig && !needsReload} draft={approvalDraft} onChange={setApprovalDraft} loading={approvalLoading} saving={saving} error={approvalError} onRetry={() => void loadApproval()} />}

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Xác nhận cập nhật cấu hình hệ thống"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={saving}>
              Hủy
            </Button>
            <Button onClick={() => void handleSave()} loading={saving} disabled={needsReload || loading || approvalLoading}>
              Xác nhận lưu
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink">
          Lưu tất cả thay đổi về tham số hệ thống và tự duyệt thu mua đứt. Cấu hình mới áp dụng cho các giao dịch mới và được ghi lại trong Nhật ký quản trị. Bạn chắc chắn muốn lưu?
        </p>
      </Modal>
    </div>
  );
}

const ENTITY_TYPE_OPTIONS: ComboboxOption[] = [
  { value: '', label: 'Tất cả đối tượng' },
  { value: 'SystemParameter', label: 'Cấu hình hệ thống' },
  { value: 'RolePermission', label: 'Phân quyền vai trò' },
  { value: 'Account', label: 'Tài khoản' },
  { value: 'Payout', label: 'Lệnh chi quyết toán' },
  { value: 'Buyout', label: 'Phiếu mua đứt' },
  { value: 'ConsignmentContract', label: 'Hợp đồng ký gửi' },
  { value: 'IncidentReport', label: 'Biên bản sự cố' },
];

const ACTION_OPTIONS: ComboboxOption[] = [
  { value: '', label: 'Tất cả hành động' },
  { value: 'Create', label: 'Tạo mới' },
  { value: 'Update', label: 'Cập nhật' },
  { value: 'Delete', label: 'Xóa' },
  { value: 'PermissionGranted', label: 'Cấp quyền' },
  { value: 'PermissionRevoked', label: 'Thu hồi quyền' },
  { value: 'RoleAssigned', label: 'Gán vai trò' },
  { value: 'RoleRevoked', label: 'Thu hồi vai trò' },
];

const ACTOR_TYPE_OPTIONS: ComboboxOption[] = [
  { value: '', label: 'Tất cả tác nhân' },
  { value: 'User', label: 'Người dùng' },
  { value: 'System', label: 'Hệ thống' },
];

function AuditLogsPanel() {
  const [data, setData] = useState<PagedAuditLogs | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [actorType, setActorType] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditLogItem | null>(null);
  const pageSize = 15;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await auditLogsApi.search({
        from: from || undefined,
        to: to || undefined,
        entityType: entityType || undefined,
        action: action || undefined,
        actorType: actorType || undefined,
        search: search.trim() || undefined,
        page,
        pageSize,
      });
      setData(res);
    } catch {
      setError('Không thể tải nhật ký quản trị. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [action, actorType, entityType, from, page, search, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns: TableColumn<AuditLogItem>[] = [
    {
      key: 'occurredAt',
      header: 'Thời gian',
      render: r => <span className="text-xs text-muted tabular-nums">{dateTime(r.occurredAt)}</span>,
    },
    {
      key: 'actor',
      header: 'Người / Tác nhân',
      render: r => (
        <div className="text-xs">
          <p className="font-semibold text-ink">{r.actorName || (r.actorType === 'System' ? 'Hệ thống' : 'Ẩn danh')}</p>
          <p className="text-muted">{r.actorType}</p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Hành động',
      render: r => (
        <Badge variant={r.action === 'Delete' ? 'danger' : r.action === 'Create' ? 'success' : 'info'}>
          {r.action}
        </Badge>
      ),
    },
    {
      key: 'entity',
      header: 'Đối tượng',
      render: r => (
        <div className="text-xs">
          <p className="font-semibold text-ink">{r.entityType}</p>
          <p className="max-w-[180px] truncate font-mono text-[11px] text-muted">{r.entityId}</p>
        </div>
      ),
    },
    {
      key: 'source',
      header: 'Nguồn',
      render: r => <span className="text-xs text-muted">{r.source}</span>,
    },
    {
      key: 'actions',
      header: '',
      render: r => <TableDetailButton onClick={() => setSelected(r)} />,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeaderCard
        icon={<History size={24} aria-hidden="true" />}
        title="Nhật ký quản trị hệ thống"
        description="Theo dõi các thay đổi quan trọng về cấu hình, phân quyền, tài khoản và giao dịch tài chính."
        actions={
          <Button variant="outline" size="sm" startIcon={<RotateCcw size={15} />} onClick={() => void load()} disabled={loading}>
            Làm mới
          </Button>
        }
      />

      <Card className="!bg-white !p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Input
            label="Tìm kiếm"
            placeholder="ID, nguồn, lý do, người sửa..."
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Combobox
            label="Đối tượng"
            value={entityType}
            options={ENTITY_TYPE_OPTIONS}
            onChange={value => {
              setEntityType(value);
              setPage(1);
            }}
          />
          <Combobox
            label="Hành động"
            value={action}
            options={ACTION_OPTIONS}
            onChange={value => {
              setAction(value);
              setPage(1);
            }}
          />
          <Combobox
            label="Tác nhân"
            value={actorType}
            options={ACTOR_TYPE_OPTIONS}
            onChange={value => {
              setActorType(value);
              setPage(1);
            }}
          />
          <DatePicker
            label="Từ ngày"
            value={from}
            max={to || undefined}
            onChange={value => {
              setFrom(value);
              setPage(1);
            }}
          />
          <DatePicker
            label="Đến ngày"
            value={to}
            min={from || undefined}
            onChange={value => {
              setTo(value);
              setPage(1);
            }}
          />
        </div>
      </Card>

      {error && <ErrorState description={error} onRetry={() => void load()} />}

      <Card className="!bg-white !p-4">
        <Table
          columns={columns}
          data={data?.items ?? []}
          rowKey="id"
          loading={loading}
          emptyTitle="Chưa có bản ghi nhật ký phù hợp"
        />
        {data && (
          <Pagination
            className="mt-4"
            page={page}
            totalPages={Math.ceil(data.totalCount / data.pageSize)}
            onPageChange={setPage}
          />
        )}
      </Card>

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? `Chi tiết nhật ký · ${selected.entityType}` : ''}
      >
        {selected && (
          <div className="space-y-3 text-sm text-ink">
            <div className="grid gap-1 text-xs text-muted">
              <p>Thời gian: <strong className="text-ink">{dateTime(selected.occurredAt)}</strong></p>
              <p>Tác nhân: <strong className="text-ink">{selected.actorName || selected.actorType}</strong> ({selected.source})</p>
              <p>Đối tượng: <strong className="font-mono text-ink">{selected.entityId}</strong></p>
              {selected.reason && <p>Lý do: <strong className="text-ink">{selected.reason}</strong></p>}
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-muted">Chi tiết thay đổi</p>
              <pre className="max-h-72 overflow-auto rounded-xl border border-border bg-surface-subtle p-3 text-xs text-ink">
                {formatChanges(selected.changes)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
