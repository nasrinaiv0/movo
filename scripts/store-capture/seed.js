/* CAPTURE ONLY. Fills MOVO with invented records for store pictures and answers every network request on the
 * device, so nothing reaches MOVO's servers. Never part of a release: the capture job adds it to its own copy. */
(function () {
  'use strict';
  if (window.__movoCapture) return; window.__movoCapture = { log: [] };
  /* What the opening waits for: names and times only, never values. */
  var T0 = performance.now(), trace = [], mark = function (s) { if (trace.length < 400) trace.push(Math.round(performance.now() - T0) + ' ' + s); };
  window.__captureTrace = trace; window.__captureMark = mark;
  var timed = function (name, promise) { mark(name + ' >'); promise.then(function () { mark(name + ' ok'); }, function (e) { mark(name + ' ERR ' + String(e && (e.name || e.message) || e).slice(0, 60)); }); return promise; };
  try { var openDb = indexedDB.open.bind(indexedDB); indexedDB.open = function (n, v) { var r = v === undefined ? openDb(n) : openDb(n, v); mark('db ' + n + ' >');
    ['success', 'error', 'blocked', 'upgradeneeded'].forEach(function (k) { r.addEventListener(k, function () { mark('db ' + n + ' ' + k); }); }); return r; }; } catch (e) { mark('no db hook'); }
  try { var req = navigator.locks.request.bind(navigator.locks); navigator.locks.request = function () { var a = [].slice.call(arguments); return timed('lock ' + String(a[0]).slice(0, 40), req.apply(null, a)); }; } catch (e) { mark('no lock hook'); }
  document.addEventListener('visibilitychange', function () { mark('hidden=' + document.hidden); });
  window.addEventListener('error', function (e) { mark('error ' + String(e.message).slice(0, 80)); }); window.addEventListener('unhandledrejection', function (e) { mark('rejected ' + String(e.reason && e.reason.message || e.reason).slice(0, 80)); });
  (function hookNative(left) { var c = window.Capacitor; if (c && c.nativePromise && !c.__timed) { c.__timed = 1; var np = c.nativePromise.bind(c); c.nativePromise = function (pl, m, o) { return timed(pl + '.' + m, np(pl, m, o)); }; mark('native hooked'); } else if (left && !(c && c.__timed)) setTimeout(function () { hookNative(left - 1); }, 5); })(400);
  var beat = 0; setInterval(function () { beat++; }, 1000); window.__captureBeat = function () { return beat; };
  var OPT = {}; try { OPT = JSON.parse(localStorage.getItem('capture.opt') || '{}'); } catch (e) { OPT = {}; }
  if (window.__captureOpt) OPT = Object.assign(OPT, window.__captureOpt);

  /* ---------- a fixed Tuesday, 9:41 ---------- */
  var RealDate = Date, start = RealDate.now(), anchor = new RealDate(2026, 9, 20, 9, 41, 8).getTime();
  var shift = anchor - start;
  function FakeDate() {
    var a = arguments;
    if (!(this instanceof FakeDate)) return new RealDate(RealDate.now() + shift).toString();
    if (!a.length) return new RealDate(RealDate.now() + shift);
    return new (Function.prototype.bind.apply(RealDate, [null].concat([].slice.call(a))))();
  }
  FakeDate.prototype = RealDate.prototype; FakeDate.UTC = RealDate.UTC; FakeDate.parse = RealDate.parse;
  FakeDate.now = function () { return RealDate.now() + shift; };
  Object.setPrototypeOf(FakeDate, RealDate); FakeDate.prototype.constructor = FakeDate;
  window.Date = FakeDate;

  var UID = '123e4567-e89b-42d3-a456-426614174000';
  var A = { bank: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001', save: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002', wal: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000003',
    card: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000004', cash: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000006' };
  var pad = function (n) { return String(n).padStart(12, '0'); };
  var day = function (back, h, m) { var d = new Date(); d.setDate(d.getDate() - back); d.setHours(h == null ? 12 : h, m || 0, 0, 0); return d.toISOString(); };
  var date = function (ahead) { var d = new Date(); d.setDate(d.getDate() + ahead); return d.toLocaleDateString('en-CA'); };
  var acc = function (id, name, type, inst, bal, i) { return { id: id, name: name, account_type: type, institution_name: inst, currency: 'PHP', opening_balance: bal, is_archived: false, display_order: i }; };
  var accounts = [
    acc(A.bank, 'Everyday Account', 'bank', '', 41200, 0), acc(A.save, 'Rainy Day Savings', 'bank', '', 96500, 1),
    acc(A.wal, 'Mobile Wallet', 'e_wallet', '', 6300, 2), acc(A.card, 'Everyday Card', 'card', '', 0, 3), acc(A.cash, 'Cash', 'cash', '', 2400, 4),
  ];
  var n = 0;
  var t = function (merchant, category, amount, type, account, iso, source, extra) {
    return Object.assign({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-' + pad(++n), account_id: account, transfer_to_account_id: null, transaction_type: type, amount: amount, currency: 'PHP',
      merchant: merchant, category: category, note: null, occurred_at: iso, source: source || 'manual', external_reference: null, payment_reference: null, receipt_note: null, receipt_path: null, schedule_id: null }, extra || {});
  };
  var X = 'expense', I = 'income', pay = OPT.applePay ? 'applepay' : 'notification';
  var auto = [
    t('Corner Café', 'Food & drinks', 185, X, A.card, day(0, 9, 12), pay),
    t('City Transit', 'Transport', 60, X, A.wal, day(0, 8, 24), 'notification'),
    t('Fresh Market', 'Groceries', 1240, X, A.card, day(1, 18, 42), pay),
  ];
  var transactions = auto.concat([
    t('Noodle House', 'Food & drinks', 320, X, A.wal, day(1, 12, 38)),
    t('Salary', 'Income', 42000, I, A.bank, day(5, 9, 5)),
    t('Green Pharmacy', 'Health', 465, X, A.bank, day(2, 17, 20)),
    t('Weekend Cinema', 'Entertainment', 640, X, A.card, day(3, 19, 30)),
    t('Book Nook', 'Shopping', 780, X, A.card, day(4, 15, 10)),
    t('Home Fiber', 'Bills', 1499, X, A.bank, day(6, 10, 0)),
    t('Fresh Market', 'Groceries', 2180, X, A.card, day(8, 17, 45)),
    t('City Transit', 'Transport', 240, X, A.wal, day(9, 8, 10)),
    t('Corner Café', 'Food & drinks', 210, X, A.wal, day(10, 9, 15)),
    t('Design project', 'Income', 12500, I, A.bank, day(11, 14, 0)),
    t('Power & Light', 'Bills', 2360, X, A.bank, day(12, 11, 30)),
    t('Family dinner', 'Food & drinks', 1450, X, A.card, day(13, 19, 0)),
    t('Taxi ride', 'Transport', 285, X, A.wal, day(14, 21, 5)),
    t('Running shoes', 'Shopping', 3200, X, A.card, day(16, 16, 20)),
    t('Fresh Market', 'Groceries', 1980, X, A.card, day(18, 17, 30)),
    t('Salary', 'Income', 42000, I, A.bank, day(35, 9, 5)), t('Fresh Market', 'Groceries', 4300, X, A.card, day(33, 17, 0)),
    t('Power & Light', 'Bills', 2510, X, A.bank, day(42, 11, 0)), t('Weekend trip', 'Travel', 6800, X, A.card, day(38, 10, 0)),
    t('Noodle House', 'Food & drinks', 1890, X, A.wal, day(30, 12, 0)), t('City Transit', 'Transport', 940, X, A.wal, day(29, 8, 0)),
    t('Salary', 'Income', 42000, I, A.bank, day(65, 9, 5)), t('Fresh Market', 'Groceries', 5100, X, A.card, day(62, 17, 0)), t('Power & Light', 'Bills', 2440, X, A.bank, day(72, 11, 0)),
    t('Salary', 'Income', 42000, I, A.bank, day(96, 9, 5)), t('Fresh Market', 'Groceries', 4700, X, A.card, day(93, 17, 0)), t('New laptop bag', 'Shopping', 2900, X, A.card, day(100, 11, 0)),
  ]);
  [[day(7, 10, 0), 9800], [day(36, 10, 0), 11800]].forEach(function (x) { transactions.push(t('Card payment', 'Transfer', x[1], 'transfer', A.bank, x[0], 'manual', { transfer_to_account_id: A.card })); });
  transactions.forEach(function (x) { x.created_at = x.occurred_at; x.updated_at = x.occurred_at; });
  var B = function (k) { return 'cccccccc-cccc-4ccc-8ccc-' + pad(k); };
  var bill = function (k, name, category, amount, ahead, account) { return { id: B(k), name: name, category: category, amount: amount, amount_type: 'fixed', currency: 'PHP', frequency: 'monthly', first_due_date: date(ahead), account_id: account, reminder_days: [3, 1, 0], status: 'active', notes: null }; };
  var bills = [bill(1, 'Apartment rent', 'Bills', 12000, 11, A.bank), bill(2, 'Power & Light', 'Bills', 2360, 3, A.bank), bill(3, 'Home Fiber', 'Bills', 1499, 6, A.bank), bill(4, 'Water', 'Bills', 420, 8, A.wal)];
  var occurrences = bills.map(function (b, i) { return { id: 'dddddddd-dddd-4ddd-8ddd-' + pad(i + 1), bill_id: b.id, due_date: b.first_due_date, expected_amount: b.amount, is_estimate: false, actual_amount: null, late_fee: 0, paid_amount: 0, currency: 'PHP', status: 'scheduled' }; });
  var goal = function (k, name, target, ahead) { return { id: 'eeeeeeee-eeee-4eee-8eee-' + pad(k), name: name, target_amount: target, currency: 'PHP', target_date: date(ahead), status: 'active', notes: null }; };
  var goals = [goal(1, 'Emergency fund', 60000, 190), goal(2, 'Beach holiday', 35000, 160), goal(3, 'New laptop', 55000, 260)];
  var alloc = [[0, 43500], [1, 21700], [2, 13750]].map(function (a, i) { return { id: 'ffffffff-ffff-4fff-8fff-' + pad(i + 1), goal_id: goals[a[0]].id, amount: a[1], currency: 'PHP', account_id: A.save, transaction_id: null, status: 'allocated', note: null, released_at: null }; });
  var loans = [{ id: '99999999-9999-4999-8999-' + pad(1), name: 'Laptop instalment', lender: '', obligation_type: 'loan', opening_principal: 18000, currency: 'PHP', principal_amount: 24000, outstanding_principal: 12000, interest_rate: 0, due_date: date(14), account_id: A.bank, status: 'active', notes: null }];
  var recv = [{ id: '88888888-8888-4888-8888-' + pad(1), name: 'Concert tickets', counterparty: 'Alex', reason: 'Concert tickets', currency: 'PHP', opening_amount: 2400, opening_outstanding_amount: 2400, outstanding_amount: 1200, due_date: date(9), account_id: A.bank, status: 'active', notes: null },
    { id: '88888888-8888-4888-8888-' + pad(2), name: 'Shared groceries', counterparty: 'Sam', reason: 'Shared groceries', currency: 'PHP', opening_amount: 860, opening_outstanding_amount: 860, outstanding_amount: 860, due_date: date(4), account_id: A.wal, status: 'active', notes: null }];
  var sched = [{ id: '77777777-7777-4777-8777-' + pad(1), title: 'Move to savings', transaction_type: 'transfer', amount: 5000, currency: 'PHP', account_id: A.bank, transfer_to_account_id: A.save, scheduled_for: date(10), frequency: 'monthly', status: 'scheduled', category: 'Transfer', notes: null, last_logged_at: null, last_transaction_id: null },
    { id: '77777777-7777-4777-8777-' + pad(2), title: 'Gym class', transaction_type: 'expense', amount: 900, currency: 'PHP', account_id: A.wal, transfer_to_account_id: null, scheduled_for: date(5), frequency: 'monthly', status: 'scheduled', category: 'Health', notes: null, last_logged_at: null, last_transaction_id: null }];
  var sub = function (id, name, amount, ahead, category, account) { return { id: id, name: name, amount: amount, currency: 'PHP', cycle: 'monthly', start: date(ahead), category: category, accountId: account, status: 'active' }; };
  var style = {}; style[A.bank] = { styleId: OPT.s1 || 'movo-premium-06' }; style[A.save] = { styleId: OPT.s2 || 'movo-premium-05' }; style[A.wal] = { styleId: OPT.s3 || 'movo-premium-07' };
  style[A.card] = { cardKind: 'credit', creditLimit: 40000, styleId: OPT.s4 || 'movo-premium-08' }; style[A.cash] = { styleId: OPT.s5 || 'movo-minimal-04' };
  var styles = {}; Object.keys(style).forEach(function (k) { styles[k] = style[k].styleId; delete style[k].styleId; });
  var lim = function (k, category, amount) { return { id: 'lim-' + k, category: category, monthly_limit: amount, currency: 'PHP', period: 'monthly' }; };
  var iso = new Date().toISOString();
  var prefs = Object.assign({
    onboarded: true, planWelcomeSeen: true, tutorialSeen: true, legalAccepted: '2026-12-26', legalAcceptedRevision: '2026-12-26-r1', legalAcceptedAt: iso, guideExplored: true, gettingStartedHidden: true,
    theme: OPT.theme || 'light', accent: 'green', briefing: false, briefingDay: date(0), nasrinPrivacyAccepted: true, seasonalDecor: false, fallingSnow: false, currency: 'PHP', country: 'PH', language: 'en',
    homeHero: OPT.hero || 'glow:celestial', homeHeroDefaultNone: true, profileName: 'Alex', logsSeenAt: OPT.away ? day(1, 14, 0) : iso, notifSeenAt: iso, subsSeen: iso, showBalance: true, biometrics: false, appLock: false,
    accountStyles: style, cardStyles: styles, autoLog: true, scenery: OPT.scenery || 'none',
    spendingLimits: [lim(1, 'Food & drinks', 6000), lim(2, 'Shopping', 6000), lim(3, 'Transport', 2000)],
    plans: [],
    membershipCards: [{ id: 'loy-1', type: 'loyalty', name: 'Corner Café Club', program: 'Coffee Club', memberNumber: '2026 1184 5520', barcode: '202611845520', points: '420', pointsUnit: 'points', noExpiry: true }],
    subscriptions: [sub('sub-1', 'Movie Club', 399, 2, 'Entertainment', A.card), sub('sub-2', 'Music Box', 149, 5, 'Entertainment', A.card), sub('sub-3', 'Photo Cloud', 99, 9, 'Utilities', A.wal), sub('sub-4', 'Language Class', 550, 16, 'Education', A.bank)],
  }, OPT.prefs || {});

  /* ---------- the stand-in cloud ---------- */
  var stamp = function (r) { return Object.assign({ user_id: UID, created_at: day(60), updated_at: day(1), is_pending: false }, r); };
  var T = { budgets: [['food', 16000], ['shopping', 9000], ['bills', 8000], ['transportation', 2000]].map(function (b, i) { return stamp({ id: 'dddddddd-dddd-4ddd-8ddd-' + pad(i + 1), category: b[0], monthly_limit: b[1], currency: 'PHP', is_active: true, period: 'monthly' }); }), financial_accounts: accounts.map(stamp), transactions: transactions.map(stamp), financial_bills: bills.map(stamp), bill_occurrences: occurrences.map(stamp), savings_goals: goals.map(stamp), goal_allocations: alloc.map(stamp),
    financial_loans: loans.map(stamp), financial_receivables: recv.map(stamp), scheduled_transactions: sched.map(stamp),
    payment_reminder_preferences: [{ user_id: UID, enabled: false, reminder_days: [0, 1, 3], timezone: 'Asia/Manila', push_enabled: false, updated_at: iso }],
    movo_ai_financial_consent: [{ user_id: UID, consented: true, accepted: true, consented_at: iso, accepted_at: iso, updated_at: iso }],
    user_preferences: [{ user_id: UID, prefs: prefs, stickers: [], updated_at: day(1) }], movo_app_config: [{ key: 'seasonal_theme', value: { mode: 'off', theme: 'none', snow: false, enabled: false }, updated_at: iso }] };
  var b64 = function (o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var exp = 4070908800, email = 'alex@example.com';
  var user = { id: UID, aud: 'authenticated', role: 'authenticated', email: email, app_metadata: { provider: 'email' }, user_metadata: { full_name: 'Alex' }, created_at: '2026-01-01T00:00:00Z' };
  var token = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, aud: 'authenticated', role: 'authenticated', email: email, exp: exp, iat: 1760000000, session_id: '33333333-3333-4333-8333-333333333333', aal: 'aal1' }) + '.sig';
  var session = { access_token: token, token_type: 'bearer', expires_in: 86400, expires_at: exp, refresh_token: 'capture-only', user: user };
  if (!localStorage.getItem('capture.seeded')) {
    ['localhost', 'cjsjmorqvuvvwbfyztiz'].forEach(function (k) { localStorage.setItem('sb-' + k + '-auth-token', JSON.stringify(session)); });
    localStorage.setItem('movo.ai.ack.v1.' + UID, '1');
    localStorage.setItem('movo.preferences.v3', JSON.stringify({ theme: prefs.theme, accent: 'green', language: 'en', country: 'PH', currency: 'PHP', onboarded: true, tutorialSeen: true, planWelcomeSeen: true, showBalance: true }));
    localStorage.setItem('capture.seeded', '1');
  }
  var same = function (a, b) { return String(a) === String(b) || (/T/.test(String(a)) && RealDate.parse(a) === RealDate.parse(b)); };
  function matches(row, params) {
    return params.every(function (p) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or', 'and'].indexOf(p[0]) >= 0) return true;
      var i = p[1].indexOf('.'), op = p[1].slice(0, i), v = p[1].slice(i + 1), x = row[p[0]];
      if (op === 'eq') return same(x == null ? '' : x, v); if (op === 'neq') return !same(x == null ? '' : x, v);
      if (op === 'in') return v.replace(/^\(|\)$/g, '').split(',').map(function (s) { return s.replace(/^"|"$/g, ''); }).indexOf(String(x)) >= 0;
      if (op === 'is') return v === 'null' ? x == null : String(x) === v;
      if (op === 'gte') return String(x) >= v; if (op === 'gt') return String(x) > v; if (op === 'lte') return String(x) <= v; if (op === 'lt') return String(x) < v;
      return true;
    });
  }
  var json = function (code, body, headers) { return new Response(code === 204 ? null : JSON.stringify(body === undefined ? null : body), { status: code, headers: Object.assign({ 'content-type': 'application/json' }, headers || {}) }); };
  var ENT = { tier: OPT.tier || 'pro_plus', plan: OPT.tier || 'pro_plus', active: true, source: 'capture', trialEligible: false, expiresAt: '2099-01-01T00:00:00Z', entitlements: [] };
  var RECEIPT = { merchant: 'Fresh Market', amount: 1240, currency: 'PHP', date: date(0), time: '09:12', type: 'expense', category: 'groceries', branch: '', paymentMethod: 'Everyday Card',
    items: [{ name: 'Fruit and vegetables', quantity: 1, total: 520, category: 'groceries' }, { name: 'Bread and milk', quantity: 1, total: 260, category: 'groceries' }, { name: 'Rice 5 kg', quantity: 1, total: 460, category: 'groceries' }], warnings: [] };
  function answer(url, method, headers, body) {
    var p = url.pathname, params = []; url.searchParams.forEach(function (v, k) { params.push([k, v]); });
    window.__movoCapture.log.push(method + ' ' + p); mark(method + ' ' + p.slice(-46));
    var data = null; try { data = body ? JSON.parse(body) : null; } catch (e) { data = null; }
    if (/\/api\/purchases\/entitlements$/.test(p)) return json(200, ENT);
    if (/\/api\/receipts\/scan$/.test(p)) return json(200, { receipt: RECEIPT });
    if (/\/api\/log$/.test(p)) return json(200, { ok: true });
    if (/\/api\//.test(p)) return json(404, { error: 'capture_only' });
    if (/\/auth\/v1\/user$/.test(p)) return json(200, user);
    if (/\/auth\/v1\//.test(p)) return json(200, session);
    if (/\/storage\/v1\//.test(p)) return json(404, { error: 'not_found' });
    var rpc = p.split('/rest/v1/rpc/')[1];
    if (rpc) {
      if (rpc === 'movo_sync_pulse') return json(200, { owner: UID, session: OPT.handle || 'a'.repeat(64), version: null });
      if (rpc === 'apply_movo_sync_operation' && data && data.p_kind === 'create') { var rec = Object.assign({}, data.p_payload, { id: data.p_record_id, user_id: UID, created_at: iso, updated_at: iso, is_pending: false }); (T[data.p_group] = T[data.p_group] || []).push(rec); return json(200, { ownerId: UID, operationId: data.p_operation_id, recordId: data.p_record_id, revision: (data.p_revision || 0) + 1, record: rec }); }
      return json(200, null);
    }
    var table = p.split('/rest/v1/')[1]; if (!table) return null;
    var rows = T[table] = T[table] || [], one = /vnd\.pgrst\.object/.test(headers.accept || ''), wants = /return=representation/.test(headers.prefer || '');
    var reply = function (list, code) { return one ? (list.length === 1 ? json(code || 200, list[0]) : json(406, { code: 'PGRST116', details: 'The result contains 0 rows', hint: null, message: 'JSON object requested, multiple (or no) rows returned' })) : json(code || 200, list, { 'content-range': '0-' + Math.max(0, list.length - 1) + '/' + list.length }); };
    if (method === 'GET' || method === 'HEAD') {
      var out = rows.filter(function (r) { return matches(r, params); });
      (url.searchParams.get('order') || '').split(',').filter(Boolean).reverse().forEach(function (o) { var k = o.split('.'); out = out.slice().sort(function (a, b) { var x = a[k[0]] == null ? '' : a[k[0]], y = b[k[0]] == null ? '' : b[k[0]]; return x === y ? 0 : (x < y ? -1 : 1) * (k[1] === 'desc' ? -1 : 1); }); });
      var r = /^(\d+)-(\d+)$/.exec(headers.range || ''), off = r ? +r[1] : +(url.searchParams.get('offset') || 0), lim = r ? +r[2] - off + 1 : +(url.searchParams.get('limit') || 1e9);
      return reply(out.slice(off, off + lim));
    }
    if (method === 'POST') { var list = (Array.isArray(data) ? data : [data]).map(function (r) { return Object.assign({ id: 'cafe0000-0000-4000-8000-' + pad(++n), user_id: UID, created_at: iso, updated_at: iso, is_pending: false }, r); }); list.forEach(function (r) { var key = url.searchParams.get('on_conflict') || 'id'; var i = rows.findIndex(function (x) { return x[key] === r[key]; }); if (i >= 0) rows[i] = Object.assign(rows[i], r); else rows.push(r); }); return wants ? reply(list, 201) : json(201, null); }
    if (method === 'PATCH') { var hit = rows.filter(function (r) { return matches(r, params); }); hit.forEach(function (r) { Object.assign(r, data); }); return wants ? reply(hit) : json(204); }
    return json(204);
  }
  var realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    var raw = typeof input === 'string' ? input : (input && (input.url || input.href)) || '', url = new URL(raw, location.href);
    var cloud = /\/(rest|auth|storage)\/v1\//.test(url.pathname) || /\/api\//.test(url.pathname);
    if (!cloud) { if (url.origin === location.origin || /^(data|blob):$/.test(url.protocol)) return realFetch(input, init); throw new TypeError('capture: network is off'); }
    var h = {}; new Headers((init && init.headers) || (input && input.headers) || {}).forEach(function (v, k) { h[k.toLowerCase()] = v; });
    var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase(), body = init && init.body; if (!body && input && input.text && method !== 'GET' && method !== 'HEAD') body = await input.text();
    await new Promise(function (r) { setTimeout(r, 20); });
    return answer(url, method, h, typeof body === 'string' ? body : '') || json(404, {});
  };
  window.WebSocket = function () { throw new Error('capture: sockets are off'); };
  window.__movoCapture.A = A; window.__movoCapture.auto = auto; window.__movoCapture.tables = T; window.__movoCapture.date = date;
  document.addEventListener('DOMContentLoaded', function () { var s = document.createElement('style'); s.textContent = '.toast,.app-alert{display:none!important}::-webkit-scrollbar{display:none}*{caret-color:transparent!important}'; document.head.appendChild(s); });
  /* ---------- in-page driver, shared by the browser and the simulators ---------- */
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var big = function (e) { var r = e.getBoundingClientRect(); return r.width > 3 && r.height > 3; };
  var C = window.__movoCapture;
  C.nav = async function (l) { var all = [].slice.call(document.querySelectorAll('nav [data-nav-target], .bottom-nav button, .desktop-sidebar button, nav button')); var hit = all.filter(function (e) { return e.dataset.navTarget === l || e.getAttribute('aria-label') === l || e.textContent.trim() === l; }); var b = hit.filter(big)[0] || hit[0]; if (!b) throw new Error('no tab ' + l); b.click(); await wait(900); };
  C.tap = async function (t, sel, wide) { var b = [].slice.call(document.querySelectorAll(wide ? 'button, [role=button], a, [role=tab]' : sel || 'main button, main [role=button], main a')).filter(function (e) { return big(e) && ((e.textContent || '').indexOf(t) >= 0 || (e.getAttribute('aria-label') || '').indexOf(t) === 0); }).sort(function (a, b) { return a.textContent.length - b.textContent.length; })[0]; if (!b && !wide) return C.tap(t, sel, true); if (!b) throw new Error('no ' + t); b.click(); await wait(900); };
  C.scroll = async function (y) { document.scrollingElement.scrollTo(0, y); await wait(450); };
  C.at = async function (sel, top, words) { var e = [].slice.call(document.querySelectorAll(sel)).filter(function (x) { return big(x) && (!words || x.textContent.indexOf(words) >= 0); })[0]; if (!e) throw new Error('no ' + (words || sel)); await C.scroll(Math.max(0, document.scrollingElement.scrollTop + e.getBoundingClientRect().top - top)); };
  C.fill = function (el, v) { var d = Object.getOwnPropertyDescriptor(el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value'); d.set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  C.save = async function () { for (var i = 0; i < 20; i++) { var b = [].slice.call(document.querySelectorAll('[role=dialog] button, [role=alertdialog] button')).filter(function (e) { return big(e) && e.textContent.trim() === 'Save'; })[0]; if (b) { b.click(); await wait(1300); return; } await wait(200); } throw new Error('no save'); };
  C.settings = async function () { await C.nav('Menu'); var b = [].slice.call(document.querySelectorAll('button')).filter(function (e) { return e.getAttribute('aria-label') === 'Settings'; }); (b.filter(big)[0] || b[0]).click(); await wait(900); };
  C.quick = async function (word) { var b = document.querySelector('nav .nav-center'); if (!b && word === 'NasrinAI') { await C.nav('NasrinAI'); return; } if (!b || (!big(b) && document.querySelector('.desktop-sidebar'))) { b = document.querySelector(word === 'Log' ? '.side-add' : '.desktop-sidebar [aria-label="NasrinAI"]'); if (b) { b.click(); await wait(900); return; } } b.click(); await wait(700); var o = [].slice.call(document.querySelectorAll('[role=dialog] button')).filter(function (e) { return e.textContent.trim() === word || e.getAttribute('aria-label') === word || e.textContent.indexOf(word) >= 0; })[0]; if (o) { o.click(); await wait(1100); } };
  C.say = async function (words) { var i = document.querySelector('textarea[placeholder*="NasrinAI"], input[placeholder*="NasrinAI"]'); if (!i) throw new Error('no composer'); C.fill(i, words); await wait(250); var b = document.querySelector('[aria-label="Send message"]'); if (!b) throw new Error('no send'); b.click(); await wait(1900); if (document.activeElement) document.activeElement.blur(); };
  C.go = {
    home: async function () { await C.nav('Home'); await C.scroll(0); }, flow: async function () { await C.nav('Home'); await C.at('.flow-card', OPT.top || 322); }, budgets: async function () { await C.nav('Home'); await C.at('.budget-card', OPT.top || 322); },
    spending: async function () { await C.nav('Home'); await C.at('main h2', OPT.top || 322, 'Spending This Month'); },
    wallet: async function () { await C.nav('Wallet'); await C.scroll(0); }, cards: async function () { await C.nav('Wallet'); await C.at('main h2', 130, 'My Cards'); },
    hidden: async function () { await C.go.home(); var b = [].slice.call(document.querySelectorAll('main button')).filter(function (e) { return /hide/i.test(e.getAttribute('aria-label') || ''); })[0]; b.click(); await wait(900); },
    transactions: async function () { await C.nav('Transactions'); await C.scroll(0); }, menu: async function () { await C.nav('Menu'); await C.scroll(0); },
    subs: async function () { await C.nav('Menu'); await C.tap('Subscriptions'); await C.scroll(0); }, subcal: async function () { await C.go.subs(); await C.tap('Calendar'); },
    planning: async function () { await C.nav('Menu'); await C.tap('Financial planning'); await C.scroll(0); }, bills: async function () { await C.go.planning(); await C.tap('Bills', 'main [role=tab], main .chip, main button'); }, goals: async function () { await C.go.planning(); await C.tap('Goals & Plans', 'main [role=tab], main .chip, main button'); }, owed: async function () { await C.go.planning(); await C.tap('Owed to you', 'main [role=tab], main .chip, main button'); }, debts: async function () { await C.go.planning(); await C.tap('Loans & debts', 'main [role=tab], main .chip, main button'); },
    scheduled: async function () { await C.nav('Menu'); await C.tap('Scheduled'); await C.scroll(0); }, settings: async function () { await C.settings(); },
    autolog: async function () { await C.settings(); await C.tap('Set Up Phone Automation'); await wait(900); }, voice: async function () { await C.go.autolog(); await C.tap('Voice shortcut', '.al-mode'); await wait(500); }, walletpay: async function () { await C.go.autolog(); await C.tap('Wallet payment', '.al-mode'); await wait(500); },
    away: async function () { await wait(300); },
    chatask: async function () { await C.quick('NasrinAI'); await C.say('Corner Café 185'); await wait(900); },
    chat: async function () { await C.go.chatask(); await C.save(); await wait(1500); }, chat2: async function () { await C.go.chat(); await C.say('Taxi 260'); await C.save(); await wait(700); await C.say('Salary 42000'); await C.save(); await wait(3600); },
    draft: async function () { await C.quick('Log'); await wait(500); var m = document.querySelector('.tx-note input'); C.fill(m, 'Corner Café'); await wait(200); for (var k of ['1', '8', '5']) { var b = [].slice.call(document.querySelectorAll('.tx-pad .k')).filter(function (e) { return e.textContent.trim() === k; })[0]; if (b) { b.click(); await wait(120); } } await wait(700); },
    review: async function () { location.hash = '#/log?amount=185&merchant=' + encodeURIComponent('Corner Café') + '&card=Everyday%20Card&src=voice_shortcut'; await wait(1800); },
    add: async function () { await C.quick('Log'); },
    scan: async function () { await C.settings(); await C.tap('Receipt Scanner'); await wait(500); var i = document.querySelector('input[aria-label="Upload a photo or screenshot"]'); var blob = await (await realFetch('/capture-receipt.png')).blob(); var dt = new DataTransfer(); dt.items.add(new File([blob], 'receipt.png', { type: 'image/png' })); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); await wait(900); await C.tap('Analyze with AI', '[role=dialog] button'); await wait(1600); },
    styles: async function () { await C.nav('Wallet'); await C.at('main h2', 130, 'My Cards'); }, mascots: async function () { await C.nav('Home'); await C.scroll(0); },
    theme: async function () { await C.settings(); await C.tap('Theme'); }, plans: async function () { await C.settings(); await C.tap('Plan & Usage'); await C.tap('View plans', '[role=dialog] button'); await wait(900); }, lock: async function () { await C.settings(); await C.at('main h2', 110, 'Security'); },
  };
  C.run = async function (name) { if (name !== 'away') for (var i = 0; i < 2; i++) { var d = document.querySelector('.rl-done'); if (d) { d.click(); await wait(500); } } await C.go[name](); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); await wait(500); return 'ok'; };
  /* On a simulator the Mac puts the next step in front of this file, starts MOVO and waits for the line below. */
  if (window.__captureGo) (async function () {
    var ready = function () { return document.querySelector('nav, .desktop-sidebar') && document.querySelector('main') && !document.querySelector('#movo-splash'); };
    var tell = function (why) { var q = function (s) { return document.querySelector(s) ? 1 : 0; };
      console.log('CAPTURE-STATE ' + why + ' at ' + Math.round(performance.now() / 1000) + 's beats ' + window.__captureBeat() + ' splash ' + q('#movo-splash') + ' leaving ' + q('#movo-splash.leaving') + ' session ' + q('.movo-session-splash') + ' restore ' + q('.movo-restore') + ' nav ' + q('nav') + ' main ' + q('main') + ' hidden ' + document.hidden + ' online ' + navigator.onLine + ' | ' + trace.splice(0).join(' ; ').slice(0, 6000)); };
    for (var i = 0; i < 600 && !ready(); i++) { await wait(250); if (i % 40 === 39) tell('waiting'); }
    tell(ready() ? 'opened' : 'gave up');
    await wait(window.__captureSettle || 3200);
    var said; try { said = await C.run(window.__captureGo); } catch (e) { said = 'FAILED ' + String(e && e.message || e); }
    console.log('CAPTURE-DONE ' + window.__captureGo + ' ' + said + ' ' + innerWidth + 'x' + innerHeight + '@' + devicePixelRatio);
  })();
})();
