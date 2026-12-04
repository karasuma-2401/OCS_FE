import { appointmentApi } from '@/api/appointmentApi';
import { inventoryApi, type InventorySummary } from '@/api/inventory';
import { reportsApi, type PosRevenueReport, type ReportOverview } from '@/api/reports';
import { canAccessScreen } from '@/auth/permissions';
import type { Appointment } from '@/types';

export type DashboardPeriod = 'today' | '7days' | 'month';
export interface DashboardRange {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  groupBy: 'hour' | 'day';
}
export interface DashboardAccess {
  reports: boolean;
  inventory: boolean;
  appointments: boolean;
}
export interface DashboardResource<T> {
  data: T | null;
  error: string | null;
}
export interface DashboardReportData {
  overview: DashboardResource<ReportOverview>;
  comparison: DashboardResource<ReportOverview>;
  payments: DashboardResource<PosRevenueReport>;
  updatedAt: string;
}
export interface DashboardOperationsData {
  inventory: DashboardResource<InventorySummary>;
  appointments: DashboardResource<Appointment[]>;
  updatedAt: string;
}
export interface DashboardData {
  overview: DashboardResource<ReportOverview>;
  comparison: DashboardResource<ReportOverview>;
  payments: DashboardResource<PosRevenueReport>;
  inventory: DashboardResource<InventorySummary>;
  appointments: DashboardResource<Appointment[]>;
  updatedAt: string;
}

export function getDashboardAccess(permissions: readonly string[]): DashboardAccess {
  return {
    reports: canAccessScreen(permissions, 'reports'),
    inventory: canAccessScreen(permissions, 'inventory') && permissions.includes('products.read'),
    appointments: canAccessScreen(permissions, 'consignment'),
  };
}

export function vietnamToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function vietnamGreeting(now = new Date()): string {
  const hourPart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hour12: false,
  }).format(now);
  const hour = Number.parseInt(hourPart, 10);
  if (Number.isNaN(hour)) return 'Xin chào';
  if (hour < 12) return 'Chào buổi sáng';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

function shiftDate(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function getDashboardRange(period: DashboardPeriod, today: string): DashboardRange {
  const from = period === 'today' ? today : period === '7days' ? shiftDate(today, -6) : `${today.slice(0, 7)}-01`;
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  return {
    from, to: today,
    previousFrom: shiftDate(from, -days), previousTo: shiftDate(from, -1),
    groupBy: period === 'today' ? 'hour' : 'day',
  };
}

export function revenueChange(current: number, previous: number): number | null {
  return previous > 0 ? ((current - previous) / previous) * 100 : null;
}

export function averageOrderValue(revenue: number, invoiceCount: number): number | null {
  return invoiceCount > 0 ? Math.round(revenue / invoiceCount) : null;
}

export function activeAppointments(appointments: readonly Appointment[]): Appointment[] {
  return appointments
    .filter(item => item.status === 'Scheduled' || item.status === 'CheckedIn')
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.trackingNumber.localeCompare(b.trackingNumber));
}

export function totalEstimatedItems(appointments: readonly Appointment[]): number {
  return appointments.reduce((sum, item) => sum + Math.max(0, item.estimatedItemCount || 0), 0);
}

export function formatMoney(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(amount)} ₫`;
}

export function formatCompactVnd(value: number): string {
  if (value >= 1_000_000_000) {
    const billions = value / 1_000_000_000;
    return `${billions % 1 === 0 ? billions.toFixed(0) : billions.toFixed(1).replace('.', ',')}tỷ`;
  }
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${millions % 1 === 0 ? millions.toFixed(0) : millions.toFixed(1).replace('.', ',')}tr`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return `${Math.round(value)}`;
}

// Keep failures local: an unavailable report must not hide today's appointments.
async function readResource<T>(enabled: boolean, read: () => Promise<T>, label: string): Promise<DashboardResource<T>> {
  if (!enabled) return { data: null, error: null };
  try {
    return { data: await read(), error: null };
  } catch {
    return { data: null, error: `Không tải được ${label}. Vui lòng thử lại.` };
  }
}

export async function loadReportSectionData(range: DashboardRange, enabled: boolean): Promise<DashboardReportData> {
  const params = { from: range.from, to: range.to, groupBy: range.groupBy };
  const [overview, comparison, payments] = await Promise.all([
    readResource(enabled, () => reportsApi.overview(params), 'tổng quan doanh thu'),
    readResource(enabled, () => reportsApi.overview({
      from: range.previousFrom, to: range.previousTo, groupBy: range.groupBy,
    }), 'doanh thu kỳ trước'),
    readResource(enabled, () => reportsApi.posRevenue({ ...params, page: 1, pageSize: 5 }), 'cơ cấu thanh toán'),
  ]);
  return { overview, comparison, payments, updatedAt: new Date().toISOString() };
}

export async function loadOperationsSectionData(
  access: Pick<DashboardAccess, 'inventory' | 'appointments'>,
  today: string,
): Promise<DashboardOperationsData> {
  const [inventory, appointments] = await Promise.all([
    readResource(access.inventory, () => inventoryApi.summary(), 'tổng quan kho hàng'),
    readResource(access.appointments, () => appointmentApi.getStaffAppointments({ date: today }), 'lịch hẹn hôm nay'),
  ]);
  return { inventory, appointments, updatedAt: new Date().toISOString() };
}

export async function loadDashboardData(range: DashboardRange, access: DashboardAccess, today: string): Promise<DashboardData> {
  const [reports, operations] = await Promise.all([
    loadReportSectionData(range, access.reports),
    loadOperationsSectionData(access, today),
  ]);
  return {
    overview: reports.overview,
    comparison: reports.comparison,
    payments: reports.payments,
    inventory: operations.inventory,
    appointments: operations.appointments,
    updatedAt: new Date().toISOString(),
  };
}
