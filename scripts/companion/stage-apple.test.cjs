'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const xcode = require('xcode');
const plist = require('plist');
const {stage,parameters,preview,groupKey} = require('./stage-apple.cjs');
const xml = file=>plist.parse(fs.readFileSync(file,'utf8'));
const folder='ios/App/';
const pbx='App.xcodeproj/project.pbxproj';

test('the opt-in build cannot accept arbitrary names, existing targets or preview enrollment',()=>{
  for(const pair of [null,{},preview,{simulator:true,group:'group.a.b'},
    {extension:'com.other.product.cards',group:'group.example.shared'},
    {extension:'com.nasrinai.movo.watchkitapp',group:'group.example.shared'},
    {extension:'com.nasrinai.movo.cards',group:'group.a.b\nBAD=1'},
    {extension:preview.extension,group:preview.group},
    {extension:'com.nasrinai.movo.cards',group:'group.invalid.movo.demo'}])assert.throws(()=>parameters(pair));
  assert.throws(()=>stage('ios/App/Unwanted',{simulator:true}));
});

for(const [name,input] of [['simulator',{simulator:true}],['manual settings only',
  {extension:'com.nasrinai.movo.testfixture',group:'group.example.movo.testfixture'}]]){
  test('isolated project links a single extension with localized art, matched group and preserved app attestation · '+name, t=>{
    const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'movo-widgets-'));
    t.after(()=>fs.rmSync(scratch,{force:true,recursive:true}));
    const prior=fs.readFileSync(folder+pbx,'utf8');
    const output=stage(path.join(scratch,'checkout'),input);
    const base=path.join(output,folder);
    const project=xcode.project(path.join(base,pbx));
    project.parseSync();
    const objects=project.hash.project.objects;
    const root=project.getFirstProject().firstProject;
    const targets=root.targets.map(x=>objects.PBXNativeTarget[x.value]);
    assert.deepEqual(targets.map(t=>t.name).sort(),['App','MOVOVisualAcceptance','MOVOWatch','MOVOWidgets']);
    const host=targets.find(t=>t.name==='App');
    const widget=targets.find(t=>t.name==='MOVOWidgets');
    assert.equal(host.dependencies.length,2);
    const watch=targets.find(t=>t.name==='MOVOWatch');
    for(const item of objects.XCConfigurationList[watch.buildConfigurationList].buildConfigurations){
      const h=objects.XCBuildConfiguration[item.value||item].buildSettings;
      if(input.simulator)assert.equal(h.CODE_SIGNING_ALLOWED,'NO');
      else {
        assert.equal(h.CODE_SIGN_STYLE,'Manual');
        assert.equal(JSON.parse(h.PROVISIONING_PROFILE_SPECIFIER),'$(MOVO_WATCH_PROFILE)');
      }
    }
    const copies=host.buildPhases.map(p=>objects.PBXCopyFilesBuildPhase[p.value]).filter(Boolean);
    assert.deepEqual(copies.map(p=>Number(p.dstSubfolderSpec)).sort(),[13,16]);
    const ext=copies.find(p=>Number(p.dstSubfolderSpec)===13);
    assert.equal(ext.files.length,1);
    assert.equal(objects.PBXBuildFile[ext.files[0].value].fileRef,widget.productReference);
    const files=(target,section)=>target.buildPhases.map(p=>objects[section][p.value]).filter(Boolean)
      .flatMap(p=>p.files.map(f=>objects.PBXBuildFile[f.value].fileRef));
    const code=(target)=>files(target,'PBXSourcesBuildPhase').map(ref=>objects.PBXFileReference[ref].path.replace(/"/g,''));
    assert(code(host).includes('MovoWidgetsPlugin.swift'));
    assert(!code(host).includes('Widgets.swift'));
    assert(code(widget).includes('CardPacket.swift'));
    assert(code(widget).includes('LiveActivity.swift'));
    assert(!code(widget).includes('MovoWidgetsPlugin.swift'));
    const resources=files(widget,'PBXResourcesBuildPhase');
    assert.equal(resources.filter(r=>objects.PBXFileReference[r]?.path.includes('.webp')).length,12);
    assert.equal(resources.map(r=>objects.PBXVariantGroup[r]).find(Boolean).children.length,12);
    // Nothing in iOS's list of widgets, in their previews or on them stays in English.
    const arabic=fs.readFileSync(path.join(base,'MOVOWidgets/ar.lproj/Localizable.strings'),'utf8');
    const lines=Array.from(arabic.matchAll(/^"([^"]+)" = "([^"]+)";$/gm));
    for(const text of ['Week by category','A week of spending by category. Tap a category to log an expense.','Owed to you','Out'])
      assert(lines.some(([,key])=>key===text),text);
    assert.deepEqual(lines.filter(([,key,value])=>key===value).map(([,key])=>key),['MOVO']);
    const config=parameters(input);
    for(const target of [host,widget]){
      const build=objects.XCConfigurationList[target.buildConfigurationList].buildConfigurations;
      for(const item of build){
        const {name,buildSettings:h}=objects.XCBuildConfiguration[item.value||item];
        assert.equal(JSON.parse(h.MOVO_APP_GROUP),config.group);
        const entitlements=xml(path.join(base,h.CODE_SIGN_ENTITLEMENTS));
        const original=target===host&&name==='Release'?xml(folder+'App/AppAttest.entitlements'):{};
        assert.deepEqual(entitlements,{...original,[groupKey]:[config.group]});
        if (target===widget) assert.equal(JSON.parse(h.PRODUCT_BUNDLE_IDENTIFIER),config.extension);
        if(input.simulator)assert.equal(h.CODE_SIGNING_ALLOWED,'NO');
        else assert.equal(h.CODE_SIGN_STYLE,'Manual');
      }
    }
    assert.equal(xml(path.join(base,'App/Info.plist')).NSSupportsLiveActivities,true);
    assert.equal(xml(folder+'App/Info.plist').MOVOSharedSuite,undefined);
    assert.equal(fs.readFileSync(folder+pbx,'utf8'),prior);
    assert.throws(()=>stage(output,input));
  });
}
