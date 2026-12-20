"""Summarize only public run facts, including partial and failed deliveries."""
import json
import os
from signing import COMBINED, PHONE_ONLY


def summary(env):
    target = env.get('MOVO_BUILD_TARGET', COMBINED)
    if target not in (COMBINED, PHONE_ONLY):
        target = 'Invalid target'
    run = f"https://github.com/nasrinaiv0/movo/actions/runs/{env['GITHUB_RUN_ID']}"
    artifact = env.get('ARTIFACT')
    requested = env.get('UPLOAD_REQUESTED') == 'true'
    accepted = requested and env.get('ACCEPTED') == 'true' and env.get('DELIVERY') == 'success'
    delivery = 'Disabled'
    if requested:
        delivery = 'Accepted by Apple. Processing and review remain separate.' if accepted else (
            'Failed or unconfirmed. Check deliveries before retrying.' if env.get('DELIVERY') == 'failure' else 'No confirmed delivery')
        if env.get('APP_ID'):
            delivery += f" [TestFlight](https://appstoreconnect.apple.com/apps/{env['APP_ID']}/testflight/ios)"
    failed = [name for name, step in json.loads(env['STEPS_JSON']).items()
              if step.get('outcome') in ('failure', 'cancelled')]
    success = env['STATUS'] == 'success' and artifact and (accepted or not requested)
    held = requested and env.get('DELIVERY') == 'held' and artifact and env['STATUS'] == 'success'
    heading = f"## MOVO Apple release · {env['STATUS']}"
    blockers = ', '.join(failed) or 'incomplete run'
    if held:
        heading = '## MOVO Apple release · IPA ready · Upload held'
        delivery = 'Upload held. No upload was attempted. The signed IPA is available for download.'
        blockers = 'store reviews for upload'
        action = 'Resolve the store records in this summary before requesting upload on a fresh run.'
    elif requested and env.get('DELIVERY') == 'pending' and artifact and env['STATUS'] == 'success':
        success = True
        delivery = 'Prepared. Upload requested. See the TestFlight job for the final outcome.'
        action = 'Check the TestFlight job for Apple acceptance before starting another upload.'
    elif success:
        action = ('Check processing, encryption questions and internal testers in TestFlight.' if accepted
                  else 'Extract MOVO.ipa within seven days and verify MOVO.ipa.sha256. When authorized, deliver the IPA with [Transporter on a Mac](https://apps.apple.com/app/transporter/id1450874784).')
    else:
        action = 'Review the failed step and blockers above, correct the issue and dispatch reviewed main again.'
        if requested and env.get('DELIVERY') in ('failure', 'cancelled'):
            action = 'Check App Store Connect delivery history before starting a new run.'
    return '\n'.join([
        heading,
        f"- Build target — {target}",
        f"- [Workflow run]({run}) · [Source](https://github.com/nasrinaiv0/movo/commit/{env['GITHUB_SHA']}) `{env['GITHUB_SHA']}`",
        f"- Version {env.get('VERSION') or 'unavailable'} · Build {env.get('NUMBER') or 'unallocated'}",
        f"- Archive, signing and IPA verification — {env['SIGNING']}",
        f"- Assets and native configuration — {env['ASSETS']} · Review store declarations and applicable rights before upload.",
        '- IPA — ' + (f'[Download MOVO-iOS-Signed-IPA]({artifact})' if artifact else 'unavailable'),
        '- TestFlight — ' + delivery,
        '- Blockers — ' + ('none for this operation' if success else blockers),
        '- Next — ' + action,
        '- Public submission remains separate. Signed device, live backend and purchase lifecycle evidence are still required.',
        f"- [Owner guide](https://github.com/nasrinaiv0/movo/blob/{env['GITHUB_SHA']}/docs/app-store/GITHUB_IPA_RELEASE.md)",
    ])


if __name__ == '__main__':
    print(summary(os.environ))
