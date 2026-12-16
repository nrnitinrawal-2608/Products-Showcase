(() => {
  'use strict';
  const R = window.Radar, $ = s => document.querySelector(s), view = $('#view'), KEY = 'early-warning-radar-v1';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const nice = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const copy = o => JSON.parse(JSON.stringify(o));
  const CLS = { 'Act now': 'red', Caution: 'amber', Watch: 'watch', OK: 'ok', 'No data': 'none', 'Not active': 'none' };
  const SYM = { red: '!', amber: '~', ok: '', none: '?', off: '' }, WORD = { red: 'Red', amber: 'Amber', ok: 'OK', none: 'No data', off: 'Switched off' };
  const badge = a => `<span class="badge ${CLS[a]}">${esc(a)}</span>`;

  /* ---------- saving: only in this browser ---------- */
  const fresh = () => Object.assign({ v: 1, sample: true, limits: copy(R.LIMITS), off: [], phrases: R.PHRASES.slice() }, Sample.build(today()));
  const valid = s => s && s.v === 1 && Array.isArray(s.projects) && Array.isArray(s.log) && Array.isArray(s.history) && s.limits && Array.isArray(s.off) && s.projects.every(p => p && typeof p.id === 'string' && typeof p.account === 'string' && typeof p.project === 'string');
  let state, before = null, week = 7;
  try { const s = JSON.parse(localStorage.getItem(KEY)); state = valid(s) ? s : fresh(); } catch (e) { state = fresh(); }
  function change(msg, f) {
    before = copy(state); f(state);
    let saved = true; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { saved = false; }
    draw(); toast(saved ? msg : msg + ' But this browser would not save it, so download a backup.', true);
  }
  let timer;
  function toast(msg, undo) {
    const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${undo && before ? '<button id="undo">Undo</button>' : ''}`; t.classList.add('on');
    clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 7000);
    if ($('#undo')) $('#undo').onclick = () => { state = before; before = null; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* shown already */ } draw(); toast('Undone.'); };
  }
  function save(name, text, type) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
  async function clip(text) { try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch (e) { toast('Copy did not work here. Select the text and copy it yourself.'); } }

  const assess = p => R.assess(p, today(), state);
  const ranked = () => state.projects.map(p => ({ p, a: assess(p) })).sort((x, y) => R.rank(x.a, y.a));
  const why = a => ['red', 'amber'].flatMap(l => R.SIGNS.filter(s => a.levels[s.key] === l).map(s => `${s.short}: ${R.show(s.key, a.m)}`));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const strip = a => `<div class="strip" role="img" aria-label="${esc(R.SIGNS.map(s => `${s.short} ${WORD[a.levels[s.key]]}`).join(', '))}">${R.SIGNS.map(s => `<i class="${a.levels[s.key] === 'off' ? 'none' : a.levels[s.key]}" title="${esc(`${s.label}: ${R.show(s.key, a.m)} (${WORD[a.levels[s.key]]})`)}">${SYM[a.levels[s.key]]}</i>`).join('')}</div>`;
  const KEYS = '<div class="key"><span><i class="red">!</i> Past the red limit</span><span><i class="amber">~</i> Past the amber limit</span><span><i class="ok"></i> OK</span><span><i class="none">?</i> No data</span></div>';

  /* ---------- the week by week picture ---------- */
  function heat(weeks, sel) {
    const sc = weeks.map(w => R.score(w.m, state)), c = i => i === sel ? ' sel' : '';
    const B = { 'On track': 'ok', 'At risk': 'amber', Late: 'red' };
    return `<div class="scroll"><table class="heat"><thead><tr><th></th>${weeks.map(w => `<th scope="col">${esc(w.head)}</th>`).join('')}</tr></thead><tbody>
      <tr class="big"><th scope="row">Project board says</th>${weeks.map((w, i) => `<td class="${B[w.board] || 'none'}${c(i)}">${esc(w.board || '?')}</td>`).join('')}</tr>
      <tr class="big"><th scope="row">This radar says</th>${sc.map((s, i) => `<td class="${CLS[s.alert]}${c(i)}">${s.alert}</td>`).join('')}</tr>
      ${R.SIGNS.map(s => `<tr><th scope="row">${esc(s.short)}</th>${weeks.map((w, i) => { const l = sc[i].levels[s.key], v = w.m[s.key]; return `<td class="${l === 'off' ? 'none' : l}${c(i)}" title="${esc(`${s.label}: ${R.show(s.key, w.m)} (${WORD[l]})`)}">${esc(v == null ? '–' : s.key === 'burn' ? v + '%' : s.key === 'words' ? (v ? 'Yes' : 'No') : v)}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div>`;
  }

  /* ---------- pages ---------- */
  const PAGES = {
    radar() {
      const all = ranked(), n = k => all.filter(x => x.a.alert === k).length, hidden = all.filter(x => x.a.alert === 'Act now' && x.p.board === 'On track').length;
      if (!all.length) return `<h1>No projects yet</h1><p>Add your projects one by one, or load them from a file. You can start in the middle of a project: you only need today's numbers.</p><div class="row"><a class="btn" href="#edit">Add a project</a><a class="btn" href="#data">Load a file</a></div>`;
      return `<h1>${n('Act now') ? `${plural(n('Act now'), 'project')} need${n('Act now') === 1 ? 's' : ''} action now` : 'Nothing needs action now'}</h1>
        <p>${plural(n('Caution'), 'more project')} need${n('Caution') === 1 ? 's' : ''} a closer look.${hidden ? ` <strong>${hidden === 1 ? 'One of the urgent ones still says' : hidden + ' of the urgent ones still say'} "On track" on the project board.</strong>` : ''}</p>
        <div class="row"><button class="main" id="snap">Save this week</button><button id="summary">Copy weekly summary</button><button id="csv">Download as CSV</button></div>${KEYS}
        <ul class="list">${all.map(({ p, a }) => { const w = why(a); return `<li><div>${badge(a.alert)}</div><div><a href="#p/${esc(p.id)}">${esc(p.account)}</a><p>${esc(p.project)}</p><p class="soft">${[p.board && `Board: ${p.board}`, p.pm].filter(Boolean).map(esc).join(', ')}</p></div>
          <div>${a.alert === 'Not active' ? `<p class="soft">${esc(p.status)}, so it is not scored.</p>` : `${strip(a)}<p>${w.length ? esc(w.slice(0, 3).join(', ')) + (w.length > 3 ? `, and ${w.length - 3} more` : '') : '<span class="soft">No warning signs</span>'}${a.missing ? ` <span class="soft">(${a.missing} without data)</span>` : ''}</p>`}</div><div><p>${esc(a.alert === 'Not active' ? '' : R.ACTIONS[a.next])}</p></div></li>`; }).join('')}</ul>`;
    },
    example() {
      const s = Sample.story(today()).map(w => Object.assign(w, { head: 'Wk ' + w.week })), w = s[week - 1], sc = R.score(w.m, state), red = s.findIndex(x => R.score(x.m, state).alert === 'Act now') + 1, late = s.findIndex(x => x.board !== 'On track') + 1;
      return `<h1>The board says "${esc(w.board)}". What do the other signs say?</h1>
        <p>A made-up 20-week file migration, followed from week 1 to week 12. Move the slider to see what a project manager would see that week.</p>
        <label for="wk">Week ${week} of 20</label><input type="range" id="wk" min="1" max="12" value="${week}">
        <div class="vs"><div>Project board<b>${esc(w.board)}</b></div><div>This radar<b>${sc.alert}</b></div></div>
        <p><strong>${esc(w.note)}</strong></p><p>What to do: ${esc(R.ACTIONS[sc.next])}.</p>
        ${heat(s, week - 1)}${KEYS}
        <h2>What this example shows</h2>
        <p>${red && red < late ? `Here the radar says "Act now" in week ${red}, and the board changes in week ${late}.` : `With the limits you have set, the radar is not earlier than the board here.`} The early signs were in the support tool, the CRM and email, not on the board.</p>
        <p><strong>This is not proof.</strong> I wrote this example to show the idea. The real test is to run it on finished projects, and count how many it would have caught and how many false alarms it would have given.</p>`;
    },
    data() {
      return `<h1>Add data</h1><p>You can start in the middle of a project. You only need today's numbers, not the full history.</p>
        <div class="row"><a class="btn" href="#edit">Add one project by hand</a></div>
        <h2>Load files from your other tools</h2><p>Load the project list first. Export each report as a CSV file, or copy the cells from Excel and paste them. Dates should look like 2026-12-16 or 16 Dec 2026.</p>
        <div class="two"><div><label for="feed">What are you loading?<select id="feed">${Object.entries(R.FEEDS).map(([k, f]) => `<option value="${k}">${esc(f.title)}</option>`).join('')}</select></label><p id="feedinfo" style="margin-top:10px"></p>
          <div class="row"><button id="tpl">Download the template</button></div></div>
          <div><label for="file">Choose a CSV file<input type="file" id="file" accept=".csv,.tsv,.txt,text/csv"></label><label for="paste" style="margin-top:12px">Or paste it here<textarea id="paste" rows="5"></textarea></label><div class="row"><button class="main" id="load">Load</button></div></div></div><div id="report" aria-live="polite"></div>
        <h2>Backup</h2><p>Everything stays in this browser. Nothing is sent anywhere. Download a backup if you want to keep it or move it to another computer.</p>
        <div class="row"><button id="backup">Download backup</button><label class="btn" for="restore" style="position:relative">Restore a backup<input type="file" id="restore" accept=".json" style="position:absolute;inset:0;opacity:0;margin:0"></label><button id="empty">Start empty</button><button id="reset">Bring back the sample projects</button></div>`;
    },
    limits() {
      return `<h1>When should it warn you?</h1><p>These limits are my starting guesses, not proven numbers. Change them and the radar updates straight away. Too many warnings, and people stop looking, so it is fine to switch some signs off.</p>
        <div class="row"><button id="three">Start with three signs</button><button id="allon">Use all signs</button><button id="deflt">Go back to the first limits</button></div>
        <table class="stack"><thead><tr><th>Use</th><th>Sign</th><th>Amber</th><th>Red</th><th>Where it comes from</th></tr></thead><tbody>${R.SIGNS.map(s => { const l = state.limits[s.key], f = k => l && l[k] != null ? `<input type="number" min="0" step="any" id="${s.key}-${k}" data-lim="${s.key}" data-k="${k}" value="${esc(l[k])}" aria-label="${esc(s.label)}, ${k} limit" style="max-width:110px">` : ''; return `<tr><td><label class="check"><input type="checkbox" id="on-${s.key}" data-on="${s.key}" ${state.off.includes(s.key) ? '' : 'checked'} aria-label="Use ${esc(s.label)}"></label></td><td>${esc(s.label)}${s.unit ? ` <span class="soft">(${s.unit}, ${s.dir === 'low' ? 'or fewer' : 'or more'})</span>` : s.dir === 'high' ? ' <span class="soft">(or more)</span>' : ''}</td>${l ? `<td data-l="Amber">${f('amber')}</td><td data-l="Red">${f('red') || '<span class="soft">Amber only</span>'}</td>` : `<td colspan="2" class="soft">${{ words: 'Yes is red', health: 'Hot is amber, Very hot is red', judge: 'Any yes is amber. The first two questions are red' }[s.key]}</td>`}<td data-l="From">${esc(s.source)}</td></tr>`; }).join('')}</tbody></table><p id="limerr" class="err" role="alert"></p>
        <h2>How the colour is decided</h2><p>One red sign means Act now. Two or more ambers mean Caution. One amber means Watch. There is no hidden score.</p>
        <h2>Worrying words to look for in emails</h2><label for="phrases">One on each line<textarea id="phrases" rows="7">${esc(state.phrases.join('\n'))}</textarea></label><div class="row"><button id="savewords">Save words</button></div>`;
    },
    log() {
      const L = state.log.slice().sort((a, b) => b.date.localeCompare(a.date)), act = L.filter(x => x.alert === 'Act now' && x.outcome !== 'Still open'), fa = act.filter(x => x.outcome === 'False alarm').length, t = L.filter(x => x.closed).map(x => R.dayNo(x.closed) - R.dayNo(x.date)).sort((a, b) => a - b), mid = t.length ? (t[(t.length - 1) >> 1] + t[t.length >> 1]) / 2 : null;
      return `<h1>Did the warnings help?</h1><p>Write down what you did for each warning, and how it ended. Over time this shows if the limits are right.</p>
        <div class="nums"><div><b>${L.filter(x => x.outcome === 'Still open').length}</b>still open</div><div><b>${act.length ? Math.round(fa / act.length * 100) + '%' : '–'}</b>false alarms, of ${act.length} closed (aim: under 20%)</div><div><b>${mid == null ? '–' : mid}</b>days to close, middle value</div></div>
        ${L.length ? `<table class="stack"><thead><tr><th>Date</th><th>Account</th><th>Action</th><th>Owner</th><th>Due</th><th>How it ended</th><th></th></tr></thead><tbody>${L.map(x => `<tr><td data-l="Date">${nice(x.date)}</td><td>${esc(x.account)}</td><td>${esc(x.action)}</td><td data-l="Owner">${esc(x.owner)}</td><td data-l="Due">${nice(x.due)}</td><td><select id="out-${esc(x.id)}" data-out="${esc(x.id)}" aria-label="How it ended">${['Still open', 'Fixed', 'False alarm', 'Went wrong anyway'].map(o => `<option${o === x.outcome ? ' selected' : ''}>${o}</option>`).join('')}</select></td><td><button class="plain" data-dellog="${esc(x.id)}">Remove</button></td></tr>`).join('')}</tbody></table>` : '<p>Nothing here yet. Open a project and choose "Add to the action log".</p>'}`;
    },
    about() {
      return `<h1>It doesn't replace Jira. It adds the signs from outside it.</h1><p>Jira is good for tasks, sprints and capacity. But many projects look green on the board for too long, because the early signs are in other places.</p>
        <div class="vs"><div><h3>On the board</h3>Tasks and progress<br>Sprints and capacity<br>Dates that have already moved</div><div><h3>Often outside it</h3>A customer who stopped replying<br>Hours going faster than the work<br>A support case getting old<br>Free extensions adding up<br>Worrying words in an email</div></div>
        <h2>How I would use it in the middle of a project</h2><ol class="steps"><li>Add the project with today's numbers. It doesn't need to be there from the start.</li><li>Once a week, load the latest reports. They overwrite the old ones.</li><li>Look at the red ones first. Check each sign is real.</li><li>Use the draft message, change it, and send it yourself.</li><li>Write down the result, and change the limits if there are too many false alarms.</li></ol>
        <h2>What it is today</h2><p>A working prototype with made-up data. I designed the signs, limits and rules as a spreadsheet first. Then I built this version with the help of Claude, an AI tool. It has not been used on live projects.</p><p>It doesn't connect to Jira, a CRM or email yet. You load files. It uses fixed rules, not AI, so you can always see why a project is red.</p>
        <h2>What I would do next</h2><ol class="steps"><li>Run it on finished projects. Would it have caught the ones that went wrong, and how many false alarms?</li><li>Start with three signs, next to the normal weekly review, for a month.</li><li>If it helps, connect one tool at a time, starting with read-only access.</li></ol>`;
    },
    p(id) {
      const p = state.projects.find(x => x.id === id); if (!p) return '<h1>This project is not here any more</h1><p><a href="#radar">Back to the radar</a></p>';
      const a = assess(p), on = p.status === 'Active', msg = R.draft(p, a.m, a.next), H = state.history.filter(h => h.pid === id).sort((x, y) => x.date.localeCompare(y.date)).slice(-12), ans = p.answers || {};
      return `<p><a href="#radar">Back to the radar</a></p><h1>${esc(p.account)}</h1><p>${esc(p.project)}${p.pm ? `, run by ${esc(p.pm)}` : ''}</p><div class="row">${badge(a.alert)}<span>Project board: <strong>${esc(p.board || 'no status')}</strong>${p.boardDone != null ? `, ${esc(p.boardDone)}% done` : ''}</span></div>
        ${on ? `<div class="two"><section><h2 style="margin-top:8px">The signs</h2><table><thead><tr><th>Sign</th><th>Now</th><th>Level</th></tr></thead><tbody>${R.SIGNS.map(s => `<tr><td>${esc(s.label)}<br><small>${esc(s.source)}</small></td><td>${esc(R.show(s.key, a.m))}</td><td><span class="badge ${{ red: 'red', amber: 'amber', ok: 'ok' }[a.levels[s.key]] || 'none'}">${WORD[a.levels[s.key]]}</span></td></tr>`).join('')}</tbody></table>${p.mail && p.mail.note ? `<p><small>Email note: ${esc(p.mail.note)}</small></p>` : ''}</section>
        <section class="zone"><h2 style="margin-top:0">Do this next</h2><p><strong>${esc(R.ACTIONS[a.next])}</strong></p>${msg ? `<label for="msg">Draft message. Fill in the [brackets] before you send it.<textarea id="msg" rows="11">${esc(msg)}</textarea></label><div class="row"><button class="main" id="copymsg">Copy message</button></div>` : ''}
          <div class="fields"><label for="owner">Owner<input id="owner" value="${esc(p.pm)}"></label><label for="due">Due<input type="date" id="due" value="${R.addDays(today(), 3)}"></label></div><div class="row"><button id="addlog">Add to the action log</button></div></section></div>
        <h2>The 10 questions</h2><p>Some risks are only in the project manager's head. Tick what is true today. Answers count for ${R.ANSWER_DAYS} days. The first two turn the project red.</p><div>${R.QUESTIONS.map(q => `<label class="check"><input type="checkbox" id="q-${q.id}" data-q="${q.id}" ${ans[q.id] && ans[q.id].yes ? 'checked' : ''}><span>${esc(q.text)}</span></label>`).join('')}</div><div class="row"><button id="saveq">Save answers</button></div>` : `<p>This project is ${esc(p.status.toLowerCase())}, so it is not scored.</p>`}
        ${H.length > 1 ? `<h2>Week by week</h2>${heat(H.map(h => Object.assign({ head: nice(h.date).replace(/ \d{4}$/, '') }, h)), H.length - 1)}` : '<p><small>To see changes over time, choose "Save this week" on the radar each week.</small></p>'}
        <div class="row"><a class="btn" href="#edit/${esc(id)}">Change the numbers</a><button id="del">Delete project</button></div>`;
    },
    edit(id) {
      const p = id ? state.projects.find(x => x.id === id) : R.blank(''); if (!p) return PAGES.p(id);
      const e = p.mail || {}, f = (n, label, v, type) => `<label for="${n}">${label}<input id="${n}" name="${n}" type="${type || 'text'}" ${type === 'number' ? 'min="0" step="any"' : ''} value="${esc(v)}"></label>`;
      const s = (n, label, v, list) => `<label for="${n}">${label}<select id="${n}" name="${n}">${list.map(([x, t]) => `<option value="${esc(x)}"${x === (v || '') ? ' selected' : ''}>${esc(t || x)}</option>`).join('')}</select></label>`;
      return `<h1>${id ? `Change ${esc(p.account)}` : 'Add a project'}</h1><p>Only the first two boxes are needed. Leave the rest empty if you don't know. Empty ones show as "No data", not as OK.</p><form id="form" novalidate>
        <fieldset><legend>Project</legend><div class="fields">${f('account', 'Customer', p.account)}${f('project', 'Project name', p.project)}${s('status', 'Status', p.status, [['Active'], ['On hold'], ['Closed']])}${f('pm', 'Project manager', p.pm)}${f('end', 'Contract end date', p.end, 'date')}${f('budget', 'Hours budget', p.budget, 'number')}${f('used', 'Hours used', p.used, 'number')}${s('board', 'Project board status', p.board, [['', 'Not known'], ['On track'], ['At risk'], ['Late']])}${f('boardDone', 'Board % done', p.boardDone, 'number')}${s('health', 'Customer success rating', p.health, [['', 'Not known'], ['Good'], ['Hot'], ['Very hot']])}</div></fieldset>
        <fieldset><legend>Email</legend><div class="fields">${f('lastIn', 'Last email from customer', e.lastIn, 'date')}${f('lastOut', 'Last email from us', e.lastOut, 'date')}${f('waiting', 'Their oldest question still waiting', e.waiting, 'date')}${f('chases', 'Times we chased, last 14 days', e.chases, 'number')}${s('words', 'Are they questioning the project?', e.words == null ? '' : e.words ? 'Y' : 'N', [['', 'Not known'], ['N', 'No'], ['Y', 'Yes']])}${f('note', 'Short note', e.note)}</div>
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
      on('#snap', () => change('Saved this week for every active project.', s => { const t = today(); s.history = s.history.filter(h => h.date !== t); s.projects.filter(p => p.status === 'Active').forEach(p => s.history.push({ pid: p.id, date: t, m: R.measure(p, t), board: p.board })); }));
      on('#summary', () => { const all = ranked().filter(x => ['Act now', 'Caution'].includes(x.a.alert)); clip(`Project warnings, ${nice(today())}\n\n` + (all.length ? all.map(({ p, a }) => `${a.alert}: ${p.account}, ${p.project}\nWhy: ${why(a).join(', ')}\nNext: ${R.ACTIONS[a.next]}${p.pm ? ` (${p.pm})` : ''}`).join('\n\n') : 'No project needs action this week.')); });
      on('#csv', () => save(`radar-${today()}.csv`, '﻿' + R.toCSV([['Account', 'Project', 'PM', 'Alert', 'Board status', ...R.SIGNS.map(s => s.label), 'Next action'], ...ranked().map(({ p, a }) => [p.account, p.project, p.pm, a.alert, p.board, ...R.SIGNS.map(s => R.show(s.key, a.m)), a.alert === 'Not active' ? '' : R.ACTIONS[a.next]])]), 'text/csv'));
    },
    example() { on('#wk', e => { week = +e.target.value; draw(true); $('#wk').focus(); }, 'oninput'); },
    data() {
      const info = () => { const f = R.FEEDS[$('#feed').value]; $('#feedinfo').innerHTML = `<strong>Comes from:</strong> ${esc(f.from)}.<br><strong>Columns:</strong> ${esc(f.cols.join(', '))}.${$('#feed').value === 'projects' ? ' Existing projects are updated, and new ones are added.' : ' This replaces the earlier data of this kind for all projects.'}`; }; info(); on('#feed', info, 'onchange');
      on('#tpl', () => { const k = $('#feed').value, f = R.FEEDS[k]; save(`template-${k}.csv`, '﻿' + R.toCSV([f.cols, f.eg]), 'text/csv'); });
      on('#file', async e => { const f = e.target.files[0]; if (f) $('#paste').value = await f.text(); }, 'onchange');
      on('#load', () => {
        const k = $('#feed').value, text = $('#paste').value, show = h => { $('#report').innerHTML = h; };
        if (!text.trim()) return show('<p class="err">Choose a file or paste something first.</p>');
        if (k !== 'projects' && state.sample) return show('<p class="err">Load your project list first. These are still the sample projects.</p>');
        const r = R.importFeed(state.sample ? [] : state.projects, k, text, uid), sk = r.skipped && r.skipped.length ? `<p>These rows were left out:</p><ul>${r.skipped.slice(0, 20).map(x => `<li>${esc(x)}</li>`).join('')}</ul>${r.skipped.length > 20 ? `<p>And ${r.skipped.length - 20} more.</p>` : ''}` : '';
        if (r.error) return show(`<p class="err">${esc(r.error)}</p>${sk}`);
        change(`${plural(r.used, 'row')} loaded.`, s => { if (s.sample) { s.sample = false; s.log = []; s.history = []; } s.projects = r.projects; });
        $('#feed').value = k; $('#feed').onchange(); $('#report').innerHTML = `<p><strong>${plural(r.used, 'row')} loaded.</strong> <a href="#radar">See the radar</a></p>${sk}`;
      });
      on('#backup', () => save(`radar-backup-${today()}.json`, JSON.stringify(state), 'application/json'));
      on('#restore', async e => { try { const s = JSON.parse(await e.target.files[0].text()); if (!valid(s)) throw 0; change('Backup restored.', () => { state = s; }); } catch (x) { toast('That file is not a backup from this tool.'); } }, 'onchange');
      on('#empty', () => change('All projects removed.', s => { s.sample = false; s.projects = []; s.log = []; s.history = []; }));
      on('#reset', () => change('The sample projects are back. Your own data was replaced.', () => { state = fresh(); }));
    },
    limits() {
      view.querySelectorAll('[data-on]').forEach(i => { i.onchange = () => change('Updated.', s => { s.off = s.off.filter(k => k !== i.dataset.on); if (!i.checked) s.off.push(i.dataset.on); }); });
      view.querySelectorAll('[data-lim]').forEach(i => { i.onchange = () => {
        const { lim, k } = i.dataset, v = parseFloat(i.value), l = Object.assign({}, state.limits[lim], { [k]: v }), low = lim === 'term';
        if (!(v >= 0)) { $('#limerr').textContent = 'Please type a number.'; i.value = state.limits[lim][k]; return; }
        if (l.red != null && (low ? l.red > l.amber : l.red < l.amber)) { $('#limerr').textContent = 'Amber should come before red. Nothing was changed.'; i.value = state.limits[lim][k]; return; }
        change('Limit updated.', s => { s.limits[lim][k] = v; }); }; });
      on('#three', () => change('Now using hours, support cases and chases only.', s => { s.off = R.SIGNS.map(x => x.key).filter(k => !R.FIRST_THREE.includes(k)); }));
      on('#allon', () => change('All signs are on.', s => { s.off = []; }));
      on('#deflt', () => change('Limits are back to the first ones.', s => { s.limits = copy(R.LIMITS); }));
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
      on('#addlog', () => change('Added to the action log.', s => s.log.push({ id: uid(), date: today(), account: p.account, alert: a.alert, action: R.ACTIONS[a.next], owner: $('#owner').value.trim(), due: $('#due').value, outcome: 'Still open', closed: '' })));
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
        if (cases.some(c => !c.opened)) return err('Each support case needs the date it was opened.');
        if (changes.some(c => !c.date)) return err('Each change order or free item needs a date.');
        const anyMail = ['lastIn', 'lastOut', 'waiting', 'chases', 'words', 'note'].some(v);
        const np = Object.assign({}, p, { account: v('account'), project: v('project'), status: v('status'), pm: v('pm'), end: v('end'), budget: num('budget'), used: num('used'), board: v('board'), boardDone: num('boardDone'), health: v('health'),
          mail: anyMail ? { lastIn: v('lastIn'), lastOut: v('lastOut'), waiting: v('waiting'), chases: num('chases'), words: v('words') ? v('words') === 'Y' : null, note: v('note') } : null,
          cases: cases.length || $('#nocases').checked ? cases : null, changes: changes.length || $('#nochanges').checked ? changes : null, handover: R.HANDOVER.map((_, i) => v('h' + i)) });
        history.replaceState(null, '', '#p/' + np.id);
        change('Saved.', s => { const i = s.projects.findIndex(x => x.id === np.id); i < 0 ? s.projects.push(np) : s.projects[i] = np; });
        scrollTo(0, 0);
      }, 'onsubmit');
    }
  };

  let lastPage = '';
  function draw(keep) {
    let [page, id] = location.hash.slice(1).split('/'); if (!Object.hasOwn(PAGES, page)) page = 'radar';
    const bar = view.querySelector('.scroll'), x = keep && bar ? bar.scrollLeft : 0;
    view.innerHTML = PAGES[page](id); WIRE[page](id);
    if (x) view.querySelector('.scroll').scrollLeft = x;
    document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === '#' + page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    $('#notice').textContent = state.sample ? 'This is a demo. Every customer, person and number here is made up.' : 'Your data stays in this browser. Nothing is sent anywhere.';
    const now = location.hash; if (now !== lastPage && lastPage !== '') { scrollTo(0, 0); view.focus({ preventScroll: true }); } lastPage = now || '#radar';
  }
  addEventListener('hashchange', () => draw()); draw();
})();
