// Keeps the page behind an open sheet from scrolling. Sheets can stack (a picker over a form), so the lock is
// counted: the page scrolls again only when the last sheet closes. A class on <html> does the work in CSS
// (`html.movo-scroll-locked`), which leaves the page's scroll position untouched.
export const SCROLL_LOCK_CLASS = 'movo-scroll-locked';
// Where the page shows a classic scrollbar (desktop browsers), its space stays reserved so nothing shifts sideways.
export const SCROLL_GUTTER_CLASS = 'movo-scroll-gutter';

let holders = 0;

export function lockPageScroll() {
  if (typeof document === 'undefined') return () => {};
  const html = document.documentElement;
  if (!holders && typeof window !== 'undefined' && window.innerWidth - html.clientWidth > 0) html.classList.add(SCROLL_GUTTER_CLASS);
  holders += 1;
  html.classList.add(SCROLL_LOCK_CLASS);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders = Math.max(0, holders - 1);
    if (!holders) document.documentElement.classList.remove(SCROLL_LOCK_CLASS, SCROLL_GUTTER_CLASS);
  };
}
