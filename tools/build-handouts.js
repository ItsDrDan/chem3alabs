#!/usr/bin/env node
/* CHEM 3A Virtual Lab Hub: build handouts/index.html from handouts/<lab id>.md.
   Run from the repo root:   ~/.local/node/bin/node tools/build-handouts.js
   No dependencies. A missing handout is skipped with a warning, so this can run any time.
   Markdown subset: # / ## / ### headings, paragraphs, "- " and "1. " lists (nested by 2-space indent),
   **bold**, *italic*, `code`, [links](url), pipe tables. Everything else is shown as plain, escaped text. */
'use strict';
const fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'handouts');
const OUT = path.join(DIR, 'index.html');
const LABS = [
  ['0a', 'Exp 0a Lab Exploration'], ['1a', 'Exp 1a Making Measurements'], ['2a', 'Exp 2a Atomic Mass'],
  ['3a', 'Exp 3a Electrons in Atoms'], ['3z', 'Exp 3z Found or Forgery'], ['4a', 'Exp 4a Law of Constant Composition'],
  ['4b', 'Exp 4b Rolling for Compound Initiative'], ['5a', 'Exp 5a Empirical Formula'], ['6a', 'Exp 6a Molecular Modeling'],
  ['7a', 'Exp 7a Calorimetry'], ['8a', 'Exp 8a Gas Constant R'], ['9a', 'Exp 9a Solutions and Dilutions'],
  ['10a', 'Exp 10a Types of Reactions'], ['11a', 'Exp 11a Synthesis of Alum'], ['12a', 'Exp 12a pH of Household Items'],
  ['12b', 'Exp 12b Citric Acid in Soda']];

const SITE = 'https://itsdrdan.github.io/chem3alabs/handouts/';   /* printed links show the full address */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------- inline: code, links, bold, italic ---------- */
function inline(src){
  const keep = [];
  const hold = html => `\u0000${keep.push(html) - 1}\u0000`;
  let s = String(src);
  s = s.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
    const safe = /^(https?:|mailto:|#|\.{0,2}\/|[\w.-]+(\/|\.|#|$))/i.test(u) && !/^javascript:/i.test(u);
    if (!safe) return hold(esc(t));
    const ext = /^https?:/i.test(u) ? ' rel="noopener"' : '';
    let full = u; try { full = new URL(u, SITE).href; } catch (e) {}
    return hold(`<a href="${esc(u)}" data-url="${esc(full)}"${ext}>${fmt(esc(t))}</a>`); });
  s = fmt(esc(s));
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]);
}
function fmt(s){
  return s.replace(/\*\*([^*]+?)\*\*/g, '<b>$1</b>').replace(/__([^_]+?)__/g, '<b>$1</b>')
          .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<i>$2</i>')
          .replace(/(^|[^_\w])_([^_\s][^_]*?)_(?![_\w])/g, '$1<i>$2</i>');
}

/* ---------- blocks ---------- */
const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const isTableRow = l => /^\s*\|.*\|\s*$/.test(l);
const isSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const cells = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));

function markdown(md, id, title){
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out = []; let i = 0, nTable = 0, firstH1 = true;
  const blank = l => /^\s*$/.test(l);
  const startsBlock = l => /^#{1,6}\s/.test(l) || LIST_RE.test(l) || isTableRow(l);
  while (i < lines.length){
    const l = lines[i];
    if (blank(l)){ i++; continue; }
    /* headings: # -> h2 (the page h1 is the handouts page title) */
    let m = l.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (m){ const lv = Math.min(6, m[1].length + 1);
      if (m[1].length === 1 && firstH1){ firstH1 = false; out.push(`<h2 id="${id}-title">${inline(m[2])}</h2>`); }
      else out.push(`<h${lv}>${inline(m[2])}</h${lv}>`);
      i++; continue; }
    /* table */
    if (isTableRow(l) && i + 1 < lines.length && isSep(lines[i + 1])){
      const head = cells(l), align = cells(lines[i + 1]).map(c => /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : '');
      i += 2; const rows = [];
      while (i < lines.length && isTableRow(lines[i])){ rows.push(cells(lines[i])); i++; }
      nTable++;
      const st = k => align[k] ? ` style="text-align:${align[k]}"` : '';
      out.push(`<div class="tblwrap" role="region" aria-label="${esc(title)}, table ${nTable}" tabindex="0"><table>`
        + `<thead><tr>${head.map((c, k) => `<th scope="col"${st(k)}>${inline(c)}</th>`).join('')}</tr></thead><tbody>`
        + rows.map(r => `<tr>${head.map((_, k) => `<td${st(k)}>${inline(r[k] || '')}</td>`).join('')}</tr>`).join('')
        + `</tbody></table></div>`);
      continue; }
    /* list (nested by indent) */
    if (LIST_RE.test(l)){
      const items = [];
      while (i < lines.length){
        const t = lines[i];
        const lm = t.match(LIST_RE);
        if (lm){ items.push({ind: lm[1].replace(/\t/g, '  ').length, ol: /\d/.test(lm[2]), start: parseInt(lm[2], 10), text: lm[3]}); i++; continue; }
        if (blank(t)){ /* a blank line ends the list unless the next line is still part of it */
          const nx = lines[i + 1];
          if (nx !== undefined && (LIST_RE.test(nx) || /^\s{2,}\S/.test(nx))){ i++; continue; }
          break; }
        if (/^\s+\S/.test(t) && items.length && !startsBlock(t.trim())){ items[items.length - 1].text += ' ' + t.trim(); i++; continue; }
        if (!startsBlock(t) && items.length){ items[items.length - 1].text += ' ' + t.trim(); i++; continue; }
        break; }
      out.push(renderList(items));
      continue; }
    /* paragraph */
    const para = [l.trim()]; i++;
    while (i < lines.length && !blank(lines[i]) && !startsBlock(lines[i])){ para.push(lines[i].trim()); i++; }
    out.push(`<p>${para.map(inline).join(' ')}</p>`);
  }
  return out.join('\n');
}

function renderList(items){
  let k = 0;
  function level(ind){
    const first = items[k], tag = first.ol ? 'ol' : 'ul';
    const start = first.ol && first.start > 1 ? ` start="${first.start}"` : '';
    let html = `<${tag}${start}>`;
    while (k < items.length && items[k].ind >= ind){
      if (items[k].ind > ind){ html = html.replace(/<\/li>$/, '') + level(items[k].ind) + '</li>'; continue; }
      if (items[k].ol !== first.ol) break;   /* a different list type at the same level starts a new list */
      html += `<li>${inline(items[k].text)}</li>`; k++; }
    return html + `</${tag}>`;
  }
  let html = '';
  while (k < items.length) html += level(items[k].ind);
  return html;
}

/* ---------- page ---------- */
if (require.main !== module){ module.exports = {markdown, inline}; return; }
const found = [], missing = [];
for (const [id, name] of LABS){
  const f = path.join(DIR, id + '.md');
  if (!fs.existsSync(f)){ missing.push(id); continue; }
  const md = fs.readFileSync(f, 'utf8');
  const h1 = (md.match(/^#\s+(.+?)\s*#*\s*$/m) || [])[1];
  const title = h1 ? h1.replace(/[*_`]/g, '') : name;
  let body = markdown(md, id, title);
  if (!h1) body = `<h2 id="${id}-title">${esc(name)}</h2>\n` + body;
  found.push({id, name, title, body});
}
const extra = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => /\.md$/.test(f) && !LABS.some(([id]) => id + '.md' === f)) : [];
if (extra.length) console.warn(`warning: not a lab id, skipped: ${extra.join(', ')}`);
if (missing.length) console.warn(`warning: no handout yet for ${missing.join(', ')} (skipped)`);

const toc = found.length
  ? `<nav class="htoc" aria-label="Handouts"><h2 id="tocH">Contents</h2><ol>${found.map(h => `<li><a href="#${h.id}">${esc(h.title)}</a></li>`).join('')}</ol></nav>`
  : `<p class="card">No handouts are ready yet. Check back soon.</p>`;
const notYet = missing.length ? `<p class="note noprint">Not written yet: ${missing.map(id => esc(LABS.find(x => x[0] === id)[1])).join(', ')}.</p>` : '';
const arts = found.map(h => `<article id="${h.id}" aria-labelledby="${h.id}-title">
${h.body}
<p class="dl"><a href="${h.id}.md" download>Download the Markdown</a> (<code>${h.id}.md</code>, editable, CC BY 4.0) · <a href="../labs/${h.id}/">Open the lab</a> · <a href="#top">Back to contents</a></p>
</article>`).join('\n');

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Instructor handouts · CHEM 3A Virtual Lab Hub</title>
<meta name="author" content="Daniel Kwasniewski">
<meta name="description" content="Instructor handouts for the 16 labs of the CHEM 3A Virtual Lab Hub at Fresno City College: purpose, stations, skills, data ranges, answer methods, make-up use and time. CC BY 4.0.">
<link rel="license" href="https://creativecommons.org/licenses/by/4.0/">
<link rel="stylesheet" href="../shared/lab.css?v=23"><link rel="stylesheet" href="../shared/fcc.css?v=4"><script src="../shared/badges.js?v=2"></script>
<!-- Built by tools/build-handouts.js from handouts/*.md. Edit the .md files, then run the script again. -->
<style>
.doc{max-width:900px}.doc h1{font-size:clamp(26px,3.6vw,36px);margin:10px 0 6px;letter-spacing:-.01em}
.doc h2{margin:26px 0 8px;font-size:24px}.doc h3{margin:20px 0 6px;font-size:19px}.doc h4{margin:14px 0 4px;font-size:16.5px}
.doc a,.doc h2,.doc h3,.doc h4,.doc p,.doc li,.doc td,.doc th{overflow-wrap:anywhere}
.doc p,.doc li{font-size:16px;line-height:1.55}.doc li{margin:3px 0}
.doc code{background:#eef2f6;border-radius:6px;padding:1px 6px;font-size:14px;overflow-wrap:anywhere}
.card{background:#fff;border:1px solid var(--line);border-left:6px solid var(--red);border-radius:14px;padding:14px 16px;box-shadow:var(--shadow);margin:12px 0}
.card p{margin:0 0 8px}.card p:last-child{margin:0}
.htoc{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 16px;margin:14px 0}
.htoc h2{margin:0 0 6px;font-size:19px}.htoc ol{margin:0;padding-left:24px;columns:2 260px}
.doc article{border-top:3px solid var(--line);margin-top:30px;padding-top:4px}
.tblwrap{overflow-x:auto;margin:10px 0}
.doc table{width:100%;border-collapse:collapse;background:#fff;font-size:14.5px}
.doc th,.doc td{border:1px solid var(--line);padding:7px 9px;text-align:left;vertical-align:top}
.doc thead th{background:#f1f5f8}
.dl{font-size:15px!important;color:#3b4a58}.note{color:#3b4a58}
a.sr:focus{position:fixed;left:12px;top:12px;width:auto;height:auto;clip:auto;overflow:visible;z-index:1000;background:#fff;color:#0b3a6a;padding:10px 16px;border-radius:10px;border:3px solid #0b3a6a;font-weight:800;text-decoration:none}
@media(max-width:640px){.doc table{font-size:14px}.doc th,.doc td{padding:6px 7px}}
@media print{
  @page{margin:16mm 14mm}
  body{background:#fff!important;font-size:11pt}
  .fccstrip,.topbar,footer.site,a.sr,.htoc,.dl,.noprint{display:none!important}
  /* lab.css hides .wrap>* in print (for lab reports): show this page's content again */
  main#main.doc>*:not(.htoc):not(.noprint){display:block!important}
  .wrap,.doc{max-width:none!important;padding:0!important;margin:0!important}
  .doc p,.doc li{font-size:11pt;line-height:1.4}.doc h1{font-size:18pt}.doc h2{font-size:15pt}.doc h3{font-size:12.5pt}.doc h4{font-size:11.5pt}
  .card{box-shadow:none;border:1px solid #888}
  .doc article{break-before:page;page-break-before:always;border:0;margin:0;padding:0}
  .doc h2,.doc h3,.doc h4{break-after:avoid;page-break-after:avoid}
  .doc li,.doc tr{break-inside:avoid;page-break-inside:avoid}
  .tblwrap{overflow:visible}.doc table{font-size:10pt}.doc thead{display:table-header-group}
  .doc th,.doc td{border:1px solid #555!important}
  .doc a{color:#000;text-decoration:underline}
  .doc a[data-url]:not([href^="#"])::after{content:" (" attr(data-url) ")";font-size:9pt;color:#333}
}
</style></head><body id="top">
<a class="sr" href="#main">Skip to the handouts</a>
<nav class="fccstrip" aria-label="Fresno City College"><div class="in"><span>Fresno City College · <a href="https://www.fresnocitycollege.edu/academics/divisions/math-science-and-engineering-division/chemistry.html">Chemistry Department</a></span><a href="https://www.fresnocitycollege.edu/">fresnocitycollege.edu</a></div></nav>
<header class="topbar"><div class="in"><a class="brand" href="../"><span class="mk" aria-hidden="true" id="hubLogo"></span><span>CHEM 3A Virtual Lab Hub<small>Fresno City College · Chemistry</small></span></a>
 <nav aria-label="Hub"><a href="../#labs">All labs</a><a href="../#skills">Lab skills</a><a href="../faculty.html">For instructors</a></nav></div></header>
<main class="wrap doc" id="main">
<h1>Instructor handouts</h1>
<div class="card">
<p>Instructor handouts: one per lab. Print this page or save it as a PDF. Each handout starts on a new page.</p>
<p>Each one gives the purpose, the stations, the skills and how they are judged, the data ranges, the answer methods, make-up use, time and known limits. The numbers are different for every student, so the handouts give the method, not a fixed key.</p>
<p>The Markdown files are the editable source (CC BY 4.0). See the <a href="../faculty.html" data-url="https://itsdrdan.github.io/chem3alabs/faculty.html">instructor guide</a> for how to assign a lab.</p>
</div>
${toc}
${notYet}
${arts}
</main>
<footer class="site">FCC CHEM 3A Virtual Lab Hub · Written by Daniel Kwasniewski (Dr. Dan), Fresno City College, for CHEM 3A, with AI assistance; reviewed by the author. · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> unless otherwise indicated (code: MIT). · <a href="../credits.html">Credits &amp; license</a> · <a href="../accessibility.html">Accessibility</a><br><span class="tm">The Fresno City College name, ram logo and colors belong to Fresno City College and are not covered by this license. Linked videos are not covered.</span></footer>
<script>document.getElementById('hubLogo').innerHTML = Badges.logo('3A');</script>
<script src="../shared/frame.js?v=3"></script>
</body></html>
`;
fs.mkdirSync(DIR, {recursive: true});
fs.writeFileSync(OUT, html);
console.log(`wrote ${path.relative(ROOT, OUT)}: ${found.length} handout(s)${found.length ? ' (' + found.map(h => h.id).join(', ') + ')' : ''}`);
