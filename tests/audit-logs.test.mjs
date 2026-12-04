import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(
  new URL('../src/components/shop/audit-logs/auditLogLabels.ts', import.meta.url),
  'utf8',
);
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;

const mod = { exports: {} };
new Function('require', 'module', 'exports', code)(() => ({}), mod, mod.exports);

const {
  getActionPresentation,
  getEntityLabel,
  getSourceLabel,
  parseAuditChanges,
  formatAuditValue,
  AUDIT_ENTITY_TYPE_OPTIONS,
} = mod.exports;

test('maps backend action patterns to semantic OCS badge variants and Vietnamese labels', () => {
  assert.deepEqual(
    {
      label: getActionPresentation('FinancialTransactionCreated', 'FinancialTransaction').label,
      variant: getActionPresentation('FinancialTransactionCreated', 'FinancialTransaction').variant,
    },
    { label: 'Tạo giao dịch', variant: 'payment' },
  );
  assert.equal(getActionPresentation('SystemParameterUpdated', 'SystemParameter').variant, 'warning');
  assert.equal(getActionPresentation('RoleRevoked', 'AccountRole').variant, 'danger');
  assert.equal(getActionPresentation('PermissionGranted', 'RolePermission').variant, 'brand');
  assert.equal(getActionPresentation('NotificationUpdated', 'Notification').variant, 'neutral');
});

test('maps all audited entities and sources to readable Vietnamese copy', () => {
  assert.equal(getEntityLabel('FinancialTransaction'), 'Giao dịch tài chính');
  assert.equal(getSourceLabel('EarlyWithdrawals.InitiateVietQr'), 'Rút hàng sớm · Khởi tạo VietQR');
  assert.equal(getSourceLabel('Notifications.MarkAsRead'), 'Thông báo · Đánh dấu đã đọc');
  assert.ok(AUDIT_ENTITY_TYPE_OPTIONS.length >= 28);
});

test('parses before/after diff JSON and formats currency, booleans, and redacted fields', () => {
  const diff = parseAuditChanges(
    JSON.stringify({
      Amount: { old: null, new: 450000 },
      Status: { old: 'Pending', new: 'AwaitingPayment' },
      FullName: { old: '[REDACTED]', new: '[REDACTED]' },
      IsAutoApproved: { old: false, new: true },
    }),
  );

  assert.equal(diff.length, 4);
  const amount = diff.find(x => x.field === 'Amount');
  assert.equal(amount.label, 'Số tiền');
  assert.equal(amount.oldValue.isEmpty, true);
  assert.match(amount.newValue.text, /450\.000\s₫/);

  const status = diff.find(x => x.field === 'Status');
  assert.equal(status.oldValue.text, 'Chờ xử lý');
  assert.equal(status.newValue.text, 'Chờ thanh toán');

  const redacted = diff.find(x => x.field === 'FullName');
  assert.equal(redacted.newValue.isRedacted, true);
  assert.equal(redacted.newValue.text, 'Đã ẩn bảo mật');

  assert.equal(formatAuditValue('IsRead', true).text, 'Có');
});
