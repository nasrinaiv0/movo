// Keeps the page behind an open sheet from scrolling. Sheets can stack (a picker over a form), so the lock is
// counted: the page scrolls again only when the last sheet closes. A class on <html> does the work in CSS
// (`html.movo-scroll-locked`), which leaves the page's scroll position untouched. MOVO hides the page scrollbar
// (`public/scrollbars.css`), so locking never shifts the layout sideways.
export const SCROLL_LOCK_CLASS = 'movo-scroll-locked';

let holders = 0;

export function lockPageScroll() {
  if (typeof document === 'undefined') return () => {};
  holders += 1;
  document.documentElement.classList.add(SCROLL_LOCK_CLASS);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders = Math.max(0, holders - 1);
    if (!holders) document.documentElement.classList.remove(SCROLL_LOCK_CLASS);
  };
}
