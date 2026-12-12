import React, { useState } from 'react';

const WORKFLOW = 'https://github.com/nasrinaiv0/movo/actions/workflows/verify-vercel-preview.yml';
const SETTINGS = 'https://github.com/nasrinaiv0/movo/settings/environments';
const DEPLOYMENTS = 'https://vercel.com/nasrinai-inc/movo/deployments';
const PRODUCTION = 'https://movo.nasrinai.com';
const STATUS = {
  artwork: { available: 'Both sizes available', missing: 'Missing on live site', unavailable: 'Status unavailable' },
  preview: { reported_ready: 'Build ready', building: 'Building', missing: 'No build for main', unavailable: 'Status unavailable' },
  verification: { passed: 'Workflow passed', failed: 'Workflow failed', running: 'Workflow pending or running', missing: 'Awaiting verification', unavailable: 'Status unavailable' },
};

function ReleaseLink({ href, children }) {
  return <a className="occ-secondary occ-release-link" href={href} target="_blank" rel="noreferrer">{children}</a>;
}

export default function OwnerWebRelease({ readRelease }) {
  const [release, setRelease] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const check = async () => {
    setBusy(true);
    setNotice('');
    setRelease(null);
    try { setRelease(await readRelease()); }
    catch { setNotice('Release status is unavailable. Try again.'); }
    finally { setBusy(false); }
  };
  const copy = async (label, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${label} copied.`);
    } catch { setNotice(`Select and copy the ${label.toLowerCase()} below.`); }
  };
  const preview = release?.preview;
  const verification = release?.verification;
  return <section className="occ-card occ-studio-card" id="owner-web-release" aria-labelledby="owner-web-release-title">
    <div className="occ-heading">
      <div><h3 id="owner-web-release-title">Web release</h3><p>Check which build visitors see and open the protected release tools.</p></div>
      <button type="button" className="occ-primary" onClick={check} disabled={busy}>{busy ? 'Checking…' : 'Check release'}</button>
    </div>
    {release && <>
      <dl className="occ-launch-status" aria-live="polite">
        <div><dt>Live site</dt><dd>{release.liveSha && release.sha ? (release.liveSha === release.sha ? 'Matches main' : 'Differs from main') : 'Live commit unavailable'}</dd></div>
        <div><dt>Christmas artwork</dt><dd>{STATUS.artwork[release.liveArtwork] || 'Status unavailable'}</dd></div>
        <div><dt>Preview</dt><dd>{STATUS.preview[preview?.status] || 'Status unavailable'}</dd></div>
        <div><dt>GitHub verification</dt><dd>{STATUS.verification[verification?.status] || 'Status unavailable'}</dd></div>
      </dl>
      {!!preview?.url && <div className="occ-release-inputs">
        <label>Preview URL<input readOnly value={preview.url} /></label>
        <button type="button" className="occ-secondary" aria-label="Copy preview URL" onClick={() => copy('Preview URL', preview.url)}>Copy</button>
      </div>}
      {!!release.sha && <div className="occ-release-inputs">
        <label>Main commit<input readOnly value={release.sha} /></label>
        <button type="button" className="occ-secondary" aria-label="Copy main commit" onClick={() => copy('Main commit', release.sha)}>Copy</button>
      </div>}
    </>}
    <div className="occ-launch-actions">
      {preview?.url && <ReleaseLink href={preview.url}>Open preview</ReleaseLink>}
      <ReleaseLink href={PRODUCTION}>Open live site</ReleaseLink>
      <ReleaseLink href={verification?.runId ? `https://github.com/nasrinaiv0/movo/actions/runs/${verification.runId}` : WORKFLOW}>
        {verification?.runId ? 'Open verification run' : 'Open verification workflow'}
      </ReleaseLink>
      <ReleaseLink href={DEPLOYMENTS}>Vercel deployments</ReleaseLink>
      <ReleaseLink href={SETTINGS}>GitHub release settings</ReleaseLink>
    </div>
    <p className="occ-chart-note">GitHub records independent review. Vercel handles promotion of the verified production build after owner approval.</p>
    {notice && <span role="status" aria-live="polite">{notice}</span>}
  </section>;
}
