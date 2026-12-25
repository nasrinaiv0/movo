/*
 * Compiles motion-engine/galaxy.cpp to WebAssembly and puts it in src/lib/galaxyEngine.generated.js.
 *
 *     node motion-engine/build.cjs
 *
 * Needs clang++ with the wasm32 target and wasm-ld (Ubuntu: clang, lld). The result is committed, because the website's
 * and the apps' build machines have no such compiler. It is text inside a script, so every platform loads it like the rest
 * of MOVO; galaxyEngine.test.js fails when the C++ was changed without building again.
 */
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const source = path.join(__dirname, 'galaxy.cpp');
const target = path.join(__dirname, '../src/lib/galaxyEngine.generated.js');
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-engine-'));
const wasm = path.join(folder, 'galaxy.wasm');

process.on('exit', () => fs.rmSync(folder, { recursive: true, force: true }));
execFileSync('clang++', [
  // The oldest WebAssembly there is, so an iPhone with iOS 15 runs it as well.
  '--target=wasm32', '-mcpu=mvp', '-std=c++20', '-O3', '-Wall', '-Wextra', '-Werror',
  '-nostdlib', '-ffreestanding', '-fno-exceptions', '-fno-rtti', '-fvisibility=hidden',
  '-Wl,--no-entry', '-Wl,--strip-all', '-Wl,-z,stack-size=32768', '-Wl,--gc-sections',
  '-o', wasm, source,
], { stdio: 'inherit' });

const bytes = fs.readFileSync(wasm);
fs.writeFileSync(target, [
  '// Made by motion-engine/build.cjs from motion-engine/galaxy.cpp. Do not edit.',
  `export const source = \`${createHash('sha256').update(fs.readFileSync(source)).digest('hex')}\`;`,
  `export const engine = \`${bytes.toString('base64')}\`;`,
  '',
].join('\n'));
console.log(`${path.relative(process.cwd(), target)}: ${bytes.length} bytes of WebAssembly`);
