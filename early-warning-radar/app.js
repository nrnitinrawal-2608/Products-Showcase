(() => {
  'use strict';
  const R = window.Radar, $ = s => document.querySelector(s), view = $('#view'), TIP_REASON = 'There is a good reason for this';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const nice = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const copy = o => JSON.parse(JSON.stringify(o));
  const CLS = { 'Act now': 'red', Caution: 'amber', Watch: 'watch', OK: 'good', 'No data': 'grey', 'Not active': 'grey' };
  const WORD = R.WORD, lv = l => l === 'off' ? 'none' : l === 'fine' ? 'ok' : l;
  const badge = a => `<span class="badge ${CLS[a]}">${esc(a)}</span>`;
  const tip = lines => `data-tip="${esc([].concat(lines).join('\n'))}"`;
  const MEANING = { 'Act now': 'Red', Caution: 'Amber', Watch: 'Pale amber', OK: 'Green', 'No data': 'Grey', 'Not active': 'Grey' };
  const HINT = '<p class="hint"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M11 10v6M11 5.6v.8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><span><strong>Why is it red or amber?</strong> Move your mouse over any coloured box to see the reason. On a phone, tap the box.</span></p>';
  const EXPLAIN = `<p class="hint"><span><strong>Is there a good reason for a red or amber?</strong> Click "${TIP_REASON}" next to that sign, and write the reason. The sign turns green and says OK for ${R.FINE_DAYS} days. If it was the last problem, the whole project turns green too. After ${R.FINE_DAYS} days it counts again, so nobody forgets it.</span></p>`;

  /* ---------- nothing is saved: every visit starts from the same sample projects ---------- */
  const settings = () => ({ rules: copy(R.RULES), counts: copy(R.COUNTS), off: [], phrases: R.PHRASES.slice() });
  const fresh = () => Object.assign({ v: 3, sample: true }, settings(), Sample.build(today()));
  const okRules = r => r && R.PRIORITIES.every(p => r[p] && Object.entries(R.RULES[p]).every(([k, l]) => r[p][k] && Object.keys(l).every(c => typeof r[p][k][c] === 'number' && r[p][k][c] >= 0)));
  const valid = s => s && s.v === 3 && Array.isArray(s.projects) && Array.isArray(s.log) && Array.isArray(s.history) && okRules(s.rules) && s.counts && s.counts.reds > 0 && s.counts.ambers > 0 && Array.isArray(s.off) && Array.isArray(s.phrases) && s.projects.every(p => p && typeof p.id === 'string' && typeof p.account === 'string' && typeof p.project === 'string');
  // Older backups still load. Before version 3 the ratings were called Hot and Very hot. Now they are Warm and Hot.
  const rating = h => ({ Hot: 'Warm', 'Very hot': 'Hot' }[h] || h);
  const upgrade = s => {
    if (s && s.v === 1 && Array.isArray(s.projects)) s = Object.assign({}, s, settings(), { v: 2, projects: s.projects.map(p => Object.assign(R.blank(p.id), p)) });
    if (s && s.v === 2 && Array.isArray(s.projects) && Array.isArray(s.history)) s = Object.assign({}, s, { v: 3, projects: s.projects.map(p => Object.assign({}, p, { health: rating(p.health) })), history: s.history.map(h => Object.assign({}, h, { m: Object.assign({}, h.m, { health: rating(h.m.health) }) })) });
    return s;
  };
  let state = fresh(), before = null, week = 7, shown = 'week', only = '', who = '', set = 'Normal', kept = true;
  try { ['early-warning-radar-v1', 'early-warning-radar-v2'].forEach(k => localStorage.removeItem(k)); } catch (e) { /* nothing to clear */ }
  // Coming back with the Back button is a new visit too. Your own data is different: ask before it is lost.
  addEventListener('pageshow', e => { if (e.persisted && state.sample) location.reload(); });
  addEventListener('beforeunload', e => { if (!state.sample && !kept && state.projects.length) e.preventDefault(); });
  const quiet = f => { f(state); kept = false; };
  function change(msg, f) { before = copy(state); f(state); kept = false; draw(); toast(typeof msg === 'function' ? msg() : msg, true); }
  let timer;
  function toast(msg, undo) {
    const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${undo && before ? '<button id="undo">Undo</button>' : ''}`; t.classList.add('on');
    clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 7000);
    if ($('#undo')) $('#undo').onclick = () => { state = before; before = null; draw(); toast('Undone.'); };
  }
  function save(name, text, type) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
  async function clip(text) { try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch (e) { toast('Copy did not work here. Select the text and copy it yourself.'); } }

  // Copied twice: with real headings and bullets for Word, email and Teams, and as plain text for everything else.
  async function copySummary() {
    const all = ranked().filter(x => ['Act now', 'Caution'].includes(x.a.alert)), title = `Project warnings, ${nice(today())}`, none = 'No project needs action this week.', ink = { 'Act now': '#b3261e', Caution: '#8a5300' };
    const L = all.map(({ p, a }) => ({ a, head: `${p.account}, ${p.project}`, why: why(a).map(w => `${w.level}: ${w.name} (${w.value})`), rest: [['Next', R.ACTIONS[a.next]], ['Owner', p.pm], ['Target date', nice(p.due)], ['Remarks', p.remark]].filter(x => x[1]) }));
    const text = [title, ...(L.length ? L.map(x => [`${x.a.alert.toUpperCase()}: ${x.head}`, 'Why:', ...x.why.map(w => `  • ${w}`), ...x.rest.map(([k, v]) => `${k}: ${v}`)].join('\n')) : [none])].join('\n\n');
    const html = `<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt"><h2 style="font-size:16pt;margin:0 0 10pt">${esc(title)}</h2>${L.length ? L.map(x => `<h3 style="font-size:12pt;margin:14pt 0 4pt"><span style="color:${ink[x.a.alert]}">${esc(x.a.alert)}:</span> ${esc(x.head)}</h3><p style="margin:0"><b>Why:</b></p><ul style="margin:2pt 0 6pt">${x.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>${x.rest.map(([k, v]) => `<p style="margin:0 0 2pt"><b>${k}:</b> ${esc(v)}</p>`).join('')}`).join('') : `<p>${none}</p>`}</div>`;
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]); toast('Copied. Paste it into Word, email or chat.'); } catch (e) { clip(text); }
  }

  const assess = p => R.assess(p, today(), state);
  const ranked = () => state.projects.map(p => ({ p, a: assess(p) })).sort((x, y) => R.rank(x.a, y.a));
  const why = a => ['red', 'amber'].flatMap(l => R.SIGNS.filter(s => a.levels[s.key] === l).map(s => { const [name, last] = s.label.split(': '); return { level: WORD[l], name: last ? name : s.label, value: R.show(s.key, a.m) }; }));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const reason = a => a.alert === 'Not active' ? 'This project is not active, so it is not scored.' : [{ 'Act now': 'At least one sign is at its red limit or past it.', Caution: 'Several signs need a look.', Watch: 'One sign is at its amber limit or past it.', OK: 'No sign has reached a limit.', 'No data': 'There is no data for this project yet.' }[a.alert], ...['red', 'amber'].flatMap(l => R.SIGNS.filter(s => a.levels[s.key] === l).map(s => `${WORD[l]}: ${s.label}`)), ...R.SIGNS.filter(s => a.levels[s.key] === 'fine').map(s => `${WORD.fine}: ${s.label}`), ...(a.missing ? [`${plural(a.missing, 'sign')} without data`] : [])];
  const cellText = (key, m) => { const v = m[key]; return v == null ? '–' : key === 'burn' ? v + '%' : key === 'words' ? (v ? 'Yes' : 'No') : String(v); };

  /* ---------- the week by week picture ---------- */
  function heat(weeks, sel) {
    const sc = weeks.map(w => R.score(w.m, state)), c = i => i === sel ? ' sel' : '';
    const B = { 'On track': 'ok', 'At risk': 'amber', Late: 'red' };
    return `<div class="scroll grid weeks"><table class="heat"><thead><tr><th></th>${weeks.map(w => `<th scope="col">${esc(w.head)}</th>`).join('')}</tr></thead><tbody>
      <tr class="big"><th scope="row">Project board says</th>${weeks.map((w, i) => `<td class="${B[w.board] || 'none'}${c(i)}">${esc(w.board || '?')}</td>`).join('')}</tr>
      <tr class="big"><th scope="row">This radar says</th>${sc.map((s, i) => `<td class="${CLS[s.alert]}${c(i)}" ${tip(reason(Object.assign({ m: weeks[i].m }, s)))}>${s.alert}</td>`).join('')}</tr>
      ${R.SIGNS.map(s => `<tr><th scope="row" ${tip(s.help)}>${esc(s.row)}</th>${weeks.map((w, i) => { const l = sc[i].levels[s.key]; return `<td class="${lv(l)}${c(i)}" ${tip([`${s.label}: ${WORD[l]}`, R.explain(s.key, w.m, state)])}>${esc(cellText(s.key, w.m))}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div>`;
  }

  /* ---------- the main table ---------- */
  const board = p => (p.status === 'Active' ? p.board : p.status) || '–'; // a paused or closed project says so
  function table(rows) {
    const t = today(), dates = [...new Set(state.history.map(h => h.date))].filter(d => d < t).sort().slice(-5), n = { week: R.GROUPS.length, signs: R.SIGNS.length, trend: dates.length + 1 }[shown];
    const mid = { week: R.GROUPS.map(g => `<th scope="col" ${tip(g.help)}>${esc(g.label)}</th>`), signs: R.SIGNS.map(s => `<th scope="col" ${tip(s.help)}>${esc(s.row)}</th>`), trend: [...dates.map(d => `<th scope="col">Week of ${esc(nice(d).replace(/ \d{4}$/, ''))}</th>`), '<th scope="col">This week</th>'] }[shown].join('');
    const title = { week: 'Warning signs this week', signs: 'The 11 warning signs this week', trend: 'RAG status, week by week' }[shown], full = shown === 'week';
    const cells = (p, a) => {
      if (shown === 'trend') return dates.map(d => { const h = state.history.find(x => x.pid === p.id && x.date === d), l = nice(d).replace(/ \d{4}$/, ''); if (!h) return `<td class="c ${a.alert === 'Not active' ? 'grey' : 'none'}" data-l="${esc(l)}">–</td>`; const s = R.score(h.m, state); return `<td class="c ${CLS[s.alert]}" data-l="${esc(l)}" ${tip(reason(Object.assign({ m: h.m }, s)))}>${s.alert}</td>`; }).join('') + `<td class="c ${CLS[a.alert]}" data-l="This week" ${tip(reason(a))}>${a.alert}</td>`;
      if (a.alert === 'Not active') return `<td colspan="${n}" class="c grey off">${full ? '' : esc(p.status) + '. '}This project is not scored.</td>`;
      if (full) return R.GROUPS.map(g => { const x = R.group(g.key, a.m, state); return `<td class="c ${lv(x.level)}" data-l="${esc(g.label)}" ${tip(x.lines.length ? x.lines : 'Switched off on the Rules page.')}>${esc(x.text)}</td>`; }).join('');
      return R.SIGNS.map(s => `<td class="c ${lv(a.levels[s.key])}" data-l="${esc(s.row)}" ${tip([`${s.label}: ${WORD[a.levels[s.key]]}`, R.explain(s.key, a.m, state)])}>${esc(cellText(s.key, a.m))}</td>`).join('');
    };
    return `<div class="scroll grid"><table class="board ${shown}"><thead><tr><th rowspan="2" class="num" scope="col">No.</th><th rowspan="2" scope="col">RAG status</th><th rowspan="2" scope="col">Customer and project</th>${full ? `<th rowspan="2" scope="col" ${tip('The status on your normal project board, for example Jira.')}>Project board</th>` : ''}<th colspan="${n}" class="span" scope="colgroup">${title}</th>${full ? '<th rowspan="2" scope="col">What to do next</th><th rowspan="2" scope="col">Owner</th><th rowspan="2" scope="col">Target date</th><th rowspan="2" scope="col">Remarks</th>' : ''}</tr><tr>${mid}</tr></thead><tbody>${rows.map(({ p, a }, i) => {
      const bump = a.alert === 'Not active' ? '' : R.bumped(a.m), old = p.updated ? R.dayNo(t) - R.dayNo(p.updated) : 0, id = esc(p.id);
      return `<tr><td class="num">${i + 1}</td><td class="rag ${CLS[a.alert]}" ${tip(reason(a))}>${esc(a.alert)}</td><td class="name"><a href="#p/${id}">${esc(p.account)}</a><small>${esc(p.project)}</small><small class="soft" ${bump && a.m.priority !== 'High' ? tip(`Uses the High priority rules for now, because ${bump}.`) : ''}>${esc(p.priority || 'Normal')} priority${bump && a.m.priority !== 'High' ? ', High rules for now' : ''}</small>${a.missing > 5 && a.alert !== 'No data' ? `<small class="old">Only ${R.SIGNS.length - a.missing} of ${R.SIGNS.length} signs have data</small>` : ''}${old > 7 ? `<small class="old">Numbers are ${old} days old</small>` : ''}</td>
        ${full ? `<td data-l="Project board">${esc(board(p))}</td>` : ''}${cells(p, a)}
        ${full ? `<td class="next" data-l="What to do next">${esc(a.alert === 'Not active' ? '–' : R.ACTIONS[a.next])}</td><td data-l="Owner">${esc(p.pm || '–')}</td><td data-l="Target date"><input type="date" id="due-${id}" data-in="due" data-id="${id}" value="${esc(p.due)}" class="${p.due && p.due < t ? 'late' : ''}" aria-label="Target date for ${esc(p.account)}"></td><td class="rem" data-l="Remarks"><textarea id="rem-${id}" data-in="remark" data-id="${id}" rows="2" placeholder="Add a remark" aria-label="Remarks for ${esc(p.account)}">${esc(p.remark)}</textarea></td>` : ''}</tr>`;
    }).join('')}</tbody></table></div>`;
  }

  /* ---------- pages ---------- */
  const PAGES = {
    radar() {
      const all = ranked(), n = k => all.filter(x => x.a.alert === k).length, hidden = all.filter(x => x.a.alert === 'Act now' && x.p.board === 'On track').length;
      if (!all.length) return `<h1>No projects yet</h1><p>Add your projects one by one, or load them from a file. You can start in the middle of a project: you only need today's numbers.</p><div class="row"><a class="btn" href="#edit">Add a project</a><a class="btn" href="#data">Load a file</a></div>`;
      const owners = [...new Set(all.map(x => x.p.pm).filter(Boolean))].sort(); if (who && !owners.includes(who)) who = ''; if (only && !n(only)) only = '';
      const rows = all.filter(x => (!only || x.a.alert === only) && (!who || x.p.pm === who)), V = [['week', 'This week'], ['signs', 'All 11 signs'], ['trend', 'Week by week']];
      return `<h1>${n('Act now') ? `${plural(n('Act now'), 'project')} need${n('Act now') === 1 ? 's' : ''} action now` : 'Nothing needs action now'}</h1>
        ${hidden ? `<p><strong>${hidden === 1 ? 'One of them still says' : hidden + ' of them still say'} "On track" on the project board.</strong></p>` : ''}
        <div class="tiles" role="group" aria-label="Show only one status"><button id="f-all" data-only="" aria-pressed="${!only}"><b class="none">${all.length}</b><span>All projects</span></button>${['Act now', 'Caution', 'Watch', 'OK', 'No data', 'Not active'].filter(n).map(k => `<button id="f-${k.replace(' ', '')}" data-only="${k}" aria-pressed="${only === k}"><b class="${CLS[k]}">${n(k)}</b><span>${k}<small>${MEANING[k]}</small></span></button>`).join('')}</div>
        ${HINT}
        <div class="bar"><div class="seg" role="group" aria-label="What to show">${V.map(([k, t]) => `<button id="v-${k}" data-view="${k}" aria-pressed="${shown === k}">${t}</button>`).join('')}</div><select id="who" aria-label="Owner"><option value="">All owners</option>${owners.map(o => `<option${o === who ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>
          <div class="push"><button class="main" id="snap" ${tip("Keeps a copy of this week's status, so you can compare it in the Week by week view.")}>Save this week</button><button id="summary">Copy summary</button><button id="csv">Download</button></div></div>
        ${rows.length ? table(rows) : '<p>No projects match. Choose "All projects" or another owner.</p>'}`;
    },
    example() {
      return `<h1>The board says "On track". What do the other signs say?</h1>
        <p>A made-up 20-week file migration. This shows the first 12 weeks, so you can see how the signs build up in the middle of a project.</p>
        <div class="slide"><label for="wk">Drag the yellow circle to go from week 1 to week 12</label><input type="range" id="wk" min="1" max="12" value="${week}"><div class="ticks" aria-label="Choose a week">${Array.from({ length: 12 }, (_, i) => `<button data-wk="${i + 1}" id="wk-${i + 1}" aria-label="Week ${i + 1}">${i + 1}</button>`).join('')}</div><div class="row"><button id="prev">Previous week</button><strong id="wkname" aria-live="polite"></strong><button id="nextw">Next week</button></div></div>
        <div id="wkout"></div>`;
    },
    data() {
      return `<h1>Add data</h1><p>You can start in the middle of a project. You only need today's numbers, not the full history.</p>
        <div class="row"><a class="btn" href="#edit">Add one project by hand</a></div>
        <h2>Load files from your other tools</h2><p>Load the project list first. Export each report as a CSV file, or copy the cells from Excel and paste them. Dates should look like 2026-12-16 or 16 Dec 2026.</p>
        <div class="two"><div><label for="feed">What are you loading?<select id="feed">${Object.entries(R.FEEDS).map(([k, f]) => `<option value="${k}">${esc(f.title)}</option>`).join('')}</select></label><p id="feedinfo" style="margin-top:10px"></p>
          <div class="row"><button id="tpl">Download the template</button></div></div>
          <div><label for="file">Choose a CSV file<input type="file" id="file" accept=".csv,.tsv,.txt,text/csv"></label><label for="paste" style="margin-top:12px">Or paste it here<textarea id="paste" rows="5"></textarea></label><div class="row"><button class="main" id="load">Load</button></div></div></div><div id="report" aria-live="polite"></div>
        <h2>Backup</h2><p>Nothing is saved and nothing is sent anywhere. When you refresh or reopen this page, it starts again with the sample projects. Download a backup to keep your work, and restore it next time.</p>
        <div class="row"><button id="backup">Download backup</button><label class="btn" for="restore" style="position:relative">Restore a backup<input type="file" id="restore" accept=".json" style="position:absolute;inset:0;opacity:0;margin:0"></label><button id="empty">Start empty</button><button id="reset">Bring back the sample projects</button></div>`;
    },
    rules() {
      const L = state.rules[set], now = ranked(), n = k => now.filter(x => x.a.alert === k).length, mine = state.projects.filter(p => p.status === 'Active' && R.rulesFor(R.measure(p, today())) === set);
      return `<h1>Make the rules stricter or softer</h1><p>You can change every number here, and the radar updates straight away. The numbers are starting guesses. They have not been tested on real projects.</p>
        <div class="zone"><h3>With these rules, today: ${n('Act now')} Act now, ${n('Caution')} Caution, ${n('Watch')} Watch, ${n('OK')} OK</h3><p>If too many projects are red, people stop looking. If nothing is ever red, the rules are too soft.</p></div>
        <h2>1. Which projects?</h2><p>An important project should get a warning earlier. Each project has a priority, and each priority has its own rules.</p>
        <div class="seg" role="group" aria-label="Priority">${R.PRIORITIES.map(p => `<button id="set-${p}" data-set="${p}" aria-pressed="${set === p}">${p} priority</button>`).join('')}</div>
        <p style="margin-top:10px">${mine.length ? `Used now by: ${esc(mine.map(p => p.account).join(', '))}.` : 'No project uses these rules now.'} A project in trouble uses the High priority rules by itself. That means the customer is questioning it, customer success rates it Hot, or a support case is escalated.</p>
        <h2>2. When should a ${set.toLowerCase()} priority project warn you?</h2>
        <div class="row"><button id="strict">Stricter: warn me earlier</button><button id="soft">Softer: warn me later</button><button id="deflt">Go back to the starting numbers</button></div>
        <table class="stack"><thead><tr><th>Use</th><th>Sign</th><th>Amber</th><th>Red</th><th>Where it comes from</th></tr></thead><tbody>${R.SIGNS.map(s => { const l = L[s.key], f = k => l && l[k] != null ? `<input type="number" min="0" step="any" id="${s.key}-${k}" data-lim="${s.key}" data-k="${k}" value="${esc(l[k])}" aria-label="${esc(s.label)}, ${k} limit" style="max-width:110px">` : ''; return `<tr><td data-l="Use this sign"><label class="check"><input type="checkbox" id="on-${s.key}" data-on="${s.key}" ${state.off.includes(s.key) ? '' : 'checked'} aria-label="Use ${esc(s.label)}"></label></td><td><strong>${esc(s.label)}</strong>${s.unit ? ` <span class="soft">(${s.unit}, ${s.dir === 'low' ? 'or fewer' : 'or more'})</span>` : s.dir === 'high' ? ' <span class="soft">(or more)</span>' : ''}<br><span class="why">${esc(s.help)}</span></td>${l ? `<td data-l="Amber">${f('amber')}</td><td data-l="Red">${f('red') || '<span class="soft">Amber only</span>'}</td>` : `<td colspan="2" class="soft">${esc(R.ruleText(s.key, L))}</td>`}<td data-l="From">${esc(s.source)}</td></tr>`; }).join('')}</tbody></table><p id="limerr" class="err" role="alert"></p>
        <p><small>Working days are Monday to Friday. Public holidays are not taken out. Switching a sign off applies to all priorities.</small></p>
        <div class="row"><button id="three">Start with three signs only</button><button id="allon">Use all signs</button></div>
        <h2>3. How many signs turn a project red?</h2><div class="fields"><label for="reds">Red signs needed for Act now<input type="number" id="reds" data-count="reds" min="1" max="11" step="1" value="${state.counts.reds}"></label><label for="ambers">Amber signs needed for Caution<input type="number" id="ambers" data-count="ambers" min="1" max="11" step="1" value="${state.counts.ambers}"></label></div>
        <p>Fewer ambers than that means Watch. There is no hidden score.</p>
        <h2>4. Worrying words to look for in emails</h2><label for="phrases">One on each line<textarea id="phrases" rows="7">${esc(state.phrases.join('\n'))}</textarea></label><div class="row"><button id="savewords">Save words</button></div>`;
    },
    log() {
      const L = state.log.slice().sort((a, b) => b.date.localeCompare(a.date)), act = L.filter(x => x.alert === 'Act now' && x.outcome !== 'Still open'), fa = act.filter(x => x.outcome === 'False alarm').length, t = L.filter(x => x.closed).map(x => R.dayNo(x.closed) - R.dayNo(x.date)).sort((a, b) => a - b), mid = t.length ? (t[(t.length - 1) >> 1] + t[t.length >> 1]) / 2 : null;
      return `<h1>Did the warnings help?</h1><p>Write down what you did for each warning, and how it ended. Over time this shows if the rules are right.</p>
        <div class="nums"><div><b>${L.filter(x => x.outcome === 'Still open').length}</b>still open</div><div><b>${act.length ? Math.round(fa / act.length * 100) + '%' : '–'}</b>false alarms, of ${act.length} closed (aim: under 20%)</div><div><b>${mid == null ? '–' : mid}</b>days to close, middle value</div></div>
        ${L.length ? `<table class="stack"><thead><tr><th>Date</th><th>Account</th><th>Action</th><th>Owner</th><th>Due</th><th>How it ended</th><th></th></tr></thead><tbody>${L.map(x => `<tr><td data-l="Date">${nice(x.date)}</td><td>${esc(x.account)}</td><td>${esc(x.action)}</td><td data-l="Owner">${esc(x.owner)}</td><td data-l="Due">${nice(x.due)}</td><td><select id="out-${esc(x.id)}" data-out="${esc(x.id)}" aria-label="How it ended">${['Still open', 'Fixed', 'False alarm', 'Went wrong anyway'].map(o => `<option${o === x.outcome ? ' selected' : ''}>${o}</option>`).join('')}</select></td><td><button class="plain" data-dellog="${esc(x.id)}">Remove</button></td></tr>`).join('')}</tbody></table>` : '<p>Nothing here yet. Open a project and choose "Add to the action log".</p>'}`;
    },
    about() {
      const Q = [
        ['Can I change the rules?', 'Yes. The Rules page has buttons for stricter and softer, and you can edit every number. You can also switch signs off.'],
        ['Is the same rule right for every project?', 'No. High priority projects warn earlier, and low priority ones later. If a project gets into trouble, it moves to the High rules by itself.'],
        ['Is it OK if nobody has spoken for a few days?', 'It depends on the project. On a quiet, low priority one, yes, until the next planned call, for up to 20 working days. On a hot one, two working days is already amber.'],
        ['What if there is a good reason for a red?', 'Open the project and write the reason next to the sign. It turns green for two weeks, and then it counts again, so nobody forgets it.'],
        ['90% of the hours are used, but we are nearly done. Is that red?', 'No. If the work is at least as far along as the hours, it stays OK.'],
        ['What if the board is amber or red, but the radar says OK?', 'The radar only knows its own 11 signs. So it tells you to ask the project manager why the board is not on track.'],
        ['Could we build this in Jira or Power BI?', 'Probably, yes. This is a quick way to find out which signs really help, before anyone spends time on that.'],
        ['Do other tools already do this?', 'Some do parts of it. Wrike rates the risk of a project missing its deadline, monday.com points out risks across projects, and Gainsight scores how healthy a customer is. This is a small, simple version. It helps a team learn which signs matter before they buy or build something bigger.'],
        ['Does it use AI?', 'Not to decide anything. The rules are fixed, so you can always see why a project is red. I built the tool with the help of Claude, an AI tool.'],
        ['Who is it for?', 'Project managers and their delivery lead. It is for internal use, not for customers.'],
        ['What if the numbers are old?', 'If a project has not been updated for more than 7 days, the radar says so next to its name.'],
        ['How much time does it take?', 'My aim is about 15 minutes a week. I have not measured it yet.'],
        ['Is the data safe?', 'It stays in your own browser tab, and it is gone when you close it. There is no server and no login. Please do not load real customer data unless your company allows it.'],
        ['Are my changes saved?', 'No. Try anything you like. When you or anyone else opens the link again, it starts fresh. Only your choice of light or dark is remembered. To keep your work, download a backup on the Add data page.'],
        ['Does it work? Is there proof?', 'Not yet. It has only made-up data. The next step is to run it on finished projects, and count what it would have caught and how many false alarms it would have given.']
      ];
      return `<h1>It doesn't replace Jira. It adds the signs from outside it.</h1><p>Jira is good for tasks, sprints and capacity. But many projects look green on the board for too long, because the early signs are in other places.</p>
        <table class="compare"><thead><tr><th scope="col">On the board</th><th scope="col">Often outside the board</th></tr></thead><tbody><tr>${[['Tasks and progress', 'Sprints and capacity', 'Dates that have already moved'], ['A customer who stopped replying', 'Hours going faster than the work', 'A support case getting old', 'Free extensions adding up', 'Worrying words in an email']].map(l => `<td><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></td>`).join('')}</tr></tbody></table>
        <h2>How to read the radar</h2>${HINT}
        <table class="stack mid"><thead><tr><th scope="col">Status</th><th scope="col">Colour</th><th scope="col">What it means</th></tr></thead><tbody>${[['Act now', 'At least one sign is at its red limit, or past it.'], ['Caution', 'Two or more signs are amber.'], ['Watch', 'One sign is amber.'], ['OK', 'No sign has reached a limit. If most signs have no data, the radar says so.'], ['No data', 'Nothing has been loaded yet. It is never shown as OK.']].map(([k, t]) => `<tr><td style="width:150px">${badge(k)}</td><td style="width:150px" data-l="Colour">${MEANING[k]}</td><td>${t}</td></tr>`).join('')}</tbody></table>
        <h2>How I would use it in the middle of a project</h2><ol class="steps"><li>Add the project with today's numbers, and choose its priority. It doesn't need to be there from the start.</li><li>Once a week, load the latest reports. They overwrite the old ones.</li><li>Look at the red ones first. Check each sign is real.</li><li>Use the draft message, change it, and send it yourself.</li><li>Write down the result, and change the rules if there are too many false alarms.</li></ol>
        <h2>The 11 signs</h2><table class="stack"><thead><tr><th>Sign</th><th>What it means</th><th>Where it comes from</th><th>Normal priority rule</th></tr></thead><tbody>${R.SIGNS.map(s => `<tr><td><strong>${esc(s.label)}</strong></td><td>${esc(s.help)}</td><td data-l="From">${esc(s.source)}</td><td data-l="Rule">${esc(R.ruleText(s.key, state.rules.Normal))}</td></tr>`).join('')}</tbody></table>
        <h2>Questions people may ask</h2><div class="faq">${Q.map(([q, a]) => `<div><h3>${q}</h3><p>${a}</p></div>`).join('')}</div>
        <h2>What it is today</h2><p>A working prototype with made-up data. I designed the signs and rules as a spreadsheet first. Then I built this version with the help of Claude. It has not been used on live projects, and it doesn't connect to Jira, a CRM or email yet. You load files.</p>
        <h2>What I would do next</h2><ol class="steps"><li>Run it on finished projects. Would it have caught the ones that went wrong, and how many false alarms?</li><li>Start with three signs, next to the normal weekly review, for a month.</li><li>If it helps, connect one tool at a time, starting with read-only access.</li></ol>`;
    },
    p(id) {
      const p = state.projects.find(x => x.id === id); if (!p) return '<h1>This project is not here any more</h1><p><a href="#radar">Back to the radar</a></p>';
      const a = assess(p), on = p.status === 'Active', msg = R.draft(p, a.m, a.next, today()), H = state.history.filter(h => h.pid === id).sort((x, y) => x.date.localeCompare(y.date)).slice(-12), ans = p.answers || {}, bump = R.bumped(a.m), fine = p.fine || {};
      const row = s => { const l = a.levels[s.key]; return `<tr><td><strong>${esc(s.label)}</strong><br><small>From: ${esc(s.source)}</small></td><td><span class="badge ${l === 'fine' ? 'good' : lv(l)}">${l === 'fine' ? 'OK' : WORD[l]}</span>${l === 'fine' ? '<br><span class="badge fine">Explained</span>' : ''}</td><td>${esc(R.explain(s.key, a.m, state))}${l === 'red' || l === 'amber' ? `<details class="ex"><summary>${TIP_REASON}</summary><label for="ex-${s.key}">What is the reason?<input id="ex-${s.key}"></label><button data-fine="${s.key}">Make it OK for ${R.FINE_DAYS} days</button></details>` : l === 'fine' ? `<br><small>Reason: ${esc(fine[s.key].note)} (OK until ${nice(R.addDays(fine[s.key].date, R.FINE_DAYS))})</small> <button class="plain" data-unfine="${s.key}">Count it again</button>` : ''}</td></tr>`; };
      return `<p><a href="#radar">Back to the radar</a></p><h1>${esc(p.account)}</h1><p>${esc(p.project)}${p.pm ? `, run by ${esc(p.pm)}` : ''}</p><div class="row">${badge(a.alert)}<span>Project board: <strong>${esc((on ? p.board : p.status) || 'no status')}</strong>${p.boardDone != null ? `, ${esc(p.boardDone)}% done` : ''}</span><label for="prio" style="display:flex;gap:8px;align-items:center">Priority <select id="prio" style="width:auto;margin:0">${R.PRIORITIES.map(x => `<option${x === (p.priority || 'Normal') ? ' selected' : ''}>${x}</option>`).join('')}</select></label></div>
        ${on && bump && a.m.priority !== 'High' ? `<p class="hint"><span><strong>The High priority rules are used for now,</strong> because ${esc(bump)}.</span></p>` : ''}
        ${on ? `<div class="two"><section><h2 style="margin-top:8px">The signs, and why</h2>${EXPLAIN}<table class="stack"><thead><tr><th>Sign</th><th>Level</th><th>Why</th></tr></thead><tbody>${R.SIGNS.map(row).join('')}</tbody></table>${p.mail && p.mail.note ? `<p><small>Email note: ${esc(p.mail.note)}</small></p>` : ''}</section>
        <section class="zone"><h2 style="margin-top:0">Do this next</h2><p><strong>${esc(R.ACTIONS[a.next])}</strong></p>${msg ? `<label for="msg">Draft message. Fill in the [brackets] before you send it.<textarea id="msg" rows="11">${esc(msg)}</textarea></label><div class="row"><button class="main" id="copymsg">Copy message</button></div>` : ''}
          <div class="fields"><label for="owner">Owner<input id="owner" value="${esc(p.pm)}"></label><label for="due">Target date<input type="date" id="due" value="${esc(p.due || R.addDays(today(), 3))}"></label></div><div class="row"><button id="addlog">Add to the action log</button></div></section></div>
        <h2>The 10 questions</h2><p>Some risks are only in the project manager's head. Tick what is true today. Answers count for ${R.ANSWER_DAYS} days. The first two turn the project red.</p><table class="stack mid"><thead><tr><th class="qno" scope="col">No.</th><th scope="col">Question</th><th scope="col">If it is true</th><th scope="col">True today?</th></tr></thead><tbody>${R.QUESTIONS.map((q, i) => `<tr><td class="qno" style="text-align:left">${i + 1}</td><td><label for="q-${q.id}" style="font-weight:400">${esc(q.text)}</label></td><td class="tick"><span class="badge ${q.instant ? 'red' : 'amber'}">${q.instant ? 'Red' : 'Amber'}</span></td><td class="tick"><label class="check"><input type="checkbox" id="q-${q.id}" data-q="${q.id}" ${ans[q.id] && ans[q.id].yes ? 'checked' : ''}>Yes</label></td></tr>`).join('')}</tbody></table><div class="row"><button id="saveq">Save answers</button></div>` : `<p>This project is ${esc(p.status.toLowerCase())}, so it is not scored.</p>`}
        ${H.length > 1 ? `<h2>Week by week</h2>${HINT}${heat(H.map(h => Object.assign({ head: nice(h.date).replace(/ \d{4}$/, '') }, h)), H.length - 1)}` : '<p><small>To see changes over time, choose "Save this week" on the radar each week.</small></p>'}
        <div class="row"><a class="btn" href="#edit/${esc(id)}">Change the numbers</a><button id="del">Delete project</button></div>`;
    },
    edit(id) {
      const p = id ? state.projects.find(x => x.id === id) : R.blank(''); if (!p) return PAGES.p(id);
      const e = p.mail || {}, f = (n, label, v, type) => `<label for="${n}">${label}<input id="${n}" name="${n}" type="${type || 'text'}" ${type === 'number' ? 'min="0" step="any"' : ''} value="${esc(v)}"></label>`;
      const s = (n, label, v, list) => `<label for="${n}">${label}<select id="${n}" name="${n}">${list.map(([x, t]) => `<option value="${esc(x)}"${x === (v || '') ? ' selected' : ''}>${esc(t || x)}</option>`).join('')}</select></label>`;
      return `<h1>${id ? `Change ${esc(p.account)}` : 'Add a project'}</h1><p>Only the first two boxes are needed. Leave the rest empty if you don't know. Empty ones show as "No data", not as OK.</p><form id="form" novalidate>
        <fieldset><legend>Project</legend><div class="fields">${f('account', 'Customer', p.account)}${f('project', 'Project name', p.project)}${s('status', 'Status', p.status, [['Active'], ['On hold'], ['Closed']])}${s('priority', 'Priority', p.priority || 'Normal', [['High'], ['Normal'], ['Low']])}${f('pm', 'Owner (project manager)', p.pm)}${f('nextCall', 'Next planned call with the customer', p.nextCall, 'date')}${f('end', 'Contract end date', p.end, 'date')}${f('budget', 'Hours budget', p.budget, 'number')}${f('used', 'Hours used', p.used, 'number')}${s('board', 'Project board status', p.board, [['', 'Not known'], ['On track'], ['At risk'], ['Late']])}${f('boardDone', 'Board % done', p.boardDone, 'number')}${s('health', 'Customer success rating', p.health, [['', 'Not known'], ['Good'], ['Warm'], ['Hot']])}</div></fieldset>
        <fieldset><legend>Email and calls</legend><div class="fields">${f('lastIn', 'Last email or call from the customer', e.lastIn, 'date')}${f('lastOut', 'Last email or call from us', e.lastOut, 'date')}${f('waiting', 'Their oldest question still waiting', e.waiting, 'date')}${f('chases', 'Follow-ups we sent, last 14 days', e.chases, 'number')}${s('words', 'Are they questioning the project?', e.words == null ? '' : e.words ? 'Y' : 'N', [['', 'Not known'], ['N', 'No'], ['Y', 'Yes']])}${f('note', 'Short note', e.note)}</div>
          <details><summary>Check an email for worrying words</summary><label for="mailtext" style="margin-top:10px">Paste the email. It is only checked here, and not saved.<textarea id="mailtext" rows="4"></textarea></label><p id="found" aria-live="polite"></p></details></fieldset>
        <fieldset><legend>Support cases</legend><div id="cases"></div><div class="row"><button type="button" data-add="cases">Add a case</button><label class="check"><input type="checkbox" id="nocases" ${p.cases && !p.cases.length ? 'checked' : ''}>I checked, and there are none</label></div></fieldset>
        <fieldset><legend>Change orders and free work</legend><div id="changes"></div><div class="row"><button type="button" data-add="changes">Add one</button><label class="check"><input type="checkbox" id="nochanges" ${p.changes && !p.changes.length ? 'checked' : ''}>I checked, and there are none</label></div></fieldset>
        <fieldset><legend>Sales handover</legend><p>Did you get each of these?</p><div class="fields">${R.HANDOVER.map((h, i) => s('h' + i, esc(h), (p.handover || [])[i], [['', 'Not checked'], ['Y', 'Yes'], ['N', 'No']])).join('')}</div></fieldset>
        <p id="formerr" class="err" role="alert"></p><div class="row"><button class="main">Save</button><a class="btn" href="${id ? '#p/' + esc(id) : '#radar'}">Cancel</a></div></form>`;
    }
  };

  /* ---------- what the buttons do ---------- */
  let rowNo = 0;
  function addRow(kind, r) {
    r = r || {}; const k = kind + rowNo++, d = document.createElement('div'); d.className = 'sub';
    const f = (n, l, t) => `<label for="${k}${n}">${l}<input id="${k}${n}" data-f="${n}" type="${t || 'text'}" ${t === 'number' ? 'min="0" step="any"' : ''} value="${esc(r[n])}"></label>`;
    const s = (n, l, list) => `<label for="${k}${n}">${l}<select id="${k}${n}" data-f="${n}">${list.map(x => `<option${x === r[n] ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`;
    d.innerHTML = (kind === 'cases' ? f('id', 'Case number') + f('subject', 'Subject') + f('opened', 'Opened on', 'date') + s('status', 'Status', ['Open', 'Closed']) + `<label class="check" for="${k}e"><input type="checkbox" id="${k}e" data-f="escalated" ${r.escalated ? 'checked' : ''}>Escalated</label>` : s('type', 'Type', ['Change order', 'Quote']) + f('amount', 'Amount (0 if free)', 'number') + f('date', 'Date', 'date') + f('note', 'Note')) + '<button type="button">Remove</button>';
    d.lastChild.onclick = () => d.remove(); $('#' + kind).append(d); $(kind === 'cases' ? '#nocases' : '#nochanges').checked = false;
  }
  const readRows = kind => [...$('#' + kind).children].map(d => Object.fromEntries([...d.querySelectorAll('[data-f]')].map(i => [i.dataset.f, i.type === 'checkbox' ? i.checked : i.type === 'number' ? (i.value === '' ? null : +i.value) : i.value.trim()])));
  const on = (sel, f, ev) => { const el = $(sel); if (el) el[ev || 'onclick'] = f; };

  const WIRE = {
    radar() {
      view.querySelectorAll('[data-only]').forEach(b => { b.onclick = () => { only = b.dataset.only; draw(); $('#' + b.id) && $('#' + b.id).focus(); }; });
      view.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => { shown = b.dataset.view; draw(); $('#' + b.id).focus(); }; });
      on('#who', e => { who = e.target.value; draw(); $('#who').focus(); }, 'onchange');
      view.querySelectorAll('[data-in]').forEach(i => { i.onchange = () => { quiet(s => { s.projects.find(p => p.id === i.dataset.id)[i.dataset.in] = i.value.trim(); }); if (i.type === 'date') i.className = i.value && i.value < today() ? 'late' : ''; toast('Updated.'); }; });
      on('#snap', () => change('This week is added to the Week by week view.', s => { const t = today(); s.history = s.history.filter(h => h.date !== t); s.projects.filter(p => p.status === 'Active').forEach(p => s.history.push({ pid: p.id, date: t, m: R.measure(p, t), board: p.board })); }));
      on('#summary', copySummary);
      on('#csv', () => save(`radar-${today()}.csv`, '﻿' + R.toCSV([['Account', 'Project', 'Owner', 'Priority', 'RAG status', 'Project board', ...R.SIGNS.map(s => s.label), 'What to do next', 'Target date', 'Remarks'], ...ranked().map(({ p, a }) => [p.account, p.project, p.pm, p.priority, a.alert, p.status === 'Active' ? p.board : p.status, ...R.SIGNS.map(s => R.show(s.key, a.m)), a.alert === 'Not active' ? '' : R.ACTIONS[a.next], p.due, p.remark])]), 'text/csv'));
    },
    example() {
      const S = Sample.story(today()).map(w => Object.assign(w, { head: 'Week ' + w.week })), B = { 'On track': 'good', 'At risk': 'amber', Late: 'red' };
      // Only the result is drawn again. The slider itself stays, so you can keep dragging it.
      const go = n => {
        week = Math.min(12, Math.max(1, n)); const w = S[week - 1], sc = R.score(w.m, state), red = S.findIndex(x => R.score(x.m, state).alert === 'Act now') + 1, late = S.findIndex(x => x.board !== 'On track') + 1, sb = view.querySelector('#wkout .scroll'), x = sb ? sb.scrollLeft : 0;
        $('#wk').value = week; $('#wk').style.setProperty('--at', (week - 1) / 11 * 100 + '%'); $('#wkname').textContent = 'Week ' + week; $('#prev').disabled = week === 1; $('#nextw').disabled = week === 12;
        view.querySelectorAll('[data-wk]').forEach(b => +b.dataset.wk === week ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
        $('#wkout').innerHTML = `<div class="vs"><div>The project board says<br><span class="big ${B[w.board]}">${esc(w.board)}</span></div><div>This radar says<br><span class="big ${CLS[sc.alert]}">${sc.alert}</span></div></div>
          <p><strong>What happened this week:</strong> ${esc(w.note)}</p><p><strong>What to do:</strong> ${esc(R.ACTIONS[sc.next])}.</p>
          <h2>All 12 weeks</h2>${HINT}${heat(S, week - 1)}
          <h2>What this example shows</h2><p>${red && red < late ? `Here the radar says "Act now" in week ${red}, and the board changes in week ${late}.` : `With the rules you have set, the radar is not earlier than the board here.`} The early signs were in the support tool, the CRM and email, not on the board.</p>
          <p><strong>This is not proof.</strong> I wrote this example to show the idea. The real test is to run it on finished projects, and count how many it would have caught and how many false alarms it would have given.</p>`;
        if (x) view.querySelector('#wkout .scroll').scrollLeft = x;
      };
      on('#wk', e => go(+e.target.value), 'oninput'); on('#prev', () => go(week - 1)); on('#nextw', () => go(week + 1));
      view.querySelectorAll('[data-wk]').forEach(b => { b.onclick = () => go(+b.dataset.wk); }); go(week);
    },
    data() {
      const info = () => { const f = R.FEEDS[$('#feed').value]; $('#feedinfo').innerHTML = `<strong>Comes from:</strong> ${esc(f.from)}.<br><strong>Columns:</strong> ${esc(f.cols.join(', '))}.${$('#feed').value === 'projects' ? ' Existing projects are updated, and new ones are added.' : ' This replaces the earlier data of this kind for all projects. Rows are matched by customer name, so if a customer has two projects, both get them.'}`; }; info(); on('#feed', info, 'onchange');
      on('#tpl', () => { const k = $('#feed').value, f = R.FEEDS[k]; save(`template-${k}.csv`, '﻿' + R.toCSV([f.cols, f.eg]), 'text/csv'); });
      on('#file', async e => { const f = e.target.files[0]; if (f) $('#paste').value = await f.text(); }, 'onchange');
      on('#load', () => {
        const k = $('#feed').value, text = $('#paste').value, show = h => { $('#report').innerHTML = h; };
        if (!text.trim()) return show('<p class="err">Choose a file or paste something first.</p>');
        if (k !== 'projects' && state.sample) return show('<p class="err">Load your project list first. These are still the sample projects.</p>');
        const r = R.importFeed(state.sample ? [] : state.projects, k, text, uid, today()), sk = r.skipped && r.skipped.length ? `<p>These rows were left out:</p><ul>${r.skipped.slice(0, 20).map(x => `<li>${esc(x)}</li>`).join('')}</ul>${r.skipped.length > 20 ? `<p>And ${r.skipped.length - 20} more.</p>` : ''}` : '';
        if (r.error) return show(`<p class="err">${esc(r.error)}</p>${sk}`);
        change(`${plural(r.used, 'row')} loaded.`, s => { if (s.sample) { s.sample = false; s.log = []; s.history = []; } s.projects = r.projects; s.projects.forEach(p => { if (r.touched.includes(p.id)) p.updated = today(); }); });
        $('#feed').value = k; $('#feed').onchange(); $('#report').innerHTML = `<p><strong>${plural(r.used, 'row')} loaded.</strong> <a href="#radar">See the radar</a></p>${sk}`;
      });
      on('#backup', () => { kept = true; save(`radar-backup-${today()}.json`, JSON.stringify(state), 'application/json'); });
      on('#restore', async e => { try { const s = upgrade(JSON.parse(await e.target.files[0].text())); if (!valid(s)) throw 0; change('Backup restored.', () => { state = s; }); } catch (x) { toast('That file is not a backup from this tool.'); } }, 'onchange');
      on('#empty', () => change('All projects removed.', s => { s.sample = false; s.projects = []; s.log = []; s.history = []; }));
      on('#reset', () => change('The sample projects are back. Your own data was replaced.', () => { state = fresh(); }));
    },
    rules() {
      const bad = (i, v, t) => { $('#limerr').textContent = t; i.value = v; };
      view.querySelectorAll('[data-set]').forEach(b => { b.onclick = () => { set = b.dataset.set; draw(); $('#' + b.id).focus(); }; });
      view.querySelectorAll('[data-on]').forEach(i => { i.onchange = () => change('Updated.', s => { s.off = s.off.filter(k => k !== i.dataset.on); if (!i.checked) s.off.push(i.dataset.on); }); });
      view.querySelectorAll('[data-lim]').forEach(i => { i.onchange = () => {
        const { lim, k } = i.dataset, v = parseFloat(i.value), was = state.rules[set][lim], l = Object.assign({}, was, { [k]: v }), low = lim === 'term';
        if (!(v >= 0)) return bad(i, was[k], 'Please type a number. Nothing was changed.');
        if (!low && v === 0) return bad(i, was[k], 'Please use 1 or more. With 0, every project would be red or amber.');
        if (l.red != null && (low ? l.red > l.amber : l.red < l.amber)) return bad(i, was[k], 'Amber should come before red. Nothing was changed.');
        change('Rule updated.', s => { s.rules[set][lim][k] = v; }); }; });
      view.querySelectorAll('[data-count]').forEach(i => { i.onchange = () => { const v = +i.value, k = i.dataset.count; if (!(Number.isInteger(v) && v >= 1 && v <= 11)) return bad(i, state.counts[k], 'Please use a number from 1 to 11. Nothing was changed.'); change('Updated.', s => { s.counts[k] = v; }); }; });
      on('#strict', () => change(`${set} priority projects now warn you earlier.`, s => { s.rules[set] = R.shift(s.rules[set], -1); }));
      on('#soft', () => change(`${set} priority projects now warn you later.`, s => { s.rules[set] = R.shift(s.rules[set], 1); }));
      on('#deflt', () => change('All rules are back to the starting numbers.', s => { s.rules = copy(R.RULES); s.counts = copy(R.COUNTS); }));
      on('#three', () => change('Now using hours, support cases and follow-ups only.', s => { s.off = R.SIGNS.map(x => x.key).filter(k => !R.FIRST_THREE.includes(k)); }));
      on('#allon', () => change('All signs are on.', s => { s.off = []; }));
      on('#savewords', () => change('Words saved.', s => { s.phrases = $('#phrases').value.split('\n').map(x => x.trim()).filter(Boolean); }));
    },
    log() {
      view.querySelectorAll('[data-out]').forEach(i => { i.onchange = () => change('Updated.', s => { const x = s.log.find(l => l.id === i.dataset.out); x.outcome = i.value; x.closed = i.value === 'Still open' ? '' : today(); }); });
      view.querySelectorAll('[data-dellog]').forEach(i => { i.onclick = () => change('Removed.', s => { s.log = s.log.filter(l => l.id !== i.dataset.dellog); }); });
    },
    about() {},
    p(id) {
      const p = state.projects.find(x => x.id === id); if (!p) return; const a = assess(p);
      on('#copymsg', () => clip($('#msg').value));
      on('#prio', e => change('Priority changed.', s => { s.projects.find(x => x.id === id).priority = e.target.value; }), 'onchange');
      view.querySelectorAll('[data-fine]').forEach(b => { b.onclick = () => { const i = $('#ex-' + b.dataset.fine), note = i.value.trim(); if (!note) { toast('Please write the reason first.'); return i.focus(); } change(() => `This sign is now OK for ${R.FINE_DAYS} days. The project is now: ${assess(state.projects.find(y => y.id === id)).alert}.`, s => { const x = s.projects.find(y => y.id === id); x.fine = Object.assign({}, x.fine, { [b.dataset.fine]: { note, date: today() } }); }); }; });
      view.querySelectorAll('[data-unfine]').forEach(b => { b.onclick = () => change('It counts again.', s => { delete s.projects.find(y => y.id === id).fine[b.dataset.unfine]; }); });
      on('#addlog', () => change('Added to the action log.', s => { s.projects.find(x => x.id === id).due = $('#due').value; s.log.push({ id: uid(), date: today(), account: p.account, alert: a.alert, action: R.ACTIONS[a.next], owner: $('#owner').value.trim(), due: $('#due').value, outcome: 'Still open', closed: '' }); }));
      on('#saveq', () => { const v = R.QUESTIONS.map(q => [q.id, { yes: $('#q-' + q.id).checked, date: today() }]); change('Answers saved.', s => { s.projects.find(x => x.id === id).answers = Object.fromEntries(v); }); });
      on('#del', () => { location.hash = '#radar'; change(`${p.account} deleted.`, s => { s.projects = s.projects.filter(x => x.id !== id); s.history = s.history.filter(h => h.pid !== id); }); });
    },
    edit(id) {
      const p = id ? state.projects.find(x => x.id === id) : R.blank(uid()); if (!p) return;
      (p.cases || []).forEach(r => addRow('cases', r)); (p.changes || []).forEach(r => addRow('changes', r));
      view.querySelectorAll('[data-add]').forEach(b => { b.onclick = () => addRow(b.dataset.add); });
      on('#mailtext', e => { const w = R.findPhrases(e.target.value, state.phrases); $('#found').textContent = e.target.value ? (w.length ? `Found: ${w.join(', ')}. Read it again yourself before you choose Yes.` : 'None of the words on your list are in it.') : ''; }, 'oninput');
      on('#form', ev => {
        ev.preventDefault(); const v = n => $('#' + n).value.trim(), num = n => v(n) === '' ? null : +v(n), err = m => { $('#formerr').textContent = m; };
        if (!v('account') || !v('project')) return err('Please fill in the customer and the project name.');
        const cases = readRows('cases'), changes = readRows('changes');
        if ([...view.querySelectorAll('input[type=number]')].some(i => i.validity.badInput || +i.value < 0)) return err('One of the numbers is not right. Please use 0 or more.');
        if (+v('boardDone') > 100) return err('Board % done cannot be more than 100.');
        if (['lastIn', 'lastOut', 'waiting'].some(n => v(n) > today()) || cases.some(c => c.opened > today()) || changes.some(c => c.date > today())) return err('One of the past dates is in the future. Please check the email, support and change order dates.');
        if (cases.some(c => !c.opened)) return err('Each support case needs the date it was opened.');
        if (changes.some(c => !c.date)) return err('Each change order or free item needs a date.');
        const anyMail = ['lastIn', 'lastOut', 'waiting', 'chases', 'words', 'note'].some(v);
        const np = Object.assign({}, p, { account: v('account'), project: v('project'), status: v('status'), priority: v('priority'), nextCall: v('nextCall'), updated: today(), pm: v('pm'), end: v('end'), budget: num('budget'), used: num('used'), board: v('board'), boardDone: num('boardDone'), health: v('health'),
          mail: anyMail ? { lastIn: v('lastIn'), lastOut: v('lastOut'), waiting: v('waiting'), chases: num('chases'), words: v('words') ? v('words') === 'Y' : null, note: v('note') } : null,
          cases: cases.length || $('#nocases').checked ? cases : null, changes: changes.length || $('#nochanges').checked ? changes : null, handover: R.HANDOVER.map((_, i) => v('h' + i)) });
        history.replaceState(null, '', '#p/' + np.id);
        change('Saved.', s => { const i = s.projects.findIndex(x => x.id === np.id); i < 0 ? s.projects.push(np) : s.projects[i] = np; });
        scrollTo(0, 0);
      }, 'onsubmit');
    }
  };

  let lastPage = '';
  function draw() {
    let [page, id] = location.hash.slice(1).split('/'); if (page === 'limits') page = 'rules'; if (!Object.hasOwn(PAGES, page)) page = 'radar';
    const bar = view.querySelector('.scroll'), x = bar && location.hash === lastPage ? bar.scrollLeft : 0; hide();
    view.innerHTML = PAGES[page](id); WIRE[page](id);
    if (x && view.querySelector('.scroll')) view.querySelector('.scroll').scrollLeft = x;
    document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === '#' + page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    const tab = document.querySelector('nav [aria-current]'); if (tab) tab.parentElement.scrollLeft = tab.offsetLeft - 60;
    $('#notice').textContent = state.sample ? 'This is a demo. Every customer, person and number is made up. Change anything you like: it starts fresh each time the page is opened.' : 'Your data is only in this tab. Download a backup on the Add data page before you close it.';
    const now = location.hash || '#radar'; if (now !== lastPage && lastPage !== '') { scrollTo(0, 0); view.focus({ preventScroll: true }); } lastPage = now;
  }

  /* ---------- the note that shows over a coloured box: mouse, keyboard or tap ---------- */
  const box = $('#tip');
  function hide() { box.classList.remove('on'); }
  function note(el) {
    box.replaceChildren(...el.dataset.tip.split('\n').map(t => { const d = document.createElement('div'); d.textContent = t; return d; })); box.classList.add('on');
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), up = r.bottom + b.height + 12 > innerHeight && r.top > b.height + 12;
    box.style.left = Math.max(12, Math.min(innerWidth - b.width - 12, r.left + r.width / 2 - b.width / 2)) + 'px'; box.style.top = (up ? r.top - b.height - 8 : r.bottom + 8) + 'px';
  }
  const over = e => { const el = e.target.closest && e.target.closest('[data-tip]'); el ? note(el) : hide(); };
  document.addEventListener('mouseover', over); document.addEventListener('click', over); document.addEventListener('focusin', over);
  addEventListener('scroll', hide, true); addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });

  // The column headings stop just under the menu, whatever its height is.
  // On small screens the name scrolls away and only the menu row stays.
  new ResizeObserver(() => { const t = $('.top'), up = innerWidth <= 1100 ? t.querySelector('nav').offsetTop - t.offsetTop : 0; t.style.top = -up + 'px'; document.documentElement.style.setProperty('--top', t.offsetHeight - up + 'px'); }).observe($('.top'));
  addEventListener('hashchange', () => draw()); draw();
})();
