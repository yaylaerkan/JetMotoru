/* Oyun ekranları: Uçuş (sefer seçimi, uçuş kartı, sonuç), Görev, Öğren ve üstteki uçuş şeridi. Kaptan sesi de burada. */
(function () {
  'use strict';
  const FL = window.JetFlight, LN = window.JetLearn, QZ = window.JetQuiz, { f0, f1 } = window.JetContent, { h, View } = window.JetBench, clamp = JetPhysics.clamp, KEY = 'jet-seyir-1', KT = FL.KT;
  const fd = (v, d) => (+v).toLocaleString('tr-TR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const STAR = n => '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n), RANKS = [[0, 'Aday'], [4, 'Yardımcı uçuş mühendisi'], [10, 'Uçuş mühendisi'], [18, 'Kıdemli uçuş mühendisi'], [30, 'Başmühendis'], [42, 'Filo efsanesi']];

  /* rozetler: [kimlik, ad, koşulun açıklaması, koşul(L: son uçuş, d: defter)] */
  const BADGES = [
    ['tuy', 'Tüy gibi', 'Teker koyarken dikey hız 1,3 m/s’nin altında', L => L && L.td && L.ok && L.td.vs < 1.3], ['soguk', 'Soğukkanlı', 'Bir arızayı iyi süresi dolmadan çöz', L => L && L.ev.some(x => x.ok && x.t < FL.EV[x.id].good)],
    ['temiz', 'Temiz çalıştırma', 'Soğuk motoru EGT 660 °C’yi geçmeden çalıştır', L => L && L.ok && L.gate && L.egt && L.egt < 660], ['kendi', 'Kendi başına', 'Bir seferi yardımsız ve oto gazsız bitir', L => L && L.ok && !L.mis && L.gate && !L.helps && !L.at],
    ['tek', 'Tek motorla', 'Tek motorla güvenle in', L => L && L.ok && L.one && L.td], ['gece', 'Gece kuşu', 'Bir gece seferini bitir', L => L && L.ok && !L.mis && L.tod === 'gece'], ['kis', 'Kış ustası', 'Erzurum seferinde üç yıldız al', (L, d) => (d.best['esb-erz'] || [0])[0] > 2], ['kul', 'Külden doğan', 'Kül bulutu görevini bitir', (L, d) => (d.best.kul || [0])[0] > 0],
    ['bilge', 'Bilge', 'Uçuş sonrası sorularda 20 ayrı konuyu doğru bil', (L, d) => Object.values(d.quiz).filter(Boolean).length >= 20], ['merak', 'Meraklı', 'On deneyin hepsini yap', (L, d) => Object.keys(d.les).length >= LN.LESSONS.length], ['neden', 'Neden, neden, neden?', 'Neden defterinde 20 kart topla', (L, d) => Object.keys(d.why).length >= 20], ['seri', 'Üçte üç', 'Art arda üç seferde üç yıldız al', (L, d) => d.flights.length > 2 && d.flights.slice(0, 3).every(x => x.st > 2)], ['usta', 'Her şeyi gören', 'On olay türünün hepsini çöz', (L, d) => Object.keys(FL.EV).filter(k => !['hail', 'ash', 'relight'].includes(k)).every(k => d.ev[k])]];
  /* günün uçuşu: tarihten türetilir, herkeste aynıdır */
  const daily = () => { const D = new Date(), k = D.getFullYear() * 1e4 + (D.getMonth() + 1) * 100 + D.getDate(); let s = k * 7919 % 2147483647; const r = () => (s = s * 16807 % 2147483647) / 2147483647, p = a => a[Math.floor(r() * a.length)]; r(); return { key: k, route: p(FL.ROUTES).id, tod: p(Object.keys(FL.TOD)), wx: p(Object.keys(FL.WX)), events: [p(['birdHi', 'fire', 'surge', 'flameout', 'oil', 'filter', 'fadec', 'ign', 'pas'])] }; };

  /* seyir defteri */
  class Book {
    constructor() { this.d = { best: {}, flights: [], hours: 0, les: {}, ev: {}, why: {}, bad: {}, day: null, quiz: {}, yol: {} }; try { this.load(JSON.parse(localStorage.getItem(KEY))); } catch (x) { } }
    /* eski ya da bozuk kayıt: yalnız biçimi doğru alanlar alınır */
    load(s) { if (!s || typeof s !== 'object') return; const d = this.d, ob = v => v && typeof v === 'object' && !Array.isArray(v), num = v => typeof v === 'number' && isFinite(v); for (const k of ['best', 'les', 'ev', 'why', 'bad', 'quiz', 'yol']) if (ob(s[k])) d[k] = s[k]; for (const k in d.best) if (!Array.isArray(d.best[k]) || !d.best[k].every(num)) delete d.best[k]; if (Array.isArray(s.flights)) d.flights = s.flights.filter(x => ob(x) && num(x.st) && num(x.t)); if (num(s.hours)) d.hours = s.hours; if (Array.isArray(s.day) && s.day.every(num)) d.day = s.day; if (typeof s.lastEv === 'string') d.lastEv = s.lastEv; }
    /* yeni kazanılan rozetlerin adları */
    award(L) { const o = []; for (const [id, n, , t] of BADGES) if (!this.d.bad[id] && t(L, this.d)) { this.d.bad[id] = Date.now(); o.push(n); } if (o.length) this.save(); return o; }
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (x) { } }
    best(id) { return this.d.best[id] || null; }
    put(id, stars, score) { const b = this.d.best[id]; if (!b || stars > b[0] || stars === b[0] && score > b[1]) { this.d.best[id] = [stars, score]; return !!b || stars > 0; } return false; }
    get stars() { return Object.values(this.d.best).reduce((a, b) => a + b[0], 0) + Object.values(this.d.les).filter(x => x > 0).length; }
    get rank() { let r = RANKS[0], nx = null; for (const x of RANKS) if (this.stars >= x[0]) r = x; else if (!nx) nx = x; return { n: r[1], nx }; }
  }

  /* kaptanın sesi: tarayıcıda Türkçe ses varsa okunur, yoksa yalnız yazı */
  const voice = { v: null, on: false, pick() { try { const L = speechSynthesis.getVoices().filter(x => /^tr/i.test(x.lang)); this.v = L.find(x => /tolga|erkek|male/i.test(x.name)) || L[0] || null; } catch (x) { } }, say(t) { if (!this.on) return; try { if (!this.v) this.pick(); if (!this.v) return; const u = new SpeechSynthesisUtterance(t); u.voice = this.v; u.lang = 'tr-TR'; u.rate = 1.12; u.pitch = .85; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (x) { } }, stop() { try { speechSynthesis.cancel(); } catch (x) { } } };

  /* o: {e, fl, deck, setTab, flash, swap, log, startMission(i), missions, free(o), resetView} */
  class Play {
    constructor(o) { Object.assign(this, o); this.book = new Book(); this.why = new LN.Why(); this.opt = { route: 'saw-esb', from: 'kapi', trouble: 'normal', at: false, tod: '', wx: '' }; this.v = {}; this.voice = voice; this.wi = 0; this.les = null; this.lv = {}; this.qn = 0; this.rn = 0; }
    mount(p) { this._go(this.v.go = new View(p.go)); this._mis(this.v.mis = new View(p.mis)); this._edu(this.v.edu = new View(p.edu)); this._learn(this.v.learn = new View(p.learn)); this._strip(this.v.strip = new View(p.strip)); }
    ui(tab) { this.v.strip.run(); if (this.v[tab]) this.v[tab].run(); }
    seg(v, L, label, get, set) { const g = h('div.seg', { role: 'group', 'aria-label': label }); L.forEach(([k, n]) => { const b = h('button', { type: 'button', text: n, on: () => { set(k); v.run(); } }); g.append(b); v.attr(b, 'aria-pressed', () => String(get() === k)); }); return g; }
    /* dt: motor zamanı */
    step(dt) { const c = this.why.step(dt, this.e, this.fl.on ? this.fl : null); if (c) { this.wi = this.why.got.length - 1; const d = this.book.d, nw = !(c.id in d.why); d.why[c.id] = c.a; if (nw) { this.book.save(); this.toast(this.book.award(null)); } } }
    /* rozet bildirimi: şeride ya da olay kaydına yazılır */
    toast(L) { for (const n of L) { this.log(`Yeni rozet: ${n}`); this.newBadge = n; this.newT = Date.now(); } }

    begin(plan) { this.stopLesson(); this.why.reset(); this.wi = 0; if (!this.onBegin(plan)) return; this.setTab('go'); if (innerWidth <= 900) this.swap('deck'); }
    ended() { const L = this.fl.last; if (!L || L.saved) return; L.saved = ++this.rn; /* sonuç ekranı her uçuşta yeniden kurulsun */ const b = this.book, d = b.d, r0 = b.rank.n; L.record = b.put(L.id, L.stars, L.score); if (L.ok) d.hours += L.min / 60; for (const x of L.ev) if (x.ok) d.ev[x.id] = (d.ev[x.id] || 0) + 1; d.flights.unshift({ n: L.name, s: L.score, st: L.stars, t: Date.now(), ok: L.ok }); d.flights.length = Math.min(d.flights.length, 12); if (L.daily && L.ok) { const k = L.daily; if (!d.day || d.day[0] !== k || L.score > d.day[1]) d.day = [k, L.score, L.stars]; } d.lastEv = L.ev[0] && L.ev[0].id; b.save(); L.badges = b.award(L); L.up = b.rank.n !== r0 ? b.rank.n : null; this.setTab('go'); if (innerWidth <= 900) this.swap('side'); }

    /* ---------- uçuş şeridi ---------- */
    _strip(v) {
      const f = this.fl, on = () => f.on, box = v.el, st = h('b.fs-ph'), msg = h('p.fs-msg', { 'aria-live': 'polite' }), num = (n, u) => { const b = h('b.n'), s = h('small'); return [h('div.fs-n', null, h('span', { text: n }), b, s), b, s]; };
      const [a, av, as] = num('Hız'), [b, bv, bs] = num('İrtifa'), [c, cv, cs] = num('Dikey hız'), [d, dv, ds] = num('Kalan yol');
      const at = h('button', { type: 'button', id: 'bAT', text: 'Oto gaz', title: 'Gazı kaptan ayarlar; puanın yarısı gider', on: () => { f.at = !f.at; v.run(); } }), wp = h('button', { type: 'button', id: 'bWarp', title: 'Sakin bölümleri hızlandırır; olayda ve aşama sonunda gerçek zamana döner', on: () => { f.fast = !f.fast; v.run(); } });
      const bar = h('i.fs-v'), mk = h('u'), z = h('s'); bar.append(z, mk); a.append(bar);
      box.append(h('div.fs-l', null, st, h('span.sr', { text: 'Kaptan: ' }), msg), a, b, c, d, h('div.fs-b', null, at, wp)); v.prop(box, 'hidden', () => !on());
      /* dar ekranda gaz kolu şeritte de durur: iki alt bölümden de ulaşılır */
      const gz = h('input', { type: 'range', min: 0, max: 100, step: .5, 'aria-label': 'Gaz kolu (şerit)' }), gn = h('b.n'), gt = h('small'); gz.addEventListener('input', () => this.grab(+gz.value)); box.append(h('label.fs-g', null, h('span', { text: 'Gaz' }), gz, gn, gt));
      v.add(() => on() ? Math.round(this.e.tla * 2) : 0, x => { if (document.activeElement !== gz || Math.abs(gz.value - x / 2) > 1) gz.value = x / 2; }); v.text(gn, () => on() ? `N1 ${fd(this.e.n1 * 100, 1)}` : ''); v.text(gt, () => { const g = on() ? f.goalN1() : null; return g != null ? `hedef ${fd(g * 100, 1)}` : ''; });
      v.text(st, () => on() ? (f.ev && f.ev.shown ? f.ev.d.n : f.phaseName) : ''); v.cls(st, 'fs-ph', () => on() && f.ev && f.ev.shown ? 'red' : ''); v.text(msg, () => on() ? f.msg || '' : '');
      v.text(av, () => on() ? fd(f.eas / KT) + ' kt' : ''); v.text(as, () => { if (!on()) return ''; const g = f.goalV(); return f.ph === 'cruise' ? `Mach ${fd(f.M, 3)}, hedef ${fd(f.Mc, 2)}` : g && f.ph === 'approach' ? `hedef ${fd(g[0] / KT)} kt` : `gerçek ${fd(f.v * 3.6)} km/h`; });
      v.text(bv, () => on() ? fd(Math.round(f.h / FL.FT / 10) * 10) + ' ft' : ''); v.text(bs, () => on() ? f.ph === 'approach' || f.gnd ? `yerden ${fd(f.agl)} m` : fd(f.h) + ' m' : ''); v.text(cv, () => on() ? (f.vs > .05 ? '+' : f.vs < -.05 ? '−' : '') + fd(Math.abs(f.gnd ? 0 : f.vs || 0), 1) : ''); v.text(cs, () => 'm/s'); v.text(dv, () => !on() ? '' : f.ph === 'takeoff' && f.gnd ? fd(Math.max(0, f.A.len - f.rwx)) + ' m' : f.ph === 'roll' ? fd(Math.max(0, f.B.len - f.rwx)) + ' m' : f.route && f.dist > 0 ? fd(f.dist / 1e3) + ' km' : f.route && f.x < 5e3 ? fd(f.route.km) + ' km' : f.ph === 'approach' ? fd(f.agl / Math.tan(Math.PI / 60) / 1e3, 1) + ' km' : '–'); v.text(ds, () => on() && f.gnd && ['takeoff', 'roll'].includes(f.ph) ? 'kalan pist' : on() && f.B ? f.B.c : '');
      const V = () => { const g = on() && f.goalV(); return g && ['cruise', 'approach'].includes(f.ph) ? g : null; }, pos = x => { const g = V(); return g ? clamp(50 + (x - g[0]) / (g[2] - g[1]) * 45, 2, 98) : 50; };
      v.prop(bar, 'hidden', () => !V()); v.add(() => { const g = V(); return g ? Math.round(pos(f.eas)) + ',' + Math.round(pos(g[1])) + ',' + Math.round(pos(g[2])) : ''; }, s => { if (!s) return; const [x, l, r] = s.split(','); mk.style.left = x + '%'; z.style.left = l + '%'; z.style.right = 100 - r + '%'; mk.className = +x < +l || +x > +r ? 'bad' : ''; });
      v.attr(at, 'aria-pressed', () => String(!!f.at || on() && f.cruAuto)); v.attr(wp, 'aria-pressed', () => String(!!f.fast)); v.text(wp, () => on() && f.w > 1.5 ? `Hızlandır ×${fd(f.w)}` : 'Hızlandır'); v.cls(wp, '', () => on() && f.canWarp ? '' : 'dim');
    }

    /* Basılan düğme ekranla birlikte gizlendiyse odak yeni ekranın başlığına geçer; başlıkta Boşluk yine durdurur */
    refocus(el) { const a = document.activeElement, t = el.querySelector('h2'); if (!t || !a || a === document.body || a.getClientRects().length || !t.getClientRects().length) return; t.tabIndex = -1; t.focus({ preventScroll: true }); }

    /* ---------- Uçuş sekmesi ---------- */
    _go(v) {
      const f = this.fl, o = this.opt, bk = this.book, menu = h('div'), live = h('div'), res = h('div'); v.el.append(menu, live, res); this.showRes = true; const M = new View(h('div')), V = new View(h('div')), S = new View(h('div'));
      const st = () => f.on ? 1 : f.last && this.showRes ? 2 : 0; v.prop(menu, 'hidden', () => st() !== 0); v.prop(live, 'hidden', () => st() !== 1); v.prop(res, 'hidden', () => st() !== 2); v.b.push(() => [M, V, S][st()].run()); v.add(st, n => this.refocus([menu, live, res][n]));
      /* menü */
      const rk = h('p.rank'); M.text(rk, () => { const r = bk.rank, d = bk.d; return `${r.n}. ${bk.stars} yıldız, ${fd(d.hours, 1)} saat uçuş.${r.nx ? ` ${r.nx[1]} için ${r.nx[0] - bk.stars} yıldız daha.` : ''}`; });
      menu.append(h('h2', { text: 'Bugün nereye uçuyoruz?' }), rk); let D = daily(); const ds = h('span.rs'), dm = h('small'), db = h('button.rt.day', { type: 'button', on: () => { this.showRes = true; const q = daily(); this.begin({ route: q.route, tod: q.tod, wx: q.wx, events: q.events, trouble: 'zor', from: 'kapi', daily: q.key, at: o.at }); } }, h('b', { text: 'Günün uçuşu' }), ds, dm); M.add(() => new Date().toDateString(), () => { D = daily(); const dr = FL.ROUTES.find(r => r.id === D.route); dm.textContent = `${FL.PORTS[dr.from].c} → ${FL.PORTS[dr.to].c}, ${FL.TOD[D.tod].toLocaleLowerCase('tr')}, ${FL.WX[D.wx].n.toLocaleLowerCase('tr')}. Bir sürpriz var; her gün değişir.`; }); M.text(ds, () => bk.d.day && bk.d.day[0] === D.key ? STAR(bk.d.day[2]) : ''); menu.append(db);
      const L = h('div.routes'); menu.append(L);
      for (const r of FL.ROUTES) {
        const A = FL.PORTS[r.from], B = FL.PORTS[r.to], b = h('button.rt', { type: 'button', on: () => { o.route = r.id; o.tod = o.wx = ''; M.run(); } }, h('b', { text: `${A.c} → ${B.c}` }), h('span.rs', null), h('small', { text: `${fd(r.km)} km, ${FL.TOD[r.tod].toLocaleLowerCase('tr')}, ${FL.WX[r.wx].n.toLocaleLowerCase('tr')}. ${r.lvl}.` }), h('p', { text: r.text }));
        M.attr(b, 'aria-pressed', () => String(o.route === r.id)); M.text(b.querySelector('.rs'), () => { const x = bk.best(r.id); return x ? STAR(x[0]) : ''; }); M.prop(b.querySelector('p'), 'hidden', () => o.route !== r.id); L.append(b);
      }
      const cur = () => FL.ROUTES.find(r => r.id === o.route), go = h('button.go.big', { type: 'button', text: 'Uçuşa başla', on: () => { this.showRes = true; this.begin({ route: o.route, from: o.from, trouble: o.trouble, at: o.at, tod: o.tod || undefined, wx: o.wx || undefined, last: bk.d.lastEv }); } });
      menu.append(go, h('h3', { text: 'Başlangıç' }), this.seg(M, [['kapi', 'Kapıda, motor soğuk'], ['rolanti', 'Taksi'], ['pist', 'Pist başı']], 'Başlangıç', () => o.from, k => { o.from = k; }), h('h3', { text: 'Sürpriz arıza' }), this.seg(M, [['yok', 'Yok'], ['normal', 'Olabilir'], ['zor', 'Zor gün']], 'Sürpriz arıza', () => o.trouble, k => { o.trouble = k; }),
        h('h3', { text: 'Saat' }), this.seg(M, Object.entries(FL.TOD), 'Saat', () => o.tod || cur().tod, k => { o.tod = k; }), h('h3', { text: 'Hava' }), this.seg(M, Object.entries(FL.WX).map(([k, w]) => [k, w.n]), 'Hava', () => o.wx || cur().wx, k => { o.wx = k; }),
        h('p.mut', { text: 'Kaptan uçağı uçurur; motorlar ve gaz sizdedir. Bir sefer hızlandırmayla 8–12 dakika sürer. Meydan ve hız değerleri oyun içindir, gerçek uçuşta kullanılmaz.' }));
      const bw = h('div.bads'); menu.append(h('h2', { text: 'Rozetler' }), bw); this.rows(M, bw, () => JSON.stringify(bk.d.bad), () => BADGES.map(([id, n, t]) => h('div.bg' + (bk.d.bad[id] ? '.on' : ''), null, h('b', { text: (bk.d.bad[id] ? '★ ' : '☆ ') + n }), h('small', { text: t }))));
      const hist = h('div'); menu.append(hist); this.rows(M, hist, () => JSON.stringify(bk.d.flights), () => bk.d.flights.length ? [h('h2', { text: 'Seyir defteri' }), h('ol.hist', null, ...bk.d.flights.slice(0, 8).map(x => h('li', null, h('span', { text: x.n }), h('b', { text: x.ok ? STAR(x.st) : 'yarıda' }), h('small', { text: `${x.s} puan, ${new Date(x.t).toLocaleDateString('tr-TR')}` }))))] : []);

      /* uçuş sırasında */
      const ttl = h('h2'), ol = h('ol.steps'), hb = h('button', { type: 'button', text: 'Nerede?', on: () => { const s = f.steps[f.stepK]; if (s && s[2]) this.flash(s[2]); } }), dob = h('button', { type: 'button', text: 'Bu adımı yap', title: 'Adımı sizin yerinize uygular; her kullanım puanı biraz düşürür', on: () => f.help() }), out = h('button', { type: 'button', text: 'Uçuşu bırak', 'data-ends': '1', on: () => { this.showRes = false; f.stop(); this.home(); v.run(); } }), pf = h('div.prof');
      V.text(ttl, () => f.ev && f.ev.shown ? f.ev.d.n : f.phaseName); V.cls(ttl, '', () => f.ev && f.ev.shown ? 'red' : '');
      this.rows(V, ol, () => (f.ev ? f.ev.id + f.ev.shown : f.ph) + f.lame + f.steps.length, () => f.steps.map(() => h('li'))); V.add(() => f.steps.map((s, i) => (i < f.stepK ? '1' : i === f.stepK ? '2' : '0') + f.stepText(s)).join('\n'), s => s.split('\n').forEach((x, i) => { const l = ol.children[i]; if (l) { l.className = ['', 'ok', 'now'][+x[0]]; l.textContent = x.slice(1); } }));
      V.prop(hb, 'disabled', () => !(f.steps[f.stepK] || [])[2]); V.prop(dob, 'disabled', () => !(f.steps[f.stepK] || [])[3]); live.append(ttl, ol, h('div.btns', null, hb, dob), this.whyBox(V), pf);
      V.add(() => Math.round(f.T / 6) + f.ph + f.on, () => { pf.innerHTML = profile(f); });
      live.append(h('div.btns.end', null, out));

      /* sonuç */
      const R = h('div'); res.append(R); this.rows(S, R, () => f.last && f.last.name + f.last.score + (f.last.saved || 0) + f.last.trail.length, () => {
        const L = f.last; if (!L) return []; const les = this.why.got.filter(g => g.les).map(g => g.les).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
        return [h('p.mut', { text: L.name }), h('div.stars', { 'aria-label': `${L.stars} yıldız`, text: STAR(L.stars) }), h('h2', { text: L.text }), h('p', { text: `${L.score} puan.${L.record ? ' Yeni en iyi sonucunuz.' : ''}${L.up ? ` Yeni rütbe: ${L.up}.` : ''}` }), L.badges && L.badges.length ? h('p.bdg', { text: `Yeni rozet: ${L.badges.join(', ')}` }) : null, L.real ? h('p.real', { text: L.real }) : null,
          h('table.res', null, h('tbody', null, ...L.marks.map(m => h('tr', null, h('td', null, h('b', { text: m.n }), h('small', { text: m.note })), h('td.n', { text: `${fd(m.got)}/${fd(m.max)}` }), h('td.rb', null, h('i', { style: `width:${clamp(m.got / m.max, 0, 1) * 100}%` })))))),
          this.quizFor(L),
          h('dl', null, h('dt', { text: 'Uçuş süresi' }), h('dd', { text: fd(L.min) + ' dk' }), h('dt', { text: 'Yakılan yakıt' }), h('dd', { text: fd(L.fuel) + ' kg' }), h('dt', { text: 'Türbin ömründen harcanan' }), h('dd', { text: fd(L.life, 2) + ' saat karşılığı' }), L.helps ? h('dt', { text: 'Kaptandan yardım' }) : null, L.helps ? h('dd', { text: `${L.helps} kez` }) : null),
          les.length ? h('h3', { text: 'Bu uçuşta gördüklerinizi deneyle inceleyin' }) : null, les.length ? h('div.btns', null, ...les.map(id => h('button', { type: 'button', text: LN.LESSONS.find(l => l.id === id).t, on: () => this.openLesson(id) }))) : null,
          h('div.btns.end', null, h('button.go', { type: 'button', text: 'Yeniden uç', on: () => this.begin({ ...f.plan, last: bk.d.lastEv }) }), h('button', { type: 'button', text: 'Başka uçuş', on: () => { this.showRes = false; this.home(); v.run(); v.el.scrollTo({ top: 0 }); } }))].filter(Boolean);
      });
    }
    /* sonuç ekranının soruları; ekran yeniden kurulsa da aynı kutu kalır */
    quizFor(L) { if (!L.qz) { this.qn++; const ids = this.pick(this.why.got.map(g => g.id), 3); L.qz = ids.length ? this.quiz(ids, 'Ne öğrendik?') : 0; } return L.qz || null; }
    /* kısa sınav: ids = "Neden?" kimlikleri. Yanıtlar deftere yazılır */
    quiz(ids, title) {
      const d = this.book.d, sum = h('p.qs', { 'aria-live': 'polite' }); let n = 0, ok = 0;
      return h('section.qz', null, h('h3', { text: title }), ...ids.map((id, x) => {
        const [q, o0, k0, e] = QZ.QUIZ[id], r = (this.qn + x) % 3, o = [0, 1, 2].map(i => o0[(i + r) % 3]), k = (k0 - r + 3) % 3, /* seçenek sırası her seferinde değişir */ ex = h('p.qe', { hidden: true }), bs = o.map((t, i) => h('button', { type: 'button', text: t, on: () => { const y = i === k; n++; if (y) ok++; bs.forEach((b, j) => { b.disabled = true; b.className = j === k ? 'yes' : j === i ? 'no' : ''; }); ex.textContent = (y ? 'Doğru. ' : 'Yanlış. ') + e; ex.className = 'qe ' + (y ? 'ok' : 'bad'); ex.hidden = false; if (y || !(id in d.quiz)) d.quiz[id] = y ? 1 : d.quiz[id] || 0; this.book.save(); if (n === ids.length) { const A = this.book.award(null); sum.textContent = `${ids.length} sorudan ${ok} doğru.${A.length ? ` Yeni rozet: ${A.join(', ')}.` : ''}`; } } }));
        return h('div.qq', null, h('p', { text: q }), h('div.opts', null, ...bs), ex);
      }), sum);
    }
    /* sorulacak konular: önce bu uçuşta görülüp doğru bilinmeyenler, olay kartları başta */
    pick(from, n) { const d = this.book.d, r = id => (d.quiz[id] ? 2 : 0) + (LN.WHY.find(w => w.id === id).ev ? 0 : 1); return [...new Set(from)].filter(id => id in QZ.QUIZ && LN.WHY.some(w => w.id === id)).map((id, i, a) => [r(id) + ((i * 7 + a.length + this.qn) % 10) / 20, id]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]); }
    /* Tablo ya da liste: yalnız imza değişince yeniden kurulur */
    rows(v, body, sig, build) { v.add(sig, () => body.replaceChildren(...build())); }
    /* "Neden?" kutusu: kartlar arasında gezilir */
    whyBox(v) {
      const w = this.why, q = h('h3'), a = h('p'), n = h('span.mut'), pv = h('button', { type: 'button', text: '‹', 'aria-label': 'Önceki açıklama', on: () => { this.wi = Math.max(0, this.wi - 1); v.run(); } }), nx = h('button', { type: 'button', text: '›', 'aria-label': 'Sonraki açıklama', on: () => { this.wi = Math.min(w.got.length - 1, this.wi + 1); v.run(); } }), ex = h('button', { type: 'button', text: 'Deneyini yap', on: () => { const g = w.got[this.wi]; if (g && g.les) this.openLesson(g.les); } });
      const box = h('section.why', { 'aria-label': 'Neden?' }, h('div.wh', null, h('b', { text: 'Neden?' }), n, pv, nx), q, a, ex), cur = () => w.got[this.wi]; v.prop(box, 'hidden', () => !w.got.length); v.text(q, () => cur() ? cur().q : ''); v.text(a, () => cur() ? cur().a : ''); v.text(n, () => w.got.length ? `${this.wi + 1}/${w.got.length}` : ''); v.prop(pv, 'disabled', () => this.wi < 1); v.prop(nx, 'disabled', () => this.wi >= w.got.length - 1); v.prop(ex, 'hidden', () => !(cur() && cur().les) || this.fl.on);
      v.add(() => cur() && cur().id + w.got.length, () => { box.classList.remove('new'); void box.offsetWidth; if (cur()) box.classList.add('new'); }); return box;
    }

    /* ---------- Görev sekmesi ---------- */
    _mis(v) {
      const bk = this.book, f = this.fl; v.el.append(h('h2', { text: 'Zor görevler' }), h('p.mut', { text: 'Kısa ve gerçek senaryolar; her biri 1–4 dakika.' }));
      for (const m of FL.MIS) { const s = h('span.rs'), b = h('button.go', { type: 'button', text: 'Başla', on: () => { this.showRes = true; this.begin({ mis: m.id }); } }), a = h('article.ms', null, h('h3', null, h('span', { text: m.name }), s, b), h('p', { text: m.text }), m.real ? h('p.real', { text: m.real }) : null); v.text(s, () => { const x = bk.best(m.id); return x ? STAR(x[0]) : ''; }); v.cls(a, 'ms', () => f.on && f.mis === m ? 'on' : ''); v.el.append(a); }
      v.el.append(h('h2', { text: 'Motor eğitimi' }), h('p.mut', { text: 'Tek becerilik kısa çalışmalar Motor bölümünde, Çalıştır sekmesindedir.' }), h('button', { type: 'button', text: 'Eğitimlere git', on: () => this.setTab('edu') }));
    }

    /* ---------- Motor bölümü, Çalıştır: tek becerilik eğitimler ---------- */
    _edu(v) { v.el.append(h('h2', { text: 'Motor eğitimi' }), h('p.mut', { text: 'Deney hücresinde ya da havada tek bir beceri. Yıldız, süreye göre verilir. Düğmelerin sırasını Kontrol listesi gösterir.' }), this.misBox); }

    /* ---------- Öğren sekmesi ---------- */
    _learn(v) {
      const bk = this.book, list = h('div'), les = h('div'); v.el.append(list, les); v.prop(list, 'hidden', () => !!this.les); v.prop(les, 'hidden', () => !this.les); this.lesEl = les; const W = new View(h('div')); v.b.push(() => { if (!this.les) W.run(); }); this.LV = null; v.b.push(() => { if (this.les && this.LV) this.LV.run(); }); v.add(() => this.les, l => this.refocus(l ? les : list));
      list.append(h('h2', { text: 'Dene ve gör' }), h('p.mut', { text: 'Önce tahmin edin, sonra deneyi motor modeli yapsın. Sayılar o anda hesaplanır, hazır yazılmaz.' })); const g = h('div.lsl'); list.append(g);
      for (const l of LN.LESSONS) { const s = h('span.rs'), b = h('button.rt', { type: 'button', on: () => this.openLesson(l.id) }, h('b', { text: l.t }), s, h('small', { text: l.q })); W.text(s, () => bk.d.les[l.id] > 0 ? '★' : bk.d.les[l.id] === 0 ? '✓' : ''); g.append(b); }
      const nb = h('div'); list.append(this.whyBox(W), h('p.mut', { text: '★ ilk tahmini doğru, ✓ tamamlandı. Parçaların ne yaptığı, canlı değerleriyle birlikte Parçalar bölümündedir.' }), nb); this.rows(W, nb, () => Object.keys(bk.d.why).join(), () => { const S = LN.WHY.filter(x => x.id in bk.d.why); return [h('h2', null, 'Neden defteri ', h('span.mut', { text: `${S.length}/${LN.WHY.length}` })), h('p.mut', { text: S.length ? 'Uçarken karşınıza çıkan açıklamalar burada birikir.' : 'Uçtukça ve arızalarla karşılaştıkça açıklamalar burada birikir.' }), ...S.map(x => h('details', null, h('summary', { text: x.q }), h('p', { text: bk.d.why[x.id] })))]; });
      const qb = h('div'), qh = h('span.mut'), qg = h('button', { type: 'button', text: 'Beş soru sor', on: () => { this.qn++; const ids = this.pick([...Object.keys(bk.d.why), ...LN.WHY.filter(x => !x.ev).map(x => x.id)], 5); qb.replaceChildren(this.quiz(ids, 'Sorular')); qg.textContent = 'Başka beş soru'; } }); W.text(qh, () => `${Object.values(bk.d.quiz).filter(Boolean).length}/${Object.keys(QZ.QUIZ).length}`);
      list.append(h('h2', null, 'Kendini sına ', qh), h('p.mut', { text: 'Defterinizdeki konulardan ve temel konulardan sorulur; bilemediğiniz soru yeniden gelir.' }), h('div.btns', null, qg), qb);
      list.append(h('h2', { text: 'Sözlük' }), h('dl.tm', null, ...QZ.TERMS.flatMap(([t, m]) => [h('dt', { text: t }), h('dd', { text: m })])));
    }
    stopLesson() { if (this.kill) this.kill(); this.kill = null; }
    openLesson(id) {
      this.stopLesson(); const l = this.les = LN.LESSONS.find(x => x.id === id), el = this.lesEl, bk = this.book, LV = this.LV = new View(h('div')); el.replaceChildren(); let R = [], done = false, pick = null, col = null; const i = LN.LESSONS.indexOf(l), e = this.e;
      const opts = h('div.opts'), ch = h('div.lch'), wh = h('div.lwhy', { 'aria-live': 'polite' }), run = h('button.go', { type: 'button', text: 'Deneyi çalıştır', disabled: true, on: () => { run.disabled = true; opts.querySelectorAll('button').forEach(b => b.disabled = true); wh.replaceChildren(h('p.mut', { text: 'Motor modeli çalışıyor…' })); this.kill = LN.experiment(id, (r, d) => { R = r; done = d; draw(); if (d) show(); }); } });
      l.o.forEach((t, k) => opts.append(h('button', { type: 'button', text: t, 'aria-pressed': 'false', on: ev => { pick = k; run.disabled = false; for (const b of opts.children) b.setAttribute('aria-pressed', String(b === ev.currentTarget)); } })));
      const draw = hx => { ch.innerHTML = chart(l, R, hx, e, done); }, near = ev => { const s = ch.querySelector('svg'); if (!s || !R.length) return; const r = s.getBoundingClientRect(), xs = R.map(q => q.x), lo = +s.dataset.lo, hi = +s.dataset.hi, x = lo + ((ev.clientX - r.left) / r.width * 340 - 44) / 284 * (hi - lo); let b = 0; xs.forEach((q, j) => { if (Math.abs(q - x) < Math.abs(xs[b] - x)) b = j; }); if (b !== col) { col = b; draw(b); } };
      ch.addEventListener('pointermove', near); ch.addEventListener('pointerdown', near); ch.addEventListener('pointerleave', () => { col = null; draw(); }); if (l.x.live && l.y.some(y => y.live)) LV.add(() => done && this.showing === id ? Math.round(l.x.live(e) * 50) : 0, () => { if (done && col == null) draw(); });
      const show = () => { const ok = pick === l.ok; if (!(id in bk.d.les)) { bk.d.les[id] = ok ? 1 : 0; bk.save(); this.toast(bk.award(null)); } const txt = l.why(R); wh.replaceChildren(h('p.vr' + (ok ? '.ok' : ''), { text: ok ? 'Tahmininiz doğru.' : `Doğrusu: ${l.o[l.ok]}.` }), ...txt.map(t => h('p', { text: t })), h('div.btns.end', null, l.free ? h('button', { type: 'button', text: 'Motorda göster', 'data-ends': '1', on: () => { this.showing = id; this.free(l.free); } }) : null, h('button', { type: 'button', text: 'Sonraki deney', on: () => this.openLesson(LN.LESSONS[(i + 1) % LN.LESSONS.length].id) }))); };
      el.append(h('button.back', { type: 'button', text: '‹ Bütün deneyler', on: () => { this.stopLesson(); this.les = null; this.showing = null; this.v.learn.run(); } }), h('h2', { text: l.t }), h('p.lq', { text: l.q }), opts, run, h('p.mut', { text: l.note }), ch, wh); draw(); this.setTab('learn'); el.parentNode.scrollTo({ top: 0 }); this.v.learn.run();
    }
  }

  /* Deney grafikleri: her büyüklük kendi ekseninde, ortak yatay eksen. same: eğriler aynı ölçekte tek grafikte karşılaştırılır */
  const nice = (lo, hi, k) => { const s = (hi - lo) / k || 1, m = 10 ** Math.floor(Math.log10(s)), q = [1, 2, 2.5, 5, 10].map(x => x * m).find(x => x >= s) || s, o = []; for (let v = Math.ceil(lo / q - 1e-9) * q; v <= hi + q * 1e-6; v += q) o.push(+v.toFixed(6)); return o; };
  const COL = ['#79b4f5', '#f2b13a'];
  function chart(l, R, hx, e, done) {
    const xs = l.x.map ? R.map(r => r.x) : l.x.v, lo = xs.length ? Math.min(...xs) : 0, hi = xs.length ? Math.max(...xs) : 1, X = v => 44 + (hi > lo ? (v - lo) / (hi - lo) : 0) * 284, G = l.same ? [l.y] : l.y.map(y => [y]), H = l.same ? 170 : G.length > 2 ? 88 : 112; let s = '', top = 0;
    for (const g of G) {
      let vals = R.flatMap(r => g.map(y => r[y.k])).filter(isFinite), y0 = Math.min(0, ...vals), y1 = Math.max(...vals, ...g.map(y => y.lim ? y.lim[0] * 1.05 : 0), 1e-6); if (g[0].k !== 'F' && y0 === 0 && vals.length && Math.min(...vals) > y1 * .55) y0 = Math.min(...vals) - (y1 - Math.min(...vals)) * .6; const T = nice(y0, y1, 3), a = top + (l.same ? 40 : 24), b = top + H - 4, Y = v => b - (v - y0) / (y1 - y0) * (b - a);
      g.forEach((y, j) => { const Q = R.filter(r => isFinite(r[y.k])), r = hx != null && R[hx] && isFinite(R[hx][y.k]) ? R[hx] : Q[Q.length - 1], ty = top + 13 + j * 15; s += `${l.same ? `<path d="M0 ${ty - 4}h14" stroke="${COL[j]}" stroke-width="2.5"/>` : ''}<text x="${l.same ? 19 : 0}" y="${ty}" class="t">${y.n}</text>${r ? `<text x="340" y="${ty}" class="v" text-anchor="end">${hx == null && done && !l.same ? fd(R[0][y.k], y.d) + ' → ' : ''}${fd(r[y.k], y.d)} ${y.u}</text>` : ''}`; });
      for (const t of T) { if (Y(t) < a - 2) continue; s += `<path d="M44 ${Y(t)}H328" class="g"/><text x="38" y="${Y(t) + 4}" text-anchor="end">${fd(t, Math.abs(t % 1) > .01 ? 1 : 0)}</text>`; }
      g.forEach((y, j) => { if (y.lim) s += `<path d="M44 ${Y(y.lim[0])}H328" class="lim"/><text x="328" y="${Y(y.lim[0]) - 4}" text-anchor="end" class="lt">${y.lim[1]} ${fd(y.lim[0])} ${y.u}</text>`; const Q = R.filter(r => isFinite(r[y.k])); if (Q.length) s += `<path d="M${Q.map(r => X(r.x).toFixed(1) + ' ' + Y(r[y.k]).toFixed(1)).join('L')}" fill="none" stroke="${COL[l.same ? j : 0]}" stroke-width="2" stroke-linejoin="round"/>`; const r = hx != null && R[hx]; if (r && isFinite(r[y.k])) s += `<circle cx="${X(r.x)}" cy="${Y(r[y.k])}" r="4.5" fill="${COL[l.same ? j : 0]}" stroke="#171b20" stroke-width="2"/>`; if (done && hx == null && y.live && l.x.live) { const lx = l.x.live(e), ly = y.live(e); if (lx >= lo - 1e-6 && lx <= hi + 1e-6 && ly >= y0 && ly <= y1 * 1.02) s += `<circle cx="${X(lx)}" cy="${Y(ly)}" r="4.5" fill="#fff" stroke="#171b20" stroke-width="2"/>`; } });
      top += H + 8;
    }
    const xt = nice(lo, hi, 5); for (const t of xt) s += `<text x="${X(t)}" y="${top + 9}" text-anchor="middle">${fd(t, l.x.d && Math.abs(t % 1) > .01 ? 1 : 0)}</text>`; if (hx != null && R[hx]) s += `<path d="M${X(R[hx].x)} 18V${top - 8}" class="cu"/>`;
    s += `<text x="186" y="${top + 26}" text-anchor="middle" class="t">${l.x.n}${l.x.u ? ` (${l.x.u})` : ''}${hx != null && R[hx] ? `: ${fd(R[hx].x, l.x.d || 0)}` : ''}</text>`; return `<svg viewBox="0 0 340 ${top + 32}" data-lo="${lo}" data-hi="${hi}" role="img" aria-label="${l.t}: ${l.y.map(y => y.n).join(', ')}">${s}</svg>${done && l.x.live && l.y.some(y => y.live) ? '<p class="mut">Beyaz nokta motorunuzun şu anki yeridir.</p>' : ''}`;
  }

  /* Uçuşun yandan görünüşü: planlanan irtifa çizgisi ve gidilen yol */
  function profile(f) {
    if (!f.on || f.mis && f.mis.at !== 'desc' && f.mis.at !== 'cruise') return ''; const W = 340, H = 92, tr = f.trail, B = f.B, top = Math.max(f.hc, ...tr.map(t => t[1])) * 1.08, tot = Math.max(1, f.x / 1e3 + f.dist / 1e3), X = k => 8 + clamp(k / tot, 0, 1) * (W - 16), Y = m => H - 16 - m / top * (H - 30), x = X(f.x / 1e3), y = Y(f.h), c = f.wx.cover > .6 ? `<rect x="0" y="${Y(Math.min(top, f.elev + f.wx.top))}" width="${W}" height="${Y(f.elev + f.wx.base) - Y(Math.min(top, f.elev + f.wx.top))}" class="cl"/>` : '';
    const dn = Math.max(f.x, f.x + f.dist - (f.hc - B.el) / .06) / 1e3, cx = Math.max(f.x / 1e3, Math.min(dn, f.x / 1e3 + Math.max(0, f.hc - f.h) / 55)), plan = f.dist > 0 ? ['takeoff', 'climb', 'cruise'].includes(f.ph) ? `<path d="M${x} ${y}L${X(cx)} ${Y(f.hc)}L${X(dn)} ${Y(f.hc)}L${X(tot)} ${Y(B.el)}" class="pl"/>` : `<path d="M${x} ${y}L${X(tot)} ${Y(B.el)}" class="pl"/>` : '';
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Uçuş profili">${c}<path d="M0 ${Y(0)}L0 ${Y(f.A.el)}H${X(tot * .08)}L${X(tot * .92)} ${Y(B.el)}H${W}V${H - 14}H0Z" class="gd"/>${plan}${tr.length > 1 ? `<path d="M${tr.map(t => X(t[0]).toFixed(1) + ' ' + Y(t[1]).toFixed(1)).join('L')}L${x.toFixed(1)} ${y.toFixed(1)}" class="tr"/>` : ''}<path d="M-6 -3L7 0L-6 3L-3.5 0Z" transform="translate(${x} ${y}) rotate(${f.gnd ? 0 : -clamp((f.vs || 0) * 2, -25, 25)})" fill="#fff"/><text x="4" y="${H - 2}">${f.A.c}</text><text x="${W - 4}" y="${H - 2}" text-anchor="end">${B.c}</text></svg>`;
  }
  window.JetPlay = { Play, Book, voice, STAR, BADGES, daily };
})();
