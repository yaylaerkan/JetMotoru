/* Uçuş, olay ve öğretici katman denemeleri. node test/flight.test.js [sefer|gorev|olay|inat|ekler|ogren|maymun] [parça/toplam] ; bölüm verilmezse hepsi, parça verilirse uçuşların yalnız o payı. */
const J = require('../js/physics.js'), F = require('../js/flight.js'), L = require('../js/learn.js'); let bad = 0; const T0 = Date.now(), only = process.argv[2], [PK, PN] = (process.argv[3] || '1/1').split('/').map(Number); let nth = 0; const mine = () => nth++ % PN === PK - 1;
const ok = (n, c, v) => { if (!c) bad++; console.log((c ? 'ok   ' : 'HATA ') + n.padEnd(44) + (v == null ? '' : v)); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647, dirty = t => /NaN|undefined|Infinity|null|\[object/.test(t);
/* Deneme pilotu: sıradaki adımı uygular. o.act(f, e, t) verilirse onun yerine çalışır */
function fly(plan, o = {}) {
  const e = new J.Engine(), W = new L.Why(), txt = []; let bang = 0; const f = new F.Flight({ e, setTla: v => { e.tla = J.clamp(v, 0, 100); }, rnd: o.rnd || (() => .5), hook: k => { if (k === 'bird') { if (e.n1 > .15) e.f.damage = .45; } else e.discharge(); }, say: t => txt.push(t) }); e.on(t => { if (t === 'surge') bang++; });
  f.start(plan); let t = 0, la = 0, num = true, wmax = 0, minAgl = 9e9; const max = o.max || 1500;
  while (f.on && t < max) {
    e.update(.05); f.step(.05); t += .05; la += .05; const c = W.step(.05, e, f); if (c) txt.push(c.q, c.a); txt.push(f.on ? f.stepText(f.steps[Math.min(f.stepK, f.steps.length - 1)]) : ''); if (txt.length > 400) { if (txt.some(dirty)) num = false; txt.length = 0; }
    if (![f.v, f.h, f.T, e.n1, e.n2, e.egt, f.fuel, f.pit, f.gam].every(isFinite)) { num = false; break; } wmax = Math.max(wmax, f.w); const w = f.world(); if (![w.s, w.v, w.alt, w.agl, w.pitch, w.n12, w.rwy ? w.rwy.a : 0].every(isFinite)) { num = false; break; }
    if (o.act) o.act(f, e, t); else { const k = (f.steps[f.stepK] || [])[2]; if (la > (k === 'tla' || f.ph === 'cruise' || f.ph === 'approach' ? .05 : .8)) { la = 0; f.help(true); } e.s.ai = f.icy; }
  }
  if (txt.some(dirty)) num = false; return { f, e, t, num, last: f.last, why: W.got.map(x => x.id), bang, wmax };
}
const sum = r => r.last ? `${r.last.score} puan, ${r.last.stars}★, ${Math.round(r.t)} s, ${r.last.text}` : `bitmedi: ${r.f.ph}/${r.f.stepK}`;
const S = {
  sefer() { for (const q of F.ROUTES) { if (!mine()) continue; const r = fly({ route: q.id, trouble: 'yok' }); ok('sefer ' + q.id, r.num && r.last && r.last.ok && r.last.stars >= 2 && r.t < 800, sum(r)); ok('  yakıt ve süre makul', r.last && r.last.fuel > 900 && r.last.fuel < 4500 && r.last.min > 25 && r.last.min < 110, r.last && `${Math.round(r.last.fuel)} kg, ${Math.round(r.last.min)} dk`); } },
  gorev() {
    for (const m of F.MIS) { if (!mine()) continue; const r = fly({ mis: m.id }); ok('görev ' + m.id, r.num && r.last && r.last.ok && r.last.stars >= 2, sum(r)); }
    for (const m of ['tek', 'hamle', 'dolu', 'kul', 'sicak']) { if (!mine()) continue; const r = fly({ mis: m }, { act: () => { }, max: 1200 }); ok(`  ${m}: hiçbir şey yapılmazsa kazanılmaz`, r.num && (!r.last || !r.last.ok || r.last.stars < 3), sum(r)); }
  },
  olay() {
    for (const k of ['birdLo', 'birdHi', 'fire', 'surge', 'flameout', 'oil', 'filter', 'fadec', 'ign', 'pas']) { if (!mine()) continue; const r = fly({ route: 'adb-saw', trouble: 'yok', events: [k] }); ok('olay ' + k, r.num && r.last && r.last.ok && r.last.ev.some(x => x.id === k && x.ok), sum(r)); }
    if (!mine()) return; const c = fly({ route: 'adb-saw', trouble: 'yok', from: 'pist', at: true }); ok('oto gaz tam puan vermez', c.last && c.last.ok && c.last.stars < 3, sum(c));
  },
  /* olay yok sayılırsa uçuş yine de sonuçlanır; yanlış basılan düğmeden sonra yardım uçuşu kurtarır */
  inat() {
    for (const k of ['birdLo', 'birdHi', 'fire', 'surge', 'flameout', 'oil', 'filter', 'fadec', 'ign', 'pas']) { if (!mine()) continue; let la = 0, seen = false; const r = fly({ route: 'adb-saw', trouble: 'yok', from: k === 'ign' ? 'kapi' : 'pist', events: [k] }, { max: 1300, act: (f, e, t) => { if (f.ev) seen = true; if (f.ev || t - la < .1) return; la = t; f.help(true); e.s.ai = f.icy; } }); ok('yok sayılan ' + k, r.num && !!r.last && seen, sum(r) + (seen ? '' : ' (olay hiç başlamadı)')); }
    const W = { yakit: e => { e.fuelLever = false; }, vana: e => { e.s.lpv = false; }, ters: e => { e.reverser = true; }, mars: e => { e.starter = true; }, elle: e => { e.s.fadec = 2; }, guc: e => { e.s.power = false; } };
    for (const w in W) for (const ph of ['after', 'taxi', 'climb', 'approach']) { if (!mine()) continue; let d = 0, la = 0; const r = fly({ route: 'saw-esb', trouble: 'yok', from: ph === 'after' ? 'kapi' : 'pist' }, { max: 1300, act: (f, e, t) => { if (!d && f.ph === (ph === 'taxi' ? 'takeoff' : ph)) { d = 1; W[w](e); } const k = (f.steps[f.stepK] || [])[2]; if (t - la < (k === 'tla' || f.ph === 'cruise' || f.ph === 'approach' ? .05 : .8)) return; la = t; f.help(true); if (f.icy) e.s.ai = true; } }); ok(`yanlış ${w}, ${ph}`, r.num && !!r.last && d === 1, sum(r) + (d ? '' : ' (hata hiç uygulanmadı)')); }
  },
  ekler() {
    if (mine()) { const a = fly({ mis: 'hamle' }), b = fly({ mis: 'hamle' }); ok('art arda iki görev aynı', a.last.score === b.last.score && Math.abs(a.t - b.t) < .1, `${a.last.score} = ${b.last.score}`); }
    if (mine()) { const e = new J.Engine(), f = new F.Flight({ e, setTla: () => { }, rnd: () => .5, hook() { }, say() { } }); for (const r of F.ROUTES) { f.start({ route: r.id, wx: 'kar', trouble: 'yok', from: 'pist' }); ok('kar soğukta yağar ' + r.id, J.atmosphere(f.elev, f.dISA).T < 274, (J.atmosphere(f.elev, f.dISA).T - 273.15).toFixed(1) + ' °C'); f.stop(); } }
    for (const m of F.MIS) { if (!mine()) continue; const r = fly({ mis: m.id }, { act: (f, e, t) => { f.gas(100); }, max: 1100 }); ok('hep tam gaz ' + m.id, r.num && (r.last && r.last.score >= 0 && r.last.score <= 100), sum(r)); }
  },
  async ogren() {
    for (const l of L.LESSONS) { const R = await new Promise(r => L.experiment(l.id, (q, d) => d && r(q))), w = l.why(R); ok('deney ' + l.id, R.length === l.x.v.length && R.every(q => l.y.every(y => isFinite(q[y.k]))) && !w.some(dirty) && l.o[l.ok], l.y.map(y => `${R[0][y.k].toFixed(y.d)}→${R[R.length - 1][y.k].toFixed(y.d)} ${y.u}`).join(', ')); }
    const g = async id => new Promise(r => L.experiment(id, (q, d) => d && r(q))), a = await g('irtifa'), b = await g('hiz'), c = await g('bypass'), d = await g('hizlanma'), s = await g('sogutma'), h = await g('sicak'), i = await g('isi');
    ok('  irtifa: dörtte bir', a[6].F / a[0].F > .18 && a[6].F / a[0].F < .3); ok('  hız: Mach 0,5’te azalır', b[5].F < b[0].F * .85); ok('  by-pass: dörtte üçten fazla', c[7].b / (c[7].b + c[7].c) > .75); ok('  hızlanma: yaklaşık iki kat', d[0].s / d[5].s > 1.5 && d[0].s / d[5].s < 2.5); ok('  soğutma: yaklaşık bir dakika', s[3].d > 550 && s[5].d < 560); ok('  sıcak: belirgin düşüş', h[8].F < h[3].F * .85); ok('  ısı: yaklaşık 300 derece', i[3].g - i[3].m > 270 && i[3].g - i[3].m < 340);
    const Z = require('../js/quiz.js'), w = L.WHY.map(x => x.id), q = Object.keys(Z.QUIZ); ok('  her kartın sorusu var', w.length === q.length && w.every(x => q.includes(x)), `${q.length} soru`); ok('  sorular düzgün', q.every(k => { const z = Z.QUIZ[k]; return z.length === 4 && z[1].length === 3 && new Set(z[1]).size === 3 && z[2] in z[1]; }));
  },
  /* rastgele basan kullanıcı: çökmez, sayılar bozulmaz, sonunda bir yere varır */
  maymun() {
    for (let n = 1; n <= 8; n++) {
      if (!mine()) continue;
      const R = rng(n * 7919), K = ['power', 'lpv', 'boost', 'air', 'gen', 'hyd', 'ai', 'acc', 'oilH']; let nx = 1; const plan = n % 2 ? { route: F.ROUTES[n % 5].id, trouble: 'zor', from: ['kapi', 'rolanti', 'pist'][n % 3], at: n % 4 === 1 } : { mis: F.MIS[(n / 2) % 5].id };
      const r = fly(plan, { rnd: R, max: 500, act: (f, e, t) => { if (t < nx) return; nx = t + R() * 5; const q = R(); if (q < .35) f.gas(R() * 100); else if (q < .5) { const k = K[Math.floor(R() * K.length)]; e.s[k] = !e.s[k]; } else if (q < .56) e.fuelLever = !e.fuelLever; else if (q < .6) e.reverser = !e.reverser; else if (q < .64) e.starter = !e.starter; else if (q < .68) e.s.ign = Math.floor(R() * 4); else if (q < .7) e.s.fadec = Math.floor(R() * 3); else if (q < .72) e.s.mode = Math.floor(R() * 3); else if (q < .73) e.fireHandle = !e.fireHandle; else if (q < .8) f.fast = !f.fast; else if (q < .82) f.at = !f.at; else f.help(); } });
      ok(`rastgele ${n} (${plan.route || plan.mis})`, r.num, sum(r));
    }
  }
};
(async () => { for (const k in S) if (!only || only === k) await S[k](); console.log(bad ? `${bad} hata` : `Tümü geçti (${((Date.now() - T0) / 1e3).toFixed(1)} s)`); process.exit(bad ? 1 : 0); })();
