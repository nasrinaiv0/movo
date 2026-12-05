'use strict';
// Verify staged artwork before importing into a reviewed checkout. No writes/network.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const ARCHIVE_SHA = '985204df4c518fb926a9bd9d253c64202fd325c59ea448d1011cb3dc532a1dec';
const MANIFEST_SHA = '5a6744c8381cb6b1344558d5f6784cf1215d981ad8848403bc213d8c01a4e5b3';
const MASTERS = {
  bronze:'27db347aa51bf4f5b63d366d634cd0b24d98e198e36eafbea5986fca0c1032ff',
  christmas:'8d646c0100f402e1e8237e3d7565993ca76a7cbfb9323a5657c7a4502958a565',
  color:'89aaac560e1da1c9d1e90e91b85955a216dde8cf6c1dc8236f07693612dbc560',
  gold:'38223c67b5dcf22bf1abb632b221fa6f441c1ef70e8585e21c197d804216110a',
  mono:'accf346b8fd31c7dc6a230438266559684addaa68f95ac354015bd5a9fd18d2b',
  platinum:'7f8886f8d3a6b3715c3391fddc423b0104d1a1b54bba9b425c6a34658965510a',
  silver:'67b07c8aafe492d4696ccf15d1e4a9bf48d351fc4fd43f5f1a2c083856201583',
  white:'9d7d1a576a0f2755abdbd654461c1aa95d443eba217af0e21bc92957d604cd66',
};
const hash = data => createHash('sha256').update(data).digest('hex');
function verifyManifest(raw) {
  assert.equal(hash(raw), MANIFEST_SHA, 'Unapproved asset provenance manifest');
  const manifest = JSON.parse(raw.toString('utf8'));
  assert.equal(manifest.archiveSha256, ARCHIVE_SHA);
  return manifest;
}
function verify(dir) {
  const root=fs.realpathSync(path.join(dir,'overlay'));
  const manifest=verifyManifest(fs.readFileSync(path.join(dir,'asset-provenance.json')));
  const expected=new Map(), res='android/app/src/main/res/', ios='ios/App/App/Assets.xcassets/';
  for(const tone of Object.keys(MASTERS)){
    expected.set(`branding/shadow/${tone}-1024.png`,1024);
    expected.set(`public/branding/shadow/${tone}.png`,192);
  }
  for(const tone of ['color','bronze','silver','gold','platinum']){
    const title=tone[0].toUpperCase()+tone.slice(1), id=tone==='color'?'ic_launcher':`movo_icon_${tone}`;
    expected.set(ios+(tone==='color'?'AppIcon.appiconset/AppIcon-512@2x.png':`AppIcon-${title}.appiconset/AppIcon-${title}.png`),1024);
    for(const [density,size] of Object.entries({mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192}))for(const suffix of ['','_round'])expected.set(`${res}mipmap-${density}/${id}${suffix}.png`,size);
    expected.set(`${res}drawable-nodpi/movo_shadow_${tone}_foreground.png`,432);
  }
  for(const [name,size] of Object.entries({'public/icon-192.png':192,'public/icon-512.png':512,'public/apple-touch-icon.png':180,'public/favicon.png':32,'store/google-play-icon.png':512,'store/apple-icon.png':1024}))expected.set(name,size);
  for(const name of ['splash-2732x2732.png','splash-2732x2732-1.png','splash-2732x2732-2.png'])expected.set(ios+'Splash.imageset/'+name,2732);
  assert.deepEqual(Object.keys(manifest.files).sort(),[...expected.keys()].sort());
  for(const [name,size] of expected){
    const actual=fs.realpathSync(path.join(root,name));assert.equal(actual,path.join(root,name));
    const data=fs.readFileSync(actual),record=manifest.files[name];
    assert.equal(hash(data),record.outputSha256,name);
    assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name);
    assert.equal(data.readUInt32BE(16),size,name);assert.equal(data.readUInt32BE(20),size,name);
    if(record.kind==='byte-identical')assert.equal(record.sourceSha256,record.outputSha256,name);
  }
  for(const [tone,digest] of Object.entries(MASTERS)){
    assert.equal(hash(fs.readFileSync(path.join(root,`branding/shadow/${tone}-1024.png`))),digest,tone);
  }
  return expected.size;
}
if(require.main===module){if(process.argv.length!==3)throw Error('Pass staging directory');console.log(`Verified ${verify(process.argv[2])} staged PNG assets`);}
module.exports={verify,verifyManifest,ARCHIVE_SHA,MANIFEST_SHA,MASTERS};
