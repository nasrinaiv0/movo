import React from 'react';
import AriesMascot from './AriesMascot';
import { ChristmasBonnetContext } from './ChristmasBonnet';
import './LockPeek.css';

// Keep the lock independent of the signed-in owner's theme and mascot.
export default React.memo(function LockPeek() {
  return <div className="lock-peek" aria-hidden="true">
    <ChristmasBonnetContext.Provider value={false}>
      <AriesMascot state="focused" size="100%" animated={false} />
    </ChristmasBonnetContext.Provider>
  </div>;
});
