import { startControlGlass } from './nativeControlGlass';
import { applyIosInterface } from './iosInterface';

jest.mock('./nativeIcon', () => ({ iconPng: async () => 'control-icon' }));

const html = document.documentElement;
let app, bridge, stop;
const latest = () => bridge.setControlGlass.mock.calls.at(-1)?.[0]?.controls;
async function render(ms = 28) {
  await Promise.resolve();
  jest.advanceTimersByTime(ms);
  for (let i = 0; i < 8; i++) await Promise.resolve();
}
const native = () => applyIosInterface({ supportsControlGlass:true, supportsNativeControls:true });
const base = `<div class="movo-app glass-on theme-dark" style="--accent:#116932">
  <label class="toggle toggle-system" data-ios-switch="true"><input role="switch" type="checkbox" switch aria-label="Private profile" checked/></label>
  <button type="button" role="switch" aria-checked="false" disabled class="toggle" data-ios-switch="false">Private note</button>
  <label class="clarity"><input type="range" data-ios-level="0.55" aria-label="Glass clarity" value="55"/></label>
  <input type="range" value="999"/><input type="password" value="secret"/>
  <div class="flow-ranges">${['Days','Weeks','Months','Years','Custom'].map((l,i)=>`<button aria-pressed="${i===1}">${l}</button>`).join('')}</div>
  <label class="tx-period-filter icon-only"><svg></svg><select><option>Private cycle</option></select></label>
  <nav class="legal-nav"><button aria-current="page">Terms of Service</button><button>Privacy Policy</button></nav>
</div>`;
function place(root) {
  root.querySelectorAll('*').forEach((node,i) => {
    node.getBoundingClientRect = () => ({ left:12,top:12+i*16,width:node.classList.contains('toggle')?64:280,height:44 });
    if (node.matches('.tx-seg > button, .hero-tabs > button, .legal-nav > button, .flow-ranges > button')) {
      const row = node.parentElement;
      const width = 280 / row.children.length;
      node.getBoundingClientRect = () => ({ left:12 + width * [...row.children].indexOf(node), width,
        top:row.getBoundingClientRect().top, height:44 });
    }
  });
}
beforeEach(() => {
  jest.useFakeTimers('modern');
  html.className = 'ios-interface';
  native();
  document.body.innerHTML = base;
  app = document.querySelector('.movo-app');
  place(app);
  bridge = { setControlGlass:jest.fn(async () => ({shown:true})) };
});
afterEach(() => {
  stop?.();
  html.className = '';
  document.body.innerHTML = '';
  jest.useRealTimers();
});

test('only declared switches, settings sliders and fixed choices reach the native host', async () => {
  stop = startControlGlass(bridge);
  await render();
  expect(latest()?.map(item => item.kind)).toEqual(['switch','switch','slider','segments','symbol','segments']);
  expect(latest()[0]).toMatchObject({ selected:true, disabled:false });
  expect(latest()[1]).toMatchObject({ selected:false, disabled:true });
  expect(latest()[2]).toMatchObject({ fraction:.55 });
  expect(latest()[3]).toMatchObject({ titles:['Days','Weeks','Months','Years','Custom'], index:1 });
  expect(latest()[4]).toMatchObject({ icon:'control-icon' });
  expect(latest()[5]).toMatchObject({ titles:['Terms of Service','Privacy Policy'], index:0 });
  expect(app.querySelectorAll('[data-native-control]')).toHaveLength(6);
  expect(JSON.stringify(latest())).not.toMatch(/Private|secret|999|Glass clarity/);
});

test('changes use the controlled state and cancellation restores it, including on older WebKit', async () => {
  stop = startControlGlass(bridge);
  await render();
  const toggle = app.querySelector('button.toggle');
  toggle.disabled = false;
  toggle.dataset.iosPreview = 'true';
  app.querySelector('[data-ios-level]').dataset.iosLevel = '.85';
  await render();
  expect(latest()?.[1]).toMatchObject({selected:true,disabled:false});
  expect(latest()[2].fraction).toBe(.85);
  delete toggle.dataset.iosPreview;
  await render();
  expect(latest()[1].selected).toBe(false);
  app.querySelector('label.toggle').dataset.iosSwitch = 'false';
  await render();
  expect(latest()[0].selected).toBe(false);
  document.dispatchEvent(new Event('scroll'));
  expect(app.querySelector('[data-native-control]')).toBeNull();
  expect(latest()).toEqual([]);
  await render(135);
  expect(latest()[0].selected).toBe(false);
});

test('switches stay native without glass, reduce transparency removes decoration and old binaries use web controls', async () => {
  app.classList.remove('glass-on');
  stop = startControlGlass(bridge);
  await render();
  expect(latest()?.map(item => item.kind)).toEqual(['switch','switch','slider']);
  app.classList.add('glass-on');
  html.classList.add('ios-reduce-transparency');
  await render();
  expect(latest().map(item => item.kind)).toEqual(['switch','switch','slider']);
  applyIosInterface({ supportsControlGlass:true });
  await render();
  expect(latest()).toEqual([]);
  expect(app.querySelector('[data-native-control]')).toBeNull();
});

test('only the visible transaction sheet is mirrored and no confirmation is covered', async () => {
  app.insertAdjacentHTML('beforeend', `<div class="sheet-backdrop"><div class="sheet tx-sheet" role="dialog" aria-modal="true">
    <div class="tx-top"><button class="tx-round tx-close-compact"><svg/></button><div class="tx-seg">
      <button aria-pressed="true">Expense</button><button>Income</button><button>Transfer</button>
    </div><button class="tx-round"><svg/></button></div>
    <textarea>Private merchant</textarea>
  </div></div>`);
  place(app);
  stop = startControlGlass(bridge);
  await render();
  expect(latest()?.map(item => item.kind)).toEqual(['symbol','segments','symbol']);
  expect(latest()[1].titles).toEqual(['Expense','Income','Transfer']);
  expect(JSON.stringify(latest())).not.toMatch(/merchant|Terms|Days/);
  app.insertAdjacentHTML('beforeend','<div class="confirm-layer"></div>');
  await render();
  expect(latest()).toEqual([]);
  expect(app.querySelector('[data-native-control]')).toBeNull();
});

test('preserve upgrade locks and accent swatches without copying unrecognised labels or fields', async () => {
  app.innerHTML = `<div class="hero-tabs"><button aria-selected="true">Scenery</button>
    <button>Zodiac<svg/></button><button>Glow<svg/></button></div>
    <div class="nav-accent-options"><button aria-checked="true"><span class="nav-accent-swatch swatch-platinum"></span>Platinum</button>
    <button aria-checked="false"><span class="nav-accent-swatch swatch-app"></span>App accent</button></div>
    <div class="flow-ranges"><button aria-pressed="true">Private alias</button></div>
    <input type="text" data-ios-level=".45"><label class="clarity"><input type="range" data-ios-level="2"></label>`;
  place(app);
  stop = startControlGlass(bridge);
  await render();
  expect(latest()?.map(item => item.kind)).toEqual(['segments','swatch','swatch']);
  expect(latest()[0]).toMatchObject({locks:[false,true,true],index:0});
  expect(latest()[1]).toMatchObject({swatch:'platinum',selected:true});
  expect(latest()[2]).toMatchObject({swatch:'app',selected:false});
  expect(JSON.stringify(latest())).not.toContain('Private');
});

test('no acknowledgement or a stale native response never hides the web controls', async () => {
  let acknowledge;
  bridge.setControlGlass.mockImplementationOnce(() => new Promise(resolve => { acknowledge = resolve; }));
  stop = startControlGlass(bridge);
  await render();
  expect(acknowledge).toBeDefined();
  expect(app.querySelector('[data-native-control]')).toBeNull();
  document.dispatchEvent(new Event('scroll'));
  acknowledge({shown:true});
  await render();
  expect(app.querySelector('[data-native-control]')).toBeNull();
  bridge.setControlGlass.mockResolvedValue({shown:false});
  await render(150);
  expect(app.querySelector('[data-native-control]')).toBeNull();
});

test('do not measure the whole screen for an unrelated press, but track the exact segment held', async () => {
  const other = document.createElement('button');
  app.appendChild(other);
  stop = startControlGlass(bridge);
  await render();
  const measure = jest.spyOn(app.querySelector('.toggle'), 'getBoundingClientRect');
  other.dispatchEvent(new Event('pointerdown', {bubbles:true}));
  await render();
  expect(measure).not.toHaveBeenCalled();
  app.querySelector('.flow-ranges button:last-child').dispatchEvent(new Event('pointerdown', {bubbles:true}));
  await render();
  expect(latest().find(item => item.titles?.includes('Days')).held).toBe(4);
  document.dispatchEvent(new Event('pointercancel'));
  await render();
  expect(latest().find(item => item.titles?.includes('Days')).held).toBe(-1);
});

test('do not leave a system switch over content when a native inset moves it offscreen', async () => {
  const toggle = app.querySelector('.toggle');
  stop = startControlGlass(bridge);
  await render();
  expect(toggle.hasAttribute('data-native-control')).toBe(true);
  toggle.getBoundingClientRect = () => ({left:12, top:-10, width:64, height:44});
  html.style.setProperty('--native-top-height','64px');
  await render();
  expect(toggle.hasAttribute('data-native-control')).toBe(false);
  html.style.removeProperty('--native-top-height');
});

test('keep unequal segment widths aligned with their original hit areas, falling back if they wrap', async () => {
  const widths = [54,63,69,57,70];
  const buttons = [...app.querySelectorAll('.flow-ranges button')];
  buttons.forEach((button,i) => {
    button.getBoundingClientRect = () => ({ top:84, left:10+widths.slice(0,i).reduce((a,b) => a+b,0), width:widths[i], height:44 });
  });
  stop = startControlGlass(bridge);
  await render();
  expect(latest()?.find(item => item.titles?.includes('Days'))?.widths).toEqual(widths);
  buttons[4].getBoundingClientRect = () => ({top:128,left:10,width:70,height:44});
  buttons[4].className = 'wrapped';
  await render();
  expect(latest().some(item => item.titles?.includes('Days'))).toBe(false);
  expect(app.querySelector('.flow-ranges').hasAttribute('data-native-control')).toBe(false);
});
