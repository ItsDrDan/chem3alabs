/* FCC CHEM 3A Virtual Lab Hub: shared lab toolkit.
   A lab page includes lab.css + lab.js, then calls Lab.start({...}). Lab builds the page chrome (top bar, header,
   station tabs, main card, side panels, dialog, toast, print area) and gives every lab the same tools:
   numbers and sig figs, the answer checker (Show Answer only after 3 typed tries), the ×10ⁿ / ± helper,
   discussion questions (samples locked until the student writes their own, paste blocked, copy flag),
   an analytical / top-loading balance, a scale reader with parallax, a volumetric-neck meniscus view,
   and the report station (2 PDFs + optional "send to my instructor" link set by the instructor with ?to=).
   Written for Fresno City College CHEM 3A by Dr. Dan Kwasniewski.
   License: code MIT; text and pictures CC BY 4.0 (see LICENSE and credits.html). The FCC name, logo and colors are not covered.
   Accessibility rules kept here (2026-11-30): one live region (#srSay, outside the station; only announce() writes it); keyboard focus
   stays put after any redraw; readings are described in neutral words (where the liquid sits between marks, never a verdict);
   a reading or fill that is off is accepted, kept in the data and noted in the report, never blocked. */
'use strict';
const Lab = (() => {
const ME = (document.currentScript && document.currentScript.src) || '';   /* where lab.js was loaded from: frame.js sits beside it */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pick = a => a[Math.floor(Math.random() * a.length)];
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const SHOW_AFTER = 3, SAMPLE_WORDS = 25, HUB = '../../';
const qs = new URLSearchParams(location.search);
/* test mode: the robot checks (tools/check.js and tools/check-autoplay.js serve on 127.0.0.1) and local previews. Only here may a lab's
   autoPlay() run and Lab.auto exist; on the live site window.autoPlay is ignored (no button, and the console cannot finish a lab). */
const TEST = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
let AUTO = false;
(function(){ let ap; try { Object.defineProperty(window, 'autoPlay', {configurable: true, get: () => ap, set: f => { if (TEST) ap = typeof f === 'function' ? async (...a) => { AUTO = true; return f(...a); } : f; }}); } catch (e) {} })();
let CFG = null, S = null, OBS = {msg: '', cls: ''};

/* ---------------- numbers ---------------- */
/* 2026-12-02 student-eye review: a unit the box already names is stripped and accepted ("0.1164 g", "21.6 °C", "434.1 nm", "723.7 mmHg",
   "2.7 cm³"); r.clean is the typed text without the unit (what a lab stores and prints). An entry that still cannot be read says
   "Type only the number." and never uses a try. */
const UNIT_TAIL = /\s*(?:g\/cm\^?3|g\/cm³|g\/mL|g\/mol|g\/L|mol\/kg|mol\/L|kJ\/mol|J\/mol|J\/\(?g\s*[·*.]?\s*°?\s*C\)?|J\/°C|J\/K|cal\/g|cm\^?3|cm³|mm\s*Hg|torr|atm|kPa|Pa|amu|atoms?|°\s*[CF]|º\s*C|deg\s*C|kJ|kcal|cal|J|K|nm|mL|cm|mm|kg|mg|L|M|m|g|%|mol|s|min|ppm)\.?$/i;
const cleanTxt = raw => String(raw ?? '').trim().replace(UNIT_TAIL, '').trim();
function readNum(raw){
  let s = cleanTxt(raw); if (!s) return {v: NaN, msg: String(raw ?? '').trim() ? 'Type only the number. The unit is already in the label.' : 'Type a number first.'};
  s = s.replace(/\s+/g, '').replace(/[−–]/g, '-'); const clean = cleanTxt(raw);
  if (/^-?\d*,\d+$/.test(s) && !/^-?\d{1,3},\d{3}$/.test(s)) return {v: NaN, msg: 'Use a period for decimals (2.5, not 2,5).'};
  s = s.replace(/,(?=\d{3}(\D|$))/g, '');
  s = s.replace(/^([-+]?)10\^\(?([-+]?\d+)\)?$/, '$11e$2');   /* "10^-10" is 1 × 10⁻¹⁰ */
  const sci = /[eE][+-]?\d|(×|x|X|\*)10/.test(s);
  s = s.replace(/(?:×|x|X|\*)10\^?\(?([-+]?\d+)\)?/, 'e$1');
  const v = Number(s); return isFinite(v) && s !== '' && !/^0x/i.test(s) ? {v, sci, mant: s.split(/e/i)[0], clean} : {v: NaN, msg: 'Type only the number. The unit is already in the label.'};
}
function sigFigs(r){ if (!r || isNaN(r.v)) return 0; let m = r.mant.replace(/^[-+]/, ''); const dot = m.includes('.'); m = m.replace('.', '').replace(/^0+/, ''); if (!dot) m = m.replace(/0+$/, ''); return m.length; }
const decs = r => { const m = (r.mant || '').split('.'); return m.length > 1 ? m[1].length : 0; };
const close = (a, b, tol) => Math.abs(a - b) <= Math.abs(b) * tol;
const sfmt = (v, n) => { if (!isFinite(v)) return '—'; let s = Number(v).toPrecision(n); if (/e/.test(s)) s = s.replace('e+', 'e'); return s; }; /* keep trailing zeros in ×10ⁿ form: they are significant */
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const stdev = a => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
const halfUnit = (w, n) => 0.5 * Math.pow(10, Math.floor(Math.log10(Math.abs(w) || 1)) - n + 1);

/* ---------------- scientific-notation helper ---------------- */
const sciParts = raw => { const s = String(raw ?? '').trim().replace(/[−–]/g, '-').replace(/\s+/g, ''); const m = s.match(/^([-+]?\d*\.?\d*)(?:[eE]|(?:×|x|X|\*)10\^?)\(?([-+]?\d*)\)?$/); return m && m[1] !== '' ? {m: m[1], e: m[2]} : null; };
const supE = e => String(e).replace(/^\+/, '').replace('-', '−');
function sciPreview(raw){ const p = sciParts(raw); if (!p) return ''; return `${esc(p.m)} × 10<sup>${esc(supE(p.e)) || '□'}</sup><small>${p.e && p.e !== '-' ? '= ' + esc(String(+(p.m + 'e' + p.e.replace(/^\+/, '')))) : 'Now type the exponent.'}</small>`; }
function sciTools(id){ return `<div class="sci"><button type="button" class="scib" data-sx="${id}" title="Times ten to the power (scientific notation)">×10ⁿ<span class="sr"> (times ten to the power)</span></button><button type="button" class="scib" data-sn="${id}" title="Change the sign">±<span class="sr"> change the sign</span></button><span class="sciprev" id="sp_${id}" aria-live="polite">${sciPreview(($(id) || {}).value)}</span></div>`; }
/* a box with ×10ⁿ off still gets ± when its answer can be negative (def.neg, or the wanted value is below 0) */
/* 2026-12-02 tap test: showing ± only when THIS student's answer is negative gave the sign away (7a citric ΔT got ±, Na2CO3 did not).
   Quantities whose sign can go either way (changes, heats, differences, errors) always get ±. */
const SIGNED = /change in|Δ|\bheat\b|\bq\b|difference|error|ΔH|enthalpy/i;
const canNeg = def => { if (def.neg != null) return !!def.neg; if (SIGNED.test(String(def.lab || '') + ' ' + String(def.short || ''))) return true; try { return +def.want() < 0; } catch (e) { return false; } };
const negTool = id => `<div class="sci"><button type="button" class="scib" data-sn="${id}" title="Change the sign">±<span class="sr"> change the sign</span></button></div>`;
function wireSci(root){
  root.querySelectorAll('[data-sx],[data-sn]').forEach(b => { b.addEventListener('pointerdown', e => e.preventDefault()); b.addEventListener('mousedown', e => e.preventDefault());
    b.onclick = () => { const id = b.dataset.sx || b.dataset.sn, el = $(id); if (!el || el.readOnly || el.disabled) return; delete el.dataset.sel; let v = el.value.trim().replace(/[−–]/g, '-'); const p = sciParts(v);
      if (b.dataset.sx) { if (!p) v = v + '×10^'; }
      else if (p) { const tail = v.length - p.e.length; v = v.slice(0, tail) + (p.e.startsWith('-') ? p.e.slice(1) : '-' + p.e.replace(/^\+/, '')); }
      else v = v.startsWith('-') ? v.slice(1) : '-' + v;
      el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})); el.focus(); try { el.setSelectionRange(v.length, v.length); } catch (_) {} }; });
  root.querySelectorAll('input[data-sci]').forEach(el => el.addEventListener('input', () => { const sp = $('sp_' + el.id); if (sp) sp.innerHTML = sciPreview(el.value); }));
}
const prettyNum = raw => { const p = sciParts(raw), neg = t => esc(String(t).trim()).replace(/^-/, '−'); /* printed with a true minus sign */
  return p && p.e ? `${neg(p.m)} × 10<sup>${esc(supE(p.e))}</sup>` : neg(raw || ''); };

/* ---------------- state ---------------- */
const base = () => ({v: 1, station: null, name: '', email: '', started: new Date().toISOString(), calc: {v: {}, ok: {}, as: {}, tried: {}, fb: {}, h: {}, tries: {}}, ans: [], ansAssist: [], ansHint: [], sent: null, notes: [], desc: {}, obs: null});
const save = () => { S.savedAt = Date.now(); try { localStorage.setItem(CFG.key, JSON.stringify(S)); } catch (e) {} };
function load(){ let st = null; try { st = JSON.parse(localStorage.getItem(CFG.key) || 'null'); } catch (e) {}
  S = Object.assign(base(), CFG.fresh(), st || {}); if (qs.has('reset')) S = Object.assign(base(), CFG.fresh());
  if (!S.station) S.station = CFG.stations[0].id;
  if (!S.desc) S.desc = {}; if (!Array.isArray(S.notes)) S.notes = []; unitFix(S);
  OBS = S.obs && S.obs.st === S.station ? {msg: S.obs.msg, cls: S.obs.cls} : {msg: '', cls: ''}; }   /* the last message survives a reload */
/* 2026-12-02: work saved before the unit fix may hold a balance mass typed as "16.8304 g", which every later step read as NaN.
   A saved value that is only a number and "g" becomes the number; typed calculation answers lose a trailing unit. Sentences are untouched. */
function unitFix(o, d = 0){ if (!o || typeof o !== 'object' || d > 6) return; for (const k of Object.keys(o)){ if (k === 'notes' || k === 'ans' || k === 'desc') continue; const v = o[k];
    if (typeof v === 'string'){ const m = /^\s*(-?\d*\.?\d+)\s*g\s*$/.exec(v); if (m) o[k] = m[1]; }
    else if (v && typeof v === 'object') unitFix(v, d + 1); }
  if (o.calc && o.calc.v) Object.keys(o.calc.v).forEach(k => { const t = o.calc.v[k]; if (typeof t === 'string' && !isNaN(readNum(t).v)) o.calc.v[k] = readNum(t).clean; }); }
const fresh = () => { localStorage.removeItem(CFG.key); S = Object.assign(base(), CFG.fresh()); S.station = CFG.stations[0].id; OBS = {msg: '', cls: ''}; save(); render(); };
/* instructor collection link: ?to=<url> (Apps Script /exec). Remembered on this device; ?to=off clears it.
   Only the collectors listed in REPORT_TO_OK are accepted, so a crafted link cannot send a student's report to a stranger.
   An instructor who hosts their own copy of the hub puts their own Apps Script /exec URL here (tools/collect-reports.gs). */
const REPORT_TO_OK = ['https://script.google.com/macros/s/AKfycbwoDqAdeWJbg_MGQmUyacOMFmOOAsgPOXVi9kTpwl21RYI3TM1nqURCW0X7X3fXPJzQ/exec'];
const TO_KEY = 'chem3a.to';
const toOK = t => !!t && REPORT_TO_OK.includes(String(t).split(/[?#]/)[0]);
(function(){ try { const t = qs.get('to'); if (t === 'off') localStorage.removeItem(TO_KEY); else if (toOK(t)) localStorage.setItem(TO_KEY, t);
  if (!toOK(localStorage.getItem(TO_KEY))) localStorage.removeItem(TO_KEY); } catch (e) {} })();
const reportTo = () => { let t = ''; try { t = localStorage.getItem(TO_KEY) || ''; } catch (e) {} return toOK(t) ? t : ''; };

/* ---------------- chrome ---------------- */
function toast(t){ const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2800); }
const fb = (html, kind = 'info') => `<div class="fb ${kind}">${html}</div>`;
function announce(t){ const a = $('srSay'); if (!a) return; const txt = String(t || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); if (!txt) return; a.textContent = ''; clearTimeout(announce.t); announce.t = setTimeout(() => { a.textContent = txt; }, 60); }
function say(msg, cls){ OBS = {msg, cls: cls || ''}; if (S){ S.obs = {st: S.station, msg, cls: cls || ''}; save(); } const o = $('obs'); if (o){ o.className = 'obs' + (cls ? ' ' + cls : ''); o.innerHTML = msg; } if (msg) announce(msg); }
const obsHTML = def => `<div class="obs ${OBS.cls}" id="obs" tabindex="-1">${OBS.msg || def || ''}</div>`;
/* 🗣 Describe it in words: neutral words for a picture or reading (no verdict). Every use is logged and counted on the report. */
const descBtn = (key, label) => `<button type="button" class="btn desc" data-desc="${esc(key)}">🗣 ${esc(label || 'Describe it in words')}</button>`;
function described(key, text){ S.desc = S.desc || {}; S.desc[key] = (S.desc[key] || 0) + 1; save(); announce(text); return text; }
const descCount = () => Object.keys(S.desc || {}).length;
/* technique note for the report (kept once) */
function note(t){ if (!S.notes.includes(t)) { S.notes.push(t); save(); } }
function openDlg(html){ $('dlgBody').innerHTML = html; const d = $('dlg'); d.onclose = null; DLGRET = document.activeElement;
  const h = $('dlgBody').querySelector('h2,h3'); if (h){ h.id = 'dlgTitle'; h.tabIndex = -1; d.setAttribute('aria-labelledby', 'dlgTitle'); d.removeAttribute('aria-label'); }
  if (!d.open) d.showModal(); if (h) h.focus(); const x = $('dlgX'); if (x) x.onclick = closeDlg;
  if (!d.dataset.ret){ d.dataset.ret = '1'; d.addEventListener('close', () => setTimeout(() => { if (d.open) return; const a = document.activeElement; if (a && a !== document.body && document.contains(a) && !d.contains(a)) return;
    const t = (DLGRET && DLGRET !== document.body && document.contains(DLGRET) && DLGRET) || document.querySelector('#station button.go:not([disabled])') || $('obs') || heading() || $('station'); try { t.focus({preventScroll: true}); } catch (e) {} }, 0)); } }
let DLGRET = null;
function closeDlg(){ const d = $('dlg'); if (d.open) d.close(); }
function chrome(){
  document.title = `${CFG.code} ${CFG.title} · CHEM 3A Virtual Lab Hub`;
  document.body.innerHTML = `<a class="sr" href="#station">Skip to the lab</a>
  <div class="fccstrip"><div class="in"><span>Fresno City College · Chemistry Department</span><a href="https://www.fresnocitycollege.edu/">fresnocitycollege.edu</a></div></div>
  <header class="topbar"><div class="in"><a class="brand" href="${HUB}"><span class="mk" aria-hidden="true">${typeof Badges !== 'undefined' ? Badges.logo('3A') : LOGO}</span><span>CHEM 3A Virtual Lab Hub<small>Fresno City College · Chemistry</small></span></a>
   <nav aria-label="Hub"><a href="${HUB}#labs">All labs</a><a href="${HUB}#skills">Lab skills</a><a href="${HUB}faculty.html">For instructors</a></nav></div></header>
  <main class="wrap">
   <div class="labhead"><div>${typeof Badges !== 'undefined' && Badges.lab(CFG.id) ? `<span class="lbadge" aria-hidden="true">${Badges.lab(CFG.id)}</span>` : ''}<div class="kicker">${esc(CFG.code)} · ${esc(CFG.source || 'CHEM 3A Lab Manual')}</div><h1>${esc(CFG.title)}</h1><p>${CFG.blurb || ''}</p></div>
    <div class="labhow"><details class="panel" id="howBox" style="max-width:420px;margin:0"><summary><b>How this ${CFG.howto ? 'page' : 'virtual lab'} works</b></summary><ul class="tip" style="padding-left:18px;margin:6px 0">${CFG.howto || `
     <li>Work through the stations in order. Each one unlocks the next.</li><li>You read every instrument yourself, so your numbers are your own data. Your calculations use them.</li>
     <li>💡 Hint gives the next step. 👀 Show answer opens after 3 tries. Your report says when you used it.</li><li>🗣 Describe it in words tells you what a picture or scale shows, in words. Your report counts it.</li><li>Your work saves on this device. With a make-up link from your instructor, the last station makes your PDFs. Without one, every station is open for practice.</li>`}</ul>
     <label class="motion"><input type="checkbox" id="motionOff"> Stop moving pictures (flames, bubbles, pulses)</label></details><div id="tourSlot"></div></div></div>
   <div class="progress" id="prog" role="progressbar" aria-label="Lab progress" aria-valuemin="0" aria-valuemax="${CFG.stations.length - 1}" aria-valuenow="0"><div id="progBar" style="width:0"></div></div>
   <nav class="stations" id="stations" aria-label="Lab stations"></nav>
   <div class="main"><section class="card" id="station" tabindex="-1" aria-label="Current station"></section>
    <aside class="side">${CFG.refs ? `<details open id="refBox"><summary>📋 References</summary><div class="body">${CFG.refs}</div></details>` : ''}
     ${CFG.videos && CFG.videos.length ? `<details id="vidBox"><summary>🎬 Video help</summary><div class="body" id="vids"></div></details>` : ''}
     <details><summary>📚 About this simulation</summary><div class="body">${CFG.sources || ''}<p class="tip">Part of the <a href="${HUB}">FCC CHEM 3A Virtual Lab Hub</a>.</p></div></details>
     <details id="licBox"><summary>📜 Credits &amp; license</summary><div class="body">${creditsHTML()}</div></details></aside></div>
   <div id="report"></div></main>
  <footer class="site">FCC CHEM 3A Virtual Lab Hub © 2026 Daniel Kwasniewski, Fresno City College. Text, questions and pictures: <a href="https://creativecommons.org/licenses/by/4.0/" rel="license">CC BY 4.0</a>. Code: MIT. The Fresno City College name and logo are not covered. <a href="${HUB}credits.html">Credits</a> · <a href="${HUB}accessibility.html">Accessibility</a></footer>
  <dialog id="dlg" aria-label="Dialog"><div id="dlgBody"></div></dialog><div class="toast" id="toast" role="status"></div><div class="sr" id="srSay" role="status" aria-live="polite" aria-atomic="true"></div>`;
  const mo = $('motionOff'); let still = false; try { still = localStorage.getItem('chem3a.still') === '1'; } catch (e) {}
  document.documentElement.classList.toggle('still', still); mo.checked = still;
  mo.onchange = () => { document.documentElement.classList.toggle('still', mo.checked); try { localStorage.setItem('chem3a.still', mo.checked ? '1' : '0'); } catch (e) {} };
  if (CFG.videos && CFG.videos.length) $('vids').innerHTML = CFG.videos.map(v => `<p style="margin:0 0 8px"><a href="https://www.youtube.com/watch?v=${v.id}${v.t ? '&t=' + v.t + 's' : ''}" target="_blank" rel="noopener">▶ ${esc(v.title)}</a></p>`).join('');
  window.addEventListener('beforeprint', () => { if (!$('report').innerHTML) $('report').innerHTML = '<p>Use the last station to print your report.</p>'; });
  window.addEventListener('afterprint', () => { $('report').innerHTML = ''; });
}
/* 📜 Credits & license card. A lab may set cfg.manualCredit (who wrote the manual chapter it follows) and cfg.credits (an array of
   short lines: data sources, quotes, art). */
function creditsHTML(){ const lines = [].concat(CFG.credits || []);
  return `<p>This lab © 2026 Daniel Kwasniewski, Fresno City College. Text, questions and pictures: <a href="https://creativecommons.org/licenses/by/4.0/" rel="license">CC BY 4.0</a>. Code: MIT. The Fresno City College name and logo, the linked videos, and items marked with their own license are not covered.</p>
  <p>Written by Daniel Kwasniewski (Dr. Dan), Fresno City College, for CHEM 3A, with AI assistance; reviewed by the author.</p>
  <p>The procedure follows ${esc(CFG.code)} of ${CFG.manualCredit || 'the FCC CHEM 3A Lab Manual (Department of Chemistry, Fresno City College)'}. The wording here is new. The data tables follow the manual, so you can copy your data into it.</p>
  ${lines.length ? `<ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul>` : ''}<p><a href="${HUB}credits.html">Full credits</a> · <a href="${HUB}accessibility.html">Accessibility</a></p>`; }
const LIC_LINE = '<p class="lic">CHEM 3A Virtual Lab Hub © 2026 Daniel Kwasniewski · CC BY 4.0 · itsdrdan.github.io/chem3alabs/credits.html</p>';
const LOGO = `<svg viewBox="0 0 32 32" width="24" height="24"><path d="M12 4h8M13 4v8L6 25c-1 2 0 3 2 3h16c2 0 3-1 2-3l-7-13V4" fill="none" stroke="#12324a" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 21h14l2.6 4.4c.5 1-.1 1.6-1 1.6H7.4c-.9 0-1.5-.6-1-1.6z" fill="#b3261e"/></svg>`;
function stationsNav(){
  const list = CFG.stations; const nav = $('stations');
  nav.innerHTML = list.map((m, i) => { const open = m.open(), done = m.done();
    const why = !open && i ? `Opens after ${list.slice(0, i).reverse().find(x => !x.done())?.title || list[i - 1].title}` : '';
    return `<button type="button" class="st ${done ? 'done' : ''}" aria-current="${m.id === S.station}" ${open ? '' : `aria-disabled="true" title="${esc(why)}"`} data-st="${m.id}"><span class="n">${done ? '✓' : open ? i + 1 : '🔒'}</span><b>${esc(m.title)}</b><small>${esc(m.short || '')}</small></button>`; }).join('');
  nav.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { if (b.getAttribute('aria-disabled') === 'true'){ toast('🔒 ' + b.title + '.'); announce(b.title + '.'); return; } go(b.dataset.st); });
  const n = list.slice(0, -1).filter(m => m.done()).length; $('progBar').style.width = (n / (list.length - 1) * 100) + '%'; $('prog').setAttribute('aria-valuenow', n);
}
function go(id){ const ae = document.activeElement, kb = !!(ae && ae !== document.body && (ae.closest('#stations') || ae.closest('#station')));
  S.station = id; OBS = {msg: '', cls: ''}; S.obs = null; document.querySelectorAll('.resume').forEach(b => b.remove()); save(); render();   /* the welcome-back box goes once the student moves on */ const el = $('station'); const top = el.getBoundingClientRect().top; if (top < 0) window.scrollBy(0, top - 10);
  if (window.ddFrame && window.ddFrame.honored) window.ddFrame.top();
  if (kb){ const h = heading(); if (h) try { h.focus({preventScroll: true}); } catch (e) {} }   /* keyboard users land on the new station's heading */
  const m = CFG.stations.find(x => x.id === id); if (m) announce(`${m.title}. Station ${CFG.stations.indexOf(m) + 1} of ${CFG.stations.length}.`); }
const heading = () => { const h = $('station') && $('station').querySelector('h2'); if (h && !h.hasAttribute('tabindex')) h.tabIndex = -1; return h; };
function tables(root){ root.querySelectorAll('.tablewrap:not([tabindex])').forEach(w => { w.tabIndex = 0; w.setAttribute('role', 'region'); const c = w.querySelector('caption,th'); w.setAttribute('aria-label', c ? c.textContent.trim().slice(0, 60) : 'Table'); }); }
/* Keyboard focus survives any redraw (render(), a lab redrawing one panel, a calc row being replaced, the reading dialog):
   back to the control with the same id or the same data-* attributes; else the first usable control in the nearest parent with an id;
   else the status line #obs; else the station heading. Touch users are not moved (a tap does not focus a button on iOS). */
const FZ = '#station,#stations,#dlgBody';
const FOC = 'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],summary,[role="slider"]';
const usable = e => !!(e && !e.disabled && e.getAttribute('aria-hidden') !== 'true' && e.getClientRects().length);
let FK = null;
function focusKey(a){ if (!a || a === document.body || !a.closest || !a.closest(FZ)) return null; const z = a.closest(FZ).id;
  let k = a.id ? '#' + CSS.escape(a.id) : null;
  if (!k){ const d = [...a.attributes].filter(x => /^data-/.test(x.name)).map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join(''); if (d) k = a.tagName.toLowerCase() + d; }
  const p = a.parentElement && a.parentElement.closest('[id]'); return {z, k, n: p && p.id !== z && a.closest(FZ).contains(p) ? '#' + CSS.escape(p.id) : null}; }
function refocus(){ const ae = document.activeElement; if (!FK || (ae && ae !== document.body && ae.isConnected)) return;
  const z = $(FK.z); if (!z) return; const same = FK.k && z.querySelector(FK.k); let near = FK.n && z.querySelector(FK.n);
  if (near){ const c = [...near.querySelectorAll(FOC)].find(usable); if (c) near = c; else if (!usable(near)) near = null; else if (!near.hasAttribute('tabindex')) near.tabIndex = -1; }
  const o = $('obs'), t = usable(same) ? same : near || (FK.z === 'station' && usable(o) ? o : null) || (FK.z === 'dlgBody' ? $('dlgTitle') : heading()) || $('station');
  try { t.focus({preventScroll: true}); } catch (e) {} }
document.addEventListener('focusin', e => { const k = focusKey(e.target); if (k) FK = k; else if (e.target !== document.body) FK = null; });
/* the first-time tour (tour.v1.js, frozen) removes its card on Escape / Done: give focus back to the 🧭 Tour button, not <body> */
document.addEventListener('focusout', e => { if (e.relatedTarget || !e.target.closest || !e.target.closest('.ddtour-pop')) return;
  setTimeout(() => { if (document.activeElement === document.body){ const b = document.querySelector('.ddtour-btn'); if (b) b.focus({preventScroll: true}); } }, 0); });
document.addEventListener('focusout', e => { if (e.relatedTarget) return; const t0 = e.target; setTimeout(() => { if (t0.isConnected && document.activeElement === document.body && document.hasFocus()) FK = null; }, 0); });
/* after every redraw: refocus, mark the step that is now (▶ + aria-current) and the suggested next button (› + hidden "(suggested)") */
function tidy(){ const st = $('station'); if (!st) return; benchLayout(st);
  st.querySelectorAll('.steps li').forEach(li => { if (li.classList.contains('now')){ if (li.getAttribute('aria-current') !== 'step') li.setAttribute('aria-current', 'step'); } else if (li.hasAttribute('aria-current')) li.removeAttribute('aria-current'); });
  document.querySelectorAll('#station button.go, #dlgBody button.go').forEach(b => { if (!b.querySelector(':scope > .sugg')) b.insertAdjacentHTML('beforeend', '<span class="sr sugg"> (suggested)</span>'); });
  document.querySelectorAll('#station button.desc[data-desc]:not([data-dw]), #dlgBody button.desc[data-desc]:not([data-dw])').forEach(b => { b.dataset.dw = '1'; if (!b.onclick && CFG.describe && CFG.describe[b.dataset.desc]) b.onclick = () => { const t = CFG.describe[b.dataset.desc](); say('🗣 ' + t, 'info'); described(b.dataset.desc, t); }; });
  refocus(); }
/* Phones (≤900 px): controls come first, then the status line #obs, then the picture, in one box that scrolls with the page (not pinned
   since 2026-12-02: a pinned picture covered controls). The status line sits right under the controls so a tap's result is next to the
   button. On wider screens the bench is put back the way the lab drew it. */
const PHONE = window.matchMedia ? matchMedia('(max-width:900px)') : {matches: false, addEventListener(){}};
function benchLayout(st){ st.querySelectorAll('.bench').forEach(b => { let col = b.querySelector(':scope>.scenecol');
  const sc = col ? col.querySelector(':scope>.scene') : b.querySelector(':scope>.scene'), ctl = b.querySelector(':scope>.ctl'); if (!sc || !ctl) return;
  if (PHONE.matches){ if (!col){ col = document.createElement('div'); col.className = 'scenecol'; sc.before(col); col.appendChild(sc); }
    const nu = ctl.querySelector('#obs'); if (nu){ col.querySelectorAll('#obs').forEach(x => x.remove()); col.prepend(nu); } }
  else if (col){ const o = col.querySelector('#obs'); col.before(sc); if (o && !ctl.querySelector('#obs')) ctl.appendChild(o); col.remove(); } }); }
PHONE.addEventListener('change', () => tidySoon());
let TIDY = 0; const tidySoon = () => { if (TIDY) return; TIDY = requestAnimationFrame(() => { TIDY = 0; tidy(); }); };
function render(){ stationsNav(); const m = CFG.stations.find(x => x.id === S.station) || CFG.stations[0]; const el = $('station'); m.render(el); wireGo(el); tables(document); el.querySelectorAll('.scene').forEach(sc => { if (!SCN.has(sc) && sc.querySelector(':scope > svg [data-tap], :scope > svg [data-hold]')) scene(sc, []); }); tidy(); }
function nextBtn(id, label){ const m = CFG.stations.find(x => x.id === id); return m && m.open() ? `<div class="btnrow"><button class="btn primary" data-go="${id}">${label} →</button></div>` : ''; }
function wireGo(root){ root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go)); }

/* ---------------- calculations ---------------- */
let CALC = {};
const cdone = k => !!S.calc.ok[k];
const def0 = k => CALC[k] || {};
const typedV = k => { const r = readNum(S.calc.v[k]); return isNaN(r.v) ? null : r.v; };
/* use the student's typed value once it is marked correct (so later steps build on their own numbers) */
const use = (k, computed) => cdone(k) && typedV(k) != null ? typedV(k) : computed;
const sfOf = def => typeof def.sf === 'function' ? def.sf() : def.sf;
function tryNote(k, typed){ const c = S.calc; if (typed) c.tries[k] = (c.tries[k] || 0) + 1; return c.tries[k] >= SHOW_AFTER ? '<br><small>Still stuck? Tap 👀 Show answer. Your report will say you used it.</small>' : ''; }
/* what a box wants, for the general "not quite" message: units and rounding, never the value */
function wants(def){ const u = (String(def.lab || '').replace(/<[^>]+>/g, '').match(/\(([^()]*)\)\s*$/) || [])[1];
  const sf = [].concat(sfOf(def) || []), r = def.sf1 ? '1 significant figure' : def.dec === 0 ? '' : def.dec != null ? `${def.dec} decimal place${def.dec === 1 ? '' : 's'}` : sf.length ? `${sfList(sf)} significant figures` : '';
  return [u && !/^\d/.test(u) ? 'in ' + u : '', r ? 'with ' + r : '', def.dec === 0 ? 'as a whole number' : ''].filter(Boolean).join(', '); }
/* "3 or 4", or "1 to 3" for a run of three or more */
const sfList = a => a.length > 2 && a.every((x, i) => !i || x === a[i - 1] + 1) ? `${a[0]} to ${a[a.length - 1]}` : a.join(' or ');
/* why a right answer is right: the box's first hint line (the rule), or def.why() */
function whyRight(def){ try { const w = def.why ? def.why() : def.hints ? def.hints()[0] : ''; return w ? ' ' + w : ''; } catch (e) { return ''; } }
function checkKey(k){ const c = S.calc, def = CALC[k]; const el = $('c_' + k); if (el) c.v[k] = el.value; c.tried[k] = true;
  if (def.choice){ const want = def.want(); c.ok[k] = c.v[k] === want; c.fb[k] = c.ok[k] ? fb('✅ ' + esc(c.v[k]) + '.' + whyRight(def), 'good') : fb((def.choiceHint || 'Not quite. Tap 💡 Hint for a clue.') + tryNote(k, !!c.v[k]), 'bad'); return; }
  const sp = def.sci === false ? null : sciParts(c.v[k]); if (sp && (!sp.e || sp.e === '-')){ c.fb[k] = fb('Type the exponent after ×10^ (tap ± for a negative exponent).', 'bad'); return; }
  const r = readNum(c.v[k]); if (isNaN(r.v)){ const two = /\d\.\d*\./.test(c.v[k]) || /\d-\d/.test(c.v[k]); /* e.g. 2.53.5: a new try typed after the old one */
    c.fb[k] = fb((two ? 'That looks like two numbers run together. Clear the box, then type one number.' : r.msg) + tryNote(k, false), 'bad'); return; }   /* an entry the lab cannot read never uses a try */
  if (r.clean !== String(c.v[k]).trim()) c.v[k] = r.clean;   /* store "0.1164", not "0.1164 g" */
  const w = def.want(); let ok = false, msg = '';
  if (def.sf1){ ok = +sfmt(r.v, 1) === +sfmt(w, 1) && sigFigs(r) === 1; if (!ok && +sfmt(r.v, 1) === +sfmt(w, 1)) msg = 'Right value: round it to <b>1 significant figure</b>.'; }
  else if (def.dec != null){ const tol = def.tolAbs != null ? def.tolAbs : 0.5 * 10 ** -def.dec; ok = Math.abs(r.v - w) <= tol + 1e-12;
    if ((ok || Math.abs(r.v - w) <= 0.5 * 10 ** -decs(r) + 1e-12) && decs(r) !== def.dec){ ok = false; msg = def.dec === 0 ? 'Right value: give it as a <b>whole number</b>.' : `Right value: report it to <b>${def.dec} decimal place${def.dec === 1 ? '' : 's'}</b>.`; } }
  else if (def.tolAbs != null) ok = Math.abs(r.v - w) <= def.tolAbs;
  else { const want = [].concat(sfOf(def) || []); const n = sigFigs(r); const valOK = Math.abs(r.v - w) <= Math.max((def.tol || 0.002) * Math.abs(w), want.length ? halfUnit(w, Math.max(n, want[0])) * 1.0001 : 0);
    ok = valOK && (!want.length || want.includes(n)); if (valOK && !ok) msg = `Right value: give it <b>${sfList(want)} significant figures</b> (yours has ${n}).`;
    else if (!valOK && want.length && n && n < Math.min(...want) && Math.abs(r.v - +sfmt(w, n)) <= Math.abs(w) * 1e-9 + 1e-15) msg = `Right value, but give it <b>${sfList(want)} significant figures</b> (yours has ${n}).`;
    /* a big number with few sig figs (q = −3.0 × 10² J) cannot be written without ×10ⁿ: say so */
    if (msg && !r.sci && want.length && Math.max(...want) < Math.floor(Math.log10(Math.abs(w) || 1)) + 1) msg += ' A number this big needs ×10ⁿ to show that few: tap <b>×10ⁿ</b> and write it like 1.2 ×10³.'; }
  if (!ok && !msg && !(def.wrong && def.wrong(r.v)) && w && Math.abs(r.v + w) <= Math.max(0.01 * Math.abs(w), def.tolAbs || 0, def.dec != null ? 0.5 * 10 ** -def.dec : 0))
    msg = `Right size, wrong sign. Keep the sign: this answer is ${w < 0 ? 'negative' : 'positive'}.${w < 0 ? ' Tap <b>±</b> to type the minus sign.' : ''}`;   /* 2026-12-02: "87" for −87.4 got the generic message */
  if (!ok && !msg){ const w = wants(def); msg = (def.wrong && def.wrong(r.v)) || `Not quite. Check which of your numbers you used and the units.${w ? ' This box wants the answer ' + w + '.' : ''} Tap 💡 Hint for the first step.`; }
  c.ok[k] = ok; c.fb[k] = ok ? fb('✅ Correct.' + whyRight(def), 'good') : fb(msg + tryNote(k, true), 'bad'); }
/* the number display rule: regular numbers, but ×10ⁿ below 0.001 (and where toPrecision needs it to show the significant figures) */
const sciSmall = (w, n) => w && Math.abs(w) < 0.001 ? Number(w).toExponential(n - 1).replace('e+', 'e') : sfmt(w, n);
function answerFor(k){ const def = CALC[k]; if (def.choice) return def.want(); const w = def.want();
  if (def.sf1) return sciSmall(w, 1); if (def.dec != null) return w.toFixed(def.dec); const want = [].concat(sfOf(def) || []); return want.length ? sciSmall(w, want[want.length - 1]) : String(+w.toPrecision(6)); }
function cInput(k, short){ const c = S.calc, def = CALC[k]; const ok = c.ok[k]; if (TEST) ASEEN.add(k);
  const field = def.choice ? `<select class="num ${ok ? 'ok' : ''}" id="c_${k}" ${ok ? 'disabled' : ''}><option value="">choose…</option>${def.choice.map(o => `<option ${c.v[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
    : `<input class="num ${ok ? 'ok' : c.tried[k] ? 'no' : ''}" id="c_${k}" ${def.sci === false ? '' : 'data-sci="1"'} inputmode="decimal" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(c.v[k] || '')}" ${ok ? 'readonly' : c.tried[k] ? 'data-sel="1"' : ''}>`;
  const nm = esc(String(def.lab || '').replace(/<[^>]+>/g, ''));
  return `<div class="crow" id="row_${k}"><div><label for="c_${k}">${short || def.lab}${c.as[k] ? ' <i>(shown)</i>' : ''}</label>${!ok && !def.choice ? (def.sci !== false ? sciTools('c_' + k) : canNeg(def) ? negTool('c_' + k) : '') : ''}${field}</div>
  ${ok ? '<span class="ok-dot" role="img" aria-label="correct">✓</span>' : `<button class="btn primary" data-ck="${k}" aria-label="Check: ${nm}">✓</button><button class="btn hint" data-ch="${k}" aria-label="Hint: ${nm}">💡</button>`}
  <div class="cfb" id="f_${k}">${c.fb[k] || ''}${!ok && (c.tries[k] || 0) >= SHOW_AFTER ? `<button class="btn show" data-cs="${k}" style="margin-top:6px" aria-label="Show answer: ${nm}">👀 Show answer</button>` : ''}</div></div>`; }
function wireCalc(root){ wireSci(root);
  root.querySelectorAll('[data-ck]').forEach(b => b.onclick = () => calcAct(b.dataset.ck, 'check'));
  root.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => calcAct(b.dataset.ch, 'hint'));
  root.querySelectorAll('[data-cs]').forEach(b => b.onclick = () => calcAct(b.dataset.cs, 'show'));
  root.querySelectorAll('.crow input.num,.crow select.num').forEach(el => { el.oninput = el.onchange = () => { S.calc.v[el.id.slice(2)] = el.value; save(); };
    if (el.tagName === 'INPUT') el.onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); calcAct(el.id.slice(2), 'check', true); } };
    if (el.dataset.sel) selectOnFocus(el); }); }
/* a box holding a checked wrong answer selects its text when the student comes back to it, so the next try replaces the old one
   (typing after it gave "2.53.5", which could not be read and did not count as a try) */
function selectOnFocus(el){ const all = () => { try { el.setSelectionRange(0, el.value.length); } catch (_) {} };
  el.addEventListener('focus', () => { if (!el.dataset.sel) return; delete el.dataset.sel; all(); setTimeout(all, 0);
    const keep = e => { e.preventDefault(); el.removeEventListener('mouseup', keep); }; el.addEventListener('mouseup', keep); setTimeout(() => el.removeEventListener('mouseup', keep), 600); });
  el.addEventListener('input', () => { delete el.dataset.sel; }); }
/* anonymous practice stats for Dr. Dan's Game Stats page (shared/track.js, same as the CHEM 3B hub; sends only from itsdrdan.github.io,
   honors Do Not Track and Global Privacy Control). One record per answer box, the first time it resolves on this device. ver 'out1'
   outcome: pick 0 right on the first try, 1 right after a miss, 3 answer shown. One record per technique-summary row when the report
   station opens (item <lab>.tech.<n>, correct = ✅). No names, emails or typed answers are sent. */
const stationTitle = () => { const m = CFG.stations.find(x => x.id === S.station) || {}; return String(m.title || m.id || '').replace(/<[^>]+>/g, ''); };
function stat(k){ const c = S.calc; c.st = c.st || {}; if (c.st[k] || typeof window.ddTrack !== 'function') return; c.st[k] = 1; save();
  const shown = !!c.as[k], miss = (c.tries[k] || 0) > 0;
  try { window.ddTrack({game: 'chem3alabs', course: '3A', mode: CFG.id, topic: `${CFG.code} · ${stationTitle()}`, correct: !shown && !miss,
    item: (CFG.id + '.' + k).slice(0, 40), key: 0, ver: 'out1', pick: shown ? (miss ? 1 : 3) : (miss ? 1 : 0)}); } catch (e) {} }
/* technique rows: a lab's techList() returns [[ok, text, rowName?], ...]; rowName (the ✅ wording) keeps the topic the same for everyone */
function statTech(){ const T = typeof window.techList === 'function' ? (() => { try { return window.techList(); } catch (e) { return null; } })() : null;
  const rep = CFG.stations.find(x => x.id === 'report') || CFG.stations[CFG.stations.length - 1];
  if (!Array.isArray(T) || typeof window.ddTrack !== 'function' || (rep && rep.open && !rep.open())) return; const c = S.calc; c.st = c.st || {};   /* only a finished lab reports its technique */
  T.forEach((row, i) => { const key = 'tech.' + i; if (c.st[key] || !Array.isArray(row)) return; c.st[key] = 1;
    const name = String(row[2] || row[1] || '').replace(/<[^>]+>/g, '').slice(0, 80);
    try { window.ddTrack({game: 'chem3alabs', course: '3A', mode: CFG.id, topic: `${CFG.code} · Technique: ${name}`, correct: !!row[0], item: (CFG.id + '.' + key).slice(0, 40), key: 0, ver: 'out1', pick: row[0] ? 0 : 1}); } catch (e) {} });
  save(); }
function loadTrack(){ if (window.ddTrack || document.querySelector('script[data-ddtrack]')) return; const s = document.createElement('script');
  s.src = ME ? ME.replace(/lab\.js(\?.*)?$/, 'track.js?v=1') : HUB + 'shared/track.js?v=1'; s.defer = true; s.dataset.ddtrack = '1'; document.head.appendChild(s); }
function calcAct(k, what, fromKey){ const c = S.calc; const el = $('c_' + k); if (el) c.v[k] = el.value; const was = !!c.ok[k];
  if (what === 'check') checkKey(k);
  else if (what === 'hint'){ c.h[k] = (c.h[k] || 0) + 1; const H = CALC[k].hints ? CALC[k].hints() : ['Re-read the procedure and the References panel.']; c.fb[k] = `<div class="hintbox">${H.slice(0, c.h[k]).join('<br>')}${c.h[k] < H.length ? '<br><small>Tap 💡 again for the next step.</small>' : ''}</div>`; }
  else { const a = answerFor(k); if (!def0(k).choice && !isFinite(readNum(a).v)){ c.fb[k] = fb('One of your recorded numbers could not be read, so this answer cannot be worked out. Go back to that station and record it again (type only the number).', 'bad'); }
    else { c.v[k] = a; c.ok[k] = true; c.as[k] = true; c.fb[k] = fb(`👀 ${esc(c.v[k])}. Your report marks this “(shown)”.`, 'info'); } }
  save(); if (c.ok[k] && !was) stat(k); announce(c.fb[k]);   /* the one live region reads the feedback, including "Still stuck? Tap 👀 Show answer" */
  if (!!c.ok[k] !== was){ const y = scrollY; render(); scrollTo(0, y); const nx = fromKey && document.querySelector('#station .crow input.num:not([readonly])'); if (nx) nx.focus({preventScroll: true}); return; }
  const row = $('c_' + k).closest('.crow'); const tmp = document.createElement('div'); tmp.innerHTML = cInput(k); const nr = tmp.firstElementChild; row.replaceWith(nr); wireCalc(nr);
  if (fromKey){ const me = $('c_' + k); if (me) me.focus(); } }

/* ---------------- discussion questions ---------------- */
const wordCount = t => (String(t || '').trim().match(/\S+/g) || []).length;
/* an answer counts as done only when it covers at least half its key ideas (his call 2026-12-02: not just 15 characters).
   No one gets stuck: once 💡 Hint has named every idea the answer still lacks, length alone accepts it. */
const ideaNeed = q => Math.ceil(((q && q.ideas) || []).length / 2);
const ideaShort = (q, i) => { const a = S.ans[i] || '', ids = (q && q.ideas) || []; if (!ids.length) return 0;
  const rev = Array.isArray((S.ansHint || [])[i]) ? S.ansHint[i] : [], miss = ids.map(([, re], j) => re.test(a) ? -1 : j).filter(j => j >= 0);
  if (miss.every(j => rev.includes(j))) return 0; return Math.max(0, ideaNeed(q) - (ids.length - miss.length)); };
const ansDone = (q, i, min = 15) => (S.ans[i] || '').trim().length >= min && !ideaShort(q, i);
const discDone = (Q, min = 15) => Q.every((q, i) => ansDone(q, i, min));
function nearSample(i, Q){ const w = t => String(t || '').toLowerCase().replace(/<[^>]+>/g, ' ').replace(/[^a-z0-9.]+/g, ' ').trim().split(' ').filter(Boolean);
  const tri = a => { const o = new Set(); for (let k = 0; k + 2 < a.length; k++) o.add(a[k] + ' ' + a[k + 1] + ' ' + a[k + 2]); return o; };
  const A = tri(w(S.ans[i])), B = tri(w(Q[i].sample)); if (A.size < 5) return false; let n = 0; A.forEach(x => { if (B.has(x)) n++; }); return n / A.size >= 0.5; }
function discHTML(Q){ return Q.map((q, i) => { const a = S.ans[i] || ''; const hits = q.ideas.map(([l, re]) => [l, re.test(a)]);
  return `<div class="qbox"><label for="ans${i}"><b>${q.t ? esc(q.t) + (/[.?!]$/.test(q.t) ? ' ' : '. ') : ''}</b>${q.q} <small class="tip">(pasting is off)</small></label><textarea id="ans${i}">${esc(a)}</textarea>
  <ul class="ideas" id="ideas${i}">${ideasHTML(q, a, i)}</ul>
  <div class="btnrow"><button class="btn hint" data-qh="${i}">💡 Hint</button><span id="qs${i}" style="display:contents">${sampleBtn(i, q, hits)}</span></div><p class="tip" id="qsn${i}">${sampleNote(i, q, hits)}</p><div id="qfb${i}">${qHintHTML(i, q)}</div></div>`; }).join(''); }
/* 2026-12-02 (his call: "try not to give away answers if possible only hints if needed"): the idea list never names an idea the student
   has not written. Before typing it only says how many ideas the answer should cover. While typing, a covered idea shows "✅ <idea>"
   (it is already in their words) and each missing one shows "⬜ One more idea to find". The 💡 Hint button names the next missing idea,
   one per tap, without the part in parentheses (that part can hold a value). Reveals are saved (S.ansHint) and the report says how many. */
const nIdeas = n => `${n} key idea${n === 1 ? '' : 's'}`;
const ideasHTML = (q, a, i) => { const n = q.ideas.length, got = q.ideas.map(([, re]) => re.test(a)), k = got.filter(Boolean).length, typed = !!String(a || '').trim();
  const R = i == null ? [] : (Array.isArray((S.ansHint || [])[i]) ? S.ansHint[i] : []);   /* ideas named by 💡 Hint show in the list too (same as 1A and 3B) */
  return `<li class="ihead">Your answer should cover ${nIdeas(n)}${typed ? `: ${k} found so far.` : '.'}</li>`
    + (typed || R.length ? q.ideas.map(([l], j) => `<li>${got[j] ? '✅ ' + l : R.includes(j) ? '⬜ 💡 Think about: ' + esc(hintName(l)) : '⬜ One more idea to find'}</li>`).join('') : '')
    + (/human error/i.test(a) ? '<li>⚠️ Name what actually happened instead of “human error”.</li>' : ''); };
const hintName = l => String(l).replace(/<[^>]+>/g, '').replace(/\s*\([^)]*\)/g, '').trim();
const qHints = i => (S.ansHint = S.ansHint || [], S.ansHint[i] = Array.isArray(S.ansHint[i]) ? S.ansHint[i] : []);
function qHintHTML(i, q, extra){ const R = (Array.isArray((S.ansHint || [])[i]) ? S.ansHint[i] : []).filter(j => q.ideas[j]);
  if (!R.length && !extra) return '';
  return `<div class="hintbox">${q.hint ? q.hint + '<br>' : ''}${R.map(j => `💡 Think about: ${esc(hintName(q.ideas[j][0]))}`).join('<br>')}${extra ? (R.length || q.hint ? '<br>' : '') + extra : ''}</div>`; }
/* one tap: name the next idea that is neither in the answer nor named yet */
function qHintTap(i, q){ const R = qHints(i), a = S.ans[i] || ''; const j = q.ideas.findIndex(([, re], j) => !R.includes(j) && !re.test(a));
  if (j < 0) return qHintHTML(i, q, '<small>Every key idea is already in your answer or named here.</small>');
  R.push(j); save(); const left = q.ideas.some(([, re], m) => !R.includes(m) && !re.test(a));
  return qHintHTML(i, q, left ? '<small>Tap 💡 again for another idea.</small>' : ''); }
const sampleOpen = (i, q, hits) => !!(S.ansAssist[i] || wordCount(S.ans[i]) >= SAMPLE_WORDS || hits.every(h => h[1]));
const sampleBtn = (i, q, hits) => sampleOpen(i, q, hits) ? `<button class="btn show" data-qs="${i}">👀 Sample answer</button>` : '';
const sampleNote = (i, q, hits) => { const a = String(S.ans[i] || '').trim(), n = ideaNeed(q);
  return (a && a.length < 15 ? '✍️ Write a little more to finish this answer. ' : a && ideaShort(q, i) ? `✍️ Cover at least ${n} key idea${n === 1 ? '' : 's'} to finish this answer. 💡 Hint can help. ` : '')
    + (sampleOpen(i, q, hits) ? '' : `👀 A sample answer opens after you write your own (${SAMPLE_WORDS}+ words).`); };
function wireDisc(root, Q, onChange){ if (TEST) AQ = Q;
  Q.forEach((q, i) => { const ta = $('ans' + i); if (!ta) return;
    ta.onpaste = e => { e.preventDefault(); toast('Pasting is off here. Type your answer in your own words.'); }; ta.ondrop = e => e.preventDefault();
    ta.oninput = () => { S.ans[i] = ta.value; save(); const a = S.ans[i]; const hits = q.ideas.map(([l, re]) => [l, re.test(a)]);
      const was = !!$('qs' + i).firstElementChild;
      $('ideas' + i).innerHTML = ideasHTML(q, a, i); $('qs' + i).innerHTML = sampleBtn(i, q, hits); $('qsn' + i).innerHTML = sampleNote(i, q, hits); wireSample(); if (onChange) onChange(); stationsNav();
      if (!was && $('qs' + i).firstElementChild) announce('👀 Sample answer is open now.'); }; });
  root.querySelectorAll('[data-qh]').forEach(b => b.onclick = () => { const i = +b.dataset.qh, h = qHintTap(i, Q[i]); $('qfb' + i).innerHTML = h; announce(h); const ta = $('ans' + i); if (ta && ta.value.trim()) ta.oninput(); else $('ideas' + i).innerHTML = ideasHTML(Q[i], S.ans[i] || '', i); });
  function wireSample(){ root.querySelectorAll('[data-qs]').forEach(b => b.onclick = () => { const i = +b.dataset.qs; S.ansAssist[i] = 1; save();
    const h = fb('<b>Sample answer.</b> Read it, then write your own version. Your report says you viewed it, and flags answers that match it.<br>' + esc(Q[i].sample), 'info');
    $('qfb' + i).innerHTML = '<div class="nocopy" oncopy="return false">' + h + '</div>'; announce(h); }); }
  wireSample(); }

/* ---------------- balance ---------------- */
/* Lab.balanceHTML(b) / Lab.wireBalance(b): b = {id, type:'ana'|'top', label, item:()=>grams on the pan, extra:()=>offset (e.g. a warm object reads light),
   onPan:bool (kept in b), onRecord:(raw,value)=>void}. The display jitters (more with the doors open); the typed value must match the display. */
const BAL = {};
function balState(b){ return BAL[b.id] = BAL[b.id] || {on: false, tare: 0, doors: b.type === 'ana' ? 'open' : 'none', recent: []}; }
/* what the balance display shows right now (for drawing the same number on the scene's balance); '' if that balance was never shown */
function balanceShown(id){ const B = BAL[id]; if (!B || !B.cfg) return ''; return balText(B.cfg); }
function balValue(b){ const B = balState(b); let v = (B.on ? b.item() + (b.extra ? b.extra() : 0) : 0) - B.tare; /* extra (a warm object reads light) only while it is on the pan */
  if (b.type === 'ana') v += (B.doors === 'open' ? 0.0005 : 0.00004) * (Math.random() * 2 - 1); return v; }
function balText(b){ let v = balValue(b); if (Math.abs(v) < (b.type === 'ana' ? 0.00005 : 0.005)) v = 0; const cap = b.type === 'ana' ? 210 : 1500; if (v > cap) return 'OL'; return b.type === 'ana' ? v.toFixed(4) : v.toFixed(2); }
function balanceHTML(b){ const B = balState(b), ana = b.type === 'ana'; B.cfg = b;
  return `<div class="panel" id="bal_${b.id}"><h3>${ana ? '⚖️ Analytical balance (0.0001 g)' : '⚖️ Top-loading balance (0.01 g)'}</h3>
  <div class="readout" id="br_${b.id}" aria-live="off">${balText(b)} g</div>
  <div class="status">${ana ? `<span class="pill ${B.doors === 'closed' ? 'ok' : 'warn'}">${B.doors === 'closed' ? 'Doors closed' : 'Doors open'}</span>` : ''}<span class="pill">${B.on ? esc(b.onLabel || 'Item on the pan') : 'Pan empty'}</span></div>
  <div class="btnrow"><button class="btn" data-bz="${b.id}">Tare (zero)</button>${ana ? `<button class="btn" data-bd="${b.id}">${B.doors === 'closed' ? 'Open doors' : 'Close doors'}</button>` : ''}<button class="btn" data-bp="${b.id}">${B.on ? 'Take it off' : esc(b.putLabel || 'Put it on the pan')}</button></div>
  <div class="inline" style="margin-top:8px"><div><label class="f" for="bi_${b.id}">📝 ${esc(b.label)} (g)</label><input class="num" id="bi_${b.id}" inputmode="decimal" autocomplete="off" placeholder="${ana ? 'all 4 decimals' : '2 decimals'}"></div><button class="btn primary" data-br="${b.id}">Record</button></div>
  <div id="bf_${b.id}"></div></div>`; }
const BALS = [];
function wireBalance(b, rerender){ const B = balState(b); BALS.splice(0, BALS.length, ...BALS.filter(x => x.id !== b.id)); BALS.push(b);
  const msg = (h, k) => { const el = $('bf_' + b.id); if (el) el.innerHTML = fb(h, k); announce(h); };
  const zb = document.querySelector(`[data-bz="${b.id}"]`); if (zb) zb.onclick = () => { B.tare = B.on ? b.item() + (b.extra ? b.extra() : 0) : 0; B.recent = []; B.lastEmpty = null; B.zeroAtPut = null; B.zeroed = !B.on; if (B.on && b.tareWarn !== false) note(`${b.label}: the balance was tared with the item on the pan.`); rerender();
    if (!B.on && b.type === 'ana' && B.doors === 'open') msg('Tared. With the doors open, air moves the last digit.', 'info'); };   /* 2026-12-02: the Tare button looked broken when the open-door jitter never showed 0.0000 */
  const db = document.querySelector(`[data-bd="${b.id}"]`); if (db) db.onclick = () => { B.doors = B.doors === 'closed' ? 'open' : 'closed'; B.recent = []; rerender(); };
  const pb = document.querySelector(`[data-bp="${b.id}"]`); if (pb) pb.onclick = () => { if (!B.on) B.zeroAtPut = B.zeroed ? null : B.lastEmpty || null;   /* tared on the empty pan: zeroed, whatever the open-door jitter showed next */ B.on = !B.on; B.recent = []; rerender(); if (B.on && b.type === 'ana' && B.doors === 'open') msg('The last digit keeps changing.', 'info'); };
  const rb = document.querySelector(`[data-br="${b.id}"]`); if (rb) rb.onclick = () => { const raw = $('bi_' + b.id).value.trim(), r = readNum(raw);
    if (!B.on && !b.allowEmpty) return msg('Put it on the pan first.', 'bad');
    if (balText(b) === 'OL') return msg('<b>OL</b> means overload: too heavy for this balance.', 'bad');
    if (isNaN(r.v)) return msg(r.msg, 'bad');
    const need = b.type === 'ana' ? 4 : 2; if (decs(r) !== need) return msg(`Write down every digit the balance shows: <b>${need} decimal places</b>.`, 'bad');
    const lo = Math.min(...B.recent) - 0.00015, hi = Math.max(...B.recent) + 0.00015;
    if (!B.recent.length || r.v < lo || r.v > hi) return msg('That is not what the balance shows. Copy the display exactly.', 'bad');
    const z = B.zeroAtPut && +B.zeroAtPut !== 0 ? B.zeroAtPut : null; /* the empty pan read this (not 0) when the item went on: not zeroed first */
    /* 2026-12-02 student-eye review: pass the cleaned digits, so a typed unit ("16.8304 g") never reaches the lab's data */
    b.onRecord(r.sci ? r.clean : r.mant, r.v, {doors: B.doors, tared: Math.abs(B.tare) < 1e-9 || B.tare !== 0, zero: z}); };
  const inp = $('bi_' + b.id); if (inp) inp.onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); rb.click(); } }; }
setInterval(() => { BALS.forEach(b => { const el = $('br_' + b.id); if (!el) return; const t = balText(b); el.textContent = t + (t === 'OL' ? '' : ' g'); document.querySelectorAll(`[data-lcd="${b.id}"]`).forEach(x => { x.textContent = t; }); const B = balState(b); if (!B.on) B.lastEmpty = t; if (t !== 'OL'){ B.recent.push(+t); if (B.recent.length > 12) B.recent.shift(); } }); }, 600);
const balanceState = id => BAL[id];

/* ---------------- eye height (parallax) ---------------- */
/* Eye height e runs from −2 (well above) through 0 (level) to +2 (well below), in steps of 0.25. Every view that depends on where the
   eye is draws an eye on a rail at the right; the student drags it (or uses the arrow keys or the Raise / Lower buttons). */
let eye = 0;
const EYES = [-2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2]; /* random starting heights: never level */
const snapEye = e => { e = Math.round(clamp(+e || 0, -2, 2) * 4) / 4; return e === 0 ? 0 : e; };
function eyeText(e, what = 'the liquid'){ if (!e) return 'level with ' + what; const a = Math.abs(e);
  return `${a <= 0.5 ? 'a little ' : a >= 1.5 ? 'well ' : ''}${e < 0 ? 'above' : 'below'} ${what}`; }
const eyeIcon = (x, y) => `<g transform="translate(${x} ${y.toFixed(1)})"><path d="M-15 0 Q0 -11 15 0 Q0 11 -15 0Z" fill="#fff" stroke="#1e293b" stroke-width="1.7"/><circle r="5.6" fill="#2f6690"/><circle r="2.5" fill="#0b1220"/><circle cx="-1.8" cy="-1.9" r="1.2" fill="#fff"/></g>`;
const eyeRail = (x, H) => `<line x1="${x}" x2="${x}" y1="10" y2="${H - 10}" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round"/><path d="M${x - 6} 18 L${x} 8 L${x + 6} 18 M${x - 6} ${H - 18} L${x} ${H - 8} L${x + 6} ${H - 18}" stroke="#94a3b8" stroke-width="2" fill="none" stroke-linecap="round"/>`;
const sight = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1.toFixed(1)}" x2="${x2}" y2="${y2.toFixed(1)}" stroke="#2f7fc1" stroke-width="1.5" stroke-dasharray="6 4" opacity=".9"/>`;
/* points along the front (f = 1) or back (f = −1) half of a ring of half-width rx centred on cx, sagging by dS at the middle */
const ringPath = (cx, rx, yy, dS, x1, x2, f = 1) => { if (!dS) return `M${x1} ${yy.toFixed(2)} H${x2}`; let p = '';
  for (let x = x1, i = 0; ; x = Math.min(x2, x + 3), i++){ const u = (x - cx) / rx; p += `${i ? 'L' : 'M'}${x.toFixed(1)} ${(yy + f * dS * Math.sqrt(Math.max(0, 1 - u * u))).toFixed(2)}`; if (x >= x2) break; }
  return p; };
function eyeBoxHTML(svg, e, words, railPct, aspect){ return `<div class="eyebox" style="width:min(100%,max(${(40 * aspect).toFixed(1)}vh,260px))"><div id="eyeSvg">${svg}</div><div class="eyetrack" id="eyeTrk" role="slider" tabindex="0" aria-label="Eye height (drag, or use the arrow keys)" aria-orientation="vertical" aria-valuemin="-8" aria-valuemax="8" aria-valuenow="${-e * 4}" aria-valuetext="${esc(eyeStep(e) + ' ' + words(e))}" style="width:${railPct}%"></div></div>`; }
/* g = {get, set(e), draw() -> svg, H (viewBox height), yc (eye-level y), ep (viewBox units per eye step), words(e) -> neutral text, after(e)} */
function wireEyeBox(g){ const trk = $('eyeTrk'); if (!trk) return;
  const upd = v => { v = snapEye(v); if (v === g.get()) return; g.set(v); $('eyeSvg').innerHTML = g.draw(); trk.setAttribute('aria-valuenow', String(-v * 4)); trk.setAttribute('aria-valuetext', eyeStep(v) + ' ' + g.words(v)); if (g.after) g.after(v); };
  const fromY = cy => { const r = trk.getBoundingClientRect(); return ((cy - r.top) / r.height * g.H - g.yc) / g.ep; };
  let drag = false;
  trk.addEventListener('touchstart', ev => { if (ev.cancelable) ev.preventDefault(); }, {passive: false});
  trk.addEventListener('pointerdown', ev => { if (ev.button > 0) return; ev.preventDefault(); drag = true; try { trk.setPointerCapture(ev.pointerId); } catch (_) {} trk.focus({preventScroll: true}); upd(fromY(ev.clientY)); });
  trk.addEventListener('pointermove', ev => { if (drag) upd(fromY(ev.clientY)); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => trk.addEventListener(t, () => { drag = false; }));
  trk.addEventListener('keydown', ev => { const st = {ArrowUp: -0.25, ArrowRight: -0.25, ArrowDown: 0.25, ArrowLeft: 0.25, PageUp: -1, PageDown: 1}[ev.key];
    if (st != null){ ev.preventDefault(); upd(g.get() + st); } else if (ev.key === 'Home'){ ev.preventDefault(); upd(-2); } else if (ev.key === 'End'){ ev.preventDefault(); upd(2); } });
  return upd; }
const eyeBtns = () => `<button class="btn" id="eyeUp"><span aria-hidden="true">▲ </span>Raise eye</button><button class="btn" id="eyeDn"><span aria-hidden="true">▼ </span>Lower eye</button>`;
function wireEyeBtns(upd, get){ const u = $('eyeUp'), d = $('eyeDn'); if (u) u.onclick = () => upd((Math.ceil(get() * 2 - 1e-9) - 1) / 2); if (d) d.onclick = () => upd((Math.floor(get() * 2 + 1e-9) + 1) / 2); }

/* ---------------- scale reader (graduated cylinder, buret, thermometer) ---------------- */
/* Lab.readScale({title, value, unit, minor (value of the smallest line), every (label every N units), dec (decimals to record),
   down:true for burets (numbers increase downward), tint:'#hex' liquid color, flat:true for thermometers, barOption, eye, tol}, (raw, v, info)=>{})
   Perspective: the lines that wrap around the glass are rings. Seen from above or below they open into ellipses and their front half
   sags (or lifts) by 0.35 of a line spacing per eye step, so the meniscus (which sits at its true height) reads high or low against
   the front of the scale: exactly value + eye × minor × 0.35 (× −1 unless down). Level eye: flat lines, true reading. */
const SC = {px: 30, W: 320, rail: 272, ep: 70};
/* Neutral words for a scale reading, as seen from eye height e: the shape of the lines and where the liquid (or column) looks to sit
   between two marks, in tenths of the gap. No verdict ("level", "good") and no recorded value: the student still writes the digits. */
const TENTHS = ['', 'one tenth', 'two tenths', 'three tenths', 'four tenths', 'halfway', 'six tenths', 'seven tenths', 'eight tenths', 'nine tenths'];
const markTxt = (v, o) => { const d = Math.max(0, -Math.floor(Math.log10(o.minor) + 1e-9)); return (+v).toFixed(d); };
function ringWords(e, flat){ if (flat) return !e ? 'The sight line from the eye runs straight across to the top of the column.' : `The sight line from the eye slopes ${e < 0 ? 'down' : 'up'}${Math.abs(e) >= 1.5 ? ' steeply' : Math.abs(e) <= 0.5 ? ' a little' : ''} to the top of the column.`;
  if (!e) return 'The lines on the glass look like single flat lines.';
  return `The lines on the glass look like ${Math.abs(e) <= 0.5 ? 'thin' : Math.abs(e) >= 1.5 ? 'wide' : ''} ovals. The front of each line curves ${e < 0 ? 'below' : 'above'} its back.`.replace('  ', ' '); }
function posWords(app, o){ const m = o.minor; let n = Math.floor(app / m + 1e-9), t = Math.round((app / m - n) * 10); if (t === 10){ n++; t = 0; }
  const lo = n * m, hi = (n + 1) * m, what = o.flat ? 'The top of the column' : 'The bottom of the curved surface', u = o.unit ? ' ' + o.unit : '';
  if (!t) return `${what} looks to sit on the ${markTxt(lo, o)}${u} mark.`;
  const [a, z] = o.down ? [lo, hi] : [lo, hi];   /* name the lower number first on every scale */
  return `${what} looks between the ${markTxt(a, o)} and ${markTxt(z, o)}${u} marks, ${t === 5 ? 'about halfway' : 'about ' + TENTHS[t] + ' of the way from ' + markTxt(a, o) + ' to ' + markTxt(z, o)}.`; }
const scaleWords = (o, e) => ringWords(e, o.flat) + ' ' + posWords(o.value + e * o.minor * 0.35 * (o.down ? 1 : -1), o);
const eyeStep = e => `Eye height ${Math.round((e + 2) * 4) + 1} of 17 (1 is the top).`;
function scaleGeom(o){ const span = o.minor * 12, lo = Math.floor((o.value - span / 2) / o.minor) * o.minor, hi = lo + span, top = 18, H = top * 2 + (hi - lo) / o.minor * SC.px;
  const y = v => o.down ? top + (v - lo) / o.minor * SC.px : top + (hi - v) / o.minor * SC.px; return {lo, hi, H, y}; }
function scaleSVG(o, e){ e = e == null ? eye : e; const {lo, hi, H, y} = scaleGeom(o), px = SC.px, down = !!o.down;
  const dS = -e * 0.35 * px;                              /* sag of a ring's front half at the middle (viewBox units) */
  const off = e * o.minor * 0.35 * (down ? 1 : -1);        /* = the apparent shift of the reading */
  const yt = y(o.value), ylF = y(o.value + off);           /* true level; flat scales draw the column where it appears */
  const A = Art.kit(); let b = `<rect x="90" y="0" width="100" height="${H}" fill="${o.flat ? '#fbfaf7' : '#f6fafd'}"/>`;
  const n0 = Math.round(lo / o.minor), n1 = Math.round(hi / o.minor), lines = [];
  for (let k = n0; k <= n1; k++){ const v = +(k * o.minor).toFixed(6), major = Math.abs(v / o.every - Math.round(v / o.every)) < 1e-6, mid = !major && o.mid && Math.abs(v / o.mid - Math.round(v / o.mid)) < 1e-6; lines.push({v, yy: y(v), major, mid}); }
  if (o.flat){ const t = o.tint || '#dc2626'; b += `<rect x="124" y="0" width="32" height="${H}" fill="#fff" opacity=".9"/><rect x="128" y="${ylF}" width="24" height="${H - ylF}" fill="${A.liq(t)}"/><line x1="128" x2="152" y1="${ylF}" y2="${ylF}" stroke="${Art.dark(t, .45)}" stroke-width="2"/>`; }
  else { const lt = o.tint || '#cfe8ff', pale = /^#[c-f][0-9a-f][c-f][0-9a-f][c-f][0-9a-f]$/i.test(lt); /* very pale water: deepen it a little so liquid and air read apart */
   if (dS) lines.forEach(l => { if (l.major) b += `<path d="${ringPath(140, 50, l.yy, dS, 90, 190, -1)}" stroke="#111" stroke-width="1.3" fill="none" opacity=".32" stroke-dasharray="3 3"/>`; }); /* back halves, seen through the glass */
   b += A.liquid({xL: 90, xR: 190, y: yt, yb: H + 1, c: pale ? Art.mix(lt, '#60a5fa', .35) : lt, d: 9, op: .8, stroke: '#1e293b', sw: 2.4});
   if (dS) b += `<ellipse cx="140" cy="${(yt - 4).toFixed(1)}" rx="50" ry="${Math.abs(dS).toFixed(1)}" fill="#fff" opacity=".28" stroke="#1e293b" stroke-width=".8" stroke-opacity=".35"/>`; /* the liquid surface seen as a disc */
   if (o.blackBar) b += `<rect x="90" y="${yt + 6}" width="100" height="16" fill="#111" opacity=".85"/>`; }
  b += `<rect x="90" y="-1" width="100" height="${H + 2}" fill="${A.glassFill()}" stroke="#7c93a6" stroke-width="1.2"/>` + A.hl(95, 2, H - 2, 5, .75) + A.hl(181, 6, H - 6, 2, .5);
  if (!o.flat) b += `<path d="M90 ${yt - 9} Q140 ${yt + 9} 190 ${yt - 9}" stroke="#1e293b" stroke-width="2.4" fill="none"/>`;
  let s = `<svg class="zoom" viewBox="0 0 ${SC.W} ${H}" role="img" aria-label="${esc('Close-up of the scale. ' + scaleWords(o, e))}">${b}`;
  lines.forEach(({v, yy, major, mid}) => { const f = o.flat ? 0 : dS;
    if (major) s += `<path d="${o.flat ? `M90 ${yy} H190` : ringPath(140, 50, yy, f, 90, 190)}" stroke="#111" stroke-width="2.2" fill="none"/>`;
    else if (o.flat) s += `<line x1="90" x2="${mid ? 140 : 118}" y1="${yy}" y2="${yy}" stroke="#111" stroke-width="1.3"/>`;
    else s += `<path d="${ringPath(140, 50, yy, f, mid ? 112 : 122, mid ? 168 : 158)}" stroke="#111" stroke-width="1.3" fill="none"/>`;
    if (major && v >= (o.min ?? -1e9)) s += `<text x="80" y="${yy + 6}" text-anchor="end" font-size="18" font-weight="700" fill="#111">${+v.toFixed(4)}</text>`; });
  const yE = clamp(yt + e * SC.ep, 14, H - 14);
  s += eyeRail(SC.rail, H) + sight(SC.rail - 16, yE, o.flat ? 152 : 190, o.flat ? ylF : yt) + eyeIcon(SC.rail, yE);
  return s + `<text x="198" y="16" font-size="13" font-weight="600" fill="#475569">${esc(o.unit || '')}</text>${A.defs()}</svg>`; }
/* an eye-level scale view for any page (the reading trainer): host element, o as for readScale, onEye(e) */
function eyeScale(host, o, onEye){ let e = o.eye != null ? snapEye(o.eye) : pick(EYES); const G = scaleGeom(o), words = v => ringWords(v, o.flat);
  host.innerHTML = eyeBoxHTML(scaleSVG(o, e), e, words, (SC.W - SC.rail + 26) / SC.W * 100, SC.W / G.H) + `<div class="eye">${eyeBtns()}</div>`;
  const upd = wireEyeBox({get: () => e, set: v => { e = v; }, draw: () => scaleSVG(o, e), H: G.H, yc: G.y(o.value), ep: SC.ep, words, after: v => { if (onEye) onEye(v); }});
  wireEyeBtns(upd, () => e); return {get eye(){ return e; }, words: () => scaleWords(o, e)}; }
/* Lab.readScale: the student moves the eye, reads the scale and records it. Any number on the visible part of the scale with the right
   number of decimals is accepted and kept: done(raw, v, {eye, parallax, misread, off}). A misread is noted for the report (Lab detective
   material), never refused. 🗣 Describe it in words gives the neutral position words (logged). */
function readScale(o, done){ eye = o.eye != null ? snapEye(o.eye) : pick(EYES); const G = scaleGeom(o), words = v => ringWords(v, o.flat);
  const title = o.title || 'Read the scale', key = 'scale: ' + title; if (TEST) ADLG = {kind: 'scale', o};
  const row = () => `${eyeBtns()}${o.barOption ? `<button class="btn" id="bbar" aria-pressed="${!!o.blackBar}">${o.blackBar ? 'Remove' : 'Hold'} black card</button>` : ''}`;
  openDlg(`<h3 style="margin-top:0">🔍 ${esc(title)}</h3><p class="tip">${o.flat ? 'Move the eye 👁 until it is level with the top of the liquid column. Then read where the column ends.' : 'Move the eye 👁 until it is level with the liquid. Then the lines on the glass look flat. Read the <b>bottom of the curved surface</b>.'} Estimate one digit past the smallest line. Record <b>${o.dec} decimal place${o.dec === 1 ? '' : 's'}</b>.${o.flat ? '' : o.down ? ' On a buret the numbers get bigger going down.' : ' On this scale the numbers get bigger going up.'}</p>
   <div class="inline"><div><label class="f" for="rdIn">📝 Reading (${esc(o.unit)})</label>${G.lo < 0 ? negTool('rdIn') : ''}<input id="rdIn" class="num" inputmode="decimal" enterkeyhint="done" autocomplete="off" aria-describedby="rdMsg"></div><button class="btn primary" id="rdRec">Record</button></div><div id="rdMsg"></div>
   ${eyeBoxHTML(scaleSVG(o), eye, words, (SC.W - SC.rail + 26) / SC.W * 100, SC.W / G.H)}
   <div class="eye" id="eyeRow">${row()}</div><div id="rdWords"></div><div class="btnrow">${descBtn(key)}<button class="btn" id="dlgX">Close</button></div>`);
  const upd = wireEyeBox({get: () => eye, set: v => { eye = v; }, draw: () => scaleSVG(o), H: G.H, yc: G.y(o.value), ep: SC.ep, words, after: () => { $('rdWords').innerHTML = ''; }}); wireSci($('dlgBody'));
  const wire = () => { wireEyeBtns(upd, () => eye); const bb = $('bbar'); if (bb) bb.onclick = () => { o.blackBar = !o.blackBar; $('eyeSvg').innerHTML = scaleSVG(o); $('eyeRow').innerHTML = row(); wire(); $('bbar').focus(); }; }; wire();
  document.querySelector('#dlgBody [data-desc]').onclick = () => { const t = scaleWords(o, eye); $('rdWords').innerHTML = fb('🗣 ' + esc(t), 'info'); described(key, t); };
  $('rdIn').onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); $('rdRec').click(); } };
  $('rdRec').onclick = () => { const raw = $('rdIn').value.trim(), m = t => { $('rdMsg').innerHTML = fb(t, 'bad'); $('rdIn').setAttribute('aria-invalid', 'true'); announce(t); };
    const r = readNum(raw); if (isNaN(r.v) || r.sci) return m(isNaN(r.v) ? r.msg : 'Type the reading as a plain number.');   /* "22.8 °C" or "1.47 mL" is fine: the unit is stripped */
    if (decs(r) !== o.dec) return m(`Record <b>${o.dec} decimal place${o.dec === 1 ? '' : 's'}</b>: one digit past the smallest line (${o.minor} ${esc(o.unit)}).`);
    if (r.v < G.lo - o.minor * 0.5 || r.v > G.hi + o.minor * 0.5) return m(`That number is not on the part of the scale you can see (${markTxt(G.lo, o)} to ${markTxt(G.hi, o)} ${esc(o.unit)}). Find the numbered lines near the liquid.`);
    const tol = o.tol != null ? o.tol : o.minor * 0.3, app = o.value + eye * o.minor * 0.35 * (o.down ? 1 : -1);
    const misread = Math.abs(r.v - o.value) > tol && Math.abs(r.v - app) > tol, par = !misread && eye !== 0 && Math.abs(r.v - o.value) > tol * 0.45;
    if (misread) note(`${title}: recorded ${r.mant} ${o.unit}, but the scale read about ${o.value.toFixed(o.dec)} ${o.unit} (a misread).`);
    closeDlg(); done(r.mant, r.v, {parallax: par, eye, misread, off: +(r.v - o.value).toFixed(6)}); }; }
/* where a reading appears from eye height e (for checks and self-tests) */
const apparent = (o, e) => o.value + e * o.minor * 0.35 * (o.down ? 1 : -1);

/* ---------------- press and hold ---------------- */
/* Lab.hold(button, {start(), tick(dt seconds), stop()}): pointer, touch and keyboard (Space/Enter) press-and-hold.
   touchstart is cancelled ({passive:false}) so iOS does not start its long-press gesture, which otherwise eats the next tap. */
let HOLD = null;
const HOLD_MIN = 300;   /* ms: a quick tap is still a short burst (an iPhone tap can end before the first tick) */
function stopHold(force){ if (!HOLD) return; const H0 = HOLD, left = HOLD_MIN - (performance.now() - H0.t0);
  if (force !== true && left > 0){ if (!H0.ending){ H0.ending = true; setTimeout(() => { if (HOLD === H0) stopHold(true); }, left); } return; }
  HOLD = null; clearInterval(H0.id); H0.btn.setAttribute('aria-pressed', 'false'); if (H0.h.stop) H0.h.stop(); }
function hold(btn, h){ if (!btn) return;
  const start = () => { if (HOLD || btn.disabled) return; btn.setAttribute('aria-pressed', 'true'); if (h.start) h.start();
    const H0 = HOLD = {btn, h, last: performance.now(), t0: performance.now(), id: 0}; H0.id = setInterval(() => { const t = performance.now(), dt = Math.min(0.2, (t - H0.last) / 1000); H0.last = t; h.tick(dt); }, 50); };
  btn.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, {passive: false});
  btn.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (_) {} start(); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => btn.addEventListener(t, stopHold));
  btn.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); if (!e.repeat) start(); } });
  btn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); stopHold(); } });
  btn.addEventListener('blur', () => stopHold(true)); btn.addEventListener('contextmenu', e => e.preventDefault());
  btn.addEventListener('pointerdown', () => { btn._pd = performance.now(); }, true);
  btn.onclick = e => { e.preventDefault(); if (HOLD || btn.disabled || performance.now() - (btn._pd || -1e9) < 1500) return; start(); setTimeout(stopHold, 300); }; }   /* a plain click (screen reader, Voice Control, Switch Control) = a 0.3 s hold */
window.addEventListener('blur', () => stopHold(true)); document.addEventListener('visibilitychange', () => { if (document.hidden) stopHold(true); });
const reduceMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

/* ---------------- hands-on scene layer ---------------- */
/* Lab.scene(sceneEl, items): makes things in a bench picture tappable, draggable and press-and-hold, for mouse and touch.
   Each item drives a control that already exists in the step panel, so the keyboard and screen-reader path is always those buttons
   (the overlay is aria-hidden) and the lab logic is not duplicated. Coordinates are in the picture's viewBox units.
   item = {box: [x, y, w, h], label, tap: '#btn', hold: '#holdBtn', drag: [{to: [x, y, w, h], btn: '#btn', label}], move: 'svg selector'}
   An item shows only while one of its controls exists and is enabled; it pulses when that control is the highlighted next step. */
const SCN = new WeakMap();
const ctl1 = sel => { const b = document.querySelector('#station ' + sel); return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && b.offsetParent !== null ? b : null; };
const ctlOf = sel => { if (!sel) return null; if (Array.isArray(sel)){ const c = sel.map(ctl1).filter(Boolean); return c.find(b => b.classList.contains('go')) || (c.length === 1 ? c[0] : null); } return ctl1(sel); };   /* a list: the highlighted one, or the only one; never a guess between choices */
function scene(el, items){ if (!el) return; let st = SCN.get(el); if (!st){ st = {items: []}; SCN.set(el, st);
    new MutationObserver(() => { if (!el.isConnected) return; if (!el.querySelector(':scope > .hotl')) draw(el); else place(el); }).observe(el, {childList: true});
    if (window.ResizeObserver) new ResizeObserver(() => place(el)).observe(el); }
  st.items = items || []; draw(el); }
function vbMap(el){ const svg = el.querySelector(':scope > svg'); if (!svg || !svg.viewBox || !svg.viewBox.baseVal) return null; const vb = svg.viewBox.baseVal, R = svg.getBoundingClientRect(), E = el.getBoundingClientRect();
  const k = Math.min(R.width / vb.width, R.height / vb.height), ox = R.left - E.left + (R.width - vb.width * k) / 2, oy = R.top - E.top + (R.height - vb.height * k) / 2;
  return (x, y) => [ox + (x - vb.x) * k, oy + (y - vb.y) * k]; }
function draw(el){ const st = SCN.get(el); if (!st) return; let L0 = el.querySelector(':scope > .hotl'); if (L0) L0.remove();
  L0 = document.createElement('div'); L0.className = 'hotl'; L0.setAttribute('aria-hidden', 'true'); el.appendChild(L0);
  const svg = el.querySelector(':scope > svg'); st.auto = svg ? [...svg.querySelectorAll('[data-tap],[data-hold]')].map(e => ({el: e, label: e.dataset.label || '', tap: e.dataset.tap && e.dataset.tap.includes(',') ? e.dataset.tap.split(',') : e.dataset.tap, hold: e.dataset.hold, below: e.dataset.below === '1', quiet: e.dataset.quiet === '1'})) : [];   /* a comma list: the highlighted one, as for a list */
  st.items.concat(st.auto).forEach((it, i) => { const d = document.createElement('div'); d.className = 'hot'; d.dataset.i = i; d.innerHTML = `<span class="hotlab">${esc(it.label || '')}</span>`; L0.appendChild(d); wireHot(el, d, it); });
  place(el); }
function place(el){ const st = SCN.get(el), L0 = el.querySelector(':scope > .hotl'); if (!st || !L0) return; const m = vbMap(el); if (!m) return;
  const all = st.items.concat(st.auto || []), E = el.getBoundingClientRect();
  L0.querySelectorAll('.hot').forEach(d => { const it = all[+d.dataset.i]; let a, b;
    if (it.el){ const q = it.el.getBoundingClientRect(); a = [q.left - E.left, q.top - E.top]; b = [q.right - E.left, q.bottom - E.top]; } else { const [x, y, w, h] = it.box; a = m(x, y); b = m(x + w, y + h); }
    const tap = ctlOf(it.tap), hld = ctlOf(it.hold), drags = (it.drag || []).filter(t => ctlOf(t.btn));
    const live = !!(tap || hld || drags.length); d.hidden = !live;
    d.classList.toggle('go', !!((tap && tap.classList.contains('go')) || (hld && hld.classList.contains('go')) || drags.some(t => ctlOf(t.btn).classList.contains('go'))));
    d.classList.toggle('dragx', !!drags.length);
    d.classList.toggle('below', !!it.below || a[1] < 44);

    d.classList.toggle('quiet', !!it.quiet);   /* a large area: no pulse or outline until hovered */   /* near the top of the picture: put the label under it */
    Object.assign(d.style, {left: a[0] + 'px', top: a[1] + 'px', width: Math.max(28, b[0] - a[0]) + 'px', height: Math.max(28, b[1] - a[1]) + 'px'});
    const hint = drags.length ? `Drag to ${drags.map(t => t.label).join(' or ')}` : hld ? 'Press and hold' : tap ? (it.verb || 'Tap') : '';
    const lb = d.querySelector('.hotlab'); lb.textContent = (it.label ? it.label + ': ' : '') + hint; lb.style.marginLeft = '';
    /* keep the label inside the picture: measure it and nudge it back in */
    const SE = el.getBoundingClientRect(), LR = lb.getBoundingClientRect(); if (!d.hidden && LR.width){ const over = LR.left < SE.left + 4 ? SE.left + 4 - LR.left : LR.right > SE.right - 4 ? SE.right - 4 - LR.right : 0; if (over) lb.style.marginLeft = over + 'px'; } }); }
function wireHot(el, d, it){ let drag = null, holding = null;
  const zones = () => { const m = vbMap(el); return (it.drag || []).map(t => { const b = ctlOf(t.btn); if (!b || !m) return null; const [x, y, w, h] = t.to, a = m(x, y), c = m(x + w, y + h); return {t, b, a, c}; }).filter(Boolean); };
  const showZones = zs => { el.querySelectorAll('.dropz').forEach(z => z.remove()); zs.forEach(z => { const q = document.createElement('div'); q.className = 'dropz'; q.setAttribute('aria-hidden', 'true');
    Object.assign(q.style, {left: z.a[0] + 'px', top: z.a[1] + 'px', width: (z.c[0] - z.a[0]) + 'px', height: (z.c[1] - z.a[1]) + 'px'}); q.innerHTML = `<span>${esc(z.t.label)}</span>`; el.querySelector(':scope > .hotl').appendChild(q); z.q = q; }); };
  const mover = () => it.move ? el.querySelector(`:scope > svg ${it.move}`) : null;
  d.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); try { d.setPointerCapture(e.pointerId); } catch (_) {}
    const hb = ctlOf(it.hold); if (hb && !(it.drag || []).some(t => ctlOf(t.btn))){ holding = hb; hb.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, button: 0})); d.classList.add('on'); return; }
    drag = {x0: e.clientX, y0: e.clientY, on: false, zs: null}; });
  d.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.on && Math.hypot(dx, dy) > 8){ drag.zs = zones(); if (!drag.zs.length){ drag = null; return; } drag.on = true; d.classList.add('dragging'); showZones(drag.zs); }
    if (!drag.on) return; d.style.transform = `translate(${dx}px, ${dy}px)`; const g = mover(); if (g){ const m = vbMap(el), k = m ? (m(1, 0)[0] - m(0, 0)[0]) : 1; g.setAttribute('transform', `translate(${dx / k} ${dy / k})`); }
    const E = el.getBoundingClientRect(), px = e.clientX - E.left, py = e.clientY - E.top; drag.over = drag.zs.find(z => px >= z.a[0] && px <= z.c[0] && py >= z.a[1] && py <= z.c[1]) || null;
    drag.zs.forEach(z => z.q.classList.toggle('over', z === drag.over)); });
  const end = () => { if (holding){ holding.dispatchEvent(new PointerEvent('pointerup', {bubbles: true})); holding = null; d.classList.remove('on'); return; }
    if (!drag) return; const D = drag; drag = null; el.querySelectorAll('.dropz').forEach(z => z.remove()); d.classList.remove('dragging'); d.style.transform = ''; const g = mover(); if (g) g.removeAttribute('transform');
    if (!D.on){ const tb = ctlOf(it.tap); if (tb) tb.click(); else if ((it.drag || []).length) toast('Drag it to ' + (it.drag || []).filter(t => ctlOf(t.btn)).map(t => t.label).join(' or ') + '.'); return; }
    if (D.over) D.over.b.click(); };
  d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end); d.addEventListener('lostpointercapture', () => { if (holding || drag) end(); });
  d.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, {passive: false}); d.addEventListener('contextmenu', e => e.preventDefault()); }

/* ---------------- volumetric neck (fill to the mark) ---------------- */
/* level = mL above (+) or below (−) the etched line. Returns an SVG close-up. With o.eye set, the etched ring is drawn in perspective
   for that eye height (flat at eye level), with the eye on a rail at the right; o.tool 'dropper' | 'bottle' | 'finger', o.stream. */
const NK = {H: 220, line: 120, W: 252, rail: 222, ep: 40, sag: 10};
function neckSVG(level, o = {}){ const H = NK.H, line = NK.line, px = o.px || 260, yl = clamp(line - level * px, 10, H - 6);
  const k = Art.kit(), lt = o.tint || '#cfe8ff', pale = /^#[d-f][0-9a-f][d-f][0-9a-f][d-f][0-9a-f]$/i.test(lt);
  if (o.eye == null){
    let s = `<svg class="zoom" style="max-width:220px" viewBox="0 0 200 ${H}" role="img" aria-label="Close-up of the flask neck and its etched line"><rect x="70" y="0" width="60" height="${H}" fill="#f6fafd"/>`;
    s += `<path d="M66 ${line} A34 4 0 0 1 134 ${line}" fill="none" stroke="#b3261e" stroke-width="1.4" opacity=".55"/>`;
    s += k.liquid({xL: 70, xR: 130, y: yl, yb: H + 1, c: pale ? Art.mix(lt, '#64748b', .25) : lt, d: 8, op: .8, stroke: '#1e293b', sw: 2.2});
    s += `<rect x="70" y="-1" width="60" height="${H + 2}" fill="${k.glassFill()}" stroke="#7c93a6" stroke-width="1.5"/>` + k.hl(74, 2, H - 2, 4, .75) + k.hl(122, 6, H - 6, 1.6, .5);
    s += `<path d="M70 ${yl - 8} Q100 ${yl + 8} 130 ${yl - 8}" stroke="#1e293b" stroke-width="2.2" fill="none"/>`;
    s += `<path d="M66 ${line} A34 4 0 0 0 134 ${line}" fill="none" stroke="#b3261e" stroke-width="2.2"/><text x="140" y="${line + 4}" font-size="11" fill="#b3261e" font-weight="700">mark</text>`;
    return s + `<text x="6" y="14" font-size="11" font-weight="600" fill="#475569">${esc(o.label || 'neck')}</text>${k.defs()}</svg>`; }
  const e = o.eye, dS = -e * NK.sag, what = o.what || 'the line';
  const desc = `Close-up of the ${o.label || 'neck'} and its etched line. ` + neckWords(level, e, px) + (o.desc ? ' ' + o.desc : '');
  let s = `<svg class="zoom" viewBox="0 0 ${NK.W} ${H}" role="img" aria-label="${esc(desc)}"><rect x="70" y="0" width="60" height="${H}" fill="#f6fafd"/>`;
  if (dS) s += `<path d="${ringPath(100, 30, line, dS, 70, 130, -1)}" fill="none" stroke="#b3261e" stroke-width="1.4" opacity=".5" stroke-dasharray="3 2"/>`; /* back of the ring */
  if (o.stream) s += `<path d="M88 0 Q92 ${(yl * .5).toFixed(1)} 72 ${(yl - 6).toFixed(1)}" stroke="#7cc3f5" stroke-width="3" fill="none" stroke-linecap="round" opacity=".95"/>`;
  s += k.liquid({xL: 70, xR: 130, y: yl, yb: H + 1, c: pale ? Art.mix(lt, '#64748b', .25) : lt, d: 8, op: .8, stroke: '#1e293b', sw: 2.2});
  if (dS) s += `<ellipse cx="100" cy="${(yl - 4).toFixed(1)}" rx="30" ry="${Math.abs(dS).toFixed(1)}" fill="#fff" opacity=".28" stroke="#1e293b" stroke-width=".8" stroke-opacity=".35"/>`;
  s += `<rect x="70" y="-1" width="60" height="${H + 2}" fill="${k.glassFill()}" stroke="#7c93a6" stroke-width="1.5"/>` + k.hl(74, 2, H - 2, 4, .75) + k.hl(122, 6, H - 6, 1.6, .5);
  s += `<path d="M70 ${yl - 8} Q100 ${yl + 8} 130 ${yl - 8}" stroke="#1e293b" stroke-width="2.2" fill="none"/>`;
  s += `<path d="${ringPath(100, 30, line, dS, 70, 130)}" fill="none" stroke="#b3261e" stroke-width="2.4"/><text x="66" y="${line + 4}" font-size="11" fill="#b3261e" font-weight="700" text-anchor="end">mark</text>`;
  const tl = t => `<text x="136" y="30" font-size="10" font-weight="600" fill="#475569">${t}</text>`;
  if (o.tool === 'dropper') s += `<path d="M94 -2 L95.5 30 L100 42 L104.5 30 L106 -2 Z" fill="${k.plastic()}" stroke="#6f7f8d" stroke-width="1.4" stroke-linejoin="round"/>` + tl('dropper');
  if (o.tool === 'bottle') s += `<path d="M80 -2 L86 16 L89 15 L84 -2 Z" fill="${k.plastic()}" stroke="#6f7f8d" stroke-width="1.2" stroke-linejoin="round"/>` + tl('wash bottle');
  if (o.tool === 'finger') s += tl('finger on top');
  const yE = clamp(line + e * NK.ep, 14, H - 14);
  s += eyeRail(NK.rail, H) + sight(NK.rail - 16, yE, 130, line + dS) + eyeIcon(NK.rail, yE);
  const lw = String(o.label || 'neck').split(' '), l2 = lw.length > 1 ? lw.pop() : '';
  return s + `<text x="64" y="16" font-size="10.5" font-weight="600" fill="#475569" text-anchor="end">${esc(lw.join(' '))}${l2 ? `<tspan x="64" dy="13">${esc(l2)}</tspan>` : ''}</text>${k.defs()}</svg>`; }
/* neutral words for the neck close-up from eye height e: the ring shape, then where the bottom of the meniscus LOOKS against the
   front of the ring (drawn px: touching under 1.5, just with a very thin gap under 5, a little under 14, a clear gap under 35, else far) */
function neckWords(level, e, px = 260){ const d = (level - e * NK.sag / px) * px, a = Math.abs(d), w = d > 0 ? 'above' : 'below';
  const ring = !e ? 'The etched ring looks like one flat line.' : `The etched ring looks like ${Math.abs(e) <= 0.5 ? 'a thin' : Math.abs(e) >= 1.5 ? 'a wide' : 'an'} oval. Its front curves ${e < 0 ? 'below' : 'above'} its back.`;
  const m = a < 1.5 ? 'touching the front of the ring' : a < 5 ? `just ${w} the front of the ring, with a very thin gap` : a < 14 ? `a little ${w} the front of the ring` : a < 35 ? `${w} the front of the ring, with a clear gap` : `far ${w} the ring`;
  return `${ring} The bottom of the meniscus looks ${m}.`; }
/* how far the meniscus LOOKS from the front of the etched ring, in mL, from eye height e (eye above → looks higher → you stop short) */
const neckApparent = (level, e, px = 260) => level - e * NK.sag / px;

/* Lab.fillMark(o): zoomed neck with the eye-height control.
   o = {title, label, tint, px (as for neckSVG), level (mL from the line), kind:'flask'|'pipet', eye,
        flask: tol (mL, the "on the line" band), drop:[min,max] mL per dropper drop, rate (mL/s, wash bottle), big (mL, overshoot anyone sees);
        pipet: hi (mL above still "on"), lo (mL below still "on"), rate (mL/s, easing the finger), tiny:[min,max] mL,
        onLevel(level) after every change, onOver(level) flask filled past the line (must remake), onUnder(level) pipet drained below the line,
        onClose(level) closed without finishing, done(level, {eye, parallax, apparent})}.
   The level is always the true one; the student judges by what they see from their eye height. */
function fillMark(o){ const pip = o.kind === 'pipet', px = o.px || 260, what = 'the line';
  let lev = o.level, e = o.eye != null ? snapEye(o.eye) : pick(EYES), over = false, stream = false, pending = 0, finished = false;
  const tol = o.tol ?? 0.035, hi = o.hi ?? 0.006, lo = o.lo ?? 0.004, big = o.big ?? 0.12;
  const draw = () => neckSVG(lev, {eye: e, px, tint: o.tint, label: o.label, tool: pip ? 'finger' : stream ? 'bottle' : 'dropper', stream});
  const tools = pip
    ? `<button class="btn hold" id="fmH" aria-pressed="false">Hold: ease your finger (it drains)</button><button class="btn" id="fmT">Let out a tiny bit</button>`
    : `<button class="btn hold" id="fmH" aria-pressed="false">Hold: squirt from the wash bottle</button><button class="btn" id="fmD">💧 Add 1 drop (dropper)</button>`;
  openDlg(`<h3 style="margin-top:0">🔍 ${esc(o.title || 'Fill to the mark')}</h3><p class="tip">${pip ? 'Ease your finger to let the liquid creep down' : 'Add water'} until the <b>bottom of the meniscus</b> sits on the etched line. Judge it with your eye <b>level with the line</b>. Move the eye 👁 until the ring looks like one flat line.${pip ? '' : ' Water past the line cannot be taken back out.'}</p>
    <div class="btnrow" id="fmTools">${tools}</div>
    <div id="fmMsg"></div>
    ${eyeBoxHTML(draw(), e, v => neckWords(lev, v, px).split('. ')[0] + '.', (NK.W - NK.rail + 26) / NK.W * 100, NK.W / NK.H)}<div id="fmDrops" aria-hidden="true"></div>
    <div class="eye">${eyeBtns()}</div>
    <div class="btnrow" id="fmEnd"><button class="btn primary" id="fmOK">The bottom of the meniscus is on the line</button>${descBtn('fill: ' + (o.title || o.label || 'fill'))}<button class="btn" id="dlgX">Close</button></div>`);
  let overCb = null; const d = $('dlg');
  d.onclose = () => { stopHold(true); d.onclose = null; if (finished) return; finished = true; if (overCb) overCb(lev); else if (o.onClose) o.onClose(lev); };
  const msg = (t, k) => { $('fmMsg').innerHTML = t ? fb(t, k || 'info') : ''; if (t) announce(t); };
  const redraw = () => { $('eyeSvg').innerHTML = draw(); };
  const endWith = (html, label, cb) => { over = true; overCb = cb; stopHold(true); msg(html, 'bad'); $('fmTools').innerHTML = ''; $('fmEnd').innerHTML = `<button class="btn go" id="fmX">${label}</button>`;
    $('fmX').onclick = () => closeDlg(); $('fmX').focus(); };
  const check = () => { if (over || finished) return;
    if (!pip && lev > big)   /* a big overshoot anyone can see: remake (his rule). A small one is the student's call, and it shows in the data. */
      return endWith('The bottom of the meniscus is <b>above the line</b>. Water cannot be poured back out of a volumetric flask without losing some of what is dissolved in it, so this solution has to be made again.', 'Pour it out and make it again', l => o.onOver && o.onOver(l));
    if (pip && lev < -lo * 3)
      return endWith('The meniscus dropped <b>below the line</b>. Let the rest drain back into the beaker, then draw it up above the line again.', 'Draw it up again', l => o.onUnder && o.onUnder(l)); };
  const change = dv => { if (over) return; lev = +(lev + dv).toFixed(4); redraw(); msg(''); if (o.onLevel) o.onLevel(lev); check(); };
  const upd = wireEyeBox({get: () => e, set: v => { e = v; }, draw, H: NK.H, yc: NK.line, ep: NK.ep, words: v => neckWords(lev, v, px).split('. ')[0] + '.', after: () => check()});
  wireEyeBtns(upd, () => e);
  const dk = 'fill: ' + (o.title || o.label || 'fill');
  if (TEST) ADLG = {kind: 'fill', o, pip, tol, hi, lo, get lev(){ return lev; }, change, setEye: v => { e = v; redraw(); }};
  document.querySelector('#fmEnd [data-desc]').onclick = () => { const t = neckWords(lev, e, px); msg('🗣 ' + esc(t), 'info'); described(dk, t); };
  if (pip){ hold($('fmH'), {tick: dt => change(-(o.rate ?? 0.025) * dt * rnd(0.7, 1.3))});
    $('fmT').onclick = () => { const t = o.tiny || [0.002, 0.006]; change(-rnd(t[0], t[1])); }; }
  else { hold($('fmH'), {start: () => { stream = true; change(rnd(0.03, 0.08)); }, tick: dt => change((o.rate ?? 0.45) * dt * rnd(0.8, 1.2)), stop: () => { stream = false; if (!over) redraw(); }});
    $('fmD').onclick = () => { if (over) return; const dr = o.drop || [0.03, 0.05], vol = rnd(dr[0], dr[1]);
      if (reduceMotion()){ change(vol); return; }
      const box = $('eyeSvg'), svg = box && box.querySelector('svg'); if (!svg){ change(vol); return; }
      const r = svg.getBoundingClientRect(), pr = box.parentNode.getBoundingClientRect(), sc = r.height / NK.H, yl = clamp(NK.line - lev * px, 10, NK.H - 6);
      const dp = document.createElement('i'); dp.className = 'fdrop'; dp.style.left = (r.left - pr.left + 100 * sc) + 'px'; dp.style.setProperty('--y0', (r.top - pr.top + 42 * sc) + 'px'); dp.style.setProperty('--y1', (r.top - pr.top + (yl - 6) * sc) + 'px');
      dp.style.background = o.tint || '#cfe8ff'; box.parentNode.appendChild(dp); pending++;
      setTimeout(() => { dp.remove(); pending--; change(vol); }, 330); }; }
  /* the student decides when it is on the line: accepted wherever it is, kept in the data, and noted for the report when it was off */
  $('fmOK').onclick = () => { if (over) return; if (pending) return msg('Wait for the drop to land.', 'info');
    const ap = neckApparent(lev, e, px), off = pip ? (lev > hi || lev < -lo) : Math.abs(lev) > tol, par = off && e !== 0, nm = o.label || (pip ? 'pipet' : 'flask');
    if (off) note(`${nm}: stopped with the bottom of the meniscus ${lev > 0 ? 'above' : 'below'} the line${par ? ' (eye not level with the line)' : ''}.`);
    finished = true; closeDlg(); o.done(lev, {eye: e, parallax: par, misjudged: off && !par, off, apparent: +ap.toFixed(4)}); };
  check();
  return {get level(){ return lev; }, get eye(){ return e; }}; }

/* ---------------- report station ---------------- */
function helpCount(){ return Object.keys(S.calc.as).length + (S.ansAssist || []).reduce((a, b) => a + (b ? 1 : 0), 0); }
function helpNote(){ const n = helpCount(), d = descCount(); return 'Help used: ' + (n ? n + ' answer(s) or sample answer(s) shown, marked “(shown)”.' : 'no answers shown.') + (d ? ` 🗣 Described in words: ${d} picture(s) or reading(s).` : '') + (AUTO ? ' Completed by the test script.' : ''); }
function reportHeader(title){ const date = new Date().toLocaleDateString(undefined, {year: 'numeric', month: 'long', day: 'numeric'});
  return `<section><h1>${esc(CFG.code)} – ${esc(CFG.title)}: ${esc(title)}</h1><p><b>Name:</b> ${esc(S.name) || '______________________'} &nbsp; <b>Course:</b> CHEM 3A &nbsp; <b>Date:</b> ${date}<br><small>Completed with the FCC CHEM 3A Virtual Lab Hub simulation.${mkLine()} ${helpNote()}</small></p></section>`; }
const SA = k => S.calc.as[k] ? ' <i>(shown)</i>' : '';
/* Lab detective's technique panel title: "Technique summary: 6 of 13" (a ✅ in the title read as "all good" at 2 of 12) */
const techTitle = () => { let T = null; try { T = typeof window.techList === 'function' ? window.techList() : null; } catch (e) {} return Array.isArray(T) && T.length ? `Technique summary: ${T.filter(x => x && x[0]).length} of ${T.length}` : 'Technique summary'; };
const cv = k => prettyNum(cleanTxt(S.calc.v[k]));
const hintUse = i => { const n = Array.isArray((S.ansHint || [])[i]) ? S.ansHint[i].length : 0; return n ? ` <i>(${n} idea hint${n > 1 ? 's' : ''} used)</i>` : ''; };
function answersHTML(Q, title = 'Questions'){ return `<section><h2>${esc(title)}</h2>${Q.map((q, i) => `<p><b>${esc(q.t || 'Question ' + (i + 1))}</b>${S.ansAssist[i] ? ' <i>(viewed sample answer' + (nearSample(i, Q) ? '; <b>answer closely matches the sample</b>' : '') + ')</i>' : ''}${hintUse(i)}<br>${esc(S.ans[i] || '').replace(/\n/g, '<br>') || '—'}</p>`).join('')}</section>`; }
/* ---------------- make-up links ----------------
   The labs are open for practice. The report PDFs (and the send-a-copy button) open only with a make-up link from the instructor:
   labs/<id>/?makeup=<payload>.<signature>, payload = base64url JSON {l: lab id, n: student name, x: last day YYYY-MM-DD}.
   The signature is ECDSA P-256 / SHA-256 over the payload text, made with a private key that is never published; the page checks it
   with the public key below, so a link cannot be made up or changed. The approved name is printed on the report, so a shared link is
   no use to anyone else. The link is kept per lab on the device (Start over keeps it). Another school using these labs: set
   MAKEUP_REQUIRED to false (reports open for everyone), or put your own public key here and make links with your own private key. */
const MAKEUP_REQUIRED = true;
const MAKEUP_PUB = {kty: 'EC', crv: 'P-256', x: 'Hp7ZuTitkZHLl__JSIC36J9nGwcqTr8xhnUCs-ZyEcM', y: 'BJ4gz3rLl5FLdHSyFIWqHJJpYAJsdIFktjH5CEBNgb8'};
let MU = null, MUmsg = '';
const mkKey = () => 'chem3a.makeup.' + CFG.id;
const b64u = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)), c => c.charCodeAt(0));
const mkTok = raw => { const t = String(raw || '').trim(); const m = t.match(/[?&]makeup=([^&#\s]+)/); return decodeURIComponent(m ? m[1] : t); };
async function checkMakeup(tok){ try { const [p, g] = mkTok(tok).split('.'); if (!p || !g || !(window.crypto && crypto.subtle)) return {why: 'bad'};
    const key = await crypto.subtle.importKey('jwk', MAKEUP_PUB, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']);
    if (!await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, key, b64u(g), new TextEncoder().encode(p))) return {why: 'bad'};
    const d = JSON.parse(new TextDecoder().decode(b64u(p)));
    if (d.l !== CFG.id) return {why: 'lab', d};
    if (d.x && new Date(d.x + 'T23:59:59') < new Date()) return {why: 'expired', d};
    return {ok: true, d, tok: mkTok(tok)}; } catch (e) { return {why: 'bad'}; } }
const mkDate = x => x ? new Date(x + 'T12:00:00').toLocaleDateString(undefined, {month: 'long', day: 'numeric', year: 'numeric'}) : '';
const muWhy = r => r.why === 'lab' ? 'That make-up link is for a different lab. Open it from the link itself, or ask your instructor for the link for this lab.'
  : r.why === 'expired' ? `That make-up link expired on ${mkDate(r.d.x)}. Ask your instructor for a new one.`
  : 'That is not a working make-up link. Copy the whole link your instructor sent, or just tap it.';
function useMakeup(r){ localStorage.setItem(mkKey(), r.tok); MU = r.d; MUmsg = ''; S.name = MU.n; save(); }
async function initMakeup(){ if (!MAKEUP_REQUIRED) return; let changed = false;
  if (qs.has('makeup')){ const r = await checkMakeup(qs.get('makeup'));
    try { const u = new URL(location.href); u.searchParams.delete('makeup'); history.replaceState(null, '', u); } catch (e) {}
    if (r.ok){ useMakeup(r); toast(`✅ Make-up approved for ${MU.n}. Your report will open on the last station.`); } else MUmsg = muWhy(r); changed = true; }
  if (!MU){ const t = localStorage.getItem(mkKey()); if (t){ const r = await checkMakeup(t); if (r.ok){ MU = r.d; changed = true; } else if (r.why === 'expired'){ MUmsg = muWhy(r); changed = true; } } }
  if (changed) render(); }
const mkLine = () => MU ? ` Make-up approved by the instructor for ${esc(MU.n)}${MU.x ? ' (link good through ' + esc(mkDate(MU.x)) + ')' : ''}.` : '';
function practiceReport(el){
  el.innerHTML = `<h2>📄 Report</h2><div class="qbox"><p style="margin-top:0"><b>🔒 Practice mode.</b> Every station in this lab is open for practice. The report PDFs open only with a <b>make-up link</b> from your instructor, for a lab you are approved to make up. Your work so far is saved on this device, so it will be here when you get a link.</p>
   <label class="f" for="mkIn">Got a make-up link? Tap it, or paste it here.</label><input class="num" id="mkIn" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="url">
   <div class="btnrow"><button class="btn primary" id="mkGo">🔓 Unlock my report</button></div><div id="mkFb" aria-live="polite">${MUmsg ? fb(MUmsg, 'bad') : ''}</div></div>
   <div class="qbox"><b>Switching devices?</b> <span class="tip">Your work saves only in this browser. Save it to a file, then load the file into this lab on the other device.</span><div class="btnrow">${fileBtns()}</div></div>
   <div class="btnrow"><button class="btn danger" id="reset">↺ Start this lab over</button></div>`;
  wireFileBtns(el);
  $('mkGo').onclick = async () => { const f = $('mkFb'), v = $('mkIn').value; if (!v.trim()){ f.innerHTML = fb('Paste the whole link first.', 'bad'); return; }
    const r = await checkMakeup(v); if (r.ok){ useMakeup(r); toast(`✅ Make-up approved for ${MU.n}.`); render(); } else f.innerHTML = fb(muWhy(r), 'bad'); };
  $('reset').onclick = () => { if (confirm('Erase all of your work in this lab on this device and start over with new numbers?')) fresh(); }; }

function reportStation(el){ const R = CFG.report, to = reportTo(); statTech();
  if (MAKEUP_REQUIRED && !MU) return practiceReport(el);
  el.innerHTML = `<h2>📄 Report</h2><p class="tip">Save both PDFs and turn them in the way your instructor asks (for example, upload them to Canvas).</p>
  <div class="qbox"><div class="two"><div><label class="f" for="nm">Your name</label><input class="num" id="nm" autocomplete="name" value="${esc(MU ? MU.n : S.name)}"${MU ? ' readonly aria-describedby="mkNote"' : ''}></div>
   <div><label class="f" for="em">Your school email</label><input class="num" id="em" type="email" inputmode="email" autocomplete="email" autocapitalize="off" value="${esc(S.email)}"></div></div>
   ${MU ? `<p class="tip" id="mkNote">✅ Make-up approved for <b>${esc(MU.n)}</b>${MU.x ? `, good through ${esc(mkDate(MU.x))}` : ''}. The name comes from your make-up link.</p>` : ''}
   <div class="btnrow"><button class="btn primary" id="pData">🖨️ PDF 1: Data</button><button class="btn primary" id="pCalc">🖨️ PDF 2: Calculations, Results & Questions</button></div>
   <p class="tip">In the print window choose <b>Save as PDF</b>. On an iPhone: Share → Print → pinch out on the preview → Share → Save to Files.</p>
   ${to ? `<div class="btnrow"><button class="btn" id="send">📨 Send a copy to my instructor</button></div><div id="sendFb" role="status">${S.sent ? fb('✅ Copy sent ' + new Date(S.sent).toLocaleString() + '.', 'good') : ''}</div><p class="tip">This sends your name, school email and this report to your instructor's Google Sheet. Apart from that, the lab sends only anonymous practice counts (which answer boxes needed a second try), with no names or answers.</p>` : ''}</div>
  ${R.extra ? R.extra() : ''}
  <details class="qbox"><summary><b>Preview my report</b></summary><div style="overflow-x:auto">${R.data() + R.calc()}</div></details>
  <div class="qbox"><b>Switching devices?</b> <span class="tip">Your work saves only in this browser. Save it to a file, then load the file into this lab on the other device.</span><div class="btnrow">${fileBtns()}</div></div>
  <div class="btnrow"><button class="btn danger" id="reset">↺ Start this lab over</button></div>`;
  wireFileBtns(el); if (MU) S.name = MU.n; else $('nm').oninput = () => { S.name = $('nm').value; save(); }; $('em').oninput = () => { S.email = $('em').value.trim(); save(); };
  const pr = html => { $('report').innerHTML = html; window.print(); };
  $('pData').onclick = () => pr(R.data()); $('pCalc').onclick = () => pr(R.calc());
  if (to) $('send').onclick = async () => { const f = $('sendFb');
    if (!S.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(S.email)) { f.innerHTML = fb('Type your name and school email first.', 'bad'); const bad = !S.name.trim() ? $('nm') : $('em'); bad.setAttribute('aria-invalid', 'true'); bad.setAttribute('aria-describedby', 'sendFb'); bad.focus(); return; }
    const b = $('send'); b.disabled = true; f.innerHTML = fb('Sending…', 'info');
    const payload = {makeup: MU ? {name: MU.n, until: MU.x || ''} : null, kind: 'vlab-report', lab: `CHEM 3A ${CFG.code} ${CFG.title}`, name: S.name.trim(), email: S.email, help: helpCount(), summary: R.summary ? R.summary() : '', data: R.payload ? R.payload() : {}, html: R.data() + R.calc()};
    try { const r = await fetch(to, {method: 'POST', body: JSON.stringify(payload)}); let ok = r.ok; try { const j = await r.json(); ok = !!j.ok; } catch (e) {}
      if (!ok) throw new Error('not ok'); S.sent = new Date().toISOString(); save(); f.innerHTML = fb('✅ Sent. Still save your PDFs.', 'good'); }
    catch (e) { f.innerHTML = fb('It didn’t go through. Check your internet and try again. Your PDFs still work.', 'bad'); }
    b.disabled = false; };
  $('reset').onclick = () => { if (confirm('Erase all of your work in this lab on this device and start over with new numbers?')) fresh(); }; }

/* ---------------- start ---------------- */
/* keeps a Canvas iframe the right height */
function canvasResize(){ if (window.parent === window || window.ddFrame) return;
  if (!ME) return; const sc = document.createElement('script'); sc.src = ME.replace(/lab\.js(\?.*)?$/, 'frame.js?v=2'); document.head.appendChild(sc); }
/* first-time tour (games/brand/tour.v1.js, loaded by each lab page): once per device for a new student; 🧭 Tour replays it.
   No lab reads a URL parameter that jumps to a station, so the tour may start on its own on any visit (?u= and ?to= are instructor settings). */
function tour(){ if (!window.ddTour) return; const first = CFG.stations[0], last = CFG.stations[CFG.stations.length - 1];
  const isNew = () => S.station === first.id && !first.done() && !Object.keys(S.calc.tried).length && !S.ans.some(Boolean);
  ddTour.init({id: 'chem3alabs-' + CFG.id, button: '#tourSlot', isNew, steps:()=>[
    ['#howBox', `Open <b>How this ${CFG.howto ? 'page' : 'virtual lab'} works</b> to read the rules for 💡 Hint, 👀 Show answer and saving.`],
    ['#stations', 'These are the stations. Do them in order. A 🔒 station opens when you finish the one before it.'],
    ['#prog', `This bar fills as you finish stations. The last one, <b>${esc(last.title)}</b>, makes your PDFs.`],
    ['#station', 'This box is the station you are on. Work through it from the top. When you read an instrument, the number is your own data.'],
    ['#station .steps', 'The step marked ▶ is what to do now. It gets a ✓ when you finish it.'],
    ['#refBox', '📋 <b>References</b> has the rules and tables you need for this lab.'],
    ['#vidBox', '🎬 <b>Video help</b> has short videos for this lab. Tap it to see the list.']].filter(([q])=>{const e=document.querySelector(q);return e&&e.getClientRects().length})}); }
/* ---------------- progress: welcome back, save to a file, load from a file ---------------- */
/* Work saves in this browser only. A student who switches devices (or clears the browser) can download a progress file
   and load it into the same lab anywhere. The file is the lab's own saved state; loading checks it is for this lab. */
const agoTxt = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(); };
function exportProgress(){ save(); const blob = new Blob([JSON.stringify({lab: CFG.key, code: CFG.code, title: CFG.title, savedAt: new Date().toISOString(), data: S}, null, 1)], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `CHEM3A-${CFG.code.replace(/\W+/g, '')}-progress${S.name ? '-' + S.name.trim().replace(/\W+/g, '_') : ''}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); announce('Progress file downloaded.'); toast('💾 Progress file saved to your downloads.'); }
function importProgress(){ const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; const rd = new FileReader();
    rd.onload = () => { let j = null; try { j = JSON.parse(rd.result); } catch (e) {}
      if (!j || !j.data || j.lab !== CFG.key){ toast(j && j.code ? `That file is for ${j.code}, not ${CFG.code}.` : 'That is not a progress file for this lab.'); return; }
      if (!confirm(`Load the progress saved ${j.savedAt ? new Date(j.savedAt).toLocaleString() : ''}? It replaces the work in this lab on this device.`)) return;
      try { localStorage.setItem(CFG.key, JSON.stringify(j.data)); } catch (e) {} location.reload(); };
    rd.readAsText(f); }; inp.click(); }
const fileBtns = () => `<button class="btn" data-xp>💾 Save my work to a file</button><button class="btn" data-ip>📂 Load a saved file</button>`;
function wireFileBtns(root){ root.querySelectorAll('[data-xp]').forEach(b => b.onclick = exportProgress); root.querySelectorAll('[data-ip]').forEach(b => b.onclick = importProgress); }
/* welcome back: shown once per visit when there is saved work */
function resumeBanner(saved){ if (!saved || !S.savedAt) return; const first = CFG.stations[0], any = CFG.stations.some(m => { try { return m.done(); } catch (e) { return false; } });
  const t0 = Date.parse(S.started || '') || 0; if (!any && S.station === first.id && !(S.savedAt - t0 > 4000)) return;   /* only when there is real work (saved a few seconds after starting) */ const m = CFG.stations.find(x => x.id === S.station) || first, box = document.createElement('div');
  box.className = 'resume panel'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Welcome back');
  box.innerHTML = `<div><b>👋 Welcome back.</b> Your work in this lab is saved on this device (last saved ${esc(agoTxt(S.savedAt))}). You are at <b>${esc(m.title)}</b>.</div>
    <div class="btnrow"><button class="btn primary" data-rc>Continue</button>${fileBtns()}</div>`;
  const st = $('stations'); st.parentNode.insertBefore(box, st);
  box.querySelector('[data-rc]').onclick = () => { box.remove(); const el = $('station'); if (el) el.focus({preventScroll: true}); }; wireFileBtns(box); }
/* ---------------- test-only finisher kit (Lab.auto, TEST hosts only) ----------------
   Each lab's window.autoPlay() drives its own bench through its own buttons with careful technique, and uses these for the shared
   tools: the balance (doors closed, tare on the empty pan, copy the steady display), the scale reader (eye level, one digit past the
   smallest line), fill-to-the-mark (eye level, bottom of the meniscus on the line), the calculation boxes (the right answer typed and
   checked with ✓, never 👀 Show answer), and the discussion questions (an answer typed in). Lab.auto is undefined on the live site. */
let ADLG = null, AQ = null; const ASEEN = new Set();   /* ASEEN: calculation boxes drawn so far (a lab may have optional boxes it never shows) */
const AUTOKIT = !TEST ? undefined : (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), q = s => typeof s === 'string' ? document.querySelector(s) : s;
  const until = async (f, ms = 4000, what = 'condition') => { const t0 = Date.now(); for (;;){ let v; try { v = f(); } catch (e) {} if (v) return v; if (Date.now() - t0 > ms) throw new Error('auto: timed out waiting for ' + what); await sleep(40); } };
  const click = s => { const b = q(s); if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return false; b.click(); return true; };
  const must = s => { if (!click(s)) throw new Error('auto: no usable button ' + s); return true; };
  const type = (s, v) => { const el = q(s); if (!el) throw new Error('auto: no field ' + s); el.value = String(v); el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); return el; };
  const dlgOpen = () => !!($('dlg') && $('dlg').open);
  /* the open scale reader: eye level, the true reading to the scale's decimals, Record */
  async function read(){ await until(() => dlgOpen() && ADLG && ADLG.kind === 'scale' && $('rdIn'), 3000, 'a scale reading dialog'); const o = ADLG.o; eye = 0;
    const v = (+o.value).toFixed(o.dec).replace(/^-(0\.?0*)$/, '$1'); $('rdIn').value = v + ' ' + (o.unit || ''); $('rdRec').click(); await sleep(30);   /* typed with its unit, as students do (2026-12-02) */
    if (dlgOpen() && $('rdMsg') && $('rdMsg').textContent.trim()) throw new Error('auto.read: reading refused: ' + $('rdMsg').textContent.trim().slice(0, 120)); ADLG = null; return v; }
  /* the open fill-to-the-mark view: eye level, bulk then drop by drop (flask) or ease the finger (pipet), stop on the line */
  async function fill(){ const d = await until(() => dlgOpen() && ADLG && ADLG.kind === 'fill' && ADLG, 3000, 'a fill-to-the-mark dialog'); d.setEye(0);
    if (d.pip){ while (d.lev > d.hi * 0.4){ const s = d.lev - d.hi * 0.2; d.change(-Math.min(s, d.lev > 0.05 ? s * 0.8 : 0.003)); } }
    else { for (let i = 0; i < 400 && d.lev < -0.12; i++) d.change(Math.min(0.08, -d.lev - 0.1));
      for (let i = 0; i < 400 && d.lev < -d.tol * 0.4; i++) d.change(Math.min(0.012, -d.lev)); }
    if (!$('fmOK')) throw new Error('auto.fill: the fill ended (over or under the line) at ' + d.lev);
    $('fmOK').click(); ADLG = null; await sleep(20); return d.lev; }
  /* a shared balance: optional doors closed (analytical), tare on the empty pan, put it on, wait for a steady display, copy it, Record */
  async function weigh(id, opt = {}){ const B = BAL[id]; if (!B || !B.cfg) throw new Error('auto.weigh: no balance ' + id);
    if (B.cfg.type === 'ana' && B.doors !== 'closed') must(`[data-bd="${id}"]`);
    if (opt.tare !== false){ if (BAL[id].on) must(`[data-bp="${id}"]`); must(`[data-bz="${id}"]`); }
    if (!BAL[id].on) must(`[data-bp="${id}"]`);
    await until(() => BAL[id].recent.length >= 2 && $('br_' + id), 4000, 'the balance display');
    const t = $('br_' + id).textContent.replace(/[^\d.\-]/g, ''); type('#bi_' + id, t + ' g'); must(`[data-br="${id}"]`); await sleep(20);   /* "16.8304 g", as students type it: the lab must store 16.8304 (2026-12-02 blocker) */
    const f = $('bf_' + id); if (f && /bad/.test(f.innerHTML) && document.contains(f)) throw new Error('auto.weigh: refused: ' + f.textContent.trim().slice(0, 120)); return t; }
  /* every open calculation box on the station: the right answer typed, then ✓ (repeats while new boxes open) */
  async function solve(max = 400){ const bad = new Set();
    for (let i = 0; i < max; i++){ const el = [...document.querySelectorAll('#station .crow input.num:not([readonly]), #station .crow select.num:not([disabled])')].find(x => !bad.has(x.id.slice(2)) && document.querySelector(`[data-ck="${x.id.slice(2)}"]`));
      if (!el) break; const k = el.id.slice(2); el.value = answerFor(k); el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true}));
      calcAct(k, 'check'); if (!S.calc.ok[k]) bad.add(k); await sleep(0); }
    if (bad.size) throw new Error('auto.solve: the right answer was not accepted for ' + [...bad].join(', ')); }
  /* the discussion questions on this station: each answered in full sentences (the sample idea, written out) */
  async function answer(){ const Q = AQ || []; document.querySelectorAll('#station textarea[id^="ans"]').forEach(ta => { const i = +ta.id.slice(3), qq = Q[i];
      const txt = qq && qq.sample ? String(qq.sample).replace(/<[^>]+>/g, '') : 'My data show the trend I expected, and I explain it with the numbers in my results table.';
      ta.value = txt; ta.dispatchEvent(new Event('input', {bubbles: true})); }); await sleep(0); }
  /* press and hold a Lab.hold button for ms (keyboard Space, like a switch user) */
  async function hold(s, ms){ const b = q(s); if (!b) throw new Error('auto.hold: no button ' + s); b.dispatchEvent(new KeyboardEvent('keydown', {key: ' ', bubbles: true}));
    await sleep(ms); b.dispatchEvent(new KeyboardEvent('keyup', {key: ' ', bubbles: true})); stopHold(true); await sleep(30); }
  const state = () => { const keys = Object.keys(CALC); return {keys, unseen: keys.filter(k => !ASEEN.has(k)), notOk: keys.filter(k => ASEEN.has(k) && !S.calc.ok[k]), shown: keys.filter(k => S.calc.as[k]),
    undone: CFG.stations.slice(0, -1).filter(m => { try { return !m.done(); } catch (e) { return true; } }).map(m => m.id)}; };
  return {sleep, until, click, must, type, read, fill, weigh, solve, answer, hold, state, dlgOpen, go: id => { closeDlg(); go(id); },
    report: () => ({data: CFG.report.data(), calc: CFG.report.calc()})};
})();
function start(cfg){ CFG = cfg; if (cfg.calc) CALC = cfg.calc;
  if (cfg.report && !cfg.report._lic){ const R = cfg.report, d0 = R.data, c0 = R.calc; R._lic = true; R.data = () => d0() + LIC_LINE; R.calc = () => c0() + LIC_LINE; }   /* license line on both PDFs */
  const had = (() => { try { return !!localStorage.getItem(cfg.key); } catch (e) { return false; } })(); load(); chrome(); render();
  const mo = new MutationObserver(tidySoon); ['station', 'dlgBody', 'stations'].forEach(id => { const el = $(id); if (el) mo.observe(el, {childList: true, subtree: true}); });
  resumeBanner(had && !qs.has('reset')); canvasResize(); tour(); initMakeup(); loadTrack(); return S; }
return {start, render, go, save, announce, toast, scene, nextBtn, wireGo, fresh, get S(){ return S; }, get cfg(){ return CFG; },
  $, esc, rnd, rint, clamp, pick, gauss, readNum, cleanTxt, techTitle, sigFigs, decs, close, sfmt, mean, stdev, halfUnit,
  fb, say, obsHTML, toast, openDlg, closeDlg, descBtn, described, note, scaleWords, neckWords, posWords,
  setCalc(c){ CALC = c; }, cInput, wireCalc, cdone, typedV, use, answerFor, calcAll: keys => keys.every(cdone),
  discHTML, wireDisc, discDone, nearSample, answersHTML,
  balanceHTML, wireBalance, balanceState, balanceShown, readScale, scaleSVG, neckSVG,
  eyeText, eyeScale, apparent, fillMark, neckApparent, hold, stopHold: () => stopHold(true), reduceMotion,
  reportStation, reportHeader, SA, cv, prettyNum, helpCount, sciTools, wireSci, sciParts, reportTo, TEST, auto: AUTOKIT};
})();
