import { canAccessScreen } from '@/auth/permissions';
import type { CustomerHistoryKind, CustomerHistoryRow } from '@/api/customerWorkspace';

export function customerRecordTarget(kind: CustomerHistoryKind, row: CustomerHistoryRow, permissions: string[], roles: string[]) {
  const config = {
    products: ['inventory', '/shop/inventory', 'productId'], payouts: ['settlement', '/shop/settlement', 'payout'],
    buyouts: ['buyout', '/shop/buyouts', 'buyoutId'], appointments: ['consignment', '/shop/consignment', 'appointmentId'],
    withdrawals: ['withdrawals', '/shop/withdrawals', 'requestId'], expiry: ['expiry', '/shop/expiry', 'expiryId'],
    incidents: ['incidents', '/shop/incidents', 'report'],
  } as const;
  if (kind === 'contracts') {
    if (!roles.some(role => role === 'Admin' || role === 'Manager') || (!roles.includes('Admin') && !permissions.includes('appointments.staff.reception'))) return null;
    return `/shop/contracts?contractId=${encodeURIComponent(row.id)}`;
  }
  const [screen, path, key] = config[kind];
  if (!canAccessScreen(permissions, screen)) return null;
  const params = new URLSearchParams({ [key]: row.id });
  if (kind === 'products') params.set('q', row.reference);
  if (kind === 'buyouts') params.set('view', 'history');
  return `${path}?${params}`;
}

export function customerReturnUrl(search: string) {
  const value = new URLSearchParams(search).get('customerReturn');
  return value && /^\/(shop|admin)\/customers(?:\?|$)/.test(value) ? value : null;
}

export function positivePage(value: string | null) {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 && page <= 100000 ? page : 1;
}
