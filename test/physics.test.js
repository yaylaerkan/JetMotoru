/* node test/physics.test.js — aralıklar CFM56-7B sınıfı motorların genel bilinen değerlerine göre seçildi; ölçüm verisi değildir */
const { Engine, CFG, BASE, TARGETS, reduce } = require('../js/physics.js');
let bad = 0;
const ok = (n, v, lo, hi) => { const g = v >= lo && v <= hi; if (!g) bad++; console.log((g ? 'ok   ' : 'HATA ') + n.padEnd(46) + (+v).toFixed(2) + `  [${lo} … ${hi}]`); };
const mk = (set, tla, s) => { const e = new Engine(); e.ev = {}; e.on(t => e.ev[t] = (e.ev[t] || 0) + 1); Object.assign(e, set); if (tla != null) e.warm(tla, s || 25); e.ev = {}; return e; };
{ const e = mk({}); e.supply(true); e.starter = e.ign = true; let pk = 0; while (e.n2 < .22) e.update(.2); e.fuelLever = true; let t = e.t; for (let i = 0; i < 300; i++) { e.update(.2); pk = Math.max(pk, e.egt); }
  ok('Yerde çalıştırma: tepe EGT (°C)', pk, 450, 725); ok('Rölanti N1 (%)', e.n1 * 100, 18, 26); ok('Rölanti N2 (%)', e.n2 * 100, 57, 61); ok('Rölanti yakıt (kg/h)', e.a.ff, 280, 420); }
{ const e = mk({}, 100); ok('Kalkış itkisi (kN)', e.a.thrust / 1e3, 107, 121); ok('Kalkış OPR', e.a.opr, 28, 33); ok('By-pass oranı', e.a.bpr, 4.9, 5.6); ok('Kalkış SFC (g/kN·s)', e.a.sfc, 9.3, 11); ok('Kalkış EGT (°C)', e.egt, 780, 950); }
{ const e = mk({ alt: 10668, mach: .78 }, 90, 40); ok('Seyir SFC (g/kN·s)', e.a.sfc, 16.5, 18.8); ok('Seyir itkisi (kN)', e.a.thrust / 1e3, 15, 26); ok('Seyir itki verimi', e.a.etaP, .68, .85); ok('Seyir toplam verimi', e.a.etaO, .26, .36); }
{ const e = mk({}, 0); e.tla = 100; let t = 0; while (e.n1 < .95 && t < 15) { e.update(.05); t += .05; } ok('Rölantiden %95 N1 (s)', t, 3, 9); ok('  hızlanmada surge', e.surgeCount, 0, 0); e.tla = 0; e.update(15); ok('  yavaşlamada alev sönmesi', e.ev.flameout || 0, 0, 0); }
{ const e = mk({}, 85); e.f.stall = true; e.update(6); ok('Stall arızası: surge sayısı', e.surgeCount, 3, 20); e.f.stall = false; e.update(12); ok('  sonra N1 toparlanması (%)', e.n1 * 100, 80, 92); }
{ const e = mk({}, 0); e.fadec = false; e.update(3); e.tla = 100; e.update(4); ok('FADEC kapalı ani gaz: surge', e.surgeCount, 1, 50); }
{ const e = mk({ alt: 7000, mach: .7 }, 70); e.fuelLever = false; e.update(60); ok('Yel değirmeni N2 (%)', e.n2 * 100, 15, 45); e.fuelLever = e.ign = true; e.update(40); ok('  havada yeniden ateşleme N2 (%)', e.n2 * 100, 80, 95); }
{ const e = mk({}, 80); e.f.oil = true; e.update(130); ok('Yağ kaybı: mil kilitlendi', +e.f.seized, 1, 1); }
{ const e = mk({}, 70); e.reverser = true; e.update(5); ok('Ters itki (kN)', e.a.thrust / 1e3, -40, -5); }
{ const e = mk({}, 85), n0 = e.n1, F0 = e.a.thrust; e.f.damage = .9; e.update(4); ok('Kanat kopması: titreşim', e.vib, 4, 12); ok('  N1 kaybı (puan)', (n0 - e.n1) * 100, 3, 60); ok('  itki kaybı (%)', (1 - e.a.thrust / F0) * 100, 15, 70); e.tla = 0; e.fuelLever = false; e.update(60); ok('  yakıt kesilince N1 (%)', e.n1 * 100, 0, 8); }
{ let n = 0; for (const alt of [0, 6000, 12000]) for (const mach of [0, .4, .85]) for (const d of [-30, 0, 35]) { const e = mk({ alt, mach, dISA: d }, 60, 12); e.tla = 100; e.update(10); e.tla = 0; e.update(10); for (const k of ['n1', 'n2', 'egt', 'P3', 'T4', 'W3']) if (!isFinite(e[k])) n++; if (e.flame < .9) n++; } ok('Uçuş zarfı taraması: sorunlu nokta', n, 0, 0); }
/* ---------- test hücresi sistemleri ---------- */
// çalıştırma: marş → %22 N2 → (varsa) ateşlemesiz yakıt → yakıt + ateşleme; tepe EGT döner
const crank = e => { e.starter = true; for (let i = 0; i < 300 && e.n2 < .22; i++) e.update(.2); };
const light = (e, s) => { let pk = 0; e.fuelLever = true; for (let i = 0; i < s * 5; i++) { e.update(.2); pk = Math.max(pk, e.egt); } return pk; };
const cold = f => { const e = mk({}); e.supply(true); if (f) f(e); return e; };
{ const e = mk({}); ok('Soğuk ve karanlık: engel sayısı', e.permit().length, 4, 7); e.starter = e.ign = e.fuelLever = true; e.update(12); ok('  marş dönmez N2 (%)', e.n2 * 100, 0, .1);
  e.starter = e.ign = e.fuelLever = false; e.supply(true); ok('Tesis açık: engel sayısı', e.permit().length, 0, 0); ok('  bara (V)', e.sys.v28, 27, 29); crank(e); e.ign = true; light(e, 30); ok('  çalışır N2 (%)', e.n2 * 100, 57, 61); ok('  marş motoru (°C)', e.sys.stT, 25, 70); }
{ const e = mk({}, 0, 5); e.s.boost = false; e.f.pump = true; e.tla = 100; e.update(15); ok('Besleme pompasız yerde itki (kN)', e.a.thrust / 1e3, 107, 121); ok('  giriş basıncı (psi)', e.sys.pf, 0, 8); }
{ const e = mk({ alt: 10668, mach: .78 }, 85, 15); e.s.boost = false; e.update(20); ok('Besleme pompasız 10,7 km: alev', e.flame, 0, .02); ok('  sönme olayı', e.ev.flameout || 0, 1, 1); }
{ const e = mk({}, 40, 5); e.s.lpv = false; e.update(8); ok('Hücre yakıt vanası kapandı: alev', e.flame, 0, .02); }
{ const e = mk({}, 100, 5); e.f.filter = true; e.update(30); ok('Süzgeç tıkalı: yakıt (kg/s)', e.wf, .6, .78); ok('  süzgeç farkı (psi)', e.sys.dpF, 15, 40); }
{ const e = cold(); e.f.ignA = true; e.s.ign = 1; crank(e); light(e, 6); ok('Ateşleyici A arızalı: alev', e.flame, 0, 0); e.fuelLever = false; e.update(25); e.s.ign = 2; light(e, 30); ok('  B ile N2 (%)', e.n2 * 100, 57, 61); }
{ const wet = dry => { const e = cold(); crank(e); e.s.mode = 2; e.ign = true; light(e, 12); const lit = e.flame; e.fuelLever = false; if (dry) { e.s.mode = 1; e.update(30); } e.s.mode = 0; return [light(e, 40), lit, e]; };
  const a = wet(false), b = wet(true); ok('Islak çevirmede alev', a[1], 0, 0); ok('  ardından sıcak marş EGT (°C)', a[0], 725, 1200); ok('  kuru çevirme sonrası EGT (°C)', b[0], 400, 725); ok('  rölantiye ulaşır N2 (%)', a[2].n2 * 100, 57, 61); }
{ const a = cold(); crank(a); const e = cold(e => { e.s.airSet = 22; }); e.update(3); ok('Düşük marş havası: engel', +e.permit().some(x => /Marş havası/.test(x)), 1, 1); crank(e); ok('  %22 N2 gecikmesi (kat)', e.t / a.t, 1.8, 6); }
{ const e = cold(); e.sys.stT = 160; e.starter = true; e.update(50); ok('Uzun marş: marş motoru arızası', e.ev.starterfail || 0, 1, 1); ok('  vana kapalı', e.sys.sav, 0, 0); }
{ const e = mk({}, 70, 15), n = e.n1; e.f.chA = true; e.update(3); ok('Kanal A arızası → etkin kanal', e.sys.chan, 2, 2); ok('  olay', e.ev.channel || 0, 1, 1); ok('  N1 değişimi (puan)', Math.abs(e.n1 - n) * 100, 0, .3); e.f.chB = true; e.update(8); ok('  iki kanal da yok: alev', e.flame, 0, .02); }
{ const e = mk({}, 90, 5); e.s.guard = true; e.f.damage = .9; e.update(3); ok('Koruma: titreşimde keser', +(e.sys.trip != null && !e.fuelLever), 1, 1); ok('  olay', e.ev.trip || 0, 1, 1); e.s.guard = false; e.update(.1); ok('  koruma kapanınca silinir', +(e.sys.trip === null), 1, 1); }
{ const e = cold(e => { e.s.guard = true; }); crank(e); light(e, 14); e.ign = true; light(e, 10); ok('Koruma: sıcak marşta keser', +(/EGT/.test(e.sys.trip) && !e.fuelLever && !e.starter), 1, 1); }
{ const e = mk({}, 100, 10); e.fuelLever = false; e.update(1); ok('Tam güçten durdurma: hotstop', e.ev.hotstop || 0, 1, 1); ok('  ömür cezası', e.lifeUsed, .4, 3); }
{ const e = mk({}, 100, 10); e.tla = 0; e.update(70); e.fuelLever = false; e.update(1); ok('Soğutulmuş durdurma: hotstop', e.ev.hotstop || 0, 0, 0); e.update(40); ok('  artık ısı: EGT (°C)', e.egt, 90, 300); }
{ const e = mk({ dISA: -15, wet: true }, 60, 10), F = e.a.thrust, v = e.vib; e.sys.ice = 0; e.update(95); ok('Buzlanma', e.sys.ice, .9, 1); ok('  itki kaybı (%)', (1 - e.a.thrust / F) * 100, 3, 25); ok('  titreşim artışı', e.vib - v, .2, 2); e.s.ai = true; e.update(8); ok('  buz önleme çözer', e.sys.ice, 0, .05); ok('  buz atma olayı', e.ev.iceshed || 0, 1, 1); }
{ const slam = (clr, ramp) => { const e = mk({}); e.setCfg({ clr }); e.warm(0, 10); e.ev = {}; for (let t = 0; t < ramp + 14; t += .1) { e.tla = ramp ? Math.min(100, 100 * t / ramp) : 100; e.update(.1); } return e; };
  const a = slam(.45, 0), b = slam(.28, 0), c = slam(.31, 40); ok('Boşluk 0,45 ani gaz: sürtme', a.ev.rub || 0, 0, 0); ok('Boşluk 0,28 ani gaz: sürtme', b.ev.rub || 0, 1, 1); ok('  kalıcı aşınma (mm)', b._wear, .05, .2); ok('  talaş', b.sys.chip, 3, 30); ok('Boşluk 0,31 yavaş gaz: sürtme', c.ev.rub || 0, 0, 0); }
{ // etki katsayısı yöntemi: iki koşu, karmaşık α = (V1 − V0)/W, düzeltme = −V0/α
  const run = (g, deg) => { const e = mk({}); e.trim = { g, deg }; e.warm(68, 12); return e; }, r = Math.PI / 180, v = e => [e.vibVec.a * Math.cos(e.vibVec.ph * r), e.vibVec.a * Math.sin(e.vibVec.ph * r)];
  const e0 = run(0, 0), V0 = v(e0), V1 = v(run(20, 90)), W = [0, 20], d = [V1[0] - V0[0], V1[1] - V0[1]], div = (a, b) => { const m = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / m, (a[1] * b[0] - a[0] * b[1]) / m]; };
  const al = div(d, W), w = div([-V0[0], -V0[1]], al), g = Math.hypot(w[0], w[1]), deg = (Math.atan2(w[1], w[0]) / r + 360) % 360, e = run(g, deg);
  ok('Denge çözümü (g)', g, 32, 36); ok('  açı (°)', deg, 33, 37); ok('  1. harmonik önce (ips)', e0.vibVec.a, 1.2, 2.5); ok('  1. harmonik sonra (ips)', e.vibVec.a, 0, .05); e.tla = 100; e.update(15); ok('  %100 N1 titreşim (ips)', e.vib, 0, .7); const e1 = mk({}, 100); ok('  dengesiz %100 N1 titreşim (ips)', e1.vib, 1.3, 1.6); }
{ // hedefler: varsayılan yapı çoğunu tutmaz, dengeli bir ayar kümesi hepsini tutar
  const meas = (cfg, trim) => { const p = mk({}); p.setCfg(cfg); p.warm(100, 14); const r = reduce(p), e = mk({}); e.setCfg(cfg); e.trim = trim; e.warm(0, 6); e.tla = 100; e.ev = {}; let t = 0, m = 99; while (e.n1 < .95 * e.n1Max() && t < 20) { e.update(.02); t += .02; m = Math.min(m, e.a.smH); } r.accel = t; r.smMin = m; e.update(8); r.rub = e.ev.rub || 0;
    e.warm(0, 1); let v = 0; for (let i = 0; i <= 160; i++) { e.tla = i / 1.6; e.update(.25); v = Math.max(v, e.vib); } r.vibMax = v; return r; };
  const miss = r => TARGETS.filter(t => t.op === '>=' ? r[t.k] < t.val : r[t.k] > t.val).map(t => t.k), a = meas(BASE, { g: 0, deg: 0 }), b = meas({ cool: .145, clr: .36, a8: 1.085, a18: 1.06, vsv: 3, acc: 1.06, rate: 1.025 }, { g: 34, deg: 35 });
  for (const t of TARGETS) console.log(`     ${t.k.padEnd(8)} hedef ${t.op} ${t.val}  varsayılan ${a[t.k].toFixed(3)}  çözüm ${b[t.k].toFixed(3)}`);
  ok('Hedefler: varsayılanda tutmayan', miss(a).length, 4, 7); ok('Hedefler: çözümde tutmayan', miss(b).length, 0, 0); ok('  çözümde sürtme', b.rub, 0, 0); }
{ const e = mk({}); ok('setCfg dururken', +e.setCfg({ cool: .16, clr: 9 }), 1, 1); ok('  sınıra kırpma (mm)', e.cfg.clr, .8, .8); e.trim = { g: 5, deg: 10 }; e.warm(20, 3); ok('setCfg çalışırken reddedilir', +e.setCfg({ cool: .1 }), 0, 0); e.reset(); ok('reset yapıyı korur', +(e.cfg.cool === .16 && e.trim.g === 5 && !e.s.power && e.sys.v28 === 0 && e.a.thrust === 0), 1, 1); }
{ let n = 0; for (let m = 0; m < 8; m++) { const c = {}; CFG.forEach((d, i) => { c[d.k] = (m * 37 >> i % 6) & 1 ? d.max : d.min; }); const e = mk({}); e.setCfg(c); e.warm(m & 1 ? 100 : 0, 8); e.tla = m & 1 ? 0 : 100; e.update(12); if (!(e.flame > .9 && isFinite(e.egt) && e.n2 > .5)) n++; } ok('Uç yapılar: sorunlu', n, 0, 0); }
{ const e = mk({}, 80, 12), T = e.egt; e.s.gen = e.s.hyd = true; e.s.genKW = 90; e.bleedOn = true; e.update(20); ok('Jeneratör + hidrolik + hava alma: EGT artışı', e.egt - T, 20, 90); ok('  hidrolik (psi)', e.sys.hydP, 2800, 3100); e.s.power = false; e.update(2); ok('  jeneratör barayı besler (V)', e.sys.v115, 110, 118); }
{ const e = mk({}, 60, 5); e.s.vent = false; e.update(50); ok('Havalandırma kapalı: hücre ısınması (°C)', e.sys.cellT, 5, 14); }
{ const e = mk({ dISA: -30 }); e.supply(true); e.s.oilH = true; e.update(90); ok('Yağ ısıtıcı (°C)', e.oilT, 20, 41); }
console.log(bad ? bad + ' HATA' : 'Tümü geçti'); process.exit(bad ? 1 : 0);
