import { useId, useRef, useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { AlertBanner, Button, Combobox, Form, Input, Modal, PasswordInput } from '@/components/shared';
import { profileApi } from '@/api/profile';
import { parseProblemDetails } from '@/api/auth';
import { getPasswordRequirements, validateConfirmPassword, validatePasswordPolicy } from '@/utils/validation';

const errorMessage = (error: unknown) => { const problem = parseProblemDetails(error); return problem.detail || problem.title || 'Không thể thực hiện. Vui lòng thử lại.'; };

export function ChangePasswordModal({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const id = useId();
  const guard = useRef(false);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<{ current?: string; password?: string; confirmation?: string }>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const requirements = getPasswordRequirements(password);
  const checklist = [
    ['8–70 ký tự, tối đa 72 byte', requirements.validLength && requirements.withinByteLimit],
    ['Có chữ hoa và chữ thường', requirements.hasUpper && requirements.hasLower],
    ['Có số hoặc ký tự đặc biệt', requirements.hasDigitOrSpecial],
  ] as const;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (guard.current) return;
    const next = { current: current ? undefined : 'Nhập mật khẩu hiện tại.', password: validatePasswordPolicy(password) || (password === current ? 'Mật khẩu mới phải khác mật khẩu hiện tại.' : undefined), confirmation: validateConfirmPassword(password, confirmation) || undefined };
    setErrors(next); setError('');
    if (Object.values(next).some(Boolean)) return;
    guard.current = true; setBusy(true);
    try { await profileApi.changePassword(current, password); await onDone(); }
    catch (err) { setError(errorMessage(err)); }
    finally { guard.current = false; setBusy(false); }
  }
  return <Modal open onClose={onClose} disabled={busy} title="Đổi mật khẩu" description="Bảo vệ tài khoản bằng một mật khẩu riêng, khó đoán." className="!max-w-lg" footer={<div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>Hủy</Button><Button type="submit" form={id} loading={busy}>Đổi mật khẩu</Button></div>}>
    <Form id={id} onSubmit={event => void submit(event)} loading={busy} error={error}>
      <PasswordInput label="Mật khẩu hiện tại" value={current} onChange={event => setCurrent(event.target.value)} autoComplete="current-password" required maxLength={70} disabled={busy} error={errors.current} />
      <PasswordInput label="Mật khẩu mới" value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" required maxLength={70} disabled={busy} error={errors.password} aria-describedby={`${id}-requirements`} />
      <ul id={`${id}-requirements`} className="space-y-1.5 text-xs">{checklist.map(([label, met]) => <li key={label} className={`flex items-center gap-2 ${met ? 'text-state-success-strong' : 'text-muted'}`}><Check size={14} aria-hidden="true" className={met ? '' : 'opacity-30'} />{label}</li>)}</ul>
      <PasswordInput label="Xác nhận mật khẩu mới" value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="new-password" required maxLength={70} disabled={busy} error={errors.confirmation} />
      <AlertBanner variant="info" message="Sau khi đổi mật khẩu, bạn sẽ được đăng xuất trên mọi thiết bị và cần đăng nhập lại." />
    </Form>
  </Modal>;
}

const deletionReasons = [
  { value: 'no_longer_needed', label: 'Tôi không còn nhu cầu sử dụng' },
  { value: 'difficult_to_use', label: 'Ứng dụng khó sử dụng' },
  { value: 'service_experience', label: 'Trải nghiệm dịch vụ chưa phù hợp' },
  { value: 'privacy', label: 'Tôi lo ngại về quyền riêng tư' },
  { value: 'other', label: 'Lý do khác' },
];

export function DeleteAccountModal({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const id = useId();
  const guard = useRef(false);
  const [step, setStep] = useState<'survey' | 'confirm'>('survey');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (guard.current) return;
    setError('');
    if (step === 'survey') {
      if (!reason || (reason === 'other' && !feedback.trim())) { setError('Vui lòng chọn lý do và bổ sung nội dung nếu chọn Lý do khác.'); return; }
      setStep('confirm'); return;
    }
    if (!password) { setError('Nhập mật khẩu để xác nhận xóa tài khoản.'); return; }
    guard.current = true; setBusy(true);
    try { await profileApi.deactivate(password, reason, feedback); await onDone(); }
    catch (err) { setError(errorMessage(err)); }
    finally { guard.current = false; setBusy(false); }
  }
  return <Modal open onClose={onClose} disabled={busy} title={step === 'survey' ? 'Trước khi bạn rời OCS' : 'Xác nhận xóa tài khoản'} description={step === 'survey' ? 'Chia sẻ của bạn giúp chúng tôi cải thiện trải nghiệm.' : 'Tài khoản sẽ ngừng hoạt động ngay sau khi xác nhận.'} className="!max-w-lg" footer={<div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => { if (step === 'survey') onClose(); else { setStep('survey'); setPassword(''); setError(''); } }}>{step === 'survey' ? 'Giữ tài khoản' : 'Quay lại'}</Button><Button type="submit" form={id} variant={step === 'confirm' ? 'danger' : 'primary'} loading={busy}>{step === 'survey' ? 'Tiếp tục' : 'Xóa tài khoản'}</Button></div>}>
    <Form id={id} onSubmit={event => void submit(event)} loading={busy} error={error}>
      {step === 'survey' ? <>
        <Combobox label="Vì sao bạn muốn xóa tài khoản?" value={reason} onChange={setReason} options={deletionReasons} placeholder="Chọn lý do phù hợp" />
        <Input label={reason === 'other' ? 'Lý do cụ thể' : 'Chia sẻ thêm (không bắt buộc)'} maxLength={1000} required={reason === 'other'} value={feedback} onChange={event => setFeedback(event.target.value)} helperText={`${feedback.length}/1000 ký tự`} placeholder="Điều gì chúng tôi có thể làm tốt hơn?" />
      </> : <>
        <AlertBanner variant="warning" title="Điều gì sẽ xảy ra?" message={<ul className="list-disc space-y-2 pl-5"><li>Bạn sẽ được đăng xuất trên mọi thiết bị và không thể đăng nhập bằng tài khoản này.</li><li>Thông báo đẩy sẽ được tắt trên các thiết bị đã đăng ký.</li><li>Thông tin giao dịch và lịch sử ký gửi vẫn được lưu để đối soát.</li></ul>} />
        <p className="text-sm text-muted">Cần hoàn tất lịch hẹn, hợp đồng và các khoản thanh toán trước khi xóa tài khoản.</p>
        <PasswordInput label="Mật khẩu hiện tại" autoComplete="current-password" required maxLength={70} value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
      </>}
    </Form>
  </Modal>;
}
