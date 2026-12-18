'use strict';

const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');

const RELEASE_PATH = '/.well-known/movo-release.json';
const COMMIT = /^[0-9a-f]{40}$/;
const VERCEL_ID = /^dpl_[a-z0-9]+$/i;
const MOVO_PREVIEW_URL = /^https:\/\/(movo-[a-z0-9]+-nasrinai-inc\.vercel\.app)\/?$/;
const MAX_FILE_BYTES = 16 * 1024 * 1024;
const MOVO_GITHUB_REPO_ID = '1416421136';
const ENTRY = /^\/?static\/(?:css\/main\.[a-f0-9]+\.css|js\/main\.[a-f0-9]+\.js)$/;
const ARTWORK = {
  '/seasons/christmas-wide.webp': [1672, 941, '8c03de5cf1f31d4bc48b9b351bdb644082f2c1b2ad76eaf3e9a3b678343c0482'],
  '/movo-christmas-full.webp': [941, 1672, 'b65b3bb7dfe26509b8d978d690db27dcf15b0d530c0d72038adfeadb7d25c81a'],
  '/movo-christmas-full-tall.webp': [941, 2039, '5a081c3826444c66db6c9ad1abbf11d0e6ba7f483719d3f28e4fba902b419c04'],
};
const ROOT_ASSETS = ['/', '/support.html', '/splash.js', '/sw.js', '/asset-manifest.json', ...Object.keys(ARTWORK)];
const MISSING_ASSET = '/movo-release-missing-asset.webp';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function expect(condition, message) {
  if (!condition) throw Error(message);
}

function expectedPaths(manifest) {
  const entries = manifest.entrypoints;
  expect(Array.isArray(entries) && entries.length === 2 && entries.every(entry => typeof entry === 'string' && ENTRY.test(entry))
    && entries.some(entry => entry.endsWith('.js')) && entries.some(entry => entry.endsWith('.css')), 'Unexpected application entrypoints');
  return [...new Set([...ROOT_ASSETS, ...entries.map(entry => '/' + entry.replace(/^\//, ''))])];
}

function validateSupport(bytes) {
  const html = bytes.toString('utf8');
  expect(html.includes('<title>MOVO Support</title>') && html.includes('href="mailto:support@nasrinai.com"'),
    'Expected the MOVO support page and contact link');
}

async function verifyLiveSupport() {
  const asset = '/support.html';
  const { bytes, mime } = await loadResponse('https://' + LIVE_DOMAIN, asset, 256 * 1024);
  assertMime(asset, mime);
  validateSupport(bytes);
}

function validateStartup(bytes, assets) {
  const html = bytes.toString('utf8');
  const scripts = Array.from(html.matchAll(/<script\b[^>]*\ssrc=["']([^"']+)["']/gi), match => match[1]);
  const links = Array.from(html.matchAll(/<link\b[^>]*\shref=["']([^"']+)["']/gi), match => match[1]);
  expect(scripts.includes('/splash.js') && Object.keys(ARTWORK).every(name => html.includes(name)), 'Built HTML is missing the Christmas splash references');
  const expectedStarts = assets.filter(asset => ENTRY.test(asset)).sort();
  const actualStarts = [...scripts, ...links].filter(asset => ENTRY.test(asset)).sort();
  expect(JSON.stringify(expectedStarts) === JSON.stringify(actualStarts), 'Built HTML does not reference the expected startup bundles');
}

function validateArtwork(asset, bytes) {
  const [width, height, hash] = ARTWORK[asset];
  const valid = bytes.length >= 30 && bytes.toString('ascii', 0, 4) === 'RIFF'
    && bytes.readUInt32LE(4) + 8 === bytes.length && bytes.toString('ascii', 8, 16) === 'WEBPVP8 '
    && bytes.subarray(23, 26).equals(Buffer.from([0x9d, 0x01, 0x2a]));
  expect(valid, `${asset} is not the expected RIFF/WebP format`);
  expect((bytes.readUInt16LE(26) & 0x3fff) === width && (bytes.readUInt16LE(28) & 0x3fff) === height, `${asset} has unexpected dimensions`);
  expect(sha256(bytes) === hash, `${asset} differs from the approved artwork`);
}

function releaseCommit(env = process.env) {
  if (env.VERCEL === '1') {
    expect(COMMIT.test(env.VERCEL_GIT_COMMIT_SHA ?? ''), 'Vercel did not supply the Git commit SHA');
    return env.VERCEL_GIT_COMMIT_SHA;
  }
  try {
    const git = args => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (git(['status', '--porcelain'])) return null;
    const commit = git(['rev-parse', 'HEAD']);
    return COMMIT.test(commit) ? commit : null;
  } catch {
    return null;
  }
}

async function writeEvidence(directory, commit) {
  expect(commit === null || COMMIT.test(commit), 'Invalid build commit');
  const manifest = JSON.parse(await fs.readFile(path.join(directory, 'asset-manifest.json'), 'utf8'));
  const assets = expectedPaths(manifest);
  const files = await Promise.all(assets.map(async asset => {
    const bytes = await fs.readFile(path.join(directory, asset === '/' ? 'index.html' : asset.slice(1)));
    expect(bytes.length > 0 && bytes.length <= MAX_FILE_BYTES, `${asset} has an invalid size`);
    if (asset === '/support.html') validateSupport(bytes);
    if (ARTWORK[asset]) validateArtwork(asset, bytes);
    if (asset === '/') validateStartup(bytes, assets);
    return { path: asset, bytes: bytes.length, sha256: sha256(bytes) };
  }));
  const evidence = { schema: 1, commit, files };
  const destination = path.join(directory, RELEASE_PATH.slice(1));
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, `${JSON.stringify(evidence)}\n`);
  return evidence;
}

async function loadResponse(origin, asset, maxBytes, headers, missingSecret) {
  // Inspect only the unauthenticated manifest status. Never follow a redirect
  // or include its Location (which can contain credentials) in CI output.
  const redirect = missingSecret ? 'manual' : 'error';
  const response = await fetch(new URL(asset, origin), { redirect, headers, signal: AbortSignal.timeout(20000) });
  if (missingSecret && ([401, 403].includes(response.status) || (response.status >= 300 && response.status < 400))) {
    await response.body?.cancel();
    throw Error(`Deployment manifest returned HTTP ${response.status}. ${missingSecret} is missing`);
  }
  expect(response.status === 200, `${asset} returned HTTP ${response.status}`);
  const chunks = [];
  let count = 0;
  for await (const chunk of response.body) {
    count += chunk.length;
    expect(count <= maxBytes, `${asset} exceeded its expected size`);
    chunks.push(chunk);
  }
  return { bytes: Buffer.concat(chunks), mime: response.headers.get('content-type')?.split(';', 1)[0] };
}

function checkedOrigin(raw) {
  const url = new URL(raw);
  expect(!url.username && !url.password && url.href === `${url.origin}/`, 'Supply only the release origin');
  expect(url.protocol === 'https:' || (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)), 'Release verification requires HTTPS except on loopback');
  return url.origin;
}

function assertMime(asset, mime) {
  const extension = asset.split('.').at(-1);
  const types = { html: ['text/html'], js: ['application/javascript', 'text/javascript'], css: ['text/css'], json: ['application/json'], webp: ['image/webp'], '/': ['text/html'] };
  expect(types[extension]?.includes(mime), `${asset} returned ${mime ?? 'an unspecified type'}`);
}

async function verifyEvidence(rawOrigin, commit, headers, missingSecret) {
  expect(COMMIT.test(commit), 'Supply an approved full commit SHA');
  const origin = checkedOrigin(rawOrigin);
  const summary = await loadResponse(origin, RELEASE_PATH, 32768, headers, missingSecret);
  assertMime(RELEASE_PATH, summary.mime);
  const evidence = JSON.parse(summary.bytes);
  expect(evidence.schema === 1 && evidence.commit === commit && Array.isArray(evidence.files), 'Release manifest does not match the approved commit');
  const assetManifest = await loadResponse(origin, '/asset-manifest.json', 1024 * 1024, headers);
  const paths = expectedPaths(JSON.parse(assetManifest.bytes));
  const files = new Map(evidence.files.map(file => [file.path, file]));
  expect(files.size === evidence.files.length && files.size === paths.length, 'Unexpected or duplicate release files');
  for (const asset of paths) {
    const file = files.get(asset);
    expect(file && Number.isInteger(file.bytes) && file.bytes > 0 && file.bytes <= MAX_FILE_BYTES, `${asset} is missing from the release manifest`);
    const { bytes, mime } = asset === '/asset-manifest.json' ? assetManifest : await loadResponse(origin, asset, file.bytes, headers);
    assertMime(asset, mime);
    expect(bytes.length === file.bytes && sha256(bytes) === file.sha256, `${asset} differs from the release manifest`);
    if (asset === '/support.html') validateSupport(bytes);
    if (ARTWORK[asset]) validateArtwork(asset, bytes);
    if (asset === '/') validateStartup(bytes, paths);
  }
  const missing = await fetch(new URL(MISSING_ASSET, origin), { redirect: 'error', headers, signal: AbortSignal.timeout(20000) });
  await missing.body?.cancel();
  expect(missing.status === 404, `Missing WebP returned HTTP ${missing.status} instead of 404`);
  return paths;
}

const LIVE_DOMAIN = 'movo.nasrinai.com';

async function deploymentMetadata(reference, env) {
  const { MOVO_VERCEL_READ_TOKEN: token, MOVO_VERCEL_TEAM_ID: teamId, MOVO_VERCEL_PROJECT_ID: projectId } = env;
  expect(token && /^team_[a-z0-9]+$/i.test(teamId ?? '') && /^prj_[a-z0-9]+$/i.test(projectId ?? ''), 'Configure read access to the expected Vercel project');
  const response = await loadResponse('https://api.vercel.com', `/v13/deployments/${reference}?teamId=${teamId}&withGitRepoInfo=true`, 2 * 1024 * 1024, { Authorization: `Bearer ${token}` });
  let deployment;
  try { deployment = JSON.parse(response.bytes); }
  catch { throw Error('Vercel returned invalid deployment metadata'); }
  expect(VERCEL_ID.test(deployment?.id) && (deployment.projectId ?? deployment.project?.id) === projectId
    && (!deployment.project?.id || deployment.project.id === projectId)
    && (reference === LIVE_DOMAIN || (VERCEL_ID.test(reference) ? deployment.id === reference : deployment.url === reference)),
  'Vercel returned a different deployment or project');
  return deployment;
}

function validateGitSource(deployment, commit) {
  const source = deployment.gitSource;
  expect(deployment.source === 'git' && source?.type === 'github' && String(source.repoId) === MOVO_GITHUB_REPO_ID, 'Vercel deployment is missing the canonical MOVO Git source');
  expect(COMMIT.test(commit ?? '') && source.sha === commit && (!deployment.meta?.githubCommitSha || deployment.meta.githubCommitSha === commit), 'Vercel deployment SHA differs from the approved commit');
}

async function verifyFiles(deployment, commit, bypass) {
  const origin = `https://${deployment.url}`;
  // A project-scoped credential must never be sent to a custom alias or another team.
  expect(MOVO_PREVIEW_URL.exec(origin)?.[1] === deployment.url && typeof deployment.url === 'string',
    'Expected an immutable MOVO deployment hostname');
  const secret = deployment.target === 'production' ? 'MOVO_VERCEL_STAGED_BYPASS' : 'MOVO_VERCEL_PREVIEW_BYPASS';
  const paths = await verifyEvidence(origin, commit, bypass ? { 'x-vercel-protection-bypass': bypass } : undefined,
    bypass ? undefined : secret);
  return { deploymentId: deployment.id, origin, paths };
}

async function verifyVercel(reference, commit, env = process.env) {
  const host = MOVO_PREVIEW_URL.exec(reference)?.[1];
  const id = VERCEL_ID.test(reference) ? reference : null;
  expect((id || host) && COMMIT.test(commit), 'Supply the preview deployment ID or immutable MOVO Preview URL and approved SHA');
  const deployment = await deploymentMetadata(id || host, env);
  expect(deployment.readyState === 'READY' && deployment.target === null, 'Vercel deployment must be a READY preview');
  expect(!deployment.alias?.includes(LIVE_DOMAIN), 'Vercel preview already serves the production domain');
  validateGitSource(deployment, commit);
  return verifyFiles(deployment, commit, env.MOVO_VERCEL_PREVIEW_BYPASS);
}

async function verifyStagedProduction(id, commit, env = process.env) {
  expect(VERCEL_ID.test(id) && COMMIT.test(commit), 'Supply a staged production deployment ID and approved SHA');
  const staged = await deploymentMetadata(id, env);
  expect(staged.readyState === 'READY' && staged.target === 'production', 'Expected a READY staged production deployment');
  expect(!staged.alias?.includes(LIVE_DOMAIN), 'Staged artifact already serves the public domain');
  validateGitSource(staged, commit);
  expect(staged.gitSource.ref === 'main' && (!staged.meta?.githubCommitRef || staged.meta.githubCommitRef === 'main'),
    'Staged production must be built from main');

  // Read the public alias independently. A build's own alias list may be stale.
  const current = await deploymentMetadata(LIVE_DOMAIN, env);
  expect(current.id !== id && current.readyState === 'READY' && current.target === 'production',
    'Missing distinct READY rollback deployment');
  validateGitSource(current, current.gitSource?.sha);
  const verified = await verifyFiles(staged, commit, env.MOVO_VERCEL_STAGED_BYPASS);
  // Vercel metadata alone cannot show which commit the public edge actually serves.
  // The public request must never carry any Vercel credential.
  const manifest = await loadResponse(`https://${LIVE_DOMAIN}`, RELEASE_PATH, 32768);
  assertMime(RELEASE_PATH, manifest.mime);
  const visible = JSON.parse(manifest.bytes);
  expect(visible.schema === 1 && visible.commit === current.gitSource.sha,
    'The public production manifest differs from the rollback deployment');
  const after = await deploymentMetadata(LIVE_DOMAIN, env);
  expect(after.id === current.id && after.readyState === 'READY' && after.target === 'production',
    'Live production changed during verification');
  validateGitSource(after, current.gitSource.sha);
  return { ...verified, rollbackId: current.id, rollbackSha: current.gitSource.sha };
}

module.exports = { verifyLiveSupport, writeEvidence, verifyEvidence, verifyVercel, verifyStagedProduction, releaseCommit };

if (require.main === module) {
  const [action, target, sha] = process.argv.slice(2);
  async function main() {
    if (action === 'build') {
      const evidence = await writeEvidence(target || 'build', releaseCommit());
      console.log(`Release evidence prepared for ${evidence.commit ?? 'an unstamped local build'} (${evidence.files.length} files).`);
    } else if (action === 'verify') {
      const paths = await verifyEvidence(target, sha);
      console.log(`Verified ${paths.length} release files and a missing-asset 404 for ${sha}.`);
    } else if (action === 'vercel-preview') {
      const { deploymentId, origin, paths } = await verifyVercel(target, sha);
      console.log(`Verified ${paths.length} release files and a missing-asset 404 at ${origin} (${deploymentId}) for ${sha}.`);
    } else if (action === 'vercel-staged') {
      const verified = await verifyStagedProduction(target, sha);
      console.log(`Verified ${verified.paths.length} release files and a missing-asset 404 at ${verified.origin} (${verified.deploymentId}) for ${sha}.`);
      console.log(`Existing live rollback target ${verified.rollbackId} at ${verified.rollbackSha}. Separate owner approval required. No deployment changed.`);
    } else throw Error('Usage: movo-release-evidence.cjs build [directory] | verify origin sha | vercel-preview deployment_id_or_url sha | vercel-staged production_id sha');
  }
  main().catch(error => { console.error(`Release verification failed: ${error.message}`); process.exitCode = 1; });
}
