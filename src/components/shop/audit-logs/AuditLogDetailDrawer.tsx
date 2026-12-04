import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Filter, Layers, Lock, X } from 'lucide-react';
import { auditLogsApi, type AuditLogItem } from '@/api/auditLogs';
import { Badge, Button, Skeleton } from '@/components/shared';
import {
  formatDateTimeParts,
  formatShortEntityId,
  getActionPresentation,
  getActorTypeLabel,
  getEntityLabel,
  getSourceLabel,
  parseAuditChanges,
} from './auditLogLabels';

interface AuditLogDetailDrawerProps {
  log: AuditLogItem | null;
  onClose: () => void;
  onSelectLog: (log: AuditLogItem) => void;
  onFilterByCorrelation: (correlationId: string) => void;
}

function formatPrettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function AuditLogDetailDrawer({
  log,
  onClose,
  onSelectLog,
  onFilterByCorrelation,
}: AuditLogDetailDrawerProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const [viewMode, setViewMode] = useState<'diff' | 'json'>('diff');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [relatedLogs, setRelatedLogs] = useState<AuditLogItem[]>([]);
  const [relatedLoading, setRelatedLoading] = useState(false);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!log) return;
    setViewMode('diff');
    setCopiedKey(null);
  }, [log?.id]);

  useEffect(() => {
    if (!log) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [log !== null]);

  useEffect(() => {
    const correlationId = log?.correlationId;
    if (!log || !correlationId || log.relatedCount <= 0) {
      setRelatedLogs([]);
      setRelatedLoading(false);
      return;
    }

    let cancelled = false;
    setRelatedLoading(true);
    void auditLogsApi
      .related(correlationId)
      .then(items => {
        if (!cancelled) {
          setRelatedLogs(items.filter(item => item.id !== log.id));
        }
      })
      .catch(() => {
        if (!cancelled) setRelatedLogs([]);
      })
      .finally(() => {
        if (!cancelled) setRelatedLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [log?.id, log?.correlationId, log?.relatedCount]);

  if (!log) return null;

  const actionMeta = getActionPresentation(log.action, log.entityType);
  const entityLabel = getEntityLabel(log.entityType);
  const sourceLabel = getSourceLabel(log.source);
  const actorDisplay =
    log.actorName || (log.actorType === 'System' ? 'Hệ thống tự động' : 'Ẩn danh');
  const occurred = formatDateTimeParts(log.occurredAt);
  const diffEntries = parseAuditChanges(log.changes);
  const displayTarget = log.entityDisplayName || formatShortEntityId(log.entityId);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey(current => (current === key ? null : current));
      }, 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const downloadJson = () => {
    const payload = {
      id: log.id,
      occurredAt: log.occurredAt,
      recordedAt: log.recordedAt,
      actor: {
        accountId: log.actorAccountId,
        name: log.actorName,
        username: log.actorUsername,
        type: log.actorType,
      },
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      entityDisplayName: log.entityDisplayName,
      source: log.source,
      ipAddress: log.ipAddress,
      correlationId: log.correlationId,
      reason: log.reason,
      changes: (() => {
        try {
          return JSON.parse(log.changes);
        } catch {
          return log.changes;
        }
      })(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-log-${log.entityType.toLowerCase()}-${log.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex justify-end bg-ink/40 backdrop-blur-[1px]"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="animate-inv-panel-in flex h-full w-full max-w-2xl flex-col border-l border-brand-lavender/40 bg-paper shadow-2xl focus:outline-none"
      >
        {/* Header matching OCS Modal / DetailPanel */}
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-brand-lavender/30 bg-brand-pink-surface px-5 py-4 sm:px-6">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={actionMeta.variant}>{actionMeta.label}</Badge>
              <span className="text-xs font-medium text-text-secondary">{entityLabel}</span>
            </div>
            <h2 id={titleId} className="truncate text-base font-bold text-brand-ink sm:text-lg">
              {displayTarget}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết nhật ký"
            className="rounded-lg p-1.5 text-muted transition hover:bg-brand-pink-light hover:text-brand-ink focus-visible:outline-2 focus-visible:outline-brand-pink-focus"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6 [scrollbar-width:thin]">
          {/* Plain-language Event Summary */}
          <div className="space-y-2.5">
            <p className="text-sm leading-relaxed text-ink">
              <strong className="font-semibold text-brand-ink">{actorDisplay}</strong>{' '}
              {actionMeta.verb}{' '}
              <span className="font-semibold text-brand-ink">{entityLabel.toLocaleLowerCase('vi-VN')}</span>{' '}
              <span className="font-mono text-xs font-semibold text-brand-highlight">{displayTarget}</span>.
            </p>
            {log.reason && (
              <div className="rounded-xl border border-brand-pink/35 bg-brand-pink-surface/65 px-3.5 py-2.5 text-xs leading-relaxed text-brand-ink">
                <span className="font-semibold text-brand-highlight">Lý do ghi nhận: </span>
                {log.reason}
              </div>
            )}
          </div>

          {/* Metadata Key-Value Grid */}
          <dl className="grid gap-3 rounded-xl border border-border bg-white p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-muted">Thời điểm phát sinh (GMT+7)</dt>
              <dd className="mt-0.5 font-semibold text-ink tabular-nums">{occurred.full}</dd>
            </div>
            <div>
              <dt className="text-muted">Người / Tác nhân</dt>
              <dd className="mt-0.5 font-semibold text-ink">
                {actorDisplay}
                <span className="ml-1 font-normal text-muted">
                  ({getActorTypeLabel(log.actorType)})
                </span>
              </dd>
              {log.actorUsername && (
                <dd className="font-mono text-[11px] text-muted">@{log.actorUsername}</dd>
              )}
            </div>
            <div>
              <dt className="text-muted">Nguồn thao tác</dt>
              <dd className="mt-0.5 font-medium text-ink">{sourceLabel}</dd>
              <dd className="font-mono text-[11px] text-muted">{log.source}</dd>
            </div>
            <div>
              <dt className="text-muted">Địa chỉ IP</dt>
              <dd className="mt-0.5 font-mono font-medium text-ink">
                {log.ipAddress || 'Hệ thống nội bộ'}
              </dd>
            </div>
            {log.correlationId && (
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                <div className="min-w-0">
                  <dt className="text-muted">Mã phiên truy vết (Correlation ID)</dt>
                  <dd className="mt-0.5 break-all font-mono text-[11px] text-ink">
                    {log.correlationId}
                  </dd>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  startIcon={<Filter size={13} aria-hidden="true" />}
                  onClick={() => {
                    onFilterByCorrelation(log.correlationId!);
                    onClose();
                  }}
                >
                  Lọc theo phiên
                </Button>
              </div>
            )}
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
              <div className="min-w-0">
                <dt className="text-muted">
                  Mã định danh đối tượng ({log.entityType})
                </dt>
                <dd className="mt-0.5 break-all font-mono text-[11px] text-ink">{log.entityId}</dd>
              </div>
              <Button
                size="sm"
                variant="outline"
                startIcon={
                  copiedKey === 'entityId' ? (
                    <Check size={13} aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )
                }
                onClick={() => void copyText('entityId', log.entityId)}
              >
                {copiedKey === 'entityId' ? 'Đã chép' : 'Sao chép'}
              </Button>
            </div>
          </dl>

          {/* Diff Viewer */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-brand-ink">
                Chi tiết thay đổi
                {diffEntries.length > 0 && (
                  <span className="ml-1.5 text-xs font-normal text-muted">
                    ({diffEntries.length} trường)
                  </span>
                )}
              </h3>
              <div
                role="tablist"
                aria-label="Chế độ xem thay đổi"
                className="inline-flex rounded-xl border border-border bg-white p-0.5 text-xs font-semibold"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'diff'}
                  onClick={() => setViewMode('diff')}
                  className={`cursor-pointer rounded-lg px-3 py-1 transition ${
                    viewMode === 'diff'
                      ? 'bg-brand-pink-light text-brand-highlight'
                      : 'text-muted hover:text-brand-ink'
                  }`}
                >
                  Trước / Sau
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'json'}
                  onClick={() => setViewMode('json')}
                  className={`cursor-pointer rounded-lg px-3 py-1 transition ${
                    viewMode === 'json'
                      ? 'bg-brand-pink-light text-brand-highlight'
                      : 'text-muted hover:text-brand-ink'
                  }`}
                >
                  JSON gốc
                </button>
              </div>
            </div>

            {viewMode === 'diff' ? (
              diffEntries.length === 0 ? (
                <div className="rounded-xl border border-border bg-white px-4 py-6 text-center text-xs text-muted">
                  Bản ghi này không có trường dữ liệu thay đổi chi tiết.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border bg-white">
                  <table className="w-full min-w-[460px] text-left text-xs">
                    <thead className="bg-surface-dashboard/70 text-[11px] font-bold text-text-secondary">
                      <tr>
                        <th className="w-[32%] px-3.5 py-2.5">Trường dữ liệu</th>
                        <th className="w-[34%] px-3.5 py-2.5">Giá trị cũ</th>
                        <th className="w-[34%] px-3.5 py-2.5">Giá trị mới</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {diffEntries.map(entry => (
                        <tr key={entry.field} className="align-top">
                          <td className="px-3.5 py-2.5">
                            <div className="font-semibold text-brand-ink">{entry.label}</div>
                            {entry.label !== entry.field && (
                              <div className="font-mono text-[11px] text-muted">{entry.field}</div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5">
                            {entry.oldValue.isEmpty ? (
                              <span className="italic text-muted">— Trống</span>
                            ) : entry.oldValue.isRedacted ? (
                              <Badge variant="neutral">
                                <Lock size={11} aria-hidden="true" />
                                {entry.oldValue.text}
                              </Badge>
                            ) : (
                              <span className="inline-block break-words rounded-md bg-state-danger-soft px-2 py-0.5 text-state-danger line-through">
                                {entry.oldValue.text}
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5">
                            {entry.newValue.isEmpty ? (
                              <span className="italic text-muted">— Đã xóa</span>
                            ) : entry.newValue.isRedacted ? (
                              <Badge variant="neutral">
                                <Lock size={11} aria-hidden="true" />
                                {entry.newValue.text}
                              </Badge>
                            ) : (
                              <span className="inline-block break-words rounded-md bg-state-success-soft px-2 py-0.5 font-semibold text-state-success-strong">
                                {entry.newValue.text}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <div className="relative">
                <div className="absolute right-2.5 top-2.5">
                  <Button
                    size="sm"
                    variant="outline"
                    startIcon={
                      copiedKey === 'json' ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <Copy size={13} aria-hidden="true" />
                      )
                    }
                    onClick={() => void copyText('json', formatPrettyJson(log.changes))}
                  >
                    {copiedKey === 'json' ? 'Đã chép' : 'Sao chép'}
                  </Button>
                </div>
                <pre className="max-h-72 overflow-auto rounded-xl border border-border bg-white p-3.5 pr-24 font-mono text-xs text-ink">
                  {formatPrettyJson(log.changes)}
                </pre>
              </div>
            )}
          </section>

          {/* Correlated Events in the Same Request / Transaction */}
          {log.correlationId && log.relatedCount > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-brand-ink">
                  <Layers size={15} className="text-brand-highlight" aria-hidden="true" />
                  Sự kiện cùng phiên giao dịch ({log.relatedCount})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onFilterByCorrelation(log.correlationId!);
                    onClose();
                  }}
                  className="cursor-pointer text-xs font-semibold text-brand-highlight hover:underline"
                >
                  Xem tất cả trên bảng
                </button>
              </div>

              {relatedLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-14 w-full rounded-xl" />
                  <Skeleton className="h-14 w-full rounded-xl" />
                </div>
              ) : relatedLogs.length === 0 ? (
                <p className="text-xs text-muted">Không có bản ghi liên quan khác.</p>
              ) : (
                <div className="space-y-2">
                  {relatedLogs.map(rel => {
                    const relAction = getActionPresentation(rel.action, rel.entityType);
                    const relTime = formatDateTimeParts(rel.occurredAt);
                    return (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => onSelectLog(rel)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-white px-3.5 py-2.5 text-left transition hover:border-brand-pink hover:bg-brand-pink-surface/50 focus-visible:outline-2 focus-visible:outline-brand-pink-focus"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={relAction.variant}>{relAction.label}</Badge>
                            <span className="text-xs font-semibold text-brand-ink">
                              {getEntityLabel(rel.entityType)}
                            </span>
                            <span className="truncate font-mono text-[11px] text-muted">
                              {rel.entityDisplayName || formatShortEntityId(rel.entityId)}
                            </span>
                          </div>
                          <p className="truncate text-xs text-muted">{getSourceLabel(rel.source)}</p>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-muted tabular-nums">
                          {relTime.time}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Footer */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-white px-5 py-3.5 sm:px-6">
          <Button
            size="sm"
            variant="outline"
            startIcon={<Download size={14} aria-hidden="true" />}
            onClick={downloadJson}
          >
            Tải JSON sự kiện
          </Button>
          <Button size="sm" variant="primary" onClick={onClose}>
            Đóng
          </Button>
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
