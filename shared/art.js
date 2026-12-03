/* FCC CHEM 3A Virtual Lab Hub: shared glassware and equipment art.
   One consistent illustration style for every lab picture: translucent glass with edge shading and highlights,
   liquids with depth and a curved meniscus, brushed-metal stands and clamps, porcelain, plastic and enamel.
   Pure SVG strings: no images, no fonts, crisp at any size and in print.
   Usage:  const k = Art.kit();  let o = k.room(420, 300, 262) + k.glass(d) + ...;  return `<svg ...>${k.defs()}${o}</svg>`;
   Every kit gets its own id prefix, so many pictures can be on one page and re-render freely without id clashes.
   Geometry (where a level or a mark sits) always comes from the lab: these helpers only paint it.
   Written for Fresno City College CHEM 3A by Dr. Dan Kwasniewski. */
'use strict';
const Art = (() => {
let N = 0;
const rgb = c => { c = String(c || '#000').trim(); const m = /^rgba?\(([^)]+)\)/.exec(c); if (m) return m[1].split(',').slice(0, 3).map(parseFloat);
  c = c.replace('#', ''); if (c.length < 6) c = c.split('').map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16) || 0); };
const hex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)); };
const dark = (c, t) => mix(c, '#0e1a24', t), light = (c, t) => mix(c, '#ffffff', t);
const n = v => +(+v).toFixed(2);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const INK = '#2a3a48', GL = '#5b7184', MONO = 'ui-monospace,Menlo,Consolas,monospace';

function kit(){
  const p = 'ak' + (++N) + '_', D = new Map(); let ci = 0;
  const def = (key, make) => { if (!D.has(key)) D.set(key, make(p + key)); return `url(#${p}${key})`; };
  const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null && a !== 1 ? ` stop-opacity="${n(a)}"` : ''}/>`).join('');
  const lin = (id, s, vert) => `<linearGradient id="${id}" x1="0" y1="0" x2="${vert ? 0 : 1}" y2="${vert ? 1 : 0}">${stops(s)}</linearGradient>`;
  const rad = (id, s, cx = .5, cy = .5, r = .5) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(s)}</radialGradient>`;
  const K = {
    defs: () => D.size ? `<defs>${[...D.values()].join('')}</defs>` : '',
    /* ---------- paints ---------- */
    glassFill: () => def('gl', id => lin(id, [[0, '#7f9cb2', .5], [.07, '#cfe0ec', .34], [.2, '#ffffff', .16], [.62, '#ffffff', .05], [.86, '#cfdfea', .24], [1, '#6f8ca3', .52]])),
    glassFlat: () => def('gf', id => lin(id, [[0, '#dce8f1', .55], [1, '#ffffff', .2]], true)),
    liq(c, op = 1){ const k = 'lq' + rgb(c).join('_') + '_' + Math.round(op * 100);
      return def(k, id => lin(id, [[0, dark(c, .3), op], [.14, c, op * .92], [.32, light(c, .22), op * .82], [.62, c, op * .86], [.9, dark(c, .14), op * .92], [1, dark(c, .34), op]])); },
    metal: () => def('mt', id => lin(id, [[0, '#56626e'], [.28, '#dfe5ea'], [.48, '#f7f9fb'], [.72, '#a3afba'], [1, '#4d5864']])),
    metalV: () => def('mv', id => lin(id, [[0, '#f2f5f8'], [.45, '#c3ccd5'], [1, '#7d8894']], true)),
    iron: () => def('ir', id => lin(id, [[0, '#5b6774'], [.3, '#3f4a56'], [1, '#232c35']], true)),
    enamel: () => def('en', id => lin(id, [[0, '#fbfcfd'], [.55, '#e7ecf0'], [1, '#c9d2da']], true)),
    plastic: () => def('pl', id => lin(id, [[0, '#cfd8e0'], [.18, '#f4f7f9'], [.42, '#ffffff'], [.8, '#e8edf1'], [1, '#bcc7d1']])),
    porcelain: () => def('po', id => lin(id, [[0, '#cbc4b6'], [.22, '#f3efe7'], [.45, '#fffdf9'], [.8, '#e6e0d4'], [1, '#bdb5a5']])),
    ptfe: () => def('pt', id => lin(id, [[0, '#d8dde2'], [.5, '#ffffff'], [1, '#b9c1c9']], true)),
    navy: () => def('nv', id => lin(id, [[0, '#2f6690'], [.5, '#1d4a6b'], [1, '#12324a']], true)),
    lcd: () => def('lc', id => lin(id, [[0, '#1b2c37'], [1, '#0a151c']], true)),
    shadowFill: () => def('sh', id => rad(id, [[0, '#0e1a24', .3], [.55, '#0e1a24', .12], [1, '#0e1a24', 0]])),
    hlFill: () => def('hv', id => lin(id, [[0, '#fff', 0], [.1, '#fff', .95], [.75, '#fff', .7], [1, '#fff', 0]], true)),
    clip(d){ const id = p + 'c' + (ci++); D.set(id, `<clipPath id="${id}"><path d="${d}"/></clipPath>`); return `url(#${id})`; },
    /* ---------- room ---------- */
    /* wall + bench top + bench front. y0 = top of the viewBox (default 0). */
    /* wall + bench. y0 = top of the viewBox (default 0), by = where objects stand.
       v2: a tiled backsplash lit from the upper left, a bench-top plane behind the objects (so they stand ON a counter, not on a line),
       a bevelled front lip and a darker bench front with a soft vignette. Same call as v1, so every lab picture gets it. */
    room(W, H, by, y0 = 0){ const top = Math.max(y0 + 8, by - Math.min(22, (by - y0) * .12)), yE = y0 + H;
      const wall = def('wa', id => lin(id, [[0, '#f3f5f4'], [.7, '#e9ecea'], [1, '#dde2e1']], true));
      const tile = def('tl', id => `<pattern id="${id}" width="26" height="13" patternUnits="userSpaceOnUse"><rect width="26" height="13" fill="none"/><path d="M0 .5H26M.5 0V13" stroke="#9aa6a6" stroke-opacity=".16" stroke-width="1"/><path d="M1 1.4H25" stroke="#fff" stroke-opacity=".55" stroke-width=".8"/></pattern>`);
      const lightW = def('lw', id => rad(id, [[0, '#fffdf6', .75], [.55, '#fffdf6', .18], [1, '#fffdf6', 0]], .18, .05, .9));
      const benchTop = def('bt', id => lin(id, [[0, '#9ba6b0'], [.35, '#b9c2ca'], [1, '#cfd6dc']], true));
      const sheen = def('bs', id => lin(id, [[0, '#fff', 0], [.25, '#fff', .28], [.5, '#fff', .05], [.8, '#fff', .18], [1, '#fff', 0]]));
      const front = def('bf', id => lin(id, [[0, '#7d8994'], [.12, '#8f9ba6'], [1, '#6f7b86']], true));
      const vig = def('vg', id => rad(id, [[0, '#0e1a24', 0], [.72, '#0e1a24', 0], [1, '#0e1a24', .16]], .5, .45, .75));
      let o = `<rect x="0" y="${n(y0)}" width="${W}" height="${n(top - y0)}" fill="${wall}"/><rect x="0" y="${n(y0)}" width="${W}" height="${n(top - y0)}" fill="${tile}"/>`;
      o += `<rect x="0" y="${n(y0)}" width="${W}" height="${n(top - y0)}" fill="${lightW}"/>`;
      o += `<rect x="0" y="${n(top - 3)}" width="${W}" height="3" fill="#c4ccd2"/><rect x="0" y="${n(top - 3)}" width="${W}" height=".9" fill="#fff" opacity=".7"/>`;
      o += `<rect x="0" y="${n(top)}" width="${W}" height="${n(by - top + 2)}" fill="${benchTop}"/><rect x="0" y="${n(top)}" width="${W}" height="${n(by - top + 2)}" fill="${sheen}"/>`;
      o += `<rect x="0" y="${n(by + 2)}" width="${W}" height="${n(Math.max(0, yE - by - 2))}" fill="${front}"/>`;
      o += `<rect x="0" y="${n(by + 1)}" width="${W}" height="3.2" fill="#dfe5ea"/><rect x="0" y="${n(by + 4.2)}" width="${W}" height="1.6" fill="#55616c" opacity=".55"/>`;
      return o + `<rect x="0" y="${n(y0)}" width="${W}" height="${n(H)}" fill="${vig}" pointer-events="none"/>`; },
    /* contact shadow: a tight dark core where the object meets the bench plus a soft wide falloff to the lower right (light from the upper left) */
    shadow: (cx, y, rx, ry) => { ry = ry || Math.max(2, rx * .14);
      return `<ellipse cx="${n(cx + rx * .12)}" cy="${n(y + ry * .35)}" rx="${n(rx * 1.12)}" ry="${n(ry * 1.5)}" fill="${K.shadowFill()}" opacity=".75"/><ellipse cx="${n(cx)}" cy="${n(y)}" rx="${n(rx * .82)}" ry="${n(Math.max(1.1, ry * .55))}" fill="${K.shadowFill()}"/>`; },
    /* label: a small white chip with the text, readable on the wall and on the bench front */
    label: (x, y, t, o = {}) => { const fs = Math.max(o.fs || 10, 9.5), w = String(t).length * fs * .54 + fs * .9, h = fs * 1.42, a = o.anchor || 'middle', x0 = a === 'middle' ? x - w / 2 : a === 'end' ? x - w : x;
      const tx = a === 'middle' ? x : a === 'end' ? x - fs * .45 : x + fs * .45;
      const lt = o.fill ? (c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2])(rgb(o.fill)) / 255 > .6 : false;   /* light text (a dark room): a dark chip */
      return (o.chip === false ? '' : `<rect x="${n(x0)}" y="${n(y - fs * 1.02)}" width="${n(w)}" height="${n(h)}" rx="${n(h / 2)}" fill="${lt ? '#0f1a24' : '#fff'}" fill-opacity="${lt ? .78 : .9}" stroke="${lt ? '#475569' : '#9fb0bf'}" stroke-width=".6"/>`)
        + `<text x="${n(tx)}" y="${n(y)}" font-size="${fs}" font-weight="${o.fw || 650}" text-anchor="${a}" fill="${o.fill || '#24323f'}" letter-spacing=".01em">${esc(t)}</text>`; },
    glass: (d, o = {}) => `<path d="${d}" fill="${o.fill || K.glassFill()}" stroke="${o.stroke || GL}" stroke-width="${o.sw || 1.5}" stroke-linejoin="round" stroke-linecap="round"${o.op != null ? ` opacity="${o.op}"` : ''}/>`,
    hl: (x, y1, y2, w = 3, op = .8) => y2 - y1 > 1 ? `<rect x="${n(x)}" y="${n(y1)}" width="${n(w)}" height="${n(y2 - y1)}" rx="${n(w / 2)}" fill="${K.hlFill()}" opacity="${op}"/>` : '',
    rim: (x1, x2, y, o = {}) => `<path d="M${n(x1)} ${n(y)} H${n(x2)}" stroke="${o.stroke || GL}" stroke-width="${o.sw || 2.6}" stroke-linecap="round"/><path d="M${n(x1 + 1)} ${n(y - .7)} H${n(x2 - 1)}" stroke="#fff" stroke-opacity=".7" stroke-width=".8" stroke-linecap="round"/>`,
    ticks(x, ys, len, o = {}){ return `<path d="${ys.map(y => `M${n(x)} ${n(y)}h${n(typeof len === 'function' ? len(y) : len)}`).join('')}" stroke="${o.stroke || INK}" stroke-width="${o.sw || .9}" stroke-linecap="butt"/>`; },
    /* liquid with a curved meniscus. y = bottom of the meniscus (the reading), d = how far the edges climb the wall. */
    liquid(o){ const {xL, xR, y, yb, c} = o, d = o.d || 0, op = o.op == null ? 1 : o.op, xm = (xL + xR) / 2;
      const top = d ? `M${n(xL)} ${n(y - d)} Q${n(xm)} ${n(y + d)} ${n(xR)} ${n(y - d)}` : `M${n(xL)} ${n(y)} H${n(xR)}`;
      const depth = def('dp', id => lin(id, [[0, '#0e1a24', 0], [.55, '#0e1a24', .05], [1, '#0e1a24', .2]], true));
      let s = `<path d="${top} V${n(yb)} H${n(xL)} Z" fill="${K.liq(c, op)}"/>` + (yb - y > 6 ? `<path d="${top} V${n(yb)} H${n(xL)} Z" fill="${depth}" opacity="${n(Math.min(1, .35 + op * .65))}"/>` : '');
      if (o.surface !== false) s += `<path d="${top}" fill="none" stroke="${o.stroke || dark(c, .55)}" stroke-opacity="${o.stroke ? 1 : n(Math.min(1, .45 + op * .45))}" stroke-width="${o.sw || 1.1}"/><path d="${top}" transform="translate(0 ${n(Math.max(1.2, (o.sw || 1.1) * 1.4))})" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".8"/>`;
      return o.clip ? `<g clip-path="${o.clip}">${s}</g>` : s; },
    /* ---------- metal stand parts ---------- */
    rod: (x, y1, y2, w = 7) => `<rect x="${n(x)}" y="${n(y1)}" width="${n(w)}" height="${n(y2 - y1)}" rx="${n(w * .35)}" fill="${K.metal()}" stroke="#4d5864" stroke-width=".6"/>`,
    bar: (x, y, w, h) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(h * .4)}" fill="${K.metalV()}" stroke="#6b7682" stroke-width=".6"/>`,
    base: (x, y, w, h) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(Math.min(3, h / 3))}" fill="${K.iron()}"/><path d="M${n(x + 2)} ${n(y + .8)} H${n(x + w - 2)}" stroke="#8592a0" stroke-width="1" stroke-linecap="round"/>`,
    boss: (x, y, w, h) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="2.5" fill="${K.iron()}" stroke="#1d252d" stroke-width=".6"/><circle cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" r="${n(Math.min(w, h) * .2)}" fill="${K.metalV()}" stroke="#4d5864" stroke-width=".6"/>`,
    /* buret clamp jaw around a tube centred at cx, from y to y + h */
    jaw: (cx, y, tw, h) => `<rect x="${n(cx - tw / 2 - 4)}" y="${n(y)}" width="${n(tw + 8)}" height="${n(h)}" rx="3" fill="${K.metalV()}" stroke="#5d6874" stroke-width=".8"/><rect x="${n(cx - tw / 2 - 1.6)}" y="${n(y + 2)}" width="${n(tw + 3.2)}" height="${n(h - 4)}" rx="1.5" fill="#3a434c" opacity=".55"/>`,
    /* stopcock: barrel w×h at (cx, y); handle lo long when open (vertical, along the flow) and lc long when closed (across) */
    stopcock(o){ const {cx, y, w, h, open, lo, lc} = o, t = o.t || 4.5, yc = y + h / 2;
      let s = `<rect x="${n(cx - w / 2)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="2" fill="${K.ptfe()}" stroke="#4a5763" stroke-width=".9"/>`;
      s += open ? `<rect x="${n(cx - t / 2)}" y="${n(yc - lo / 2)}" width="${n(t)}" height="${n(lo)}" rx="${n(t / 2)}" fill="${K.navy()}" stroke="#0d2436" stroke-width=".6"/>`
                : `<rect x="${n(cx - lc / 2)}" y="${n(yc - t / 2)}" width="${n(lc)}" height="${n(t)}" rx="${n(t / 2)}" fill="${K.navy()}" stroke="#0d2436" stroke-width=".6"/>`;
      return s + `<circle cx="${n(cx)}" cy="${n(yc)}" r="${n(t * .62)}" fill="#e9eef2" stroke="#0d2436" stroke-width=".6"/>`; },
    /* ---------- heat ---------- */
    /* Bunsen flame: a pale violet-blue outer cone, a bright blue inner cone and a soft glow, so it reads on a light wall */
    flame(cx, yb, h, w){ const outer = def('fo', id => lin(id, [[0, '#a9b8ff', .15], [.3, '#8ea2ff', .6], [.75, '#6f86f5', .85], [1, '#5a6fe8', .95]], true)), inner = def('fi', id => lin(id, [[0, '#cfe8ff', .95], [.5, '#5aa8ff', .95], [1, '#1f4fd8', 1]], true));
      const halo = def('fh', id => rad(id, [[0, '#9db3ff', .45], [.6, '#c7d3ff', .15], [1, '#ffffff', 0]], .5, .7, .6));
      const P = (hh, ww) => `M${n(cx - ww / 2)} ${n(yb)} C${n(cx - ww * .62)} ${n(yb - hh * .4)} ${n(cx - ww * .2)} ${n(yb - hh * .78)} ${n(cx)} ${n(yb - hh)} C${n(cx + ww * .2)} ${n(yb - hh * .78)} ${n(cx + ww * .62)} ${n(yb - hh * .4)} ${n(cx + ww / 2)} ${n(yb)} Z`;
      return `<ellipse cx="${n(cx)}" cy="${n(yb - h * .45)}" rx="${n(w * 1.4)}" ry="${n(h * .75)}" fill="${halo}"/><g class="art-flame"><path d="${P(h, w)}" fill="${outer}" stroke="#7d8ff0" stroke-opacity=".35" stroke-width=".6"/><path d="${P(h * .48, w * .52)}" fill="${inner}"/></g>`; },
    burner(cx, yb, o = {}){ const brass = def('br', id => lin(id, [[0, '#6b7581'], [.35, '#e3e8ec'], [.55, '#f6f8fa'], [1, '#5d6773']]));
      let s = K.shadow(cx, yb, 26, 3);
      s += `<path d="M${cx - 20} ${yb} L${cx - 16} ${yb - 11} H${cx + 16} L${cx + 20} ${yb} Z" fill="${K.iron()}"/><path d="M${cx - 15} ${yb - 10.2} H${cx + 15}" stroke="#8592a0" stroke-width="1"/>`;
      s += `<rect x="${cx - 23}" y="${yb - 8}" width="8" height="4.5" rx="1.5" fill="${brass}" stroke="#4d5864" stroke-width=".5"/>`;
      s += `<rect x="${cx - 6}" y="${yb - 58}" width="12" height="48" rx="1.5" fill="${brass}" stroke="#4d5864" stroke-width=".7"/><rect x="${cx - 7.5}" y="${yb - 59.5}" width="15" height="3.5" rx="1.2" fill="${brass}" stroke="#4d5864" stroke-width=".6"/>`;
      s += `<rect x="${cx - 8}" y="${yb - 28}" width="16" height="7" rx="1.5" fill="${K.iron()}"/><rect x="${cx - 3}" y="${yb - 26.5}" width="6" height="4" rx="1" fill="#0e161d"/>`;
      if (o.lit) s += K.flame(cx, yb - 59, o.h || 40, o.w || 15);
      return s; },
    hose: d => `<path d="${d}" stroke="#a65a06" stroke-width="5" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#e08a1e" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="${d}" transform="translate(0 -.9)" stroke="#fbd08c" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".8"/>`,
    /* ---------- bench equipment ---------- */
    /* analytical / top-loading balance. o: {x, y, w, h, text, lcd:{x,y,w,h,fs}, pan:{cx,y,w}, shield:{x,y,w,h}} */
    balance(o){ let s = K.shadow(o.x + o.w / 2, o.y + o.h + .5, o.w * .55, 3.5);
      if (o.shield){ const q = o.shield; s += `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" fill="${K.glassFlat()}" stroke="#93a3b2" stroke-width="1"/><rect x="${q.x}" y="${q.y}" width="3" height="${q.h}" fill="${K.metalV()}" opacity=".9"/><rect x="${q.x + q.w - 3}" y="${q.y}" width="3" height="${q.h}" fill="${K.metalV()}" opacity=".9"/><rect x="${q.x - 1.5}" y="${q.y - 4}" width="${q.w + 3}" height="6" rx="2" fill="${K.enamel()}" stroke="#93a3b2" stroke-width=".8"/>` + K.hl(q.x + 7, q.y + 6, q.y + q.h - 6, 2.4, .55) + K.hl(q.x + q.w * .55, q.y + 10, q.y + q.h * .55, 1.6, .35); }
      if (o.pan){ const q = o.pan; s += `<rect x="${n(q.cx - 2.5)}" y="${n(q.y + 2)}" width="5" height="${n(o.y - q.y - 2)}" fill="#7d8894"/><rect x="${n(q.cx - q.w / 2)}" y="${n(q.y)}" width="${n(q.w)}" height="4" rx="2" fill="${K.metalV()}" stroke="#6b7682" stroke-width=".6"/>`; }
      s += `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="5" fill="${K.enamel()}" stroke="#94a3b1" stroke-width="1"/><path d="M${o.x + 4} ${o.y + 1.2} H${o.x + o.w - 4}" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>`;
      if (o.lcd){ const q = o.lcd; s += `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" rx="2.5" fill="${K.lcd()}" stroke="#05090c" stroke-width=".8"/><text x="${n(q.x + q.w - 4)}" y="${n(q.y + q.h * .5 + (q.fs || 9) * .36)}" font-family="${MONO}" font-size="${q.fs || 9}" text-anchor="end" fill="#7ef0b0"${o.lcdId ? ` data-lcd="${esc(o.lcdId)}"` : ''}>${esc(o.text)}</text>`; }
      if (o.lcdId){ const q = o.lcd || {x: o.x, y: o.y, w: o.w, h: o.h}; s += `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" fill="transparent" data-tap='[data-bz="${esc(o.lcdId)}"]' data-label="Tare (zero)"/>`;
        if (o.shield) s += `<rect x="${o.shield.x}" y="${o.shield.y}" width="${o.shield.w}" height="${n(o.shield.h * .6)}" fill="transparent" data-tap='[data-bd="${esc(o.lcdId)}"]' data-label="Balance doors"/>`; }
      if (o.shield && o.doors === 'open'){ const q = o.shield; s += `<rect x="${n(q.x + q.w * .55)}" y="${n(q.y + 4)}" width="${n(q.w * .5)}" height="${n(q.h - 6)}" fill="${K.glassFlat()}" stroke="#93a3b2" stroke-width=".9" opacity=".95"/><rect x="${n(q.x + q.w * .55 + 2)}" y="${n(q.y + q.h * .45)}" width="2.2" height="${n(q.h * .18)}" rx="1" fill="#6b7682"/>` + K.hl(q.x + q.w * .6, q.y + 10, q.y + q.h * .5, 1.6, .5); }
      return s; },
    washBottle(tx, ty, sc = 1){ const cap = def('cb', id => lin(id, [[0, '#1e40af'], [.45, '#4f7cf0'], [1, '#1e3a8a']]));
      return `<g transform="translate(${tx} ${ty}) scale(${sc})">${K.shadow(20, 80, 24, 3)}<path d="M20 3 V-8 Q20 -14 28 -14 L45 -10" fill="none" stroke="#5f6d7a" stroke-width="2.6" stroke-linecap="round"/><path d="M20 3 V-8 Q20 -14 28 -14 L45 -10" fill="none" stroke="#e7edf2" stroke-width="1" stroke-linecap="round"/>
        <rect x="11" y="2" width="18" height="9" rx="2" fill="${cap}"/><path d="M12 5 H28 M12 8 H28" stroke="#1e3a8a" stroke-width=".6" opacity=".7"/>
        <path d="M4 80 Q0 80 0 75 V24 Q0 13 11 11 H29 Q40 13 40 24 V75 Q40 80 36 80 Z" fill="${K.plastic()}" stroke="#7b8a97" stroke-width="1.3"/>${K.hl(5, 22, 72, 3, .9)}
        <rect x="7" y="38" width="26" height="22" rx="2" fill="#fff" stroke="#b9c6d2" stroke-width=".8"/><rect x="7" y="38" width="26" height="5" rx="2" fill="#2563eb"/><text x="20" y="55" font-size="10" font-weight="800" text-anchor="middle" fill="#1e293b">DI</text></g>`; },
    /* screw-cap reagent jar */
    jar(x, y, w, h, label, o = {}){ const cap = def('jc', id => lin(id, [[0, '#3d4853'], [.45, '#7a8693'], [1, '#2b333b']]));
      let s = K.shadow(x + w / 2, y + h, w * .62, 2.5);
      s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r || 4}" fill="${o.fill || K.plastic()}" stroke="#7b8a97" stroke-width="1.1"/>` + K.hl(x + 3, y + 4, y + h - 4, 2.4, .9);
      s += `<rect x="${x - 2}" y="${y - 7}" width="${w + 4}" height="8" rx="2" fill="${cap}"/><path d="${Array.from({length: Math.floor((w + 2) / 4)}, (_, i) => `M${x + 1 + i * 4} ${y - 6}v6`).join('')}" stroke="#1d242b" stroke-width=".6" opacity=".6"/>`;
      if (label) s += `<rect x="${x + 3}" y="${n(y + h * .3)}" width="${w - 6}" height="${n(h * .42)}" rx="1.5" fill="#fff" stroke="#c3ced8" stroke-width=".7"/><text x="${n(x + w / 2)}" y="${n(y + h * .3 + h * .21 + 3)}" font-size="${o.fs || 8}" font-weight="700" text-anchor="middle" fill="#1e293b">${esc(label)}</text>`;
      return s; },
    /* porcelain crucible: x = centre, yb = bottom. glow 0..1 (red heat). */
    /* porcelain crucible: x = centre, yb = bottom. A glazed white bowl with a rolled rim, a dull unglazed foot, and when hot (glow 0..1)
       a red-orange glow that starts at the bottom where the flame touches and spreads up as it gets hotter. */
    crucible(x, yb, o = {}){ const top = yb - 30, glow = o.glow || 0;
      const P = `M${x - 19} ${top} C${x - 18} ${top + 12} ${x - 14} ${yb - 4} ${x - 8} ${yb - .6} Q${x} ${yb + 1.4} ${x + 8} ${yb - .6} C${x + 14} ${yb - 4} ${x + 18} ${top + 12} ${x + 19} ${top} Z`;
      const glaze = def('cg', id => lin(id, [[0, '#c9c3b6'], [.18, '#f2efe8'], [.42, '#ffffff'], [.7, '#ece8df'], [1, '#bdb6a7']]));
      const hot = def('ho', id => rad(id, [[0, '#fff1b8', 1], [.35, '#ff9d3b', .95], [.75, '#e2471f', .7], [1, '#9e2a14', 0]], .5, 1, .9));
      let s = `<path d="${P}" fill="${glaze}" stroke="#8a8478" stroke-width="1.2" stroke-linejoin="round"/>`;
      s += `<path d="M${x - 9} ${yb - 1} Q${x} ${yb + 1.4} ${x + 9} ${yb - 1}" fill="none" stroke="#a49c8c" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>`;
      if (glow > 0) s += `<g clip-path="${K.clip(P)}"><ellipse cx="${x}" cy="${yb}" rx="${n(10 + 18 * glow)}" ry="${n(8 + 26 * glow)}" fill="${hot}" opacity="${n(.35 + .65 * glow)}"/></g>`;
      s += `<path d="M${x - 14} ${top + 5} C${x - 13} ${top + 13} ${x - 10} ${yb - 8} ${x - 7} ${yb - 4}" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" opacity="${n(.85 - .5 * glow)}"/>`;
      s += `<ellipse cx="${x}" cy="${top}" rx="19" ry="4.2" fill="${def('ci', id => lin(id, [[0, '#bdb5a5'], [.5, '#e4ded2'], [1, '#f7f4ee']], true))}" stroke="#8a8478" stroke-width="1.1"/><ellipse cx="${x}" cy="${top + .4}" rx="15.5" ry="2.8" fill="#d6cfc2" opacity=".8"/>`;
      return s; },
    /* Erlenmeyer flask with real proportions (a 250-mL flask is about 1.7 times as tall as its base is wide).
       cx = centre, yb = bottom, h = height. o.ly = liquid level (y) or null; o.tint, o.op; o.inner(clip) adds drawing clipped to the inside.
       K.erlMouth(yb, h) gives the y of the mouth (where a buret tip or a stream goes in). */
    erlPath(cx, yb, h){ const bw = h * .3, nw = h * .095, nk = h * .22;
      return `M${n(cx - nw)} ${n(yb - h)} V${n(yb - h + nk)} C${n(cx - nw)} ${n(yb - h + nk + h * .08)} ${n(cx - bw + 2)} ${n(yb - h * .22)} ${n(cx - bw + 1)} ${n(yb - 6)} Q${n(cx - bw)} ${n(yb)} ${n(cx - bw + 6)} ${n(yb)} H${n(cx + bw - 6)} Q${n(cx + bw)} ${n(yb)} ${n(cx + bw - 1)} ${n(yb - 6)} C${n(cx + bw - 2)} ${n(yb - h * .22)} ${n(cx + nw)} ${n(yb - h + nk + h * .08)} ${n(cx + nw)} ${n(yb - h + nk)} V${n(yb - h)}`; },
    erlMouth: (yb, h) => yb - h,
    erlenmeyer(cx, yb, h, o = {}){ const P = K.erlPath(cx, yb, h), bw = h * .3, nw = h * .095, cl = K.clip(P + 'Z');
      let s = K.shadow(cx, yb, bw * 1.05, 3);
      if (o.ly != null && o.ly < yb - 1) s += K.liquid({xL: cx - bw - 2, xR: cx + bw + 2, y: o.ly, yb: yb + 2, c: o.tint || '#cfe3fb', op: o.op == null ? .8 : o.op, d: 1.2, clip: cl});
      if (o.inner) s += `<g clip-path="${cl}">${o.inner}</g>`;
      s += K.glass(P, {sw: 1.5}) + K.rim(cx - nw - 1.6, cx + nw + 1.6, yb - h, {sw: 2.6});
      s += `<path d="M${n(cx - nw - bw * .25)} ${n(yb - h * .55)} L${n(cx - bw * .78)} ${n(yb - 10)}" stroke="#fff" stroke-width="${n(Math.max(1.6, h * .03))}" stroke-linecap="round" opacity=".7"/>` + K.hl(cx - nw + 1.4, yb - h + 3, yb - h + h * .2, 1.4, .7);
      if (o.marks !== false) s += K.ticks(cx + bw * .25, [yb - h * .2, yb - h * .3, yb - h * .4], h * .08, {sw: .7});
      return s; },
    /* fume hood (interior behind everything): back baffle with exhaust slots, steel side posts, a lit header and a raised glass sash.
       Draw it first; call fumeHoodFront for the sash and sill after the equipment if the sash should sit in front. */
    fumeHood(x, y, w, h, o = {}){ const back = def('fhb', id => lin(id, [[0, '#cfd6dc'], [.6, '#dfe4e8'], [1, '#c3cbd2']], true)), post = K.metal();
      let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${back}"/>`;
      s += `<rect x="${x + 10}" y="${y + 30}" width="${w - 20}" height="${n(h * .55)}" rx="2" fill="#c3ccd4" stroke="#aeb8c2" stroke-width=".8"/>`;
      for (let i = 0; i < 3; i++) s += `<rect x="${x + 20}" y="${n(y + 44 + i * h * .16)}" width="${w - 40}" height="4" rx="2" fill="#8d99a5" opacity=".55"/>`;
      s += `<rect x="${x}" y="${y}" width="8" height="${h}" fill="${post}" stroke="#6b7682" stroke-width=".6"/><rect x="${x + w - 8}" y="${y}" width="8" height="${h}" fill="${post}" stroke="#6b7682" stroke-width=".6"/>`;
      s += `<rect x="${x - 2}" y="${y - 2}" width="${w + 4}" height="18" rx="3" fill="${K.iron()}"/><rect x="${x + 10}" y="${y + 13}" width="${w - 20}" height="2.2" rx="1" fill="#fef9c3" opacity=".85"/>`;
      s += `<text x="${n(x + w / 2)}" y="${y + 10.5}" font-size="9" font-weight="700" text-anchor="middle" fill="#e2e8f0" letter-spacing=".1em">${esc(o.title || 'FUME HOOD')}</text>`;
      const sy = o.sash == null ? y + 16 : o.sash;   /* bottom edge of the raised sash */
      s += `<rect x="${x + 8}" y="${y + 16}" width="${w - 16}" height="${n(sy - y - 10)}" fill="${K.glassFlat()}" stroke="#93a3b2" stroke-width=".8"/>` + K.hl(x + 16, y + 20, sy - 4, 2.4, .5);
      s += `<rect x="${x + 8}" y="${n(sy - 6)}" width="${w - 16}" height="6" rx="2" fill="${K.metalV()}" stroke="#6b7682" stroke-width=".6"/><rect x="${n(x + w / 2 - 22)}" y="${n(sy - 4)}" width="44" height="2.4" rx="1.2" fill="#4b5563"/>`;
      return s + `<rect x="${x - 2}" y="${y + h - 5}" width="${w + 4}" height="6" rx="2" fill="${K.metalV()}" stroke="#6b7682" stroke-width=".6"/>`; },
    /* pipe-clay triangle on an iron ring, centred at cx with its plane at y. part 'back' goes behind the crucible, 'front' in front of it */
    clayTriangle(cx, y, part){ const L = [cx - 27, y + 1], R = [cx + 27, y + 1], B = [cx, y - 6], F = [cx, y + 6];
      const sleeve = (a, b) => `<path d="M${n(a[0])} ${n(a[1])} L${n(b[0])} ${n(b[1])}" stroke="#7d705a" stroke-width="6.4" stroke-linecap="round"/><path d="M${n(a[0])} ${n(a[1])} L${n(b[0])} ${n(b[1])}" stroke="#e3d8c2" stroke-width="4.6" stroke-linecap="round"/><path d="M${n(a[0])} ${n(a[1] - 1.1)} L${n(b[0])} ${n(b[1] - 1.1)}" stroke="#fbf6ec" stroke-width="1.2" stroke-linecap="round" opacity=".9"/>`;
      const wire = (a, b) => `<path d="M${n(a[0])} ${n(a[1])} L${n(b[0])} ${n(b[1])}" stroke="#4b5563" stroke-width="1.3"/>`;
      const p = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (part === 'back') return wire([cx - 33, y + 1], L) + wire(R, [cx + 33, y + 1]) + sleeve(p(L, B, .12), p(L, B, .88)) + sleeve(p(B, R, .12), p(B, R, .88));
      return sleeve(p(L, R, .1), p(L, R, .9)) + `<circle cx="${n(L[0])}" cy="${n(L[1])}" r="1.6" fill="#4b5563"/><circle cx="${n(R[0])}" cy="${n(R[1])}" r="1.6" fill="#4b5563"/>`; },
    lid(x, y, rot){ const g = def('ld', id => lin(id, [[0, '#fffdf8'], [.6, '#ece7dd'], [1, '#cfc8ba']], true));
      return `<g transform="rotate(${rot} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="21" ry="4.6" fill="${g}" stroke="#8a8478" stroke-width="1.1"/><path d="M${x - 15} ${y - 1.5} Q${x} ${y - 4} ${x + 15} ${y - 1.5}" stroke="#fff" stroke-width="1" fill="none" opacity=".8"/><rect x="${x - 3.5}" y="${y - 6}" width="7" height="5" rx="2" fill="${g}" stroke="#8a8478" stroke-width=".9"/></g>`; },
    /* volumetric-flask stopper (ground glass / plastic), centred at x, from y to y + h */
    stopper: (x, y, w, h) => `<path d="M${n(x - w / 2)} ${n(y + h)} V${n(y + h * .35)} Q${n(x - w / 2)} ${n(y)} ${n(x)} ${n(y)} Q${n(x + w / 2)} ${n(y)} ${n(x + w / 2)} ${n(y + h * .35)} V${n(y + h)} Z" fill="${K.metalV()}" stroke="#66727e" stroke-width=".8"/>`,
    rulerFill: () => def('ru', id => lin(id, [[0, '#fbf4df'], [.55, '#f3e6c2'], [1, '#e3cf9d']], true)),
    bead: c => def('bd' + rgb(c).join('_'), id => rad(id, [[0, light(c, .6)], [.35, light(c, .12)], [.75, c], [1, dark(c, .3)]], .36, .32, .7)),
    rubber: () => def('rb', id => rad(id, [[0, '#e86a5f'], [.55, '#b3261e'], [1, '#6e1410']], .36, .32, .75)),
    /* volumetric flask (the shape used in Exp 0a and 9a). yl = liquid level from the lab (null = empty); mark at y - 0.78 h. */
    volFlask(o){ const {x, y} = o, sc = o.sc || 1, nk = 12 * sc, bw = 46 * sc, h = 120 * sc;
      const P = `M${n(x - nk / 2)} ${n(y - h)} v${n(h * 0.45)} C${n(x - bw)} ${n(y - h * 0.4)} ${n(x - bw * 1.05)} ${n(y - 4)} ${n(x - bw * 0.7)} ${n(y)} h${n(bw * 1.4)} C${n(x + bw * 1.05)} ${n(y - 4)} ${n(x + bw)} ${n(y - h * 0.4)} ${n(x + nk / 2)} ${n(y - h * 0.55)} v${n(-h * 0.45)}`;
      let s = K.shadow(x, y, bw * .95, 3.2);
      if (o.yl != null){ const op = o.op == null ? .85 : o.op, cl = K.clip(P + 'z'), W = bw * 1.2;
        if (o.yl < y - h * 0.55 + 1){ const d = Math.min(2.2, 1.6 * sc), a = x - nk / 2, b = x + nk / 2, top = `M${n(a)} ${n(o.yl - d)} Q${n(x)} ${n(o.yl + d)} ${n(b)} ${n(o.yl - d)}`;
          s += `<g clip-path="${cl}"><path d="${top} L${n(x + W)} ${n(o.yl - d)} V${n(y + 2)} H${n(x - W)} V${n(o.yl - d)} Z" fill="${K.liq(o.tint, op)}"/></g><path d="${top}" fill="none" stroke="${dark(o.tint, .55)}" stroke-width="1"/>`; }
        else s += K.liquid({xL: x - W, xR: x + W, y: o.yl, yb: y + 2, c: o.tint, op, d: 0, clip: cl}); }
      s += K.glass(P, {sw: 1.6}) + K.hl(x - nk / 2 + 1.6, y - h * .95, y - h * .6, 1.6, .7);
      s += `<path d="M${n(x - bw * .78)} ${n(y - h * .3)} Q${n(x - bw * .9)} ${n(y - h * .12)} ${n(x - bw * .66)} ${n(y - h * .04)}" fill="none" stroke="#fff" stroke-width="${n(3 * sc)}" stroke-linecap="round" opacity=".75"/>`;
      s += K.mark(x, y - h * 0.78, nk / 2 + 1, {ry: 1.6});
      if (o.stopper !== false) s += K.stopper(x, y - h - 8 * sc, nk + 2, 8 * sc + 2);
      return s; },
    /* ---------- effects (CSS-animated; frozen by the reduced-motion rule, so a still frame still shows them) ---------- */
    /* bubbles rising in a liquid: box x, y (surface), w, h (depth); n bubbles; rate 0..1 sets speed */
    bubbles(x, y, w, h, count = 8, o = {}){ let s = '';   /* "count", not "n": n() is the number formatter */
      for (let i = 0; i < count; i++){ const bx = x + ((i * 37) % 100) / 100 * w, r = (o.r || 1.6) * (.6 + ((i * 53) % 10) / 14), dur = (o.dur || 1.6) * (.75 + ((i * 29) % 10) / 20), del = -((i * 0.37) % dur);
        s += `<circle class="fx-bub" cx="${n(bx)}" cy="${n(y + h)}" r="${n(r)}" fill="#fff" fill-opacity=".55" stroke="${o.c || '#9fb2c2'}" stroke-width=".5" style="--rise:${n(-h + r)}px;animation-duration:${n(dur)}s;animation-delay:${n(del)}s"/>`; }
      return `<g class="fx" aria-hidden="true">${s}</g>`; },
    /* steam or smoke wisps from (x, y) upward; kind 'steam' | 'smoke' | 'fume' (yellowish, e.g. SO2) */
    wisp(x, y, o = {}){ const k = o.kind || 'steam', c = k === 'smoke' ? '#9aa3ab' : k === 'fume' ? '#e8e2b8' : '#ffffff', h = o.h || 60, w = o.w || 10; let s = '';
      for (let i = 0; i < 3; i++){ const dx = (i - 1) * w * .5, d = `M${n(x + dx)} ${n(y)} c${n(-w)} ${n(-h * .3)} ${n(w)} ${n(-h * .5)} 0 ${n(-h * .8)} c${n(-w * .6)} ${n(-h * .12)} ${n(w * .4)} ${n(-h * .2)} ${n(w * .2)} ${n(-h * .25)}`;
        s += `<path class="fx-wisp" d="${d}" stroke="${c}" stroke-width="${n(w * .9)}" stroke-linecap="round" fill="none" opacity="${k === 'steam' ? .55 : .6}" style="animation-delay:${n(-i * .7)}s"/>`; }
      return `<g class="fx" aria-hidden="true" filter="url(#${p}blur)">${s}</g>` + (D.has('blur') ? '' : (D.set('blur', `<filter id="${p}blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>`), '')); },
    /* a pouring stream along a path d, colored c; animated dashes show it moving */
    stream(d, c, w = 2.4){ return `<g aria-hidden="true"><path d="${d}" stroke="${c}" stroke-width="${n(w)}" fill="none" stroke-linecap="round" opacity=".9"/><path class="fx-flow" d="${d}" stroke="#fff" stroke-opacity=".55" stroke-width="${n(w * .4)}" fill="none" stroke-dasharray="3 7" stroke-linecap="round"/></g>`; },
    /* a hanging or falling drop at (x, y) */
    drop: (x, y, c, r = 2.2) => `<path d="M${n(x)} ${n(y - r * 1.6)} Q${n(x + r)} ${n(y - r * .2)} ${n(x)} ${n(y + r)} Q${n(x - r)} ${n(y - r * .2)} ${n(x)} ${n(y - r * 1.6)} Z" fill="${c}" stroke="${dark(c, .45)}" stroke-width=".5"/>`,
    /* red etched ring on glass */
    mark: (x, y, rx, o = {}) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(o.ry || Math.max(1.2, rx * .28))}" fill="none" stroke="${o.c || '#b3261e'}" stroke-width="${o.sw || 1.3}"/>`,
  };
  return K; }

/* ---------- small icons for the hub (64×64, decorative) ---------- */
function icon(name){ const k = kit(); let o = '';
  const G = d => k.glass(d, {sw: 2});
  const water = '#9cc9f5';
  switch (name){
    case 'buret': o = k.liquid({xL: 29, xR: 35, y: 20, yb: 44, c: water, d: 1.2}) + G('M29 4 V44 H35 V4') + k.ticks(29, [10, 16, 22, 28, 34, 40], 3) + k.stopcock({cx: 32, y: 44, w: 10, h: 5, open: false, lc: 22, t: 3}) + G('M30 49 L31.4 58 H32.6 L34 49'); break;
    case 'cylinder': o = k.liquid({xL: 25, xR: 39, y: 26, yb: 54, c: water, d: 2}) + G('M23 6 H41 L39 9 V54 H25 V9 Z') + k.ticks(25, [16, 22, 28, 34, 40, 46], y => (y % 12 === 4 ? 7 : 4)) + `<path d="M16 54 H48 L45 60 H19 Z" fill="${k.plastic()}" stroke="#5b7184" stroke-width="1.5" stroke-linejoin="round"/>` + k.hl(27, 12, 50, 2); break;
    case 'beads': { o = ''; const C = ['#b3261e', '#1f2937', '#f8fafc']; for (let i = 0; i < 15; i++){ const r = Math.floor(i / 5), c = i % 5; o += `<circle cx="${18 + c * 7 + (r % 2) * 3}" cy="${54 - r * 7}" r="3.4" fill="${C[(i * 7) % 3]}" stroke="#334155" stroke-width=".8"/>`; } o += G('M12 18 L15 21 V56 Q15 60 19 60 H45 Q49 60 49 56 V21 L52 18') + k.ticks(43, [30, 38, 46], 5); break; }
    case 'spectrum': o = `<path d="M6 36 L28 30" stroke="#fde68a" stroke-width="3" stroke-linecap="round"/><path d="M22 46 L34 18 L46 46 Z" fill="${k.glassFill()}" stroke="#5b7184" stroke-width="2" stroke-linejoin="round"/>` + ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#8b5cf6'].map((c, i) => `<path d="M40 33 L60 ${22 + i * 6}" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`).join(''); break;
    case 'evidence': o = `<rect x="8" y="10" width="34" height="44" rx="3" fill="#fff" stroke="#94a3b8" stroke-width="1.5"/><path d="M14 20 H34 M14 27 H36 M14 34 H30" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/><circle cx="38" cy="38" r="11" fill="${k.glassFill()}" stroke="#334155" stroke-width="3"/><path d="M46 46 L56 56" stroke="#334155" stroke-width="5" stroke-linecap="round"/>` + k.hl(32, 32, 40, 2.5); break;
    case 'composition': o = `<path d="M6 55 H58" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>` + k.crucible(24, 54) + `<circle cx="49" cy="46" r="7" fill="#9ca3af" stroke="#4b5563" stroke-width="1.4"/><circle cx="44" cy="52" r="3.6" fill="#fde047" stroke="#a16207" stroke-width="1.2"/>`; break;
    case 'dice': o = `<rect x="10" y="20" width="26" height="26" rx="5" fill="#fff" stroke="#334155" stroke-width="2"/><circle cx="17" cy="27" r="2.4" fill="#b3261e"/><circle cx="23" cy="33" r="2.4" fill="#b3261e"/><circle cx="29" cy="39" r="2.4" fill="#b3261e"/><rect x="32" y="12" width="22" height="22" rx="4" fill="#12324a" transform="rotate(14 43 23)"/><text x="43" y="27.5" font-size="11" font-weight="800" text-anchor="middle" fill="#fff" transform="rotate(14 43 23)">Na⁺</text>`; break;
    case 'crucible': o = k.flame(32, 63, 20, 11) + `<path d="M8 41 H56" stroke="#3f4a56" stroke-width="3" stroke-linecap="round"/>` + k.crucible(32, 40) + k.lid(32, 9, 0); break;
    case 'molecule': o = `<path d="M32 30 L16 44 M32 30 L48 44 M32 30 V12" stroke="#64748b" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="30" r="10" fill="#b3261e"/><circle cx="16" cy="44" r="7" fill="#f1f5f9" stroke="#64748b" stroke-width="1.5"/><circle cx="48" cy="44" r="7" fill="#f1f5f9" stroke="#64748b" stroke-width="1.5"/><circle cx="32" cy="12" r="6" fill="#f1f5f9" stroke="#64748b" stroke-width="1.5"/><circle cx="28.5" cy="26.5" r="3" fill="#fff" opacity=".6"/>`; break;
    case 'calorimeter': o = `<path d="M38 4 V40" stroke="#5b7184" stroke-width="5" stroke-linecap="round"/><path d="M38 4 V40" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M38 22 V42" stroke="#dc2626" stroke-width="1.6"/><circle cx="38" cy="44" r="3" fill="#dc2626"/>` + `<path d="M14 22 H50 L45 60 H19 Z" fill="#fff" stroke="#94a3b8" stroke-width="2" stroke-linejoin="round"/><path d="M16 30 H48 L47 38 H17 Z" fill="#e2e8f0"/><path d="M12 20 H52" stroke="#64748b" stroke-width="3" stroke-linecap="round"/>`; break;
    case 'eudiometer': o = k.liquid({xL: 8, xR: 56, y: 36, yb: 60, c: water, d: 0, op: .8}) + G('M6 30 L8 32 V58 Q8 61 11 61 H53 Q56 61 56 58 V32 L58 30') + `<g clip-path="${k.clip('M26 6 Q26 2 32 2 Q38 2 38 6 V54 H26 Z')}">` + k.liquid({xL: 26, xR: 38, y: 22, yb: 56, c: water, d: 1.5}) + `</g>` + G('M26 54 V7 Q26 2 32 2 Q38 2 38 7 V54') + k.ticks(26, [10, 16, 22, 28, 34], 3) + `<circle cx="31" cy="44" r="1.4" fill="#fff" stroke="#64748b" stroke-width=".5"/><circle cx="34" cy="34" r="1.1" fill="#fff" stroke="#64748b" stroke-width=".5"/>`; break;
    case 'volflask': { const P = 'M29 4 V26 C14 28 9 54 18 60 H46 C55 54 50 28 35 26 V4'; o = `<g clip-path="${k.clip(P + 'Z')}">` + k.liquid({xL: 6, xR: 58, y: 16, yb: 62, c: '#7dd3fc', d: 1.4}) + `</g>` + G(P) + k.mark(32, 16, 3.5) + k.hl(13, 38, 54, 2.4); break; }
    case 'tubes': o = [['#fca5a5', 10], ['#fde68a', 26], ['#86efac', 42]].map(([c, x]) => `<g clip-path="${k.clip(`M${x} 8 V52 Q${x} 58 ${x + 6} 58 Q${x + 12} 58 ${x + 12} 52 V8 Z`)}">` + k.liquid({xL: x, xR: x + 12, y: 32, yb: 60, c, d: 1.2}) + `</g>` + G(`M${x} 8 V52 Q${x} 58 ${x + 6} 58 Q${x + 12} 58 ${x + 12} 52 V8`) + k.hl(x + 2, 12, 50, 1.8)).join(''); break;
    case 'crystal': o = `<path d="M32 6 L50 22 L44 52 L20 52 L14 22 Z" fill="#e0e7ff" stroke="#6366f1" stroke-width="2" stroke-linejoin="round"/><path d="M32 6 L32 52 M14 22 L50 22 M20 52 L32 22 L44 52" stroke="#a5b4fc" stroke-width="1.2" fill="none"/><path d="M24 14 L20 22" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`; break;
    case 'titration': { const P = 'M26 14 V26 L10 54 Q8 60 15 60 H49 Q56 60 54 54 L38 26 V14'; o = `<g clip-path="${k.clip(P + 'Z')}">` + k.liquid({xL: 4, xR: 60, y: 44, yb: 62, c: '#f472b6', d: 1}) + `</g>` + G(P) + k.rim(24, 40, 14) + k.hl(15, 46, 56, 2.2) + `<path d="M32 2 V8" stroke="#5b7184" stroke-width="2"/><ellipse cx="32" cy="10.5" rx="1.6" ry="2.2" fill="#9cc9f5"/>`; break; }
    case 'ph': o = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#7c3aed'].map((c, i) => `<rect x="${7 + i * 10.5}" y="24" width="9" height="30" rx="2" fill="${c}"/>`).join('') + `<rect x="5" y="22" width="54" height="34" rx="4" fill="none" stroke="#94a3b8" stroke-width="1.5"/><text x="32" y="16" font-size="11" font-weight="800" text-anchor="middle" fill="#12324a">pH</text>`; break;
    case 'ruler': o = `<rect x="4" y="22" width="56" height="20" rx="2" fill="#f5e9c8" stroke="#a38b52" stroke-width="1.5"/>` + Array.from({length: 11}, (_, i) => `<path d="M${8 + i * 4.8} 22 v${i % 5 ? 6 : 10}" stroke="#5b4a22" stroke-width="1.2"/>`).join('') + `<text x="32" y="58" font-size="10" font-weight="800" text-anchor="middle" fill="#12324a">4.37</text>`; break;
    case 'tile': o = `<rect x="12" y="8" width="40" height="48" rx="5" fill="#fff8db" stroke="#b7791f" stroke-width="2"/><text x="18" y="20" font-size="8" font-weight="700" fill="#7c5a12">11</text><text x="32" y="40" font-size="18" font-weight="800" text-anchor="middle" fill="#12324a">Na</text><text x="32" y="51" font-size="7" font-weight="600" text-anchor="middle" fill="#7c5a12">22.99</text>`; break;
    case 'ion': o = `<rect x="8" y="10" width="48" height="44" rx="6" fill="#e8f6ee" stroke="#1f7a45" stroke-width="2"/><text x="32" y="38" font-size="15" font-weight="800" text-anchor="middle" fill="#12324a">SO₄²⁻</text>`; break;
    case 'thermometer': o = `<rect x="30.4" y="20" width="3.2" height="32" fill="${k.liq('#dc2626')}"/><circle cx="32" cy="54" r="5.4" fill="${k.rubber()}"/>` + G('M28 49 V8 Q28 4 32 4 Q36 4 36 8 V49 A7.2 7.2 0 1 1 28 49 Z') + k.ticks(35, [12, 18, 24, 30, 36, 42], 3, {sw: 1}) + k.hl(29.4, 8, 46, 1.4); break;
    case 'beaker': { const B = 'M16 18 V54 Q16 58 20 58 H44 Q48 58 48 54 V18'; o = k.liquid({xL: 16, xR: 48, y: 36, yb: 59, c: water, d: 1, clip: k.clip(B + 'Z')}) + G('M12 14 L16 18 V54 Q16 58 20 58 H44 Q48 58 48 54 V18 L52 14') + k.ticks(38, [26, 36, 46], 7, {sw: 1.2}) + k.hl(19, 22, 54, 2.2); break; }
    case 'timer': o = `<circle cx="32" cy="36" r="20" fill="#fff" stroke="#334155" stroke-width="3"/><rect x="28" y="6" width="8" height="8" rx="2" fill="#b3261e"/><path d="M32 36 L32 22 M32 36 L42 40" stroke="#12324a" stroke-width="3" stroke-linecap="round"/>`; break;
    default: o = G('M26 8 V24 L12 52 Q10 58 17 58 H47 Q54 58 52 52 L38 24 V8');
  }
  return `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${k.defs()}${o}</svg>`; }

return {kit, icon, mix, dark, light};
})();
