import React, { useState, useMemo, useRef } from 'react';
import { findContractCustomer, getContractCustomer, updateContractCustomer, type ContractCustomer, type ContractImage } from '@/api/contracts';
import { storageApi } from '@/api/storageApi';
import { systemConfigApi, type CommissionTierRates } from '@/api/systemConfig';
import { parseProblemDetails } from '@/api/auth';
import { useAuth } from '@/context/AuthContext';
import { Badge, Button, Card, Combobox, Input, Modal, Select } from '@/components/shared';
import { ContractSignature } from '@/components/shop/ContractSignature';
import { SafeMoneyInput, validReceptionPrice } from '@/components/shop/ContractMoneyInput';
import { UnifiedContractSheet } from '@/components/shop/UnifiedContractSheet';
import { ReceptionIntakeTabs } from './ReceptionIntakeTabs';
import {
  X,
  FileText,
  Package,
  Tag,
  Coins,
  Receipt,
  Save,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Plus,
  Pencil,
  Trash2,
  Camera,
  UploadCloud,
} from 'lucide-react';
import type {
  Appointment,
  ReceptionContractResult,
} from '@/types';
import { ItemPhotoModal } from './ItemPhotoModal';
import { ReceptionPrintModal, BUYOUT_RECEPTION_TERMS } from './ReceptionPrintModal';
import {
  DEFAULT_BRANDS,
  COMMON_MATERIALS,
  COMMON_SIZES,
  consignmentApi,
  getTierDefaultCommissionRate,
  type CategoryOption,
  type BrandOption,
  type ReceptionTemplate,
  type ReceptionDraft,
} from '@/api/consignmentApi';

const DEFAULT_RECEPTION_TEMPLATE: ReceptionTemplate = {
  title: 'HỢP ĐỒNG DỊCH VỤ KÝ GỬI THỜI TRANG',
  organizationName: 'Cửa hàng Old Clothes Store (OCS)',
  headerText: 'Chuỗi Cửa Hàng & Ký Gửi Thời Trang Tuyển Chọn',
  footerText: 'Hợp đồng này được lập thành 02 bản có giá trị pháp lý như nhau.',
  defaultTerms: '1. Bên A nhận giữ và bán hộ hàng hóa theo giá niêm yết đã thỏa thuận.\n2. Phí dịch vụ (hoa hồng) được trừ trực tiếp khi sản phẩm bán thành công.\n3. Khi hết hạn hợp đồng, sản phẩm chưa bán sẽ được xử lý theo thỏa thuận đã cam kết.',
  version: '00000000-0000-0000-0000-000000000000',
};

type CustomerExtra = { identityNumber: string; address: string; bankCode: string; bankAccountNumber: string; bankAccountHolderName: string };
const emptyExtra = (): CustomerExtra => ({ identityNumber: '', address: '', bankCode: '', bankAccountNumber: '', bankAccountHolderName: '' });
const extraFields = [['identityNumber', 'CCCD'], ['address', 'Địa chỉ'], ['bankCode', 'Ngân hàng'], ['bankAccountNumber', 'Số tài khoản'], ['bankAccountHolderName', 'Chủ tài khoản']] as const;
export interface ConsignmentItemRow {
  id: string;
  name: string;
  size: string;
  material?: string;
  description?: string;
  category: string;
  categoryId: string;
  brandId: string;
  brand?: string;
  brandTier?: string;
  commissionRate?: number;
  condition: string;
  conditionPercent: number;
  listedPrice: number;
  customerPayout: number;
  images?: string[];
}

export interface ItemFormState {
  name: string;
  brandId: string;
  brand: string;
  categoryId: string;
  category: string;
  size: string;
  material: string;
  description: string;
  conditionPercent: number;
  conditionPercentInput: string;
  listedPrice: number;
  commissionRate?: number;
  commissionRateInput: string;
  images: string[];
}

const capitalizeFirstLetter = (value: string) => {
  if (!value) return value;
  const match = value.match(/^(\s*)(.*)$/s);
  if (!match || !match[2]) return value;
  const [, leadingSpaces, rest] = match;
  const [firstChar, ...tail] = Array.from(rest);
  return `${leadingSpaces}${firstChar.toLocaleUpperCase('vi-VN')}${tail.join('')}`;
};

const emptyItemForm = (defaultRate = 20): ItemFormState => ({
  name: '',
  brandId: '',
  brand: '',
  categoryId: '',
  category: '',
  size: '',
  material: '',
  description: '',
  conditionPercent: 100,
  conditionPercentInput: '100',
  listedPrice: 0,
  commissionRate: defaultRate,
  commissionRateInput: String(defaultRate),
  images: [],
});

interface ConsignmentReceptionModalProps {
  open: boolean;
  onClose: () => void;
  initialAppointment?: Appointment | null;
  onSuccess: (result: ReceptionContractResult) => void;
  embedded?: boolean;
  onBuyout?: () => void;
  canBuyout?: boolean;
}

export const ConsignmentReceptionModal: React.FC<ConsignmentReceptionModalProps> = ({
  open,
  onClose,
  initialAppointment,
  onSuccess,
  embedded = false,
  onBuyout,
  canBuyout = true,
}) => {
  const { user, hasPermission, hasRole } = useAuth();
  const canUpdateCustomer = hasRole('Admin') || hasPermission('customers.update');
  const [customerProfile, setCustomerProfile] = useState<ContractCustomer | null>(null);
  const [savedCustomer, setSavedCustomer] = useState<ContractCustomer | null>(null);
  const [newCustomer, setNewCustomer] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState('');
  const [guestExtra, setGuestExtra] = useState<CustomerExtra>(emptyExtra);
  const [signature, setSignature] = useState<ContractImage | null>(null);
  const [readingSignature, setReadingSignature] = useState(false);
  const [receptionTemplate, setReceptionTemplate] = useState<ReceptionTemplate | null>(null);
  const [tierRates, setTierRates] = useState<CommissionTierRates | undefined>(undefined);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [lookingUpCustomer, setLookingUpCustomer] = useState(false);
  const [customerMessage, setCustomerMessage] = useState('');
  const [intakeType, setIntakeType] = useState<'consignment' | 'buyout'>('consignment');
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [brands, setBrands] = useState<BrandOption[]>([]);
  const [apiError, setApiError] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState(
    initialAppointment?.customerName || '',
  );
  const [customerPhone, setCustomerPhone] = useState(
    initialAppointment?.customerPhone || '',
  );
  const [customerEmail, setCustomerEmail] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [customerHistoryCount, setCustomerHistoryCount] = useState<number>(0);
  const [termDays, setTermDays] = useState<number>(60);
  const [termDaysInput, setTermDaysInput] = useState<string>('60');
  const [signedAtDate, setSignedAtDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [expiryHandling, setExpiryHandling] = useState<'Return' | 'Donate'>('Return');
  const [commissionShop, setCommissionShop] = useState<number>(20);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleTermDaysChange = (value: number, syncInput = true) => {
    if (Number.isNaN(value)) return;
    const clamped = Math.max(1, Math.min(365, Math.round(value)));
    setTermDays(clamped);
    if (syncInput) {
      setTermDaysInput(String(clamped));
    }
  };

  const [batchNote, setBatchNote] = useState(
    initialAppointment?.note || '',
  );
  const [items, setItems] = useState<ConsignmentItemRow[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<ConsignmentItemRow | null>(null);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [itemForm, setItemForm] = useState<ItemFormState>(() => emptyItemForm(20));
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemFormErrors, setItemFormErrors] = useState<Record<string, string>>({});
  const modalFileInputRef = useRef<HTMLInputElement | null>(null);
  const imageStripRef = useRef<HTMLDivElement | null>(null);
  const imageScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const percentComposingRef = useRef(false);
  const commissionComposingRef = useRef(false);
  const [uploadingFormImages, setUploadingFormImages] = useState(false);
  const [dragOverImages, setDragOverImages] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [hasImageOverflow, setHasImageOverflow] = useState(false);
  const [activeImageDot, setActiveImageDot] = useState<0 | 1 | 2>(0);
  const [isImageScrolling, setIsImageScrolling] = useState(false);
  const [photoModalTarget, setPhotoModalTarget] = useState<{
    id: string;
    name: string;
    category?: string;
    size?: string;
    images: string[];
  } | null>(null);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSaveSuccess, setDraftSaveSuccess] = useState(false);
  const [draftBanner, setDraftBanner] = useState<{
    draftId: string;
    savedAt: string;
    itemCount: number;
    data: ReceptionDraft;
  } | null>(null);
  const [createdContract, setCreatedContract] = useState<ReceptionContractResult | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);

  const customerDirty = Boolean(customerProfile && savedCustomer && (customerEmail !== (savedCustomer.email || '') || extraFields.some(([field]) => (customerProfile[field] || '') !== (savedCustomer[field] || ''))));
  const customerExtra: CustomerExtra = customerProfile ? { identityNumber: customerProfile.identityNumber || '', address: customerProfile.address || '', bankCode: customerProfile.bankCode || '', bankAccountNumber: customerProfile.bankAccountNumber || '', bankAccountHolderName: customerProfile.bankAccountHolderName || '' } : guestExtra;
  const lookupCustomer = async () => {
    const phone = customerPhone.trim();
    if (!/^0\d{9}$/.test(phone)) { setCustomerMessage('Số điện thoại phải gồm 10 chữ số bắt đầu bằng 0.'); return; }
    setLookingUpCustomer(true); setCustomerMessage(''); setCustomerProfile(null); setSavedCustomer(null); setNewCustomer(false); setVerifiedPhone('');
    try {
      const found = await findContractCustomer(phone);
      setCustomerProfile(found); setSavedCustomer(found); setCustomerName(found.fullName); setCustomerPhone(found.phoneNumber); setCustomerEmail(found.email || '');
      setVerifiedPhone(phone); setCustomerMessage('Đã tìm thấy hồ sơ khách hàng.');
    } catch (error) {
      if (parseProblemDetails(error).status === 404) { setNewCustomer(true); setVerifiedPhone(phone); setCustomerMessage('Chưa có hồ sơ. Hãy nhập thông tin khách hàng mới.'); }
      else setCustomerMessage('Không thể tra cứu khách hàng. Vui lòng thử lại.');
    } finally { setLookingUpCustomer(false); }
  };
  const saveCustomerProfile = async () => {
    if (!customerProfile || !customerDirty) return;
    setLookingUpCustomer(true); setCustomerMessage('');
    try {
      const updated = await updateContractCustomer({ ...customerProfile, email: customerEmail });
      setCustomerProfile(updated); setSavedCustomer(updated); setCustomerEmail(updated.email || ''); setCustomerMessage('Đã cập nhật hồ sơ khách hàng.');
    } catch (error) { setCustomerMessage(parseProblemDetails(error).title || 'Không thể cập nhật hồ sơ khách hàng.'); }
    finally { setLookingUpCustomer(false); }
  };
  const reloadAppointmentCustomer = async () => {
    if (!initialAppointment) return;
    setLookingUpCustomer(true); setCustomerMessage('');
    try {
      const found = await getContractCustomer(initialAppointment.customerId);
      setCustomerProfile(found); setSavedCustomer(found); setCustomerName(found.fullName); setCustomerPhone(found.phoneNumber); setCustomerEmail(found.email || '');
    } catch { setCustomerMessage('Không thể tải hồ sơ khách hàng. Vui lòng thử lại.'); }
    finally { setLookingUpCustomer(false); }
  };

  const handleImagesChange = (targetId: string, newImages: string[]) => {
    if (targetId === 'form') {
      setItemForm((prev) => ({ ...prev, images: newImages }));
      setPhotoModalTarget((curr) => (curr && curr.id === 'form' ? { ...curr, images: newImages } : curr));
    } else {
      setItems((prev) => prev.map((i) => (i.id === targetId ? { ...i, images: newImages } : i)));
      setPhotoModalTarget((curr) => (curr && curr.id === targetId ? { ...curr, images: newImages } : curr));
    }
  };

  const handleRemoveFormImage = (url: string) => {
    // Chỉ gỡ ảnh khỏi form tiếp nhận, bảo lưu ảnh trên R2
    setItemForm((prev) => ({
      ...prev,
      images: prev.images.filter((img) => img !== url),
    }));
  };

  const handleUploadFormFiles = async (files: FileList | File[] | null) => {
    if (uploadingFormImages || !files || files.length === 0) return;
    setUploadingFormImages(true);
    setImageUploadError(null);
    const uploadedUrls: string[] = [];
    const failedFiles: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.type.startsWith('image/')) {
        failedFiles.push(`${file.name} (không phải tệp ảnh)`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        failedFiles.push(`${file.name} (vượt quá 10MB)`);
        continue;
      }
      try {
        const res = await storageApi.uploadImage(file, 'inspections');
        if (res.url) uploadedUrls.push(res.url);
      } catch (err: unknown) {
        const msg = parseProblemDetails(err).detail || parseProblemDetails(err).title || 'Lỗi tải ảnh';
        failedFiles.push(`${file.name} (${msg})`);
      }
    }

    if (uploadedUrls.length > 0) {
      setItemForm((prev) => ({ ...prev, images: [...prev.images, ...uploadedUrls] }));
    }
    if (failedFiles.length > 0) {
      setImageUploadError(`Không thể tải ${failedFiles.length} ảnh: ${failedFiles.join('; ')}`);
    }
    setUploadingFormImages(false);
    if (modalFileInputRef.current) modalFileInputRef.current.value = '';
  };

  const syncImageCarousel = React.useCallback(() => {
    const el = imageStripRef.current;
    if (!el) {
      setHasImageOverflow(false);
      setActiveImageDot(0);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setHasImageOverflow(maxScroll > 6);
    if (maxScroll <= 6) {
      setActiveImageDot(0);
      return;
    }
    const ratio = el.scrollLeft / maxScroll;
    setActiveImageDot(ratio < 0.34 ? 0 : ratio < 0.68 ? 1 : 2);
  }, []);

  React.useEffect(() => {
    if (!itemModalOpen) return;
    const raf = window.requestAnimationFrame(syncImageCarousel);
    window.addEventListener('resize', syncImageCarousel);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncImageCarousel);
    };
  }, [itemModalOpen, itemForm.images.length, syncImageCarousel]);

  React.useEffect(() => {
    return () => {
      if (imageScrollTimerRef.current) clearTimeout(imageScrollTimerRef.current);
    };
  }, []);

  const scrollImageStripToDot = (dotIndex: 0 | 1 | 2) => {
    const el = imageStripRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const targetLeft = (maxScroll * dotIndex) / 2;
    setActiveImageDot(dotIndex);
    setIsImageScrolling(true);
    if (imageScrollTimerRef.current) clearTimeout(imageScrollTimerRef.current);
    imageScrollTimerRef.current = setTimeout(() => setIsImageScrolling(false), 320);
    el.scrollTo({ left: targetLeft, behavior: 'smooth' });
  };
  React.useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setApiError(null);
    setDraftSaveSuccess(false);
    const initialCommission = 20;
    setCommissionShop(initialCommission);
    setTermDays(30);
    setTermDaysInput('30');
    setItems([]);
    setItemModalOpen(false);
    setEditingItemId(null);
    setItemForm(emptyItemForm(initialCommission));
    setItemFormErrors({});

    const loadAndInit = async () => {
      try {
        const [fetchedCats, fetchedBrands, sysConfig, fetchedTemplate] = await Promise.all([
          consignmentApi.getCategories(),
          consignmentApi.getBrands(),
          systemConfigApi.defaults(),
          consignmentApi.getReceptionTemplate().catch(() => null),
        ]);
        if (!cancelled) {
          setCategories(fetchedCats);
          setBrands(fetchedBrands);
          setTermDays(sysConfig.consignmentDurationDays);
          setTermDaysInput(String(sysConfig.consignmentDurationDays));
          setTierRates(sysConfig.commissionTierRates);
          if (fetchedTemplate) {
            setReceptionTemplate(fetchedTemplate);
            if (fetchedTemplate.defaultExpiryHandling === 'Donate' || fetchedTemplate.defaultExpiryHandling === 'Return') {
              setExpiryHandling(fetchedTemplate.defaultExpiryHandling);
            }
          }
        }
        if (!cancelled && (!fetchedCats.length || !fetchedBrands.length)) setApiError('Chưa có danh mục hoặc thương hiệu đang hoạt động. Vui lòng cập nhật danh mục trước khi tiếp nhận.');
      } catch {
        if (!cancelled) { setCategories([]); setBrands([]); setApiError('Không thể tải cấu hình thời hạn ký gửi, danh mục hoặc thương hiệu. Vui lòng tải lại trang trước khi tiếp nhận.'); }
      }

      if (cancelled) return;
      if (initialAppointment) {
        setCustomerName(initialAppointment.customerName || '');
        setCustomerPhone(initialAppointment.customerPhone || '');
        setCustomerEmail('');
        getContractCustomer(initialAppointment.customerId).then(found => { if (!cancelled) { setCustomerProfile(found); setSavedCustomer(found); setCustomerName(found.fullName); setCustomerPhone(found.phoneNumber); setCustomerEmail(found.email || ''); } }).catch(() => { if (!cancelled) setCustomerMessage('Không thể tải hồ sơ khách hàng. Vui lòng thử tải lại.'); });
        setBatchNote(initialAppointment.note || '');
        setActiveDraftId(null);
        setDraftBanner(null);

        consignmentApi
          .getCustomerItemHistoryCount(
            initialAppointment.customerId,
            initialAppointment.customerPhone,
          )
          .then((cnt) => {
            if (!cancelled) setCustomerHistoryCount(cnt);
          });
        consignmentApi
          .getDraftByAppointment(initialAppointment.id)
          .then((draft) => {
            if (!cancelled && draft && (draft.items?.length > 0 || draft.customerName)) {
              setDraftBanner({
                draftId: draft.draftId,
                savedAt: draft.savedAt,
                itemCount: draft.items?.length || 0,
                data: draft,
              });
            }
          });
      } else {
        setCustomerName('');
        setCustomerPhone('');
        setCustomerEmail('');
        setBatchNote('');
        setCustomerHistoryCount(0);
        setActiveDraftId(null);
        setDraftBanner(null);

        consignmentApi.getLatestWalkInDraft().then((draft) => {
          if (!cancelled && draft && (draft.items?.length > 0 || draft.customerName)) {
            setDraftBanner({
              draftId: draft.draftId,
              savedAt: draft.savedAt,
              itemCount: draft.items?.length || 0,
              data: draft,
            });
          }
        });
      }
    };

    loadAndInit();
    return () => {
      cancelled = true;
    };
  }, [open, initialAppointment]);

  const [submitting, setSubmitting] = useState(false);
  const stats = useMemo(() => {
    const totalCount = items.length;
    const totalListed = items.reduce((sum, item) => sum + item.listedPrice, 0);
    const totalCustomer = items.reduce((sum, item) => sum + item.customerPayout, 0);
    const totalShop = totalListed - totalCustomer;
    return { totalCount, totalListed, totalCustomer, totalShop };
  }, [items]);
  const signedDateObj = signedAtDate ? new Date(signedAtDate) : new Date();
  const endDate = new Date(signedDateObj);
  endDate.setDate(signedDateObj.getDate() + termDays);
  const formatDateVN = (d: Date) =>
    `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  const dateRangeStr = `Thời hạn: ${formatDateVN(signedDateObj)} – ${formatDateVN(endDate)} (${termDays} ngày)`;
  const handleRestoreDraft = () => {
    if (!draftBanner) return;
    const d = draftBanner.data;
    if (onBuyout && d.intakeType?.toLowerCase() === 'buyout') {
      setApiError('Bản nháp mua đứt này thuộc luồng tiếp nhận cũ. Hãy chọn tab Mua đứt để kiểm định và gửi phiếu chờ quản lý duyệt.');
      return;
    }
    setActiveDraftId(d.draftId);
    if (!initialAppointment && d.customerName) setCustomerName(d.customerName);
    if (!initialAppointment && d.customerPhone) setCustomerPhone(d.customerPhone);
    if (!initialAppointment) { setCustomerName(d.customerName || ''); setCustomerPhone(d.customerPhone || ''); setCustomerEmail(d.customerEmail || ''); setNewCustomer(true); setVerifiedPhone(''); setCustomerMessage('Vui lòng tra cứu lại số điện thoại trước khi tiếp tục.'); setSavedCustomer(null); setCustomerProfile(null); setGuestExtra({ identityNumber: d.identityNumber || '', address: d.address || '', bankCode: d.bankCode || '', bankAccountNumber: d.bankAccountNumber || '', bankAccountHolderName: d.bankAccountHolderName || '' }); }
    if (d.intakeType) {
      setIntakeType(d.intakeType.toLowerCase() === 'buyout' ? 'buyout' : 'consignment');
    }
    if (d.termDays) {
      setTermDays(d.termDays);
      setTermDaysInput(String(d.termDays));
    }
    if (d.commissionShop !== undefined) {
      setCommissionShop(d.commissionShop);
    }
    if (d.note) setBatchNote(d.note);
    if (Array.isArray(d.items) && d.items.length > 0) {
      const restoredItems: ConsignmentItemRow[] = d.items.map((it) => {
        const matchedBrand = brands.find((b) => b.id === it.brandId);
        const itemRate =
          it.commissionRate ??
          ((matchedBrand?.defaultCommissionRate ?? 0) > 0
            ? matchedBrand!.defaultCommissionRate
            : getTierDefaultCommissionRate(matchedBrand?.tier, tierRates));
        return {
          id: it.id || crypto.randomUUID(),
          name: it.name,
          size: it.size || '',
          material: it.material || '',
          description: it.defectNotes || '',
          category: categories.find((c) => c.id === it.categoryId)?.name || '',
          categoryId: it.categoryId === '00000000-0000-0000-0000-000000000000' ? '' : it.categoryId || '',
          brandId: matchedBrand?.id || '',
          brand: matchedBrand?.name || '',
          brandTier: matchedBrand?.tier,
          commissionRate: itemRate,
          condition: `${it.conditionPercentage ?? 100}%`,
          conditionPercent: it.conditionPercentage ?? 100,
          listedPrice: it.listedPrice || 0,
          customerPayout: Math.round((it.listedPrice || 0) * (d.intakeType?.toLowerCase() === 'buyout' ? 0.5 : (100 - itemRate) / 100)),
          images: it.imageUrls || [],
        };
      });
      setItems(restoredItems);
    }
    setDraftBanner(null);
  };
  const handleDismissDraft = async (deleteOnServer = true) => {
    if (draftBanner && deleteOnServer) {
      try {
        await consignmentApi.deleteDraft(draftBanner.draftId);
        if (initialAppointment?.id) {
          await consignmentApi.deleteDraftByAppointment(initialAppointment.id);
        } else {
          await consignmentApi.deleteWalkInDraft();
        }
      } catch {
      }
    }
    setDraftBanner(null);
  };
  const handleSaveDraft = async () => {
    setSavingDraft(true);
    setApiError(null);
    try {
      const payload = {
        draftId: activeDraftId || undefined,
        appointmentId: initialAppointment?.id,
        intakeType: intakeType === 'buyout' ? ('Buyout' as const) : ('Consignment' as const),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        ...customerExtra,
        actualItemCount: items.length,
        termDays,
        commissionShop,
        note: batchNote,
        items: items.map((i) => {
          const itemBrand = brands.find((b) => b.id === i.brandId) || brands[0] || DEFAULT_BRANDS[0];
          const rate =
            i.commissionRate ??
            (itemBrand.defaultCommissionRate > 0
              ? itemBrand.defaultCommissionRate
              : getTierDefaultCommissionRate(itemBrand.tier, tierRates));
          return {
            name: i.name,
            categoryId: i.categoryId || '00000000-0000-0000-0000-000000000000',
            brandId: i.brandId || '00000000-0000-0000-0000-000000000000',
            size: i.size,
            material: i.material?.trim() || '',
            defectNotes: i.description?.trim() || undefined,
            conditionPercentage: i.conditionPercent,
            hasLabel: true,
            approvalStatus: 'Approved' as const,
            listedPrice: i.listedPrice,
            commissionRate: rate,
            purchasePrice: intakeType === 'buyout' ? Math.round(i.listedPrice * 0.5) : undefined,
            coverImageUrl: i.images && i.images.length > 0 ? i.images[0] : undefined,
            imageUrls: i.images && i.images.length > 0 ? i.images : undefined,
          };
        }),
      };
      const res = await consignmentApi.saveDraft(payload);
      setActiveDraftId(res.draftId);
      setDraftSaveSuccess(true);
      setTimeout(() => setDraftSaveSuccess(false), 3000);
    } catch {
      setApiError('Không thể lưu bản nháp lên máy chủ.');
    } finally {
      setSavingDraft(false);
    }
  };
  const handleClosePrintModal = () => {
    setPrintModalOpen(false);
    if (createdContract) {
      onSuccess(createdContract);
    }
    onClose();
  };
  const clearItemFormError = (field: string) => {
    setItemFormErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validateItemForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!itemForm.name.trim()) errs.name = 'Vui lòng nhập tên sản phẩm.';
    if (!itemForm.brandId || !brands.some((b) => b.id === itemForm.brandId)) errs.brandId = 'Vui lòng chọn thương hiệu.';
    if (!itemForm.categoryId || !categories.some((c) => c.id === itemForm.categoryId)) errs.categoryId = 'Vui lòng chọn danh mục.';
    if (!itemForm.size) errs.size = 'Vui lòng chọn kích thước.';
    if (!validReceptionPrice(itemForm.listedPrice)) errs.listedPrice = 'Giá niêm yết phải từ 1 đến 999.999.999.999 đồng.';
    if (
      itemForm.conditionPercentInput.trim() === '' ||
      !Number.isInteger(itemForm.conditionPercent) ||
      itemForm.conditionPercent < 0 ||
      itemForm.conditionPercent > 100
    ) {
      errs.conditionPercent = 'Độ mới phải từ 0% đến 100%.';
    }
    if (
      intakeType === 'consignment' &&
      (itemForm.commissionRateInput.trim() === '' ||
        itemForm.commissionRate == null ||
        !Number.isFinite(itemForm.commissionRate) ||
        itemForm.commissionRate < 0 ||
        itemForm.commissionRate > 100)
    ) {
      errs.commissionRate = 'Hoa hồng shop từ 0% đến 100%.';
    }
    setItemFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSaveItemFromForm = () => {
    if (!validateItemForm()) return;

    const brandObj = brands.find((b) => b.id === itemForm.brandId);
    const categoryObj = categories.find((c) => c.id === itemForm.categoryId);
    const resolvedRate =
      itemForm.commissionRate ??
      (brandObj && brandObj.defaultCommissionRate > 0
        ? brandObj.defaultCommissionRate
        : getTierDefaultCommissionRate(brandObj?.tier, tierRates));

    const payout = Math.round(
      itemForm.listedPrice * (intakeType === 'buyout' ? 0.5 : (100 - resolvedRate) / 100),
    );

    if (editingItemId) {
      setItems((prev) =>
        prev.map((it) =>
          it.id === editingItemId
            ? {
              ...it,
              name: capitalizeFirstLetter(itemForm.name.trim()),
              brandId: itemForm.brandId,
              brand: brandObj?.name || itemForm.brand,
              brandTier: brandObj?.tier,
              categoryId: itemForm.categoryId,
              category: categoryObj?.name || itemForm.category,
              size: itemForm.size,
              material: itemForm.material?.trim() || '',
              description: itemForm.description.trim() || undefined,
              condition: `${itemForm.conditionPercent}%`,
              conditionPercent: itemForm.conditionPercent,
              listedPrice: itemForm.listedPrice,
              commissionRate: resolvedRate,
              customerPayout: payout,
              images: itemForm.images,
            }
            : it,
        ),
      );
      setEditingItemId(null);
    } else {
      const newItem: ConsignmentItemRow = {
        id: crypto.randomUUID(),
        name: capitalizeFirstLetter(itemForm.name.trim()),
        brandId: itemForm.brandId,
        brand: brandObj?.name || itemForm.brand,
        brandTier: brandObj?.tier,
        categoryId: itemForm.categoryId,
        category: categoryObj?.name || itemForm.category,
        size: itemForm.size,
        material: itemForm.material?.trim() || '',
        description: itemForm.description.trim() || undefined,
        condition: `${itemForm.conditionPercent}%`,
        conditionPercent: itemForm.conditionPercent,
        listedPrice: itemForm.listedPrice,
        commissionRate: resolvedRate,
        customerPayout: payout,
        images: itemForm.images,
      };
      setItems((prev) => [...prev, newItem]);
    }

    setItemForm(emptyItemForm(commissionShop));
    setItemFormErrors({});
    setImageUploadError(null);
    setItemModalOpen(false);
    clearFieldError('items');
  };

  const handleOpenAddItemModal = () => {
    setEditingItemId(null);
    setItemForm(emptyItemForm(commissionShop));
    setItemFormErrors({});
    setImageUploadError(null);
    setItemModalOpen(true);
  };

  const handleCloseItemModal = () => {
    setItemModalOpen(false);
    setEditingItemId(null);
    setItemForm(emptyItemForm(commissionShop));
    setItemFormErrors({});
    setImageUploadError(null);
  };

  const handleStartEdit = (item: ConsignmentItemRow) => {
    setEditingItemId(item.id);
    const rate = item.commissionRate ?? commissionShop;
    setItemForm({
      name: capitalizeFirstLetter(item.name),
      brandId: item.brandId,
      brand: item.brand || '',
      categoryId: item.categoryId,
      category: item.category || '',
      size: item.size,
      material: item.material || '',
      description: item.description || '',
      conditionPercent: item.conditionPercent,
      conditionPercentInput: String(item.conditionPercent),
      listedPrice: item.listedPrice,
      commissionRate: item.commissionRate,
      commissionRateInput: String(rate),
      images: item.images || [],
    });
    setItemFormErrors({});
    setImageUploadError(null);
    setItemModalOpen(true);
  };

  const handleCancelEdit = () => {
    setEditingItemId(null);
    setItemForm(emptyItemForm(commissionShop));
    setItemFormErrors({});
    setImageUploadError(null);
    setItemModalOpen(false);
  };

  const handleRemoveItem = (id: string) => {
    if (editingItemId === id) {
      handleCancelEdit();
    }
    // Gỡ sản phẩm khỏi danh sách tiếp nhận mà không xóa tệp tin trên R2
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleOpenPreview = async () => {
    const errors: Record<string, string> = {};
    const cleanName = customerName.trim() || initialAppointment?.customerName || '';
    const cleanPhone = customerPhone.trim() || initialAppointment?.customerPhone || '';

    if (!cleanPhone) {
      errors.customerPhone = 'Vui lòng nhập số điện thoại chủ ký gửi.';
    } else if (!/^0\d{9}$/.test(cleanPhone)) {
      errors.customerPhone = 'Số điện thoại phải gồm 10 chữ số bắt đầu bằng 0.';
    } else if (!initialAppointment && verifiedPhone !== cleanPhone) {
      errors.customerPhone = 'Vui lòng tra cứu số điện thoại trước khi tiếp tục.';
    }

    if (!cleanName) {
      errors.customerName = 'Vui lòng nhập đầy đủ họ tên chủ ký gửi.';
    }

    if (customerDirty) {
      errors.customerName = 'Vui lòng bấm cập nhật hồ sơ khách hàng trước khi tiếp tục.';
    }

    const bank = [customerExtra.bankCode, customerExtra.bankAccountNumber, customerExtra.bankAccountHolderName];
    if (bank.some((x) => x.trim()) && bank.some((x) => !x.trim())) {
      if (!customerExtra.bankCode.trim()) errors.bankCode = 'Vui lòng nhập ngân hàng.';
      if (!customerExtra.bankAccountNumber.trim()) errors.bankAccountNumber = 'Vui lòng nhập số tài khoản.';
      if (!customerExtra.bankAccountHolderName.trim()) errors.bankAccountHolderName = 'Vui lòng nhập tên chủ tài khoản.';
    }

    if (items.length === 0) {
      errors.items = 'Vui lòng thêm ít nhất 1 sản phẩm vào đợt ký gửi trước khi xem lại.';
    } else if (items.length > 500) {
      errors.items = 'Chỉ tiếp nhận tối đa 500 sản phẩm trong một đợt.';
    } else {
      items.forEach((i) => {
        if (!i.name.trim()) errors[`item_name_${i.id}`] = 'Vui lòng nhập tên sản phẩm.';
        if (!i.brandId || !brands.some((brand) => brand.id === i.brandId)) errors[`item_brand_${i.id}`] = 'Vui lòng chọn thương hiệu.';
        if (!i.categoryId || !categories.some((category) => category.id === i.categoryId)) errors[`item_category_${i.id}`] = 'Vui lòng chọn danh mục.';
        if (!i.size) errors[`item_size_${i.id}`] = 'Vui lòng chọn kích thước.';
        if (!validReceptionPrice(i.listedPrice)) errors[`item_price_${i.id}`] = 'Giá niêm yết phải từ 1 đến 999.999.999.999 đồng.';
        if (intakeType === 'consignment' && (i.commissionRate == null || i.commissionRate < 0 || i.commissionRate > 100)) {
          errors[`item_commission_${i.id}`] = 'Hoa hồng shop từ 0% đến 100%.';
        }
      });
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setApiError('Vui lòng kiểm tra và sửa các thông tin chưa hợp lệ bên dưới.');
      return;
    }

    setFieldErrors({});
    setApiError(null);
    setPreviewLoading(true);
    try {
      const template = intakeType === 'consignment'
        ? await consignmentApi.getReceptionTemplate()
        : null;
      setReceptionTemplate(template || DEFAULT_RECEPTION_TEMPLATE);
      setSignature(null);
      setPreviewOpen(true);
    } catch {
      setApiError('Không thể tải mẫu hợp đồng hiện hành. Vui lòng thử lại trước khi ký.');
    } finally {
      setPreviewLoading(false);
    }
  };

  React.useEffect(() => {
    setItems(current => current.map(item => ({ ...item, customerPayout: Math.round(item.listedPrice * (intakeType === 'buyout' ? 0.5 : (100 - (item.commissionRate ?? 0)) / 100)) })));
  }, [intakeType]);

  const handleSubmitReception = async () => {
    if (!previewOpen || !signature || readingSignature || submitting) {
      setApiError('Khách hàng cần xem lại và ký xác nhận trước khi lưu.');
      return;
    }
    const cleanName = customerName.trim() || initialAppointment?.customerName || '';
    const cleanPhone = customerPhone.trim() || initialAppointment?.customerPhone || '';

    const errors: Record<string, string> = {};
    if (!cleanPhone) {
      errors.customerPhone = 'Vui lòng nhập số điện thoại chủ ký gửi.';
    } else if (!/^0\d{9}$/.test(cleanPhone)) {
      errors.customerPhone = 'Số điện thoại phải gồm 10 chữ số bắt đầu bằng 0.';
    } else if (!initialAppointment && verifiedPhone !== cleanPhone) {
      errors.customerPhone = 'Vui lòng tra cứu số điện thoại trước khi tiếp tục.';
    }
    if (!cleanName) {
      errors.customerName = 'Vui lòng nhập đầy đủ họ tên chủ ký gửi.';
    }
    if (customerDirty) {
      errors.customerName = 'Vui lòng cập nhật hồ sơ khách hàng trước khi tiếp tục.';
    }
    const bank = [customerExtra.bankCode, customerExtra.bankAccountNumber, customerExtra.bankAccountHolderName];
    if (bank.some((x) => x.trim()) && bank.some((x) => !x.trim())) {
      if (!customerExtra.bankCode.trim()) errors.bankCode = 'Vui lòng nhập ngân hàng.';
      if (!customerExtra.bankAccountNumber.trim()) errors.bankAccountNumber = 'Vui lòng nhập số tài khoản.';
      if (!customerExtra.bankAccountHolderName.trim()) errors.bankAccountHolderName = 'Vui lòng nhập tên chủ tài khoản.';
    }
    if (items.length === 0) {
      errors.items = 'Vui lòng thêm ít nhất 1 sản phẩm vào đợt ký gửi.';
    } else if (items.length > 500) {
      errors.items = 'Chỉ tiếp nhận tối đa 500 sản phẩm trong một đợt.';
    } else {
      items.forEach((i) => {
        if (!i.name.trim()) errors[`item_name_${i.id}`] = 'Vui lòng nhập tên sản phẩm.';
        if (!i.brandId || !brands.some((b) => b.id === i.brandId)) errors[`item_brand_${i.id}`] = 'Vui lòng chọn thương hiệu.';
        if (!i.categoryId || !categories.some((c) => c.id === i.categoryId)) errors[`item_category_${i.id}`] = 'Vui lòng chọn danh mục.';
        if (!i.size) errors[`item_size_${i.id}`] = 'Vui lòng chọn kích thước.';
        if (!validReceptionPrice(i.listedPrice)) errors[`item_price_${i.id}`] = 'Giá niêm yết phải từ 1 đến 999.999.999.999 đồng.';
        if (intakeType === 'consignment' && (i.commissionRate == null || i.commissionRate < 0 || i.commissionRate > 100)) {
          errors[`item_commission_${i.id}`] = 'Hoa hồng shop từ 0% đến 100%.';
        }
      });
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setApiError('Vui lòng kiểm tra và sửa các thông tin chưa hợp lệ.');
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    setApiError(null);
    try {
      const payload = {
        appointmentId: initialAppointment?.id,
        intakeType: intakeType === 'buyout' ? ('Buyout' as const) : ('Consignment' as const),
        signature: signature!,
        templateVersion: receptionTemplate?.version,
        earlyWithdrawalFeeRate: intakeType === 'consignment' ? receptionTemplate?.earlyWithdrawalFeeRate : undefined,
        customerInfo: {
          fullName: cleanName,
          phoneNumber: cleanPhone,
          email: customerEmail.trim() || undefined,
          ...customerExtra,
        },
        actualItemCount: items.length,
        expiryHandling: expiryHandling,
        termDays,
        note: batchNote,
        items: items.map((i) => {
          const itemBrand = brands.find((b) => b.id === i.brandId) || brands[0] || DEFAULT_BRANDS[0];
          const rate =
            i.commissionRate ??
            (itemBrand.defaultCommissionRate > 0
              ? itemBrand.defaultCommissionRate
              : getTierDefaultCommissionRate(itemBrand.tier, tierRates));
          return {
            name: i.name,
            categoryId: i.categoryId || '00000000-0000-0000-0000-000000000000',
            brandId: i.brandId || '00000000-0000-0000-0000-000000000000',
            size: i.size,
            material: i.material?.trim() || '',
            defectNotes: i.description?.trim() || undefined,
            conditionPercentage: i.conditionPercent,
            hasLabel: true,
            approvalStatus: 'Approved' as const,
            listedPrice: i.listedPrice,
            commissionRate: rate,
            purchasePrice: intakeType === 'buyout' ? Math.round(i.listedPrice * 0.5) : undefined,
            coverImageUrl: i.images && i.images.length > 0 ? i.images[0] : undefined,
            imageUrls: i.images && i.images.length > 0 ? i.images : undefined,
          };
        }),
      };

      const result = await consignmentApi.createReception(payload);
      try {
        if (initialAppointment?.id) {
          await consignmentApi.deleteDraftByAppointment(initialAppointment.id);
        } else {
          await consignmentApi.deleteWalkInDraft();
        }
        if (activeDraftId) {
          await consignmentApi.deleteDraft(activeDraftId);
        }
      } catch {
      }
      setPreviewOpen(false);
      setCreatedContract(result);
      setPrintModalOpen(true);
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: {
          status?: number;
          data?: {
            detail?: string;
            title?: string;
            message?: string;
            errors?: Record<string, string[]>;
          };
        };
      };
      let msg = '';
      if (axiosErr?.response?.data?.errors) {
        const errorEntries = Object.entries(axiosErr.response.data.errors);
        const errorList = errorEntries.map(([field, errs]) => `${field}: ${errs.join(', ')}`);
        msg = `Lỗi dữ liệu: ${errorList.join(' | ')}`;
      } else if (axiosErr?.response?.status === 404) {
        msg =
          axiosErr?.response?.data?.detail ||
          axiosErr?.response?.data?.message ||
          'Không tìm thấy API tiếp nhận (404 Not Found). Vui lòng restart lại Backend API (.NET) để nhận Controller mới.';
      } else {
        msg =
          axiosErr?.response?.data?.detail ||
          axiosErr?.response?.data?.message ||
          axiosErr?.response?.data?.title ||
          'Không thể kết nối hoặc lưu phiếu tiếp nhận lên máy chủ.';
      }
      setApiError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const formatVND = (num: number) =>
    new Intl.NumberFormat('vi-VN').format(num) + 'đ';

  if (!open) return null;

  return (
    <div className={embedded ? "" : "fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-6 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"}>

      <div className={embedded ? "relative w-full flex flex-col rounded-2xl bg-surface-default shadow-sm border border-border/70 text-text-primary font-sans" : "relative w-full max-w-6xl max-h-[92vh] flex flex-col rounded-3xl bg-surface-default shadow-2xl border border-border/70 overflow-hidden text-text-primary font-sans"}>

        <div className={`flex items-center justify-between px-8 py-5 border-b border-border/70 bg-surface-default shrink-0 ${embedded ? 'rounded-t-2xl' : ''}`}>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-pink-light text-brand-highlight shadow-xs">
              <FileText size={22} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-bold text-brand-ink">
                  Phiếu tiếp nhận ký gửi
                </h2>
                <Badge variant="info">
                  {initialAppointment?.trackingNumber
                    ? `#${initialAppointment.trackingNumber}`
                    : 'Tiếp nhận trực tiếp'}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-muted">
                Hồ sơ tiếp nhận hàng ký gửi và thỏa thuận tỷ lệ hoa hồng trực tiếp tại quầy
              </p>
            </div>
          </div>

          {!embedded && <button
            type="button"
            onClick={onClose}
            aria-label="Đóng phiếu tiếp nhận"
            className="flex h-9 w-9 items-center justify-center rounded-full text-text-muted hover:text-text-primary hover:bg-surface-dashboard transition"
          >
            <X size={20} />
          </button>}
        </div>


        <div className="flex-1 overflow-y-auto px-8 py-7 space-y-6 text-base [scrollbar-gutter:stable] pb-12">


          <ReceptionIntakeTabs
            value={intakeType}
            onConsignment={() => setIntakeType('consignment')}
            onBuyout={() => onBuyout ? onBuyout() : setIntakeType('buyout')}
            canBuyout={canBuyout}
            disabled={submitting || savingDraft}
          />
          {draftBanner && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/90 p-4 text-xs text-blue-900 shadow-xs animate-in fade-in">
              <div className="flex items-center gap-2.5">
                <RotateCcw className="text-blue-600 shrink-0" size={17} />
                <div>
                  <span className="font-extrabold text-blue-900">
                    Tìm thấy bản nháp đợt tiếp nhận chưa hoàn tất
                  </span>
                  <span className="text-blue-700 ml-1.5 font-medium">
                    (lưu lúc {new Date(draftBanner.savedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}{' '}
                    ngày {new Date(draftBanner.savedAt).toLocaleDateString('vi-VN')} với {draftBanner.itemCount} sản phẩm).
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={handleRestoreDraft}
                  style={{ color: '#FFFFFF' }}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 !text-white px-3.5 py-1.5 font-bold text-xs shadow-xs transition active:scale-95"
                >
                  Khôi phục nháp
                </button>
                <button
                  type="button"
                  onClick={() => handleDismissDraft(true)}
                  className="rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-1.5 font-semibold text-xs text-rose-700 hover:bg-rose-100 transition"
                  title="Xóa bản nháp này khỏi máy chủ để không hỏi lại"
                >
                  Bỏ qua & Xóa nháp
                </button>
                <button
                  type="button"
                  onClick={() => handleDismissDraft(false)}
                  className="rounded-xl border border-blue-200 bg-white/80 px-2.5 py-1.5 font-medium text-xs text-blue-700 hover:bg-white transition"
                  title="Tạm ẩn thông báo"
                >
                  Đóng
                </button>
              </div>
            </div>
          )}


          {/* Card Thông tin khách hàng */}
          <Card title="Thông tin khách hàng" description={initialAppointment ? 'Hồ sơ khách theo lịch hẹn.' : 'Tra cứu theo số điện thoại trước khi tiếp nhận.'} className="!bg-surface-default !border-border">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="Số điện thoại"
                type="tel"
                value={customerPhone}
                error={fieldErrors.customerPhone}
                disabled={Boolean(initialAppointment) || lookingUpCustomer}
                onChange={event => {
                  setCustomerPhone(event.target.value);
                  clearFieldError('customerPhone');
                  setCustomerProfile(null);
                  setSavedCustomer(null);
                  setNewCustomer(false);
                  setVerifiedPhone('');
                  setGuestExtra(emptyExtra());
                  setCustomerName('');
                  setCustomerEmail('');
                  setCustomerMessage('');
                }}
              />
              {!initialAppointment && (
                <div className="self-end">
                  <Button variant="outline" loading={lookingUpCustomer} onClick={() => void lookupCustomer()}>Tra cứu khách hàng</Button>
                </div>
              )}
              {(customerProfile || newCustomer || initialAppointment) && <>
                <Input
                  label="Họ và tên"
                  value={customerName}
                  error={fieldErrors.customerName}
                  disabled={Boolean(customerProfile || initialAppointment)}
                  onChange={event => {
                    setCustomerName(event.target.value);
                    clearFieldError('customerName');
                  }}
                />
                <Input
                  label="Email"
                  type="email"
                  value={customerEmail}
                  error={fieldErrors.customerEmail}
                  disabled={Boolean(customerProfile) && !canUpdateCustomer}
                  onChange={event => {
                    setCustomerEmail(event.target.value);
                    clearFieldError('customerEmail');
                  }}
                />
                {extraFields.map(([field, label]) => (
                  <Input
                    key={field}
                    label={label}
                    value={customerExtra[field]}
                    error={fieldErrors[field]}
                    disabled={Boolean(customerProfile) && !canUpdateCustomer}
                    onChange={event => {
                      const value = event.target.value;
                      clearFieldError(field);
                      if (customerProfile) setCustomerProfile(current => current ? { ...current, [field]: value } : null);
                      else setGuestExtra(current => ({ ...current, [field]: value }));
                    }}
                  />
                ))}
              </>}
            </div>
            {customerProfile && canUpdateCustomer && <div className="mt-4"><Button variant="outline" disabled={!customerDirty} loading={lookingUpCustomer} onClick={() => void saveCustomerProfile()}>Cập nhật hồ sơ khách hàng</Button><p className="mt-2 text-xs text-muted">Thay đổi email đăng nhập có thể yêu cầu khách kích hoạt lại tài khoản.</p></div>}
            {initialAppointment && !customerProfile && customerMessage && <Button variant="outline" loading={lookingUpCustomer} onClick={() => void reloadAppointmentCustomer()}>Tải lại hồ sơ</Button>}
            {customerMessage && <p role="status" className="mt-3 text-sm text-text-secondary">{customerMessage}</p>}
            {customerHistoryCount > 0 && <p className="mt-2 text-sm text-muted">Khách đã ký gửi {customerHistoryCount} món.</p>}
          </Card>

          <Card className="!bg-surface-default !border-border" title="Thông tin đợt ký gửi" description="Thời hạn, ngày ký và phương thức xử lý sau thời hạn của đợt tiếp nhận.">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="Ngày ký tiếp nhận"
                type="date"
                value={signedAtDate}
                onChange={event => setSignedAtDate(event.target.value)}
              />
              <Input
                label="Thời hạn (ngày)"
                type="number"
                min={1}
                max={365}
                value={termDaysInput}
                onChange={event => {
                  setTermDaysInput(event.target.value);
                  if (event.target.value) handleTermDaysChange(Number(event.target.value), false);
                }}
                onBlur={() => handleTermDaysChange(Number(termDaysInput) || 1)}
              />
              <Select
                label="Phương thức hoàn trả"
                value={expiryHandling}
                onChange={event => setExpiryHandling(event.target.value as 'Return' | 'Donate')}
              >
                <option value="Return">Khách nhận lại đồ khi hết hạn</option>
                <option value="Donate">Quyên góp từ thiện theo chính sách</option>
              </Select>
              <div className="sm:col-span-2 lg:col-span-3">
                <Input
                  label="Ghi chú đợt"
                  value={batchNote}
                  onChange={event => setBatchNote(event.target.value)}
                  placeholder="Ghi chú thêm về đợt tiếp nhận (nếu có)..."
                />
              </div>
            </div>
            <p className="mt-3 text-sm font-medium text-brand-highlight">{dateRangeStr}</p>
          </Card>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">

            <div className="rounded-2xl border border-border/80 bg-surface-default p-4.5 shadow-sm relative overflow-hidden">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-text-muted">
                  Số món đã tiếp nhận
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface-dashboard text-text-muted">
                  <Package size={15} />
                </div>
              </div>
              <p className="mt-2 text-lg font-extrabold text-text-primary">
                {items.length} món
              </p>
              <p className="mt-0.5 text-xs font-medium text-text-muted">
                {initialAppointment
                  ? `Dự kiến theo lịch hẹn: ${initialAppointment.estimatedItemCount} món`
                  : 'Tự tính từ danh sách sản phẩm đã thêm'}
              </p>
            </div>


            <div className="rounded-2xl border border-border/80 bg-surface-default p-4.5 shadow-sm relative overflow-hidden">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-text-muted">
                  Tổng niêm yết
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-state-info-soft text-state-info">
                  <Tag size={15} />
                </div>
              </div>
              <p className="mt-2 text-lg font-extrabold text-text-primary">
                {formatVND(stats.totalListed)}
              </p>
            </div>


            <div className="rounded-2xl border border-brand-pink-light bg-brand-pink-surface p-4.5 shadow-sm relative overflow-hidden">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-brand-highlight">
                  Dự kiến khách nhận
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-pink-light text-brand-highlight">
                  <Coins size={15} />
                </div>
              </div>
              <p className="mt-2 text-lg font-extrabold text-brand-highlight">
                {formatVND(stats.totalCustomer)}
              </p>
            </div>


            <div className="rounded-2xl border border-border/80 bg-surface-default p-4.5 shadow-sm relative overflow-hidden">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-text-muted">
                  Dự kiến shop thu
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface-dashboard text-text-muted">
                  <Receipt size={15} />
                </div>
              </div>
              <p className="mt-2 text-lg font-extrabold text-text-primary">
                {formatVND(stats.totalShop)}
              </p>
            </div>
          </div>


          {/* Card Danh sách sản phẩm dạng draft */}
          <Card
            className="!bg-surface-default !border-border"
            title={
              <div className="flex items-center gap-2.5">
                <span className="font-bold text-ink">Danh sách sản phẩm</span>
                <span className="rounded-full bg-brand-pink-light px-2.5 py-0.5 text-xs font-extrabold text-brand-highlight">
                  {items.length} món
                </span>
              </div>
            }
            description="Mỗi lần ấn thêm sản phẩm sẽ được lưu vào danh sách bên dưới. Bạn có thể xem lại, sửa hoặc xóa từng sản phẩm trước khi tạo hợp đồng."
            actions={
              <button
                type="button"
                onClick={handleOpenAddItemModal}
                style={{ color: '#FFFFFF' }}
                className="flex items-center gap-2 rounded-xl bg-[#E53E8A] hover:bg-[#D42B76] !text-white px-4 py-2 text-sm font-bold shadow-sm transition active:scale-95 shrink-0"
              >
                <Plus size={16} /> Thêm sản phẩm
              </button>
            }
          >
            {fieldErrors.items && (
              <div className="mb-4 rounded-xl border border-state-danger-border bg-state-danger-soft p-3 text-xs font-semibold text-state-danger">
                {fieldErrors.items}
              </div>
            )}

            {items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border py-12 px-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-dashboard text-muted mb-3">
                  <Tag size={22} />
                </div>
                <h4 className="text-sm font-bold text-ink">Chưa có sản phẩm nào trong danh sách</h4>
                <p className="mt-1 text-xs text-muted max-w-sm mx-auto">
                  Hãy bấm nút <strong className="text-brand-highlight">"Thêm sản phẩm"</strong> ở góc phải phía trên để nhập thông tin sản phẩm tiếp nhận.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-border bg-surface-default">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-surface-dashboard text-xs font-bold uppercase tracking-wider text-muted border-b border-border">
                    <tr>
                      <th className="py-3 px-3 text-center w-12">#</th>
                      <th className="py-3 px-3 text-center w-16">Ảnh</th>
                      <th className="py-3 px-4">Tên sản phẩm</th>
                      <th className="py-3 px-3">Thương hiệu</th>
                      <th className="py-3 px-3">Danh mục</th>
                      <th className="py-3 px-3 text-center">Size / Vải</th>
                      <th className="py-3 px-3 text-center">Độ mới</th>
                      <th className="py-3 px-4 text-right">Giá niêm yết</th>
                      <th className="py-3 px-3 text-center">Hoa hồng</th>
                      <th className="py-3 px-4 text-right">Khách nhận</th>
                      <th className="py-3 px-3 text-center w-24">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {items.map((item, idx) => (
                      <tr
                        key={item.id}
                        className={`transition ${editingItemId === item.id
                          ? 'bg-amber-50/70 ring-1 ring-amber-300'
                          : 'hover:bg-brand-pink-surface/30'
                          }`}
                      >
                        <td className="py-3.5 px-3 text-center font-bold text-muted text-xs">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {item.images && item.images.length > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoModalTarget({
                                  id: item.id,
                                  name: item.name,
                                  category: item.category,
                                  size: item.size,
                                  images: item.images || [],
                                })
                              }
                              className="relative group inline-block focus:outline-none"
                              title="Xem / chụp thêm ảnh"
                            >
                              <img
                                src={item.images[0]}
                                alt={item.name}
                                className="h-10 w-10 rounded-lg object-cover border border-border shadow-2xs group-hover:opacity-80 transition"
                              />
                              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E53E8A] px-1 text-[9px] font-bold text-white shadow-xs">
                                {item.images.length}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoModalTarget({
                                  id: item.id,
                                  name: item.name,
                                  category: item.category,
                                  size: item.size,
                                  images: [],
                                })
                              }
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-dashed border-border text-muted hover:border-brand-pink hover:text-brand-highlight hover:bg-brand-pink-surface transition text-xs font-semibold"
                              title="Tải ảnh cho sản phẩm này"
                            >
                              +Ảnh
                            </button>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-ink">
                          {item.name}
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="inline-block rounded-md bg-surface-dashboard px-2 py-0.5 text-xs font-semibold text-text-secondary border border-border/60">
                            {item.brand || '—'}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-text-secondary">
                          {item.category || '—'}
                        </td>
                        <td className="py-3.5 px-3 text-center text-xs text-text-secondary">
                          <span className="font-bold">{item.size || '—'}</span>
                          {item.material && (
                            <span className="text-muted block text-[11px]">{item.material}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-center text-xs font-bold text-emerald-700">
                          {item.conditionPercent}%
                        </td>
                        <td className="py-3.5 px-4 text-right font-extrabold text-ink">
                          {formatVND(item.listedPrice)}
                        </td>
                        <td className="py-3.5 px-3 text-center text-xs font-semibold text-text-secondary">
                          {intakeType === 'consignment' ? `${item.commissionRate ?? 20}%` : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-extrabold text-brand-highlight">
                          {formatVND(item.customerPayout)}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              className="p-1.5 rounded-lg text-text-muted hover:text-brand-highlight hover:bg-brand-pink-light/60 transition"
                              title="Chỉnh sửa sản phẩm này"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="p-1.5 rounded-lg text-text-muted hover:text-state-danger hover:bg-state-danger-soft transition"
                              title="Xóa khỏi danh sách"
                              aria-label={`Xóa ${item.name}`}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
        {/* Footer controls */}
        <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-8 py-5 border-t border-border/70 bg-surface-default shrink-0 ${embedded ? 'rounded-b-2xl' : ''}`}>
          {(!embedded || apiError) && <div className="flex items-center gap-3">
            {!embedded && <button
              type="button"
              onClick={onClose}
              className="text-xs font-bold text-text-muted hover:text-text-primary transition px-2 py-1"
            >
              Hủy Bỏ
            </button>}
            {apiError && (
              <span className="text-xs font-semibold text-state-danger bg-state-danger-soft px-3 py-1 rounded-xl border border-state-danger-border max-w-md truncate" title={apiError}>
                {apiError}
              </span>
            )}
          </div>}

          <div className="flex items-center gap-3 sm:ml-auto">
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={savingDraft}
              className="flex items-center gap-2 rounded-2xl border border-border bg-surface-default px-4 py-3 text-xs font-bold text-text-primary hover:bg-surface-dashboard transition shadow-xs disabled:opacity-50"
              title="Lưu tạm đợt tiếp nhận lên máy chủ để khôi phục khi cần"
            >
              {savingDraft ? (
                <>
                  <Loader2 size={15} className="animate-spin text-brand-highlight" /> Đang lưu nháp...
                </>
              ) : draftSaveSuccess ? (
                <>
                  <CheckCircle2 size={15} className="text-emerald-600" /> Đã lưu nháp!
                </>
              ) : (
                <>
                  <Save size={15} /> Lưu Nháp Đợt
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleOpenPreview()}
              disabled={previewLoading}
              className="flex items-center gap-2 rounded-2xl border border-brand-pink/50 bg-brand-pink-light/70 hover:bg-brand-pink-light text-brand-highlight px-5 py-3 text-xs font-extrabold shadow-xs transition active:scale-95"
            >
              <FileText size={15} />
              Xem Lại Phiếu ({items.length} món)
            </button>


          </div>
        </div>
      </div>


      <Modal
        open={itemModalOpen}
        onClose={() => {
          if (!photoModalTarget && !uploadingFormImages) handleCloseItemModal();
        }}
        closeOnBackdrop={!photoModalTarget && !uploadingFormImages}
        className="!w-[calc(100vw-2rem)] !max-w-5xl"
        title={
          <span className="inline-flex flex-wrap items-center gap-2.5">
            <span>
              {editingItemId ? 'Chỉnh sửa thông tin sản phẩm' : 'Thêm sản phẩm tiếp nhận'}
            </span>
            {editingItemId ? (
              <Badge variant="warning">Đang chỉnh sửa</Badge>
            ) : (
              <Badge variant="brand">Mới</Badge>
            )}
          </span>
        }
        description="Nhập thông tin sản phẩm và tải ảnh, sau đó bấm thêm để lưu vào danh sách sản phẩm."
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="rounded-xl bg-brand-pink-surface px-3.5 py-2 border border-brand-pink-light/60">
              <span className="text-xs text-muted">Dự kiến khách nhận: </span>
              <span className="text-sm font-extrabold text-brand-highlight">
                {formatVND(
                  Math.round(
                    itemForm.listedPrice *
                    (intakeType === 'buyout'
                      ? 0.5
                      : (100 - (itemForm.commissionRate ?? commissionShop)) / 100),
                  ),
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!editingItemId && (itemForm.name || itemForm.brandId || itemForm.listedPrice > 0 || itemForm.description) && (
                <Button variant="ghost" size="sm" onClick={() => { setItemForm(emptyItemForm(commissionShop)); setImageUploadError(null); }}>
                  Làm mới ô nhập
                </Button>
              )}
              <Button variant="outline" disabled={uploadingFormImages} onClick={editingItemId ? handleCancelEdit : handleCloseItemModal}>
                {editingItemId ? 'Hủy sửa' : 'Hủy'}
              </Button>
              <Button
                onClick={handleSaveItemFromForm}
                disabled={uploadingFormImages}
                startIcon={editingItemId ? <CheckCircle2 size={16} /> : <Plus size={16} />}
              >
                {editingItemId ? 'Lưu thay đổi' : 'Thêm sản phẩm'}
              </Button>
            </div>
          </div>
        }
      >
        <div id="reception-item-form-section" className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] lg:divide-x lg:divide-border/70">
          {/* Cột trái: Thông tin sản phẩm */}
          <div className="pb-5 lg:pb-0 lg:pr-6 space-y-4">
            <h3 className="text-sm font-bold text-ink">Thông tin sản phẩm</h3>

            <Input
              label="Tên sản phẩm *"
              placeholder="VD: Áo khoác dạ nữ dáng dài..."
              value={itemForm.name}
              maxLength={200}
              error={itemFormErrors.name}
              onChange={event => {
                const formatted = capitalizeFirstLetter(event.target.value);
                setItemForm(prev => ({ ...prev, name: formatted }));
                clearItemFormError('name');
              }}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Combobox
                label="Thương hiệu *"
                value={itemForm.brandId}
                placeholder="Chọn thương hiệu"
                error={itemFormErrors.brandId}
                menuClassName="max-h-48"
                options={brands.map(brand => ({ value: brand.id, label: brand.name }))}
                onChange={value => {
                  const brand = brands.find(b => b.id === value);
                  if (brand) {
                    const rate = brand.defaultCommissionRate > 0 ? brand.defaultCommissionRate : getTierDefaultCommissionRate(brand.tier, tierRates);
                    setItemForm(prev => ({
                      ...prev,
                      brandId: brand.id,
                      brand: brand.name,
                      commissionRate: rate,
                      commissionRateInput: String(rate),
                    }));
                    clearItemFormError('brandId');
                    clearItemFormError('commissionRate');
                  }
                }}
              />
              <Combobox
                label="Danh mục *"
                value={itemForm.categoryId}
                placeholder="Chọn danh mục"
                error={itemFormErrors.categoryId}
                menuClassName="max-h-48"
                options={categories.map(category => ({ value: category.id, label: category.name }))}
                onChange={value => {
                  const cat = categories.find(c => c.id === value);
                  setItemForm(prev => ({
                    ...prev,
                    categoryId: value,
                    category: cat?.name || '',
                  }));
                  clearItemFormError('categoryId');
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Combobox
                label="Kích thước *"
                value={itemForm.size}
                placeholder="Chọn kích thước"
                error={itemFormErrors.size}
                menuClassName="max-h-48"
                options={COMMON_SIZES.map(value => ({ value, label: value }))}
                onChange={value => {
                  setItemForm(prev => ({ ...prev, size: value }));
                  clearItemFormError('size');
                }}
              />
              <Combobox
                label="Chất liệu"
                value={itemForm.material || ''}
                placeholder="Chọn chất liệu"
                menuClassName="max-h-48"
                options={COMMON_MATERIALS.map(value => ({ value, label: value }))}
                onChange={value => setItemForm(prev => ({ ...prev, material: value }))}
              />
            </div>

            <div className={`grid grid-cols-1 gap-4 ${intakeType === 'consignment' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
              <SafeMoneyInput
                label="Giá niêm yết (đ) *"
                maxDigits={12}
                value={itemForm.listedPrice > 0 ? itemForm.listedPrice : null}
                error={itemFormErrors.listedPrice}
                onChange={val => {
                  setItemForm(prev => ({ ...prev, listedPrice: val ?? 0 }));
                  clearItemFormError('listedPrice');
                }}
              />
              <Input
                label="Độ mới (%)"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="0 - 100"
                maxLength={3}
                value={itemForm.conditionPercentInput}
                error={itemFormErrors.conditionPercent}
                onCompositionStart={() => { percentComposingRef.current = true; }}
                onCompositionEnd={event => {
                  percentComposingRef.current = false;
                  const digits = event.currentTarget.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 3);
                  if (digits === '') {
                    setItemForm(prev => ({ ...prev, conditionPercentInput: '', conditionPercent: 0 }));
                    clearItemFormError('conditionPercent');
                    return;
                  }
                  const num = Number(digits);
                  setItemForm(prev => ({ ...prev, conditionPercentInput: digits, conditionPercent: num }));
                  if (num > 100) setItemFormErrors(prev => ({ ...prev, conditionPercent: 'Độ mới từ 0% đến 100%.' }));
                  else clearItemFormError('conditionPercent');
                }}
                onChange={event => {
                  if (percentComposingRef.current || (event.nativeEvent as InputEvent | undefined)?.isComposing) {
                    setItemForm(prev => ({ ...prev, conditionPercentInput: event.target.value }));
                    return;
                  }
                  const digits = event.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 3);
                  if (digits === '') {
                    setItemForm(prev => ({ ...prev, conditionPercentInput: '', conditionPercent: 0 }));
                    clearItemFormError('conditionPercent');
                    return;
                  }
                  const num = Number(digits);
                  if (num > 100) {
                    setItemForm(prev => ({ ...prev, conditionPercentInput: digits, conditionPercent: num }));
                    setItemFormErrors(prev => ({ ...prev, conditionPercent: 'Độ mới từ 0% đến 100%.' }));
                    return;
                  }
                  setItemForm(prev => ({ ...prev, conditionPercentInput: digits, conditionPercent: num }));
                  clearItemFormError('conditionPercent');
                }}
              />
              {intakeType === 'consignment' && (
                <Input
                  label="Hoa hồng shop (%)"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0 - 100"
                  maxLength={6}
                  value={itemForm.commissionRateInput}
                  error={itemFormErrors.commissionRate}
                  onCompositionStart={() => { commissionComposingRef.current = true; }}
                  onCompositionEnd={event => {
                    commissionComposingRef.current = false;
                    const cleaned = event.currentTarget.value.replace(/,/g, '.').replace(/[^\d.]/g, '');
                    const dotIdx = cleaned.indexOf('.');
                    const rawWhole = (dotIdx >= 0 ? cleaned.slice(0, dotIdx) : cleaned).replace(/^0+(?=\d)/, '').slice(0, 3);
                    const rawFrac = dotIdx >= 0 ? cleaned.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2) : null;
                    const normalized = rawFrac === null ? rawWhole : `${rawWhole || '0'}.${rawFrac}`;
                    if (normalized === '') {
                      setItemForm(prev => ({ ...prev, commissionRateInput: '', commissionRate: undefined }));
                      clearItemFormError('commissionRate');
                      return;
                    }
                    const parsed = Number(normalized);
                    setItemForm(prev => ({
                      ...prev,
                      commissionRateInput: normalized,
                      commissionRate: Number.isFinite(parsed) ? parsed : undefined,
                    }));
                    if (!Number.isFinite(parsed) || parsed > 100) {
                      setItemFormErrors(prev => ({ ...prev, commissionRate: 'Hoa hồng shop từ 0% đến 100%.' }));
                    } else {
                      clearItemFormError('commissionRate');
                    }
                  }}
                  onChange={event => {
                    if (commissionComposingRef.current || (event.nativeEvent as InputEvent | undefined)?.isComposing) {
                      setItemForm(prev => ({ ...prev, commissionRateInput: event.target.value }));
                      return;
                    }
                    const cleaned = event.target.value.replace(/,/g, '.').replace(/[^\d.]/g, '');
                    const dotIdx = cleaned.indexOf('.');
                    const rawWhole = (dotIdx >= 0 ? cleaned.slice(0, dotIdx) : cleaned).replace(/^0+(?=\d)/, '').slice(0, 3);
                    const rawFrac = dotIdx >= 0 ? cleaned.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2) : null;
                    const normalized = rawFrac === null ? rawWhole : `${rawWhole || '0'}.${rawFrac}`;
                    if (normalized === '') {
                      setItemForm(prev => ({ ...prev, commissionRateInput: '', commissionRate: undefined }));
                      clearItemFormError('commissionRate');
                      return;
                    }
                    const parsed = Number(normalized);
                    setItemForm(prev => ({
                      ...prev,
                      commissionRateInput: normalized,
                      commissionRate: Number.isFinite(parsed) ? parsed : undefined,
                    }));
                    if (!Number.isFinite(parsed) || parsed > 100) {
                      setItemFormErrors(prev => ({ ...prev, commissionRate: 'Hoa hồng shop từ 0% đến 100%.' }));
                    } else {
                      clearItemFormError('commissionRate');
                    }
                  }}
                />
              )}
            </div>

            <div>
              <label htmlFor="reception-item-notes" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink">
                Ghi chú thêm (nếu có)
              </label>
              <textarea
                id="reception-item-notes"
                rows={3}
                maxLength={500}
                value={itemForm.description}
                onChange={event => setItemForm(prev => ({ ...prev, description: event.target.value }))}
                placeholder="Ghi chú tình trạng hoặc mô tả sản phẩm..."
                className="w-full rounded-xl border border-border bg-paper px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted focus:border-brand-pink-focus focus:ring-2 focus:ring-brand-pink/30"
              />
            </div>
          </div>

          {/* Cột phải: Hình ảnh sản phẩm & Thông tin dự kiến */}
          <div className="min-w-0 pt-5 border-t border-border/70 lg:border-t-0 lg:pt-0 lg:pl-6 space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">Hình ảnh sản phẩm</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  startIcon={<Camera size={14} />}
                  onClick={() =>
                    setPhotoModalTarget({
                      id: 'form',
                      name: itemForm.name || 'Sản phẩm',
                      category: itemForm.category,
                      size: itemForm.size,
                      images: itemForm.images,
                    })
                  }
                >
                  Chụp camera
                </Button>
              </div>

              <input
                ref={modalFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={event => void handleUploadFormFiles(event.target.files)}
              />

              <div
                role="button"
                tabIndex={0}
                onClick={() => { if (!uploadingFormImages) modalFileInputRef.current?.click(); }}
                onKeyDown={event => {
                  if ((event.key === 'Enter' || event.key === ' ') && !uploadingFormImages) {
                    event.preventDefault();
                    modalFileInputRef.current?.click();
                  }
                }}
                onDragOver={event => { event.preventDefault(); setDragOverImages(true); }}
                onDragLeave={() => setDragOverImages(false)}
                onDrop={event => {
                  event.preventDefault();
                  setDragOverImages(false);
                  void handleUploadFormFiles(event.dataTransfer.files);
                }}
                className={`rounded-2xl border border-dashed px-4 py-6 text-center transition cursor-pointer ${
                  dragOverImages
                    ? 'border-brand-highlight bg-brand-pink-surface/70'
                    : 'border-brand-pink/45 bg-brand-pink-surface/30 hover:border-brand-highlight hover:bg-brand-pink-surface/50'
                } ${uploadingFormImages ? 'pointer-events-none opacity-70' : ''}`}
              >
                <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-brand-pink-light/70 text-brand-highlight">
                  {uploadingFormImages ? <Loader2 size={20} className="animate-spin" /> : <UploadCloud size={20} />}
                </div>
                <p className="text-xs font-medium text-ink">
                  {uploadingFormImages ? (
                    'Đang tải ảnh lên...'
                  ) : (
                    <>
                      Kéo thả ảnh vào đây hoặc <span className="font-bold text-brand-highlight">chọn tệp</span>
                    </>
                  )}
                </p>
                <p className="mt-1 text-[11px] text-muted">Hỗ trợ JPG, PNG (tối đa 10MB)</p>
              </div>

              {imageUploadError && (
                <p role="alert" className="text-xs font-medium text-state-danger">
                  {imageUploadError}
                </p>
              )}

              {itemForm.images.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <div
                    ref={imageStripRef}
                    onScroll={() => {
                      syncImageCarousel();
                      setIsImageScrolling(true);
                      if (imageScrollTimerRef.current) clearTimeout(imageScrollTimerRef.current);
                      imageScrollTimerRef.current = setTimeout(() => setIsImageScrolling(false), 180);
                    }}
                    onWheel={(event) => {
                      const el = event.currentTarget;
                      if (el.scrollWidth > el.clientWidth && event.deltaY !== 0) {
                        event.preventDefault();
                        el.scrollBy({ left: event.deltaY, behavior: 'smooth' });
                      }
                    }}
                    className="flex min-w-0 flex-nowrap items-center gap-2.5 overflow-x-auto scroll-smooth snap-x snap-mandatory py-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                  >
                    <button
                      type="button"
                      disabled={uploadingFormImages}
                      onClick={() => modalFileInputRef.current?.click()}
                      title="Thêm ảnh"
                      aria-label="Thêm ảnh sản phẩm"
                      className="flex h-[70px] w-[70px] shrink-0 snap-start items-center justify-center rounded-xl border border-dashed border-brand-lavender/80 bg-white/80 text-brand-highlight transition duration-200 hover:border-brand-highlight hover:bg-brand-pink-surface active:scale-95 disabled:opacity-50"
                    >
                      <Plus size={18} />
                    </button>
                    {itemForm.images.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className={`relative h-[70px] w-[70px] shrink-0 snap-start rounded-xl border border-border bg-white shadow-2xs transition-all duration-300 ease-out animate-inv-pop hover:-translate-y-0.5 hover:shadow-md ${
                          isImageScrolling ? 'scale-[0.97] opacity-90' : 'scale-100 opacity-100'
                        }`}
                      >
                        <img src={url} alt={`Ảnh ${idx + 1}`} className="h-full w-full rounded-xl object-cover" />
                        <button
                          type="button"
                          onClick={() => handleRemoveFormImage(url)}
                          title="Xóa ảnh này"
                          aria-label={`Xóa ảnh ${idx + 1}`}
                          className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-white/95 text-ink shadow-sm transition hover:bg-state-danger-soft hover:text-state-danger"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {hasImageOverflow && (
                    <div className="flex items-center justify-center gap-1.5 pt-0.5" role="tablist" aria-label="Điều hướng ảnh sản phẩm">
                      {([0, 1, 2] as const).map((dotIndex) => {
                        const isActive = activeImageDot === dotIndex;
                        return (
                          <button
                            key={dotIndex}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            aria-label={`Xem nhóm ảnh ${dotIndex + 1}`}
                            onClick={() => scrollImageStripToDot(dotIndex)}
                            className={`h-2 rounded-full transition-all duration-300 ease-out cursor-pointer ${
                              isActive
                                ? 'w-5 bg-brand-highlight shadow-2xs'
                                : 'w-2 bg-brand-lavender/70 hover:bg-brand-pink/70'
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border border-brand-pink-light/80 bg-white shadow-2xs">
              <div className="border-b border-brand-pink-light/60 bg-brand-pink-surface/80 px-4 py-2.5">
                <h4 className="text-xs font-bold text-ink">Thông tin dự kiến</h4>
              </div>
              <div className="space-y-2.5 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-text-secondary">Giá niêm yết</span>
                  <span className="font-semibold text-ink">{formatVND(itemForm.listedPrice || 0)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-text-secondary">Độ mới (%)</span>
                  <span className="font-semibold text-ink">{Number.isFinite(itemForm.conditionPercent) ? itemForm.conditionPercent : 0}%</span>
                </div>
                {intakeType === 'consignment' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-text-secondary">Hoa hồng shop (%)</span>
                    <span className="font-semibold text-ink">{itemForm.commissionRate ?? commissionShop}%</span>
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-brand-pink-light/70 bg-brand-pink-surface/50 px-3.5 py-2.5">
                  <span className="font-semibold text-ink">Số tiền dự kiến nhận</span>
                  <span className="text-base font-extrabold text-brand-highlight">
                    {formatVND(
                      Math.round(
                        itemForm.listedPrice *
                        (intakeType === 'buyout'
                          ? 0.5
                          : (100 - (itemForm.commissionRate ?? commissionShop)) / 100),
                      ),
                    )}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        className="max-w-md"
        title="Xác nhận xóa sản phẩm"
        description="Sản phẩm sẽ bị gỡ khỏi danh sách tiếp nhận hiện tại."
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Hủy
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deleteTarget) {
                  handleRemoveItem(deleteTarget.id);
                }
                setDeleteTarget(null);
              }}
            >
              Xác nhận xóa
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <div className="space-y-3 text-sm text-text-secondary">
            <p>
              Bạn có chắc chắn muốn xóa sản phẩm{' '}
              <span className="font-bold text-ink">{deleteTarget.name}</span> khỏi danh sách không?
            </p>
            <div className="rounded-xl border border-brand-pink-light/70 bg-brand-pink-surface/40 px-3.5 py-2.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-muted">Phân loại</span>
                <span className="font-semibold text-ink">
                  {[deleteTarget.brand, deleteTarget.category, deleteTarget.size]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-muted">Giá niêm yết</span>
                <span className="font-bold text-brand-highlight">
                  {formatVND(deleteTarget.listedPrice)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {photoModalTarget && (
        <ItemPhotoModal
          open={Boolean(photoModalTarget)}
          onClose={() => setPhotoModalTarget(null)}
          itemName={photoModalTarget.name || 'Sản phẩm'}
          itemCategory={photoModalTarget.category || ''}
          itemSize={photoModalTarget.size || ''}
          images={photoModalTarget.images || []}
          onImagesChange={(newImages) =>
            handleImagesChange(photoModalTarget.id, newImages)
          }
        />
      )}


      {printModalOpen && createdContract && (
        <ReceptionPrintModal
          open={printModalOpen}
          onClose={handleClosePrintModal}
          contract={createdContract}
          items={items}
          commissionShop={commissionShop}
          signature={signature}
          terms={receptionTemplate?.effectiveTerms || receptionTemplate?.defaultTerms}
          note={batchNote}
          template={receptionTemplate}
          employee={{ name: user?.fullName || 'Nhân viên tiếp nhận', title: user?.roles?.[0] || 'Nhân viên tiếp nhận', phone: user?.phoneNumber }}
          customerDetails={{ email: customerEmail, identity: customerExtra.identityNumber, address: customerExtra.address, bankCode: customerExtra.bankCode, bankAccount: customerExtra.bankAccountNumber, bankHolder: customerExtra.bankAccountHolderName }}
        />
      )}

      {previewOpen && (
        <div className="fixed inset-0 z-70 flex items-center justify-center p-3 sm:p-5 md:p-6 bg-slate-900/70 backdrop-blur-md animate-in fade-in duration-150">
          <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl bg-surface-default shadow-2xl border border-border/80 overflow-hidden text-text-primary font-sans">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/70 bg-surface-dashboard/80 shrink-0">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-pink-light text-brand-highlight shadow-xs">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-text-primary">
                    Xem Lại Hợp Đồng & Ký Tên Tiếp Nhận
                  </h3>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    Kiểm tra các điều khoản theo hợp đồng mẫu và ký xác nhận trực tiếp vào ô BÊN B bên dưới.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { if (!submitting) { setSignature(null); setPreviewOpen(false); } }}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-text-muted hover:text-text-primary hover:bg-surface-default transition"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <UnifiedContractSheet
                title={receptionTemplate?.title || (intakeType === 'buyout' ? 'BIÊN BẢN THU MUA ĐỨT HÀNG HÓA' : 'HỢP ĐỒNG DỊCH VỤ KÝ GỬI THỜI TRANG')}
                organizationName={receptionTemplate?.organizationName || 'CỬA HÀNG OLD CLOTHES STORE (OCS)'}
                headerText={receptionTemplate?.headerText}
                footerText={receptionTemplate?.footerText}
                contractNumber="[TẠO MỚI KHI LƯU]"
                signedAt={signedDateObj.toISOString()}
                endsAt={endDate.toISOString()}
                expiryHandling={expiryHandling}
                employeeName={user?.fullName || 'Nhân viên tiếp nhận'}
                employeeTitle={user?.roles?.[0] || 'Nhân viên tiếp nhận'}
                employeePhone={user?.phoneNumber || null}
                customerName={customerName}
                customerPhone={customerPhone}
                customerEmail={customerEmail || null}
                customerIdentity={customerExtra.identityNumber || null}
                customerAddress={customerExtra.address || null}
                bankCode={customerExtra.bankCode || null}
                bankAccountNumber={customerExtra.bankAccountNumber || null}
                bankAccountHolderName={customerExtra.bankAccountHolderName || null}
                products={items.map((it, idx) => ({
                  id: it.id,
                  name: it.name,
                  barcode: (it as any).barcode || `OCS-AUTO-${idx + 1}`,
                  brandName: it.brand,
                  categoryName: it.category,
                  size: it.size,
                  material: it.material,
                  conditionPercentage: Number(it.condition.replace(/[^0-9]/g, '')) || 95,
                  listedPrice: it.listedPrice,
                  agreedCommissionRate: intakeType === 'consignment' ? it.commissionRate : 0,
                  customerPayout: it.customerPayout,
                }))}
                terms={intakeType === 'buyout' ? BUYOUT_RECEPTION_TERMS : (receptionTemplate?.effectiveTerms || receptionTemplate?.defaultTerms)}
                batchNote={batchNote || null}
                isDraftPreview={true}
                signatureNode={
                  <ContractSignature
                    value={signature}
                    onChange={setSignature}
                    disabled={submitting || readingSignature}
                    onReadingChange={setReadingSignature}
                    compact={true}
                  />
                }
              />

              {apiError && <p role="alert" className="text-sm font-semibold text-state-danger text-center">{apiError}</p>}
            </div>

            <div className="flex items-center justify-between px-6 py-4 border-t border-border/70 bg-surface-default shrink-0">
              <button
                type="button"
                onClick={() => { if (!submitting) { setSignature(null); setPreviewOpen(false); } }}
                className="flex items-center gap-1.5 rounded-2xl border border-border bg-surface-default hover:bg-surface-dashboard px-4 py-2.5 text-xs font-bold text-text-secondary transition"
              >
                <RotateCcw size={14} /> Quay lại chỉnh sửa
              </button>

              <div className="flex items-center gap-3">
                {!signature && (
                  <span className="text-xs text-amber-600 font-semibold italic">
                    * Vui lòng ký tên vào ô BÊN B trên hợp đồng
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleSubmitReception}
                  disabled={submitting || readingSignature || !signature}
                  style={{ color: '#FFFFFF' }}
                  className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-brand-pink to-brand-pink-hover hover:opacity-95 px-6 py-2.5 text-xs font-extrabold !text-white shadow-md transition active:scale-95 disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin text-white" /> Đang lưu phiếu...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} className="text-white" /> Xác Nhận & Lưu Phiếu Tiếp Nhận
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
