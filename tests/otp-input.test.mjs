import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { createRequire } from 'node:module';
import React from 'react';

const source = readFileSync(new URL('../src/utils/otp.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const module = { exports: {} };
new Function('module', 'exports', compiled)(module, module.exports);
const { fillOtpDigits, deleteOtpDigit } = module.exports;

test('pasting a complete code fills all six positions from any focused box', () => {
  const result = fillOtpDigits(['9', '', '', '', '', ''], '12 34-56', 3);
  assert.deepEqual(result, { digits: ['1', '2', '3', '4', '5', '6'], focusIndex: 5 });
});

test('partial input fills from the focused position and ignores non-digits', () => {
  assert.deepEqual(fillOtpDigits(['1', '', '', '', '', ''], '2a3', 1),
    { digits: ['1', '2', '3', '', '', ''], focusIndex: 3 });
  assert.equal(fillOtpDigits(['', '', '', '', '', ''], 'abc', 0), null);
});

test('backspace removes the current digit or returns to the preceding digit', () => {
  assert.deepEqual(deleteOtpDigit(['1', '2', '', '', '', ''], 2),
    { digits: ['1', '', '', '', '', ''], focusIndex: 1 });
  assert.deepEqual(deleteOtpDigit(['1', '2', '', '', '', ''], 1),
    { digits: ['1', '', '', '', '', ''], focusIndex: 1 });
});

// Exercise the page's real input callbacks, since testing the utility alone does not
// catch a page that still discards all but the last autofilled digit.
function otpPageInputs(initialDigits = ['', '', '', '', '', '']) {
  const updates = [];
  const react = {
    ...React,
    useState(initial) {
      const value = Array.isArray(initial) ? [...initialDigits] : typeof initial === 'function' ? initial() : initial;
      return [value, next => updates.push(next)];
    },
    useRef: value => ({ current: value }),
    useEffect() {},
    useMemo: compute => compute(),
  };
  const require = createRequire(import.meta.url);
  const compiled = ts.transpileModule(readFileSync(new URL('../src/pages/VerifyOtpPage.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const pageModule = { exports: {} };
  const deps = {
    react,
    'react-router-dom': { useLocation: () => ({ state: { challengeId: 'qa', continuationToken: 'qa-only', expiresAt: new Date(Date.now() + 300000).toISOString() } }), useNavigate: () => () => {}, Link: 'a' },
    '@/utils/otp': { fillOtpDigits, deleteOtpDigit },
    '@/api/auth': {},
    '@/components/layout/authStyles': { authStyles: {} },
    '@/components/shared': { Button: 'button', AlertBanner: 'div' },
    'lucide-react': new Proxy({}, { get: () => () => null }),
  };
  new Function('require', 'module', 'exports', compiled)(name => deps[name] ?? require(name), pageModule, pageModule.exports);
  const inputs = [];
  function visit(element) {
    if (!element || typeof element !== 'object') return;
    if (Array.isArray(element)) return element.forEach(visit);
    if (element.type === 'input') inputs.push(element.props);
    visit(element.props?.children);
  }
  visit(pageModule.exports.VerifyOtpPage());
  return { inputs, updates };
}

test('OTP page accepts one-time-code autofill through onChange at any box', () => {
  const { inputs, updates } = otpPageInputs();
  assert.equal(inputs.length, 6);
  assert.equal(inputs[0].autoComplete, 'one-time-code');
  assert.equal(inputs[0].maxLength, 6);
  inputs[3].onChange({ target: { value: '123456' } });
  assert.ok(updates.some(value => Array.isArray(value) && value.join('') === '123456'));
  let selected = false;
  inputs[3].onFocus({ currentTarget: { select() { selected = true; } } });
  assert.equal(selected, true);
});

test('OTP page pastes at the focused position and backspace clears the previous box', () => {
  const pasted = otpPageInputs(['1', '2', '', '', '', '']);
  let prevented = false;
  pasted.inputs[2].onPaste({ preventDefault() { prevented = true; }, clipboardData: { getData: () => '4a5' } });
  assert.equal(prevented, true);
  assert.ok(pasted.updates.some(value => Array.isArray(value) && value.join('') === '1245'));
  const deleted = otpPageInputs(['1', '2', '3', '', '', '']);
  deleted.inputs[3].onKeyDown({ key: 'Backspace', preventDefault() {} });
  assert.ok(deleted.updates.some(value => Array.isArray(value) && value.join('') === '12'));
});
