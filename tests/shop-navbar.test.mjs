import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const permissions = { screenPaths: {
  dashboard: '/shop/dashboard',
  pos: '/shop/pos', inventory: '/shop/inventory', expiry: '/shop/expiry', consignment: '/shop/consignment',
  customers: '/shop/customers', settlement: '/shop/settlement', reports: '/shop/reports',
  settings: '/shop/settings', accounts: '/admin/accounts',
} };
const source = readFileSync(new URL('../src/components/layout/shop/ShopNavBar.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const module = { exports: {} };
const localRequire = name => {
  if (name === '@/auth/permissions') return permissions;
  if (name === 'lucide-react') return new Proxy({}, { get: () => () => null });
  return require(name);
};
new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
const ShopNavBar = module.exports.default;

test('overview is a separate selected sidebar destination without exposing other screens', () => {
  const html = renderToStaticMarkup(React.createElement(ShopNavBar, {
    activeItem: 'dashboard', allowedItems: ['dashboard'],
  }));
  assert.match(html, /href="\/shop\/dashboard"[^>]*aria-current="page"/);
  assert.match(html, /Tổng Quan/);
  assert.doesNotMatch(html, /href="\/shop\/reports"|href="\/shop\/inventory"|href="\/shop\/pos"/);
});

test('shop navigation shows only allowed screens and marks the current page', () => {
  const html = renderToStaticMarkup(React.createElement(ShopNavBar, {
    activeItem: 'inventory', showAccounts: true, allowedItems: ['inventory', 'accounts'], profileName: 'Manager',
  }));
  assert.match(html, /href="\/shop\/inventory"[^>]*aria-current="page"/);
  assert.match(html, /href="\/admin\/accounts"/);
  assert.doesNotMatch(html, /href="\/shop\/pos"|Tiếp Nhận Ký Gửi/);
  assert.doesNotMatch(html, /OCS Vintage|mascot-logo/);
});

test('disabled shop navigation is not an actionable link', () => {
  const html = renderToStaticMarkup(React.createElement(ShopNavBar, { allowedItems: ['inventory'], disabledItems: ['inventory'] }));
  assert.match(html, /aria-disabled="true"/);
  assert.doesNotMatch(html, /href="\/shop\/inventory"/);
});

test('expiry has its own sidebar link and selected state', () => {
  const html = renderToStaticMarkup(React.createElement(ShopNavBar, {
    activeItem: 'expiry', allowedItems: ['inventory', 'expiry'],
  }));
  assert.match(html, /href="\/shop\/expiry"[^>]*aria-current="page"/);
  assert.match(html, /Xử Lý Hàng Hết Hạn/);
  assert.match(html, /href="\/shop\/inventory"/);
});

test('collapsed navigation persists when switching between staff pages', () => {
  const originalWindow = globalThis.window;
  globalThis.window = { sessionStorage: { getItem: key => key === 'ocs:shop-nav-collapsed' ? 'true' : null } };
  try {
    const html = renderToStaticMarkup(React.createElement(ShopNavBar, { allowedItems: ['inventory'] }));
    assert.match(html, /aria-label="Mở rộng thanh điều hướng"/);
    assert.match(html, /lg:w-16/);
  } finally { globalThis.window = originalWindow; }
});
