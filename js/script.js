{
  const RED = '#d0021b', root = document.documentElement;
  let INK = '#121013';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = id => document.getElementById(id);
  // Repeatable random number, so drawn patterns stay put between frames.
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  function fit(canvas) {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(d, 0, 0, d, 0, 0);
    return { ctx, w: r.width, h: r.height, box: r };
  }

  /* Hero: a brush stroke that breaks into pixels, and a cursor that paints the same way. */
  const canvas = $('ink'), hero = canvas.parentElement, CELL = 13;
  let view, base, trail = [], bits = [], frame = 0;

  function paintBase() {
    view = fit(canvas);
    base = document.createElement('canvas');
    base.width = canvas.width; base.height = canvas.height;
    const c = base.getContext('2d');
    c.setTransform(canvas.getContext('2d').getTransform());
    const f = document.querySelector('.fan'), y = f.offsetTop, H = f.offsetHeight, w = view.w;
    const wide = Math.min(H * .3, 150);
    // The stroke runs the full width of the page, behind the videos.
    const P = [[-w * .04, y + H * .5], [w * .28, y + H * 1.05], [w * .62, y + H * .12], [w * 1.05, y + H * .3]];
    const at = t => { const u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1].map(i => P.reduce((n, p, k) => n + p[i] * b[k], 0)); };
    const edge = (t, o) => { const [ax, ay] = at(t), [bx, by] = at(t + .01), l = Math.hypot(bx - ax, by - ay) || 1; return [ax - (by - ay) / l * o, ay + (bx - ax) / l * o]; };
    c.strokeStyle = c.fillStyle = RED; c.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const o = (i / 45 - .5) * wide, a = hash(i, 1) * .1, z = .5 + hash(i, 2) * .2;
      c.lineWidth = 2 + hash(i, 3) * wide / 20;
      c.beginPath();
      for (let t = a; t < z; t += .02) c.lineTo(...edge(t, o * (.75 + t * .5)));
      c.stroke();
    }
    const seen = new Set();
    for (let t = .5; t < 1; t += .006) for (let o = -wide * .62; o < wide * .62; o += CELL * .7) {
      const [px, py] = edge(t, o), gx = Math.floor(px / CELL), gy = Math.floor(py / CELL), k = gx + ',' + gy;
      if (seen.has(k)) continue;
      seen.add(k);
      if (hash(gx, gy) > 1.25 - (t - .5) * 2.1) continue;
      c.fillStyle = hash(gy, gx) > .86 ? INK : RED;
      c.fillRect(gx * CELL, gy * CELL, CELL - 1, CELL - 1);
    }
  }

  function render(now) {
    const { ctx, w, h } = view;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(base, 0, 0, w, h);
    // Ink older than 420 ms turns into pixels.
    while (trail.length && now - trail[0].t > 420) {
      const p = trail.shift(), R = p.r;
      for (let y = -R; y <= R; y += CELL) for (let x = -R; x <= R; x += CELL)
        if (x * x + y * y <= R * R && Math.random() < .5 && bits.length < 700)
          bits.push({ x: Math.floor((p.x + x) / CELL) * CELL, y: Math.floor((p.y + y) / CELL) * CELL, t: now, life: 350 + Math.random() * 900, c: Math.random() < .3 ? RED : INK });
    }
    ctx.strokeStyle = INK; ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      if (b.gap) continue;
      ctx.lineWidth = b.r * 2;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    bits = bits.filter(b => now - b.t < b.life);
    for (const b of bits) {
      const k = (now - b.t) / b.life, s = (CELL - 1) * (1 - k * .75);
      ctx.fillStyle = b.c;
      ctx.fillRect(b.x + (CELL - s) / 2, b.y + Math.floor(k * k * 4) * CELL, s, s);
    }
    frame = trail.length || bits.length ? requestAnimationFrame(render) : 0;
  }
  function dab(x, y) {
    const now = performance.now(), last = trail[trail.length - 1];
    const gone = last ? Math.hypot(x - last.x, y - last.y) : 0;
    trail.push({ x, y, t: now, r: Math.max(5, 17 - gone * .16), gap: !last || now - last.t > 120 });
    if (!frame) frame = requestAnimationFrame(render);
  }
  if (!still) hero.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !view) return;
    const r = canvas.getBoundingClientRect();
    dab(e.clientX - r.left, e.clientY - r.top);
  });

  const repaint = () => { INK = getComputedStyle(root).getPropertyValue('--ink').trim(); paintBase(); render(performance.now()); };
  let timer;
  new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(repaint, 60); }).observe(hero);

  /* Dark mode: follows the device until the visitor picks one. */
  const mode = $('mode'), system = matchMedia('(prefers-color-scheme: dark)');
  let picked = null;
  try { picked = localStorage.getItem('theme'); } catch {}
  function theme(t) {
    root.dataset.theme = t;
    mode.setAttribute('aria-pressed', t === 'dark');
    document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#0e0c0f' : '#f6f6f7';
    if (view) repaint();
  }
  theme(root.dataset.theme);
  mode.addEventListener('click', () => {
    picked = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', picked); } catch {}
    theme(picked);
  });
  system.addEventListener('change', e => { if (!picked) theme(e.matches ? 'dark' : 'light'); });

  /* The hero video plays only while it is on screen. */
  const loop = $('loop');
  if (!still) new IntersectionObserver(([e]) => { if (e.isIntersecting && !document.querySelector('dialog[open]')) loop.play().catch(() => {}); else loop.pause(); }, { threshold: .2 }).observe(loop);

  /* Navigation: mark the section being read. */
  const links = [...document.querySelectorAll('nav a')];
  const spy = new IntersectionObserver(list => {
    for (const e of list) {
      const a = links.find(l => l.hash === '#' + e.target.id);
      if (!a) continue;
      if (e.isIntersecting) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    }
  }, { rootMargin: '-45% 0px -54% 0px' });
  for (const a of links) spy.observe(document.querySelector(a.hash));

  /* Videos: hover to play, click to make bigger. */
  const cards = [...document.querySelectorAll('.card')], leaves = [...document.querySelectorAll('.leaf')];
  const player = $('player'), stage = $('stage'), small = $('small'), big = $('big');
  let now = 0, source = null;

  // Each video has a small copy. These load one at a time once the page is ready,
  // so hovering starts at once. Skipped when the visitor is saving data.
  const ready = new Map();
  const copyOf = a => a.getAttribute('href').replace('team-ad', 'team').replace('.mp4', '-preview.mp4');
  const preview = a => ready.get(copyOf(a)) || copyOf(a);
  let fetching = null, resume = 0;
  const queue = navigator.connection?.saveData ? [] : [...new Set([...[...leaves].reverse(), ...cards].map(copyOf))].filter(u => u !== loop.getAttribute('src'));
  async function warm() {
    if (fetching || !queue.length || player.open) return;
    const url = queue[0], ctl = fetching = new AbortController();
    try {
      const res = await fetch(url, { signal: ctl.signal, priority: 'low' });
      if (res.ok) ready.set(url, URL.createObjectURL(await res.blob()));
      queue.shift();
    } catch { if (!ctl.signal.aborted) queue.shift(); }
    fetching = null;
    if (!ctl.signal.aborted) warm();
  }
  // Whatever the visitor is watching gets the connection first.
  function yieldTo(v) {
    fetching?.abort();
    clearTimeout(resume);
    const go = () => { clearTimeout(resume); warm(); };
    v.addEventListener('canplaythrough', go, { once: true });
    resume = setTimeout(go, 6000);
  }
  if (document.readyState === 'complete') warm(); else addEventListener('load', warm, { once: true });

  function peek(a) {
    let v = a.querySelector('video');
    if (!v) {
      v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', className: 'peek' });
      v.src = preview(a);
      if (!v.src.startsWith('blob:')) yieldTo(v);
      v.addEventListener('playing', () => v.classList.add('on'));
      (a.querySelector('.pic') || a).append(v);
    }
    // Still waiting for the network, but the background copy has arrived: use that.
    else if (v !== loop && v.readyState < 3 && ready.has(copyOf(a)) && !v.src.startsWith('blob:')) v.src = preview(a);
    a.dataset.playing = '';
    v.play().catch(() => {});
  }
  function rest(a) {
    const v = a.querySelector('video');
    delete a.dataset.playing;
    if (v && v !== loop) { v.pause(); v.classList.remove('on'); }
  }
  for (const a of [...cards, ...leaves]) {
    a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') peek(a); });
    a.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') rest(a); });
    a.addEventListener('focus', () => { if (a.matches(':focus-visible')) peek(a); });
    a.addEventListener('blur', () => rest(a));
  }
  // Touch screens have no hover, so a video plays while it is in the middle of the screen.
  if (!still && matchMedia('(hover: none)').matches && !navigator.connection?.saveData) {
    const mid = new IntersectionObserver(list => { for (const e of list) e.isIntersecting ? peek(e.target) : rest(e.target); }, { rootMargin: '-38% 0px -38% 0px' });
    cards.forEach(c => mid.observe(c));
  }

  // Grows the video out of the card that was clicked, where the browser supports it.
  let moving = null;
  async function morph(el, change) {
    if (moving) { // a quick second click: finish the running movement first
      moving.skipTransition();
      await moving.updateCallbackDone.catch(() => {});
    }
    if (!document.startViewTransition || document.hidden || still || !el || !el.offsetWidth) return change();
    const opening = !player.open;
    stage.style.viewTransitionName = opening ? 'none' : '';
    if (opening) el.style.viewTransitionName = 'clip';
    const t = moving = document.startViewTransition(async () => {
      await change();
      stage.style.viewTransitionName = opening ? '' : 'none';
      el.style.viewTransitionName = opening ? '' : 'clip';
    });
    t.ready.catch(() => {});
    t.finished.catch(() => {}).finally(() => {
      el.style.viewTransitionName = '';
      if (moving === t) { moving = null; stage.style.viewTransitionName = ''; }
    });
  }

  // Shows the small copy straight away, with sound. The full video loads behind it and
  // takes over once it has caught up; on a very slow connection the small copy just plays on.
  let turn = 0;
  function load(i, from = 0) {
    now = (i + cards.length) % cards.length;
    const c = cards[now], mine = ++turn, name = c.querySelector('strong').textContent;
    stage.className = 'wide' in c.dataset ? 'wide' : 'tall';
    small.poster = c.querySelector('img').src;
    small.src = preview(c);
    big.src = c.getAttribute('href');
    for (const v of [small, big]) { v.setAttribute('aria-label', name); if (from) v.currentTime = from; }
    small.muted = false;
    big.muted = true;
    small.play().catch(() => { if (mine === turn) { small.muted = true; small.play().catch(() => {}); } });

    let started = false, moved = 0;
    const check = setInterval(() => {
      if (mine !== turn || big.error) return clearInterval(check);
      if (big.readyState < 2 || big.seeking) return;
      const at = small.currentTime, b = big.buffered;
      if (!started) {
        if (small.paused || small.readyState < 2 || document.fullscreenElement === small || small.webkitDisplayingFullscreen) return;
        let end = -1;
        for (let k = 0; k < b.length; k++) if (b.start(k) <= at + .1 && b.end(k) > at) end = b.end(k);
        if (end >= Math.min(at + 3, big.duration - .2)) {
          started = true;
          big.currentTime = Math.min(at + .12, big.duration - .05);
          big.play().catch(() => {});
        } else if (big.paused) {
          big.play().catch(() => {}); // plays along unseen, so the browser keeps loading ahead
        } else if ((at < big.currentTime - 1 || at > big.currentTime + 20) && performance.now() - moved > 3000) {
          moved = performance.now(); // the visitor skipped, or the video looped
          big.currentTime = at;
        }
      } else if (!big.paused && big.readyState > 2) {
        clearInterval(check);
        big.volume = small.volume;
        big.muted = small.muted;
        small.muted = true;
        stage.classList.add('ready');
        setTimeout(() => { if (mine === turn) small.pause(); }, 300);
      }
    }, 60);

    // Resolves when the preview has a picture, so the enlarging movement starts on it.
    return new Promise(done => {
      const t0 = performance.now();
      const look = () => small.readyState > 1 && !small.seeking || performance.now() - t0 > 200 ? done() : setTimeout(look, 16);
      look();
    });
  }
  function enlarge(a) {
    const v = a.querySelector('video'), from = v && v.currentTime || 0;
    source = a.querySelector('.pic') || a;
    // Started inside the click so phones allow sound later.
    for (const v of [small, big]) { v.muted = false; v.play().catch(() => {}); v.pause(); }
    fetching?.abort();
    morph(source, () => {
      const shown = load(cards.findIndex(c => c.getAttribute('href') === a.getAttribute('href')), from);
      player.showModal();
      loop.pause();
      [...cards, ...leaves].forEach(rest);
      return shown;
    });
  }
  function tidy() {
    turn++;
    for (const v of [small, big]) { v.pause(); v.removeAttribute('src'); v.load(); }
    stage.classList.remove('ready');
    warm();
    if (!still) loop.play().catch(() => {});
  }
  const shrink = () => { if (player.open) morph(source, () => { if (player.open) { player.close(); tidy(); } }); };
  for (const a of [...cards, ...leaves]) a.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    enlarge(a);
  });
  $('prev').onclick = () => load(now - 1);
  $('next').onclick = () => load(now + 1);
  $('shut').onclick = shrink;
  player.addEventListener('click', e => { if (e.target === player) shrink(); });
  player.addEventListener('cancel', e => { e.preventDefault(); shrink(); });
  player.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); load(now - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); load(now + 1); }
  });
  player.addEventListener('close', () => { if (!player.open && small.hasAttribute('src')) tidy(); });

  /* Work filter */
  const tabs = [...document.querySelectorAll('.tabs button')];
  for (const t of tabs) t.addEventListener('click', () => {
    for (const o of tabs) o.setAttribute('aria-pressed', o === t);
    for (const k of ['reels', 'films']) document.querySelector('.' + k).hidden = t.dataset.show !== 'all' && t.dataset.show !== k;
  });

  /* Clicking "Pixels" in the logo opens the game, which loads only then. */
  let openGame;
  $('play').addEventListener('click', async () => {
    openGame ||= (await import('./game.js?v=6')).mountGame($('game'));
    loop.pause();
    openGame();
  });
  $('game').addEventListener('close', () => { if (!still) loop.play().catch(() => {}); });

  /* Service buttons fill in the form. */
  for (const a of document.querySelectorAll('[data-need]')) a.addEventListener('click', () => { $('need').value = a.dataset.need; });

  /* Contact form: delivered to the inbox by FormSubmit. */
  const form = $('brief'), status = $('status'), send = $('send');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    if (f._honey) return;
    send.disabled = true; send.textContent = 'Sending';
    status.textContent = '';
    try {
      const stop = new AbortController(), wait = setTimeout(() => stop.abort(), 20000);
      const res = await fetch('https://formsubmit.co/ajax/anishoficial@gmail.com', {
        method: 'POST', signal: stop.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...f, _replyto: f.email, _subject: `${f.need}: ${f.name}`, _template: 'table' })
      });
      clearTimeout(wait);
      const out = await res.json();
      // Only a clear yes from the mail service counts as sent.
      if (!res.ok || String(out.success) !== 'true') throw new Error(out.message || res.status);
      form.reset();
      status.textContent = 'Message sent. We’ll reply to your email within 24 hours.';
    } catch (err) {
      console.warn('Contact form:', err.message);
      const a = document.createElement('a');
      a.href = `mailto:anishoficial@gmail.com?subject=${encodeURIComponent(`${f.need}: ${f.name}`)}&body=${encodeURIComponent(`${f.message}\n\nBudget: ${f.budget}\n${f.name}\n${f.email}`)}`;
      a.textContent = 'send it from your email app';
      status.replaceChildren('That didn’t send, and your message is still here. Try again, or ', a, '.');
    }
    send.disabled = false; send.textContent = 'Send message';
  });
}
