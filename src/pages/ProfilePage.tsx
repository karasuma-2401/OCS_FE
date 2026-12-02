import { useEffect, useRef, useState } from 'react';
import { Bell, CalendarDays, ArrowUpRight, ClipboardList, CreditCard } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useNotificationCenter } from '@/context/NotificationContext';
import { firstAllowedScreen } from '@/auth/permissions';
import { AlertBanner, Badge, Button, Card } from '@/components/shared';
import { ProfileInformation, ProfileSessions, ProfileActivity } from '@/components/customer/profile/ProfileFeatures';
import { ProfileSkeleton } from '@/components/customer/profile/ProfileSkeleton';
import { useProfileData } from '@/components/customer/profile/useProfileData';
import { NotificationPushPopover } from '@/components/notifications/NotificationPushPopover';
import { ChangePasswordModal, DeleteAccountModal } from '@/components/customer/profile/AccountSecurityModals';

export function ProfilePage() {
  const { user, isStaffOrAdmin, logout } = useAuth();
  const center = useNotificationCenter();
  const navigate = useNavigate();
  const toggleGuard = useRef(false);
  const [modal, setModal] = useState<'password' | 'delete' | null>(null);
  const [toggling, setToggling] = useState(false);
  const [pushError, setPushError] = useState('');
  const fcm = center?.fcm;
  const customer = Boolean(user?.roles.includes('Customer')) && !isStaffOrAdmin;
  const { data, error: loadError, retry } = useProfileData(user?.id, customer);
  const [readyData, setReadyData] = useState<typeof data>(null);
  useEffect(() => {
    if (data && !center?.loading && !fcm?.loading) setReadyData(data);
  }, [data, center?.loading, fcm?.loading]);
  // Only the initial load gates the page; later notification updates must not unmount forms.
  const ready = data !== null && readyData === data;
  const role = user?.roles.includes('Admin') ? 'Quản trị viên' : user?.roles.includes('Manager') ? 'Quản lý' : user?.roles.includes('Staff') ? 'Nhân viên' : 'Khách hàng';
  const shortcuts = customer ? [
    { to: '/my-consignments', title: 'Hàng ký gửi', icon: ClipboardList },
    { to: '/appointments', title: 'Lịch hẹn', icon: CalendarDays },
    { to: '/my-payouts', title: 'Thanh toán', icon: CreditCard },
  ] : [
    { to: firstAllowedScreen(user?.permissions ?? []) ?? '/', title: 'Không gian làm việc', icon: ClipboardList },
  ];

  async function togglePush(enable: boolean) {
    if (!fcm || toggleGuard.current) return;
    toggleGuard.current = true;
    setToggling(true);
    setPushError('');
    try {
      if (!enable) await fcm.unregister();
      else if (!await fcm.requestPermissionAndRegister()) setPushError('Chưa bật được thông báo. Kiểm tra quyền thông báo của trình duyệt rồi thử lại.');
    } catch {
      setPushError('Không thể cập nhật thông báo. Vui lòng thử lại.');
    } finally {
      toggleGuard.current = false;
      setToggling(false);
    }
  }

  async function finishSecurityAction(deleted: boolean) {
    await logout();
    navigate('/login', { replace: true, state: { sessionNotice: deleted ? 'Tài khoản đã ngừng hoạt động.' : 'Đã đổi mật khẩu thành công. Vui lòng đăng nhập lại.' } });
  }

  return (
    <div className="landing-container mx-auto min-h-[60vh] w-[min(calc(100%_-_5rem),1120px)] space-y-5 py-8 font-sans max-[850px]:w-[min(calc(100%_-_2.5rem),1120px)] sm:py-12 [&_h2]:!mt-0 [&_h2]:!text-lg [&_h2]:!leading-normal [&_h2]:!tracking-normal">
      <h1 className="sr-only">Hồ sơ cá nhân</h1>
      {loadError ? <Card className="!bg-white"><AlertBanner variant="error" message={loadError} /><Button className="mt-4" variant="outline" onClick={retry}>Tải lại hồ sơ</Button></Card> : !ready ? <ProfileSkeleton customer={customer} /> : <>
      <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="space-y-5">
          <Card className="relative overflow-hidden !bg-white !p-0">
            <div aria-hidden="true" className="h-24 bg-gradient-to-br from-brand-pink via-brand-pink-surface to-brand-lavender/40" />
            <div className="px-6 pb-6">
            <div aria-hidden="true" className="relative -mt-10 mb-4 flex size-20 items-center justify-center rounded-2xl border-4 border-white bg-brand-pink-surface text-2xl font-bold text-brand-highlight shadow-sm">
              {user?.fullName?.trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toUpperCase() || 'OCS'}
            </div>
            <p className="break-words text-xl font-bold text-ink">{user?.fullName || 'Tài khoản của bạn'}</p>
            <div className="mt-2"><Badge variant="brand">{role}</Badge></div>
            <p className="mt-4 break-all text-sm text-text-secondary">{user?.email}</p>
            </div>
          </Card>
          <Card className="!bg-white" title="Tiện ích của bạn">
          <nav aria-label="Truy cập nhanh" className="grid grid-cols-2 gap-3">
            {[...shortcuts, { to: '/notifications', title: center?.unreadCount ? `Thông báo (${center.unreadCount})` : 'Thông báo', icon: Bell }].map(({ to, title, icon: Icon }) => (
              <Link key={to} to={to} className="group relative flex min-h-28 flex-col items-start justify-between gap-3 rounded-xl border border-brand-lavender/40 bg-brand-pink-surface/50 p-3 text-sm font-semibold text-brand-ink transition-[transform,box-shadow,border-color,background-color] duration-200 ease-out hover:-translate-y-1 hover:border-brand-pink hover:bg-brand-pink-surface hover:shadow-md focus-visible:-translate-y-1 focus-visible:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink-focus active:translate-y-0 active:scale-[0.97] active:shadow-none active:duration-100 motion-reduce:transform-none motion-reduce:transition-none">
                <span className="flex size-9 items-center justify-center rounded-lg bg-white text-brand-highlight transition-transform duration-200 ease-out group-hover:scale-110 group-focus-visible:scale-110 group-active:scale-95 motion-reduce:transform-none motion-reduce:transition-none"><Icon size={20} aria-hidden="true" /></span>
                <span>{title}</span>
                <ArrowUpRight size={15} aria-hidden="true" className="absolute right-3 top-3 text-muted transition-[transform,color] duration-200 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-highlight group-focus-visible:-translate-y-0.5 group-focus-visible:translate-x-0.5 group-focus-visible:text-brand-highlight group-active:translate-x-0 group-active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none" />
              </Link>
            ))}
          </nav>
          </Card>
        </aside>

        <div className="min-w-0 space-y-5">
          <ProfileInformation />
          {customer && data.summary && <ProfileActivity summary={data.summary} />}

          <Card className="!bg-white" title="Cài đặt tài khoản">
            <div className="divide-y divide-border border-t border-border">
              <div className="flex flex-wrap items-center justify-between gap-4 py-5">
                <div>
                  <p className="text-sm font-semibold text-ink">Thông báo</p>
                  <p className="mt-1 text-xs text-muted">Nhận thông báo trên trình duyệt này</p>
                </div>
                {fcm ? (
                  <NotificationPushPopover fcm={fcm} toggling={toggling} onTogglePush={togglePush} compact />
                ) : <Button variant="outline" disabled className="h-11 w-44">Chưa khả dụng</Button>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 pt-5">
                <p className="text-sm font-semibold text-ink">Mật khẩu</p>
                <Button variant="outline" className="h-11 w-44" onClick={() => setModal('password')}>Đổi mật khẩu</Button>
              </div>
            </div>
            {pushError && <div className="mt-4"><AlertBanner variant="error" message={pushError} /></div>}
          </Card>

          <ProfileSessions initialSessions={data.sessions} />

          {customer ? (
            <Card className="!bg-white">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1 basis-48">
                  <h2 className="font-bold text-ink">Ngừng sử dụng tài khoản</h2>
                  <p className="mt-2 text-xs leading-relaxed text-muted">Điền lý do và xác nhận mật khẩu để ngừng hoạt động tài khoản.</p>
                </div>
                <Button variant="outline" className="h-11 w-44 text-state-danger" onClick={() => setModal('delete')}>Xóa tài khoản</Button>
              </div>
            </Card>
          ) : (
            <p className="px-1 text-xs text-muted">Liên hệ quản trị viên nếu cần ngừng sử dụng tài khoản nội bộ.</p>
          )}
        </div>
      </div>

      {modal === 'password' && <ChangePasswordModal onClose={() => setModal(null)} onDone={() => finishSecurityAction(false)} />}
      {modal === 'delete' && customer && <DeleteAccountModal onClose={() => setModal(null)} onDone={() => finishSecurityAction(true)} />}
      </>}
    </div>
  );
}
