/* Kokpit bakışı: ön camdan görünen dünyaya hizalı uçuş göstergesi (HUD) ve pist kenarı eğim ışıkları (PAPI).
   Ufuk, eğim çizgileri ve uçuş yolu işareti 3B kameranın izdüşümüyle çizilir; bu yüzden pistle ve gerçek ufukla üst üste gelir. */
(function () {
  'use strict';
  const KT = .514444, FT = .3048, RAD = Math.PI / 180, clamp = JetPhysics.clamp, INK = '#e8f1fb', GOAL = '#79b4f5', WARN = '#ffb03a', BAD = '#ff6a55';
  const N = v => Math.round(v).toLocaleString('tr-TR');

  class Hud {
    constructor(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.on = false; this.acc = 0; this.pl = null; this.v = new THREE.Vector3(); }
    show(on) { if (on === this.on) return; this.on = on; this.cv.parentNode.hidden = !on; this.pl = null; }
    /* yön (ufka göre yükseklik ve yana açı, derece) → ekran noktası; k: dünya → uçak dönüşümü */
    dir(el, az) { const c = Math.cos(el * RAD), v = this.v.set(-c * Math.cos(az * RAD), Math.sin(el * RAD), -c * Math.sin(az * RAD)).applyMatrix4(this.Ri).multiplyScalar(50).add(this.cam.position).project(this.cam); return [(v.x * .5 + .5) * this.W, (.5 - v.y * .5) * this.H]; }
    /* yerdeki nokta (ileri d, sola z, yükseklik h; m) → ekran noktası */
    pt(d, z, h) { const v = this.v.set(-d, h - this.agl, z).applyMatrix4(this.Ri).add(this.piv).project(this.cam); return v.z < 1 && v.z > -1 || d > 60 ? [(v.x * .5 + .5) * this.W, (.5 - v.y * .5) * this.H] : null; }

    /* d: { eas, alt, agl, vs, gam (rad), goal: [hedef, alt, üst] | null, marks: [[ad, hız]], vmin, gnd, n1, n1g, rwy, s, msg } hızlar m/s */
    draw(d, cam, sky, dt) {
      if (!this.on || !sky || !sky.Ri) return; const cv = this.cv, g = this.g, W = cv.clientWidth, H = cv.clientHeight; if (W < 40 || H < 40) return; const r = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
      g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); this.W = W; this.H = H; this.cam = cam; this.Ri = sky.Ri; this.piv = sky.piv; this.agl = d.agl; cam.updateMatrixWorld();
      if (d.acc != null) this.acc = d.acc; else if (dt > 0) { if (this.pl != null) this.acc += ((d.eas - this.pl) / dt - this.acc) * Math.min(1, dt * 1.4); this.pl = d.eas; } this.papi(d);
      const small = W < 620 || H < 330, F = small ? 13 : 15, font = (s, w) => { g.font = `${w || 500} ${s}px "Barlow Semi Condensed","Arial Narrow",sans-serif`; }; g.lineWidth = 1.6; g.lineJoin = 'round'; g.shadowColor = '#0a1420'; g.shadowBlur = 4; g.strokeStyle = g.fillStyle = INK; g.textBaseline = 'middle'; const T = (t, x, y) => { const c = g.strokeStyle, w = g.lineWidth; g.strokeStyle = '#0a1420a8'; g.lineWidth = 3.4; g.strokeText(t, x, y); g.strokeStyle = c; g.lineWidth = w; g.fillText(t, x, y); };
      const cx = W / 2, half = Math.min(W * .3, small ? 118 : 285), top = Math.max(H * .2, 66), bot = Math.max(H * .74, top + 60), mid = (top + bot) / 2;
      /* ufuk ve eğim çizgileri */
      g.save(); g.beginPath(); g.rect(cx - half + 40, top - 14, half * 2 - 80, bot - top + 28); g.clip();
      for (let a = -20; a <= 25; a += 5) { const [x, y] = this.dir(a, 0); if (y < top - 14 || y > bot + 14) continue; const w = a === 0 ? half : small ? 30 : 58, gap = a === 0 ? 0 : small ? 13 : 24; g.globalAlpha = a === 0 ? .95 : .7; g.setLineDash(a < 0 ? [7, 5] : []); g.beginPath(); if (a === 0) { g.moveTo(x - w, y); g.lineTo(x - 22, y); g.moveTo(x + 22, y); g.lineTo(x + w, y); } else { const t = a > 0 ? 6 : -6; g.moveTo(x - w, y + t); g.lineTo(x - w, y); g.lineTo(x - gap, y); g.moveTo(x + gap, y); g.lineTo(x + w, y); g.lineTo(x + w, y + t); } g.stroke(); if (a && !small) { font(13); g.textAlign = 'right'; T(Math.abs(a), x - w - 5, y); } }
      g.setLineDash([]); g.globalAlpha = 1;
      /* 3° iniş yolu başvurusu ve uçuş yolu işareti */
      if (d.app) { const [x, y] = this.dir(-3, 0); g.strokeStyle = GOAL; g.setLineDash([9, 6]); g.beginPath(); g.moveTo(x - 92, y); g.lineTo(x - 26, y); g.moveTo(x + 26, y); g.lineTo(x + 92, y); g.stroke(); g.setLineDash([]); g.strokeStyle = INK; }
      if (d.eas > 20) { const [x, y0] = this.dir(d.gam / RAD, 0), y = clamp(y0, top, bot); g.lineWidth = 2.2; g.beginPath(); g.arc(x, y, 7, 0, 7); g.moveTo(x - 7, y); g.lineTo(x - 21, y); g.moveTo(x + 7, y); g.lineTo(x + 21, y); g.moveTo(x, y - 7); g.lineTo(x, y - 14); g.stroke(); const k = clamp(this.acc * 14, -38, 38); if (Math.abs(k) > 2) { g.beginPath(); g.moveTo(x - 30, y); g.lineTo(x - 30, y - k); g.stroke(); g.beginPath(); g.moveTo(x - 34, y - k + Math.sign(k) * 6); g.lineTo(x - 30, y - k); g.lineTo(x - 26, y - k + Math.sign(k) * 6); g.stroke(); } g.lineWidth = 1.6; }
      g.restore();
      /* bantlar */
      const kt = d.eas / KT, sx = cx - half, ax = cx + half, px = (bot - top) / 60; font(F);
      const tape = (x, sgn, v, step, big, ppu, lab) => { g.save(); g.beginPath(); g.rect(sgn < 0 ? x - 78 : x, top, 78, bot - top); g.clip(); g.globalAlpha = .85; g.beginPath(); g.moveTo(x, top); g.lineTo(x, bot); const a = Math.floor((v - (bot - mid) / ppu) / step) * step, b = v + (mid - top) / ppu; g.textAlign = sgn < 0 ? 'right' : 'left'; for (let q = Math.max(0, a); q <= b + step; q += step) { const y = mid - (q - v) * ppu, L = Math.abs(q % big) < 1e-6; g.moveTo(x, y); g.lineTo(x + sgn * (L ? 10 : 6), y); if (L && Math.abs(y - mid) > 17) T(lab(q), x + sgn * 15, y); } g.stroke(); g.restore(); };
      tape(sx, -1, kt, 5, 10, px, N); tape(ax, 1, d.alt / FT, 100, 500, px / 20, N);
      const Y = v => clamp(mid - (v / KT - kt) * px, top, bot);
      if (d.vmin && !d.gnd) { const y = Y(d.vmin); if (y < bot) { g.fillStyle = BAD; g.fillRect(sx + 2, y, 5, bot - y); g.fillStyle = INK; } }
      if (d.goal) { const y0 = Y(d.goal[2]), y1 = Y(d.goal[1]); g.fillStyle = GOAL; g.globalAlpha = .55; g.fillRect(sx + 2, y0, 5, Math.max(2, y1 - y0)); g.globalAlpha = 1; const y = Y(d.goal[0]); g.beginPath(); g.moveTo(sx + 2, y); g.lineTo(sx + 13, y - 7); g.lineTo(sx + 13, y + 7); g.closePath(); g.fill(); g.fillStyle = INK; }
      g.textAlign = 'left'; for (const [n, v] of d.marks || []) { const y = mid - (v / KT - kt) * px; if (y < top || y > bot) continue; g.strokeStyle = g.fillStyle = GOAL; g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + 11, y); g.stroke(); T(n, sx + 15, y); g.strokeStyle = g.fillStyle = INK; }
      const tr = this.acc * 10 / KT; if (Math.abs(tr) > 1 && d.eas > 15) { const y = clamp(mid - tr * px, top, bot), s = Math.sign(tr); g.strokeStyle = WARN; g.lineWidth = 2.4; g.beginPath(); g.moveTo(sx, mid); g.lineTo(sx, y); g.moveTo(sx - 5, y + s * 7); g.lineTo(sx, y); g.lineTo(sx + 5, y + s * 7); g.stroke(); g.strokeStyle = INK; g.lineWidth = 1.6; }
      const box = (x, sgn, t, bad) => { font(small ? 17 : 21, 600); const w = small ? 52 : 66, h = small ? 24 : 30, x0 = sgn < 0 ? x - w - 9 : x + 9; g.shadowBlur = 0; g.fillStyle = '#0b1016d0'; g.beginPath(); g.rect(x0, mid - h / 2, w, h); g.fill(); g.strokeStyle = bad ? BAD : INK; g.stroke(); g.fillStyle = bad ? BAD : INK; g.textAlign = 'center'; T(t, x0 + w / 2, mid + 1); g.strokeStyle = g.fillStyle = INK; g.shadowBlur = 3; font(F); };
      box(sx, -1, N(kt), d.vmin && !d.gnd && d.eas < d.vmin); box(ax, 1, N(d.alt / FT));
      g.textAlign = 'right'; T('Hız kt', sx, bot + 13); g.textAlign = 'left'; T('İrtifa ft', ax, bot + 13); const fpm = Math.round(d.vs / FT * 60 / 50) * 50; T(`${fpm > 0 ? '+' : fpm < 0 ? '−' : ''}${N(Math.abs(fpm))} ft/dk`, ax, top - 11);
      if (d.agl < 760 && !d.gnd) { font(small ? 19 : 25, 600); g.textAlign = 'center'; T(N(d.agl / FT < 100 ? d.agl / FT : Math.round(d.agl / FT / 10) * 10), cx, bot - 4); font(F); T('yerden ft', cx, bot + 13); }
      font(small ? 15 : 18, 600); g.textAlign = 'right'; const lo = d.n1g != null && d.n1 < d.n1g - .015, hi = d.n1g != null && d.n1 > d.n1g + .015; T(`N1 ${(d.n1 * 100).toFixed(1).replace('.', ',')}`, sx, top - 11); if (d.n1g != null && !small) { g.textAlign = 'left'; g.fillStyle = lo || hi ? WARN : GOAL; font(F); T(`hedef ${(d.n1g * 100).toFixed(1).replace('.', ',')}`, sx + 8, top - 11); g.fillStyle = INK; }
      if (d.vmin && !d.gnd && d.eas < d.vmin) { font(24, 700); g.textAlign = 'center'; g.fillStyle = BAD; T('HIZ DÜŞÜK, GAZ AÇ', cx, top + 18); }
    }
    /* PAPI (gündüz; gece dünyanın kendi ışıklarıyla çizilir): dört ışık, alıcının açısı 2,5 / 2,83 / 3,17 / 3,5 dereceyi geçince beyaz görünür; ikisi beyaz ikisi kırmızı = 3° */
    papi(d) {
      if (!d.day || !d.rwy || d.agl > 420) return; const g = this.g, x = d.rwy.a + 300 - d.s, dd = x - 19.5; if (dd < 40 || x > 9000) return; const an = Math.atan2(d.agl + 4.1, dd) / RAD, R = clamp(2600 / dd, 2, 5);
      [3.5, 3.17, 2.83, 2.5].forEach((a, i) => { const p = this.pt(x, 37 + i * 9, .6); if (!p) return; const w = an > a; g.fillStyle = w ? '#fff' : '#ff3b2a'; g.shadowColor = w ? '#fff' : '#ff3b2a'; g.shadowBlur = 9; g.beginPath(); g.arc(p[0], p[1], R, 0, 7); g.fill(); g.fill(); }); g.shadowBlur = 0;
    }
  }
  window.JetHud = { Hud };
})();
