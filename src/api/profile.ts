import { apiClient } from './client';

export interface ProfileSession { id: string; createdAt: string; expiresAt: string; isCurrent: boolean }
export interface ProfileSummary { onSale: number; upcomingAppointments: number; pendingPayout: number; nextAppointment: { appointmentDate: string; startTime: string } | null }

export const profileApi = {
  async update(fullName: string, phoneNumber: string) {
    return (await apiClient.put<{ fullName: string; phoneNumber: string }>('/profile', { fullName, phoneNumber })).data;
  },
  async sessions(signal?: AbortSignal): Promise<ProfileSession[]> {
    return (await apiClient.get<ProfileSession[]>('/profile/sessions', { signal })).data;
  },
  async revokeSession(id: string): Promise<void> { await apiClient.delete(`/profile/sessions/${encodeURIComponent(id)}`); },
  async summary(signal?: AbortSignal): Promise<ProfileSummary> {
    return (await apiClient.get<ProfileSummary>('/profile/summary', { signal })).data;
  },
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await apiClient.post('/auth/change-password', { currentPassword, newPassword });
  },
  async deactivate(currentPassword: string, reason: string, feedback: string): Promise<void> {
    await apiClient.post('/auth/deactivate', { currentPassword, reason, feedback: feedback.trim() || null });
  },
};
