"""Photograph a capture-only copy of MOVO on Apple simulators. Invented records only; nothing here is released."""
import json, os, queue, re, subprocess, sys, threading, time
from pathlib import Path

BUNDLE = 'com.nasrinai.movo'
HERE = Path(__file__).parent


def run(*args, timeout=120, check=True):
    result = subprocess.run([str(a) for a in args], text=True, capture_output=True, timeout=timeout)
    if check and result.returncode:
        raise RuntimeError(f"{args[:5]} -> {result.returncode}: {(result.stderr or result.stdout)[-600:]}")
    return result.stdout + result.stderr


def pick(names, kind='iOS'):
    data = json.loads(subprocess.check_output(['xcrun', 'simctl', 'list', 'devices', 'available', '--json'], text=True))
    found = [(re.search(kind + r'-(\d+)-(\d+)', key), d) for key, list_ in data['devices'].items() for d in list_ if kind + '-' in key]
    found = sorted(((tuple(map(int, m.groups())), d) for m, d in found if m), key=lambda x: x[0], reverse=True)
    for name in names:
        for version, d in found:
            if re.fullmatch(name, d['name']):
                print('device', d['name'], version, flush=True)
                return d['udid']
    raise SystemExit('No device like ' + str(names) + ': ' + ', '.join(sorted({d['name'] for _, d in found})))


def boot(udid, bar=True):
    run('xcrun', 'simctl', 'boot', udid, check=False)
    run('xcrun', 'simctl', 'bootstatus', udid, '-b', timeout=900)
    time.sleep(100)
    if bar:
        run('xcrun', 'simctl', 'status_bar', udid, 'override', '--time', '9:41', '--dataNetwork', 'wifi', '--wifiMode', 'active', '--wifiBars', '3',
            '--cellularMode', 'active', '--cellularBars', '4', '--batteryState', 'charged', '--batteryLevel', '100', '--operatorName', '', check=False, timeout=600)


def displays(udid):
    out = run('xcrun', 'simctl', 'io', udid, 'screenshot', '/tmp/probe.png', check=False)
    return [m for m in re.findall(r'--display=(\d+)[ \t]+.*?\b(\d+)x(\d+)', out)]


def shoot(udid, target, panels):
    todo = [([], target)] if not panels else [(['--display=' + key], target.with_name(f'{target.stem}-{w}x{h}.png')) for key, w, h in panels]
    for extra, path in todo:
        for turn in (1, 2, 3):  # a busy Mac answers late, so ask again before giving up
            try:
                run('xcrun', 'simctl', 'io', udid, 'screenshot', *extra, path, timeout=150)
                break
            except subprocess.TimeoutExpired:
                if turn == 3:
                    raise


def main(family, app, out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    udid = pick({'iphone': ['iPhone 17 Pro Max', 'iPhone 18 Pro Max', 'iPhone .*Pro Max'], 'ipad': ['iPad Pro 13-inch.*', 'iPad Pro.*'], 'duo': ['iPhone Duo.*']}[family])
    boot(udid)
    def fresh():
        run('xcrun', 'simctl', 'uninstall', udid, BUNDLE, check=False, timeout=300)
        run('xcrun', 'simctl', 'install', udid, app, timeout=600)
        return Path(run('xcrun', 'simctl', 'get_app_container', udid, BUNDLE, 'app', timeout=300).strip()) / 'public/splash.js'
    web = fresh(); seed, original = (HERE / 'seed.js').read_text(), web.read_text()
    panels = displays(udid) if family == 'duo' else []
    print('panels', panels, flush=True)
    steps = os.environ.get('STEPS', 'home hidden away cards goals subs subcal draft scan chat2').split()
    run('xcrun', 'simctl', 'launch', udid, BUNDLE, check=False, timeout=300)  # the first start is always the slowest
    time.sleep(60)
    notes = []
    for name in steps:
        for turn in (1, 2):
            said = 'no answer'
            try:
                if turn == 2 or name == 'chat2':  # chat saves real entries, so it starts from an empty copy
                    web = fresh()
                web.write_text(f'window.__captureOpt={{}};window.__captureGo={json.dumps(name)};\n' + seed + '\n' + original)
                lines = queue.Queue()
                job = subprocess.Popen(['xcrun', 'simctl', 'launch', '--console-pty', '--terminate-running-process', udid, BUNDLE],
                                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace')
                threading.Thread(target=lambda: [lines.put(line) for line in job.stdout], daemon=True).start()
                end = time.time() + 170
                while time.time() < end:
                    try:
                        line = lines.get(timeout=1)
                    except queue.Empty:
                        continue
                    if 'CAPTURE-DONE' in line:
                        said = line.split('CAPTURE-DONE', 1)[1].strip()
                        break
                time.sleep(4)
                shoot(udid, out / f'{name}.png', panels)
                job.kill()
            except Exception as error:  # one bad picture must not cost the others
                said = 'error ' + str(error)[:300]
            notes.append(f'{name} try {turn}: {said}')
            print(notes[-1], flush=True)
            if f'{name} ok' in said:
                break
    (out / 'notes.txt').write_text('\n'.join(notes))
    run('xcrun', 'simctl', 'shutdown', udid, check=False)


def watch(app, out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    udid = pick(['Apple Watch Ultra 3.*', 'Apple Watch Ultra.*', 'Apple Watch Series 11 .46mm.', 'Apple Watch Series.*46mm.'], 'watchOS')
    boot(udid, bar=False)
    print(run('xcrun', 'simctl', 'status_bar', udid, 'override', '--time', '10:09', check=False), flush=True)
    run('xcrun', 'simctl', 'install', udid, app, timeout=240)
    run('sudo', 'systemsetup', '-setusingnetworktime', 'off', check=False)
    shots = [('top', []), ('small', ['--capture-small']), ('more', ['--capture-more']), ('more-small', ['--capture-more', '--capture-small']), ('sent', ['--capture-sent', '--capture-small']), ('sending', ['--capture-sending', '--capture-small'])]
    for name, args in shots:
        run('xcrun', 'simctl', 'launch', '--terminate-running-process', udid, BUNDLE + '.watchkitapp', *args, timeout=180)
        run('sudo', 'date', time.strftime('%m%d') + '0941' + time.strftime('%Y'), check=False)  # the Watch shows the Mac's own clock
        time.sleep(9)
        run('xcrun', 'simctl', 'io', udid, 'screenshot', out / f'watch-{name}.png', timeout=90)
        print('watch', name, flush=True)
    run('sudo', 'sntp', '-sS', 'time.apple.com', check=False)
    run('sudo', 'systemsetup', '-setusingnetworktime', 'on', check=False)



WATCHES = {'mid': ['Apple Watch Series .*42mm.*', 'Apple Watch Series .*41mm.*', 'Apple Watch SE.*44mm.*'], 'ultra': ['Apple Watch Ultra 3.*', 'Apple Watch Ultra.*'], 'small': ['Apple Watch SE.*40mm.*', 'Apple Watch SE.*', 'Apple Watch Series.*42mm.*'],
           'series': ['Apple Watch Series 11 .46mm.', 'Apple Watch Series.*46mm.', 'Apple Watch Series.*45mm.']}
ONLY = {'small': 'sent no-phone large-sent large-no-phone large-no-phone-end'.split(), 'mid': 'home sent no-phone end'.split(), 'ultra': 'no-phone large-no-phone'.split()}
WATCH_SHOTS = [('home', []), ('sending', ['--capture-sending']), ('sent', ['--capture-sent']), ('no-phone', ['--capture-tap']), ('end', ['--capture-end']),
               ('large', ['--capture-large']), ('large-end', ['--capture-large', '--capture-end']), ('large-no-phone', ['--capture-tap', '--capture-large']), ('large-sent', ['--capture-sent', '--capture-large']), ('large-no-phone-end', ['--capture-tap', '--capture-large', '--capture-end'])]


def watch(app, out, *sizes):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    run('sudo', 'systemsetup', '-setusingnetworktime', 'off', check=False)
    try:
        for size in sizes:
            udid = pick(WATCHES[size], 'watchOS')
            boot(udid, bar=False)
            run('xcrun', 'simctl', 'install', udid, app, timeout=400)
            for name, args in WATCH_SHOTS:
                if name not in ONLY.get(size, [name]): continue
                try:
                    run('xcrun', 'simctl', 'launch', '--terminate-running-process', udid, BUNDLE + '.watchkitapp', *args, timeout=240)
                    run('sudo', 'date', time.strftime('%m%d') + '0941' + time.strftime('%Y'), check=False)  # the Watch shows the Mac's own clock
                    time.sleep(10)
                    shoot(udid, out / f'{size}-{name}.png', None)
                    print('watch', size, name, flush=True)
                except (RuntimeError, subprocess.TimeoutExpired) as error:
                    print('MISSED', size, name, str(error)[:300], flush=True)
            run('xcrun', 'simctl', 'shutdown', udid, check=False)
    finally:
        run('sudo', 'sntp', '-sS', 'time.apple.com', check=False)
        run('sudo', 'systemsetup', '-setusingnetworktime', 'on', check=False)


if __name__ == '__main__':
    watch(*sys.argv[2:]) if sys.argv[1] == 'watch' else main(*sys.argv[1:])
