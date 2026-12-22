/* 3D motor geometrisi. Eksen: +x arkaya, y yukarı, z izleyiciye. Açı φ: 0 = üst, 90° = izleyici tarafı.
   Bütün parçalar profil/kanat tanımlarından üretilir; dışarıdan model yüklenmez. */
(function () {
  'use strict';
  const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = JetPhysics.clamp;
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  /* Gaz yolu: [x, iç yarıçap, dış yarıçap] */
  const CORE = [[-1.7, 0, .5], [-1.05, 0, .475], [-.36, 0, .455], [-.1, .19, .458], [0, .245, .463], [.22, .3, .468], [.33, .345, .468], [.42, .36, .466], [.66, .365, .455], [.8, .3, .41], [.95, .225, .345], [1.02, .215, .335], [1.5, .275, .318], [1.56, .283, .316], [1.63, .252, .368], [1.8, .262, .362], [1.87, .305, .36], [1.98, .31, .365], [2.06, .325, .385], [2.12, .33, .42], [2.5, .345, .545], [2.62, .335, .54], [2.95, .3, .43], [3.2, .12, .42], [3.35, .0, .42], [5.2, 0, .5]];
  const BYP = [[-1.7, .5, .92], [-1.05, .475, .79], [-.8, .465, .755], [-.1, .46, .782], [.02, .463, .786], [.34, .485, .786], [.75, .52, .8], [1.2, .575, .86], [1.8, .625, .86], [2.27, .62, .807], [2.95, .5, .77], [5.2, .5, .9]];
  function path(tab, x) {
    let i = 0; while (i < tab.length - 2 && x > tab[i + 1][0]) i++;
    const a = tab[i], b = tab[i + 1], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }

  /* Profili x ekseni etrafında döndürür. pts: [[x,r],…]. closed ise kesit yüzeylerine kapak konur. */
  function revolve(pts, o) {
    o = o || {}; const p0 = o.p0 || 0, p1 = o.p1 == null ? TAU : o.p1, seg = Math.max(3, Math.round((o.seg || 96) * (p1 - p0) / TAU)), closed = !!o.closed;
    const n = pts.length, E = closed ? n : n - 1, pos = [], nor = [], uv = [], idx = [];
    const en = []; for (let i = 0; i < E; i++) { const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dx, dr) || 1; en.push([-dr / l, dx / l]); }
    let area = 0; if (closed) for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const flip = closed ? (area > 0 ? -1 : 1) : (o.flip ? -1 : 1);
    const vn = (i, e) => { const a = en[e], j = closed ? (i === e ? (e - 1 + E) % E : (e + 1) % E) : (i === e ? e - 1 : e + 1), b = en[j]; if (!b) return a; if (a[0] * b[0] + a[1] * b[1] < .82) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
    let len = 0;
    for (let e = 0; e < E; e++) {
      const a = pts[e], b = pts[(e + 1) % n], na = vn(e, e), nb = vn(e + 1, e), base = pos.length / 3, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let s = 0; s <= seg; s++) {
        const p = p0 + (p1 - p0) * s / seg, c = Math.cos(p), d = Math.sin(p);
        pos.push(a[0], a[1] * c, a[1] * d, b[0], b[1] * c, b[1] * d);
        nor.push(na[0] * flip, na[1] * c * flip, na[1] * d * flip, nb[0] * flip, nb[1] * c * flip, nb[1] * d * flip);
        uv.push(p / TAU, len, p / TAU, len + L);
        if (s < seg) { const q = base + s * 2; if (flip > 0) idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); else idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
      len += L;
    }
    const g = new THREE.BufferGeometry();
    const body = idx.length;
    if (closed && p1 - p0 < TAU - 1e-4) { // kesit yüzeyleri
      const tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
      for (const p of [p0, p1]) {
        const c = Math.cos(p), d = Math.sin(p), base = pos.length / 3, sgn = p === p0 ? 1 : -1;
        for (const q of pts) { pos.push(q[0], q[1] * c, q[1] * d); nor.push(0, d * sgn, -c * sgn); uv.push(0, 0); }
        for (const t of tris) idx.push(base + t[0], base + t[1], base + t[2]);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.addGroup(0, body, 0); if (idx.length > body) g.addGroup(body, idx.length - body, 1);
    return g;
  }

  /* Burulmalı, kamburlu kanat. Açıklık +y yönünde, kök x=0'da. */
  function blade(o) {
    const ns = o.ns || 3, nc = o.nc || 6, pos = [], uv = [], idx = [], ring = 2 * nc;
    for (let j = 0; j <= ns; j++) {
      const s = j / ns, r = lerp(o.r0, o.r1, s), c = lerp(o.c0, o.c1, o.belly ? s + .55 * Math.sin(Math.PI * s) * .6 : s), st = lerp(o.s0, o.s1, Math.pow(s, .8)) * Math.PI / 180;
      const th = lerp(o.t0 || .1, o.t1 || .06, s), cam = lerp(o.k0 || .08, o.k1 == null ? (o.k0 || .08) : o.k1, s), sx = o.sweep ? o.sweep(s) : 0, cs = Math.cos(st), sn = Math.sin(st);
      for (let i = 0; i < ring; i++) {
        const up = i <= nc, t = up ? i / nc : (ring - i) / nc, a = (t - .5) * c, y = 4 * cam * t * (1 - t) * c, h = th * c * .5 * Math.sqrt(t) * (1 - t) / .385 + .0004;
        const b = y + (up ? h : -h); pos.push(sx + a * cs - b * sn, r, a * sn + b * cs); uv.push(t, s);
      }
      if (j < ns) for (let i = 0; i < ring; i++) { const a = j * ring + i, b = j * ring + (i + 1) % ring; idx.push(a, b, a + ring, b, b + ring, a + ring); }
    }
    const top = ns * ring; for (let i = 1; i < nc; i++) { const u0 = top + i, u1 = top + i + 1, l0 = top + (ring - i) % ring, l1 = top + ring - i - 1; if (i < nc - 1) idx.push(u0, u1, l0, u1, l1, l0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  // font: yazı içeren dokular, web yazı tipi yüklenince yeniden çizilir
  function canvasTex(w, h, draw, rep, font) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (font && document.fonts && document.fonts.load) document.fonts.load('700 40px "Barlow Semi Condensed"').then(f => { if (f.length) { draw(c.getContext('2d'), w, h); t.needsUpdate = true; } }).catch(() => { }); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; return t; }

  // Sıcaklık → renk (K). Akış ve termal görünüm aynı ölçeği kullanır.
  const HEAT = [[220, '#2456a8'], [300, '#4aa3d8'], [420, '#a9dbe0'], [650, '#f0e2b0'], [900, '#f4a93c'], [1200, '#e4572e'], [1550, '#c2182f'], [2100, '#ffe9d2']].map(([t, c]) => [t, new THREE.Color(c).convertSRGBToLinear()]);
  function heat(T, out) { out = out || new THREE.Color(); let i = 0; while (i < HEAT.length - 2 && T > HEAT[i + 1][0]) i++; const a = HEAT[i], b = HEAT[i + 1]; return out.copy(a[1]).lerp(b[1], clamp((T - a[0]) / (b[0] - a[0]), 0, 1)); }
  // Akkor metal ışıması
  function glow(T, out) { const t = clamp((T - 760) / 800, 0, 1); return out.setRGB(1.5 * t * t + .1 * t, .42 * t * t * t, .06 * t ** 5); }

  /* Sabit donanım için küçük geometri üreticileri */
  const UP = new THREE.Vector3(0, 1, 0), pol = (x, r, d) => { const a = d * Math.PI / 180; return new THREE.Vector3(x, r * Math.cos(a), r * Math.sin(a)); };
  const Geo = {
    box: (x, y, z, a, b, c) => new THREE.BoxGeometry(a, b, c).translate(x, y, z),
    cyl(A, B, r, r2, n) { const d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2 == null ? r : r2, r, d.length(), n || 10); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); },
    tube(pts, r, n, k, f) { // f(u): yarıçap çarpanı (körük)
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n, r, k, false); if (!f) return g;
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const q = r * (f(U.getX(i)) - 1); P.setXYZ(i, P.getX(i) + N.getX(i) * q, P.getY(i) + N.getY(i) * q, P.getZ(i) + N.getZ(i) * q); } g.computeVertexNormals(); return g;
    },
    nozzle(P, T, a, to) { const d = to.clone().sub(a).normalize(), q = k => a.clone().addScaledVector(d, k); P.add(new THREE.SphereGeometry(.036, 12, 8).translate(a.x, a.y, a.z), '#86160f'); T.add(Geo.cyl(q(.025), q(.08), .02, .02, 12), '#c9a227'); T.add(Geo.cyl(q(.08), q(.155), .02, .046, 14), '#c8cfcf'); }, // yangın söndürme nozulu
    ring: (x, y, z, R, r, ax) => { const g = new THREE.TorusGeometry(R, r, 8, 28); if (ax === 'x') g.rotateY(Math.PI / 2); if (ax === 'y') g.rotateX(Math.PI / 2); return g.translate(x, y, z); }
  };
  /* [geometri, renk, etiket] listesini tek geometride birleştirir; renkler köşe rengi olur */
  function fuse(list) {
    let nv = 0, ni = 0; for (const [g] of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3), I = new Uint32Array(ni), rg = [], c = new THREE.Color(); let v = 0, i = 0;
    for (const [g, col, tag] of list) {
      if (!g.attributes.normal) g.computeVertexNormals(); const a = g.attributes, n = a.position.count, k = g.index ? g.index.count : n; P.set(a.position.array, v * 3); N.set(a.normal.array, v * 3); if (a.uv) U.set(a.uv.array, v * 2); c.set(col || '#ffffff');
      for (let j = 0; j < n; j++) { C[(v + j) * 3] = c.r; C[(v + j) * 3 + 1] = c.g; C[(v + j) * 3 + 2] = c.b; } for (let j = 0; j < k; j++) I[i + j] = v + (g.index ? g.index.array[j] : j); rg.push([i, k, tag]); v += n; i += k; g.dispose();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return { g, rg };
  }
  /* Aynı malzemeli sabit parçalar tek çizimde. Etiket p: açı (°, kesit açınca gizlenir), n: 1 yalnız kaporta varken, 0 yalnız kaporta yokken */
  class Parts {
    constructor(mat) { this.mat = mat; this.l = []; }
    add(g, col, tag) { this.l.push([g, col, tag]); return this; }
    build(parent, shadow) { const { g, rg } = fuse(this.l); this.l = null; this.rg = rg; this.all = g.index.array.slice(); this.tagged = rg.some(r => r[2]); this.me = new THREE.Mesh(g, this.mat); this.me.castShadow = !!shadow; this.me.receiveShadow = true; parent.add(this.me); return this.me; }
    show(inside, nac) { if (!this.tagged) return; const g = this.me.geometry, a = g.index.array; let k = 0; for (const [s, n, t] of this.rg) { if (t && ((t.p != null && !inside(t.p * Math.PI / 180)) || (t.n != null && !!t.n !== nac))) continue; a.set(this.all.subarray(s, s + n), k); k += n; } g.index.needsUpdate = true; g.setDrawRange(0, k); }
  }

  class Engine3D {
    constructor(scene, env) {
      this.root = new THREE.Group(); scene.add(this.root); this.env = env;
      this.mods = {}; this.shells = []; this.vanes = []; this.rot = []; this.mats = []; this.pick = []; this.fixed = []; this.cutters = [];
      this.cut = 0; this.explode = 0; this.nacelle = true; this.thermal = false; this.spins = []; this.fdt = .016; this.ks = 1 / 400; this.hl = null; this.hlT = 0;
      for (const [k, dx] of [['inlet', -1.5], ['fan', -.95], ['booster', -.42], ['hpc', 0], ['comb', .42], ['hpt', .78], ['lpt', 1.2], ['exh', 1.75], ['cowl', 0], ['ext', 0], ['shaft', 0]]) { const g = new THREE.Group(); g.userData.dx = dx; this.root.add(g); this.mods[k] = g; }
      this.cutMat = new THREE.MeshStandardMaterial({ color: '#8f0f09', roughness: .75, metalness: 0, envMap: env, envMapIntensity: .3, side: THREE.DoubleSide });
      this.build(); this.setCut(150);
    }
    mat(part, color, o) { // o.x: istasyon konumu (termal renk için), o.hot: metalin gaz sıcaklığına yakınlığı
      o = o || {}; const m = new THREE.MeshStandardMaterial({ color, metalness: o.m == null ? .85 : o.m, roughness: o.r == null ? .38 : o.r, envMap: this.env, envMapIntensity: o.e == null ? 1 : o.e, side: o.ds ? THREE.DoubleSide : THREE.FrontSide, map: o.map || null, transparent: !!o.tr, opacity: o.op == null ? 1 : o.op });
      m.userData = { part, x: o.x, hot: o.hot || 0, base: m.color.clone(), b: !!o.b, mm: m.metalness }; const d = o.d || (o.b ? 'blade' : o.map ? null : m.metalness > .25 ? 'case' : null); if (d) JetDetail(m, d, o.f); if (o.q) m.userData.q.value.set(...o.q); this.mats.push(m); return m;
    }
    shell(mod, part, pts, mat, o) { // kesilebilir gövde
      const me = new THREE.Mesh(new THREE.BufferGeometry(), [mat, this.cutMat]); me.castShadow = me.receiveShadow = true; me.userData.part = part; this.mods[mod].add(me);
      const s = { me, pts, o: Object.assign({ closed: true, seg: 96 }, o) }; this.shells.push(s); this.pick.push(me); return me;
    }
    solid(parent, part, pts, mat, o) { const me = new THREE.Mesh(revolve(pts, Object.assign({ closed: true, seg: 64 }, o)), mat); me.castShadow = me.receiveShadow = true; me.userData.part = part; parent.add(me); this.pick.push(me); return me; }
    signMat() { // küçük tabelalar tek dokuda: her satır bir yazı
      const S = this.signs = [['YÜK HÜCRESİ', '#15191a', '#f1efe4'], ['YAKIT', '#c9a227', '#15191a'], ['MARŞ HAVASI', '#c9cdd1', '#15191a'], ['YANGIN SÖNDÜRME', '#a3160f', '#ffffff'], ['YAĞ SERVİSİ', '#c9a227', '#15191a'], ['ÖLÇÜM KUTUSU', '#d6d9dc', '#15191a'], ['KONTROL ODASI', '#15191a', '#dfe6ec']];
      const t = canvasTex(512, 512, (g, w) => { S.forEach(([x, b, f], i) => { g.fillStyle = b; g.fillRect(0, i * 64, w, 64); g.fillStyle = f; g.font = '700 48px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(x, 160, i * 64 + 34, 296); }); }, null, 1); return this.signM = new THREE.MeshStandardMaterial({ map: t, roughness: .5, envMapIntensity: .5 });
    }
    sign(i, w, h) { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, u.getX(k) * 5 / 8, 1 - (i + 1 - u.getY(k)) / 8); return g; }
    row(parent, part, geo, n, x, mat, o) { // kanat sırası
      o = o || {}; const im = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), R = new THREE.Matrix4(); im.castShadow = im.receiveShadow = !o.ns; im.userData.part = part; im.frustumCulled = false;
      const list = []; for (let i = 0; i < n; i++) { const p = (i + (o.off || 0)) / n * TAU; M.makeRotationX(p).setPosition(x, 0, 0); list.push([p, M.clone()]); im.setMatrixAt(i, M); }
      parent.add(im); this.pick.push(im); if (o.stator) this.vanes.push({ im, list }); return im;
    }
    rotor(mod, spool, k, ax) { const g = new THREE.Group(); this.mods[mod].add(g); this.rot.push({ g, spool, k: k || 1, ax: ax || 'x', a: 0 }); return g; } // k: mile göre hız oranı
    disc(parent, part, x, w, rb, rr, mat, n) { // delik – ince ağ – jant; n: hafifletme deliği sayısı
      const web = w * .28, rm = lerp(rb, rr, .3), rt = lerp(rb, rr, .82); if (n) mat.userData.q.value.set(n, lerp(rb, rr, .58), (rr - rb) * .085, 0);
      return this.solid(parent, part, [[x - w * .7, rb], [x + w * .7, rb], [x + w * .6, rm], [x + web, lerp(rm, rt, .4)], [x + web, rt], [x + w * .55, rr - .006], [x + w * .55, rr], [x - w * .55, rr], [x - w * .55, rr - .006], [x - web, rt], [x - web, lerp(rm, rt, .4)], [x - w * .6, rm]], mat);
    }
    /* Döner kanat sırası: kanatlar arası hafif ton farkı, boya işaretli iki kanat ve hız artınca kanatların yerini alan bulanık tambur.
       prof: tamburun [x farkı, yarıçap] profili, op: en yüksek örtücülük */
    spinRow(parent, part, geo, n, x, mat, spool, prof, op, o, col) {
      const im = this.row(parent, part, geo, n, x, mat, o), c = new THREE.Color(), m = this.mat(part, col || '#' + mat.color.getHexString(), { x: mat.userData.x, hot: mat.userData.hot, m: .6, r: .46, e: .85, tr: 1, d: 'blur' }); m.depthWrite = false;
      for (let i = 0; i < n; i++) { const q = Math.sin(i * 127.1 + x * 311.7) * 43758.5453, t = .88 + .2 * (q - Math.floor(q)) + (i === 0 ? 2 : i === Math.round(n * .38) ? 4 : 0); im.setColorAt(i, c.setRGB(t, t, t)); }
      const r = prof.map(p => p[1]); m.userData.q.value.set(Math.min(...r), Math.max(...r), (this.spins.length * .23) % 1, 0); const sh = new THREE.Mesh(revolve(prof, { seg: 72 }), m); sh.position.x = x; sh.visible = false; sh.userData.part = part; parent.add(sh); this.pick.push(sh);
      this.spins.push({ im, sh, n, spool, f: mat.userData.fade, op, cs: im.castShadow }); return im;
    }

    build() {
      const M = this.mods, ti = '#a7adb4', steel = '#8d9298', dark = '#4b5157', nick = '#a2917c', hotm = '#7d6c60';
      const wrap = (f, x0, x1, t, n) => { const a = [], b = []; for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), r = f(x); a.push([x, r]); b.unshift([x, r + (typeof t === 'function' ? t(x) : t)]); } return a.concat(b); };
      const co = x => path(CORE, x)[1], ci = x => path(CORE, x)[0], bo = x => path(BYP, x)[1], bi = x => path(BYP, x)[0];

      /* ---- kaporta ---- */
      const paint = '#b1b5b9', mNac = this.mat('nacelle', paint, { m: .05, r: .3, e: .8, d: 'nac' }), mLip = this.mat('nacelle', '#d5dade', { m: 1, r: .13, e: 1.15, d: 'lip' }), mAc = this.mat('nacelle', '#8f979a', { m: .3, r: .6 });
      this.shell('inlet', 'nacelle', [[-1.03, .8], [-1.045, .815], [-1.04, .84], [-1.0, .872], [-.9, .905], [-.88, .9], [-.88, .77], [-.94, .775], [-1.0, .785]], mLip, { seg: 128 });
      this.shell('inlet', 'nacelle', [[-.878, .77], [-.8, .758], [-.6, .762], [-.3, .776], [-.16, .782], [-.16, 1.0], [-.4, .985], [-.7, .945], [-.878, .903]], mNac, { seg: 128 });
      const fanCowl = this.shell('cowl', 'nacelle', [[-.155, .955], [.3, 1.005], [.9, .99], [1.0, .985], [1.0, 1.0], [.9, 1.012], [.3, 1.025], [-.155, 1.002]], mNac, { seg: 128 });
      this.trans = this.shell('cowl', 'reverser', [[1.005, .87], [1.2, .862], [1.8, .862], [2.27, .808], [2.275, .815], [2.1, .87], [1.8, .925], [1.4, .975], [1.005, .998]], mNac, { seg: 128 });
      const casTex = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#1e2124'; g.fillRect(0, 0, w, h); g.fillStyle = '#cfd2d5'; for (let i = 0; i < 64; i++) g.fillRect(i * 16, 0, 4, h); for (let j = 0; j < 9; j++) g.fillRect(0, j * 15, w, 5); });
      this.casc = this.shell('cowl', 'reverser', [[1.0, .9], [1.34, .9], [1.34, .93], [1.0, .93]], this.mat('reverser', '#ffffff', { m: .6, r: .5, map: casTex }), { seg: 96 });

      /* ---- fan ---- */
      const mFan = this.mat('fan', '#c3c9ce', { x: .05, r: .26, m: .95, ds: 1, d: 'fan', e: 1.2, f: 1 }), mCase = this.mat('fan', '#6d767a', { r: .5, x: .1 });
      this.shell('fan', 'fan', [[-.15, .785], [-.02, .79], [.22, .79], [.5, .792], [.98, .835], [.98, .87], [.9, .87], [.9, .855], [.5, .82], [.26, .82], [.26, .838], [.22, .838], [.2, .826], [-.02, .826], [-.05, .838], [-.1, .838], [-.1, .85], [-.15, .85]], mCase, { seg: 128 });
      this.shell('fan', 'fan', [[-.04, .7865], [.24, .7865], [.24, .7895], [-.04, .7895]], this.mat('fan', '#a6a7a8', { m: 0, r: .9 }), { seg: 96 });
      const F = this.fanRotor = this.rotor('fan', 1); this.fanA = this.rot[this.rot.length - 1]; this.gh = 0;
      const spin = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#2b3033'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f4f4ee'; g.lineCap = 'round'; for (let k = -1; k < 2; k++) { g.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60; g.lineWidth = 26; const X = (t * .85 + k) * w, Y = h - (.16 + .62 * t) * h; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); } });
      const sp = []; for (let i = 0; i <= 18; i++) { const t = i / 18; sp.push([-.36 + .36 * t, .245 * Math.pow(t, .62) + .0005]); }
      let L = 0; for (let i = 1; i < sp.length; i++) L += Math.hypot(sp[i][0] - sp[i - 1][0], sp[i][1] - sp[i - 1][1]); spin.repeat.set(1, 1 / L);
      const sg = new THREE.Mesh(revolve(sp, { seg: 72, flip: false }), this.mat('fan', '#ffffff', { m: .2, r: .35, map: spin, ds: 1, d: 'spin' })); sg.userData.part = 'fan'; sg.castShadow = true; F.add(sg); this.pick.push(sg);
      this.solid(F, 'fan', [[0, .06], [.23, .06], [.23, .2], [.23, .298], [0, .245], [0, .2]], this.mat('fan', dark, { r: .5, d: 'drum' }));
      const fb = blade({ r0: .24, r1: .776, c0: .235, c1: .30, s0: 14, s1: 63, t0: .11, t1: .028, k0: .13, k1: .015, ns: 14, nc: 10, belly: 1, sweep: s => -.05 * Math.sin(s * Math.PI * .9) + .05 * s * s });
      this.fanBlades = this.spinRow(F, 'fan', fb, 24, .115, mFan, 1, [[-.112, .25], [-.135, .42], [-.105, .62], [-.045, .776], [.1, .776], [.125, .5], [.112, .3]], .8, null, '#7d848b');
      const mO = this.mat('ogv', '#99a1a6', { r: .42, x: .5, b: 1 });
      this.row(M.fan, 'ogv', blade({ r0: .505, r1: .802, c0: .13, c1: .13, s0: -14, s1: -10, t0: .1, t1: .08, k0: -.09, ns: 3, nc: 6 }), 44, .64, mO, { stator: 1 });
      this.row(M.fan, 'ogv', blade({ r0: .53, r1: .83, c0: .17, c1: .17, s0: 0, s1: 0, t0: .2, t1: .2, k0: .001, ns: 1, nc: 6 }), 12, .86, this.mat('ogv', dark, { r: .55 }), { stator: 1 });

      /* ---- booster ---- */
      const mBc = this.mat('booster', steel, { x: .5, r: .45 });
      this.shell('booster', 'booster', [[.335, .474], [.42, .468], [.66, .457], [.8, .412], [.95, .347], [1.0, .338], [1.0, .5], [.94, .565], [.75, .518], [.5, .497], [.345, .483]], mBc);
      this.shell('booster', 'booster', [[.68, .355], [.8, .296], [.95, .221], [1.0, .213], [1.0, .19], [.93, .2], [.8, .262], [.7, .315], [.68, .32]], mBc);
      this.row(M.booster, 'booster', blade({ r0: .23, r1: .355, c0: .1, c1: .1, s0: 0, s1: 0, t0: .22, t1: .22, k0: .001, ns: 1, nc: 5 }), 8, .9, mBc, { stator: 1 });
      const B = this.rotor('booster', 1);
      this.solid(B, 'booster', [[.235, .3], [.36, .35], [.67, .362], [.67, .345], [.38, .333], [.26, .285], [.235, .28]], this.mat('booster', dark, { r: .5, x: .5, d: 'drum' }));
      [.4, .5, .6].forEach((x, i) => {
        const r0 = ci(x), r1 = co(x) - .004; this.spinRow(B, 'booster', blade({ r0, r1, c0: .052, c1: .05, s0: 38, s1: 52, t0: .1, t1: .05, k0: .09, ns: 3, nc: 5 }), 62 + i * 4, x, this.mat('booster', ti, { x: .5, ds: 1, b: 1, f: 1 }), 1, [[-.02, r0], [-.017, r1], [.017, r1], [.02, r0]], .8);
        this.row(M.booster, 'booster', blade({ r0: r0 + .004, r1: r1 + .006, c0: .04, c1: .04, s0: -22, s1: -22, t0: .1, t1: .1, k0: -.1, ns: 1, nc: 5 }), 70, x + .051, mBc, { stator: 1 });
      });
      this.row(M.booster, 'booster', blade({ r0: .35, r1: .47, c0: .04, c1: .04, s0: 6, s1: 6, k0: .05, ns: 1, nc: 5 }), 54, .355, mBc, { stator: 1 });
      // VBV kapakları
      this.vbv = []; const vg = new THREE.BoxGeometry(.07, .012, .11), mV = this.mat('vbv', '#c9a227', { m: .3, r: .5 });
      for (let i = 0; i < 12; i++) { const p = (i + .5) / 12 * TAU, h = new THREE.Group(), me = new THREE.Mesh(vg, mV); me.position.set(.035, 0, 0); me.userData.part = 'vbv'; h.add(me); const o = new THREE.Group(); o.rotation.x = p; h.position.set(.8, .52, 0); o.add(h); M.booster.add(o); this.vbv.push(h); this.fixed.push([o, p]); this.pick.push(me); }

      /* ---- HPC ---- */
      const mHc = this.mat('hpc', '#7e868b', { x: 1.2, r: .5, hot: .8 }), H = this.rotor('hpc', 2);
      this.shell('hpc', 'hpc', wrap(co, 1.002, 1.52, x => .02 + (Math.abs(x - 1.27) < .02 ? .03 : 0), 26), mHc);
      this.shell('hpc', 'hpc', [[1.24, .375], [1.52, .375], [1.52, .39], [1.24, .39]], this.mat('hpc', dark, { x: 1.4, r: .6 }));
      this.vsv = [];
      for (let i = 0; i < 9; i++) {
        const x = 1.035 + i * .052, r0 = ci(x), r1 = co(x) - .002, c = lerp(.046, .026, i / 8), n = Math.round(lerp(38, 78, Math.min(1, i / 5))), sx = lerp(1.03, 1.5, i / 8);
        const m = this.mat('hpc', i < 4 ? ti : nick, { x: sx, hot: .9, b: 1, ds: 1, f: 1 }), h = c * .37; this.spinRow(H, 'hpc', blade({ r0, r1, c0: c, c1: c * .95, s0: 34, s1: 55, t0: .1, t1: .05, k0: .09, ns: 2, nc: 4 }), n, x, m, 2, [[-h, r0], [-h * .85, r1], [h * .85, r1], [h, r0]], .82, { ns: 1 });
        this.disc(H, 'hpc', x, .034, .095, r0, this.mat('hpc', i < 5 ? '#8b939a' : '#8f8478', { x: sx, hot: .75, r: .42, d: 'disc' }), 8);
        const st = this.row(M.hpc, 'vsv', blade({ r0: r0 + .003, r1: r1 + .003, c0: c * .8, c1: c * .8, s0: -28, s1: -28, k0: -.1, ns: 1, nc: 4 }), n + 8, x + .027, this.mat(i < 4 ? 'vsv' : 'hpc', i < 4 ? '#c2c7ca' : '#97897a', { x: sx, hot: .9, b: 1, ds: 1 }), { stator: 1, ns: 1 });
        if (i < 4) { // ayarlanabilir stator halkaları
          const rr = co(x + .027) + .035; this.shell('hpc', 'vsv', [[x + .02, rr + .012], [x + .036, rr + .012], [x + .036, rr + .024], [x + .02, rr + .024]], this.mat('vsv', '#b9bec1', { r: .3 }));
          const lever = new THREE.BoxGeometry(.03, .006, .008); lever.translate(-.012, 0, 0); this.row(M.hpc, 'vsv', lever.translate(0, rr + .012, 0), 40, x + .03, this.mat('vsv', '#c9a227', { m: .4, r: .5 }), { stator: 1, ns: 1 });
        }
      }
      this.solid(H, 'hpc', wrap(x => ci(x) - .012, 1.02, 1.49, .009, 10), this.mat('hpc', '#7c8288', { x: 1.25, hot: .8, r: .45, d: 'drum' }));

      /* ---- yanma odası ---- */
      const holes = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1210'; for (let j = 0; j < 8; j++) for (let i = 0; i < 80; i++) { g.beginPath(); g.arc((i + (j % 2) / 2) * w / 80, (j + .5) * h / 8, j === 2 || j === 5 ? 5.5 : 1.7, 0, 7); g.fill(); } });
      holes.repeat.set(1, 1 / .21);
      const mLin = this.mat('comb', '#b3a08c', { x: 1.72, hot: .62, r: .55, map: holes, ds: 1 }), mCc = this.mat('comb', '#83888b', { x: 1.5, r: .5, hot: .8 });
      this.shell('comb', 'comb', [[1.52, .322], [1.57, .35], [1.62, .415], [1.8, .42], [1.86, .4], [1.88, .4], [1.88, .425], [1.8, .436], [1.61, .432], [1.555, .37], [1.52, .345]], mCc);
      this.shell('comb', 'comb', [[1.63, .366], [1.8, .361], [1.845, .357], [1.845, .363], [1.8, .368], [1.63, .374]], mLin);
      this.shell('comb', 'comb', [[1.63, .254], [1.8, .264], [1.845, .3], [1.845, .294], [1.8, .257], [1.63, .247]], mLin);
      this.shell('comb', 'comb', [[1.605, .27], [1.632, .252], [1.632, .37], [1.605, .35], [1.612, .34], [1.622, .355], [1.622, .265], [1.612, .28]], this.mat('comb', '#96806c', { x: 1.7, hot: .6 }));
      this.shell('comb', 'comb', [[1.52, .272], [1.6, .21], [1.84, .2], [1.86, .29], [1.85, .29], [1.83, .212], [1.6, .222], [1.525, .28]], mCc);
      const cup = new THREE.CylinderGeometry(.03, .017, .03, 14, 1, true); cup.rotateZ(-Math.PI / 2); cup.translate(0, .311, 0); this.row(M.comb, 'inj', cup, 20, 1.645, this.mat('inj', '#c9b08a', { x: 1.7, hot: .6, ds: 1 }), { stator: 1, ns: 1 });
      const stem = new THREE.CylinderGeometry(.0065, .0065, .15, 6); stem.translate(0, .388, 0); this.row(M.comb, 'inj', stem, 20, 1.612, this.mat('inj', '#d0d2d4', { r: .25 }), { stator: 1, ns: 1 });
      const cap = new THREE.CylinderGeometry(.014, .014, .02, 8); cap.translate(0, .46, 0); this.row(M.comb, 'inj', cap, 20, 1.612, this.mat('inj', '#c9a227', { m: .7, r: .3 }), { stator: 1, ns: 1 });
      const tor = (x, r, d, n) => { const a = []; for (let i = 0; i < n; i++) { const t = i / n * TAU; a.push([x + d * Math.cos(t), r + d * Math.sin(t)]); } return a; };
      this.shell('comb', 'inj', tor(1.6, .487, .008, 8), this.mat('inj', '#c9a227', { m: .8, r: .28 }), { seg: 80 });
      this.shell('comb', 'inj', tor(1.64, .474, .006, 8), this.mat('inj', '#b9bfc2', { r: .25 }), { seg: 80 });

      /* ---- türbinler ---- */
      const T = this.rotor('hpt', 2), mNgv = this.mat('hpt', '#a68e74', { x: 1.84, hot: .74, r: .5, ds: 1, d: 'cool' }), mHb = this.mat('hpt', '#b7a289', { x: 1.95, hot: .74, r: .42, ds: 1, d: 'cool', f: 1 });
      const tb = (x, inv, c, o) => blade(Object.assign({ r0: ci(x) + .002, r1: co(x) - .002, c0: c, c1: c, s0: inv ? -34 : 28, s1: inv ? -40 : 44, t0: .2, t1: .14, k0: inv ? .2 : -.2, k1: inv ? .17 : -.13, ns: 3, nc: 7 }, o));
      this.row(M.hpt, 'hpt', tb(1.892, 1, .062), 42, 1.888, mNgv, { stator: 1 });
      this.spinRow(T, 'hpt', tb(1.965, 0, .05), 72, 1.965, mHb, 2, [[-.021, ci(1.965)], [-.019, co(1.965) - .003], [.019, co(1.965) - .003], [.021, ci(1.965)]], .82);
      this.disc(T, 'hpt', 1.965, .06, .085, .308, this.mat('hpt', '#8d8278', { x: 1.9, hot: .5, r: .4, d: 'disc' }), 8);
      this.shell('hpt', 'hpt', [[1.882, .364], [1.94, .362], [2.03, .372], [2.03, .43], [2.0, .43], [1.99, .4], [1.92, .4], [1.91, .425], [1.882, .425]], this.mat('hpt', '#8c7a6c', { x: 1.95, hot: .6, r: .46, d: 'hot' }));
      this.solid(T, 'hpt', [[1.5, .088], [1.93, .088], [1.93, .1], [1.87, .1], [1.74, .175], [1.56, .235], [1.5, .25], [1.5, .236], [1.55, .22], [1.72, .165], [1.8, .1], [1.5, .1]], this.mat('hpt', '#7f8286', { x: 1.3, r: .4, d: 'drum', q: [8, 1.655, .015, 0] }));
      const Lp = this.rotor('lpt', 1), mLc = this.mat('lpt', '#8c7a6c', { x: 2.3, hot: .7, r: .46, d: 'hot' });
      this.shell('lpt', 'lpt', wrap(x => co(x) + .004, 2.032, 2.545, x => .014 + (x > 2.52 || x < 2.05 ? .03 : 0), 16), mLc);
      for (let i = 0; i < 4; i++) {
        const xs = 2.09 + i * .115, xr = xs + .058, sx = lerp(2.05, 2.5, i / 3), hot = '#a59582';
        this.row(M.lpt, 'lpt', tb(xs, 1, .05), 60 + i * 6, xs, this.mat('lpt', '#94826f', { x: sx, hot: .85, r: .5, ds: 1, b: 1 }), { stator: 1 });
        this.spinRow(Lp, 'lpt', tb(xr, 0, .046, { ns: 4, s1: 50 }), 74 + i * 4, xr, this.mat('lpt', hot, { x: sx, hot: .85, r: .4, ds: 1, b: 1, f: 1 }), 1, [[-.02, ci(xr)], [-.016, co(xr) - .012], [.016, co(xr) - .01], [.02, ci(xr)]], .82);
        this.disc(Lp, 'lpt', xr, .034, .17, ci(xr), this.mat('lpt', '#8d8278', { x: sx, hot: .55, r: .4, d: 'disc' }), 14);
      }
      this.solid(Lp, 'lpt', [[2.15, .3], [2.5, .32], [2.5, .31], [2.33, .295], [2.36, .2], [2.45, .075], [2.52, .075], [2.52, .055], [2.42, .055], [2.33, .19], [2.31, .292], [2.15, .288]], this.mat('lpt', '#7f8286', { x: 2.2, r: .4, d: 'drum' }));

      /* ---- egzoz ---- */
      const mEx = this.mat('exh', '#94877d', { x: 2.7, hot: .75, r: .36, ds: 1, d: 'hot' });
      this.shell('exh', 'exh', [[2.55, .549], [2.62, .545], [2.8, .488], [2.95, .43], [2.952, .436], [2.8, .5], [2.62, .562], [2.55, .575]], mEx);
      this.row(M.exh, 'exh', blade({ r0: .33, r1: .545, c0: .11, c1: .11, s0: 0, s1: 0, t0: .2, t1: .18, k0: .001, ns: 1, nc: 6 }), 14, 2.6, mEx, { stator: 1 });
      const pl = [[2.53, .33], [2.62, .335]]; for (let i = 0; i <= 20; i++) { const t = Math.sin(i / 20 * Math.PI / 2); pl.push([2.72 + .62 * t, .33 * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - .25 * t) + .001]); }
      const plug = new THREE.Mesh(revolve(pl, { seg: 64 }), mEx); plug.userData.part = 'exh'; plug.castShadow = plug.receiveShadow = true; M.exh.add(plug); this.pick.push(plug);
      this.shell('cowl', 'cowl', wrap(x => bi(x) - .012, 1.02, 2.27, .012, 14).concat([]), this.mat('cowl', '#7b8487', { m: .5, r: .5 }), { seg: 96 });
      this.shell('exh', 'exh', [[2.27, .61], [2.45, .592], [2.93, .447], [2.935, .452], [2.45, .604], [2.27, .622]], this.mat('exh', '#9b948d', { x: 2.7, hot: .35, r: .32, ds: 1, d: 'hot' }));

      /* ---- miller, yataklar ---- */
      const S = this.rotor('shaft', 1), mS = this.mat('shaft', '#b7bcc0', { r: .24, m: 1, d: 'shaft', q: [16, .52, .045, 2.3] });
      this.solid(S, 'shaft', [[.1, .038], [2.56, .038], [2.56, .054], [.3, .054], [.24, .075], [.1, .075]], mS);
      this.solid(S, 'shaft', [[.23, .06], [.26, .075], [.3, .29], [.285, .295], [.245, .09], [.23, .075]], this.mat('shaft', '#b7bcc0', { r: .26, m: 1, d: 'drum' }));
      const S2 = this.rotor('hpc', 2); this.solid(S2, 'shaft', [[.96, .064], [1.52, .064], [1.52, .08], [1.05, .08], [1.02, .12], [1.0, .19], [.99, .19], [1.005, .11], [.96, .08]], this.mat('shaft', '#9aa1a7', { r: .28, d: 'shaft', q: [8, 1.3, .05, 1.3] }));
      const mBr = this.mat('bearing', '#c9a227', { m: .7, r: .35 }), ballG = new THREE.SphereGeometry(.0115, 8, 6); ballG.translate(0, .0925, 0);
      // dış bilezik gövdede durur; iç bilezik taşıdığı mille, bilyeler kafes hızıyla (mil devrinin ~0,42'si) döner
      const cage = [0, this.rotor('shaft', 1, .42), this.rotor('hpc', 2, .42)], mBi = this.mat('bearing', '#c9a227', { m: .7, r: .35, d: 'drum' }), mBall = this.mat('bearing', '#e6e9ea', { r: .1 });
      for (const [x, sp] of [[.34, 1], [.7, 1], [.97, 2], [2.545, 1]]) { this.row(cage[sp], 'bearing', ballG, 18, x, mBall, { ns: 1 }); this.solid(M.shaft, 'bearing', [[x - .016, .104], [x + .016, .104], [x + .016, .12], [x - .016, .12]], mBr, { seg: 48 }); const r = sp === 1 ? .053 : .0795; this.solid(sp === 1 ? S : S2, 'bearing', [[x - .015, r], [x + .015, r], [x + .015, .084], [x + .008, .0815], [x - .008, .0815], [x - .015, .084]], mBi, { seg: 48 }); }
      this.shell('shaft', 'bearing', [[.36, .12], [.68, .12], [.68, .2], [.665, .3], [.655, .3], [.655, .13], [.36, .13]], this.mat('bearing', '#666e73', { r: .6 }));

      /* ---- dış donanım: aksesuar kutusu, borular ---- */
      const X = M.ext, box = this.box = (p, r, x, sx, sy, sz, c, part, o) => { const g = new THREE.Group(), me = new THREE.Mesh(o && o.cyl ? new THREE.CylinderGeometry(sy / 2, sy / 2, sx, 20).rotateZ(Math.PI / 2) : new THREE.BoxGeometry(sx, sy, sz), this.mat(part, c, { m: .6, r: .45 })); me.position.set(x, r, o && o.dz || 0); me.castShadow = me.receiveShadow = true; me.userData.part = part; g.add(me); g.rotation.x = p * Math.PI / 180; X.add(g); this.fixed.push([g, p * Math.PI / 180]); this.pick.push(me); };
      box(180, .9, .42, .3, .09, .5, '#7d868a', 'agb'); box(168, .895, .68, .2, .13, 0, '#9aa0a5', 'agb', { cyl: 1 }); box(186, .895, .66, .16, .11, 0, '#5d666a', 'agb', { cyl: 1 }); box(196, .9, .2, .14, .1, 0, '#8d8472', 'agb', { cyl: 1 }); box(205, .9, .5, .3, .11, .2, '#44525a', 'fadec'); box(150, .9, .4, .34, .11, 0, '#d9dbdd', 'oil', { cyl: 1 });
      this.buildDrive(S2);
      const pipe = (pts, r, c, part) => { const v = pts.map(([x, rad, d]) => new THREE.Vector3(x, rad * Math.cos(d * Math.PI / 180), rad * Math.sin(d * Math.PI / 180))), me = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v, false, 'catmullrom', .3), 48, r, 7), this.mat(part, c, { r: .25 })); me.castShadow = me.receiveShadow = true; me.userData.part = part; X.add(me); this.fixed.push([me, ...[pts.reduce((a, p) => a + p[2], 0) / pts.length].map(d => d * Math.PI / 180)]); this.pick.push(me); };
      const es = x => (x < 1.24 ? co(x) + .02 : x < 1.52 ? .39 : x < 1.61 ? lerp(.37, .432, (x - 1.52) / .09) : x < 2.03 ? .428 : co(x) + .016) - .004; // gövdenin dış yarıçapı: boru uçları buraya girer
      const cr = x => (x < 1.0 ? .52 : x < 1.52 ? .41 : x < 1.9 ? .455 : x < 2.55 ? co(x) + .035 : .57);
      for (let i = 0; i < 16; i++) { const a = 168 + i * 11.5, x0 = 1.03 + (i * 37 % 10) * .02, x1 = 1.7 + (i * 53 % 10) * .075, p = []; for (let k = 0; k <= 7; k++) { const x = lerp(x0, x1, clamp((k - .7) / 5.6, 0, 1)); p.push([x, k % 7 ? cr(x) + .02 + (i % 3) * .012 : es(x) - (i % 5 ? 0 : .022), a + (k > 3 ? (i % 2 ? 9 : -8) : 0)]); } pipe(p, i % 5 === 0 ? .02 : .008, i % 5 === 0 ? '#a99c8d' : i % 4 === 1 ? '#c9a227' : '#b9bfc2', i % 5 === 0 ? 'bleed' : 'pipes'); }
      pipe([[1.4, .4, 200], [1.4, .47, 212], [1.25, .53, 230], [1.05, .55, 262]], .032, '#a99c8d', 'bleed');


      /* ---- bağlantı ayrıntıları: flanş, cıvata, kablo demeti, soğutma halkaları ---- */
      const mBolt = this.mat('pipes', '#d3d7d8', { r: .22, m: 1, d: 'case' }), mHarn = this.mat('pipes', '#23282a', { m: .1, r: .7 }), mOr = this.mat('pipes', '#c4551d', { m: .1, r: .6 });
      const boltG = (r, s) => { const g = new THREE.CylinderGeometry(s, s, s * 2.1, 6); g.rotateZ(Math.PI / 2); g.translate(0, r, 0); return g; };
      const bolts = (mod, x, r, n, s) => this.row(M[mod], 'pipes', boltG(r, s || .0052), n, x, mBolt, { stator: 1, ns: 1 });
      const flange = (mod, part, x, r, h, n, mat) => { this.shell(mod, part, [[x - .009, r - .006], [x + .009, r - .006], [x + .009, r + h], [x - .009, r + h]], mat); bolts(mod, x - .013, r + h * .58, n); bolts(mod, x + .013, r + h * .58, n); };
      bolts('fan', -.155, .839, 72); bolts('fan', .986, .862, 72); bolts('inlet', -.873, .787, 60, .004);
      for (const x of [.3, .5, .72]) this.shell('fan', 'fan', [[x - .006, .818], [x + .006, .818], [x + .006, x > .6 ? .856 : .842], [x - .006, x > .6 ? .856 : .842]], mCase, { seg: 128 });
      this.row(M.fan, 'fan', new THREE.BoxGeometry(.18, .014, .006).translate(0, .826, 0), 60, .4, mCase, { stator: 1, ns: 1 }); this.row(M.fan, 'fan', new THREE.BoxGeometry(.2, .014, .006).rotateZ(.09).translate(0, .834, 0), 60, .61, mCase, { stator: 1, ns: 1 });
      this.shell('fan', 'pipes', tor(.42, .851, .0085, 8), mHarn, { seg: 96 }); this.shell('fan', 'pipes', tor(.445, .848, .005, 7), mOr, { seg: 96 }); this.shell('fan', 'pipes', tor(.8, .872, .0075, 8), mHarn, { seg: 96 });
      this.row(M.fan, 'pipes', new THREE.BoxGeometry(.05, .022, .012).translate(0, .85, 0), 28, .432, mBolt, { stator: 1, ns: 1 });
      flange('hpc', 'hpc', 1.012, co(1.012) + .02, .024, 54, mHc); flange('hpc', 'hpc', 1.27, co(1.27) + .02, .026, 54, mHc); flange('comb', 'comb', 1.525, .345, .026, 54, mCc); flange('comb', 'comb', 1.874, .425, .024, 60, mCc);
      flange('lpt', 'lpt', 2.045, co(2.045) + .02, .024, 60, mLc); flange('lpt', 'lpt', 2.535, co(2.535) + .02, .024, 72, mLc);
      // türbin gövdesini soğutarak kanat ucu boşluğunu küçülten borular
      const mAcc = this.mat('acc', '#b8b0a4', { x: 2.3, r: .26, hot: .2 }); for (let i = 0; i < 7; i++) { const x = 2.09 + i * .062; this.shell('lpt', 'acc', tor(x, co(x) + .042, .0065, 8), mAcc, { seg: 88 }); } for (let i = 0; i < 2; i++) this.shell('hpt', 'acc', tor(1.94 + i * .04, .418, .007, 8), mAcc, { seg: 80 });
      // dönen parçalarda cıvata çemberleri
      const rbm = {}, rb = (g, sp, x, r, n, s) => { const k = sp + '_' + n, m = rbm[k] || (rbm[k] = this.mat('shaft', '#d3d7d8', { r: .22, m: 1, d: 'case', f: 1 })), im = this.row(g, 'shaft', boltG(r, s), n, x, m, { ns: 1 }); this.spins.push({ im, n, spool: sp, f: m.userData.fade }); };
      rb(F, 1, -.004, .222, 20, .0065); rb(F, 1, .232, .12, 12, .009); this.solid(T, 'hpt', [[1.944, .174], [1.986, .174], [1.986, .206], [1.944, .206]], this.mat('hpt', '#8d8278', { x: 1.9, hot: .5, r: .36, d: 'disc' }), { seg: 72 }); rb(T, 2, 1.991, .19, 12, .0085); rb(T, 2, 1.939, .19, 12, .0085); for (let i = 0; i < 4; i++) rb(Lp, 1, 2.148 + i * .115 + .0135, .29, 20, .0055); rb(H, 2, 1.02, .15, 12, .007);
      // alçak basınç türbini uç halkaları (shroud) ve sızdırmazlık dişleri
      for (let i = 0; i < 4; i++) { const x = 2.148 + i * .115, r = co(x) - .004, m = this.mat('lpt', '#a39482', { x: lerp(2.05, 2.5, i / 3), hot: .8, r: .4, d: 'drum' }); this.solid(Lp, 'lpt', [[x - .013, r - .006], [x + .013, r - .004], [x + .013, r - .001], [x + .008, r - .001], [x + .007, r + .004], [x + .005, r + .004], [x + .004, r - .001], [x - .005, r - .002], [x - .006, r + .003], [x - .008, r + .003], [x - .009, r - .002], [x - .013, r - .002]], m, { seg: 96 }); }
      // kaporta yazıları
      const dec = (x0, x1, deg, half, rad, draw) => { const h = half * Math.PI / 180, c = deg * Math.PI / 180, t = canvasTex(1024, 256, draw, null, 1), m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .4, envMap: this.env, envMapIntensity: .6, polygonOffset: true, polygonOffsetFactor: -2 }), g = revolve(Array.from({ length: 13 }, (_, i) => { const x = lerp(x0, x1, i / 12); return [x, rad(x) + .003]; }), { p0: c - h, p1: c + h, seg: 300, flip: false }), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { let a = Math.atan2(P.getZ(i), P.getY(i)) - c; if (a < -Math.PI) a += TAU; if (a > Math.PI) a -= TAU; const f = (a / h + 1) / 2, x = (P.getX(i) - x0) / (x1 - x0); U.setXY(i, deg < 180 ? x : 1 - x, deg < 180 ? 1 - f : f); } const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.userData.part = 'nacelle'; M.cowl.add(me); this.fixed.push([me, c]); };
      const cowR = x => x < .3 ? lerp(1.002, 1.025, (x + .155) / .455) : lerp(1.025, 1.012, (x - .3) / .6), brand = (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#16283c'; g.font = '700 150px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.textBaseline = 'middle'; g.fillText('TF-24', 40, 118); g.font = '600 54px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.fillText('turbofan', 420, 142); g.fillStyle = '#a3160f'; g.fillRect(44, 208, 640, 12); }; const danger = (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#a3160f'; g.fillRect(8, 40, w - 16, 176); g.fillStyle = '#fff'; g.font = '700 104px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText('MOTOR ÇALIŞIRKEN', w / 2, 98, w - 60); g.font = '700 74px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.fillText('YAKLAŞMAYIN', w / 2, 176); };
      dec(.02, .82, 78, 5.8, cowR, brand); dec(.02, .82, 282, 5.8, cowR, brand); dec(-.1, .14, 112, 1.75, cowR, danger); dec(-.1, .14, 248, 1.75, cowR, danger);
      // ön yüzdeki borular ve kutular yalnız gövde kapalıyken görünür
      for (let i = 0; i < 20; i++) { const a = 6 + i * 7.6, x0 = 1.03 + (i * 41 % 10) * .02, x1 = 1.62 + (i * 29 % 10) * .085, p = []; for (let k = 0; k <= 7; k++) { const x = lerp(x0, x1, clamp((k - .7) / 5.6, 0, 1)); p.push([x, k % 7 ? cr(x) + .022 + (i % 3) * .013 : es(x) - (i % 6 === 2 ? .022 : 0), a + (k > 3 ? (i % 2 ? 7 : -6) : 0) + (k > 5 ? 4 : 0)]); } pipe(p, i % 6 === 2 ? .019 : i % 3 ? .0075 : .0055, i % 6 === 2 ? '#a99c8d' : i % 5 === 1 ? '#c9a227' : i % 5 === 3 ? '#2a2f31' : '#b9bfc2', i % 6 === 2 ? 'bleed' : 'pipes'); }
      for (const [d, x, sx, sy, sz, c] of [[52, .62, .16, .05, .14, '#3f4b50'], [84, .6, .1, .045, .1, '#8d8472'], [108, .64, .2, .06, .16, '#44525a'], [132, .61, .12, .05, .1, '#9aa0a5'], [232, .63, .18, .055, .15, '#3f4b50'], [262, .6, .12, .05, .12, '#8d8472'], [300, .62, .16, .05, .14, '#44525a']]) { box(d, .875, x, sx, sy, sz, c, 'fadec'); for (let k = -1; k < 2; k += 2) box(d + k * 2, .878, x - sx / 2 - .012, .026, .02, 0, '#c9a227', 'fadec', { cyl: 1 }); }

      /* ---- askı / pilon ---- */
      this.buildRig(es, tor); this.buildStations();
      const ps = new THREE.Shape([[-.05, .99], [.2, 1.22], [.95, 1.62], [3.6, 1.72], [3.1, 1.36], [2.3, .98], [1.9, .8], [1.0, .97]].map(p => new THREE.Vector2(p[0], p[1]))), pg = new THREE.ExtrudeGeometry(ps, { depth: .13, bevelEnabled: true, bevelSize: .035, bevelThickness: .05, bevelSegments: 4 }); pg.translate(0, 0, -.065);
      this.pylon = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: '#858b91', roughness: .4, envMap: this.env, envMapIntensity: .8 })); this.pylon.castShadow = this.pylon.receiveShadow = true; this.root.add(this.pylon); this.flying = false;

      const PT = window.JetContent && JetContent.PARTS; if (PT) this.pick = this.pick.filter(o => PT.some(p => p.id === o.userData.part)); // kartı olmayan donanım tıklamada yok sayılır
      this.partMats = {}; for (const m of this.mats) (this.partMats[m.userData.part] = this.partMats[m.userData.part] || []).push(m);
    }

    /* Aksesuar tahriki: yüksek basınç milindeki konik dişli → alt dikmenin içinden inen radyal mil → aktarma kutusu → aksesuar kutusu */
    buildDrive(hp) {
      const G = Geo, V = (x, y, z) => new THREE.Vector3(x, y, z), rs = 1.89, st = '#aeb4b8', br = '#b08d3a', mt = () => { const m = this.mat('shaft', '#ffffff', { r: .3, m: .85 }); m.vertexColors = true; return m; };
      const teeth = (n, f) => Array.from({ length: n }, (_, i) => [f(i / n * TAU), br]), put = (parent, l) => { const me = new THREE.Mesh(fuse(l).g, mt()); me.userData.part = 'shaft'; me.receiveShadow = true; parent.add(me); this.pick.push(me); return me; };
      put(hp, [[revolve([[.905, .066], [.962, .066], [.962, .078], [.944, .08], [.94, .094], [.928, .094], [.918, .08], [.905, .078]], { closed: true, seg: 48 }), st], ...teeth(22, a => new THREE.BoxGeometry(.012, .016, .011).translate(.93, .094, 0).rotateX(a))]);
      const R = this.rotor('hpc', 2, rs, 'y'); R.position.x = .885; put(R, [[G.cyl(V(0, -.07, 0), V(0, -.874, 0), .0095, .0095, 12), st], [G.cyl(V(0, -.079, 0), V(0, -.104, 0), .032, .04, 20), st], ...teeth(12, a => new THREE.BoxGeometry(.013, .024, .01).translate(.039, -.0915, 0).rotateY(a)), [G.cyl(V(0, -.85, 0), V(0, -.872, 0), .022, .034, 18), br], ...[-.28, -.62].map(y => [G.box(0, y, .0087, .006, .16, .002), '#e0a92a'])]);
      const X = this.rotor('ext', 2, 1.6); X.position.y = -.915; put(X, [[G.cyl(V(.56, 0, 0), V(.84, 0, 0), .014, .014, 14), st], [G.box(.7, .0136, 0, .2, .002, .007), '#e0a92a']]); this.box(180, .918, .885, .1, .094, .11, '#7d868a', 'agb');
    }

    /* ---- hücre donanımı: itki askısı, yük hücresi, ölçüm kabloları, hortumlar, çan ağzı, taraklar ---- */
    buildRig(es, tor) {
      const S = this.stand = new THREE.Group(), M = this.mods, G = Geo, V = (x, y, z) => new THREE.Vector3(x, y, z); this.root.add(S);
      const frm = '#3d464f', steel = '#aab1b3', yel = '#e0a92a', org = '#d9641a', dark = '#1c1f22', std = o => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, envMap: this.env }, o));
      const P = new Parts(std({ roughness: .52, metalness: .2, envMapIntensity: .6 })), T = new Parts(std({ roughness: .3, metalness: .9 })), K = new Parts(std({ roughness: .6, metalness: 0, envMapIntensity: .55 }));
      const hz = canvasTex(256, 32, (g, w, h) => { g.fillStyle = '#e0b32a'; g.fillRect(0, 0, w, h); g.fillStyle = '#15191a'; for (let i = -1; i < 9; i++) { g.beginPath(); g.moveTo(i * 32, h); g.lineTo(i * 32 + 16, h); g.lineTo(i * 32 + 48, 0); g.lineTo(i * 32 + 32, 0); g.fill(); } }), Z = new Parts(new THREE.MeshStandardMaterial({ map: hz, roughness: .6 })), L = new Parts(this.signMat());
      // motoru taşıyan yüzer kafes
      for (const z of [-.17, .17]) { P.add(G.box(.75, 1.34, z, 2.3, .07, .05), frm); P.add(G.box(.75, 1.78, z, 2.3, .07, .05), frm); for (let i = 0; i < 6; i++) { const x = -.36 + i * .37; P.add(G.cyl(V(x, 1.36, z), V(x + .185, 1.76, z), .018), frm); P.add(G.cyl(V(x + .185, 1.76, z), V(x + .37, 1.36, z), .018), frm); } Z.add(G.box(.75, 1.34, z * 1.17, 2.3, .055, .006)); }
      for (const x of [-.36, .75, 1.86]) { P.add(G.box(x, 1.34, 0, .07, .07, .34), frm); P.add(G.box(x, 1.78, 0, .07, .07, .34), frm); }
      // sabit çerçeve ve kafesi serbest bırakan yaprak yaylar: itki yalnız yük hücresinden geçer
      P.add(G.box(.48, 2.085, 0, 2.84, .11, .4), '#343c44'); for (const x of [.05, 1.45]) { P.add(G.box(x, 3.37, 0, .2, 2.46, .24), frm); P.add(G.box(x, 2.16, 0, .34, .04, .36), frm); }
      for (const x of [-.22, .75, 1.72]) for (const z of [-.17, .17]) { T.add(G.box(x, 1.92, z, .012, .23, .09), '#d5dadb'); for (const y of [1.83, 2.02]) T.add(G.box(x, y, z, .05, .035, .1), '#7f8889'); }
      // yük hücresi
      P.add(G.box(-.875, 1.66, 0, .12, .86, .3), frm); P.add(G.box(-.875, 1.22, 0, .16, .03, .34), frm); P.add(G.box(-.405, 1.37, 0, .03, .2, .3), frm); Z.add(G.box(-.875, 1.3, .153, .118, .1, .004));
      const lc = (a, b, r, c, p) => (p || T).add(G.cyl(V(a, 1.37, 0), V(b, 1.37, 0), r, r, 24), c); lc(-.815, -.42, .024, '#c9cecf'); lc(-.79, -.765, .05, '#8b9293'); lc(-.47, -.445, .05, '#8b9293'); lc(-.735, -.5, .078, org, P); lc(-.742, -.722, .086, '#dfe3e3'); lc(-.513, -.493, .086, '#dfe3e3'); lc(-.635, -.6, .0795, '#f0efe8', P);
      T.add(G.cyl(V(-.56, 1.44, 0), V(-.56, 1.475, 0), .016), steel); L.add(this.sign(0, .34, .075).translate(-.615, 1.235, .1)); P.add(G.box(-.615, 1.235, .09, .36, .095, .012), dark); for (const x of [-.75, -.48]) T.add(G.cyl(V(x, 1.27, .088), V(x, 1.37, .06), .006), steel);
      K.add(G.tube([V(-.56, 1.47, 0), V(-.54, 1.53, .06), V(-.4, 1.46, .2), V(-.2, 1.4, .222), V(.4, 1.405, .222), V(.98, 1.42, .23)], .0075, 30, 5), org);
      // askı kolları: kaporta varken kaportaya, yokken doğrudan gövdeye iner
      for (const [xb, x, r, n] of [[.12, .12, 1.0, 1], [.95, .95, 1.0, 1], [.3, .38, .87, 0], [1.84, 2.535, .605, 0]]) { P.add(G.box(xb, 1.29, 0, .22, .05, .24), frm, { n }); for (const d of [-50, -16, 16, 50]) { if (n && d > 20) continue; const a = V(xb, 1.28, Math.sign(d) * (Math.abs(d) > 20 ? .15 : .08)), b = pol(x, r, d), t = Math.abs(d) > 20 ? .015 : .024; T.add(G.cyl(a, b, t), steel, { p: d, n }); T.add(G.cyl(a.clone().add(V(0, .01, 0)), a.clone().lerp(b, .12), t * 1.55), '#7f8889', { p: d, n }); T.add(G.cyl(b, b.clone().lerp(a, .12), t * 1.55), '#7f8889', { p: d, n }); } }
      T.add(G.cyl(V(-.3, 1.3, -.1), pol(.06, 1.0, -16), .02), steel, { p: -16, n: 1 }); T.add(G.cyl(V(.95, 1.29, -.1), pol(2.5, .605, -22), .017), steel, { p: -22, n: 0 });
      for (const [x, r] of [[.38, .846], [2.535, .59]]) for (let i = -7; i < 7; i++) { const c = (i + .5) * 8; if (Math.abs(c) < 12) continue; const h = 4 * Math.PI / 180, m = c * Math.PI / 180; P.add(revolve([[x - .045, r], [x + .045, r], [x + .045, r + .02], [x + .012, r + .022], [x + .012, r + .045], [x - .012, r + .045], [x - .012, r + .022], [x - .045, r + .02]], { closed: true, p0: m - h, p1: m + h, seg: 90 }), frm, { p: c, n: 0 }); }
      // bağlantı kutusu
      P.add(G.box(1.17, 1.5, .262, .44, .25, .11), '#c4c8cc'); P.add(G.box(1.17, 1.5, .318, .4, .21, .006), '#d6d9dc'); P.add(G.box(1.17, 1.5, .2, .5, .3, .02), dark); T.add(G.box(1.345, 1.49, .324, .014, .05, .012), steel); L.add(this.sign(5, .3, .06).translate(1.14, 1.56, .3225)); for (let i = 0; i < 4; i++) P.add(G.box(1.02 + i * .035, 1.45, .322, .016, .016, .006), ['#3fae6a', '#3fae6a', yel, '#d8d8d0'][i]);
      for (let i = 0; i < 12; i++) T.add(G.cyl(V(.98 + i * .035, 1.385, .262), V(.98 + i * .035, 1.352, .262), .0115, .0115, 8), '#c9a227');
      for (let i = 0; i < 5; i++) K.add(G.tube([V(1.05 + i * .035, 1.36, .262), V(1.03 + i * .02, 1.2, .2), V(.98 + i * .012, 1.1, -.12), pol(.97 + i * .012, .985, -17)], .007, 18, 6), i % 2 ? org : yel, { p: -17, n: 1 });
      // sensörler: [x, açı, yarıçap, tür] tür 0 termokupl, 1 basınç, 2 devir, 3 titreşim
      const R = x => (x < 1 ? (x > .9 ? .868 : x < 0 ? .845 : .83) : x > 2.52 ? .585 : es(x)), sens = [[.08, -21, 0], [.08, 34, 1], [.08, 92, 0], [.94, -20, 2], [.94, 28, 1], [.94, 74, 0], [1.1, -18, 1], [1.1, 40, 0], [1.4, -23, 0], [1.42, 62, 1], [1.72, -19, 1], [1.72, 26, 0], [1.72, 96, 1], [1.975, -25, 0], [1.975, 48, 0], [2.24, -19, 1], [2.3, 70, 0], [2.47, -27, 0], [2.49, 22, 0], [2.72, -19, 0], [2.72, 52, 1], [.2, -30, 3], [2.6, -31, 3], [.9, -36, 2]];
      sens.forEach(([x, d, t], i) => {
        let r = R(x); if (x > 2.65) r = lerp(.545, .5, (x - 2.65) / .15); const o = { p: d, n: 0 }, q = (a, b, c, e) => [pol(x, r + a, d), pol(x, r + b, d), c, e == null ? c : e, 8]; let h = .075;
        if (t === 3) { P.add(new THREE.BoxGeometry(.046, .046, .046).translate(0, r + .024, 0).rotateX(d * Math.PI / 180).translate(x, 0, 0), '#3f7fc4', o); T.add(G.cyl(...q(.045, .07, .008)), '#c9a227', o); }
        else if (t === 2) { T.add(G.cyl(...q(-.01, .05, .017)), '#d5dadb', o); P.add(G.cyl(...q(.05, .105, .014)), dark, o); P.add(G.cyl(...q(.018, .03, .024)), yel, o); h = .1; }
        else { T.add(new THREE.CylinderGeometry(.0145, .0145, .03, 6).translate(0, r + .01, 0).rotateX(d * Math.PI / 180).translate(x, 0, 0), '#c5cbcc', o); (t ? T : P).add(G.cyl(...q(.022, .06, .0092)), t ? '#b0b7b8' : yel, o); P.add(G.cyl(...q(.056, .082, .0075, .005)), t ? org : dark, o); }
        // kablo önce gövdeye yakın, çevre boyunca tepeye çıkar; sonra kutuya yükselir
        const gx = .98 + (i % 12) * .035, a = r + h, path = [pol(x, a, d)], top = Math.sign(d) * 15, m = Math.max(0, Math.ceil((Math.abs(d) - 22) / 16)); for (let k = 1; k <= m; k++) path.push(pol(x + .012 * Math.min(k, 3) * Math.sign(gx - x), a + .012 * Math.min(k, 2), lerp(d, top, k / m)));
        path.push(pol(lerp(x, gx, .22), lerp(a, 1.02, .42), top * .8), pol(lerp(x, gx, .68), lerp(a, 1.08, .8), top * .3), V(gx, 1.19, .17 + (i % 3) * .02), V(gx, 1.36, .262)); K.add(G.tube(path, .0052, 18 + m * 3, 5), t === 1 || t === 3 ? org : yel, o);
      });
      K.add(G.tube([pol(-.5, .81, -30), pol(-.47, .93, -28), V(-.2, 1.16, -.1), V(.1, 1.29, .19), V(.6, 1.3, .232), V(1.0, 1.31, .25), V(1.015, 1.36, .262)], .0062, 36, 5), yel, { p: -30, n: 0 }); // giriş tarağı
      K.add(G.tube([pol(3.0, .5, -30), pol(2.93, .56, -29), pol(2.6, .72, -24), V(2.0, 1.12, -.12), V(1.9, 1.3, .1), V(1.6, 1.3, .24), V(1.365, 1.36, .262)], .0062, 36, 5), org, { p: -30, n: 0 }); // egzoz tarağı
      for (const z of [-.8, .8]) { P.add(G.cyl(V(1.6, 1.41, Math.sign(z) * .19), V(1.6, 1.41, z), .02), '#86160f'); G.nozzle(P, T, V(1.6, 1.41, z), V(1.6, 0, 0)); } P.add(G.cyl(V(1.6, 1.41, -.8), V(1.6, 1.41, -6.25), .02), '#86160f');
      // yakıt hortumu: zemindeki kaplinden dişli kutusundaki pompaya
      const fh = [V(.85, -1.655, -1.42), V(.85, -1.655, -1.25), V(.86, -1.62, -.8), V(.8, -1.5, -.4), V(.69, -1.22, -.14), V(.66, -1.02, -.1), V(.66, -.93, -.096)]; K.add(G.tube(fh, .034, 60, 10), '#30363a'); T.add(G.cyl(V(.85, -1.655, -1.5), V(.85, -1.655, -1.32), .045, .045, 14), '#c9a227'); T.add(G.cyl(V(.85, -1.655, -1.3), V(.85, -1.655, -1.24), .04, .04, 14), steel); T.add(G.cyl(V(.66, -.9, -.095), V(.661, -1.075, -.101), .042, .042, 14), steel); T.add(G.cyl(V(.66, -1.0, -.099), V(.6605, -1.025, -.1), .054, .054, 6), '#c9a227');
      // marş havası hortumu: körüklü, vana açıkken titrer
      const ah = [V(.05, -1.62, -2.0), V(.05, -1.62, -1.75), V(.0, -1.6, -1.3), V(.05, -1.48, -.82), V(.17, -1.26, -.44), V(.2, -1.06, -.305), V(.2, -.93, -.27)], hm = new THREE.MeshStandardMaterial({ color: '#c0683a', roughness: .62, metalness: .05, envMap: this.env, envMapIntensity: .6 }), hu = this.hoseU = { uA: { value: 0 }, uT: { value: 0 } };
      hm.onBeforeCompile = s => { Object.assign(s.uniforms, hu); s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float uA,uT;void main(){').replace('#include <begin_vertex>', '#include <begin_vertex>\n float hw=uA*sin(uv.x*3.14159);transformed+=normal*hw*.004*sin(uv.x*46.-uT*31.);transformed.y+=hw*.011*sin(uT*37.);transformed.z+=hw*.008*sin(uT*29.+uv.x*5.);'); };
      const hose = new THREE.Mesh(G.tube(ah, .078, 168, 10, u => 1 + .1 * Math.sin(u * TAU * 42)), hm); hose.castShadow = hose.receiveShadow = true; S.add(hose); T.add(G.cyl(V(.05, -1.62, -2.1), V(.05, -1.62, -1.98), .092, .092, 20), steel); T.add(G.cyl(V(.2, -.86, -.253), V(.2, -1.0, -.287), .07, .1, 20), steel); T.add(G.cyl(V(.2, -.985, -.283), V(.2, -1.015, -.291), .106, .106, 20), '#c9a227');
      this.rigParts = [P, T, K, Z, L]; for (const q of this.rigParts) q.build(S, q !== K && q !== L);

      /* çan ağzı: kaporta sökülünce fan gövdesine takılan test girişi */
      const B = this.mods.bell = new THREE.Group(); B.userData.dx = -1.5; this.root.add(B);
      const mBw = this.mat('bell', '#acb0b4', { m: .05, r: .3, e: .7, d: 'bell' }), mBr = this.mat('bell', '#a81a12', { m: .08, r: .24, e: .8, d: 'bell' });
      const th = .02, qa = .48, qb = .34, x0 = -.45, r0 = .786, inn = d => { const t = d * Math.PI / 180; return [x0 - qa * Math.sin(t), r0 + qb * (1 - Math.cos(t))]; }, out = d => { const t = d * Math.PI / 180, [x, r] = inn(d), a = qb * Math.sin(t), b = qa * Math.cos(t), l = Math.hypot(a, b); return [x + a / l * th, r + b / l * th]; };
      const w = [[-.156, .786]], rl = [], cut = 62; for (let i = 0; i <= 9; i++) w.push(inn(cut * i / 9)); for (let i = 5; i >= 0; i--) w.push(out(cut * i / 5)); w.push([-.19, .806], [-.176, .815], [-.176, .85], [-.156, .85]);
      for (let i = 0; i <= 4; i++) rl.push(inn(lerp(cut, 90, i / 4))); for (let i = 1; i <= 8; i++) { const t = (180 - 215 * i / 8) * Math.PI / 180; rl.push([-.885 + .045 * Math.cos(t), 1.126 + .045 * Math.sin(t)]); } for (let i = 2; i >= 0; i--) rl.push(out(lerp(cut, 80, i / 2)));
      this.shell('bell', 'bell', w, mBw, { seg: 104 }); this.shell('bell', 'bell', rl, mBr, { seg: 104 });
      const rib = new THREE.ExtrudeGeometry(new THREE.Shape([[-.19, .806], [-.45, .806], [-.62, .83], [-.79, .905], [-.79, .965], [-.6, .9], [-.19, .85]].map(p => new THREE.Vector2(p[0], p[1]))), { depth: .008, bevelEnabled: false }); this.row(B, 'bell', rib, 16, 0, mBr, { stator: 1, ns: 1 });
      // yabancı madde kafesi: ince tel, kesit açısına göre süzülür
      const nr = 11, ns = 80, dome = i => { const t = i / nr * .97 * Math.PI / 2; return [-.932 - .6 * Math.sin(t), 1.13 * Math.pow(Math.cos(t), .7)]; }, pos = [], seg = []; for (let j = 0; j <= nr; j++) for (let i = 0; i < ns; i++) { const [x, r] = dome(j), a = i / ns * TAU; pos.push(x, r * Math.cos(a), r * Math.sin(a)); if (j) seg.push([j * ns + i, j * ns + (i + 1) % ns, (i + .5) / ns * TAU]); if (j < nr && i % 2 === 0 && (j < 8 || i % 4 === 0)) seg.push([j * ns + i, (j + 1) * ns + i, a]); }
      const cg = new THREE.BufferGeometry(), ix = new Uint16Array(seg.length * 2); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(new THREE.BufferAttribute(ix, 1)); const cage = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: '#d3d8dc', transparent: true, opacity: .24, depthWrite: false })); B.add(cage); this.cage = cage;
      this.cutters.push(inside => { let n = 0; for (const [a, b, p] of seg) if (inside(p)) { ix[n++] = a; ix[n++] = b; } cg.index.needsUpdate = true; cg.setDrawRange(0, n); });
      const mFr = this.mat('bell', '#c9d0d0', { r: .25, m: .9 }); for (const [i, d] of [[0, .011], [5, .0065]]) { const [x, r] = dome(i), s = this.shell('bell', 'bell', tor(x, r, d, 6), mFr, { seg: 96 }); s.castShadow = false; }

      /* basınç/sıcaklık tarakları */
      const I = this.mods.rig = new THREE.Group(); I.userData.dx = 0; this.root.add(I);
      const mRk = this.mat('rake', '#ffffff', { m: .7, r: .3 }), mRh = this.mat('rake', '#ffffff', { x: 2.75, hot: .55, m: .7, r: .35 }); mRk.vertexColors = mRh.vertexColors = true;
      const arm = [[blade({ r0: .02, r1: .795, c0: .03, c1: .036, s0: 0, s1: 0, t0: .32, t1: .32, k0: .001, ns: 1, nc: 5 }), '#c3c9cb'], [G.cyl(V(-.06, 0, 0), V(.045, 0, 0), .012, .024, 12), '#c3c9cb']]; for (const r of [.17, .31, .43, .54, .64, .73]) arm.push([G.cyl(V(-.062, r, 0), V(-.012, r, 0), .0055, .0055, 7), '#d9dedf'], [G.cyl(V(-.036, r, 0), V(-.014, r, 0), .0085, .0085, 7), '#e0a92a']);
      this.row(I, 'rake', fuse(arm).g, 4, -.5, mRk, { stator: 1, ns: 1, off: 2 / 3 });
      const ea = [[blade({ r0: .292, r1: .492, c0: .024, c1: .028, s0: 0, s1: 0, t0: .34, t1: .34, k0: .001, ns: 1, nc: 5 }), '#b9b0a6'], [G.box(-.03, .47, 0, .1, .016, .03), '#b9b0a6'], [G.cyl(V(0, .48, 0), V(0, .525, 0), .012), '#e0a92a']]; for (const r of [.318, .35, .382, .412]) ea.push([G.cyl(V(-.05, r, 0), V(-.008, r, 0), .0048, .0048, 7), '#d9dedf'], [G.cyl(V(-.028, r, 0), V(-.01, r, 0), .0072, .0072, 7), '#e0a92a']);
      this.row(I, 'rake', fuse(ea).g, 8, 3.0, mRh, { stator: 1, ns: 1, off: 1 / 3 }); this.shell('rig', 'rake', tor(3.0, .497, .0085, 7), this.mat('rake', '#b9b0a6', { x: 2.75, hot: .55, m: .7, r: .35 }), { seg: 80 }).castShadow = false;
    }

    /* İstasyon düzlemleri: halka + gaz yolunu gösteren, gaz sıcaklığıyla boyanan yarı saydam disk */
    buildStations() {
      const M = k => this.mods[k].userData.dx;
      const L = [[0, -1.6, 1.0, 'inlet', 'inlet'], [2, -.085, .9, 'inlet', 'fan'], [13, .54, .9, 'fan', 'fan'], [25, .985, .58, 'booster', 'hpc'], [3, 1.54, .5, 'hpc', 'comb'], [4, 1.862, .535, 'comb', 'hpt'], [45, 2.036, .565, 'hpt', 'lpt'], [5, 2.55, .67, 'lpt', 'exh'], [8, 2.955, .54, 'exh', 'exh']], g = this.stG = new THREE.Group(); g.visible = false; this.root.add(g);
      this.stationsOn = false; this.stationList = L.map(([id, x, r]) => ({ id, x, r })); const n = 72, rp = [], rx = [], ri = [], dp = [], dc = [], di = [], ds = [];
      L.forEach(([id, x, r], s) => {
        const [a, b] = id === 13 ? path(BYP, x) : id === 0 ? [0, .92] : id === 2 ? [.21, .785] : path(CORE, x);
        for (let i = 0; i < n; i++) { const p = i / n * TAU, c = Math.cos(p), d = Math.sin(p); for (let k = 0; k < 5; k++) { const q = k / 5 * TAU, R = r + .0075 * Math.sin(q); rp.push(x + .0075 * Math.cos(q), R * c, R * d); rx.push(x + .0075 * Math.cos(q), s); const o = s * n * 5, u = o + i * 5 + k, v = o + i * 5 + (k + 1) % 5, u2 = o + (i + 1) % n * 5 + k, v2 = o + (i + 1) % n * 5 + (k + 1) % 5; ri.push(u, u2, v, v, u2, v2); }
          const o = s * n * 4, i2 = (i + 1) % n; [a, b, b, r].forEach((R, k) => { dp.push(x, R * c, R * d); dc.push(0, 0, 0, k < 2 ? (id === 0 || id === 2 ? .16 : .3) : .07); ds.push(s); }); for (const k of [0, 2]) di.push(o + i * 4 + k, o + i2 * 4 + k, o + i * 4 + k + 1, o + i * 4 + k + 1, o + i2 * 4 + k, o + i2 * 4 + k + 1, o + i * 4 + k, o + i * 4 + k + 1, o + i2 * 4 + k, o + i * 4 + k + 1, o + i2 * 4 + k + 1, o + i2 * 4 + k); }
      });
      const mk = (p, i, m) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(i); const me = new THREE.Mesh(q, m); me.frustumCulled = false; g.add(me); return q; };
      const rg = mk(rp, ri, new THREE.MeshBasicMaterial({ color: '#79b4f5' })), dg = mk(dp, di, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); dg.setAttribute('color', new THREE.Float32BufferAttribute(dc, 4)); g.children[1].renderOrder = 3;
      let ex = 0, tick = 0; const C = new THREE.Color(); this.stUp = e => {
        const on = this.stationsOn; g.visible = on; if (!on) return;
        if (this.explode !== ex) { ex = this.explode; const X = L.map(([, x, , a, b]) => x + ex * (M(a) + M(b)) / 2), A = rg.attributes.position, D = dg.attributes.position; X.forEach((x, s) => this.stationList[s].x = x); for (let i = 0; i < A.count; i++) { const s = rx[i * 2 + 1]; A.setX(i, rx[i * 2] - L[s][1] + X[s]); } for (let i = 0; i < D.count; i++) D.setX(i, X[ds[i]]); A.needsUpdate = D.needsUpdate = true; }
        if (tick++ % 6 === 0) { const c = dg.attributes.color; L.forEach(([id], s) => { const q = e.a.stations && e.a.stations.find(z => +z[0] === id); heat(q ? q[1] : e.T5, C); for (let i = s * n * 4; i < (s + 1) * n * 4; i++) c.setXYZ(i, C.r, C.g, C.b); }); c.needsUpdate = true; }
      };
    }

    setCut(deg) { // deg: açılan pencere
      this.cut = deg; const c = 62 * Math.PI / 180, h = deg * Math.PI / 360, p0 = c + h, p1 = c - h + TAU; this.p0 = p0; this.p1 = p1;
      for (const s of this.shells) { s.me.geometry.dispose(); s.me.geometry = revolve(s.pts, Object.assign({}, s.o, deg > 1 ? { p0, p1 } : {})); }
      const inside = p => { if (deg <= 1) return true; let q = (p - c) % TAU; if (q > Math.PI) q -= TAU; if (q < -Math.PI) q += TAU; return Math.abs(q) > h + .012; };
      for (const v of this.vanes) { let n = 0; for (const [p, m] of v.list) if (inside(p)) v.im.setMatrixAt(n++, m); v.im.count = n; v.im.instanceMatrix.needsUpdate = true; }
      for (const [o, p] of this.fixed) o.visible = inside(p); for (const f of this.cutters) f(inside);
      this.inside = inside; for (const q of this.rigParts) q.show(inside, this.nacelle); this.rigNac = this.nacelle;
    }
    damageFan(d) { // kuş çarpması: birkaç kanat eğilir / kısalır
      const M = new THREE.Matrix4(), S = new THREE.Matrix4(); for (let i = 0; i < 24; i++) { M.makeRotationX(i / 24 * TAU + (d && [4, 5, 11].includes(i) ? .06 : 0)).setPosition(.115, 0, 0); if (d && [4, 5, 6, 11, 17].includes(i)) { S.makeScale(1 + (i % 3) * .25, i === 5 ? .62 : .84, 1).setPosition(0, 0, 0); M.multiply(S); } if (d === 'off' && i === 5) { S.makeScale(1, .42, 1).setPosition(0, 0, 0); M.multiply(S); } this.fanBlades.setMatrixAt(i, M); } this.fanBlades.instanceMatrix.needsUpdate = true;
    }
    tempAt(x, e) { // gaz sıcaklığı
      const K = [[-1, e.T2], [.02, e.T2], [.25, lerp(e.T2, e.T25, .25)], [.66, e.T25], [1.02, e.T25], [1.5, e.T3], [1.62, e.T3], [1.68, lerp(e.T3, e.T4, .85)], [1.88, e.T4], [2.0, e.T45], [2.5, e.T5], [3.4, e.T5]];
      let i = 0; while (i < K.length - 2 && x > K[i + 1][0]) i++; return lerp(K[i][1], K[i + 1][1], clamp((x - K[i][0]) / (K[i + 1][0] - K[i][0]), 0, 1));
    }
    highlight(part) { this.hl = part; this.hlT = 1; }

    update(e, dt, slow) {
      /* Dönüş: slow = 1 gerçek hız, yoksa ağır çekim oranı. Arkadan bakınca saat yönü (−φ); iki mil aynı yöne döner.
         Kare başına kanat adımı yarıma yaklaşınca göz kanatları duruyor/geri gidiyor sanır; o sıra bulanık tambura geçer. */
      const w1 = e.n1 * JetPhysics.N1RPM / 60, w2 = e.n2 * JetPhysics.N2RPM / 60; this.ks += (1 / slow - this.ks) * .15; this.fdt += (dt - this.fdt) * .08; // devir/s
      const s1 = w1 * this.ks * this.fdt, s2 = w2 * this.ks * this.fdt;
      /* Gerçek hız ekrana sığmaz (tam güçte kare başına 1,4 devir). Gösterilen dönüş iki aşamalıdır: kanatlar tek tek seçilirken kare başına 0,42 kanat adımını,
         bulanınca saniyede 3–8 devri geçmez; ikinci sınır devirle artar, böylece gaz açılınca dönüş gözle görülür biçimde hızlanır. */
      const lim = (s, n, blades) => { const p = blades * s, f = sm(.42, 1.1, p), hi = Math.min((3 + 5 * clamp(n, 0, 1)) * this.fdt, .2); return Math.min(s, lerp(.42 / blades, hi, f)) / Math.max(s, 1e-9); }, c1 = lim(s1, e.n1, 24), c2 = lim(s2, e.n2, 38);
      for (const r of this.rot) { r.a = (r.a + (r.spool === 1 ? w1 * c1 : w2 * c2) * TAU * this.ks * dt * r.k) % TAU; r.g.rotation[r.ax] = -r.a; }
      this.gh = (this.gh + .27 * Math.min(1, dt / .016)) % 1; // bulanık diskteki kanat gölgesi: kare başına çeyrek kanat adımı akar, göz hızlı dönüş görür
      for (const q of this.spins) { const p = q.n * (q.spool === 1 ? s1 : s2), f = q.f.value = q.n === 24 ? sm(.42, 1.1, p) : sm(.36, .6, p); q.im.visible = f < .93; q.im.material.alphaToCoverage = f > .002; /* maske pahalı: yalnız saydamlaşırken */ if (!q.sh) continue; const g = q.n === 24 ? sm(.36, .95, p) : sm(.3, .52, p); q.im.castShadow = q.cs && f < .5; q.sh.visible = g > .01; q.sh.material.opacity = q.op * g; if (q.n === 24) { const a = this.gh - this.fanA.a * 24 / TAU; q.sh.material.userData.q.value.w = 24 + (a - Math.floor(a)) * .999; } }
      // patlatılmış görünüm + ters itki
      const ex = this.explode; for (const m in this.mods) { const g = this.mods[m]; g.position.x = g.userData.dx * ex; }
      this.trans.position.x = .34 * e.rev; this.casc.visible = e.rev > .02;
      this.mods.cowl.visible = this.nacelle && ex < .02; this.mods.inlet.visible = this.nacelle; this.mods.ext.visible = ex < .3; this.stand.visible = this.mods.rig.visible = ex < .02 && !this.flying; this.mods.bell.visible = !this.nacelle && !this.flying; if (this.rigNac !== this.nacelle) { this.rigNac = this.nacelle; for (const q of this.rigParts) q.show(this.inside, this.nacelle); } this.pylon.visible = ex < .02 && this.flying && this.nacelle;
      for (const h of this.vbv) h.rotation.z = .75 * e.vbv;
      const sys = e.sys || {}; JetDetail.ice.value = clamp(sys.ice || 0, 0, 1); this.hoseU.uA.value += ((sys.sav > .1 ? clamp(sys.sav, 0, 1) : 0) - this.hoseU.uA.value) * Math.min(1, dt * 6); this.hoseU.uT.value = (this.hoseU.uT.value + dt) % 628; this.stUp(e);
      // malzeme sıcaklığı
      this.hlT = this.hl ? .5 + .5 * Math.sin(performance.now() / 260) : 0;
      const tm = e.tMetal, sc = clamp((tm - e.Ta) / Math.max(60, .62 * e.T4 + .38 * e.T3 - e.Ta), 0, 1.4), C = this._c || (this._c = new THREE.Color());
      for (const m of this.mats) {
        const u = m.userData; let T = e.T2;
        if (u.x != null) { const g = this.tempAt(u.x, e); T = u.hot ? lerp(e.T25, g, u.hot) : lerp(e.T2, g, .8); if (u.x > 1.55 && u.hot) T = e.Ta + (T - e.Ta) * (g > 700 ? Math.min(1, sc) : Math.max(sc * .6, 1)); }
        if (this.thermal && u.part !== 'nacelle') { heat(T, m.color); if (m.map && !u.blur) m.color.multiplyScalar(1.1); m.emissive.copy(m.color).multiplyScalar(.3); m.metalness = 0; m.envMapIntensity = .22; m.color.multiplyScalar(.6); }
        if (u.th) u.th.value = this.thermal ? 1 : 0;
        if (!(this.thermal && u.part !== 'nacelle')) { m.envMapIntensity = u.env == null ? (u.env = m.envMapIntensity) : u.env; m.color.copy(u.base); m.metalness = u.mm; if (u.x > 1.55 && u.hot) glow(T, m.emissive); else m.emissive.setRGB(0, 0, 0); }
        if (this.hl && u.part === this.hl) { C.setRGB(.12, .38, .95).multiplyScalar(.12 + .3 * this.hlT); m.emissive.add(C); }
      }
    }
  }
  window.Jet3D = { Engine3D, CORE, BYP, path, revolve, heat, HEAT, canvasTex, lerp, sm, Geo, Parts, fuse, pol };
})();
