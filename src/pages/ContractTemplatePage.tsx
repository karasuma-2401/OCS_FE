import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AlertBanner, Button, Card, Combobox, ErrorState, Input, SkeletonLoading } from '@/components/shared';
import { ContractPageLayout } from '@/components/shop/ContractPageLayout';
import { getManagedTemplate, previewManagedTemplate, saveManagedTemplate, type ContractTemplate } from '@/api/contracts';
import { ContractTermsRichText } from '@/components/shop/ContractTermsRichText';
import { useAuth } from '@/context/AuthContext';
import { FileCog } from 'lucide-react';

const DEFAULT_TERMS_FALLBACK = `1. BÊN A cam kết bảo quản sản phẩm ký gửi của BÊN B trong điều kiện tốt nhất, phù hợp với tiêu chuẩn bảo quản hàng thời trang.
2. BÊN B cam kết các sản phẩm ký gửi thuộc quyền sở hữu hợp pháp của mình, có nguồn gốc xuất xứ rõ ràng và tình trạng đúng như mô tả.
3. Khi sản phẩm được bán thành công, BÊN A sẽ quyết toán và thanh toán cho BÊN B sau khi trừ tỷ lệ hoa hồng dịch vụ đã thỏa thuận trong hợp đồng.
4. Trường hợp hết hạn hợp đồng mà sản phẩm chưa bán được, hai bên sẽ xử lý theo hình thức đã thỏa thuận (Trả lại khách hàng hoặc Quyên góp theo chính sách bảo vệ môi trường).
5. Mọi tranh chấp phát sinh sẽ được hai bên ưu tiên giải quyết thông qua thương lượng trên tinh thần hợp tác và tôn trọng lẫn nhau.`;

const EXPIRY_HANDLING_OPTIONS = [
  { value: 'Return', label: 'Trả lại khách hàng khi hết hạn' },
  { value: 'Donate', label: 'Quyên góp từ thiện theo chính sách' },
];

const ContractPdfPreview = lazy(async () => ({ default: (await import('@/components/shop/ContractPdfPreview')).ContractPdfPreview }));

export function ContractTemplatePage() {
  const { hasRole } = useAuth();
  const canEdit = hasRole('Admin') || hasRole('Manager');

  const [template, setTemplate] = useState<ContractTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [retry, setRetry] = useState(0);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const previewUrlRef = useRef('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    getManagedTemplate()
      .then(data => {
        if (!active) return;
        setTemplate({
          ...data,
          title: data.title || 'HỢP ĐỒNG DỊCH VỤ KÝ GỬI THỜI TRANG',
          organizationName: data.organizationName || 'CỬA HÀNG OLD CLOTHES STORE (OCS)',
          headerText: data.headerText || 'Hôm nay, hai bên thống nhất ký kết hợp đồng dịch vụ ký gửi hàng hóa với các điều khoản cụ thể sau:',
          defaultTerms: data.defaultTerms || DEFAULT_TERMS_FALLBACK,
          footerText: data.footerText || 'Hợp đồng này được lập thành 02 bản có giá trị pháp lý như nhau, mỗi bên giữ 01 bản để thực hiện.',
          defaultTermDays: data.defaultTermDays ?? 60,
          defaultExpiryHandling: data.defaultExpiryHandling || 'Return',
        });
      })
      .catch(err => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Không thể tải cấu hình mẫu hợp đồng.';
        setError(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [retry]);

  useEffect(() => {
    if (!template) return;
    if (!template.title.trim() || !template.organizationName.trim() || !template.defaultTerms.trim() || template.defaultTerms.length > 5800) {
      setPreviewError('Hoàn thiện các trường bắt buộc và giữ điều khoản trong giới hạn 5.800 ký tự để xem PDF.');
      setPreviewLoading(false);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
      setPreviewUrl('');
      return;
    }
    let active = true;
    setPreviewLoading(true);
    setPreviewError('');
    const timer = window.setTimeout(() => {
      void previewManagedTemplate(template).then(blob => {
        if (!active) return;
        const nextUrl = URL.createObjectURL(blob);
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = nextUrl;
        setPreviewUrl(nextUrl);
      }).catch(err => {
        if (!active) return;
        setPreviewError(err instanceof Error ? err.message : 'Không thể tạo bản xem trước PDF.');
      }).finally(() => { if (active) setPreviewLoading(false); });
    }, 650);
    return () => { active = false; window.clearTimeout(timer); };
  }, [template]);

  useEffect(() => () => { if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !template) return;

    if (!template.title.trim()) {
      setError('Tiêu đề hợp đồng không được để trống.');
      return;
    }
    if (!template.organizationName.trim()) {
      setError('Tên đơn vị / cửa hàng không được để trống.');
      return;
    }
    if (!template.defaultTerms.trim() || template.defaultTerms.length > 5800) {
      setError('Điều khoản không được để trống và tối đa 5.800 ký tự.');
      return;
    }
    const termDays = Number(template.defaultTermDays);
    if (!Number.isInteger(termDays) || termDays < 1 || termDays > 60) {
      setError('Thời hạn ký gửi mặc định phải từ 1 đến 60 ngày.');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const saved = await saveManagedTemplate({
        ...template,
        defaultTermDays: termDays,
        defaultExpiryHandling: template.defaultExpiryHandling || 'Return',
      });
      setTemplate({
        ...saved,
        defaultTermDays: saved.defaultTermDays ?? template.defaultTermDays ?? 60,
        defaultExpiryHandling: saved.defaultExpiryHandling || template.defaultExpiryHandling || 'Return',
      });
      setSuccess('Đã lưu mẫu hợp đồng thành công! Mẫu này sẽ tự động áp dụng đồng nhất cho các hợp đồng tiếp nhận mới.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể lưu mẫu hợp đồng.';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ContractPageLayout
      title="Quản lý mẫu hợp đồng"
      description="Cấu hình tiêu đề, đơn vị, thời hạn và điều khoản mẫu hợp đồng duy nhất áp dụng trên toàn hệ thống."
      icon={<FileCog size={22} aria-hidden="true" />}
      backTo="/shop/contracts"
      backLabel="Quản lý hợp đồng"
    >
      <div className="space-y-5">
        {!canEdit && (
          <AlertBanner
            variant="warning"
            title="Chế độ xem chỉ đọc"
            description="Chỉ người quản lý (Manager / Admin) mới có quyền chỉnh sửa điều khoản và thông tin mẫu hợp đồng. Nhân viên chỉ xem cấu hình hiện hành."
          />
        )}

        {template && error && (
          <AlertBanner
            variant="error"
            description={error}
            onClose={() => setError('')}
          />
        )}

        {success && (
          <AlertBanner
            variant="success"
            description={success}
            onClose={() => setSuccess('')}
          />
        )}

        {loading ? (
          <Card className="!bg-white">
            <SkeletonLoading variant="detail" label="Đang tải mẫu hợp đồng..." />
          </Card>
        ) : !template ? (
          <ErrorState
            title="Không thể tải mẫu hợp đồng"
            description={error || 'Không thể tải cấu hình mẫu hợp đồng.'}
            onRetry={() => setRetry(value => value + 1)}
            className="!bg-white"
          />
        ) : (
          <div className="grid gap-6 2xl:grid-cols-12">
            {/* Form chỉnh sửa mẫu hợp đồng */}
            <form onSubmit={e => void handleSave(e)} className="space-y-4 2xl:col-span-4">
              <Card
                className="!bg-white"
                title="Thông tin cấu hình mẫu hợp đồng"
                description="Thiết lập các trường nội dung mẫu áp dụng cho tất cả các hợp đồng mới."
                actions={
                  canEdit && (
                    <Button
                      type="submit"
                      variant="primary"
                      loading={saving}
                      disabled={saving}
                    >
                      Lưu mẫu hợp đồng
                    </Button>
                  )
                }
              >
                <div className="space-y-4">
                  <Input
                    label="Tiêu đề hợp đồng *"
                    required
                    disabled={!canEdit || saving}
                    value={template.title}
                    onChange={e => setTemplate({ ...template, title: e.target.value })}
                    helperText="Ví dụ: HỢP ĐỒNG DỊCH VỤ KÝ GỬI THỜI TRANG"
                  />

                  <Input
                    label="Tên đơn vị / Cửa hàng (Bên A) *"
                    required
                    disabled={!canEdit || saving}
                    value={template.organizationName}
                    onChange={e => setTemplate({ ...template, organizationName: e.target.value })}
                    helperText="Ví dụ: CỬA HÀNG OLD CLOTHES STORE (OCS)"
                  />

                  <Input
                    label="Lời mở đầu / Căn cứ ký kết"
                    disabled={!canEdit || saving}
                    value={template.headerText}
                    onChange={e => setTemplate({ ...template, headerText: e.target.value })}
                    helperText="Đoạn văn mở đầu dưới phần thông tin cửa hàng"
                  />

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Thời hạn ký gửi mặc định (ngày) *"
                      type="number"
                      min={1}
                      max={60}
                      required
                      disabled={!canEdit || saving}
                      value={template.defaultTermDays || ''}
                      onChange={e => setTemplate({ ...template, defaultTermDays: Number(e.target.value) })}
                      helperText="Thời hạn hiệu lực tiêu chuẩn (tối đa 60 ngày)"
                    />

                    <Combobox
                      label="Phương thức hoàn trả mặc định *"
                      disabled={!canEdit || saving}
                      value={template.defaultExpiryHandling || 'Return'}
                      options={EXPIRY_HANDLING_OPTIONS}
                      onChange={value => setTemplate({ ...template, defaultExpiryHandling: value as 'Return' | 'Donate' })}
                    />
                  </div>

                  <div>
                    <label htmlFor="contract-default-terms" className="block text-xs font-semibold text-brand-ink">
                      Điều khoản hợp đồng mặc định *
                    </label>
                    <ContractTermsRichText value={template.defaultTerms} onChange={value => setTemplate(current => current ? { ...current, defaultTerms: value } : current)} disabled={!canEdit || saving} />
                    <p className="mt-1.5 text-xs text-muted">
                      Chọn đoạn chữ để in đậm, in nghiêng, gạch chân hoặc tạo danh sách. Nội dung này áp dụng cho hợp đồng mới. {template.defaultTerms.length.toLocaleString('vi-VN')} / 5.800 ký tự.
                    </p>
                  </div>

                  <Input
                    label="Lưu ý / Chân trang hợp đồng"
                    disabled={!canEdit || saving}
                    value={template.footerText}
                    onChange={e => setTemplate({ ...template, footerText: e.target.value })}
                    helperText="Ví dụ: Hợp đồng được lập thành 02 bản có giá trị pháp lý như nhau..."
                  />

                  {template.updatedAt && (
                    <p className="pt-2 text-right text-xs text-muted">
                      Cập nhật lần cuối: {new Date(template.updatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    </p>
                  )}
                </div>
              </Card>
            </form>

            <div className="min-w-0 2xl:col-span-8 2xl:self-start">
              <Card
                className="!bg-white"
                title="Xem trước PDF hợp đồng mẫu"
                description={previewLoading ? 'Đang cập nhật PDF theo nội dung vừa nhập…' : 'PDF được tạo từ chính mẫu hợp đồng hiện tại.'}
              >
                {previewError && <AlertBanner variant="error" description={previewError} className="mb-3" />}
                {previewUrl ? <Suspense fallback={<SkeletonLoading variant="detail" label="Đang hiển thị PDF…" />}><ContractPdfPreview url={previewUrl} /></Suspense>
                  : previewLoading ? <SkeletonLoading variant="detail" label="Đang tạo PDF xem trước…" /> : null}
              </Card>
            </div>
          </div>
        )}
      </div>
    </ContractPageLayout>
  );
}
