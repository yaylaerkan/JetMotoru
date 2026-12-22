/* Yuvarlak göstergeler (SVG) ve analiz grafikleri (canvas) */
(function () {
  'use strict';
  const J = JetPhysics, { f0, f1 } = window.JetContent, clamp = J.clamp;
  const A0 = -130, A1 = 130, pol = (a, r) => { a = (a - 90) * Math.PI / 180; return [60 + r * Math.cos(a), 60 + r * Math.sin(a)]; };
  /* o: {name, unit, min, max, step, green:[a,b], yellow:[a,b], red, fmt, small} */
  function gauge(o) {
    const an = v => A0 + (A1 - A0) * clamp((v - o.min) / (o.max - o.min), -.02, 1.03), arc = (a, b, c, w, r) => { const [x, y] = pol(an(a), r), [X, Y] = pol(an(b), r); return `<path d="M${x} ${y}A${r} ${r} 0 ${an(b) - an(a) > 180 ? 1 : 0} 1 ${X} ${Y}" stroke="${c}" stroke-width="${w}" fill="none"/>`; };
    let t = ''; const n = Math.round((o.max - o.min) / o.step); for (let i = 0; i <= n * 2; i++) { const v = o.min + i * o.step / 2, M = i % 2 === 0, [x, y] = pol(an(v), 50), [X, Y] = pol(an(v), M ? 42 : 46); t += `<path d="M${x} ${y}L${X} ${Y}" stroke="#f3f5f2" stroke-width="${M ? 1.8 : 1}"/>`; if (M && i && i < n * 2 && (!o.skip || (i / 2) % o.skip === 0)) { const [a, b] = pol(an(v), 33); t += `<text x="${a}" y="${b + 3.6}" font-size="${o.small ? 11.5 : 10.5}">${o.div ? v / o.div : v}</text>`; } }
    const [r0x, r0y] = pol(an(o.red), 52), [r1x, r1y] = pol(an(o.red), 39), s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 120 120'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', o.name);
    s.innerHTML = `<defs><radialGradient id="g${o.id}" cx=".4" cy=".3"><stop offset="0" stop-color="#262b29"/><stop offset="1" stop-color="#0d100f"/></radialGradient></defs><circle cx="60" cy="60" r="59" fill="#1c3f3b"/><circle cx="60" cy="60" r="56.5" fill="url(#g${o.id})"/>
      ${o.yellow ? arc(o.yellow[0], o.yellow[1], '#f2b91c', 3.4, 51) : ''}${arc(...o.green, '#dfe7e3', 1.4, 51)}<g fill="#f3f5f2" text-anchor="middle" font-weight="600">${t}</g><path d="M${r0x} ${r0y}L${r1x} ${r1y}" stroke="#ff4a35" stroke-width="3.4"/>
      <text x="60" y="112" text-anchor="middle" fill="#dfe7e3" font-size="${o.small ? 12 : 10}" font-weight="600">${o.name}</text><g class="n"><path d="M57.8 72L59 17L61 17L62.2 72Z" fill="#fff"/></g><circle cx="60" cy="60" r="7" fill="#3a4240"/><circle cx="60" cy="60" r="2.4" fill="#0d100f"/>
      <rect x="36" y="79" width="48" height="20" rx="3" fill="#050706"/><text class="v" x="60" y="94.5" text-anchor="middle" fill="#fff" font-size="16" font-weight="700"></text>`;
    const N = s.querySelector('.n'), V = s.querySelector('.v'); let cur = o.min, vel = 0;
    return { el: s, set(v, dt) { const k = 90, c = 17; for (let i = 0; i < 3; i++) { vel += (k * (v - cur) - c * vel) * dt / 3; cur += vel * dt / 3; } if (!isFinite(cur)) cur = v, vel = 0; N.setAttribute('transform', `rotate(${an(cur)} 60 60)`); const x = o.fmt(v); if (V.textContent !== x) V.textContent = x; const hot = o.low != null ? v < o.low : v > o.red; V.setAttribute('fill', hot ? '#ff705c' : '#fff'); } };
  }
  const GAUGES = [
    { id: 'n1', name: 'N1 %', min: 0, max: 120, step: 20, green: [20, 104], red: 104, fmt: v => f1(v) },
    { id: 'egt', name: 'EGT °C', min: 0, max: 1100, step: 100, skip: 2, green: [300, 895], yellow: [895, 950], red: 950, fmt: f0 },
    { id: 'n2', name: 'N2 %', min: 0, max: 120, step: 20, green: [58, 105], red: 105, fmt: v => f1(v) },
    { id: 'ff', name: 'Yakıt kg/h ×1000', min: 0, max: 6000, step: 1000, div: 1000, green: [300, 4800], red: 5400, fmt: f0 },
    { id: 'op', name: 'Yağ psi', min: 0, max: 80, step: 20, green: [20, 70], yellow: [13, 20], red: 13, low: 13, small: 1, fmt: f0 },
    { id: 'ot', name: 'Yağ °C', min: 0, max: 200, step: 50, green: [40, 140], yellow: [140, 155], red: 155, small: 1, fmt: f0 },
    { id: 'vb', name: 'Titreşim', min: 0, max: 8, step: 2, green: [0, 3], yellow: [3, 4], red: 4, small: 1, fmt: v => f1(v) }];

  const INK = '#e9edf1', MUT = '#a4afba', GRID = '#3a444f', ACC = '#79b4f5', BAD = '#ee4b35', YEL = '#f2b13a', BG = '#171b20', MAPL = '#62707f', OLD = '#8793a0';
  const SANS = '500 13px "Barlow Semi Condensed",sans-serif', NUM = '400 15px "B612","Barlow Semi Condensed",sans-serif';
  const nice = r => { const k = 10 ** Math.floor(Math.log10(r)), m = r / k; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * k; }, ticks = (a, b, n) => { const s = nice((b - a) / n), o = []; for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-6; v += s) o.push(+v.toFixed(6)); return o; };
  const shift = e => 1 + (e.f.vsv ? .13 : 0) + (e.f.stall ? .5 : 0);
  /* Harita tanımları: bileşen, eksenler, devir çizgileri, surge hattı kayması, çalışma noktası */
  const MAP = {
    hpc: { m: J.MAPS.hpc, n0: .5, dn: n => n < .9 ? .1 : .05, xm: 33, ym: 16, xt: [0, 10, 20, 30], yt: [1, 5, 10, 15], fy: f0, lab: [.65, 1.02, 14], sl: .86, sh: shift, pt: e => e.a.hpc },
    fan: { m: J.MAPS.fan, n0: .4, dn: () => .1, xm: 420, ym: 1.95, xt: [0, 100, 200, 300, 400], yt: [1, 1.2, 1.4, 1.6, 1.8], fy: f1, lab: [.35, 1.12, 10], sl: 1, sh: () => 1, pt: e => ({ w: e.Wb * Math.sqrt(e.T2 / J.T0) / (e.P2 / J.P0), pr: e.P13 / e.P2, n: e._o.n1c }) }
  };
  class Charts {
    constructor(cv, tip) {
      this.cv = cv; this.tip = tip; this.g = cv.getContext('2d'); this.mode = 'ts'; this.prog = null; this.hist = []; this.trail = { hpc: [], fan: [] }; this.pts = []; this.m = null;
      cv.addEventListener('pointermove', ev => { const r = cv.getBoundingClientRect(); this.m = [ev.clientX - r.left, ev.clientY - r.top]; }); cv.addEventListener('pointerleave', () => { this.m = null; tip.hidden = true; });
      this.map = { hpc: this.buildMap(MAP.hpc), fan: this.buildMap(MAP.fan) };
    }
    /* yüksek tuval isteyen kipler */
    tall(m) { return (m || this.mode) === 'time'; }
    buildMap(q) { const o = {}, L = [], S = [], m = q.m; for (let n = q.n0; n <= 1.101; n += q.dn(n + 1e-6)) { const l = []; for (let x = 1; x < 1.6; x += .02) { const w = x * m.wpk * n ** m.a; J.compressor(m, n, w, 1, o); if (o.pr < 1) break; l.push([w, o.pr]); } L.push([n, l]); } for (let n = .3; n <= 1.121; n += .02) { J.compressor(m, n, m.wpk * n ** m.a, 1, o); S.push([m.wpk * n ** m.a, o.pr, n]); } return { L, S }; }
    /* [t, N1, EGT, yakıt, itki, N2, titreşim, surge payı] */
    sample(e) {
      this.hist.push([e.t, e.n1 * 100, e.egt, e.a.ff, e.a.thrust / 1e3, e.n2 * 100, e.vib, e.n2 > .3 ? e.a.smH : 0]); while (this.hist.length > 2 && (this.hist[0][0] < e.t - 60 || this.hist[0][0] > e.t)) this.hist.shift();
      for (const k in MAP) { const p = MAP[k].pt(e), l = this.trail[k]; l.push([p.w, p.pr]); if (l.length > 90) l.shift(); }
    }
    clear() { this.hist = []; this.trail = { hpc: [], fan: [] }; }
    begin() { const r = this.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), W = Math.round(r.width), H = Math.round(r.height); if (this.cv.width !== W * d || this.cv.height !== H * d) { this.cv.width = W * d; this.cv.height = H * d; } const g = this.g; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.font = SANS; g.lineJoin = 'round'; g.textBaseline = 'middle'; this.pts = []; return [g, W, H]; }
    frame(g, x0, y0, x1, y1, sx, sy, tx, ty, fx, fy) { g.strokeStyle = GRID; g.fillStyle = MUT; g.lineWidth = 1; g.beginPath(); for (const v of ty) { g.moveTo(x0, sy(v)); g.lineTo(x1, sy(v)); } g.stroke(); g.textAlign = 'right'; for (const v of ty) g.fillText(fy(v), x0 - 6, sy(v)); g.textAlign = 'center'; for (const v of tx) g.fillText(fx(v), sx(v), y1 + 11); }
    line(g, p, c, w, dash) { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke(); g.setLineDash([]); }
    dot(g, x, y, c, r) { g.fillStyle = BG; g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    empty(g, W, H, t) { g.fillStyle = MUT; g.textAlign = 'center'; const w = t.split(' '), L = ['']; for (const x of w) { const c = (L[L.length - 1] + ' ' + x).trim(); if (g.measureText(c).width > W - 40 && L[L.length - 1]) L.push(x); else L[L.length - 1] = c; } L.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (L.length - 1) / 2) * 18)); }
    draw(e) { this[this.mode](e); let best = null, bd = 24; if (this.m) for (const p of this.pts) { const d = p[3] ? Math.abs(p[0] - this.m[0]) : Math.hypot(p[0] - this.m[0], p[1] - this.m[1]); if (d < bd) { bd = d; best = p; } } const t = this.tip; if (best) { t.hidden = false; t.textContent = best[2]; t.style.transform = `translate(${Math.min(best[0] + 10, this.cv.clientWidth - t.offsetWidth - 2)}px,${Math.max(0, best[1] - t.offsetHeight - 8)}px)`; } else t.hidden = true; }
    ts(e) {
      const [g, W, H] = this.begin(), x0 = 44, x1 = W - 12, y0 = 10, y1 = H - 34, S = (T, P) => J.CP * Math.log(T / 288.15) - J.R * Math.log(P / 101325), sx = s => x0 + (s + 150) / 1500 * (x1 - x0), sy = T => y1 - (T - 150) / 1750 * (y1 - y0);
      this.frame(g, x0, y0, x1, y1, sx, sy, [0, 500, 1000], [300, 600, 900, 1200, 1500, 1800], v => f0(v), v => f0(v)); g.fillStyle = MUT; g.textAlign = 'center'; g.fillText('Entropi (J/kg·K)', (x0 + x1) / 2, H - 8);
      const iso = (P, a, b) => { const p = []; for (let i = 0; i <= 24; i++) { const T = a + (b - a) * i / 24; p.push([sx(S(T, P)), sy(T)]); } return p; };
      g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); for (const P of [e.Pa, e.P3]) this.line(g, iso(P, 180, 1900), MAPL, 1, [4, 4]);
      const K = [['2', e.T2, e.P2], ['25', e.T25, e.P25], ['3', e.T3, e.P3], ['4', e.T4, e.P4], ['45', e.T45, e.P45], ['5', e.T5, e.P5]], T8 = e.T5 * (e.Pa / Math.max(e.Pa, e.P5)) ** J.KH; K.push(['8', T8, e.Pa]);
      const q = k => [sx(S(k[1], k[2])), sy(k[1])], heat = iso(e.P3, e.T3, e.T4), path = [q(K[0]), q(K[1]), q(K[2]), ...heat, ...K.slice(3).map(q)];
      g.fillStyle = '#79b4f520'; g.beginPath(); path.concat(iso(e.Pa, T8, e.T2)).forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.fill(); this.line(g, path, ACC, 2); this.line(g, iso(e.Pa, T8, e.T2), ACC, 1.4, [3, 4]); g.restore();
      const nm = { 2: 'Fan girişi', 25: 'Alçak basınç çıkışı', 3: 'Kompresör çıkışı', 4: 'Yanma sonrası', 45: 'YB türbini çıkışı', 5: 'AB türbini çıkışı', 8: 'Lüle çıkışı' }; g.textAlign = 'left';
      for (const k of K) { const [x, y] = q(k); if (x < x0 - 4 || x > x1 + 4) continue; this.dot(g, x, y, ACC, 4); this.pts.push([x, y, `${nm[k[0]]}\n${f0(k[1] - 273.15)} °C, ${f1(k[2] / 1e5)} bar`]); }
      g.fillStyle = INK; const lab = (k, t, dx, dy, al) => { const [x, y] = q(k); g.textAlign = al; g.fillText(t, clamp(x + dx, x0 + 4, x1 - 2), y + dy); }; if (e.T4 - e.T2 > 250) { lab(K[2], 'sıkıştırma', 6, 14, 'left'); lab(K[3], 'yanma', -10, -6, 'right'); lab(K[4], 'türbinler', 10, 0, 'left'); } else { g.textAlign = 'center'; g.fillStyle = MUT; g.fillText('Motor çalışmıyor: çevrim yok', (x0 + x1) / 2, (y0 + y1) / 2); }
    }
    hpc(e) { this.drawMap(e, 'hpc'); }
    fan(e) { this.drawMap(e, 'fan'); }
    drawMap(e, k) {
      const q = MAP[k], D = this.map[k], [g, W, H] = this.begin(), x0 = 34, x1 = W - 10, y0 = 10, y1 = H - 34, sx = w => x0 + w / q.xm * (x1 - x0), sy = p => y1 - (p - 1) / (q.ym - 1) * (y1 - y0);
      this.frame(g, x0, y0, x1, y1, sx, sy, q.xt, q.yt, f0, q.fy); g.fillStyle = MUT; g.fillText('Düzeltilmiş hava debisi (kg/s)', (x0 + x1) / 2, H - 8); const P = l => l.map(p => [sx(p[0]), sy(p[1])]);
      g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); for (const [, l] of D.L) this.line(g, P(l), MAPL, 1.3); const sh = q.sh(e); this.line(g, D.S.map(p => [sx(p[0] * sh), sy(p[1])]), BAD, 2.4); this.line(g, P(this.trail[k]), '#e9edf190', 1.5); g.restore();
      g.fillStyle = MUT; g.textAlign = 'left'; for (const [n, l] of D.L) if (n > q.lab[0] && n < q.lab[1]) { const p = l[Math.min(l.length - 1, q.lab[2])]; g.fillText('%' + Math.round(n * 100), Math.min(x1 - 30, sx(p[0]) + 4), sy(p[1])); }
      g.fillStyle = INK; const s = D.S.reduce((a, b) => Math.abs(b[2] - q.sl) < Math.abs(a[2] - q.sl) ? b : a); g.textAlign = 'right'; g.fillText('surge hattı', sx(s[0] * sh) - 8, sy(s[1])); const h = q.pt(e), x = clamp(sx(h.w), x0, x1), y = clamp(sy(h.pr), y0, y1); this.dot(g, x, y, YEL, 6); this.pts.push([x, y, `Çalışma noktası\nbasınç oranı ${k === 'fan' ? h.pr.toLocaleString('tr-TR', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) : f1(h.pr)}\ndebi ${f1(h.w)} kg/s\ndüzeltilmiş devir %${f1(h.n * 100)}`]);
    }
    prof(e) {
      const [g, W, H] = this.begin(), x0 = 44, x1 = W - 10, X = [['2', 0], ['25', .24], ['3', .46], ['4', .62], ['45', .74], ['5', .9]], T = [e.T2, e.T25, e.T3, e.T4, e.T45, e.T5].map(t => t - 273.15), P = [e.P2, e.P25, e.P3, e.P4, e.P45, e.P5].map(p => p / 1e5), h = (H - 66) / 2;
      [[T, 1600, [0, 800, 1600], 'Sıcaklık (°C)', '°C'], [P, 35, [0, 15, 30], 'Basınç (bar)', 'bar']].forEach(([V, mx, tk, nm, un], j) => { const y0 = 20 + j * (h + 26), y1 = y0 + h, sx = x => x0 + 12 + x * (x1 - x0 - 24), sy = v => y1 - clamp(v / mx, -.02, 1.06) * h; this.frame(g, x0, y0, x1, y1, sx, sy, [], tk, f0, f0); g.fillStyle = INK; g.textAlign = 'left'; g.fillText(nm, x0, y0 - 10); const p = V.map((v, i) => [sx(X[i][1]), sy(v)]); this.line(g, p, ACC, 2); p.forEach((q, i) => { this.dot(g, q[0], q[1], ACC, 4); this.pts.push([q[0], q[1], `İstasyon ${X[i][0]}\n${f1(V[i])} ${un}`]); }); if (j) { g.fillStyle = MUT; g.textAlign = 'center'; X.forEach(a => g.fillText(a[0], sx(a[1]), H - 8)); } });
    }
    time(e) {
      const [g, W, H] = this.begin(), S = [['N1 (%)', 1, 110, f1], ['N2 (%)', 5, 110, f1], ['EGT (°C)', 2, 1000, f0], ['Yakıt (kg/h)', 3, 5000, f0], ['İtki (kN)', 4, 130, f1], ['Titreşim', 6, 5, f1], ['Yüksek basınç kompresörü surge payı (%)', 7, 40, f1]], h = (H - 18) / S.length, sx = t => 4 + (t - e.t + 60) / 60 * (W - 76);
      let hi = null; if (this.m) for (const r of this.hist) if (!hi || Math.abs(sx(r[0]) - this.m[0]) < Math.abs(sx(hi[0]) - this.m[0])) hi = r;
      S.forEach(([n, i, mx, f], j) => { const y1 = (j + 1) * h - 4, y0 = j * h + 18; g.strokeStyle = GRID; g.lineWidth = 1; g.beginPath(); g.moveTo(4, y1); g.lineTo(W - 72, y1); g.stroke(); g.fillStyle = MUT; g.textAlign = 'left'; g.fillText(n, 4, j * h + 9); this.line(g, this.hist.map(r => [sx(r[0]), y1 - clamp(r[i] / mx, 0, 1.05) * (y1 - y0)]), ACC, 2); const last = hi || this.hist[this.hist.length - 1]; g.font = NUM; g.fillStyle = INK; g.textAlign = 'right'; if (last) g.fillText(f(last[i]), W - 4, (y0 + y1) / 2); g.font = SANS; });
      if (hi) { this.line(g, [[sx(hi[0]), 4], [sx(hi[0]), H - 18]], '#e9edf180', 1); g.fillStyle = INK; g.textAlign = 'center'; g.fillText(f0(e.t - hi[0]) + ' s önce', clamp(sx(hi[0]), 30, W - 104), H - 8); } else { g.fillStyle = MUT; g.textAlign = 'left'; g.fillText('60 s önce', 4, H - 8); g.textAlign = 'right'; g.fillText('şimdi', W - 72, H - 8); }
    }
    /* Yapılar: etkin olan vurgu renginde ve en üstte, öncekiler gri. L: [[yapı, noktalar]] */
    curves(L, get) { const c = this.prog && this.prog.cur; return L.map(b => [b, get(b), b === c]).filter(x => x[1].length > 1).slice(-5); }
    target(k) { return J.TARGETS.find(t => t.k === k) || null; }
    names(g, N, y0, y1) { /* uçtaki yapı adları üst üste binmesin */ N.sort((a, b) => a[1] - b[1]); for (let i = 1; i < N.length; i++) N[i][1] = Math.max(N[i][1], N[i - 1][1] + 14); const over = N.length ? N[N.length - 1][1] - (y1 - 6) : 0; if (over > 0) for (let i = N.length - 1, lim = y1 - 6; i >= 0; i--) { N[i][1] = Math.min(N[i][1], lim); lim = N[i][1] - 14; } g.textAlign = 'left'; for (const [x, y, t, on] of N) { g.fillStyle = on ? INK : MUT; g.font = on ? SANS.replace('500', '700') : SANS; g.fillText(t, x, Math.max(y0, y)); } g.font = SANS; }
    perf() {
      const [g, W, H] = this.begin(), B = this.prog ? this.prog.builds : [], x0 = 40, x1 = W - 34, y0 = 12, y1 = H - 34;
      const last = b => { const r = Math.max(0, ...b.points.map(p => p.run)); return b.points.filter(p => r && p.run === r && p.sfcc > 0 && p.Fc > 5).sort((a, c) => a.Fc - c.Fc); }, C = this.curves(B, last), F = this.target('Fc'), S = this.target('sfcc'), cur = this.prog && this.prog.cur, own = cur ? cur.points.filter(p => !p.run && p.sfcc > 0 && p.Fc > 5) : [];
      const all = C.flatMap(c => c[1]).concat(own); if (!all.length) { this.empty(g, W, H, 'Henüz ölçüm yok. Test sekmesinden güç eğrisi alın.'); return; }
      const ys = all.map(p => p.sfcc).concat(S ? S.val : []), ya = Math.min(...ys), yb = Math.max(...ys), yp = Math.max(.3, (yb - ya) * .1), lo = Math.max(0, ya - yp), hi = yb + yp, xm = Math.max(F ? F.val * 1.05 : 0, ...all.map(p => p.Fc)) * 1.04, sx = v => x0 + v / xm * (x1 - x0), sy = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
      this.frame(g, x0, y0, x1, y1, sx, sy, ticks(0, xm, 5), ticks(lo, hi, 5), f0, hi - lo < 5 ? f1 : f0); g.fillStyle = MUT; g.textAlign = 'center'; g.fillText('Düzeltilmiş itki (kN)', (x0 + x1) / 2, H - 8); g.textAlign = 'right';
      if (F) { this.line(g, [[sx(F.val), y0], [sx(F.val), y1]], YEL, 1.2, [5, 4]); g.fillStyle = INK; g.fillText('itki hedefi', sx(F.val) - 5, y0 + 4); } if (S) { this.line(g, [[x0, sy(S.val)], [x1, sy(S.val)]], YEL, 1.2, [5, 4]); g.textAlign = 'left'; g.fillStyle = INK; g.fillText('SFC hedefi', x0 + 5, sy(S.val) + (sy(S.val) > y1 - 16 ? -9 : 9)); }
      const N = []; for (const [b, l, on] of C.sort((a, b) => a[2] - b[2])) { const p = l.map(q => [sx(q.Fc), sy(q.sfcc)]); this.line(g, p, on ? ACC : OLD, on ? 3 : 1.5); p.forEach((q, i) => { if (on) this.dot(g, q[0], q[1], ACC, 4); this.pts.push([q[0], q[1], this.tipOf(b, l[i])]); }); const z = p[p.length - 1]; N.push([Math.min(z[0] + 8, W - 24), z[1], 'Y' + b.no, on]); }
      for (const q of own) { const x = sx(q.Fc), y = sy(q.sfcc); g.strokeStyle = ACC; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 4, 0, 7); g.stroke(); this.pts.push([x, y, this.tipOf(cur, q)]); } this.names(g, N, y0, y1);
    }
    tipOf(b, p) { return `Yapı ${b.no}, gaz %${f0(p.tla)}${p.stable ? '' : ', kararsız'}\nitki ${f1(p.Fc)} kN\nSFC ${p.sfcc.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} g/kN·s\nEGT ${f0(p.egtc)} °C`; }
    vib(e) {
      const [g, W, H] = this.begin(), B = this.prog ? this.prog.builds : [], C = this.curves(B, b => b.sweep), T = this.target('vibMax'), x0 = 34, x1 = W - 34, y0 = 12, y1 = H - 34; if (!C.length) { this.empty(g, W, H, 'Önce titreşim taraması yapın.'); return; }
      const has = C.some(c => c[2]), ym = Math.max(T ? T.val * 1.25 : 1, ...C.flatMap(c => c[1].map(p => p[1]))) * 1.06, sx = v => x0 + (v - 15) / 90 * (x1 - x0), sy = v => y1 - v / ym * (y1 - y0);
      this.frame(g, x0, y0, x1, y1, sx, sy, [20, 40, 60, 80, 100], ticks(0, ym, 5), f0, f1); g.fillStyle = MUT; g.textAlign = 'center'; g.fillText('N1 (%)', (x0 + x1) / 2, H - 8); if (T) { this.line(g, [[x0, sy(T.val)], [x1, sy(T.val)]], YEL, 1.2, [5, 4]); g.fillStyle = INK; g.textAlign = 'left'; g.fillText('titreşim hedefi', x0 + 5, sy(T.val) - 9); }
      const N = []; for (const [b, l, on] of C.sort((a, b) => a[2] - b[2])) { const p = l.map(q => [sx(clamp(q[0], 15, 105)), sy(q[1])]); this.line(g, p, on ? ACC : OLD, on ? 3 : 1.5); if (on || !has) p.forEach((q, i) => { if (i % 3 === 0) this.pts.push([q[0], q[1], `Yapı ${b.no}\nN1 %${f1(l[i][0])}\ntitreşim ${f1(l[i][1])}`, 1]); }); const z = p[p.length - 1]; N.push([Math.min(z[0] + 6, W - 24), z[1], 'Y' + b.no, on]); } this.names(g, N, y0, y1);
      if (this.prog && !has) { g.fillStyle = INK; g.textAlign = 'center'; g.fillText(`Yapı ${this.prog.cur.no} için önce titreşim taraması yapın.`, (x0 + x1) / 2, y0 + 2); }
      if (has && e.n2 > .5) { const x = sx(clamp(e.n1 * 100, 15, 105)), y = sy(Math.min(ym, e.vib)); this.dot(g, x, y, YEL, 5); }
    }
  }
  const ABOUT = {
    ts: ['Isıl çevrim', 'Kapalı alan ne kadar büyükse, birim havadan o kadar çok iş alınır.'],
    hpc: ['Yüksek basınç kompresörü haritası', 'Sarı nokta kırmızı hattı geçerse hava geri teper ve surge başlar.'],
    fan: ['Fan haritası', 'Çizgiler düzeltilmiş N1’i gösterir. Fan lülesini daraltmak sarı noktayı surge hattına, genişletmek hattan uzağa taşır.'],
    prof: ['Motor boyunca sıcaklık ve basınç', 'Basınç kompresörde yükselir, sıcaklık yanma odasında; ikisini türbinler harcar.'],
    time: ['Son 60 saniye', 'Geçmiş bir anı okumak için grafiğin üzerine gelin.'],
    perf: ['İtki ve özgül yakıt', 'Etkin yapı renkli, öncekiler gri. Eğri ne kadar sağda ve aşağıdaysa motor o kadar iyi.'],
    vib: ['N1’e göre titreşim', 'Tepe, fan milinin kritik devridir. Denge ağırlığı doğru yere takılınca bütün eğri alçalır.']
  };
  window.JetCharts = { gauge, GAUGES, Charts, ABOUT };
})();
