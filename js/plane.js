/* Uçak: 737-800 sınıfı kurgusal gövde, kanat, kuyruk, iniş takımı ve ikinci motor.
   Eksenler motorla aynı: burun −x, y yukarı. Grup z = −4,83'te durur; grup içinde z = 0 uçağın eksenidir, sol kanat +z.
   Bütün yüzeyler kesit tablolarından gerilir (loft); dışarıdan model yüklenmez. */
(function () {
  'use strict';
  const { revolve, Geo, Parts, canvasTex, lerp, sm } = window.Jet3D, clamp = JetPhysics.clamp, TAU = Math.PI * 2, RAD = Math.PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ZC = -4.83, NOSE = -13.9, YC = 1.9, GEAR = 5.7; // gövde ekseni, burun ucu, gövde merkezi yüksekliği, ana takım x

  /* tekdüze kübik ara değer (taşma yapmaz) */
  function pchip(X, Y) {
    const n = X.length, h = [], d = [], m = []; for (let i = 0; i < n - 1; i++) { h[i] = X[i + 1] - X[i]; d[i] = (Y[i + 1] - Y[i]) / h[i]; }
    m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (h[i - 1] + h[i]) * 3 / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
    return x => { x = clamp(x, X[0], X[n - 1]); let i = 0; while (i < n - 2 && x > X[i + 1]) i++; const t = (x - X[i]) / h[i], a = t * t, b = a * t; return (2 * b - 3 * a + 1) * Y[i] + (b - 2 * a + t) * h[i] * m[i] + (3 * a - 2 * b) * Y[i + 1] + (b - a) * h[i] * m[i + 1]; };
  }
  /* f(i,j) → {p:[x,y,z], uv:[u,v]} ızgarasından yüzey; normaller sonlu farkla, dikişte sürekli */
  function grid(ni, nj, f, o) {
    o = o || {}; const pos = [], uv = [], idx = [], nor = [], e = 1e-3, A = V(), B = V(), N = V(), P = (a, b) => f(a, b).p;
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) {
      const u = i / ni, v = j / nj, q = f(u, v), a = P(Math.min(1, u + e), v), b = P(Math.max(0, u - e), v), wr = x => o.wrap ? (x + 1) % 1 : clamp(x, 0, 1), c = P(u, wr(v + e)), d = P(u, wr(v - e));
      A.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]); B.set(c[0] - d[0], c[1] - d[1], c[2] - d[2]); N.crossVectors(A, B); if (N.lengthSq() < 1e-16) N.set(...(o.pole || [-1, 0, 0])); else N.normalize(); if (o.flip) N.negate();
      pos.push(...q.p); nor.push(N.x, N.y, N.z); uv.push(...(q.uv || [u, v]));
      if (i < ni && j < nj) { const s = i * (nj + 1) + j, t = s + nj + 1; if (o.flip) idx.push(s, s + 1, t, s + 1, t + 1, t); else idx.push(s, t, s + 1, s + 1, t, t + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  /* sağ taraf: z işareti ve üçgen yönü çevrilir */
  function mirror(g) { const q = g.clone(), p = q.attributes.position, n = q.attributes.normal, I = q.index.array; for (let i = 0; i < p.count; i++) { p.setZ(i, -p.getZ(i)); n.setZ(i, -n.getZ(i)); } for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } return q; }

  /* ---------- gövde kesitleri: s burundan uzaklık, üst/alt merkeze göre, yarı genişlik ---------- */
  const FS = [[0, -.70, -.74, .012], [.06, -.55, -.90, .17], [.22, -.36, -1.09, .37], [.5, -.14, -1.28, .59], [.95, .13, -1.47, .85], [1.45, .40, -1.62, 1.07], [1.9, .72, -1.72, 1.23], [2.4, 1.13, -1.81, 1.38], [2.85, 1.44, -1.87, 1.50], [3.4, 1.66, -1.92, 1.62], [4.3, 1.83, -1.97, 1.75], [5.6, 1.93, -2.0, 1.85], [7.4, 1.96, -2.02, 1.88], [25.4, 1.96, -2.02, 1.88], [27.6, 1.96, -1.84, 1.87], [30, 1.95, -1.36, 1.74], [32.4, 1.91, -.76, 1.47], [34.6, 1.83, -.14, 1.09], [36.4, 1.70, .42, .69], [37.6, 1.55, .80, .39], [38.1, 1.42, 1.0, .2]];
  const SX = FS.map(r => r[0]), fT = pchip(SX, FS.map(r => r[1])), fB = pchip(SX, FS.map(r => r[2])), fW = pchip(SX, FS.map(r => r[3])), FL = 38.1;
  /* a: 0 tepe, +90° sol (+z) */
  const body = (s, a, off) => { const t = fT(s), b = fB(s), w = fW(s), c = (t + b) / 2, h = (t - b) / 2, k = off || 0; return [NOSE + s, YC + c + (h + k) * Math.cos(a), (w + k) * Math.sin(a)]; };
  const sideZ = (s, y) => { const t = fT(s), b = fB(s), c = (t + b) / 2, h = (t - b) / 2, q = clamp((y - c) / h, -1, 1); return fW(s) * Math.sqrt(1 - q * q); }; // yandan izdüşüm
  const frontS = (y, z) => { let a = .02, b = 7; for (let i = 0; i < 26; i++) { const s = (a + b) / 2, t = fT(s), q = fB(s), c = (t + q) / 2, h = (t - q) / 2, w = fW(s); ((y - c) / h) ** 2 + (z / w) ** 2 > 1 ? a = s : b = s; } return b; }; // önden izdüşüm

  /* ---------- kanat ---------- */
  const foil = (t, th) => 5 * th * (.2969 * Math.sqrt(t) - .126 * t - .3516 * t * t + .2843 * t ** 3 - .1015 * t ** 4), camb = t => .06 * t * (1 - t) * (.45 + .9 * t);
  /* açıklık istasyonu z → [hücum kenarı x, veter, y, kalınlık oranı, burulma °, yol açısı °] */
  const wZ = [0, 1.9, 4.83, 5.75, 11, 17.0], wLE = pchip(wZ, [-.75, .33, 2.0, 2.48, 5.21, 8.33]), wTE = pchip(wZ, [7.05, 7.08, 7.14, 7.2, 8.52, 10.02]), wTh = pchip(wZ, [.15, .142, .122, .118, .108, .10]), wTw = pchip(wZ, [2.2, 1.8, 1.1, .9, -.4, -1.8]);
  const wingRow = z => { const le = wLE(z); return { le, c: wTE(z) - le, y: .85 + z * .105, z, th: wTh(z), tw: wTw(z), an: 6 }; };
  /* uç kanatçığı: 0–1 */
  const wlet = u => { const R = .75, L0 = 74 * RAD * R, L = u * (L0 + 2.05), a = Math.min(L / R, 74 * RAD), a0 = 6 * RAD, A = a0 + a, y0 = .85 + 17 * .105, k = Math.max(0, L - L0), le = 8.33 + .55 * Math.min(L, L0) + 1.12 * k + .1 * Math.sin(Math.min(1, L / L0) * Math.PI / 2), c = lerp(1.69, 1.18, Math.min(1, L / L0)) - .30 * k; return { le, c, y: y0 + R * (Math.cos(a0) - Math.cos(A)) + k * Math.sin(A), z: 17 + R * (Math.sin(A) - Math.sin(a0)) + k * Math.cos(A), th: .09, tw: -1.8 * (1 - Math.min(1, L / L0)), an: A / RAD }; };
  /* kesit noktası: t veter oranı, up: üst/alt, mul(t,up): yerel kalınlık çarpanı */
  const wo = (r, t, o) => { o *= r.c; const a = r.an * RAD, q = o - (t - .25) * r.c * Math.tan(r.tw * RAD); return [r.le + t * r.c, r.y + q * Math.cos(a), r.z - q * Math.sin(a)]; }, wp = (r, t, up, mul) => wo(r, t, camb(t) + (up ? 1 : -1) * foil(t, r.th) * (mul ? mul(t, up) : 1));
  /* kapalı kesit halkası: üstte tU → 0, altta 0 → tL; v 0–1 */
  const ringT = (v, tU, tL) => { const up = v < .5, k = up ? 1 - v * 2 : v * 2 - 1, m = up ? tU : tL; return [m * (k * k * .35 + k * .65), up]; };
  const wuv = p => [(p[0] + 1) / 13, p[2] / 19.5];
  /* açıklıkta z0–z1 arası kanat parçası; cut: flap boşluğu için arka sınır */
  function wingSeg(rowAt, n, nc, tU, tL, mul) {
    const g = grid(n, nc, (u, v) => { const [t, up] = ringT(v, tU, tL), p = wp(rowAt(u), t, up, mul); return { p, uv: wuv(p) }; }, { flip: 1 }); return g;
  }
  /* düz kapak: halkanın üst ve alt noktalarını bağlar */
  function cap(r, tU, tL, side, mul, t0) {
    const n = 14, pos = [], idx = [], uv = []; for (let i = 0; i <= n; i++) { const k = i / n, a = lerp(t0 || 0, tU, k), b = lerp(t0 || 0, tL, k), p = wp(r, a, true, mul), q = wp(r, b, false, mul); pos.push(...p, ...q); uv.push(...wuv(p), ...wuv(q)); if (i < n) { const s = i * 2; side > 0 ? idx.push(s, s + 1, s + 2, s + 2, s + 1, s + 3) : idx.push(s, s + 2, s + 1, s + 2, s + 3, s + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  /* kesit tablosundan simetrik yüzey (kuyruk): satır [x hücum, veter, y, z, kalınlık], dik: normal ekseni */
  function tail(R, n, nc, nx) { const at = u => { const q = u * (R.length - 1), i = Math.min(R.length - 2, q | 0), t = q - i; return R[i].map((a, k) => lerp(a, R[i + 1][k], t)); }; return grid(n, nc, (u, v) => { const r = at(u), [t, up] = ringT(v, 1, 1), h = foil(t, r[4]) * r[1] * (up ? 1 : -1); return { p: [r[0] + t * r[1], r[2] + h * nx[1], r[3] + h * nx[2]], uv: [t, u] }; }, { flip: nx[1] > 0 }); }
  /* tekne biçimli gövde: satır [x, alt, üst, yarı genişlik, z]; e: köşelilik */
  function hull(R, n, nc, e) { const X = R.map(r => r[0]), F = [1, 2, 3, 4].map(k => pchip(X, R.map(r => r[k] || 0))); return grid(n, nc, (u, v) => { const x = lerp(X[0], X[X.length - 1], u), a = v * TAU, c = Math.cos(a), s = Math.sin(a), b = F[0](x), t = F[1](x), q = 2 / (e || 2); return { p: [x, (b + t) / 2 + (t - b) / 2 * Math.sign(c) * Math.abs(c) ** q, F[3](x) + F[2](x) * Math.sign(s) * Math.abs(s) ** q] }; }, { wrap: 1, flip: 1 }); }

  /* ---------- kaplama dokuları ---------- */
  const W = '#ced4d9', GREY = '#8d99a5', BLU = '#1d4f8c', NAVY = '#16304f', PALE = '#79b4f5';
  function livery(g, w, h) { // x: burundan kuyruğa, y: ortada tepe; alt yarı sol yan, üst yarı sağ yan
    const X = s => s / FL * w, Y = a => (a / TAU + .5) * h; g.fillStyle = W; g.fillRect(0, 0, w, h);
    for (const k of [1, -1]) {
      const y = d => Y(k * d * RAD), wave = (o, t) => { g.beginPath(); g.moveTo(X(-1), y(180)); g.lineTo(X(-1), y(112 + o)); g.bezierCurveTo(X(9), y(113 + o), X(17), y(116 + o), X(23), y(104 + o)); g.bezierCurveTo(X(28), y(92 + o * 1.2), X(30.5), y(52 + o * 1.6), X(33.2 + t), y(-4)); g.lineTo(X(40), y(-4)); g.lineTo(X(40), y(180)); g.fill(); };
      g.fillStyle = PALE; wave(-5, -.55); g.fillStyle = BLU; wave(-3, -.3); g.fillStyle = NAVY; wave(3.5, .55); g.fillStyle = GREY; g.beginPath(); g.moveTo(X(-1), y(180)); g.lineTo(X(-1), y(119)); g.bezierCurveTo(X(9), y(120), X(17), y(123), X(23), y(116)); g.bezierCurveTo(X(28), y(110), X(32), y(98), X(40), y(80)); g.lineTo(X(40), y(180)); g.fill();
      // panel birleşimleri
      g.strokeStyle = 'rgba(40,50,62,.20)'; g.lineWidth = 1.5; for (const s of [1.05, 3.9, 7.2, 10.4, 13.4, 16.6, 19.8, 23, 26.2, 28.6, 31.2, 34, 36.6]) { g.beginPath(); g.moveTo(X(s), y(0)); g.lineTo(X(s), y(180)); g.stroke(); } for (const a of [38, 66, 100, 128, 156]) { g.beginPath(); g.moveTo(X(3.9), y(a)); g.lineTo(X(33), y(a)); g.stroke(); }
      // kapılar ve kanat üstü çıkışlar
      const door = (s0, s1, a0, a1, lw) => { g.strokeStyle = 'rgba(30,40,54,.8)'; g.lineWidth = lw || 2.5; const x0 = X(s0), x1 = X(s1), p = Math.min(y(a0), y(a1)), q = Math.max(y(a0), y(a1)), r = 10; g.beginPath(); g.moveTo(x0 + r, p); g.arcTo(x1, p, x1, q, r); g.arcTo(x1, q, x0, q, r); g.arcTo(x0, q, x0, p, r); g.arcTo(x0, p, x1, p, r); g.stroke(); };
      door(4.55, 5.42, 58, 113); door(31.3, 32.08, 56, 104); door(16.75, 17.27, 70, 97, 2); door(17.72, 18.24, 70, 97, 2); if (k < 0) { door(9.4, 10.65, 112, 140); door(25.2, 26.4, 112, 138); } g.fillStyle = 'rgba(30,40,54,.75)'; for (const s of [5.22, 31.9]) g.fillRect(X(s), y(83) - 3, 14, 6);
      // tescil: nötr
      g.save(); g.translate(X(27.3), y(68.5)); if (k < 0) g.rotate(Math.PI); g.fillStyle = NAVY; g.font = '700 44px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TEST-24', 0, 0); g.restore();
    }
    g.fillStyle = '#3d454e'; g.fillRect(X(37.7), 0, w, h); // yardımcı güç ünitesi çıkışı
  }
  function finTex(g, w, h) { // x: hücumdan firara, y: tepeden köke
    g.fillStyle = NAVY; g.fillRect(0, 0, w, h); const band = (c, a, b) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h * a); g.lineTo(w, h * (a - .42)); g.lineTo(w, h * (b - .42)); g.lineTo(0, h * b); g.fill(); }; band(BLU, -.1, .98); band(PALE, .62, .69); band(W, .72, .745); band(PALE, 1.02, 1.05);
    g.strokeStyle = 'rgba(6,14,26,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w * .70, 0); g.lineTo(w * .70, h); g.stroke(); g.lineWidth = 1.5; for (const y of [.25, .5, .76]) { g.beginPath(); g.moveTo(w * .1, h * y); g.lineTo(w, h * y); g.stroke(); }
  }
  function wingTex(g, w, h) { // x: (x+1)/13, y: açıklık (alt = kök)
    g.fillStyle = '#b4bcc3'; g.fillRect(0, 0, w, h); const X = x => (x + 1) / 13 * w, Y = z => (1 - z / 19.5) * h, along = (t, z0, z1, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (let i = 0; i <= 24; i++) { const z = lerp(z0, z1, i / 24), a = wLE(Math.min(17, z)), q = X(a + t * (wTE(Math.min(17, z)) - a)); i ? g.lineTo(q, Y(z)) : g.moveTo(q, Y(z)); } g.stroke(); }, rib = (z, t0, t1, c, lw) => { const a = wLE(z), k = wTE(z) - a; g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(X(a + t0 * k), Y(z)); g.lineTo(X(a + t1 * k), Y(z)); g.stroke(); };
    g.fillStyle = '#a4adb5'; g.beginPath(); for (let i = 0; i <= 24; i++) { const z = lerp(1.9, 12.4, i / 24), a = wLE(z); g.lineTo(X(a + .15 * (wTE(z) - a)), Y(z)); } for (let i = 24; i >= 0; i--) { const z = lerp(1.9, 12.4, i / 24), a = wLE(z); g.lineTo(X(a + .62 * (wTE(z) - a)), Y(z)); } g.fill(); // yürüme ve yakıt deposu bölgesi
    const L = 'rgba(48,58,68,.42)'; along(.15, 1.5, 17, L, 2); along(.62, 1.5, 17, L, 2); along(.8, 1.5, 16.4, 'rgba(24,30,38,.7)', 3); for (let z = 2.6; z < 17; z += 1.15) rib(z, .15, .62, 'rgba(48,58,68,.26)', 1.5); for (const z of [12.45, 16.2]) rib(z, .74, 1, 'rgba(20,26,34,.8)', 3); along(.735, 12.45, 16.2, 'rgba(20,26,34,.75)', 3); for (const z of [5.9, 8.5, 11.1, 13.7, 16.4]) rib(z, 0, .15, 'rgba(24,30,38,.6)', 2.5);
    g.fillStyle = 'rgba(60,70,80,.5)'; for (let z = 3.2; z < 15; z += 1.9) { const a = wLE(z), k = wTE(z) - a; g.beginPath(); g.ellipse(X(a + .38 * k), Y(z), 15, 8, 0, 0, 7); g.fill(); } g.fillStyle = '#c8412f'; for (const z of [3.1, 7.3, 10.9]) rib(z, .64, .72, '#a63a2c', 2);
  }

  /* çözülme: motor ayrılırken uçak noktalanarak silinir; saydamlık sıralaması gerekmez */
  const FD = { value: 0 };
  const wear = m => { m.onBeforeCompile = s => { s.uniforms.uFd = FD; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uFd;\nvoid main() {\n if(uFd>.002&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))<uFd)discard;'); }; m.customProgramCacheKey = () => 'uc'; return m; };

  const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches; // çakar ve flaş ışıkları o zaman sabit yanar
  class Aircraft {
    constructor(scene, eng, env, R) {
      this.eng = eng; this.group = new THREE.Group(); this.group.position.z = ZC; this.group.visible = false; scene.add(this.group); this.fade = 1; this.far = false; this.t = 0; this.a2 = 0; this.a1 = 0; this.wa = 0; this.meshes = [];
      const an = R ? Math.min(8, R.capabilities.getMaxAnisotropy()) : 4, std = o => wear(new THREE.MeshStandardMaterial(Object.assign({ envMap: env, envMapIntensity: .75, roughness: .34, metalness: .05 }, o))), tex = (w, h, f) => { const t = canvasTex(w, h, f, null, 1); t.anisotropy = an; return t; };
      const M = this.M = {
        body: std({ map: tex(4096, 1024, livery), roughness: .4 }), fin: std({ map: tex(512, 1024, finTex), roughness: .27 }), wing: std({ map: tex(1024, 2048, wingTex), roughness: .42, metalness: .25 }),
        paint: std({ vertexColors: true, roughness: .36, metalness: .1 }), metal: std({ vertexColors: true, roughness: .24, metalness: .92, envMapIntensity: 1 }), glass: std({ vertexColors: true, roughness: .07, metalness: 0, envMapIntensity: .55 }), dark: std({ vertexColors: true, roughness: .78, metalness: .1, envMapIntensity: .5 })
      };
      const put = (g, m, par) => { const me = new THREE.Mesh(g, m); me.receiveShadow = true; (par || this.group).add(me); this.meshes.push(me); return me; }, bl = (P, par) => { const m = P.build(par || this.group); this.meshes.push(m); return m; };
      const paint = new Parts(M.paint), metal = new Parts(M.metal), glass = new Parts(M.glass), dark = new Parts(M.dark), wing = new Parts(M.wing); M.wing.vertexColors = true;
      const both = (P, g, c) => { P.add(mirror(g), c); P.add(g, c); };

      /* gövde: burunda sık, silindirde seyrek istasyon */
      const sAt = u => u < .42 ? 7.4 * (u / .42) ** 1.7 : u < .52 ? lerp(7.4, 25.4, (u - .42) / .1) : lerp(25.4, FL, (u - .52) / .48);
      put(grid(76, 72, (u, v) => { const s = sAt(u), a = (v - .5) * TAU; return { p: body(s, a), uv: [s / FL, 1 - v] }; }, { wrap: 1, flip: 1 }), M.body); dark.add(new THREE.CircleGeometry(1, 24).scale(.2, .21, 1).rotateY(Math.PI / 2).translate(NOSE + FL - .001, YC + 1.21, 0), '#1c1f23');

      /* yolcu pencereleri: gövde eğrisine oturan çerçeve + cam */
      const onSide = (s, y, o) => { const z = sideZ(s, y), e = .01, n = V(sideZ(s + e, y) - sideZ(s - e, y), sideZ(s, y + e) - sideZ(s, y - e), -2 * e).multiplyScalar(-1).normalize(); return [NOSE + s + n.x * o, YC + y + n.y * o, z + n.z * o]; };
      const patch = (nu, nv, f, k) => grid(nu, nv, (u, v) => ({ p: f(u, v) }), { flip: k }), round = (s, y, a, b, o, r0) => patch(4, 20, (u, v) => { const q = v * TAU, k = lerp(r0 || 0, 1, u), c = Math.cos(q), d = Math.sin(q), p = 2 / 3.4; return onSide(s + a * k * Math.sign(c) * Math.abs(c) ** p, y + b * k * Math.sign(d) * Math.abs(d) ** p, o); });
      const cab = new Parts(M.cab = std({ color: '#0c1219', roughness: .08, envMapIntensity: .5, emissive: '#ffcf90', emissiveIntensity: 0 })); for (let i = 0; i < 49; i++) { const s = 6.15 + i * .508; if (Math.abs(s - 31.6) < .5) continue; both(cab, round(s, .34, .115, .165, .004)); both(metal, round(s, .34, .15, .2, .0025, .74), '#aab2ba'); }
      for (const s of [4.98, 31.69]) both(cab, round(s, .42, .1, .14, .004)); bl(cab);
      /* kokpit camları: ön ikili önden, yanlar yandan izdüşümle */
      const quad = (P, f) => (u, v) => { const a = lerp(P[0][0], P[1][0], u), b = lerp(P[0][1], P[1][1], u), c = lerp(P[3][0], P[2][0], u), d = lerp(P[3][1], P[2][1], u); return f(lerp(a, c, v), lerp(b, d, v)); }, fr = o => (z, y) => { const s = frontS(y, z), t = body(s + .02, Math.atan2(z / fW(s), .3)), q = V(-.8, .5, z * .45).normalize(); return [NOSE + s + q.x * o, YC + y + q.y * o, z + q.z * o]; };
      const cock = (P, side) => { const c = P.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]), big = P.map(p => [c[0] + (p[0] - c[0]) * 1.13, c[1] + (p[1] - c[1]) * 1.1]), w = side ? (o => (a, b) => onSide(a, b, o)) : fr; const g = patch(6, 6, quad(P, w(.012)), 1), f = patch(6, 6, quad(big, w(.006)), 1); both(glass, g, '#0a0f15'); both(dark, f, '#2b333c'); };
      cock([[.045, .52], [.045, 1.14], [.60, 1.10], [.74, .47]]); cock([[.80, .46], [.67, 1.08], [.95, .98], [1.10, .42]]); cock([[2.52, .40], [2.72, .98], [3.10, 1.0], [3.16, .36]], 1);

      /* gövde-kanat geçiş karenajı, antenler, sırt çakarı */
      paint.add(hull([[-3.1, .1, .5, .05], [-2.2, -.13, .9, 1.35], [-.8, -.24, 1.15, 2.02], [1.5, -.3, 1.2, 2.16], [5.6, -.3, 1.15, 2.16], [7.6, -.24, 1.0, 1.98], [9.2, -.1, .75, 1.4], [10.6, .1, .5, .05]], 40, 40, 2.5), '#8d99a5');
      const ant = (x, y, h, c, s) => paint.add(tail([[x, c, y, 0, .09], [x + h * .55, c * .55, y + h * s, 0, .08]], 2, 12, [0, 0, 1]), '#dfe4e8'); ant(-6.2, YC + 1.93, .36, .34, 1); ant(4.2, YC + 1.94, .36, .34, 1); ant(-1.4, YC + 1.95, .16, .6, 1); ant(-4.6, YC - 1.98, .3, .3, -1); ant(10.6, YC - 1.98, .3, .3, -1);
      paint.add(hull([[7.6, YC + 1.9, YC + 1.96, .05], [8.2, YC + 1.88, YC + 2.12, .3], [9.4, YC + 1.88, YC + 2.13, .33], [10.6, YC + 1.88, YC + 1.98, .06]], 14, 18), '#dfe4e8'); // uydu anteni kubbesi

      /* kanat: sabit kutu, hareketliler ayrı */
      const FI = [2.05, 4.35], FO = [5.35, 12.4], tU = .8, tL = .7, slim = t => t < .16 ? lerp(.62, 1, (t / .16) ** .8) : 1, S = (z0, z1) => u => wingRow(lerp(z0, z1, u)), sl = (a, b, n, cu, cl) => { const f = wingSeg(S(a, b), n, 44, cu, cl, a >= 5.35 ? slim : null); both(wing, f, '#ffffff'); };
      sl(1.0, FI[0], 3, 1, 1); sl(...FI, 5, tU, tL); sl(FI[1], FO[0], 4, 1, 1); sl(...FO, 12, tU, tL); sl(FO[1], 17, 8, 1, 1); const wl = wingSeg(wlet, 18, 44, 1, 1); both(paint, wl, BLU); // hareketli yüzey yanakları
      for (const [z, d] of [[FI[0], 1], [FI[1], -1], [FO[0], 1], [FO[1], -1]]) both(wing, cap(wingRow(z), 1, 1, d), '#8b949c'); { const u = 1, r = wlet(u); both(paint, cap(r, 1, 1, 1), BLU); }
      // flap boşluğunun iç yüzü
      const cove = (z0, z1) => patch(6, 1, (u, v) => { const r = wingRow(lerp(z0, z1, u)), a = wp(r, tU, true), b = wp(r, tL, false); return [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)]; }); for (const q of [FI, FO]) both(dark, cove(...q), '#4a5259');

      /* hareketli yüzeyler: menteşe etrafında döner, geriye/aşağıya kayar */
      this.mov = []; const swing = (g, m, A, B, f) => { for (const s of [1, -1]) { const G = new THREE.Group(), a = A.clone(), b = B.clone(); a.z *= s; b.z *= s; const ax = b.sub(a).normalize().multiplyScalar(s); G.matrixAutoUpdate = false; this.group.add(G); put(s > 0 ? g : mirror(g), m, G); this.mov.push({ G, a, ax, f }); } };
      /* flap: kendi yuvarlak burnu olan küçük kanat; arka yarısı kanat yüzeyiyle çakışır */ const T0 = .69, ell = x => Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, x)) ** 2)), flapP = (r, t, up) => { const q = (t - T0) / (1 - T0), f = foil(t, r.th), c = camb(t), w = up ? .4 + .6 * ell(q / .5) : .4 * (1 - ell(q / .16)); return wo(r, t, c - f + 2 * f * w); }, flapG = (z0, z1, n) => { const f = (u, v) => { const r = wingRow(lerp(z0, z1, u)), up = v < .5, k = up ? 1 - v * 2 : v * 2 - 1, p = flapP(r, lerp(T0, 1, k * k), up); return { p, uv: wuv(p) }; }; return grid(n, 36, f, { flip: 1 }); };
      const merge = l => window.Jet3D.fuse(l.map(g => [g, '#ffffff'])).g, fcap = (z, d) => { const r = wingRow(z), n = 12, pos = [], idx = [], uv = []; for (let i = 0; i <= n; i++) { const t = lerp(T0, 1, (i / n) ** 2), p = flapP(r, t, true), q = flapP(r, t, false); pos.push(...p, ...q); uv.push(...wuv(p), ...wuv(q)); if (i < n) { const s = i * 2; d > 0 ? idx.push(s, s + 1, s + 2, s + 2, s + 1, s + 3) : idx.push(s, s + 2, s + 1, s + 2, s + 3, s + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
      const hv = (z, t) => { const p = wp(wingRow(z), t, false); return V(...p); };
      for (const [z0, z1, n] of [[...FI, 5], [...FO, 12]]) { const c = wingRow((z0 + z1) / 2).c, g = merge([flapG(z0 + .02, z1 - .02, n), fcap(z0 + .02, -1), fcap(z1 - .02, 1)]); swing(g, M.wing, hv(z0, .7), hv(z1, .7), w => { const f = w.flap; return [-(Math.min(1, f * 3) * 8 + f * 26) * RAD, c * (.10 * Math.min(1, f * 2.2) + .035 * f), -c * (.018 * Math.min(1, f * 2) + .03 * f)]; }); }
      // hücum kenarı kanatçıkları (slat)
      const slG = grid(26, 24, (u, v) => { const r = wingRow(lerp(5.37, 16.6, u)), up = v < .5, k = up ? 1 - v * 2 : v * 2 - 1, t = (up ? .15 : .045) * (k * k * .6 + k * .4), p = wp(r, t, up, () => 1.012); return { p, uv: wuv(p) }; }, { flip: 1 }); M.slat = std({ color: '#c3c9ce', roughness: .28, metalness: .85, side: THREE.DoubleSide }); swing(slG, M.slat, hv(5.37, .1), hv(16.6, .1), w => { const f = Math.min(1, w.flap * 2.6); return [f * 19 * RAD, -.21 * f, -.105 * f]; });
      // spoiler panelleri: üst yüzeyde ince levhalar
      const spG = (z0, z1, k) => { const l = []; for (let i = 0; i < k; i++) { const a = lerp(z0, z1, i / k) + .03, b = lerp(z0, z1, (i + 1) / k) - .03, f = o => (u, v) => { const p = wp(wingRow(lerp(a, b, u)), lerp(.625, .795, v), true); return [p[0], p[1] + o, p[2]]; }; l.push(patch(2, 4, f(.006)), patch(2, 4, f(-.012), 1)); } return merge(l); };
      for (const [z0, z1, k] of [[2.3, 4.7, 2], [6.1, 11.6, 4]]) { const a = V(...wp(wingRow(z0), .625, true)), b = V(...wp(wingRow(z1), .625, true)); swing(spG(z0, z1, k), M.wing, a, b, w => [w.spoiler * 52 * RAD, 0, 0]); }
      // flap ray karenajları
      for (const [z, k] of [[3.35, .9], [7.0, 1], [9.35, .9], [11.6, .8]]) { const r = wingRow(z), lo = t => wp(r, t, false)[1], x = t => r.le + t * r.c, h = .3 * k; both(paint, hull([[x(.46), lo(.46) - .01, lo(.46) + .03, .02, z], [x(.56), lo(.56) - h * .5, lo(.56) + .06, .1 * k, z], [x(.74), lo(.74) - h, lo(.74) + .08, .135 * k, z], [x(.95), lo(.9) - h * .85, lo(.95) + .05, .115 * k, z], [x(1.12), lo(1) - h * .35, lo(1) - .02, .02, z]], 18, 16, 2.3), '#aeb6bd'); }

      /* kuyruk */
      const yt = YC + 1.62; put(tail([[17.3, 6.0, yt, 0, .095], [23.35, 2.0, 11.0, 0, .09]], 14, 40, [0, 0, 1]), M.fin); paint.add(new THREE.SphereGeometry(1, 20, 6, 0, TAU, 0, Math.PI / 2).scale(1.0, .07, .09).translate(24.35, 10.995, 0), NAVY);
      paint.add(tail([[12.6, 7.5, YC + 1.88, 0, .012], [17.0, 3.2, YC + 2.75, 0, .035], [18.9, 1.2, YC + 3.85, 0, .06]], 12, 24, [0, 0, 1]), BLU); // sırt yüzgeci
      const ht = tail([[18.9, 4.35, YC + .86, .25, .1], [19.0, 4.3, YC + .88, .5, .1], [23.65, 1.4, YC + 1.7, 7.18, .09]].map(r => r), 12, 32, [0, 1, 0]); both(paint, ht, '#b4bcc3'); both(paint, new THREE.SphereGeometry(1, 12, 8).scale(.68, .06, .07).translate(24.35, YC + 1.7, 7.18), '#b4bcc3');
      for (const q of [paint, metal, glass, dark, wing]) bl(q);

      /* pilon: kaporta sırtından kanat hücum kenarına, arkada kanat altında biter */
      const pr = [[.1, .985, 1.02, .012], [.4, .985, 1.075, .075], [.85, .97, 1.15, .12], [1.4, .93, 1.26, .15], [2.0, .82, 1.39, .165], [2.6, .68, 1.45, .165], [3.3, .62, 1.4, .155], [4.1, .74, 1.3, .13], [5.0, .92, 1.25, .085], [5.75, 1.08, 1.2, .015]];
      const py = hull(pr, 40, 32, 4); for (const z of [-ZC, ZC]) put(z > 0 ? py : py.clone(), M.pyl || (M.pyl = std({ color: '#aab2b9', roughness: .36, metalness: .15 }))).position.z = z;

      /* basit motor: sağda her zaman, solda yalnız uzaktan bakışta (ayrıntılı motor o sırada çizilmez) */
      this.eg = [this.engine(ZC, put, bl, env), this.engine(-ZC, put, bl, env)]; this.eg[1].G.visible = false;
      this.gear(M, bl); this.lights(R);
      this.cams = [
        { id: 'chase', name: 'Takip', p: [40, 9.5, 22], t: [4.5, 1.6, -4.4], min: 14, max: 85 }, { id: 'side', name: 'Yandan', p: [1.5, 2.6, 55], t: [5.4, 3.2, -4.8], min: 14, max: 85 },
        { id: 'window', name: 'Kanat', p: [-4.7, 2.52, -3.36], t: [1.2, .98, .8], min: .5, max: 8 }, { id: 'engine', name: 'Motor', p: [-4.1, 1.0, 4.3], t: [.7, .12, 0], min: .5, max: 11 },
        { id: 'gear', name: 'İniş takımı', p: [10.6, -.75, 3.1], t: [5.2, -.35, -2.6], min: 1, max: 16 }, { id: 'tail', name: 'Kuyruk', p: [25.2, 11.9, -4.83], t: [-4, 1.2, -4.83], min: 4, max: 60 }];
    }

    engine(z, put, bl, env) {
      const G = new THREE.Group(); G.position.z = z; this.group.add(G); const M = this.M, P = new Parts(M.paint), T = new Parts(M.metal), D = new Parts(M.dark), rv = (p, o) => revolve(p, Object.assign({ seg: 56, closed: true }, o)), nac = '#b1b5b9';
      T.add(rv([[-1.03, .8], [-1.045, .815], [-1.04, .84], [-1.0, .872], [-.9, .905], [-.88, .9], [-.88, .77], [-.94, .775], [-1.0, .785]]), '#d5dade');
      P.add(rv([[-.878, .77], [-.6, .762], [-.16, .782], [-.16, 1.0], [-.4, .985], [-.7, .945], [-.878, .903]]), nac).add(rv([[-.155, .955], [.3, 1.005], [.9, .985], [1.0, .985], [1.0, 1.0], [.9, 1.012], [.3, 1.025], [-.155, 1.002]]), nac);
      D.add(rv([[-.16, .782], [1.0, .84], [1.0, .86], [-.16, .8]]), '#565e65').add(rv([[1.0, .9], [1.34, .9], [1.34, .93], [1.0, .93]]), '#3a4046').add(rv([[.5, .3], [.52, .3], [.52, .8], [.5, .8]]), '#23272b'); // fan arkası karanlık
      P.add(rv([[.4, .46], [1.2, .57], [1.8, .62], [2.27, .61], [2.62, .56], [2.62, .54], [1.8, .58], [.4, .44]]), '#8f979e'); T.add(rv([[2.6, .55], [2.95, .43], [2.95, .415], [2.6, .52]]), '#8d8176').add(revolve([[2.4, .33], [2.75, .3], [3.1, .17], [3.36, .004]], { seg: 36 }), '#7d7268'); D.add(rv([[2.5, .3], [2.52, .3], [2.52, .54], [2.5, .54]]), '#1b1715');
      for (const q of [P, T, D]) bl(q, G);
      const tr = put(rv([[1.005, .87], [1.8, .862], [2.27, .808], [2.275, .815], [2.1, .87], [1.8, .925], [1.4, .975], [1.005, .998]]), M.nac || (M.nac = M.pyl), G);
      const F = new THREE.Group(); G.add(F); const fb = new Parts(M.metal), sp = []; for (let i = 0; i <= 12; i++) { const t = i / 12; sp.push([-.36 + .36 * t, .245 * Math.pow(t, .62) + .0005]); }
      const one = grid(6, 6, (u, v) => { const r = lerp(.24, .776, u), c = lerp(.235, .33, Math.sin(u * 2.1) * .9), a = lerp(14, 63, u ** .8) * RAD, t = v - .5, y = .1 * (1 - 4 * t * t) * c; return { p: [.1 + t * c * Math.cos(a) - y * Math.sin(a) - .03 * Math.sin(u * 3), r, t * c * Math.sin(a) + y * Math.cos(a)] }; }, {}); for (let i = 0; i < 24; i++) { const g = one.clone().rotateX(i / 24 * TAU); fb.add(g, '#a9b1b8'); }
      M.fan = M.fan || std2(M.metal); fb.mat = M.fan; bl(fb, F); const S = new Parts(M.paint); S.add(revolve(sp, { seg: 40 }), '#2b3033'); S.add(grid(30, 1, (u, v) => { const t = .1 + .8 * u, r = .245 * Math.pow(t, .62) + .004, a = u * 4.6 + v * (.34 - .2 * u); return { p: [-.362 + .36 * t, r * Math.cos(a), r * Math.sin(a)] }; }, { flip: 1 }), '#f4f4ee'); S.mat.side = THREE.FrontSide; bl(S, F);
      return { G, F, tr };
    }

    /* iniş takımı: ana ikili içe, burun öne toplanır */
    gear(M, bl) {
      const leg = (px, py, pz, ax) => { const G = new THREE.Group(), L = new THREE.Group(), K = new THREE.Group(); G.position.set(px, py, pz); this.group.add(G); G.add(L); L.add(K); return { G, L, K, ax, wh: [], y: 0 }; }, tire = (r, w, rh) => [[-w / 2, rh], [-w / 2, r * .86], [-w * .43, r * .955], [-w * .26, r * .995], [w * .26, r * .995], [w * .43, r * .955], [w / 2, r * .86], [w / 2, rh]];
      const wheel = (g, r, w, x, y, z) => { const W = new THREE.Group(); W.position.set(x, y, z); g.add(W); const D = new Parts(M.dark), T = new Parts(M.metal), turn = q => q.rotateY(-Math.PI / 2); D.add(turn(revolve(tire(r, w, r * .5), { closed: true, seg: 40 })), '#17191b'); T.add(turn(revolve([[-w * .4, .02], [-w * .4, r * .2], [-w * .26, r * .3], [-w * .3, r * .47], [-w * .44, r * .52], [w * .44, r * .52], [w * .3, r * .47], [w * .26, r * .3], [w * .4, r * .2], [w * .4, .02]], { closed: true, seg: 32 })), '#c4cacf'); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; for (const s of [-1, 1]) D.add(new THREE.CylinderGeometry(r * .055, r * .055, .012, 8).rotateX(Math.PI / 2).translate(r * .385 * Math.cos(a), r * .385 * Math.sin(a), s * w * .285), '#2a2f34'); } for (const s of [-1, 1]) D.add(new THREE.BoxGeometry(r * .3, .012, .004).translate(r * .72, 0, s * (w / 2 + .001)), '#6b7278'); bl(D, W); bl(T, W); return W; };
      this.legs = []; const st = '#cfd4d8', wh = '#dfe3e6';
      for (const s of [1, -1]) { // ana takım: bacak, yan destek, makas, çift teker, dış kapak
        const q = leg(GEAR, .62, s * 2.86, 'x'), y1 = -1.555, T = new Parts(M.paint), m = new Parts(M.metal); q.s = s; q.up = 88 * s; T.add(Geo.cyl(V(0, .1, 0), V(0, -.92, 0), .115, .105, 18), wh).add(Geo.cyl(V(0, -.18, 0), V(.02, .12, -s * 1.15), .05, .05, 10), wh).add(Geo.cyl(V(0, -.62, 0), V(-.5, .1, 0), .045, .045, 10), wh).add(Geo.box(0, -.93, 0, .27, .1, .25), wh); T.add(Geo.box(0, -.35, s * .22, .74, 1.0, .035).rotateX(-s * .03), '#8d99a5').add(Geo.cyl(V(.1, -.3, 0), V(.1, -.92, 0), .014, .014, 6), '#3a3f45');
        const k = new Parts(M.metal); k.add(Geo.cyl(V(0, -.8, 0), V(0, y1, 0), .075, .075, 16), '#e4e8eb').add(Geo.cyl(V(0, y1, -.5), V(0, y1, .5), .07, .07, 14), st).add(Geo.box(.15, y1 + .22, 0, .05, .34, .16).rotateZ(.0), st).add(Geo.box(.17, y1 + .5, 0, .05, .3, .13), st); bl(T, q.L); bl(k, q.K); q.wh.push(wheel(q.K, .565, .4, 0, y1, .43), wheel(q.K, .565, .4, 0, y1, -.43)); q.r = .565; this.legs.push(q); void m;
      }
      { const q = leg(-9.9, .05, 0, 'z'), y1 = -1.205, T = new Parts(M.paint), k = new Parts(M.metal); q.up = -92; q.s = 0; T.add(Geo.cyl(V(0, .1, 0), V(0, -.72, 0), .075, .07, 16), wh).add(Geo.cyl(V(0, -.55, 0), V(-.62, .08, 0), .035, .035, 10), wh).add(Geo.box(0, -.6, 0, .16, .12, .3), wh); k.add(Geo.cyl(V(0, -.6, 0), V(0, y1, 0), .048, .048, 14), '#e4e8eb').add(Geo.cyl(V(0, y1, -.2), V(0, y1, .2), .045, .045, 12), st).add(Geo.box(.1, y1 + .26, 0, .035, .34, .1), st); bl(T, q.L); bl(k, q.K); q.wh.push(wheel(q.K, .345, .2, 0, y1, .19), wheel(q.K, .345, .2, 0, y1, -.19)); q.r = .345; q.lz = 1; this.legs.push(q); }
      // burun kapakları açıkken aşağı sarkar
      const D = new Parts(M.paint); for (const s of [1, -1]) D.add(Geo.box(-9.55, -.27, s * .34, 1.05, .34, .018), '#8d99a5'); this.nd = bl(D);
    }

    /* seyrüsefer, çarpışma, flaş ve iniş ışıkları: tek nokta bulutu; boyutu uzaklıkla ölçeklenir */
    lights(R) {
      const wt = wlet(.45), L = [ // [x,y,z (grup), renk, yarıçap m, tür] tür: 0 sürekli, 1 çakar kırmızı, 2 flaş, 3 iniş (öne), 4 taksi
        [wt.le + .1, wt.y, wt.z, '#ff2a18', .32, 0], [wt.le + .1, wt.y, -wt.z, '#18ff58', .32, 0], [24.9, 11.0, 0, '#fff4e0', .2, 0], [3.0, YC + 2.02, 0, '#ff2412', .55, 1], [3.0, -.36, 0, '#ff2412', .55, 1], [wt.le + .3, wt.y, wt.z, '#ffffff', 1.1, 2], [wt.le + .3, wt.y, -wt.z, '#ffffff', 1.1, 2], [24.2, YC + 1.3, 0, '#ffffff', .8, 2],
        [.12, .98, 2.02, '#fff3dc', .95, 3], [.12, .98, -2.02, '#fff3dc', .95, 3], [.3, .72, 2.1, '#fff3dc', .7, 3], [.3, .72, -2.1, '#fff3dc', .7, 3], [-10.05, -.55, 0, '#fff3dc', .5, 4]];
      const n = L.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), a = new Float32Array(n * 2), C = new THREE.Color(); L.forEach((l, i) => { p.set(l.slice(0, 3), i * 3); C.set(l[3]); c.set([C.r, C.g, C.b], i * 3); a.set([l[4], l[5]], i * 2); });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('col', new THREE.BufferAttribute(c, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 2)); this.lu = { h: { value: 800 }, k: { value: new THREE.Vector4() }, n: { value: 0 }, f: FD };
      const m = new THREE.ShaderMaterial({ uniforms: this.lu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec3 col;attribute vec2 a;uniform float h,n;uniform vec4 k;varying vec3 c;void main(){vec4 q=modelViewMatrix*vec4(position,1.);vec3 w=normalize(cameraPosition-(modelMatrix*vec4(position,1.)).xyz);float d=-q.z,i=a.y<.5?1.:a.y<1.5?k.x:a.y<2.5?k.y:a.y<3.5?k.z*(.05+.95*smoothstep(.15,.95,-w.x)):k.w*smoothstep(.1,.9,-w.x);
        float s=max(a.x*h/d,5.*step(.01,i));gl_PointSize=min(s*(.6+.4*i),420.)*step(.01,i);c=col*i*mix(.55,1.6,n);q.xyz*=1.-min(.3,.25/d);gl_Position=projectionMatrix*q;}`, fragmentShader: 'varying vec3 c;uniform float f;void main(){float r=length(gl_PointCoord-.5)*2.;float g=exp(-r*r*38.)*3.+exp(-r*r*7.)*.45+exp(-r*4.)*.12;g*=smoothstep(1.,.7,r);gl_FragColor=vec4(c*g*(1.-f),1.);}' });
      const me = this.lp = new THREE.Points(g, m); me.frustumCulled = false; me.renderOrder = 5; me.onBeforeRender = (r, s, cam) => { this.lu.h.value = r.getDrawingBufferSize(this._sz || (this._sz = new THREE.Vector2())).y / Math.tan(cam.fov * Math.PI / 360) / 2; }; this.group.add(me);
    }

    /* cam: uzak bakışta ayrıntılı motor yerine basit motor çizilir */
    update(w, e, dt, cam) {
      const E = this.eng, on = !!(w && w.on); if (cam) { if (!this.far0) this.far0 = cam.far; const f = on ? 260 : this.far0; if (cam.far !== f) { cam.far = f; cam.updateProjectionMatrix(); } } /* hücrede eski uzak düzlem: görüntü bire bir aynı kalır */ this.fade += clamp((on && E.explode < .02 ? 0 : 1) - this.fade, -dt / .45, dt / .3); if (!on) this.fade = 1; const vis = on && this.fade < .995; this.group.visible = vis; FD.value = clamp(this.fade, 0, 1);
      if (!vis) { if (this.far) { this.far = false; this._lod(); } if (!E.root.visible) E.root.visible = true; return; } E.pylon.visible = false; this.t += dt;
      const W = this.w || (this.w = {}); for (const k of ['flap', 'spoiler', 'gear', 'rev2']) W[k] = clamp(+w[k] || 0, 0, 1); if (w.gear == null) W.gear = 1;
      if (cam) { const d = Math.hypot(cam.position.x - .9, cam.position.y, cam.position.z), f = d > (this.far ? 13.5 : 15.5) && !E.thermal && E.explode < .02; if (f !== this.far) { this.far = f; this._lod(); } }
      // hareketli yüzeyler
      const A = this._m || (this._m = [new THREE.Matrix4(), new THREE.Matrix4()]); for (const q of this.mov) { const [an, dx, dy] = q.f(W), s = an.toFixed(4); if (q.k === s) continue; q.k = s; q.G.matrix.makeTranslation(q.a.x + dx, q.a.y + dy, q.a.z).multiply(A[0].makeRotationAxis(q.ax, an)).multiply(A[1].makeTranslation(-q.a.x, -q.a.y, -q.a.z)); q.G.matrixWorldNeedsUpdate = true; }
      // iniş takımı
      const air = sm(.05, .8, +w.agl || 0), v = +w.v || 0; this.nd.visible = W.gear > .02; for (const q of this.legs) { q.G.visible = W.gear > .015; const a = (1 - W.gear) * q.up * RAD; if (q.lz) q.G.rotation.z = a; else q.G.rotation.x = a; q.K.position.y = -.24 * air * W.gear; const st = Math.min(v * dt / q.r, .55) * (1 - air); q.w = ((q.w || 0) + st) % TAU; for (const h of q.wh) h.rotation.z = q.w; }
      // fanlar: ağır çekim oranı ayrıntılı motorla aynı
      const sp = (n, a) => (a + Math.min((+n || 0) * JetPhysics.N1RPM / 60 * TAU * E.ks * dt, .34)) % TAU; /* uzaktan: kare başına 1,3 kanat adımı, göz ileri dönüş görür */ this.a2 = sp(w.n12, this.a2); this.a1 = sp(e.n1, this.a1); this.eg[0].F.rotation.x = -this.a2; this.eg[1].F.rotation.x = -this.a1; this.eg[0].tr.position.x = .34 * W.rev2; this.eg[1].tr.position.x = .34 * (e.rev || 0);
      // ışıklar
      const L = w.lights !== false, t = STILL ? .7 : this.t, bl = STILL ? () => 0 : (p, o) => Math.exp(-(((t + o) % p) / .055)), ni = { gece: 1, aksam: .55, safak: .5 }[w.tod] || .12; this.lu.n.value = ni; this.M.cab.emissiveIntensity = Math.max(0, ni - .4) * .95; this.lu.k.value.set(L ? sm(.0, 1, .5 + .5 * Math.sin(t * 5.6)) ** 3 : 0, L && w.place !== 'apron' && w.place !== 'taxi' ? Math.max(bl(1.25, 0), bl(1.25, 1.09)) : 0, L && w.place !== 'apron' && w.place !== 'taxi' && (w.alt == null || w.alt < 3300) ? 1 : 0, L && W.gear > .9 && w.place !== 'apron' ? 1 : 0); this.lp.visible = L;
    }
    _lod() { const E = this.eng; E.root.visible = !this.far; this.eg[1].G.visible = this.far; for (const m of this.meshes) m.castShadow = this.far; }
  }
  const std2 = m => { const q = wear(m.clone()); q.side = THREE.DoubleSide; q.roughness = .35; return q; };
  window.JetPlane = { Aircraft, ZC, GEAR, NOSE };
})();
