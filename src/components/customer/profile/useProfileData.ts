import { useEffect, useState } from 'react';
import { profileApi, type ProfileSession, type ProfileSummary } from '@/api/profile';

export async function loadProfileData(customer: boolean, signal: AbortSignal) {
  const [sessions, summary] = await Promise.all([
    profileApi.sessions(signal),
    customer ? profileApi.summary(signal) : Promise.resolve(null),
  ]);
  return { sessions, summary };
}

export function useProfileData(accountId: string | undefined, customer: boolean) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    key: string; data: { sessions: ProfileSession[]; summary: ProfileSummary | null } | null; error: string;
  }>({ key: '', data: null, error: '' });
  const key = `${accountId}:${customer}:${attempt}`;
  useEffect(() => {
    if (!accountId) return;
    const controller = new AbortController();
    loadProfileData(customer, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ key, data, error: '' });
    }).catch(() => {
      if (!controller.signal.aborted) {
        setState({ key, data: null, error: 'Không thể tải đầy đủ hồ sơ. Vui lòng thử lại.' });
        controller.abort();
      }
    });
    return () => controller.abort();
  }, [accountId, customer, key]);
  return {
    data: state.key === key ? state.data : null,
    error: state.key === key ? state.error : '',
    retry: () => setAttempt(value => value + 1),
  };
}
