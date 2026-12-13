import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import OwnerAccess from './OwnerAccess';
import { OwnerBrand, OwnerLandscape } from './OwnerIdentity';
import Icon from '../components/Icon';

export function AccessPanel({ stage, onRetry, onSignOut }) {
  return <main className="occ-gate-wrap">
    <div className="occ-access-panel">
      <div className="occ-illustration"><OwnerBrand /><OwnerLandscape mascot /></div>
      <section className="occ-gate">
        <span className="occ-secure"><Icon name="shield" size={18}/> Restricted access</span>
        {stage === 'signOutFailed' ? <>
          <h1>Sign out incomplete</h1>
          <p role="alert">Check your connection and try again before leaving this device.</p>
          <button className="occ-primary" onClick={onSignOut}>Retry sign out</button>
        </> : <OwnerAccess stage={stage} onRetry={onRetry} onSignOut={onSignOut} />}
      </section>
    </div>
    <a href="/" className="occ-return"><Icon name="back" size={16}/> Return to MOVO</a>
  </main>;
}

export default function OwnerSession({ children }) {
  const [access, setAccess] = useState({ stage: supabase ? 'checking' : 'unconfigured' });
  const generation = useRef(0);
  const currentToken = useRef(null);
  const accept = useCallback((session, event) => {
    const instance = ++generation.current;
    currentToken.current = session?.access_token;
    setAccess(current => {
      if (!session?.user?.id || !session.access_token) return { stage: 'email' };
      // Preserve edits during ordinary refreshes. A different login, even for
      // the same account, must start with a fresh server authorization check.
      const refresh = event === 'TOKEN_REFRESHED' && session.user.id === current.session?.user.id;
      return { session, instance: refresh ? current.instance : instance };
    });
  }, []);
  const retry = useCallback(async () => {
    const request = ++generation.current;
    setAccess({ stage: 'checking' });
    try {
      const { data, error } = await supabase.auth.getSession();
      if (request !== generation.current) return;
      if (error) throw error;
      accept(data.session);
    } catch {
      if (request === generation.current) setAccess({ stage: 'unavailable' });
    }
  }, [accept]);
  const signingOut = useRef(false);
  useEffect(() => {
    if (!supabase) return undefined;
    retry();
    // Supabase saves a fresh session and notifies subscribers after OTP and
    // MFA verification. Never replay the pre-challenge token on success.
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (signingOut.current && next) return;
      // Refocusing a tab can repeat SIGNED_IN without changing the session.
      if (['SIGNED_IN', 'INITIAL_SESSION'].includes(event) && next?.access_token && next.access_token === currentToken.current) return;
      if (event === 'SIGNED_OUT') signingOut.current = false;
      accept(next, event);
    });
    const unsubscribe = () => { generation.current++; data.subscription.unsubscribe(); };
    return unsubscribe;
  }, [accept, retry]);
  const signOut = async () => {
    const request = ++generation.current;
    signingOut.current = true;
    setAccess({ stage: 'checking' });
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
      if (request === generation.current) {
        signingOut.current = false;
        accept(null);
      }
    } catch {
      if (request === generation.current) setAccess({ stage: 'signOutFailed' });
    }
  };
  const deny = useCallback((session, stage) => {
    setAccess(current => current.session?.access_token === session.access_token
      ? { stage, account: session.user.id } : current);
  }, []);
  return access.session ? children(access.session, deny, signOut, access.instance) :
    <AccessPanel key={access.account} stage={access.stage} onRetry={retry} onSignOut={access.account || access.stage === 'signOutFailed' ? signOut : undefined}/>;
}
