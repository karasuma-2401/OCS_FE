import { useEffect, useState, type FormEvent } from 'react';
import { Clock3, Plus } from 'lucide-react';
import { appointmentApi, type ManagedTimeSlot } from '@/api/appointmentApi';
import { parseProblemDetails } from '@/api/auth';
import { AlertBanner, Badge, Button, Card, Combobox, ErrorState, Input, Modal, SkeletonLoading, Table } from '@/components/shared';
import { ContractPageLayout } from '@/components/shop/ContractPageLayout';

type FormState = { startTime: string; endTime: string; maxCustomers: string; isActive: boolean };
const blank = (): FormState => ({ startTime: '', endTime: '', maxCustomers: '5', isActive: true });
const STATUS_OPTIONS = [
  { value: 'active', label: 'Đang áp dụng' },
  { value: 'inactive', label: 'Ngừng áp dụng' },
];

export function AppointmentSlotsPage() {
  const [slots, setSlots] = useState<ManagedTimeSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedTimeSlot | null>(null);
  const [form, setForm] = useState<FormState>(blank);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    appointmentApi.getManagedTimeSlots().then(data => { if (active) setSlots(data); })
      .catch(() => { if (active) setError('Không thể tải danh sách khung giờ.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);
  const openEditor = (slot: ManagedTimeSlot | null) => {
    setEditing(slot); setFormError('');
    setForm(slot ? { startTime: slot.startTime.slice(0, 5), endTime: slot.endTime.slice(0, 5), maxCustomers: String(slot.maxCustomers), isActive: slot.isActive } : blank());
    setOpen(true);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const maxCustomers = Number(form.maxCustomers);
    if (!form.startTime || !form.endTime || form.endTime <= form.startTime || !Number.isInteger(maxCustomers) || maxCustomers < 1 || maxCustomers > 200) {
      setFormError('Giờ kết thúc phải sau giờ bắt đầu. Số khách tối đa là số nguyên từ 1 đến 200.'); return;
    }
    setSaving(true); setFormError('');
    try {
      const request = { startTime: `${form.startTime}:00`, endTime: `${form.endTime}:00`, maxCustomers, isActive: form.isActive, expectedUpdatedAt: editing?.updatedAt ?? null };
      if (editing) await appointmentApi.updateTimeSlot(editing.id, request); else await appointmentApi.createTimeSlot(request);
      setOpen(false); setNotice(editing ? 'Đã cập nhật khung giờ.' : 'Đã thêm khung giờ.'); setRetry(value => value + 1);
    } catch (error) {
      const problem = parseProblemDetails(error);
      setFormError(problem.detail || problem.title || 'Không thể lưu khung giờ. Vui lòng thử lại.');
    } finally { setSaving(false); }
  };

  return <ContractPageLayout title="Quản lý khung giờ hẹn" description="Thiết lập giờ tiếp nhận và số khách tối đa cho mỗi khung giờ trong một ngày." icon={<Clock3 size={22} aria-hidden="true" />} headerActions={<Button startIcon={<Plus size={16} aria-hidden="true" />} onClick={() => openEditor(null)}>Thêm khung giờ</Button>} backTo="/shop/consignment" backLabel="Lịch hẹn và tiếp nhận">
    <div className="space-y-5">
      {notice && <AlertBanner variant="success" message={notice} onClose={() => setNotice('')} />}
      <Card className="!overflow-hidden !bg-white !p-0">
        <div className="border-b border-border px-4 py-5 sm:px-6">
          <h2 className="text-base font-bold text-brand-ink">Khung giờ tiếp nhận</h2>
          <p className="mt-0.5 text-xs text-text-secondary">{loading ? 'Đang tải khung giờ…' : `${slots.length} khung giờ · ${slots.filter(slot => slot.isActive).length} đang áp dụng`}</p>
        </div>
        {loading ? <SkeletonLoading variant="table" columns={4} label="Đang tải khung giờ..." /> : error ? <ErrorState title="Không thể tải khung giờ" description={error} onRetry={() => setRetry(value => value + 1)} className="!rounded-none !border-0 !bg-white" /> : <Table<ManagedTimeSlot>
          className="!rounded-none !border-0 !bg-white"
          data={slots}
          rowKey="id"
          emptyTitle="Chưa có khung giờ tiếp nhận"
          emptyMessage="Thêm khung giờ đầu tiên để khách có thể đặt lịch."
          columns={[
            { key: 'time', header: 'Khung giờ', render: slot => <div><p className="font-semibold text-brand-ink">{slot.startTime.slice(0, 5)} – {slot.endTime.slice(0, 5)}</p>{slot.hasAppointments && <p className="mt-1 text-xs text-text-secondary">Đã có lịch hẹn</p>}</div> },
            { key: 'capacity', header: 'Số khách tối đa / ngày', render: slot => <span className="tabular-nums">{slot.maxCustomers} khách</span> },
            { key: 'status', header: 'Trạng thái', render: slot => <Badge variant={slot.isActive ? 'success' : 'neutral'}>{slot.isActive ? 'Đang áp dụng' : 'Ngừng áp dụng'}</Badge> },
            { key: 'action', header: 'Thao tác', headerClassName: 'text-right', cellClassName: 'text-right', render: slot => <Button variant="outline" size="sm" onClick={() => openEditor(slot)}>Chỉnh sửa</Button> },
          ]}
        />}
        <p className="border-t border-border bg-surface-dashboard/50 px-4 py-3 text-xs leading-5 text-text-secondary sm:px-6">Ngừng áp dụng sẽ ẩn khung giờ khỏi lượt đặt mới; các lịch đã đặt vẫn được giữ. Với khung giờ đã có lịch, hãy tạo khung giờ mới nếu muốn thay đổi giờ bắt đầu hoặc kết thúc.</p>
      </Card>
    </div>
    <Modal open={open} onClose={() => { if (!saving) setOpen(false); }} title={editing ? 'Chỉnh sửa khung giờ' : 'Thêm khung giờ'} description="Số khách tối đa áp dụng riêng cho từng ngày." disabled={saving} error={formError || undefined} className="!overflow-hidden !rounded-card !bg-white [&>header]:!rounded-t-card" contentClassName="!bg-white" footerClassName="!bg-white" footer={<><Button variant="outline" onClick={() => setOpen(false)}>Hủy</Button><Button type="submit" form="slot-form" loading={saving}>Lưu khung giờ</Button></>}>
      <form id="slot-form" onSubmit={event => void submit(event)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2"><Input type="time" label="Giờ bắt đầu" required disabled={editing?.hasAppointments} value={form.startTime} onChange={event => setForm({ ...form, startTime: event.target.value })} /><Input type="time" label="Giờ kết thúc" required disabled={editing?.hasAppointments} value={form.endTime} onChange={event => setForm({ ...form, endTime: event.target.value })} /></div>
        {editing?.hasAppointments && <p className="text-xs leading-5 text-muted">Không thể đổi giờ vì đã có lịch hẹn sử dụng khung giờ này.</p>}
        <Input label="Số khách tối đa mỗi ngày" type="number" min={1} max={200} step={1} required value={form.maxCustomers} onChange={event => setForm({ ...form, maxCustomers: event.target.value })} />
        <Combobox label="Trạng thái" value={form.isActive ? 'active' : 'inactive'} options={STATUS_OPTIONS} onChange={value => setForm(current => ({ ...current, isActive: value === 'active' }))} />
      </form>
    </Modal>
  </ContractPageLayout>;
}
