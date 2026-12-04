import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Check,
  Info,
  Lock,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { notificationApi } from '@/api/notificationApi';
import type { Notification } from '@/types';
import { SkeletonLoading } from '@/components/shared/Skeleton';
import { AlertBanner } from '@/components/shared/AlertBanner';
import { useFcm } from '@/hooks/useFcm';
import { useAuth } from '@/context/AuthContext';
import { useNotificationCenter } from '@/context/NotificationContext';
import {
  formatNotificationCompactSummary,
  formatNotificationRelativeTime,
  getNotificationCategoryMeta,
  groupNotificationsByTime,
  resolveNotificationTargetLink,
} from './notificationMeta';

export function NotificationBell({
  align = 'right',
  placement = 'below',
  showLabel = false,
  collapsed = false,
  active = false,
}: {
  align?: 'left' | 'right';
  placement?: 'above' | 'below';
  showLabel?: boolean;
  collapsed?: boolean;
  active?: boolean;
} = {}) {
  const center = useNotificationCenter();
  const { user, isStaffOrAdmin } = useAuth();
  const navigate = useNavigate();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'unread'>('all');
  const [isBellRinging, setIsBellRinging] = useState(false);
  const prevUnreadRef = useRef<number>(0);

  // Local fallback state when rendered outside NotificationProvider
  const [localNotifications, setLocalNotifications] = useState<Notification[]>([]);
  const [localUnreadCount, setLocalUnreadCount] = useState(0);
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const fetchLocalNotifications = async () => {
    try {
      setLocalLoading(true);
      const res = await notificationApi.getMyNotifications(30);
      setLocalNotifications(res.data);
      setLocalUnreadCount(res.unreadCount);
      setLocalError(null);
    } catch {
      setLocalError('Không thể tải thông báo. Vui lòng thử lại.');
    } finally {
      setLocalLoading(false);
    }
  };

  const fallbackFcm = useFcm({
    enabled: !center && Boolean(user?.id),
    userId: user?.id,
    onForegroundMessage: () => {
      if (!center) void fetchLocalNotifications();
    },
  });

  useEffect(() => {
    if (center || !user?.id) return;
    void fetchLocalNotifications();
    const interval = setInterval(fetchLocalNotifications, 8000);
    const handleFocus = () => void fetchLocalNotifications();
    const handleCustomRefresh = () => void fetchLocalNotifications();

    window.addEventListener('focus', handleFocus);
    window.addEventListener('ocs:notification:refresh', handleCustomRefresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('ocs:notification:refresh', handleCustomRefresh);
    };
  }, [center, user?.id]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const notifications = center ? center.notifications : localNotifications;
  const unreadCount = center ? center.unreadCount : localUnreadCount;
  const loading = center ? center.loading : localLoading;
  const error = center ? center.error : localError;
  const fcm = center ? center.fcm : fallbackFcm;

  // Gentle bell swing micro-interaction whenever unread count increases
  useEffect(() => {
    if (unreadCount > prevUnreadRef.current) {
      setIsBellRinging(true);
      const timer = window.setTimeout(() => setIsBellRinging(false), 700);
      prevUnreadRef.current = unreadCount;
      return () => window.clearTimeout(timer);
    }
    prevUnreadRef.current = unreadCount;
  }, [unreadCount]);

  const refreshNotifications = () => {
    if (center) {
      void center.fetchNotifications();
    } else if (user?.id) {
      void fetchLocalNotifications();
    }
  };

  const handleMarkAsRead = async (id: string) => {
    if (center) {
      await center.markAsRead(id);
      return;
    }
    try {
      await notificationApi.markAsRead(id);
      setLocalNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
      );
      setLocalUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      setLocalError('Không thể cập nhật thông báo. Vui lòng thử lại.');
    }
  };

  const handleMarkAllAsRead = async () => {
    if (center) {
      await center.markAllAsRead();
      return;
    }
    try {
      await notificationApi.markAllAsRead();
      setLocalNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      await fetchLocalNotifications();
    } catch {
      setLocalError('Không thể cập nhật thông báo. Vui lòng thử lại.');
    }
  };

  const groupedNotifications = useMemo(() => {
    if (activeFilter === 'unread') {
      return groupNotificationsByTime(notifications.filter((n) => !n.isRead).slice(0, 15));
    }
    const recent = notifications.slice(0, 15);
    const unreadRecent = recent.filter((n) => !n.isRead);
    const readRecent = recent.filter((n) => n.isRead);
    if (unreadRecent.length > 0 && readRecent.length > 0) {
      return [
        { key: 'priority_unread' as const, label: 'Mới chưa đọc', items: unreadRecent },
        ...groupNotificationsByTime(readRecent),
      ];
    }
    return groupNotificationsByTime(recent);
  }, [notifications, activeFilter]);

  const inboxRoute = isStaffOrAdmin ? '/shop/notifications' : '/notifications';
  const triggerAriaLabel =
    unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo';

  const isPushUnavailable =
    !fcm.isFirebaseClientConfigured || (fcm.status && !fcm.isServerConfigured);
  const needsPushBanner = !fcm.isPushActive || Boolean(fcm.error);
  const pushActiveTitle = fcm.status?.registeredDeviceCount
    ? `Đã bật thông báo đẩy (${fcm.status.registeredDeviceCount} thiết bị)`
    : 'Đã bật thông báo đẩy';

  return (
    <div className={`relative ${showLabel ? 'w-full' : 'inline-block'}`} ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          const nextOpen = !isOpen;
          setIsOpen(nextOpen);
          if (nextOpen) refreshNotifications();
        }}
        className={
          showLabel
            ? `relative flex min-h-10 w-full shrink-0 cursor-pointer items-center justify-start gap-3 rounded-control px-3 text-left text-sm leading-5 no-underline transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-highlight ${
                isOpen || active
                  ? 'bg-brand-pink-light font-semibold text-brand-highlight'
                  : 'font-medium text-text-secondary hover:bg-brand-pink-surface hover:text-brand-highlight'
              } ${collapsed ? 'lg:justify-center lg:px-0' : ''}`
            : `relative flex h-10 w-10 items-center justify-center rounded-xl border bg-paper text-ink transition hover:border-accent hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-highlight ${
                isOpen || active ? 'border-brand-highlight bg-brand-pink-surface text-brand-highlight' : 'border-border'
              }`
        }
        title="Thông báo"
        aria-label={triggerAriaLabel}
        aria-current={active ? 'page' : undefined}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <div className="relative flex shrink-0 items-center justify-center">
          <Bell
            size={19}
            aria-hidden="true"
            className={isBellRinging ? 'origin-top animate-bell-swing motion-reduce:animate-none' : ''}
          />
          {unreadCount > 0 && showLabel && collapsed && (
            <span className="absolute -top-2 -right-3 flex h-4.5 min-w-4.5 items-center justify-center rounded-full border-2 border-white bg-state-danger px-1 text-[10px] font-bold text-white shadow-xs">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </div>

        {unreadCount > 0 && !showLabel && (
          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-state-danger px-1.5 text-[11px] font-bold text-white shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}

        {showLabel && (
          <>
            <span className={collapsed ? 'lg:hidden' : ''}>Thông báo</span>
            {unreadCount > 0 && !collapsed && (
              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-state-danger px-1.5 text-xs font-bold text-white shadow-xs">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Thông báo"
          className={`animate-inv-fade-in fixed inset-x-3 top-16 z-[140] flex max-h-[min(28rem,calc(100dvh-6rem))] flex-col overflow-hidden rounded-2xl border border-brand-lavender/45 bg-white shadow-lg sm:absolute sm:inset-x-auto sm:w-[21.5rem] sm:max-h-[min(28rem,calc(100dvh-9rem))] ${
            align === 'left' ? 'sm:left-0' : 'sm:right-0'
          } ${
            placement === 'above'
              ? 'sm:top-full sm:mt-2 lg:top-auto lg:bottom-full lg:mt-0 lg:mb-2'
              : 'sm:top-full sm:mt-2'
          }`}
        >
          {/* Compact Header */}
          <div className="shrink-0 border-b border-border/80 bg-white px-3.5 pt-3 pb-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <h3 className="text-sm font-bold text-brand-ink">Thông báo</h3>
                {fcm.isPushActive && !isPushUnavailable && (
                  <span
                    title={pushActiveTitle}
                    aria-label={pushActiveTitle}
                    className="inline-flex size-5 items-center justify-center rounded-full bg-state-success-soft text-state-success"
                  >
                    <Smartphone size={11} aria-hidden="true" />
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllAsRead}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-highlight transition hover:bg-brand-pink-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-highlight"
                  >
                    <Check size={12} aria-hidden="true" />
                    Đọc hết
                  </button>
                )}
                <button
                  type="button"
                  onClick={refreshNotifications}
                  disabled={loading}
                  aria-label="Làm mới thông báo"
                  title="Làm mới"
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-brand-pink-surface hover:text-brand-ink disabled:opacity-50"
                >
                  <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Compact filter pills */}
            <div className="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={activeFilter === 'all'}
                onClick={() => setActiveFilter('all')}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-pink-focus/60 ${
                  activeFilter === 'all'
                    ? 'bg-brand-pink-light text-brand-highlight'
                    : 'text-text-secondary hover:bg-surface-dashboard hover:text-brand-ink'
                }`}
              >
                Tất cả ({notifications.length})
              </button>
              <button
                type="button"
                aria-pressed={activeFilter === 'unread'}
                onClick={() => setActiveFilter('unread')}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-pink-focus/60 ${
                  activeFilter === 'unread'
                    ? 'bg-brand-pink-light text-brand-highlight'
                    : 'text-text-secondary hover:bg-surface-dashboard hover:text-brand-ink'
                }`}
              >
                Chưa đọc ({unreadCount})
              </button>
            </div>
          </div>

          {/* Push Status Prompt — only shown when action or attention is needed */}
          {needsPushBanner && (
            <div className="shrink-0 border-b border-border/70 bg-brand-pink-surface/50 px-3.5 py-2 text-xs">
              {isPushUnavailable ? (
                <div className="flex items-center gap-1.5 text-state-warning-strong">
                  <Smartphone size={13} className="shrink-0 text-state-warning" aria-hidden="true" />
                  <span>Thông báo đẩy tạm chưa khả dụng</span>
                </div>
              ) : fcm.permission === 'denied' ? (
                <div className="flex items-start gap-1.5 text-state-warning-strong">
                  <Lock size={13} className="mt-0.5 shrink-0 text-state-warning" aria-hidden="true" />
                  <span className="leading-snug">
                    Trình duyệt đang chặn thông báo. Bấm biểu tượng ổ khóa → Thông báo → <strong>Cho phép</strong>.
                  </span>
                </div>
              ) : fcm.permission !== 'granted' ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-text-secondary">
                    <Smartphone size={13} className="shrink-0 text-brand-highlight" aria-hidden="true" />
                    <span className="font-medium">Bật thông báo đẩy</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fcm.requestPermissionAndRegister();
                    }}
                    disabled={fcm.loading}
                    className="cursor-pointer rounded-lg bg-button-pastel px-2.5 py-1 text-xs font-bold text-brand-ink transition hover:bg-button-pastel-hover disabled:opacity-50"
                  >
                    {fcm.loading ? 'Đang bật...' : 'Bật ngay'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-state-warning-strong">
                    <Smartphone size={13} className="shrink-0 text-state-warning" aria-hidden="true" />
                    <span>Chưa kết nối thiết bị nhận tin</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fcm.requestPermissionAndRegister();
                    }}
                    disabled={fcm.loading}
                    className="cursor-pointer rounded-lg border border-border bg-white px-2 py-0.5 text-xs font-semibold text-brand-ink hover:bg-brand-pink-surface"
                  >
                    {fcm.loading ? 'Đang nối...' : 'Thử lại'}
                  </button>
                </div>
              )}
              {fcm.error && <p className="mt-1 text-xs text-state-danger">{fcm.error}</p>}
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div className="shrink-0 px-3 pt-2">
              <AlertBanner
                variant="error"
                compact
                description={error}
                action={{
                  label: 'Thử lại',
                  onClick: refreshNotifications,
                }}
              />
            </div>
          )}

          {/* Progress hairline */}
          <div className="h-0.5 w-full shrink-0 overflow-hidden bg-transparent" aria-hidden="true">
            {loading && notifications.length > 0 && (
              <div className="animate-inv-progress-indeterminate h-full w-1/3 bg-brand-highlight" />
            )}
          </div>

          {/* Sleek Scrollable Notification List */}
          <div className="ocs-thin-scroll min-h-0 flex-1 overflow-y-auto">
            {loading && notifications.length === 0 ? (
              <div className="p-3">
                <SkeletonLoading variant="list" count={3} label="Đang tải thông báo..." />
              </div>
            ) : groupedNotifications.length === 0 && !error ? (
              <div className="py-8 text-center text-xs text-muted">
                <Info size={22} className="mx-auto mb-1.5 text-muted" aria-hidden="true" />
                {activeFilter === 'unread'
                  ? 'Bạn đã đọc hết tất cả thông báo.'
                  : 'Chưa có thông báo nào.'}
              </div>
            ) : (
              <div>
                {groupedNotifications.map((group, groupIndex) => (
                  <div
                    key={group.key}
                    className={groupIndex > 0 ? 'border-t border-border/60' : undefined}
                  >
                    <div className="bg-surface-dashboard/50 px-3.5 py-1.5 text-[11px] font-semibold text-muted">
                      {group.label}
                    </div>
                    <div className="divide-y divide-border/50">
                      {group.items.map((n) => {
                        const meta = getNotificationCategoryMeta(n);
                        const targetLink = resolveNotificationTargetLink(n, isStaffOrAdmin);
                        const compactSummary = formatNotificationCompactSummary(n.title, n.content);

                        return (
                          <div
                            key={n.id}
                            className={`group relative flex w-full items-center gap-1 transition-colors ${
                              n.isRead
                                ? 'bg-white hover:bg-surface-dashboard/55'
                                : 'bg-brand-pink-surface/55 hover:bg-brand-pink-light/55'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (!n.isRead) void handleMarkAsRead(n.id);
                                setIsOpen(false);
                                navigate(targetLink);
                              }}
                              title={n.content}
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left focus:outline-none focus-visible:bg-brand-pink-surface"
                            >
                              <div
                                className={`relative flex size-7 shrink-0 items-center justify-center rounded-lg ${meta.iconBgClass}`}
                              >
                                {meta.renderIcon(14)}
                                {!n.isRead && (
                                  <span
                                    className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-brand-highlight ring-2 ring-white"
                                    title="Chưa đọc"
                                  >
                                    <span className="sr-only">Chưa đọc</span>
                                  </span>
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p
                                    className={`truncate text-xs leading-snug ${
                                      n.isRead
                                        ? 'font-semibold text-ink'
                                        : 'font-bold text-brand-ink'
                                    }`}
                                  >
                                    {n.title}
                                  </p>
                                  <span className="shrink-0 text-[11px] text-muted tabular-nums">
                                    {formatNotificationRelativeTime(n.sentAt)}
                                  </span>
                                </div>

                                <p className="mt-0.5 truncate text-xs text-text-secondary">
                                  {compactSummary}
                                </p>
                              </div>
                            </button>

                            {!n.isRead && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleMarkAsRead(n.id);
                                }}
                                title="Đánh dấu đã đọc"
                                aria-label={`Đánh dấu đã đọc: ${n.title}`}
                                className="mr-2.5 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border/80 bg-white text-muted opacity-90 transition hover:border-brand-highlight hover:text-brand-highlight focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-highlight sm:opacity-0 sm:group-hover:opacity-100"
                              >
                                <Check size={12} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Slim Footer */}
          <div className="shrink-0 border-t border-border/80 bg-white">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate(inboxRoute);
              }}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-brand-highlight transition hover:bg-brand-pink-surface focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-highlight"
            >
              <span>
                {notifications.length > 15
                  ? `Xem tất cả ${notifications.length} thông báo`
                  : 'Xem tất cả thông báo'}
              </span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
