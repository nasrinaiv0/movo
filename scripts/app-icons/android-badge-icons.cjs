'use strict';
const { PATHS } = require('./android-launcher.cjs');
const variants = {
  bronze: { light: '#efbd8f', mid: '#cd8a52', dark: '#8f5729' },
  silver: { light: '#f2f4f7', mid: '#bcc4ce', dark: '#7f8996' },
  gold: { light: '#f8dc8c', mid: '#e3b04a', dark: '#a87618' },
  platinum: { light: '#fbfbfa', mid: '#d8dadc', dark: '#8e9397', metal: {
    light: ['#ffffff', '#fbe9f1', '#e8f8fb', '#fff7e6', '#ffffff'],
    mid: ['#eceef0', '#f1d3e2', '#cdeef2', '#f3e7c8', '#ddd6f1', '#e6e8ea'],
    dark: ['#b9bec2', '#b49aae', '#86b3b9', '#b9ab86', '#9a95b6', '#a3a8ac'],
  } },
};
const ns = 'xmlns:android="http://schemas.android.com/apk/res/android"';
const shapes = PATHS.map(([,d],i) => [ ['dark','light','mid','mid'][i], d ]).concat([['light','M99 76A5 5 0 1 0 89 76A5 5 0 1 0 99 76Z']]);
const bounds = [[4,10,116,100],[4,10,60,56],[60,10,116,56],[80,64,120,88],[89,71,99,81]];
function foreground(tone) {
  const bodyShadow = `        <group android:translateY="3">
            <path android:fillColor="#20000000" android:pathData="${PATHS[0][1]}" />
            <path android:fillColor="#20000000" android:pathData="${PATHS[3][1]}" />
        </group>`;
  const claspShadow = `        <group android:translateY="2">
            <path android:fillColor="#30000000" android:pathData="${PATHS[3][1]}" />
        </group>`;
  const paths = shapes.map(([key,d],i) => {
    if (!tone.metal) return `        <path android:fillColor="${tone[key]}" android:pathData="${d}" />`;
    const [x1,y1,x2,y2] = bounds[i];
    const colors = tone.metal[key];
    return `        <path android:pathData="${d}">\n            <aapt:attr name="android:fillColor">\n                <gradient android:type="linear" android:startX="${x1}" android:startY="${y1}" android:endX="${x2}" android:endY="${y2}">\n${colors.map((color,j)=>`                    <item android:color="${color}" android:offset="${j/(colors.length-1)}" />`).join('\n')}\n                </gradient>\n            </aapt:attr>\n        </path>`;
  });
  return `<vector ${ns} xmlns:aapt="http://schemas.android.com/aapt" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n    <group android:scaleX="0.48" android:scaleY="0.48" android:translateX="24.24" android:translateY="27.6">\n${[bodyShadow, ...paths.slice(0,3), claspShadow, ...paths.slice(3)].join('\n')}\n    </group>\n</vector>\n`;
}
function resources() {
  const files = {'values/movo_badge_icon.xml':'<resources>\n    <color name="movo_badge_icon_background">#121213</color>\n</resources>\n'};
  for (const [name,tone] of Object.entries(variants)) {
    const id = `movo_icon_${name}`;
    files[`drawable/${id}_foreground.xml`] = foreground(tone);
    for (const round of [false,true]) {
      const file = `${id}${round?'_round':''}.xml`;
      files[`mipmap-anydpi/${file}`] = `<layer-list ${ns}>\n    <item>\n        <shape android:shape="${round?'oval':'rectangle'}">\n            <solid android:color="@color/movo_badge_icon_background" />\n${round?'':'            <corners android:radius="18dp" />\n'}        </shape>\n    </item>\n    <item android:drawable="@drawable/${id}_foreground" />\n</layer-list>\n`;
      for (const api of [26,33]) files[`mipmap-anydpi-v${api}/${file}`] = `<adaptive-icon ${ns}>\n    <background android:drawable="@color/movo_badge_icon_background" />\n    <foreground android:drawable="@drawable/${id}_foreground" />\n${api===33?'    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />\n':''}</adaptive-icon>\n`;
    }
  }
  return files;
}
module.exports = { variants, resources };
if (require.main === module) {
  const fs = require('node:fs'), path = require('node:path');
  if (!process.argv[2]) throw Error('Pass Android res directory');
  for (const [name,xml] of Object.entries(resources())) {
    const destination = path.join(process.argv[2],name);
    fs.mkdirSync(path.dirname(destination),{recursive:true}); fs.writeFileSync(destination,xml);
  }
}
