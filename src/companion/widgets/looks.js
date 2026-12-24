// The colour and icon of a line, by the name detail.js gives it. ios/App/MOVOWidgets/Cards.swift holds the same colours,
// and widgets.test.cjs compares the two. Food, shopping, bills and transport keep their colour from Home (lib/format).
const colors={
  food:'#4d8dff',shopping:'#f7b73e',bills:'#ff6b7b',transport:'#9a7bff',housing:'#2ec4b6',health:'#ef5da8',
  personal_care:'#c77dff',entertainment:'#ff9f43',travel:'#4cc38a',education:'#5ac8fa',financial:'#b08968',other:'#8e98ac',
};
export const categoryColor=symbol=>colors[symbol];
export const lineIcons={
  food:'utensils',transport:'car',housing:'home',bills:'receipt',shopping:'bag',health:'pill',personal_care:'scissors',
  entertainment:'ticket',travel:'plane',education:'book',financial:'bank',other:'layout',income:'arrowDown',
  wallet:'wallet',layers:'layers',calendar:'calendar',bank:'bank',person:'user',target:'goal',renew:'renew',
};
