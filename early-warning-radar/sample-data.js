/* Made-up customers and numbers. Dates are counted from today, so the demo never goes out of date. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./engine.js'));
  else root.Sample = make(root.Radar);
})(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';
  const WEEKS = 12, PLAN_WEEKS = 20;
  // One project, week by week. Arrays run from week 1 to week 12.
  const S = {
    burn: [5, 10, 16, 22, 30, 38, 47, 55, 62, 69, 74, 78], done: [5, 10, 15, 20, 25, 30, 34, 38, 41, 44, 46, 48],
    free: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], cases: [0, 2, 9, 16, 23, 30, 37, 44, 51, 58, 65, 72],
    unanswered: [0, 0, 0, 0, 1, 3, 0, 1, 3, 2, 0, 2], silence: [1, 2, 1, 3, 1, 2, 3, 1, 3, 2, 2, 2],
    chases: [0, 0, 0, 1, 2, 2, 3, 3, 4, 3, 3, 3], words: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1],
    health: ['Good', 'Good', 'Good', 'Good', 'Good', 'Good', 'Good', 'Good', 'Warm', 'Warm', 'Warm', 'Warm'],
    board: ['On track', 'On track', 'On track', 'On track', 'On track', 'On track', 'On track', 'On track', 'On track', 'At risk', 'At risk', 'Late']
  };
  const NOTES = [
    'Kick-off. Three things are missing from the sales handover, so it starts on Watch.', 'A support case is opened: sync stops on large folders.',
    'The case is still open. Tasks on the board are moving.', 'The project manager sends one follow-up for the site list.',
    'Second follow-up for the site list. With the handover gaps, that makes two ambers: Caution.', 'The support case is now 30 days old, and the customer has waited 3 working days for a reply from us.',
    'Third follow-up in two weeks. This is the first red. It is time to send one summary of everything that is open.', 'We give two extra weeks at no charge. The board still says On track.',
    'Customer success now rates the customer Warm. The support case is 51 days old.', 'The customer asks about the "way forward", so the stricter High priority rules now apply. The board now says At risk.',
    'Hours are at 74%, but only 46% of the work is done.', 'The board says Late.'
  ];
  function story(today) {
    return S.burn.map((_, i) => ({
      week: i + 1, date: R.addDays(today, (i + 1 - WEEKS) * 7), board: S.board[i], done: S.done[i], note: NOTES[i],
      m: { priority: 'Normal', nextCall: '', done: S.done[i], fine: [], term: (PLAN_WEEKS - i - 1) * 7, burn: S.burn[i], free: S.free[i], cases: S.cases[i], escalated: false, unanswered: S.unanswered[i],
        silence: S.silence[i], chases: S.chases[i], words: !!S.words[i], health: S.health[i], judge: null, instant: false, handover: 3 }
    }));
  }
  function build(today) {
    const d = n => R.addDays(today, n), Y = 'Y', N = 'N', all = Array(10).fill(Y);
    const gaps = (...i) => all.map((y, k) => i.includes(k) ? N : y);
    const ans = (o) => Object.fromEntries(Object.entries(o).map(([k, yes]) => [k, { yes, date: d(-6), explained: false, note: '' }]));
    const w = n => R.workDaysAgo(today, n); // dates in working days, so the demo looks the same on any day of the week
    const mail = (lastIn, lastOut, waiting, chases, words, note) => ({ lastIn: w(lastIn), lastOut: w(lastOut), waiting: waiting ? w(waiting) : '', chases, words: !!words, note: note || '' });
    const P = (id, account, project, pm, end, budget, used, board, boardDone, x) => Object.assign(R.blank(id), { account, project, pm, end: d(end), budget, used, board, boardDone, changes: [], cases: [], health: 'Good', handover: all, updated: today }, x);
    const projects = [
      P('s1', 'Tavimoor Retail', 'File share migration, 6 sites', 'Asha', 56, 600, 468, 'Late', 48, { changes: [{ type: 'Change order', amount: 0, date: d(-30), note: 'Two extra weeks, no charge' }], cases: [{ id: '10482', subject: 'Sync stops on large folders', status: 'Open', opened: d(-72), escalated: false }], mail: mail(2, 3, 2, 3, 1, 'Asked about the "way forward"'), health: 'Warm', handover: gaps(3, 5, 6), due: d(1), remark: 'Call with their IT head' }),
      P('s2', 'Kestrowyn Bank', 'Ransomware recovery setup', 'Daniel', 24, 320, 262, 'On track', 71, { priority: 'High', changes: [{ type: 'Quote', amount: 0, date: d(-18), note: 'Free add-on' }], mail: mail(6, 2, 6, 1, 0, 'Asked who signs off the recovery test'), answers: ans({ J3: true, J4: false, J8: true, J10: false }), due: today, remark: 'Agree who signs off' }),
      P('s3', 'Fennimarsh Health', 'Branch office rollout, 14 sites', 'Asha', 118, 480, 350, 'On track', 52, { cases: [{ id: '10561', subject: 'Slow file open at two sites', status: 'Open', opened: d(-34), escalated: false }], mail: mail(2, 1, 0, 1, 0), due: d(5), remark: 'Review hours with the team' }),
      P('s4', 'Quillanberry Foods', 'Old file server replacement', 'Meera', 48, 260, 148, 'On track', 60, { mail: mail(8, 7, 0, 0, 0, 'Sponsor is on leave'), due: d(6), remark: 'Sponsor is on leave' }),
      P('s5', 'Pendrovia Logistics', 'Cloud storage pilot', 'Daniel', 95, 150, 60, 'On track', 45, { mail: mail(2, 1, 0, 2, 0), remark: 'Waiting for the test users' }),
      P('s6', 'Zunavale Media', 'Large media archive move', 'Meera', 140, 700, 245, 'At risk', 33, { priority: 'High', cases: [{ id: '10590', subject: 'Question about folder limits', status: 'Open', opened: d(-9), escalated: false }, { id: '10533', subject: 'Slow preview of large files', status: 'Closed', opened: d(-53), escalated: false }], mail: mail(1, 1, 0, 0, 0) }),
      P('s7', 'Mistravane Air', 'Second site failover test', 'Asha', 82, 200, 96, 'On track', 50, { priority: 'Low', nextCall: d(6), mail: mail(9, 8, 0, 0, 0), remark: 'Quiet until the next call' }),
      P('s8', 'Drumbleforth Works', 'Design team file access', 'Daniel', 160, 180, 40, '', 20, { status: 'On hold', mail: mail(28, 27, 0, 0, 0, 'Customer asked to pause') })
    ];
    const log = [
      { id: 'l1', date: d(-35), account: 'Tavimoor Retail', alert: 'Act now', action: R.ACTIONS[7], owner: 'Asha', due: d(-33), outcome: 'Still open', closed: '' },
      { id: 'l2', date: d(-28), account: 'Mistravane Air', alert: 'Act now', action: R.ACTIONS[1], owner: 'Asha', due: d(-27), outcome: 'Fixed', closed: d(-26) },
      { id: 'l3', date: d(-21), account: 'Zunavale Media', alert: 'Act now', action: R.ACTIONS[4], owner: 'Meera', due: d(-18), outcome: 'False alarm', closed: d(-20) },
      { id: 'l4', date: d(-14), account: 'Pendrovia Logistics', alert: 'Act now', action: R.ACTIONS[7], owner: 'Daniel', due: d(-10), outcome: 'Fixed', closed: d(-9) }
    ];
    const history = story(today).map(x => ({ pid: 's1', date: x.date, m: x.m, board: x.board }));
    // Earlier weeks for the other projects: fewer hours used and fewer follow-ups, plus the three problems that are in the action log.
    projects.slice(1, 7).forEach(p => { for (let k = 5; k > 0; k--) {
      const old = Object.assign({}, p, { used: p.used - Math.round(p.budget * 0.05 * k), boardDone: Math.max(0, p.boardDone - 4 * k), mail: Object.assign({}, p.mail, { waiting: '', lastIn: R.addDays(d(-7 * k), -1), lastOut: R.addDays(d(-7 * k), -1), chases: Math.max(0, p.mail.chases - k) }) }), then = d(-7 * k);
      if (p.id === 's7' && k === 4) old.mail.waiting = R.workDaysAgo(then, 8);
      if (p.id === 's6' && k >= 3) old.cases = p.cases.map(c => c.id === '10533' ? Object.assign({}, c, { status: 'Open' }) : c);
      if (p.id === 's5' && k === 2) old.mail.chases = 3;
      history.push({ pid: p.id, date: d(-7 * k), m: R.measure(old, d(-7 * k)), board: p.id === 's6' && k > 2 ? 'On track' : p.board });
    } });
    return { projects, log, history };
  }
  return { build, story };
});
