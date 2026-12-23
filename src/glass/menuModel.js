// The dropdown behind every plain <select> on the web and Android: what it lists, where it opens and how a choice is
// handed back. The <select> itself stays in charge of its value, name, validation and keyboard use.

const GAP = 6, EDGE = 12, MIN_WIDTH = 200, MAX_WIDTH = 340, MAX_HEIGHT = 420;

/** iPhone and iPad browsers already open Apple's own menu for a <select>. */
export function hasAppleMenus(nav = typeof navigator === 'undefined' ? {} : navigator) {
  return /iP(hone|ad|od)/.test(nav.userAgent || '') || (/Mac/.test(nav.userAgent || '') && nav.maxTouchPoints > 1);
}

/** The <select> an event should open the menu for, or null when the browser's own behaviour should stay. */
export function selectFor(event) {
  const select = event.button === 0 && !event.defaultPrevented ? event.target.closest?.('select') : null;
  return select && !select.disabled && !select.multiple && select.size <= 1 && !select.closest('fieldset:disabled') ? select : null;
}

/** Headings and options in order. `index` is the option's place in the <select>. */
export function menuItems(select) {
  const items = [];
  let group = null;
  [...select.options].forEach((option, index) => {
    const parent = option.parentElement.matches('optgroup') ? option.parentElement : null;
    if (option.hidden || parent?.hidden) return;
    if (parent && parent !== group) items.push({ heading: parent.label });
    group = parent;
    items.push({ index, label: option.label || option.text, selected: option.selected, disabled: option.disabled || Boolean(parent?.disabled) });
  });
  return items;
}

/** Under the field when it fits there, otherwise on the roomier side, always inside the visible screen. */
export function placeMenu(box, wanted, view) {
  const width = Math.min(Math.max(box.width, MIN_WIDTH), MAX_WIDTH, view.width - 2 * EDGE);
  const under = view.top + view.height - EDGE - (box.bottom + GAP), over = box.top - GAP - (view.top + EDGE);
  const height = Math.min(wanted, MAX_HEIGHT, Math.max(under, over));
  const below = under >= height || under >= over;
  const fromEnd = box.left + box.width / 2 > view.width / 2;
  const left = Math.min(Math.max(fromEnd ? box.right - width : box.left, EDGE), view.width - EDGE - width);
  return { left, top: below ? box.bottom + GAP : box.top - GAP - height, width, height, origin: `${fromEnd ? 'right' : 'left'} ${below ? 'top' : 'bottom'}` };
}

/** Sets the choice the way a person would, so the screen's own change handler runs. */
export function choose(select, index) {
  if (index === select.selectedIndex) return;
  select.selectedIndex = index;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

/** The next option for a key, skipping headings and disabled options; null when the key means nothing here. */
export function nextItem(items, at, key) {
  const usable = items.map((item, i) => (item.heading === undefined && !item.disabled ? i : -1)).filter(i => i >= 0);
  const place = usable.indexOf(at);
  if (key === 'ArrowDown') return usable[Math.min(place + 1, usable.length - 1)] ?? null;
  if (key === 'ArrowUp') return usable[place < 0 ? usable.length - 1 : Math.max(place - 1, 0)] ?? null;
  if (key === 'Home') return usable[0] ?? null;
  if (key === 'End') return usable[usable.length - 1] ?? null;
  if (key.length !== 1 || key === ' ') return null;
  const starts = i => items[i].label.toLocaleLowerCase().startsWith(key.toLocaleLowerCase());
  return usable.slice(place + 1).find(starts) ?? usable.find(starts) ?? null;
}
