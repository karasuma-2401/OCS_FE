import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ErrorState, SkeletonLoading } from '@/components/shared';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function PdfPage({ document, number, width }: { document: PDFDocumentProxy; number: number; width: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let renderTask: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | null = null;
    void document.getPage(number).then(page => {
      if (!active || !canvasRef.current) return;
      const base = page.getViewport({ scale: 1 });
      const cssScale = Math.max(0.4, (width - 32) / base.width);
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: cssScale * pixelRatio });
      const canvas = canvasRef.current;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${Math.floor(viewport.width / pixelRatio)}px`;
      canvas.style.height = `${Math.floor(viewport.height / pixelRatio)}px`;
      renderTask = page.render({ canvas, viewport });
      return renderTask.promise;
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; renderTask?.cancel(); };
  }, [document, number, width]);

  return <div className="mx-auto w-fit max-w-full">
    <p className="mb-2 text-center text-xs text-muted">Trang {number} / {document.numPages}</p>
    {error ? <p className="p-6 text-sm text-state-danger">Không thể hiển thị trang {number}.</p> : <canvas ref={canvasRef} className="block max-w-full bg-white" aria-label={`Trang PDF ${number}`} />}
  </div>;
}

export function ContractPdfPreview({ url }: { url: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    setWidth(node.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    setDocument(null);
    setError('');
    const task = pdfjs.getDocument({ url });
    void task.promise.then(pdf => { if (active) setDocument(pdf); }).catch(err => {
      if (active) setError(err instanceof Error ? err.message : 'Không thể đọc PDF.');
    });
    return () => { active = false; void task.destroy(); };
  }, [url]);

  return <div ref={containerRef} aria-label="Các trang PDF hợp đồng mẫu" className="overflow-visible">
    {error ? <ErrorState title="Không thể xem trước PDF" description={error} /> : !document ? <SkeletonLoading variant="detail" label="Đang hiển thị PDF…" /> : <div className="space-y-6">{Array.from({ length: document.numPages }, (_, index) => <PdfPage key={index + 1} document={document} number={index + 1} width={width} />)}</div>}
  </div>;
}
