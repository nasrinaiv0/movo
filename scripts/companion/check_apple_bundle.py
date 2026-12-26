"""Assert the structure of an unsigned disposable simulator build. Not a distribution verifier."""
from pathlib import Path
import plistlib
import sys


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def check(app):
    widget = app / 'PlugIns/MOVOWidgets.appex'
    watch = app / 'Watch/MOVOWatch.app'
    require(app.is_dir() and not app.is_symlink(), 'Missing real host application')
    require(set(app.rglob('*.appex')) == {widget} and not widget.is_symlink(), 'Unexpected extension layout')
    require(set(app.rglob('*.app')) == {watch} and not watch.is_symlink(), 'Watch companion was not preserved')
    require(not any(app.rglob('*.mobileprovision')), 'Unexpected provisioning profile in simulator build')
    host, ext, watch_info = [plistlib.loads((path / 'Info.plist').read_bytes()) for path in (app, widget, watch)]
    require(host['CFBundleIdentifier'] == 'com.nasrinai.movo', 'Incorrect host')
    require(ext['CFBundleIdentifier'] == 'com.nasrinai.movo.simulator.cards', 'Expected simulator widget ID')
    require(ext.get('NSExtension', {}).get('NSExtensionPointIdentifier') == 'com.apple.widgetkit-extension',
            'WidgetKit entry point is missing')
    require(ext['CFBundlePackageType'] == 'XPC!' and (widget / 'MOVOWidgets').is_file(), 'Missing widget executable')
    require(host.get('NSSupportsLiveActivities') is True, 'Missing Live Activities configuration')
    require(host.get('MOVOSharedSuite') == ext.get('MOVOSharedSuite') == 'group.invalid.movo.simulator',
            'Disposable group mismatch')
    require(watch_info['CFBundleIdentifier'] == 'com.nasrinai.movo.watchkitapp', 'Incorrect Watch companion')
    for key in ('CFBundleVersion', 'CFBundleShortVersionString'):
        require(host[key] == ext[key], 'Mismatched widget version')
    require(len(list(widget.glob('atlas_*.webp'))) == 12, 'Missing compact mascot resources')
    require((widget / 'PrivacyInfo.xcprivacy').is_file(), 'Missing widget privacy manifest')
    require(len(list(widget.glob('*.lproj/Localizable.strings'))) == 12, 'Missing widget catalogs')
    print('Unsigned simulator products contain the expected host, Watch and widget targets.')


if __name__ == '__main__':
    check(Path(sys.argv[1]))
