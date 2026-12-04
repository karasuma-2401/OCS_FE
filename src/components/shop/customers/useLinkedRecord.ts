import { useEffect, useState } from 'react';

export function useLinkedRecord<T>(id: string | null, load: (id: string) => Promise<T>) {
  const [result, setResult] = useState<{ id: string; record: T | null; error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!id) { setResult(null); return; }
    let active = true; setResult(null);
    load(id).then(record => { if (active) setResult({ id, record, error: '' }); }).catch(() => { if (active) setResult({ id, record: null, error: 'Không thể mở bản ghi. Bản ghi có thể không còn tồn tại hoặc bạn chưa có quyền truy cập.' }); });
    return () => { active = false; };
  }, [id, load, attempt]);
  return { record: result?.id === id ? result.record : null, error: result?.id === id ? result.error : '', retry: () => setAttempt(value => value + 1) };
}
