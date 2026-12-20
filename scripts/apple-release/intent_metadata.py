"""Check the public text of MOVO shortcuts without renaming persisted identifiers."""
import json
from pathlib import Path
import plistlib
import re
import sys
import unicodedata

from signing import Held, require


def check_text(text, location):
    text = unicodedata.normalize('NFKC', text).casefold()
    require(not re.search(r'apple|siri|', text),
            f'ITMS-90626: use generic automation wording in {location}.')


def swift_keys(path):
    source = path.read_text(encoding='utf-8')
    if not re.search(r'\b(AppIntents|AppIntent|IntentDescription|AppShortcutsProvider)\b', source):
        return set()
    # MOVO uses literal descriptions. Reject a new indirection rather than silently
    # skipping it. Also collect labels, phrases and enum display names for translation.
    keys = set()
    token = r'//[^\n]*|/\*.*?\*/|"(?:\\.|[^"\\])*"|\bIntentDescription\s*\(\s*'
    for match in re.finditer(token, source, re.S):
        if match[0].startswith('/'):
            continue
        line = source.count('\n', 0, match.start()) + 1
        if match[0].startswith('IntentDescription'):
            require(re.match(r'"[^"\\]+"\s*[,)]', source[match.end():]),
                    f'ITMS-90626: expected a literal intent description in {path.name}:{line}.')
            continue
        value = match[0][1:-1]
        # These are protocol values, never UI labels. Do not exempt them in titles or descriptions.
        if value == 'applepay' and source[:match.start()].rstrip().endswith('"kind":'):
            continue
        if value == 'applepay-alerts' and source[:match.start()].rstrip().endswith('case issuer ='):
            continue
        value = re.sub(r'\\u\{([0-9a-fA-F]+)\}', lambda m: chr(int(m[1], 16)), value)
        check_text(value, f'{path.name}:{line}')
        keys.add(value)
    return keys


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, (list, dict)):
        for item in value.values() if isinstance(value, dict) else value:
            yield from strings(item)


def metadata_keys(data):
    if isinstance(data, list):
        for item in data:
            yield from metadata_keys(item)
    elif isinstance(data, dict):
        for key, item in data.items():
            if key.lower() in ('description', 'descriptiontext', 'intentdescription', 'inintentdescription',
                               'title', 'shorttitle', 'phrases', 'displayname', 'subtitle'):
                yield from strings(item)
            else:
                yield from metadata_keys(item)


def read_resource(path):
    raw = path.read_bytes()
    if raw.startswith(b'bplist') or raw.lstrip().startswith(b'<'):
        return plistlib.loads(raw)
    if path.suffix == '.strings':
        text = raw.decode('utf-16' if raw.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig')
        # OpenStep strings can use uppercase four-digit Unicode escapes.
        text = re.sub(r'\\U([0-9a-fA-F]{4})', r'\\u\1', text)
        pairs = re.findall(r'("(?:\\.|[^"\\])*")\s*=\s*("(?:\\.|[^"\\])*")\s*;', text)
        return {json.loads(k): json.loads(v) for k, v in pairs}
    return json.loads(raw)


def check_intents(root, *, compiled=False):
    # Read only native app resources. Framework and web copy may name a
    # provider for sign-in or other features unrelated to Shortcuts.
    files = [p for p in root.rglob('*') if p.suffix in (
        '.swift', '.actionsdata', '.intentdefinition', '.strings', '.stringsdict', '.xcstrings')
        and not {'Frameworks', 'public', 'Pods', '.build'}.intersection(p.relative_to(root).parts)]
    keys = set()
    for path in files:
        if not compiled and path.suffix == '.swift':
            keys.update(swift_keys(path))
        if path.suffix in ('.actionsdata', '.intentdefinition'):
            for text in metadata_keys(read_resource(path)):
                check_text(text, path.name)
                keys.add(text)
    require(keys, 'ITMS-90626: no readable App Intent metadata found.' if compiled
            else 'ITMS-90626: missing App Intent sources.')
    for path in files:
        if path.suffix not in ('.strings', '.stringsdict', '.xcstrings'):
            continue
        table = read_resource(path)
        if path.suffix == '.xcstrings':
            table = table['strings']
        for key, entry in table.items():
            if key in keys or path.stem in ('AppIntents', 'AppShortcuts') or re.search(r'intent.*description', key, re.I):
                check_text(key, path.name)
                for text in strings(entry.get('localizations', {}) if path.suffix == '.xcstrings' else entry):
                    check_text(text, path.name)


if __name__ == '__main__':
    try:
        check_intents(Path(sys.argv[1]))
    except Held as error:
        sys.exit(str(error))
