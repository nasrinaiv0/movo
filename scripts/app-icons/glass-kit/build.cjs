'use strict';

// Assemble a portable, offline preview with MOVO's existing tooling.
// This is a standalone design utility. No app entry point imports it.
const fs = require('node:fs');
const path = require('node:path');
const webpack = require('webpack');
const compiler = webpack({
  mode: 'production',
  context: __dirname,
  entry: './entry.jsx',
  devtool: false,
  output: { filename: 'studio.js', publicPath: '' },
  resolve: { extensions: ['.jsx', '.js', '.json', '.mjs'] },
  module: { rules: [
    { test: /\.jsx$/, use: { loader: require.resolve('babel-loader'),
      options: { babelrc: false, configFile: false, presets: [require.resolve('@babel/preset-react')] } } },
    { test: /\.(png|webp)$/, type: 'asset/inline' },
  ] },
  plugins: [new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 })],
  optimization: { minimize: false },
  performance: false, // All three lossless exports and the sample photo are bundled locally.
});

compiler.hooks.shouldEmit.tap('StandalonePreview', () => false);
compiler.run((err, stats) => {
  if (err) throw err;
  if (stats.hasErrors() || stats.hasWarnings()) {
    throw new Error(stats.toString({ all: false, errors: true, warnings: true }));
  }
  const read = file => fs.readFileSync(file, 'utf8');
  const licenses = ['react', 'react-dom', 'scheduler', '@moerat/liquid-glass'].map(id =>
    id + '\n' + read(path.join(path.dirname(require.resolve(id + '/package.json')), 'LICENSE')));
  const css = read(path.join(__dirname, 'studio.css'));
  const js = stats.compilation.getAsset('studio.js').source.source().toString();
  process.stdout.write('<!doctype html><html lang="en"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<title>MOVO · Icon studio</title><style>body{margin:0;background:#101112}' + css +
    '</style><body><div id="kit"></div><script>/*!\n' + licenses.join('\n\n') + '\n*/\n' +
    js.replace(/<\/script/gi, '<\\/script') + '</script></body></html>');
  compiler.close(error => { if (error) throw error; });
});
