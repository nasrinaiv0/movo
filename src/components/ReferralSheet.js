import React, { useEffect, useState } from 'react';
import Icon from './Icon';
import ReferralWithdrawal from './ReferralWithdrawal';
import MovoQrCode from './MovoQrCode';
import { Sheet } from './ui';
import { t as tr } from '../lib/i18n';
import { isNativeApp, nativePlatform } from '../lib/platform';
import { formatDate } from '../lib/format';
import { useConfirm } from './ConfirmDialog';
import {
  PENDING_REFERRAL_EVENT, REFERRAL_REWARDS, activateNativeReferral, claimReferralCode, claimRewardCode, clearPendingReferralCode, downloadUrl, getReferralStatus,
  normalizeReferralCode, pendingReferralCode, redeemReferralPoints,
} from '../lib/referrals';

const PLATFORMS = [
  { id: 'ios', label: 'iOS', store: 'App Store' },
  { id: 'android', label: 'Android', store: 'Google Play' },
];
const CLAIM_MESSAGES = {
  invalid_referral_code: 'That code was not found. Check it and try again.',
  own_referral_code: 'That is your own code. Share it with a friend instead.',
  already_referred: 'This account already uses a friend’s code.',
  account_not_new: 'A friend’s code can be added within 7 days of creating your account.',
  already_purchased: 'A friend’s code cannot be added after buying a plan.',
  too_many_attempts: 'Too many tries. Try the code again in an hour.',
  verified_account_required: 'Verify your email address first, then add the code.',
};

const REWARD_CODE_MESSAGES = {
  invalid_reward_code: 'This referral code is unavailable. Check the code and try again.',
  referral_code_already_used: 'Referral code already used.',
  account_erasure_pending: 'This referral code is unavailable. Check the code and try again.',
  too_many_attempts: CLAIM_MESSAGES.too_many_attempts,
  verified_account_required: CLAIM_MESSAGES.verified_account_required,
};
const longDate = value => formatDate(value, { year: 'numeric', month: 'short', day: 'numeric' });
/* The last referral status per signed-in account, kept in memory for this app session only, so reopening the sheet
   shows the previous numbers at once while they refresh. Keyed by account id, so another account never sees it. */
const statusCache = new Map();
export const clearReferralStatusCache = () => statusCache.clear();
/* A value that is still loading: a static block the size of the number, so nothing moves when it arrives. */
const Pending = () => <span className="referral-value-pending" aria-hidden="true" />;

export default function ReferralSheet(props) {
  return <ReferralSheetContent key={props.session?.user?.id || 'guest'} {...props}/>;
}
function ReferralSheetContent({ session, entitlement, onClose, onSignIn, notify, onPlanChanged }) {
  const signedIn = Boolean(session?.user?.id && session?.access_token);
  const userId = session?.user?.id || '';
  const [status, setStatus] = useState(() => (signedIn ? statusCache.get(userId) || null : null));
  useEffect(() => { if (signedIn && status) statusCache.set(userId, status); }, [signedIn, userId, status]);
  const [claim, setClaim] = useState(() => pendingReferralCode());
  useEffect(() => {
    const fill = (event) => setClaim(current => current || event.detail || '');
    window.addEventListener(PENDING_REFERRAL_EVENT, fill);
    return () => window.removeEventListener(PENDING_REFERRAL_EVENT, fill);
  }, []);
  const [notice, setNotice] = useState('');
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const [reload, setReload] = useState(0);
  const [rewardFeedback, setRewardFeedback] = useState(null);
  const [claimingReward, setClaimingReward] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const confirm = useConfirm();
  useEffect(() => {
    let active = true;
    if (!signedIn) return undefined;
    setStatusError(false);
    getReferralStatus(session).then(data => { if (active) setStatus(data); }).catch(() => { if (active) { setStatus(null); setStatusError(true); } });
    return () => { active = false; };
  }, [session?.user?.id, session?.access_token, signedIn, reload]);

  const code = (signedIn && (status?.referralCode || entitlement?.referralCode)) || '';
  // Until the first answer arrives, the sheet is laid out as it will be (points on), with only the values pending.
  const loading = signedIn && !status && !statusError;
  const pointsOn = Boolean(status?.pointsEnabled);
  const showPoints = pointsOn || loading;
  const canRedeem = nativePlatform() !== 'ios';
  const points = Number(status?.points) || 0;
  const rewardCodeValid = /^MOVO-[A-Z2-7]{16}$/.test(claim.trim());
  const canClaimReward = Boolean(pointsOn && canRedeem && status?.rewardCodesEnabled && !status?.referralCodeUsed);
  const canClaimFriend = Boolean(status?.canClaim);
  const canSubmitCode = (canClaimFriend && Boolean(normalizeReferralCode(claim))) || (canClaimReward && rewardCodeValid);
  const shareText = () => [
    tr('Join me on MOVO. Use my referral code {code} after you sign in.', { code }),
    ...PLATFORMS.map(p => `${p.label}: ${downloadUrl(p.id, code)}`),
  ].join('\n');

  async function copy() {
    if (!code) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable');
      await navigator.clipboard.writeText(code);
      setNotice(tr('Code copied.'));
    } catch { setNotice(tr('Copy is not available here. Select the code to copy it.')); }
  }
  async function share() {
    if (!code) return;
    try {
      if (navigator.share) await navigator.share({ title: 'MOVO', text: shareText() });
      else await copy();
    } catch (error) {
      if (error?.name !== 'AbortError') setNotice(tr('Sharing is not available here. Copy your code instead.'));
    }
  }
  async function verifySignup() {
    setVerifying(true);
    try {
      const verified = await activateNativeReferral(session);
      const current = await getReferralStatus(session);
      setStatus(current);
      if (!verified && current.pendingNativeProof) setNotice(tr('Could not verify the referral right now. Try again in MOVO.'));
      if (verified && !current.pendingNativeProof && !current.pendingReview) setNotice(tr('Referral verified. Your signup points are available.'));
    } catch {
      setNotice(tr('Could not verify the referral right now. Try again in MOVO.'));
    } finally { setVerifying(false); }
  }

  async function addCode() {
    const entered = normalizeReferralCode(claim);
    if (busy || claimingReward || !entered || !signedIn || !canClaimFriend) return;
    setBusy(true); setNotice('');
    try {
      await claimReferralCode(session, entered);
      if (pendingReferralCode() === entered) clearPendingReferralCode();
      setClaim('');
      setStatus(await getReferralStatus(session).catch(() => status));
      notify?.(tr('Friend’s code added.'));
      setNotice(tr('Code added. Thanks for joining through a friend.'));
      if (pointsOn && isNativeApp()) await verifySignup();
    } catch (error) {
      setNotice(tr(CLAIM_MESSAGES[error?.code] || 'Could not add the code. Check your connection and try again.'));
    } finally { setBusy(false); }
  }

  async function addRewardCode(event) {
    event.preventDefault();
    if (!signedIn || !canRedeem || !canClaimReward || busy || verifying || claimingReward || !rewardCodeValid) return;
    setClaimingReward(true);
    setRewardFeedback(null);
    try {
      const result = await claimRewardCode(session, claim.trim());
      setStatus(current => current && ({ ...current, points: result.points, referralCodeUsed:true }));
      setClaim('');
      setRewardFeedback({
        success: true,
        text: result.alreadyClaimed
          ? tr('Referral code already used.')
          : tr('+{n} points added', { n: result.pointsAdded.toLocaleString() }),
      });
    } catch (error) {
      if(error?.code==='referral_code_already_used') setStatus(current=>current&&({...current,referralCodeUsed:true}));
      setRewardFeedback({
        success: false,
        text: tr(REWARD_CODE_MESSAGES[error?.code] || 'Could not add the code. Check your connection and try again.'),
      });
    } finally { setClaimingReward(false); }
  }

  async function usePoints(reward) {
    if (busy || claimingReward || !signedIn || !canRedeem || status?.storePlanActive || points < reward.points) return;
    setBusy(true); setNotice('');
    try {
      const label = tr('Redeem points');
      if (!(await confirm({
        title: tr('Redeem one month of {plan}?', { plan: reward.name }),
        icon: 'gift', confirmLabel: label,
        message: tr('Use {n} points for 1 month of {plan}. The reward starts after any current MOVO access ends and does not renew.', { n: reward.points, plan: reward.name }),
        detail: tr('Used points cannot be returned.'),
      }))) return;
      const result = await redeemReferralPoints(session, reward.tier);
      setStatus(current => current && ({ ...current, points: result.points, [reward.tier === 'pro' ? 'pointsProUntil' : 'pointsProPlusUntil']: result.expiresAt }));
      onPlanChanged?.();
      setNotice(tr('1 month of {plan} added. It runs from {start} to {end}.', {
        plan: reward.name, start: longDate(result.startsAt), end: longDate(result.expiresAt),
      }));
    } catch (error) {
      const messages = {
        not_enough_points: 'Your balance is too low for this reward.',
        store_plan_active: 'You can use points after your current store subscription ends.',
      };
      setNotice(tr(messages[error?.code] || 'Could not use your points. Try again.'));
    } finally { setBusy(false); }
  }

  if (redeemOpen) return <Sheet key="redeem" title={tr('Redeem points')} className="referral-sheet referral-v2-redeem-sheet" onClose={()=>setRedeemOpen(false)} center>
    <div className="referral-v2-options">
      <div className="referral-v2-balance"><small>{tr('Referral points')}</small><strong>{points.toLocaleString()}</strong></div>
      {REFERRAL_REWARDS.map(reward=> <button type="button" className="referral-v2-option" key={reward.tier} disabled={!canRedeem || busy || claimingReward || status?.storePlanActive || points<reward.points} onClick={()=>usePoints(reward)}>
        <span className="referral-v2-option-icon"><Icon name="gift" size={20}/></span><span><strong>{tr(reward.name)}</strong><small>{tr('{n} points = 1 month of {plan}',{n:reward.points,plan:reward.name})}</small></span><Icon name="chevron" size={18}/>
      </button>)}
      {!canRedeem && <p className="referral-note">{tr('Direct point redemption is available on Android and web.')}</p>}
      {canRedeem && status?.storePlanActive && <p className="referral-note">{tr('You can use points after your current store subscription ends.')}</p>}
      <ReferralWithdrawal session={session} points={points} enabled={Boolean(canRedeem && status?.withdrawalsEnabled)} onBalance={value=>setStatus(current=>current && ({...current,points:value}))} />
      {notice && <p className="referral-note referral-notice" role="status">{notice}</p>}
    </div>
  </Sheet>;

  return <Sheet key="refer" title={tr('Refer MOVO')} className="referral-sheet" label={tr('Refer MOVO')} onClose={onClose}>
    <div className="referral-content">
      {signedIn ? <section className="referral-code-card" aria-label={tr('Your referral code')}>
        <small>{tr('Your referral code')}</small>
        {code || loading ? <>
          <strong className="referral-code" aria-live="polite" aria-busy={!code}>{code || <Pending />}</strong>
          <div className="referral-actions">
            <button type="button" onClick={copy} disabled={!code}><Icon name="copy" size={16} />{tr('Copy')}</button>
            <button type="button" className="primary-button" onClick={share} disabled={!code}><Icon name="send" size={16} />{tr('Share')}</button>
          </div>
        </> : <p className="referral-note">{tr('Your code appears when you are online.')}</p>}
      </section> : <section className="referral-code-card referral-signed-out">
        <p className="referral-note">{tr('Sign in to get your referral code.')}</p>
        <button type="button" className="primary-button" onClick={onSignIn}>{tr('Sign in')}</button>
      </section>}

      {signedIn && showPoints && <div className="referral-stats" aria-label={tr('Referral points')} aria-busy={loading}>
        <span><strong>{loading ? <Pending /> : Number(status.points || 0).toLocaleString()}</strong><small>{tr('Points')}</small></span>
        <span><strong>{loading ? <Pending /> : Number(status.referredUsers || 0)}</strong><small>{tr('Friends joined')}</small></span>
        <span><strong>{loading ? <Pending /> : Number(status.paidUpgrades || 0)}</strong><small>{tr('Friends subscribed')}</small></span>
      </div>}
      {signedIn && showPoints && <button type="button" className="primary-button referral-v2-redeem-button" disabled={loading} onClick={()=>{setNotice('');setRedeemOpen(true);}}>{tr('Redeem points')}</button>}
      {signedIn && !pointsOn && (status || statusError) && <div className="referral-v2-availability" role="status">
        <span>{tr('Referral points are temporarily unavailable.')}</span>
        {statusError && <button type="button" onClick={()=>setReload(n=>n+1)}>{tr('Try again')}</button>}
      </div>}
      {signedIn && (canClaimFriend || canClaimReward) && <form className="referral-claim referral-reward-code" onSubmit={event=>{event.preventDefault();if(rewardCodeValid && canClaimReward) addRewardCode(event);else if(canClaimFriend) addCode();}}>
        <label htmlFor={canClaimFriend?'movo-redeem-code':'movo-reward-code'}>{tr('Referral code')}</label>
        <div className="referral-redeem">
          <input id={canClaimFriend?'movo-redeem-code':'movo-reward-code'} value={claim} maxLength={canClaimReward?64:8} dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false} disabled={busy||claimingReward}
            onChange={event=>{setClaim(event.target.value.toUpperCase());setRewardFeedback(null);}}/>
          <button type="submit" disabled={busy||verifying||claimingReward||!canSubmitCode}>{busy||claimingReward?tr('Adding…'):tr('Add')}</button>
        </div>
      </form>}
      {rewardFeedback && <p className="referral-reward-feedback" data-success={rewardFeedback.success} role="status">{rewardFeedback.text}</p>}
      {signedIn && status?.referralCodeUsed && !rewardFeedback && <p className="referral-note" role="status">{tr('Referral code already used.')}</p>}
      {signedIn && showPoints && !canRedeem && <p className="referral-note">{tr('Direct point redemption is available on Android and web.')}</p>}
      {showPoints && <p className="referral-note">{tr('New members earn 20 points after adding a referral code and verifying in the MOVO app, plus 100 after their first confirmed paid subscription. Free trials do not earn the 100 points.')}</p>}
      {pointsOn && Number(status.pendingReview || 0) > 0 && <p className="referral-note">{tr('Some referrals are waiting for a security review.')}</p>}

      <section className="referral-download" aria-label={tr('Download MOVO')}>
        <h3>{tr('Download MOVO')}</h3>
        <div className="referral-qr-row">
          {PLATFORMS.map(p => <figure className="referral-qr" key={p.id}>
            <MovoQrCode buttonClassName="referral-qr-code" value={downloadUrl(p.id, code)} size={112}
              title={tr('QR code to get MOVO on {platform}', { platform: p.label })} />
            <figcaption><strong>{p.label}</strong><small>{p.store}</small></figcaption>
          </figure>)}
        </div>
        <p className="referral-note">{code ? tr('Scan with the phone’s camera to get MOVO. Friends can add your code after signing in.') : tr('Scan with the phone’s camera to get MOVO.')}</p>
      </section>

      {signedIn && status?.pendingNativeProof && pointsOn && (isNativeApp()
        ? <div className="referral-points-redeem">
          <span><small>{tr('Verify your referral in MOVO to claim your signup points.')}</small></span>
          <button type="button" disabled={busy || verifying || claimingReward} onClick={verifySignup}>{verifying ? tr('Verifying…') : tr('Verify referral')}</button>
        </div>
        : <p className="referral-note">{tr('Open MOVO on your phone to confirm the referral.')}</p>)}
      {notice && <p className="referral-note referral-notice" role="status">{notice}</p>}
    </div>
  </Sheet>;
}
