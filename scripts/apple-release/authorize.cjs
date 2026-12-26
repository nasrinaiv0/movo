'use strict';
const fs = require('node:fs');
const { combined, phoneOnly, internal, production } = require('./targets.cjs');

// GitHub supplies GITHUB_ACTOR_ID. An environment variable alone cannot request an upload.
// The delivery step runs preflight --recheck for current main, CI and environment protections.
function authorize(env) {
  return [internal, production].includes(env.MOVO_DISTRIBUTION) && env.ENABLED === 'true' &&
    [combined, phoneOnly].includes(env.MOVO_BUILD_TARGET) && env.MOVO_REUSE_ONLY === 'false' &&
    /^[1-9][0-9]*$/.test(env.GITHUB_RUN_ID) && env.GITHUB_RUN_ATTEMPT === '1' &&
    env.GITHUB_REF === 'refs/heads/main' && env.GITHUB_REPOSITORY === 'nasrinaiv0/movo' &&
    env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
    /^[1-9][0-9]*$/.test(env.OWNER_ID) && env.GITHUB_ACTOR_ID === env.OWNER_ID;
}

function checkUpload(env) {
  if (![combined, phoneOnly].includes(env.MOVO_BUILD_TARGET) || env.MOVO_REUSE_ONLY !== 'false')
    throw Error('For delivery, choose an iPhone target and uncheck Reuse existing signing only.');
  if (env.ENABLED !== 'true')
    throw Error('Check MOVO_TESTFLIGHT_ENABLED in apple-app-store-release or choose Download IPA only.');
  if (!authorize(env))
    throw Error('Upload held. Check MOVO_TESTFLIGHT_OWNER_ID and start a new workflow on main as that owner with an explicit distribution selected.');
}

if (require.main === module) {
  checkUpload(process.env);
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'authorized=' + process.env.GITHUB_RUN_ID + '\n');
}
module.exports = { authorize, checkUpload };
