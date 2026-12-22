/* Turbofan fizik çekirdeği.
   İki milli, ayrık akışlı, yüksek by-pass oranlı bir motor (CFM56-7B sınıfı).
   Yöntem: bileşen hacimleri (inter-component volume) + Greitzer tipi kompresör dinamiği.
   Basınçlar, kompresör debileri ve mil hızları durum değişkenidir; surge ayrıca
   senaryolanmaz, kompresör haritasının pozitif eğimli bölgesinden kendiliğinden doğar.
   Birimler: SI (Pa, K, kg/s, W, N). Hem tarayıcıda hem Node'da çalışır. */
(function (root) {
  'use strict';
  const R = 287.05, GC = 1.4, CP = 1005, CPX = 1030, GH = 1.333, CPH = R * GH / (GH - 1), LHV = 43.1e6;
  const KC = R / CP, KX = R / CPX, KH = R / CPH, P0 = 101325, T0 = 288.15;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const N1RPM = 5175, N2RPM = 14460;               // %100 devir
  const W1 = N1RPM * Math.PI / 30, W2 = N2RPM * Math.PI / 30;
  const DT = 2.5e-4;
  const CRC = ((GC + 1) / 2) ** (GC / (GC - 1)), CRH = ((GH + 1) / 2) ** (GH / (GH - 1)); // kritik basınç oranları

  /* ---------- tasarım noktası: deniz seviyesi, statik, N1 = %100 ---------- */
  const D = {};
  (function design() {
    D.T2 = T0; D.P2 = P0 * 0.995;
    D.Wb = 297; D.Wc = 59; D.prF = 1.65; D.prL = 2.6; D.prH = 11.8;
    D.eF = 0.89; D.eL = 0.87; D.eH = 0.87; D.eHT = 0.90; D.eLT = 0.905; D.cool = 0.14;
    D.T13 = D.T2 * (1 + (D.prF ** KC - 1) / D.eF); D.P13 = D.P2 * D.prF;
    D.T25 = D.T2 * (1 + (D.prL ** KC - 1) / D.eL); D.P25 = D.P2 * D.prL;
    D.T3 = D.T25 * (1 + (D.prH ** KX - 1) / D.eH); D.P3 = D.P25 * D.prH;
    D.T4 = 1640; D.P4 = D.P3 * 0.95;
    const Wa = D.Wc * (1 - D.cool);
    D.Wf = Wa * CPH * (D.T4 - D.T3) / (LHV * 0.995 - CPH * D.T4);
    D.W4 = Wa + D.Wf; D.W45 = D.Wc + D.Wf;
    D.PH = D.Wc * CPX * (D.T3 - D.T25) + 90e3;      // + aksesuar gücü
    const T45h = D.T4 - D.PH / 0.99 / (D.W4 * CPH);
    D.prHT = (1 - (1 - T45h / D.T4) / D.eHT) ** (-1 / KH);
    D.T45 = (D.W4 * T45h * CPH + D.Wc * D.cool * D.T3 * CPX) / (D.W45 * CPH); D.P45 = D.P4 / D.prHT;
    D.PL = D.Wb * CP * (D.T13 - D.T2) + D.Wc * CP * (D.T25 - D.T2);
    D.T5 = D.T45 - D.PL / 0.99 / (D.W45 * CPH);
    D.prLT = (1 - (1 - D.T5 / D.T45) / D.eLT) ** (-1 / KH); D.P5 = D.P45 / D.prLT;
    const st = pr => Math.sqrt(1 - pr ** -2);
    D.k4 = D.W4 * Math.sqrt(D.T4) / D.P4 / st(D.prHT);
    D.k45 = D.W45 * Math.sqrt(D.T45) / D.P45 / st(D.prLT);
    D.A8 = D.W45 / nozzleFlux(D.P5, D.T5, P0, GH).f;
    D.A18 = D.Wb / nozzleFlux(D.P13 * 0.985, D.T13, P0, GC).f;
  })();

  /* Yakınsak lüle: birim alandan geçen debi, çıkış hızı, çıkış statik basıncı */
  function nozzleFlux(P, T, Pa, g, out) {
    out = out || {};
    if (P <= Pa) { out.f = -linRoot((Pa - P) / Pa) * 0.6 * Pa / Math.sqrt(R * T); out.v = 0; out.pe = Pa; out.M = 0; return out; }
    const crit = g === GH ? CRH : CRC, pr = P / Pa, cp = R * g / (g - 1);
    const npr = Math.min(pr, crit), Te = pr >= crit ? T * 2 / (g + 1) : T * pr ** (-(g - 1) / g);
    let v = Math.sqrt(2 * cp * Math.max(0, T - Te));
    if (pr < 1.02) v = Math.sqrt(2 * cp * T * (1 - 1.02 ** (-(g - 1) / g))) * (pr - 1) / 0.02;
    const pe = P / npr;
    out.f = pe / (R * Te) * v; out.v = v; out.pe = pe; out.M = v / Math.sqrt(g * R * Te); return out;
  }
  // sqrt'un sıfırdaki sonsuz eğimini yumuşatır (motor dururken titreşimi önler)
  function linRoot(y) { const e = 0.03; return y > e ? Math.sqrt(y) : y / Math.sqrt(e); }
  function stodola(k, Pu, Pd, T) {
    if (Pu >= Pd) { const r = Pd / Pu; return k * Pu / Math.sqrt(T) * linRoot(1 - r * r); }
    const r = Pu / Pd; return -0.5 * k * Pd / Math.sqrt(T) * linRoot(1 - r * r);
  }

  /* ---------- kompresör haritaları ---------- */
  function makeMap(prd, wcd, xd, s0, s1, a, p, eta) {
    const s = s0 + s1, A = (prd - 1) / (1 - s * (xd - 1) ** 2);
    return { A, wpk: wcd / xd, s0, s1, a, p, eta, xd };
  }
  const wcor = (W, T, P) => W * Math.sqrt(T / T0) / (P / P0);
  const MAPS = {
    fan: makeMap(D.prF, wcor(D.Wb, D.T2, D.P2), 1.12, 3, 3.5, 1.0, 2.0, D.eF),
    lpc: makeMap(D.prL, wcor(D.Wc, D.T2, D.P2), 1.12, 3, 4, 1.15, 2.0, D.eL),
    hpc: makeMap(D.prH, wcor(D.Wc, D.T25, D.P25), 1.12, 4, 7, 2.45, 3.35, D.eH)
  };
  const N25C = 1 / Math.sqrt(D.T25 / T0);           // HPC tasarım düzeltilmiş devri
  /* m: harita, n: bağıl düzeltilmiş devir, w: düzeltilmiş debi, sm: surge hattı kaydırma çarpanı */
  function compressor(m, n, w, sm, out) {
    n = Math.max(n, 0.02);
    const na = m.a === 1 ? n : n ** m.a, np = m.p === 2 ? n * n : n ** m.p, wp = m.wpk * na * sm, H = m.A * np, x = w / wp;
    let pr, d;
    if (x >= 1) {
      const lo = n < 0.5, nn = lo ? 0.5 : n, wr = m.wpk * (lo ? 0.5 ** m.a : na), C = (m.s0 + m.s1 * nn * nn) * m.A * (lo ? 0.5 ** m.p : np) / (wr * wr);
      const q = w - wp; pr = 1 + H - C * q * q; d = -2 * C * q;
      if (pr < 0.25) { pr = 0.25; }
    } else if (x >= 0) {
      // tepe noktasının solunda basınç hızla çöker: pozitif eğim = kararsız bölge (stall)
      const g0 = 0.28, t = clamp((x - 0.3) / 0.7, 0, 1); pr = 1 + H * (g0 + (1 - g0) * t * t * (3 - 2 * t)); d = H * (1 - g0) * 6 * t * (1 - t) / (0.7 * wp);
    } else { pr = 1 + H * (0.28 + 2.5 * x * x); d = 5 * H * x / wp; }
    out.pr = pr; out.d = d; out.x = x; out.H = H; out.wp = wp;
    const dx = clamp(x, 0, 1.6) - m.xd;
    out.eta = clamp(m.eta * (1 - 0.55 * dx * dx - 0.32 * (n - 1) * (n - 1)), 0.35, 0.93);
    return out;
  }

  function atmosphere(h, dISA) {
    let T, P;
    if (h < 11000) { T = T0 - 0.0065 * h; P = P0 * (T / T0) ** 5.2559; }
    else { T = 216.65; P = 22632 * Math.exp(-(h - 11000) * 9.80665 / (R * 216.65)); }
    return { T: T + dISA, P };
  }

  const LIM = { N1: 1.04, N2: 1.05, EGT: 950, EGTstart: 725 };

  /* ---------- yapı (tasarım) ayarları ---------- */
  const BASE = { cool: 0.14, clr: 0.45, a8: 1, a18: 1, vsv: 0, acc: 1, rate: 1, mat: 0 };
  const CFG = [
    { k: 'cool', name: 'Türbin soğutma havası', unit: '', min: 0.08, max: 0.20, step: 0.005, dec: 3, days: 45, text: 'Artırınca kanat metali soğur ve ömür uzar; yanmaya giden hava azaldığı için EGT ve özgül yakıt tüketimi yükselir.' },
    { k: 'clr', name: 'HPT montaj boşluğu', unit: 'mm', min: 0.25, max: 0.80, step: 0.01, dec: 2, days: 6, text: 'Daraltınca türbin verimi artar, EGT ve tüketim düşer; fazla dar olursa ani gazda kanat uçları gövdeye sürter ve boşluk kalıcı olarak büyür.' },
    { k: 'a8', name: 'Çekirdek lüle alanı', unit: '×', min: 0.90, max: 1.10, step: 0.005, dec: 3, days: 2, text: 'Büyütünce alçak basınç türbini daha çok iş alır, EGT düşer ve HPC yavaşlar; çekirdek jetinin itkisi azalır.' },
    { k: 'a18', name: 'Fan lülesi alanı', unit: '×', min: 0.90, max: 1.10, step: 0.005, dec: 3, days: 2, text: 'Büyütünce fan daha çok hava geçirir, tüketim ve EGT düşer; aynı devirde itki biraz azalır ve tasarımdan uzaklaştıkça kanal kaybı büyür.' },
    { k: 'vsv', name: 'VSV program kaydırması', unit: '°', min: -4, max: 6, step: 0.5, dec: 1, days: 1, text: 'Artı yönde stator kanatları daha kapalı çalışır: HPC surge payı büyür, kompresör verimi ve debisi düşer.' },
    { k: 'acc', name: 'Hızlanma yakıt şeridi', unit: '×', min: 0.70, max: 1.40, step: 0.02, dec: 2, days: 1, text: 'Yükseltince motor daha çabuk hızlanır; hızlanma sırasında surge payı erir ve EGT daha çok sıçrar.' },
    { k: 'rate', name: 'İtki sınıfı', unit: '×', min: 0.92, max: 1.06, step: 0.005, dec: 3, days: 1, text: 'Kalkış N1 devrini ölçekler: artırınca itki yükselir; EGT, metal sıcaklığı ve tüketim de yükselir. N1 hiçbir zaman %103,5 üst sınırını geçmez.' },
    { k: 'mat', name: 'Kanat malzemesi', unit: '', min: 0, max: 1, step: 1, dec: 0, days: 60, text: 'Tek kristal (1), yönlü katılaşmışa (0) göre aynı ömürde yaklaşık 45 K daha sıcak metale dayanır; ölçülen sıcaklıkları değiştirmez ve atölyede en uzun süren iştir.' }
  ];
  /* Hedefler: ISA deniz seviyesi, acc açık, bleed/gen/hyd kapalı. perf: tla 100 oturmuş nokta */
  const TARGETS = [
    { k: 'Fc', name: 'Kalkış itkisi', unit: 'kN', op: '>=', val: 116, dec: 1, test: 'perf' },
    { k: 'sfcc', name: 'Kalkış özgül yakıt tüketimi', unit: 'g/kN·s', op: '<=', val: 9.79, dec: 2, test: 'perf' },
    { k: 'egtc', name: 'Kalkış EGT', unit: '°C', op: '<=', val: 830, dec: 0, test: 'perf' },
    { k: 'tMetal', name: 'Türbin metal sıcaklığı', unit: '°C', op: '<=', val: 1070, dec: 0, test: 'perf' },
    { k: 'accel', name: 'Rölanti → %95 N1 süresi', unit: 's', op: '<=', val: 5.5, dec: 1, test: 'accel' },
    { k: 'smMin', name: 'Hızlanmada en düşük HPC surge payı', unit: '%', op: '>=', val: 9.4, dec: 1, test: 'accel' },
    { k: 'vibMax', name: 'Taramada en yüksek titreşim', unit: 'ips', op: '<=', val: 0.9, dec: 2, test: 'vib' }
  ];

  /* fan 1. harmonik titreşim modeli */
  const RAD = Math.PI / 180;
  const UNB = { g: 34, deg: 215 };                  // montajdan kalan fan dengesizliği (bilinmez, ölçümle bulunur)
  const VK = 0.0325, NCR = 0.72, ZET = 0.15, VPH = 40; // ips/g, kritik devir, sönüm oranı, algılayıcı açısı
  const BLEED = [0, 0.03, 0.055];                   // hava alma kademeleri (HPC debisi payı)
  /* HPT uç boşluğu: merkezkaç, kanat, disk büyümesi − gövde büyümesi (mm) */
  const CL = { w: 0.24, b: 0.24, d: 0.08, c: 0.34, off: 0.14, ref: 0.23, tb: 3, td: 90, tc: 30 };
  const lag = (dt, tau) => dt < tau ? dt / tau : 1;
  const TK = ['T4', 'T45', 'T5', 'T3', 'T25', 'T13'];
  const mom = (dt, W, K, P1, c, cor, P2) => W + dt * K * (P1 * c.pr - P2) / Math.max(0.35, 1 - dt * K * P1 * c.d * cor);
  const work = (T, c, k, n) => c.pr >= 1 ? T * (c.pr ** k - 1) / c.eta : T * (c.pr ** k - 1) * 0.7 * Math.min(1, n / 0.12);
  const turb = (T, Pu, Pd, eta, e, u) => Pu <= Pd || T < 100 ? 0 : eta * clamp(u * (2 - u), 0, 1) * T * e;

  class Engine {
    constructor() { this.listeners = []; this.cfg = Object.assign({}, BASE); this.trim = { g: 0, deg: 0 }; this.reset(); }
    on(f) { this.listeners.push(f); }
    emit(type, data) { for (const f of this.listeners) f(type, data); }

    /* eski adlar: arayüz ve testler bu üçünü bool gibi kullanır */
    get ign() { return this.s.ign > 0; }
    set ign(v) { this.s.ign = v ? this.s.ign || 3 : 0; }
    get fadec() { return this.sys.chan > 0; }
    set fadec(v) { this.s.fadec = v ? 1 : 0; this.channel(true); }
    get bleedOn() { return this.s.bleed > 0; }
    set bleedOn(v) { this.s.bleed = v ? 2 : 0; }

    /* Soğuk ve karanlık başlangıç. Yapı (cfg) ve denge ağırlığı (trim) korunur; aşınma ve arızalar silinir. */
    reset() {
      this.t = 0; this._o = null; this.wet = false; this.ext = false; // ext: uçakta öteki motorun jeneratörü barayı besler
      // kumandalar
      this.tla = 0; this.alt = 0; this.mach = 0; this.dISA = 0;
      this.s = {
        power: false, vent: false, lpv: false, boost: false, air: false, airSet: 45, mode: 0, ign: 0, fadec: 1, idle: 0,
        gen: false, genKW: 45, hyd: false, bleed: 0, ai: false, acc: true, oilH: false, guard: false
      };
      this.fuelLever = false; this.starter = false; this.reverser = false; this.fireHandle = false;
      this.sys = {
        v28: 0, v115: 0, hz: 0, kw: 0, pf: 0, lpvPos: 0, boostSp: 0, dpF: 0, tF: 15, hpp: 0, pfm: 0, pa: 0, sav: 0, stT: 15, pool: 0, ice: 0,
        clr: this.cfg.clr, cellT: 0, hydP: 0, dpO: 0, chip: 0, chan: 0, spark: false, disk: 15, trip: null, run: 0
      };
      this.vibVec = { a: 0, ph: 0 };
      // sistemlerin iç durumu: güç var mı, pompa kapasitesi, hat dolumu, tıkanma, havuz yanması, güç çekişi, hava alma…
      this._el = false; this._cap = 0; this._ln = 0; this._clog = 0; this._pb = 0; this._man = 0; this._px = 0; this._bl = 0; this._vis = 0;
      this._hb = this._hc = this._hd = 0; this._acv = 1; this._wear = 0; this._rubT = 0; this._rubV = 0; this._etaC = 1; this._chip = 0;
      this._vx = this._vy = 0; this._iceArm = false; this._shed = 0; this._lit = false; this._st0 = false; this._settle = false;
      this._gV = this._gE = this._gO = 0; this._blow = this._lt = this._hot = this._n1idle = 0;
      // arızalar
      this.f = {
        stall: false, vsv: false, oil: false, fire: false, hung: false, damage: 0, seized: false, sfc: 0,
        ignA: false, ignB: false, chA: false, chB: false, filter: false, pump: false, sav: false
      };
      // durum
      const a = atmosphere(0, 0);
      this.n1 = 0; this.n2 = 0;
      this.Wb = 0; this.W25 = 0; this.W3 = 0;
      this.P13 = this.P25 = this.P3 = this.P45 = this.P5 = a.P; this.P4 = a.P;
      this.T13 = this.T25 = this.T3 = this.T4 = this.T45 = this.T5 = a.T;
      this.wf = 0; this.wfCmd = 0; this.flame = 0; this.vbv = 1; this.tbv = 0; this.rev = 0;
      this.egt = a.T - 273.15; this.tMetal = a.T; this.oilT = a.T - 273.15; this.oilQ = 100; this.oilP = 0;
      this.vib = 0; this.surge = 0; this.surgeCount = 0; this.surgeHold = 0; this._rev = false;
      this.fireT = 0; this.bottles = 2; this.friction = 0; this.lifeUsed = 0; this.fuelUsed = 0;
      this.a = {}; this._c = {}; this._l = {}; this._h = {}; this._pn1 = 0; this._pn2 = 0; this._pegt = this.egt;
      this.ambient();
      this.update(0);
    }

    /* Yeni yapı: yalnız motor dururken. Verilmeyen anahtar değişmez; sökülüp takıldığı için sürtme aşınması silinir. */
    setCfg(o) {
      if (this.n2 > 0.05 || this.flame > 0.02) return false;
      const c = Object.assign({}, this.cfg);
      for (const d of CFG) if (o && o[d.k] != null && isFinite(o[d.k])) c[d.k] = clamp(+o[d.k], d.min, d.max);
      this.cfg = c; this._wear = 0; this.sys.clr = c.clr; return true;
    }

    /* Tesis kaynakları: açınca hatlar oturmuş hâle gelir */
    supply(on) {
      const s = this.s, y = this.sys; on = !!on;
      s.power = s.vent = s.lpv = s.boost = s.air = on;
      if (on) { y.v28 = 28; y.v115 = 115; y.hz = 400; y.lpvPos = 1; y.boostSp = this.f.pump ? 0 : 1; y.pa = this.airP(); y.cellT = 0; this._ln = 0.5; }
      this.systems(1e-6);
    }
    airP() { return this.s.air ? this.s.airSet * (this.f.hung ? 0.768 : 1) * (1 - 0.2 * this.sys.sav) : 0; }

    /* Marşı engelleyen nedenler */
    permit() {
      const r = [], s = this.s, y = this.sys, f = this.f, ground = this.alt < 3000 && this.mach < 0.05;
      if (this.n2 > 0.5 && this.flame > 0.02) { r.push('Motor zaten çalışıyor'); return r; }
      if (y.v28 < 20) r.push('Elektrik gücü yok');
      else if (s.fadec > 0 && !y.chan) r.push('FADEC kanalı yok');
      if (ground && !s.vent) r.push('Hücre havalandırması kapalı');
      if (!s.air) r.push('Marş havası kapalı'); else if (y.pa < 25 && !(y.sav > 0.5 && y.pa >= 20)) r.push('Marş havası basıncı düşük (25 psi altı)');
      if (s.mode !== 1) {
        if (y.lpvPos < 0.9) r.push('Yakıt vanası kapalı');
        if (!s.boost) r.push('Besleme pompası kapalı');
      }
      if (this.fireHandle) r.push('Yangın kolu çekili');
      if (f.fire) r.push('Yangın uyarısı var');
      if (this.fuelLever && this.n2 < 0.05) r.push('Yakıt kolu açık, motor duruyor');
      if (this.tla > 2) r.push('Gaz kolu rölantide değil');
      if (y.stT > 150) r.push('Marş motoru çok sıcak');
      if (f.seized) r.push('Mil kilitli');
      return r;
    }

    estop() {
      const s = this.s; this.fuelLever = false; this.starter = false; s.ign = 0; s.lpv = s.boost = false; this.tla = 0; this.emit('estop');
    }
    trip(why) { this.sys.trip = why; this.fuelLever = false; this.starter = false; this.emit('trip', why); }

    ambient() {
      const a = atmosphere(this.alt, this.dISA); this.Ta = a.T; this.Pa = a.P;
      this.V0 = this.mach * Math.sqrt(GC * R * a.T);
      this.T2 = a.T * (1 + 0.2 * this.mach ** 2) + this.sys.cellT; const q = clamp((Math.max(0, this.Wb) + Math.max(0, this.W25)) * Math.sqrt(this.T2 / T0) * P0 / a.P / 356, 0, 1.2); // hava alığı kaybı debinin karesiyle
      this.P2 = a.P * (1 + 0.2 * this.mach ** 2) ** 3.5 * (1 - (0.005 + 0.02 * this.sys.ice) * q * q);
    }
    n1Max() { // N1 sınırı: ISA+15'e kadar sabit itki, üstünde sıcaklık sınırlı
      const c = this.T2 > 303.15 ? 1 - (this.T2 - 303.15) * 0.0042 : 1;
      return Math.min(1.035, c * Math.sqrt(this.T2 / T0) * this.cfg.rate);
    }
    idleN2() { return this.alt > 3000 || this.mach > 0.25 || this.s.idle ? 0.66 : 0.59; }

    /* Etkin FADEC kanalı: istenen arızalıysa öteki, güç yoksa hiçbiri */
    channel(quiet) {
      const y = this.sys, f = this.f, want = this.s.fadec, was = y.chan;
      let c = 0;
      if (want > 0 && (y.v28 > 18 || this.n2 > 0.12)) { const a = !f.chA, b = !f.chB; c = want === 2 ? (b ? 2 : a ? 1 : 0) : (a ? 1 : b ? 2 : 0); }
      y.chan = c;
      if (!quiet && was && c !== was && c !== want && want > 0 && (f.chA || f.chB)) this.emit('channel', c);
    }

    /* FADEC: hız-formunda çok sınırlayıcılı yakıt kontrolü */
    control(dt) {
      const pb = this.P3 / 1e5, n2c = this.n2 / Math.sqrt(this.T25 / T0) / N25C, chan = this.sys.chan;
      const run = this.fuelLever && !this.fireHandle && this._el && (this.flame > 0.02 || this.s.mode !== 1);
      if (!run || this.n2 < 0.03) { this.wfCmd = 0; this.wf += (0 - this.wf) * Math.min(1, dt / 0.05); return; }
      const dn1 = (this.n1 - this._pn1) / dt, dn2 = (this.n2 - this._pn2) / dt, degt = (this.egt - this._pegt) / dt;
      if (chan > 0) {
        if (this.starter && this.n2 < 0.20) { this.wfCmd = 0; }
        else {
          const lvl = Math.max(0.05, this.wfCmd);
          const up = Math.max(0, this.tla / 100), nT = this.n1Max();
          const n1i = this._n1idle || 0.21, ref = n1i + (nT - n1i) * up;
          let rate = lvl * (7 * (ref - this.n1) - 3.4 * dn1);
          const rIdle = lvl * (9 * (this.idleN2() - this.n2) - 7 * dn2);
          rate = up < 0.004 ? rIdle : Math.max(rate, rIdle);
          const starting = this.n2 < 0.5 && this.n1 < 0.3;
          rate = Math.min(rate, lvl * (14 * (LIM.N2 - 0.005 - this.n2) - 7 * dn2),
            lvl * (0.02 * ((starting ? 660 : LIM.EGT - 8) - this.egt) - 0.012 * degt));
          // hızlanma / yavaşlama şeritleri (Wf / Ps3)
          let sch = clamp(0.0265 + 0.020 * n2c * n2c, 0, 0.0465);
          if (!starting) { // şerit çarpanı; 1'in altında oturmuş çalışma çizgisine yaklaşır ama altına inmez. Hava alma şeridi yukarı kaydırır
            const c = this.cfg.acc; sch += 0.07 * this._bl;
            if (c >= 1) sch *= c; else { const ss = Math.min(sch, 0.0112 + 0.027 * n2c * n2c + 0.083 * (this.cfg.cool - 0.14)); sch = ss + (sch - ss) * (c - 0.55) / 0.45; }
          }
          const acc = sch * pb, dec = (0.0085 + 0.008 * n2c) * pb;
          const startMin = 0.030 + 0.13 * Math.max(0, this.n2 - 0.2);
          let hi = starting ? Math.min(startMin * 1.05 * Math.max(0.35, this.P2 / P0), acc * 2) : Math.max(acc, 0.03 * this.P2 / P0);
          const lo = starting ? (this.egt > 700 ? 0.014 : 0.024) * this.P2 / P0 : Math.min(dec, hi);

          if (this.surgeHold > 0) hi *= 0.55;
          this.wfCmd = Math.min(clamp(this.wfCmd + rate * dt, lo, Math.max(lo, hi)), this._cap * 1.05 + 0.01);
        }
      } else if (!this.s.fadec) { // FADEC kapalı: gaz kolu doğrudan yakıt vanası, koruma yok
        const u = this.tla / 100; this.wfCmd = (0.055 + 1.5 * u ** 1.6) * (this.P2 / P0) ** 0.9;
      } else this.wfCmd = Math.max(0, this.wfCmd - dt * 0.25); // iki kanal da yok: vana güvenli (kapalı) konuma gider
      this.wf += (Math.min(this.wfCmd, this._cap) - this.wf) * Math.min(1, dt / 0.07); // pompa ve besleme sınırı
    }

    step(dt) {
      this.t += dt;
      const f = this.f, cfg = this.cfg, cool = cfg.cool, vs = cfg.vsv, th2 = Math.sqrt(this.T2 / T0);
      const n1c = this.n1 / th2, n2c = this.n2 / Math.sqrt(this.T25 / T0) / N25C;
      this.rev += clamp((this.reverser ? 1 : 0) - this.rev, -dt / 1.6, dt / 1.6);
      if (this.surgeHold > 0) this.surgeHold -= dt;
      this.control(dt);
      this._pn1 = this.n1; this._pn2 = this.n2; this._pegt = this.egt;

      /* kompresörler (örtük doğrusallaştırılmış momentum denklemi) */
      const dm = f.damage, cF = this._c, cL = this._l, cH = this._h;
      const corF = Math.sqrt(this.T2 / T0) / (this.P2 / P0), corH = Math.sqrt(this.T25 / T0) / (this.P25 / P0);
      compressor(MAPS.fan, n1c * (1 - 0.18 * dm) * (1 - 0.06 * this.sys.ice), this.Wb * corF, 1, cF);
      compressor(MAPS.lpc, n1c * (1 - 0.12 * dm), this.W25 * corF, 1 + 0.03 * dm, cL);
      // VSV kaydırması: kapalı stator surge hattını sola çeker, debi ve verim düşer
      compressor(MAPS.hpc, n2c * (1 - 0.003 * vs), this.W3 * corH, 1 - 0.008 * vs + (f.vsv ? 0.13 : 0) + (f.stall ? 0.5 : 0) + 0.05 * dm, cH);
      cH.eta *= 1 - 0.0018 * vs - 0.0003 * vs * vs;
      this.Wb = clamp(mom(dt, this.Wb, 0.45, this.P2, cF, corF, this.P13), -150, 520);
      this.W25 = clamp(mom(dt, this.W25, 0.03, this.P2, cL, corF, this.P25), -40, 110);
      this.W3 = clamp(mom(dt, this.W3, 0.012, this.P25, cH, corH, this.P3), -45, 110);

      /* surge algılama */
      if (this.W3 < 0.5 && this.n2 > 0.35 && !this._rev) {
        this._rev = true; this.surge = 1; this.surgeCount++; this.surgeHold = 0.9;
        this.emit('surge', { p: this.P3 / D.P3 });
      } else if (this.W3 > 4) this._rev = false;
      this.surge = Math.max(0, this.surge - dt / 0.5);

      /* tahliye vanaları */
      const vT = this.n1 < 0.03 ? 1 : clamp((1.14 - cL.x) * 9, 0, 1);
      if (!f.vsv) this.vbv += clamp(vT - this.vbv, -dt * 1.2, dt * 2.5); else this.vbv += clamp(0 - this.vbv, -dt, dt);
      const tT = f.vsv ? 0 : clamp((1.07 - cH.x) * 14, 0, 1); this.tbv += clamp(tT - this.tbv, -dt * 2, dt * 8);
      const Wvbv = this.vbv * 0.34 * D.Wc * (this.P25 / D.P25) * linRoot(Math.max(0, 1 - (this.P13 / this.P25) ** 2)) * (this.P25 > this.P13 ? 1 : 0);
      const Wtbv = this.tbv * 0.11 * D.Wc * (this.P3 / D.P3) * linRoot(Math.max(0, 1 - (this.P13 / this.P3) ** 2)) * (this.P3 > this.P13 ? 1 : 0);
      const Wbl = this._bl * D.Wc * (this.P3 / D.P3);

      /* kompresör işleri */
      const dTF = work(this.T2, cF, KC, this.n1), dTL = work(this.T2, cL, KC, this.n1), dTH = work(this.T25, cH, KX, this.n2);
      const lg = Math.min(1, dt / 0.012);
      this.T13 += (this.T2 + dTF - this.T13) * lg; this.T25 += (this.T2 + dTL - this.T25) * lg; this.T3 += (this.T25 + dTH - this.T3) * lg;

      /* yanma odası */
      this.P4 = this.P3 * 0.95;
      const W4 = stodola(D.k4 * (1 + 0.04 * dm), this.P4, this.P45, this.T4);
      const Wair = Math.max(0.05, this.W3 * (1 - cool)), far = this.wf / Wair;
      const lit = this.flame > 0.02;
      if (this.wf < 0.004) {
        this.flame = Math.max(0, this.flame - dt / 0.12);
        if (lit && this.flame <= 0.02 && this.fuelLever && !this.fireHandle) this.emit('flameout'); // besleme kesildi
      }
      else if (lit) {
        const lean = far + this._pb / Wair < 0.0045, rich = far > 0.085 && this.W3 > 1;
        this._blow = (lean || rich) ? (this._blow || 0) + dt : 0;
        if (this._blow > 0.25) { this.flame = 0; this._blow = 0; this.emit('flameout'); }
        else this.flame = Math.min(1, this.flame + dt / 0.9);
      } else if (this.sys.spark && this.n2 > 0.1 && far > 0.006 && far < 0.12) {
        this._lt = (this._lt || 0) + dt; if (this._lt > 0.7) { this._lt = 0; this.flame = 0.05; this.emit('lightoff'); }
      }
      const q = (this.wf * 0.995 * this.flame + this._pb) * LHV; // _pb: birikmiş yakıtın yanması
      const T4t = clamp(this.T3 + Math.min(q, Wair * 0.066 * LHV) / ((Wair + this.wf) * CPH), 200, 2650);
      this.T4 += (T4t - this.T4) * lg;

      /* türbinler */
      const eH = 1 - (this.P45 / this.P4) ** KH, eL = 1 - (this.P5 / this.P45) ** KH;
      const uH = Math.max(this.n2, 0.01) / Math.sqrt(Math.max(0.02, this.T4 * Math.max(eH, 0.002) / D.uHk)), uL = Math.max(this.n1, 0.01) / Math.sqrt(Math.max(0.02, this.T45 * Math.max(eL, 0.002) / D.uLk));
      const W4p = Math.max(0, W4), dHT = turb(this.T4, this.P4, this.P45, D.eHT * this._etaC * (1 - 0.06 * dm), eH, clamp(uH, 0, 1.9));
      const Wc = Math.max(0, this.W3) * cool, W45in = Math.max(0.05, W4p + Wc);
      const T45t = (W4p * (this.T4 - dHT) * CPH + Wc * this.T3 * CPX + 0.05 * CPH * this.T45) / ((W4p + Wc) * CPH + 0.05 * CPH);
      this.T45 += (T45t - this.T45) * lg;
      const W45 = stodola(D.k45, this.P45, this.P5, this.T45), W45p = Math.max(0, W45);
      const dLT = turb(this.T45, this.P45, this.P5, D.eLT, eL, clamp(uL, 0, 1.9));
      this.T5 += (this.T45 - dLT - this.T5) * lg;

      /* lüleler */
      const nc = nozzleFlux(this.P5, this.T5, this.Pa, GH, this._nc || (this._nc = {})), xd = clamp(this.Wb * corF / MAPS.fan.wpk, 0, 1.3), nb = nozzleFlux(this.P13 * (1 - 0.012 * xd * xd), this.T13, this.Pa, GC, this._nb || (this._nb = {}));
      const A8 = D.A8 * cfg.a8, A18 = D.A18 * cfg.a18 * (1 - 0.06 * this.rev), W8 = nc.f * A8, W18 = nb.f * A18;

      /* hacimlerde süreklilik */
      const gr = GC * R, gh = GH * R, pl = this.Pa * 0.3;
      this.P13 = clamp(this.P13 + dt * gr * this.T13 / 2.6 * (this.Wb + Wvbv + Wtbv - W18), pl, 6e6);
      this.P25 = clamp(this.P25 + dt * gr * this.T25 / 0.35 * (this.W25 - this.W3 - Wvbv), pl, 6e6);
      this.P3 = clamp(this.P3 + dt * gr * this.T3 / 0.2 * (this.W3 * (1 - cool) - (W4 - this.wf) - Wtbv - Wbl), pl, 6e6);
      this.P45 = clamp(this.P45 + dt * gh * this.T45 / 0.16 * (W4 + this.W3 * cool - W45), pl, 6e6);
      this.P5 = clamp(this.P5 + dt * gh * this.T5 / 0.45 * (W45 - W8), pl, 6e6);

      /* mil dinamiği */
      const w1 = this.n1 * W1, w2 = this.n2 * W2;
      const pF = Math.abs(this.Wb) * CP * dTF, pL = Math.abs(this.W25) * CP * dTL, pH = Math.abs(this.W3) * CPX * dTH;
      const pHT = W4p * CPH * dHT, pLT = W45p * CPH * dLT;
      const fr = this.friction + (f.seized ? 6 : 0);
      const drag1 = 6 + 26 * this.n1 + (dm > 0.7 ? 34000 * this.n1 * this.n1 : 0) + 900 * fr * Math.min(1, this.n1 * 40), drag2 = 5 + 14 * this.n2 + (700 * fr + 25 * this._vis) * Math.min(1, this.n2 * 40);
      if (this.starter && this.sys.chan > 0 && this.n2 > 0.56) { this.starter = false; this.emit('startercut'); }
      // hava marş motoru: tork hat basıncıyla orantılı, vana açıkken 36 psi'de 560 N·m
      const st = this.sys.sav > 0 ? Math.max(0, 560 / 36 * this.sys.pa * this.sys.sav * (1 - this.n2 / (f.hung ? 0.4 : 0.66))) : 0;
      const tq1 = (pLT * 0.99 - pF - pL) / Math.max(w1, 0.01 * W1) - drag1;
      const tq2 = (pHT * 0.99 - pH - 90e3 * this.n2 - this._px) / Math.max(w2, 0.01 * W2) - drag2 + st;
      this.n1 = Math.max(0, this.n1 + dt * tq1 / 46 / W1); this.n2 = Math.max(0, this.n2 + dt * tq2 / 9.5 / W2);
      if (f.seized && this.n2 < 0.02) this.n2 = 0;

      if (W45in < 3) { // akış yokken gövde ısısı yavaşça ortama gider
        const c = dt / 9; for (let i = 0; i < 6; i++) this[TK[i]] += (this.Ta - this[TK[i]]) * c;
      }
      const o = this._o || (this._o = {});
      o.W4 = W4; o.W45 = W45; o.W8 = W8; o.W18 = W18; o.nc = nc; o.nb = nb; o.pF = pF; o.pL = pL; o.pH = pH; o.pHT = pHT; o.pLT = pLT;
      o.far = far; o.tq1 = tq1; o.tq2 = tq2; o.Wvbv = Wvbv; o.Wtbv = Wtbv; o.cF = cF; o.cL = cL; o.cH = cH; o.n1c = n1c; o.n2c = n2c; o.A8 = A8; o.A18 = A18;
    }

    /* Yavaş değişkenler: EGT sondası, metal, yağ, titreşim, yangın, ömür */
    slow(dt) {
      const f = this.f, y = this.sys;
      this.systems(dt);
      // EGT, LPT 2. kademe girişinde ölçülür: T45 ile T5 arasında
      let eT = this.T45 - 0.08 * (this.T45 - this.T5) - 273.15, tE = 0.35;
      if (this.flame < 0.05) { // alev yokken algılayıcı diskin artık ısısını görür; hava akışı bu etkiyi siler
        const Tc = this.Ta - 273.15; tE = 2; eT = Math.max(eT, Tc + (y.disk - Tc) * 0.5 / (1 + 1.2 * Math.max(0, this.W3)));
      }
      this.egt += (eT - this.egt) * Math.min(1, dt / tE);
      const phi = 0.38 * (this.cfg.cool / 0.14) ** 0.6, film = this.T4 - phi * (this.T4 - this.T3); this.tMetal += (film - this.tMetal) * (this._settle ? 1 : Math.min(1, dt / (3 + 25 * (1 - this.n2))));
      if (f.oil) this.oilQ = Math.max(0, this.oilQ - dt * 100 / 55 * Math.max(0.15, this.n2));
      const pf = clamp(this.oilQ / 16, 0, 1);
      const vis = this._vis = clamp((30 - this.oilT) / 50, 0, 1.2); // soğuk yağ koyudur: basınç ve sürtünme artar
      this.oilP += ((this.n2 < 0.01 ? 0 : (6 + 50 * this.n2 ** 1.3) * (1 + 0.5 * vis) * pf) - this.oilP) * Math.min(1, dt / 0.8);
      y.dpO = this.oilP / 56 * 9 * (1 + vis) + Math.min(14, 0.35 * this._chip) * Math.min(1, this.oilP / 20);
      const dry = 1 - pf;
      const amb = this.T2 - 273.15, oilEq = amb + 18 + 72 * this.n2 ** 2 + dry * 190 * this.n2, heat = this.s.oilH && y.v115 > 90;
      if (this.n2 > 0.05) this.oilT += (oilEq - this.oilT) * dt / (dry > 0.5 ? 14 : 45);
      else this.oilT += ((heat ? Math.max(40, amb) : amb) - this.oilT) * dt / (heat && this.oilT < 40 ? 90 : 400);
      if (dry > 0.6 && this.n2 > 0.1) { this.friction = Math.min(4, this.friction + dt * 0.16 * this.n2); if (this.friction > 3.2 && !f.seized) { f.seized = true; this.emit('seized'); } }
      // chip algılayıcısı: sürtünen yataktan ve sürten kanattan gelen talaş
      if (this.friction > 0.05) this._chip += dt * 0.6 * this.friction * Math.min(1, this.n2 * 4);
      y.chip = Math.floor(this._chip);
      const a1 = this.unbalance(dt), res = 0.35 * Math.exp(-(((this.n2 - 0.8) / 0.05) ** 2));
      const v = a1 + 0.3 * this.n2 + res + this._rubV + 1.6 * this._shed + 0.9 * y.ice * this.n1 + f.damage * 8.5 * this.n1 ** 1.5 + this.surge * 5 + Math.min(3, this.friction) * 2 * this.n2;
      this.vib += (v - this.vib) * Math.min(1, dt / 0.4);
      if (f.fire) {
        this.fireT = Math.min(1, this.fireT + dt / 6);
        if (this.fireHandle && this.wf < 0.01) this._fd = (this._fd || 0) + dt * 0.02;
      } else this.fireT = Math.max(0, this.fireT - dt / 2.5);
      const over = Math.max(0, this.egt - LIM.EGT);
      this.lifeUsed += dt / 3600 * Math.exp(Math.max(-6, (this.tMetal - 1360 - (this.cfg.mat ? 45 : 0)) / 45)) * (1 + over / 12);
      if (over > 160 && this.n2 > 0.4) { this._hot = (this._hot || 0) + dt; if (this._hot > 8 && f.damage < 0.6) { f.damage = 0.6; this.emit('turbine'); } } else this._hot = 0;
      this.fuelUsed += this.wf * dt;
      if (this.tla < 0.5 && y.chan > 0 && this.n2 > 0.57 && this.n2 < 0.7 && !this.starter && f.damage === 0) this._n1idle = (this._n1idle || this.n1) + (this.n1 - (this._n1idle || this.n1)) * Math.min(1, dt);
    }

    /* Fan 1. harmoniği: V = H(N1)·(dengesizlik + denge ağırlığı). Ağırlığa göre doğrusal, kritik devirde faz 180° döner. */
    unbalance(dt) {
      const n = this.n1, r = n / NCR, p = 1 - r * r, q = 2 * ZET * r, tr = this.trim, k = VK * n * n / (p * p + q * q);
      const a = UNB.deg * RAD, b = (tr.deg || 0) * RAD, g = tr.g || 0;
      const ux = UNB.g * Math.cos(a) + g * Math.cos(b), uy = UNB.g * Math.sin(a) + g * Math.sin(b);
      const cs = Math.cos(VPH * RAD), sn = Math.sin(VPH * RAD), hx = k * (p * cs + q * sn), hy = k * (p * sn - q * cs); // H = k·(p − iq)·e^{iVPH}
      const l = lag(dt, 0.4); this._vx += (hx * ux - hy * uy - this._vx) * l; this._vy += (hx * uy + hy * ux - this._vy) * l;
      const v = this.vibVec; v.a = Math.sqrt(this._vx * this._vx + this._vy * this._vy);
      v.ph = v.a > 1e-4 ? (Math.atan2(this._vy, this._vx) / RAD + 360) % 360 : 0; return v.a;
    }

    /* Tesis ve motor yardımcı sistemleri (10 ms adımla) */
    systems(dt) {
      const s = this.s, y = this.sys, f = this.f, n2 = this.n2, lit = this.flame > 0.02, Tamb = this.Ta - 273.15;
      this.ambient();
      /* elektrik */
      const genOn = s.gen && n2 > 0.5, live = s.power || genOn || this.ext, le = lag(dt, 0.08);
      y.v28 += ((live ? 28 : 0) - y.v28) * le; y.v115 += ((live ? 115 : 0) - y.v115) * le; y.hz += ((live ? 400 : 0) - y.hz) * le;
      const bus = y.v28 > 18, ac = y.v115 > 90;
      this._el = bus || n2 > 0.12; this.channel(false);
      y.spark = ac && ((s.ign & 1) > 0 && !f.ignA || (s.ign & 2) > 0 && !f.ignB) && (lit || !s.mode);
      y.kw += ((genOn ? s.genKW : live ? 0.8 + 3.4 * y.boostSp + (s.oilH ? 2.4 : 0) + (y.spark ? 0.4 : 0) : 0) - y.kw) * lag(dt, 0.2);
      this._px += (((genOn ? s.genKW / 0.72 * 1e3 : 0) + (s.hyd && n2 > 0.5 ? 30e3 : 0)) - this._px) * lag(dt, 0.3);
      y.hydP += ((s.hyd ? 3000 * clamp(n2 / 0.3, 0, 1) : 0) - y.hydP) * lag(dt, 0.6);
      this._bl += ((BLEED[+s.bleed] || 0) + (s.ai ? 0.012 : 0) - this._bl) * lag(dt, 0.4);

      /* yakıt besleme: hücre vanası → besleme pompası → süzgeç → yüksek basınç pompası */
      if (bus) y.lpvPos += clamp((s.lpv ? 1 : 0) - y.lpvPos, -dt / 1.5, dt / 1.5);
      y.boostSp += ((s.boost && ac && !f.pump ? 1 : 0) - y.boostSp) * lag(dt, 0.8);
      const w = this.wf / 1.1, head = 4 + 36 * y.boostSp - (2 + 5 * y.boostSp) * w * w, su = clamp((head + this.Pa / 6895 - 8) / 6, 0, 1);
      y.pf = Math.max(0, y.lpvPos * head);
      const inflow = Math.sqrt(y.lpvPos) * 2.6 * su; this._ln = clamp(this._ln + dt * (inflow - this.wf), 0, 0.5); // hattaki yakıt (kg)
      this._clog = clamp(this._clog + (f.filter ? dt / 15 : -dt / 3), 0, 1);
      this._cap = Math.min(2.6 * Math.max(0, n2) * su * clamp(this._ln / 0.05, 0, 1), 3 - 2.25 * this._clog);
      y.dpF = 5 * Math.max(0, w) ** 1.5 * (1 + 9 * this._clog);
      y.hpp = y.pf + 1050 * n2 ** 1.6 * su * clamp(this._ln / 0.05, 0, 1);
      y.pfm = this.wf > 0.004 ? Math.max(0, this.P4 - this.Pa) / 6895 + 35 + 220 * w * w : 0;
      y.tF += (Tamb + (n2 > 0.1 ? clamp(0.4 * (this.oilT - Tamb), 0, 70) : 0) - y.tF) * lag(dt, n2 > 0.1 ? 30 : 600);

      /* hava marş motoru */
      if (this.starter && !this._st0) y.trip = null; // yeni marş komutu koruma mandalını siler
      this._st0 = this.starter;
      y.sav = clamp(y.sav + (this.starter && bus && !f.sav ? dt / 0.4 : -dt / 0.4), 0, 1);
      y.pa += (this.airP() - y.pa) * lag(dt, 1.2);
      if (y.sav > 0.5 && y.pa > 8) {
        y.stT += dt * y.pa / 36;
        if (y.stT >= 200 && !f.sav) { f.sav = true; this.starter = false; this.emit('starterfail'); }
      } else y.stT += (Tamb - y.stT) * dt / 420;

      /* yanmamış yakıt: odanın dibinde birikir, hava akışıyla kurur, alev tutunca yanar */
      const Wa = Math.max(0, this.W3);
      if (lit) { this._pb = Math.min(y.pool / 2.5, 0.022 * Wa) * Math.min(1, this.flame * 4); y.pool = Math.max(0, y.pool - this._pb * dt); if (y.pool < 1e-4) y.pool = this._pb = 0; }
      else {
        this._pb = 0; this._man = clamp(this._man + (this.wf > 0.004 ? this.wf : -0.004) * dt, 0, 0.13); // ilk yakıt manifoldu doldurur
        if (this._man >= 0.13) y.pool += 0.7 * this.wf * dt;
        y.pool = clamp(y.pool * (1 - dt * (Wa / (this.wf > 0.004 ? 60 : 20) + 1 / 400)), 0, 3);
      }

      /* buzlanma: ıslak hava, donma noktası çevresi */
      const turning = this.n1 > 0.08, i0 = y.ice;
      if (s.ai && n2 > 0.3) y.ice -= dt / 6;
      else if (this.T2 >= 278) y.ice -= dt / 20;
      else if (this.wet && this.T2 > 253 && turning) y.ice += dt / 90;
      y.ice = clamp(y.ice, 0, 1);
      if (y.ice > 0.5) this._iceArm = true;
      else if (this._iceArm && y.ice < i0) { this._iceArm = false; y.ice *= 0.4; this._shed = 1; this.emit('iceshed'); }
      this._shed = Math.max(0, this._shed - dt / 1.5);

      /* hücre ısınması: havalandırma yoksa egzoz girişe geri döner */
      const hotCell = !s.vent && lit && this.alt < 3000 && this.mach < 0.05;
      y.cellT += ((hotCell ? 14 * this.n1 : 0) - y.cellT) * lag(dt, hotCell ? 40 : s.vent ? 12 : 90);

      /* türbin diski: ısıl kütle; sıcak durdurma ömür yer */
      const lever = this.fuelLever && !this.fireHandle;
      if (this._lit && !lever && n2 > 0.4 && y.disk > 560) { this.lifeUsed += 0.4 + (y.disk - 560) / 250; this.emit('hotstop', y.disk); }
      this._lit = lit && lever;
      y.disk += (lit ? this.egt - y.disk : Tamb - y.disk) * lag(dt, lit ? 60 : this.W3 > 1.5 ? 180 : 600);
      if (lit && n2 > 0.4) y.run += dt;

      this.clearance(dt); if (s.guard) this.guard(dt); else y.trip = null;
    }

    /* HPT uç boşluğu: dönen parça gövdeden önce büyür, ani gazda boşluk geçici daralır */
    clearance(dt) {
      const y = this.sys, h = clamp((this.T4 - T0) / 1360, -0.1, 1.5), n2 = this.n2;
      this._hb += (h - this._hb) * lag(dt, CL.tb); this._hc += (h - this._hc) * lag(dt, CL.tc); this._hd += (h - this._hd) * lag(dt, CL.td);
      this._acv += ((this.s.acc ? 1 : 0) - this._acv) * lag(dt, 6); // boşluk denetimi: gövdeyi fan havasıyla soğutur
      if (this._settle) { this._hb = this._hc = this._hd = h; }
      const c = this.cfg.clr + this._wear - CL.w * n2 * n2 - CL.b * this._hb - CL.d * this._hd + (CL.c + CL.off * (1 - this._acv)) * this._hc;
      this._rubT -= dt; this._rubV = Math.max(0, this._rubV - dt * 1.2);
      if (c < 0 && !this._settle && n2 > 0.3) { // sürtme: kaplama aşınır, boşluk kalıcı büyür
        if (this._rubT <= 0) { this._chip += 2; this.emit('rub', -c); }
        this._rubT = 3;
      }
      if (this._rubT > 2) { // kopan parçalar temas bittikten sonra da ~1 s aşındırır: sonuç, baştan doğru boşluktan kötüdür
        const d = Math.min(Math.max(0, -c), 0.15) * lag(dt, 0.25) + 0.1 * dt; this._wear += d; this._chip += 60 * d; this._rubV = Math.min(2.2, this._rubV + dt * 6);
      }
      y.clr = Math.max(0, c); this._etaC = 1 - 0.07 * (y.clr - CL.ref);
    }

    /* Otomatik koruma */
    guard(dt) {
      const n2 = this.n2, lim = n2 < 0.5 ? LIM.EGTstart : 970;
      if (!this.fuelLever && !this.starter) { this._gV = this._gE = this._gO = 0; return; }
      this._gV = this.vib > 5.5 ? this._gV + dt : 0; this._gE = this.egt > lim ? this._gE + dt : 0; this._gO = n2 > 0.5 && this.oilP < 10 ? this._gO + dt : 0;
      if (this.n1 > 1.06) this.trip('N1 aşırı devir'); else if (n2 > 1.07) this.trip('N2 aşırı devir');
      else if (this._gV > 0.5) this.trip('Yüksek titreşim');
      else if (this._gE > 1.5) this.trip(n2 < 0.5 ? 'Marşta yüksek EGT' : 'Yüksek EGT');
      else if (this._gO > 3) this.trip('Düşük yağ basıncı');
    }

    discharge() { // yangın tüpü
      if (this.bottles <= 0) return false; this.bottles--;
      if (this.f.fire && this.fireHandle) { this.f.fire = false; this.emit('fireout'); return true; }
      return false;
    }

    /* dtReal saniye ilerlet */
    update(dtReal) {
      this.ambient();
      let n = Math.round(dtReal / DT);
      for (let i = 0; i < n; i++) { this.step(DT); if (i % 40 === 0) this.slow(DT * Math.min(40, n - i)); }
      if (!this._o) this.step(1e-9);
      this.derive();
    }
    derive() {
      const o = this._o, a = this.a, V0 = this.V0;
      // lüle alanı kanal geometrisinden saptıkça akış ayrılır, itki katsayısı düşer
      const c8 = 1 - 1.5 * (this.cfg.a8 - 1) ** 2, c18 = 1 - 1.5 * (this.cfg.a18 - 1) ** 2;
      const Fc = o.W8 > 0 ? (o.W8 * o.nc.v + (o.nc.pe - this.Pa) * o.A8) * c8 : 0;
      const Fbg = o.W18 > 0 ? (o.W18 * o.nb.v + (o.nb.pe - this.Pa) * o.A18) * c18 : 0;
      const Fb = Fbg * (1 - 1.45 * this.rev);
      const W0 = Math.max(0, this.Wb) + Math.max(0, this.W25);
      a.thrust = Fc + Fb - W0 * V0; a.Fc = Fc; a.Fb = Fb; a.ram = W0 * V0; a.W0 = W0;
      a.bpr = this.W25 > 1 ? clamp(this.Wb / this.W25, 0, 60) : 0; a.opr = this.P3 / this.P2;
      a.ff = this.wf * 3600; a.sfc = a.thrust > 1500 && this.wf > 0 ? this.wf / a.thrust * 1e6 : null; // g/kN·s
      a.v8 = o.nc.v; a.v18 = o.nb.v; a.M8 = o.nc.M; a.M18 = o.nb.M;
      const q = this.wf * this.flame * LHV;
      // verimler için jet hızı ortam basıncına tam genişlemiş kabul edilir
      const ve = (P, T, cp, k) => P > this.Pa ? 2 * cp * T * (1 - (this.Pa / P) ** k) : 0;
      const dKE = 0.5 * Math.max(0, o.W8) * ve(this.P5, this.T5, CPH, KH) + 0.5 * Math.max(0, o.W18) * ve(this.P13 * 0.985, this.T13, CP, KC) - 0.5 * W0 * V0 ** 2;
      a.etaTh = q > 1e5 ? clamp(dKE / q, 0, 0.6) : 0; a.etaP = dKE > 1e4 && V0 > 1 ? clamp(a.thrust * V0 / dKE, 0, 1) : 0; a.etaO = q > 1e5 ? clamp(a.thrust * V0 / q, 0, 0.6) : 0;
      const cH = o.cH; a.smH = (cH.x > 0 ? (cH.x - 1) * 100 : 0); a.smL = (o.cL.x - 1) * 100;
      a.pHT = o.pHT; a.pLT = o.pLT; a.pF = o.pF; a.pL = o.pL; a.pH = o.pH; a.far = o.far;
      a.hpc = { w: this.W3 * Math.sqrt(this.T25 / T0) / (this.P25 / P0), pr: this.P3 / this.P25, n: o.n2c };
      a.vsv = this.f.vsv ? 38 : clamp(40 - 52 * (clamp(o.n2c, 0, 1) - 0.55) / 0.45, -3, 40) + this.cfg.vsv;
      a.stations = [
        ['0', this.Ta, this.Pa], ['2', this.T2, this.P2], ['13', this.T13, this.P13], ['25', this.T25, this.P25], ['3', this.T3, this.P3],
        ['4', this.T4, this.P4], ['45', this.T45, this.P45], ['5', this.T5, this.P5]];
      return a;
    }

    /* Hazır durumlar: motoru verilen gazda çalışır ve ısıl olarak oturmuş hâle getirir */
    warm(tla, seconds) {
      const s = this.s, y = this.sys;
      s.mode = 0; this.supply(true); y.sav = 1; y.pa = 36; y.pool = 0; y.trip = null; this._settle = true;
      this.fuelLever = true; this.n2 = 0.5; this.n1 = 0.18; this.flame = 1; this.wf = this.wfCmd = 0.09 * (0.3 + 0.7 * this.Pa / P0); this.starter = true; this.ign = true;
      const pr = this.P2 / P0; this.ambient(); this.P13 = this.P5 = this.P2; this.P45 = 1.1 * this.P2;
      this.P3 = 3e5 * pr; this.P4 = 2.9e5 * pr; this.T3 = 450; this.T4 = 1000; this.T45 = 800; this.T5 = 700; this.P25 = 1.05e5 * pr; this.W3 = 9 * pr; this.W25 = 10 * pr; this.Wb = 60 * pr; this.egt = 480; this.oilT = 62;
      this.update(14); this.starter = false; this.ign = false; s.air = false; y.sav = y.pa = 0; y.stT = Math.min(y.stT, 40); this.tla = tla; this.update(seconds);
      this._settle = false; y.disk = this.egt; y.run = 0; this.surgeCount = 0;
    }
  }

  /* Ölçüm noktası; c ekli değerler ISA deniz seviyesine düzeltilmiştir (θ = T2/288,15 K, δ = P2/101325 Pa) */
  function reduce(e) {
    const a = e.a, th = e.T2 / T0, de = e.P2 / P0, sq = Math.sqrt(th), F = a.thrust / 1e3;
    return {
      t: e.t, tla: e.tla, alt: e.alt, mach: e.mach, T2: e.T2, P2: e.P2, n1: e.n1 * 100, n2: e.n2 * 100, F, ff: a.ff, sfc: a.sfc, egt: e.egt, opr: a.opr, bpr: a.bpr,
      smH: a.smH, smL: a.smL, tMetal: e.tMetal - 273.15, vib: e.vib, vph: e.vibVec.ph,
      n1c: e.n1 * 100 / sq, Fc: F / de, ffc: a.ff / (de * sq), sfcc: a.sfc == null ? null : a.sfc / sq, egtc: (e.egt + 273.15) / th - 273.15
    };
  }
  // türbin hız oranı normalleştirmesi tasarım noktasında u = 1 verir (N2 %97'de)
  D.uHk = D.T4 * (1 - D.prHT ** -KH) / 0.96; D.uLk = D.T45 * (1 - D.prLT ** -KH);

  root.JetPhysics = { Engine, D, MAPS, compressor, atmosphere, LIM, N1RPM, N2RPM, N25C, KC, KX, KH, CP, CPH, R, T0, P0, DT, clamp, BASE, CFG, TARGETS, reduce };
  if (typeof module !== 'undefined') module.exports = root.JetPhysics;
})(typeof window !== 'undefined' ? window : globalThis);
