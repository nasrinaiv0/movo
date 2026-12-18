'use strict';
const fs = require('node:fs');

// Only compare presence flags. The protected signing steps validate actual material.
function missingSettings(platform, env, { automatic = Boolean(env.BUILD_NUMBER) } = {}) {
  const absent = name => env['HAS_'+name] !== 'true';
  if (platform === 'google') {
    return ['PLAY_UPLOAD_KEYSTORE_BASE64','PLAY_UPLOAD_KEY_ALIAS','PLAY_UPLOAD_STORE_PASSWORD',
      'PLAY_UPLOAD_KEY_PASSWORD','PLAY_UPLOAD_CERT_SHA256','REACT_APP_SUPABASE_URL','REACT_APP_SUPABASE_ANON_KEY'].filter(absent);
  }
  if (platform !== 'apple') throw Error('Unknown store');
  // The automatic workflow has a required BUILD_NUMBER. The earlier workflow
  // selects delivery separately and needs both pre-installed profiles.
  const required = ['APPLE_TEAM_ID'];
  if (automatic || env.UPLOAD_REQUESTED === 'true') {
    required.push('APPLE_API_ISSUER_ID','APPLE_API_KEY_ID','APPLE_API_PRIVATE_KEY');
  }
  const pair = ['APPLE_DISTRIBUTION_CERTIFICATE_BASE64','APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD'];
  if (!automatic) required.push(...pair,'APPLE_APP_PROVISIONING_PROFILE_BASE64','APPLE_WATCH_PROVISIONING_PROFILE_BASE64');
  const missing = required.filter(absent);
  if (automatic && absent('MOVO_DISTRIBUTION_KEY') && pair.some(absent)) {
    missing.push('MOVO_DISTRIBUTION_KEY or the existing distribution certificate and password pair');
  }
  return missing;
}

if (require.main === module && process.argv[2] === 'google-review') {
  const { reviewInputs } = require('./check-store-compliance.cjs');
  const { gaps } = reviewInputs(process.cwd(), 'google', 'upload',
    process.env.HAS_MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY === 'true');
  if (gaps.length) {
    const message = 'Google Play review inputs required — ' + gaps.join(', ');
    console.error(message);
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      '### Google Play blocked before waiting for CI', '', message, '',
      'Use the [Phase 1 worksheet](https://github.com/nasrinaiv0/movo/actions/workflows/phase1-ci.yml) for this revision.',
      'Follow the [independent review instructions](https://github.com/nasrinaiv0/movo/blob/main/docs/store-compliance/IPHONE_REVIEW.md).',
      'Check the reviewer public key in **google-play-release**. Signing has not started.', ''
    ].join('\n'));
    process.exitCode = 1;
  }
} else if (require.main === module) {
  const missing = missingSettings(process.argv[2], process.env);
  if (missing.length) {
    const message = 'Missing Google Play settings — '+missing.join(', ');
    console.error(message);
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'\n'+message+'\n\nCheck [google-play-release](https://github.com/nasrinaiv0/movo/settings/environments). REACT_APP_SUPABASE_URL and PLAY_UPLOAD_CERT_SHA256 are variables. The other entries are secrets. Reuse the registered upload key. Verify its SHA-256 against Play Console and enter the 64 hex digits without colons.\n');
    process.exitCode = 1;
  }
}
module.exports = { missingSettings };
