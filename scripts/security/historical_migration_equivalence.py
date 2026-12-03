"""Compare schema-only PostgreSQL dumps from two disposable, synthetic replays.

Historical DDL fixtures are recorded SQL, not a live database dump. The comparison
ignores dump ordering, comments and formatting, not literals, ACLs or definitions.
This is final-schema evidence at the harness's staged order, not proof of actual
historical execution order, customer-data equivalence or missing SQL provenance.
"""
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re

DOLLAR = re.compile(r'\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$')
WORD = re.compile(r'[A-Za-z_\u0080-\uffff][A-Za-z_0-9$\u0080-\uffff]*')
NUM = re.compile(r'\d+(?:\.\d+)?(?:[eE][+-]?\d+)?')
DUMP_CONTROL = re.compile(r'\\(?:un)?restrict [A-Za-z0-9]+(?:\r?\n|\Z)')
OPERATORS = set('+-*/<>=~!@#%^&|`?')
VERSION = re.compile(r'\d{14}')


def tokens(text, *, body=False):
    """Small conservative lexer for pg_dump text, not a general SQL parser."""
    i = 0
    statement = []
    result = []
    while i < len(text):
        c = text[i]
        if c.isspace():
            i += 1
            continue
        if text.startswith('--', i):
            end = text.find('\n', i)
            i = len(text) if end < 0 else end + 1
            continue
        if text.startswith('/*', i):
            level = 1
            i += 2
            while i < len(text) and level:
                if text.startswith('/*', i):
                    level += 1
                    i += 2
                elif text.startswith('*/', i):
                    level -= 1
                    i += 2
                else:
                    i += 1
            if level:
                raise ValueError('Unterminated block comment')
            continue
        if c == '\\' and not body and not statement:
            match = DUMP_CONTROL.match(text, i)
            if match:
                i = match.end()
                continue
            raise ValueError('Unexpected pg_dump client directive')
        match = DOLLAR.match(text, i) if c == '$' else None
        if match:
            tag = match.group()
            end = text.find(tag, match.end())
            if end < 0:
                raise ValueError('Unterminated dollar literal')
            content = text[match.end():end]
            # Only actual routine source is normalized; all other dollar-quoted
            # data (including literals inside a routine) remains byte-sensitive.
            routine = (not body and statement[:2] in (['CREATE', 'FUNCTION'], ['CREATE', 'PROCEDURE'])
                       and statement[-1:] == ['AS'])
            statement.append(['routine', tokens(content, body=True)] if routine else ['literal', content])
            i = end + len(tag)
            continue
        if c in "'\"":
            start = i
            escaped = (c == "'" and i > 0 and text[i - 1] in 'Ee'
                       and (i == 1 or not (text[i - 2].isalnum() or text[i - 2] in '_$')))
            i += 1
            while i < len(text):
                if escaped and text[i] == '\\':
                    i += 2
                elif text[i] == c:
                    i += 1
                    if i < len(text) and text[i] == c:
                        i += 1
                    else:
                        break
                else:
                    i += 1
            else:
                raise ValueError('Unterminated quoted token')
            statement.append(text[start:i])
            continue
        match = WORD.match(text, i) or NUM.match(text, i)
        if match:
            statement.append(match.group())
            i = match.end()
            continue
        if c == ';' and not body:
            if not statement:
                raise ValueError('Empty dump statement')
            result.append(json.dumps(statement, ensure_ascii=False, separators=(',', ':')))
            statement = []
            i += 1
            continue
        if c in OPERATORS:
            end = i + 1
            while end < len(text) and text[end] in OPERATORS and not text.startswith(('--', '/*'), end):
                end += 1
            statement.append(text[i:end])
            i = end
        else:
            statement.append(c)
            i += 1
    if body:
        return statement
    if statement:
        raise ValueError('Unterminated dump statement')
    return sorted(result)


def git_blob(raw):
    return hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest()


def checked_fixture(directory, row):
    version = row['remote']
    if not VERSION.fullmatch(version) or row['fixture'] != version + '.sql':
        raise RuntimeError('Unsafe historical fixture path')
    raw = (directory / row['fixture']).read_bytes()
    if hashlib.sha256(raw).hexdigest() != row['remote_sha256']:
        raise RuntimeError('Historical SQL digest mismatch: ' + version)
    return raw.decode('utf-8')


def verify_equivalence(root, ordered_migrations, bootstrap, sql, command, conn, database, alternate):
    if (os.environ.get('GITHUB_ACTIONS') != 'true' or not os.environ.get('MOVO_TEST_PG_CONTAINER', '').strip()
            or not database.startswith('movo_security_test_') or not alternate.startswith('movo_rollback_test_')
            or database == alternate or conn[0:2] not in (['-h', '127.0.0.1'], ['-h', 'localhost'], ['-h', '::1'], ['-h', '/var/run/postgresql'])):
        raise RuntimeError('Historical replay requires the existing disposable CI service')
    directory = root / 'supabase/tests/historical_migration_fixtures'
    manifest = json.loads((directory / 'manifest.json').read_text())
    aliases = {row['repository']: row for row in manifest['aliases']}
    extras = {}
    for row in manifest['extras']:
        extras.setdefault(row['after'], []).append(row)
    if len(aliases) != 11 or sum(map(len, extras.values())) != 2 or len(manifest['unproven']) != 6:
        raise RuntimeError('Historical evidence inventory drift')
    repo_names = {p.name for p in ordered_migrations}
    if not set(aliases) <= repo_names or not set(extras) <= {n[:14] for n in repo_names}:
        raise RuntimeError('Historical substitution target absent')
    # The old snapshot rollback test has already completed against this other
    # generated database. Reuse it only now, preserving the baseline database.
    command('dropdb', *conn, '--force', alternate)
    command('createdb', *conn, alternate)
    sql(bootstrap, 'historical replay bootstrap', alternate)
    for migration in ordered_migrations:
        row = aliases.get(migration.name)
        if row:
            if git_blob(migration.read_bytes()) != row['repository_blob']:
                raise RuntimeError('Repository source blob changed: ' + migration.name)
            source = checked_fixture(directory, row)
        else:
            source = migration.read_text()
        sql(source, 'historical replay: ' + migration.name, alternate)
        for extra in extras.get(migration.name[:14], []):
            sql(checked_fixture(directory, extra), 'historical remote-only DDL: ' + extra['remote'], alternate)
    for name in (database, alternate):
        sql("do $empty$ begin if exists(select 1 from auth.users) then raise exception 'nonempty historical replay'; end if; end $empty$;", 'schema comparison has no customer or synthetic account rows', name)
    def snapshot(name):
        dump = command('pg_dump', *conn, '--schema-only', '--quote-all-identifiers', '-d', name).stdout
        if not dump.strip():
            raise RuntimeError('Empty schema dump')
        return tokens(dump)
    # The original database was restored from a baseline dump. PostgreSQL
    # deparsing/reparsing CHECK expressions can add parentheses. Compare two
    # equally fresh replays instead; retain the original rollback and test DB.
    reference = alternate + '_reference'
    if len(reference) > 63 or reference in (database, alternate):
        raise RuntimeError('Unsafe reference database name')
    command('createdb', *conn, reference)
    try:
        sql(bootstrap, 'fresh reference bootstrap', reference)
        for migration in ordered_migrations:
            sql(migration.read_text(), 'fresh reference: ' + migration.name, reference)
        sql("do $empty$ begin if exists(select 1 from auth.users) then raise exception 'nonempty reference replay'; end if; end $empty$;", 'empty reference database', reference)
        baseline = snapshot(reference)
        historical = snapshot(alternate)
    finally:
        command('dropdb', *conn, '--force', reference)
    def digest(value):
        return hashlib.sha256(json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()
    print('Historical schema digests:', digest(baseline), digest(historical), flush=True)
    if baseline != historical:
        before, after = Counter(baseline), Counter(historical)
        print('Repository-only statement samples:', list((before - after).elements())[:2], flush=True)
        print('Historical-only statement samples:', list((after - before).elements())[:2], flush=True)
        raise RuntimeError('Historical replay schema differs; do not repair history')
    # Exercise actual owner isolation and validated constraints on the alternative
    # replay too; the unchanged baseline suite runs immediately afterwards.
    for fixture in ('database_final_hardening.test.sql', 'referral_erasure_guard.test.sql', 'security_definer_tenant_isolation.test.sql'):
        sql((root / 'supabase/tests' / fixture).read_text(), 'historical replay regression: ' + fixture, alternate)
    print('PASS: 11 recorded historical substitutions and two remote-only DDL entries match final schema; 6 source versions lack replay provenance', flush=True)
