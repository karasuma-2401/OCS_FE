import { apiClient } from './client';
import type {
  CustomerPayoutDto,
  CustomerPayoutConfirmation,
  SubmitPayoutDisputeRequest,
} from '@/types/customerPayout';

/**
 * Lấy danh sách các lệnh giải ngân của khách hàng hiện tại (chỉ gồm lệnh Transferred hoặc Completed).
 */
export async function listCustomerPayouts(signal?: AbortSignal): Promise<CustomerPayoutDto[]> {
  const response = await apiClient.get<CustomerPayoutDto[]>('/customer/payouts', { signal });
  return response.data;
}

/**
 * Lấy chi tiết lệnh giải ngân của khách hàng.
 */
export async function getCustomerPayoutDetail(
  id: string,
  signal?: AbortSignal
): Promise<CustomerPayoutDto> {
  const response = await apiClient.get<CustomerPayoutDto>(`/customer/payouts/${id}`, { signal });
  return response.data;
}

/**
 * Tải hoặc lấy ảnh/tệp chứng từ chuyển khoản thực tế dưới dạng Blob.
 */
export async function getCustomerPayoutProof(
  id: string,
  signal?: AbortSignal
): Promise<Blob> {
  const response = await apiClient.get<Blob>(`/customer/payouts/${id}/proof`, {
    signal,
    responseType: 'blob',
  });
  return response.data;
}

/**
 * Người ký gửi xác nhận đã nhận được tiền giải ngân vào tài khoản.
 */
export async function confirmCustomerPayoutReceived(
  id: string,
  request?: CustomerPayoutConfirmation,
  signal?: AbortSignal
): Promise<CustomerPayoutDto> {
  const response = await apiClient.post<CustomerPayoutDto>(
    `/customer/payouts/${id}/confirm-received`,
    request ?? {},
    { signal }
  );
  return response.data;
}

/**
 * Người ký gửi gửi khiếu nại về lệnh giải ngân (chưa nhận được tiền, sai số tiền, sai tài khoản...).
 */
export async function disputeCustomerPayout(
  id: string,
  request: SubmitPayoutDisputeRequest,
  signal?: AbortSignal
): Promise<CustomerPayoutDto> {
  const response = await apiClient.post<CustomerPayoutDto>(
    `/customer/payouts/${id}/dispute`,
    request,
    { signal }
  );
  return response.data;
}

export const customerPayoutsApi = {
  list: listCustomerPayouts,
  detail: getCustomerPayoutDetail,
  proof: getCustomerPayoutProof,
  confirm: confirmCustomerPayoutReceived,
  dispute: disputeCustomerPayout,
};
