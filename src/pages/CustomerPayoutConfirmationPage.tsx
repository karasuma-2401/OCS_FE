import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Banknote,
  Search,
  RefreshCw,
  Clock,
  ShieldAlert,
  CheckCircle2,
  Receipt,
  Building2,
  ArrowRight,
  Eye,
  X,
  HelpCircle,
} from 'lucide-react';
import { customerPayoutsApi } from '@/api/customerPayouts';
import type { CustomerPayoutDto } from '@/types/customerPayout';
import { payoutMoney, payoutDateTime, payoutDate, parsePayoutError } from '@/utils/customerPayouts';
import {
  Button,
  Card,
  Input,
  PageHeaderCard,
  SkeletonLoading,
  EmptyState,
  ErrorState,
  AlertBanner,
} from '@/components/shared';
import {
  PayoutStatusBadge,
  PayoutCountdownTimer,
  PayoutDetailModal,
  ConfirmReceivedModal,
  DisputePayoutModal,
} from '@/components/customer/payouts';

type TabKey = 'all' | 'pending' | 'disputed' | 'completed';

export function CustomerPayoutConfirmationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as TabKey) || 'all';
  const targetPayoutId = searchParams.get('id') || searchParams.get('payoutId');

  const [payouts, setPayouts] = useState<CustomerPayoutDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');

  // Active Modals
  const [detailPayout, setDetailPayout] = useState<CustomerPayoutDto | null>(null);
  const [confirmPayout, setConfirmPayout] = useState<CustomerPayoutDto | null>(null);
  const [disputePayout, setDisputePayout] = useState<CustomerPayoutDto | null>(null);

  // Fetch real customer payouts from backend
  const loadPayouts = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const data = await customerPayoutsApi.list();
      setPayouts(data);

      // If URL has targetPayoutId, auto-open that payout's detail
      if (targetPayoutId) {
        const found = data.find((p) => p.id === targetPayoutId);
        if (found) {
          setDetailPayout(found);
        }
      }
    } catch (err) {
      setError(parsePayoutError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPayouts();
  }, []);

  // Sync opened detail payout when payouts list updates
  useEffect(() => {
    if (detailPayout) {
      const updated = payouts.find((p) => p.id === detailPayout.id);
      if (updated) setDetailPayout(updated);
    }
  }, [payouts]);

  // Tab switching
  const handleTabChange = (tab: TabKey) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'all') next.delete('tab');
        else next.set('tab', tab);
        return next;
      },
      { replace: true }
    );
  };

  // Close detail and remove id from query params
  const handleCloseDetail = () => {
    setDetailPayout(null);
    if (targetPayoutId) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('id');
          next.delete('payoutId');
          return next;
        },
        { replace: true }
      );
    }
  };

  // Handlers for successful actions
  const handleConfirmSuccess = (updated: CustomerPayoutDto) => {
    setPayouts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setSuccessToast(`Đã xác nhận nhận tiền thành công cho lệnh ${updated.payoutNumber}.`);
    setTimeout(() => setSuccessToast(null), 6000);
  };

  const handleDisputeSuccess = (updated: CustomerPayoutDto) => {
    setPayouts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setSuccessToast(`Đã gửi khiếu nại cho lệnh ${updated.payoutNumber}. Cửa hàng sẽ sớm phản hồi.`);
    setTimeout(() => setSuccessToast(null), 6000);
  };

  // Counts & stats
  const pendingConfirmationList = useMemo(
    () => payouts.filter((p) => p.status === 'Transferred' && p.disputeStatus !== 'Open'),
    [payouts]
  );
  const disputedList = useMemo(
    () => payouts.filter((p) => p.disputeStatus === 'Open'),
    [payouts]
  );
  const completedList = useMemo(
    () => payouts.filter((p) => p.status === 'Completed'),
    [payouts]
  );

  const pendingTotalAmount = useMemo(
    () => pendingConfirmationList.reduce((sum, p) => sum + (p.totalAmount || 0), 0),
    [pendingConfirmationList]
  );
  const completedTotalAmount = useMemo(
    () => completedList.reduce((sum, p) => sum + (p.totalAmount || 0), 0),
    [completedList]
  );

  // Filtered by Tab & Search
  const filteredPayouts = useMemo(() => {
    let result = payouts;

    if (activeTab === 'pending') {
      result = pendingConfirmationList;
    } else if (activeTab === 'disputed') {
      result = disputedList;
    } else if (activeTab === 'completed') {
      result = completedList;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (p) =>
          p.payoutNumber?.toLowerCase().includes(q) ||
          p.contractNumber?.toLowerCase().includes(q) ||
          p.bankTransactionReference?.toLowerCase().includes(q) ||
          p.bankAccountNumber?.includes(q)
      );
    }

    return result;
  }, [payouts, activeTab, pendingConfirmationList, disputedList, completedList, searchQuery]);

  return (
    <div className="landing-container mx-auto w-[min(calc(100%_-_5rem),1320px)] space-y-5 py-8 max-[850px]:w-[min(calc(100%_-_2.5rem),1320px)] sm:py-12 [&_h2]:!mt-0 [&_h2]:!text-lg [&_h2]:!tracking-normal">
      <h1 className="sr-only">Xác nhận giải ngân</h1>

      {/* Page Header */}
      <div className="mb-6 [&_h2]:!mt-0 [&_h2]:!text-lg [&_h2]:!leading-normal [&_h2]:!tracking-normal">
        <PageHeaderCard
          icon={<Banknote size={24} aria-hidden="true" />}
          title="Xác nhận giải ngân ký gửi"
          description="Đối soát số tiền, bảng kê chi tiết và chứng từ chuyển khoản thực tế từ cửa hàng. Xác nhận 'Đã nhận tiền' hoặc gửi khiếu nại trong vòng 48 giờ."
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                startIcon={<RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />}
                onClick={() => loadPayouts(true)}
                disabled={loading || refreshing}
              >
                Làm mới
              </Button>
              <Link
                to="/my-consignments"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-paper px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-brand-pink-surface hover:border-brand-highlight/40 transition"
              >
                <span>Xem hàng ký gửi</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          }
        />
      </div>

      {/* Success notification banner */}
      {successToast && (
        <AlertBanner
          variant="success"
          message={successToast}
          action={{
            label: 'Đóng',
            onClick: () => setSuccessToast(null),
          }}
        />
      )}

      {/* Summary KPI Strip */}
      <section
        aria-label="Thống kê giải ngân"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        {/* Pending Confirmation KPI */}
        <button
          type="button"
          onClick={() => handleTabChange('pending')}
          className="text-left group cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-highlight"
        >
          <Card
            className={`h-full !bg-white !p-4 transition ${
              activeTab === 'pending'
                ? 'border-brand-highlight ring-1 ring-brand-highlight/30 bg-brand-pink-surface/30'
                : 'hover:border-brand-highlight'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-text-secondary">Chờ bạn xác nhận</p>
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-pink-light text-brand-highlight">
                <Clock size={15} />
              </span>
            </div>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-brand-highlight">
              {payoutMoney(pendingTotalAmount)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-ink tabular-nums">
              {pendingConfirmationList.length} lệnh chờ đối soát
            </p>
            <p className="mt-0.5 text-[11px] text-muted flex items-center gap-1">
              <Clock size={12} className="text-brand-pink-focus" />
              <span>Cần xác nhận trong vòng 48h</span>
            </p>
          </Card>
        </button>

        {/* Disputed KPI */}
        <button
          type="button"
          onClick={() => handleTabChange('disputed')}
          className="text-left group cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-highlight"
        >
          <Card
            className={`h-full !bg-white !p-4 transition ${
              activeTab === 'disputed'
                ? 'border-brand-highlight ring-1 ring-brand-highlight/30 bg-brand-pink-surface/30'
                : 'hover:border-brand-highlight'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-text-secondary">Đang khiếu nại</p>
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-state-warning-soft text-state-warning">
                <ShieldAlert size={15} />
              </span>
            </div>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-state-warning-strong">
              {disputedList.length} khiếu nại
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-ink tabular-nums">
              {disputedList.length} lệnh đang chờ đối soát
            </p>
            <p className="mt-0.5 text-[11px] text-muted flex items-center gap-1">
              <ShieldAlert size={12} className="text-state-warning-icon" />
              <span>Đang chờ cửa hàng đối soát và phản hồi</span>
            </p>
          </Card>
        </button>

        {/* Completed KPI */}
        <button
          type="button"
          onClick={() => handleTabChange('completed')}
          className="text-left group cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-highlight"
        >
          <Card
            className={`h-full !bg-white !p-4 transition ${
              activeTab === 'completed'
                ? 'border-brand-highlight ring-1 ring-brand-highlight/30 bg-brand-pink-surface/30'
                : 'hover:border-brand-highlight'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-text-secondary">Đã nhận thành công</p>
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-state-success-soft text-state-success">
                <CheckCircle2 size={15} />
              </span>
            </div>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-state-success-strong">
              {payoutMoney(completedTotalAmount)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-ink tabular-nums">
              {completedList.length} lệnh đã quyết toán
            </p>
            <p className="mt-0.5 text-[11px] text-muted flex items-center gap-1">
              <CheckCircle2 size={12} className="text-state-success" />
              <span>Quyết toán đã hoàn tất</span>
            </p>
          </Card>
        </button>
      </section>

      {/* 48-Hour Confirmation Policy Note */}
      <AlertBanner
        variant="info"
        icon={<HelpCircle size={18} />}
        title="Quy chế đối soát & xác nhận giải ngân"
        message="Khi cửa hàng chuyển khoản giải ngân thành công, bạn sẽ nhận được thông báo kèm chứng từ thực tế. Bạn có 48 giờ để kiểm tra tài khoản, đối chiếu bảng kê và bấm “Đã nhận tiền” hoặc bấm “Khiếu nại” nếu có sai lệch. Sau 48 giờ, nếu không có khiếu nại, hệ thống sẽ tự động ghi nhận quyết toán hoàn tất theo quy chế ký gửi."
      />

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:p-4">
        {/* Tabs */}
        <nav className="flex flex-wrap items-center gap-1.5" aria-label="Bộ lọc trạng thái giải ngân">
          {[
            { key: 'all' as TabKey, label: 'Tất cả', count: payouts.length },
            { key: 'pending' as TabKey, label: 'Cần xác nhận', count: pendingConfirmationList.length },
            { key: 'disputed' as TabKey, label: 'Đang khiếu nại', count: disputedList.length },
            { key: 'completed' as TabKey, label: 'Đã hoàn tất', count: completedList.length },
          ].map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleTabChange(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === tab.key
                  ? 'bg-brand-highlight text-white shadow-2xs font-bold'
                  : 'bg-surface-dashboard/70 text-muted hover:bg-brand-pink-surface hover:text-ink'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  activeTab === tab.key ? 'bg-white/20 text-white' : 'bg-border/60 text-muted'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </nav>

        {/* Search */}
        <div className="w-full sm:w-72">
          <Input
            placeholder="Tìm mã giải ngân, hợp đồng, mã GD..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            startAdornment={<Search size={15} className="text-muted" />}
            endAdornment={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-muted hover:text-ink"
                  aria-label="Xóa tìm kiếm"
                >
                  <X size={14} />
                </button>
              ) : undefined
            }
          />
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <SkeletonLoading variant="list" count={3} label="Đang tải danh sách giải ngân..." />
      ) : error ? (
        <ErrorState
          title="Không thể tải danh sách giải ngân"
          description={error}
          onRetry={() => loadPayouts()}
        />
      ) : filteredPayouts.length === 0 ? (
        <EmptyState
          title="Không tìm thấy lệnh giải ngân nào"
          description={
            searchQuery
              ? `Không có kết quả phù hợp với từ khóa "${searchQuery}". Hãy thử tìm bằng mã khác.`
              : activeTab === 'pending'
              ? 'Hiện không có khoản tiền nào đang chờ bạn xác nhận.'
              : activeTab === 'disputed'
              ? 'Bạn không có khiếu nại nào đang mở.'
              : 'Chưa có khoản giải ngân nào trong lịch sử.'
          }
          action={
            searchQuery ? (
              <Button variant="outline" size="sm" onClick={() => setSearchQuery('')}>
                Xóa từ khóa tìm kiếm
              </Button>
            ) : (
              <Link
                to="/my-consignments"
                className="inline-flex items-center gap-1.5 rounded-xl bg-button-pastel px-4 py-2 text-xs font-bold text-brand-ink hover:bg-button-pastel-hover transition"
              >
                <span>Xem hàng ký gửi của bạn</span>
              </Link>
            )
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPayouts.map((payout) => {
            const isPendingConfirm = payout.status === 'Transferred' && payout.disputeStatus !== 'Open';
            const isDisputed = payout.disputeStatus === 'Open';

            return (
              <Card
                key={payout.id}
                className={`flex flex-col justify-between !bg-white !p-5 transition hover:shadow-md ${
                  isPendingConfirm
                    ? 'border-brand-lavender ring-1 ring-brand-lavender/50'
                    : isDisputed
                    ? 'border-state-warning-border'
                    : 'border-border'
                }`}
              >
                <div className="space-y-3.5">
                  {/* Card Header: Payout Number & Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        type="button"
                        onClick={() => setDetailPayout(payout)}
                        className="font-bold text-brand-ink hover:text-brand-highlight transition text-left cursor-pointer"
                      >
                        {payout.payoutNumber}
                      </button>
                      <p className="text-xs text-muted">
                        HĐ: <span className="font-semibold text-ink">{payout.contractNumber}</span>
                      </p>
                    </div>
                    <PayoutStatusBadge
                      status={payout.status}
                      disputeStatus={payout.disputeStatus}
                    />
                  </div>

                  {/* 48h Countdown Badge */}
                  <div className="rounded-xl bg-surface-dashboard/70 p-2.5">
                    <PayoutCountdownTimer
                      transferredAt={payout.transferredAt}
                      status={payout.status}
                      disputeStatus={payout.disputeStatus}
                      compact
                    />
                  </div>

                  {/* Amount display */}
                  <div className="rounded-xl border border-border/70 bg-brand-pink-surface/60 p-3">
                    <span className="text-xs font-semibold text-text-secondary">
                      Số tiền thực nhận
                    </span>
                    <p className="text-xl font-bold tabular-nums text-brand-highlight">
                      {payoutMoney(payout.totalAmount)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {payout.transferredAt
                        ? `Đã chuyển lúc ${payoutDateTime(payout.transferredAt)}`
                        : `Tạo lúc ${payoutDate(payout.createdAt)}`}
                    </p>
                  </div>

                  {/* Bank info snippet */}
                  <div className="space-y-1 text-xs text-muted">
                    <div className="flex items-center gap-1.5 text-ink">
                      <Building2 size={13} className="text-brand-highlight shrink-0" />
                      <span className="truncate">
                        {payout.bankCode} ·{' '}
                        <strong className="font-mono">{payout.bankAccountNumber}</strong>
                      </span>
                    </div>
                    {payout.bankTransactionReference && (
                      <p className="text-[11px] text-muted truncate">
                        Mã GD: <span className="font-mono">{payout.bankTransactionReference}</span>
                      </p>
                    )}
                  </div>

                  {/* Line count snippet */}
                  <div className="flex items-center justify-between text-xs text-muted border-t border-border pt-2.5">
                    <span className="flex items-center gap-1">
                      <Receipt size={13} className="text-muted" />
                      <span>Bảng kê:</span>
                    </span>
                    <strong className="text-ink tabular-nums">{payout.lines?.length || 0} mục quyết toán</strong>
                  </div>

                  {/* Dispute Banner in Card */}
                  {isDisputed && (
                    <div className="rounded-xl border border-state-warning-border bg-state-warning-soft p-2.5 text-[11px] text-state-warning-strong space-y-1">
                      <div className="flex items-center gap-1 font-bold">
                        <ShieldAlert size={13} className="text-state-warning-icon" />
                        <span>Đang khiếu nại:</span>
                      </div>
                      <p className="line-clamp-2 italic text-ink/90">
                        "{payout.disputeReason}"
                      </p>
                    </div>
                  )}

                  {/* Completed resolution banner */}
                  {payout.status === 'Completed' && payout.customerConfirmedAt && (
                    <p className="text-[11px] text-state-success-strong flex items-center gap-1 font-medium">
                      <CheckCircle2 size={13} className="text-state-success shrink-0" />
                      <span>Bạn đã xác nhận nhận tiền</span>
                    </p>
                  )}
                  {payout.status === 'Completed' && !payout.customerConfirmedAt && (
                    <p className="text-[11px] text-muted flex items-center gap-1">
                      <Clock size={13} className="shrink-0" />
                      <span>Tự động hoàn tất sau 48h</span>
                    </p>
                  )}
                </div>

                {/* Card Actions Footer */}
                <div className="mt-4 border-t border-border pt-3.5 flex flex-wrap items-center justify-between gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    startIcon={<Eye size={14} />}
                    onClick={() => setDetailPayout(payout)}
                    className="text-xs"
                  >
                    Xem chi tiết
                  </Button>

                  <div className="flex items-center gap-1.5 ml-auto">
                    {payout.status === 'Transferred' && payout.disputeStatus !== 'Open' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDisputePayout(payout)}
                        className="text-xs border-state-warning-border text-state-warning-strong hover:bg-state-warning-soft"
                      >
                        Khiếu nại
                      </Button>
                    )}

                    {payout.status === 'Transferred' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setConfirmPayout(payout)}
                        startIcon={<CheckCircle2 size={14} />}
                        className="text-xs"
                      >
                        Đã nhận tiền
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      <PayoutDetailModal
        open={Boolean(detailPayout)}
        payout={detailPayout}
        onClose={handleCloseDetail}
        onOpenConfirm={(p) => setConfirmPayout(p)}
        onOpenDispute={(p) => setDisputePayout(p)}
      />

      {/* Confirm Received Modal */}
      <ConfirmReceivedModal
        open={Boolean(confirmPayout)}
        payout={confirmPayout}
        onClose={() => setConfirmPayout(null)}
        onSuccess={handleConfirmSuccess}
      />

      {/* Dispute Modal */}
      <DisputePayoutModal
        open={Boolean(disputePayout)}
        payout={disputePayout}
        onClose={() => setDisputePayout(null)}
        onSuccess={handleDisputeSuccess}
      />
    </div>
  );
}
