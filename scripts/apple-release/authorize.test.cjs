'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {holdReason, main} = require('./authorize.cjs');

const env = {GITHUB_RUN_ID:'481', GITHUB_RUN_ATTEMPT:'1', OWNER_ID:'8291', GITHUB_REF:'refs/heads/main',
  GITHUB_REPOSITORY:'nasrinaiv0/movo', GITHUB_EVENT_NAME:'workflow_dispatch', MOVO_GITHUB_RELEASE_TOKEN:'DO_NOT_LOG'};
const gate = {id:7411, can_admins_bypass:false, deployment_branch_policy:{custom_branch_policies:true, protected_branches:false},
  protection_rules:[{type:'required_reviewers', reviewers:[{type:'User', reviewer:{id:8291}}]}]};
const branches = {total_count:1, branch_policies:[{name:'main',type:'branch'}]};
const approval = {state:'approved', user:{id:8291}, environments:[{id:7411,name:'apple-testflight'}]};

function fake(policy=gate, restrictions=branches, history=[approval]) {
  const responses = {'environments/apple-testflight':policy, 'environments/apple-testflight/deployment-branch-policies':restrictions,
    'actions/runs/481/approvals':history};
  return async (url,options) => {
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization, 'Bearer DO_NOT_LOG');
    const value = responses[url.replace('https://api.github.com/repos/nasrinaiv0/movo/', '')];
    if (value instanceof Error) throw value;
    if (value instanceof Response) return value;
    return Response.json(value);
  };
}

function output(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'movo-delivery-test-'));
  t.after(()=>fs.rmSync(dir, {recursive:true,force:true}));
  return {GITHUB_OUTPUT:path.join(dir,'result'),GITHUB_STEP_SUMMARY:path.join(dir,'summary')};
}

test('run 19 empty environment variable fails in the real CLI and names the variable without an approval output', t=>{
  const files = output(t);
  const run = spawnSync(process.execPath,[require.resolve('./authorize.cjs')], {env:{...env,...files,OWNER_ID:''},encoding:'utf8'});
  assert.equal(run.status,1);
  assert.match(run.stderr,/MOVO_TESTFLIGHT_OWNER_ID.*apple-testflight.*empty/);
  assert.doesNotMatch(run.stdout + run.stderr,/DO_NOT_LOG|8291|481/);
  assert.equal(fs.readFileSync(files.GITHUB_STEP_SUMMARY,'utf8'),run.stderr);
  assert.equal(fs.existsSync(files.GITHUB_OUTPUT),false);
});

test('bad dispatch and owner inputs never query GitHub',async()=>{
  let count = 0;
  const reject = () => { count++; throw Error('DO_NOT_LOG'); };
  for (const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_RUN_ID:'1\nfoo'},{GITHUB_EVENT_NAME:'pull_request'},
    {GITHUB_REF:'refs/heads/dev'},{GITHUB_REPOSITORY:'other/project'}]) {
    assert.match(await holdReason({...env,...patch},reject),/fresh authorized dispatch/);
  }
  for (const id of ['0',' 22','DO_NOT_LOG','8.4','4\n',undefined]) {
    const reason = await holdReason({...env,OWNER_ID:id},reject);
    assert.match(reason,/MOVO_TESTFLIGHT_OWNER_ID/);
    assert.doesNotMatch(reason,/DO_NOT_LOG/);
  }
  assert.equal(count,0);
});

test('distinguishes API, bypass, branch, reviewer and exact-run holds without logging untrusted data',async()=>{
  const missing = new Response('DO_NOT_LOG',{status:403});
  const cases = [
    [fake(missing),/verify the apple-testflight environment/],
    [fake({...gate,id:null}),/verify the apple-testflight environment/],
    [fake({...gate,can_admins_bypass:true}),/administrator bypass/],
    [fake({...gate,deployment_branch_policy:null}),/selected branches/],
    [fake({...gate,protection_rules:[]}),/individual reviewer/],
    [fake({...gate,protection_rules:[{type:'required_reviewers',reviewers:[{type:'Team',reviewer:{id:8291}}]}]}),/individual reviewer/],
    [fake(gate,new Error('DO_NOT_LOG')),/verify apple-testflight deployment/],
    [fake(gate,{...branches,total_count:2}),/exactly the main/],
    [fake(gate,{...branches,branch_policies:[{name:'main',type:'tag'}]}),/exactly the main/],
    [fake(gate,{...branches,branch_policies:[{name:'DO_NOT_LOG',type:'branch'}]}),/exactly the main/],
    [fake(gate,branches,new Response('DO_NOT_LOG')),/read deployment approvals/],
    [fake(gate,branches,[{...approval,environments:[{id:41,name:'apple-testflight'}]}]),/No matching owner/],
    [fake(gate,branches,[approval,{...approval,state:'rejected'}]),/rejected/],
  ];
  for (const [request,pattern] of cases) {
    const message = await holdReason(env,request);
    assert.match(message,pattern);
    assert.doesNotMatch(message,/DO_NOT_LOG|7411|8291|481/);
  }
});

test('exact protected approval emits only the expected run output',async t=>{
  const files = output(t);
  assert.equal(await main({...env,...files},fake()),0);
  assert.equal(fs.readFileSync(files.GITHUB_OUTPUT,'utf8'),'authorized=481\n');
  assert.equal(fs.existsSync(files.GITHUB_STEP_SUMMARY),false);
});
