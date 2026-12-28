/* Eat the pixels: a small maze-chase game that opens from the word "Pixels" in the logo. */
const HALF = [
  '##########', '#.........', '#.##.###.#', '#o##.###.#', '#.........', '#.##.#.###', '#....#...#',
  '####.### #', '####.#    ', '####.# ##-', '    .  #  ', '####.# ###', '####.#    ', '####.# ###',
  '#........#', '#.##.###.#', '#o.#......', '##.#.#.###', '#....#...#', '#.######.#', '#.........', '##########'
];
export const MAZE = HALF.map(r => r + [...r.slice(0, 9)].reverse().join(''));
export const W = 19, H = 22;
export const DIRS = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };
const BACK = { up: 'down', down: 'up', left: 'right', right: 'left' };
const START = [9, 16], GATE = [9, 8], HOME = [9, 10];
const CORNERS = [[17, 0], [1, 0], [17, 21], [1, 21]];
// Cells per second. Raise these for a faster game.
const SPEED = { me: 4.8, foe: 3.7, top: 4.6, scared: 2.4, eyes: 9 };
const wrap = x => (x + W) % W;
export const cell = (x, y) => (MAZE[y] || '')[wrap(x)] || '#';

export function createGame(emit = () => {}) {
  const g = { state: 'ready', score: 0, lives: 3, level: 1, fright: 0, clock: 0, wait: 0, dots: new Map() };
  const open = (x, y, door) => { const c = cell(x, y); return c !== '#' && (door || c !== '-'); };

  function fill() {
    g.dots.clear();
    MAZE.forEach((r, y) => [...r].forEach((c, x) => {
      if ((c === '.' || c === 'o') && !(x === START[0] && y === START[1])) g.dots.set(x + ',' + y, c);
    }));
  }
  function place() {
    g.me = { x: START[0], y: START[1], dir: 'left', next: null, p: 0, moving: false };
    g.foes = [[9, 8], [9, 10], [8, 10], [10, 10]].map(([x, y], i) => ({ i, x, y, dir: 'left', p: 0, moving: false, mode: i ? 'home' : 'out', hold: i * 4, scared: false }));
    g.fright = 0; g.clock = 0; g.chain = 0;
  }
  g.start = () => { Object.assign(g, { score: 0, lives: 3, level: 1 }); fill(); place(); g.state = 'play'; g.wait = .8; };
  g.turn = dir => {
    const m = g.me;
    if (!m) return;
    m.next = dir;
    // Turning back works at once, even between two cells.
    if (m.moving && dir === BACK[m.dir]) { m.x = wrap(m.x + DIRS[m.dir][0]); m.y += DIRS[m.dir][1]; m.p = 1 - m.p; m.dir = dir; m.next = null; }
  };

  function aim(f) {
    const m = g.me, [dx, dy] = DIRS[m.dir];
    if (f.mode === 'eyes') return GATE;
    if (f.mode === 'leave') return GATE;
    if (g.clock % 27 < 6) return CORNERS[f.i];
    if (f.i === 1) return [m.x + dx * 4, m.y + dy * 4];
    if (f.i === 2) return [m.x * 2 - g.foes[0].x, m.y * 2 - g.foes[0].y];
    if (f.i === 3 && Math.hypot(f.x - m.x, f.y - m.y) < 6) return CORNERS[3];
    return [m.x, m.y];
  }
  function choose(f) {
    if (f.mode === 'eyes' && f.x === GATE[0] && f.y === GATE[1]) f.mode = 'enter';
    if (f.mode === 'enter') {
      if (f.y < HOME[1]) { f.dir = 'down'; return true; }
      f.mode = 'leave'; f.scared = false;
    }
    if (f.mode === 'leave' && f.x === GATE[0] && f.y === GATE[1]) f.mode = 'out';
    const door = f.mode === 'leave';
    let list = Object.keys(DIRS).filter(d => open(f.x + DIRS[d][0], f.y + DIRS[d][1], door) && (door || d !== BACK[f.dir]));
    if (!list.length) list = [BACK[f.dir]];
    if (f.scared && f.mode === 'out') f.dir = list[Math.floor(Math.random() * list.length)];
    else {
      const [tx, ty] = aim(f), far = d => (f.x + DIRS[d][0] - tx) ** 2 + (f.y + DIRS[d][1] - ty) ** 2;
      f.dir = list.reduce((a, b) => far(b) < far(a) ? b : a);
    }
    return true;
  }
  function walk(o, dist, decide, arrive) {
    while (dist > 0) {
      if (!o.moving) { if (!decide(o)) return; o.moving = true; }
      const go = Math.min(dist, 1 - o.p);
      o.p += go; dist -= go;
      if (o.p >= 1 - 1e-9) { o.x = wrap(o.x + DIRS[o.dir][0]); o.y += DIRS[o.dir][1]; o.p = 0; o.moving = false; if (arrive) arrive(o); }
    }
  }
  const decideMe = m => {
    const can = d => d && open(m.x + DIRS[d][0], m.y + DIRS[d][1]);
    if (can(m.next)) { m.dir = m.next; m.next = null; }
    return can(m.dir);
  };
  const eat = m => {
    const k = m.x + ',' + m.y, c = g.dots.get(k);
    if (!c) return;
    g.dots.delete(k);
    g.score += c === 'o' ? 50 : 10;
    if (c === 'o') { g.fright = Math.max(4, 9 - g.level * .5); g.chain = 0; for (const f of g.foes) f.scared = f.mode !== 'eyes' && f.mode !== 'enter'; emit('power'); } else emit('dot');
  };
  g.at = o => [o.x + (o.moving ? DIRS[o.dir][0] * o.p : 0), o.y + (o.moving ? DIRS[o.dir][1] * o.p : 0)];

  function step(dt) {
    if (g.wait > 0) {
      g.wait -= dt;
      if (g.wait <= 0 && g.after) { const f = g.after; g.after = null; f(); }
      return;
    }
    g.clock += dt;
    if (g.fright > 0) { g.fright -= dt; if (g.fright <= 0) for (const f of g.foes) f.scared = false; }
    walk(g.me, SPEED.me * dt, decideMe, eat);
    if (!g.dots.size) { emit('win'); g.wait = 1.4; g.after = () => { g.level++; fill(); place(); g.wait = .8; }; return; }
    for (const f of g.foes) {
      if (f.mode === 'home') { if ((f.hold -= dt) <= 0) f.mode = 'leave'; else continue; }
      const v = f.mode === 'eyes' || f.mode === 'enter' ? SPEED.eyes : f.scared ? SPEED.scared : Math.min(SPEED.top, SPEED.foe + (g.level - 1) * .2);
      walk(f, v * dt, choose);
      const [ax, ay] = g.at(f), [bx, by] = g.at(g.me);
      if (Math.hypot(ax - bx, ay - by) > .65 || f.mode === 'eyes' || f.mode === 'enter') continue;
      if (f.scared) { f.mode = 'eyes'; f.scared = false; g.chain++; g.score += 100 * 2 ** g.chain; emit('catch'); continue; }
      g.lives--; emit('hit'); g.wait = 1.1;
      g.after = () => { if (g.lives) { place(); g.wait = .8; } else { g.state = 'over'; emit('over'); } };
      return;
    }
  }
  g.tick = dt => { for (let left = Math.min(dt, .1); left > 0 && g.state === 'play'; left -= .02) step(Math.min(.02, left)); };
  fill(); place();
  return g;
}

/* Everything below draws the game and connects it to the page. */
const FOES = ['#ff8d95', '#7cc6ff', '#ffc65c', '#b9a0ff'];

export function mountGame(box) {
  const $ = s => box.querySelector(s), canvas = $('canvas'), ctx = canvas.getContext('2d');
  let best = 0, audio = null, sound = true, last = 0, raf = 0, T = 20;
  try { best = +localStorage.getItem('pixels-best') || 0; } catch {}
  const beep = (f, len = .06, to = f, vol = .035, type = 'square') => {
    if (!sound || !audio) return;
    const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(v).connect(audio.destination); o.start(t); o.stop(t + len);
  };
  let flip = 0;
  const say = {
    dot: () => beep((flip ^= 1) ? 330 : 440, .05), power: () => beep(180, .35, 720), catch: () => beep(500, .25, 1400),
    hit: () => beep(500, .7, 70, .05, 'sawtooth'), win: () => beep(440, .6, 1320), over: () => {}
  };
  const g = createGame(e => { say[e](); if (e === 'over') panel('Game over', `You scored ${g.score}.`, 'Play again'); });

  function panel(title, text, button) {
    $('.gmsg').hidden = false;
    $('.gmsg h3').textContent = title; $('.gmsg p').textContent = text; $('.gmsg button').textContent = button;
    $('.gmsg button').focus({ preventScroll: true });
  }
  function size() {
    const r = canvas.parentElement.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    T = Math.max(9, Math.floor(Math.min(r.width / W, r.height / H) * 2) / 2);
    canvas.style.width = T * W + 'px'; canvas.style.height = T * H + 'px';
    canvas.width = T * W * d; canvas.height = T * H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    draw(0);
  }
  function draw(now) {
    const c = (x, y) => [(x + .5) * T, (y + .5) * T];
    ctx.clearRect(0, 0, T * W, T * H);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [w, color] of [[.56, '#ff2f3e'], [.34, '#17090b']]) {
      ctx.strokeStyle = color; ctx.lineWidth = T * w;
      ctx.beginPath();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (MAZE[y][x] === '#') {
        ctx.moveTo(...c(x, y)); ctx.lineTo(...c(x, y));
        if (MAZE[y][x + 1] === '#') { ctx.moveTo(...c(x, y)); ctx.lineTo(...c(x + 1, y)); }
        if (MAZE[y + 1] && MAZE[y + 1][x] === '#') { ctx.moveTo(...c(x, y)); ctx.lineTo(...c(x, y + 1)); }
      }
      ctx.stroke();
      // Solid blocks of wall are filled in.
      ctx.fillStyle = color;
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++)
        if (MAZE[y][x] + MAZE[y][x + 1] + MAZE[y + 1][x] + MAZE[y + 1][x + 1] === '####') ctx.fillRect((x + .5) * T, (y + .5) * T, T, T);
    }
    ctx.fillStyle = '#ffffff70'; ctx.fillRect(9 * T, 9.42 * T, T, T * .16);
    ctx.fillStyle = '#fff';
    for (const [k, t] of g.dots) {
      const [x, y] = k.split(',').map(Number), s = T * (t === 'o' ? .5 + Math.sin(now / 160) * .09 : .19);
      ctx.fillRect((x + .5) * T - s / 2, (y + .5) * T - s / 2, s, s);
    }
    const [mx, my] = c(...g.at(g.me)), R = T * .46;
    const dying = g.wait > 0 && g.after && g.dots.size;
    const bite = dying ? Math.PI * (1 - Math.max(0, g.wait) / 1.1) : g.me.moving ? Math.abs(Math.sin(now / 110)) * .75 : .35;
    ctx.save(); ctx.translate(mx, my); ctx.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[g.me.dir]);
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, bite, Math.PI * 2 - bite); ctx.fill(); ctx.restore();
    if (dying) return;
    for (const f of g.foes) {
      const [x, y] = c(...g.at(f)), s = T * .43, eyes = f.mode === 'eyes' || f.mode === 'enter';
      if (!eyes) {
        ctx.fillStyle = f.scared ? (g.fright < 2 && now % 400 < 200 ? '#fff' : '#4257ff') : FOES[f.i];
        ctx.beginPath(); ctx.arc(x, y - s * .05, s, Math.PI, 0); ctx.lineTo(x + s, y + s * .6); ctx.lineTo(x - s, y + s * .6); ctx.fill();
        const n = s * 2 / 5; for (let i = 0; i < 5; i += 2) ctx.fillRect(x - s + i * n, y + s * .55, n, s * .45);
      }
      const [dx, dy] = DIRS[f.dir];
      for (const e of [-1, 1]) {
        ctx.fillStyle = '#fff'; ctx.fillRect(x + e * s * .42 - s * .24, y - s * .38, s * .48, s * .56);
        ctx.fillStyle = '#111'; ctx.fillRect(x + e * s * .42 - s * .12 + dx * s * .11, y - s * .22 + dy * s * .14, s * .24, s * .28);
      }
    }
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if ($('.gmsg').hidden) g.tick((now - last) / 1000);
    last = now;
    draw(now);
    if (g.score > best) { best = g.score; try { localStorage.setItem('pixels-best', best); } catch {} }
    $('.gscore').textContent = g.score; $('.gbest').textContent = best; $('.glives').textContent = g.lives; $('.glevel').textContent = g.level;
  }
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
  const pause = () => { if (g.state === 'play' && $('.gmsg').hidden) panel('Paused', 'Ready when you are.', 'Keep playing'); };
  box.addEventListener('keydown', e => {
    const d = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (d) { e.preventDefault(); g.turn(d); }
    if (e.key.toLowerCase() === 'p') pause();
  });
  for (const b of box.querySelectorAll('[data-dir]')) b.addEventListener('pointerdown', e => { e.preventDefault(); g.turn(b.dataset.dir); });
  let from = null;
  const field = canvas.parentElement;
  field.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; });
  field.addEventListener('pointermove', e => {
    if (!from) return;
    const x = e.clientX - from[0], y = e.clientY - from[1];
    if (Math.max(Math.abs(x), Math.abs(y)) < 18) return;
    g.turn(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up');
    from = [e.clientX, e.clientY];
  });
  addEventListener('pointerup', () => { from = null; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  $('.gmsg button').addEventListener('click', () => {
    audio ||= window.AudioContext ? new AudioContext() : null;
    if (audio) audio.resume();
    if (g.state !== 'play') g.start();
    $('.gmsg').hidden = true;
    canvas.focus({ preventScroll: true });
  });
  $('.gsound').addEventListener('click', e => { sound = !sound; e.currentTarget.textContent = sound ? 'Sound on' : 'Sound off'; });
  $('.gclose').addEventListener('click', () => box.close());
  box.addEventListener('close', () => { cancelAnimationFrame(raf); raf = 0; pause(); });
  new ResizeObserver(size).observe(field);
  return () => {
    box.showModal(); size();
    if (g.state === 'ready') panel('Eat the pixels', 'Clear the maze and dodge the ink. Big pixels let you chase them back.', 'Play');
    last = performance.now();
    if (!raf) raf = requestAnimationFrame(loop);
  };
}
