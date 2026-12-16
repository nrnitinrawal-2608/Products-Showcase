/* The scoring rules. No screen code here, so the rules can be tested on their own. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Radar = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // dir 'low' = smaller is worse. dir 'high' = bigger is worse. dir 'set' = fixed values, no limits to edit.
  const SIGNS = [
    { key: 'term', label: 'Days left on the contract', short: 'Term', source: 'Project list', dir: 'low', unit: 'days' },
    { key: 'burn', label: 'Hours used', short: 'Hours', source: 'Project list', dir: 'high', unit: '%' },
    { key: 'free', label: 'Change orders and free work, last 90 days', short: 'Changes', source: 'CRM', dir: 'high', unit: '' },
    { key: 'cases', label: 'Oldest open support case', short: 'Case age', source: 'Support tool', dir: 'high', unit: 'days' },
    { key: 'unanswered', label: 'Customer question waiting for our reply', short: 'Waiting on us', source: 'Email', dir: 'high', unit: 'days' },
    { key: 'silence', label: 'No contact either way', short: 'Silence', source: 'Email', dir: 'high', unit: 'days' },
    { key: 'chases', label: 'Times we chased the customer, last 14 days', short: 'Chases', source: 'Email', dir: 'high', unit: '' },
    { key: 'words', label: 'Customer is questioning the project', short: 'Worrying words', source: 'Email', dir: 'set', unit: '' },
    { key: 'health', label: 'Customer success rating', short: 'CS rating', source: 'Customer success', dir: 'set', unit: '' },
    { key: 'judge', label: "Project manager's own answers", short: 'PM answers', source: 'Project manager', dir: 'set', unit: '' },
    { key: 'handover', label: 'Gaps in the sales handover', short: 'Handover', source: 'Handover checklist', dir: 'high', unit: 'gaps', amberOnly: true }
  ];

  const LIMITS = {
    term: { amber: 60, red: 30 }, burn: { amber: 70, red: 90 }, free: { amber: 1, red: 2 },
    cases: { amber: 30, red: 45 }, unanswered: { amber: 7, red: 14 }, silence: { amber: 21, red: 35 },
    chases: { amber: 2, red: 3 }, handover: { amber: 3 }
  };
  const FIRST_THREE = ['burn', 'cases', 'chases'];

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
    7: 'Send one summary of everything that is open',
    8: 'Make a joint plan with customer success',
    check: 'Answer the 10 questions for this project',
    watch: 'Nothing now. Look again next week',
    none: 'Nothing needed',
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
  const dayNo = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const addDays = (s, n) => new Date((dayNo(s) + n) * 864e5).toISOString().slice(0, 10);
  const since = (s, today) => Math.max(0, dayNo(today) - dayNo(s));

  /* ---------- project -> numbers ---------- */
  // null = we have no data for this sign. That is shown as "No data", never as "OK".
  function measure(p, today) {
    const m = {};
    m.term = p.end ? dayNo(p.end) - dayNo(today) : null;
    m.burn = p.budget > 0 && p.used != null ? Math.round(p.used / p.budget * 1000) / 10 : null;
    m.free = p.changes ? p.changes.filter(c => c.date && dayNo(today) - dayNo(c.date) <= 90 && (c.type === 'Change order' || c.amount === 0)).length : null;
    const open = p.cases ? p.cases.filter(c => c.status !== 'Closed') : null;
    m.cases = open ? open.reduce((a, c) => c.opened ? Math.max(a, since(c.opened, today)) : a, 0) : null;
    m.escalated = !!open && open.some(c => c.escalated);
    const e = p.mail;
    m.unanswered = e ? (e.waiting ? since(e.waiting, today) : 0) : null;
    const last = e ? [e.lastIn, e.lastOut].filter(Boolean).sort().pop() : null;
    m.silence = last ? since(last, today) : null;
    m.chases = e && e.chases != null ? e.chases : null;
    m.words = e && e.words != null ? !!e.words : null;
    m.health = p.health || null;
    const ans = Object.entries(p.answers || {}).filter(([, a]) => dayNo(today) - dayNo(a.date) <= ANSWER_DAYS);
    const yes = ans.filter(([, a]) => a.yes && !a.explained).map(([id]) => id);
    m.judge = ans.length ? yes.length : null;
    m.instant = yes.some(id => QUESTIONS.find(q => q.id === id && q.instant));
    const h = (p.handover || []).filter(Boolean);
    m.handover = h.length ? h.filter(x => x === 'N').length : null;
    return m;
  }

  function level(key, m, limits) {
    const v = m[key], l = limits[key], s = SIGNS.find(x => x.key === key);
    if (key === 'cases' && m.escalated) return 'red';
    if (v == null) return 'none';
    if (key === 'words') return v ? 'red' : 'ok';
    if (key === 'health') return v === 'Very hot' ? 'red' : v === 'Hot' ? 'amber' : 'ok';
    if (key === 'judge') return m.instant ? 'red' : v > 0 ? 'amber' : 'ok';
    const hit = x => x != null && (s.dir === 'low' ? v <= x : v >= x);
    return !s.amberOnly && hit(l.red) ? 'red' : hit(l.amber) ? 'amber' : 'ok';
  }

  function score(m, opts) {
    const limits = (opts && opts.limits) || LIMITS, off = (opts && opts.off) || [];
    const levels = {};
    SIGNS.forEach(s => { levels[s.key] = off.includes(s.key) ? 'off' : level(s.key, m, limits); });
    const n = k => Object.values(levels).filter(x => x === k).length;
    const reds = n('red'), ambers = n('amber'), missing = n('none');
    const on = SIGNS.length - n('off');
    const alert = reds ? 'Act now' : ambers >= 2 ? 'Caution' : ambers ? 'Watch' : missing === on ? 'No data' : 'OK';
    const red = k => levels[k] === 'red';
    const next = red('words') || red('judge') ? 9 : red('unanswered') ? 1 : red('silence') ? 2 : red('term') ? 3 :
      red('cases') ? 4 : red('free') ? 5 : red('burn') ? 6 : red('chases') ? 7 : red('health') ? 8 :
      alert === 'Caution' ? 'check' : alert === 'Watch' ? 'watch' : alert === 'No data' ? 'nodata' : 'none';
    return { alert, levels, reds, ambers, missing, next };
  }

  function assess(p, today, opts) {
    const m = measure(p, today);
    if (p.status !== 'Active') return { m, alert: 'Not active', levels: {}, reds: 0, ambers: 0, missing: 0, next: 'none' };
    return Object.assign({ m }, score(m, opts));
  }
  const ORDER = ['Act now', 'Caution', 'Watch', 'No data', 'OK', 'Not active'];
  const rank = (a, b) => ORDER.indexOf(a.alert) - ORDER.indexOf(b.alert) || b.reds - a.reds || b.ambers - a.ambers;

  function show(key, m) {
    const v = m[key];
    if (key === 'cases' && m.escalated && v != null) return v + ' days, escalated';
    if (v == null) return 'No data';
    if (key === 'words') return v ? 'Yes' : 'No';
    if (key === 'health') return String(v);
    if (key === 'judge') return v ? `${v} yes` : 'No problems';
    if (key === 'term' && v < 0) return `Ended ${-v} days ago`;
    if (key === 'cases' && !v) return 'None open';
    if (key === 'unanswered' && !v) return 'None waiting';
    if (key === 'burn') return v + '%';
    const u = SIGNS.find(s => s.key === key).unit;
    return u ? `${v} ${v === 1 ? u.replace(/s$/, '') : u}` : String(v);
  }

  /* ---------- message drafts: facts filled in, the rest left in [brackets] ---------- */
  function draft(p, m, line) {
    const open = (p.cases || []).filter(c => c.status !== 'Closed').sort((a, b) => (a.opened || '9').localeCompare(b.opened || '9'))[0];
    const c = open ? `Case ${open.id || ''} (${open.subject || 'no title'})`.replace('  ', ' ') : '[case]';
    const done = p.boardDone != null ? `${p.boardDone}%` : '[x]%';
    return ({
      1: `Hi [name],\n\nSorry for the delay on [question]. Where we are now: [status].\nI own this, and I will come back to you on [next step] by [date].`,
      2: `Hi [sponsor],\n\nA short update on ${p.project}: [two lines].\nThere is one risk I would like to go through with you: [risk]. Do you have 20 minutes this week?`,
      3: `Hi [name],\n\nThe contract for ${p.project} ends on ${p.end || '[date]'}, and the work is ${done} complete.\nWe have two options:\n1. Finish the main items by [date].\n2. Extend by [number] weeks with a change order.\nI suggest [1 or 2], because [reason]. Could we decide by [date]?`,
      4: `Hi [support manager],\n\n${c} has been open for ${m.cases != null ? m.cases : '[n]'} days. It is blocking [milestone] for ${p.account}.\nCould you give this priority, and a date we can share with the customer?\nIf it is not fixed by [date], the impact is [impact].`,
      5: `Hi [account manager],\n\n${p.account} has had ${m.free != null ? m.free : '[n]'} change orders or free items in the last 90 days.\nBefore we speak to them again, can we agree on one position? My suggestion: [position].\nCould you confirm by [date]?`,
      6: `Hi [delivery lead],\n\n${p.project} has used ${m.burn != null ? m.burn : '[x]'}% of the hours, and the work is ${done} complete.\nCould we take 30 minutes to review the remaining work, and decide if we need a change order?`,
      7: `Hi [name],\n\nTo make this easier, here is everything open in one place:\n1. [item], [owner], [date]\n2. [item], [owner], [date]\n3. [item], [owner], [date]\nI will send the next update on [date], on this same email.`,
      8: `Hi [customer success manager],\n\nYou have ${p.account} marked as ${m.health || '[rating]'}. I would like us to make one plan together.\nMy first thoughts: [two or three points]. Do you have 30 minutes this week?`,
      9: `Hi [name],\n\nThank you for telling us about your concerns on ${p.project}. We are taking them seriously.\n[Executive] and I would like 45 minutes with you on [date 1] or [date 2], to go through the plan to fix this and the decisions we need.\nI will send the details before the call, by [date].`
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
  // "Contoso Retail Pte. Ltd." and "contoso retail" are the same customer.
  const nameKey = s => String(s).toLowerCase().replace(/[.,]/g, ' ').replace(/\b(pte|pvt|private|ltd|limited|inc|llc|plc|gmbh|corp|corporation|co)\b/g, ' ').replace(/\s+/g, ' ').trim();

  const FEEDS = {
    projects: { title: 'Project list', from: 'Your tracker, plus the board status from Jira', cols: ['Account', 'Project', 'Status', 'PM', 'End date', 'Hours budget', 'Hours used', 'Board status', 'Board % done'], need: ['Account', 'Project'],
      eg: ['Contoso Retail', 'File share migration', 'Active', 'Asha', '2027-02-10', '600', '468', 'On track', '48'] },
    changes: { title: 'Quotes and change orders', from: 'CRM', cols: ['Account', 'Type', 'Amount', 'Date', 'Note'], need: ['Account', 'Type', 'Date'], eg: ['Contoso Retail', 'Change order', '0', '2026-11-12', 'Two extra weeks, no charge'] },
    cases: { title: 'Support cases', from: 'Support tool', cols: ['Account', 'Case', 'Subject', 'Status', 'Opened', 'Escalated'], need: ['Account', 'Opened'], eg: ['Contoso Retail', '10482', 'Sync stops on large folders', 'Open', '2026-10-05', 'N'] },
    mail: { title: 'Email summary', from: 'Your mailbox, one line for each customer', cols: ['Account', 'Last from customer', 'Last from us', 'Oldest question waiting', 'Chases in 14 days', 'Worrying words', 'Note'], need: ['Account'], eg: ['Contoso Retail', '2026-12-11', '2026-12-14', '2026-12-11', '3', 'Y', 'Asked about the way forward'] },
    health: { title: 'Customer success ratings', from: 'Customer success', cols: ['Account', 'Rating'], need: ['Account', 'Rating'], eg: ['Contoso Retail', 'Hot'] }
  };
  const pick = (v, list, dflt) => v ? list.find(x => x.toLowerCase() === v.toLowerCase()) || null : dflt;
  const yesNo = v => /^(y|yes|true|1)$/i.test(v) ? true : /^(n|no|false|0|)$/i.test(v) ? false : null;
  function number(v) { if (v === '') return null; const n = Number(v.replace(/[,%$£€₹\s]/g, '')); return Number.isFinite(n) && n >= 0 ? n : NaN; }

  // Returns the new project list plus a plain report. Never changes the list it was given.
  function importFeed(projects, type, text, newId) {
    const feed = FEEDS[type], rows = parseCSV(text), skipped = [], out = JSON.parse(JSON.stringify(projects));
    const clean = s => s.toLowerCase().replace(/[^a-z0-9%]/g, '');
    if (!rows.length) return { error: 'The file is empty.' };
    const head = rows[0].map(clean), at = c => head.indexOf(clean(c));
    const lost = feed.need.filter(c => at(c) < 0);
    if (lost.length) return { error: `I can't find this column: ${lost.join(', ')}. Download the template to see the right headings.` };
    const good = [];
    rows.slice(1).forEach((r, i) => {
      const g = c => at(c) < 0 ? '' : (r[at(c)] || ''), bad = [];
      const date = c => { const d = parseDate(g(c)); if (d === null) bad.push(`${c} "${g(c)}" is not clear, use 2026-12-16 or 16 Dec 2026`); return d || ''; };
      const num = c => { const n = number(g(c)); if (Number.isNaN(n)) bad.push(`${c} "${g(c)}" is not a number`); return n; };
      const one = (c, list, d) => { const x = pick(g(c), list, d); if (x === null) bad.push(`${c} "${g(c)}" should be one of: ${list.join(', ')}`); return x; };
      const yn = c => { const x = yesNo(g(c)); if (x === null) bad.push(`${c} "${g(c)}" should be Y or N`); return x; };
      feed.need.forEach(c => { if (!g(c)) bad.push(`${c} is empty`); });
      const rec = { account: g('Account') };
      if (type === 'projects') Object.assign(rec, { project: g('Project'), status: one('Status', ['Active', 'On hold', 'Closed'], 'Active'), pm: g('PM'), end: date('End date'), budget: num('Hours budget'), used: num('Hours used'), board: one('Board status', ['On track', 'At risk', 'Late'], ''), boardDone: num('Board % done') });
      if (type === 'changes') Object.assign(rec, { type: one('Type', ['Quote', 'Change order'], ''), amount: num('Amount'), date: date('Date'), note: g('Note') });
      if (type === 'cases') Object.assign(rec, { id: g('Case'), subject: g('Subject'), status: /^(closed|resolved|done)$/i.test(g('Status')) ? 'Closed' : 'Open', opened: date('Opened'), escalated: yn('Escalated') });
      if (type === 'mail') Object.assign(rec, { lastIn: date('Last from customer'), lastOut: date('Last from us'), waiting: date('Oldest question waiting'), chases: num('Chases in 14 days'), words: yn('Worrying words'), note: g('Note') });
      if (type === 'health') rec.rating = one('Rating', ['Good', 'Hot', 'Very hot'], '');
      const key = nameKey(rec.account);
      if (type !== 'projects' && rec.account && !out.some(p => nameKey(p.account) === key)) bad.push(`"${rec.account}" is not in your project list`);
      bad.length ? skipped.push(`Row ${i + 2}: ${bad.join('; ')}`) : good.push([key, rec]);
    });
    if (!good.length) return { error: 'No rows could be used, so nothing was changed.', skipped };
    if (type === 'projects') good.forEach(([key, r]) => {
      const old = out.find(p => nameKey(p.account) === key && p.project.toLowerCase() === r.project.toLowerCase());
      old ? Object.assign(old, r, { account: old.account }) : out.push(Object.assign(blank(newId()), r));
    });
    else out.forEach(p => {
      const mine = good.filter(([k]) => k === nameKey(p.account)).map(([, r]) => { const c = Object.assign({}, r); delete c.account; return c; });
      if (type === 'changes' || type === 'cases') p[type] = mine;
      if (type === 'mail') p.mail = mine.length ? mine[mine.length - 1] : null;
      if (type === 'health') p.health = mine.length ? mine[mine.length - 1].rating : '';
    });
    return { projects: out, used: good.length, skipped };
  }
  const blank = id => ({ id, account: '', project: '', status: 'Active', pm: '', end: '', budget: null, used: null, board: '', boardDone: null, changes: null, cases: null, mail: null, health: '', answers: {}, handover: [] });

  // Stops a cell like =HYPERLINK(...) from running when the file is opened in Excel.
  const csvCell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const toCSV = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n');

  return { SIGNS, LIMITS, FIRST_THREE, QUESTIONS, ANSWER_DAYS, HANDOVER, PHRASES, ACTIONS, FEEDS, parseDate, addDays, dayNo, measure, score, assess, rank, show, draft, findPhrases, parseCSV, nameKey, importFeed, blank, toCSV };
});
