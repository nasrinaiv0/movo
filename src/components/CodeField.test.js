import fs from 'fs';
import path from 'path';
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import CodeField from './CodeField';
import { celebrateCode, readCodeBoxes } from '../lib/codeSuccess';

global.IS_REACT_ACT_ENVIRONMENT = true;
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');

describe('one-time code field', () => {
  let container; let root;
  function Harness(props) { const [value, setValue] = useState(''); return <CodeField id="code" value={value} onChange={setValue} {...props} />; }
  beforeEach(() => { container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container); });
  afterEach(() => { act(() => root.unmount()); container.remove(); document.querySelectorAll('.code-success').forEach(n => n.remove()); jest.useRealTimers(); });
  const type = text => act(() => {
    const input = container.querySelector('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const boxes = () => Array.from(container.querySelectorAll('.auth-otp-box'), box => box.textContent);

  test('keeps one real field that phones can fill, and draws one box per digit', () => {
    act(() => root.render(<Harness />));
    const input = container.querySelector('input');
    expect(container.querySelectorAll('input')).toHaveLength(1);
    expect(input.getAttribute('autocomplete')).toBe('one-time-code');
    expect(input.getAttribute('inputmode')).toBe('numeric');
    type('12 3-4');
    expect(input.value).toBe('1234');
    expect(boxes()).toEqual(['1', '2', '3', '4', '', '']);
  });

  test('one highlight moves with the digits and steps aside when the code is complete', () => {
    act(() => root.render(<Harness />));
    const field = container.querySelector('.auth-otp');
    expect(container.querySelectorAll('.auth-otp-glide')).toHaveLength(1);
    expect(field.style.getPropertyValue('--at')).toBe('0');
    type('123');
    expect(field.style.getPropertyValue('--at')).toBe('3');
    expect(container.querySelector('.auth-otp-glide').className).not.toContain('is-done');
    type('123456');
    expect(container.querySelector('.auth-otp-glide').className).toContain('is-done');
  });

  test('a longer code gains boxes instead of losing digits', () => {
    act(() => root.render(<Harness maxLength={8} />));
    type('1234567890');
    expect(boxes()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
  });

  test('the success moment takes no taps, is hidden from screen readers and removes itself', () => {
    jest.useFakeTimers();
    act(() => root.render(<Harness />));
    celebrateCode(readCodeBoxes(container.querySelector('.auth-otp')));
    const layer = document.body.querySelector(':scope > .code-success');
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.textContent).toBe('');
    expect(layer.querySelector('svg path')).not.toBeNull();
    jest.advanceTimersByTime(1000);
    expect(document.querySelector('.code-success')).toBeNull();
    expect(read('CodeField.css')).toMatch(/\.code-success \{[^}]*pointer-events: none/);
  });

  test('a page without code boxes shows no success moment', () => {
    celebrateCode(readCodeBoxes(null));
    expect(document.querySelector('.code-success')).toBeNull();
  });

  test('the tick never covers a message, and the opening logo waits for it', () => {
    const css = read('CodeField.css');
    expect(css).toMatch(/body:has\(\.movo-restore\) > \.code-success \{ display: none/);
    expect(css).toMatch(/body:has\(> \.code-success\) \.movo-session-splash > \* \{ opacity: 0 !important/);
  });

  test('codes read left to right in every language', () => {
    expect(read('CodeField.css')).toMatch(/\.auth-otp \{[^}]*direction: ltr/);
  });
});

describe('text fields use a hairline, never a line under the field (owner, 2026-12-23)', () => {
  test('the focus rule changes only the border colour', () => {
    const css = read('../App.css');
    const rule = css.slice(css.indexOf('/* Editable text (owner, 2026-12-23)'));
    const focus = rule.slice(rule.indexOf(':focus {'), rule.indexOf('}'));
    expect(focus).toMatch(/box-shadow:none !important/);
    expect(focus).toMatch(/border-color:color-mix/);
    expect(focus).not.toMatch(/border-width|border:/);
  });
  test('the last word on an active field is the 0.25px hairline', () => {
    const css = read('../App.css');
    const from = css.indexOf('/* ---------- Active field: one hairline all round');
    const to = css.indexOf('/* ----------', from + 1);
    const block = css.slice(from, to);
    expect(css).toMatch(/--hair:\s*\.25px/);
    expect(block).toMatch(/:focus \{ border-color: color-mix/);
    expect(block).toMatch(/outline: var\(--hair\) solid/);
    expect(block).not.toMatch(/box-shadow|[1-9]px solid/);
    // Nothing after it styles a field being typed in (the keyboard ring on a button or summary is something else).
    const after = css.slice(to).replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]+:focus(?:-within)?(?!-visible)[^{}]*\{[^}]*\}/g) || [];
    expect(after.filter(rule => /border|outline|box-shadow/.test(rule))).toEqual([]);
  });
  test.each(['../App.css', 'AuthPanel.css', 'CodeField.css'])('%s draws no thick inset line', file => {
    expect(read(file)).not.toMatch(/inset 0 -[1-9]\d*(\.\d+)?px(?: 0)? (?:var\(--accent|color-mix\(in srgb,\s*currentColor)/);
  });
});
