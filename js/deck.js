/* Kumanda paneli: ışıklı düğmeler, döner seçiciler, yuvarlak göstergeler, sayısal ekran.
   Işıklı düğmede üstteki yazı kumandanın adı, siyah pencere gerçek durumdur; ikisi uyuşmazsa pencere sarı yanar. */
(function () {
  'use strict';
  const { f0, f1 } = window.JetContent, clamp = JetPhysics.clamp;

  /* ---------- yuvarlak gösterge ---------- */
  const A0 = -130, A1 = 130, pol = (a, r) => { a = (a - 90) * Math.PI / 180; return [60 + r * Math.cos(a), 60 + r * Math.sin(a)]; };
  function gauge(o) {
    const an = v => A0 + (A1 - A0) * clamp((v - o.min) / (o.max - o.min), -.02, 1.03);
    const arc = (a, b, c, w, r) => { const [x, y] = pol(an(a), r), [X, Y] = pol(an(b), r); return `<path d="M${x} ${y}A${r} ${r} 0 ${an(b) - an(a) > 180 ? 1 : 0} 1 ${X} ${Y}" stroke="${c}" stroke-width="${w}" fill="none"/>`; };
    let t = ''; const n = Math.round((o.max - o.min) / o.step);
    for (let i = 0; i <= n * 4; i++) {
      const v = o.min + i * o.step / 4, M = i % 4 === 0, h = i % 2 === 0, [x, y] = pol(an(v), 52), [X, Y] = pol(an(v), M ? 43 : h ? 47 : 49.5);
      t += `<path d="M${x} ${y}L${X} ${Y}" stroke="#eef2f5" stroke-width="${M ? 1.7 : .8}"/>`;
      if (M && Math.abs(an(v)) < 116) { const [a, b] = pol(an(v), 34); t += `<text x="${a}" y="${b + 4}" font-size="12">${o.div ? v / o.div : v}</text>`; }
    }
    const [r0x, r0y] = pol(an(o.red), 54), [r1x, r1y] = pol(an(o.red), 41), s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 120 120'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', o.name);
    s.innerHTML = `<rect x=".5" y=".5" width="119" height="119" rx="5" fill="#0b0e11" stroke="#0a0e12"/><circle cx="60" cy="60" r="56" fill="#12161a" stroke="#38414b"/>
      ${o.yellow ? arc(o.yellow[0], o.yellow[1], '#f2b13a', 3.2, 53) : ''}${arc(...o.green, '#62d28c', 1.6, 53.6)}<g fill="#eef2f5" text-anchor="middle" font-weight="600">${t}</g><path d="M${r0x} ${r0y}L${r1x} ${r1y}" stroke="#ff4a35" stroke-width="3.2"/>
      <g class="b" ${o.bug ? '' : 'visibility="hidden"'}><path d="M60 5.5L56 -1.5H64Z" transform="translate(0 4)" fill="#c3ccd5" stroke="#0a0e12" stroke-width=".6"/></g>
      ${o.goal ? '<path class="go" fill="none" stroke="#79b4f5" stroke-width="5.5" stroke-linecap="butt" visibility="hidden"/>' : ''}<g class="n"><path d="M58.4 74L59.2 13L60.8 13L61.6 74Z" fill="#fff"/></g><circle cx="60" cy="60" r="6" fill="#3b444d"/><circle cx="60" cy="60" r="2" fill="#0b0e11"/>
      <rect x="33" y="76" width="54" height="19" rx="1.5" fill="#040506" stroke="#38414b" stroke-width=".8"/><text class="v" x="60" y="91" text-anchor="middle" fill="#fff" font-size="15"></text>
      <text x="60" y="109.5" text-anchor="middle" fill="#bcc6d0" font-size="12" font-weight="600">${o.name}</text>`;
    const N = s.querySelector('.n'), V = s.querySelector('.v'), B = s.querySelector('.b'), Q = s.querySelector('.go'); let cur = o.min, vel = 0, gk = null;
    return {
      el: s, /* hedef aralığı: ibrenin getirileceği mavi yay */ goal(a, b) { const k = a == null ? '' : a.toFixed(1) + b.toFixed(1); if (k === gk) return; gk = k; Q.setAttribute('visibility', k ? 'visible' : 'hidden'); if (k) { const [x, y] = pol(an(a), 49), [X, Y] = pol(an(b), 49); Q.setAttribute('d', `M${x} ${y}A49 49 0 0 1 ${X} ${Y}`); } },
      set(v, dt, bug, off) {
        const g = off ? o.min : v; for (let i = 0; i < 3; i++) { vel += (90 * (g - cur) - 17 * vel) * dt / 3; cur += vel * dt / 3; } if (!isFinite(cur)) { cur = g; vel = 0; }
        N.setAttribute('transform', `rotate(${an(cur).toFixed(2)} 60 60)`); if (o.bug) { B.setAttribute('visibility', off || bug == null ? 'hidden' : 'visible'); if (bug != null) B.setAttribute('transform', `rotate(${an(bug).toFixed(1)} 60 60)`); }
        const x = off ? '–––' : o.fmt(v); if (V.textContent !== x) V.textContent = x; V.setAttribute('fill', off ? '#626e7a' : v > o.red ? '#ff705c' : o.yellow && v > o.yellow[0] ? '#f2b13a' : '#fff');
      }
    };
  }
  const GAUGES = [
    { name: 'N1 %', min: 0, max: 120, step: 20, green: [20, 104], red: 104, bug: 1, goal: 1, fmt: f1 },
    { name: 'EGT °C', min: 0, max: 1200, step: 200, green: [300, 895], yellow: [895, 950], red: 950, bug: 1, fmt: f0 },
    { name: 'N2 %', min: 0, max: 120, step: 20, green: [58, 105], red: 105, bug: 1, fmt: f1 },
    { name: 'Yakıt t/h', min: 0, max: 6000, step: 1000, div: 1000, green: [300, 4800], red: 5400, fmt: v => (v / 1000).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }];

  /* ---------- sayısal ekran: [ad, birim, değer, biçim, çubuk {min,max,lo,hi}] ---------- */
  const NUM = [
    ['Yağ basıncı', 'psi', e => e.oilP, f0, { max: 80, lo: 13, when: e => e.n2 > .5 }], ['Yakıt girişi', 'psi', e => e.sys.pf, f0, { max: 50, lo: 8, when: e => e.fuelLever }],
    ['Yağ sıcaklığı', '°C', e => e.oilT, f0, { max: 180, hi: 155 }], ['Manifold', 'psi', e => e.sys.pfm, f0],
    ['Titreşim', '', e => e.vib, f1, { max: 8, hi: 4 }], ['Marş havası', 'psi', e => e.sys.pa, f0, { max: 50 }],
    ['Surge payı', '%', e => e.n2 > .3 ? e.a.smH : null, f1, { max: 30, lo: 5, when: e => e.n2 > .5 }], ['P3', 'bar', e => e.P3 / 1e5, f1],
    ['EGT payı', '°C', e => (e.n2 < .5 && e.starter ? 725 : 950) - e.egt, f0, { max: 700, lo: 0, when: e => e.flame > .1 }], ['VSV açısı', '°', e => e.a.vsv, f0],
    ['Türbin diski', '°C', e => e.sys.disk, f0, { max: 900 }], ['VBV açıklığı', '%', e => e.vbv * 100, f0]];

  /* ---------- kumandalar ---------- */
  const on = (v, a, b) => v ? [a || 'AÇIK', 'ok'] : [b || 'KAPALI', ''], run = e => e.n2 > .5 && e.flame > .5;
  const tog = k => ({ get: e => e.s[k], tap: e => { e.s[k] = !e.s[k]; } });
  const kw = (v, u) => f0(v) + ' ' + u;
  const GROUPS = [
    ['Hücre', [
      { k: 'power', n: 'Ana güç', ...tog('power'), st: e => on(e.s.power), h: 'Yer elektriği: ölçüm, vanalar, ateşleyiciler ve FADEC beslemesi' },
      { k: 'vent', n: 'Hücre fanı', ...tog('vent'), st: e => e.s.vent && !e.sys.v28 ? ['GÜÇ YOK', 'amb'] : on(e.s.vent), h: 'Hücre havalandırması: kapalıyken motorun emdiği hava ısınır' },
      { k: 'lpv', n: 'Yakıt vanası', ...tog('lpv'), st: e => { const p = e.sys.lpvPos; return p > .98 ? ['AÇIK', e.s.lpv ? 'ok' : 'amb'] : p < .02 ? ['KAPALI', e.s.lpv ? 'amb' : ''] : ['GEÇİŞ', 'amb']; }, h: 'Ana yakıt vanası: depo ile motor arasında' },
      { k: 'boost', n: 'Besleme pompası', ...tog('boost'), st: e => !e.s.boost ? on(false) : e.sys.pf > 15 ? ['BASINÇ', 'ok'] : ['DÜŞÜK', 'amb'], h: 'Yakıtı yüksek basınç pompasına iter; yüksek irtifada şart' },
      { k: 'air', n: 'Marş havası', ...tog('air'), st: e => !e.s.air ? on(false) : e.sys.pa > 25 ? ['HAZIR', 'ok'] : ['DÜŞÜK', 'amb'], h: 'Yer kompresöründen gelen basınçlı hava' }]],
    ['Çalıştırma', [
      { k: 'mode', n: 'Kip', pos: ['NORMAL', 'KURU', 'ISLAK'], get: e => e.s.mode, set: (e, v) => { e.s.mode = v; }, h: 'Kuru: yakıtsız çevirme. Islak: ateşlemesiz yakıt akışı denemesi' },
      { k: 'starter', n: 'Marş vanası', get: e => e.starter, tap: e => { e.starter = !e.starter; }, st: (e, p) => e.starter ? e.sys.sav > .5 && e.sys.pa > 8 ? ['ÇEVİRİR', 'cy'] : ['HAVA YOK', 'amb'] : run(e) ? on(false) : !(e.sys.v28 > 18) ? ['GÜÇ YOK', ''] : p.length ? ['İZİN YOK', 'amb'] : ['HAZIR', 'ok'], h: 'Marş havasını marş motoruna verir' },
      { k: 'ign', n: 'Ateşleme', pos: ['KAPALI', 'A', 'B', 'A+B'], get: e => e.s.ign, set: (e, v) => { e.s.ign = v; }, h: 'İki bağımsız ateşleyici' },
      { k: 'fuel', n: 'Yakıt kolu', get: e => e.fuelLever, tap: (e, x) => { e.fuelLever = !e.fuelLever; x.log(e.fuelLever ? 'Yakıt kolu açıldı' : 'Yakıt kolu kapatıldı'); }, st: e => !e.fuelLever ? ['KESİK', ''] : e.flame > .5 ? ['AÇIK', 'ok'] : ['ALEV YOK', 'amb'], h: 'Motorun yüksek basınç kesme vanası' }]],
    ['Denetim', [
      { k: 'fadec', n: 'FADEC', pos: ['ELLE', 'A', 'B'], get: e => e.s.fadec, set: (e, v, x) => { e.s.fadec = v; x.log(v ? `FADEC kanalı ${'AB'[v - 1]} seçildi` : 'FADEC devreden çıkarıldı: yakıt elle'); }, bad: e => e.s.fadec ? (e.sys.v28 > 18 || e.n2 > .12) && e.sys.chan !== e.s.fadec : true, h: 'A ve B kanalı; ELLE konumunda sınır koruması yoktur' },
      { k: 'idle', n: 'Rölanti', pos: ['YER', 'UÇUŞ'], get: e => e.s.idle, set: (e, v) => { e.s.idle = v; }, h: 'Uçuş rölantisi daha yüksektir, hızlanma kısalır' },
      { k: 'guard', n: 'Koruma', ...tog('guard'), st: e => e.sys.trip ? ['KESTİ', 'red'] : on(e.s.guard, 'KURULU'), h: 'Aşırı devir, sıcaklık, titreşim veya düşük yağ basıncında yakıtı kendisi keser' },
      { k: 'rev', n: 'Ters itki', get: e => e.reverser, tap: e => { e.reverser = !e.reverser; }, st: e => e.rev < .02 ? on(false) : e.rev > .98 ? ['AÇIK', 'amb'] : ['GEÇİŞ', 'amb'], h: 'Fan havasını öne saptırır' }]],
    ['Sistemler', [
      { k: 'gen', n: 'Jeneratör', ...tog('gen'), st: e => !e.s.gen ? on(false) : e.sys.kw > 0 ? [kw(e.sys.kw, 'kW'), 'ok'] : ['DEVİR YOK', 'amb'], h: 'Motordan elektrik gücü çeker; yükü Sistemler bölümünden ayarlanır' },
      { k: 'hyd', n: 'Hidrolik', ...tog('hyd'), st: e => !e.s.hyd ? on(false) : e.sys.hydP > 1500 ? [f0(e.sys.hydP), 'ok'] : ['DÜŞÜK', 'amb'], h: 'Hidrolik pompa yükü (psi)' },
      { k: 'bleed', n: 'Kabin havası', pos: ['KAPALI', 'DÜŞÜK', 'YÜKSEK'], get: e => e.s.bleed, set: (e, v) => { e.s.bleed = v; }, h: 'Kompresörden alınan hava: itki ve yakıt bedeli vardır' },
      { k: 'ai', n: 'Buz önleme', ...tog('ai'), st: e => e.sys.ice > .1 ? ['BUZ', 'amb'] : on(e.s.ai), h: 'Hava alığı dudağını kompresör havasıyla ısıtır' },
      { k: 'acc', n: 'Uç boşluğu', ...tog('acc'), st: e => e.s.acc ? ['OTO', e.sys.v28 > 18 ? 'ok' : ''] : on(false), h: 'Türbin gövdesini soğutarak kanat ucu boşluğunu küçültür' },
      { k: 'oilH', n: 'Yağ ısıtıcı', ...tog('oilH'), st: e => on(e.s.oilH), h: 'Soğukta marştan önce yağı ısıtır' }]],
    ['Acil', [
      { k: 'fire', n: 'Yangın kolu', c: 'r', get: e => e.fireHandle, tap: (e, x) => { e.fireHandle = !e.fireHandle; x.log(e.fireHandle ? 'Yangın kolu çekildi' : 'Yangın kolu yerine itildi'); }, st: e => e.f.fire ? ['YANGIN', 'red'] : e.fireHandle ? ['ÇEKİLDİ', 'amb'] : ['YERİNDE', ''], h: 'Yakıtı keser ve söndürücüyü kurar' },
      { k: 'bottle', n: 'Söndür', c: 'r', tap: (e, x) => x.bottle(), st: e => [e.bottles + ' TÜP', e.bottles ? '' : 'amb'], h: 'Bir söndürücü tüpü boşaltır; önce yangın kolu' },
      { k: 'estop', n: 'Acil dur', c: 'stop', tap: (e, x) => x.estop(), h: 'Yakıtı, marşı, ateşlemeyi ve tesis vanasını hemen kapatır' }]]];

  class Deck {
    /* x: {log, bottle, estop, manual} – manual: elle dokunuş bildirimi */
    constructor(e, x) {
      this.e = e; this.x = x; this.it = {}; const $ = id => document.getElementById(id), el = (t, c, s) => { const n = document.createElement(t); if (c) n.className = c; if (s != null) n.textContent = s; return n; };
      for (const [g, L] of GROUPS) {
        const F = el('fieldset'); F.style.setProperty('--n', L.length); F.append(el('legend', '', g));
        for (const o of L) {
          const b = el('button', o.pos ? 'kn' : 'sl' + (o.c ? ' ' + o.c : '')); b.id = 'k-' + o.k; b.title = o.h; b.append(el('span', '', o.n)); const w = el('i', 'w');
          if (o.pos) {
            const m = o.pos.length, A = i => (i - (m - 1) / 2) * (m > 3 ? 38 : 50); b.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 40 34" aria-hidden="true">${o.pos.map((_, i) => `<path d="M20 2v4" transform="rotate(${A(i)} 20 20)"/>`).join('')}<circle cx="20" cy="20" r="12"/><path class="p" d="M20 20V9.5"/></svg>`); o.A = A;
            const go = d => { o.set(e, (o.get(e) + d + m) % m, x); x.manual(o.k); this.ui(); }; b.onclick = v => go(v.shiftKey ? -1 : 1); b.oncontextmenu = v => { v.preventDefault(); go(-1); }; b.onkeydown = v => { if (v.key === 'ArrowRight' || v.key === 'ArrowUp') { v.preventDefault(); go(1); } else if (v.key === 'ArrowLeft' || v.key === 'ArrowDown') { v.preventDefault(); go(-1); } };
          } else b.onclick = () => { o.tap(e, x); x.manual(o.k); this.ui(); };
          if (o.c !== 'stop') b.append(w); else b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 44 36" aria-hidden="true"><rect x="1" y="1" width="42" height="34" rx="3"/><circle cx="22" cy="18" r="14"/><circle class="c" cx="22" cy="16.5" r="11"/></svg>');
          F.append(b); this.it[o.k] = { o, b, w, key: '' };
        }
        $('switches').append(F);
      }
      this.G = GAUGES.map(o => { const g = gauge(o); $('gauges').append(g.el); return g; });
      this.N = NUM.map(([n, u, , , bar]) => { const d = el('div'), v = el('b', 'n'), i = bar ? el('i') : null; d.append(el('span', '', n), v, el('small', '', u)); if (i) { i.append(el('u')); if (bar.lo) { const m = el('s'); m.style.left = bar.lo / bar.max * 100 + '%'; i.append(m); } if (bar.hi) { const m = el('s'); m.style.left = bar.hi / bar.max * 100 + '%'; i.append(m); } d.append(i); } $('nums').append(d); return { d, v, u: i && i.firstChild }; });
    }
    /* göstergeler her karede */
    gauges(dt) {
      const e = this.e, off = !(e.sys.v28 > 18), t = e.t, nz = (s, a) => a * (Math.sin(t * 7.3 + s) * .5 + Math.sin(t * 17.9 + s * 2.1) * .3 + Math.sin(t * 3.1 + s * 5) * .2), r = clamp(e.n2 * 2, 0, 1), v = 1 + e.vib * .5, G = this.G, live = e.fadec && e.fuelLever && e.n2 > .5, n1i = e._n1idle || .21;
      G[0].set(e.n1 * 100 + nz(1, .06 * r * v), dt, live ? (n1i + (e.n1Max() - n1i) * e.tla / 100) * 100 : null, off); G[1].set(e.egt + nz(2, .9 * e.flame), dt, e.n2 < .5 && (e.starter || e.flame > 0) ? 725 : null, off); G[2].set(e.n2 * 100 + nz(3, .05 * r * v), dt, live && e.tla < 1 ? e.idleN2() * 100 : null, off); G[3].set(Math.max(0, e.a.ff + nz(4, 5 * e.flame)), dt, null, off);
    }
    /* düğme ve sayılar ~10 Hz */
    ui() {
      const e = this.e, off = !(e.sys.v28 > 18), p = e.permit ? e.permit() : [];
      for (const k in this.it) {
        const { o, b, w } = this.it[k], I = this.it[k]; let t, c, pr;
        if (o.pos) { const i = o.get(e); t = o.pos[i]; c = o.bad && o.bad(e) ? 'amb' : i || k === 'mode' ? 'on' : ''; pr = null; if (I.i !== i) { I.i = i; b.querySelector('.p').setAttribute('transform', `rotate(${o.A(i)} 20 20)`); } }
        else if (o.st) { [t, c] = o.st(e, p); pr = o.get ? !!o.get(e) : null; } else continue;
        const key = t + c + pr; if (key === I.key) continue; I.key = key; w.textContent = t; w.className = 'w ' + c; if (pr != null) b.setAttribute('aria-pressed', pr); b.setAttribute('aria-label', `${o.a || o.n}: ${t.toLocaleLowerCase('tr')}`);
      }
      NUM.forEach(([, , get, fm, bar], i) => { const N = this.N[i], v = off ? null : get(e), s = v == null || !isFinite(v) ? '––' : fm(v), bad = v != null && bar && (bar.hi != null && v > bar.hi || bar.lo != null && (!bar.when || bar.when(e)) && v < bar.lo); if (N.v.textContent !== s) N.v.textContent = s; const cl = bad ? 'bad' : ''; if (N.d.className !== cl) N.d.className = cl; if (N.u) N.u.style.width = clamp((v || 0) / bar.max, 0, 1) * 100 + '%'; });
    }
    /* Uçakta: hücre kumandalarının uçaktaki karşılıkları */
    place(plane) {
      if (this.plane === plane) return; this.plane = plane; const t = (k, a, b) => { this.it[k].b.querySelector('span').textContent = plane ? b : a; this.it[k].o.a = plane ? b : a; this.it[k].key = ''; }; t('power', 'Ana güç', 'APU gücü'); t('air', 'Marş havası', 'APU havası'); this.it.vent.b.hidden = plane; const F = this.it.power.b.parentNode; F.style.setProperty('--n', plane ? 4 : 5); F.querySelector('legend').textContent = plane ? 'Uçak' : 'Hücre'; this.ui();
    }
    /* N1 hedefi (0–1) ya da null */
    goal(n) { this.G[0].goal(n == null ? null : (n - .015) * 100, n == null ? null : (n + .015) * 100); }
    flash(k) {
      const b = this.it[k] ? this.it[k].b : document.getElementById({ tla: 'tla', auto: 'bAuto', rec: 'bRec' }[k] || k); if (!b) return; if (k === 'bWarp') { b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 2600); return; }
      if (this.x.show) this.x.show(k); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 2600);
    }
  }
  window.JetDeck = Deck;
})();
