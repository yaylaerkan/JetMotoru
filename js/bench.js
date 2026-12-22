/* Mühendislik sekmeleri: Sistem şemaları, İşlem listeleri, Test, Tasarım.
   İskelet bir kez kurulur; sonra yalnız değişen metin ve sınıflar güncellenir. */
(function () {
  'use strict';
  const J = window.JetPhysics, P = window.JetProgram, { f0, f1 } = window.JetContent, clamp = J.clamp;
  const fd = (v, d) => v == null || !isFinite(v) ? '–' : (+v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }), sg = (v, d) => (v > 0 ? '+' : v < 0 ? '−' : '') + fd(Math.abs(v), d);
  const u = (v, unit) => v + ' ' + unit; // değer ile birim arasında bölünmez boşluk
  /* küçük DOM yardımcısı: h('div.sınıf', {özellik}, çocuklar…) */
  const h = (t, p, ...c) => { const [n, ...k] = t.split('.'), e = document.createElement(n); if (k.length) e.className = k.join(' '); for (const a in p || {}) { const v = p[a]; if (a === 'on') e.onclick = v; else if (a === 'text') e.textContent = v; else if (a === 'html') e.innerHTML = v; else if (a in e && typeof v !== 'string') e[a] = v; else e.setAttribute(a, v); } e.append(...c.filter(x => x != null)); return e; };

  /* Görünüm: canlı bağlar. Her bağ yalnız değer değişince DOM'a yazar. */
  class View {
    constructor(el) { this.el = el; this.b = []; this.on = () => true; el.classList.add('bn'); }
    add(get, put) { let old; const f = () => { const v = get(); if (v !== old) { old = v; put(v); } }; this.b.push(f); return this; }
    text(el, f) { return this.add(f, v => { el.textContent = v; }); }
    cls(el, base, f) { return this.add(f, v => { el.className = base + (v ? ' ' + v : ''); }); }
    attr(el, a, f) { return this.add(f, v => { el.setAttribute(a, v); }); }
    prop(el, a, f) { return this.add(f, v => { el[a] = v; }); }
    run() { for (const f of this.b) f(); }
  }

  /* ---------- hat simgeleri (36×36, akış yukarıdan aşağı) ---------- */
  const SYM = {
    tank: '<path d="M8 7h20v22H8zM8 15h20"/>', pump: '<circle cx="18" cy="18" r="12"/><path class="f" d="M12 19h12l-6 10z"/>', valve: '<path class="v" d="M8 6h20L8 30h20z"/>',
    filter: '<path d="M18 5l13 13-13 13L5 18z"/><path d="M6 18h24" stroke-dasharray="4 3"/>', hx: '<circle cx="18" cy="18" r="13"/><path d="M5 18h6l3-6 7 12 3-6h7"/>', heat: '<path d="M6 9h24v18H6zM10 18h3l2-5 5 10 2-5h4"/>',
    nozzle: '<path d="M13 5h10v8l5 5H8l5-5z"/><path d="M12 22l-3 8M18 22v9M24 22l3 8"/>', bearing: '<circle cx="18" cy="18" r="13"/><circle cx="18" cy="18" r="5"/><path class="f" d="M18 6.5a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2zM18 24.3a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2zM9 15.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2zM27 15.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z"/>',
    chip: '<circle cx="18" cy="18" r="13"/><path d="M12 25v-7a6 6 0 0 1 12 0v7M10 25h4M22 25h4"/>', drain: '<path d="M7 9h22l-8 10v9h-6v-9z"/>', plug: '<path d="M12 5v8M24 5v8M7 13h22v4a11 11 0 0 1-22 0zM18 28v4"/>', gen: '<circle cx="18" cy="18" r="13"/><path d="M10 18q4-9 8 0t8 0"/>',
    bus: '<path d="M4 18h28" stroke-width="6"/>', cpu: '<path d="M9 9h18v18H9zM14 4v5M22 4v5M14 27v5M22 27v5M4 14h5M4 22h5M27 14h5M27 22h5"/>', spark: '<path class="f" d="M21 4L9 20h7l-2 12 13-17h-8z"/>', motor: '<path d="M8 13l20-8v26L8 23z"/>', comp: '<path d="M8 5l20 8v10L8 31z"/>',
    out: '<path d="M5 18h24M21 10l8 8-8 8"/>', ice: '<path d="M18 5v26M6.7 11.5l22.6 13M29.3 11.5l-22.6 13"/>', gap: '<path d="M5 8h26M5 28h26M18 12v12M14 16l4-4 4 4M14 20l4 4 4-4"/>', fan: '<circle cx="18" cy="18" r="13"/><path d="M18 18c-1-6 1-9 5-9 1 4-1 7-5 9zM18 18c6 2 8 5 6 8-4 0-6-3-6-8zM18 18c-5 4-8 4-10 1 1-4 5-4 10-1z"/>'
  };
  /* Hat durumu: '' boş, 'ok' basınçlı, 'fl' akış var, 'bad' arıza. st → [sözcük, durum] ; br: üstteki hattan dal */
  const live = (p, q) => p ? q ? 'fl' : 'ok' : '', onf = (v, a, b) => v ? [a || 'açık', 'ok'] : [b || 'kapalı', ''], wf = e => e.wf > .004, spin = e => e.n2 > .05, dc = e => e.sys.v28 > 20;
  const OIL = e => e.oilP > 13 ? 'fl' : spin(e) && e.n2 > .5 ? 'bad' : spin(e) ? 'ok' : '';
  const tog = k => ({ k, on: e => e.s[k], tap: e => { e.s[k] = !e.s[k]; } });
  const CIRC = [
    ['fuel', 'Yakıt', [[null, [
      { s: 'tank', n: 'Yakıt deposu', st: () => ['dolu', 'ok'], v: e => u(f0(e.sys.tF), '°C'), out: e => live(e.sys.boostSp > .3, wf(e)) },
      { s: 'pump', n: 'Besleme pompası', ...tog('boost'), st: e => e.f.pump && e.s.boost ? ['arızalı', 'bad'] : e.s.boost && !dc(e) ? ['güç yok', 'amb'] : onf(e.sys.boostSp > .5, 'çalışıyor', e.s.boost ? 'hızlanıyor' : 'kapalı'), v: e => '%' + f0(e.sys.boostSp * 100), out: e => e.f.pump && e.s.boost ? 'bad' : live(e.sys.boostSp > .3, wf(e)) },
      { s: 'valve', n: 'Ana yakıt vanası', ...tog('lpv'), pos: e => e.sys.lpvPos, st: e => e.sys.lpvPos > .95 ? ['açık', 'ok'] : e.sys.lpvPos < .05 ? ['kapalı', ''] : ['hareket ediyor', 'amb'], v: e => u(f0(e.sys.pf), 'psi'), out: e => e.fuelLever && e.sys.pf < 8 ? 'bad' : live(e.sys.pf > 8, wf(e)) },
      { s: 'filter', n: 'Yakıt filtresi', st: e => e.f.filter ? ['tıkanıyor', 'bad'] : wf(e) ? ['temiz', 'ok'] : ['akış yok', ''], v: e => u(f1(e.sys.dpF), 'psid'), out: e => live(e.sys.pf > 8, wf(e)) },
      { s: 'pump', n: 'Yüksek basınç pompası', st: e => spin(e) ? ['dişli kutusu döndürüyor', 'ok'] : ['duruyor', ''], v: e => u(f0(e.sys.hpp), 'psi'), out: e => live(e.sys.hpp > 50, wf(e)) },
      { s: 'valve', n: 'Ölçme vanası', pos: e => wf(e) ? 1 : 0, st: e => !wf(e) ? ['kapalı', ''] : e.sys.chan ? [`FADEC ${'AB'[e.sys.chan - 1]} ayarlıyor`, 'ok'] : ['elle ayarlanıyor', 'amb'], v: e => u(f0(e.a.ff), 'kg/h'), out: e => live(e.sys.hpp > 50, wf(e)) },
      { s: 'valve', n: 'Kesme vanası', k: 'fuel', on: e => e.fuelLever, tap: (e, log) => { e.fuelLever = !e.fuelLever; log(e.fuelLever ? 'Yakıt kolu açıldı' : 'Yakıt kolu kapatıldı'); }, pos: e => +e.fuelLever, st: e => onf(e.fuelLever), v: e => u(f0(e.sys.pfm), 'psi'), out: e => live(e.sys.pfm > 5, wf(e)) },
      { s: 'nozzle', n: 'Yirmi meme', st: e => e.flame > .02 ? ['alev yanıyor', 'ok'] : wf(e) ? ['yakıt püskürüyor, alev yok', 'bad'] : ['kapalı', ''], v: e => u(f1(e.wf / 20 * 1000), 'g/s'), out: () => '' },
      { s: 'drain', n: 'Yanmamış yakıt', br: 1, st: e => e.sys.pool > .02 ? ['kuru çevirme gerekli', 'amb'] : ['temiz', 'ok'], v: e => u(f0(e.sys.pool * 1000), 'g'), out: e => e.sys.pool > .02 ? 'ok' : '' }]]]],
    ['oil', 'Yağ', [[null, [
      { s: 'tank', n: 'Yağ deposu', st: e => e.f.oil && e.oilQ > 0 ? ['kaçak var', 'bad'] : e.oilQ < 40 ? ['az', 'bad'] : ['yeterli', 'ok'], v: e => '%' + f0(e.oilQ), out: OIL },
      { s: 'heat', n: 'Yağ ısıtıcı', br: 1, ...tog('oilH'), st: e => e.s.oilH && !dc(e) ? ['güç yok', 'amb'] : onf(e.s.oilH, 'ısıtıyor'), v: e => u(f0(e.oilT), '°C'), out: e => e.s.oilH ? 'ok' : '' },
      { s: 'pump', n: 'Yağ pompası', st: e => spin(e) ? e.n2 > .5 && e.oilP < 13 ? ['basınç düşük', 'bad'] : ['dişli kutusu döndürüyor', 'ok'] : ['duruyor', ''], v: e => u(f0(e.oilP), 'psi'), out: OIL },
      { s: 'filter', n: 'Yağ filtresi', st: e => spin(e) ? ['akış var', 'ok'] : ['akış yok', ''], v: e => u(f1(e.sys.dpO), 'psid'), out: OIL },
      { s: 'hx', n: 'Yakıt-yağ ısı değiştirici', st: e => spin(e) && wf(e) ? ['ısı yakıta geçiyor', 'ok'] : ['yakıt akmıyor', ''], v: e => u(f0(e.oilT), '°C'), out: OIL },
      { s: 'bearing', n: 'Rulmanlar', st: e => e.f.seized ? ['kilitlendi', 'bad'] : spin(e) ? e.oilP > 13 ? ['yağlanıyor', 'ok'] : e.n2 > .5 ? ['yağsız dönüyor', 'bad'] : ['yağ filmi oluşuyor', 'amb'] : ['duruyor', ''], v: e => 'titr. ' + f1(e.vib), out: OIL },
      { s: 'chip', n: 'Geri dönüş ve talaş dedektörü', st: e => e.sys.chip ? ['metal parçası var', 'bad'] : ['temiz', 'ok'], v: e => u(f0(e.sys.chip), 'talaş'), out: () => '' }]]]],
    ['air', 'Hava', [['Marş havası', [
      { s: 'plug', n: 'Yer kompresörü', ...tog('air'), sym: 'pump', st: e => !e.s.air ? ['kapalı', ''] : e.sys.pa > 25 ? ['basınçlı', 'ok'] : ['basınç düşük', 'amb'], v: e => u(f0(e.sys.pa), 'psi'), out: e => live(e.sys.pa > 8, e.sys.sav > .1) },
      { s: 'valve', n: 'Marş vanası', k: 'starter', on: e => e.starter, tap: e => { e.starter = !e.starter; }, pos: e => e.sys.sav, st: e => e.starter && e.f.sav ? ['takılı kaldı', 'bad'] : e.sys.sav > .95 ? ['açık', 'ok'] : e.sys.sav < .05 ? ['kapalı', ''] : ['hareket ediyor', 'amb'], v: e => '%' + f0(e.sys.sav * 100), out: e => live(e.sys.sav > .1 && e.sys.pa > 5, true) },
      { s: 'motor', n: 'Marş motoru', st: e => e.sys.sav > .1 && e.sys.pa > 5 ? ['dış mili çeviriyor', 'ok'] : ['boşta', ''], v: e => u(f0(e.sys.stT), '°C'), out: () => '' }]],
    ['Kompresörden alınan hava', [
      { s: 'comp', n: 'Kompresör çıkışı', st: e => e.P3 > 1.5e5 ? ['basınçlı', 'ok'] : ['basınç yok', ''], v: e => u(f1(e.P3 / 1e5), 'bar'), out: e => live(e.P3 > 1.5e5, e.s.bleed || e.s.ai || e.tbv > .02) },
      { s: 'valve', n: 'Kabin havası', br: 1, k: 'bleed', on: e => e.s.bleed > 0, tap: e => { e.s.bleed = (e.s.bleed + 1) % 3; }, pos: e => e.s.bleed, st: e => [['kapalı', ''], ['düşük debi', 'ok'], ['yüksek debi', 'ok']][e.s.bleed], v: e => ['kapalı', '1. kademe', '2. kademe'][e.s.bleed], out: e => e.s.bleed && e.P3 > 1.5e5 ? 'fl' : '' },
      { s: 'ice', n: 'Buz önleme', br: 1, ...tog('ai'), st: e => e.sys.ice > .1 ? ['fanda buz var', 'amb'] : onf(e.s.ai, 'dudağı ısıtıyor'), v: e => 'buz %' + f0(e.sys.ice * 100), out: e => e.s.ai && e.P3 > 1.5e5 ? 'fl' : '' },
      { s: 'valve', n: 'Tahliye vanası (TBV)', br: 1, pos: e => e.tbv, st: e => e.tbv > .05 ? ['açık', 'ok'] : ['kapalı', ''], v: e => '%' + f0(e.tbv * 100), out: e => e.tbv > .05 && e.P3 > 1.5e5 ? 'fl' : '' }]],
    ['Fan ve alçak basınç havası', [
      { s: 'fan', n: 'Fan ve alçak basınç kompresörü', st: e => e.n1 > .05 ? ['dönüyor', 'ok'] : ['duruyor', ''], v: e => u(f1(e.P25 / 1e5), 'bar'), out: e => live(e.n1 > .05, true) },
      { s: 'valve', n: 'Tahliye kapakları (VBV)', br: 1, pos: e => e.vbv, st: e => e.vbv > .05 ? ['açık', 'ok'] : ['kapalı', ''], v: e => '%' + f0(e.vbv * 100), out: e => e.vbv > .05 && e.n1 > .05 ? 'fl' : '' },
      { s: 'gap', n: 'Uç boşluğu denetimi', br: 1, ...tog('acc'), st: e => onf(e.s.acc, e.n1 > .05 ? 'gövdeyi soğutuyor' : 'motoru bekliyor'), v: e => u(fd(e.sys.clr, 2), 'mm'), out: e => e.s.acc && e.n1 > .05 ? 'fl' : '' }]]]],
    ['elec', 'Elektrik', [[null, [
      { s: 'plug', n: 'Yer gücü', ...tog('power'), st: e => onf(e.s.power, 'bağlı', 'ayrık'), v: e => u(f0(e.sys.hz || 0), 'Hz'), out: e => live(e.s.power, true) },
      { s: 'gen', n: 'Jeneratör', br: 1, ...tog('gen'), st: e => !e.s.gen ? ['ayrık', ''] : e.sys.kw > 0 ? ['yük alıyor', 'ok'] : ['devir yetersiz', 'amb'], v: e => u(f0(e.sys.kw), 'kW'), out: e => e.sys.kw > 0 ? 'fl' : '' },
      { s: 'bus', n: 'Baralar', st: e => dc(e) ? [`115 V barası ${f0(e.sys.v115)} V`, 'ok'] : ['enerji yok', ''], v: e => u(f0(e.sys.v28), 'V DC'), out: e => live(dc(e), true) },
      { s: 'cpu', n: 'FADEC A', br: 1, k: 'fadec', on: e => e.s.fadec === 1, tap: e => { e.s.fadec = 1; }, st: e => e.f.chA ? ['arızalı', 'bad'] : e.sys.chan === 1 ? ['denetimde', 'ok'] : [dc(e) ? 'yedekte' : 'enerjisiz', ''], v: e => e.sys.chan === 1 ? 'etkin' : '–', out: e => e.f.chA ? 'bad' : e.sys.chan === 1 ? 'fl' : dc(e) ? 'ok' : '' },
      { s: 'cpu', n: 'FADEC B', br: 1, k: 'fadec', on: e => e.s.fadec === 2, tap: e => { e.s.fadec = 2; }, st: e => e.f.chB ? ['arızalı', 'bad'] : e.sys.chan === 2 ? ['denetimde', 'ok'] : [dc(e) ? 'yedekte' : 'enerjisiz', ''], v: e => e.sys.chan === 2 ? 'etkin' : '–', out: e => e.f.chB ? 'bad' : e.sys.chan === 2 ? 'fl' : dc(e) ? 'ok' : '' },
      { s: 'spark', n: 'Ateşleyici A', br: 1, k: 'ign', on: e => !!(e.s.ign & 1), tap: e => { e.s.ign ^= 1; }, st: e => e.s.ign & 1 ? e.f.ignA ? ['çakmıyor', 'bad'] : e.sys.spark ? ['çakıyor', 'ok'] : ['güç yok', 'amb'] : ['kapalı', ''], v: () => '', out: e => e.s.ign & 1 && dc(e) ? e.f.ignA ? 'bad' : 'fl' : '' },
      { s: 'spark', n: 'Ateşleyici B', br: 1, k: 'ign', on: e => !!(e.s.ign & 2), tap: e => { e.s.ign ^= 2; }, st: e => e.s.ign & 2 ? e.f.ignB ? ['çakmıyor', 'bad'] : e.sys.spark ? ['çakıyor', 'ok'] : ['güç yok', 'amb'] : ['kapalı', ''], v: () => '', out: e => e.s.ign & 2 && dc(e) ? e.f.ignB ? 'bad' : 'fl' : '' },
      { s: 'valve', n: 'Marş vanası bobini', br: 1, k: 'starter', on: e => e.starter, tap: e => { e.starter = !e.starter; }, pos: e => e.sys.sav, st: e => e.starter ? e.f.sav ? ['takılı kaldı', 'bad'] : ['enerjili', 'ok'] : ['enerjisiz', ''], v: e => '%' + f0(e.sys.sav * 100), out: e => e.starter && dc(e) ? 'fl' : '' },
      { s: 'fan', n: 'Hücre fanı', cell: 1, br: 1, ...tog('vent'), st: e => e.s.vent && !dc(e) ? ['güç yok', 'amb'] : onf(e.s.vent, 'çalışıyor'), v: e => 'hücre ' + sg(e.sys.cellT, 0) + ' °C', out: e => e.s.vent && dc(e) ? 'fl' : '' }]]]]
  ];

  /* ---------- işlem listeleri: [metin, koşul, değer, yanıp sönecek kumanda] ---------- */
  const lit = e => e.flame > .5, idle = e => lit(e) && e.n2 > .56, stopped = e => e.n2 < .05;
  const LISTS = [
    ['prep', 'Hazırlık', 'Marştan önce bütün sistemler.', [
      ['Ana güç verildi', dc, e => u(f0(e.sys.v28), 'V'), 'power'], ['Hücre fanı çalışıyor', e => e.s.vent, null, 'vent'], ['Ana yakıt vanası açık', e => e.sys.lpvPos > .95, e => '%' + f0(e.sys.lpvPos * 100), 'lpv'], ['Besleme basıncı en az 20 psi', e => e.sys.pf >= 20, e => u(f0(e.sys.pf), 'psi'), 'boost'],
      ['Yağ miktarı en az %40', e => e.oilQ >= 40, e => '%' + f0(e.oilQ), null], ['Yağ en az −20 °C', e => e.oilT >= -20, e => u(f0(e.oilT), '°C'), 'oilH'], ['Yangın kolu yerinde', e => !e.fireHandle, null, 'fire'], ['Gaz rölantide', e => e.tla < 1, e => '%' + f0(e.tla), 'tla'], ['FADEC A ya da B kanalında', e => e.s.fadec > 0 && e.sys.chan > 0, e => ['elle', 'A', 'B'][e.sys.chan], 'fadec'], ['Kip normal', e => e.s.mode === 0, e => ['normal', 'kuru', 'ıslak'][e.s.mode], 'mode'], ['Yakıt kolu kapalı', e => !e.fuelLever, null, 'fuel'],
      ['Yanmamış yakıt yok', e => e.sys.pool < .02, e => u(f0(e.sys.pool * 1000), 'g'), 'mode'], ['Marş havası en az 30 psi', e => e.sys.pa >= 30, e => u(f0(e.sys.pa), 'psi'), 'air']]],
    ['run', 'Çalıştırma', 'Yakıtı erken açmak sıcak çalıştırmaya yol açar.', [
      ['Ateşleyici A ya da B seçili', e => e.s.ign > 0 || idle(e), e => ['kapalı', 'A', 'B', 'A+B'][e.s.ign], 'ign'], ['Marş vanasını aç', e => e.starter || idle(e), e => '%' + f0(e.sys.sav * 100), 'starter'], ['Yağ basıncı yükseliyor', e => e.oilP > 3, e => u(f0(e.oilP), 'psi'), null], ['N2 %22’yi geçti', e => e.n2 >= .22, e => '%' + f1(e.n2 * 100), null], ['Yakıt kolunu aç', e => e.fuelLever, e => u(f0(e.a.ff), 'kg/h'), 'fuel'],
      ['15 saniye içinde alev tuttu', lit, null, 'ign'], [`EGT ${J.LIM.EGTstart} °C altında`, e => lit(e) && (e.n2 > .5 || e.egt < J.LIM.EGTstart), e => u(f0(e.egt), '°C'), null], ['N2 %57’ye ulaştı', e => e.n2 >= .565, e => '%' + f1(e.n2 * 100), null], ['Marş devreden çıktı', e => idle(e) && !e.starter, null, 'starter'], ['Ateşleme kapalı', e => idle(e) && !e.s.ign, null, 'ign'], ['Marş havası kapalı', e => idle(e) && !e.s.air, e => u(f0(e.sys.pa), 'psi'), 'air']]],
    ['pre', 'Güç öncesi', 'Gazı açmadan önce rölantide.', [
      ['Motor rölantide kararlı', idle, e => 'N2 %' + f1(e.n2 * 100), 'tla'], ['Yağ basıncı en az 20 psi', e => e.oilP >= 20, e => u(f0(e.oilP), 'psi'), null], ['Yağ ısındı (en az 40 °C)', e => e.oilT >= 40, e => u(f0(e.oilT), '°C'), null], ['Titreşim 3’ün altında', e => idle(e) && e.vib < 3, e => f1(e.vib), null], ['Yağda talaş yok', e => !e.sys.chip, e => f0(e.sys.chip), null], ['Fanda buz yok', e => e.sys.ice < .1, e => '%' + f0(e.sys.ice * 100), 'ai'],
      ['Ters itki kapalı', e => e.rev < .02, null, 'rev'], ['Yakıt filtresi temiz', e => !e.f.filter, e => u(f1(e.sys.dpF), 'psid'), null], ['Hücre fanı çalışıyor', e => e.s.vent && dc(e), e => sg(e.sys.cellT, 0) + ' °C', 'vent'], ['Otomatik koruma kurulu', e => e.s.guard, null, 'guard']]],
    ['off', 'Kapatma', 'Sıcak diski soğutmadan durdurmak uç boşluğunu kapatabilir.', [
      ['Gaz rölantide', e => e.tla < 1, e => '%' + f0(e.tla), 'tla'], ['Jeneratör ayrık', e => !e.s.gen, e => u(f0(e.sys.kw), 'kW'), 'gen'], ['Hidrolik kapalı', e => !e.s.hyd, e => u(f0(e.sys.hydP), 'psi'), 'hyd'], ['Kabin havası kapalı', e => !e.s.bleed, null, 'bleed'], [`Türbin diski ${P.COOL} °C altında`, e => e.sys.disk < P.COOL, e => u(f0(e.sys.disk), '°C'), null], ['Yakıt kolu kapalı', e => !e.fuelLever, null, 'fuel'], ['N2 %5’in altında', stopped, e => '%' + f1(e.n2 * 100), null], ['Besleme pompası kapalı', e => !e.s.boost, e => u(f0(e.sys.pf), 'psi'), 'boost'], ['Ana yakıt vanası kapalı', e => e.sys.lpvPos < .05, e => '%' + f0(e.sys.lpvPos * 100), 'lpv']]]
  ];

  /* hedeflerin dar sütun adları ve hangi ayardan başlanacağı */
  const SHORT = { Fc: 'İtki, kN', sfcc: 'SFC, g/kN·s', egtc: 'EGT, °C', tMetal: 'Metal, °C', accel: 'Hızlanma, s', smMin: 'Surge payı, %', vibMax: 'Titreşim, ips' };
  const START = [['Fc', 'itki', 'itki sınıfını artırın'], ['egtc', 'EGT', 'HPT montaj boşluğunu daraltın'], ['sfcc', 'SFC', 'HPT montaj boşluğunu daraltın'], ['tMetal', 'metal sıcaklığı', 'soğutma havasını artırın'], ['accel', 'hızlanma', 'yakıt şeridini yükseltin'], ['smMin', 'surge payı', 'VSV’yi artı yöne kaydırın']];
  const TESTS = { perf: 'Güç eğrisi', accel: 'Hızlanma', vib: 'Titreşim taraması' }, MAT = ['Yönlü katılaşmış', 'Tek kristal'], EFF = { perf: 'yedi güç noktası, yaklaşık 2 dakika', accel: 'rölantiden tam gaza', vib: 'gaz 70 saniyede açılır' };

  /* uçakta aynı kumandaların masadaki adları */
  const onPlane = () => document.body.classList.contains('plane'), PLANE = { 'Ana güç verildi': 'APU gücü verildi', 'Marş havası en az 30 psi': 'APU havası en az 30 psi', 'Marş havası kapalı': 'APU havası kapalı', 'Yer kompresörü': 'APU kompresörü', 'Yer gücü': 'APU gücü' }, label = t => onPlane() && PLANE[t] || t;

  class Bench {
    constructor(o) { Object.assign(this, { prog: o.prog, e: o.e, flash: o.flash || (() => { }), log: o.log || (() => { }), setTab: o.setTab || (() => { }) }); this.v = {}; this.tab = null; }
    mount(p) { for (const k of ['sys', 'proc', 'test', 'design']) if (p[k]) { this.v[k] = new View(p[k]); this['_' + k](this.v[k]); } }
    ui(tab) { const open = this.tab !== tab, v = this.v[tab]; this.tab = tab; if (!v) return; if (open && v.open) v.open(); v.run(); }

    /* ortak parçalar */
    seg(v, L, label, pick) { const g = h('div.seg', { role: 'group', 'aria-label': label }); L.forEach(([k, n]) => { const b = h('button', { type: 'button', text: n, on: () => pick(k) }); g.append(b); v.attr(b, 'aria-pressed', () => String(v.sel === k)); }); return g; }
    slider(v, o) {
      const id = 'bn-' + o.id, out = h('output.n', { for: id }), inp = h('input', { type: 'range', id, min: String(o.min), max: String(o.max), step: String(o.step) }); inp.oninput = () => { o.set(+inp.value); v.run(); };
      v.text(out, () => o.fmt(o.get())); v.add(o.get, x => { if (+inp.value !== x) inp.value = x; }); return h('div.sld', null, h('div.sh', null, h('label', { for: id, text: o.name }), out), inp);
    }
    /* Çalışan programın durumu; çalışmıyorsa son sonuç */
    progBox(v) {
      const p = this.prog, t = h('b'), x = h('p'), bar = h('progress', { max: 1 }), c = h('button', { type: 'button', text: 'İptal', on: () => { p.stop(); v.run(); } }), box = h('div.pb', null, h('div.ph', null, t, c), bar, x); v.attr(box, 'aria-live', () => p.status ? 'off' : 'polite');
      v.text(t, () => { const s = p.status || p.last; return s ? s.title : ''; }); v.text(x, () => { const s = p.status || p.last; return s ? s.text : ''; }); v.prop(bar, 'value', () => { const s = p.status; return s ? Math.round(s.p * 200) / 200 : 0; }); v.prop(bar, 'hidden', () => !p.status); v.prop(c, 'hidden', () => !p.status); v.prop(box, 'hidden', () => !p.status && !p.last); v.cls(box, 'pb', () => p.status ? 'run' : p.last && !p.last.ok ? 'bad' : ''); return box;
    }
    runBtn(v, name, label) { const p = this.prog, b = h('button', { type: 'button', text: label || P.TITLES[name], on: () => { p.run(name); v.run(); } }); v.prop(b, 'disabled', () => !!p.status && !(name === 'stop' && p.status.name !== 'stop')); return b; }
    /* Tablo gövdesi yalnız imza değişince yeniden kurulur; odak silinen satırdaysa komşusuna geçer */
    rows(v, body, sig, build) {
      v.add(sig, () => { const a = document.activeElement, i = body.contains(a) ? [...body.querySelectorAll('button')].indexOf(a) : -1; body.replaceChildren(...build()); if (i >= 0) { const B = body.querySelectorAll('button'); if (B.length) B[Math.min(i, B.length - 1)].focus({ preventScroll: true }); } });
    }

    /* ---------- Sistem ---------- */
    _sys(v) {
      const e = this.e; v.sel = 'fuel'; v.el.append(this.seg(v, CIRC, 'Sistem seçimi', k => { v.sel = k; v.run(); }));
      for (const [id, , groups] of CIRC) {
        const box = h('div.ci'); v.prop(box, 'hidden', () => v.sel !== id); v.el.append(box); const sub = new View(h('div')); v.b.push(() => { if (v.sel === id) sub.run(); });
        for (const [title, L] of groups) {
          if (title) box.append(h('h2', { text: title })); const list = h('ul.pipe'); let up = () => ''; L.forEach((o, i) => { const row = this.node(sub, o, up, i < L.length - 1, i === 0); if (!o.br) up = o.out; list.append(row); }); box.append(list);
          if (title === 'Marş havası') box.append(this.slider(sub, { id: 'air', name: 'Marş havası basınç ayarı', min: 20, max: 50, step: 1, get: () => e.s.airSet, set: x => { e.s.airSet = x; }, fmt: x => u(f0(x), 'psi') }));
        }
        if (id === 'elec') box.append(this.slider(sub, { id: 'gen', name: 'Jeneratör yükü', min: 0, max: 90, step: 5, get: () => e.s.genKW, set: x => { e.s.genKW = x; }, fmt: x => u(f0(x), 'kW') }), h('p.mut', { text: 'Yük motordan güç çeker; bedeli en çok rölantide görülür.' }));
      }
      v.el.append(h('p.mut.key', null, h('i.lk.ok'), 'basınçlı ', h('i.lk.fl'), 'akış var ', h('i.lk'), 'boş ', h('i.lk.bad'), 'arıza. Çerçeveli simgeye basınca açılır ya da kapanır.'));
    }
    node(v, o, up, more, first) {
      const e = this.e, svg = `<svg viewBox="0 0 36 36" aria-hidden="true">${SYM[o.sym || o.s]}</svg>`, U = h('i'), D = h('i'), B = h('i'), w = h('span'), val = h('span.vl.n');
      const sy = o.tap ? h('button', { type: 'button', 'aria-label': o.n, html: svg, on: () => { o.tap(e, this.log); if (this.prog.manual) this.prog.manual(o.k); v.run(); } }) : h('span', { html: svg });
      v.cls(sy, 'sy', () => (o.st(e)[1] || '') + (o.pos && !(o.pos(e) > .05) ? ' cl' : '')); if (o.tap) v.attr(sy, 'aria-pressed', () => String(!!o.on(e)));
      v.cls(U, 'u', () => first ? 'no' : up(e)); v.cls(D, 'd', () => more ? (o.br ? up : o.out)(e) : 'no'); if (o.br) v.cls(B, 'b', () => o.out(e));
      v.text(w, () => o.st(e)[0]); v.cls(w, 'w0', () => o.st(e)[1]); v.text(val, () => o.v(e)); const nm = h('b'); v.text(nm, () => label(o.n)); if (o.tap) v.attr(sy, 'aria-label', () => label(o.n)); return h('li.nd' + (o.br ? '.br' : '') + (o.cell ? '.cellonly' : ''), null, h('div.rl', null, U, D, o.br ? B : null, sy), h('div.tx', null, nm, w), val);
    }

    /* ---------- İşlem ---------- */
    phase() { const e = this.e, s = this.prog.status; if (s) return { start: e.n2 < .03 && !e.starter ? 'prep' : 'run', motor: 'prep', stop: 'off' }[s.name] || 'pre'; if (e.starter || e.fuelLever && e.n2 < .56) return 'run'; if (lit(e)) return 'pre'; if (e.n2 > .05) return 'off'; return e.permit().length || LISTS[0][3].some(x => !x[1](e)) ? 'prep' : 'run'; }
    _proc(v) {
      const e = this.e; v.sel = 'prep'; let last = null; const pick = () => { const p = this.phase(); if (p !== last) { last = v.sel = p; } }; v.open = pick; v.b.push(() => { if (this.prog.status) pick(); });
      const T = h('b'), why = h('span'), per = h('div.permit', { role: 'status' }, T, why); v.add(() => e.fuelLever || lit(e) ? 'x' : e.permit().map(label).join('\n'), s => { const run = s === 'x', ok = !s; per.className = 'permit' + (run ? '' : ok ? ' ok' : ' amb'); T.textContent = run ? (lit(e) ? 'Motor çalışıyor' : 'Yakıt kolu açık') : ok ? 'Marş izni var' : 'Marş izni yok'; why.textContent = run || ok ? '' : s.split('\n').join(', '); why.hidden = run || ok; });
      v.el.append(per, this.seg(v, LISTS, 'İşlem listesi', k => { v.sel = k; v.run(); }));
      for (const [id, , note, L] of LISTS) {
        const ol = h('ol.ck'), n = h('span.n'), box = h('div', null, h('p.mut', null, note + ' ', n), ol); v.prop(box, 'hidden', () => v.sel !== id); v.el.append(box); const sub = new View(h('div')); v.b.push(() => { if (v.sel === id) sub.run(); }); sub.text(n, () => { const Q = onPlane() ? L.filter(x => x[3] !== 'vent') : L; return `${Q.filter(x => x[1](e)).length}/${Q.length}`; });
        for (const [t, ok, val, key] of L) { const m = h('i', { 'aria-hidden': 'true' }), sr = h('span.sr'), b = h(key ? 'button' : 'div', key ? { type: 'button', on: () => this.flash(key) } : null, m, h('span.t'), val ? h('span.vl.n') : null, sr); sub.text(b.querySelector('.t'), () => label(t)); if (val) sub.text(b.querySelector('.vl'), () => val(e)); sub.cls(b, 'cr', () => ok(e) ? 'ok' : ''); sub.text(m, () => ok(e) ? '✓' : ''); sub.text(sr, () => ok(e) ? ' tamam' : ' bekliyor'); ol.append(h('li' + (key === 'vent' ? '.cellonly' : ''), null, b)); }
      }
      v.el.append(h('p.mut', { text: 'Satıra basınca ilgili kumanda yanıp söner.' }), h('h2', { text: 'Otomatik programlar' }), h('div.btns', null, this.runBtn(v, 'start', 'Otomatik çalıştır'), this.runBtn(v, 'stop', 'Soğutup durdur'), this.runBtn(v, 'motor')), this.progBox(v));
    }

    /* ---------- Test ---------- */
    _test(v) {
      const p = this.prog, T = J.TARGETS, tb = h('tbody'); v.el.append(h('h2', null, 'Hedefler ', h('span.mut')), h('table.tg', null, h('thead', null, h('tr', null, ...['Hedef', 'İstenen', 'Ölçülen', 'Durum'].map(x => h('th', { scope: 'col', text: x })))), tb));
      v.text(v.el.querySelector('h2 span'), () => `yapı ${p.cur.no}, ${p.hits(p.cur)}/${T.length} tuttu`);
      for (const t of T) {
        const m = h('td.n'), s = h('td'), val = () => p.cur.r[t.k]; tb.append(h('tr', null, h('td', null, t.name + ' ', h('small', { text: t.unit })), h('td.n', { text: (t.op === '>=' ? '≥ ' : '≤ ') + fd(t.val, t.dec) }), m, s)); v.text(m, () => val() == null ? '–' : fd(val(), t.dec));
        v.text(s, () => { const ok = p.met(t); if (ok === null) return TESTS[t.test] + ' gerekli'; if (ok) return '✓ tuttu'; return val() == null ? 'ulaşamadı' : `${sg(val() - t.val, t.dec)} tutmadı`; }); v.cls(s, 'st', () => { const ok = p.met(t); return ok === null ? '' : ok ? 'ok' : 'bad'; });
      }
      const B = h('div.tests'); for (const k in TESTS) { const b = this.runBtn(v, k, TESTS[k]); b.append(h('small', { text: EFF[k] })); B.append(b); } v.el.append(h('h2', { text: 'Testler' }), B, this.progBox(v));
      const [recBox, crec] = this.clip(), [ptBox, cpt] = this.clip(), [repBox, crep] = this.clip();
      const rec = h('button', { type: 'button', on: () => { p.toggleRec(); v.run(); } }), cp = h('button', { type: 'button', text: 'Kaydı kopyala (CSV)', on: () => crec(p.csv('rec'), 'Kayıt') }); v.text(rec, () => p.rec ? `Kaydı bitir (${f0(p.rows.length / 10)} s)` : 'Kayıt başlat'); v.attr(rec, 'aria-pressed', () => String(p.rec)); v.prop(cp, 'disabled', () => !p.rows.length);
      const pt = h('button', { type: 'button', text: 'Nokta al', on: () => { p.record(); v.run(); } }), cpp = h('button', { type: 'button', text: 'Noktaları kopyala (CSV)', on: () => cpt(p.csv('points'), 'Ölçüm noktaları') }); v.prop(pt, 'disabled', () => !p.running); v.prop(cpp, 'disabled', () => !p.builds.some(b => b.points.length));
      const body = h('tbody'), H = ['No', 'Yapı', 'Gaz %', 'N1 %', 'İtki kN', 'SFC g/kN·s', 'EGT °C', 'Yakıt kg/h', 'OPR', 'HPC payı %', 'Metal °C', 'Titreşim', 'Durum', ''], wrap = h('div.scroll', { tabindex: '0', role: 'region', 'aria-label': 'Ölçüm noktaları' }, h('table.pts', null, h('thead', null, h('tr', null, ...H.map(x => h('th', { scope: 'col', text: x })))), body)), none = h('p.mut', { text: 'Henüz nokta yok. Motor çalışırken “Nokta al” ya da güç eğrisi kullanın.' });
      const all = () => p.builds.flatMap(b => b.points), sig = () => p.cur.no + ':' + all().map(q => q.id).join(); v.prop(wrap, 'hidden', () => !all().length); v.prop(none, 'hidden', () => !!all().length);
      this.rows(v, body, sig, () => all().reverse().map(q => h('tr' + (q.build === p.cur.no ? '' : '.old'), null, ...[f0(q.id), 'Y' + q.build, f0(q.tla), fd(q.n1c, 1), fd(q.Fc, 1), q.sfcc > 0 && q.sfcc < 500 ? fd(q.sfcc, 2) : '–', fd(q.egtc, 0), fd(q.ffc, 0), fd(q.opr, 1), fd(q.smH, 1), fd(q.tMetal, 0), fd(q.vib, 1)].map(x => h('td.n', { text: x })), h('td', { text: q.stable ? 'kararlı' : 'kararsız' }), h('td', null, h('button.x', { type: 'button', text: 'Sil', 'aria-label': `Nokta ${q.id} sil`, on: () => { p.removePoint(q.id); v.run(); } })))));
      v.el.append(h('h2', { text: 'Kayıt' }), h('div.btns', null, rec, cp), recBox, h('h2', { text: 'Ölçüm noktaları' }), h('p.mut', { text: 'N1, itki, SFC, EGT ve yakıt ISA deniz seviyesine düzeltilmiştir.' }), h('div.btns', null, pt, cpp), ptBox, none, wrap,
        h('h2', { text: 'Test raporu' }), h('p.mut', { text: 'Etkin yapının ayarları, hedefleri, ölçüm noktaları, fan dengesi ve önceki yapıdan farkları; düz metin.' }), h('div.btns', null, h('button', { type: 'button', text: 'Raporu kopyala', on: () => crep(p.report(), 'Rapor') })), repBox);
    }
    /* Panoya kopyalama: [ileti kutusu, kopyala(metin, ad)]; izin yoksa metni seçili olarak gösterir */
    clip() {
      const m = h('p.mut', { role: 'status', hidden: true }), ta = h('textarea', { rows: '8', readOnly: true, hidden: true, wrap: 'off', 'aria-label': 'Kopyalanacak metin' }), say = x => { m.hidden = false; m.textContent = x; };
      const show = t => { ta.hidden = false; ta.value = t; ta.focus(); ta.select(); say('Tarayıcı panoya izin vermedi. Metin seçili: Ctrl+C ile kopyalayın.'); };
      return [h('div', null, m, ta), (t, name) => { try { navigator.clipboard.writeText(t).then(() => { ta.hidden = true; say(`${name} panoya kopyalandı (${f0(t.split('\r\n').length - 1)} satır).`); }, () => show(t)); } catch (x) { show(t); } }];
    }

    /* Ön hesap ve etki tablosu. draft() taslağı verir; dönen işlev son ön hesabı (yoksa null) verir. */
    precheck(v, draft) {
      const p = this.prog, T = J.TARGETS; let pred = null, eff = null, tm = 0; const key = () => JSON.stringify([p.fit(draft()), p.cur.trim]), fresh = x => x && x.key === key();
      const pr = h('progress', { max: 1 }), tb = h('tbody'), tab = h('table.tg.pre', null, h('thead', null, h('tr', null, ...['Hedef', 'İstenen', 'Ölçülen', 'Ön hesap', 'Sonuç'].map(x => h('th', { scope: 'col', text: x })))), tb);
      for (const t of T) {
        const m = h('td.n'), c = h('td.n'), s = h('td'), val = () => pred.r[t.k]; tb.append(h('tr', null, h('td', { text: SHORT[t.k] }), h('td.n', { text: (t.op === '>=' ? '≥ ' : '≤ ') + fd(t.val, t.dec) }), m, c, s)); v.text(m, () => p.cur.r[t.k] == null ? p.met(t) === false ? 'surge' : '–' : fd(p.cur.r[t.k], t.dec));
        v.text(c, () => !pred ? '…' : val() == null ? 'surge' : fd(val(), t.dec)); v.text(s, () => !pred ? '' : p.judge(t, val()) ? '✓ tutar' : val() == null ? 'tutmaz' : `${sg(val() - t.val, t.dec)} tutmaz`); v.cls(s, 'st', () => !pred ? '' : p.judge(t, val()) ? 'ok' : 'bad');
      }
      v.cls(tab, 'tg pre', () => pred && !fresh(pred) ? 'stale' : ''); v.cls(pr, 'pr', () => fresh(pred) ? 'off' : ''); v.prop(pr, 'value', () => { const j = p.job('predict'); return j ? Math.round(j.p * 100) / 100 : 0; });
      /* taslak değişince iki hesap da iptal; sürgü durunca yenisi başlar */
      v.add(key, k => { p.cancel('predict'); p.cancel('effects'); clearTimeout(tm); tm = setTimeout(() => p.predict(draft(), null, r => { if (r) { pred = { key: k, r }; v.run(); } }), pred ? 250 : 0); });
      const body = h('tbody'), wrap = h('div.scroll', { tabindex: '0', role: 'region', 'aria-label': 'Ayarların hedeflere etkisi', hidden: true }, h('table.fx', null, h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Ayar, bir adım artış' }), ...T.map(t => h('th', { scope: 'col' }, SHORT[t.k], h('small', { text: t.op === '>=' ? 'artmalı' : 'azalmalı' }))))), body));
      const run = h('button', { type: 'button', text: 'Etkileri hesapla', on: () => { const k = key(); p.effects(draft(), null, r => { if (r) { eff = { key: k, r }; if (!fresh(pred)) pred = { key: k, r: r.base }; } v.run(); }); v.run(); } }), stop = h('button', { type: 'button', text: 'İptal', on: () => { p.cancel('effects'); v.run(); } }), ep = h('progress', { max: 1 }), et = h('p.mut'), job = () => p.job('effects');
      v.prop(run, 'disabled', () => !!job()); v.prop(stop, 'hidden', () => !job()); v.cls(ep, 'pr', () => job() ? '' : 'off'); v.prop(ep, 'value', () => job() ? Math.round(job().p * 100) / 100 : 0); v.prop(wrap, 'hidden', () => !eff); v.cls(wrap, 'scroll', () => eff && !fresh(eff) ? 'stale' : '');
      v.text(et, () => job() ? `Etkiler hesaplanıyor: %${f0(job().p * 100)}` : !eff ? 'Her ayarı tek başına bir adım artırıp yedi hedefteki değişimi hesaplar.' : fresh(eff) ? 'Yeşil iyi yönde, kırmızı kötü yönde, gri önemsiz değişimdir. İyi yön sütun başlığında yazar.' : 'Taslak değişti; tablo önceki taslağa ait.');
      this.rows(v, body, () => eff, () => !eff ? [] : eff.r.rows.map(x => { const f = J.CFG.find(c => c.k === x.k); return h('tr', null, h('th', { scope: 'row' }, f.name, h('small.n', { text: f.k === 'mat' ? 'tek kristale geçiş' : `+${fd(f.step, f.dec)}${f.unit ? ' ' + f.unit : ''}` })), ...T.map(t => { const q = x.d[t.k], D = t.dec + 1; if (q == null) return h('td.n.bad', { text: 'surge' }); const nil = Math.abs(q) < .5 * 10 ** -D, big = Math.abs(q) >= t.val * 5e-4 && !nil; return h('td.n' + (big ? (q > 0) === (t.op === '>=') ? '.ok' : '.bad' : ''), { text: nil ? '0' : sg(q, D) }); })); }));
      const rub = h('p.warn', { text: 'Ani gazda türbin kanat uçları gövdeye sürtüyor: boşluk kalıcı büyür, EGT ve SFC sonradan kötüleşir. Montaj boşluğunu artırın ya da yakıt şeridini düşürün.' }); v.prop(rub, 'hidden', () => !(pred && pred.r.rub));
      v.el.append(h('h2', { text: 'Ön hesap' }), h('p.mut', { text: 'Taslak, donanım kesilmeden motor modeliyle hesaplanır (ISA deniz seviyesi, takılı denge ağırlığı). Bu bir hesaptır; doğrulama, yapı kurulduktan sonra testle yapılır.' }), pr, tab, rub, h('h2', { text: 'Ayarların etkisi' }), et, h('div.btns', null, run, stop), ep, wrap);
      return () => pred && pred.r;
    }

    /* ---------- Tasarım ---------- */
    _design(v) {
      const p = this.prog, e = this.e; let d = { ...p.cur.cfg }, no = p.cur; v.b.push(() => { if (no !== p.cur) { no = p.cur; d = { ...p.cur.cfg }; w = { ...p.cur.trim }; } });
      const box = h('div'), hint = h('p'); v.el.append(h('h2', null, 'Tasarım ayarları ', h('span.mut')), hint, box); v.text(v.el.querySelector('h2 span'), () => `yapı ${p.cur.no}, ${f0(p.cur.days)}. gün`);
      for (const f of J.CFG) {
        const diff = () => Math.abs(d[f.k] - p.cur.cfg[f.k]) > 1e-6;
        if (f.k === 'mat') { const g = h('div.seg', { role: 'group', 'aria-label': f.name }); MAT.forEach((n, i) => { const b = h('button', { type: 'button', text: n, on: () => { d.mat = i; v.run(); } }); v.attr(b, 'aria-pressed', () => String(d.mat === i)); g.append(b); }); const q = h('small'); v.text(q, () => diff() ? ' değişecek' : ''); box.append(h('div.cf', null, h('div.sh', null, h('b', null, f.name, q)), g, h('p.mut', { text: f.text.replace(/^0 [^.]*\. /, '') }))); continue; }
        const s = this.slider(v, { id: 'c-' + f.k, name: f.name, min: f.min, max: f.max, step: f.step, get: () => d[f.k], set: x => { d[f.k] = x; }, fmt: x => fd(x, f.dec) + (f.unit ? ' ' + f.unit : '') }), q = h('small.n'); s.querySelector('output').after(q); v.text(q, () => diff() ? `${sg(d[f.k] - p.cur.cfg[f.k], f.dec)}` : ''); s.append(h('p.mut', { text: f.text })); s.classList.add('cf'); box.append(s);
      }
      hint.append(h('b', { text: 'Nereden başlamalı: ' }), h('span')); const ask = this.precheck(v, () => d); v.text(hint.querySelector('span'), () => {
        const g = ask(), bad = k => !p.judge(J.TARGETS.find(t => t.k === k), g[k]); if (!g) return 'ön hesap sürüyor; tutmayan hedeflere göre öneri burada çıkar.'; const by = new Map(), vib = bad('vibMax'); for (const [k, what, how] of START) if (bad(k)) by.set(how, [...(by.get(how) || []), what]); const L = [...by].map(([how, w]) => `${w.join(' ve ')} için ${how}`);
        return (L.length ? L.join(', ') + '. ' : '') + (vib ? 'Titreşimi fan dengelemeyle düşürün; yeni yapı gerekmez.' : L.length ? 'Her ayarın bedelini “Etkileri hesapla” gösterir.' : 'ön hesapta bütün hedefler tutuyor. Yapıyı kurup testle doğrulayın.');
      });
      v.el.append(h('h2', { text: 'Yapıyı kur' })); const why = h('p.mut'), mk = h('button.go', { type: 'button', on: () => { if (p.newBuild(d)) { v.run(); why.textContent = `Yapı ${p.cur.no} kuruldu. Hedefler için testleri yineleyin.`; } } }), rs = h('button', { type: 'button', text: 'Taslağı sıfırla', on: () => { d = { ...p.cur.cfg }; v.run(); } }), n = () => p.changes(d).length;
      v.text(mk, () => n() ? `Yapıyı kur (${f0(p.daysFor(d))} gün)` : 'Yapıyı kur'); v.prop(mk, 'disabled', () => !n() || !p.still || !!p.status); v.prop(rs, 'disabled', () => !n());
      v.text(why, () => p.status ? 'Program çalışırken yapı değiştirilemez.' : !p.still ? `Motor dönüyor (N2 %${f0(e.n2 * 100)}). Yapıyı değiştirmek için motoru durdurun.` : n() ? `${n()} ayar değişecek; ölçümler yeni yapıda baştan alınır.` : 'Bir ayarı değiştirince yeni yapı kurulabilir.');
      v.el.append(h('div.btns', null, mk, rs), why, h('div.btns', null, h('button', { type: 'button', text: 'Test sekmesine git', on: () => this.setTab('test') })));

      /* fan dengeleme */
      let w = { ...p.cur.trim }, sol = null; const pol = h('div.pol'), txt = h('p.mut', { role: 'status' }), W = () => p.cur.bal, last = () => W()[W().length - 1];
      const g = h('input', { type: 'number', id: 'bn-g', min: '0', max: String(P.GMAX), step: String(P.GSTEP), inputmode: 'numeric' }), a = h('input', { type: 'number', id: 'bn-a', min: '0', max: '350', step: '10', inputmode: 'numeric' }); g.oninput = () => { w.g = clamp(+g.value || 0, 0, P.GMAX); v.run(); }; a.oninput = () => { w.deg = clamp(+a.value || 0, 0, 350); v.run(); }; v.add(() => w.g, x => { if (+g.value !== x) g.value = x; }); v.add(() => w.deg, x => { if (+a.value !== x) a.value = x; });
      const put = h('button', { type: 'button', text: 'Ağırlığı tak', on: () => { if (p.setTrim(w.g, w.deg)) w = { ...p.cur.trim }; v.run(); } }), calc = h('button', { type: 'button', text: 'Çözümü hesapla', on: () => { sol = p.solveTrim(); if (sol) { w = { g: sol.g, deg: sol.deg }; sol.key = W().length; } v.run(); } });
      v.prop(put, 'disabled', () => !p.still || !!p.status || (w.g === p.cur.trim.g && (w.deg === p.cur.trim.deg || !w.g))); v.prop(calc, 'disabled', () => !p.solveTrim());
      v.text(txt, () => {
        if (sol && sol.key === W().length && sol.g === w.g && sol.deg === w.deg && !(w.g === p.cur.trim.g && w.deg === p.cur.trim.deg)) return `Çözüm: ${f0(sol.g)} g, ${f0(sol.deg)}°. Beklenen artık titreşim ${fd(sol.res, 2)}. ${p.still ? 'Ağırlığı takıp taramayı yineleyin.' : 'Takmak için motoru durdurun.'}`;
        if (sol && sol.key === W().length && sol.g === p.cur.trim.g && sol.deg === p.cur.trim.deg) return `Takılı ağırlık en iyi çözüm; artık titreşim ${fd(sol.res, 2)}.`;
        if (!W().length) return 'Önce Test sekmesinden titreşim taraması yapın.'; if (last().g !== p.cur.trim.g || last().deg !== p.cur.trim.deg) return 'Yeni ağırlıkla titreşim taramasını yineleyin.'; if (!p.solveTrim()) return `Deneme ağırlığı takın (ör. 20 g, 0°) ve taramayı yineleyin.${p.still ? '' : ' Takmak için motoru durdurun.'}`; return p.still ? 'İki farklı ağırlıkla ölçüm var; çözüm hesaplanabilir.' : 'Çözüm hesaplanabilir; ağırlık takmak için motoru durdurun.';
      });
      v.add(() => JSON.stringify([W(), p.cur.trim, w]), () => { pol.innerHTML = polar(W(), p.cur.trim, w); });
      v.el.append(h('h2', { text: 'Fan dengeleme' }), h('p.mut', { text: 'Fan diskinde 36 delik var. Çizgiler N1 %90–100 arasındaki titreşimin genliğini ve fazını gösterir; dolu kare takılı ağırlık, boş kare taslaktır.' }), pol, h('div.two', null, h('div', null, h('label', { for: 'bn-g', text: 'Ağırlık (g)' }), g), h('div', null, h('label', { for: 'bn-a', text: 'Açı (°)' }), a)), h('div.btns', null, put, calc), txt);

      /* yapı geçmişi */
      const body = h('tbody'), H = ['No', 'Gün', 'Tutan hedef', 'İtki kN', 'SFC', 'EGT °C', 'İvme s', '']; v.el.append(h('h2', { text: 'Yapı geçmişi' }), h('div.scroll', { tabindex: '0', role: 'region', 'aria-label': 'Yapı geçmişi' }, h('table.pts', null, h('thead', null, h('tr', null, ...H.map(x => h('th', { scope: 'col', text: x })))), body)));
      this.rows(v, body, () => JSON.stringify(p.builds.map(b => [b.no, b.r, b.accel])), () => [...p.builds].reverse().map(b => h('tr' + (b === p.cur ? '' : '.old'), null, ...['Y' + b.no, f0(b.days), `${p.hits(b)}/${J.TARGETS.length}`, fd(b.r.Fc, 1), fd(b.r.sfcc, 2), fd(b.r.egtc, 0), b.accel && b.accel.t == null ? 'surge' : fd(b.r.accel, 1)].map(x => h('td.n', { text: x })), h('td', null, h('button.x', { type: 'button', text: 'Taslağa al', 'aria-label': `Yapı ${b.no} ayarlarını taslağa al`, on: () => { d = { ...b.cfg }; v.run(); this.log(`Yapı ${b.no} ayarları taslağa alındı`); v.el.scrollTo({ top: 0 }); } })))));
    }
  }

  /* Kutupsal çizim: 0° yukarıda, açı saat yönünde. Ağırlık çemberde, titreşim merkezden ok olarak. */
  function polar(bal, trim, draft) {
    const R = 100, xy = (r, d) => { const t = d * Math.PI / 180; return [(r * Math.sin(t)).toFixed(1), (-r * Math.cos(t)).toFixed(1)]; }, L = bal.slice(-4), mx = Math.max(.5, ...L.map(m => m.a)), k = 10 ** Math.floor(Math.log10(mx)), top = [1, 2, 5, 10].map(x => x * k).find(x => x >= mx * .999), S = 84 / top; let s = '';
    for (const r of [42, 84]) s += `<circle r="${r}" class="gr"/>`; s += '<path class="gr" d="M-84 0H84M0-84V84"/>'; for (let i = 0; i < 36; i++) { const [x, y] = xy(R, i * 10); s += `<circle cx="${x}" cy="${y}" r="2.2" class="ho"/>`; }
    for (const d of [0, 90, 180, 270]) { const [x, y] = xy(119, d); s += `<text x="${x}" y="${+y + 4.5}" text-anchor="middle">${d}°</text>`; } s += `<text x="3" y="-87">${fd(top, top < 1 ? 1 : 0)}</text>`;
    L.forEach((m, i) => { const c = i === L.length - 1 ? 'cu' : 'ol', [x, y] = xy(m.a * S, m.ph), t = xy(Math.min(78, m.a * S + 13), m.ph); s += `<path class="${c}" d="M0 0L${x} ${y}"/><circle class="${c}" cx="${x}" cy="${y}" r="4"/>`; if (L.length > 1) s += `<text x="${t[0]}" y="${+t[1] + 4.5}" text-anchor="middle" class="${c}">${i + 1}</text>`; });
    const sq = (w, c) => { if (!w.g) return; const [x, y] = xy(R, w.deg); s += `<rect class="${c}" x="${x - 6}" y="${y - 6}" width="12" height="12"/>`; }; sq(trim, 'wt'); if (draft.g !== trim.g || draft.deg !== trim.deg) sq(draft, 'dr');
    const rows = L.map((m, i) => `<tr><td>${i + 1}</td><td class="n">${m.g ? `${f0(m.g)} g, ${f0(m.deg)}°` : 'yok'}</td><td class="n">${fd(m.a, 2)}</td><td class="n">${f0(m.ph)}°</td></tr>`).join('');
    return `<svg viewBox="-134 -130 268 260" role="img" aria-label="Fan dengesi: ${L.length} ölçüm, takılı ağırlık ${f0(trim.g)} g ${f0(trim.deg)} derece">${s}</svg>${L.length ? `<table class="bl"><thead><tr><th>Ölçüm</th><th>Ağırlık</th><th>Titreşim</th><th>Faz</th></tr></thead><tbody>${rows}</tbody></table>` : ''}`;
  }
  window.JetBench = { Bench, h, View };
})();
