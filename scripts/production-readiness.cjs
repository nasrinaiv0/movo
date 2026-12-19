'use strict';

// No installs, write token, private signing material or store API calls.
const fs = require('node:fs');
const { missingSettings } = require('./store-settings.cjs');
const { run, recordNote } = require('./check-store-compliance.cjs');
const { manualBaseline } = require('../api/lib/play-version');
const { checkRepository } = require('./check-ios-release-readiness.cjs');
const { verifyLiveSupport } = require('./movo-release-evidence.cjs');
const { normalizePin } = require('./play-upload-pin.cjs');
const repo = 'https://github.com/nasrinaiv0/movo';

function comparePin(configured, supplied) {
  const expected = normalizePin(configured);
  if (!expected) return 'bad-config';
  if (supplied === '' || supplied === undefined) return 'uncompared';
  const actual = normalizePin(supplied);
  if (!actual) return 'invalid';
  return actual === expected ? 'match' : 'mismatch';
}

function playSettings(env, now = Math.floor(Date.now() / 1000)) {
  const issues = [];
  if (env.PIN_RESULT === 'invalid') {
    issues.push('Only enter the public Upload key SHA-256 from Play Console. Colons are optional.');
  } else if (!['match','uncompared'].includes(env.PIN_RESULT)) {
    issues.push('Check PLAY_UPLOAD_CERT_SHA256 against the Play Console Upload key. Do not reset the key.');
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
  } else {
    issues.push('Verify Play history within 24 hours. Set MOVO_PLAY_VERSION_FLOOR and MOVO_PLAY_VERSION_VERIFIED_AT in the protected environment. A separate independent dispatch approval is only possible on a real release.');
  }
  return issues;
}

function inspect(store, env, root = process.cwd()) {
  if (!['apple', 'google'].includes(store)) throw Error('Unknown store');
  const issues = [];
  const notes = [recordNote(root,store)];
  // Only report fixed labels. Never copy inputs or exception text into Markdown.
  try { run(root,[store,'build']); } catch { issues.push('Check store metadata.'); }
  if (env.CI_RESULT !== 'success') {
    issues.unshift('Open the protected main and CI step. Resolve the branch, environment or exact commit check it identifies.');
  }
  const missing = missingSettings(store, env, { automatic: true });
  if (missing.length) issues.unshift('Missing settings — ' + missing.join(', '));
  if (store === 'apple') {
    try { checkRepository(root); } catch { issues.push('Check iOS and Watch identity, icons and privacy declarations.'); }
    notes.push('The build selects a number automatically and verifies the signing identity.');
    if (env.TESTFLIGHT_ENABLED === 'true') notes.push('TestFlight delivery is enabled. It requires its own approval.');
  } else {
    issues.push(...playSettings(env));
    if (env.PIN_RESULT === 'uncompared') notes.push('Fingerprint format checked. No Play Console comparison requested.');
    if (env.PIN_RESULT === 'match') notes.push('The configured fingerprint matches the supplied public Upload key fingerprint.');
    notes.push('The protected build must still verify Play history, the keystore certificate and the signed AAB.');
  }
  return { issues, notes };
}

async function main(action, env) {
  if (action === 'pin') {
    const event = JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
    const result = comparePin(env.UPLOAD_CERT_SHA256, event.inputs?.play_upload_sha256);
    fs.appendFileSync(env.GITHUB_OUTPUT, 'result='+result+'\n');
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
    '[Setup help](' + repo + '/blob/main/docs/store-compliance/OWNER_RELEASE.md) · [Settings](' +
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
