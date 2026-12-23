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
test('the widget knows every card, and only the iPhone knows the two of its own',()=>{
  const routes=js('routes.js');
  const all=[...quoted(between(routes,'export const ids=[','];')),...quoted(between(routes,'export const appleIds=[','];'))];
  assert.equal(all.length,26);
  assert.deepEqual(Array.from(between(swift('Widgets.swift'),'enum MOVOCardKind: String, CaseIterable, AppEnum {','static let')
    .matchAll(/[a-z]+(?=[,\n])/g),m=>m[0]),all);
});
test('money in, money out and an overdue amount have the same colours in both',()=>{
  const phone=name=>Array.from(between(swift('Cards.swift'),'var '+name+': Color {','}').matchAll(/0x([0-9A-F]{6})/g),m=>m[1].toLowerCase());
  const app=name=>Array.from(js('gallery.css').matchAll(new RegExp('--wd-'+name+':#([0-9a-f]{6});','g')),m=>m[1]).reverse();
  for(const [css,color] of [['in','income'],['out','expense'],['alert','alert']])assert.deepEqual(app(css),phone(color));
});
