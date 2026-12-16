/* The scoring rules. No screen code here, so the rules can be tested on their own. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Radar = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // dir 'low' = smaller is worse. dir 'high' = bigger is worse. dir 'set' = fixed values, no limits to edit.
  const SIGNS = [
    { key: 'term', group: 'contract', label: 'Contract term: days left', row: 'Contract term, days left', source: 'Project list', dir: 'low', unit: 'days', help: 'How many days are left before the contract ends.' },
    { key: 'burn', group: 'hours', label: 'Hours used', row: 'Hours used', source: 'Project list', dir: 'high', unit: '%', help: 'How much of the hours budget is gone. It stays OK if the work is at least as far along as the hours.' },
    { key: 'free', group: 'hours', label: 'Change orders and free work, last 90 days', row: 'Changes, last 90 days', source: 'CRM', dir: 'high', unit: '', help: 'Extra or free work that was added. It counts every change order, and every quote with an amount of 0. Two or more can mean the scope was not clear.' },
    { key: 'cases', group: 'support', label: 'Oldest open support case', row: 'Oldest support case, days', source: 'Support tool', dir: 'high', unit: 'days', help: 'How long the oldest support case has been open. An escalated case is always red.' },
    { key: 'unanswered', group: 'contact', label: 'Customer is waiting for our reply', row: 'Waiting for our reply, working days', source: 'Email', dir: 'high', unit: 'working days', help: 'The customer asked us something, and nobody has answered yet.' },
    { key: 'silence', group: 'contact', label: 'No contact, from us or the customer', row: 'No contact, working days', source: 'Email', dir: 'high', unit: 'working days', help: 'No email or call in either direction. A low priority project can wait for its next planned call, until the red limit. A hot one cannot.' },
    { key: 'chases', group: 'contact', label: 'Follow-ups we sent, last 14 days', row: 'Follow-ups, last 14 days', source: 'Email', dir: 'high', unit: '', help: 'How many times we had to ask the customer again for the same thing.' },
    { key: 'words', group: 'contact', label: 'Customer is questioning the project', row: 'Questioning the project', source: 'Email', dir: 'set', unit: '', help: 'The customer used words like "way forward", "refund" or "re-evaluate".' },
    { key: 'health', group: 'team', label: 'Customer success rating', row: 'Customer success rating', source: 'Customer success', dir: 'set', unit: '', help: 'What the customer success team thinks. Warm means they are worried. Hot means the customer is unhappy.' },
    { key: 'judge', group: 'team', label: "Project manager's own answers", row: 'Project manager answers', source: 'Project manager', dir: 'set', unit: '', help: 'Ten yes or no questions about things no tool can see.' },
    { key: 'handover', group: 'team', label: 'Gaps in the sales handover', row: 'Sales handover gaps', source: 'Handover checklist', dir: 'high', unit: 'gaps', amberOnly: true, help: 'Things sales did not pass on at the start, like success criteria or a named sponsor.' }
  ];
  const GROUPS = [
    { key: 'contract', label: 'Contract term', help: 'Days left on the contract' },
    { key: 'hours', label: 'Hours and changes', help: 'Hours used, and change orders or free work' },
    { key: 'support', label: 'Support', help: 'The oldest open support case' },
    { key: 'contact', label: 'Customer contact', help: 'Replies we owe, silence, follow-ups, and worrying words' },
    { key: 'team', label: 'Team view', help: 'Customer success rating, project manager answers, and handover gaps' }
  ];

  // Three sets of rules. An important project gets a warning earlier.
  const PRIORITIES = ['High', 'Normal', 'Low'];
  const RULES = {
    High: { term: { amber: 90, red: 45 }, burn: { amber: 60, red: 80 }, free: { amber: 1, red: 2 }, cases: { amber: 15, red: 30 }, unanswered: { amber: 1, red: 2 }, silence: { amber: 2, red: 4 }, chases: { amber: 2, red: 3 }, handover: { amber: 1 } },
    Normal: { term: { amber: 60, red: 30 }, burn: { amber: 70, red: 90 }, free: { amber: 1, red: 2 }, cases: { amber: 30, red: 45 }, unanswered: { amber: 2, red: 5 }, silence: { amber: 5, red: 10 }, chases: { amber: 2, red: 3 }, handover: { amber: 3 } },
    Low: { term: { amber: 45, red: 20 }, burn: { amber: 80, red: 95 }, free: { amber: 2, red: 3 }, cases: { amber: 45, red: 60 }, unanswered: { amber: 3, red: 7 }, silence: { amber: 10, red: 20 }, chases: { amber: 3, red: 5 }, handover: { amber: 5 } }
  };
  const COUNTS = { reds: 1, ambers: 2 };
  const FIRST_THREE = ['burn', 'cases', 'chases'];
  const FINE_DAYS = 14;

  // One step stricter (dir -1, warns earlier) or softer (dir 1, warns later).
  function shift(set, dir) {
    const out = JSON.parse(JSON.stringify(set));
    SIGNS.filter(s => out[s.key]).forEach(s => {
      const l = out[s.key], d = s.dir === 'low' ? -dir : dir;
      Object.keys(l).forEach(k => { const step = s.key === 'burn' ? 5 : Math.max(1, Math.round(l[k] * 0.2)); l[k] = Math.max(s.dir === 'low' ? 0 : 1, l[k] + d * step); if (s.key === 'burn') l[k] = Math.min(100, l[k]); });
      if (l.red != null && s.dir !== 'low') l.red = Math.max(l.red, l.amber);
    });
    return out;
  }

  const QUESTIONS = [
    { id: 'J1', instant: true, text: 'Something was marked done, but I am not sure it is really fixed' },
    { id: 'J2', instant: true, text: 'The customer or partner has questioned the future of the project' },
    { id: 'J3', text: 'The executive sponsor has not been involved in the last 30 days' },
    { id: 'J4', text: 'One or more prerequisites are still not ready' },
    { id: 'J5', text: 'Work is happening outside the SOW, without a change request' },
    { id: 'J6', text: 'A key person on the customer side is leaving or changing role' },
    { id: 'J7', text: 'A partner leads the project, and I do not hear from the customer directly every two weeks' },
    { id: 'J8', text: 'A deliverable has waited more than two weeks for customer sign-off' },
    { id: 'J9', text: 'A third party is blocking us and has not given a date' },
    { id: 'J10', text: 'The customer has not agreed to the current plan in writing' }
  ];
  const ANSWER_DAYS = 35;

  const HANDOVER = [
    'Contract end date and renewal date', 'Hours budget and rate type', 'What was promised before the sale',
    'Success criteria in writing', 'What the customer bought, checked against the current product',
    'Prerequisites signed by the customer', 'Executive sponsor named, with a meeting rhythm',
    'Who talks to the customer, us or the partner', 'Third parties involved, and how fast they respond',
    'Open support cases'
  ];

  const PHRASES = ['conclusion call', 'discontinue', 'refund', 'way forward', 're-evaluate', 'terminate',
    'future of the project', 'escalate to management', 'not satisfied', 'recommendation against'];

  const ACTIONS = {
    9: 'Book a call with both executives, and name who owns the fix',
    1: "Reply to the customer's open question today",
    2: 'Get back in touch with the sponsor this week',
    3: 'Agree whether to extend or close, before the contract ends',
    4: 'Raise the support case with the support manager',
    5: 'Agree one position with the account manager on free or extra work',
    6: 'Review hours against the remaining work with the delivery lead',
    7: 'Send the customer one summary of everything that is open',
    8: 'Make a joint plan with customer success',
    check: 'Check the amber signs, then answer the 10 questions',
    watch: 'Nothing now. Look again next week',
    none: 'Nothing needed',
    board: 'Ask the project manager why the board is not on track',
    nodata: 'Add some data for this project first'
  };

  /* ---------- dates ---------- */
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const pad = n => String(n).padStart(2, '0');
  function iso(y, m, d) {
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
  }
  // Accepts 2026-12-16 and 16 Dec 2026. Refuses 12/11/2026, because it can mean two different days.
  function parseDate(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return '';
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/);
    if (m) return iso(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3})[a-z]*[ -](\d{4})$/);
    if (m) { const i = MONTHS.indexOf(m[2].toLowerCase()); return i < 0 ? null : iso(+m[3], i + 1, +m[1]); }
    return null;
  }
  const niceDate = s => { const [, m, d] = s.split('-').map(Number), w = MONTHS[m - 1]; return `${d} ${w[0].toUpperCase()}${w.slice(1)}`; };
  const dayNo = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const addDays = (s, n) => new Date((dayNo(s) + n) * 864e5).toISOString().slice(0, 10);
  const since = (s, today) => Math.max(0, dayNo(today) - dayNo(s));
  // Monday to Friday only, so a question sent on Friday is 1 day old on Monday. Public holidays are not known.
  const isWork = n => { const d = ((n + 4) % 7 + 7) % 7; return d !== 0 && d !== 6; };
  function workDays(s, today) { let n = 0; for (let d = dayNo(s) + 1, e = dayNo(today); d <= e; d++) if (isWork(d)) n++; return n; }
  function workDaysAgo(today, n) { let d = dayNo(today); while (n > 0) { if (isWork(d)) n--; d--; } return addDays(today, d - dayNo(today)); }

  /* ---------- project -> numbers ---------- */
  // null = we have no data for this sign. That is shown as "No data", never as "OK".
  function measure(p, today) {
    const m = { priority: p.priority || 'Normal', nextCall: p.nextCall && dayNo(p.nextCall) >= dayNo(today) ? p.nextCall : '', done: p.boardDone };
    const past = d => d && dayNo(d) <= dayNo(today);
    m.term = p.end ? dayNo(p.end) - dayNo(today) : null;
    m.burn = p.budget > 0 && p.used != null ? Math.round(p.used / p.budget * 100) : null;
    m.free = p.changes ? p.changes.filter(c => past(c.date) && dayNo(today) - dayNo(c.date) <= 90 && (c.type === 'Change order' || c.amount === 0)).length : null;
    const open = p.cases ? p.cases.filter(c => c.status !== 'Closed' && (!c.opened || past(c.opened))) : null;
    m.cases = open ? open.reduce((a, c) => c.opened ? Math.max(a, since(c.opened, today)) : a, 0) : null;
    m.escalated = !!open && open.some(c => c.escalated);
    const e = p.mail;
    m.unanswered = e ? (e.waiting ? workDays(e.waiting, today) : 0) : null;
    const last = e ? [e.lastIn, e.lastOut].filter(Boolean).sort().pop() : null;
    m.silence = last ? workDays(last, today) : null;
    m.chases = e && e.chases != null ? e.chases : null;
    m.words = e && e.words != null ? !!e.words : null;
    m.health = p.health || null;
    const ans = Object.entries(p.answers || {}).filter(([, a]) => past(a.date) && dayNo(today) - dayNo(a.date) <= ANSWER_DAYS);
    const yes = ans.filter(([, a]) => a.yes && !a.explained).map(([id]) => id);
    m.judge = ans.length ? yes.length : null;
    m.instant = yes.some(id => QUESTIONS.find(q => q.id === id && q.instant));
    const h = (p.handover || []).filter(Boolean);
    m.handover = h.length ? h.filter(x => x === 'N').length : null;
    m.fine = Object.keys(p.fine || {}).filter(k => past(p.fine[k].date) && dayNo(today) - dayNo(p.fine[k].date) < FINE_DAYS);
    return m;
  }

  // A project in trouble gets the High rules, whatever its priority says.
  const counts = (m, k) => !(m.fine || []).includes(k); // a sign that was explained does not count
  const bumped = m => m.words && counts(m, 'words') ? 'the customer is questioning the project' : m.health === 'Hot' && counts(m, 'health') ? 'customer success rates it Hot' : m.escalated && counts(m, 'cases') ? 'a support case is escalated' : '';
  const rulesFor = m => bumped(m) ? 'High' : m.priority || 'Normal';
  const setup = o => ({ rules: (o && o.rules) || RULES, counts: (o && o.counts) || COUNTS, off: (o && o.off) || [] });

  function level(key, m, limits, prio) {
    const v = m[key], l = limits[key], s = SIGNS.find(x => x.key === key);
    if (key === 'cases' && m.escalated) return 'red';
    if (v == null) return 'none';
    if (key === 'words') return v ? 'red' : 'ok';
    if (key === 'health') return v === 'Hot' ? 'red' : v === 'Warm' ? 'amber' : 'ok';
    if (key === 'judge') return m.instant ? 'red' : v > 0 ? 'amber' : 'ok';
    if (key === 'burn' && m.done != null && m.done >= v) return 'ok';
    const hit = x => x != null && (s.dir === 'low' ? v <= x : v >= x);
    if (!s.amberOnly && hit(l.red)) return 'red';
    if (key === 'silence' && prio === 'Low' && m.nextCall) return 'ok';
    return hit(l.amber) ? 'amber' : 'ok';
  }

  function score(m, opts) {
    const { rules, counts, off } = setup(opts), prio = rulesFor(m), limits = rules[prio], levels = {};
    SIGNS.forEach(s => {
      const x = off.includes(s.key) ? 'off' : level(s.key, m, limits, prio);
      levels[s.key] = (x === 'red' || x === 'amber') && (m.fine || []).includes(s.key) ? 'fine' : x;
    });
    const n = k => Object.values(levels).filter(x => x === k).length;
    const reds = n('red'), ambers = n('amber'), missing = n('none'), on = SIGNS.length - n('off');
    const alert = reds >= counts.reds ? 'Act now' : reds || ambers >= counts.ambers ? 'Caution' : ambers ? 'Watch' : missing === on ? 'No data' : 'OK';
    const red = k => levels[k] === 'red';
    const next = red('words') || red('judge') ? 9 : red('unanswered') ? 1 : red('silence') ? 2 : red('term') ? 3 :
      red('cases') ? 4 : red('free') ? 5 : red('burn') ? 6 : red('chases') ? 7 : red('health') ? 8 :
      alert === 'Caution' ? 'check' : alert === 'Watch' ? 'watch' : alert === 'No data' ? 'nodata' : 'none';
    return { alert, levels, reds, ambers, missing, next, prio };
  }

  function assess(p, today, opts) {
    const m = measure(p, today);
    if (p.status !== 'Active') return { m, alert: 'Not active', levels: {}, reds: 0, ambers: 0, missing: 0, next: 'none', prio: m.priority };
    const s = score(m, opts);
    // The board can know something these signs don't, so never say "Nothing needed" when the board is amber or red.
    if ((s.alert === 'OK' || s.alert === 'Watch') && ['At risk', 'Late'].includes(p.board)) s.next = 'board';
    return Object.assign({ m }, s);
  }

  // "Amber from 2, red from 5 working days"
  function ruleText(key, l) {
    const s = SIGNS.find(x => x.key === key), u = s.unit === '%' ? '%' : s.unit ? ' ' + s.unit : '';
    if (key === 'words') return 'Yes is red.';
    if (key === 'health') return 'Warm is amber, Hot is red.';
    if (key === 'judge') return 'Any yes is amber. Yes to question 1 or 2 is red.';
    if (s.amberOnly) return `Amber from ${l[key].amber}${u}.`;
    if (s.dir === 'low') return `Amber at ${l[key].amber}${u} or fewer, red at ${l[key].red} or fewer.`;
    return s.unit === '%' ? `Amber from ${l[key].amber}%, red from ${l[key].red}%.` : `Amber from ${l[key].amber}, red from ${l[key].red}${u}.`;
  }
  const WORD = { red: 'Red', amber: 'Amber', ok: 'OK', none: 'No data', off: 'Switched off', fine: 'OK, explained' };
  // The plain reason behind one coloured box.
  function explain(key, m, opts) {
    const { rules } = setup(opts), sc = score(m, opts), s = SIGNS.find(x => x.key === key), lv = sc.levels[key];
    if (lv === 'off') return 'This sign is switched off on the Rules page.';
    if (lv === 'none') return `No data yet. It comes from: ${s.source}.`;
    const v = show(key, m), rule = ruleText(key, rules[sc.prio]).replace(/from 1 gaps/, 'from 1 gap') + (sc.prio !== 'Normal' && rules[sc.prio][key] ? ` This is the ${sc.prio} priority rule.` : '');
    if (lv === 'fine') return `${v}. There is a good reason for this, so it is OK for now.`;
    if (key === 'cases' && m.escalated) return `${v}. An escalated case is always red.`;
    if (key === 'burn' && m.done != null) { if (m.done >= m.burn) return `${v}, and ${m.done}% of the work is done. The work is keeping up, so this is OK.`; return `${v}, but only ${m.done}% of the work is done. ${rule}`; }
    if (key === 'silence' && lv === 'ok' && sc.prio === 'Low' && m.nextCall) return `${v}. Low priority, and the next call is planned for ${niceDate(m.nextCall)}, so this is OK.`;
    return `${v}. ${rule}`;
  }
  const ORDER = ['Act now', 'Caution', 'Watch', 'No data', 'OK', 'Not active'];
  const rank = (a, b) => ORDER.indexOf(a.alert) - ORDER.indexOf(b.alert) || b.reds - a.reds || b.ambers - a.ambers;

  function show(key, m) {
    const v = m[key];
    if (key === 'cases' && m.escalated && v != null) return count(v, 'days') + ', escalated';
    if (v == null) return 'No data';
    if (key === 'words') return v ? 'Yes' : 'No';
    if (key === 'health') return String(v);
    if (key === 'judge') return v ? `${v} yes` : 'No problems';
    if (key === 'term') return v < 0 ? `Ended ${count(-v, 'days')} ago` : `${count(v, 'days')} left`;
    if (key === 'cases' && !v) return 'None open';
    if (key === 'unanswered' && !v) return 'Nobody is waiting';
    if (key === 'silence' && !v) return 'Contact today';
    if (key === 'chases') return v ? count(v, 'follow-ups') : 'None';
    if (key === 'free') return v ? count(v, 'changes') : 'None';
    if (key === 'burn') return v + '% used';
    return count(v, SIGNS.find(s => s.key === key).unit);
  }
  const count = (n, w) => `${n} ${n === 1 ? w.replace(/s$/, '') : w}`;

  // One box for each group: the worst sign decides the colour and the words.
  const WORST = ['red', 'amber', 'fine', 'ok', 'none', 'off'];
  function group(key, m, opts) {
    const sc = score(m, opts), list = SIGNS.filter(s => s.group === key).map(s => ({ s, lv: sc.levels[s.key] }));
    const top = list.slice().sort((a, b) => WORST.indexOf(a.lv) - WORST.indexOf(b.lv) || (b.s.key === 'words') - (a.s.key === 'words'))[0];
    const short = { words: 'Questioning the project', unanswered: 'Reply owed ' + count(m.unanswered, 'working days'), silence: 'Silent ' + count(m.silence, 'working days'), health: 'Rated ' + m.health, judge: m.judge + ' risks noted', handover: count(m.handover, 'gaps'), cases: m.escalated ? 'Escalated' : m.cases + ' days old' };
    const text = top.lv === 'red' || top.lv === 'amber' ? short[top.s.key] || show(top.s.key, m) : WORD[top.lv];
    return { level: top.lv, text, lines: list.filter(x => x.lv !== 'off').map(x => `${x.s.label}: ${WORD[x.lv]}. ${explain(x.s.key, m, opts)}`) };
  }

  /* ---------- message drafts: facts filled in, the rest left in [brackets] ---------- */
  function draft(p, m, line, today) {
    // An escalated case comes first, then the oldest one.
    const open = (p.cases || []).filter(c => c.status !== 'Closed').sort((a, b) => !!b.escalated - !!a.escalated || (a.opened || '9').localeCompare(b.opened || '9'))[0];
    const age = open && open.opened && today ? since(open.opened, today) : m.cases, told = m.words || ((p.answers || {}).J2 || {}).yes;
    const c = open ? `Case ${open.id || ''} (${open.subject || 'no title'})`.replace('  ', ' ') : '[case]';
    const done = p.boardDone != null ? `${p.boardDone}%` : '[x]%';
    return ({
      1: `Hi [name],\n\nSorry for the delay on [question]. Where we are now: [status].\nI own this, and I will come back to you on [next step] by [date].`,
      2: `Hi [sponsor],\n\nA short update on ${p.project}: [two lines].\nThere is one risk I would like to go through with you: [risk]. Do you have 20 minutes this week?`,
      3: `Hi [name],\n\nThe contract for ${p.project} ${p.end && today && p.end < today ? 'ended' : 'ends'} on ${p.end ? `${niceDate(p.end)} ${p.end.slice(0, 4)}` : '[date]'}, and the work is ${done} complete.\nWe have two options:\n1. Finish the main items by [date].\n2. Extend by [number] weeks with a change order.\nI suggest [1 or 2], because [reason]. Could we decide by [date]?`,
      4: `Hi [support manager],\n\n${c} ${open && open.escalated ? 'is escalated, and it ' : ''}has been open for ${age != null ? count(age, 'days') : '[n] days'}. It is blocking [milestone] for ${p.account}.\nCould you give this priority, and a date we can share with the customer?\nIf it is not fixed by [date], the impact is [impact].`,
      5: `Hi [account manager],\n\n${p.account} has had ${m.free != null ? count(m.free, 'changes') : '[n] changes'} (change orders or free work) in the last 90 days.\nBefore we speak to them again, can we agree on one position? My suggestion: [position].\nCould you confirm by [date]?`,
      6: `Hi [delivery lead],\n\n${p.project} has used ${m.burn != null ? m.burn : '[x]'}% of the hours, and the work is ${done} complete.\nCould we take 30 minutes to review the remaining work, and decide if we need a change order?`,
      7: `Hi [name],\n\nTo make this easier, here is everything open in one place:\n1. [item], [owner], [date]\n2. [item], [owner], [date]\n3. [item], [owner], [date]\nI will send the next update on [date], on this same email.`,
      8: `Hi [customer success manager],\n\nYou have ${p.account} marked as ${m.health || '[rating]'}. I would like us to make one plan together.\nMy first thoughts: [two or three points]. Do you have 30 minutes this week?`,
      9: `Hi [name],\n\n${told ? `Thank you for telling us about your concerns on ${p.project}. We are taking them seriously.` : `I want to check with you that everything on ${p.project} is really working as it should: [what I am not sure about].`}\n[Executive] and I would like 45 minutes with you on [date 1] or [date 2], to go through the plan to fix this and the decisions we need.\nI will send the details before the call, by [date].`
    })[line] || '';
  }

  const findPhrases = (text, list) => (list || PHRASES).filter(w => String(text).toLowerCase().includes(w.toLowerCase()));

  /* ---------- CSV files ---------- */
  function parseCSV(text) {
    text = String(text).replace(/^﻿/, '');
    const first = text.split(/\r?\n/)[0];
    const sep = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"' && cell === '') q = true;
      else if (ch === sep) { row.push(cell.trim()); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell.trim()); cell = ''; if (row.some(Boolean)) rows.push(row); row = [];
      } else cell += ch;
    }
    row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
    return rows;
  }
  // "Tavimoor Retail Pte. Ltd." and "tavimoor retail" are the same customer.
  const nameKey = s => String(s).toLowerCase().replace(/[.,]/g, ' ').replace(/\b(pte|pvt|private|ltd|limited|inc|llc|plc|gmbh|corp|corporation|co)\b/g, ' ').replace(/\s+/g, ' ').trim();

  const FEEDS = {
    projects: { title: 'Project list', from: 'Your tracker, plus the board status from Jira', cols: ['Account', 'Project', 'Status', 'PM', 'End date', 'Hours budget', 'Hours used', 'Board status', 'Board % done', 'Priority', 'Next call'], need: ['Account', 'Project'],
      eg: ['Tavimoor Retail', 'File share migration', 'Active', 'Asha', '2027-02-10', '600', '468', 'On track', '48', 'High', '2027-01-12'] },
    changes: { title: 'Quotes and change orders', from: 'CRM', cols: ['Account', 'Type', 'Amount', 'Date', 'Note'], need: ['Account', 'Type', 'Date'], eg: ['Tavimoor Retail', 'Change order', '0', '2026-11-12', 'Two extra weeks, no charge'] },
    cases: { title: 'Support cases', from: 'Support tool', cols: ['Account', 'Case', 'Subject', 'Status', 'Opened', 'Escalated'], need: ['Account', 'Opened'], eg: ['Tavimoor Retail', '10482', 'Sync stops on large folders', 'Open', '2026-10-05', 'N'] },
    mail: { title: 'Email summary', from: 'Your mailbox, one line for each customer', cols: ['Account', 'Last from customer', 'Last from us', 'Oldest question waiting', 'Follow-ups in 14 days', 'Worrying words', 'Note'], need: ['Account'], eg: ['Tavimoor Retail', '2026-12-11', '2026-12-14', '2026-12-11', '3', 'Y', 'Asked about the way forward'] },
    health: { title: 'Customer success ratings', from: 'Customer success', cols: ['Account', 'Rating'], need: ['Account', 'Rating'], eg: ['Tavimoor Retail', 'Warm'] }
  };
  const pick = (v, list, dflt) => v ? list.find(x => x.toLowerCase() === v.toLowerCase()) || null : dflt;
  const yesNo = v => /^(y|yes|true|1)$/i.test(v) ? true : /^(n|no|false|0|)$/i.test(v) ? false : null;
  function number(v) { if (v === '') return null; const n = Number(v.replace(/[,%$£€₹\s]/g, '')); return Number.isFinite(n) && n >= 0 ? n : NaN; }

  // Returns the new project list plus a plain report. Never changes the list it was given.
  function importFeed(projects, type, text, newId, today) {
    const feed = FEEDS[type], rows = parseCSV(text), skipped = [], out = JSON.parse(JSON.stringify(projects));
    const clean = s => s.toLowerCase().replace(/[^a-z0-9%]/g, '');
    if (!rows.length) return { error: 'The file is empty.' };
    const head = rows[0].map(clean), at = c => { const i = head.indexOf(clean(c)); return i < 0 && c === 'Follow-ups in 14 days' ? head.indexOf('chasesin14days') : i; };
    const lost = feed.need.filter(c => at(c) < 0);
    if (lost.length) return { error: `I can't find this column: ${lost.join(', ')}. Download the template to see the right headings.` };
    const good = [], touched = [];
    rows.slice(1).forEach((r, i) => {
      const g = c => at(c) < 0 ? '' : (r[at(c)] || ''), bad = [];
      const date = c => { const d = parseDate(g(c)); if (d === null) bad.push(`${c} "${g(c)}" is not clear, use 2026-12-16 or 16 Dec 2026`); return d || ''; };
      const past = c => { const d = date(c); if (d && today && d > today) bad.push(`${c} "${g(c)}" is in the future`); return d; };
      const num = c => { const n = number(g(c)); if (Number.isNaN(n)) bad.push(`${c} "${g(c)}" is not a number`); return n; };
      const one = (c, list, d) => { const x = pick(g(c), list, d); if (x === null) bad.push(`${c} "${g(c)}" should be one of: ${list.join(', ')}`); return x; };
      const yn = c => { const x = yesNo(g(c)); if (x === null) bad.push(`${c} "${g(c)}" should be Y or N`); return x; };
      feed.need.forEach(c => { if (!g(c)) bad.push(`${c} is empty`); });
      const rec = { account: g('Account') };
      if (type === 'projects') Object.assign(rec, { project: g('Project'), status: one('Status', ['Active', 'On hold', 'Closed'], 'Active'), pm: g('PM'), end: date('End date'), budget: num('Hours budget'), used: num('Hours used'), board: one('Board status', ['On track', 'At risk', 'Late'], ''), boardDone: num('Board % done') });
      if (rec.boardDone > 100) bad.push('Board % done is more than 100');
      if (type === 'projects' && at('Priority') >= 0) rec.priority = one('Priority', PRIORITIES, 'Normal');
      if (type === 'projects' && at('Next call') >= 0) rec.nextCall = date('Next call');
      if (type === 'changes') Object.assign(rec, { type: one('Type', ['Quote', 'Change order'], ''), amount: num('Amount'), date: past('Date'), note: g('Note') });
      if (type === 'cases') Object.assign(rec, { id: g('Case'), subject: g('Subject'), status: /^(closed|resolved|done)$/i.test(g('Status')) ? 'Closed' : 'Open', opened: past('Opened'), escalated: yn('Escalated') });
      if (type === 'mail') Object.assign(rec, { lastIn: past('Last from customer'), lastOut: past('Last from us'), waiting: past('Oldest question waiting'), chases: num('Follow-ups in 14 days'), words: yn('Worrying words'), note: g('Note') });
      if (type === 'health') rec.rating = one('Rating', ['Good', 'Warm', 'Hot'], '');
      const key = nameKey(rec.account);
      if (type !== 'projects' && rec.account && !out.some(p => nameKey(p.account) === key)) bad.push(`"${rec.account}" is not in your project list`);
      bad.length ? skipped.push(`Row ${i + 2}: ${bad.join('; ')}`) : good.push([key, rec]);
    });
    if (!good.length) return { error: 'No rows could be used, so nothing was changed.', skipped };
    if (type === 'projects') good.forEach(([key, r]) => {
      const old = out.find(p => nameKey(p.account) === key && p.project.toLowerCase() === r.project.toLowerCase());
      const p = old ? Object.assign(old, r, { account: old.account }) : Object.assign(blank(newId()), r);
      if (!old) out.push(p);
      touched.push(p.id);
    });
    else out.forEach(p => {
      const mine = good.filter(([k]) => k === nameKey(p.account)).map(([, r]) => { const c = Object.assign({}, r); delete c.account; return c; });
      if (mine.length) touched.push(p.id);
      if (type === 'changes' || type === 'cases') p[type] = mine;
      if (type === 'mail') p.mail = mine.length ? mine[mine.length - 1] : null;
      if (type === 'health') p.health = mine.length ? mine[mine.length - 1].rating : '';
    });
    return { projects: out, used: good.length, skipped, touched };
  }
  const blank = id => ({ id, account: '', project: '', status: 'Active', pm: '', end: '', budget: null, used: null, board: '', boardDone: null, changes: null, cases: null, mail: null, health: '', answers: {}, handover: [], priority: 'Normal', nextCall: '', due: '', remark: '', fine: {}, updated: '' });

  // Stops a cell like =HYPERLINK(...) from running when the file is opened in Excel.
  const csvCell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const toCSV = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n');

  return { SIGNS, GROUPS, PRIORITIES, RULES, COUNTS, FIRST_THREE, FINE_DAYS, QUESTIONS, ANSWER_DAYS, HANDOVER, PHRASES, ACTIONS, FEEDS, WORD, parseDate, addDays, dayNo, workDays, workDaysAgo, shift, measure, bumped, rulesFor, score, assess, rank, show, ruleText, explain, group, draft, findPhrases, parseCSV, nameKey, importFeed, blank, toCSV };
});
