import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, deps = {}) {
  const compiled = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled)(name => deps[name] ?? require(name), module, module.exports);
  return module.exports;
}
const validation = load('../src/utils/validation.ts');
const baseDeps = {
  'lucide-react': new Proxy({}, { get: () => () => null }),
  'react-router-dom': { Link: ({ to, children }) => React.createElement('a', { href: to }, children) },
  '@/api/appointmentApi': { appointmentApi: {} },
  '@/api/auth': { parseProblemDetails: (e) => e?.message ?? 'error' },
  '@/context/ToastContext': { useToast: () => ({ success() {}, error() {} }) },
  '@/utils/validation': validation,
  '@/components/shared': { Button: 'button', Modal: () => null, SkeletonLoading: () => null, AlertBanner: () => null },
};

test('booking count requires a whole number from 1 to 50 without silently clamping it', () => {
  for (const value of ['', '0', '51', '999', '-1', '1.5', '1e1', 'abc']) assert.ok(validation.validateConsignmentItemCount(value), value);
  for (const value of ['1', '3', '50', ' 3 ']) assert.equal(validation.validateConsignmentItemCount(value), null, value);
});

test('booking inputs expose associated labels, a required count and the API note limit', () => {
  const { ConsignBooking } = load('../src/components/customer/ConsignBooking.tsx', baseDeps);
  const html = renderToStaticMarkup(React.createElement(ConsignBooking));
  for (const suffix of ['count', 'note']) {
    const label = html.match(new RegExp(`<label for="([^"]+-${suffix})"`));
    assert.ok(label, suffix);
    assert.ok(html.includes(`id="${label[1]}"`));
  }
  assert.match(html, /required=""/);
  assert.match(html, /Nhập từ 1 đến 50 món/);
  assert.match(html, /maxLength="1000"/);
});

test('booking submit preserves an invalid count and sends the selected valid count exactly', async () => {
  const state = [];
  let cursor = 0;
  let focused = false;
  const requests = [];
  const react = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = Array.isArray(initial)
        ? [{ id: 'slot', startTime: '09:00', endTime: '10:00', isAvailable: true, availableCount: 5 }]
        : typeof initial === 'function' ? initial() : initial;
      return [state[index], next => { state[index] = typeof next === 'function' ? next(state[index]) : next; }];
    },
    useId: () => 'qa-booking', useEffect() {}, useRef: () => ({ current: { focus() { focused = true; } } }),
  };
  const { ConsignBooking } = load('../src/components/customer/ConsignBooking.tsx', {
    ...baseDeps, react,
    '@/api/appointmentApi': { appointmentApi: { async createAppointment(request) { requests.push(request); return { ...request, id: 'qa', trackingNumber: 'APT-QA', timeSlotDisplay: '09:00–10:00' }; } } },
  });
  function render() {
    cursor = 0;
    const elements = [];
    function visit(value) {
      if (Array.isArray(value)) return value.forEach(visit);
      if (!value || typeof value !== 'object') return;
      elements.push(value);
      visit(value.props?.children);
    }
    visit(ConsignBooking({}));
    return elements;
  }
  let elements = render();
  elements.find(el => el.props?.id === 'qa-booking-count').props.onChange({ target: { value: '99' } });
  elements = render();
  await elements.find(el => el.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.equal(requests.length, 0);
  assert.equal(focused, true);
  elements = render();
  assert.equal(elements.find(el => el.props?.id === 'qa-booking-count').props.value, '99');
  elements.find(el => el.props?.id === 'qa-booking-count').props.onChange({ target: { value: '3' } });
  // The first two boolean states are loadingSlots/submitting. Finish the mocked slot load.
  state.forEach((value, index) => { if (value === true) state[index] = false; });
  elements = render();
  elements.find(el => el.type === 'button' && el.props['aria-pressed'] !== undefined).props.onClick();
  elements = render();
  await elements.find(el => el.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].estimatedItemCount, 3);
});
