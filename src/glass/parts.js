import { attachDockLens, dockRoom } from './dockLens';

// Which parts of MOVO are glass, in one table. A part keeps its own markup, name, focus and click handling; the layer
// only draws glass behind it. As on iPhone, glass is for what floats above the content: the bottom bar, one capsule
// around a header's buttons (Back stays a bare arrow, as there), sheets, a sheet's close button and the page's own
// primary action. Cards, list rows and text fields are left out on purpose, and so
// are the buttons inside a sheet: glass on glass hides them, so they keep their fill.

/** The buttons of a page's header, which the iPhone app groups in one capsule. A header with a search field has none. */
export const HEADER_CAPSULE = '.screen-header:not(.home-header) > .header-actions:has(> :is(.round-button, .header-utility-group)), .home-header .home-utility-pill, .movo-ai-header-actions';

export const GLASS_PARTS = [
  { name: 'header', match: HEADER_CAPSULE, options: { radius: 'capsule', material: 'regular', tint: 'var(--glass-bar-tint)', adaptive: false } },
  { name: 'dock', match: 'nav.bottom-nav', room: dockRoom, attach: attachDockLens, options: { radius: 'capsule', material: 'regular', tint: 'var(--glass-bar-tint)', adaptive: false } },
  { name: 'sheet', match: '.sheet-backdrop > .sheet', options: { material: 'regular', tint: 'var(--glass-panel-tint)', floating: true, adaptive: false } },
  { name: 'menu', match: '.select-menu', options: { material: 'regular', tint: 'var(--glass-panel-tint)', floating: true, adaptive: false } },
  { name: 'alert', match: '.confirm-dialog', options: { material: 'regular', tint: 'var(--glass-panel-tint)', floating: true, adaptive: false } },
  { name: 'close', match: '.sheet-close:not(:disabled)', options: { radius: 'capsule', material: 'regular', tint: 'var(--glass-control-tint)', adaptive: false } },
  { name: 'primary', match: 'main .primary-button:not(:disabled)', options: { material: 'regular', tint: 'var(--accent)', adaptive: false } },
];

// The dock owns its persistent lens in App.js. Phone search uses a purpose-built, opaque scene
// like SheetGlass.showGuide on iOS, never the financial screen or the keyboard as its backdrop.
export const ANDROID_PARTS = [
  ...GLASS_PARTS.filter(part => part.name !== 'dock'),
  { name: 'quick-add', match: '.quick-add-options .quick-add-glass', options: { material: 'regular' } },
  { name: 'search', match: '.layout-phone .search-overlay .search-bar', options: { material: 'clear' } },
];

/** Controls that rise and follow the finger a little while held. */
export const PRESSABLE = ':is(.primary-button, .secondary-button, .danger-button, .sheet-close, .wide-button, .confirm-actions > button, [data-glass="header"])';
