'use strict';
// Emit optional widget sources in a NEW, disposable copy. No signing, profile
// creation, provisioning updates, archive, network access or store actions.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const xcode = require('xcode');
const plist = require('plist');
const { BUNDLE_ID: APP } = require('../check-ios-release-readiness.cjs');
const root = path.resolve(__dirname, '../..');
const projectPath = 'ios/App/App.xcodeproj';
const groupKey = 'com.apple.security.application-groups';
const preview = { extension: APP + '.simulator.cards', group: 'group.invalid.movo.simulator', simulator:true };
const languages = ['en','fil','ar','zh','es','it','de','fr','pt','ja','ko','hi'];
const shared = ['CardPacket.swift','CardMix.swift','CardStore.swift','AllowanceAttributes.swift','CardIntents.swift'];
const sources = [...shared,'CardExample.swift','Cards.swift','Glance.swift','Widgets.swift','LiveActivity.swift'];
const plugin = 'MovoWidgetsPlugin.swift';
const quoted = JSON.stringify;

function parameters(input) {
  if (input?.simulator === true) {
    assert.deepEqual(input, {simulator:true},'Simulator IDs cannot be overridden');
    return preview;
  }
  const {extension,group} = input || {};
  assert(typeof extension === 'string' && extension.length<=155 && extension.startsWith(APP+'.') &&
    /^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(extension) &&
    ![preview.extension,APP+'.watchkitapp',APP+'.visualacceptance'].includes(extension),
    'Supply a distinct approved extension identifier under the host app');
  assert(typeof group==='string' && group.length<=155 && /^group\.[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(group)
    && !group.startsWith('group.invalid.'),'Supply the approved shared App Group identifier');
  return {extension,group,simulator:false};
}

function nativeResources(dir) {
  const catalog = fs.readFileSync(path.join(root,'src/companion/widgets/catalog.js'),'utf8');
  const titles = name => Array.from(catalog.split('export const '+name+'=()=>({')[1].split('});')[0]
    .matchAll(/tr\('([^']+)'\)/g), m=>m[1]);
  const list = [...titles('labels'),...titles('appleLabels')];
  assert.equal(list.length,27);
  const signs = catalog.split('export const signs=[')[1].split('];')[0].match(/[a-z]+/g).map(id=>id[0].toUpperCase()+id.slice(1));
  assert.equal(signs.length,12);
  // The words of the previews in iOS's list of widgets, and the name and description of each widget there.
  const swift=name=>fs.readFileSync(path.join(root,'ios/App/MOVOWidgets',name),'utf8');
  const words=Array.from(swift('CardExample.swift').matchAll(/\bword\("([^"]+)"\)/g),m=>m[1]);
  const tiles=Array.from(swift('CardPacket.swift').split('static let tiles = [')[1].split(']')[0].matchAll(/: "([^"]+)"/g),m=>m[1]);
  const pages=Array.from(swift('Widgets.swift').matchAll(/MOVOCardKind\.[a-z]+\.widget\("([^"]+)", "([^"]+)"/g),m=>m.slice(1));
  assert.deepEqual([words.length>20,tiles.length,pages.length],[true,12,7]);
  const keys = [...new Set([...list,...words,...tiles,...pages.flat(),'Out','Days','Expense','Income','Remaining','Spending','Savings','Hide balances',
    'Widget gallery','Add transaction','Open MOVO to see this card','Any MOVO card. Edit the widget to choose it.','MOVO',
    ...signs,'Mascot','As in MOVO','No mascot','Shuffle'])];
  const regions=[];
  for (const code of languages) {
    const locale = code==='en' ? {} : JSON.parse(fs.readFileSync(path.join(root,'src/i18n/locales',code+'.json')));
    const region=code==='zh'?'zh-Hans':code;
    regions.push(region);
    const folder=path.join(dir,region+'.lproj');
    fs.mkdirSync(folder);
    const strings=keys.map(k=>quoted(k)+' = '+quoted(locale[k]||k)+';').join('\n')+'\n';
    fs.writeFileSync(path.join(folder,'Localizable.strings'),strings);
  }
  const before=path.join(root,'src/assets/widget');
  const images=fs.readdirSync(before).filter(f=>/^atlas_[a-z]+\.webp$/.test(f)).sort();
  assert.equal(images.length,12);
  for(const image of images)fs.copyFileSync(path.join(before,image),path.join(dir,image));
  return {regions,images};
}

// Also used by the App Store build, after scripts/apple-release/project.cjs has set its signing. There `release` leaves
// the Watch as it was configured (or left out) and signs the widget with the same distribution identity as the app.
function addWidgets(project, base, config) {
  const {extension,group,simulator=false,release=false}=config;
  const {uuid:projectID,firstProject:pbx} = project.getFirstProject();
  const object = project.hash.project.objects;
  const targets=pbx.targets.map(({value})=>object.PBXNativeTarget[value]);
  assert.deepEqual(targets.map(t=>t.name).sort(),['App','MOVOVisualAcceptance','MOVOWatch']);
  const host=targets.find(t=>t.name==='App');
  const watch=targets.find(t=>t.name==='MOVOWatch');
  const embeds=host.buildPhases.map(x=>object.PBXCopyFilesBuildPhase[x.value]).filter(Boolean);
  if(!release||host.dependencies.length)assert.equal(embeds.length,1);
  for(const embed of embeds)assert.equal(object.PBXBuildFile[embed.files[0].value].fileRef,watch.productReference);
  const hostSources=host.buildPhases.map(x=>object.PBXSourcesBuildPhase[x.value]).find(Boolean);
  const hostConfigs=object.XCConfigurationList[host.buildConfigurationList].buildConfigurations
    .map(item=>object.XCBuildConfiguration[item.value||item]);
  assert.deepEqual(hostConfigs.map(x=>x.name).sort(),['Debug','Release']);
  const dir=path.join(base,'MOVOWidgets');
  const {images,regions}=nativeResources(dir);
  let next=0;
  function insert(isa,settings,comment) {
    const value='DA5E'+(++next).toString(16).toUpperCase().padStart(20,'0');
    assert(!Object.values(object).some(section=>section[value]));
    object[isa]??={};
    object[isa][value]={isa,...settings};
    object[isa][value+'_comment']=comment;
    return {value,comment};
  }
  const build=(ref,comment)=>insert('PBXBuildFile',{fileRef:ref.value},ref.comment+' in '+comment);
  const groupEntry=insert('PBXGroup',{path:'MOVOWidgets',children:[],sourceTree:'"<group>"'},'MOVOWidgets');
  object.PBXGroup[pbx.mainGroup].children.push(groupEntry);
  const children=object.PBXGroup[groupEntry.value].children;
  function file(name,type) {
    assert(fs.statSync(path.join(dir,name)).isFile());
    const ref=insert('PBXFileReference',{lastKnownFileType:type,path:quoted(name),sourceTree:'"<group>"'},name);
    children.push(ref);
    return ref;
  }
  const swiftFiles=[];
  for (const source of [...sources,plugin]) {
    const ref=file(source,'sourcecode.swift');
    if (shared.includes(source)||source===plugin)hostSources.files.push(build(ref,'Sources'));
    if (sources.includes(source))swiftFiles.push(build(ref,'Sources'));
  }
  const localeRefs=regions.map(lang=>insert('PBXFileReference',{lastKnownFileType:'text.plist.strings',
    name:quoted(lang),path:quoted(lang+'.lproj/Localizable.strings'),sourceTree:'"<group>"'},lang));
  const localized=insert('PBXVariantGroup',{name:'Localizable.strings',children:localeRefs,sourceTree:'"<group>"'},'Localizable.strings');
  children.push(localized);
  for(const lang of regions)if(!pbx.knownRegions.includes(lang))pbx.knownRegions.push(lang);
  const resources=[build(localized,'Resources'),build(file('PrivacyInfo.xcprivacy','text.xml'),'Resources'),
    ...images.map(name=>build(file(name,'file'),'Resources'))];
  const product=insert('PBXFileReference',{explicitFileType:'"wrapper.app-extension"',includeInIndex:0,
    path:'MOVOWidgets.appex',sourceTree:'BUILT_PRODUCTS_DIR'},'MOVOWidgets.appex');
  object.PBXGroup[pbx.productRefGroup].children.push(product);
  const phase = (kind,files)=>insert('PBX'+kind+'BuildPhase',
    {buildActionMask:2147483647,files,runOnlyForDeploymentPostprocessing:0},'Widget '+kind);
  const profiles={[groupKey]:[group]};
  fs.writeFileSync(path.join(dir,'Widget.entitlements'),plist.build(profiles));
  const infoPath=path.join(base,'App/Info.plist');
  const info=plist.parse(fs.readFileSync(infoPath,'utf8'));
  assert(!info.MOVOSharedSuite && !info.NSSupportsLiveActivities);
  Object.assign(info,{MOVOSharedSuite:'$(MOVO_APP_GROUP)',NSSupportsLiveActivities:true});
  fs.writeFileSync(infoPath,plist.build(info));
  const watchConfigs=release?[]:object.XCConfigurationList[watch.buildConfigurationList].buildConfigurations;
  for(const item of watchConfigs) {
    const h=object.XCBuildConfiguration[item.value||item].buildSettings;
    assert.equal(h.PRODUCT_BUNDLE_IDENTIFIER,APP+'.watchkitapp');
    if(simulator)h.CODE_SIGNING_ALLOWED='NO';
    else {
      h.CODE_SIGN_STYLE='Manual';
      h.DEVELOPMENT_TEAM='"$(MOVO_TEAM)"';
      h.PROVISIONING_PROFILE_SPECIFIER='"$(MOVO_WATCH_PROFILE)"';
    }
  }
  const configs=hostConfigs.map(({name,buildSettings:h})=>{
    assert.equal(h.PRODUCT_BUNDLE_IDENTIFIER,APP);
    assert.equal(h.CODE_SIGN_ENTITLEMENTS,name==='Release'?'App/AppAttest.entitlements':undefined);
    const existing=name==='Release'?plist.parse(fs.readFileSync(path.join(base,h.CODE_SIGN_ENTITLEMENTS),'utf8')):{};
    assert(!existing[groupKey]);
    const file='MOVOWidgets/Host'+name+'.entitlements';
    fs.writeFileSync(path.join(base,file),plist.build({...existing,...profiles}));
    h.CODE_SIGN_ENTITLEMENTS=file;
    h.MOVO_APP_GROUP=quoted(group);
    h.SWIFT_ACTIVE_COMPILATION_CONDITIONS=quoted(JSON.parse(h.SWIFT_ACTIVE_COMPILATION_CONDITIONS)+' MOVO_WIDGET_HOST');
    const settings = {
      APPLICATION_EXTENSION_API_ONLY:'YES', CODE_SIGN_ENTITLEMENTS:'MOVOWidgets/Widget.entitlements',
      CODE_SIGN_STYLE:'Manual', CURRENT_PROJECT_VERSION:h.CURRENT_PROJECT_VERSION, GENERATE_INFOPLIST_FILE:'NO',
      INFOPLIST_FILE:'MOVOWidgets/Info.plist', IPHONEOS_DEPLOYMENT_TARGET:'17.0',
      LD_RUNPATH_SEARCH_PATHS:['"$(inherited)"','"@executable_path/Frameworks"','"@executable_path/../../Frameworks"'],
      MARKETING_VERSION:h.MARKETING_VERSION, MOVO_APP_GROUP:quoted(group), PRODUCT_BUNDLE_IDENTIFIER:quoted(extension),
      PRODUCT_NAME:'"$(TARGET_NAME)"', SDKROOT:'iphoneos', SKIP_INSTALL:'YES', SWIFT_VERSION:'5.0',
      TARGETED_DEVICE_FAMILY:'"1,2"', SUPPORTED_PLATFORMS:simulator?'iphonesimulator':'"iphoneos iphonesimulator"',
    };
    if(simulator) {
      h.CODE_SIGNING_ALLOWED='NO';
      h.SUPPORTED_PLATFORMS='iphonesimulator';
      settings.CODE_SIGNING_ALLOWED='NO';
    } else {
      // Explicit, reviewed manual profile selection for every signing target.
      for (const [target,profile] of [[h,'MOVO_APP_PROFILE'],[settings,'MOVO_WIDGET_PROFILE']]) {
        target.CODE_SIGN_STYLE='Manual';
        target.DEVELOPMENT_TEAM='"$(MOVO_TEAM)"';
        target.PROVISIONING_PROFILE_SPECIFIER='"$('+profile+')"';
      }
      if(release)settings.CODE_SIGN_IDENTITY='"Apple Distribution"';
    }
    return insert('XCBuildConfiguration',{name,buildSettings:settings},name+' Widget');
  });
  const configList=insert('XCConfigurationList',{buildConfigurations:configs,defaultConfigurationIsVisible:0,
    defaultConfigurationName:'Release'},'Widget configurations');
  const widget=insert('PBXNativeTarget',{buildConfigurationList:configList.value,buildPhases:[
    phase('Sources',swiftFiles),phase('Frameworks',[]),phase('Resources',resources)],buildRules:[],dependencies:[],
    name:'MOVOWidgets',productName:'MOVOWidgets',productReference:product.value,
    productType:'"com.apple.product-type.app-extension"'},'MOVOWidgets');
  const proxy=insert('PBXContainerItemProxy',{containerPortal:projectID,proxyType:1,remoteGlobalIDString:widget.value,
    remoteInfo:'MOVOWidgets'},'Widget copy dependency');
  pbx.targets.push(widget);
  pbx.attributes.TargetAttributes[widget.value]={CreatedOnToolsVersion:'26.0',ProvisioningStyle:'Manual'};
  host.dependencies.push(insert('PBXTargetDependency',{target:widget.value,targetProxy:proxy.value},'Widget dependency'));
  host.buildPhases.push(insert('PBXCopyFilesBuildPhase',{buildActionMask:2147483647,dstPath:'""',dstSubfolderSpec:13,
    files:[insert('PBXBuildFile',{fileRef:product.value,settings:{ATTRIBUTES:['RemoveHeadersOnCopy']}},'Embed MOVO widget')],
    name:'"Embed MOVO Widget"',runOnlyForDeploymentPostprocessing:0},'Embed MOVO Widget'));
}

function stage(dest, params) {
  const config=parameters(params);
  const parent=fs.realpathSync(path.dirname(path.resolve(dest)));
  const dir=path.join(parent,path.basename(dest));
  assert(dir!==root && !dir.startsWith(root+path.sep),'Use a fresh directory outside the working tree');
  fs.mkdirSync(dir,{mode:0o700});
  fs.cpSync(path.join(root,'ios'),path.join(dir,'ios'),{recursive:true});
  fs.symlinkSync(path.join(root,'node_modules'),path.join(dir,'node_modules'),'dir');
  const file=path.join(dir,projectPath,'project.pbxproj');
  const project=xcode.project(file);
  project.parseSync();
  addWidgets(project,path.join(dir,'ios/App'),config);
  fs.writeFileSync(file,project.writeSync());
  const pins=path.join(dir,projectPath,'project.xcworkspace/xcshareddata/swiftpm');
  fs.mkdirSync(pins,{recursive:true});
  fs.writeFileSync(path.join(pins,'Package.resolved'),JSON.stringify({version:2,pins:[{
    identity:'capacitor-swift-pm',kind:'remoteSourceControl',location:'https://github.com/ionic-team/capacitor-swift-pm.git',
    state:{revision:'e9e932f7748d3b948bc47f5791c761ac5221ec6a',version:'8.6.0'},
  }]}));
  const check=xcode.project(file);
  check.parseSync();
  assert.equal(check.getFirstProject().firstProject.targets.length,4);
  return dir;
}

module.exports={stage,parameters,preview,groupKey,addWidgets,nativeResources};
if(require.main===module){
  const [, ,mode,dest]=process.argv;
  assert(dest&&['--simulator','--device-project'].includes(mode)&&process.argv.length===4,
    'Use --simulator or --device-project followed by a new output directory');
  stage(dest,mode==='--simulator'?{simulator:true}:{extension:process.env.MOVO_WIDGET_ID,group:process.env.MOVO_WIDGET_GROUP});
  console.log('Prepared an isolated widget project. No Apple account or distribution operation was used.');
}
