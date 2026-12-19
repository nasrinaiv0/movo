'use strict';

// No installs, write token, private signing material or store API calls.
const fs = require('node:fs');
const path = require('node:path');
const { missingSettings } = require('./store-settings.cjs');
const { run, playHistory, COMMON, PLATFORM } = require('./check-store-compliance.cjs');
const { manualBaseline } = require('../api/lib/play-version');
const { submissionGaps } = require('./check-app-store-rights.cjs');
const { checkRepository } = require('./check-ios-release-readiness.cjs');
const { verifyLiveSupport } = require('./movo-release-evidence.cjs');
const repo = 'https://github.com/nasrinaiv0/movo';

function normalizePin(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!/^(?:[0-9a-f]{64}|[0-9a-f]{2}(?::[0-9a-f]{2}){31})$/i.test(value)) return null;
  return value.replaceAll(':', '').toUpperCase();
}

function playSettings(env, signedHistory, now = Math.floor(Date.now() / 1000)) {
  const issues = [];
  if (env.PIN_RESULT !== 'valid') {
    issues.push('Run again with the public Upload key SHA-256 from Play Console. Colons are optional.');
  } else if (env.PIN_MATCH !== 'true') {
    issues.push('Check PLAY_UPLOAD_CERT_SHA256 against the Upload key. Save 64 hex digits without separators. Do not reset the key.');
  }
  const edit = env.HAS_EDIT_ID === 'true';
  const verifier = env.HAS_PLAY_VERIFIER === 'true';
  const configured = env.MOVO_PLAY_VERSION_FLOOR || env.MOVO_PLAY_VERSION_VERIFIED_AT ||
    env.MOVO_PLAY_VERIFY_MODE || edit || verifier;
  if (configured) {
    const mode = env.MOVO_PLAY_VERIFY_MODE || 'manual';
    if (mode === 'edit') {
      if (!edit || !verifier) issues.push('Edit verification needs MOVO_PLAY_EDIT_ID and MOVO_PLAY_VERIFIER_SERVICE_ACCOUNT_JSON.');
    } else if (mode !== 'manual' || edit || verifier) {
      issues.push('Check MOVO_PLAY_VERIFY_MODE and edit settings. Keep any required provider verification enabled.');
    }
    if (manualBaseline(env, now).error) {
      issues.push('Verify the highest Play upload or reservation across tracks and drafts. Refresh MOVO_PLAY_VERSION_FLOOR and MOVO_PLAY_VERSION_VERIFIED_AT in UTC seconds within 24 hours.');
    }
  } else if (!signedHistory) {
    issues.push('Verify Play history within 24 hours. Include it in the signed Google setup record or configure the protected version floor and timestamp. A separate independent dispatch approval is only possible on a real release.');
  }
  return issues;
}

// Only report fixed labels. Never copy exception text, file contents or inputs into Markdown.
function review(root, store, env) {
  const issues = [];
  let signedHistory = false;
  try {
    // Do not forward GITHUB_OUTPUT or any credentials to the verifier.
    run(root, [store, 'upload'], {
      MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY: env.MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY,
      MOVO_OWNER_REVIEW_PUBLIC_KEY: env.MOVO_OWNER_REVIEW_PUBLIC_KEY,
    });
    if (store === 'google') {
      const manifest = JSON.parse(fs.readFileSync(path.join(root, 'docs/store-compliance/evidence.json'), 'utf8'));
      signedHistory = Boolean(playHistory(manifest.reviews.googleStoreSetup));
    }
  } catch (error) {
    for (const key of ['MOVO_OWNER_REVIEW_PUBLIC_KEY', 'MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY']) {
      if (error.gaps?.includes('missing '+key)) issues.push('Register the authorized public key in '+key+'.');
    }
    const labels = ['candidate identity', 'conflicting review roles', 'ownerReview', ...COMMON, ...PLATFORM[store], 'missing evidence/manifest.sig'];
    const gaps = labels.filter(label => error.gaps?.includes(label));
    if (gaps.length) issues.push('Complete the Phase 1 review checklist — ' + gaps.join(', '));
    if (error.code === 'PLAY_HISTORY') {
      issues.push('Recheck signed Play history and have the reviewer sign the updated register.');
    } else if (!gaps.length && !issues.length) {
      issues.push('Verify the clean checkout, metadata, reviewed files, public Ed25519 key and signature over the exact register.');
    }
  }
  return { issues, signedHistory };
}

function inspect(store, env, root = process.cwd()) {
  if (!['apple', 'google'].includes(store)) throw Error('Unknown store');
  const { issues, signedHistory } = review(root, store, env);
  const notes = [];
  if (env.CI_RESULT !== 'success') {
    issues.unshift('Open the protected main and CI step. Resolve the branch, environment or exact commit check it identifies.');
  }
  const missing = missingSettings(store, env, { automatic: true });
  if (missing.length) issues.unshift('Missing settings — ' + missing.join(', '));
  if (store === 'apple') {
    try { checkRepository(root); } catch { issues.push('Check iOS and Watch identity, icons and privacy declarations.'); }
    const rights = JSON.parse(fs.readFileSync(path.join(root, 'docs/app-store/submission-evidence.json'), 'utf8'));
    const gaps = submissionGaps(root, rights).filter(name => name !== 'signedDeviceAndLiveBackend');
    if (gaps.length) issues.push('Complete Apple rights before signing the register — ' + gaps.join(', '));
    notes.push('Check the next unused App Store Connect build number and signing identity at release time.');
    if (env.TESTFLIGHT_ENABLED === 'true') notes.push('TestFlight delivery is enabled. It requires its own approval.');
  } else {
    issues.push(...playSettings(env, signedHistory));
    if (env.PIN_MATCH === 'true' && env.PIN_RESULT === 'valid') notes.push('The configured fingerprint matches the supplied public Upload key fingerprint.');
    notes.push('The protected build must still verify Play history, the keystore certificate and the signed AAB.');
  }
  return { issues, notes };
}

async function main(action, env) {
  if (action === 'pin') {
    const event = JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
    const pin = normalizePin(event.inputs?.play_upload_sha256);
    fs.appendFileSync(env.GITHUB_OUTPUT, pin ? 'result=valid\npin=' + pin + '\n' : 'result=invalid\n');
    return;
  }
  let result;
  if (action === 'support') {
    try {
      await verifyLiveSupport();
      result = { issues: [], notes: ['Live support page and contact link verified.'] };
    } catch {
      result = { issues: ['Check https://movo.nasrinai.com/support.html and the live deployment. Require HTTP 200, MOVO Support and a working contact link.'], notes: [] };
    }
  } else {
    result = inspect(action, env);
  }
  const { issues, notes } = result;
  const title = { support: 'Public support', apple: 'Apple', google: 'Google Play' }[action];
  const lines = [
    '### ' + title + (issues.length ? ' — action needed' : ' — preliminary checks passed'), '',
    ...issues.map(issue => '- ' + issue), '', ...notes, '',
    '[Owner checklist](' + repo + '/blob/main/docs/store-compliance/OWNER_RELEASE.md) · [Settings](' +
      repo + '/settings/environments) · [Phase 1](' + repo + '/actions/workflows/phase1-ci.yml)',
    '', 'No build, signing or upload. Production still needs separate authorization.', ''
  ];
  fs.appendFileSync(env.GITHUB_STEP_SUMMARY, lines.join('\n'));
  if (issues.length) process.exitCode = 1;
}

if (require.main === module) main(process.argv[2], process.env).catch(() => {
  console.error('Readiness could not complete. Check the workflow inputs and versioned release files.');
  process.exitCode = 1;
});
module.exports = { normalizePin, playSettings, inspect, main };
