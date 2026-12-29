import React from 'react';
import AriesMascot from './AriesMascot';
import { ChristmasBonnetContext } from './ChristmasBonnet';
import './LockMascot.css';

// Keep the lock independent of the signed-in owner's theme and mascot.
export default React.memo(function LockMascot() {
  return <div className="lock-mascot" aria-hidden="true">
    <ChristmasBonnetContext.Provider value={false}>
      <AriesMascot state="focused" size="100%" animated={false} />
    </ChristmasBonnetContext.Provider>
  </div>;
});
