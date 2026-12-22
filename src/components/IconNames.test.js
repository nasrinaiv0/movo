import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Icon from './Icon';

const fs = require('fs');
const path = require('path');

global.IS_REACT_ACT_ENVIRONMENT = true;

const drawing = (name) => {
  const node = document.createElement('div');
  const root = createRoot(node);
  act(() => root.render(<Icon name={name} />));
  const html = node.querySelector('svg').innerHTML;
  act(() => root.unmount());
  return html;
};

/** Every icon name written in the app: <Icon name>, conditional names and `icon` props or fields. */
function iconNamesInUse(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'i18n' ? [] : iconNamesInUse(file);
    if (!/\.js$/.test(file) || /\.test\.js$/.test(file)) return [];
    const code = fs.readFileSync(file, 'utf8');
    const names = [...code.matchAll(/\bicon:\s*'([\w-]+)'|\bicon="([\w-]+)"|<Icon name="([\w-]+)"/g)].map(m => m[1] || m[2] || m[3]);
    const conditional = [...code.matchAll(/<Icon name=\{([^}]*)\}/g)].flatMap(m => [...m[1].matchAll(/[?:]\s*'([\w-]+)'/g)].map(n => n[1]));
    return [...names, ...conditional].map(name => ({ name, file: path.relative(dir, file) }));
  });
}

test('every icon name in the app has its own drawing instead of the spark fallback', () => {
  const fallback = drawing('no-such-icon');
  const used = iconNamesInUse(path.join(__dirname, '..'));
  expect(used.length).toBeGreaterThan(100);
  const missing = used.filter(({ name }) => name !== 'spark' && drawing(name) === fallback);
  expect(missing.map(({ name, file }) => `${file}: ${name}`)).toEqual([]);
});
