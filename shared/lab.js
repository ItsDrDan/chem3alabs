/* FCC CHEM 3A Virtual Lab Hub: shared lab toolkit.
   A lab page includes lab.css + lab.js, then calls Lab.start({...}). Lab builds the page chrome (top bar, header,
   station tabs, main card, side panels, dialog, toast, print area) and gives every lab the same tools:
   numbers and sig figs, the answer checker (Show Answer only after 3 typed tries), the ×10ⁿ / ± helper,
   discussion questions (samples locked until the student writes their own, paste blocked, copy flag),
   an analytical / top-loading balance, a scale reader with parallax, a volumetric-neck meniscus view,
   and the report station (2 PDFs + optional "send to my instructor" link set by the instructor with ?to=).
   Written for Fresno City College CHEM 3A by Dr. Dan Kwasniewski. */
'use strict';
const Lab = (() => {
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pick = a => a[Math.floor(Math.random() * a.length)];
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const SHOW_AFTER = 3, SAMPLE_WORDS = 25, HUB = '../../';
const qs = new URLSearchParams(location.search);
let CFG = null, S = null, OBS = {msg: '', cls: ''};

/* ---------------- numbers ---------------- */
function readNum(raw){
  let s = String(raw ?? '').trim(); if (!s) return {v: NaN, msg: 'Type a number first.'};
  if (/^-?\d+,\d{1,2}$/.test(s)) return {v: NaN, msg: 'Use a period for decimals (2.5, not 2,5).'};
  s = s.replace(/,(?=\d{3}(\D|$))/g, '').replace(/\s+/g, '').replace(/[−–]/g, '-');
  const sci = /[eE][+-]?\d|(×|x|X|\*)10/.test(s);
  s = s.replace(/(?:×|x|X|\*)10\^?\(?([-+]?\d+)\)?/, 'e$1');
  s = s.replace(/(g\/cm3|g\/cm\^3|g\/mL|g\/mol|mol\/kg|mol\/L|cm3|cm\^3|mol|mL|cm|mm|kg|L|M|m|g|%)$/i, '');
  const v = Number(s); return isFinite(v) && s !== '' ? {v, sci, mant: s.split(/e/i)[0]} : {v: NaN, msg: 'I could not read that number.'};
}
function sigFigs(r){ if (!r || isNaN(r.v)) return 0; let m = r.mant.replace(/^[-+]/, ''); const dot = m.includes('.'); m = m.replace('.', '').replace(/^0+/, ''); if (!dot) m = m.replace(/0+$/, ''); return m.length; }
const decs = r => { const m = (r.mant || '').split('.'); return m.length > 1 ? m[1].length : 0; };
const close = (a, b, tol) => Math.abs(a - b) <= Math.abs(b) * tol;
const sfmt = (v, n) => { if (!isFinite(v)) return '—'; let s = Number(v).toPrecision(n); if (/e/.test(s)) s = Number(s).toString(); return s; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const stdev = a => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
const halfUnit = (w, n) => 0.5 * Math.pow(10, Math.floor(Math.log10(Math.abs(w) || 1)) - n + 1);

/* ---------------- scientific-notation helper ---------------- */
const sciParts = raw => { const s = String(raw ?? '').trim().replace(/[−–]/g, '-').replace(/\s+/g, ''); const m = s.match(/^([-+]?\d*\.?\d*)(?:[eE]|(?:×|x|X|\*)10\^?)\(?([-+]?\d*)\)?$/); return m && m[1] !== '' ? {m: m[1], e: m[2]} : null; };
const supE = e => String(e).replace(/^\+/, '').replace('-', '−');
function sciPreview(raw){ const p = sciParts(raw); if (!p) return ''; return `${esc(p.m)} × 10<sup>${esc(supE(p.e)) || '□'}</sup><small>${p.e && p.e !== '-' ? '= ' + esc(String(+(p.m + 'e' + p.e.replace(/^\+/, '')))) : 'Now type the exponent.'}</small>`; }
function sciTools(id){ return `<div class="sci"><button type="button" class="scib" data-sx="${id}" aria-label="Times ten to the power (scientific notation)">×10ⁿ</button><button type="button" class="scib" data-sn="${id}" aria-label="Change the sign">±</button><span class="sciprev" id="sp_${id}" aria-live="polite">${sciPreview(($(id) || {}).value)}</span></div>`; }
function wireSci(root){
  root.querySelectorAll('[data-sx],[data-sn]').forEach(b => { b.addEventListener('pointerdown', e => e.preventDefault()); b.addEventListener('mousedown', e => e.preventDefault());
    b.onclick = () => { const id = b.dataset.sx || b.dataset.sn, el = $(id); if (!el || el.readOnly || el.disabled) return; let v = el.value.trim().replace(/[−–]/g, '-'); const p = sciParts(v);
      if (b.dataset.sx) { if (!p) v = v + '×10^'; }
      else if (p) { const tail = v.length - p.e.length; v = v.slice(0, tail) + (p.e.startsWith('-') ? p.e.slice(1) : '-' + p.e.replace(/^\+/, '')); }
      else v = v.startsWith('-') ? v.slice(1) : '-' + v;
      el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})); el.focus(); try { el.setSelectionRange(v.length, v.length); } catch (_) {} }; });
  root.querySelectorAll('input[data-sci]').forEach(el => el.addEventListener('input', () => { const sp = $('sp_' + el.id); if (sp) sp.innerHTML = sciPreview(el.value); }));
}
const prettyNum = raw => { const p = sciParts(raw); return p && p.e ? `${esc(p.m)} × 10<sup>${esc(supE(p.e))}</sup>` : esc(raw || ''); };

/* ---------------- state ---------------- */
const base = () => ({v: 1, station: null, name: '', email: '', started: new Date().toISOString(), calc: {v: {}, ok: {}, as: {}, tried: {}, fb: {}, h: {}, tries: {}}, ans: [], ansAssist: [], sent: null, notes: []});
const save = () => { try { localStorage.setItem(CFG.key, JSON.stringify(S)); } catch (e) {} };
function load(){ let st = null; try { st = JSON.parse(localStorage.getItem(CFG.key) || 'null'); } catch (e) {}
  S = Object.assign(base(), CFG.fresh(), st || {}); if (qs.has('reset')) S = Object.assign(base(), CFG.fresh());
  if (!S.station) S.station = CFG.stations[0].id; }
const fresh = () => { localStorage.removeItem(CFG.key); S = Object.assign(base(), CFG.fresh()); S.station = CFG.stations[0].id; OBS = {msg: '', cls: ''}; save(); render(); };
/* instructor collection link: ?to=<url> (Apps Script /exec). Remembered on this device; ?to=off clears it. */
const TO_KEY = 'chem3a.to';
(function(){ const t = qs.get('to'); if (t === 'off') localStorage.removeItem(TO_KEY); else if (t && /^https:\/\/script\.google(usercontent)?\.com\//.test(t)) localStorage.setItem(TO_KEY, t); })();
const reportTo = () => localStorage.getItem(TO_KEY) || '';

/* ---------------- chrome ---------------- */
function toast(t){ const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2800); }
const fb = (html, kind = 'info') => `<div class="fb ${kind}">${html}</div>`;
function say(msg, cls){ OBS = {msg, cls: cls || ''}; const o = $('obs'); if (o){ o.className = 'obs' + (cls ? ' ' + cls : ''); o.innerHTML = msg; } }
const obsHTML = def => `<div class="obs ${OBS.cls}" id="obs" role="status" aria-live="polite">${OBS.msg || def || ''}</div>`;
function openDlg(html){ $('dlgBody').innerHTML = html; const d = $('dlg'); if (!d.open) d.showModal(); const x = $('dlgX'); if (x) x.onclick = closeDlg; }
function closeDlg(){ const d = $('dlg'); if (d.open) d.close(); }
function chrome(){
  document.title = `${CFG.code} ${CFG.title} · CHEM 3A Virtual Lab Hub`;
  document.body.innerHTML = `<a class="sr" href="#station">Skip to the lab</a>
  <header class="topbar"><div class="in"><a class="brand" href="${HUB}"><span class="mk" aria-hidden="true">${LOGO}</span><span>CHEM 3A Virtual Lab Hub<small>Fresno City College · Chemistry</small></span></a>
   <nav aria-label="Hub"><a href="${HUB}#labs">All labs</a><a href="${HUB}#skills">Lab skills</a><a href="${HUB}faculty.html">For instructors</a></nav></div></header>
  <main class="wrap">
   <div class="labhead"><div><div class="kicker">${esc(CFG.code)} · ${esc(CFG.source || 'CHEM 3A Lab Manual')}</div><h1>${esc(CFG.title)}</h1><p>${CFG.blurb || ''}</p></div>
    <details class="panel" style="max-width:420px;margin:0"><summary><b>How this ${CFG.howto ? 'page' : 'virtual lab'} works</b></summary><ul class="tip" style="padding-left:18px;margin:6px 0">${CFG.howto || `
     <li>Work through the stations in order. Each one unlocks the next.</li><li>You read every instrument yourself, so your numbers are your own data. Your calculations use them.</li>
     <li>💡 gives hints. 👀 Show Answer opens only after 3 tries, and your report shows when you used it.</li><li>Your work saves on this device. The last station makes your PDFs.</li>`}</ul></details></div>
   <div class="progress" id="prog" role="progressbar" aria-label="Lab progress" aria-valuemin="0" aria-valuemax="${CFG.stations.length - 1}" aria-valuenow="0"><div id="progBar" style="width:0"></div></div>
   <nav class="stations" id="stations" aria-label="Lab stations"></nav>
   <div class="main"><section class="card" id="station" tabindex="-1" aria-live="polite"></section>
    <aside class="side">${CFG.refs ? `<details open><summary>📋 References</summary><div class="body">${CFG.refs}</div></details>` : ''}
     ${CFG.videos && CFG.videos.length ? `<details><summary>🎬 Video help</summary><div class="body" id="vids"></div></details>` : ''}
     <details><summary>📚 About this simulation</summary><div class="body">${CFG.sources || ''}<p class="tip">Part of the <a href="${HUB}">FCC CHEM 3A Virtual Lab Hub</a>. Created by Dr. Dan Kwasniewski, Fresno City College.</p></div></details></aside></div>
   <div id="report"></div></main>
  <footer class="site">FCC CHEM 3A Virtual Lab Hub · Created by Dr. Dan Kwasniewski, Fresno City College · Free for instructors and students to use.</footer>
  <dialog id="dlg" aria-label="Dialog"><div id="dlgBody"></div></dialog><div class="toast" id="toast" role="status"></div>`;
  if (CFG.videos && CFG.videos.length) $('vids').innerHTML = CFG.videos.map(v => `<p style="margin:0 0 8px"><a href="https://www.youtube.com/watch?v=${v.id}${v.t ? '&t=' + v.t + 's' : ''}" target="_blank" rel="noopener">▶ ${esc(v.title)}</a></p>`).join('');
  window.addEventListener('beforeprint', () => { if (!$('report').innerHTML) $('report').innerHTML = '<p>Use the last station to print your report.</p>'; });
  window.addEventListener('afterprint', () => { $('report').innerHTML = ''; });
}
const LOGO = `<svg viewBox="0 0 32 32" width="24" height="24"><path d="M12 4h8M13 4v8L6 25c-1 2 0 3 2 3h16c2 0 3-1 2-3l-7-13V4" fill="none" stroke="#12324a" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 21h14l2.6 4.4c.5 1-.1 1.6-1 1.6H7.4c-.9 0-1.5-.6-1-1.6z" fill="#b3261e"/></svg>`;
function stationsNav(){
  const list = CFG.stations; const nav = $('stations');
  nav.innerHTML = list.map((m, i) => { const open = m.open(), done = m.done();
    return `<button type="button" class="st ${done ? 'done' : ''}" aria-current="${m.id === S.station}" ${open ? '' : 'disabled'} data-st="${m.id}"><span class="n">${done ? '✓' : open ? i + 1 : '🔒'}</span><b>${esc(m.title)}</b><small>${esc(m.short || '')}</small></button>`; }).join('');
  nav.querySelectorAll('[data-st]').forEach(b => b.onclick = () => go(b.dataset.st));
  const n = list.slice(0, -1).filter(m => m.done()).length; $('progBar').style.width = (n / (list.length - 1) * 100) + '%'; $('prog').setAttribute('aria-valuenow', n);
}
function go(id){ S.station = id; save(); render(); const el = $('station'); const top = el.getBoundingClientRect().top; if (top < 0) window.scrollBy(0, top - 10); }
function render(){ stationsNav(); const m = CFG.stations.find(x => x.id === S.station) || CFG.stations[0]; const el = $('station'); m.render(el); wireGo(el); }
function nextBtn(id, label){ const m = CFG.stations.find(x => x.id === id); return m && m.open() ? `<div class="btnrow"><button class="btn primary" data-go="${id}">${label} →</button></div>` : ''; }
function wireGo(root){ root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go)); }

/* ---------------- calculations ---------------- */
let CALC = {};
const cdone = k => !!S.calc.ok[k];
const typedV = k => { const r = readNum(S.calc.v[k]); return isNaN(r.v) ? null : r.v; };
/* use the student's typed value once it is marked correct (so later steps build on their own numbers) */
const use = (k, computed) => cdone(k) && typedV(k) != null ? typedV(k) : computed;
const sfOf = def => typeof def.sf === 'function' ? def.sf() : def.sf;
function tryNote(k, typed){ const c = S.calc; if (typed) c.tries[k] = (c.tries[k] || 0) + 1; return c.tries[k] >= SHOW_AFTER ? '<br><small>Still stuck? 👀 Show Answer is open now (your report will note it).</small>' : ''; }
function checkKey(k){ const c = S.calc, def = CALC[k]; const el = $('c_' + k); if (el) c.v[k] = el.value; c.tried[k] = true;
  if (def.choice){ const want = def.want(); c.ok[k] = c.v[k] === want; c.fb[k] = c.ok[k] ? fb('✅ ' + esc(c.v[k]) + '.', 'good') : fb((def.choiceHint || 'Not quite. Tap 💡 for a hint.') + tryNote(k, !!c.v[k]), 'bad'); return; }
  const sp = sciParts(c.v[k]); if (sp && (!sp.e || sp.e === '-')){ c.fb[k] = fb('Type the exponent after ×10^ (tap ± for a negative exponent).', 'bad'); return; }
  const r = readNum(c.v[k]); if (isNaN(r.v)){ c.fb[k] = fb(r.msg, 'bad'); return; }
  const w = def.want(); let ok = false, msg = '';
  if (def.sf1){ ok = +sfmt(r.v, 1) === +sfmt(w, 1) && sigFigs(r) === 1; if (!ok && +sfmt(r.v, 1) === +sfmt(w, 1)) msg = 'Right value: round it to <b>1 significant figure</b>.'; }
  else if (def.dec != null){ const tol = def.tolAbs != null ? def.tolAbs : 0.5 * 10 ** -def.dec; ok = Math.abs(r.v - w) <= tol + 1e-12;
    if ((ok || Math.abs(r.v - w) <= 0.5 * 10 ** -decs(r) + 1e-12) && decs(r) !== def.dec){ ok = false; msg = `Right value: report it to <b>${def.dec} decimal place${def.dec === 1 ? '' : 's'}</b>.`; } }
  else if (def.tolAbs != null) ok = Math.abs(r.v - w) <= def.tolAbs;
  else { const want = [].concat(sfOf(def) || []); const n = sigFigs(r); const valOK = Math.abs(r.v - w) <= Math.max((def.tol || 0.002) * Math.abs(w), want.length ? halfUnit(w, Math.max(n, want[0])) * 1.0001 : 0);
    ok = valOK && (!want.length || want.includes(n)); if (valOK && !ok) msg = `Right value: give it <b>${want.join(' or ')} significant figures</b> (yours has ${n}).`;
    else if (!valOK && want.length && n && n < Math.min(...want) && Math.abs(r.v - +sfmt(w, n)) <= Math.abs(w) * 1e-9 + 1e-15) msg = `Right value, but give it <b>${want.join(' or ')} significant figures</b> (yours has ${n}).`; }
  if (!ok && !msg) msg = (def.wrong && def.wrong(r.v)) || 'Not quite. Tap 💡 for the next step.';
  c.ok[k] = ok; c.fb[k] = ok ? fb('✅ Correct.', 'good') : fb(msg + tryNote(k, true), 'bad'); }
function answerFor(k){ const def = CALC[k]; if (def.choice) return def.want(); const w = def.want();
  if (def.sf1) return sfmt(w, 1); if (def.dec != null) return w.toFixed(def.dec); const want = [].concat(sfOf(def) || []); return want.length ? sfmt(w, want[want.length - 1]) : String(+w.toPrecision(6)); }
function cInput(k, short){ const c = S.calc, def = CALC[k]; const ok = c.ok[k];
  const field = def.choice ? `<select class="num ${ok ? 'ok' : ''}" id="c_${k}" ${ok ? 'disabled' : ''}><option value="">choose…</option>${def.choice.map(o => `<option ${c.v[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
    : `<input class="num ${ok ? 'ok' : c.tried[k] ? 'no' : ''}" id="c_${k}" ${def.sci === false ? '' : 'data-sci="1"'} inputmode="decimal" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(c.v[k] || '')}" ${ok ? 'readonly' : ''}>`;
  return `<div class="crow"><div><label for="c_${k}">${short || def.lab}${c.as[k] ? ' <i>(SA)</i>' : ''}</label>${!ok && !def.choice && def.sci !== false ? sciTools('c_' + k) : ''}${field}</div>
  ${ok ? '<span class="ok-dot" aria-label="correct">✓</span>' : `<button class="btn primary" data-ck="${k}" aria-label="Check ${esc(def.lab)}">✓</button><button class="btn hint" data-ch="${k}" aria-label="Hint for ${esc(def.lab)}">💡</button>`}
  <div class="cfb" id="f_${k}" aria-live="polite">${c.fb[k] || ''}${!ok && (c.tries[k] || 0) >= SHOW_AFTER ? `<button class="btn show" data-cs="${k}" style="margin-top:6px">👀 Show answer</button>` : ''}</div></div>`; }
function wireCalc(root){ wireSci(root);
  root.querySelectorAll('[data-ck]').forEach(b => b.onclick = () => calcAct(b.dataset.ck, 'check'));
  root.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => calcAct(b.dataset.ch, 'hint'));
  root.querySelectorAll('[data-cs]').forEach(b => b.onclick = () => calcAct(b.dataset.cs, 'show'));
  root.querySelectorAll('.crow input.num,.crow select.num').forEach(el => { el.oninput = el.onchange = () => { S.calc.v[el.id.slice(2)] = el.value; save(); };
    if (el.tagName === 'INPUT') el.onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); calcAct(el.id.slice(2), 'check', true); } }; }); }
function calcAct(k, what, fromKey){ const c = S.calc; const el = $('c_' + k); if (el) c.v[k] = el.value; const was = !!c.ok[k];
  if (what === 'check') checkKey(k);
  else if (what === 'hint'){ c.h[k] = (c.h[k] || 0) + 1; const H = CALC[k].hints ? CALC[k].hints() : ['Re-read the procedure and the References panel.']; c.fb[k] = `<div class="hintbox">${H.slice(0, c.h[k]).join('<br>')}${c.h[k] < H.length ? '<br><small>Tap 💡 again for the next step.</small>' : ''}</div>`; }
  else { c.v[k] = answerFor(k); c.ok[k] = true; c.as[k] = true; c.fb[k] = fb(`👀 ${esc(c.v[k])} (marked as Show Answer in your report).`, 'info'); }
  save();
  if (!!c.ok[k] !== was){ const y = scrollY; render(); scrollTo(0, y); const nx = fromKey && document.querySelector('#station .crow input.num:not([readonly])'); if (nx) nx.focus({preventScroll: true}); return; }
  const row = $('c_' + k).closest('.crow'); const tmp = document.createElement('div'); tmp.innerHTML = cInput(k); const nr = tmp.firstElementChild; row.replaceWith(nr); wireCalc(nr); if (fromKey){ const me = $('c_' + k); if (me) me.focus(); } }

/* ---------------- discussion questions ---------------- */
const wordCount = t => (String(t || '').trim().match(/\S+/g) || []).length;
const discDone = (Q, min = 15) => Q.every((_, i) => (S.ans[i] || '').trim().length >= min);
function nearSample(i, Q){ const w = t => String(t || '').toLowerCase().replace(/<[^>]+>/g, ' ').replace(/[^a-z0-9.]+/g, ' ').trim().split(' ').filter(Boolean);
  const tri = a => { const o = new Set(); for (let k = 0; k + 2 < a.length; k++) o.add(a[k] + ' ' + a[k + 1] + ' ' + a[k + 2]); return o; };
  const A = tri(w(S.ans[i])), B = tri(w(Q[i].sample)); if (A.size < 5) return false; let n = 0; A.forEach(x => { if (B.has(x)) n++; }); return n / A.size >= 0.5; }
function discHTML(Q){ return Q.map((q, i) => { const a = S.ans[i] || ''; const hits = q.ideas.map(([l, re]) => [l, re.test(a)]);
  return `<div class="qbox"><label for="ans${i}"><b>${q.t ? esc(q.t) + '. ' : ''}</b>${q.q}</label><textarea id="ans${i}">${esc(a)}</textarea>
  <ul class="ideas" id="ideas${i}">${ideasHTML(q, a)}</ul>
  <div class="btnrow"><button class="btn hint" data-qh="${i}">💡 Hint</button><span id="qs${i}" style="display:contents">${sampleBtn(i, q, hits)}</span></div><p class="tip" id="qsn${i}">${sampleNote(i, q, hits)}</p><div id="qfb${i}"></div></div>`; }).join(''); }
const ideasHTML = (q, a) => q.ideas.map(([l, re]) => `<li>${re.test(a) ? '✅' : '⬜'} ${l}</li>`).join('') + (/human error/i.test(a) ? '<li>⚠️ Name what actually happened instead of “human error”.</li>' : '');
const sampleOpen = (i, q, hits) => !!(S.ansAssist[i] || wordCount(S.ans[i]) >= SAMPLE_WORDS || hits.every(h => h[1]));
const sampleBtn = (i, q, hits) => sampleOpen(i, q, hits) ? `<button class="btn show" data-qs="${i}">👀 Sample answer</button>` : '';
const sampleNote = (i, q, hits) => sampleOpen(i, q, hits) ? '' : `👀 A sample answer opens after you write your own (${SAMPLE_WORDS}+ words).`;
function wireDisc(root, Q, onChange){
  Q.forEach((q, i) => { const ta = $('ans' + i); if (!ta) return;
    ta.onpaste = e => { e.preventDefault(); toast('Pasting is off here. Type your answer in your own words.'); }; ta.ondrop = e => e.preventDefault();
    ta.oninput = () => { S.ans[i] = ta.value; save(); const a = S.ans[i]; const hits = q.ideas.map(([l, re]) => [l, re.test(a)]);
      $('ideas' + i).innerHTML = ideasHTML(q, a); $('qs' + i).innerHTML = sampleBtn(i, q, hits); $('qsn' + i).innerHTML = sampleNote(i, q, hits); wireSample(); if (onChange) onChange(); stationsNav(); }; });
  root.querySelectorAll('[data-qh]').forEach(b => b.onclick = () => { $('qfb' + b.dataset.qh).innerHTML = `<div class="hintbox">${Q[b.dataset.qh].hint}</div>`; });
  function wireSample(){ root.querySelectorAll('[data-qs]').forEach(b => b.onclick = () => { const i = +b.dataset.qs; S.ansAssist[i] = 1; save();
    $('qfb' + i).innerHTML = '<div class="nocopy" oncopy="return false" oncontextmenu="return false">' + fb('<b>Sample answer</b> (read it, then write your own version; your report notes that you viewed it and flags answers that match it):<br>' + esc(Q[i].sample), 'info') + '</div>'; }); }
  wireSample(); }

/* ---------------- balance ---------------- */
/* Lab.balanceHTML(b) / Lab.wireBalance(b): b = {id, type:'ana'|'top', label, item:()=>grams on the pan, extra:()=>offset (e.g. a warm object reads light),
   onPan:bool (kept in b), onRecord:(raw,value)=>void}. The display jitters (more with the doors open); the typed value must match the display. */
const BAL = {};
function balState(b){ return BAL[b.id] = BAL[b.id] || {on: false, tare: 0, doors: b.type === 'ana' ? 'open' : 'none', recent: []}; }
function balValue(b){ const B = balState(b); let v = (B.on ? b.item() : 0) - B.tare + (b.extra ? b.extra() : 0);
  if (b.type === 'ana') v += (B.doors === 'open' ? 0.0005 : 0.00004) * (Math.random() * 2 - 1); return v; }
function balText(b){ let v = balValue(b); if (Math.abs(v) < (b.type === 'ana' ? 0.00005 : 0.005)) v = 0; const cap = b.type === 'ana' ? 210 : 1500; if (v > cap) return 'OL'; return b.type === 'ana' ? v.toFixed(4) : v.toFixed(2); }
function balanceHTML(b){ const B = balState(b), ana = b.type === 'ana';
  return `<div class="panel" id="bal_${b.id}"><h3>${ana ? '⚖️ Analytical balance (0.0001 g)' : '⚖️ Top-loading balance (0.01 g)'}</h3>
  <div class="readout" id="br_${b.id}" aria-live="off">${balText(b)} g</div>
  <div class="status">${ana ? `<span class="pill ${B.doors === 'closed' ? 'ok' : 'warn'}">${B.doors === 'closed' ? 'Doors closed' : 'Doors open'}</span>` : ''}<span class="pill">${B.on ? esc(b.onLabel || 'Item on the pan') : 'Pan empty'}</span></div>
  <div class="btnrow"><button class="btn" data-bz="${b.id}">0 Tare</button>${ana ? `<button class="btn" data-bd="${b.id}">${B.doors === 'closed' ? 'Open doors' : 'Close doors'}</button>` : ''}<button class="btn ${B.on ? '' : 'go'}" data-bp="${b.id}">${B.on ? 'Take it off' : esc(b.putLabel || 'Put it on the pan')}</button></div>
  <div class="inline" style="margin-top:8px"><div><label class="f" for="bi_${b.id}">📝 ${esc(b.label)} (g)</label><input class="num" id="bi_${b.id}" inputmode="decimal" autocomplete="off" placeholder="${ana ? 'all 4 decimals' : '2 decimals'}"></div><button class="btn primary" data-br="${b.id}">Record</button></div>
  <div id="bf_${b.id}" aria-live="polite"></div></div>`; }
const BALS = [];
function wireBalance(b, rerender){ const B = balState(b); BALS.splice(0, BALS.length, ...BALS.filter(x => x.id !== b.id)); BALS.push(b);
  const msg = (h, k) => { const el = $('bf_' + b.id); if (el) el.innerHTML = fb(h, k); };
  const zb = document.querySelector(`[data-bz="${b.id}"]`); if (zb) zb.onclick = () => { B.tare = (B.on ? b.item() : 0) + (b.extra ? b.extra() : 0); B.recent = []; if (B.on && b.tareWarn !== false) { rerender(); msg('Tared <b>with the item on the pan</b>: the balance now reads 0 for it. To weigh it, tare with the pan empty, then put it on.', 'warn'); } else rerender(); };
  const db = document.querySelector(`[data-bd="${b.id}"]`); if (db) db.onclick = () => { B.doors = B.doors === 'closed' ? 'open' : 'closed'; B.recent = []; rerender(); };
  const pb = document.querySelector(`[data-bp="${b.id}"]`); if (pb) pb.onclick = () => { B.on = !B.on; B.recent = []; rerender(); if (B.on && b.type === 'ana' && B.doors === 'open') msg('The last digit keeps jumping: air currents. Close the doors for a steady reading.', 'info'); };
  const rb = document.querySelector(`[data-br="${b.id}"]`); if (rb) rb.onclick = () => { const raw = $('bi_' + b.id).value.trim(), r = readNum(raw);
    if (!B.on && !b.allowEmpty) return msg('Put it on the pan first.', 'bad');
    if (balText(b) === 'OL') return msg('<b>OL</b> means overload: too heavy for this balance.', 'bad');
    if (isNaN(r.v)) return msg(r.msg, 'bad');
    const need = b.type === 'ana' ? 4 : 2; if (decs(r) !== need) return msg(`Write down every digit the balance shows: <b>${need} decimal places</b>.`, 'bad');
    const lo = Math.min(...B.recent) - 0.00015, hi = Math.max(...B.recent) + 0.00015;
    if (!B.recent.length || r.v < lo || r.v > hi) return msg('That is not what the balance shows. Copy the display exactly.', 'bad');
    b.onRecord(raw, r.v, {doors: B.doors, tared: Math.abs(B.tare) < 1e-9 || B.tare !== 0}); };
  const inp = $('bi_' + b.id); if (inp) inp.onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); rb.click(); } }; }
setInterval(() => { BALS.forEach(b => { const el = $('br_' + b.id); if (!el) return; const t = balText(b); el.textContent = t + (t === 'OL' ? '' : ' g'); const B = balState(b); if (t !== 'OL'){ B.recent.push(+t); if (B.recent.length > 12) B.recent.shift(); } }); }, 600);
const balanceState = id => BAL[id];

/* ---------------- scale reader (graduated cylinder, buret, thermometer) ---------------- */
/* Lab.readScale({title, value, unit, minor (value of the smallest line), every (label every N units), dec (decimals to record),
   down:true for burets (numbers increase downward), tint:'#hex' liquid color, convex:false, tol}, (raw, v, info)=>{}) */
let eye = 0;
const EYE = {'-2': 'well above the liquid', '-1': 'a little above the liquid', '0': 'level with the liquid', '1': 'a little below the liquid', '2': 'well below the liquid'};
function scaleSVG(o){ const span = o.minor * 12, lo = Math.floor((o.value - span / 2) / o.minor) * o.minor, hi = lo + span, px = 30, top = 18, H = top * 2 + (hi - lo) / o.minor * px;
  const down = !!o.down; const y = v => down ? top + (v - lo) / o.minor * px : top + (hi - v) / o.minor * px;
  const ry = Math.abs(eye) * 5, off = eye * o.minor * 0.35 * (down ? 1 : -1); const yl = y(o.value + off);
  const ring = (yy, front) => { if (!ry) return front ? `M90 ${yy} H190` : ''; const sweep = (eye < 0) === front ? 0 : 1; return `M90 ${yy} A50 ${ry} 0 0 ${sweep} 190 ${yy}`; };
  const A = Art.kit(); let b = `<rect x="90" y="0" width="100" height="${H}" fill="${o.flat ? '#fbfaf7' : '#f6fafd'}"/>`;
  if (o.flat){ const t = o.tint || '#dc2626'; b += `<rect x="124" y="0" width="32" height="${H}" fill="#fff" opacity=".9"/><rect x="128" y="${yl}" width="24" height="${H - yl}" fill="${A.liq(t)}"/><line x1="128" x2="152" y1="${yl}" y2="${yl}" stroke="${Art.dark(t, .45)}" stroke-width="2"/>`; }
  else { const lt = o.tint || '#cfe8ff', pale = /^#[c-f][0-9a-f][c-f][0-9a-f][c-f][0-9a-f]$/i.test(lt); /* very pale water: deepen it a little so liquid and air read apart */
   b += A.liquid({xL: 90, xR: 190, y: yl, yb: H + 1, c: pale ? Art.mix(lt, '#60a5fa', .35) : lt, d: 9, op: .8, stroke: '#1e293b', sw: 2.4});
   if (o.blackBar) b += `<rect x="90" y="${yl + 6}" width="100" height="16" fill="#111" opacity=".85"/>`; }
  b += `<rect x="90" y="-1" width="100" height="${H + 2}" fill="${A.glassFill()}" stroke="#7c93a6" stroke-width="1.2"/>` + A.hl(95, 2, H - 2, 5, .75) + A.hl(181, 6, H - 6, 2, .5);
  if (!o.flat) b += `<path d="M90 ${yl - 9} Q140 ${yl + 9} 190 ${yl - 9}" stroke="#1e293b" stroke-width="2.4" fill="none"/>`;
  let s = `<svg class="zoom" viewBox="0 0 260 ${H}" role="img" aria-label="Close-up of the scale. Your eye is ${EYE[eye]}.">${b}`;
  const n0 = Math.round(lo / o.minor), n1 = Math.round(hi / o.minor);
  for (let k = n0; k <= n1; k++){ const v = +(k * o.minor).toFixed(6), yy = y(v), major = Math.abs(v / o.every - Math.round(v / o.every)) < 1e-6, mid = !major && o.mid && Math.abs(v / o.mid - Math.round(v / o.mid)) < 1e-6;
    if (major) s += `<path d="${ring(yy, true)}" stroke="#111" stroke-width="2.2" fill="none"/>`;
    else s += `<line x1="90" x2="${mid ? 140 : 118}" y1="${yy}" y2="${yy}" stroke="#111" stroke-width="1.3"/>`;
    if (major && v >= (o.min ?? -1e9)) s += `<text x="80" y="${yy + 6}" text-anchor="end" font-size="18" font-weight="700" fill="#111">${+v.toFixed(4)}</text>`; }
  return s + `<text x="198" y="16" font-size="13" font-weight="600" fill="#475569">${esc(o.unit || '')}</text>${A.defs()}</svg>`; }
function readScale(o, done){ eye = o.eye != null ? o.eye : pick([-2, -1, -1, 1, 0]);
  const row = () => `<button class="btn" id="eyeUp">▲ Raise eye</button><button class="btn" id="eyeDn">▼ Lower eye</button>${o.barOption ? `<button class="btn" id="bbar" aria-pressed="${!!o.blackBar}">${o.blackBar ? 'Remove' : 'Hold'} black card</button>` : ''}<span role="status">Your eye is <b>${EYE[eye]}</b>.</span>`;
  openDlg(`<h3 style="margin-top:0">🔍 ${esc(o.title || 'Read the scale')}</h3><p class="tip">${o.flat ? 'Get your eye <b>level with the top of the liquid column</b>. Read where the column ends.' : 'Get your eye <b>level with the liquid</b> (the ring lines look flat). Read the <b>bottom of the curved surface</b>.'} Estimate one digit past the smallest line: record <b>${o.dec} decimal place${o.dec === 1 ? '' : 's'}</b>.</p>
   <div class="eye" id="eyeRow">${row()}</div>
   <div class="inline"><div><label class="f" for="rdIn">📝 Reading (${esc(o.unit)})</label><input id="rdIn" class="num" inputmode="decimal" enterkeyhint="done" autocomplete="off"></div><button class="btn primary" id="rdRec">Record</button></div><div id="rdMsg" aria-live="polite"></div>
   <div id="rdSvg">${scaleSVG(o)}</div><div class="btnrow"><button class="btn" id="dlgX">Close</button></div>`);
  const wire = () => { $('eyeUp').onclick = () => { eye = Math.max(-2, eye - 1); redraw(); }; $('eyeDn').onclick = () => { eye = Math.min(2, eye + 1); redraw(); }; const bb = $('bbar'); if (bb) bb.onclick = () => { o.blackBar = !o.blackBar; redraw(); }; };
  const redraw = () => { $('rdSvg').innerHTML = scaleSVG(o); $('eyeRow').innerHTML = row(); wire(); }; wire();
  $('rdIn').onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); $('rdRec').click(); } };
  $('rdRec').onclick = () => { const raw = $('rdIn').value.trim(), m = t => $('rdMsg').innerHTML = fb(t, 'bad');
    if (!/^-?\d*\.?\d+$/.test(raw)) return m('Type the reading as a number.'); const r = readNum(raw);
    if (decs(r) !== o.dec) return m(`Record <b>${o.dec} decimal place${o.dec === 1 ? '' : 's'}</b>: one digit past the smallest line (${o.minor} ${esc(o.unit)}).`);
    const tol = o.tol != null ? o.tol : o.minor * 0.3, app = o.value + eye * o.minor * 0.35 * (o.down ? 1 : -1);
    if (Math.abs(r.v - o.value) > tol && Math.abs(r.v - app) > tol) return m('Look again. Find the last numbered line, count the small lines to the bottom of the curve, then estimate the next digit.');
    const par = eye !== 0 && Math.abs(r.v - o.value) > tol * 0.45; closeDlg(); done(raw, r.v, {parallax: par, eye}); }; }

/* ---------------- volumetric neck (fill to the mark) ---------------- */
/* level = mL above (+) or below (−) the etched line. Returns an SVG close-up. */
function neckSVG(level, o = {}){ const H = 220, line = 120, px = o.px || 260, yl = clamp(line - level * px, 10, H - 6);
  const k = Art.kit(); let s = `<svg class="zoom" style="max-width:220px" viewBox="0 0 200 ${H}" role="img" aria-label="Close-up of the flask neck and its etched line"><rect x="70" y="0" width="60" height="${H}" fill="#f6fafd"/>`;
  s += `<path d="M66 ${line} A34 4 0 0 1 134 ${line}" fill="none" stroke="#b3261e" stroke-width="1.4" opacity=".55"/>`;
  const lt = o.tint || '#cfe8ff', pale = /^#[d-f][0-9a-f][d-f][0-9a-f][d-f][0-9a-f]$/i.test(lt);
  s += k.liquid({xL: 70, xR: 130, y: yl, yb: H + 1, c: pale ? Art.mix(lt, '#64748b', .25) : lt, d: 8, op: .8, stroke: '#1e293b', sw: 2.2});
  s += `<rect x="70" y="-1" width="60" height="${H + 2}" fill="${k.glassFill()}" stroke="#7c93a6" stroke-width="1.5"/>` + k.hl(74, 2, H - 2, 4, .75) + k.hl(122, 6, H - 6, 1.6, .5);
  s += `<path d="M70 ${yl - 8} Q100 ${yl + 8} 130 ${yl - 8}" stroke="#1e293b" stroke-width="2.2" fill="none"/>`;
  s += `<path d="M66 ${line} A34 4 0 0 0 134 ${line}" fill="none" stroke="#b3261e" stroke-width="2.2"/><text x="140" y="${line + 4}" font-size="11" fill="#b3261e" font-weight="700">mark</text>`;
  return s + `<text x="6" y="14" font-size="11" font-weight="600" fill="#475569">${esc(o.label || 'neck')}</text>${k.defs()}</svg>`; }

/* ---------------- report station ---------------- */
function helpCount(){ return Object.keys(S.calc.as).length + (S.ansAssist || []).reduce((a, b) => a + (b ? 1 : 0), 0); }
function helpNote(){ const n = helpCount(); return 'Help used: ' + (n ? n + ' Show Answer / sample-answer view(s), marked “(SA)”.' : 'none.'); }
function reportHeader(title){ const date = new Date().toLocaleDateString(undefined, {year: 'numeric', month: 'long', day: 'numeric'});
  return `<section><h1>${esc(CFG.code)} – ${esc(CFG.title)}: ${esc(title)}</h1><p><b>Name:</b> ${esc(S.name) || '______________________'} &nbsp; <b>Course:</b> CHEM 3A &nbsp; <b>Date:</b> ${date}<br><small>Completed with the FCC CHEM 3A Virtual Lab Hub simulation. ${helpNote()}</small></p></section>`; }
const SA = k => S.calc.as[k] ? ' <i>(SA)</i>' : '';
const cv = k => prettyNum(S.calc.v[k]);
function answersHTML(Q){ return `<section><h2>Questions</h2>${Q.map((q, i) => `<p><b>${esc(q.t || 'Question ' + (i + 1))}</b>${S.ansAssist[i] ? ' <i>(viewed sample answer' + (nearSample(i, Q) ? '; <b>answer closely matches the sample</b>' : '') + ')</i>' : ''}<br>${esc(S.ans[i] || '').replace(/\n/g, '<br>') || '—'}</p>`).join('')}</section>`; }
function reportStation(el){ const R = CFG.report, to = reportTo();
  el.innerHTML = `<h2>📄 Report</h2><p class="tip">Save both PDFs and turn them in the way your instructor asks (for example, upload them to Canvas).</p>
  <div class="qbox"><div class="two"><div><label class="f" for="nm">Your name</label><input class="num" id="nm" autocomplete="name" value="${esc(S.name)}"></div>
   <div><label class="f" for="em">Your school email</label><input class="num" id="em" type="email" inputmode="email" autocomplete="email" autocapitalize="off" value="${esc(S.email)}"></div></div>
   <div class="btnrow"><button class="btn primary" id="pData">🖨️ PDF 1: Data</button><button class="btn primary" id="pCalc">🖨️ PDF 2: Calculations, Results & Questions</button></div>
   <p class="tip">In the print window choose <b>Save as PDF</b>. On an iPhone: Share → Print → pinch out on the preview → Share → Save to Files.</p>
   ${to ? `<div class="btnrow"><button class="btn" id="send">📨 Send a copy to my instructor</button></div><div id="sendFb">${S.sent ? fb('✅ Copy sent ' + new Date(S.sent).toLocaleString() + '.', 'good') : ''}</div>` : ''}</div>
  ${R.extra ? R.extra() : ''}
  <details class="qbox"><summary><b>Preview my report</b></summary><div style="overflow-x:auto">${R.data() + R.calc()}</div></details>
  <div class="btnrow"><button class="btn danger" id="reset">↺ Start this lab over</button></div>`;
  $('nm').oninput = () => { S.name = $('nm').value; save(); }; $('em').oninput = () => { S.email = $('em').value.trim(); save(); };
  const pr = html => { $('report').innerHTML = html; window.print(); };
  $('pData').onclick = () => pr(R.data()); $('pCalc').onclick = () => pr(R.calc());
  if (to) $('send').onclick = async () => { const f = $('sendFb');
    if (!S.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(S.email)) { f.innerHTML = fb('Type your name and school email first.', 'bad'); return; }
    const b = $('send'); b.disabled = true; f.innerHTML = fb('Sending…', 'info');
    const payload = {kind: 'vlab-report', lab: `CHEM 3A ${CFG.code} ${CFG.title}`, name: S.name.trim(), email: S.email, help: helpCount(), summary: R.summary ? R.summary() : '', data: R.payload ? R.payload() : {}, html: R.data() + R.calc()};
    try { const r = await fetch(to, {method: 'POST', body: JSON.stringify(payload)}); let ok = r.ok; try { const j = await r.json(); ok = !!j.ok; } catch (e) {}
      if (!ok) throw new Error('not ok'); S.sent = new Date().toISOString(); save(); f.innerHTML = fb('✅ Sent. Still save your PDFs.', 'good'); }
    catch (e) { f.innerHTML = fb('It didn’t go through. Check your internet and try again. Your PDFs still work.', 'bad'); }
    b.disabled = false; };
  $('reset').onclick = () => { if (confirm('Erase all of your work in this lab on this device and start over with new numbers?')) fresh(); }; }

/* ---------------- start ---------------- */
/* keeps a Canvas iframe the right height */
function canvasResize(){(function(){if(window.parent===window)return;const c=document.querySelector('main')||document.body;let last=0,p=false;const sync=()=>{p=false;const h=Math.ceil(document.documentElement.scrollHeight+20);if(Math.abs(h-last)<2)return;last=h;window.parent.postMessage({subject:'lti.frameResize',height:h},'*')};const s=()=>{if(!p){p=true;requestAnimationFrame(sync)}};new ResizeObserver(s).observe(document.body);new MutationObserver(s).observe(document.body,{childList:true,subtree:true,attributes:true});addEventListener('resize',s);document.addEventListener('toggle',s,true);s()})();}
function start(cfg){ CFG = cfg; if (cfg.calc) CALC = cfg.calc; load(); chrome(); render(); canvasResize(); return S; }
return {start, render, go, save, nextBtn, wireGo, fresh, get S(){ return S; }, get cfg(){ return CFG; },
  $, esc, rnd, rint, clamp, pick, gauss, readNum, sigFigs, decs, close, sfmt, mean, stdev, halfUnit,
  fb, say, obsHTML, toast, openDlg, closeDlg,
  setCalc(c){ CALC = c; }, cInput, wireCalc, cdone, typedV, use, answerFor, calcAll: keys => keys.every(cdone),
  discHTML, wireDisc, discDone, nearSample, answersHTML,
  balanceHTML, wireBalance, balanceState, readScale, scaleSVG, neckSVG,
  reportStation, reportHeader, SA, cv, prettyNum, helpCount, sciTools, wireSci, sciParts, reportTo};
})();
