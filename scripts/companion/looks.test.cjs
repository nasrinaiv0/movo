'use strict';
// The app writes the name of a symbol, a tone or a card, and the widget draws it. Both sides keep a list.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const js = name=>fs.readFileSync('src/companion/widgets/'+name,'utf8');
const swift = name=>fs.readFileSync('ios/App/MOVOWidgets/'+name,'utf8');
const between = (text,start,end)=>{
  const rest=text.split(start);
  assert.equal(rest.length,2,'Expected one '+start);
  return rest[1].split(end)[0];
};
const quoted = text=>Array.from(text.matchAll(/["']([a-z_]+)["']/g),m=>m[1]);
const names = text=>Array.from(text.matchAll(/([a-z_]+):/g),m=>m[1]).sort();

test('a category has one colour in the gallery and in the widget',()=>{
  const app=Object.fromEntries(Array.from(between(js('looks.js'),'const colors={','};').matchAll(/([a-z_]+):'#([0-9a-f]{6})'/g),m=>[m[1],m[2]]));
  const phone=Object.fromEntries(Array.from(between(swift('Cards.swift'),'static let categories: [String: UInt32] = [','\n    ]')
    .matchAll(/"([a-z_]+)": 0x([0-9A-F]{6})/g),m=>[m[1],m[2].toLowerCase()]));
  assert.equal(Object.keys(app).length,12);
  assert.deepEqual(phone,app);
});
test('the widget has a picture for every symbol the app can send',()=>{
  const icons=names(between(js('looks.js'),'export const lineIcons={','};'));
  const pictures=quoted(between(swift('CardPacket.swift'),'static let symbols = [','\n    ]').replace(/: "[^"]+"/g,'')).sort();
  assert.deepEqual(pictures,icons);
});
test('the widget knows every card, and only the iPhone knows the three of its own',()=>{
  const routes=js('routes.js');
  const all=[...quoted(between(routes,'export const ids=[','];')),...quoted(between(routes,'export const appleIds=[','];'))];
  assert.equal(all.length,27);
  assert.deepEqual(Array.from(between(swift('Widgets.swift'),'enum MOVOCardKind: String, CaseIterable, AppEnum {','static let')
    .matchAll(/[a-z]+(?=[,\n])/g),m=>m[0]),all);
});
test('a category tile has one name on both sides of its link',()=>{
  const tiles=Array.from(between(swift('CardPacket.swift'),'static let tiles = [',']').matchAll(/"([a-z_]+)": "/g),m=>m[1]).sort();
  assert.deepEqual(tiles,quoted(between(js('routes.js'),'export const tileIds=[','];')).sort());
});
test('hiding amounts, signing out and new figures reach every widget, whichever entry of the list it came from',()=>{
  for(const file of ['MovoWidgetsPlugin.swift','CardIntents.swift'])assert.doesNotMatch(swift(file),/reloadTimelines\(/);
  assert.equal(swift('MovoWidgetsPlugin.swift').match(/reloadAllTimelines\(\)/g).length,4);
  assert.equal(swift('CardIntents.swift').match(/reloadAllTimelines\(\)/g).length,1);
  // The names iOS knows placed widgets by.
  assert.match(swift('CardStore.swift'),/widgetKind = "MOVOCompanion"/);
  const pages=Array.from(swift('Widgets.swift').matchAll(/MOVOCardKind\.([a-z]+)\.widget\(/g),m=>m[1]);
  assert.deepEqual(pages,['glance','flow','categories','recent','planning','renewals','mix']);
  assert(between(swift('Widgets.swift'),'@WidgetBundleBuilder var body: some Widget {','\n    }').match(/\w+\(\)/g).length<=10);
});
test('money in, money out and an overdue amount have the same colours in both',()=>{
  const phone=name=>Array.from(between(swift('Cards.swift'),'var '+name+': Color {','}').matchAll(/0x([0-9A-F]{6})/g),m=>m[1].toLowerCase());
  const app=name=>Array.from(js('gallery.css').matchAll(new RegExp('--wd-'+name+':#([0-9a-f]{6});','g')),m=>m[1]).reverse();
  for(const [css,color] of [['in','income'],['out','expense'],['alert','alert']])assert.deepEqual(app(css),phone(color));
});
