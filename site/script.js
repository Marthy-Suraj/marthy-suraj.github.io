// Small interactive drawings. The page reads fully without this file.
{
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let still = calm.matches;

  // One animation loop. Each drawing runs only while it is on screen.
  const loops = [];
  const loop = (el, fn) => {
    const item = { fn, seen: false, t: 0 };
    new IntersectionObserver((e) => { item.seen = e.at(-1).isIntersecting; }, { threshold: 0.15 }).observe(el);
    loops.push(item);
    return item;
  };
  const clip = $('clip');
  new IntersectionObserver((e) => {
    if (e.at(-1).isIntersecting) clip.dataset.seen = 1;
    else { delete clip.dataset.seen; clip.pause(); }
  }, { threshold: 0.3 }).observe(clip);
  let last = 0;
  const frame = (now) => {
    const dt = Math.min(now - last, 60);
    last = now;
    if (!still) for (const l of loops) if (l.seen && !l.stop) l.fn((l.t += dt), dt);
    if (clip.dataset.seen && clip.paused === !still) still ? clip.pause() : clip.play().catch(() => { delete clip.dataset.seen; });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Pause button
  const motion = $('motion');
  const showMotion = () => {
    motion.querySelector('span').textContent = still ? 'Play motion' : 'Pause motion';
    motion.querySelector('path').setAttribute('d', still ? 'M3 1l10 7-10 7z' : 'M2 1h4v14H2zM10 1h4v14h-4z');
    root.classList.toggle('still', still);
  };
  motion.onclick = () => { still = !still; showMotion(); };
  calm.addEventListener('change', () => { still = calm.matches; showMotion(); });
  showMotion();

  // Chip package tilts toward the pointer
  const tilt = document.querySelector('.tilt');
  tilt.addEventListener('pointermove', (e) => {
    if (still || e.pointerType !== 'mouse') return;
    const b = tilt.getBoundingClientRect();
    tilt.style.setProperty('--ry', `${((e.clientX - b.left) / b.width - 0.5) * 16}deg`);
    tilt.style.setProperty('--rx', `${(0.5 - (e.clientY - b.top) / b.height) * 16}deg`);
  });
  tilt.addEventListener('pointerleave', () => { tilt.style.setProperty('--rx', '0deg'); tilt.style.setProperty('--ry', '0deg'); });

  // Layout layers
  const layer = (name, on) => {
    document.querySelector(`#layout [data-l=${name}]`).classList.toggle('off', !on);
    document.querySelector(`[data-t=${name}]`).setAttribute('aria-pressed', on);
  };
  const order = ['diff', 'poly', 'cont', 'metal'];
  let timers = [];
  const build = () => {
    timers.forEach(clearTimeout);
    order.forEach((n) => layer(n, false));
    timers = order.map((n, i) => setTimeout(() => layer(n, true), 350 + i * 550));
  };
  document.querySelectorAll('[data-t]').forEach((b) => {
    b.onclick = () => {
      timers.forEach(clearTimeout);
      layer(b.dataset.t, b.getAttribute('aria-pressed') !== 'true');
    };
  });
  $('rebuild').onclick = build;
  const first = new IntersectionObserver((e) => {
    if (e.at(-1).isIntersecting) { first.disconnect(); if (!still) build(); }
  }, { threshold: 0.5 });
  first.observe($('layout'));

  // Pipeline ADC: every stage compares with half scale, subtracts, doubles
  const vin = $('vin');
  const stages = [...document.querySelectorAll('.stage')];
  const bits = [...document.querySelectorAll('.bit')];
  const volts = (v) => `${v.toFixed(2)} V`;
  let pick = 0;
  const convert = () => {
    let v = +vin.value;
    let word = '';
    stages.forEach((g, i) => {
      const bit = v >= 0.5 ? 1 : 0;
      const residue = v - bit / 2;
      g.querySelector('.lvl').setAttribute('width', (92 * v).toFixed(1));
      g.classList.toggle('on', i === pick);
      bits[i].textContent = bit;
      word += bit;
      if (i === pick) {
        $('adc-in').textContent = `Inside stage ${i + 1}`;
        $('v-in').textContent = volts(v);
        $('v-bit').textContent = bit;
        $('v-dac').textContent = volts(bit / 2);
        $('v-res').textContent = volts(residue);
        $('v-out').textContent = volts(residue * 2);
        $('adc-to').textContent = i < 5 ? `To stage ${i + 2}` : 'Final residue';
      }
      v = residue * 2;
    });
    const code = parseInt(word, 2);
    $('adc-code').textContent = code;
    $('vin-o').textContent = `${(+vin.value).toFixed(3)} V gives ${word}, code ${code}`;
  };
  const adcLoop = loop($('adc-demo'), (t) => {
    vin.value = 0.5 + 0.48 * Math.sin(t / 2600 + 0.4);
    convert();
  });
  for (const ev of ['pointerdown', 'focus']) vin.addEventListener(ev, () => { adcLoop.stop = true; });
  vin.addEventListener('input', convert);
  stages.forEach((g, i) => {
    const go = () => { pick = i; adcLoop.stop = true; convert(); };
    g.addEventListener('click', go);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
  convert();

  // Track-and-hold timing
  const scope = $('scope');
  const G = 46;
  let W = 0, n = 0, pos = 0.12, head, dot;
  const FALL1E = 0.4, FALL1 = 0.45, RISE2 = 0.52, FALL2 = 0.95;
  const wave = (c) => 80 - 58 * Math.sin((c / 10) * 2 * Math.PI);
  const cap = (c) => {
    const k = Math.floor(c);
    return wave(c - k < FALL1E ? c : k + FALL1E);
  };
  const X = (c) => G + (c / n) * (W - G - 4);
  const draw = () => {
    W = scope.clientWidth;
    if (!W) return;
    n = Math.max(5, Math.min(14, Math.round((W - G) / 80)));
    scope.setAttribute('viewBox', `0 0 ${W} 300`);
    const line = (f) => {
      let d = '';
      for (let i = 0; i <= n * 40; i++) d += `${i ? 'L' : 'M'}${X(i / 40).toFixed(1)} ${f(i / 40).toFixed(1)}`;
      return d;
    };
    const clock = (y, on, off) => {
      let d = `M${G} ${on ? y : y - 22}`;
      for (let k = 0; k < n; k++) {
        if (on) d += `H${X(k + on)}V${y - 22}`;
        d += `H${X(k + off)}V${y}`;
        if (!on && k < n - 1) d += `H${X(k + 1)}V${y - 22}`;
      }
      return `${d}H${X(n)}`;
    };
    let holds = '';
    for (let k = 0; k < n; k++) holds += `M${X(k + RISE2)} 8H${X(k + FALL2)}V292H${X(k + RISE2)}z`;
    const rows = [['φ1', 194, 0, FALL1], ['φ1e', 238, 0, FALL1E], ['φ2', 282, RISE2, FALL2]];
    scope.innerHTML = `<path d="${holds}" fill="#fff" fill-opacity=".07"/>
      <path d="${line(wave)}" fill="none" stroke="#a9a493" stroke-width="2" stroke-dasharray="3 5"/>
      <path d="${line(cap)}" fill="none" stroke="#f7c62f" stroke-width="4" stroke-linejoin="round"/>
      ${rows.map(([s, y, a, b]) => `<text x="0" y="${y - 4}" fill="#fff" font-size="16">${s}</text><path d="${clock(y, a, b)}" fill="none" stroke="#fff" stroke-width="2"/>`).join('')}
      <path id="sc-head" stroke="#ff6a55" stroke-width="2" d="M0 4V296"/><circle id="sc-dot" r="8" fill="#ff6a55"/>`;
    head = $('sc-head');
    dot = $('sc-dot');
    place();
  };
  const place = () => {
    if (!head) return;
    const c = pos * n * 0.9999;
    const f = c % 1;
    head.setAttribute('transform', `translate(${X(c)} 0)`);
    dot.setAttribute('cx', X(c));
    dot.setAttribute('cy', cap(c));
    const s = f < FALL1E ? 'Sampling' : f >= RISE2 && f < FALL2 ? 'Holding' : 'Between phases';
    if ($('sc-state').textContent !== s) $('sc-state').textContent = s;
  };
  const scopeSize = new ResizeObserver(() => { if (scope.clientWidth !== W) draw(); });
  scopeSize.observe(scope);
  const scopeLoop = loop(scope, (t, dt) => { pos = (pos + dt / (n * 1500)) % 1; place(); });
  scope.addEventListener('pointermove', (e) => {
    scopeLoop.stop = true;
    pos = Math.max(0, Math.min(1, (e.clientX - scope.getBoundingClientRect().left - G) / (W - G - 4)));
    place();
  });
  scope.addEventListener('pointerleave', () => { scopeLoop.stop = false; });

  // Zoom into a photo. Each view is [scale, center x, center y, text].
  const zoomer = (img, text, views) => {
    const buttons = img.closest('.two').querySelectorAll('[data-z]');
    views.all = [1, 0.5, 0.5, text.textContent];
    img.style.transformOrigin = '0 0';
    buttons.forEach((b) => {
      b.onclick = () => {
        const [k, x, y, words] = views[b.dataset.z];
        const move = (c) => Math.min(0, Math.max(1 - k, 0.5 - k * c)) * 100; // stay inside the photo
        img.style.transform = `translate(${move(x)}%, ${move(y)}%) scale(${k})`;
        text.textContent = words;
        buttons.forEach((o) => o.setAttribute('aria-pressed', o === b));
      };
    });
  };
  zoomer($('die'), $('die-text'), {
    comb: [2.5, 0.29, 0.3, 'Nine of the 18 comb drives. Each has its own traces out to the bond pads, and the fine lines in the middle are the interleaved fingers.'],
    beam: [2.9, 0.74, 0.78, 'Six of the ten cantilever devices. Each one holds a row of beams in stepped lengths.'],
    mark: [3.6, 0.17, 0.55, 'Crosses like these line up one photolithography level with the next.'],
  });
  zoomer($('pack'), $('pack-text'), {
    bms: [2.5, 0.35, 0.86, 'Each module carries its own battery management board. Thin yellow wires link one board to the next.'],
    relay: [2.8, 0.55, 0.3, 'The main contactor switches the pack’s high-current path on and off.'],
    fuse: [2.8, 0.57, 0.72, 'A bolt-down fuse cuts the pack off if the current runs too high.'],
    cells: [2.2, 0.47, 0.58, 'Each module is 52 NCR18650B lithium-ion cells in parallel, held in plastic spacers.'],
  });

  // Comb drive: force, and so travel, grows with voltage squared
  const volt = $('volt');
  const pull = () => {
    const v = volt.value / 100;
    const d = 40 * v * v;
    $('shuttle').setAttribute('transform', `translate(${d.toFixed(2)} 0)`);
    $('comb-hot').setAttribute('opacity', (v * 0.9).toFixed(2));
    $('beams').setAttribute('d', [356, 404].map((x) =>
      `M${x} 40C${x} 90 ${x + d} 90 ${x + d} 140M${x + d} 480C${x + d} 530 ${x} 530 ${x} 580`).join(''));
  };
  const combLoop = loop($('comb'), (t) => { volt.value = 50 - 50 * Math.cos(t / 900); pull(); });
  for (const ev of ['pointerdown', 'focus']) volt.addEventListener(ev, () => { combLoop.stop = true; });
  volt.addEventListener('input', pull);

  // The car drives along the road
  const car = $('car');
  const road = car.parentElement;
  const wheels = car.querySelectorAll('.wheel');
  loop(road, (t) => {
    const w = road.clientWidth, cw = car.clientWidth;
    const x = ((t * 0.16 + w * 0.3) % (w + cw)) - cw;
    car.style.transform = `translateX(${x.toFixed(1)}px)`;
    wheels.forEach((g) => { g.style.transform = `rotate(${((x / (cw * 0.063)) * 57.3).toFixed(0)}deg)`; });
  });

  // Toy wafer map. Dies near the edge fail more often, as on a real wafer.
  const wafer = $('wafer');
  let dies = [], tested = 0, good = 0, next = 0;
  const probe = (r) => {
    if (r.classList.length) return;
    const ok = Math.random() > 0.03 + 0.15 * r.dataset.r ** 6;
    r.classList.add(ok ? 'ok' : 'bad');
    tested++;
    good += ok;
    $('yield').textContent = `${tested} of ${dies.length} dies probed, ${Math.round((good / tested) * 100)}% yield`;
  };
  const freshWafer = () => {
    wafer.innerHTML = '<path fill="#c9ced6" d="M200 409A200 200 0 1 1 220 409L210 398z"/>';
    dies = [];
    tested = good = next = 0;
    for (let row = 0; row < 13; row++) {
      const line = [];
      for (let col = 0; col < 13; col++) {
        const x = 28 + col * 28, y = 28 + row * 28;
        const far = Math.max(...[[x, y], [x + 25, y], [x, y + 25], [x + 25, y + 25]].map(([a, b]) => Math.hypot(a - 210, b - 210)));
        if (far > 190) continue;
        const r = document.createElementNS(NS, 'rect');
        for (const [k, v] of Object.entries({ x, y, width: 25, height: 25 })) r.setAttribute(k, v);
        r.dataset.r = (far / 190).toFixed(3);
        line.push(r);
      }
      if (row % 2) line.reverse(); // a prober steps back and forth
      dies.push(...line);
    }
    wafer.append(...dies);
    $('yield').textContent = 'Run your pointer over the wafer to probe it';
  };
  freshWafer();
  wafer.addEventListener('pointermove', (e) => { if (e.target.dataset.r) probe(e.target); });
  wafer.addEventListener('pointerdown', (e) => { if (e.target.dataset.r) probe(e.target); });
  $('newwafer').onclick = freshWafer;
  let step = 0;
  loop(wafer, (t, dt) => {
    step += dt;
    if (step < 110 || next >= dies.length) return;
    step = 0;
    probe(dies[next++]);
  });
}
