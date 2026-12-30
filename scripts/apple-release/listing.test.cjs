'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { updateListing, standardEula } = require('./listing.cjs');
const { appId, phone } = require('./targets.cjs');

function fixture() {
  const app = {type:'apps', id:appId, attributes:{bundleId:phone}, relationships:{endUserLicenseAgreement:{data:null}}};
  const version = {type:'appStoreVersions', id:'v1', attributes:{platform:'IOS', versionString:'1.0', appVersionState:'REJECTED'}};
  const descriptions = ['en-US', 'fr-FR', 'ja'].map((locale, i) => ({
    type:'appStoreVersionLocalizations', id:'id-' + i, attributes:{locale, description:'Original ' + locale + ' 🌏', keywords:'untouched'},
  }));
  const writes = [];
  async function list(api, path, params) {
    if (path === '/v1/apps') {
      assert.deepEqual(params, {'filter[bundleId]':phone, 'fields[apps]':'bundleId'});
      return [app];
    }
    if (path === '/v1/apps/' + appId + '/appStoreVersions') {
      assert.equal(params['filter[versionString]'], '1.0');
      assert.equal(params['filter[platform]'], 'IOS');
      return [version];
    }
    assert.equal(path, '/v1/appStoreVersions/v1/appStoreVersionLocalizations');
    assert.deepEqual(params, {});
    return structuredClone(descriptions);
  }
  async function request(url, options) {
    const data = descriptions.find(d => url === 'https://api.appstoreconnect.apple.com/v1/appStoreVersionLocalizations/' + d.id);
    assert.ok(data);
    assert.equal(options.redirect, 'error');
    if (options.method === 'PATCH') {
      const body = JSON.parse(options.body);
      assert.deepEqual(body, {data:{type:data.type, id:data.id, attributes:{description:body.data.attributes.description}}});
      writes.push(data.id);
      data.attributes.description = body.data.attributes.description;
    } else assert.equal(options.method, 'GET');
    return {ok:true, json:async () => ({data:structuredClone(data)})};
  }
  return {app,version,descriptions,writes,client:{list, request, token:()=>'test'}};
}

test('audit is read-only and a repair appends to each missing localization without duplicates', async () => {
  const f = fixture();
  f.descriptions[2].attributes.description += '\n' + standardEula;
  const before = structuredClone(f.descriptions);
  const status = await updateListing({}, 'check', f.client);
  assert.deepEqual(status.missing, ['en-US','fr-FR']);
  assert.deepEqual(f.writes, []);
  const result = await updateListing({}, 'repair', f.client);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.locales, ['en-US','fr-FR','ja']);
  assert.deepEqual(f.writes, ['id-0','id-1']);
  assert.deepEqual(f.descriptions[2], before[2]);
  for (const [i,row] of f.descriptions.entries()) {
    assert.ok(row.attributes.description.startsWith(before[i].attributes.description));
    assert.equal(row.attributes.description.split(standardEula).length, 2);
  }
  await updateListing({}, 'repair', f.client);
  assert.equal(f.writes.length, 2);
});

test('rejects an unexpected license, version, live record or unsafe localization before changing any description', async () => {
  for (const alter of [
    f => { f.app.id = '999'; }, f => { f.app.attributes.bundleId = 'other'; },
    f => { f.app.relationships.endUserLicenseAgreement.data = {id:'custom'}; },
    f => { f.app.relationships = {}; },
    f => { f.version.attributes.appVersionState = 'READY_FOR_DISTRIBUTION'; },
    f => { f.version.attributes.versionString = '1.1'; },
    f => { f.version.attributes.platform = 'MAC_OS'; },
    f => { f.descriptions.length = 0; },
    f => { f.descriptions[2].attributes.description = 'x'.repeat(3980); },
    f => { f.descriptions[2].attributes.description = null; },
    f => { f.descriptions[2].attributes.locale = 'en-US'; },
    f => { f.descriptions[2].id = '../subscriptions'; },
  ]) {
    const f = fixture(); alter(f);
    await assert.rejects(updateListing({}, 'repair', f.client));
    assert.deepEqual(f.writes, []);
  }
});

test('does not overwrite a simultaneous edit, silently accept a failed write or trust an unverified result', async () => {
  const f = fixture();
  await assert.rejects(updateListing({}, 'repair', {...f.client,request:async (...args) => {
    f.descriptions[0].attributes.description = 'New copy';
    return f.client.request(...args);
  }}));
  assert.deepEqual(f.writes, []);
  const g = fixture();
  await assert.rejects(updateListing({}, 'repair', {...g.client,request:async (url,options) =>
    options.method === 'PATCH' ? {ok:false,status:403} : g.client.request(url,options)}), /403/);
  const h = fixture();
  await assert.rejects(updateListing({}, 'repair', {...h.client,request:async (url,options) =>
    h.client.request(url,{...options,method:'GET'})}));
  await assert.rejects(updateListing({}, 'submit', h.client));
});

test('if Apple omits inline linkage, verify the direct relationship and require explicit null', async () => {
  for (const data of [null, undefined, {type:'endUserLicenseAgreements',id:'license'}]) {
    const f = fixture();
    f.app.relationships = {};
    const client = {...f.client, request: async (url, options) => {
      assert.equal(url, 'https://api.appstoreconnect.apple.com/v1/apps/' + appId + '/relationships/endUserLicenseAgreement');
      assert.equal(options.method, 'GET');
      assert.equal(options.redirect, 'error');
      return {ok:true, json:async () => ({data})};
    }};
    if (data === null) assert.equal((await updateListing({}, 'check', client)).missing.length, 3);
    else await assert.rejects(updateListing({}, 'check', client), /Custom EULA/);
    assert.deepEqual(f.writes, []);
  }
});

test('a missing relationship endpoint needs explicit linkage from the exact MOVO app', async () => {
  for (const status of [400, 404]) {
    for (const change of [null, 'app', 'bundle', 'license', 'omitted', 'error']) {
      const f = fixture();
      delete f.app.relationships;
      const calls = [];
      const client = {...f.client, request: async (url, options) => {
        assert.equal(options.method, 'GET');
        assert.equal(options.redirect, 'error');
        calls.push(url);
        if (calls.length === 1) return {ok:false,status};
        const app = structuredClone(f.app);
        if (change === 'app') app.id = '999';
        if (change === 'bundle') app.attributes.bundleId = 'other';
        if (change !== 'omitted') app.relationships = {
          endUserLicenseAgreement:{data:change === 'license' ? {id:'custom'} : null},
        };
        return {ok:true, json:async () => change === 'error' ? {data:app,errors:[{}]} : {data:app}};
      }};
      if (!change) assert.equal((await updateListing({}, 'check', client)).missing.length, 3);
      else await assert.rejects(updateListing({}, 'repair', client), /license|EULA/i);
      assert.deepEqual(calls, [
        'https://api.appstoreconnect.apple.com/v1/apps/' + appId + '/relationships/endUserLicenseAgreement',
        'https://api.appstoreconnect.apple.com/v1/apps/' + appId + '?include=endUserLicenseAgreement',
      ]);
      assert.deepEqual(f.writes, []);
    }
  }
});

test('permission and server errors stop the license check before any alternate request', async () => {
  for (const status of [401, 403, 429, 500]) {
    const f = fixture();
    delete f.app.relationships;
    let calls = 0;
    await assert.rejects(updateListing({}, 'repair', {...f.client, request:async () => {
      ++calls;
      return {ok:false,status};
    }}), new RegExp('HTTP ' + status));
    assert.equal(calls, 1);
    assert.deepEqual(f.writes, []);
  }
});

test('a failed inventory identifies the read without exposing the Apple response', async () => {
  for (const [endpoint,stage] of [['/apps','app identity'], ['/appStoreVersions','iOS version'],
    ['/appStoreVersionLocalizations','localized descriptions']]) {
    const f = fixture();
    const list = async (api, path, params) => {
      if (path.endsWith(endpoint)) throw Error('App Store Connect HTTP 400. private response text');
      return f.client.list(api,path,params);
    };
    await assert.rejects(updateListing({}, 'repair', {...f.client,list}), error =>
      error.message.includes(stage) && error.message.includes('HTTP 400') && !error.message.includes('private'));
    assert.deepEqual(f.writes, []);
  }
});
