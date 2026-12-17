'use strict';

// No npm dependencies or long-lived API tokens. All API operations are read-only
// except the explicit altool delivery of the already verified, checksummed IPA.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const bundle = 'com.nasrinai.movo';
const origin = 'https://api.appstoreconnect.apple.com';

function numeric(version) {
  if (typeof version !== 'string' || !/^\d{1,4}(?:\.\d{1,2}){0,2}$/.test(version)) {
    throw Error('Unexpected Apple build number. Review the MOVO build history.');
  }
  const [a, b = 0, c = 0] = version.split('.').map(Number);
  return a * 10000 + b * 100 + c;
}

function allocate(run, attempt, highest = 0) {
  // Preserve the unique (workflow run number, attempt) suffix even if another
  // delivery channel is ahead. Each leading digit reserves 100,000 runs.
  if (![run, attempt, highest].every(Number.isSafeInteger) || run < 1 || run >= 100000 ||
      attempt < 1 || attempt > 99 || highest < 0) throw Error('Build sequence exhausted or invalid. Review the release counter.');
  let value = 10000000 + run * 100 + attempt;
  while (value <= highest && value < 100000000) value += 10000000;
  if (value >= 100000000) throw Error('No higher Apple build slot. Review the marketing version and build history.');
  return [Math.floor(value / 10000), Math.floor(value / 100) % 100, value % 100].join('.');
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
    results.push(...page.data);
    next = page.links?.next;
  }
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
  return { id, highest: numbers.reduce((n, v) => Math.max(n, numeric(v)), 0) };
}

function deliver(api, file, temp, execute = spawnSync) {
  const keys = path.join(temp, 'private_keys');
  fs.mkdirSync(temp, { mode: 0o700 });
  fs.mkdirSync(keys, { mode: 0o700 });
  try {
    fs.writeFileSync(path.join(keys, 'AuthKey_' + api.id + '.p8'), api.pem, { mode: 0o600, flag: 'wx' });
    for (const mode of ['--validate-app', '--upload-app']) {
      const result = execute('xcrun', ['altool', mode, '--file', file, '--type', 'ios',
        '--apiKey', api.id, '--apiIssuer', api.issuer], {
        cwd: temp, encoding: 'utf8', timeout: 1200000,
        env: { PATH: process.env.PATH, HOME: process.env.HOME, DEVELOPER_DIR: process.env.DEVELOPER_DIR,
          API_PRIVATE_KEYS_DIR: keys, LANG: 'en_US.UTF-8' },
      });
      // altool output can contain account details. Only emit classified failures.
      const output = result.stdout + '\n' + result.stderr;
      if (/redundant binary|already been uploaded|previously used|higher than the previously/i.test(output)) {
        throw Error('Duplicate Apple build. Check concurrent deliveries and start a new run.');
      }
      const confirmed = mode === '--validate-app'
        ? /VALIDATION SUCCEEDED|No errors validating|successfully validated/i
        : /UPLOAD SUCCEEDED|No errors uploading|successfully uploaded/i;
      if (result.status !== 0 || result.error || !confirmed.test(output) || /\bERROR:|UPLOAD FAILED|VALIDATION FAILED/i.test(output)) {
        const code = output.match(/\bITMS-\d{4,6}\b/)?.[0] || '';
        throw Error('Apple ' + mode + ' failed or unconfirmed. ' + code +
          ' Check App Store Connect deliveries, signing, API access and agreements before retrying.');
      }
    }
  } finally {
    fs.rmSync(keys, { recursive: true, force: true });
  }
}

async function main(env, command) {
  const upload = env.UPLOAD_REQUESTED === 'true';
  if (!['true', 'false'].includes(env.UPLOAD_REQUESTED) || !['plan', 'upload'].includes(command)
      || (!upload && command === 'upload')) throw Error('TestFlight delivery is disabled.');
  const api = upload && credentials(env);
  const { id, highest } = upload ? await history(api, env.VERSION) : { highest: 0 };
  const number = allocate(Number(env.GITHUB_RUN_NUMBER), Number(env.GITHUB_RUN_ATTEMPT), highest);
  if (command === 'plan') {
    fs.appendFileSync(env.GITHUB_OUTPUT, 'number=' + number + '\n' + (upload ? 'app=' + id + '\n' : ''));
    return;
  }
  if (id !== env.APP_ID || number !== env.BUILD_NUMBER || numeric(env.BUILD_NUMBER) <= highest) {
    throw Error('App record changed or duplicate/newer Apple build detected. Start a fresh run.');
  }
  const dir = path.join(env.RUNNER_TEMP, 'movo-ipa');
  const file = path.join(dir, 'MOVO.ipa');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  if (manifest.sha256 !== crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') ||
      manifest.build !== number || manifest.version !== env.VERSION || manifest.commit !== env.GITHUB_SHA ||
      manifest.bundleId !== bundle || manifest.sha256 !== env.VERIFIED_SHA256) throw Error('IPA integrity mismatch. Rebuild.');
  deliver(api, file, path.join(env.RUNNER_TEMP, 'movo-delivery'));
  fs.appendFileSync(env.GITHUB_OUTPUT, 'accepted=true\n');
  console.log('Apple accepted the delivery. Processing, testing and review are separate.');
}

if (require.main === module) main(process.env, process.argv[2]).catch(error => {
  const reason = error instanceof SyntaxError || error.code || error instanceof TypeError
    ? 'App Store Connect operation failed. Check network, API key, response and runner files.' : error.message;
  console.error(reason);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '**Delivery blocked** — ' + reason + '\n');
  process.exitCode = 1;
});
module.exports = { allocate, numeric, credentials, history, rows, main, deliver };
