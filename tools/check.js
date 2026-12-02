#!/usr/bin/env node
/* CHEM 3A Virtual Lab Hub: robot check for every lab and hub page.
   Run from github/:   ~/.local/node/bin/node run-checks.js chem3alabs
   or from this repo:  ~/.local/node/bin/node tools/check.js [--lab 12b] [--quick]
     --lab <id>   one lab only (repeatable; also skips the hub pages)
     --quick      first station of each lab only (the engine checks still run)
   Serves this repo from a tiny in-process web server (no network needed: the shared tour script is read from
   ../games/brand/tour.v1.js if it is there, every other outside request gets an empty answer).
   Per lab, at 375 x 812 with touch:
     console    no console errors or page errors
     selfTest   window.selfTest() returns 'OK' (or an empty list) and does not throw
     axe        every station: axe-core wcag2a/wcag2aa/wcag21aa/wcag22aa, no violations
     reflow     every station at 320 px: no sideways scroll, with and without WCAG 1.4.12 text spacing
     focus      Enter on a station tab, a highlighted step, and calc check / hint / show-answer: focus never ends on <body>
     live       one hidden live region #srSay (aria-live polite, outside #station); #station is not aria-live; Lab.go announces
     credits    "Credits & license" panel linking ../../credits.html, <link rel=license> CC BY 4.0, <meta name=author>, report HTML says CC BY 4.0
     describe   the scale-reading dialog has a "Describe it in words" button; its words and the close-up's label give no verdict and no digits
     judgment   no highlighted (.go) button on a judgment step (rinse, swirl, tare, ...); .go counts per station are printed as info
     hold       Lab.hold answers a plain click(); every press-and-hold button met on the walk answers a plain click()
     contrast   the current + done station tab: text contrast at least 4.5:1, from computed styles
     phone      (12b only) 375 x 667 titration bench: with the drip group at the top, the flask picture and the drop / hold controls are on
                screen together, no control is covered, and the picture is not pinned (2026-12-02: phones scroll the picture with the page)
     units      (once per run, engine) 2026-12-02 student-eye blocker: "16.8304 g" typed in a balance records 16.8304 (no unit, no NaN);
                units the box names are read ("21.6 °C", "434.1 nm", "723.7 mmHg", "2.7 cm³"); an unreadable entry says "Type only the
                number" and uses no try; a typed unit is stored without it; 👀 Show answer never prints NaN; ± shows on a negative box
                (check-autoplay.js also types every balance and scale reading with its unit, so each lab's own data path is covered);
                written-question checklist: before typing no idea is named, the 💡 Hint names one idea per tap, missing ideas stay unnamed
   Prints FAIL lines, a summary table, and exits 1 if anything failed. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const GITHUB = path.resolve(__dirname, '..', '..');
const req = m => { try { return require(m); } catch (e) { return require(path.join(GITHUB, 'node_modules', m)); } };
const {chromium} = req('playwright');
const AXE = fs.readFileSync((() => { try { return require.resolve('axe-core/axe.min.js'); } catch (e) { return path.join(GITHUB, 'node_modules', 'axe-core', 'axe.min.js'); } })(), 'utf8');
const ROOT = path.resolve(__dirname, '..');
const TOUR_URL = 'https://itsdrdan.github.io/games/brand/tour.v1.js', TOUR_FILE = path.join(GITHUB, 'games', 'brand', 'tour.v1.js');
const ALL_LABS = ['0a', '1a', '2a', '3a', '3z', '4a', '4b', '5a', '6a', '7a', '8a', '9a', '10a', '11a', '12a', '12b'];
const HUB_PAGES = [['hub', 'index.html'], ['faculty', 'faculty.html'], ['skills', 'skills/reading/index.html'], ['credits', 'credits.html'], ['a11y-page', 'accessibility.html'], ['handouts', 'handouts/index.html']];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const SPACING = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';
const JUDGE = /rinse|swirl|tare|zero|close the doors|bubble|flush|dropwise|drop by drop|cool|tongs|invert|wash/i;
const VERDICT = /\b(good|correct|right|level|perfect)\b|✓/i;
const LAB_MS = 100000, EV_MS = 20000;
let CUR = {ctx: null}, AXE_OK = false, SWEPT = false;   /* the shared scale reader is swept through all 17 eye heights once per run */
const COLS = ['console', 'selfTest', 'axe', 'reflow', 'focus', 'live', 'credits', 'describe', 'judgment', 'hold', 'contrast', 'phone', 'units'];
let UNITS = false;

/* ---------- arguments ---------- */
const argv = process.argv.slice(2), QUICK = argv.includes('--quick'), only = [];
argv.forEach((a, i) => { if (a === '--lab' && argv[i + 1]) only.push(...argv[i + 1].split(',')); });
const LABS = only.length ? ALL_LABS.filter(l => only.includes(l)) : ALL_LABS;
if (only.length && !LABS.length){ console.log('FAIL unknown lab id(s): ' + only.join(', ') + ' (known: ' + ALL_LABS.join(' ') + ')'); process.exit(1); }

/* ---------- results ---------- */
const R = {}, ORDER = []; let nFail = 0;
const row = name => { if (!R[name]){ R[name] = {}; ORDER.push(name); } return R[name]; };
const SHOWN = {}, CAP = 6;
const fail = (name, col, msg) => { const r = row(name); r[col] = 'FAIL'; nFail++; const k = name + ' ' + col; SHOWN[k] = (SHOWN[k] || 0) + 1;
  if (SHOWN[k] <= CAP) console.log(`FAIL ${name} ${col}: ${msg}`); else if (SHOWN[k] === CAP + 1) console.log(`     ${name} ${col}: more FAIL lines hidden (only the first ${CAP} are printed)`); };
const pass = (name, col) => { const r = row(name); if (!r[col]) r[col] = 'PASS'; };
const skip = (name, col, msg) => { const r = row(name); if (!r[col]){ r[col] = 'SKIP'; if (msg) console.log(`skip ${name} ${col}: ${msg}`); } };
const info = (name, msg) => console.log(`     ${name} ${msg}`);

/* ---------- static server ---------- */
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.txt': 'text/plain'};
function serve(){ return new Promise(res => { const srv = http.createServer((q, s) => {
    let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch (e) { s.writeHead(400); return s.end(); }
    let f = path.join(ROOT, p); if (!f.startsWith(ROOT)){ s.writeHead(403); return s.end(); }
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) {}
    fs.readFile(f, (err, buf) => { if (err){ s.writeHead(404, {'content-type': 'text/plain'}); return s.end('not found'); }
      s.writeHead(200, {'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store'}); s.end(buf); }); });
  srv.listen(0, '127.0.0.1', () => res(srv)); }); }

/* ---------- page helpers ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* page.evaluate with its own time limit (a page promise that never settles would otherwise hang the run) */
const ev = (page, fn, arg, ms = EV_MS) => Promise.race([page.evaluate(fn, arg), sleep(ms).then(() => { throw new Error('page.evaluate timed out after ' + ms + ' ms'); })]);
const tourBody = fs.existsSync(TOUR_FILE) ? fs.readFileSync(TOUR_FILE) : null;
async function newPage(browser, base, {w = 375, h = 812, tourSeen = true} = {}){
  const ctx = await browser.newContext({viewport: {width: w, height: h}, hasTouch: true, isMobile: true, deviceScaleFactor: 1});
  await ctx.route('**/*', r => { const u = r.request().url();
    if (u.startsWith(base)) return r.continue();
    if (u.split('?')[0] === TOUR_URL) return r.fulfill({status: 200, contentType: 'text/javascript', body: tourBody || ''});
    if (/^(data|blob):/.test(u)) return r.continue();
    return r.fulfill({status: 200, contentType: /\.js(\?|$)/.test(u) ? 'text/javascript' : /\.css(\?|$)/.test(u) ? 'text/css' : 'text/plain', body: ''}); });
  if (tourSeen) await ctx.addInitScript(ids => { try { ids.forEach(id => localStorage.setItem('ddTour.chem3alabs-' + id, '1')); } catch (e) {} }, ALL_LABS);
  const page = await ctx.newPage(); page.setDefaultTimeout(10000);
  const errs = []; let phase = 'load';
  page.on('pageerror', e => errs.push(`[${phase}] page error: ${String(e.message).split('\n')[0].slice(0, 180)}`));
  page.on('console', m => { if (m.type() === 'error') errs.push(`[${phase}] console: ${m.text().slice(0, 180)}`); });
  page.on('dialog', d => d.dismiss().catch(() => {}));   /* confirm() (Start over) is answered "Cancel"; print is replaced below */
  return {ctx, page, errs, setPhase: p => { phase = p; }};
}
async function axeRun(page){ const has = await ev(page, () => typeof window.axe !== 'undefined'); if (!has) await ev(page, AXE);
  return ev(page, async tags => { const r = await axe.run(document, {runOnly: {type: 'tag', values: tags}, resultTypes: ['violations']});
    return r.violations.map(x => `${x.id} (${x.impact}) x${x.nodes.length}: ${x.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' | ')}`); }, TAGS, 45000); }
async function reflow(page){ const vp = page.viewportSize(); await page.setViewportSize({width: 320, height: 640}); await sleep(120);
  const meas = () => ev(page, () => { const W = innerWidth, sw = document.documentElement.scrollWidth, bad = [];
    if (sw > W + 1){ const scroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement){ const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
      const all = document.querySelectorAll('body *'); for (let i = 0; i < all.length && bad.length < 3; i++){ const el = all[i], r = el.getBoundingClientRect(); if (r.width && r.right > W + 2 && getComputedStyle(el).position !== 'fixed' && !scroller(el)) bad.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '')) + ' right=' + Math.round(r.right)); } }
    return {sw, bad}; });
  const a = await meas();
  await ev(page, css => { const s = document.createElement('style'); s.id = '__chkSpacing'; s.textContent = css; document.head.append(s); }, SPACING); await sleep(120);
  const b = await meas();
  await ev(page, () => { const s = document.getElementById('__chkSpacing'); if (s) s.remove(); }); await page.setViewportSize(vp); await sleep(80);
  return {a, b}; }
const reflowMsgs = (r, where) => [r.a.sw > 321 ? `${where}: scrolls sideways at 320 px (${r.a.sw} px; ${r.a.bad.join(', ')})` : '', r.b.sw > 321 ? `${where}: scrolls sideways at 320 px with text spacing (${r.b.sw} px; ${r.b.bad.join(', ')})` : ''].filter(Boolean);
const activeDesc = page => ev(page, () => { const a = document.activeElement; if (!a || a === document.body || a === document.documentElement) return 'BODY';
  return a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') + (a.dataset && Object.keys(a.dataset).length ? `[data-${Object.keys(a.dataset)[0]}]` : '') + (a.closest('dialog') ? ' (in dialog)' : ''); });
const closeDlg = page => ev(page, () => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); document.querySelectorAll('dialog[open]').forEach(x => x.close()); });

/* station walk: runs on the current station */
async function stationChecks(L, page, st, A){
  /* axe */
  const v = await axeRun(page); if (v.length) v.forEach(x => fail(L, 'axe', `${st}: ${x}`)); else pass(L, 'axe');
  /* reflow */
  const m = reflowMsgs(await reflow(page), st); if (m.length) m.forEach(x => fail(L, 'reflow', x)); else pass(L, 'reflow');
  /* judgment .go + counts; hold buttons */
  const g = await ev(page, () => { const vis = e => !!(e.offsetParent || e.getClientRects().length);
    const go = [...document.querySelectorAll('#station .btn.go, #dlg[open] .btn.go')].filter(vis).map(b => b.textContent.trim().replace(/\s+/g, ' ').slice(0, 60));
    const holds = [...document.querySelectorAll('#station button.hold, #station button[data-chk-hold]')].filter(b => vis(b) && !b.disabled && b.getAttribute('aria-disabled') !== 'true').map(b => b.id || b.textContent.trim().slice(0, 40));
    return {go, holds}; });
  A.goCounts.push(`${st}:${g.go.length}`); if (g.go.length && !A.firstGo && !/titration/.test(st)) A.firstGo = st;
  const bad = g.go.filter(t => JUDGE.test(t)); if (bad.length) bad.forEach(t => fail(L, 'judgment', `${st}: highlighted judgment step "${t}"`)); else pass(L, 'judgment');
  for (const id of g.holds){ if (A.holdSeen.has(st + id)) continue; A.holdSeen.add(st + id); await holdClick(L, page, st, id); }
}
async function holdClick(L, page, st, id){
  const r = await ev(page, async id => { const b = document.getElementById(id) || [...document.querySelectorAll('#station button.hold, #station button[data-chk-hold]')].find(x => x.textContent.trim().slice(0, 40) === id);
    if (!b) return {miss: true}; const sig = () => { try { const s = JSON.parse(JSON.stringify(Lab.S)); delete s.savedAt; return JSON.stringify(s); } catch (e) { return ''; } };
    const s0 = sig(); let pressed = false; const mo = new MutationObserver(() => { if (b.getAttribute('aria-pressed') === 'true') pressed = true; }); mo.observe(b, {attributes: true, attributeFilter: ['aria-pressed']});
    b.click(); await new Promise(r => setTimeout(r, 700)); mo.disconnect(); return {pressed, changed: sig() !== s0}; }, id);
  if (r.miss) return;
  if (!r.pressed && !r.changed) fail(L, 'hold', `${st}: hold button "${id}" does nothing on a plain click()`); else { pass(L, 'hold'); info(L, `hold "${id}" at ${st}: click ok`); }
  await closeDlg(page);
}

/* ---------- units typed in number boxes (engine, once per run; run last on its page: it swaps in a test calculation) ---------- */
async function unitsCheck(page){ return ev(page, async () => { const bad = [], sleep = ms => new Promise(r => setTimeout(r, ms));
  [['16.8304 g', 16.8304], ['21.6 °C', 21.6], ['-1.4°C', -1.4], ['434.1 nm', 434.1], ['723.7 mmHg', 723.7], ['0.952 atm', 0.952], ['2.7 cm³', 2.7], ['8.5 g/cm³', 8.5], ['7.8 amu', 7.8], ['-296 J', -296], ['4.53 kJ/mol', 4.53], ['10^-10', 1e-10], ['74 atoms', 74]]
    .forEach(([t, v]) => { const r = Lab.readNum(t); if (!(Math.abs(r.v - v) <= Math.abs(v) * 1e-9)) bad.push(`readNum("${t}") gave ${r.v} (${r.msg || ''})`); else if (typeof r.clean !== 'string' || /[a-z°³%]/i.test(r.clean.replace(/e-?\d+$|\^.*$/, ''))) bad.push(`readNum("${t}").clean kept the unit: "${r.clean}"`); });
  if (!/Type only the number/.test(Lab.readNum('0.1164 furlongs').msg || '')) bad.push('an unreadable entry does not say "Type only the number"');
  /* a test balance: type the display with " g" */
  const host = document.createElement('div'); host.id = '__units'; document.body.appendChild(host); let rec = null;
  const b = {id: 'chkU', type: 'ana', label: 'Unit test mass', item: () => 16.8304, onRecord: (raw, v) => { rec = {raw, v}; }};
  host.innerHTML = Lab.balanceHTML(b); Lab.wireBalance(b, () => { host.innerHTML = Lab.balanceHTML(b); Lab.wireBalance(b, () => {}); });
  document.querySelector('[data-bd="chkU"]').click(); document.querySelector('[data-bp="chkU"]').click(); await sleep(1500);
  const shown = document.getElementById('br_chkU').textContent.replace(/[^\d.\-]/g, ''); document.getElementById('bi_chkU').value = shown + ' g'; document.querySelector('[data-br="chkU"]').click();
  if (!rec) bad.push(`balance: "${shown} g" was not recorded (${(document.getElementById('bf_chkU') || {}).textContent || ''})`);
  else { if (rec.raw !== shown) bad.push(`balance: "${shown} g" was handed to the lab as "${rec.raw}" (should be "${shown}")`); if (!isFinite(+rec.raw)) bad.push(`balance: recorded text "${rec.raw}" is not a number (NaN later)`); }
  host.remove();
  /* a test calculation box: unit stripped and stored clean, unreadable entry uses no try, Show answer never NaN, ± on a negative box */
  Lab.setCalc({__u: {lab: 'Test mass (g)', want: () => 0.1454, dec: 4}, __n: {lab: 'Test (g)', want: () => NaN, dec: 4}, __m: {lab: 'Change (°C)', want: () => -1.4, dec: 1, sci: false}});
  const c = Lab.S.calc, box = document.createElement('div'); document.body.appendChild(box); box.innerHTML = Lab.cInput('__u') + Lab.cInput('__n') + Lab.cInput('__m'); Lab.wireCalc(box);
  const chk = (k, v) => { const el = document.getElementById('c_' + k); el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})); document.querySelector(`[data-ck="${k}"]`).click(); };
  chk('__u', '0.1454 furlongs'); if ((c.tries.__u || 0) !== 0) bad.push('calc: an unreadable entry used a try'); if (!/Type only the number/.test(c.fb.__u || '')) bad.push('calc: unreadable entry message is not "Type only the number"');
  chk('__u', '0.2000 g'); if (c.v.__u !== '0.2000') bad.push(`calc: "0.2000 g" was stored as "${c.v.__u}"`); if ((c.tries.__u || 0) !== 1) bad.push('calc: a readable wrong answer did not use one try');
  if (!/±/.test(box.querySelector('#row___m') ? box.querySelector('#row___m').textContent : '')) bad.push('calc: no ± button on a box whose answer is negative (×10ⁿ off)');
  c.tries.__n = 3; const nr = document.getElementById('row___n'), tmp = document.createElement('div'); tmp.innerHTML = Lab.cInput('__n'); nr.replaceWith(tmp.firstElementChild); Lab.wireCalc(box);
  const sb = document.querySelector('[data-cs="__n"]'); if (!sb) bad.push('calc: no Show answer button after 3 tries'); else { sb.click(); if (/NaN/.test(c.v.__n || '') || /NaN/.test(c.fb.__n || '') || c.ok.__n) bad.push(`calc: Show answer printed NaN or marked a NaN answer right ("${c.v.__n}")`); }
  box.remove();
  /* 2026-12-02 idea checklist: before typing no idea is named; the 💡 Hint button names one missing idea per tap (no part in parentheses);
     a covered idea shows ✅ with its name, a missing one only "One more idea to find"; hint use is saved and reported */
  const NM = ['Zebra idea alpha', 'Quokka idea beta', 'Narwhal idea gamma'], QQ = []; QQ[40] = {t: 'Test question', q: 'Explain.', hint: 'Look at your data.', sample: 'x',
    ideas: [[NM[0] + ' (value 2.5)', /zebra/i], [NM[1], /quokka/i], [NM[2], /narwhal/i]]};
  Lab.S.ans[40] = ''; if (Lab.S.ansHint) Lab.S.ansHint[40] = []; const qb = document.createElement('div'); qb.id = '__ideas'; document.body.appendChild(qb); qb.innerHTML = Lab.discHTML(QQ); Lab.wireDisc(qb, QQ);
  const txt = () => qb.textContent, named = () => NM.filter(n => txt().includes(n.split(' ')[0]));
  if (named().length) bad.push(`ideas: before typing the page names ${named().join(', ')}`);
  if (!/should cover 3 key ideas/.test(txt())) bad.push('ideas: before typing it does not say "Your answer should cover 3 key ideas"');
  const hb = qb.querySelector('[data-qh="40"]'); if (!hb) bad.push('ideas: no 💡 Hint button'); else {
    hb.click(); if (named().length !== 1 || !txt().includes('Think about: ' + NM[0])) bad.push(`ideas: first Hint tap should name exactly "${NM[0]}", named ${JSON.stringify(named())}`);
    if (/2\.5/.test(txt())) bad.push('ideas: the hint gave the part in parentheses (a value)');
    hb.click(); if (named().length !== 2) bad.push(`ideas: second Hint tap should name 2 ideas in all, named ${named().length}`); }
  const ta = qb.querySelector('#ans40'); ta.value = 'The narwhal part is clear.'; ta.dispatchEvent(new Event('input', {bubbles: true}));
  const il = qb.querySelector('#ideas40').textContent; if (!il.includes('✅ ' + NM[2])) bad.push('ideas: a covered idea does not show ✅ with its name');
  /* both missing ideas were named by the 2 Hint taps, so the list shows them as "💡 Think about:" (same as 1A and 3B), never as ✅ */
  if ((il.match(/One more idea to find/g) || []).length !== 0) bad.push('ideas: a hinted idea still shows "One more idea to find"');
  if (!il.includes('Think about: ' + NM[0]) || !il.includes('Think about: ' + NM[1]) || il.includes('✅ ' + NM[0])) bad.push('ideas: hinted ideas should show in the list as "💡 Think about: …"');
  if (/2\.5/.test(il)) bad.push('ideas: the list gave the part in parentheses (a value)');
  { ta.value = 'The narwhal part is clear.'; Lab.S.ansHint[40] = [0]; ta.dispatchEvent(new Event('input', {bubbles: true})); const il2 = qb.querySelector('#ideas40').textContent;
    if ((il2.match(/One more idea to find/g) || []).length !== 1 || il2.includes(NM[1])) bad.push('ideas: an idea not yet hinted is named, or no "One more idea to find" line');
    Lab.S.ansHint[40] = [0, 1]; }
  if (!(Lab.S.ansHint && Lab.S.ansHint[40] && Lab.S.ansHint[40].length === 2)) bad.push('ideas: hint reveals are not saved in S.ansHint');
  if (!/2 idea hints used/.test(Lab.answersHTML(QQ))) bad.push('ideas: the report does not say "2 idea hints used"');
  /* 2026-12-02 gate: 15 characters alone is not enough; half the key ideas (rounded up) or every missing idea hinted */
  { const keep = [Lab.S.ans[40], (Lab.S.ansHint || [])[40]]; Lab.S.ansHint = Lab.S.ansHint || [];
    Lab.S.ans[40] = 'zzzz zzzz zzzz zzzz'; Lab.S.ansHint[40] = []; if (Lab.discDone(QQ)) bad.push('ideas gate: a 15+ character answer with no key idea counts as done');
    Lab.S.ans[40] = 'zebra and quokka here'; if (!Lab.discDone(QQ)) bad.push('ideas gate: an answer with 2 of 3 ideas does not count as done');
    Lab.S.ans[40] = 'zebra is my idea here'; if (Lab.discDone(QQ)) bad.push('ideas gate: 1 of 3 ideas counts as done');
    Lab.S.ans[40] = 'zzzz zzzz zzzz zzzz'; Lab.S.ansHint[40] = [0, 1, 2]; if (!Lab.discDone(QQ)) bad.push('ideas gate: after Hint names every idea, the answer still does not count');
    Lab.S.ans[40] = keep[0]; Lab.S.ansHint[40] = keep[1] || []; }
  qb.remove(); Lab.S.ans.length = Math.min(Lab.S.ans.length, 40); if (Lab.S.ansHint) Lab.S.ansHint.length = Math.min(Lab.S.ansHint.length, 40);
  return bad; }); }

/* ---------- one lab ---------- */
async function checkLab(browser, base, L){
  const A = {goCounts: [], holdSeen: new Set(), firstGo: null};
  const P = await newPage(browser, base); CUR.ctx = P.ctx; const {page, errs, setPhase} = P;
  try {
    await page.goto(base + 'labs/' + L + '/?reset=1', {waitUntil: 'load', timeout: 30000}); await sleep(700);
    const ok = await ev(page, () => typeof Lab !== 'undefined' && !!Lab.cfg && !!Lab.S);
    if (!ok){ fail(L, 'console', 'Lab did not start (Lab / Lab.cfg missing)'); return; }
    await ev(page, () => { window.print = () => {}; if (typeof Lab.hold === 'function' && !Lab.hold.__chk){ const h = Lab.hold; Lab.hold = function(b, o){ if (b && b.dataset) b.dataset.chkHold = '1'; return h.apply(this, arguments); }; Lab.hold.__chk = 1; } });

    /* selfTest */
    setPhase('selfTest');
    const st = await ev(page, () => { if (typeof window.selfTest !== 'function') return {none: true}; try { const r = window.selfTest(); return {r: r === undefined ? null : JSON.parse(JSON.stringify(r))}; } catch (e) { return {err: String(e && e.message || e)}; } }, null, 60000);
    if (st.none) skip(L, 'selfTest', 'no selfTest()');
    else if (st.err) fail(L, 'selfTest', 'threw: ' + st.err);
    else { const r = st.r, good = r === 'OK' || r === true || (Array.isArray(r) && !r.length) || (r && typeof r === 'object' && !Array.isArray(r) && r.ok === true);
      if (good){ pass(L, 'selfTest'); info(L, 'selfTest → ' + JSON.stringify(r).slice(0, 80)); } else fail(L, 'selfTest', 'returned ' + JSON.stringify(r).slice(0, 300)); }

    /* credits & license */
    setPhase('credits');
    const cr = await ev(page, async () => { const out = {};
      const panel = [...document.querySelectorAll('details, section, aside, div, footer')].filter(e => /Credits\s*&(amp;)?\s*license/i.test(e.textContent || '')).pop();
      out.panel = !!panel; out.link = !!panel && [...panel.querySelectorAll('a')].some(a => a.getAttribute('href') === '../../credits.html');
      out.anyLink = [...document.querySelectorAll('a')].some(a => a.getAttribute('href') === '../../credits.html');
      out.license = !!document.querySelector('link[rel="license"][href="https://creativecommons.org/licenses/by/4.0/"]');
      const au = document.querySelector('meta[name="author"]'); out.author = !!(au && au.content.trim());
      try { Lab.S.name = Lab.S.name || 'Check Student'; const R = Lab.cfg.report; const h = (R.data ? R.data() : '') + (R.calc ? R.calc() : ''); out.report = /CC BY 4\.0/.test(h); out.reportLen = h.length; } catch (e) { out.reportErr = String(e.message || e);
        /* a fresh lab may have no data for its report: judge by the shared report header and the report functions' own text */
        try { const R = Lab.cfg.report; out.fallback = /CC BY 4\.0/.test((Lab.reportHeader ? Lab.reportHeader('Data') : '') + String(R.data) + String(R.calc));
          /* or: the engine wraps both report functions with its license line (lab.js: R.data = () => d0() + LIC_LINE) */
          if (!out.fallback && (R._lic === true || /LIC/.test(String(R.data)) && /LIC/.test(String(R.calc)))){ const src = performance.getEntriesByType('resource').map(x => x.name).find(n => /shared\/lab\.js/.test(n));
            if (src){ const t = await (await fetch(src)).text(); out.fallback = /LIC_LINE\s*=.*CC BY 4\.0/.test(t); out.viaEngine = out.fallback; } } } catch (e2) { out.fallback = false; } }
      return out; });
    if (!cr.panel) fail(L, 'credits', 'no "📜 Credits & license" panel'); else if (!cr.link) fail(L, 'credits', 'Credits & license panel has no link to ../../credits.html' + (cr.anyLink ? ' (a link exists elsewhere on the page)' : ''));
    if (!cr.license) fail(L, 'credits', 'no <link rel="license" href="https://creativecommons.org/licenses/by/4.0/">');
    if (!cr.author) fail(L, 'credits', 'no <meta name="author">');
    if (cr.reportErr){ info(L, 'credits: report.data()/calc() needs lab data on a fresh page (' + cr.reportErr.slice(0, 80) + '); checked the shared report header' + (cr.viaEngine ? ' and the engine license wrapper' : '') + ' instead'); if (!cr.fallback) fail(L, 'credits', 'report header / report functions do not say "CC BY 4.0"'); } else if (!cr.report) fail(L, 'credits', `report HTML (${cr.reportLen} chars) does not say "CC BY 4.0"`);
    pass(L, 'credits');

    /* live region */
    setPhase('live');
    const lv = await ev(page, async () => { const st = document.getElementById('station'), sr = document.getElementById('srSay'), out = {};
      out.stLive = st ? st.getAttribute('aria-live') : 'no #station'; out.sr = !!sr;
      if (sr){ const r = sr.getBoundingClientRect(), cs = getComputedStyle(sr); out.inside = !!(st && st.contains(sr)); out.polite = sr.getAttribute('aria-live') === 'polite'; out.hidden = cs.display !== 'none' && cs.visibility !== 'hidden' && r.width <= 2 && r.height <= 2; out.display = cs.display; out.w = Math.round(r.width); }
      out.others = [...document.querySelectorAll('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"]')].filter(e => e !== sr && e.id !== 'toast').length;
      const ids = Lab.cfg.stations.map(s => s.id); const to = ids[1] || ids[0];
      if (sr){ sr.textContent = ''; try { Lab.go(to); } catch (e) {} await new Promise(r => setTimeout(r, 350)); out.said = sr.textContent.trim().slice(0, 80); try { Lab.go(ids[0]); } catch (e) {} }
      return out; });
    if (lv.stLive) fail(L, 'live', `#station is aria-live="${lv.stLive}"`);
    if (!lv.sr) fail(L, 'live', 'no #srSay live region');
    else { if (lv.inside) fail(L, 'live', '#srSay is inside #station'); if (!lv.polite) fail(L, 'live', '#srSay is not aria-live="polite"'); if (!lv.hidden) fail(L, 'live', `#srSay is not visually hidden (display ${lv.display}, width ${lv.w}px)`); if (!lv.said) fail(L, 'live', 'Lab.go() announced nothing in #srSay'); }
    info(L, `live: other live regions on the page ${lv.others}` + (lv.said ? `; Lab.go says "${lv.said}"` : ''));
    pass(L, 'live');

    /* contrast of the current + done station tab */
    setPhase('contrast');
    const ct = await ev(page, async () => { const t = document.querySelector('#stations [aria-current="true"]'); if (!t) return {none: true}; const had = t.classList.contains('done'); t.classList.add('done');
      await new Promise(r => setTimeout(r, 600));   /* let any colour transition finish */
      const P = s => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]; };
      const over = (f, b) => { const a = f[3]; return [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1]; };
      const lum = c => { const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      /* candidate backgrounds: layers from the element up to the first opaque one; a gradient gives one candidate per color stop */
      const bgs = el => { const layers = []; for (let e = el; e; e = e.parentElement){ const cs = getComputedStyle(e); const grads = (cs.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(P);
          const c = P(cs.backgroundColor); layers.push({c, grads}); if ((c && c[3] >= 1) || grads.length) break; }
        let cands = [[255, 255, 255, 1]];
        for (let i = layers.length - 1; i >= 0; i--){ const L = layers[i]; let next = cands.map(b => L.c && L.c[3] > 0 ? over(L.c, b) : b);
          if (L.grads.length) next = next.flatMap(b => L.grads.map(g => over(g, b))); cands = next; }
        return cands; };
      const opac = el => { let o = 1; for (let e = el; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
      const parts = [t, ...t.querySelectorAll('*')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
      const res = parts.map(e => { const cs = getComputedStyle(e), f = P(cs.color), op = opac(e); const worst = Math.min(...bgs(e).map(b => { const fc = over([f[0], f[1], f[2], f[3] * op], b); return ratio(fc, b); }));
        return {what: e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).split(' ')[0] : '') + ' "' + e.textContent.trim().slice(0, 18) + '"', r: +worst.toFixed(2)}; });
      if (!had) t.classList.remove('done'); return {res}; });
    if (ct.none) skip(L, 'contrast', 'no current station tab');
    else { const low = ct.res.filter(x => x.r < 4.5); if (low.length) low.forEach(x => fail(L, 'contrast', `current+done tab ${x.what}: ${x.r}:1 (needs 4.5:1)`)); else pass(L, 'contrast');
      info(L, 'contrast current+done tab: ' + ct.res.map(x => x.r).join(', ')); }

    /* describe-it-in-words in the shared scale reader */
    setPhase('describe');
    const ds = await ev(page, async sweep => { const out = {}; const $ = id => document.getElementById(id);
      if (typeof Lab.readScale !== 'function') return {none: true};
      Lab.readScale({title: 'Check reading', value: 23.4, unit: 'mL', minor: 1, every: 10, mid: 5, dec: 1}, () => {});
      await new Promise(r => setTimeout(r, 250)); const dlg = $('dlg'); if (!dlg || !dlg.open) return {noDlg: true};
      const words = async () => { const btn = [...dlg.querySelectorAll('button')].find(b => /describe it in words/i.test(b.textContent)); if (!btn) return null;
        const before = new Set(dlg.innerText.split('\n').map(s => s.trim())); const sr = $('srSay'); if (sr) sr.textContent = '';
        btn.click(); await new Promise(r => setTimeout(r, 120));
        const added = dlg.innerText.split('\n').map(s => s.trim()).filter(s => s && !before.has(s)).join(' ');
        return (added + ' ' + (sr ? sr.textContent : '')).trim(); };
      const label = () => { const s = dlg.querySelector('#eyeSvg svg, svg[role="img"]'); return s ? s.getAttribute('aria-label') || '' : ''; };
      out.t1 = await words(); out.l1 = label(); out.all = [];
      /* every eye height from well above to well below (17 steps of the eye slider) */
      const trk = $('eyeTrk');
      if (out.t1 != null && trk && sweep){ trk.dispatchEvent(new KeyboardEvent('keydown', {key: 'Home', bubbles: true}));
        for (let i = 0; i < 17; i++){ const e = trk.getAttribute('aria-valuetext') || ''; out.all.push({e: (e.match(/^[^.]*/) || [''])[0].slice(0, 40), t: await words(), l: label()}); trk.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true})); } }
      dlg.close(); return out; }, !SWEPT); if (ds.all && ds.all.length) SWEPT = true;
    if (ds.none) fail(L, 'describe', 'Lab.readScale is missing');
    else if (ds.noDlg) fail(L, 'describe', 'Lab.readScale did not open #dlg');
    else { if (ds.t1 == null) fail(L, 'describe', 'reading dialog has no "🗣 Describe it in words" button');
      else [['first view', ds.t1], ...ds.all.map(x => [x.e || 'eye ?', x.t])].forEach(([w, t]) => { if (!t) fail(L, 'describe', `${w}: Describe it in words gave no text`);
        else { const m = t.match(VERDICT); if (m) fail(L, 'describe', `${w}: words contain the verdict word "${m[0]}": "${t.slice(0, 160)}"`); if (/23\.4/.test(t)) fail(L, 'describe', `${w}: words give away the reading 23.4: "${t.slice(0, 160)}"`); } });
      [['first view', ds.l1], ...ds.all.map(x => [x.e || 'eye ?', x.l])].forEach(([w, l]) => { const m = l.match(/\b(good|correct|right|perfect)\b|✓/i); if (m) fail(L, 'describe', `${w}: close-up label gives a verdict ("${m[0]}"): "${l.slice(0, 140)}"`); if (/23\.4/.test(l)) fail(L, 'describe', `${w}: close-up label gives away the reading: "${l.slice(0, 140)}"`); });
      if (ds.t1) info(L, 'describe: "' + ds.t1.slice(0, 120) + '"');
      pass(L, 'describe'); }
    await closeDlg(page);

    /* Lab.hold answers a plain click (engine) */
    setPhase('hold');
    const hk = await ev(page, async () => { if (typeof Lab.hold !== 'function') return -1; let n = 0; const b = document.createElement('button'); b.textContent = 'Hold check'; b.style.position = 'fixed'; b.style.left = '-999px'; document.body.appendChild(b);
      Lab.hold(b, {tick: () => { n++; }}); b.click(); await new Promise(r => setTimeout(r, 650)); b.remove(); return n; });
    if (hk < 0) fail(L, 'hold', 'Lab.hold is missing'); else if (!hk) fail(L, 'hold', 'Lab.hold: a plain click() gave no ticks'); else pass(L, 'hold');

    /* make sure axe really runs: a picture with no alt text must be caught (once per run) */
    if (!AXE_OK){ await ev(page, () => { const i = document.createElement('img'); i.id = '__chkImg'; i.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='; i.width = 20; i.height = 20; document.querySelector('main, body').appendChild(i); });
      const v = await axeRun(page); await ev(page, () => { const i = document.getElementById('__chkImg'); if (i) i.remove(); });
      if (!v.some(x => /^image-alt/.test(x))) fail(L, 'axe', 'axe self-test: a picture with no alt text was NOT reported, so axe results cannot be trusted'); else AXE_OK = true; }
    /* station walk */
    const sts = await ev(page, () => Lab.cfg.stations.map(s => ({id: s.id, open: (() => { try { return !!s.open(); } catch (e) { return false; } })()})));
    const walk = QUICK ? sts.slice(0, 1) : sts; let calcSt = null;
    for (const s of walk){ setPhase('station ' + s.id);
      const g = await ev(page, id => { try { document.getElementById('dlg').open && document.getElementById('dlg').close(); Lab.go(id); return ''; } catch (e) { return String(e.message || e); } }, s.id);
      if (g){ skip(L, 'axe'); info(L, `SKIP station ${s.id}: Lab.go threw (${g.slice(0, 100)})`); continue; }
      await sleep(300); await closeDlg(page);
      if (!s.open) info(L, `station ${s.id} is locked for a new student; opened with Lab.go for the check`);
      if (!calcSt && await ev(page, () => !!document.querySelector('#station [data-ck]') && !!document.querySelector('#station .crow input.num:not([readonly])'))) calcSt = s.id;
      await stationChecks(L, page, s.id, A); }
    info(L, '.go buttons per station: ' + A.goCounts.join(' '));

    /* focus */
    setPhase('focus');
    await ev(page, id => Lab.go(id), sts[0].id); await sleep(250);
    const enterOn = async (sel, what) => { const f = await ev(page, s => { const e = document.querySelector(s); if (!e) return 'missing'; e.scrollIntoView({block: 'center'}); e.focus(); return document.activeElement === e ? '' : 'cannot focus'; }, sel);
      if (f === 'missing') return info(L, `focus: no ${what} to test`), null;
      if (f){ fail(L, 'focus', `${what}: ${f}`); return null; }
      await page.keyboard.press('Enter'); await sleep(350); const a = await activeDesc(page);
      if (a === 'BODY') fail(L, 'focus', `Enter on ${what} left focus on <body>`); else pass(L, 'focus');
      await closeDlg(page); return a; };
    await ev(page, () => { const t = [...document.querySelectorAll('#stations [data-st]')]; const o = t.filter(b => b.getAttribute('aria-disabled') !== 'true'); const c = o.find(b => b.getAttribute('aria-current') !== 'true') || o[0]; if (c) c.setAttribute('data-chk-tab', '1'); });
    await enterOn('#stations [data-chk-tab]', 'station tab');
    await ev(page, id => Lab.go(id), A.firstGo || sts[0].id); await sleep(250);
    await ev(page, () => { const vis = e => !!(e.offsetParent || e.getClientRects().length); const g = [...document.querySelectorAll('#station .btn.go:not([disabled])')].find(b => vis(b) && !/print|pdf/i.test(b.textContent)); if (g) g.setAttribute('data-chk-step', '1'); });
    await enterOn('#station [data-chk-step]', 'highlighted step button');
    if (calcSt){ await ev(page, id => Lab.go(id), calcSt); await sleep(250);
      const k = await ev(page, () => { const i = [...document.querySelectorAll('#station .crow input.num:not([readonly])')].find(e => document.querySelector(`[data-ck="${e.id.slice(2)}"]`)); return i ? i.id.slice(2) : null; });
      if (k){ const typeTry = v => ev(page, ([k, v]) => { const e = document.getElementById('c_' + k); if (e){ e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); } }, [k, v]);
        await typeTry('1'); await enterOn(`[data-ck="${k}"]`, `calc ✓ (${k}, ${calcSt})`);
        await enterOn(`[data-ch="${k}"]`, `calc 💡 (${k})`);
        for (const v of ['2', '3', '4']){ if (await ev(page, k => !!document.querySelector(`[data-cs="${k}"]`), k)) break; await typeTry(v); await ev(page, k => { const b = document.querySelector(`[data-ck="${k}"]`); if (b) b.click(); }, k); await sleep(120); }
        if (await ev(page, k => !!document.querySelector(`[data-cs="${k}"]`), k)) await enterOn(`[data-cs="${k}"]`, `calc 👀 Show answer (${k})`); else info(L, 'focus: 👀 Show answer did not open (a typed try was right?)'); }
    } else info(L, 'focus: no calculation box found');

    /* 12b titration bench on a small phone */
    if (L === '12b'){ setPhase('12b titration bench');
      const d = await ev(page, () => { try { const s = Lab.S; s.calc.ok.refF = true; s.calc.ok.refMM = true; s.calc.v.refF = s.calc.v.refF || 'H2C2O4·2H2O'; s.calc.v.refMM = s.calc.v.refMM || '126.07';
          Object.assign(s.bur, {di: 3, na: 3, filmC: s.env.M, filled: true, R: 1.2, c: s.env.M, bubble: 0, bubbleSet: true, fills: 1});
          const t = newTrial(1); Object.assign(t, {ph: 'titr', w: Object.assign(t.w, {solid: 0.11, rec: '0.1100', doors: 'closed'}), water: 10, dissolved: true, ind: 2, white: true, c: s.env.M, init: '1.20', Ri: 1.2});
          s.p1.trials = [t]; s.p1.cur = 0; Lab.save(); Lab.go('p1'); return ''; } catch (e) { return String(e.message || e); } });
      if (d){ skip(L, 'phone', 'could not drive 12b to the titration bench: ' + d); }
      else { await page.setViewportSize({width: 375, height: 667}); await sleep(400);
        const ph = await ev(page, () => { const vis = e => !!(e.offsetParent || e.getClientRects().length); const sc = document.querySelector('#station .scene');
          const ctl = [...document.querySelectorAll('#station button')].filter(b => vis(b) && /1 drop|½ drop|hold/i.test(b.textContent));
          if (!sc || !ctl.length) return {miss: !sc ? 'no #station .scene' : 'no drop controls'};
          (ctl[0].closest('.drip') || ctl[0]).scrollIntoView({block: 'start'}); const H = innerHeight, pin = [sc, sc.closest('.scenecol')].filter(Boolean).map(e => getComputedStyle(e).position).find(p => p === 'sticky' || p === 'fixed') || '', box = e => { const r = e.getBoundingClientRect(); return {t: Math.round(r.top), b: Math.round(r.bottom)}; };
          return {H, pin, scene: box(sc), ctl: ctl.map(b => { const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return {x: b.textContent.trim().slice(0, 24), ...box(b), covered: !!hit && hit !== b && !b.contains(hit) && r.top >= 0 && r.bottom <= H, by: hit ? (hit.closest('.scene') ? '#station .scene' : hit.tagName.toLowerCase() + (hit.id ? '#' + hit.id : '') + (typeof hit.className === 'string' && hit.className ? '.' + hit.className.split(' ')[0] : '')) : ''}; })}; });
        await sleep(100);
        if (ph.miss) fail(L, 'phone', '12b titration bench: ' + ph.miss);
        else { const off = [{x: 'flask picture', ...ph.scene}, ...ph.ctl].filter(o => o.t < -1 || o.b > ph.H + 1);
          if (ph.pin) fail(L, 'phone', `375x667 titration bench: the flask picture is pinned (position: ${ph.pin}); since 2026-12-02 it scrolls with the page on phones`);
          ph.ctl.filter(c => c.covered).forEach(c => fail(L, 'phone', `375x667 titration bench: "${c.x}" is covered by ${c.by} on top of it`));
          if (off.length) fail(L, 'phone', `375x667 titration bench: not on screen together: ${off.map(o => `${o.x} (${o.t}..${o.b})`).join(', ')}`); else pass(L, 'phone');
          info(L, `phone: screen ${ph.H}, picture ${ph.scene.t}..${ph.scene.b}, controls ${ph.ctl.map(c => c.t + '..' + c.b).join(' ')}`); }
        await page.setViewportSize({width: 375, height: 812}); await sleep(150);
        /* the titration bench: judgment highlights and the hold buttons */
        if (!QUICK) await stationChecks(L, page, 'p1-titration', A); }
    }
    /* last on this page: the units check swaps in its own test calculation boxes */
    if (!UNITS && !QUICK){ UNITS = true; setPhase('units'); await closeDlg(page); (await unitsCheck(page)).forEach(m => fail(L, 'units', m)); pass(L, 'units'); }
  } finally {
    const e = [...new Set(errs)]; if (e.length) e.slice(0, 6).forEach(x => fail(L, 'console', x)); else pass(L, 'console');
    await P.ctx.close().catch(() => {});
  }
}

/* ---------- hub pages ---------- */
async function checkPage(browser, base, name, file){
  if (!fs.existsSync(path.join(ROOT, file))){ COLS.forEach(c => skip(name, c)); info(name, `${file} does not exist yet: SKIP`); return; }
  const P = await newPage(browser, base); const {page, errs} = P;
  try { await page.goto(base + file, {waitUntil: 'load', timeout: 30000}); await sleep(600);
    const v = await axeRun(page); if (v.length) v.forEach(x => fail(name, 'axe', x)); else pass(name, 'axe');
    const m = reflowMsgs(await reflow(page), file); if (m.length) m.forEach(x => fail(name, 'reflow', x)); else pass(name, 'reflow');
  } finally { const e = [...new Set(errs)]; if (e.length) e.slice(0, 6).forEach(x => fail(name, 'console', x)); else pass(name, 'console'); await P.ctx.close().catch(() => {}); }
}

/* ---------- first-time tour (one lab, a new student) ---------- */
async function checkTour(browser, base){ const name = 'tour(5a)';
  if (!tourBody){ skip(name, 'focus', 'games/brand/tour.v1.js not found next to this repo'); return; }
  const P = await newPage(browser, base, {tourSeen: false}); const {page, errs} = P;
  try { await page.goto(base + 'labs/5a/?reset=1', {waitUntil: 'load', timeout: 30000}); await sleep(1500);
    const open = await ev(page, () => !!document.querySelector('.ddtour-pop'));
    if (!open) fail(name, 'focus', 'the first-time tour did not open for a new student');
    else { const inTour = await ev(page, () => !!(document.activeElement && document.activeElement.closest('.ddtour-pop')));
      if (!inTour) fail(name, 'focus', 'tour opened but focus is not in the tour card');
      await page.keyboard.press('Escape'); await sleep(300);
      const r = await ev(page, () => ({open: !!document.querySelector('.ddtour-pop'), body: !document.activeElement || document.activeElement === document.body}));
      if (r.open) fail(name, 'focus', 'Escape did not close the tour'); else if (r.body) fail(name, 'focus', 'after Escape focus is on <body>'); else pass(name, 'focus'); }
  } finally { const e = [...new Set(errs)]; if (e.length) e.slice(0, 6).forEach(x => fail(name, 'console', x)); else pass(name, 'console'); await P.ctx.close().catch(() => {}); }
}

/* ---------- main ---------- */
(async () => {
  const t0 = Date.now(); const srv = await serve(); const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch();
  console.log(`CHEM 3A Virtual Lab Hub check · ${LABS.length} lab(s)${QUICK ? ' · quick' : ''} · serving ${ROOT}`);
  if (!only.length){ for (const [n, f] of HUB_PAGES) await checkPage(browser, base, n, f); await checkTour(browser, base); }
  for (const L of LABS){ const s = Date.now(); console.log(`-- ${L}`);
    let timer; const to = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`timed out after ${LAB_MS / 1000} s`)), LAB_MS); });
    try { await Promise.race([checkLab(browser, base, L), to]); }
    catch (e) { if (CUR.ctx) await CUR.ctx.close().catch(() => {}); fail(L, 'console', 'check stopped: ' + String(e.message || e).split('\n')[0].slice(0, 200)); }
    clearTimeout(timer); info(L, `done in ${((Date.now() - s) / 1000).toFixed(0)} s`); }
  await browser.close().catch(() => {}); srv.close();
  /* summary table */
  const W = 9, head = 'page'.padEnd(11) + COLS.map(c => c.padEnd(W)).join('');
  console.log('\n' + head + '\n' + '-'.repeat(head.length));
  for (const n of ORDER){ const r = R[n]; console.log(n.padEnd(11) + COLS.map(c => (r[c] || '-').padEnd(W)).join('')); }
  const sec = Math.round((Date.now() - t0) / 1000);
  console.log(nFail ? `\nchem3alabs check: ${nFail} FAIL line(s) in ${ORDER.filter(n => COLS.some(c => R[n][c] === 'FAIL')).length} page(s) · ${sec}s` : `\nchem3alabs check passed · ${sec}s`);
  process.exit(nFail ? 1 : 0);
})().catch(e => { console.log('FAIL check crashed: ' + (e && e.stack || e)); process.exit(1); });
