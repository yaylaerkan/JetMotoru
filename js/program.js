/* Test programı: otomatik diziler, ölçüm noktaları, kayıt ve yapı geçmişi.
   DOM kullanmaz; tarayıcıda ve Node'da çalışır. */
(function (root) {
  'use strict';
  const J = root.JetPhysics || require('./physics.js'), clamp = J.clamp;
  const KEY = 'jet-yapilar-1', PTS = [0, 25, 45, 62, 78, 90, 100], REC_HZ = 10, REC_MAX = 6000;
  const STABLE = { n1: .0005, egt: 1, metal: 2, clr: .0005 }; // kararlı sayılan en büyük değişim (1/s, °C/s, °C/s, mm/s)
  const COOL = 560;                                  // yakıt kesilmeden önceki en yüksek disk sıcaklığı (°C)
  const TITLES = { start: 'Otomatik çalıştırma', stop: 'Soğutup durdurma', motor: 'Kuru çevirme', perf: 'Güç eğrisi', accel: 'Hızlanma testi', vib: 'Titreşim taraması' };
  const nf = (v, d) => v == null || !isFinite(v) ? '–' : (+v).toLocaleString('tr-TR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const rad = d => d * Math.PI / 180, vec = (a, d) => [a * Math.cos(rad(d)), a * Math.sin(rad(d))], deg = v => ((Math.atan2(v[1], v[0]) * 180 / Math.PI) % 360 + 360) % 360;
  const cdiv = (a, b) => { const m = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / m, (a[1] * b[0] - a[0] * b[1]) / m]; }, cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const HOLES = 36, GSTEP = 5, GMAX = 100;           // denge ağırlığı: delik sayısı, gram adımı, en büyük ağırlık

  /* ---------- ön hesap ----------
     Ana motora dokunmayan ayrı bir motor örneği: ISA deniz seviyesi, durağan, arızasız, ölçüm düzeni.
     Sıra: rölanti → tam gaz (süre, surge payı) → oturmuş tam güç → gaz kısılırken titreşim.
     Üreteç her küçük adımda 0–1 arası ilerleme verir; böylece hesap zaman dilimlerine bölünebilir. */
  const SLICE = 9, now = () => performance.now(), CACHE = 60, later = typeof setImmediate === 'function' ? setImmediate : f => setTimeout(f, 0);
  function* simulate(cfg, trim) {
    const e = new J.Engine(), r = { Fc: null, sfcc: null, egtc: null, tMetal: null, accel: null, smMin: 99, vibMax: null, rub: false }, T = 37; let t = 0;
    const go = function* (s, h, f) { for (let x = 0; x < s - 1e-9; x += h) { e.update(h); t += h; if (f && f(x + h)) return; yield Math.min(1, t / T); } };
    e.setCfg(cfg); e.trim = { g: trim.g, deg: trim.deg }; e.on(type => { if (type === 'rub') r.rub = true; });
    e.update = () => { }; e.warm(0, 0); delete e.update;   // warm yalnız başlangıç durumunu kurar; süreyi dilimler ilerletir
    e.n1 = .242; e.n2 = .59; e._settle = true; yield* go(10, .05); e._settle = false; e.sys.disk = e.egt;
    let sc = e.surgeCount, p = e.n1; const lim = .95 * e.n1Max(); e.tla = 100;
    yield* go(25, .02, x => { r.smMin = Math.min(r.smMin, e.a.smH); if (e.surgeCount > sc) return true; if (e.n1 < lim) { p = e.n1; return false; } r.accel = x - .02 * (e.n1 - lim) / (e.n1 - p); return true; });
    if (e.surgeCount > sc) { r.smMin = Math.min(0, r.smMin); e.tla = 0; yield* go(6, .05); yield* go(10, .05, x => { e.tla = Math.min(100, x * 10); }); }
    sc = e.surgeCount; e._settle = true; e._wear = e._rubT = 0; /* güç eğrisi hızlanmadan önce, aşınmamış motorda ölçülür */ yield* go(8, .05); const m = [J.reduce(e)]; for (let i = 0; i < 2; i++) { yield* go(1, .05); m.push(J.reduce(e)); }
    if (e.surgeCount > sc) return r; // kararlı hâlde de surge: güç ve titreşim ölçülemez
    const [a, b, c] = m.map(q => q.tMetal), d = c - 2 * b + a; Object.assign(r, { Fc: m[2].Fc, sfcc: m[2].sfcc, egtc: m[2].egtc, tMetal: Math.abs(d) > .01 && (c - b) / (b - a) < .95 ? c - (c - b) ** 2 / d : c }); // metal üstel yaklaşır: son değer kestirilir
    let v = e.vib; yield* go(10.5, .05, x => { e.tla = x < 1.5 ? 100 - 15 * x : 77.5 - (x - 1.5) * 6.4; v = Math.max(v, e.vib); }); if (e.surgeCount === sc) r.vibMax = v; return r;
  }

  class Program {
    constructor(o) {
      this.e = o.e; this._set = o.setTla || (v => { this.e.tla = v; }); this.log = o.log || (() => { }); this.onChange = o.onChange || (() => { });
      this._run = null; this.last = null; this.rec = false; this.rows = []; this._rt = 0; this._id = 0; this._runs = 0; this._jobs = {}; this._memo = new Map();
      this._w = { t: 0, v: null, d: [9, 99, 99, 9] };
      this.builds = [this.blank(1, this.e.cfg, this.e.trim, 0)];
      this.load();
      this.e.on((type, d) => { if (!this._run) return; if (type === 'estop') this.finish(false, 'Acil durdurma basıldı.', true); else if (type === 'trip') this.finish(false, 'Otomatik koruma motoru durdurdu: ' + (d || 'neden bilinmiyor') + '.', true); });
    }
    blank(no, cfg, trim, days) { return { no, cfg: { ...cfg }, trim: { g: 0, deg: 0, ...trim }, days, points: [], accel: null, sweep: [], vibMax: null, r: {}, bal: [] }; }
    get cur() { return this.builds[this.builds.length - 1]; }
    get running() { return this.e.flame > .5 && this.e.n2 > .5; }
    get still() { return this.e.n2 < .05; }

    /* ---------- dizi çalıştırıcı ----------
       adım: {text, do(r), tick(r,dt), watch(r) → hata metni, until(r), timeout, fail, w}
       w: beklenen süre (ilerleme çubuğu için). fail: metin → dizi başarısız;
       işlev → metin | null (sıradaki adım) | yeni adım dizisi (kalanların yerine geçer) */
    get status() {
      const r = this._run; if (!r) return null; const s = r.steps[r.i] || {}, W = r.steps.reduce((a, x) => a + (x.w || 1), 0), done = r.steps.slice(0, r.i).reduce((a, x) => a + (x.w || 1), 0);
      return { name: r.name, title: r.title, text: r.text || '', p: clamp((done + (s.w || 1) * clamp(r.t / (s.w || 1), 0, .95)) / W, 0, 1) };
    }
    run(name) {
      if (!TITLES[name]) return false;
      if (this._run) { if (name !== 'stop' || this._run.name === 'stop') return false; this._end(this._run, false, 'Durdurma istendi.'); }
      const why = this.check(name); if (why) { this.last = { name, title: TITLES[name], ok: false, text: why }; this.log(TITLES[name] + ' başlamadı: ' + why); this.onChange(); return false; }
      const r = { name, title: TITLES[name], i: 0, t: 0, T: 0, on: false, text: 'Başlıyor', tla: this.e.tla, sc: this.e.surgeCount, id: ++this._runs };
      Object.assign(r, this['_' + name](r)); this._run = r; this.last = null; this.log(r.title + ' başladı'); this.onChange(); return true;
    }
    stop() { if (this._run) this.finish(false, 'İptal edildi.'); }
    /* user: kumandayı kullanıcı devraldı, program geri çekilirken hiçbir şeye dokunmaz */
    finish(ok, why, user) { const r = this._run; if (!r) return; if (!ok && !user && r.abort) r.abort(r); this._end(r, ok, ok ? r.done || 'Tamamlandı.' : why); this.save(); this.onChange(); }
    _end(r, ok, text) { this._run = null; this.last = { name: r.name, title: r.title, ok, text }; this.log(r.title + (ok ? ': ' : ' kesildi: ') + text); }
    /* Kullanıcı bir kumandaya elle dokundu: çalışan program denetimi bırakır */
    manual(k) {
      const r = this._run; if (!r) return; const own = r.name === 'stop' ? ['tla', 'starter', 'fadec', 'boost', 'lpv'] : r.test ? ['tla', 'fuel', 'fadec', 'fire', 'rev'] : ['tla', 'power', 'lpv', 'boost', 'air', 'mode', 'starter', 'ign', 'fuel', 'fadec', 'fire', 'rev'];
      if (own.includes(k)) this.finish(false, k === 'tla' ? 'Gaz kolu elle oynatıldı.' : 'Kumandaya elle dokunuldu.', true);
    }
    gas(v) { this._set(v); if (this._run) this._run.tla = this.e.tla; }

    step(dt) {
      if (!(dt > 0)) return; this._rates(dt); this._record(dt);
      const r = this._run; if (!r) return; r.t += dt; r.T += dt;
      const e = this.e; if (Math.abs(e.tla - r.tla) > .3) { this.finish(false, 'Gaz kolu elle oynatıldı.', true); return; }
      if (e.f.seized) { this.finish(false, 'Dış mil kilitlendi.'); return; }
      if (r.test && !this.running) { this.finish(false, 'Motor durdu.'); return; }
      let ticked = false;
      for (let k = 0; k < 40 && this._run === r; k++) {
        const s = r.steps[r.i]; if (!s) { this.finish(true); return; }
        if (!r.on) { r.on = true; r.t = 0; if (s.do) s.do(r); this._text(r, s); this.onChange(); } else if (s.tick && !ticked) { ticked = true; s.tick(r, dt); }
        const bad = s.watch && s.watch(r); if (bad) { this.finish(false, bad); return; }
        if (!s.until || s.until(r)) { r.i++; r.on = false; continue; }
        if (s.timeout && r.t >= s.timeout) {
          const f = typeof s.fail === 'function' ? s.fail(r) : s.fail; if (typeof f === 'string') { this.finish(false, f); return; }
          if (Array.isArray(f)) r.steps.splice(r.i + 1, r.steps.length, ...f); r.i++; r.on = false; continue;
        }
        this._text(r, s); return;
      }
    }
    _text(r, s) { const t = typeof s.text === 'function' ? s.text(r) : s.text; if (t) r.text = t; }
    /* 1 saniyelik pencerede N1, EGT, türbin metali ve uç boşluğunun değişim hızı */
    _rates(dt) { const w = this._w, e = this.e; w.t += dt; if (w.t < 1) return; const v = [e.n1, e.egt, e.tMetal, e.sys.clr]; if (w.v) w.d = v.map((x, i) => Math.abs(x - w.v[i]) / w.t); w.v = v; w.t = 0; }
    stable() { const d = this._w.d; return d[0] < STABLE.n1 && d[1] < STABLE.egt && d[2] < STABLE.metal; }
    /* ısıl oturma: disk ve gövde ısındıkça uç boşluğu, onunla EGT ve SFC kayar */
    soaked() { return this.stable() && this._w.d[2] < .5 && this._w.d[3] < STABLE.clr; }

    /* Başlatma koşulu: engel varsa metin döner */
    check(name) {
      const e = this.e, f = e.f, b = this.busy && this.busy(); if (b) return b;
      if (f.seized) return 'Dış mil kilitli; önce motoru onarın.';
      if (name === 'stop') return this.still && !e.fuelLever && !e.s.boost && !e.s.lpv ? 'Motor zaten durmuş.' : null;
      if (f.fire) return 'Motor yangını var; önce yangını söndürün.';
      if (name === 'start' || name === 'motor') {
        if (e.flame > .02 || (e.fuelLever && e.n2 > .5)) return 'Motor çalışıyor.';
        if (e.fireHandle) return 'Yangın kolu çekili; önce yerine itin.';
        if (f.damage > .3) return 'Fan ya da türbin hasarlı; önce motoru onarın.';
        return null;
      }
      if (!this.running) return 'Motor çalışmıyor; önce çalıştırın.';
      if (e.starter || e.n2 < .56) return 'Motor henüz rölantiye ulaşmadı.';
      if (e.mach > .02) return 'Ölçüm durağan havada yapılır; Mach 0 seçin.';
      if (!e.s.fadec) return 'FADEC elle kipte; kanal A ya da B seçin.';
      if (e.reverser || e.rev > .02) return 'Ters itki açık; önce kapatın.';
      return null;
    }

    /* ---------- diziler ---------- */
    /* Hücre hazırlığı: güç → havalandırma → yakıt vanası → besleme pompası → yağ → marş havası → izin */
    _prep(mode) {
      const e = this.e, s = e.s, y = () => e.sys;
      return [
        { text: 'Elektrik gücü veriliyor', w: 2, do: () => { s.power = true; }, until: () => y().v28 > 22, timeout: 10, fail: 'Baralara elektrik gelmedi.' },
        { text: 'Havalandırma açılıyor', w: 2, do: r => { r.wait = s.vent ? 0 : 2; s.vent = true; }, until: r => r.t >= r.wait },
        { text: 'Ana yakıt vanası açılıyor', w: 3, do: () => { s.lpv = true; }, until: () => y().lpvPos > .95, timeout: 15, fail: 'Ana yakıt vanası açılmadı.' },
        { text: () => `Besleme pompası: ${nf(y().pf)} psi, en az 20 psi gerekli`, w: 4, do: () => { s.boost = true; }, until: () => y().pf >= 20, timeout: 15, fail: () => `Yakıt giriş basıncı ${nf(y().pf)} psi’de kaldı; ${e.f.pump ? 'besleme pompası arızalı.' : 'en az 20 psi gerekli.'}` },
        { text: () => `Yağ ısıtılıyor: ${nf(e.oilT)} °C, en az −20 °C gerekli`, w: e.oilT < -20 ? 60 : 0, do: r => { r.cold = e.oilT < -20; if (r.cold) s.oilH = true; }, until: () => e.oilT >= -20, timeout: 1200, fail: () => `Yağ ${nf(e.oilT)} °C’de kaldı; ısıtıcı yetmedi.` },
        { text: () => `Marş havası: ${nf(y().pa)} psi, en az 30 psi gerekli`, w: 4, do: () => { s.air = true; if (s.airSet < 40) s.airSet = 45; }, until: () => y().pa >= 30, timeout: 15, fail: () => `Marş havası ${nf(y().pa)} psi’de kaldı; en az 30 psi gerekli.` },
        { text: mode ? 'Kip: kuru çevirme' : 'Kip normal, FADEC A, gaz rölanti', w: 1, do: () => { this.gas(0); e.fuelLever = false; e.reverser = false; s.ign = 0; s.mode = mode; s.fadec = e.f.chA && !e.f.chB ? 2 : 1; }, until: r => r.t >= .5 && !e.permit().length, timeout: 6, fail: () => 'Marş izni yok: ' + e.permit().join(', ') + '.' }];
    }
    _cutStart() { const e = this.e; e.fuelLever = false; e.starter = false; e.s.ign = 0; e.s.mode = 0; }
    _start() {
      const e = this.e, s = e.s, y = () => e.sys;
      const cranking = () => !e.starter ? (e.f.sav ? 'Marş vanası takılı kaldı; marş motoru hava almıyor.' : 'Marş devreden çıktı.') : null;
      const egt = () => e.egt > J.LIM.EGTstart ? `Sıcak çalıştırma: EGT ${nf(e.egt)} °C, yakıt kesildi.` : null;
      const light = name => ({ text: () => `Yakıt açık, ateşleyici ${name} çakıyor; alev bekleniyor`, w: 5, do: () => { e.fuelLever = true; }, watch: () => e.fuelLever ? cranking() || egt() : 'Yakıt elle kesildi.', until: () => e.flame > .3, timeout: 15 });
      const tail = () => [
        { text: () => `Rölantiye hızlanıyor: N2 %${nf(e.n2 * 100, 1)}, EGT ${nf(e.egt)} °C`, w: 30, watch: () => !e.fuelLever ? 'Yakıt elle kesildi.' : e.flame < .02 ? 'Alev söndü.' : egt(), until: () => e.n2 >= .57, timeout: 100, fail: () => `N2 %${nf(e.n2 * 100, 1)}’de takıldı; marş gücü yetmedi.` },
        { text: 'Ateşleme ve marş havası kapatılıyor, koruma kuruluyor', w: 3, do: r => { s.ign = 0; e.starter = false; s.air = false; s.guard = true; if (r.cold) s.oilH = false; }, until: r => r.t >= 2 }];
      const spin = { text: () => `Marş: N2 %${nf(e.n2 * 100, 1)}, yakıt için %22 bekleniyor`, w: 20, do: () => { s.ign = 1; e.starter = true; }, watch: r => r.t > 1 ? cranking() : null, until: () => e.n2 >= .22, timeout: 60, fail: () => `N2 %${nf(e.n2 * 100, 1)}’de kaldı, %22’ye ulaşmadı; ${e.f.sav ? 'marş vanası açılmıyor.' : 'marş havasını denetleyin.'}` };
      const first = light('A'); first.fail = () => {
        this.log('Ateşleyici A ile alev tutmadı; B ile yeniden denenecek');
        return [{ text: r => `Yakıt kesildi, yanmamış yakıt üfleniyor: ${nf(Math.max(0, 25 - r.t))} s`, w: 25, do: () => { e.fuelLever = false; s.ign = 0; }, watch: cranking, until: r => r.t >= 25 },
        { text: 'Ateşleyici B seçildi', w: 1, do: () => { s.ign = 2; }, until: r => r.t >= .5 },
        Object.assign(light('B'), { fail: () => `İki ateşleyiciyle de alev tutmadı; ${e.f.pump || y().pf < 10 ? 'yakıt basıncını' : 'ateşleme devresini'} denetleyin.` }), ...tail()];
      };
      return { steps: [...this._prep(0), spin, first, ...tail()], done: 'Motor rölantide.', abort: () => { if (e.n2 < .57) this._cutStart(); } };
    }
    _motor() {
      const e = this.e, s = e.s, y = () => e.sys;
      return {
        steps: [...this._prep(1),
        { text: r => `Kuru çevirme: ${nf(Math.max(0, 25 - r.t))} s, N2 %${nf(e.n2 * 100)}, yanmamış yakıt ${nf(y().pool * 1000)} g`, w: 27, do: () => { e.starter = true; }, watch: r => r.t > 1 && !e.starter ? (e.f.sav ? 'Marş vanası takılı kaldı.' : 'Marş devreden çıktı.') : null, until: r => r.t >= 25 && y().pool < .002, timeout: 70, fail: () => `Yanmamış yakıt bitmedi (${nf(y().pool * 1000)} g).` },
        { text: 'Marş kapatılıyor, kip normale dönüyor', w: 3, do: () => { e.starter = false; }, until: r => r.t >= 2 }, { do: () => { s.mode = 0; s.air = false; } }],
        done: 'Motorun içindeki yakıt temizlendi.', abort: () => this._cutStart()
      };
    }
    _stop() {
      const e = this.e, s = e.s, y = () => e.sys;
      return {
        steps: [
          { text: 'Gaz rölantiye alınıyor, jeneratör ve hidrolik ayrılıyor', w: 6, do: () => { this.gas(0); e.starter = false; e.reverser = false; s.ign = 0; s.gen = false; s.hyd = false; s.bleed = 0; }, until: r => r.t >= 1 && (!this.running || e.n1 < .3), timeout: 25, fail: () => null },
          { text: () => `Rölantide soğuyor: türbin diski ${nf(y().disk)} °C, ${COOL} °C altı bekleniyor`, w: 60, until: () => !this.running || y().disk < COOL, timeout: 400, fail: () => null },
          { text: () => `Yakıt kesildi, miller yavaşlıyor: N2 %${nf(e.n2 * 100)}`, w: 30, do: () => { e.fuelLever = false; }, until: () => e.n2 < .05, timeout: 240, fail: () => null },
          { text: 'Besleme pompası ve ana yakıt vanası kapatılıyor', w: 3, do: () => { s.boost = false; s.lpv = false; s.air = false; }, until: () => y().lpvPos < .05, timeout: 15, fail: 'Ana yakıt vanası kapanmadı.' }],
        done: 'Motor durdu, yakıt hattı kapalı.'
      };
    }
    /* Testlerin ortak ölçüm düzeni ve rölantiye dönüşü */
    _setup(r) {
      const s = this.e.s, want = { bleed: 0, ai: false, gen: false, hyd: false, acc: true, idle: 0 }; r.test = true; let ch = false;
      for (const k in want) if (s[k] !== want[k]) { s[k] = want[k]; ch = true; } if (ch) this.log('Ölçüm düzeni: hava alma, jeneratör ve hidrolik kapalı, uç boşluğu denetimi açık, yer rölantisi');
    }
    _surged(r) { return this.e.surgeCount > r.sc ? 'Kompresör surge’e girdi; gaz rölantiye alındı.' : null; }
    _perf(r) {
      const idle = () => this.gas(0), steps = [{ do: () => this._setup(r) }];
      for (const v of PTS) steps.push(
        { text: q => `${v ? 'Gaz %' + v : 'Rölanti'}: ${v === 100 && this.stable() ? 'ısıl oturma' : 'kararlılık'} bekleniyor (${nf(q.t)} s)`, w: v === 100 ? 70 : 9, do: () => this.gas(v), watch: q => this._surged(q), until: q => q.t >= 5 && (v === 100 ? this.soaked() : this.stable()), timeout: v === 100 ? 90 : 25, fail: () => null },
        { w: .1, do: () => { const p = this.record(r.id); if (v === 100 && p) Object.assign(this.cur.r, { Fc: p.Fc, sfcc: p.sfcc, egtc: p.egtc, tMetal: p.tMetal }); } });
      steps.push({ text: 'Gaz rölantiye alınıyor', w: 4, do: idle, until: q => q.t >= 4 });
      return { steps, done: `${PTS.length} nokta ölçüldü.`, abort: idle };
    }
    _accel(r) {
      const e = this.e, idle = () => this.gas(0), save = t => { const b = this.cur; b.accel = { t, smMin: r.sm }; b.r.accel = t; b.r.smMin = r.sm; };
      return {
        steps: [{ do: () => this._setup(r) },
        { text: 'Rölantide kararlılık bekleniyor', w: 10, do: idle, until: q => q.t >= 5 && e.n1 < .35 && this.stable(), timeout: 45, fail: () => null },
        {
          text: q => `Tam gaz: N1 %${nf(e.n1 * 100, 1)}, ${nf(q.t, 1)} s`, w: 8, do: q => { q.sm = 99; q.sc = e.surgeCount; this.gas(100); },
          tick: q => { q.sm = Math.min(q.sm, e.a.smH); }, watch: q => { const s = this._surged(q); if (s) { q.sm = Math.min(0, q.sm); save(null); } return s; },
          until: q => { if (e.n1 < .95 * e.n1Max()) return false; save(q.t); q.done = `N1 %95’e ${nf(q.t, 1)} saniyede ulaştı, en düşük surge payı %${nf(q.sm, 1)}.`; return true; },
          timeout: 25, fail: () => { save(null); return `N1 25 saniyede %95’e ulaşmadı (%${nf(e.n1 * 100, 1)}).`; }
        },
        { text: 'Tam güçte 3 saniye', w: 3, until: q => q.t >= 3 }, { text: 'Gaz rölantiye alınıyor', w: 4, do: idle, until: q => q.t >= 4 }], abort: idle
      };
    }
    _vib(r) {
      const e = this.e, idle = () => this.gas(0), RAMP = 70, sweep = [], sum = [0, 0]; let n = 0, last = -1;
      const take = q => { if (q.T - last < .25) return; last = q.T; const n1 = e.n1 * 100; sweep.push([+n1.toFixed(2), +e.vib.toFixed(3)]); if (n1 >= 90 && n1 <= 100) { const v = vec(e.vibVec.a, e.vibVec.ph); sum[0] += v[0]; sum[1] += v[1]; n++; } };
      return {
        steps: [{ do: () => this._setup(r) },
        { text: 'Rölantide kararlılık bekleniyor', w: 8, do: idle, until: q => q.t >= 5 && e.n1 < .35 && this.stable(), timeout: 45, fail: () => null },
        { text: () => `Gaz yavaşça açılıyor: N1 %${nf(e.n1 * 100, 1)}, titreşim ${nf(e.vib, 1)}`, w: RAMP, tick: q => { this.gas(Math.min(100, q.t / RAMP * 100)); take(q); }, watch: q => this._surged(q), until: q => q.t >= RAMP },
        { text: 'Tam güçte titreşim okunuyor', w: 4, tick: take, watch: q => this._surged(q), until: q => q.t >= 4 },
        {
          w: .1, do: q => {
            const b = this.cur; b.sweep = sweep; b.vibMax = Math.max(...sweep.map(x => x[1])); b.r.vibMax = b.vibMax;
            if (n) { const v = [sum[0] / n, sum[1] / n]; b.bal.push({ g: e.trim.g, deg: e.trim.deg, a: Math.hypot(...v), ph: deg(v) }); if (b.bal.length > 12) b.bal.shift(); }
            q.done = `En yüksek titreşim ${nf(b.vibMax, 1)}.`;
          }
        },
        { text: 'Gaz rölantiye alınıyor', w: 4, do: idle, until: q => q.t >= 4 }], abort: idle
      };
    }

    /* ---------- ölçüm ve kayıt ---------- */
    /* Anlık nokta; run: güç eğrisi numarası (elle alınan noktada yok) */
    record(run) {
      if (!this.running) { this.log('Ölçüm noktası için motor çalışmalı'); return null; }
      const p = { ...J.reduce(this.e), id: ++this._id, build: this.cur.no, stable: this.stable(), run: run || 0 }; this.cur.points.push(p);
      if (!run) this.log(`Nokta ${p.id} alındı${p.stable ? '' : ' (kararsız)'}`); this.save(); this.onChange(); return p;
    }
    removePoint(id) { for (const b of this.builds) { const i = b.points.findIndex(p => p.id === id); if (i >= 0) { b.points.splice(i, 1); this.save(); this.onChange(); return true; } } return false; }
    toggleRec() { this.rec = !this.rec; if (this.rec) { this.rows = []; this._rt = 1; } this.log(this.rec ? 'Kayıt başladı' : `Kayıt durdu: ${nf(this.rows.length)} satır`); this.onChange(); return this.rec; }
    _record(dt) {
      if (!this.rec) return; this._rt += dt; if (this._rt < 1 / REC_HZ - 1e-6) return; this._rt = this._rt > .3 ? 0 : this._rt - 1 / REC_HZ;
      const e = this.e, y = e.sys; this.rows.push([e.t, e.tla, e.n1 * 100, e.n2 * 100, e.egt, e.a.ff, e.a.thrust / 1e3, e.a.opr, e.a.smH, e.vib, e.oilP, e.oilT, e.tMetal - 273.15, y.pf, y.pa]); if (this.rows.length > REC_MAX) this.rows.shift();
    }
    /* kind: 'rec' zaman kaydı, 'points' ölçüm noktaları; verilmezse kayıt varsa kayıt */
    csv(kind) {
      const c = (v, d) => v == null || !isFinite(v) ? '' : (+v).toFixed(d).replace('.', ','), out = (h, rows) => [h.map(x => x[0]).join(';'), ...rows.map(r => r.map((v, i) => typeof v === 'string' ? v : c(v, h[i][1])).join(';'))].join('\r\n') + '\r\n';
      if ((kind || (this.rows.length ? 'rec' : 'points')) === 'rec') return out([['Zaman (s)', 1], ['Gaz (%)', 1], ['N1 (%)', 2], ['N2 (%)', 2], ['EGT (°C)', 1], ['Yakıt (kg/h)', 0], ['İtki (kN)', 2], ['Toplam basınç oranı', 2], ['HPC surge payı (%)', 1], ['Titreşim', 2], ['Yağ basıncı (psi)', 1], ['Yağ sıcaklığı (°C)', 1], ['Türbin metal sıcaklığı (°C)', 0], ['Yakıt girişi (psi)', 1], ['Marş havası (psi)', 1]], this.rows);
      const K = [['Nokta', 'id', 0], ['Yapı', 'build', 0], ['Kararlı', 'stable'], ['Gaz (%)', 'tla', 1], ['İrtifa (m)', 'alt', 0], ['T2 (K)', 'T2', 1], ['P2 (Pa)', 'P2', 0], ['N1 (%)', 'n1', 2], ['N2 (%)', 'n2', 2], ['İtki (kN)', 'F', 2], ['Yakıt (kg/h)', 'ff', 0], ['SFC (g/kN·s)', 'sfc', 3], ['EGT (°C)', 'egt', 1], ['Toplam basınç oranı', 'opr', 2], ['By-pass oranı', 'bpr', 2], ['HPC surge payı (%)', 'smH', 1], ['LPC surge payı (%)', 'smL', 1], ['Türbin metal sıcaklığı (°C)', 'tMetal', 0], ['Titreşim', 'vib', 2], ['Düz. N1 (%)', 'n1c', 2], ['Düz. itki (kN)', 'Fc', 2], ['Düz. yakıt (kg/h)', 'ffc', 0], ['Düz. SFC (g/kN·s)', 'sfcc', 3], ['Düz. EGT (°C)', 'egtc', 1]];
      return out(K.map(k => [k[0], k[2]]), this.builds.flatMap(b => b.points).map(p => K.map(k => k[1] === 'stable' ? (p.stable ? 'evet' : 'hayır') : p[k[1]])));
    }

    /* ---------- yapılar ---------- */
    fit(cfg) { const c = { ...this.cur.cfg }; for (const f of J.CFG) if (cfg && isFinite(cfg[f.k]) && cfg[f.k] !== null) c[f.k] = +(clamp(Math.round((+cfg[f.k] - f.min) / f.step) * f.step + f.min, f.min, f.max)).toFixed(4); return c; }
    changes(cfg) { const c = this.fit(cfg); return J.CFG.filter(f => Math.abs(c[f.k] - this.cur.cfg[f.k]) > 1e-6); }
    daysFor(cfg) { return this.changes(cfg).reduce((a, f) => a + f.days, 0); }
    newBuild(cfg) {
      if (!this.still || this._run) { this.log('Yeni yapı için motor durmalı'); return null; }
      const ch = this.changes(cfg); if (!ch.length) { this.log('Tasarımda değişiklik yok'); return null; }
      const p = this.cur, b = this.blank(p.no + 1, this.fit(cfg), this.e.trim, p.days + this.daysFor(cfg)); b.bal = p.bal.map(x => ({ ...x })); // fan değişmediği için denge ölçümleri geçerli kalır
      this.e.setCfg(b.cfg); this.builds.push(b); this.last = null; this.log(`Yapı ${b.no} kuruldu: ${ch.map(f => f.name.toLocaleLowerCase('tr-TR')).join(', ')}`); this.save(); this.onChange(); return b;
    }
    setTrim(g, d) {
      if (!this.still || this._run) { this.log('Denge ağırlığı için motor durmalı'); return false; }
      if (!isFinite(g) || !isFinite(d)) return false;
      const t = { g: clamp(Math.round(g / GSTEP) * GSTEP, 0, GMAX), deg: ((Math.round(d * HOLES / 360) * 360 / HOLES) % 360 + 360) % 360 }, b = this.cur;
      this.e.trim = { ...t }; b.trim = { ...t }; b.sweep = []; b.vibMax = null; delete b.r.vibMax; this.log(t.g ? `Fana ${t.g} g ağırlık takıldı (${t.deg}°)` : 'Fan denge ağırlığı çıkarıldı'); this.save(); this.onChange(); return true;
    }
    /* Etki katsayısı yöntemi: V = V0 + α·W. Farklı ağırlıklı son iki ölçümden α bulunur,
       takılabilir ağırlıklar içinden kalan titreşimi en küçük yapan seçilir. */
    solveTrim() {
      const b = this.cur.bal, m = b[b.length - 1]; if (!m) return null; const W1 = vec(m.g, m.deg), V1 = vec(m.a, m.ph);
      for (let i = b.length - 2; i >= 0; i--) {
        const W0 = vec(b[i].g, b[i].deg), dW = [W1[0] - W0[0], W1[1] - W0[1]]; if (Math.hypot(...dW) < GSTEP * .9) continue;
        const V0 = vec(b[i].a, b[i].ph), al = cdiv([V1[0] - V0[0], V1[1] - V0[1]], dW); if (Math.hypot(...al) < 1e-5) return null;
        let best = null; for (let h = 0; h < HOLES; h++) for (let g = 0; g <= GMAX; g += GSTEP) { const w = vec(g, h * 360 / HOLES), d = cmul(al, [w[0] - W1[0], w[1] - W1[1]]), res = Math.hypot(V1[0] + d[0], V1[1] + d[1]); if (!best || res < best.res - 1e-9) best = { g, deg: h * 360 / HOLES, res }; }
        const own = Math.hypot(...V1); return own <= best.res + .03 ? { g: m.g, deg: m.deg, res: own } : best; // belirgin kazanç yoksa takılı ağırlık kalsın
      }
      return null;
    }
    /* Hedef durumu: true tuttu, false tutmadı, null ölçülmedi */
    met(t, b) { b = b || this.cur; const v = b.r[t.k]; return v == null ? t.k === 'accel' && b.accel ? false : null : this.judge(t, v); }
    judge(t, v) { return v != null && (t.op === '>=' ? v >= t.val - 1e-9 : v <= t.val + 1e-9); }
    hits(b) { return J.TARGETS.filter(t => this.met(t, b) === true).length; }

    /* ---------- ön hesap işleri ----------
       predict: taslağın 7 hedef değeri → done({Fc, sfcc, …, rub}); null değer surge, rub ani gazda uç sürtmesi demektir.
       effects: her ayar bir adım artınca hedeflerdeki değişim → done({base, rows: [{k, step, d}]}).
       Aynı türden yeni iş öncekini iptal eder; iptal edilen işin done'ı null alır. */
    predict(cfg, trim, done) { return this._job('predict', this._memoSim(this.fit(cfg), trim || this.cur.trim), done); }
    effects(cfg, trim, done) { return this._job('effects', this._sweep(this.fit(cfg), trim || this.cur.trim), done); }
    job(kind) { return this._jobs[kind] || null; }
    cancel(kind) { const j = this._jobs[kind]; if (!j) return; delete this._jobs[kind]; j.done(null); }
    _job(kind, gen, done) {
      this.cancel(kind); const j = this._jobs[kind] = { kind, p: 0, done: done || (() => { }), cancel: () => { if (this._jobs[kind] === j) this.cancel(kind); } };
      const tick = () => {
        if (this._jobs[kind] !== j) return; const t0 = now(); let r; try { do r = gen.next(); while (!r.done && now() - t0 < SLICE); } catch (x) { this.log('Ön hesap yapılamadı: ' + x.message); this.cancel(kind); return; }
        if (r.done) { delete this._jobs[kind]; j.done(r.value); } else { j.p = r.value; later(tick); }
      }; later(tick); return j;
    }
    *_memoSim(cfg, trim) {
      const key = JSON.stringify([J.CFG.map(f => cfg[f.k]), trim.g, trim.g ? trim.deg : 0]), M = this._memo; let r = M.get(key); if (r) return { ...r };
      r = yield* simulate(cfg, trim); M.set(key, r); if (M.size > CACHE) M.delete(M.keys().next().value); return { ...r };
    }
    *_sweep(cfg, trim) {
      const N = J.CFG.length + 1, one = function* (g, i) { for (; ;) { const x = g.next(); if (x.done) return x.value; yield (i + x.value) / N; } }, base = yield* one(this._memoSim(cfg, trim), 0), rows = []; let i = 0;
      for (const f of J.CFG) { // üst sınırdaki ayarda bir adım azaltılıp işaret çevrilir
        const s = cfg[f.k] + f.step > f.max + 1e-9 ? -1 : 1, r = yield* one(this._memoSim({ ...cfg, [f.k]: +(cfg[f.k] + s * f.step).toFixed(4) }, trim), ++i), d = {}; for (const t of J.TARGETS) d[t.k] = r[t.k] == null || base[t.k] == null ? null : (r[t.k] - base[t.k]) * s; rows.push({ k: f.k, step: f.step, d });
      }
      return { base, rows };
    }

    /* ---------- rapor: etkin yapı, düz metin, sabit sütunlu ---------- */
    report(date) {
      const b = this.cur, q = this.builds[this.builds.length - 2] || null, T = J.TARGETS, L = [], hold = t => t.g ? `${nf(t.g)} g, ${nf(t.deg)}°` : 'yok';
      const df = (x, y, d) => x == null || y == null ? '–' : Math.abs(x - y) < .5 * 10 ** -d ? '0' : (x > y ? '+' : '−') + nf(Math.abs(x - y), d);
      const sec = (t, rows, left) => { L.push('', t, '-'.repeat(t.length)); const W = rows[0].map((_, i) => Math.max(...rows.map(r => r[i].length))); for (const r of rows) L.push(r.map((x, i) => i < left ? x.padEnd(W[i]) : x.padStart(W[i])).join('  ')); }, un = t => t.name + (t.unit ? ` (${t.unit})` : '');
      L.push('Motor geliştirme test raporu', '============================', 'Tarih        : ' + (date || new Date()).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }), `Yapı         : ${b.no}, toplam ${nf(b.days)} gün`, 'Karşılaştırma: ' + (q ? `yapı ${q.no}` : 'önceki yapı yok'), `Tutan hedef  : ${this.hits(b)}/${T.length}` + (q ? ` (yapı ${q.no}: ${this.hits(q)}/${T.length})` : ''));
      const cv = (f, x) => f.k === 'mat' ? ['yönlü katılaşmış', 'tek kristal'][x.cfg.mat] : nf(x.cfg[f.k], f.dec), h = q ? ['Yapı ' + q.no, 'Fark'] : [];
      sec('Ayarlar', [['Ayar', 'Yapı ' + b.no, ...h], ...J.CFG.map(f => [un(f), cv(f, b), ...(q ? [cv(f, q), f.k === 'mat' ? (b.cfg.mat === q.cfg.mat ? '0' : 'değişti') : df(b.cfg[f.k], q.cfg[f.k], f.dec)] : [])])], 1);
      const st = t => { const m = this.met(t, b); return m === null ? 'ölçülmedi' : m ? 'tuttu' : b.r[t.k] == null ? 'surge' : 'tutmadı'; };
      sec('Hedefler', [['Hedef', 'Durum', 'İstenen', 'Ölçülen', ...h], ...T.map(t => [un(t), st(t), (t.op === '>=' ? '≥ ' : '≤ ') + nf(t.val, t.dec), nf(b.r[t.k], t.dec), ...(q ? [nf(q.r[t.k], t.dec), df(b.r[t.k], q.r[t.k], t.dec)] : [])])], 2);
      if (b.points.length) sec('Ölçüm noktaları (ISA deniz seviyesine düzeltilmiş)', [['No', 'Durum', 'Gaz %', 'N1 %', 'İtki kN', 'SFC g/kN·s', 'EGT °C', 'Yakıt kg/h', 'Metal °C', 'HPC payı %', 'Titreşim'], ...b.points.map(p => [nf(p.id), p.stable ? 'kararlı' : 'kararsız', nf(p.tla), nf(p.n1c, 1), nf(p.Fc, 1), nf(p.sfcc, 2), nf(p.egtc), nf(p.ffc), nf(p.tMetal), nf(p.smH, 1), nf(p.vib, 1)])], 2); else L.push('', 'Ölçüm noktası yok.');
      const s = this.solveTrim(); if (b.bal.length) sec('Fan dengesi (N1 %90–100 ortalaması)', [['Ölçüm', 'Ağırlık', 'Titreşim ips', 'Faz °'], ...b.bal.map((m, i) => [String(i + 1), hold(m), nf(m.a, 2), nf(m.ph)])], 2); else L.push('', 'Fan dengesi ölçülmedi.');
      L.push('', 'Takılı ağırlık: ' + hold(b.trim), 'Hesaplanan çözüm: ' + (s ? `${hold(s)}, beklenen artık ${nf(s.res, 2)} ips` : 'yetersiz ölçüm'), '', 'Bütün değerler benzetim modelinden gelir; gerçek motor ölçümü değildir.'); return L.map(x => x.trimEnd()).join('\r\n') + '\r\n';
    }

    /* ---------- saklama ---------- */
    dump() { const sh = (k, v) => typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(6) : v; return JSON.parse(JSON.stringify({ v: 1, builds: this.builds }, sh)); }
    restore(o) {
      if (!this.still || this._run || !o || o.v !== 1 || !Array.isArray(o.builds) || !o.builds.length) return false;
      const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d, arr = v => Array.isArray(v) ? v : [], obj = v => v && typeof v === 'object' ? v : {}, out = [];
      const base = this.blank(1, J.BASE, null, 0).cfg; let id = 0, runs = 0;
      for (const x of o.builds) {
        const s = obj(x), cfg = { ...base }; for (const f of J.CFG) cfg[f.k] = clamp(num(obj(s.cfg)[f.k], base[f.k]), f.min, f.max);
        const b = this.blank(out.length + 1, cfg, { g: clamp(num(obj(s.trim).g, 0), 0, GMAX), deg: num(obj(s.trim).deg, 0) }, Math.max(0, num(s.days, 0)));
        for (const p of arr(s.points)) { const q = {}; for (const k in obj(p)) if (p[k] === null || typeof p[k] === 'boolean' || num(p[k]) !== undefined) q[k] = p[k]; if (num(q.Fc) === undefined || num(q.n1) === undefined) continue; q.id = ++id; q.build = b.no; q.stable = !!q.stable; q.run = num(q.run, 0); runs = Math.max(runs, q.run); b.points.push(q); }
        b.sweep = arr(s.sweep).filter(p => Array.isArray(p) && num(p[0]) !== undefined && num(p[1]) !== undefined).map(p => [p[0], p[1]]);
        b.vibMax = num(s.vibMax, null); if (s.accel && typeof s.accel === 'object') b.accel = { t: num(s.accel.t, null), smMin: num(s.accel.smMin, 0) };
        for (const t of J.TARGETS) { const v = num(obj(s.r)[t.k]); if (v !== undefined) b.r[t.k] = v; }
        b.bal = arr(s.bal).filter(m => ['g', 'deg', 'a', 'ph'].every(k => num(obj(m)[k]) !== undefined)).map(m => ({ g: m.g, deg: m.deg, a: m.a, ph: m.ph })); out.push(b);
      }
      this.builds = out; this._id = id; this._runs = runs; this.e.setCfg(this.cur.cfg); this.e.trim = { ...this.cur.trim }; this.onChange(); return true;
    }
    /* Tarayıcı belleği: kapalıysa ya da doluysa sessizce geçilir */
    save() { if (typeof window === 'undefined') return; try { localStorage.setItem(KEY, JSON.stringify(this.dump())); } catch (x) { } }
    load() { if (typeof window === 'undefined') return false; try { return this.restore(JSON.parse(localStorage.getItem(KEY))); } catch (x) { return false; } }
    /* Bütün yapıları siler, başlangıç tasarımına döner */
    clear() { if (!this.still || this._run) return false; this.builds = [this.blank(1, J.BASE, null, 0)]; this.e.setCfg(J.BASE); this.e.trim = { g: 0, deg: 0 }; this._id = this._runs = 0; this.last = null; this.save(); this.onChange(); return true; }
  }
  root.JetProgram = { Program, TITLES, COOL, GSTEP, GMAX, HOLES, KEY, simulate };
  if (typeof module !== 'undefined') module.exports = root.JetProgram;
})(typeof window !== 'undefined' ? window : globalThis);
