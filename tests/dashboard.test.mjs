import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function compile(path, dependencies = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled)(
    name => Object.hasOwn(dependencies, name) ? dependencies[name] : require(name), module, module.exports,
  );
  return module.exports;
}
const permissions = compile('../src/auth/permissions.ts');
const calls = [];
function loadDataModule(overrides = {}) {
  return compile('../src/components/shop/dashboard/dashboardData.ts', {
    '@/auth/permissions': permissions,
    '@/api/reports': { reportsApi: {
      overview: async params => { calls.push(['overview', params]); return { posRevenue: 100 }; },
      posRevenue: async params => { calls.push(['payments', params]); return { totalRevenue: 100 }; },
      ...overrides.reports,
    } },
    '@/api/inventory': { inventoryApi: {
      summary: async () => { calls.push(['inventory']); return { totalCount: 10 }; }, ...overrides.inventory,
    } },
    '@/api/appointmentApi': { appointmentApi: {
      getStaffAppointments: async params => { calls.push(['appointments', params]); return []; },
      ...overrides.appointments,
    } },
  });
}
const helpers = loadDataModule();
const allAccess = { reports: true, inventory: true, appointments: true };
const allPermissions = ['screens.reports', 'reports.read', 'screens.inventory', 'products.read', 'screens.consignment', 'appointments.staff.read', 'screens.pos'];

test('dashboard dates use Vietnam time and comparison windows have the same number of calendar days', () => {
  assert.equal(helpers.vietnamToday(new Date('2026-12-31T17:30:00Z')), '2027-01-01');
  assert.deepEqual(helpers.getDashboardRange('7days', '2027-01-03'), {
    from: '2026-12-28', to: '2027-01-03', previousFrom: '2026-12-21', previousTo: '2026-12-27', groupBy: 'day',
  });
  assert.deepEqual(helpers.getDashboardRange('today', '2024-03-01'), {
    from: '2024-03-01', to: '2024-03-01', previousFrom: '2024-02-29', previousTo: '2024-02-29', groupBy: 'hour',
  });
  assert.deepEqual(helpers.getDashboardRange('month', '2024-02-29'), {
    from: '2024-02-01', to: '2024-02-29', previousFrom: '2024-01-03', previousTo: '2024-01-31', groupBy: 'day',
  });
});

test('comparison never invents percentage growth from a zero baseline', () => {
  assert.equal(helpers.revenueChange(100, 0), null);
  assert.equal(helpers.revenueChange(0, 0), null);
  assert.equal(helpers.revenueChange(0, 100), -100);
  assert.equal(helpers.revenueChange(125, 100), 25);
});

test('compact currency, AOV, greeting, and estimated item helpers handle edge cases cleanly', () => {
  assert.equal(helpers.formatCompactVnd(0), '0');
  assert.equal(helpers.formatCompactVnd(550000), '550k');
  assert.equal(helpers.formatCompactVnd(1200000), '1,2tr');
  assert.equal(helpers.formatCompactVnd(2000000), '2tr');
  assert.equal(helpers.averageOrderValue(900000, 3), 300000);
  assert.equal(helpers.averageOrderValue(900000, 0), null);
  assert.equal(helpers.totalEstimatedItems([{ estimatedItemCount: 3 }, { estimatedItemCount: 4 }]), 7);
  assert.equal(helpers.vietnamGreeting(new Date('2026-12-04T02:00:00Z')), 'Chào buổi sáng');
  assert.equal(helpers.vietnamGreeting(new Date('2026-12-04T08:00:00Z')), 'Chào buổi chiều');
  assert.equal(helpers.vietnamGreeting(new Date('2026-12-04T13:00:00Z')), 'Chào buổi tối');
});

test('split loaders refresh reports independently without requesting inventory or appointments', async () => {
  calls.length = 0;
  await helpers.loadReportSectionData(helpers.getDashboardRange('month', '2026-12-04'), true);
  assert.deepEqual(calls.map(entry => entry[0]), ['overview', 'overview', 'payments']);
  calls.length = 0;
  await helpers.loadOperationsSectionData({ inventory: true, appointments: true }, '2026-12-04');
  assert.deepEqual(calls.map(entry => entry[0]), ['inventory', 'appointments']);
});

test('today agenda excludes terminal appointments, sorts by time and preserves source order', () => {
  const items = [
    { trackingNumber: 'B', startTime: '11:00:00', status: 'Scheduled' },
    { trackingNumber: 'C', startTime: '08:00:00', status: 'Cancelled' },
    { trackingNumber: 'A', startTime: '09:00:00', status: 'CheckedIn' },
    { trackingNumber: 'D', startTime: '08:30:00', status: 'Completed' },
    { trackingNumber: 'E', startTime: '08:00:00', status: 'NoShow' },
  ];
  assert.deepEqual(helpers.activeAppointments(items).map(item => item.trackingNumber), ['A', 'B']);
  assert.equal(items[0].trackingNumber, 'B');
});

test('overview access does not grant financial, inventory or appointment permissions', async () => {
  assert.equal(permissions.canAccessScreen([], 'dashboard'), true);
  assert.equal(permissions.screenByPath['/shop/dashboard'], 'dashboard');
  assert.equal(permissions.screenByPath['/shop'], 'dashboard');
  assert.deepEqual(helpers.getDashboardAccess(['screens.reports', 'screens.inventory', 'screens.consignment']), {
    reports: false, inventory: false, appointments: false,
  });
  assert.deepEqual(helpers.getDashboardAccess(allPermissions), allAccess);
  calls.length = 0;
  const data = await helpers.loadDashboardData(helpers.getDashboardRange('today', '2026-12-04'), helpers.getDashboardAccess([]), '2026-12-04');
  assert.equal(calls.length, 0);
  for (const key of ['overview', 'comparison', 'payments', 'inventory', 'appointments']) {
    assert.deepEqual(data[key], { data: null, error: null });
  }
});

test('dashboard sends report periods independently from the current-day appointment filter', async () => {
  calls.length = 0;
  await helpers.loadDashboardData(helpers.getDashboardRange('7days', '2026-12-04'), allAccess, '2026-12-04');
  assert.deepEqual(calls, [
    ['overview', { from: '2026-11-28', to: '2026-12-04', groupBy: 'day' }],
    ['overview', { from: '2026-11-21', to: '2026-11-27', groupBy: 'day' }],
    ['payments', { from: '2026-11-28', to: '2026-12-04', groupBy: 'day', page: 1, pageSize: 5 }],
    ['inventory'], ['appointments', { date: '2026-12-04' }],
  ]);
});

test('one failed data source preserves the available sections and disabled sources are not requested', async () => {
  const module = loadDataModule({ reports: { overview: async () => { throw new Error('unavailable'); } } });
  const data = await module.loadDashboardData(helpers.getDashboardRange('today', '2026-12-04'), allAccess, '2026-12-04');
  assert.match(data.overview.error, /Không tải được/);
  assert.equal(data.overview.data, null);
  assert.deepEqual(data.inventory.data, { totalCount: 10 });
  assert.deepEqual(data.appointments.data, []);
  assert.equal(data.payments.data.totalRevenue, 100);
  calls.length = 0;
  await helpers.loadDashboardData(helpers.getDashboardRange('today', '2026-12-04'), { reports: false, inventory: false, appointments: true }, '2026-12-04');
  assert.deepEqual(calls, [['appointments', { date: '2026-12-04' }]]);
});

const Wrap = ({ children }) => React.createElement('div', null, children);
const ui = {
  Card: ({ title, description, actions, children }) => React.createElement('section', null, title, description, actions, children),
  PageHeaderCard: ({ title, description, actions }) => React.createElement('header', null, title, description, actions),
  Button: ({ children }) => React.createElement('button', null, children),
  Badge: Wrap, Skeleton: () => null, SkeletonLoading: () => React.createElement('div', null, 'Loading'),
  EmptyState: ({ title, description }) => React.createElement('div', null, title, description),
  ErrorState: ({ title, description }) => React.createElement('div', { role: 'alert' }, title, description),
  AlertBanner: ({ message }) => React.createElement('div', { role: 'alert' }, message),
};
const { DashboardRevenueChart } = compile('../src/components/shop/dashboard/DashboardRevenueChart.tsx', {
  '@/components/shared': ui, './dashboardData': helpers,
});
const series = [{ bucketKey: '1', label: '04/12', posTotalRevenue: 900000 }];
test('revenue chart has accessible, selectable amounts and a meaningful zero-data state', () => {
  const populated = renderToStaticMarkup(React.createElement(DashboardRevenueChart, { series }));
  assert.match(populated, /aria-label="04\/12: 900\.000 ₫"/);
  assert.match(populated, /aria-pressed="true"/);
  const empty = renderToStaticMarkup(React.createElement(DashboardRevenueChart, { series: [{ ...series[0], posTotalRevenue: 0 }] }));
  assert.match(empty, /Chưa có doanh thu/);
  assert.doesNotMatch(empty, /NaN|Infinity/);
});

const resource = data => ({ data, error: null });
const fixture = {
  overview: resource({ posRevenue: 900000, posInvoiceCount: 3, pendingPosTransactionCount: 0, series }),
  comparison: resource({ posRevenue: 600000 }), payments: resource({ totalRevenue: 0 }),
  inventory: resource({ totalCount: 50, onSaleCount: 40, pendingProcessingCount: 8, unassignedLocationCount: 2, expiredCount: 1 }),
  appointments: resource([{ id: 'a-1', customerName: 'Khách thử nghiệm', estimatedItemCount: 2, startTime: '09:00:00', status: 'Scheduled' }]),
  updatedAt: '2026-12-04T03:00:00Z',
};
let currentPermissions = allPermissions;
let renderedData = fixture;
const { ShopOverviewDashboard } = compile('../src/components/shop/dashboard/ShopOverviewDashboard.tsx', {
  react: { ...React, useState: initial => [initial === null ? renderedData : initial === true ? false : initial, () => {}] },
  'react-router-dom': {
    useNavigate: () => () => {}, Link: ({ to, children, ...props }) => React.createElement('a', { href: to, ...props }, children),
  },
  'lucide-react': new Proxy({}, { get: () => () => null }),
  '@/auth/permissions': permissions, '@/components/shared': ui,
  '@/context/AuthContext': { useAuth: () => ({ user: { fullName: 'Nhân viên', permissions: currentPermissions }, hasRole: () => false }) },
  './dashboardData': helpers, './DashboardRevenueChart': { DashboardRevenueChart },
});

test('overview work links open the matching inventory filters and appointment record', () => {
  currentPermissions = allPermissions;
  const html = renderToStaticMarkup(React.createElement(ShopOverviewDashboard));
  assert.match(html, /href="\/shop\/inventory\?status=PendingProcessing"/);
  assert.match(html, /href="\/shop\/inventory\?unassigned=true"/);
  assert.match(html, /href="\/shop\/inventory\?status=Expired"/);
  assert.match(html, /href="\/shop\/consignment\?appointmentId=a-1"/);
  assert.match(html, /900\.000 ₫/);
  assert.match(html, /50% so với kỳ trước/);
});

test('read-only agenda access never renders cached financial or inventory values', () => {
  currentPermissions = ['screens.consignment', 'appointments.staff.read'];
  const html = renderToStaticMarkup(React.createElement(ShopOverviewDashboard));
  assert.match(html, /Khách thử nghiệm/);
  assert.doesNotMatch(html, /900\.000|Doanh thu POS|Sản phẩm đang bán|Cần xử lý|Mở POS|\/shop\/reports|\/shop\/inventory/);
});

test('accounts without data permissions receive guidance without fabricated zero values', () => {
  currentPermissions = [];
  const html = renderToStaticMarkup(React.createElement(ShopOverviewDashboard));
  assert.match(html, /Tổng quan chưa có dữ liệu/);
  assert.doesNotMatch(html, /Doanh thu POS|Không có công việc tồn đọng|0 ₫|Thao tác nhanh/);
});

test('a failed inventory read does not claim work is complete or hide the available agenda', () => {
  currentPermissions = allPermissions;
  renderedData = { ...fixture, inventory: { data: null, error: 'Không tải được tổng quan kho hàng.' } };
  const html = renderToStaticMarkup(React.createElement(ShopOverviewDashboard));
  assert.match(html, /Không tải được tổng quan kho hàng/);
  assert.match(html, /Khách thử nghiệm/);
  assert.doesNotMatch(html, /Các nhóm việc đang theo dõi đã xử lý xong/);
  renderedData = fixture;
});

test('financial hero and payment card surface commission, buyout profit, and recent POS transactions', () => {
  currentPermissions = allPermissions;
  renderedData = {
    ...fixture,
    overview: resource({
      posRevenue: 1500000, posInvoiceCount: 3, pendingPosTransactionCount: 0,
      completedCommission: 240000, completedPayoutCount: 2,
      buyoutResaleProfit: 310000, soldBuyoutProductCount: 4,
      series: [{ bucketKey: '1', label: '04/12', posTotalRevenue: 1500000, posCashRevenue: 600000, posVietQrRevenue: 900000, posOtherRevenue: 0 }],
    }),
    payments: resource({
      totalRevenue: 1500000, invoiceCount: 3, refundedAmount: 0,
      breakdown: [
        { method: 'Cash', label: 'Tiền mặt', amount: 600000, transactionCount: 1, percentage: 40 },
        { method: 'VietQr', label: 'VietQR', amount: 900000, transactionCount: 2, percentage: 60 },
      ],
      details: {
        items: [{
          transactionId: 'tx-1', saleInvoiceId: 'inv-1', invoiceNumber: 'INV-2026-009',
          occurredAt: '2026-12-04T04:15:00Z', paymentMethod: 'VietQr', amount: 900000, itemCount: 2, cashierName: 'An',
        }],
        page: 1, pageSize: 5, totalCount: 1,
      },
    }),
  };
  const html = renderToStaticMarkup(React.createElement(ShopOverviewDashboard));
  assert.match(html, /240\.000 ₫/);
  assert.match(html, /310\.000 ₫/);
  assert.match(html, /INV-2026-009/);
  assert.match(html, /500\.000 ₫/);
  renderedData = fixture;
});
