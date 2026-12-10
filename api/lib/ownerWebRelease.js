'use strict';

const REPO = 'https://api.github.com/repos/nasrinaiv0/movo';
const PRODUCTION = 'https://movo.nasrinai.com';
const isCommit = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const isVercel = record => record?.creator?.login === 'vercel[bot]';

async function readJson(url, fetcher) {
  try {
    const response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } });
    if (response.ok && response.headers.get('content-type')?.split(';')[0] === 'application/json') return await response.json();
    await response.body?.cancel();
  } catch { /* A failed lookup does not establish release status. */ }
  return null;
}

function previewUrl(raw) {
  return typeof raw === 'string' && /^https:\/\/movo-[a-z0-9]+-nasrinai-inc\.vercel\.app\/?$/.test(raw)
    ? raw.replace(/\/$/, '') : null;
}

async function readPreview(sha, fetcher) {
  const deployments = await readJson(`${REPO}/deployments?sha=${sha}&per_page=20`, fetcher);
  if (!Array.isArray(deployments)) return { status: 'unavailable' };
  const deployment = deployments.find(item => item?.sha === sha && item.environment === 'Preview – movo'
    && isVercel(item) && Number.isSafeInteger(item.id) && item.id > 0);
  if (!deployment) return { status: 'missing' };
  const statuses = await readJson(`${REPO}/deployments/${deployment.id}/statuses?per_page=5`, fetcher);
  const latest = Array.isArray(statuses) ? statuses.find(isVercel) : null;
  if (!latest) return { status: 'unavailable' };
  const url = latest.state === 'success' ? previewUrl(latest.environment_url) : null;
  if (url) return { status: 'reported_ready', url };
  if (['pending', 'queued', 'in_progress'].includes(latest.state)) return { status: 'building' };
  return { status: 'unavailable' };
}

async function readVerification(sha, fetcher) {
  const result = await readJson(`${REPO}/actions/workflows/verify-vercel-preview.yml/runs?branch=main&event=workflow_dispatch&head_sha=${sha}&per_page=5`, fetcher);
  if (!Array.isArray(result?.workflow_runs)) return { status: 'unavailable' };
  const run = result.workflow_runs.find(item => item?.head_sha === sha && item.head_branch === 'main'
    && item.event === 'workflow_dispatch' && Number.isSafeInteger(item.id) && item.id > 0);
  if (!run) return { status: 'missing' };
  return { status: run.status === 'completed' ? (run.conclusion === 'success' ? 'passed' : 'failed') : 'running', runId: run.id };
}

async function readLiveArtwork(fetcher) {
  const files = ['movo-christmas-full.webp', 'movo-christmas-full-tall.webp'];
  const results = await Promise.allSettled(files.map(async file => {
    const response = await fetcher(`${PRODUCTION}/${file}`, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(5000) });
    if (response.ok) return response.headers.get('content-type')?.split(';')[0] === 'image/webp' ? 'available' : 'missing';
    return response.status === 404 ? 'missing' : 'unavailable';
  }));
  if (results.some(result => result.value === 'missing')) return 'missing';
  return results.every(result => result.value === 'available') ? 'available' : 'unavailable';
}

async function readOwnerWebRelease(fetcher = globalThis.fetch) {
  const [branch, liveManifest, liveArtwork] = await Promise.all([
    readJson(`${REPO}/branches/main`, fetcher),
    readJson(`${PRODUCTION}/.well-known/movo-release.json`, fetcher),
    readLiveArtwork(fetcher),
  ]);
  const liveSha = liveManifest?.schema === 1 && isCommit(liveManifest.commit) ? liveManifest.commit : null;
  const sha = isCommit(branch?.commit?.sha) ? branch.commit.sha : null;
  if (!sha) return { liveSha, liveArtwork, sha: null, preview: { status: 'unavailable' }, verification: { status: 'unavailable' } };
  const [preview, verification] = await Promise.all([readPreview(sha, fetcher), readVerification(sha, fetcher)]);
  return { liveSha, liveArtwork, sha, preview, verification };
}

module.exports = { readOwnerWebRelease };
