import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);

function compile(path, mocks = {}) {
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(name => mocks[name] ?? require(name), module, module.exports);
  return module.exports;
}

test('ContractPageLayout renders ShopNavBar as direct flex child so sticky sidebar does not scroll with page', () => {
  const { ContractPageLayout } = compile('../src/components/shop/ContractPageLayout.tsx', {
    'lucide-react': new Proxy({}, { get: () => () => null }),
    'react-router-dom': {
      Link: ({ to, children }) => React.createElement('a', { href: to }, children),
      useLocation: () => ({ pathname: '/shop/contracts' }),
      useNavigate: () => () => {},
    },
    './customers/CustomerReturnButton': { CustomerReturnButton: () => null },
    '@/components/layout/shop/ShopPageFrame': compile('../src/components/layout/shop/ShopPageFrame.ts'),
    '@/components/layout/shop/ShopNavBar': {
      default: ({ className }) => React.createElement('header', { 'data-navbar': className || '' }, 'Sidebar'),
    },
    '@/components/notifications/NotificationBell': { NotificationBell: () => null },
    '@/context/AuthContext': {
      useAuth: () => ({ user: { fullName: 'Manager' }, hasPermission: () => true, hasRole: () => true, logout: async () => {} }),
    },
    '@/auth/permissions': {
      screenOrder: [],
      screenPermissions: {},
      screenRequirements: {},
    },
    '@/components/shared': {
      AlertBanner: () => null,
      PageHeaderCard: ({ title, actions }) => React.createElement('div', { 'data-page-header': true }, title, actions),
    },
  });

  const html = renderToStaticMarkup(
    React.createElement(ContractPageLayout, { title: 'Quản lý hợp đồng', backTo: '/shop/consignment', backLabel: 'Tiếp nhận ký gửi' }, React.createElement('section', null, 'Nội dung')),
  );

  // ShopNavBar (<header>) must be an immediate child of the outer flex container, not wrapped in an intermediate <div>
  assert.match(html, /^<div class="[^"]*lg:flex-row lg:items-start[^"]*"><header data-navbar="print:hidden">Sidebar<\/header><main/);
  assert.match(html, /<main class="[^"]*max-w-7xl[^"]*p-4 sm:p-6 lg:p-8/);
  assert.match(html, /data-page-header="true"[^>]*>Quản lý hợp đồng<a href="\/shop\/consignment">Tiếp nhận ký gửi<\/a>/);
});

test('ContractListPage displays contract details in a modal with print actions', () => {
  const updates = [];
  const navigations = [];
  const parameterUpdates = [];
  const buttons = [];
  let tableProps;
  let openDetailIcon;
  let summaryProps;

  const sampleItems = [
    {
      id: 'contract-1',
      contractNumber: 'HD-2026-001',
      customerName: 'Nguyễn Thị A',
      signedAt: '2026-12-01T08:30:00Z',
      hasPdf: true,
      status: 'Active',
    },
  ];

  const sampleDetail = {
    id: 'contract-1',
    contractNumber: 'HD-2026-001',
    signedAt: '2026-12-01T08:30:00Z',
    endsAt: '2027-01-30T08:30:00Z',
    expiryHandling: 'Return',
    status: 'Active',
    customerName: 'Nguyễn Thị A',
    customerPhone: '0909123456',
    customerEmail: 'a@example.com',
    customerIdentity: null,
    customerAddress: null,
    bankCode: 'VCB',
    bankAccountNumber: '1023456789',
    bankAccountHolderName: 'NGUYEN THI A',
    employeeName: 'Nhân viên OCS',
    employeeTitle: null,
    employeePhone: null,
    terms: null,
    customerSignatureDataUrl: null,
    products: [
      {
        id: 'prod-1',
        name: 'Áo khoác Denim',
        barcode: 'OCS-001',
        size: 'M',
        conditionPercentage: 95,
        listedPrice: 350000,
        agreedCommissionRate: 20,
        brandName: 'Zara',
        categoryName: 'Áo khoác',
      },
    ],
  };

  let cursor = 0;
  // State slots in ContractListPage:
  // 0: page, 1: search, 2: query, 3: status, 4: fromDate, 5: toDate, 6: dateKey,
  // 7: items, 8: hasLoadedOnce, 9: loading, 10: error, 11: retry,
  // 12: summary, 13: summaryLoading,
  // 14: highlightedId, 15: selectedId, 16: detail, 17: detailLoading, 18: detailError, 19: copiedId,
  // 20: panelLabels, 21: hasNextPage
  const slots = [
    1,
    'HD-2026',
    'HD-2026',
    'Active',
    '',
    '',
    0,
    sampleItems,
    true,
    false,
    '',
    0,
    { total: 25, active: 18, completed: 5, cancelled: 2 },
    false,
    null,
    'contract-1',
    sampleDetail,
    false,
    '',
    null,
    null,
    false,
  ];

  const { ContractListPage } = compile('../src/pages/ContractDocumentsPage.tsx', {
    react: {
      ...React,
      useEffect() {},
      useState: () => {
        const idx = cursor++;
        return [slots[idx], value => updates.push([idx, value])];
      },
    },
    'lucide-react': new Proxy({}, { get: () => () => null }),
    'react-router-dom': {
      Navigate: () => null,
      useNavigate: () => target => navigations.push(target),
      useParams: () => ({}),
      useSearchParams: () => [new URLSearchParams('status=Active'), (...args) => parameterUpdates.push(args)],
    },
    '@/context/AuthContext': { useAuth: () => ({ hasRole: role => role === 'Manager', hasPermission: () => true }) },
    '@/context/ToastContext': { useToast: () => ({ info() {}, success() {}, error() {} }) },
    '@/api/contracts': { listContracts: async () => sampleItems, getContractDetail: async () => sampleDetail },
    '@/api/barcode': { barcodeApi: {} },
    '@/components/shop/BarcodeLabels': { BarcodePrintDialog: () => null },
    '@/components/shop/ContractTermsRequestsPanel': { ContractTermsRequestsPanel: () => null },
    '@/components/shop/customers/LinkedContractModal': { LinkedContractModal: () => null },
    '@/components/shop/printContractSheet': { printContractSheet: () => {} },
    '@/components/shop/ContractPageLayout': {
      ContractPageLayout: ({ headerActions, children }) =>
        React.createElement('div', null, headerActions, children),
    },
    '@/components/shop/UnifiedContractSheet': {
      UnifiedContractSheet: () => null,
      formatVndPrice: v => `${v.toLocaleString('vi-VN')} đ`,
    },
    '@/components/shop/ShopSummaryStrip': {
      ShopSummaryStrip: props => {
        summaryProps = props;
        return React.createElement('div', { 'data-summary': props.cards.length });
      },
    },
    '@/components/shop/ListFilterChips': {
      ListFilterChips: ({ filters }) =>
        React.createElement('div', { 'data-chips': filters.length }, filters.map(f => f.label).join(' | ')),
    },
    '@/components/shared': {
      AlertBanner: ({ description }) => React.createElement('div', { role: 'alert' }, description),
      Badge: ({ variant, children }) => React.createElement('span', { 'data-badge': variant }, children),
      Button: ({ children, onClick }) => {
        buttons.push({ children, onClick });
        return React.createElement('button', { onClick }, children);
      },
      Card: ({ className, children }) => React.createElement('section', { className }, children),
      DataTableCard: ({ className, children }) => React.createElement('section', { className }, children),
      Combobox: () => null,
      DatePicker: () => null,
      Modal: ({ title, children, footer }) =>
        React.createElement('section', { role: 'dialog', 'aria-label': title }, children, footer),
      TableDetailButton: ({ onClick }) => {
        openDetailIcon = onClick;
        return React.createElement('button', { onClick }, 'Chi tiết');
      },
      EmptyState: ({ title }) => React.createElement('div', null, title),
      ErrorState: ({ description }) => React.createElement('div', null, description),
      Input: () => null,
      Pagination: ({ page, totalPages }) => React.createElement('nav', { 'data-pages': `${page}/${totalPages}` }),
      SkeletonLoading: ({ variant }) => React.createElement('div', { 'data-skeleton': variant }),
      Table: props => {
        tableProps = props;
        return React.createElement(
          'div',
          { className: props.className },
          props.columns.flatMap(col =>
            props.data.map(row => React.createElement('div', { key: `${col.key}-${row.id}` }, col.render?.(row))),
          ),
        );
      },
    },
  });

  const html = renderToStaticMarkup(React.createElement(ContractListPage));

  assert.deepEqual(summaryProps.cards.map(c => c.value), [25, 18, 5, 2]);
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-label="Chi tiết hợp đồng"/);
  assert.match(html, /Áo khoác Denim/);
  assert.match(html, /!bg-white/);
  assert.match(html, /HD-2026-001/);
  assert.match(html, /Nguyễn Thị A/);
  assert.match(html, /Từ khóa: “HD-2026”/);

  assert.equal(tableProps.selectionAppearance, 'accent');
  assert.match(tableProps.className, /!bg-white/);

  tableProps.onRowClick(sampleItems[0]);
  assert.deepEqual(updates[0], [14, 'contract-1']);

  assert.equal(typeof openDetailIcon, 'function');

  buttons.find(button => button.children === 'Xem & In A4').onClick();
  assert.equal(navigations.length, 0);
  assert.equal(parameterUpdates.length, 1);
  assert.equal(parameterUpdates[0][0](new URLSearchParams('status=Active')).toString(), 'status=Active&contractId=contract-1');
});
