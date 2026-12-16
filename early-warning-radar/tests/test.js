/* Run with: node tests/test.js */
const assert = require('assert'), R = require('../engine.js'), Sample = require('../sample-data.js');
const T = '2026-12-16', d = n => R.addDays(T, n); let n = 0;
const test = (name, f) => { f(); n++; console.log('ok  ' + name); };
const base = x => Object.assign(R.blank('x'), { account: 'A', project: 'P' }, x);

test('gives the same result as the original spreadsheet: the bad example', () => {
  const p = base({ end: d(25), budget: 400, used: 368, changes: [{ type: 'Quote', amount: 0, date: d(-20) }, { type: 'Change order', amount: 0, date: d(-10) }],
    cases: [{ status: 'Open', opened: d(-40) }], mail: { lastIn: d(-2), lastOut: d(-13), waiting: d(-12), chases: 3, words: true }, health: 'Hot',
    answers: { J1: { yes: true, date: T }, J2: { yes: true, date: T } }, handover: ['Y', 'Y', 'Y', 'N', 'N', 'Y', 'N', 'Y', 'Y', 'Y'] });
  const a = R.assess(p, T);
  assert.equal(a.alert, 'Act now'); assert.equal(a.reds, 6); assert.equal(a.next, 9);
  // The spreadsheet counts the PM answers twice (5 ambers). Here each sign counts once (4).
  assert.equal(a.ambers, 4); assert.equal(a.m.burn, 92); assert.equal(a.m.cases, 40); assert.equal(a.m.silence, 2);
});
test('gives the same result as the original spreadsheet: the good example', () => {
  const a = R.assess(base({ end: d(150), budget: 300, used: 120, changes: [], cases: [{ status: 'Closed', opened: d(-60) }], mail: { lastIn: d(-4), lastOut: d(-3), waiting: '', chases: 0, words: false } }), T);
  assert.equal(a.alert, 'OK'); assert.equal(a.reds + a.ambers, 0);
});
test('every limit switches exactly on its number', () => {
  const ok = { term: 61, burn: 69.9, free: 0, cases: 29, unanswered: 6, silence: 20, chases: 1, words: false, health: 'Good', judge: 0, handover: 2 };
  assert.equal(R.score(ok).alert, 'OK');
  for (const [k, l] of Object.entries(R.LIMITS)) {
    assert.equal(R.score({ ...ok, [k]: l.amber }).levels[k], 'amber', k);
    if (l.red != null) assert.equal(R.score({ ...ok, [k]: l.red }).levels[k], 'red', k);
  }
  assert.equal(R.score({ ...ok, term: 60 }).alert, 'Watch'); assert.equal(R.score({ ...ok, term: 60, burn: 70 }).alert, 'Caution');
});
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
  let r = R.importFeed([], 'projects', 'Account,Project,End date,Hours budget,Hours used\nContoso Retail,Move,16 Jan 2027,"1,000",950\nBad,One,01/02/2027,5,x', nid);
  assert.equal(r.used, 1); assert.equal(r.skipped.length, 1); assert.equal(r.projects[0].budget, 1000);
  const c = R.importFeed(r.projects, 'cases', 'Account,Opened,Status\nCONTOSO RETAIL PTE. LTD.,2026-10-01,Open\nNobody,2026-10-01,Open', nid);
  assert.equal(c.projects[0].cases.length, 1); assert.match(c.skipped[0], /not in your project list/);
  assert.equal(r.projects[0].cases, null);
  assert.ok(R.importFeed([], 'cases', 'Foo\n1', nid).error);
});
test('every template can be loaded back in', () => {
  let ps = R.importFeed([], 'projects', R.toCSV([R.FEEDS.projects.cols, R.FEEDS.projects.eg]), () => 'a').projects;
  for (const t of ['changes', 'cases', 'mail', 'health']) { const r = R.importFeed(ps, t, R.toCSV([R.FEEDS[t].cols, R.FEEDS[t].eg])); assert.ok(!r.error && !r.skipped.length, t); ps = r.projects; }
  assert.equal(R.assess(ps[0], T).alert, 'Act now');
});
test('exported cells cannot run as Excel formulas', () => assert.equal(R.toCSV([['=1+1', 'a,b']]), `'=1+1,"a,b"`));
test('the example: caution in week 5, act now in week 7, the board turns in week 10', () => {
  const w = Sample.story(T), a = w.map(x => R.score(x.m).alert);
  assert.deepEqual(a, ['Watch', 'Watch', 'Watch', 'Watch', 'Caution', 'Caution', ...Array(6).fill('Act now')]);
  assert.equal(w.findIndex(x => x.board !== 'On track') + 1, 10);
});
test('the example ends on the same numbers as the live sample project', () => {
  const now = R.assess(Sample.build(T).projects[0], T).m, last = Sample.story(T)[11].m; assert.deepEqual(now, last);
});
test('sample projects cover every alert', () => {
  const a = Sample.build(T).projects.map(p => R.assess(p, T).alert); console.log('    ' + a.join(' | '));
  for (const x of ['Act now', 'Caution', 'Watch', 'OK', 'Not active']) assert.ok(a.includes(x), x);
});
console.log(`\n${n} tests passed`);
