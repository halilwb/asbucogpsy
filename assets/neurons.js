(function (global) {
'use strict';

const PAL = {
  dark: {rgb: '188,229,206', soma: '236,252,242', hot: '240,186,150'},
  light: {rgb: '23,102,94', soma: '14,78,72', hot: '190,88,58'}
};

function rng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addSeg(geo, x0, y0, x1, y1, w) {
  const key = Math.max(0.2, Math.round(w * 4) / 4);
  let arr = geo.buckets.get(key);
  if (!arr) geo.buckets.set(key, arr = []);
  arr.push(x0, y0, x1, y1);
}

function branch(R, geo, sink, chain, x, y, ang, len, w, depth) {
  const n = Math.max(3, Math.round(len / 8)), step = len / n;
  const path = chain.slice();
  let px = x, py = y, a = ang, pw = w;
  for (let i = 1; i <= n; i++) {
    a += (R() - 0.5) * 0.22;
    const nx = px + Math.cos(a) * step, ny = py + Math.sin(a) * step;
    const wi = w * (1 - 0.28 * i / n), sw = (pw + wi) / 2;
    addSeg(geo, px, py, nx, ny, sw);
    if (sw > 0.7 && R() < 0.3) {
      const sd = R() < 0.5 ? -1 : 1, sl = 2 + R() * 3.5, sa = a + sd * (1.1 + R() * 0.6);
      geo.spines.push(nx, ny, nx + Math.cos(sa) * sl, ny + Math.sin(sa) * sl);
    }
    px = nx; py = ny; pw = wi;
    path.push({x: px, y: py});
  }
  if (depth <= 0) { sink.push(path); return; }
  const two = R() < 0.82, kids = two ? 2 : 1;
  for (let k = 0; k < kids; k++) {
    const spread = two ? (k ? 1 : -1) * (0.35 + R() * 0.4) : (R() - 0.5) * 0.3;
    branch(R, geo, sink, path, px, py, a + spread, len * (0.5 + R() * 0.25), w * 0.8, depth - 1);
  }
}

function axon(R, geo, x, y, ang, len) {
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  const j = () => (R() - 0.5) * len * 0.3;
  const c1 = [x + dx * len * 0.33 + nx * j(), y + dy * len * 0.33 + ny * j()];
  const c2 = [x + dx * len * 0.66 + nx * j(), y + dy * len * 0.66 + ny * j()];
  const e = [x + dx * len + nx * j(), y + dy * len + ny * j()];
  const n = Math.max(8, Math.round(len / 6)), pts = [{x, y}];
  let qx = x, qy = y, pw = 0.95;
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const bx = u * u * u * x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * e[0];
    const by = u * u * u * y + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * e[1];
    const wi = 0.95 * (1 - 0.4 * t);
    addSeg(geo, qx, qy, bx, by, (pw + wi) / 2);
    if (R() < 0.22) geo.boutons.push([bx, by, 1.3 + R() * 0.9]);
    qx = bx; qy = by; pw = wi;
    pts.push({x: bx, y: by});
  }
  geo.axons.push(pts);
  for (let k = 0; k < 3; k++) {
    const tips = [];
    branch(R, geo, tips, [{x: qx, y: qy}], qx, qy, ang + (R() - 0.5) * 2.2, 26 + R() * 34, 0.6, 1);
    for (const lf of tips) {
      const p = lf[lf.length - 1];
      geo.boutons.push([p.x, p.y, 1.5]);
    }
  }
}

function neuron(R, geo, x, y, s) {
  const r = (7 + R() * 4) * s, N = 4 + Math.floor(R() * 3), base = R() * 6.2832;
  geo.somas.push({x: x, y: y, r: r, ph: R() * 6.2832});
  for (let k = 0; k < N; k++) {
    const a = base + k * 6.2832 / N + (R() - 0.5) * 0.5;
    const sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r;
    branch(R, geo, geo.leaves, [{x: sx, y: sy}], sx, sy, a, (90 + R() * 90) * s, 3 * s, 3);
  }
  axon(R, geo, x, y, R() * 6.2832, (220 + R() * 160) * s);
}

function withCum(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return {pts: pts, cum: cum, total: cum[cum.length - 1]};
}

function compile(geo, L) {
  const buckets = [];
  for (const [w, arr] of geo.buckets) {
    const p = new Path2D();
    for (let i = 0; i < arr.length; i += 4) { p.moveTo(arr[i], arr[i + 1]); p.lineTo(arr[i + 2], arr[i + 3]); }
    buckets.push({w: w, p: p});
  }
  const spine = new Path2D();
  for (let i = 0; i < geo.spines.length; i += 4) { spine.moveTo(geo.spines[i], geo.spines[i + 1]); spine.lineTo(geo.spines[i + 2], geo.spines[i + 3]); }
  const bouton = new Path2D();
  for (const b of geo.boutons) { bouton.moveTo(b[0] + b[2], b[1]); bouton.arc(b[0], b[1], b[2], 0, 6.2832); }
  const axon = new Path2D();
  for (const pts of geo.axons) {
    axon.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) axon.lineTo(pts[i].x, pts[i].y);
  }
  return {
    alpha: L.alpha, focus: !!L.focus, buckets: buckets, spine: spine, bouton: bouton, axon: axon,
    somas: geo.somas, leaves: geo.leaves.map(withCum), axons: geo.axons.map(withCum)
  };
}

function field(opt) {
  const R = rng(opt.seed || 1), layers = [];
  for (const L of opt.layers) {
    const geo = {buckets: new Map(), spines: [], boutons: [], somas: [], leaves: [], axons: []};
    for (let i = 0; i < L.count; i++) {
      let p = [0, 0], tries = 0;
      do {
        p = L.place ? L.place(R) : [R() * opt.width, R() * opt.height];
        tries++;
      } while (L.inside && !L.inside(p[0], p[1]) && tries < 400);
      neuron(R, geo, p[0], p[1], L.scale);
    }
    layers.push(compile(geo, L));
  }
  return {width: opt.width, height: opt.height, layers: layers};
}

function paintLayer(ctx, L, pal, k, now) {
  const a = L.alpha * k;
  if (a <= 0.004) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgb(' + pal.rgb + ')';
  ctx.fillStyle = 'rgb(' + pal.rgb + ')';
  for (const b of L.buckets) { ctx.globalAlpha = a * 0.13; ctx.lineWidth = b.w * 2.8 + 0.6; ctx.stroke(b.p); }
  for (const b of L.buckets) { ctx.globalAlpha = a * 0.85; ctx.lineWidth = Math.max(0.45, b.w); ctx.stroke(b.p); }
  ctx.globalAlpha = a * 0.35; ctx.lineWidth = 0.5; ctx.stroke(L.spine);
  ctx.globalAlpha = a * 0.5; ctx.lineWidth = 0.8; ctx.stroke(L.axon);
  ctx.globalAlpha = a * 0.9; ctx.fill(L.bouton);
  for (const s of L.somas) {
    const hr = s.r * 4.2, g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, hr);
    g.addColorStop(0, 'rgba(' + pal.rgb + ',0.55)');
    g.addColorStop(0.3, 'rgba(' + pal.rgb + ',0.18)');
    g.addColorStop(1, 'rgba(' + pal.rgb + ',0)');
    ctx.globalAlpha = a * (0.8 + 0.2 * Math.sin((now || 0) * 0.0008 + s.ph));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(s.x, s.y, hr, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = a * 0.95;
    ctx.fillStyle = 'rgb(' + pal.soma + ')';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fill();
  }
  ctx.restore();
}

function pointAt(P, d) {
  const pts = P.pts, cum = P.cum;
  if (d <= 0) return pts[0];
  if (d >= P.total) return pts[pts.length - 1];
  let i = 1;
  while (cum[i] < d) i++;
  const f = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
  return {x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f};
}

function drawPulse(ctx, P, d, tail, pal, a) {
  const head = pointAt(P, Math.min(d, P.total)), d0 = Math.max(0, d - tail), start = pointAt(P, d0);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  for (let i = 0; i < P.pts.length; i++) if (P.cum[i] > d0 && P.cum[i] < d) ctx.lineTo(P.pts[i].x, P.pts[i].y);
  ctx.lineTo(head.x, head.y);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgb(' + pal.hot + ')';
  ctx.globalAlpha = a * 0.3; ctx.lineWidth = 3.6; ctx.stroke();
  ctx.globalAlpha = a * 0.95; ctx.lineWidth = 1.2; ctx.stroke();
  const g = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 9);
  g.addColorStop(0, 'rgba(' + pal.hot + ',0.95)');
  g.addColorStop(1, 'rgba(' + pal.hot + ',0)');
  ctx.globalAlpha = a;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(head.x, head.y, 9, 0, 6.2832); ctx.fill();
  ctx.restore();
}

function mount(canvas, opt) {
  const F = field(opt.field), ctx = canvas.getContext('2d');
  const R = rng((opt.seed || 1) * 31 + 7), pulses = [];
  const dpr = Math.min(global.devicePixelRatio || 1, 2), t0 = performance.now();
  let W = 0, H = 0, sc = 1, ox = 0, oy = 0, raf = 0, last = 0;

  function size() {
    W = global.innerWidth; H = global.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    sc = Math.max(W / F.width, H / F.height);
    ox = (W - F.width * sc) / 2; oy = (H - F.height * sc) / 2;
  }

  function step(dt, now) {
    const theme = opt.theme ? opt.theme() : 'light', pal = PAL[theme] || PAL.light;
    const mul = theme === 'dark' ? 0.8 : 0.55, prog = opt.progress ? opt.progress() : 0;
    const fade = Math.min(1, (now - t0) / 2200);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    for (const L of F.layers) paintLayer(ctx, L, pal, mul * fade * (L.focus ? 0.55 + 0.45 * prog : 1), now);
    if (dt > 0) {
      if (R() < dt * 1.6) {
        const L = F.layers[F.layers.length - 1 - (R() < 0.6 ? 0 : 1)];
        if (L && L.leaves.length) pulses.push({P: L.leaves[(R() * L.leaves.length) | 0], L: L, d: 0, v: 80 + R() * 60, tail: 46 + R() * 40});
      }
      if (R() < dt * 0.35) {
        const L = F.layers[F.layers.length - 1];
        if (L.axons.length) pulses.push({P: L.axons[(R() * L.axons.length) | 0], L: L, d: 0, v: 150 + R() * 60, tail: 60 + R() * 30});
      }
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      const q = pulses[i];
      q.d += q.v * dt;
      if (q.d - q.tail > q.P.total) { pulses.splice(i, 1); continue; }
      drawPulse(ctx, q.P, q.d, q.tail, pal, q.L.alpha * mul * fade);
    }
  }

  function loop(t) {
    const dt = Math.max(0, Math.min(0.05, (t - last) / 1000));
    last = t;
    step(dt, t);
    raf = requestAnimationFrame(loop);
  }

  size();
  step(0, performance.now());
  return {
    play() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } },
    pause() { if (raf) { cancelAnimationFrame(raf); raf = 0; } step(0, performance.now()); },
    resize() { size(); if (!raf) step(0, performance.now()); },
    redraw() { if (!raf) step(0, performance.now()); }
  };
}

global.Neurons = {PAL: PAL, rng: rng, field: field, paintLayer: paintLayer, mount: mount};
})(window);
