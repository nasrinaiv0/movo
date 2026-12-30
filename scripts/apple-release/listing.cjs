'use strict';

// This operation is separate from signing and delivery. It cannot attach a
// build, replace a license, submit to review or change another metadata field.
const { credentials, jwt, rows } = require('./connect.cjs');
const { appId, phone, version } = require('./targets.cjs');
const { standardEula } = require('../check-store-compliance.cjs');

const editable = new Set(['REJECTED', 'METADATA_REJECTED', 'PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED']);
const labels = {
  ar:'شروط الاستخدام', de:'Nutzungsbedingungen', es:'Términos de uso', fr:'Conditions d’utilisation',
  hi:'उपयोग की शर्तें', it:'Termini di utilizzo', ja:'利用規約', ko:'이용 약관', pt:'Termos de uso',
  zh:'使用条款', fil:'Mga tuntunin ng paggamit', nl:'Gebruiksvoorwaarden', tr:'Kullanım koşulları',
  ru:'Условия использования', id:'Ketentuan Penggunaan', vi:'Điều khoản sử dụng', th:'ข้อกำหนดการใช้งาน',
};
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9-]{1,100}$/.test(value);
const hasLink = text => text.split(/\s+/).includes(standardEula);
const resource = 'appStoreVersionLocalizations';
const origin = 'https://api.appstoreconnect.apple.com/v1/';
const isMovo = app => app?.type === 'apps' && app.id === appId && app.attributes?.bundleId === phone;

async function requireStandardLicense(app, api, request, token) {
  let agreement = app.relationships?.endUserLicenseAgreement?.data;
  if (agreement === undefined) {
    const get = suffix => request(origin + 'apps/' + appId + suffix, {
      method:'GET', redirect:'error', signal:AbortSignal.timeout(30000), headers:{Authorization:'Bearer ' + token(api)},
    });
    const link = await get('/relationships/endUserLicenseAgreement');
    if (link.ok) {
      const result = await link.json();
      if (!result.errors) agreement = result.data;
    } else if (link.status === 400 || link.status === 404) {
      // A missing resource is not evidence of the standard license. Ask for
      // explicit linkage on this one app, never infer it from an empty list.
      const detail = await get('?include=endUserLicenseAgreement');
      if (!detail.ok) throw Error('Cannot verify the license on the MOVO app. HTTP ' + detail.status);
      const result = await detail.json();
      if (!result.errors && isMovo(result.data)) agreement = result.data.relationships?.endUserLicenseAgreement?.data;
    } else {
      throw Error('Cannot verify the standard license. HTTP ' + link.status);
    }
  }
  if (agreement !== null) {
    throw Error('Custom EULA present or standard license unconfirmed. Check App Information. No descriptions changed.');
  }
}

async function updateListing(api, mode, {list=rows, request=fetch, token=jwt} = {}) {
  if (version !== '1.0') throw Error('Review the listing workflow for the new app version.');
  if (!['check', 'repair'].includes(mode)) throw Error('Invalid listing operation.');
  async function read(stage, path, params) {
    try {
      return await list(api, path, params);
    } catch (error) {
      const status = /^App Store Connect (HTTP \d{3})\./.exec(error.message)?.[1];
      throw Error('Cannot read ' + stage + (status ? ' (' + status + ')' : '') + '. Verify the Apple listing request.');
    }
  }
  // Match the identity lookup used for build history. Expand no relationships
  // on the apps collection and let Apple paginate the localization inventory.
  const apps = await read('app identity', '/v1/apps', {'filter[bundleId]':phone, 'fields[apps]':'bundleId'});
  if (apps.length !== 1 || !isMovo(apps[0])) throw Error('Expected the single MOVO App Store Connect record.');
  await requireStandardLicense(apps[0], api, request, token);

  const versions = await read('iOS version', '/v1/apps/' + appId + '/appStoreVersions', {
    'filter[platform]':'IOS', 'filter[versionString]':version,
    'fields[appStoreVersions]':'versionString,platform,appVersionState',
  });
  const row = versions[0];
  if (versions.length !== 1 || row.type !== 'appStoreVersions' || !validId(row.id) ||
      row.attributes?.platform !== 'IOS' || row.attributes.versionString !== version) {
    throw Error('Cannot identify the exact MOVO iOS version.');
  }
  const state = row.attributes.appVersionState;
  if (!/^[A-Z_]{1,64}$/.test(state || '')) throw Error('Unknown MOVO iOS version state.');
  if (mode === 'repair' && !editable.has(state)) {
    throw Error('Editing is restricted to draft or rejected versions. Current state ' + state);
  }
  const inventory = () => read('localized descriptions', '/v1/appStoreVersions/' + row.id + '/' + resource, {});
  const original = await inventory();
  if (!original.length) throw Error('No existing MOVO descriptions found.');
  const descriptions = new Map();
  const locales = new Set();
  const missing = [];
  for (const {type,id,attributes} of original) {
    const {locale,description} = attributes || {};
    if (type !== resource || !validId(id) || descriptions.has(id) || locales.has(locale) ||
        typeof locale !== 'string' || !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(locale) ||
        typeof description !== 'string' || !description.trim()) throw Error('Incomplete or duplicate Apple localization.');
    locales.add(locale);
    let next = description;
    if (!hasLink(description)) {
      missing.push(locale);
      const label = labels[locale.split('-')[0]] || 'Terms of Use';
      next += '\n\n' + label + ' (EULA)\n' + standardEula;
      if (mode === 'repair' && Array.from(next).length > 4000) throw Error('Description too long in ' + locale + '. No changes made.');
    }
    descriptions.set(id, {locale, description, next});
  }
  const result = {state, locales:[...locales], missing};
  if (mode === 'check' || !missing.length) return result;

  for (const [id, {locale,description,next}] of descriptions) {
    if (description === next) continue;
    const url = origin + resource + '/' + id;
    const options = {redirect:'error', headers:{Authorization:'Bearer ' + token(api), 'Content-Type':'application/json'}};
    const live = await request(url, {...options,method:'GET',signal:AbortSignal.timeout(30000)});
    if (!live.ok) throw Error('Cannot verify ' + locale + ' before saving. HTTP ' + live.status);
    const {data} = await live.json();
    if (data?.id !== id || data.type !== resource || data.attributes?.locale !== locale ||
        data.attributes.description !== description) throw Error('Concurrent description edit in ' + locale + '. Check again.');
    const saved = await request(url, {...options,method:'PATCH',signal:AbortSignal.timeout(30000),
      body:JSON.stringify({data:{type:resource,id,attributes:{description:next}}})});
    if (!saved.ok) throw Error('Apple declined the ' + locale + ' description. HTTP ' + saved.status + '. Recheck all localizations.');
  }

  const verified = new Set();
  for (const {id,type,attributes} of await inventory()) {
    const expected = descriptions.get(id);
    if (!expected || type !== resource || expected.locale !== attributes?.locale || verified.has(id) ||
        attributes.description !== expected.next) throw Error('Apple description readback mismatch. Recheck the listing.');
    verified.add(id);
  }
  if (verified.size !== descriptions.size) throw Error('Incomplete description readback.');
  return {...result,missing:[],updated:missing};
}

if (require.main === module) {
  const env = process.env;
  const authorized = env.GITHUB_REPOSITORY === 'nasrinaiv0/movo' && env.GITHUB_REF === 'refs/heads/main' &&
    env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_RUN_ATTEMPT === '1' &&
    /^[1-9][0-9]*$/.test(env.OWNER_ID || '') && env.GITHUB_ACTOR_ID === env.OWNER_ID;
  if (!authorized) throw Error('Owner dispatch on MOVO main required.');
  updateListing(credentials(env), env.LISTING_MODE).then(({state,locales,missing,updated=[]}) => {
    console.log('MOVO iOS ' + version + ' · ' + state + ' · standard EULA · ' + locales.length + ' locales: ' + locales.join(', '));
    console.log('Added: ' + (updated.join(', ') || 'none') + ' · Missing: ' + (missing.join(', ') || 'none'));
    if (missing.length) process.exitCode = 1;
  }).catch(error => {
    console.error(error instanceof SyntaxError ? 'Invalid Apple response.' : error.message);
    process.exitCode = 1;
  });
}
module.exports = { updateListing, standardEula };
