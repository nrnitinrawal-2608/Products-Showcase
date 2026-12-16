/* Run with: node tests/test.js */
const assert = require('assert'), R = require('../engine.js'), Sample = require('../sample-data.js');
const T = '2026-12-16', d = n => R.addDays(T, n); let n = 0;
const test = (name, f) => { f(); n++; console.log('ok  ' + name); };
const base = x => Object.assign(R.blank('x'), { account: 'A', project: 'P' }, x);

test('the spreadsheet examples: the bad one is Act now, the good one is OK', () => {
  const bad = R.assess(base({ end: d(25), budget: 400, used: 368, changes: [{ type: 'Quote', amount: 0, date: d(-20) }, { type: 'Change order', amount: 0, date: d(-10) }],
    cases: [{ status: 'Open', opened: d(-40) }], mail: { lastIn: d(-2), lastOut: d(-13), waiting: d(-12), chases: 3, words: true }, health: 'Hot',
    answers: { J1: { yes: true, date: T }, J2: { yes: true, date: T } }, handover: ['Y', 'Y', 'Y', 'N', 'N', 'Y', 'N', 'Y', 'Y', 'Y'] }), T);
  assert.equal(bad.alert, 'Act now'); assert.equal(bad.next, 9); assert.equal(bad.prio, 'High'); assert.equal(bad.m.burn, 92); assert.equal(bad.m.cases, 40);
  const good = R.assess(base({ end: d(150), budget: 300, used: 120, changes: [], cases: [{ status: 'Closed', opened: d(-60) }], mail: { lastIn: d(-4), lastOut: d(-3), waiting: '', chases: 0, words: false } }), T);
  assert.equal(good.alert, 'OK'); assert.equal(good.reds + good.ambers, 0);
});
test('every limit switches exactly on its number, for all three priorities', () => {
  for (const priority of R.PRIORITIES) {
    const ok = { priority, term: 200, burn: 1, free: 0, cases: 0, unanswered: 0, silence: 0, chases: 0, words: false, health: 'Good', judge: 0, handover: 0 };
    assert.equal(R.score(ok).alert, 'OK');
    for (const [k, l] of Object.entries(R.RULES[priority])) {
      const step = k === 'term' ? 1 : -1;
      assert.equal(R.score({ ...ok, [k]: l.amber + step }).levels[k], 'ok', k);
      assert.equal(R.score({ ...ok, [k]: l.amber }).levels[k], 'amber', k);
      if (l.red != null) assert.equal(R.score({ ...ok, [k]: l.red }).levels[k], 'red', k);
    }
  }
});
const mail = (waiting, last) => ({ mail: { lastIn: last, lastOut: last, waiting, chases: 0, words: false } });
test('a customer waiting 5 working days is never OK', () => {
  for (const priority of R.PRIORITIES) assert.notEqual(R.assess(base({ priority, ...mail(R.workDaysAgo(T, 5), T) }), T).levels.unanswered, 'ok');
  assert.equal(R.assess(base(mail(R.workDaysAgo(T, 5), T)), T).levels.unanswered, 'red');
});
test('silence depends on the project: hot, normal, or low priority with a planned call', () => {
  const s = mail('', R.workDaysAgo(T, 4)), lv = x => R.assess(base({ ...s, ...x }), T).levels.silence;
  assert.equal(lv({}), 'ok'); assert.equal(lv({ health: 'Hot' }), 'red'); assert.equal(lv({ priority: 'High' }), 'red');
  const q = mail('', R.workDaysAgo(T, 12)), lw = x => R.assess(base({ ...q, priority: 'Low', ...x }), T).levels.silence;
  assert.equal(lw({}), 'amber'); assert.equal(lw({ nextCall: d(5) }), 'ok'); assert.equal(lw({ nextCall: d(-1) }), 'amber'); assert.equal(lw({ nextCall: d(5), health: 'Hot' }), 'red');
});
test('weekends are not counted', () => { assert.equal(R.workDays('2026-12-11', '2026-12-14'), 1); assert.equal(R.workDays('2026-12-11', '2026-12-13'), 0); for (let i = 0; i < 7; i++) for (const n of [0, 1, 5, 9]) assert.equal(R.workDays(R.workDaysAgo(d(i), n), d(i)), n); });
test('a project that is nearly finished is not red for hours', () => { const b = { budget: 100, used: 95 }; assert.equal(R.assess(base({ ...b, boardDone: 97 }), T).levels.burn, 'ok'); assert.equal(R.assess(base({ ...b, boardDone: 60 }), T).levels.burn, 'red'); });
test('an explained sign is not counted, and comes back after two weeks', () => {
  const x = n => R.assess(base({ end: d(10), fine: { term: { note: 'Renewal signed', date: d(-n) } } }), T);
  assert.equal(x(0).levels.term, 'fine'); assert.equal(x(0).reds, 0); assert.equal(x(14).levels.term, 'red');
});
test('stricter warns earlier, softer warns later', () => {
  for (const p of R.PRIORITIES) { const a = R.RULES[p], s = R.shift(a, -1), f = R.shift(a, 1); for (const k of Object.keys(a)) for (const c of Object.keys(a[k])) { if (k === 'term') assert.ok(s[k][c] > a[k][c] && f[k][c] < a[k][c]); else assert.ok(s[k][c] <= a[k][c] && f[k][c] > a[k][c], k); } }
});
test('how many reds and ambers are needed can be changed', () => {
  const m = { term: 60, burn: 70 }; assert.equal(R.score(m).alert, 'Caution'); assert.equal(R.score(m, { counts: { reds: 1, ambers: 3 } }).alert, 'Watch');
  assert.equal(R.score({ term: 1 }, { counts: { reds: 2, ambers: 2 } }).alert, 'Caution');
});
test('every box has a plain reason', () => { for (const p of Sample.build(T).projects) { const m = R.measure(p, T); for (const s of R.SIGNS) assert.ok(!/undefined|null|NaN/.test(R.explain(s.key, m)), s.key); for (const g of R.GROUPS) { const x = R.group(g.key, m); assert.ok(x.lines.length && !/undefined|null|NaN/.test(x.text + x.lines), g.key); } } });
test('missing data is never called OK', () => { const a = R.assess(base({}), T); assert.equal(a.alert, 'No data'); assert.equal(a.missing, 11); });
test('a project on hold is not scored', () => assert.equal(R.assess(base({ status: 'On hold', end: d(1) }), T).alert, 'Not active'));
test('an escalated case is red at any age', () => assert.equal(R.assess(base({ cases: [{ status: 'Open', opened: d(-1), escalated: true }] }), T).next, 4));
test('old answers and explained answers do not count', () => {
  assert.equal(R.assess(base({ answers: { J1: { yes: true, date: d(-36) } } }), T).m.judge, null);
  assert.equal(R.assess(base({ answers: { J1: { yes: true, date: T, explained: true } } }), T).alert, 'OK');
});
test('a sign that is switched off is ignored', () => assert.equal(R.score({ burn: 95, chases: 0 }, { off: ['burn'] }).alert, 'OK'));
test('dates: clear ones work, unclear ones are refused', () => {
  assert.equal(R.parseDate('16 Dec 2026'), T); assert.equal(R.parseDate('2026-12-16'), T); assert.equal(R.parseDate(''), '');
  for (const x of ['12/11/2026', '2026-02-30', 'soon']) assert.equal(R.parseDate(x), null, x);
});
test('CSV: quotes, commas, new lines and tabs', () => {
  assert.deepEqual(R.parseCSV('a,b\r\n"x, ""y""","1\n2"\n'), [['a', 'b'], ['x, "y"', '1\n2']]);
  assert.deepEqual(R.parseCSV('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
});
test('CSV: company names match with or without Pte Ltd', () => {
  let id = 0; const nid = () => 'n' + id++;
  let r = R.importFeed([], 'projects', 'Account,Project,End date,Hours budget,Hours used\nTavimoor Retail,Move,16 Jan 2027,"1,000",950\nBad,One,01/02/2027,5,x', nid);
  assert.equal(r.used, 1); assert.equal(r.skipped.length, 1); assert.equal(r.projects[0].budget, 1000);
  const c = R.importFeed(r.projects, 'cases', 'Account,Opened,Status\nTAVIMOOR RETAIL PTE. LTD.,2026-10-01,Open\nNobody,2026-10-01,Open', nid);
  assert.equal(c.projects[0].cases.length, 1); assert.match(c.skipped[0], /not in your project list/);
  assert.equal(r.projects[0].cases, null);
  assert.ok(R.importFeed([], 'cases', 'Foo\n1', nid).error);
});
test('every template can be loaded back in', () => {
  let ps = R.importFeed([], 'projects', R.toCSV([R.FEEDS.projects.cols, R.FEEDS.projects.eg]), () => 'a').projects;
  for (const t of ['changes', 'cases', 'mail', 'health']) { const r = R.importFeed(ps, t, R.toCSV([R.FEEDS[t].cols, R.FEEDS[t].eg])); assert.ok(!r.error && !r.skipped.length, t); ps = r.projects; }
  assert.equal(R.assess(ps[0], T).alert, 'Act now');
});
test('an old email file with the word "Chases" still loads', () => { const p = [base({ account: 'Zed' })]; assert.equal(R.importFeed(p, 'mail', 'Account,Chases in 14 days\nZed,4').projects[0].mail.chases, 4); });
test('a project file without a Priority column keeps the priority you set', () => { const p = [base({ account: 'Zed', project: 'P', priority: 'High' })]; assert.equal(R.importFeed(p, 'projects', 'Account,Project\nZed,P').projects[0].priority, 'High'); });
test('exported cells cannot run as Excel formulas', () => assert.equal(R.toCSV([['=1+1', 'a,b']]), `'=1+1,"a,b"`));
test('the example: caution in week 5, act now in week 7, the board turns in week 10', () => {
  const w = Sample.story(T), a = w.map(x => R.score(x.m).alert);
  assert.deepEqual(a, ['Watch', 'Watch', 'Watch', 'Watch', 'Caution', 'Caution', ...Array(6).fill('Act now')]);
  assert.equal(w.findIndex(x => x.board !== 'On track') + 1, 10);
});
test('the example ends on the same numbers as the live sample project', () => {
  const now = R.assess(Sample.build(T).projects[0], T).m, last = Sample.story(T)[11].m; assert.deepEqual(now, last);
});
test('sample projects look the same on any day of the week', () => {
  const want = ['Act now', 'Act now', 'Caution', 'Caution', 'Watch', 'OK', 'OK', 'Not active'];
  for (let i = 0; i < 14; i++) assert.deepEqual(Sample.build(d(i)).projects.map(p => R.assess(p, d(i)).alert), want, 'day ' + i);
});
test('every warning in the sample action log matches the week by week history', () => {
  for (let i = 0; i < 14; i++) { const b = Sample.build(d(i)); b.log.forEach(l => { const p = b.projects.find(x => x.account === l.account), s = R.score(b.history.find(h => h.pid === p.id && h.date === l.date).m); assert.equal(s.alert, l.alert, l.account); assert.equal(R.ACTIONS[s.next], l.action, l.account); }); }
});
test('the support message names the escalated case, not just the oldest one', () => {
  const p = base({ cases: [{ id: '1', subject: 'Old', status: 'Open', opened: d(-20) }, { id: '2', subject: 'Urgent', status: 'Open', opened: d(-1), escalated: true }] }), a = R.assess(p, T), t = R.draft(p, a.m, a.next, T);
  assert.match(t, /Case 2 \(Urgent\) is escalated, and it has been open for 1 day\./);
});
test('the message thanks the customer for concerns only if they raised some', () => {
  const t = k => { const p = base({ answers: { [k]: { yes: true, date: T } } }), a = R.assess(p, T); assert.equal(a.next, 9); return R.draft(p, a.m, a.next, T); };
  assert.match(t('J2'), /Thank you for telling us/); assert.doesNotMatch(t('J1'), /Thank you for telling us/);
});
test('files: dates in the future and more than 100% done are refused, not shown as OK', () => {
  const p = [base({ account: 'Zed' })];
  assert.match(R.importFeed(p, 'cases', 'Account,Opened\nZed,2026-12-17', null, T).skipped[0], /future/);
  assert.match(R.importFeed(p, 'mail', 'Account,Last from us\nZed,2027-01-01', null, T).skipped[0], /future/);
  assert.match(R.importFeed(p, 'projects', 'Account,Project,Board % done\nZed,P,140', null, T).skipped[0], /more than 100/);
});
test('if the board is at risk, the next step is never "Nothing needed"', () => {
  for (const board of ['At risk', 'Late']) assert.equal(R.assess(base({ board, health: 'Good' }), T).next, 'board');
  assert.equal(R.assess(base({ board: 'On track', health: 'Good' }), T).next, 'none');
});
test('customer success: Warm is amber, Hot is red and brings the High rules', () => {
  const s = h => R.assess(base({ health: h }), T); assert.equal(s('Warm').levels.health, 'amber'); assert.equal(s('Warm').prio, 'Normal'); assert.equal(s('Hot').levels.health, 'red'); assert.equal(s('Hot').prio, 'High');
});
test('explaining the last bad sign turns the project OK, and drops the High rules it caused', () => {
  const p = base({ mail: { lastIn: R.workDaysAgo(T, 3), lastOut: '', waiting: '', chases: 0, words: true } }); assert.equal(R.assess(p, T).alert, 'Act now');
  p.fine = { words: { note: 'It was about next year', date: T } }; const a = R.assess(p, T); assert.equal(a.alert, 'OK'); assert.equal(a.prio, 'Normal'); assert.equal(R.group('contact', a.m).text, 'OK, explained');
});
console.log(`\n${n} tests passed`);
