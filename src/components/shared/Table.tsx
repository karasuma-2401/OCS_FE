import type { HTMLAttributes, ReactNode } from "react";
import { Button } from "./Button";
import { ChevronRight } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { SkeletonLoading } from "./Skeleton";
import { joinClasses } from "./joinClasses";

export interface TableColumn<T> {
  key: string;
  header: ReactNode;
  accessor?: keyof T;
  render?: (row: T, index: number) => ReactNode;
  headerClassName?: string;
  cellClassName?: string;
}

export function SelectedRowAccent() {
  return <span aria-hidden="true" className="animate-inv-grow-y pointer-events-none absolute inset-y-0 left-0 w-1 origin-center rounded-r bg-brand-pink" />;
}

export function TableDetailButton({ onClick }: { onClick: () => void }) {
  return <Button size="sm" variant="outline" onClick={event => { event.stopPropagation(); onClick(); }}>Chi tiết</Button>;
}

/** Detail action shared with the product inventory table. */
export function DetailIconButton({ onClick, label, disabled = false }: { onClick: () => void; label: string; disabled?: boolean }) {
  return <button type="button" disabled={disabled} onClick={event => { event.stopPropagation(); onClick(); }} aria-label={label} className="rounded-control p-2 text-text-muted hover:bg-brand-pink-light hover:text-brand-highlight focus-visible:outline-2 focus-visible:outline-brand-highlight disabled:cursor-wait"><ChevronRight size={18} aria-hidden="true" /></button>;
}
export interface TableProps<T> extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "children"
> {
  columns: ReadonlyArray<TableColumn<T>>;
  data: ReadonlyArray<T>;
  rowKey?: keyof T | ((row: T, index: number) => string | number);
  loading?: boolean;
  error?: ReactNode;
  disabled?: boolean;
  emptyTitle?: ReactNode;
  emptyMessage?: ReactNode;
  onRowClick?: (row: T) => void;
  selectedRowKey?: string | number | null;
  selectionAppearance?: 'highlight' | 'accent';
}

export function Table<T>({
  columns,
  data,
  rowKey,
  loading = false,
  error,
  disabled = false,
  emptyTitle = "Không có dữ liệu",
  emptyMessage = "Chưa có mục nào để hiển thị.",
  onRowClick,
  selectedRowKey,
  selectionAppearance = 'highlight',
  className,
  ...props
}: TableProps<T>) {
  let content: ReactNode;

  if (error) {
    content = (
      <ErrorState
        title="Không thể tải bảng dữ liệu"
        description={error}
        className="border-0 shadow-none"
      />
    );
  } else if (loading) {
    content = (
      <SkeletonLoading
        variant="table"
        label="Đang tải dữ liệu..."
        className="p-4"
      />
    );
  } else if (data.length === 0) {
    content = (
      <EmptyState
        title={emptyTitle}
        description={emptyMessage}
        className="border-0 shadow-none"
      />
    );
  } else {
    content = (
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-left text-sm">
          <thead className="bg-surface-dashboard/70 text-xs font-semibold text-text-secondary">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={joinClasses(
                    "px-4 py-3 font-bold",
                    column.headerClassName,
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.map((row, index) => {
              const key =
                typeof rowKey === "function"
                  ? rowKey(row, index)
                  : rowKey
                    ? String(row[rowKey])
                    : index;
              const selected = selectedRowKey != null && String(key) === String(selectedRowKey);

              return (
                <tr
                  key={key}
                  tabIndex={onRowClick ? 0 : undefined}
                  aria-selected={selected || undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={onRowClick ? (event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onRowClick(row);
                    }
                  } : undefined}
                  className={joinClasses(
                    "transition-all duration-150 ease-out",
                    onRowClick && "cursor-pointer hover:bg-brand-pink-surface/60 hover:shadow-xs active:bg-brand-pink-light/40 active:scale-[0.999] focus-visible:outline-2 focus-visible:outline-brand-pink-focus",
                    !onRowClick && "hover:bg-surface-active",
                    selected && selectionAppearance === 'highlight' && "bg-brand-pink-surface font-medium"
                  )}
                >
                  {columns.map((column, columnIndex) => {
                    const value = column.accessor
                      ? row[column.accessor]
                      : undefined;
                    const renderedValue = column.render
                      ? column.render(row, index)
                      : value == null
                        ? ""
                        : String(value);

                    return (
                      <td
                        key={column.key}
                        className={joinClasses(
                          "px-4 py-3 text-text-primary",
                          column.cellClassName,
                          selected && columnIndex === 0 && "relative",
                        )}
                      >
                        {selected && columnIndex === 0 && <SelectedRowAccent />}
                        {renderedValue}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div
      {...props}
      aria-busy={loading || undefined}
      aria-disabled={disabled || undefined}
      className={joinClasses(
        "overflow-hidden rounded-xl border border-brand-lavender/40 bg-paper",
        disabled && "pointer-events-none opacity-60",
        className,
      )}
    >
      {content}
    </div>
  );
}
