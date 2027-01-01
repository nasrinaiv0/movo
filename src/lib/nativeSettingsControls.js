import { t as tr } from './i18n';
import { FONT_STYLES } from './fontPrefs';

// Only the shared switch, explicitly opted-in appearance ranges and these fixed choices.
// Never send a switch label, text input, select value, account, or transaction to the host.
const TOGGLE = '.toggle[data-ios-switch]';
const RANGE = '.clarity > input[type="range"][data-ios-level]';
const GROUPS = [
  ['.tx-seg', ['Expense','Income','Transfer']],
  ['.flow-ranges', ['Days','Weeks','Months','Years','Custom']],
  ['.hero-tabs', ['Scenery','Zodiac','Glow']],
  ['.legal-nav', ['Terms of Service','Privacy Policy']],
];
const SYMBOL = '.tx-top > button.tx-round, label.tx-period-filter.icon-only';
const ACCENT = '.nav-accent-options > button';
const SAMPLE = '.font-styles > button.font-style';
const SWATCHES = [['platinum','Platinum'],['gold','Gold'],['app','App accent']];
export const SYSTEM_CONTROLS = TOGGLE + ',' + RANGE;
export const FORM_CONTROLS = [SYSTEM_CONTROLS, ...GROUPS.map(([s]) => s), SYMBOL, ACCENT, SAMPLE].join(',');
export const FACE = 'data-native-control';
const size = (element, view) => parseFloat(view.getComputedStyle(element).fontSize) || 13;

// Draw only the fixed "Aa" sample. This keeps the app's actual typefaces, including
// web fonts that are unavailable to UIFont. No DOM pixels are captured.
const samples = new Map();
export function typeSample(button) {
  const text = button.querySelector('.font-style-aa');
  if (!text) return '';
  const view = text.ownerDocument.defaultView;
  const style = view.getComputedStyle(text);
  const font = Math.min(33, size(text, view));
  const face = (style.fontWeight || '500') + ' ' + font + 'px ' + style.fontFamily;
  if (samples.has(face)) return samples.get(face);
  const canvas = text.ownerDocument.createElement('canvas');
  canvas.width = Math.ceil(font * 2) * 3;
  canvas.height = Math.ceil(font * 1.24) * 3;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(3,3);
  ctx.font = face;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Aa', canvas.width / 6, canvas.height / 6);
  const png = canvas.toDataURL('image/png').split(',')[1];
  if (samples.size >= 24) samples.clear();
  if (text.ownerDocument.fonts?.status !== 'loading') samples.set(face, png);
  return png;
}

function group(node, labels, frame, pressed, view) {
  const buttons = Array.from(node.querySelectorAll(':scope > button'));
  if (buttons.length !== labels.length) return null;
  const titles = labels.map(label => tr(label));
  const first = buttons[0].getBoundingClientRect();
  const selected = [], widths = [];
  for (const [i, button] of buttons.entries()) {
    // The web layout makes short labels narrower than longer translations.
    // Keep the actual widths. A two-row control must stay in its original layout.
    const rect = button.getBoundingClientRect();
    if (button.textContent.trim() !== titles[i] || !titles[i] || titles[i].length > 80 ||
        button.disabled || Math.abs(rect.top - first.top) > 2 || !Number.isFinite(rect.width) || rect.width < 8 ||
        button.scrollWidth > button.clientWidth + 2) return null;
    widths.push(rect.width);
    if (button.matches('[aria-pressed="true"], [aria-selected="true"], [aria-current="page"]')) selected.push(i);
  }
  if (selected.length !== 1) return null;
  return { ...frame, kind:'segments', titles, widths, index:selected[0], font:size(buttons[0],view),
    locks:buttons.map(el => !!el.querySelector('svg')), held:buttons.indexOf(pressed) };
}

export function settingsControl(node, frame, pressed, view) {
  const unavailable = node.disabled === true || !!node.querySelector('input:disabled') ||
    node.getAttribute('aria-disabled') === 'true';
  const ink = view.getComputedStyle(node.closest('.movo-app')).getPropertyValue('--accent').trim();
  const base = { ...frame, disabled:unavailable, fill:ink };
  if (node.matches(TOGGLE)) {
    const on = node.dataset.iosPreview ?? node.dataset.iosSwitch;
    return ['true','false'].includes(on) ? { ...base, kind:'switch', selected:on === 'true' } : null;
  }
  if (node.matches(RANGE)) {
    const raw = node.dataset.iosLevel;
    const fraction = Number(raw);
    return raw && fraction >= 0 && fraction <= 1 ? { ...base, kind:'slider', fraction } : null;
  }
  if (node.matches(SYMBOL)) {
    return node.querySelector('svg') ? { ...base, kind:'symbol', selected:node.classList.contains('is-set') } : null;
  }
  if (node.matches(ACCENT)) {
    const match = SWATCHES.find(([key]) => node.querySelector('.nav-accent-swatch.swatch-' + key));
    if (!match || node.textContent.trim() !== tr(match[1])) return null;
    return { ...base, kind:'swatch', title:tr(match[1]), swatch:match[0], selected:node.getAttribute('aria-checked') === 'true' };
  }
  if (node.matches(SAMPLE)) {
    const name = node.querySelector('small');
    const font = FONT_STYLES.find(f => name?.textContent.trim() === tr(f.label));
    if (!font || !node.querySelector('.font-style-aa')) return null;
    return { ...base, kind:'sample', font:size(name,view), title:tr(font.label), selected:node.getAttribute('aria-checked') === 'true' };
  }
  const choice = GROUPS.find(([selector]) => node.matches(selector));
  return choice && !unavailable ? group(node,choice[1],base,pressed,view) : null;
}
