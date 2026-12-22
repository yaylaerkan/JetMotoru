/* Motor bölümünün açılışı: beş adımlı yol (Başla sekmesi) ve 3B görünümün üstündeki karşılama kartı.
   Yol kilitli değildir; ilerleme seyir defterinde (book.d.yol) tutulur: p:parça, f:arıza, run (motor marşla çalıştırıldı). */
(function () {
  'use strict';
  const J = window.JetPhysics, { PARTS, FAULTS } = window.JetContent, { h, View } = window.JetBench, LN = window.JetLearn;
  const fd = (v, d) => (+v).toLocaleString('tr-TR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }), MAIN = PARTS.filter(p => p.tag).map(p => p.id), GOAL = J.TARGETS.find(t => t.k === 'Fc').val;

  /* o: {e, prog, play, plane() → motor uçakta mı, flying() → uçuş sürüyor mu, setTab, part(id), wing(), flash(k)} */
  class Path {
    constructor(o) { Object.assign(this, o); this.shut = false; this.crank = false; this.key = ''; this.kn = 0; }
    mount(pane, card) { this._pane(this.v = new View(pane)); this._card(this.c = new View(card)); }
    get y() { return this.play.book.d.yol; }
    mark(k) { if (this.y[k]) return; this.y[k] = 1; this.play.book.save(); }
    count(pre, ids) { return ids.filter(i => this.y[pre + i]).length; }
    /* etkin yapının tam gazdaki itkisi (kN): ölçülmüşse ölçüm, yoksa aynı modelin hesabı */
    thrust() {
      const b = this.prog.cur, k = b.no + ',' + b.r.Fc; if (k === this.key) return this.kn; this.key = k; if (b.r.Fc != null) return this.kn = b.r.Fc;
      const q = new J.Engine(); q.setCfg(b.cfg); q.warm(100, 20); return this.kn = q.a.thrust / 1e3;
    }
    /* marşla çalıştırma: hazır rölanti (warm) sayılmaz */
    step() { const e = this.e; if (e.starter && e.n2 > .03 && e.n2 < .5) this.crank = true; else if (e.n2 < .02) this.crank = false; if (this.crank && e.flame > .5 && e.n2 > .56) { this.crank = false; this.mark('run'); } }
    ui(tab) { this.step(); if (tab === 'path') this.v.run(); this.c.run(); }

    /* ---------- Başla sekmesi ---------- */
    _pane(v) {
      const bk = this.play.book, F = FAULTS.map(f => f[0]), parts = () => this.count('p:', MAIN), tried = () => this.count('f:', F), hits = () => this.prog.hits(this.prog.cur), meas = () => this.prog.builds.length > 1 || Object.keys(this.prog.cur.r).length > 0;
      const S = [ // [ad, açıklama, sağdaki not, başlandı mı, ne yapar]
        ['Tanı', () => 'Havanın yolunu fandan egzoza kadar izleyin.', () => `${parts()}/${MAIN.length} bölüm`, () => parts() > 0, () => this.part(MAIN.find(i => !this.y['p:' + i]) || 'fan')],
        ['Çalıştır', () => 'Soğuk motoru düğme düğme kendiniz çalıştırın.', () => { const b = bk.best('e-soguk'); return b ? window.JetPlay.STAR(b[0]) : this.y.run ? '✓' : ''; }, () => !!this.y.run, () => this.setTab('edu')],
        ['Zorla', () => 'Kuş atın, kanat koparın, yangın çıkarın; motorun tepkisini izleyin.', () => `${tried()}/${F.length} arıza`, () => tried() > 0, () => this.setTab('free')],
        ['Geliştir', () => this.thrust() < GOAL ? `Kalkışta ${fd(this.thrust())} kN itiyor, hedef ${fd(GOAL)} kN. Ayarlarını değiştirip ölçün.` : 'Bir ayarı değiştirin, hücrede ölçün, bedelini görün.', () => meas() ? `${hits()}/${J.TARGETS.length} hedef` : '', meas, () => this.setTab('test')],
        ['Uçur', () => 'Motoru uçağın kanadına takın; isterseniz sefere çıkın.', () => bk.d.flights.length ? `${fd(bk.d.hours, 1)} saat` : '', () => bk.d.flights.length > 0, () => this.wing()]];
      const now = () => S.findIndex(s => !s[3]()), ol = h('ol.path');
      S.forEach(([n, text, note, , go], i) => { const s = h('small'), r = h('span.rs'), b = h('button.rt', { type: 'button', on: go }, h('b', { text: n }), r, s); v.text(s, text); v.text(r, note); v.cls(b, 'rt', () => now() === i ? 'now' : ''); ol.append(h('li', null, b)); });
      const ask = h('div'); v.el.append(h('h2', { text: 'Motorla başlayın' }), h('p.mut', { text: 'Adımları istediğiniz sırayla açabilirsiniz. Doğrudan uçmak için yukarıdaki Uçuş düğmesine basın.' }), ol, this.play.whyBox(v), ask);
      this.play.rows(v, ask, () => LN.LESSONS.filter(l => !(l.id in bk.d.les)).slice(0, 2).map(l => l.id).join(), () => { const L = LN.LESSONS.filter(l => !(l.id in bk.d.les)).slice(0, 2); return L.length ? [h('h2', { text: 'Merak ettiniz mi?' }), ...L.map(l => h('button.rt', { type: 'button', on: () => this.play.openLesson(l.id) }, h('b', { text: l.t }), h('small', { text: l.q })))] : []; });
    }

    /* ---------- karşılama kartı: motor çalışırken ne olduğunu anlatır ----------
       '' gizli, 0 soğuk, 1 hazırlık, 2 marş, 3 alev, 4 rölanti, 5 güçte */
    phase() {
      const e = this.e, st = this.prog.status; if (this.shut || this.plane() || this.flying() || e.sys.trip || e.f.damage || e.f.fire || e.f.seized || st && st.name !== 'start') return '';
      if (e.flame > .3 && e.n2 >= .56 && !e.starter) return e.n1 > .4 ? '5' : e.tla < 5 ? '4' : '5'; if (e.flame > .3 && e.fuelLever) return '3'; if (e.starter) return '2'; if (st) return '1'; return e.n2 < .03 && !e.fuelLever ? '0' : '';
    }
    _card(v) {
      const e = this.e, el = v.el, t = h('h2', { 'aria-live': 'polite' }), p = h('p'), B = (x, on, c) => h('button' + (c || ''), { type: 'button', text: x, on }), ph = () => el.dataset.s;
      const go = B('Motoru çalıştır', () => { this.prog.run('start'); }, '.go'), gas = B('Gaz kolu nerede?', () => this.flash('tla'), '.go'), push = B('Motoru zorla', () => this.setTab('free'), '.go'), tour = B('Parçaları gez', () => this.part('fan')), hb = h('div.hb', null, go, gas, push, tour);
      el.append(B('×', () => { this.shut = true; v.run(); }, '.x'), t, p, hb); el.querySelector('.x').setAttribute('aria-label', 'Kartı kapat');
      v.add(() => this.tab() === 'path' ? this.phase() : '', s => { el.dataset.s = s; el.hidden = !s; document.body.classList.toggle('hero', !!s); hb.hidden = '123'.includes(s) && !!s; });
      for (const [b, s] of [[go, '0'], [gas, '4'], [push, '5'], [tour, '045']]) v.prop(b, 'hidden', () => !s.includes(ph() || '-'));
      v.text(t, () => ({ 0: `Bu motor ${fd(this.thrust())} kN iter`, 1: 'Motor uyanıyor', 2: 'Basınçlı hava mili döndürüyor', 3: 'Alev tuttu', 4: 'Motor rölantide', 5: 'Motor güçte' })[ph()] || '');
      v.text(p, () => {
        const n2 = fd(e.n2 * 100), F = e.a.thrust / 1e3; switch (ph()) {
          case '0': return `${fd(this.thrust() / 9.80665, 1)} tonluk bir yükü havada tutacak kadar. Önce çalıştırın, sonra zorlayın ve geliştirin; en sonunda uçağa takın, isterseniz uçurun.`;
          case '1': return `Elektrik, yakıt ve marş havası hazırlanıyor. ${(this.prog.status || {}).text || ''}.`;
          case '2': return `Devir %${n2}. Yakıt %22’de açılacak: önce hava akmalı, yoksa alev türbini aşırı ısıtır.`;
          case '3': return `Sıcak gaz türbini, türbin de kompresörü döndürüyor. Devir %${n2}; %60’a yaklaşınca motor kendi kendini döndürür.`;
          case '4': return 'Artık marşa gerek yok. Şimdi gaz kolunu açın ve devrin yükselişini izleyin.';
          case '5': return `Şu an ${fd(F)} kN itiyor. Bunun %${fd(100 * e.a.Fb / Math.max(1, e.a.Fb + e.a.Fc))}’i yanma odasına hiç girmeyen, fanın ittiği soğuk havadan geliyor.`;
        } return '';
      });
    }
  }
  window.JetPath = { Path, MAIN };
})();
