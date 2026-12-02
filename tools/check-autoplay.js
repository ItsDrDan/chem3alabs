#!/usr/bin/env node
/* CHEM 3A Virtual Lab Hub: finished-lab check. For every lab, a careful student finishes the whole lab through the page's own
   controls (window.autoPlay(), test hosts only), then:
     done      every station before the report is done
     calc      every calculation box is marked correct, none by 👀 Show answer
     gaps      PDF 1 (Data) and PDF 2 (Calculations, Results & Questions) have no "—", empty cell, NaN, undefined or Infinity where data belongs
     pdf       both PDFs render with Chromium page.pdf (Letter, 0.4 in margins, print media); page counts are printed
     console   no console errors or page errors on the way
   and once per run:
     live      on a non-local host window.autoPlay and Lab.auto do not exist (students cannot finish a lab from the console)
   Usage (from github/):  NODE_PATH=node_modules ~/.local/node/bin/node chem3alabs/tools/check-autoplay.js [--lab 2a,12b] [--out <folder for the PDFs>]
   Serves this repo from a tiny in-process web server on 127.0.0.1 (no network). Exits 1 if anything failed. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const GITHUB = path.resolve(__dirname, '..', '..');
const req = m => { try { return require(m); } catch (e) { return require(path.join(GITHUB, 'node_modules', m)); } };
const {chromium} = req('playwright');
const ROOT = path.resolve(__dirname, '..');
const ALL_LABS = ['0a', '1a', '2a', '3a', '3z', '4a', '4b', '5a', '6a', '7a', '8a', '9a', '10a', '11a', '12a', '12b'];
const TOUR_URL = 'https://itsdrdan.github.io/games/brand/tour.v1.js';
const argv = process.argv.slice(2), only = []; let OUT = null;
argv.forEach((a, i) => { if (a === '--lab' && argv[i + 1]) only.push(...argv[i + 1].split(',')); if (a === '--out' && argv[i + 1]) OUT = path.resolve(argv[i + 1]); });
const LABS = only.length ? ALL_LABS.filter(l => only.includes(l)) : ALL_LABS;
if (only.length && LABS.length !== only.length){ console.log('FAIL unknown lab id(s): ' + only.filter(l => !ALL_LABS.includes(l)).join(', ')); process.exit(1); }
if (OUT) fs.mkdirSync(OUT, {recursive: true});
const AUTO_MS = 240000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.txt': 'text/plain'};
const fileFor = p => { let f = path.join(ROOT, p); if (!f.startsWith(ROOT)) return null; try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) {} return fs.existsSync(f) ? f : null; };
function serve(){ return new Promise(res => { const srv = http.createServer((q, s) => { let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch (e) { s.writeHead(400); return s.end(); }
    const f = fileFor(p); if (!f){ s.writeHead(404); return s.end('not found'); }
    s.writeHead(200, {'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store'}); fs.createReadStream(f).pipe(s); });
  srv.listen(0, '127.0.0.1', () => res(srv)); }); }
const tourBody = (() => { try { return fs.readFileSync(path.join(GITHUB, 'games', 'brand', 'tour.v1.js')); } catch (e) { return ''; } })();
async function newCtx(browser, base, host){ const ctx = await browser.newContext({viewport: {width: 1280, height: 900}, deviceScaleFactor: 1});
  await ctx.addInitScript(ids => { try { ids.forEach(id => localStorage.setItem('ddTour.chem3alabs-' + id, '1')); } catch (e) {} }, ALL_LABS);
  await ctx.route('**/*', r => { const u = r.request().url();
    if (base && u.startsWith(base)) return r.continue();
    if (host && u.startsWith(host)){ const f = fileFor(decodeURIComponent(new URL(u).pathname)); return f ? r.fulfill({path: f, contentType: MIME[path.extname(f).toLowerCase()]}) : r.fulfill({status: 404, body: 'nf'}); }
    if (u.split('?')[0] === TOUR_URL) return r.fulfill({status: 200, contentType: 'text/javascript', body: tourBody});
    if (/^(data|blob):/.test(u)) return r.continue();
    return r.fulfill({status: 200, contentType: /\.js(\?|$)/.test(u) ? 'text/javascript' : 'text/plain', body: ''}); });
  return ctx; }
/* places in a report where data should be and is not */
function gaps(html){ const out = [], body = html.replace(/<p class="lic">[\s\S]*?<\/p>/, '');
  const pats = [[/<td(?! class="blank")[^>]*>\s*(—|-|–)?\s*<\/td>/g, 'empty or "—" table cell'], [/>\s*—\s*</g, '"—" where a value belongs'], [/NaN|undefined|Infinity|\[object/g, 'bad number'],
    [/_{4,}/g, 'blank line'], [/<b>\s*<\/b>|<b>\s*(g|mL|°C|M|%|s|J|kJ)\s*<\/b>/g, 'empty bold value'], [/\(\s*\)|=\s*<\/|=\s*<br>/g, 'missing number in a worked line']];
  for (const [re, what] of pats){ let m; while ((m = re.exec(body))){ const ctx = body.slice(Math.max(0, m.index - 90), m.index + m[0].length + 30).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|').replace(/\s+/g, ' ');
      out.push(`${what}: …${ctx}…`); if (out.length > 12) return out; } }
  return out; }
const countPages = buf => (buf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) || []).length;

(async () => {
  const t0 = Date.now(), srv = await serve(), base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch(); let nFail = 0; const rows = [];
  console.log(`CHEM 3A finished-lab check (autoPlay + PDFs) · ${LABS.length} lab(s) · serving ${ROOT}`);
  for (const L of LABS){ const s0 = Date.now(), fails = [], row = {lab: L};
    const ctx = await newCtx(browser, base), page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push('page error: ' + String(e.message).split('\n')[0].slice(0, 200)));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
    page.on('dialog', d => d.dismiss().catch(() => {}));
    try {
      await page.goto(base + 'labs/' + L + '/?reset=1', {waitUntil: 'load', timeout: 30000}); await sleep(600);
      const has = await page.evaluate(() => typeof window.autoPlay === 'function' && (typeof Lab !== 'undefined' && !!Lab.auto));
      if (!has){ fails.push('no window.autoPlay() (or no Lab.auto) on the test host'); throw 0; }
      await page.evaluate(() => { window.print = () => {}; });
      const r = await Promise.race([page.evaluate(async () => { try { await autoPlay(); return ''; } catch (e) { return 'autoPlay threw: ' + (e && e.message || e); } }),
        sleep(AUTO_MS).then(() => `autoPlay did not finish in ${AUTO_MS / 1000} s`)]);
      if (r) fails.push(r);
      const st = await page.evaluate(() => { const s = Lab.auto.state(); return {...s, station: Lab.S.station, notes: Lab.S.notes.slice(0, 8)}; });
      row.station = st.station;
      if (st.undone.length) fails.push('stations not done: ' + st.undone.join(', '));
      if (st.notOk.length) fails.push('calculation boxes not marked correct: ' + st.notOk.join(', '));
      if (st.shown.length) fails.push('answers shown (should be worked): ' + st.shown.join(', '));
      if (st.notes.length) row.notes = st.notes;
      if (st.unseen.length) row.unseen = st.unseen;   /* optional boxes this run never drew (printed for information) */
      /* the report station itself draws (practice mode without a make-up link) */
      await page.evaluate(() => { Lab.S.name = Lab.S.name || 'Test Student'; Lab.auto.go('report'); });
      const rep = await page.evaluate(() => Lab.auto.report());
      for (const [k, html] of Object.entries(rep)){ const g = gaps(html); g.forEach(x => fails.push(`${k === 'data' ? 'PDF 1 (Data)' : 'PDF 2 (Calc)'} ${x}`)); }
      /* both PDFs, the way the 🖨️ buttons print them (lab.js pr(): #report gets the HTML, then print) */
      row.pages = {};
      for (const k of ['data', 'calc']){ await page.evaluate(k => { document.getElementById('report').innerHTML = Lab.cfg.report[k](); }, k);
        await page.emulateMedia({media: 'print'});
        const buf = await page.pdf({format: 'Letter', margin: {top: '0.4in', bottom: '0.4in', left: '0.4in', right: '0.4in'}, printBackground: true});
        await page.emulateMedia({media: 'screen'});
        row.pages[k] = countPages(buf); if (OUT) fs.writeFileSync(path.join(OUT, `${L}-${k}.pdf`), buf);
        const wide = await page.evaluate(() => { const W = document.getElementById('report').getBoundingClientRect().width; return [...document.querySelectorAll('#report table, #report svg, #report img')].filter(e => e.getBoundingClientRect().width > W + 2).length; });
        if (row.pages[k] < 1) fails.push(`PDF ${k}: no pages`); if (wide) fails.push(`PDF ${k}: ${wide} table(s) or picture(s) wider than the page`); }
      await page.evaluate(() => { document.getElementById('report').innerHTML = ''; });
    } catch (e) { if (e !== 0) fails.push('check stopped: ' + String(e && e.message || e).split('\n')[0].slice(0, 200)); }
    [...new Set(errs)].slice(0, 6).forEach(x => fails.push(x));
    await ctx.close().catch(() => {});
    row.s = Math.round((Date.now() - s0) / 1000); row.fails = fails; rows.push(row); if (fails.length) nFail++;
    console.log(`${fails.length ? 'FAIL' : 'ok  '} ${L.padEnd(4)} ${row.pages ? `PDF pages data ${row.pages.data}, calc ${row.pages.calc}` : ''} · ${row.s} s${row.notes ? ' · notes: ' + row.notes.join(' / ').slice(0, 200) : ''}${row.unseen ? ' · boxes not drawn: ' + row.unseen.join(', ') : ''}`);
    fails.forEach(f => console.log('     ' + f)); }
  { /* the live site must ignore autoPlay(): one lab from a non-local host (routed to these files) */
    const host = 'http://live.chem3a.test/', ctx = await newCtx(browser, null, host), page = await ctx.newPage();
    await page.goto(host + 'labs/' + LABS[0] + '/?reset=1', {waitUntil: 'load'}); await sleep(500);
    const live = await page.evaluate(() => { try { window.autoPlay = async () => 'x'; } catch (e) {} return {ap: typeof window.autoPlay, kit: typeof Lab === 'undefined' ? 'no Lab' : typeof Lab.auto, lic: !!document.querySelector('#licBox')}; });
    if (live.ap !== 'undefined' || live.kit !== 'undefined' || !live.lic){ nFail++; console.log('FAIL live-host: ' + JSON.stringify(live)); } else console.log('ok   live-host (autoPlay and Lab.auto off, license card on)');
    await ctx.close(); }
  await browser.close(); srv.close();
  console.log(nFail ? `\nchem3alabs autoplay check: ${nFail} FAIL · ${Math.round((Date.now() - t0) / 1000)} s` : `\nchem3alabs autoplay check passed · ${Math.round((Date.now() - t0) / 1000)} s`);
  if (OUT) fs.writeFileSync(path.join(OUT, 'autoplay.json'), JSON.stringify(rows, null, 1));
  process.exit(nFail ? 1 : 0);
})().catch(e => { console.log('FAIL check crashed: ' + (e && e.stack || e)); process.exit(1); });
