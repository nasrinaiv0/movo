import fs from 'fs';
import path from 'path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import QrCode from './QrCode';

global.IS_REACT_ACT_ENVIRONMENT = true;

test('draws the same code as MovoQrCode once loaded', async () => {
  const el = document.createElement('div');
  const root = createRoot(el);
  await act(async () => { await QrCode.preload(); root.render(<QrCode value="https://example.invalid/a" size={156} title="Sample" />); });
  expect(el.querySelector('button svg image')).not.toBeNull();
  expect(el.querySelector('.movo-qr-wait')).toBeNull();
  await act(async () => root.unmount());
});

test('screens in the first download never import the encoder directly', () => {
  const dir = path.join(__dirname, '..');
  const files = fs.readdirSync(dir, { recursive: true }).map(String)
    .filter(f => f.endsWith('.js') && !f.endsWith('.test.js') && !f.startsWith('owner'));
  const direct = files.filter(f => /^import .*(\/MovoQrCode|qrcode\.react)'/m.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  expect(direct).toEqual(['components/MovoQrCode.js']);
});
