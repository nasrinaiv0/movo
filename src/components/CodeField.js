import React, { forwardRef } from 'react';
import './CodeField.css';

/**
 * An emailed one-time code, drawn as one box per digit. There is a single real field above the boxes, so typing,
 * paste and the phone's code autofill all work. `onChange` receives digits only.
 */
const CodeField = forwardRef(function CodeField({ inputRef, value, onChange, length = 6, maxLength = length, invalid = false, checking = false, ...input }, ref) {
  const slots = Math.max(length, value.length);
  const full = value.length >= length;
  return <span ref={ref} className={`auth-otp${invalid ? ' has-error' : ''}${checking ? ' is-checking' : ''}`}
    style={{ '--slots': slots, '--at': Math.min(value.length, slots - 1) }}>
    <input {...input} ref={inputRef} className="auth-code auth-otp-input" type="text" inputMode="numeric" autoComplete="one-time-code"
      maxLength={maxLength} value={value} onChange={event => onChange(event.target.value.replace(/\D/g, '').slice(0, maxLength))} />
    <span className="auth-otp-boxes" aria-hidden="true">
      {Array.from({ length: slots }, (_, i) => <span key={i} style={{ '--i': i }} className={`auth-otp-box${value[i] ? ' filled' : ''}`}>
        {value[i] ? <b key={value[i]}>{value[i]}</b> : null}
      </span>)}
      <i className={`auth-otp-glide${full ? ' is-done' : ''}`} />
    </span>
  </span>;
});

export default CodeField;
