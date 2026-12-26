'use strict';

// No installs, write token, private signing material or store API calls.
const fs = require('node:fs');
const { missingSettings } = require('./store-settings.cjs');
const { run, recordNote } = require('./check-store-compliance.cjs');
const { checkRepository } = require('./check-ios-release-readiness.cjs');
const { verifyLiveSupport } = require('./movo-release-evidence.cjs');
const repo = 'https://github.com/nasrinaiv0/movo';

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
    if (env.TESTFLIGHT_ENABLED === 'true') notes.push('The owner can choose TestFlight Internal Build or App Store Production Build on either signed target. Public uploads require current review records. Delivery is off by default.');
  } else {
    notes.push('The build selects a number and checks the signed AAB against the existing upload key.');
    notes.push('Before upload, confirm the registered certificate and unused version in Play Console.');
  }
  return { issues, notes };
}

async function main(action, env) {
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
module.exports = { inspect, main };
