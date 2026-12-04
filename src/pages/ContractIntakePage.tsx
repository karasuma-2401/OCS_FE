import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { appointmentApi } from '@/api/appointmentApi';
import { parseProblemDetails } from '@/api/auth';
import { loadContractPart } from '@/api/contractErrors';
import {
  createContract,
  previewContractWeb,
  getIntakeTemplate,
  findContractCustomer,
  getContractCustomer,
  getContractEmployee,
  getContractOptions,
  updateContractCustomer,
  type ContractCustomer,
  type ContractEmployee,
  type ContractImage,
  type ContractOptions,
  type ContractProduct,
  type ContractResponse,
  type ContractTemplate,
  type GuestCustomer,
} from '@/api/contracts';
import { ContractSignature } from '@/components/shop/ContractSignature';
import { ContractMoneyInput } from '@/components/shop/ContractMoneyInput';
import { prepareCameraPhoto } from '@/components/shop/contractCamera';
import { Camera, Check, Eye, FilePlus2, Images, Plus, Printer, RefreshCw, Search, Trash2, Undo2 } from 'lucide-react';
import { barcodeApi } from '@/api/barcode';
import { BarcodeSymbol } from '@/components/shop/BarcodeLabels';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Combobox,
  EmptyState,
  ErrorState,
  InlineError,
  Input,
  Modal,
  SkeletonLoading,
} from '@/components/shared';
import { ContractTermsSection } from '@/components/shop/ContractTermsSection';
import type { ContractTermsRequest } from '@/api/contractTerms';
import { ContractPageLayout } from '@/components/shop/ContractPageLayout';
import { useAuth } from '@/context/AuthContext';
import { UnifiedContractSheet } from '@/components/shop/UnifiedContractSheet';
import type { Appointment } from '@/types';

const fieldControlClass =
  'mt-1.5 w-full rounded-xl border border-border bg-surface-default px-3.5 py-2.5 text-sm text-ink focus:border-brand-pink-focus focus:outline-none focus:ring-2 focus:ring-brand-pink/25 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-muted';

const emptyGuest = (): GuestCustomer => ({
  fullName: '',
  phoneNumber: '',
  email: '',
  identityNumber: '',
  address: '',
  bankCode: '',
  bankAccountNumber: '',
  bankAccountHolderName: '',
});

const emptyProduct = (barcode: string): ContractProduct => ({
  name: '',
  barcode,
  size: '',
  description: '',
  conditionPercentage: 100,
  listedPrice: null,
  agreedCommissionRate: null,
  brandId: '',
  categoryId: '',
  storageLocationId: null,
  images: [],
});

const customerFields: { key: keyof GuestCustomer; label: string; type?: string; maxLength: number; required?: boolean }[] = [
  { key: 'fullName', label: 'Họ và tên', maxLength: 200, required: true },
  { key: 'phoneNumber', label: 'Số điện thoại', type: 'tel', maxLength: 10, required: true },
  { key: 'email', label: 'Email', type: 'email', maxLength: 254 },
  { key: 'identityNumber', label: 'CCCD / giấy tờ', maxLength: 20 },
  { key: 'address', label: 'Địa chỉ', maxLength: 500 },
  { key: 'bankCode', label: 'Mã ngân hàng', maxLength: 50 },
  { key: 'bankAccountNumber', label: 'Số tài khoản nhận tiền', maxLength: 50 },
  { key: 'bankAccountHolderName', label: 'Tên chủ tài khoản', maxLength: 200 },
];

const EXPIRY_OPTIONS = [
  { value: 'Return', label: 'Trả lại khách hàng' },
  { value: 'Donate', label: 'Quyên góp' },
];

export function ContractIntakePage() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const appointmentId = params.get('appointmentId') || '';
  const direct = params.get('direct') === '1' && !appointmentId;
  const permitted =
    hasPermission('appointments.staff.reception') &&
    hasPermission('customers.read') &&
    hasPermission('products.create') &&
    (direct || hasPermission('appointments.staff.read'));
  const canUpdateCustomer = hasPermission('customers.update');

  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [customer, setCustomer] = useState<ContractCustomer | null>(null);
  const [savedCustomer, setSavedCustomer] = useState<ContractCustomer | null>(null);
  const [employee, setEmployee] = useState<ContractEmployee | null>(null);
  const [updatingCustomer, setUpdatingCustomer] = useState(false);
  const [readingImages, setReadingImages] = useState(false);
  const [generatingBarcode, setGeneratingBarcode] = useState(false);
  const [imageError, setImageError] = useState<{ index: number; message: string } | null>(null);
  const [readingSignature, setReadingSignature] = useState(false);
  const [customerNotice, setCustomerNotice] = useState('');
  const [guest, setGuest] = useState<GuestCustomer>(emptyGuest);
  const [isGuest, setIsGuest] = useState(false);
  const [saveCustomer, setSaveCustomer] = useState(false);
  const [phone, setPhone] = useState('');
  const [options, setOptions] = useState<ContractOptions | null>(null);
  const [products, setProducts] = useState<ContractProduct[]>([]);
  const [signedAt, setSignedAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [expiryHandling, setExpiryHandling] = useState<'Return' | 'Donate'>('Return');
  const [template, setTemplate] = useState<ContractTemplate | null>(null);
  const [templateChanged, setTemplateChanged] = useState(false);
  const [signature, setSignature] = useState<ContractImage | null>(null);
  const [signatureNotice, setSignatureNotice] = useState('');
  const signatureRef = useRef(signature);
  signatureRef.current = signature;
  const agreementInitialized = useRef(false);

  const [requestId] = useState(() => {
    try {
      const existing = sessionStorage.getItem('ocs-direct-contract-draft');
      if (existing) return existing;
      const value = crypto.randomUUID();
      sessionStorage.setItem('ocs-direct-contract-draft', value);
      return value;
    } catch {
      return crypto.randomUUID();
    }
  });

  const [termsRequest, setTermsRequest] = useState<ContractTermsRequest | null>(null);
  const [termsReady, setTermsReady] = useState(false);
  const lastApprovedTerms = useRef('');
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [lookingUp, setLookingUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewTerms, setPreviewTerms] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<ContractResponse | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!agreementInitialized.current) {
      agreementInitialized.current = true;
      return;
    }
    if (signatureRef.current) {
      setSignature(null);
      setSignatureNotice('Thông tin hợp đồng đã thay đổi. Hãy xem lại và ký lại.');
    }
  }, [customer, guest, isGuest, saveCustomer, products, signedAt, endsAt, expiryHandling, template?.version, termsRequest?.id]);

  useEffect(() => {
    if (!permitted) {
      setLoading(false);
      return;
    }
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [catalog, selectedAppointment, currentEmployee, currentTemplate] = await Promise.all([
          loadContractPart('danh mục sản phẩm', getContractOptions()),
          appointmentId ? loadContractPart('lịch hẹn', appointmentApi.getById(appointmentId)) : Promise.resolve(null),
          loadContractPart('hồ sơ nhân viên', getContractEmployee()),
          loadContractPart('mẫu hợp đồng', getIntakeTemplate()),
        ]);
        const existing = selectedAppointment
          ? await loadContractPart('hồ sơ khách hàng', getContractCustomer(selectedAppointment.customerId))
          : null;
        if (alive) {
          setOptions(catalog);
          setAppointment(selectedAppointment);
          setCustomer(existing);
          setSavedCustomer(existing);
          setEmployee(currentEmployee);
          setTemplate(currentTemplate);
          if (currentTemplate) {
            const now = new Date();
            const pad = (n: number) => String(n).padStart(2, '0');
            const toLocal = (d: Date) =>
              `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
            const days = catalog.defaultTermDays ?? currentTemplate.defaultTermDays ?? 30;
            const ends = new Date(now.getTime() + days * 86400000);
            setSignedAt(cur => cur || toLocal(now));
            setEndsAt(cur => cur || toLocal(ends));
            if (currentTemplate.defaultExpiryHandling === 'Return' || currentTemplate.defaultExpiryHandling === 'Donate') {
              setExpiryHandling(currentTemplate.defaultExpiryHandling as 'Return' | 'Donate');
            }
          }
        }
      } catch (err) {
        if (alive) {
          setOptions(null);
          setAppointment(null);
          setError(err instanceof Error ? err.message : 'Không thể tải thông tin hợp đồng.');
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [appointmentId, permitted, loadAttempt]);

  if (!permitted) return <Navigate to="/unauthorized" replace />;

  const lookup = async () => {
    setError('');
    setCustomer(null);
    setIsGuest(false);
    setSaveCustomer(false);
    if (!/^0\d{9}$/.test(phone.trim())) {
      setError('Số điện thoại phải gồm 10 chữ số bắt đầu bằng 0.');
      return;
    }
    setLookingUp(true);
    try {
      const found = await findContractCustomer(phone.trim());
      setCustomer(found);
      setSavedCustomer(found);
    } catch (err) {
      const problem = parseProblemDetails(err);
      if (problem.status === 404) {
        setGuest({ ...emptyGuest(), phoneNumber: phone.trim() });
        setIsGuest(true);
      } else setError(problem.title || 'Không thể tra cứu khách hàng.');
    } finally {
      setLookingUp(false);
    }
  };

  const customerDirty = Boolean(
    customer && savedCustomer && customerFields.some(field => (customer[field.key] || '') !== (savedCustomer[field.key] || '')),
  );

  const updateCustomer = async () => {
    if (!customer || updatingCustomer) return;
    setError('');
    setCustomerNotice('');
    setUpdatingCustomer(true);
    try {
      const updated = await updateContractCustomer(customer);
      setCustomer(updated);
      setSavedCustomer(updated);
      setCustomerNotice('Đã cập nhật hồ sơ khách hàng.');
    } catch (err) {
      setError(parseProblemDetails(err).title || 'Không thể cập nhật hồ sơ khách hàng.');
    } finally {
      setUpdatingCustomer(false);
    }
  };

  const updateProduct = (index: number, values: Partial<ContractProduct>) =>
    setProducts(current => current.map((item, i) => (i === index ? { ...item, ...values } : item)));

  const addProduct = async () => {
    if (generatingBarcode || readingImages) return;
    setGeneratingBarcode(true);
    setError('');
    try {
      const barcode = await barcodeApi.generate();
      if (products.some(product => product.barcode === barcode)) {
        throw new Error('Mã sản phẩm bị trùng, vui lòng thử thêm lại.');
      }
      setProducts(current => [...current, emptyProduct(barcode)]);
    } catch (err) {
      setError(parseProblemDetails(err).title || 'Không thể tạo mã sản phẩm. Vui lòng thử lại.');
    } finally {
      setGeneratingBarcode(false);
    }
  };

  const regenerateBarcode = async (index: number) => {
    if (generatingBarcode || readingImages) return;
    setGeneratingBarcode(true);
    setError('');
    try {
      const barcode = await barcodeApi.generate();
      if (products.some(product => product.barcode === barcode)) {
        throw new Error('Mã sản phẩm bị trùng, vui lòng thử lại.');
      }
      updateProduct(index, { barcode });
    } catch {
      setError('Không thể tạo mã mới. Vui lòng thử lại.');
    } finally {
      setGeneratingBarcode(false);
    }
  };

  const addImages = async (index: number, files: File[], fromCamera = false) => {
    if (!files.length || readingImages) return;
    setImageError(null);
    const current = products[index];
    const existingBytes = products
      .flatMap(item => item.images)
      .reduce((sum, image) => sum + Math.floor((image.data.length * 3) / 4), 0);
    if (current.images.length + files.length > 5) {
      setImageError({ index, message: 'Mỗi sản phẩm chỉ được có tối đa 5 ảnh.' });
      return;
    }
    setReadingImages(true);
    try {
      const prepared = fromCamera ? await Promise.all(files.map(prepareCameraPhoto)) : files;
      if (
        prepared.some(file => !['image/jpeg', 'image/png'].includes(file.type) || file.size > 2 * 1024 * 1024 || file.size === 0) ||
        existingBytes + prepared.reduce((sum, file) => sum + file.size, 0) > 8 * 1024 * 1024
      ) {
        throw new Error('Chỉ chọn JPEG/PNG, tối đa 2 MB mỗi ảnh và 8 MB tổng cộng.');
      }
      const images = await Promise.all(
        prepared.map(
          file =>
            new Promise<{ contentType: string; data: string }>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () =>
                typeof reader.result === 'string'
                  ? resolve({ contentType: file.type, data: reader.result.split(',')[1] })
                  : reject(new Error('read'));
              reader.onerror = () => reject(new Error('read'));
              reader.readAsDataURL(file);
            }),
        ),
      );
      setProducts(currentProducts =>
        currentProducts.map((item, i) => (i === index ? { ...item, images: [...item.images, ...images] } : item)),
      );
    } catch (err) {
      setImageError({ index, message: err instanceof Error ? err.message : 'Không thể đọc ảnh. Vui lòng chọn lại.' });
    } finally {
      setReadingImages(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const isPreview = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'preview';
    if (
      saving ||
      generatingBarcode ||
      readingImages ||
      readingSignature ||
      updatingCustomer ||
      !termsReady ||
      termsRequest?.status === 'Pending' ||
      (!customer && !isGuest)
    ) {
      return;
    }
    if (!isPreview && termsRequest?.status === 'Approved' && !signature) {
      setError('Khách cần ký lại sau khi điều khoản riêng được duyệt.');
      return;
    }
    const start = new Date(signedAt);
    const end = new Date(endsAt);
    if (!signedAt || !endsAt || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      setError('Ngày kết thúc phải sau ngày ký.');
      return;
    }
    if (isGuest && !/^0\d{9}$/.test(guest.phoneNumber)) {
      setError('Số điện thoại phải gồm 10 chữ số bắt đầu bằng 0.');
      return;
    }
    const data = customer || guest;
    const bank = [data.bankCode, data.bankAccountNumber, data.bankAccountHolderName];
    if (bank.some(x => x?.trim()) && bank.some(x => !x?.trim())) {
      setError('Vui lòng nhập đủ ba thông tin tài khoản nhận tiền.');
      return;
    }
    if (
      products.some(
        p =>
          !p.name.trim() ||
          !p.size.trim() ||
          !p.categoryId ||
          !p.brandId ||
          p.listedPrice === null ||
          p.agreedCommissionRate === null,
      )
    ) {
      setError('Vui lòng nhập đầy đủ danh mục, thương hiệu, kích thước, giá bán và hoa hồng cho từng sản phẩm.');
      return;
    }

    setError('');
    setSaving(true);
    setPreviewing(isPreview);
    try {
      const customerDetails = customer
        ? {
            email: customer.email || '',
            identityNumber: customer.identityNumber || '',
            address: customer.address || '',
            bankCode: customer.bankCode || '',
            bankAccountNumber: customer.bankAccountNumber || '',
            bankAccountHolderName: customer.bankAccountHolderName || '',
          }
        : undefined;
      const request = {
        ...(appointmentId
          ? { appointmentId }
          : customer
            ? { customerId: customer.id, requestId }
            : { guest: { ...guest, email: guest.email || '' }, saveCustomer, requestId }),
        customerDetails,
        signedAt: start.toISOString(),
        endsAt: end.toISOString(),
        expiryHandling,
        earlyWithdrawalFeeRate: options?.defaultEarlyWithdrawalFeeRate ?? null,
        products,
        templateVersion: template?.version,
        termsRequestId: termsRequest?.status === 'Approved' ? termsRequest.id : undefined,
        signature: signature || undefined,
      };
      if (isPreview) {
        const terms = await previewContractWeb(request);
        if (mounted.current) setPreviewTerms(terms);
        return;
      }
      const result = await createContract(request);
      setCreated(result);
      if (!appointmentId) {
        try {
          sessionStorage.removeItem('ocs-direct-contract-draft');
        } catch {
          /* Storage can be unavailable. */
        }
      }
      navigate(`/shop/contracts/${result.id}`, { replace: true });
    } catch (err) {
      const problem = parseProblemDetails(err);
      if (problem.code === 'CONTRACT_TEMPLATE.CHANGED') setTemplateChanged(true);
      setError(
        problem.detail ||
          problem.title ||
          (isPreview ? 'Không thể xem trước hợp đồng.' : 'Không thể tạo hợp đồng.'),
      );
    } finally {
      setSaving(false);
      setPreviewing(false);
    }
  };

  const formActionDisabled =
    saving ||
    generatingBarcode ||
    readingImages ||
    readingSignature ||
    updatingCustomer ||
    !termsReady ||
    termsRequest?.status === 'Pending' ||
    (!customer && !isGuest);

  return (
    <ContractPageLayout
      title="Lập hợp đồng ký gửi"
      description="Nhập thông tin, xem trước hợp đồng và xác nhận chữ ký của khách hàng."
      icon={<FilePlus2 size={22} aria-hidden="true" />}
      backTo="/shop/consignment"
      backLabel="Tiếp nhận ký gửi"
    >
      <div className="w-full">
        {created ? (
          <Card className="!bg-white" title="Đã tạo hợp đồng">
            <AlertBanner
              variant="success"
              title="Tạo hợp đồng thành công"
              description={`Mã hợp đồng: ${created.contractNumber}`}
              action={{ label: 'Về danh sách tiếp nhận', onClick: () => navigate('/shop/consignment') }}
            />
          </Card>
        ) : loading ? (
          <Card className="!bg-white">
            <SkeletonLoading variant="detail" label="Đang tải thông tin lập hợp đồng..." />
          </Card>
        ) : !options || (!direct && !appointment) ? (
          <ErrorState
            title="Không thể mở trang lập hợp đồng"
            description={error || 'Vui lòng chọn lịch hẹn hoặc tiếp nhận khách trực tiếp.'}
            onRetry={error ? () => setLoadAttempt(value => value + 1) : undefined}
            className="!bg-white"
          />
        ) : (
          <Card className="!bg-white">
            {employee && (
              <section className="mb-6 rounded-xl border border-border bg-brand-pink-surface/40 p-4">
                <h2 className="text-sm font-bold text-brand-ink">Nhân viên lập hợp đồng</h2>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <dt className="text-xs text-muted">Họ và tên</dt>
                    <dd className="mt-0.5 font-semibold text-ink">{employee.fullName || 'Chưa cập nhật'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Chức vụ</dt>
                    <dd className="mt-0.5 font-semibold text-ink">{employee.jobTitle || 'Chưa cập nhật'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Số điện thoại</dt>
                    <dd className="mt-0.5 font-mono text-ink">{employee.phoneNumber || 'Chưa cập nhật'}</dd>
                  </div>
                </dl>
              </section>
            )}

            {direct && (
              <div className="mb-6 rounded-xl border border-border bg-surface-dashboard/60 p-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="w-full max-w-xs">
                    <Input
                      id="lookup-phone"
                      label="Tra cứu khách theo số điện thoại"
                      placeholder="Nhập 10 chữ số (bắt đầu bằng 0)"
                      value={phone}
                      disabled={lookingUp || updatingCustomer || saving}
                      maxLength={10}
                      type="tel"
                      startAdornment={<Search size={16} aria-hidden="true" />}
                      onChange={e => {
                        setPhone(e.target.value);
                        setCustomer(null);
                        setIsGuest(false);
                        setSaveCustomer(false);
                      }}
                    />
                  </div>
                  <Button
                    variant="primary"
                    loading={lookingUp}
                    loadingText="Đang tìm..."
                    disabled={updatingCustomer || saving}
                    onClick={() => void lookup()}
                  >
                    Tra cứu
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted">
                  Nếu chưa có hồ sơ, nhập thông tin khách vãng lai bên dưới.
                </p>
              </div>
            )}

            {appointment && (
              <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-dashboard/60 px-4 py-3 text-xs text-text-secondary">
                <span>
                  Lịch hẹn: <strong className="font-mono font-bold text-brand-highlight">{appointment.trackingNumber || '—'}</strong>
                </span>
                <span>·</span>
                <span>
                  Số món dự kiến: <strong className="font-semibold text-brand-ink">{appointment.estimatedItemCount}</strong>
                </span>
              </div>
            )}

            {appointment && appointment.status !== 'CheckedIn' ? (
              <AlertBanner
                variant="warning"
                title="Chưa tiếp nhận lịch hẹn"
                description="Lịch hẹn cần được tiếp nhận (Check-in) trước khi lập hợp đồng."
              />
            ) : (
              <form onSubmit={event => void submit(event)}>
                <fieldset disabled={saving} className="space-y-8">
                  <section className="space-y-4">
                    <div>
                      <h2 className="text-base font-bold text-brand-ink">Thông tin khách hàng và nhận tiền</h2>
                      <p className="mt-0.5 text-xs text-muted">
                        {!customer && !isGuest
                          ? 'Tra cứu số điện thoại khách hàng để bắt đầu nhập hợp đồng.'
                          : customer
                            ? 'Họ tên và số điện thoại được khóa. Những thay đổi khác sẽ lưu cùng hợp đồng; dùng nút cập nhật nếu muốn lưu vào hồ sơ khách.'
                            : 'Khách vãng lai: nhập thông tin để ghi nhận trên hợp đồng.'}
                      </p>
                    </div>

                    {(customer || isGuest) && (
                      <>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {customerFields.map(field => (
                            <Input
                              key={field.key}
                              label={`${field.label}${field.required && !customer ? ' *' : ''}`}
                              type={field.type || 'text'}
                              maxLength={field.maxLength}
                              required={!customer && field.required}
                              disabled={
                                saving ||
                                updatingCustomer ||
                                Boolean(customer && (field.key === 'fullName' || field.key === 'phoneNumber'))
                              }
                              value={(customer ? customer[field.key] : guest[field.key]) || ''}
                              onChange={e => {
                                const value = e.target.value;
                                if (customer) {
                                  setCustomer(current => (current ? { ...current, [field.key]: value } : null));
                                  setCustomerNotice('');
                                } else {
                                  setGuest(current => ({ ...current, [field.key]: value }));
                                }
                              }}
                            />
                          ))}
                        </div>

                        {customer && canUpdateCustomer && (
                          <div className="space-y-2 pt-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <Button
                                variant="outline"
                                size="sm"
                                loading={updatingCustomer}
                                loadingText="Đang cập nhật..."
                                disabled={!customerDirty}
                                onClick={() => void updateCustomer()}
                              >
                                Cập nhật thông tin khách hàng
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={!customerDirty || updatingCustomer}
                                onClick={() => setCustomer(savedCustomer)}
                                startIcon={<Undo2 size={14} aria-hidden="true" />}
                              >
                                Hoàn tác
                              </Button>
                              {customerNotice && <Badge variant="success">{customerNotice}</Badge>}
                            </div>
                            <p className="text-xs text-muted">
                              Đổi email đăng nhập sẽ thu hồi phiên hiện tại của khách và yêu cầu kích hoạt lại.
                            </p>
                          </div>
                        )}

                        {isGuest && (
                          <div className="space-y-2 pt-1">
                            <Button
                              variant={saveCustomer ? 'secondary' : 'outline'}
                              size="sm"
                              onClick={() => setSaveCustomer(value => !value)}
                              startIcon={saveCustomer ? <Check size={14} aria-hidden="true" /> : undefined}
                            >
                              {saveCustomer ? 'Đã chọn lưu thông tin khách hàng' : 'Lưu thông tin khách hàng (không bắt buộc)'}
                            </Button>
                            <p className="text-xs text-muted">
                              {saveCustomer
                                ? 'Hồ sơ khách sẽ được lưu khi tạo hợp đồng; chưa tạo thông tin đăng nhập.'
                                : 'Thông tin chỉ được lưu cùng hợp đồng.'}
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </section>

                  <section className="space-y-4 border-t border-border pt-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-brand-ink">Danh sách sản phẩm</h2>
                        <p className="mt-0.5 text-xs text-muted">
                          Sản phẩm mới ở trạng thái chờ xử lý, chưa tự đưa lên bán.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        loading={generatingBarcode}
                        loadingText="Đang tạo mã..."
                        disabled={readingImages}
                        onClick={() => void addProduct()}
                        startIcon={<Plus size={15} aria-hidden="true" />}
                      >
                        Thêm sản phẩm
                      </Button>
                    </div>

                    {!products.length ? (
                      <EmptyState
                        title="Chưa có sản phẩm nào"
                        description="Chọn “Thêm sản phẩm” để cấp barcode và nhập thông tin món đồ ký gửi."
                        className="!bg-surface-dashboard/40 py-8 shadow-none"
                      />
                    ) : (
                      <div className="space-y-4">
                        {products.map((item, index) => {
                          const brandRate = options.brands.find(x => x.id === item.brandId)?.commissionRate;
                          return (
                            <div key={index} className="rounded-xl border border-border bg-surface-default p-4 sm:p-5">
                              <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-3">
                                <div className="flex items-center gap-2">
                                  <Badge variant="brand">Sản phẩm {index + 1}</Badge>
                                  <span className="font-mono text-xs font-semibold text-muted">{item.barcode}</span>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={readingImages || generatingBarcode}
                                  className="!text-state-danger hover:!bg-state-danger-soft"
                                  onClick={() => {
                                    setImageError(null);
                                    setProducts(current => current.filter((_, i) => i !== index));
                                  }}
                                  startIcon={<Trash2 size={14} aria-hidden="true" />}
                                >
                                  Xóa
                                </Button>
                              </div>

                              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                <Input
                                  label="Tên sản phẩm *"
                                  required
                                  maxLength={200}
                                  value={item.name}
                                  onChange={e => updateProduct(index, { name: e.target.value })}
                                />

                                <div>
                                  <Input label="Mã / barcode" disabled value={item.barcode} />
                                  <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <BarcodeSymbol
                                      value={item.barcode}
                                      className="h-11 w-full max-w-[220px] rounded-lg border border-border/70 bg-white px-2"
                                    />
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      disabled={generatingBarcode || readingImages}
                                      onClick={() => void regenerateBarcode(index)}
                                      startIcon={<RefreshCw size={13} aria-hidden="true" />}
                                    >
                                      Tạo mã khác
                                    </Button>
                                  </div>
                                </div>

                                <Input
                                  label="Kích thước *"
                                  required
                                  maxLength={30}
                                  value={item.size}
                                  onChange={e => updateProduct(index, { size: e.target.value })}
                                />

                                <Combobox
                                  label="Danh mục *"
                                  placeholder="Chọn danh mục"
                                  value={item.categoryId}
                                  options={options.categories.map(x => ({ value: x.id, label: x.name }))}
                                  onChange={val => updateProduct(index, { categoryId: val })}
                                />

                                <Combobox
                                  label="Thương hiệu *"
                                  placeholder="Chọn thương hiệu"
                                  value={item.brandId}
                                  options={options.brands.map(x => ({ value: x.id, label: x.name }))}
                                  onChange={val =>
                                    updateProduct(index, {
                                      brandId: val,
                                      agreedCommissionRate: options.brands.find(x => x.id === val)?.commissionRate ?? null,
                                    })
                                  }
                                />

                                <Input
                                  label="Hoa hồng thỏa thuận (%) *"
                                  required
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.01"
                                  value={item.agreedCommissionRate ?? ''}
                                  onChange={e =>
                                    updateProduct(index, {
                                      agreedCommissionRate: e.target.value === '' ? null : Number(e.target.value),
                                    })
                                  }
                                  helperText={`Gợi ý theo thương hiệu: ${item.brandId ? `${brandRate ?? '—'}%` : '—'}. Có thể điều chỉnh theo thỏa thuận.`}
                                />

                                <Input
                                  label="Độ mới (%) *"
                                  required
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="1"
                                  value={item.conditionPercentage}
                                  onChange={e => updateProduct(index, { conditionPercentage: Number(e.target.value) })}
                                />

                                <div>
                                  <label className="block text-xs font-semibold text-brand-ink">
                                    Giá bán thỏa thuận (đ) *
                                    <ContractMoneyInput
                                      className={fieldControlClass}
                                      value={item.listedPrice}
                                      onChange={listedPrice => updateProduct(index, { listedPrice })}
                                    />
                                  </label>
                                  <p className="mt-1 text-xs text-muted">
                                    Nhập số tiền bằng đồng; dấu phân cách được thêm tự động.
                                  </p>
                                </div>

                                <Combobox
                                  label="Vị trí kho"
                                  value={item.storageLocationId || ''}
                                  options={[
                                    { value: '', label: 'Chưa xếp kho' },
                                    ...options.locations.map(x => ({ value: x.id, label: x.name })),
                                  ]}
                                  onChange={val => updateProduct(index, { storageLocationId: val || null })}
                                />

                                <label className="block text-xs font-semibold text-brand-ink sm:col-span-2 lg:col-span-3">
                                  Mô tả tình trạng
                                  <textarea
                                    rows={2}
                                    maxLength={2000}
                                    className={fieldControlClass}
                                    value={item.description}
                                    onChange={e => updateProduct(index, { description: e.target.value })}
                                  />
                                </label>
                              </div>

                              <div className="mt-4 border-t border-border/60 pt-4">
                                <p className="text-xs font-semibold text-brand-ink">Ảnh sản phẩm</p>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-1.5 text-xs font-bold text-brand-ink transition hover:border-brand-pink hover:bg-brand-pink-surface focus-within:outline-2 focus-within:outline-brand-pink-focus has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55">
                                    <Camera size={15} aria-hidden="true" />
                                    <span>Chụp ảnh</span>
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png"
                                      capture="environment"
                                      disabled={readingImages || item.images.length >= 5}
                                      className="sr-only"
                                      onChange={e => {
                                        const files = Array.from(e.currentTarget.files || []);
                                        e.currentTarget.value = '';
                                        void addImages(index, files, true);
                                      }}
                                    />
                                  </label>
                                  <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-1.5 text-xs font-bold text-brand-ink transition hover:border-brand-pink hover:bg-brand-pink-surface focus-within:outline-2 focus-within:outline-brand-pink-focus has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55">
                                    <Images size={15} aria-hidden="true" />
                                    <span>Chọn ảnh</span>
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png"
                                      multiple
                                      disabled={readingImages || item.images.length >= 5}
                                      className="sr-only"
                                      onChange={e => {
                                        const files = Array.from(e.currentTarget.files || []);
                                        e.currentTarget.value = '';
                                        void addImages(index, files);
                                      }}
                                    />
                                  </label>
                                </div>
                                <p className="mt-1.5 text-xs text-muted">
                                  Tối đa 5 ảnh/món, 2 MB/ảnh và 8 MB tổng cộng. Ảnh chụp được tự giảm dung lượng; ảnh đầu tiên là ảnh bìa.
                                </p>
                                {imageError?.index === index && <InlineError>{imageError.message}</InlineError>}
                                {item.images.length > 0 && (
                                  <div className="mt-3 flex flex-wrap gap-3">
                                    {item.images.map((image, imageIndex) => (
                                      <div key={imageIndex} className="w-24">
                                        <img
                                          className="h-24 w-24 rounded-lg border border-border object-cover"
                                          src={`data:${image.contentType};base64,${image.data}`}
                                          alt={`Ảnh sản phẩm ${index + 1}, ảnh ${imageIndex + 1}`}
                                        />
                                        <button
                                          type="button"
                                          disabled={readingImages}
                                          className="mt-1 text-xs font-semibold text-state-danger hover:underline disabled:opacity-50"
                                          onClick={() =>
                                            updateProduct(index, {
                                              images: item.images.filter((_, i) => i !== imageIndex),
                                            })
                                          }
                                        >
                                          Xóa ảnh {imageIndex + 1}
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  <section className="space-y-4 border-t border-border pt-6">
                    <div>
                      <h2 className="text-base font-bold text-brand-ink">Thời hạn hợp đồng</h2>
                      <p className="mt-0.5 text-xs text-muted">
                        Phí rút hàng sớm bằng giá niêm yết nhân với tỷ lệ phí rút sớm ({options?.defaultEarlyWithdrawalFeeRate ?? 10}%) được áp dụng trên hợp đồng.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <label className="block text-xs font-semibold text-brand-ink">
                        Ngày và giờ ký *
                        <input
                          required
                          type="datetime-local"
                          className={fieldControlClass}
                          value={signedAt}
                          onChange={e => setSignedAt(e.target.value)}
                        />
                      </label>
                      <label className="block text-xs font-semibold text-brand-ink">
                        Ngày và giờ kết thúc *
                        <input
                          required
                          type="datetime-local"
                          className={fieldControlClass}
                          value={endsAt}
                          onChange={e => setEndsAt(e.target.value)}
                        />
                      </label>
                      <Combobox
                        label="Xử lý khi hết hạn *"
                        value={expiryHandling}
                        options={EXPIRY_OPTIONS}
                        onChange={val => setExpiryHandling(val as 'Return' | 'Donate')}
                      />
                    </div>
                  </section>

                  <ContractTermsSection
                    draftKey={appointmentId || requestId}
                    customerPhone={(customer ? customer.phoneNumber : guest.phoneNumber) || ''}
                    onChange={(item, ready) => {
                      setTermsRequest(item);
                      setTermsReady(ready);
                      if (item?.status === 'Approved' && lastApprovedTerms.current !== item.id) {
                        lastApprovedTerms.current = item.id;
                        if (signatureRef.current) {
                          setSignatureNotice('Điều khoản đã thay đổi. Hãy xem lại và ký lại.');
                        }
                        setSignature(null);
                      }
                    }}
                  />

                  {templateChanged && (
                    <AlertBanner
                      variant="warning"
                      title="Mẫu hợp đồng đã thay đổi"
                      description="Mẫu hợp đồng của cửa hàng vừa được cập nhật. Vui lòng tải mẫu mới và xem lại trước khi tạo."
                      action={{
                        label: 'Tải mẫu mới',
                        onClick: () => {
                          void getIntakeTemplate()
                            .then(next => {
                              setTemplate(next);
                              setTemplateChanged(false);
                              setError('Đã tải mẫu mới, hãy xem lại hợp đồng trước khi tạo.');
                            })
                            .catch(() => setError('Không thể tải mẫu mới.'));
                        },
                      }}
                    />
                  )}

                  <div className="border-t border-border pt-6">
                    <ContractSignature
                      value={signature}
                      onChange={value => {
                        setSignature(value);
                        if (value) setSignatureNotice('');
                      }}
                      disabled={saving || readingSignature}
                      onReadingChange={setReadingSignature}
                    />
                  </div>

                  {signatureNotice && (
                    <AlertBanner
                      variant="warning"
                      compact
                      description={signatureNotice}
                      onClose={() => setSignatureNotice('')}
                    />
                  )}

                  {error && (
                    <AlertBanner
                      variant="error"
                      description={error}
                      onClose={() => setError('')}
                    />
                  )}

                  <div className="flex flex-wrap justify-end gap-2.5 border-t border-border pt-5">
                    <Button variant="outline" onClick={() => navigate('/shop/consignment')}>
                      Hủy
                    </Button>
                    <Button
                      type="submit"
                      value="preview"
                      variant="outline"
                      loading={saving && previewing}
                      loadingText="Đang tải xem trước..."
                      disabled={formActionDisabled}
                      startIcon={<Eye size={16} aria-hidden="true" />}
                    >
                      Xem trước hợp đồng
                    </Button>
                    <Button
                      type="submit"
                      value="create"
                      variant="primary"
                      loading={(saving && !previewing) || readingSignature}
                      loadingText={readingSignature ? 'Đang đọc chữ ký...' : 'Đang tạo...'}
                      disabled={formActionDisabled}
                    >
                      Tạo hợp đồng
                    </Button>
                  </div>
                </fieldset>
              </form>
            )}
          </Card>
        )}

        <Modal
          open={previewTerms !== null}
          onClose={() => setPreviewTerms(null)}
          title="Xem trước hợp đồng"
          description="Bản xem trước trực tiếp trên giao diện web chưa lưu vào hệ thống."
          className="max-w-4xl"
          footer={
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <Button
                variant="outline"
                onClick={() => window.print()}
                startIcon={<Printer size={16} aria-hidden="true" />}
              >
                In bản xem trước
              </Button>
              <Button variant="primary" onClick={() => setPreviewTerms(null)}>
                Quay lại ký / chỉnh sửa
              </Button>
            </div>
          }
        >
          {previewTerms !== null && (
            <UnifiedContractSheet
              printableId="contract-preview-sheet"
              isDraftPreview
              title={template?.title}
              organizationName={template?.organizationName}
              headerText={template?.headerText}
              footerText={template?.footerText}
              signedAt={signedAt}
              endsAt={endsAt}
              expiryHandling={expiryHandling}
              employeeName={employee?.fullName}
              employeeTitle={employee?.jobTitle}
              employeePhone={employee?.phoneNumber}
              customerName={(customer || guest).fullName}
              customerPhone={(customer || guest).phoneNumber}
              customerEmail={(customer || guest).email}
              customerIdentity={(customer || guest).identityNumber}
              customerAddress={(customer || guest).address}
              bankCode={(customer || guest).bankCode}
              bankAccountNumber={(customer || guest).bankAccountNumber}
              bankAccountHolderName={(customer || guest).bankAccountHolderName}
              products={products.map(p => ({
                ...p,
                listedPrice: p.listedPrice ?? 0,
                brandName: options?.brands.find(b => b.id === p.brandId)?.name,
                categoryName: options?.categories.find(c => c.id === p.categoryId)?.name,
              }))}
              terms={previewTerms}
              signatureDataUrl={signature ? `data:${signature.contentType};base64,${signature.data}` : null}
            />
          )}
        </Modal>
      </div>
    </ContractPageLayout>
  );
}
