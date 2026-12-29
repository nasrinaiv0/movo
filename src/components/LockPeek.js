import React from 'react';
import { ZodiacMascot } from './ZodiacMascots';
import './LockPeek.css';

// The same cast for every owner. No account details or interactive targets
// are exposed before verification.
export default React.memo(function LockPeek() {
  return <div className="lock-peek" aria-hidden="true">
    <ZodiacMascot sign="aries" />
    <ZodiacMascot sign="leo" />
    <ZodiacMascot sign="taurus" />
    <ZodiacMascot sign="pisces" />
  </div>;
});
