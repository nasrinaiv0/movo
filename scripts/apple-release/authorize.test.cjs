'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

test('the delivery CLI withholds the run ID on a bad owner, actor, target or dispatch', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'movo-delivery-test-'));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const output = path.join(dir,'result');
  const env = {GITHUB_RUN_ID:'481', GITHUB_RUN_ATTEMPT:'1', OWNER_ID:'8291', GITHUB_ACTOR_ID:'8291',
    GITHUB_REF:'refs/heads/main', GITHUB_REPOSITORY:'nasrinaiv0/movo', GITHUB_EVENT_NAME:'workflow_dispatch',
    MOVO_BUILD_TARGET:'iPhone + iPad + Duo', MOVO_REUSE_ONLY:'false', MOVO_DISTRIBUTION:'TestFlight Internal Build', ENABLED:'true',
    MOVO_GITHUB_RELEASE_TOKEN:'DO_NOT_LOG', GITHUB_OUTPUT:output};
  const invoke = patch => spawnSync(process.execPath,[require.resolve('./authorize.cjs')],
    {env:{...env,...patch}, encoding:'utf8'});
  for (const patch of [{OWNER_ID:''},{OWNER_ID:'DO_NOT_LOG'},{GITHUB_ACTOR_ID:'6292'},
    {GITHUB_RUN_ATTEMPT:'2'},{GITHUB_RUN_ID:'481\nextra'},{GITHUB_EVENT_NAME:'pull_request'},
    {GITHUB_REF:'refs/heads/dev'},{GITHUB_REPOSITORY:'other/project'},{MOVO_REUSE_ONLY:'true'},
    {MOVO_DISTRIBUTION:'Download IPA only'},{MOVO_DISTRIBUTION:'unknown'},{MOVO_BUILD_TARGET:'Apple Watch (test only)'},{MOVO_BUILD_TARGET:'iPhone only'},{ENABLED:'false'}]) {
    const result = invoke(patch);
    assert.equal(result.status,1);
    assert.match(result.stderr,/MOVO_TESTFLIGHT_OWNER_ID|MOVO_TESTFLIGHT_ENABLED|uncheck Reuse/);
    assert.doesNotMatch(result.stdout + result.stderr,/DO_NOT_LOG|8291|6292/);
    assert(!fs.existsSync(output));
  }
  const valid = invoke({});
  assert.equal(valid.status,0,valid.stderr);
  assert.equal(fs.readFileSync(output,'utf8'),'authorized=481\n');
});
