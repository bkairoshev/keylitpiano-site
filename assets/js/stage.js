// Keylit Piano — hero stage: notes fall onto a real keyboard and the key lights, like the app.
// Scroll speeds the song up; tap / click / A–K plays a key. Reduced motion: one still frame.
(() => {
  const stage = document.getElementById('stage');
  if (!stage) return;
  const canvas = stage.querySelector('.stage__notes');
  const keysEl = stage.querySelector('.stage__keys');
  const copy = stage.querySelector('.stage__copy');
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width: 760px)');

  // Ode to Joy (public domain). [white-key offset from C4, beats]; LH: [offset from C3, beats].
  const PHRASE_A = [[2,1],[2,1],[3,1],[4,1],[4,1],[3,1],[2,1],[1,1],[0,1],[0,1],[1,1],[2,1]];
  const RH = [...PHRASE_A, [2,1.5],[1,.5],[1,2], ...PHRASE_A, [1,1.5],[0,.5],[0,2]];
  const LH = [[0,4],[4,4],[0,4],[4,2],[4,2],[0,4],[4,4],[0,4],[4,2],[0,2]];
  const BEAT = .52, LEAD = 2.6; // seconds per beat, seconds a note is in view
  const total = RH.reduce((s, n) => s + n[1], 0);
  const sched = (arr, octave, lh = false) => { let t = 0; return arr.map(([k, d]) => { const n = { k: k + octave, t0: t * BEAT, t1: (t + d) * BEAT, lh }; t += d; return n; }); };

  let whites = [], blacks = [], notes = [], startC4 = 0;
  const NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

  function buildKeys() {
    const n = phone.matches ? 10 : 22; // phone: C4–E5; desktop: C3–E6, melody on the right half (C5)
    startC4 = phone.matches ? 0 : 14;
    keysEl.textContent = '';
    whites = []; blacks = [];
    for (let i = 0; i < n; i++) {
      const w = document.createElement('i');
      w.className = 'k-w'; w.dataset.i = i;
      if (i % 7 === 0) { const s = document.createElement('span'); s.textContent = 'C' + ((phone.matches ? 4 : 3) + i / 7); w.append(s); }
      keysEl.append(w); whites.push(w);
    }
    for (let i = 0; i < n - 1; i++) {
      if ([0, 1, 3, 4, 5].includes(i % 7)) {
        const b = document.createElement('i');
        b.className = 'k-b'; b.dataset.b = i;
        b.style.left = `calc(${((i + 1) / n) * 100}% - ${(0.6 / n) * 50}%)`;
        b.style.width = `${(0.6 / n) * 100}%`;
        keysEl.append(b); blacks.push(b);
      }
    }
    notes = [...sched(RH, startC4), ...(phone.matches ? [] : sched(LH, 7, true))];
  }

  // ── geometry ──
  let W = 0, H = 0, dpr = 1, lineY = 0, keyX = [], quiet = null;
  function measure() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const kr = keysEl.getBoundingClientRect();
    lineY = kr.top - r.top;
    keyX = whites.map((w) => { const b = w.getBoundingClientRect(); return [b.left - r.left, b.width]; });
    // the copy block is a quiet zone: notes never cross the text (measured without the scroll drift)
    const shift = new DOMMatrixReadOnly(getComputedStyle(copy).transform).m42 || 0;
    let cr = 0, cb = 0;
    for (const c of copy.children) { const b = c.getBoundingClientRect(); cr = Math.max(cr, b.right - r.left); cb = Math.max(cb, b.bottom - r.top - shift); }
    quiet = { cr, cb, wide: innerWidth > 1100 };
    draw(time);
  }

  // ── sound (only after the visitor touches a key) ──
  let ac = null;
  const semiOf = (white, sharp = 0) => [0, 2, 4, 5, 7, 9, 11][white % 7] + 12 * Math.floor(white / 7) + sharp;
  function tone(semis) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const base = phone.matches ? 261.63 : 130.81;
      const f = base * 2 ** (semis / 12), t = ac.currentTime;
      const g = ac.createGain(); g.connect(ac.destination);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + 1.4);
      [[1, 'triangle', 1], [2, 'sine', .35], [3, 'sine', .12]].forEach(([m, type, v]) => {
        const o = ac.createOscillator(), og = ac.createGain();
        o.type = type; o.frequency.value = f * m; og.gain.value = v;
        o.connect(og).connect(g); o.start(t); o.stop(t + 1.5);
      });
    } catch (_) { /* no audio: still visual */ }
  }

  // ── drawing ──
  let time = 0;
  const lit = new Set();
  const sparks = [];
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const pps = (lineY - 40) / LEAD; // pixels per second
    const loop = total * BEAT + 1.2;
    const now = new Set();
    const local = t % loop;
    for (const pass of [0, 1]) { // this loop and the next one sliding in
      for (const n of notes) {
        const kx = keyX[n.k]; if (!kx) continue;
        const yBottom = lineY - (n.t0 + pass * loop - local) * pps;
        const yTop = lineY - (n.t1 + pass * loop - local) * pps;
        if (yTop > lineY || yBottom < -20) continue;
        const gap = 4;
        const top = Math.max(yTop + gap / 2, -20), bot = Math.min(yBottom - gap / 2, lineY);
        if (bot - top < 2) continue;
        const [x, w] = kx, pad = Math.max(3, w * .14);
        const g = ctx.createLinearGradient(0, top, 0, bot);
        if (n.lh) { g.addColorStop(0, 'rgba(127,200,255,.55)'); g.addColorStop(1, '#7fc8ff'); }
        else { g.addColorStop(0, 'rgba(255,138,122,.6)'); g.addColorStop(1, '#ff8a7a'); }
        ctx.fillStyle = n.lh ? 'rgba(127,200,255,.14)' : 'rgba(255,138,122,.16)';
        roundRect(x + pad - 5, top - 5, w - pad * 2 + 10, bot - top + 10, 12); ctx.fill();
        ctx.fillStyle = g; roundRect(x + pad, top, w - pad * 2, bot - top, 8); ctx.fill();
        if (yBottom >= lineY && yTop < lineY) now.add(n.k + (n.lh ? 'l' : ''));
      }
    }
    erase();
    // sparks rising from the line when a key starts
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.life -= 1 / 60; if (s.life <= 0) { sparks.splice(i, 1); continue; }
      const a = s.life / s.max, r = 14 + (1 - a) * 26;
      const g = ctx.createRadialGradient(s.x, lineY, 0, s.x, lineY, r * 2.2);
      g.addColorStop(0, s.lh ? `rgba(127,200,255,${.55 * a})` : `rgba(255,170,150,${.6 * a})`); g.addColorStop(1, 'rgba(255,138,122,0)');
      ctx.fillStyle = g; ctx.fillRect(s.x - r * 2.2, lineY - r * 2.2, r * 4.4, r * 4.4);
    }
    // keys
    for (const id of now) if (!lit.has(id)) { const k = parseInt(id, 10); const kx = keyX[k]; if (kx) sparks.push({ x: kx[0] + kx[1] / 2, life: .5, max: .5, lh: id.endsWith('l') }); }
    for (const id of lit) if (!now.has(id)) setKey(parseInt(id, 10), false, id.endsWith('l'));
    for (const id of now) setKey(parseInt(id, 10), true, id.endsWith('l'));
    lit.clear(); now.forEach((id) => lit.add(id));
  }
  // notes fade out under the header and around the text (destination-out keeps the stage background intact)
  function erase() {
    if (!quiet) return;
    ctx.globalCompositeOperation = 'destination-out';
    const top = ctx.createLinearGradient(0, 0, 0, 170);
    top.addColorStop(0, '#000'); top.addColorStop(.5, '#000'); top.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, 170);
    const { cr, cb, wide } = quiet, fade = 90;
    const right = wide ? cr + 24 : W; // narrow screens: text spans the width, clear the whole band above it
    const h = ctx.createLinearGradient(right, 0, right + fade, 0);
    h.addColorStop(0, '#000'); h.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = h; ctx.fillRect(0, 0, right + fade, cb + 16);
    const v = ctx.createLinearGradient(0, cb + 16, 0, cb + 16 + fade);
    v.addColorStop(0, '#000'); v.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = v; ctx.fillRect(0, cb + 16, right, fade);
    ctx.globalCompositeOperation = 'source-over';
  }
  const touched = new Set();
  function setKey(k, on, lh) {
    const w = whites[k]; if (!w || touched.has(w)) return;
    w.classList.toggle('on', on); w.classList.toggle('lh', on && lh);
  }

  // ── loop with scroll-driven tempo ──
  let last = 0, raf = 0, visible = true, lastScroll = scrollY, boost = 0;
  function frame(ts) {
    const dt = last ? Math.min(.05, (ts - last) / 1000) : 0; last = ts;
    const v = Math.abs(scrollY - lastScroll) / Math.max(dt, .001); lastScroll = scrollY;
    boost += (Math.min(2.2, v / 900) - boost) * .12;
    time += dt * (1 + boost);
    draw(time);
    // copy drifts up and dims as the stage scrolls away (keys stay put)
    const p = Math.min(1, Math.max(0, scrollY / (H * .7)));
    copy.style.transform = `translate3d(0, ${-p * 60}px, 0)`;
    copy.style.opacity = String(1 - p * .85);
    raf = visible && !reduce.matches ? requestAnimationFrame(frame) : 0;
  }
  let ready = false; // the loop waits until the page is idle, so it never delays first paint
  function start() { if (ready && !raf && visible && !reduce.matches && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  // ── play keys yourself ──
  function press(el) {
    if (!el) return;
    const isBlack = el.classList.contains('k-b');
    el.classList.add('on'); el.classList.remove('lh'); touched.add(el);
    if (!isBlack) { const i = +el.dataset.i; tone(semiOf(i)); const kx = keyX[i]; if (kx) sparks.push({ x: kx[0] + kx[1] / 2, life: .6, max: .6 }); }
    else tone(semiOf(+el.dataset.b, 1));
    if (reduce.matches) draw(time);
    clearTimeout(el._t); el._t = setTimeout(() => { el.classList.remove('on'); touched.delete(el); }, 260);
  }
  keysEl.addEventListener('pointerdown', (e) => { const el = e.target.closest('.k-w, .k-b'); if (el) { e.preventDefault(); press(el); } });
  const MAP = 'asdfghjkl;';
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || /input|textarea|select/i.test(e.target.tagName)) return;
    const i = MAP.indexOf(e.key.toLowerCase());
    if (i >= 0 && stage.getBoundingClientRect().bottom > 0) press(whites[startC4 + i]);
  });

  // ── lifecycle ──
  buildKeys();
  measure();
  time = reduce.matches ? BEAT * 6.6 : 0; // still frame: a few notes on screen, one key lit
  draw(time);
  new ResizeObserver(() => measure()).observe(stage);
  phone.addEventListener('change', () => { buildKeys(); measure(); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(stage);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  reduce.addEventListener('change', () => { if (reduce.matches) { stop(); copy.style.transform = ''; copy.style.opacity = ''; draw(time); } else start(); });
  // the first frame is painted at once; motion starts when the page is idle (or on the first touch)
  const go = () => { if (ready) return; ready = true; start(); };
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
  if (document.readyState === 'complete') idle(go, { timeout: 2000 });
  else addEventListener('load', () => idle(go, { timeout: 2000 }), { once: true });
  keysEl.addEventListener('pointerdown', go, { once: true });
})();
