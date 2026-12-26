'use strict';

// Read-only App Store Connect checks. Never set encryption answers, link a build,
// change tester groups or create a review submission here.
const fs = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');
const { credentials, history, requested, rows } = require('./connect.cjs');
const { appId, version, production } = require('./targets.cjs');

const editable = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'INVALID_BINARY', 'METADATA_REJECTED'];
const display = value => typeof value === 'string' && /^[A-Z_]{1,48}$/.test(value) ? value : 'UNCONFIRMED';

async function inspect(api, number, list = rows) {
  requested(number, 0);
  const builds = await list(api, '/v1/builds', {
    'filter[app]':appId, 'filter[preReleaseVersion.platform]':'IOS',
    'filter[preReleaseVersion.version]':version, 'filter[version]':number,
    'fields[builds]':'version,processingState,buildAudienceType,expired,usesNonExemptEncryption',
  });
  const build = builds[0];
  const data = build?.attributes;
  const prefix = 'iOS ' + version + ' build ' + number;
  if (!builds.length) return {pending:true, eligible:false, summary:prefix + ' has not appeared in Apple build history yet.'};
  if (builds.length !== 1 || data?.version !== number || typeof build.id !== 'string' || !build.id) {
    throw Error('Apple did not return one exact build. Check the delivery history.');
  }
  const status = prefix + ' · ' + display(data.processingState) + ' · ' + display(data.buildAudienceType);
  if (data.processingState !== 'VALID') {
    return {pending:data.processingState === 'PROCESSING', eligible:false, summary:status + '. Processing has not passed.'};
  }
  const versions = await list(api, '/v1/apps/' + appId + '/appStoreVersions', {
    'filter[platform]':'IOS', 'filter[versionString]':version,
    'fields[appStoreVersions]':'platform,versionString,appVersionState',
  });
  const record = versions[0]?.attributes;
  const exact = versions.length === 1 && record?.platform === 'IOS' && record.versionString === version;
  const details = await list(api, '/v1/buildBetaDetails', {
    'filter[build]':build.id, 'fields[buildBetaDetails]':'internalBuildState',
  });
  const state = details.length === 1 ? details[0].attributes?.internalBuildState : undefined;
  const lines = [status, 'iOS ' + version + ' · ' + (exact ? display(record.appVersionState) : 'UNCONFIRMED'),
    'TestFlight processing · ' + display(state)];
  const holds = [];
  if (data.buildAudienceType !== 'APP_STORE_ELIGIBLE') {
    holds.push(data.buildAudienceType === 'INTERNAL_ONLY' ? 'This internal build cannot be promoted. A new production export is required.'
      : 'Apple has not confirmed an App Store audience.');
  }
  if (data.expired !== false) holds.push('Check the build expiration status.');
  if (!exact || !editable.includes(record.appVersionState)) holds.push('Check the editable iOS 1.0 record.');
  if (typeof data.usesNonExemptEncryption !== 'boolean' || !['READY_FOR_BETA_TESTING', 'IN_BETA_TESTING'].includes(state)) {
    holds.push('Check processing and export compliance in App Store Connect. No encryption answers were changed.');
  }
  const eligible = !holds.length;
  const pending = (details.length === 0 || state === 'PROCESSING') && holds.length === 1;
  return {eligible, pending, summary:lines.join(' · ') + '. ' + (eligible ?
    'Apple reports an App Store eligible build for the editable iOS 1.0 version. No build was attached or submitted.' :
    holds.join(' '))};
}

async function verifyUpload(api, env, {list=rows, attempts=61, wait=delay} = {}) {
  if (env.MOVO_DISTRIBUTION !== production || env.APP_ID !== appId || env.VERSION !== version) {
    throw Error('Check the MOVO app, version and production distribution.');
  }
  for (let attempt=1; attempt<=attempts; attempt++) {
    const result = await inspect(api, env.BUILD_NUMBER, list);
    if (result.eligible) return result;
    if (!result.pending || attempt === attempts) throw Error(result.summary);
    await wait(30000);
  }
  throw Error('No Apple processing check completed.');
}

async function latest(api, list=rows) {
  // Include pending deliveries. Never report an older valid build in place of the latest upload.
  const { id, latest:number } = await history(api, version, list);
  if (id !== appId || !number) throw Error('Check the existing MOVO record and iOS 1.0 build history.');
  return inspect(api, number, list);
}

function report(message) {
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + '\n');
}

async function main() {
  const api = credentials(process.env);
  const command = process.argv[2];
  if (!['latest','uploaded'].includes(command)) throw Error('Unknown Apple verification operation.');
  const result = command === 'latest' ? await latest(api) : await verifyUpload(api,process.env);
  report((result.eligible ? '' : 'Eligibility unconfirmed. ') + result.summary);
}
if (require.main === module) main().catch(error => {
  report('Eligibility check held. ' + (error instanceof SyntaxError || error instanceof TypeError || error.code ?
    'Check the Apple response and network before another upload.' : error.message));
  process.exitCode = 1;
});
module.exports = { inspect, verifyUpload, latest };
