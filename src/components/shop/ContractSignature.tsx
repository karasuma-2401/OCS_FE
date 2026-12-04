import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Eraser, Upload } from 'lucide-react';
import type { ContractImage } from '@/api/contracts';
import { AlertBanner, Badge, Button, InlineError } from '@/components/shared';

interface Props {
  value: ContractImage | null;
  onChange: (value: ContractImage | null) => void;
  disabled: boolean;
  onReadingChange: (reading: boolean) => void;
  compact?: boolean;
}

export function ContractSignature({ value, onChange, disabled, onReadingChange, compact = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [error, setError] = useState('');
  const [uploaded, setUploaded] = useState(false);

  useEffect(() => {
    if (!value) {
      const element = canvas.current;
      element?.getContext('2d')?.clearRect(0, 0, element.width, element.height);
      setUploaded(false);
      return;
    }
    if (value.data && !drawing.current) {
      const img = new Image();
      img.onload = () => {
        const el = canvas.current;
        if (!el) return;
        const ctx = el.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, el.width, el.height);
          // Scale to fit canvas maintaining aspect ratio
          const scale = Math.min(el.width / img.width, el.height / img.height);
          const x = (el.width - img.width * scale) / 2;
          const y = (el.height - img.height * scale) / 2;
          ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
        }
      };
      img.src = `data:${value.contentType || 'image/png'};base64,${value.data}`;
    }
  }, [value]);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * event.currentTarget.width) / rect.width,
      y: ((event.clientY - rect.top) * event.currentTarget.height) / rect.height,
    };
  };

  const clear = () => {
    const el = canvas.current;
    el?.getContext('2d')?.clearRect(0, 0, el.width, el.height);
    setUploaded(false);
    setError('');
    onChange(null);
  };

  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    if (uploaded) clear();
    const ctx = event.currentTarget.getContext('2d');
    if (!ctx) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    ctx.strokeStyle = '#18211D';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const p = point(event);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 0.01, p.y + 0.01);
    ctx.stroke();
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = event.currentTarget.getContext('2d');
    if (!ctx) return;
    const p = point(event);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const finish = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    drawing.current = false;
    const data = event.currentTarget.toDataURL('image/png').split(',')[1];
    onChange({ contentType: 'image/png', data });
  };

  const upload = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size === 0 || file.size > 512 * 1024) {
      setError('Chọn ảnh PNG hoặc JPEG tối đa 512 KB.');
      return;
    }
    onReadingChange(true);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setError('Không thể đọc ảnh chữ ký.');
        onReadingChange(false);
        return;
      }
      const image = new Image();
      image.onload = () => {
        if (image.width > 3000 || image.height > 3000 || !image.width || !image.height) {
          setError('Kích thước ảnh tối đa 3000 × 3000 pixel.');
          onReadingChange(false);
          return;
        }
        canvas.current?.getContext('2d')?.clearRect(0, 0, 800, 250);
        setError('');
        setUploaded(true);
        onChange({ contentType: file.type, data: (reader.result as string).split(',')[1] });
        onReadingChange(false);
      };
      image.onerror = () => {
        setError('Không thể đọc ảnh chữ ký.');
        onReadingChange(false);
      };
      image.src = reader.result;
    };
    reader.onerror = () => {
      setError('Không thể đọc ảnh chữ ký.');
      onReadingChange(false);
    };
    reader.readAsDataURL(file);
  };

  if (compact) {
    return (
      <div className="flex w-full flex-col items-center">
        <canvas
          ref={canvas}
          width={600}
          height={180}
          aria-label="Vùng ký tên khách hàng"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={finish}
          className="h-20 w-full cursor-crosshair touch-none rounded-lg border border-border bg-surface-default shadow-2xs"
        />
        <div className="mt-1 flex w-full items-center justify-between px-1 text-[11px]">
          <div className="flex items-center gap-2">
            <label className="cursor-pointer font-medium text-brand-highlight hover:underline has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
              Tải ảnh
              <input
                type="file"
                accept="image/png,image/jpeg"
                disabled={disabled}
                className="hidden"
                onChange={e => {
                  upload(e.currentTarget.files?.[0]);
                  e.currentTarget.value = '';
                }}
              />
            </label>
            {value && (
              <button
                type="button"
                disabled={disabled}
                onClick={clear}
                className="font-medium text-state-danger hover:underline disabled:opacity-50"
              >
                Xóa chữ ký
              </button>
            )}
          </div>
          {value ? (
            <span className="text-[10px] font-semibold text-state-success-strong">✓ Đã có chữ ký</span>
          ) : (
            <span className="text-[10px] italic text-muted">Ký trực tiếp tại đây</span>
          )}
        </div>
        {error && <div className="w-full"><InlineError>{error}</InlineError></div>}
      </div>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-brand-ink">Chữ ký khách hàng</h2>
          <p className="mt-0.5 text-xs text-muted">
            Ký trực tiếp bằng chuột hoặc màn hình cảm ứng, hoặc tải lên ảnh chữ ký.
          </p>
        </div>
        {value && <Badge variant="success">Đã có chữ ký</Badge>}
      </div>

      <canvas
        ref={canvas}
        width={800}
        height={250}
        aria-label="Vùng ký tên khách hàng"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        className="h-40 w-full cursor-crosshair touch-none rounded-xl border border-border bg-surface-default"
      />

      {uploaded && value && (
        <img
          src={`data:${value.contentType};base64,${value.data}`}
          alt="Ảnh chữ ký đã chọn"
          className="max-h-28 max-w-full rounded-lg border border-border bg-surface-default object-contain p-2"
        />
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-1.5 text-xs font-bold text-brand-ink transition hover:border-brand-pink hover:bg-brand-pink-surface focus-within:outline-2 focus-within:outline-brand-pink-focus has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55">
          <Upload size={14} aria-hidden="true" />
          <span>Tải ảnh chữ ký</span>
          <input
            type="file"
            accept="image/png,image/jpeg"
            disabled={disabled}
            className="sr-only"
            onChange={e => {
              upload(e.currentTarget.files?.[0]);
              e.currentTarget.value = '';
            }}
          />
        </label>

        <Button
          variant="outline"
          size="sm"
          disabled={disabled || !value}
          onClick={clear}
          startIcon={<Eraser size={14} aria-hidden="true" />}
        >
          Xóa chữ ký
        </Button>
      </div>

      {error && (
        <AlertBanner
          variant="error"
          compact
          description={error}
          onClose={() => setError('')}
        />
      )}

      <p className="text-xs text-muted">
        Ảnh PNG/JPEG tối đa 512 KB. Đây là chữ ký xác nhận của khách hàng trên hợp đồng tiếp nhận.
      </p>
    </section>
  );
}
