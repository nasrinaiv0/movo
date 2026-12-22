import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { Sheet } from './ui';
import { hasBackLayer } from '../lib/backNavigation';
import { SCROLL_LOCK_CLASS } from '../lib/scrollLock';

let host, root, close;
const show = column => act(() => root.render(<Sheet title="Lunch" center column={column} onClose={close}><input aria-label="Note" /></Sheet>));
const locked = () => document.documentElement.classList.contains(SCROLL_LOCK_CLASS) || document.body.classList.contains(SCROLL_LOCK_CLASS);

beforeEach(() => {
  document.body.innerHTML = '<div class="movo-app"><button id="row">Lunch</button></div><div id="host"></div>';
  host = document.getElementById('host'); root = createRoot(host); close = jest.fn();
  document.getElementById('row').focus();
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ''; });

test('as a column the detail leaves the list usable', () => {
  show(true);
  const detail = document.querySelector('.detail-column > .sheet');
  expect(detail.getAttribute('role')).toBe('region');
  expect(detail.getAttribute('aria-label')).toBe('Lunch');
  expect(document.querySelector('[aria-modal], .sheet-backdrop, .sheet-close, .sheet-handle')).toBeNull();
  expect(document.activeElement.id).toBe('row');
  expect(hasBackLayer()).toBe(false);
  expect(locked()).toBe(false);
  act(() => { document.querySelector('.detail-column').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
  expect(close).not.toHaveBeenCalled();
});

test('folding and unfolding keep the same element and what was typed', () => {
  show(true);
  const detail = document.querySelector('.sheet'); const note = document.querySelector('input');
  note.value = 'half a sentence';
  show(false);
  expect(document.querySelector('.sheet')).toBe(detail);
  expect(document.querySelector('input')).toBe(note);
  expect(detail.getAttribute('aria-modal')).toBe('true');
  expect(detail.contains(document.activeElement)).toBe(true);
  expect(hasBackLayer()).toBe(true);
  expect(locked()).toBe(true);
  show(true);
  expect(document.querySelector('.sheet')).toBe(detail);
  expect(note.value).toBe('half a sentence');
  expect(detail.hasAttribute('aria-modal')).toBe(false);
  expect(hasBackLayer()).toBe(false);
  expect(locked()).toBe(false);
});
