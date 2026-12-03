/* ItsDrDan study games: anonymous practice stats (copy in the CHEM 3A Virtual Lab Hub, from the CHEM 3B hub copy of the games repo file, 2026-12-01; MIT here).
   Each game calls ddTrack({game, course, mode, topic, correct, slip}) once per question.
   slip (optional) names the kind of first mistake a mistake-catcher recognized (x1000, sign, 273, inverted, log-ln…).
   Multiple-choice games may also send item (the question's ID), pick (which answer choice was chosen,
   0-3 in the bank's stored order), key (which choice was correct) and ver (a short fingerprint of the
   question's wording). That lets Dr. Dan find individual questions that may be mis-keyed or confusing,
   for example when most students pick the same wrong answer. Practice exams may also send ex (a random code
   made for that one practice exam, so its answers can be analyzed together: which questions separate strong
   from weak performance, and how consistent the exam is) and sec (seconds spent on the question).
   Sends no names, emails, student IDs, or typed answers, only which question or topic was practiced
   and which choice was picked, so Dr. Dan can see which topics and questions students find hardest.
   Honors "Do Not Track" / Global Privacy Control, and is off anywhere but Dr. Dan's own site (HOME_HOST).    Also sends inst, a short instructor code from a class link (?class=drdan), so each professor can filter to their own classes
   (same as games/track.js since 2026-12-03). */
(function () {
  if (window.ddTrack) return;
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbylSKoW9GE6AkN4HiC1uts3Y5Z4oUPHY7OQ88vXrjpcanooloYRTIGW9cS5n0dulp4vQg/exec';
  /* Sends only from Dr. Dan's own site. A copy hosted anywhere else never sends to his sheet.
     If you host your own copy and want stats, set HOME_HOST to your host and ENDPOINT to your own receiver. */
  var HOME_HOST = 'itsdrdan.github.io';
  var off = false;
  try {
    off = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true ||
      location.hostname !== HOME_HOST || ENDPOINT.indexOf('https://') !== 0 ||
      /[?&]preview=1(&|$)/.test(location.search);   // a professor previewing a question from the Chemistry Professor Hub is not practice
  } catch (e) { off = true; }

  var sid = '';
  try { sid = sessionStorage.getItem('ddSid') || ''; } catch (e) {}
  if (!sid) { sid = Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('ddSid', sid); } catch (e) {} }

  var source = 'direct';
  try {
    var ref = document.referrer || '';
    if (/instructure\.com|canvas/i.test(ref)) source = 'canvas';
    else if (/itsdrdan\.github\.io\/games/i.test(ref)) source = 'hub';
    else if (window.top !== window.self) source = 'embed';
  } catch (e) { source = 'embed'; }

  /* Instructor tag (so a professor can see only their own students in the Chemistry Professor Hub): a short code from the
     link (?class=drdan, as the Study Hub's class links add), remembered on this device; 'off' clears it. Not a name or ID. */
  var inst = '';
  try {
    var cq = (new URLSearchParams(location.search).get('class') || '').toLowerCase();
    if (cq === 'off') { localStorage.removeItem('ddInst'); }
    else if (/^[a-z0-9_-]{2,12}$/.test(cq)) { localStorage.setItem('ddInst', cq); }
    inst = localStorage.getItem('ddInst') || (localStorage.getItem('hub-class') === 'drdan' ? 'drdan' : '');
  } catch (e) { inst = ''; }

  /* read again at each answer, so a game that sets the code after this file loads (Lab Practical's ?prof= links) still counts */
  function curInst() { try { var v = localStorage.getItem('ddInst') || ''; return /^[a-z0-9_-]{2,12}$/.test(v) ? v : inst; } catch (e) { return inst; } }

  var queue = [], timer = null;
  function flush() {
    if (!queue.length) return;
    var body = JSON.stringify(queue.splice(0, 50));
    try { if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, body)) return; } catch (e) {}
    try { fetch(ENDPOINT, {method: 'POST', body: body, mode: 'no-cors', keepalive: true}); } catch (e) {}
  }
  /* On-device progress for the hub's "My progress" page (games/progress.html). Kept only in this browser
     (localStorage ddProgress.v1), never sent anywhere, so it runs even when the stats above are off.
     Per game: answers, first-try right, first and last day, courses; per topic (the part before ' · '): [answers, right, last day];
     per day: [answers, right]. Capped so it stays small. */
  var PKEY = 'ddProgress.v1';
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function keep(ev) {
    try {
      var P = JSON.parse(localStorage.getItem(PKEY) || 'null') || {v: 1, g: {}, d: {}};
      var day = today(), ok = !!ev.correct, gid = String(ev.game).slice(0, 40);
      var g = P.g[gid] || (P.g[gid] = {n: 0, r: 0, first: day, last: day, c: {}, t: {}});
      g.n++; if (ok) g.r++; g.last = day;
      if (ev.course) g.c[String(ev.course).slice(0, 12)] = 1;
      var tn = String(ev.topic || '').split(' · ')[0].slice(0, 80);   /* the skill, not the species: 'Charge Check · borate' -> 'Charge Check' */
      if (tn) {
        var t = g.t[tn] || (g.t[tn] = [0, 0, day]); t[0]++; if (ok) t[1]++; t[2] = day;
        var names = Object.keys(g.t);
        if (names.length > 150) { names.sort(function (a, b) { return g.t[a][2] < g.t[b][2] ? -1 : 1; }); delete g.t[names[0]]; }
      }
      var dd = P.d[day] || (P.d[day] = [0, 0]); dd[0]++; if (ok) dd[1]++;
      var days = Object.keys(P.d).sort(); while (days.length > 180) delete P.d[days.shift()];
      localStorage.setItem(PKEY, JSON.stringify(P));
    } catch (e) {}
  }

  window.ddTrack = function (ev) {
    if (ev && ev.game) keep(ev);
    if (off || !ev || !ev.game) return;
    try {
      queue.push({game: ev.game, course: String(ev.course || '').replace(/^CHEM\s+/i, ''),   /* 'CHEM 3A' -> '3A', like the other games, so the receiver keeps the course */ mode: ev.mode || '', topic: ev.topic || '',
        correct: ev.correct, tries: ev.tries || '', slip: ev.slip || '', session: sid, source: source,
        item: String(ev.item == null ? '' : ev.item).slice(0, 40),
        pick: (ev.pick === 0 || ev.pick > 0) ? Number(ev.pick) : '',
        key: (ev.key === 0 || ev.key > 0) ? Number(ev.key) : '',
        ver: String(ev.ver == null ? '' : ev.ver).slice(0, 12),
        ex: String(ev.ex == null ? '' : ev.ex).replace(/[^a-z0-9]/gi, '').slice(0, 12),
        sec: (ev.sec >= 0 && ev.sec <= 3600) ? Math.round(Number(ev.sec)) : '', inst: curInst()});
      clearTimeout(timer);
      timer = setTimeout(flush, queue.length >= 10 ? 0 : 5000);
    } catch (e) {}
  };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
})();
