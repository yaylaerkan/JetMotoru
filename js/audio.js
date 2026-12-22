/* Motor sesi: her katman fizik durumundan (devir, jet hızı, alev, hasar…) ve sahneden (kamera, hız, hava) sentezlenir.
   Ses dosyası yoktur; bütün dokular açılışta bir kez üretilen döngülü tamponlardır. Telefon hoparlörü 400 Hz altını
   veremediği için alçak gürlemenin üst harmonikleri ayrıca üretilir. */
(function () {
  'use strict'; const clamp = JetPhysics.clamp, R1 = JetPhysics.N1RPM / 60, R2 = JetPhysics.N2RPM / 60, SR = 24000, nop = () => {};
  const num = (x, d) => typeof x === 'number' && isFinite(x) ? x : d, rnd = (a, b) => a + (b - a) * Math.random();

  /* ---------- tampon üretimi ---------- */
  const white = n => { const d = new Float32Array(n); let r = Math.random() * 4e9 | 0; for (let i = 0; i < n; i++) { r = Math.imul(r, 1664525) + 1013904223 | 0; d[i] = r / 2147483648; } return d; }; // Math.random'dan birkaç kat hızlı
  // Süzgeç tamponun sonundan ısınarak başlar; baş ile son böyle birleşir ve döngü yeri duyulmaz.
  const lp = (d, f, sr) => { const n = d.length, k = 1 - Math.exp(-6.2832 * f / sr); let y = 0; for (let i = Math.max(0, n - (6 / k | 0)); i < n; i++) y += (d[i] - y) * k; for (let i = 0; i < n; i++) d[i] = y += (d[i] - y) * k; return d; };
  const hp = (d, f, sr) => { const s = lp(d.slice(), f, sr); for (let i = 0; i < d.length; i++) d[i] -= s[i]; return d; };
  const norm = (d, r) => { let m = 0, s = 0; const n = d.length; for (let i = 0; i < n; i++) m += d[i]; m /= n; for (let i = 0; i < n; i++) { d[i] -= m; s += d[i] * d[i]; } s = r / Math.sqrt(s / n || 1); for (let i = 0; i < n; i++) d[i] *= s; return d; };
  // İki kanal kısmen ilişkilidir: kulaklıkta genişlik verir, tek hoparlörde toplanınca birbirini götürmez.
  const wide = (a, b) => { for (let i = 0; i < a.length; i++) b[i] = .45 * a[i] + .893 * b[i]; return [a, b]; };
  const buf = (C, sr, ch) => { const b = C.createBuffer(ch.length, ch[0].length, sr); ch.forEach((d, i) => b.getChannelData(i).set(d)); return b; };
  const pink = n => { const d = white(n); let a = 0, b = 0, c = 0; for (let i = -4000; i < n; i++) { const x = d[i < 0 ? i + n : i]; a = .99765 * a + x * .099046; b = .963 * b + x * .2965164; c = .57 * c + x * 1.0526913; if (i >= 0) d[i] = a + b + c + x * .1848; } return norm(d, .25); };
  /* Jet dokusu: yavaş ve hızlı esintilerle dalgalanan gürleme (roar) ile tek yöne sivri basınç vuruşlarından oluşan çatırtı (crack) */
  function jet(n) {
    const e1 = norm(lp(lp(white(n), 1.6, SR), 1.6, SR), 1), e2 = norm(lp(lp(white(n), 9, SR), 9, SR), 1), roar = [], crack = [];
    for (let c = 0; c < 2; c++) {
      const a = norm(lp(white(n), 1300, SR), .2), b = norm(lp(lp(white(n), 150, SR), 300, SR), .25), g = norm(hp(lp(lp(white(n), 1500, SR), 1500, SR), 120, SR), 1), k = new Float32Array(n); let o = 0;
      for (let i = 0; i < n; i++) { const m = Math.exp(.08 * e1[i] + .22 * e2[i]); a[i] = (a[i] + b[i]) * m; const y = Math.exp(.85 * Math.min(g[i], 2.6)); k[i] = (y - .7 * o) * m * m; o = y; }
      roar.push(norm(a, .25)); crack.push(norm(hp(k, 150, SR), .25));
    }
    return { roar: wide(roar[0], roar[1]), crack: wide(crack[0], crack[1]) };
  }
  /* Dönen parça tınısı: tamponun S örneği bir mil devridir, çalma hızı devri verir. Her kısmi sesin genliği ve
     fazı ağır ağır gezinir; çıplak sinüs yerine gerçek kanat geçiş sesinin puslu çizgisi böyle oluşur. */
  const TB = new Float32Array(4096); for (let i = 0; i < 4096; i++) TB[i] = Math.sin(i * Math.PI / 2048);
  function whine(S, revs, parts) {
    const n = S * revs, d = new Float32Array(n), H = 64, m = n / H, st = 4096 / S;
    for (const [k, amp, aj, pj] of parts) {
      const A = norm(lp(lp(white(m), .05, 1), .05, 1), aj), P = norm(lp(lp(white(m), .04, 1), .04, 1), pj * 652), ph = rnd(0, 4096);
      for (let j = 0; j < m; j++) {
        const q = (j + 1) % m, a0 = amp * Math.exp(A[j] - aj * aj), da = (amp * Math.exp(A[q] - aj * aj) - a0) / H, dp = (P[q] - P[j]) / H;
        for (let h = 0, i = j * H; h < H; h++, i++) d[i] += (a0 + da * h) * TB[(k * i * st + ph + P[j] + dp * h) & 4095];
      }
    }
    return norm(d, .25);
  }
  /* Testere sesi: ses üstü kanat uçlarının şok dalgaları. Kanatlar birbirinin aynı olmadığından enerji mil
     devrinin tek tek harmoniklerine düzensizce dağılır. */
  function saw(S, revs, N) {
    const n = S * revs, d = new Float32Array(n), A = [], D = []; for (let b = 0; b < N; b++) { A.push(rnd(.1, 1)); D.push(rnd(-.36, .36)); }
    const at = (r, b) => (r + (b + D[b] + rnd(-.05, .05)) / N) * S; let p = at(0, 0); const p0 = p;
    for (let r = 0; r < revs; r++) for (let b = 0; b < N; b++) {
      const last = r === revs - 1 && b === N - 1, q = last ? p0 + n : at(b === N - 1 ? r + 1 : r, (b + 1) % N), a = A[b] * rnd(.75, 1.25);
      for (let i = Math.ceil(p); i < q; i++) d[(i + n) % n] = a * (1 - 2 * (i - p) / (q - p)); p = q;
    }
    return norm(hp(lp(lp(d, 90, S), 90, S), 1.5, S), .25);
  }
  /* Hasarlı fan: her devirde tok bir vuruş ve kısa sürtme, birkaç devirde bir de ağır darbe. Düzensiz ağır
     darbeler olmasa devir hızındaki tekrar vuruntu değil tek bir ton gibi duyulurdu. */
  function thump(S, revs) {
    const n = S * revs, d = new Float32Array(n), s = norm(hp(lp(white(n), 300, S), 16, S), 1); let next = 0;
    for (let r = 0; r < revs; r++) {
      const big = r >= next; if (big) next = r + 3 + Math.random() * 6 | 0; const a = big ? rnd(1.3, 2) : rnd(.25, .6), g = big ? rnd(.9, 1.4) : rnd(.1, .4), w = rnd(.2, .5), c = rnd(1.8, 3.4), o = r * S + (rnd(0, .16) * S | 0);
      for (let i = 0; i < S * 2; i++) { const x = i / S, q = (o + i) % n; d[q] += a * Math.exp(-4.5 * x) * Math.min(1, x * 40) * TB[(x * c * 4096 * (1 - .18 * x)) & 4095] * (1 + .5 * s[q]) + (x > .05 && x < .05 + w ? g * s[q] * Math.sin((x - .05) / w * 3.14159) * .7 : 0); }
    }
    return norm(d, .25);
  }
  /* Beton oda: ilk yansımalar ve gittikçe boğulan 0,6 s kuyruk */
  function room(C) {
    const sr = C.sampleRate, n = sr * .6 | 0, ch = []; for (let c = 0; c < 2; c++) { const d = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { const t = i / sr; y += (rnd(-1, 1) - y) * (.12 + .6 * Math.exp(-t * 9)); d[i] = y * Math.exp(-t / .1) * Math.min(1, t * 120); } for (const t of [.007, .011, .017, .023, .031]) d[(t + c * .0013) * sr | 0] += rnd(.25, .5) * (Math.random() < .5 ? -1 : 1); ch.push(d); }
    return buf(C, sr, ch);
  }
  /* Yangın zili: çekiç saniyede 17 kez vurur, kısmi sesler tam kat değildir */
  function bell() {
    const n = SR * 2.6 | 0, d = new Float32Array(n), P = [[1046, 1], [1391, .7], [1873, .55], [2417, .3], [523, .35]]; let last = 0, a = 1;
    for (let i = 0; i < n; i++) { const t = i / SR; if (t - last > 1 / 17) { last = t; a = rnd(.75, 1); } let y = 0; const u = t - last; for (const p of P) y += p[1] * TB[p[0] * t * 4096 & 4095]; d[i] = y * a * (.3 + .7 * Math.exp(-u * 22)) * Math.min(1, u * 700 + .3) * Math.min(1, t * 90) * clamp((2.55 - t) * 3, 0, 1); }
    return norm(d, .25);
  }
  /* Yumuşak doyurma eğrisi: k'ye kadar doğrusal, üstünde m'ye yanaşır; giriş G kat küçültülmüş gelir. */
  const curve = (G, k, m) => { const n = 4097, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * G, a = Math.abs(x); c[i] = Math.sign(x) * (a < k ? a : k + (m - k) * Math.tanh((a - k) / (m - k))); } return c; };

  /* Ham dokular. Kurucu bunları sayfa boştayken tek tek hazırlar; ilk dokunuşta telefon donmasın diye. Eksik kalanı init tamamlar. */
  const TEX = {
    jet: () => jet(SR * 6.5), pink: () => wide(pink(SR * 5.5), pink(SR * 5.5)), white: () => wide(white(196608), white(196608)),
    // [mil devri başına titreşim, genlik, genlik gezintisi, faz gezintisi (radyan)]: 24 kanat, komşu harmonikler ve katları
    fan: () => whine(512, 256, [[24, .8, .4, 1.1], [24, .6, .6, 2.6], [23, .3, .7, 2], [25, .34, .7, 2], [22, .16, .8, 2], [27, .14, .8, 2], [48, .34, .6, 1.8], [49, .16, .7, 2.4], [72, .16, .7, 2.4], [61, .26, .6, 2.2], [12, .14, .8, 1.6]]),
    core: () => whine(256, 768, [[9, .5, .5, 1.6], [9.5, .22, .7, 2.2], [16, .6, .5, 1.8], [16, .45, .7, 2.8], [23.5, .3, .6, 2.4], [38, .42, .5, 2.2], [38, .34, .7, 3], [53, .16, .6, 2.6]]),
    buzz: () => saw(512, 256, 24), dmg: () => thump(1024, 128), bell
  };
  const ready = {}, tex = k => ready[k] || (ready[k] = TEX[k]());

  class JetAudio {
    constructor() {
      this.on = false; this.vol = .8;
      const q = Object.keys(TEX), next = () => { if (this.c || !q.length) return; tex(q.shift()); setTimeout(next, 80); }; setTimeout(next, 500);
    }

    /* Ses çizgesini kurar. ctx verilirse (deneme için OfflineAudioContext) onu kullanır. */
    init(ctx) {
      const C = ctx || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); this.rt = !ctx; this.live = 0;
      const G = (v, to) => { const g = C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, q, to) => { const b = C.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
      /* çıkış zinciri: ana ses → hafif kompresör → sınırlayıcı → açma/kapama kapısı */
      const gate = this.gate = G(0, C.destination), lim = C.createWaveShaper(), cp = C.createDynamicsCompressor(); lim.curve = curve(4, .5, .88); lim.connect(gate);
      cp.threshold.value = -20; cp.knee.value = 16; cp.ratio.value = 3; cp.attack.value = .008; cp.release.value = .22; cp.connect(G(.25, lim));
      const out = this.ui = G(this.gain(), cp), bus = this.bus = G(1, out), air = this.air = F('lowpass', 16000, .5, bus); // air: dışarıdan gelen her ses; kabin ve uzaklık burada boğar
      const send = G(0), rv = C.createConvolver(); rv.buffer = room(C); air.connect(send).connect(rv).connect(bus);
      /* telefon katı: alçak gürlemeyi doyurur, doğan harmoniklerin 400–2500 Hz arasını karışıma katar */
      const sat = this.sat = C.createWaveShaper(), sg = G(.5, air), sc = new Float32Array(2049);
      for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 5; sc[i] = Math.tanh(x + .35 * x * x * Math.exp(-x * x)); } sat.curve = sc; sat.connect(F('bandpass', 950, .55, sg));
      const T = 48000, jt = tex('jet'), B = this.b = { white: buf(C, T, tex('white')), pink: buf(C, SR, tex('pink')), roar: buf(C, SR, jt.roar), crack: buf(C, SR, jt.crack), bell: buf(C, SR, [tex('bell')]) };
      const [fan, core, buzz, dmg] = ['fan', 'core', 'buzz', 'dmg'].map(k => buf(C, T, [tex(k)]));
      for (const k in ready) delete ready[k]; // veri AudioBuffer'lara kopyalandı
      /* katman: döngülü kaynak → (süzgeç) → kazanç. q nesneleri son yazılan değeri tutar; değişmeyen değer yeniden yazılmaz. */
      const q = p => ({ p, v: p.value }), layer = (b, rate, type, f, Q, to, to2) => {
        const s = C.createBufferSource(), g = G(0, to || air), r = { r: q(s.playbackRate), g: q(g.gain) }; s.buffer = b; s.loop = true; s.playbackRate.value = r.r.v = rate; if (to2) g.connect(to2);
        if (type) { const fl = F(type, f, Q, g); s.connect(fl); r.f = q(fl.frequency); } else s.connect(g); s.start(0, Math.random() * b.duration); return r;
      };
      const hum = C.createOscillator(), hg = G(0, air), re = new Float32Array(13), im = new Float32Array([0, .5, .9, .2, .75, .15, .4, .1, .5, .05, .2, .05, .25]); hum.setPeriodicWave(C.createPeriodicWave(re, im)); hum.frequency.value = 99; hum.connect(hg); hum.start();
      this.v = {
        rum: layer(B.roar, .71, 'lowpass', 90, .6, air, sat), roar: layer(B.roar, .87, 'lowpass', 300, .5, air, sat), crack: layer(B.crack, 1, 'bandpass', 900, .5), comb: layer(B.roar, 1.17, 'bandpass', 230, .8, air, sat),
        fanN: layer(B.pink, 1, 'bandpass', 900, .5), hiss: layer(B.white, 1, 'bandpass', 5200, .5),
        fan: layer(fan, .4), fan2: layer(fan, .4), buzz: layer(buzz, .4, 'lowpass', 1900, .5), core: layer(core, .3, 'lowpass', 5000, .5),
        air: layer(B.white, .93, 'bandpass', 900, .6), sw: layer(core, .3), dmg: layer(dmg, .5, 'lowpass', 2200, .5, air, sat),
        vent: layer(B.pink, .83, 'bandpass', 420, .5), hum: { g: q(hg.gain), r: q(hum.frequency) },
        wind: layer(B.pink, 1.09, 'bandpass', 500, .45, bus), buf: layer(B.roar, .93, 'bandpass', 260, .6, bus),
        act: layer(core, .5, null, 0, 0, bus), roll: layer(B.roar, .6, 'lowpass', 260, .7, bus), rain: layer(B.crack, 2.1, 'highpass', 1500, .5, bus), hvac: layer(B.pink, .74, 'lowpass', 900, .4, bus),
        bus: { g: q(bus.gain) }, lp: { f: q(air.frequency) }, send: { g: q(send.gain) }
      };
      this.tu = -1; this.wa = this.wb = this.wc = 0; this.spk = this.dk = 0; this.pg = this.pf = null; this.mg = this.mf = 0; this.wl = 0; this.wt = this.wq = -99; this.last = {}; this.c = C;
      if (this.rt) this.watch();
    }

    /* ---------- açma, kapama, kilit açma ---------- */
    gain() { return this.vol * this.vol / .64; } // .8 → 1; kulağa eşit adımlı gelsin diye karesel
    volume(v) { this.vol = clamp(num(+v, .8), 0, 1); if (this.c) this.ui.gain.setTargetAtTime(this.gain(), this.c.currentTime, .05); }
    toggle() { return this.set(!this.on); }
    set(v) {
      v = !!v; clearTimeout(this.tm);
      try {
        if (v) { this.session('playback'); if (!this.c) this.init(); this.on = true; this.t0 = performance.now(); this.wake(true); this.fade(1, .06); }
        else { this.on = false; if (this.c) { this.fade(0, .05); this.sleep(320); } }
      } catch (x) { this.on = false; this.session('auto'); if (window.console) console.warn('Ses açılamadı:', x && x.message); }
      return this.on;
    }
    fade(x, tau) { const g = this.gate.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(x, t, tau); }
    session(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (x) { nop(); } }
    /* Ses söndükten sonra context'i ve sessiz öğeyi durdurur; kapalıyken pil harcanmaz. Duruma bakılmaz:
       bekleyen bir resume varsa suspend onun ardından işler ve context yine uyur. */
    sleep(ms) {
      if (!this.rt) return; clearTimeout(this.tm);
      this.tm = setTimeout(() => { if (this.on && !document.hidden) return; if (this.el) this.el.pause(); this.try(this.c.suspend()); if (!this.on) this.session('auto'); }, ms);
    }
    try(p) { if (p && p.catch) p.catch(nop); }
    /* iPhone'da sessiz anahtarı Web Audio'yu susturur, <audio> öğesini susturmaz. Bu yüzden iOS'ta
       çalışma anında üretilen yarım saniyelik sessiz bir WAV döngüde çalar. */
    silent() {
      const u = navigator.userAgent; if (!/iP(hone|ad|od)/.test(u) && !(/Mac/.test(u) && navigator.maxTouchPoints > 1)) return null;
      const n = 4000, b = new Uint8Array(44 + n).fill(128), d = new DataView(b.buffer), s = (o, x) => { for (let i = 0; i < 4; i++) b[o + i] = x.charCodeAt(i); };
      s(0, 'RIFF'); d.setUint32(4, 36 + n, true); s(8, 'WAVE'); s(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); s(36, 'data'); d.setUint32(40, n, true);
      const a = document.createElement('audio'); a.loop = true; a.preload = 'auto'; a.setAttribute('playsinline', ''); a.disableRemotePlayback = true; a.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
      a.onerror = () => { // Blob adresi yasaklanmışsa veri adresi denenir; o da olmazsa öğeden vazgeçilir
        if (/^blob:/.test(a.src)) { a.src = 'data:audio/wav;base64,' + btoa(String.fromCharCode(...b)); if (this.on) this.try(a.play()); } else this.el = null;
      };
      return a;
    }
    /* Ses açıksa ve sayfa görünüyorsa context'i yeniden çalıştırır; çalışıyorsa hiçbir şey yapmaz. */
    wake(first) {
      const c = this.c; if (!this.on || !this.rt || document.hidden) return;
      if (this.el === undefined) this.el = this.silent(); if (this.el && this.el.paused) this.try(this.el.play());
      if (c.state !== 'running') this.try(c.resume());
      else { // iOS'ta aramadan sonra durum 'running' görünüp saat ilerlemeyebilir; o zaman context kapatılıp açılır
        const now = performance.now(); if (!first && this.kc === c.currentTime && now - this.kt > 400) { const p = c.suspend(); if (p && p.then) p.then(() => c.resume()).catch(nop); } if (this.kc !== c.currentTime) { this.kc = c.currentTime; this.kt = now; }
      }
    }
    watch() {
      const w = () => this.wake(), back = () => { if (!this.on) return; clearTimeout(this.tm); if (document.hidden) { this.fade(0, .02); this.sleep(120); } else { this.wake(); this.fade(1, .12); } };
      document.addEventListener('visibilitychange', back); window.addEventListener('pageshow', back); for (const k of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(k, w, { capture: true, passive: true });
      this.c.onstatechange = () => { if (this.on && this.c.state !== 'running') setTimeout(w, 200); };
    }

    /* ---------- sürekli sesler ---------- */
    put(q, x, tau) { if (!isFinite(x)) x = 0; const d = Math.abs(x - q.v); if (d === 0 || x !== 0 && d < .002 * Math.abs(q.v)) return; q.v = x; q.p.setTargetAtTime(x, this.t, tau || .06); }
    lay(l, g, f, r) { this.put(l.g, g < 3e-4 ? 0 : g); if (g >= 3e-4) { if (f && l.f) this.put(l.f, clamp(f, 20, 18000)); if (r) this.put(l.r, r); } }
    update(e, w) {
      if (!this.on || !this.c) return; const t = this.t = this.c.currentTime; if (t - this.tu < .031 && t >= this.tu) return; const dt = clamp(t - this.tu, .005, .2); this.tu = t; w = w || {};
      const v = this.v, y = e.sys || {}, s = e.s || {}, a = e.a || {}, fl = e.f || {};
      const front = clamp(num(w.front, 0), -1, 1), dist = clamp(num(w.dist, 6), .5, 200), cab = clamp(num(w.cab, 0), 0, 1), V = Math.max(0, num(w.v, 0));
      const n1 = clamp(num(e.n1, 0), 0, 1.2), n2 = clamp(num(e.n2, 0), 0, 1.2);
      const run = num(w.rate, 1) > 0; this.put(v.bus.g, run ? 1 : 0, .05); this.warn(num(w.warn, 0) | 0, run); if (!run) return;
      const near = clamp((6 / dist) ** .55, .15, 1.6), dn = Math.sqrt(clamp(num(e.Pa, 101325) / 101325, .18, 1)), FR = .5 + .5 * front, BK = 1 - FR;
      const sg = clamp(num(e.surge, 0), 0, 1), rev = clamp(num(e.rev, 0), 0, 1), flame = clamp(num(e.flame, 0), 0, 1), wf = clamp(num(e.wf, 0), 0, 1.5);
      const dm = clamp(num(fl.damage, 0), 0, 1), vib = num(e.vib, 0);
      const j = clamp(num(a.v8, 0) / 440, 0, 1.25), fj = clamp(num(a.v18, 0) / 300, 0, 1.2), other = clamp(num(w.n1b, 0), 0, 1.1);
      // Devrin ve genliğin hiç durmayan küçük gezintisi: tonları org sesinden uzaklaştırır.
      this.dk *= Math.exp(-dt / .5); this.wa += (rnd(-1, 1) - this.wa) * .12; this.wb += (rnd(-1, 1) - this.wb) * .3; this.wc += (rnd(-1, 1) - this.wc) * .035;
      const w1 = 1 + .006 * this.wa, w2 = 1 - .004 * this.wa, fl2 = 1 + .35 * this.wb;
      const p = clamp((n1 - .24) / .76, 0, 1.1), k = near * dn * (1 - .7 * sg) * (1 - .75 * this.dk) * (1 - .3 * dm);
      const lv = (.285 + .765 * p ** 1.1) * clamp(n1 / .24, 0, 1) ** 1.3 * k, q1 = (1 - .05 * sg) * w1, q2 = (1 - .04 * sg) * w2, hard = rev * clamp(n1 * 1.3, 0, 1);
      this.put(v.lp.f, 18000 * (640 / 18000) ** cab / (1 + (1 - cab) * (dist / 24) ** 1.3)); this.put(v.send.g, w.cell ? .42 : 0, .4);

      /* jet: arkadan yırtılan gürleme, altta gerçek bas, üstte çatırtı */
      const jb = (.36 + 1.15 * BK) * (1 + 2 * this.wc), n1b = other * other * k * .5;
      this.lay(v.rum, lv * (.52 + .08 * fj + .5 * hard) * jb + n1b * .4, 60 + 55 * fj + 20 * j, .71 * (1 - .5 * this.wc));
      this.lay(v.roar, lv * (.22 + .62 * j + .6 * hard * fl2) * jb + n1b * .4, 230 + 720 * j + 420 * hard, .87 * (1 + .5 * this.wc)); // çalma hızı da gezinir: döngü aynen yinelenmez
      this.lay(v.crack, k * (1 + 2 * this.wc) * (1.1 * j ** 2.2 * (.3 + BK) + .6 * hard * fj * fl2), 600 + 900 * j);
      this.lay(v.comb, flame * (.16 + .3 * wf) * (1 + (1 - clamp(n2 / .55, 0, 1)) * (.8 + .6 * this.wb)) * k * jb * .62, 170 + 160 * n2);
      /* fan ve kompresör: geniş bantlı hava uğultusu, kanat geçişi, testere, çekirdek ıslığı */
      this.lay(v.fanN, lv * (.66 - .06 * p + .3 * hard) * (.5 + .7 * FR), 620 + 1150 * n1 + 300 * hard);
      this.lay(v.fan, lv * (.34 - .25 * p) * (.3 + FR), 0, Math.max(.01, n1 * R1 * 512 / 48000 * q1));
      this.lay(v.fan2, other ? k * .2 * other ** 1.3 : 0, 0, Math.max(.01, other * R1 * 512 / 48000 * w2));
      this.lay(v.buzz, k * .8 * clamp((n1 - .77) / .16, 0, 1) * (.08 + FR), 500 + 600 * n1, Math.max(.01, n1 * R1 * 512 / 48000 * q1));
      this.lay(v.core, k * .078 * clamp(n2 / .28, 0, 1) * (1 - .55 * p) * (.6 + .5 * FR), 1200 + 6500 * n2, Math.max(.005, n2 * R2 * 256 / 48000 * q2));
      this.lay(v.hiss, k * (.032 * clamp(n2 / .5, 0, 1) + .075 * p) * (.6 + .5 * FR), 4200 + 2600 * n2);
      /* marş: vanadan geçen hava ve yükselen marş türbini ıslığı */
      const sa = clamp(num(y.sav, 0) * num(y.pa, 0) / 36, 0, 1.4) * near; // vana açıklığı × hat basıncı
      this.lay(v.air, sa * (.1 - .05 * clamp(n2 / .55, 0, 1)), 650 + 2400 * n2);
      this.lay(v.sw, sa * .068 * clamp(n2 / .06, 0, 1) * (1 - .7 * clamp(n2 / .56, 0, 1)), 0, Math.max(.01, (n2 * 1.9 + .02) * R2 * 256 / 48000 * w1));
      /* hasar ve yüksek titreşim: mil devrinde vuruntu ile sürtme */
      this.lay(v.dmg, near * clamp(n1 / .12, 0, 1) * (dm * (.6 + .65 * n1) + .1 * clamp((vib - 2.6) / 4, 0, 1)), 500 + 2600 * dm, Math.max(.01, n1 * R1 * 1024 / 48000 * q1));
      /* tesis: hücre fanı, yer kompresörü, yakıt pompası, elektrik uğultusu */
      const cell = w.cell ? 1 : .3; this.lay(v.vent, s.vent ? .05 * cell : 0, 420);
      this.lay(v.hum, cell * (.009 * clamp(num(y.v28, 0) / 28, 0, 1) + .012 * num(y.boostSp, 0) * (1 - .6 * p) + (s.air ? .013 : 0)), 0, 99 * w1);
      /* uçuş: rüzgâr, iniş takımı ve flap sarsıntısı, teker, yağmur, kabin havası */
      const u = V / 130, gear = clamp(num(w.gear, 0), 0, 1), flap = clamp(num(w.flap, 0), 0, 1), spo = clamp(num(w.spoiler, 0), 0, 1), in1 = 1 - .45 * cab;
      this.move(gear, flap, dt);
      this.lay(v.wind, clamp(.3 * u ** 1.7, 0, .55) * dn * in1, (320 + 520 * u) * (1 - .3 * cab));
      this.lay(v.buf, clamp(u * u, 0, 1.6) * dn * in1 * (.34 * gear + .2 * flap + .5 * spo) * fl2, 190 + 160 * u + 120 * spo);
      this.lay(v.act, (.09 * this.mg + .05 * this.mf) * (.5 + .5 * cab), 0, .42 + .16 * this.mg + .02 * this.wa);
      this.lay(v.roll, w.gnd && V > .4 ? clamp(.1 + V / 90, 0, .8) * (w.cell ? 0 : 1) * (1 + .25 * this.wb) : 0, 150 + 5 * V, .35 + clamp(V / 75, 0, 1.1));
      this.lay(v.rain, clamp(num(w.rain, 0), 0, 1) * (w.cell ? 0 : .22 + .1 * clamp(u, 0, 1)) * in1, 1500 - 500 * cab);
      this.lay(v.hvac, .16 * cab);
      /* çakmak: elektrik varken yarım saniyede bir vurur */
      if (y.spark && t >= this.spk) {
        this.spk = t + rnd(.42, .5); const g = near * (1 - .75 * clamp(n1 / .24, 0, 1));
        this.shot({ type: 'bandpass', f: 2300, q: 1.2, g: 1.3 * g, d: .02 }); this.shot({ type: 'bandpass', f: 1000, q: 2, g: 1.1 * g, d: .035 });
      }
    }
    /* İniş takımı ve flap kıpırdayınca hidrolik ıslığı, takım kilitlenince tok vuruş. Sahne değişimindeki ani sıçrama hareket sayılmaz. */
    move(gear, flap, dt) {
      const g0 = this.pg, dg = g0 === null ? 0 : Math.abs(gear - g0) / dt, df = this.pf === null ? 0 : Math.abs(flap - this.pf) / dt, mg = dg > .01 && dg < 1.5, mf = df > .004 && df < 1.5, k = Math.min(1, dt * 7);
      if (mg && (gear > .995 && g0 <= .995 || gear < .005 && g0 >= .005)) { this.shot({ b: 'pink', type: 'lowpass', f: 900, g: 1.4, d: .16, to: this.bus }); this.tone({ f: 96, f1: 48, g: .6, d: .22, to: this.bus, sat: 1 }); }
      this.mg += ((mg ? 1 : 0) - this.mg) * k; this.mf += ((mf ? 1 : 0) - this.mf) * k; this.pg = gear; this.pf = flap;
    }
    /* Uyarı sesi düzey yükselince çalar; durum sürerse 12 saniyeden başlayıp seyrekleşen aralıklarla yarı seste yinelenir. */
    warn(n, run) {
      const t = this.t; if (n <= 0) { this.wl = 0; return; }
      const up = n > this.wl; this.wl = n; if (up ? this.wp === n && t - this.wt < 4 : !run || t < this.wq) return;
      this.wi = up ? 12 : Math.min(40, this.wi * 1.5); this.wq = t + this.wi; this.wt = t; this.wp = n; ALARM[Math.min(3, n) - 1](this, this.ui, up ? 1 : .5);
    }

    /* ---------- tek seferlik sesler ---------- */
    /* Gürültü vuruşu: b tampon, f→f1 süzgeç kayması (df sürede), a yükselme, d sönme (s), at gecikme, sat telefon katına da gider */
    shot(o) {
      if (this.live > 60) return; const C = this.c, t = C.currentTime + .004 + (o.at || 0), a = o.a || .002, s = C.createBufferSource(), f = C.createBiquadFilter(), b = this.b[o.b || 'white'];
      s.buffer = b; s.loop = true; s.playbackRate.value = o.r || 1; f.type = o.type || 'lowpass'; f.Q.value = o.q || .6; f.frequency.setValueAtTime(o.f, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + (o.df || a + o.d)); s.connect(f); this.play(s, f, o, t, a, Math.random() * b.duration);
    }
    /* Ton vuruşu: w dalga biçimi, f→f1 frekans kayması */
    tone(o) {
      if (this.live > 60) return; const C = this.c, t = C.currentTime + .004 + (o.at || 0), a = o.a || .004, s = C.createOscillator(); s.type = o.w || 'sine'; s.frequency.setValueAtTime(o.f, t); if (o.f1) s.frequency.exponentialRampToValueAtTime(o.f1, t + (o.df || a + o.d)); this.play(s, s, o, t, a);
    }
    play(s, tail, o, t, a, off) {
      const g = this.c.createGain(), end = t + a + (o.h || 0) + o.d * 2.3; g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.g, t + a); g.gain.setTargetAtTime(0, t + a + (o.h || 0), o.d / 3); tail.connect(g); g.connect(o.to || this.air); if (o.sat) g.connect(this.sat);
      this.live++; s.onended = () => { this.live--; g.disconnect(); tail.disconnect(); }; if (off === undefined) s.start(t); else s.start(t, off); s.stop(end);
    }
    fx(name, o) {
      if (!this.on || !this.c || !Object.prototype.hasOwnProperty.call(FX, name)) return; const C = this.c, t = C.currentTime;
      if (this.rt && C.state !== 'running' && performance.now() - this.t0 > 1500) return; // uyuyan context'te sesler birikip sonra hep birden çalmasın
      if (t - (this.last[name] === undefined ? -9 : this.last[name]) < (name === 'click' ? .03 : .12)) return; this.last[name] = t; try { FX[name](this, o || {}); if (BIG.test(name)) this.dk = 1; } catch (x) { nop(); }
    }
  }

  /* Büyük olaylarda sürekli motor sesi kısa süre geri çekilir; tam güçte bile vuruş böyle seçilir. */
  const BIG = /^(surge|bird|blade|seize|light)$/;
  const FX = {
    click(a, o) { const u = o.up ? 1.25 : 1, to = a.ui; a.shot({ f: 2100 * u, type: 'bandpass', q: 1.6, g: 1.7, d: .016, to }); a.shot({ f: 900 * u, type: 'bandpass', q: 2.5, g: 1.5, d: .03, to }); a.tone({ f: 260 * u, f1: 150 * u, g: .16, d: .035, to }); a.shot({ f: 1500 * u, type: 'bandpass', q: 2, g: .45, d: .02, at: .045, to }); },
    chime(a) { const to = a.ui; for (const [f, g, at] of [[784, .11, 0], [1175, .095, .13], [1568, .02, 0], [2350, .015, .13]]) a.tone({ f, g, at, d: .9, a: .012, to }); },
    light(a) { a.shot({ b: 'pink', f: 130, f1: 900, df: .16, a: .1, d: .8, g: 2.6, sat: 1 }); a.shot({ b: 'roar', type: 'bandpass', f: 420, f1: 260, a: .12, d: 1.5, g: 1.6, q: .5, at: .06 }); a.tone({ f: 38, f1: 66, df: .16, a: .07, h: .05, d: .5, g: .9, sat: 1 }); },
    surge(a) {
      const r = rnd(.85, 1.15); a.shot({ type: 'highpass', f: 700, g: 1.6, d: .05 }); a.shot({ b: 'pink', f: 3200 * r, f1: 260, a: .002, d: .5, g: 4.2, sat: 1 }); a.tone({ f: 118 * r, f1: 30, g: 1.5, d: .5, sat: 1 });
      a.shot({ b: 'crack', type: 'bandpass', f: 620 * r, f1: 240, a: .01, d: 1, g: 2, q: .5, at: .03 }); a.shot({ b: 'pink', type: 'bandpass', f: 900 * r, f1: 300, a: .05, d: .45, g: 1.4, at: .13 });
    },
    bird(a) {
      a.shot({ b: 'pink', f: 1500, f1: 300, g: 3.4, d: .2, sat: 1 }); a.tone({ f: 165, f1: 52, g: 1.3, d: .24, sat: 1 }); a.shot({ type: 'bandpass', f: 1300, f1: 480, q: .8, g: 1.8, d: .16, at: .01 });
      for (let i = 0; i < 7; i++) a.shot({ type: 'bandpass', f: rnd(700, 2300), q: 2.5, g: rnd(.7, 1.5), d: rnd(.02, .05), at: .05 + i * rnd(.035, .07) }); a.tone({ w: 'triangle', f: 640, f1: 410, g: .16, d: .4, at: .04 }); a.shot({ b: 'crack', type: 'bandpass', f: 800, f1: 350, g: 1.3, d: .7, at: .08 });
    },
    blade(a) {
      FX.surge(a); [[417, .5, .7], [689, .4, .9], [1103, .34, .7], [1571, .22, .5], [2210, .14, .35]].forEach(([f, g, d]) => a.tone({ w: 'triangle', f: f * rnd(.98, 1.02), f1: f * .97, g, d })); a.shot({ type: 'bandpass', f: 1900, f1: 700, q: .7, g: 2.2, d: .22 });
      for (let i = 0; i < 9; i++) a.shot({ type: 'bandpass', f: rnd(600, 2400), q: 5, g: rnd(1, 2.4), d: rnd(.03, .1), at: .12 + i * rnd(.07, .13) }); a.shot({ type: 'bandpass', f: 1150, f1: 520, q: 1.6, g: 1, a: .05, d: 1.2, at: .1 });
    },
    seize(a) { // yapışıp kurtulan yüzeyler: aralığı gittikçe açılan metal gıcırtısı, sonunda tok duruş
      let at = 0, d = .032; for (let i = 0; i < 17; i++) { const f = 980 - 22 * i + rnd(-60, 60); a.shot({ type: 'bandpass', f, f1: f * .72, q: 9, g: 3.2, a: .004, d: d * 1.2, at }); at += d * rnd(.85, 1.15); d *= 1.09; }
      a.tone({ w: 'sawtooth', f: 175, f1: 46, a: .05, h: .5, df: at, d: at * .8, g: .34, sat: 1 }); a.shot({ type: 'bandpass', f: 1750, f1: 620, df: at, q: 7, a: .08, h: at * .4, d: at * .6, g: .9 }); a.shot({ b: 'pink', f: 900, f1: 200, g: 3.4, d: .25, at, sat: 1 }); a.tone({ f: 105, f1: 36, g: 1.2, d: .35, at, sat: 1 });
    },
    ext(a) { a.shot({ b: 'pink', f: 1400, f1: 300, g: 2.4, d: .1, sat: 1 }); a.shot({ type: 'bandpass', f: 3600, f1: 1300, df: 2.4, q: .45, a: .02, h: .5, d: 1.9, g: .95 }); a.shot({ b: 'pink', type: 'bandpass', f: 750, f1: 380, a: .04, h: .3, d: 1.5, g: 1.1 }); },
    touch(a, o) {
      const k = clamp(num(o.vs, 1.2) / 1.8, .45, 1.5), to = a.bus; for (const at of [0, .07]) a.shot({ type: 'bandpass', f: 1500, f1: 760, q: 2.2, a: .012, d: .2, g: 1.9 * k, at, to });
      a.shot({ b: 'pink', f: 700, f1: 160, g: 2.6 * k, d: .26, to, sat: 1 }); a.tone({ f: 82, f1: 36, g: 1.1 * k, d: .3, to, sat: 1 }); for (let i = 0; i < 4; i++) a.shot({ type: 'bandpass', f: rnd(500, 1500), q: 3, g: 1.1 * k, d: .04, at: .05 + i * rnd(.05, .09), to });
    },
    start(a) { // yükselen hava ve tını, 0,95 saniyede tok vuruş ve sönen kuyruk
      const to = a.ui; a.shot({ b: 'pink', type: 'bandpass', f: 140, f1: 1500, df: .95, q: .9, a: .9, d: .12, g: 1.5, to }); a.tone({ w: 'sawtooth', f: 55, f1: 165, df: .95, a: .9, d: .1, g: .13, to }); a.tone({ w: 'triangle', f: 110, f1: 440, df: .95, a: .9, d: .1, g: .2, to });
      a.tone({ f: 92, f1: 44, g: .9, d: .6, at: .95, to }); a.shot({ b: 'pink', f: 1700, f1: 180, g: 2, d: .4, at: .95, to }); for (const [f, g] of [[220, .16], [330, .12], [440, .1], [660, .05]]) a.tone({ w: 'triangle', f, g, d: .75, at: .95, a: .01, to });
    }
  };
  /* Uyarılar: tek yumuşak ikaz, üç kısa vuruş, yangın zili. g seviye çarpanıdır. */
  const ALARM = [
    (a, to, g) => { for (const [f, x] of [[660, .2], [1320, .05], [990, .05]]) a.tone({ f, g: x * g, a: .012, d: .7, to }); },
    (a, to, g) => { for (let i = 0; i < 3; i++) for (const [f, x] of [[880, .22], [1320, .12], [1760, .05]]) a.tone({ f, g: x * g, a: .006, h: .07, d: .1, at: i * .24, to }); },
    (a, to, g) => { const s = a.c.createBufferSource(), k = a.c.createGain(); s.buffer = a.b.bell; k.gain.value = 1.1 * g; s.connect(k).connect(to); a.live++; s.onended = () => { a.live--; k.disconnect(); }; s.start(); }
  ];
  window.JetAudio = JetAudio;
})();
