import React from 'react';

const ERRORS={
  play_version_floor_missing:'Set the verified historical maximum (MOVO_PLAY_VERSION_FLOOR) in the release configuration.',
  play_version_timestamp_missing:'Set the verified Unix timestamp (MOVO_PLAY_VERSION_VERIFIED_AT).',
  play_version_baseline_stale:'Verify the full Play upload and reservation history again. Evidence must be less than 24 hours old.',
  play_verification_mode_invalid:'Check the verification mode and configuration: manual or edit.',
  play_edit_id_missing:'Configure the dedicated administrator-provided Google Play edit ID.',
  play_verifier_credentials_invalid:'Configure the dedicated Play verifier identity on the server. Never enter credentials here.',
  play_verifier_auth_failed:'Google Play authentication failed. Ask the release administrator to check the dedicated identity and permissions.',
  play_snapshot_unavailable:'Google Play snapshot could not be verified. Check access, edit expiry, and complete version history; no fallback was used.',
  version_reservations_unavailable:'Private version reservations are unavailable. No version can be allocated.',
  play_version_code_exhausted:'The Android versionCode limit has been reached.',
  recent_totp_required:'Complete a fresh owner TOTP challenge, then try again.',
  dispatch_disabled:'Build dispatch is disabled by the release administrator.',
  release_parameters_changed_prepare_again:'Release parameters changed. Calculate and approve the new parameters before requesting a build.',
};
export function releaseErrorMessage(code){
  return Object.prototype.hasOwnProperty.call(ERRORS,code)?ERRORS[code]:code;
}
export default function PlayReleasePreflight({configuration,result,busy,onCheck}){
  const plan=result?.plan;
  const error=configuration?.error||result?.error;
  const mode=configuration?.mode==='edit'?'Google Play snapshot + historical floor':configuration?.mode==='manual'?'Administrator-verified historical floor':'Release configuration has not been checked.';
  return <section className="occ-brand-selection occ-play-preflight" aria-labelledby="occ-play-preflight-title">
    <h3 id="occ-play-preflight-title">Google Play version preflight</h3>
    <p>{mode}</p>
    <div role={error?'alert':'status'} aria-live={error?'assertive':'polite'}>
      {error?<><strong>Blocked</strong><p>{releaseErrorMessage(error)}</p></>:plan?<><strong>Version check passed · not release approval</strong>
        <dl className="occ-play-version-details">
          <div><dt>Effective floor</dt><dd>{plan.playFloor}</dd></div>
          <div><dt>Next available code</dt><dd>{plan.versionCode}</dd></div>
          {plan.verification==='edit'&&<><div><dt>Historical floor</dt><dd>{plan.historicalFloor}</dd></div><div><dt>Observed edit maximum</dt><dd>{plan.observedFloor}</dd></div></>}
        </dl>
        <p>Evidence checked: {new Date(plan.verifiedAt*1000).toLocaleString()}. The number is not reserved until an approved build request.</p>
      </>:<p>{configuration?.configured?'Configured · run a fresh check before requesting a build.':'Not verified. Check release configuration.'}</p>}
    </div>
    <button type="button" className="occ-small-button" disabled={busy} onClick={onCheck}>Check Android release version</button>
    <p>Read-only check. No Play edit creation, signing, upload, or publication. Protected GitHub approval and compliance evidence remain required.</p>
    <a href="https://github.com/nasrinaiv0/movo/settings/environments" target="_blank" rel="noreferrer">Release environment settings</a>
  </section>;
}
