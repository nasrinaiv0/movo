import { attachDockLens, dockRoom } from './dockLens';

// Which parts of MOVO are glass, in one table. A part keeps its own markup, name, focus and click handling; the layer
// only draws glass behind it. As on iPhone, glass is for what floats above the content: the bottom bar, sheets, a
// sheet's close button and the page's own primary action. Cards, list rows, text fields and bare header icons are left
// out on purpose, and so are the buttons inside a sheet: glass on glass hides them, so they keep their fill.
export const GLASS_PARTS = [
  { name: 'dock', match: 'nav.bottom-nav', room: dockRoom, attach: attachDockLens, options: { radius: 'capsule', material: 'regular', tint: 'var(--glass-bar-tint)', adaptive: false } },
  { name: 'sheet', match: '.sheet-backdrop > .sheet', options: { material: 'regular', tint: 'var(--glass-panel-tint)', floating: true, adaptive: false } },
  { name: 'menu', match: '.select-menu', options: { material: 'regular', tint: 'var(--glass-panel-tint)', floating: true, adaptive: false } },
  { name: 'alert', match: '.confirm-dialog', options: { material: 'regular', tint: 'var(--glass-panel-tint)', floating: true, adaptive: false } },
  { name: 'close', match: '.sheet-close:not(:disabled)', options: { radius: 'capsule', material: 'regular', tint: 'var(--glass-control-tint)', adaptive: false } },
  { name: 'primary', match: 'main .primary-button:not(:disabled)', options: { material: 'regular', tint: 'var(--accent)', adaptive: false } },
];

/** Controls that rise and follow the finger a little while held. */
export const PRESSABLE = ':is(.primary-button, .secondary-button, .danger-button, .sheet-close, .wide-button, .confirm-actions > button)';
