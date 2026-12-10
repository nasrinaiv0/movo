'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const app=createRequire(resolve(process.cwd(),'package.json'));
const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><style>circle:nth-child(2){fill:red}</style><circle cx="4" cy="4" r="2"/><circle cx="8" cy="8" r="3"/></svg>';
test('actual installed SVG stack preserves viewBox and handles nth-child selector',async()=>{
 const webpack=app.resolve('@svgr/webpack');const plugin=createRequire(webpack).resolve('@svgr/plugin-svgo');const svgo=createRequire(plugin)('svgo');
 const result=typeof svgo.optimize==='function'?await svgo.optimize(svg,{plugins:[]}):await new svgo({plugins:[]}).optimize(svg);assert.match(result.data,/viewBox/);
 const svgoRequire=createRequire(createRequire(plugin).resolve('svgo'));const css=svgoRequire('css-select');assert.equal(typeof css.compile(':nth-child(2)'),'function');
 const core=createRequire(webpack)('@svgr/core');const transform=core.transform||core.default||core;const out=await transform(svg,{svgo:false},{componentName:'SyntheticIcon'});assert.match(out,/viewBox/);assert.match(out,/SyntheticIcon/);
});

test('the CSS optimizer and build diagnostics still render with the patched selector parser', async () => {
  const postcss = app('postcss');
  const postcssSvgo = app('postcss-svgo');
  const parseValue = app('postcss-value-parser');
  const PrettyError = app('pretty-error');
  const svgWithClass = svg.replace('circle:nth-child(2){fill:red}', '.highlight{fill:red}')
    .replace('<circle cx="8"', '<circle class="highlight" cx="8"');
  const input = `.icon {background-image: url("data:image/svg+xml,${encodeURIComponent(svgWithClass)}")}`;
  const result = await postcss([postcssSvgo()]).process(input, { from: undefined });
  const dataUrl = parseValue(result.root.first.first.value).nodes[0].nodes[0].value;
  assert.match(dataUrl, /^data:image\/svg\+xml[;,]/);
  const optimized = decodeURIComponent(dataUrl.slice(dataUrl.indexOf(',') + 1));
  assert.match(optimized, /<circle[^>]*cx=['"]8['"][^>]*style=['"]fill:red['"]/, 'the intended circle keeps its color');
  assert.match(new PrettyError().render(new Error('Synthetic build diagnostic')), /Synthetic build diagnostic/);
});
