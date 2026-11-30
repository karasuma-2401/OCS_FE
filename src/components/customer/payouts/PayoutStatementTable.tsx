import React from 'react';
import type { SettlementLineDto } from '@/types/customerPayout';
import { payoutMoney, getLineTypeDisplay } from '@/utils/customerPayouts';
import { Badge } from '@/components/shared/Badge';
import { Table, type TableColumn } from '@/components/shared/Table';
import { Receipt } from 'lucide-react';

interface PayoutStatementTableProps {
  lines: SettlementLineDto[];
  totalAmount: number;
  className?: string;
}

export const PayoutStatementTable: React.FC<PayoutStatementTableProps> = ({
  lines,
  totalAmount,
  className = '',
}) => {
  // Aggregate subtotals
  const totalSales = lines
    .filter((l) => l.type === 'SaleProceeds')
    .reduce((sum, l) => sum + (l.amount || 0), 0);

  const totalCompensation = lines
    .filter((l) => l.type === 'Compensation')
    .reduce((sum, l) => sum + (l.amount || 0), 0);

  const totalCommission = lines
    .filter((l) => l.type === 'Commission')
    .reduce((sum, l) => sum + Math.abs(l.amount || 0), 0);

  const totalServiceFee = lines
    .filter((l) => l.type === 'ServiceFee')
    .reduce((sum, l) => sum + Math.abs(l.amount || 0), 0);

  const columns: TableColumn<SettlementLineDto>[] = [
    {
      key: 'type',
      header: 'Khoản mục',
      render: (line) => {
        const meta = getLineTypeDisplay(line.type);
        return (
          <div className="space-y-1">
            <Badge variant={meta.badgeVariant} className="text-[11px] font-semibold">
              {meta.name}
            </Badge>
            {line.productId && (
              <p className="text-[11px] text-muted font-mono truncate max-w-[120px]">
                SP: {line.productId.slice(0, 8)}...
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'description',
      header: 'Nội dung bảng kê chi tiết',
      render: (line) => (
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-ink leading-relaxed">{line.description}</p>
          {line.incidentReportId && (
            <p className="text-[11px] text-muted">Mã sự cố: {line.incidentReportId}</p>
          )}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Số tiền (VNĐ)',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (line) => {
        const meta = getLineTypeDisplay(line.type);
        const isNegative = meta.sign === '-';
        return (
          <span className={`text-xs font-bold tabular-nums ${meta.colorClass} whitespace-nowrap`}>
            {isNegative ? '-' : '+'} {payoutMoney(Math.abs(line.amount))}
          </span>
        );
      },
    },
  ];

  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-sm font-bold text-brand-ink">
          <Receipt size={16} className="text-brand-highlight" aria-hidden="true" />
          <span>Bảng kê chi tiết quyết toán ({lines.length} mục)</span>
        </h4>
        <span className="text-xs text-muted">Dữ liệu từ hợp đồng ký gửi</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
        <Table
          columns={columns}
          data={lines}
          rowKey={(line, index) => `${line.type}-${line.productId || line.incidentReportId || index}`}
          emptyTitle="Chưa có dòng bảng kê"
          emptyMessage="Bảng kê giải ngân chưa có thông tin chi tiết."
          className="[&_th]:!py-2.5 [&_td]:!py-2.5"
        />

        {/* Financial Summary breakdown */}
        <div className="border-t border-border bg-surface-dashboard/40 p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between text-muted">
            <span>Tiền bán hàng (doanh thu món bán):</span>
            <span className="font-semibold tabular-nums text-ink">{payoutMoney(totalSales)}</span>
          </div>

          {totalCompensation > 0 && (
            <div className="flex items-center justify-between text-muted">
              <span>Bồi thường sự cố (nếu có):</span>
              <span className="font-semibold tabular-nums text-brand-highlight">+ {payoutMoney(totalCompensation)}</span>
            </div>
          )}

          {totalCommission > 0 && (
            <div className="flex items-center justify-between text-muted">
              <span>Khấu trừ hoa hồng ký gửi:</span>
              <span className="font-semibold tabular-nums text-state-warning-strong">- {payoutMoney(totalCommission)}</span>
            </div>
          )}

          {totalServiceFee > 0 && (
            <div className="flex items-center justify-between text-muted">
              <span>Khấu trừ phí dịch vụ / lưu kho:</span>
              <span className="font-semibold tabular-nums text-state-danger">- {payoutMoney(totalServiceFee)}</span>
            </div>
          )}

          <div className="border-t border-border/80 pt-2.5 mt-2 flex items-center justify-between text-sm">
            <div className="flex items-center gap-1.5 font-bold text-brand-ink">
              <span>Thực nhận giải ngân:</span>
              <span className="text-xs font-normal text-muted">(Đã chuyển vào tài khoản)</span>
            </div>
            <span className="text-lg font-bold tabular-nums text-brand-highlight">
              {payoutMoney(totalAmount)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
