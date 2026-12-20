import React, { useRef } from 'react';
import './Toggle.css';

// A controlled switch. Dragging is a preview only. The owner may still need to
// request a device permission or reject the change before checked can change.
export default function Toggle({ checked, onChange, label, disabled = false, reason, describedBy }) {
  const pointer = useRef(null);
  const suppressClick = useRef(false);
  const down = e => {
    if (disabled || e.button !== 0 || e.isPrimary === false || pointer.current) return;
    suppressClick.current = false;
    const button = e.currentTarget;
    const rtl = button.closest('[dir]')?.dir === 'rtl';
    pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY, rtl, checked };
    button.setPointerCapture?.(e.pointerId);
  };
  const progress = (p, x) => Math.min(1, Math.max(0,
    Number(p.checked) + (x - p.x) * (p.rtl ? -1 : 1) / 22));
  const move = e => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId || p.scroll || disabled) return;
    const dx = Math.abs(e.clientX - p.x), dy = Math.abs(e.clientY - p.y);
    if (!p.drag) {
      if (Math.max(dx, dy) < 5) return;
      suppressClick.current = true;
      if (dy > dx) { p.scroll = true; return; }
      p.drag = true;
      e.currentTarget.setAttribute('data-dragging', '');
    }
    e.currentTarget.style.setProperty('--toggle-position', progress(p, e.clientX));
  };
  const finish = e => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    pointer.current = null;
    e.currentTarget.removeAttribute('data-dragging');
    e.currentTarget.style.removeProperty('--toggle-position');
    if (e.type !== 'pointerup' || disabled || p.checked !== checked) {
      suppressClick.current = true;
      return;
    }
    const next = progress(p, e.clientX) >= .5;
    if (p.drag && next !== checked) onChange(next);
  };
  return <button type="button" role="switch" aria-checked={!!checked} aria-label={label}
    aria-describedby={describedBy || undefined} aria-disabled={disabled || undefined}
    disabled={disabled} title={disabled ? reason : undefined} data-no-edge-swipe=""
    className={`toggle${checked ? ' on' : ''}${disabled ? ' disabled' : ''}`}
    onPointerDown={down} onPointerMove={move} onPointerUp={finish}
    onPointerCancel={finish} onLostPointerCapture={finish}
    onClick={e => {
      // Browsers can dispatch a click after a completed slide. Assistive and
      // keyboard activations have no pointer sequence and always work.
      if (!disabled && !(e.detail && suppressClick.current)) onChange(!checked);
      suppressClick.current = false;
    }}>
    <span className="toggle-track" aria-hidden="true" />
  </button>;
}
