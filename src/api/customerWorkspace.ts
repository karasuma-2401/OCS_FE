import { apiClient } from './client';

export interface CustomerPage<T> { items: T[]; totalCount: number; page: number; pageSize: number }
export interface CustomerRow {
  id: string; fullName: string; phoneNumber: string; email: string | null; status: string;
  createdAt: string; contractCount: number; productCount: number; onSaleCount: number; paidOut: number;
}
export interface CustomerDirectory { customers: CustomerPage<CustomerRow>; totalCustomers: number; activeCustomers: number; consigningCustomers: number }
export interface CustomerOverview {
  id: string; fullName: string; phoneNumber: string; email: string | null; status: string; createdAt: string;
  emailVerifiedAt: string | null; identityNumber: string | null; address: string | null;
  bankCode: string | null; bankAccountNumber: string | null; bankAccountHolderName: string | null;
  contractCount: number; productCount: number; onSaleCount: number; soldCount: number; buyoutCount: number;
  money: { salesRevenue: number; commission: number; pendingPayout: number; transferredPayout: number; completedPayout: number; buyoutPaid: number; withdrawalFees: number; compensation: number };
}
export type CustomerHistoryKind = 'contracts' | 'products' | 'payouts' | 'buyouts' | 'appointments' | 'withdrawals' | 'incidents' | 'expiry';
export interface CustomerHistoryRow { id: string; reference: string; title: string; status: string; at: string; amount: number | null; itemCount: number | null; note: string | null; endAt: string | null }
const path = '/shop/customers';
export const customerWorkspaceApi = {
  async list(params: { query: string; status: string; page: number; activeContract?: boolean }, signal?: AbortSignal) {
    return (await apiClient.get<CustomerDirectory>(path, { params: { ...params, status: params.status || undefined, pageSize: 10 }, signal })).data;
  },
  async overview(id: string, signal?: AbortSignal) { return (await apiClient.get<CustomerOverview>(`${path}/${encodeURIComponent(id)}`, { signal })).data; },
  async history(id: string, kind: CustomerHistoryKind, page: number, signal?: AbortSignal) {
    return (await apiClient.get<CustomerPage<CustomerHistoryRow>>(`${path}/${encodeURIComponent(id)}/history`, { params: { kind, page, pageSize: 10 }, signal })).data;
  },
};
