'use strict';

// No npm dependencies or long-lived API tokens. All API operations are read-only
// except the explicit altool delivery of the already verified, checksummed IPA.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { combined, phone:bundle, watch, widget, widgetsSelected, ipaBundles,
  distribution, production, appId, version } = require('./targets.cjs');
const origin = 'https://api.appstoreconnect.apple.com';

function numeric(version) {
  if (typeof version !== 'string' || !/^\d{1,4}(?:\.\d{1,2}){0,2}$/.test(version)) {
    throw Error('Unexpected Apple build number. Review the MOVO build history.');
  }
  const [a, b = 0, c = 0] = version.split('.').map(Number);
  return a * 10000 + b * 100 + c;
}

function credentials(env) {
  const missing = ['APPLE_API_KEY_ID', 'APPLE_API_ISSUER_ID', 'APPLE_API_PRIVATE_KEY'].filter(k => !env[k]?.trim());
  if (missing.length) throw Error('Missing TestFlight secrets: ' + missing.join(', '));
  const { APPLE_API_KEY_ID: id, APPLE_API_ISSUER_ID: issuer, APPLE_API_PRIVATE_KEY: pem } = env;
  if (!/^[A-Z0-9]{10}$/.test(id) || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(issuer)) {
    throw Error('Check Apple team API Key ID and Issuer UUID.');
  }
  try {
    const key = crypto.createPrivateKey(pem);
    if (key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw Error();
    return { id, issuer, pem, key };
  } catch { throw Error('Invalid APPLE_API_PRIVATE_KEY. Supply the original multiline ES256 .p8.'); }
}

function jwt({ id, issuer, key }) {
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const data = encode({ alg: 'ES256', kid: id, typ: 'JWT' }) + '.' +
    encode({ iss: issuer, aud: 'appstoreconnect-v1', iat, exp: iat + 600 });
  return data + '.' + crypto.sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}

async function rows(api, endpoint, params) {
  const seen = new Set();
  const results = [];
  let total;
  let next = origin + endpoint + '?' + new URLSearchParams(params);
  while (next) {
    const url = new URL(next);
    if (url.origin !== origin || url.pathname !== endpoint || url.username || url.password || seen.has(url.href)) {
      throw Error('Unsafe or repeated Apple pagination link. Stopping before upload.');
    }
    seen.add(url.href);
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + jwt(api) }, redirect: 'error', signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw Error('App Store Connect HTTP ' + response.status +
      '. Check API key, issuer, MOVO access, agreements and service status.');
    const page = await response.json();
    if (!Array.isArray(page.data) || page.errors) throw Error('Incomplete Apple response. Check API access.');
    const count = page.meta?.paging?.total;
    if (count !== undefined) {
      if (!Number.isSafeInteger(count) || (total !== undefined && count !== total)) throw Error('Inconsistent Apple inventory.');
      total = count;
    }
    results.push(...page.data);
    next = page.links?.next;
  }
  if (total !== undefined && results.length !== total) throw Error('Incomplete Apple inventory.');
  return results;
}

async function history(api, version, list = rows) {
  const apps = await list(api, '/v1/apps', { 'filter[bundleId]': bundle, 'fields[apps]': 'bundleId' });
  const id = apps[0]?.id;
  if (apps.length !== 1 || apps[0].attributes?.bundleId !== bundle || !/^\d+$/.test(id)) {
    throw Error('Verify access to the single existing MOVO App Store Connect record.');
  }
  const builds = await list(api, '/v1/builds', {
    'filter[app]': id, 'filter[preReleaseVersion.platform]': 'IOS',
    'filter[preReleaseVersion.version]': version, 'fields[builds]': 'version', limit: 200,
  });
  const uploads = await list(api, '/v1/apps/' + id + '/buildUploads', {
    'filter[platform]': 'IOS', 'filter[cfBundleShortVersionString]': version,
    'fields[buildUploads]': 'cfBundleVersion', limit: 200,
  });
  const numbers = [...builds.map(b => b.attributes?.version), ...uploads.map(u => u.attributes?.cfBundleVersion)];
  const highest = numbers.reduce((n, v) => Math.max(n, numeric(v)), 0);
  // Keep the exact spelling for the read-only version filter, including single-component builds.
  return { id, highest, latest: numbers.find(v => numeric(v) === highest) };
}

function suggestion(output) {
  return [
    [/app icon|appicon|icon file/i, 'Check the app icon catalogs.'],
    [/privacy manifest|xcprivacy/i, 'Check privacy manifests for the app and bundled SDKs.'],
    [/swift support|swiftsupport/i, 'Check the exported Swift runtime libraries.'],
    [/watchkit|watchos|MOVOWatch/i, 'Check the embedded Watch companion.'],
    [/provisioning|entitlement|code sign|signature/i, 'Check distribution signing and entitlements.'],
    [/bundle identifier|CFBundle|Info\.plist/i, 'Check bundle identifiers, versions and Info.plist.'],
    [/agreement|contract/i, 'Check App Store Connect agreements.'],
    [/authentication|unauthorized|forbidden|api key/i, 'Check App Store Connect API access.'],
    [/network|timed out|connection|service unavailable/i, 'Check connectivity and Apple service status.'],
  ].find(([pattern]) => pattern.test(output))?.[1];
}

// altool can return status 0 with product-errors. Never print the response,
// which can contain account identifiers, local paths and request details.
function checkValidation(result, output) {
  if (result.error || result.signal) {
    throw Error(result.error?.code === 'ETIMEDOUT' ? 'Apple validation failed: altool timed out.'
      : 'Apple validation failed: altool did not finish. Check the runner and Xcode installation.');
  }
  let report;
  try { report = JSON.parse(result.stdout); } catch { /* classify non-JSON failures below */ }
  const errors = report?.['product-errors'];
  const message = report?.['success-message'];
  const failed = result.status !== 0 || report?.success === false || report?.error != null ||
    [errors, report?.errors].some(list => list !== undefined && (!Array.isArray(list) || list.length > 0)) ||
    /\bERROR:|VALIDATION FAILED|VALIDATE FAILED|UPLOAD FAILED/i.test(output) ||
    /(?:^|\s)ERROR\b/i.test(result.stderr) ||
    (typeof message === 'string' && /\b(failed|unsuccessful|not validated)\b/i.test(message));
  if (failed) {
    const code = output.match(/\bITMS-\d{4,6}\b/)?.[0] || errors?.[0]?.code || report?.errors?.[0]?.code;
    const category = suggestion(output) || 'Check App Store Connect validation issues.';
    const detail = ['number', 'string'].includes(typeof code) &&
      /^(ITMS-\d{4,6}|-?\d{1,6})$/.test(code) ? ', code ' + code : '';
    throw Error('Apple validation failed (exit ' + result.status + detail + '). ' + category);
  }
  if (typeof message !== 'string' || !message.trim()) {
    throw Error('Apple validation unconfirmed: ' + (report ? 'missing success-message.' : 'invalid altool JSON.'));
  }
}

// altool in Xcode 27 logs this as an error when a new upload has no saved state to resume from, then uploads the build
// and exits 0. Only this line is set aside: any other error on it, or beside it, still fails the delivery.
function missingResumeFile(line) {
  return /\bCDUploaderStateInfoResumeFilePath\b/.test(line) && line.match(/\bERROR:/gi)?.length === 1 &&
    !/\bITMS-\d|(?:UPLOAD|VALIDATION) FAILED/i.test(line);
}

// Never print the output. Say which check stopped the delivery instead.
function checkUpload(result, output) {
  const errors = output.split(/\r?\n/).filter(line =>
    /\bERROR:|UPLOAD FAILED|VALIDATION FAILED/i.test(line) && !missingResumeFile(line)).join('\n');
  let reason;
  if (result.error || result.signal) {
    reason = result.error?.code === 'ETIMEDOUT' ? 'The tool timed out.' : 'The tool did not finish.';
  } else if (errors || result.status !== 0) {
    const code = (errors || output).match(/\bITMS-\d{4,6}\b/)?.[0] || errors.match(/\((-?\d{3,6})\)/)?.[1];
    reason = 'The tool ended with exit ' + result.status + (errors ? ' and reported an error' : '') + (code ? ', code ' + code : '') +
      '. ' + (suggestion(errors) || 'Check signing, API access and agreements.');
  } else if (!/UPLOAD SUCCEEDED|No errors uploading|successfully uploaded/i.test(output)) {
    reason = 'The tool ended with exit 0 but no success message.';
  }
  if (reason) {
    throw Error('Apple --upload-app failed or unconfirmed. ' + reason +
      ' Apple may already have this build: look for its number in App Store Connect before retrying.');
  }
}

function deliver(api, file, temp, execute = spawnSync, upload = false) {
  const keys = path.join(temp, 'private_keys');
  fs.mkdirSync(temp, { mode: 0o700 });
  fs.mkdirSync(keys, { mode: 0o700 });
  try {
    fs.writeFileSync(path.join(keys, 'AuthKey_' + api.id + '.p8'), api.pem, { mode: 0o600, flag: 'wx' });
    for (const mode of upload ? ['--validate-app', '--upload-app'] : ['--validate-app']) {
      const validate = mode === '--validate-app';
      const result = execute('xcrun', ['altool', mode, '--file', file, '--type', 'ios',
        ...(validate ? ['--output-format', 'json'] : []),
        '--apiKey', api.id, '--apiIssuer', api.issuer], {
        cwd: temp, encoding: 'utf8', timeout: 1200000,
        env: { PATH: process.env.PATH, HOME: process.env.HOME, DEVELOPER_DIR: process.env.DEVELOPER_DIR,
          API_PRIVATE_KEYS_DIR: keys, LANG: 'en_US.UTF-8' },
      });
      // altool output can contain account details. Only emit classified failures.
      const output = (result.stdout || '') + '\n' + (result.stderr || '');
      if (/redundant binary|already been uploaded|previously used|higher than the previously/i.test(output)) {
        throw Error('Duplicate Apple build. Check concurrent deliveries and start a new run.');
      }
      if (validate) {
        checkValidation(result, output);
        continue;
      }
      checkUpload(result, output);
    }
  } finally {
    fs.rmSync(keys, { recursive: true, force: true });
  }
}

function requested(raw, highest) {
  if (typeof raw !== 'string' || !/^[1-9][0-9]{0,3}(?:\.(?:0|[1-9][0-9]?)){0,2}$/.test(raw)) {
    throw Error('Invalid Apple build number. Start a fresh workflow to allocate it automatically.');
  }
  if (!Number.isSafeInteger(highest) || highest < 0 || highest > 99999999) {
    throw Error('Invalid Apple build history. Check the version and App Store Connect records.');
  }
  if (numeric(raw) <= highest) {
    const latest = [Math.floor(highest / 10000), Math.floor(highest / 100) % 100, highest % 100].join('.');
    throw Error('Stopped duplicate or superseded Apple build ' + raw + '. The highest build or upload is ' +
      latest + '. Check Apple delivery history and start a fresh workflow for an unused number.');
  }
  return raw;
}

function checkBuildTarget(manifest,target=combined,widgets=false) {
  const bundles = ipaBundles(target,widgets);
  if (manifest.buildTarget !== target || manifest.bundleId !== bundle ||
      manifest.watchBundleId !== (bundles.includes(watch) ? watch : undefined) ||
      manifest.widgetBundleId !== (widgets ? widget : undefined) ||
      JSON.stringify(manifest.signing?.verified) !== JSON.stringify(bundles)) {
    throw Error('Verified IPA does not match the selected build target.');
  }
}

function verifyArtifact(env, target, number) {
  const dir = path.join(env.RUNNER_TEMP, 'movo-ipa');
  const file = path.join(dir, 'MOVO.ipa');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  checkBuildTarget(manifest, target, widgetsSelected(env));
  const { mode, upload, internalOnly } = distribution(env);
  if (env.UPLOAD_REQUESTED !== String(upload) || manifest.distributionMode !== mode ||
      manifest.distribution !== 'app-store-connect' || manifest.uploadRequested !== upload ||
      manifest.testFlightInternalTestingOnly !== internalOnly) {
    throw Error('IPA export scope mismatch. Start a new run for the intended distribution.');
  }
  const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  if (manifest.sha256 !== digest || digest !== env.VERIFIED_SHA256 ||
      fs.readFileSync(path.join(dir,'MOVO.ipa.sha256'), 'utf8') !== digest+'  MOVO.ipa\n' ||
      manifest.build !== number || manifest.version !== env.VERSION || manifest.commit !== env.GITHUB_SHA ||
      manifest.run !== env.GITHUB_RUN_ID || manifest.attempt !== env.GITHUB_RUN_ATTEMPT ||
      !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA) || !/^[1-9]\d*$/.test(env.GITHUB_RUN_ID)) {
    throw Error('IPA integrity mismatch. Rebuild.');
  }
  return file;
}

async function main(env, command, execute = spawnSync) {
  const {MOVO_BUILD_TARGET:target=combined} = env;
  ipaBundles(target,widgetsSelected(env));
  const upload = command === 'upload';
  if (!['plan','prepare','validate','upload'].includes(command) ||
      (upload && (!env.MOVO_BUILD_TARGET || env.UPLOAD_REQUESTED !== 'true' ||
                  env.GITHUB_RUN_ATTEMPT !== '1' || env.GITHUB_REF !== 'refs/heads/main' ||
                  env.GITHUB_REPOSITORY !== 'nasrinaiv0/movo' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
                  env.APPROVED_RUN !== env.GITHUB_RUN_ID || !env.APPROVED_RUN))) {
    throw Error('Apple delivery is disabled.');
  }
  if (command !== 'plan') requested(env.BUILD_NUMBER, 0);
  const api = credentials(env);
  const { id, highest } = await history(api, env.VERSION);
  if (env.MOVO_DISTRIBUTION === production && (id !== appId || env.VERSION !== version)) {
    throw Error('Production requires the existing MOVO App Store record and version 1.0.');
  }
  if (command === 'plan') {
    fs.appendFileSync(env.GITHUB_OUTPUT, 'highest=' + highest + '\napp=' + id + '\n');
    return;
  }
  // Never renumber a signed binary during validation or delivery.
  const number = requested(env.BUILD_NUMBER, highest);
  if (id !== env.APP_ID) throw Error('App Store record changed.');
  const file = verifyArtifact(env, target, number);
  // A validation can become visible in buildUploads. Keep all history and
  // byte checks, then validate once after the last read for this candidate.
  // Never exempt a matching upload, even when its number equals our own.
  if (command === 'prepare' && env.UPLOAD_REQUESTED === 'true') {
    console.log('IPA verified. Apple validation will run in the protected delivery job before upload.');
    return;
  }
  deliver(api, file, path.join(env.RUNNER_TEMP, 'movo-delivery'), execute, upload);
  if (!upload) return;
  fs.appendFileSync(env.GITHUB_OUTPUT, 'accepted=true\n');
  console.log('Apple accepted the upload. Processing, audience and export compliance are separate checks.');
}

if (require.main === module) main(process.env, process.argv[2]).catch(error => {
  const reason = error instanceof SyntaxError || error.code || error instanceof TypeError
    ? 'App Store Connect operation failed. Check network, API key, response and runner files.' : error.message;
  console.error(reason);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '**Delivery blocked** — ' + reason + '\n');
  process.exitCode = 1;
});
module.exports = { jwt, requested, numeric, credentials, history, rows, main, deliver, checkBuildTarget };
