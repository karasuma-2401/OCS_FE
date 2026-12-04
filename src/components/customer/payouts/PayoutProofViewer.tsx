import React, { useEffect, useState } from 'react';
import { FileText, Download, Maximize2, AlertCircle, ExternalLink } from 'lucide-react';
import { customerPayoutsApi } from '@/api/customerPayouts';
import { Button } from '@/components/shared/Button';
import { Skeleton } from '@/components/shared/Skeleton';
import { Modal } from '@/components/shared/Modal';

interface PayoutProofViewerProps {
  payoutId: string;
  payoutNumber: string;
  bankTransactionReference?: string | null;
  className?: string;
}

export const PayoutProofViewer: React.FC<PayoutProofViewerProps> = ({
  payoutId,
  payoutNumber,
  bankTransactionReference,
  className = '',
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setLoading(true);
    setError(false);

    const controller = new AbortController();

    customerPayoutsApi
      .proof(payoutId, controller.signal)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setImageUrl(objectUrl);
      })
      .catch(() => {
        if (controller.signal.aborted || !active) return;
        setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [payoutId]);

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-ink">
          <FileText size={15} className="text-brand-highlight" aria-hidden="true" />
          <span>Chứng từ chuyển khoản thực tế</span>
        </div>
        {bankTransactionReference && (
          <span className="inline-flex items-center rounded-md bg-paper border border-border px-2 py-0.5 text-[11px] font-medium text-muted">
            Mã GD: <strong className="ml-1 text-ink">{bankTransactionReference}</strong>
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-paper p-6">
          <div className="space-y-2 text-center">
            <Skeleton className="mx-auto h-32 w-48 rounded-lg" />
            <p className="text-xs text-muted">Đang tải chứng từ thanh toán...</p>
          </div>
        </div>
      ) : error || !imageUrl ? (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-paper/60 p-4 text-xs text-muted">
          <AlertCircle size={18} className="shrink-0 text-state-warning-icon" />
          <div>
            <p className="font-semibold text-ink">Chưa có ảnh chứng từ hoặc không thể tải</p>
            <p className="text-muted">
              {bankTransactionReference
                ? `Vui lòng đối chiếu với mã giao dịch ngân hàng: ${bankTransactionReference}`
                : 'Cửa hàng chưa đính kèm ảnh ủy nhiệm chi hoặc chứng từ không khả dụng.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="relative group overflow-hidden rounded-xl border border-border bg-paper shadow-xs">
          <div className="relative max-h-60 w-full overflow-hidden bg-black/5 flex items-center justify-center p-2">
            <img
              src={imageUrl}
              alt={`Chứng từ chuyển khoản ${payoutNumber}`}
              className="max-h-56 max-w-full rounded object-contain transition-transform duration-200 group-hover:scale-[1.02]"
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="bg-white/95 text-xs shadow-xs hover:bg-white"
                startIcon={<Maximize2 size={14} />}
                onClick={() => setLightboxOpen(true)}
              >
                Phóng to
              </Button>
              <a
                href={imageUrl}
                download={`chung-tu-${payoutNumber}.png`}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-xl bg-button-pastel px-3 py-1.5 text-xs font-bold text-brand-ink shadow-xs hover:bg-button-pastel-hover transition"
              >
                <Download size={14} />
                <span>Tải ảnh</span>
              </a>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border bg-white px-3 py-2 text-xs text-muted">
            <span>Bấm vào ảnh để xem chi tiết cỡ lớn</span>
            <button
              type="button"
              className="inline-flex items-center gap-1 font-semibold text-brand-highlight hover:underline"
              onClick={() => setLightboxOpen(true)}
            >
              Xem chi tiết <ExternalLink size={12} />
            </button>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxOpen && imageUrl && (
        <Modal
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          title={`Chứng từ chuyển khoản - Lệnh ${payoutNumber}`}
          description={
            bankTransactionReference
              ? `Mã giao dịch ngân hàng: ${bankTransactionReference}`
              : 'Ủy nhiệm chi / Hóa đơn chuyển khoản từ cửa hàng'
          }
          className="!max-w-4xl"
          footer={
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <span className="text-xs text-muted">
                Đối soát số tiền và số tài khoản người nhận trên chứng từ
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={imageUrl}
                  download={`chung-tu-${payoutNumber}.png`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-button-pastel px-3 py-2 text-xs font-bold text-brand-ink hover:bg-button-pastel-hover"
                >
                  <Download size={15} />
                  <span>Tải ảnh gốc</span>
                </a>
                <Button variant="outline" size="sm" onClick={() => setLightboxOpen(false)}>
                  Đóng
                </Button>
              </div>
            </div>
          }
        >
          <div className="flex items-center justify-center overflow-auto rounded-xl bg-slate-900/90 p-3 min-h-[400px] max-h-[75vh]">
            <img
              src={imageUrl}
              alt={`Chứng từ chuyển khoản ${payoutNumber}`}
              className="max-h-[70vh] max-w-full rounded object-contain shadow-2xl"
            />
          </div>
        </Modal>
      )}
    </div>
  );
};
