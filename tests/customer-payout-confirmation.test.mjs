import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);

function loadModule(relativePath, mockDeps = {}) {
  const fileUrl = new URL(relativePath, import.meta.url);
  const tsSource = readFileSync(fileUrl, 'utf8');
  const compiled = ts.transpileModule(tsSource, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;

  const moduleObject = { exports: {} };
  const customRequire = (specifier) => {
    if (mockDeps[specifier]) return mockDeps[specifier];
    if (specifier === 'react') return React;
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === 'lucide-react') return new Proxy({}, { get: () => () => null });
    return require(specifier);
  };

  new Function('require', 'module', 'exports', compiled)(
    customRequire,
    moduleObject,
    moduleObject.exports
  );
  return moduleObject.exports;
}

// 1. Test customer payout types and deadline calculations
test('getConfirmationDeadline calculates exact 48-hour window from transferredAt', () => {
  const { getConfirmationDeadline, getConfirmationTimeRemaining } = loadModule(
    '../src/types/customerPayout.ts'
  );

  const transferTime = '2026-11-24T10:00:00.000Z';
  const deadline = getConfirmationDeadline(transferTime);
  assert.ok(deadline instanceof Date);
  assert.equal(deadline.toISOString(), '2026-11-26T10:00:00.000Z');

  // Null/invalid input
  assert.equal(getConfirmationDeadline(null), null);
  assert.equal(getConfirmationDeadline('not-a-valid-date'), null);
});

test('getConfirmationTimeRemaining reports days, hours, and formatted text accurately', () => {
  const { getConfirmationTimeRemaining } = loadModule('../src/types/customerPayout.ts');

  const transferTime = '2026-11-24T10:00:00.000Z'; // Deadline: Nov 26 10:00:00
  // Test remaining: 1 day 6 hours
  const now1 = new Date('2026-11-25T04:00:00.000Z');
  const remaining1 = getConfirmationTimeRemaining(transferTime, now1);
  assert.ok(remaining1);
  assert.equal(remaining1.isExpired, false);
  assert.equal(remaining1.days, 1);
  assert.equal(remaining1.hours, 6);
  assert.equal(remaining1.formattedText, 'Còn 1 ngày 6 giờ');

  // Test remaining: 5 hours 30 mins
  const now2 = new Date('2026-11-26T04:30:00.000Z');
  const remaining2 = getConfirmationTimeRemaining(transferTime, now2);
  assert.ok(remaining2);
  assert.equal(remaining2.isExpired, false);
  assert.equal(remaining2.days, 0);
  assert.equal(remaining2.hours, 5);
  assert.equal(remaining2.minutes, 30);
  assert.equal(remaining2.formattedText, 'Còn 5 giờ 30 phút');

  // Test expired
  const now3 = new Date('2026-11-26T10:05:00.000Z');
  const remaining3 = getConfirmationTimeRemaining(transferTime, now3);
  assert.ok(remaining3);
  assert.equal(remaining3.isExpired, true);
  assert.equal(remaining3.formattedText, 'Đã hết hạn xác nhận');
});

test('confirmation countdown uses the saved server deadline and handles the final minute', () => {
  const { getConfirmationDeadline, getConfirmationTimeRemaining } = loadModule('../src/types/customerPayout.ts');
  const transfer = '2026-12-10T10:00:00Z';
  const deadline = '2026-12-10T18:00:00Z';
  assert.equal(getConfirmationDeadline(transfer, deadline).toISOString(), deadline.replace('Z', '.000Z'));
  assert.equal(getConfirmationDeadline(null, deadline).toISOString(), '2026-12-10T18:00:00.000Z');
  const remaining = getConfirmationTimeRemaining(transfer, new Date('2026-12-10T12:00:00Z'), deadline);
  assert.equal(remaining.formattedText, 'Còn 6 giờ 0 phút');
  assert.equal(getConfirmationTimeRemaining(transfer, new Date('2026-12-10T17:59:30Z'), deadline).formattedText, 'Còn dưới 1 phút');
  assert.equal(getConfirmationTimeRemaining(transfer, new Date(deadline), deadline).isExpired, true);
  assert.equal(getConfirmationDeadline(transfer, 'invalid').toISOString(), '2026-12-12T10:00:00.000Z');
});

// 2. Test status display and line item formatting
test('getPayoutStatusDisplay handles all payout and dispute statuses correctly', () => {
  const { getPayoutStatusDisplay } = loadModule('../src/utils/customerPayouts.ts');

  // Transferred without dispute -> pending customer confirmation
  const s1 = getPayoutStatusDisplay('Transferred', null);
  assert.equal(s1.label, 'Chờ bạn xác nhận');
  assert.equal(s1.variant, 'payment');
  assert.doesNotMatch(s1.description, /48\s*(?:h|giờ)/);

  // Transferred with open dispute -> dispute pause
  const s2 = getPayoutStatusDisplay('Transferred', 'Open');
  assert.equal(s2.label, 'Đang khiếu nại');
  assert.equal(s2.variant, 'warning');

  // Transferred with resolved dispute -> ready to confirm
  const s3 = getPayoutStatusDisplay('Transferred', 'Resolved');
  assert.equal(s3.label, 'Khiếu nại đã giải quyết · Chờ xác nhận');
  assert.equal(s3.variant, 'info');

  // Completed payout
  const s4 = getPayoutStatusDisplay('Completed');
  assert.equal(s4.label, 'Đã hoàn tất');
  assert.equal(s4.variant, 'success');

  // Approved
  const s5 = getPayoutStatusDisplay('Approved');
  assert.equal(s5.label, 'Đã duyệt · Chờ chuyển tiền');
  assert.equal(s5.variant, 'info');
});

test('getLineTypeDisplay assigns correct sign, badge variant, and Vietnamese labels', () => {
  const { getLineTypeDisplay, payoutMoney } = loadModule('../src/utils/customerPayouts.ts');

  const sale = getLineTypeDisplay('SaleProceeds');
  assert.equal(sale.name, 'Tiền bán hàng');
  assert.equal(sale.sign, '+');
  assert.equal(sale.badgeVariant, 'success');

  const comm = getLineTypeDisplay('Commission');
  assert.equal(comm.name, 'Chiết khấu hoa hồng');
  assert.equal(comm.sign, '-');
  assert.equal(comm.badgeVariant, 'warning');

  const comp = getLineTypeDisplay('Compensation');
  assert.equal(comp.name, 'Bồi thường sự cố');
  assert.equal(comp.sign, '+');
  assert.equal(comp.badgeVariant, 'info');

  const fee = getLineTypeDisplay('ServiceFee');
  assert.equal(fee.name, 'Phí dịch vụ');
  assert.equal(fee.sign, '-');
  assert.equal(fee.badgeVariant, 'danger');

  // Currency formatting
  assert.equal(payoutMoney(3500000), '3.500.000 ₫');
  assert.equal(payoutMoney(0), '0 ₫');
  assert.equal(payoutMoney(null), '0 ₫');
});

test('parsePayoutError maps RFC 7807 problem details and status codes cleanly', () => {
  const { parsePayoutError } = loadModule('../src/utils/customerPayouts.ts');
  assert.equal(parsePayoutError(new Error('Network Error')), 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra đường truyền mạng và thử lại.');
  assert.equal(parsePayoutError({ code: 'ECONNABORTED', message: 'timeout of 30000ms exceeded' }), 'Yêu cầu mất quá nhiều thời gian. Vui lòng thử lại.');

  assert.equal(
    parsePayoutError({ response: { status: 401 } }),
    'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.'
  );
  assert.equal(
    parsePayoutError({ response: { status: 403 } }),
    'Bạn không có quyền thực hiện thao tác trên lệnh giải ngân này.'
  );
  assert.equal(
    parsePayoutError({ response: { status: 409, data: { detail: 'Lệnh chi đang có khiếu nại chờ xử lý.' } } }),
    'Lệnh chi đang có khiếu nại chờ xử lý.'
  );
  assert.equal(
    parsePayoutError({ response: { status: 500 } }),
    'Hệ thống máy chủ tạm thời bận. Vui lòng thử lại sau giây lát.'
  );
});

test('loading payouts never presents unknown balances as zero', () => {
  const { CustomerPayoutConfirmationPage } = loadModule('../src/pages/CustomerPayoutConfirmationPage.tsx', {
    'react-router-dom': { useSearchParams: () => [new URLSearchParams(), () => {}], Link: ({ to, children }) => React.createElement('a', { href: to }, children) },
    '@/context/ToastContext': { useToast: () => ({ success() {} }) },
    '@/api/customerPayouts': { customerPayoutsApi: {} },
    '@/utils/customerPayouts': loadModule('../src/utils/customerPayouts.ts'),
    '@/components/shared': {
      Button: ({ children }) => React.createElement('button', null, children),
      Card: ({ children }) => React.createElement('div', null, children),
      Input: ({ placeholder }) => React.createElement('input', { placeholder }),
      PageHeaderCard: ({ title, description, actions }) => React.createElement('header', null, title, description, actions),
      SkeletonLoading: () => React.createElement('p', null, 'Đang tải danh sách giải ngân...'),
      EmptyState: () => null, ErrorState: () => null,
      AlertBanner: ({ message }) => React.createElement('p', null, message),
    },
    '@/components/customer/payouts': { PayoutStatusBadge: () => null, PayoutCountdownTimer: () => null, PayoutDetailModal: () => null, ConfirmReceivedModal: () => null, DisputePayoutModal: () => null },
  });
  const html = renderToStaticMarkup(React.createElement(CustomerPayoutConfirmationPage));
  assert.match(html, /Đang tải/);
  assert.doesNotMatch(html, /0 ₫|0 lệnh|0 khiếu nại/);
});

// 3. Test customerPayoutsApi calls endpoints with expected methods and paths
test('customerPayoutsApi issues correct HTTP requests and forwards abort signals', async () => {
  const requests = [];
  const fakeApiClient = {
    get: async (url, config) => {
      requests.push({ method: 'GET', url, config });
      return { data: url.includes('/proof') ? new Blob(['fake']) : [] };
    },
    post: async (url, data, config) => {
      requests.push({ method: 'POST', url, data, config });
      return { data: { id: 'payout-1', status: 'Completed' } };
    },
  };

  const { customerPayoutsApi } = loadModule('../src/api/customerPayouts.ts', {
    './client': { apiClient: fakeApiClient },
  });

  const controller = new AbortController();

  // 1. List payouts
  await customerPayoutsApi.list(controller.signal);
  assert.equal(requests[0].method, 'GET');
  assert.equal(requests[0].url, '/customer/payouts');
  assert.equal(requests[0].config.signal, controller.signal);

  // 2. Get detail
  await customerPayoutsApi.detail('payout-123', controller.signal);
  assert.equal(requests[1].method, 'GET');
  assert.equal(requests[1].url, '/customer/payouts/payout-123');

  // 3. Get proof
  await customerPayoutsApi.proof('payout-123', controller.signal);
  assert.equal(requests[2].method, 'GET');
  assert.equal(requests[2].url, '/customer/payouts/payout-123/proof');
  assert.equal(requests[2].config.responseType, 'blob');

  // 4. Confirm received
  await customerPayoutsApi.confirm('payout-123', { confirmationNote: 'Đã nhận đủ' });
  assert.equal(requests[3].method, 'POST');
  assert.equal(requests[3].url, '/customer/payouts/payout-123/confirm-received');
  assert.deepEqual(requests[3].data, { confirmationNote: 'Đã nhận đủ' });

  // 5. Dispute payout
  await customerPayoutsApi.dispute('payout-123', { reason: 'Chưa thấy tiền vào tài khoản' });
  assert.equal(requests[4].method, 'POST');
  assert.equal(requests[4].url, '/customer/payouts/payout-123/dispute');
  assert.deepEqual(requests[4].data, { reason: 'Chưa thấy tiền vào tài khoản' });
});

// 4. Test UI components rendering
test('PayoutCountdownTimer renders active countdown, paused state during dispute, and expired state', () => {
  const { PayoutCountdownTimer } = loadModule(
    '../src/components/customer/payouts/PayoutCountdownTimer.tsx',
    {
      '@/types/customerPayout': loadModule('../src/types/customerPayout.ts'),
      '@/utils/customerPayouts': loadModule('../src/utils/customerPayouts.ts'),
    }
  );

  const transferTime = new Date(Date.now() - 10 * 60 * 60 * 1000).toISOString(); // 10h ago -> 38h left

  // Active countdown
  const activeHtml = renderToStaticMarkup(
    React.createElement(PayoutCountdownTimer, {
      transferredAt: transferTime,
      status: 'Transferred',
      disputeStatus: null,
      compact: false,
    })
  );
  assert.match(activeHtml, /Thời hạn xác nhận:/);
  const { getConfirmationDeadline } = loadModule('../src/types/customerPayout.ts');
  const { payoutDateTime } = loadModule('../src/utils/customerPayouts.ts');
  assert.ok(activeHtml.includes(payoutDateTime(getConfirmationDeadline(transferTime).toISOString())));

  // Paused countdown when dispute is Open
  const disputeHtml = renderToStaticMarkup(
    React.createElement(PayoutCountdownTimer, {
      transferredAt: transferTime,
      status: 'Transferred',
      disputeStatus: 'Open',
      compact: false,
    })
  );
  assert.match(disputeHtml, /Thời hạn xác nhận tạm dừng do có khiếu nại/);

  // Expired countdown
  const expiredTime = new Date(Date.now() - 50 * 60 * 60 * 1000).toISOString(); // 50h ago -> expired
  const expiredHtml = renderToStaticMarkup(
    React.createElement(PayoutCountdownTimer, {
      transferredAt: expiredTime,
      status: 'Transferred',
      disputeStatus: null,
      compact: false,
    })
  );
  assert.match(expiredHtml, /Đã hết thời hạn xác nhận/);
});

test('countdown renders the server deadline without promising a fixed 48-hour period', () => {
  const { PayoutCountdownTimer } = loadModule('../src/components/customer/payouts/PayoutCountdownTimer.tsx', {
    '@/types/customerPayout': loadModule('../src/types/customerPayout.ts'),
    '@/utils/customerPayouts': loadModule('../src/utils/customerPayouts.ts'),
  });
  const html = renderToStaticMarkup(React.createElement(PayoutCountdownTimer, {
    transferredAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    autoConfirmAt: new Date(Date.now() + 6 * 3600000).toISOString(),
    status: 'Transferred',
  }));
  assert.match(html, /Còn [56] giờ/);
  assert.doesNotMatch(html, /48 giờ|ngày/);
});

for (const componentName of ['ConfirmReceivedModal', 'DisputePayoutModal']) {
  test(`${componentName} locks dismissal during submission and caps notes at the API limit`, () => {
    const originalDocument = globalThis.document;
    globalThis.document = { body: {} };
    try {
      const { Modal } = loadModule('../src/components/shared/Modal.tsx', {
        'react-dom': { createPortal: element => element },
        './InlineError': { InlineError: ({ children }) => React.createElement('p', null, children) },
        './Loading': { Loading: () => null },
        './joinClasses': { joinClasses: (...values) => values.filter(Boolean).join(' ') },
      });
      const { [componentName]: Component } = loadModule(`../src/components/customer/payouts/${componentName}.tsx`, {
        react: { ...React, useState: initial => [typeof initial === 'boolean' ? true : initial, () => {}] },
        '@/types/customerPayout': {},
        '@/api/customerPayouts': { customerPayoutsApi: {} },
        '@/utils/customerPayouts': loadModule('../src/utils/customerPayouts.ts'),
        '@/components/shared/Modal': { Modal },
        '@/components/shared/Button': { Button: ({ children, loading, disabled }) => React.createElement('button', { disabled: disabled || loading }, children) },
        '@/components/shared/Input': { Input: ({ helperText, ...props }) => React.createElement('input', props) },
      });
      const html = renderToStaticMarkup(React.createElement(Component, {
        open: true, payout: { id: 'payout-1', payoutNumber: 'PO-001', contractNumber: 'HD-001', totalAmount: 800000 }, onClose() {}, onSuccess() {},
      }));
      assert.match(html, /<button[^>]*disabled=""[^>]*aria-label="Đóng hộp thoại"/);
      assert.match(html, /<fieldset disabled=""/);
      assert.match(html, /maxLength="1000"/);
    } finally { globalThis.document = originalDocument; }
  });
}

test('PayoutStatementTable accurately displays line items and computes financial totals', () => {
  const { PayoutStatementTable } = loadModule(
    '../src/components/customer/payouts/PayoutStatementTable.tsx',
    {
      '@/utils/customerPayouts': loadModule('../src/utils/customerPayouts.ts'),
      '@/components/shared/Badge': {
        Badge: ({ children, variant }) => React.createElement('span', { className: `badge-${variant}` }, children),
      },
      '@/components/shared/Table': {
        Table: ({ columns, data }) =>
          React.createElement(
            'table',
            null,
            React.createElement(
              'tbody',
              null,
              data.map((row, idx) =>
                React.createElement(
                  'tr',
                  { key: idx },
                  columns.map((col) => React.createElement('td', { key: col.key }, col.render?.(row)))
                )
              )
            )
          ),
      },
    }
  );

  const lines = [
    { type: 'SaleProceeds', description: 'Đầm hoa nhí Zara', amount: 1200000, productId: 'p1' },
    { type: 'SaleProceeds', description: 'Áo blazer tweed', amount: 1800000, productId: 'p2' },
    { type: 'Commission', description: 'Hoa hồng ký gửi 15%', amount: -450000 },
    { type: 'Compensation', description: 'Bồi thường áo rách nhẹ', amount: 200000, incidentReportId: 'inc-1' },
    { type: 'ServiceFee', description: 'Phí lưu kho đồ cũ', amount: -50000 },
  ];

  const html = renderToStaticMarkup(
    React.createElement(PayoutStatementTable, {
      lines,
      totalAmount: 2700000,
    })
  );

  // Verify breakdown texts
  assert.match(html, /Tiền bán hàng/);
  assert.match(html, /Chiết khấu hoa hồng/);
  assert.match(html, /Bồi thường sự cố/);
  assert.match(html, /Phí dịch vụ/);
  assert.match(html, /Thực nhận giải ngân/);
  assert.match(html, /2\.700\.000 ₫/);
});
