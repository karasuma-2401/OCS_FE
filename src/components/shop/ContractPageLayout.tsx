import { useState, type ReactNode } from 'react';
import { CustomerReturnButton } from './customers/CustomerReturnButton';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText } from 'lucide-react';
import ShopNavBar from '@/components/layout/shop/ShopNavBar';
import { SHOP_FRAME_CLASS, SHOP_MAIN_CLASS } from '@/components/layout/shop/ShopPageFrame';
import { AlertBanner, PageHeaderCard } from '@/components/shared';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { useAuth } from '@/context/AuthContext';
import { screenOrder, screenPermissions, screenRequirements, type ShopNavId } from '@/auth/permissions';

export function ContractPageLayout({
  title,
  description,
  backTo,
  backLabel = 'Quay lại',
  activeItem = 'consignment',
  icon,
  headerActions,
  headerTitleSuffix,
  children,
}: {
  title?: string;
  description?: string;
  backTo?: string;
  backLabel?: string;
  activeItem?: ShopNavId | null;
  icon?: ReactNode;
  headerActions?: ReactNode;
  headerTitleSuffix?: ReactNode;
  children: ReactNode;
}) {
  const { user, logout, hasPermission, hasRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const canManage = hasRole('Admin') || hasRole('Manager');
  const isManagement = canManage && location.pathname.startsWith('/shop/contracts') && location.pathname !== '/shop/contracts/new';
  const isNotificationsRoute = location.pathname === '/shop/notifications' || location.pathname === '/admin/notifications';
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const canOpen = (id: ShopNavId) => id === 'dashboard' || (hasPermission(screenPermissions[id]) && (!screenRequirements[id] || hasPermission(screenRequirements[id])));
  return (
    <div className={`${SHOP_FRAME_CLASS} print:m-0 print:min-h-0 print:block print:bg-white print:p-0`}>
      <ShopNavBar
        className="print:hidden"
        activeItem={isNotificationsRoute ? null : activeItem}
        showAccounts={canOpen('accounts')}
        allowedItems={screenOrder.filter(canOpen)}
        showContractManagement={canManage}
        contractsActive={isManagement}
        onContracts={() => navigate('/shop/contracts')}
        actions={<NotificationBell align="left" placement="above" showLabel active={isNotificationsRoute} />}
        profileName={user?.fullName || user?.email || 'Nhân viên'}
        onNavigate={item => navigate(item.href)}
        onProfileClick={() => navigate('/profile')}
        onHome={() => navigate('/')}
        loggingOut={loggingOut}
        onLogout={async () => {
          setLoggingOut(true);
          setLogoutError(false);
          try {
            await logout();
            navigate('/');
          } catch {
            setLogoutError(true);
          } finally {
            setLoggingOut(false);
          }
        }}
      />
      <main className={`${SHOP_MAIN_CLASS} print:m-0 print:p-0 print:w-full print:max-w-none`}>
      {title && <h1 className="sr-only">{title}</h1>}
      <CustomerReturnButton />
      {title && (
        <div className="mb-5 print:hidden">
          <PageHeaderCard
            icon={icon ?? <FileText size={22} aria-hidden="true" />}
            title={headerTitleSuffix ? <span className="inline-flex flex-wrap items-center gap-3"><span>{title}</span>{headerTitleSuffix}</span> : title}
            description={description ?? ''}
            actions={<>{backTo && <Link to={backTo} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-brand-lavender bg-paper px-4 py-3 text-sm font-bold text-brand-ink transition hover:border-brand-pink hover:bg-brand-pink-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink-focus"><ArrowLeft size={16} aria-hidden="true" />{backLabel}</Link>}{headerActions}</>}
          />
        </div>
      )}
      {logoutError && (
        <AlertBanner
          variant="error"
          description="Không thể đăng xuất. Vui lòng thử lại."
          onClose={() => setLogoutError(false)}
          className="mb-4 print:hidden"
        />
      )}
      {children}
      </main>
    </div>
  );
}
