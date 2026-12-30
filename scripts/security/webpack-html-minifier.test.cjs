'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const fs = require('node:fs');
const path = require('node:path');

test('Webpack minifies the MOVO shell with the maintained HTML minifier', async () => {
  const { packages } = require('../../package-lock.json');
  const links = Object.entries(packages).filter(([name]) => name.endsWith('node_modules/html-minifier-terser'));
  assert.equal(links.length, 1);
  const [, link] = links[0];
  assert.equal(link.link, true);
  assert.equal(packages[link.resolved].dev, true);
  assert.equal(packages['node_modules/html-minifier'].dev, true);
  const fromPlugin = createRequire(require.resolve('html-webpack-plugin'));
  const entry = fromPlugin.resolve('html-minifier-terser');
  assert.equal(fromPlugin('html-minifier-terser/package.json').name, '@movo/webpack-html-minifier');
  const pkg = createRequire(entry)('html-minifier/package.json');
  assert.equal(pkg.name, 'html-minifier');
  assert.equal(pkg.version, '5.7.0');

  const shell = fs.readFileSync(path.resolve(__dirname, '../../public/index.html'), 'utf8')
    .replaceAll('%PUBLIC_URL%', '/movo');
  const html = await fromPlugin('html-minifier-terser').minify(shell, {
    removeComments: true, collapseWhitespace: true, removeRedundantAttributes: true,
    useShortDoctype: true, removeEmptyAttributes: true, removeStyleLinkTypeAttributes: true,
    keepClosingSlash: true, minifyJS: true, minifyCSS: true, minifyURLs: true,
  });
  assert.ok(html.length < shell.length);
  assert.match(html, /<meta name="viewport"[^>]*viewport-fit=cover/);
  assert.match(html, /href="\/movo\/manifest\.json"/);
  assert.match(html, /<script src="\/movo\/splash\.js"><\/script>/);
  assert.match(html, /id="movo-splash"[^>]*aria-label="Loading MOVO"/);
  assert.match(html, /viewBox="0 0 120 104"/);
  assert.match(html, /<noscript>[^<]+<\/noscript>/);
  assert.match(html, /<div id="root"><\/div>/);
});
