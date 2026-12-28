{
  const INK = '#0f0d0e', RED = '#b8000c';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // Repeatable random number for a cell, so the pattern never flickers between frames.
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

  function fit(canvas) {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * d);
    canvas.height = Math.round(r.height * d);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(d, 0, 0, d, 0, 0);
    return { ctx, w: r.width, h: r.height, d };
  }

  /* Hero: solid ink left of the playhead, pixels right of it. */
  const canvas = document.getElementById('name');
  const stage = canvas.parentElement;
  let view, ink, cells = [], size = 10, at = 1.05, goal = .56, frame = 0;

  function build() {
    view = fit(canvas);
    const { w, h, d } = view;
    if (!w || !h) return;
    const gut = Math.max(innerWidth * .045, 18);
    ink = document.createElement('canvas');
    ink.width = canvas.width; ink.height = canvas.height;
    const c = ink.getContext('2d', { willReadFrequently: true });
    const face = px => `italic 900 ${px}px "Schibsted Grotesk", "Helvetica Neue", Arial, sans-serif`;
    const spacing = 'letterSpacing' in c;
    c.font = face(100);
    if (spacing) c.letterSpacing = '-5px';
    const rise = c.measureText('ih').actualBoundingBoxAscent / 100;
    const widest = Math.max(c.measureText('Anish').width, c.measureText('Saini').width) / 100;
    const px = Math.min((w - gut * 2) / widest * .97, h / (rise + .86));
    c.setTransform(d, 0, 0, d, 0, 0);
    c.font = face(px);
    if (spacing) c.letterSpacing = -px * .05 + 'px';
    c.fillStyle = INK;
    const top = (h - px * (rise + .82)) / 2 + px * rise;
    c.fillText('Anish', gut - px * .02, top);
    c.fillText('Saini', w - gut - c.measureText('Saini').width - px * .03, top + px * .8);

    size = Math.max(4, Math.round(px / 27));
    const data = c.getImageData(0, 0, ink.width, ink.height).data;
    cells = [];
    for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
      let hit = 0;
      for (let j = 1; j < 6; j += 2) for (let i = 1; i < 6; i += 2) {
        const X = Math.floor((x + size * i / 6) * d), Y = Math.floor((y + size * j / 6) * d);
        if (X < ink.width && Y < ink.height && data[(Y * ink.width + X) * 4 + 3] > 120) hit++;
      }
      if (hit > 3) cells.push([x, y, hash(x / size, y / size)]);
    }
  }

  function draw() {
    if (!view || !ink) return;
    const { ctx, w, h } = view, x = at * w;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, x, h); ctx.clip();
    ctx.drawImage(ink, 0, 0, w, h);
    ctx.restore();
    for (const [cx, cy, r] of cells) {
      const far = (cx - x) / size;
      if (far < 0) continue;
      // The further a pixel is from the playhead, the more likely it has come loose.
      const loose = r > .985 - Math.min(far, 90) * .0013;
      ctx.fillStyle = loose || (far < 7 && r < .5 - far * .06) ? RED : INK;
      if (loose) {
        const k = 2 + Math.floor(hash(cy, cx) * 6);
        ctx.fillRect(cx + k * size, cy - Math.round((hash(cx, r) - .4) * 7) * size, size, size);
      } else ctx.fillRect(cx, cy, size - 1, size - 1);
    }
    ctx.fillStyle = RED;
    ctx.fillRect(x - 1.5, 0, 3, h);
    ctx.beginPath();
    ctx.moveTo(x - 11, 0); ctx.lineTo(x + 11, 0); ctx.lineTo(x + 11, 12); ctx.lineTo(x, 24); ctx.lineTo(x - 11, 12);
    ctx.fill();
  }

  function step() {
    at += (goal - at) * .11;
    if (Math.abs(goal - at) < .0006) at = goal;
    draw();
    frame = at === goal ? 0 : requestAnimationFrame(step);
  }
  function seek(v) {
    goal = clamp(v, .02, .98);
    if (still) { at = goal; draw(); } else if (!frame) frame = requestAnimationFrame(step);
  }
  stage.addEventListener('pointermove', e => {
    const r = stage.getBoundingClientRect();
    seek((e.clientX - r.left) / r.width);
  });
  stage.addEventListener('pointerleave', () => seek(.56));

  /* Pixel edges between sections */
  function edges() {
    for (const el of document.querySelectorAll('.edge')) {
      const { ctx, w, h } = fit(el), rows = 4, s = h / rows;
      ctx.fillStyle = el.dataset.color;
      for (let y = 0; y < rows; y++) for (let x = 0; x * s < w; x++)
        if (hash(x + 3, y + el.dataset.color.length * 9) < [.07, .25, .55, .85][y]) ctx.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s) + 1, Math.ceil(s) + 1);
    }
  }

  /* Color panel: flat grey footage resolving into a full palette */
  function chips() {
    const { ctx, w, h } = fit(document.getElementById('chips')), n = 9, s = w / n, rows = Math.ceil(h / s);
    const tones = [[18, 60], [32, 62], [350, 55], [215, 38], [196, 44]];
    for (let y = 0; y < rows; y++) for (let x = 0; x < n; x++) {
      if (y > rows - 3 && hash(x, y) < (y - rows + 3) * .38) continue;
      const [hue, light] = tones[Math.floor(hash(x + 9, y + 2) * tones.length)];
      const sat = clamp((x + hash(y, x) * 2 - 2) / 5, .03, 1) * 78;
      ctx.fillStyle = `hsl(${hue} ${sat}% ${light + hash(x, y + 5) * 16}%)`;
      ctx.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s) + 1, Math.ceil(s) + 1);
    }
  }

  let timer;
  function layout() { build(); draw(); edges(); chips(); }
  new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(layout, 60); }).observe(stage);
  const ready = document.fonts ? document.fonts.load('italic 900 100px "Schibsted Grotesk"') : Promise.resolve();
  Promise.race([ready, new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(() => { layout(); seek(.56); });
  // If the font arrives late, redraw with it.
  ready.then(() => { build(); draw(); }).catch(() => {});

  /* Grade comparison */
  const wipe = document.getElementById('wipe'), grade = document.getElementById('grade');
  grade.addEventListener('input', () => wipe.style.setProperty('--x', grade.value + '%'));

  /* Contact: writes a real email, since a static page cannot send one itself. */
  const form = document.getElementById('brief'), status = document.getElementById('status');
  const text = () => {
    const f = new FormData(form);
    return { subject: `${f.get('service')} project from ${f.get('who')}`, body: `Hi Anish,\n\n${f.get('message')}\n\nWhat I need: ${f.get('service')}\nBudget: ${f.get('budget')}\n\n${f.get('who')}` };
  };
  form.addEventListener('submit', e => {
    e.preventDefault();
    const { subject, body } = text();
    location.href = `mailto:anishoficial@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    status.textContent = 'Your email app should be open now. If it isn’t, copy the message and send it to anishoficial@gmail.com.';
  });
  document.getElementById('copy').addEventListener('click', async () => {
    if (!form.reportValidity()) return;
    try {
      await navigator.clipboard.writeText(text().body);
      status.textContent = 'Message copied. Send it to anishoficial@gmail.com.';
    } catch {
      status.textContent = 'Your browser blocked copying. Please write to anishoficial@gmail.com.';
    }
  });
}
