import React, { useId, useRef, useState } from 'react';
import { systemSwitch } from '../lib/systemSwitch';
import { useToggleSquash } from '../lib/toggleSquash';
import './Toggle.css';

const TRAVEL = 22; // px between off and on

// A tap is left to the browser. A sideways slide is a preview until the finger lifts, and scrolling is never a change.
function useSlide({ checked, disabled, onSlide, onEnd, onCommit }) {
  const pointer = useRef(null);
  const suppressClick = useRef(false);
  const progress = (p, x) => Math.min(1, Math.max(0,
    Number(p.checked) + (x - p.x) * (p.rtl ? -1 : 1) / TRAVEL));
  const down = e => {
    if (disabled || e.button !== 0 || e.isPrimary === false || pointer.current) return;
    suppressClick.current = false;
    const control = e.currentTarget;
    const rtl = control.closest('[dir]')?.dir === 'rtl';
    pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY, rtl, checked };
    control.setPointerCapture?.(e.pointerId);
  };
  const move = e => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId || p.scroll || disabled) return;
    const dx = Math.abs(e.clientX - p.x), dy = Math.abs(e.clientY - p.y);
    if (!p.drag) {
      if (Math.max(dx, dy) < 5) return;
      suppressClick.current = true;
      if (dy > dx) { p.scroll = true; return; }
      p.drag = true;
    }
    onSlide(e.currentTarget, progress(p, e.clientX));
  };
  const finish = e => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    pointer.current = null;
    onEnd(e.currentTarget);
    if (e.type !== 'pointerup' || disabled || p.checked !== checked) {
      suppressClick.current = true;
      return;
    }
    const next = progress(p, e.clientX) >= .5;
    if (p.drag && next !== checked) onCommit(next);
  };
  return {
    handlers: {
      onPointerDown: down, onPointerMove: move, onPointerUp: finish, onPointerCancel: finish, onLostPointerCapture: finish,
    },
    // Browsers can dispatch a click after a completed slide. Assistive and
    // keyboard activations have no pointer sequence and always work.
    endsSlide: e => {
      const ends = !!e.detail && suppressClick.current;
      suppressClick.current = false;
      return ends;
    },
  };
}

function DrawnToggle({ id, checked, onChange, label, disabled, reason, describedBy }) {
  const track = useToggleSquash(!!checked);
  const slide = useSlide({ checked, disabled, onCommit: onChange,
    onSlide: (button, position) => {
      button.setAttribute('data-dragging', '');
      button.dataset.iosPreview = String(position >= .5);
      button.style.setProperty('--toggle-position', position);
    },
    onEnd: button => {
      button.removeAttribute('data-dragging');
      delete button.dataset.iosPreview;
      button.style.removeProperty('--toggle-position');
    } });
  return <button id={id} type="button" role="switch" data-ios-switch={!!checked} aria-checked={!!checked} aria-label={label}
    aria-describedby={describedBy || undefined} aria-disabled={disabled || undefined}
    disabled={disabled} title={disabled ? reason : undefined} data-no-edge-swipe=""
    className={`toggle${checked ? ' on' : ''}${disabled ? ' disabled' : ''}`} {...slide.handlers}
    onClick={e => { if (!slide.endsSlide(e) && !disabled) onChange(!checked); }}>
    <span className="toggle-track" ref={track} aria-hidden="true" />
  </button>;
}

// iOS draws, animates and gives the tap feedback. The label around it takes the touch: WebKit's own touch handling
// changes a switch whenever a finger lifts, even after scrolling. Pressing the label is what makes iOS animate.
function SystemToggle({ id, checked, onChange, label, disabled, reason, describedBy, size }) {
  const [preview, setPreview] = useState(null);
  const sliding = useRef(false);
  const shown = preview ?? !!checked;
  const slide = useSlide({ checked, disabled, onCommit: onChange,
    onSlide: (area, position) => {
      if ((position >= .5) === shown) return;
      sliding.current = true;
      area.click();
      sliding.current = false;
    },
    onEnd: () => setPreview(null) });
  return <label className="toggle toggle-system" data-ios-switch={shown} title={disabled ? reason : undefined} data-no-edge-swipe="" {...slide.handlers}
    onClick={e => { if (!sliding.current && e.target === e.currentTarget && slide.endsSlide(e)) e.preventDefault(); }}>
    <input id={id} type="checkbox" switch="" role="switch" aria-label={label} aria-describedby={describedBy || undefined}
      checked={shown} disabled={disabled} style={size}
      onChange={e => (sliding.current ? setPreview : onChange)(e.target.checked)} />
  </label>;
}

// A controlled switch. The owner may still need to request a device permission
// or reject the change before checked can change.
export default function Toggle({ checked, disabled = false, ...props }) {
  const size = systemSwitch();
  return size ? <SystemToggle {...props} checked={checked} disabled={disabled} size={size} />
    : <DrawnToggle {...props} checked={checked} disabled={disabled} />;
}

// A system switch has its own touch label. Connect the caption by ID, as in
// WidgetSwitch, so tapping either label activates the controlled input once.
export function ToggleRow({ className = 'setting-switch', caption, label, ...props }) {
  const id = useId();
  return <div className={className}>
    <label htmlFor={id}>{caption ?? label}</label>
    <Toggle {...props} id={id} label={label} />
  </div>;
}
