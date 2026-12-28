"""Summarize only public run facts, including partial and failed deliveries."""
import json
import os
from signing import COMBINED, PHONE_ONLY, PRODUCTION


def summary(env):
    target = env.get('MOVO_BUILD_TARGET', COMBINED)
    if target not in (COMBINED, PHONE_ONLY):
        target = 'Invalid target'
    if env.get('MOVO_INCLUDE_WIDGETS') == 'true':
        target += ' with Home Screen widgets'
    run = f"https://github.com/nasrinaiv0/movo/actions/runs/{env['GITHUB_RUN_ID']}"
    artifact = env.get('ARTIFACT')
    requested = env.get('UPLOAD_REQUESTED') == 'true'
    production = env.get('MOVO_DISTRIBUTION') == PRODUCTION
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
    heading = f"## MOVO Apple release · {env['STATUS']}"
    if artifact and env['SIGNING'] == 'success' and env['ASSETS'] == 'success':
        logo = (f"https://raw.githubusercontent.com/nasrinaiv0/movo/{env['GITHUB_SHA']}/"
                "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png")
        heading += f'\n\n<img src="{logo}" width="72" height="72" alt="MOVO source app icon">\n'
    blockers = ', '.join(failed) or 'incomplete run'
    if requested and env.get('DELIVERY') == 'pending' and artifact and env['STATUS'] == 'success':
        success = True
        audience = 'App Store production' if production else 'TestFlight Internal Only'
        delivery = f'Prepared for {audience}. Upload requested. See the delivery job for the final outcome.'
        action = 'Check the delivery job for Apple acceptance before starting another upload.'
    elif success:
        action = ('Check processing, the build audience and encryption questions in App Store Connect.' if accepted
                  else 'Extract MOVO.ipa within seven days and verify MOVO.ipa.sha256. For delivery, select the intended distribution in a fresh run.')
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
        f"- Assets and native configuration — {env['ASSETS']} · Review store declarations and applicable rights before public distribution.",
        '- IPA — ' + (f'[Download MOVO-iOS-Signed-IPA]({artifact})' if artifact else 'unavailable'),
        '- App Store Connect — ' + delivery,
        '- Blockers — ' + ('none for this operation' if success else blockers),
        '- Next — ' + action,
        '- Public submission remains separate. Signed device, live backend and purchase lifecycle evidence are still required.',
        f"- [Owner guide](https://github.com/nasrinaiv0/movo/blob/{env['GITHUB_SHA']}/docs/app-store/GITHUB_IPA_RELEASE.md)",
    ])


if __name__ == '__main__':
    print(summary(os.environ))
