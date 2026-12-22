/* Uçuş: iki motorlu yolcu uçağının (737-800 sınıfı) nokta kütle modeli, kaptan, görev akışı, olaylar ve puanlama.
   Kaptan uçağı uçurur; kullanıcı 1 numaralı motoru ve gaz kollarını yönetir. İtki motor modelinden gelir:
   gaz azsa uçak gerçekten yavaşlar ya da tırmanamaz. DOM kullanmaz; Node'da da çalışır. */
(function (root) {
  'use strict';
  const J = root.JetPhysics || require('./physics.js'), clamp = J.clamp, G = 9.81, KT = .514444, FT = .3048, R0 = 1.225, RAD = Math.PI / 180;
  const nf = (v, d) => (+v).toLocaleString('tr-TR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }), pc = x => '%' + nf(x * 100, 1);
  /* kanat alanı, sürükleme katsayıları, kapalı/kalkış/iniş en yüksek taşıma */
  const AC = { S: 125, cd0: .0185, k: .0405, gear: .018, flap: .06, clC: 1.45, clT: 2.1, clL: 2.7 };
  const COOL = 560;

  const PORTS = {
    SAW: { c: 'İstanbul', n: 'Sabiha Gökçen', el: 95, len: 3000, no: '06', ter: 'sehir' }, ESB: { c: 'Ankara', n: 'Esenboğa', el: 952, len: 3750, no: '03', ter: 'bozkir' },
    ADB: { c: 'İzmir', n: 'Adnan Menderes', el: 126, len: 3240, no: '34', ter: 'sehir' }, AYT: { c: 'Antalya', n: 'Antalya', el: 54, len: 3400, no: '36', ter: 'deniz' },
    ERZ: { c: 'Erzurum', n: 'Erzurum', el: 1757, len: 3810, no: '26', ter: 'dag' }, TZX: { c: 'Trabzon', n: 'Trabzon', el: 32, len: 2640, no: '29', ter: 'deniz' }
  };
  /* bulut tabanı/tepesi yerden; mu: fren tutunması; gust: hamle (m/s) */
  const WX = {
    acik: { n: 'Açık', cover: .15, base: 2200, top: 2700, mu: .3, gust: 0 }, bulut: { n: 'Bulutlu', cover: .85, base: 1100, top: 3900, mu: .3, gust: .8, cloudWet: true },
    yagmur: { n: 'Yağmurlu', cover: 1, base: 700, top: 5200, mu: .2, gust: 1.6, rain: true }, kar: { n: 'Karlı', cover: 1, base: 600, top: 4200, mu: .13, gust: 1.2, rain: true, snow: 1 }
  };
  const TOD = { gun: 'Gündüz', safak: 'Şafak', aksam: 'Akşam', gece: 'Gece' };
  const ROUTES = [
    { id: 'saw-esb', from: 'SAW', to: 'ESB', km: 325, hc: 7050, m: 59, dISA: 3, tod: 'gun', wx: 'acik', lvl: 'Başlangıç', text: 'Kısa ve sakin bir sefer. İlk uçuş için uygun.' },
    { id: 'adb-saw', from: 'ADB', to: 'SAW', km: 345, hc: 7050, m: 60, dISA: 8, tod: 'aksam', wx: 'bulut', lvl: 'Orta', text: 'Akşam seferi. Bulutta buz önlemeyi unutmayın.' },
    { id: 'ayt-saw', from: 'AYT', to: 'SAW', km: 465, hc: 7650, m: 65, dISA: 24, tod: 'gun', wx: 'acik', lvl: 'Orta', text: 'Ağustos sıcağı, dolu uçak. Sıcak hava kalkış itkisini düşürür.' },
    { id: 'esb-erz', from: 'ESB', to: 'ERZ', km: 700, hc: 9150, m: 61, dISA: -16, tod: 'safak', wx: 'kar', lvl: 'Zor', text: 'Kış sabahı. Soğuk yağ, buzlanma, 1.757 metrede karlı pist.' },
    { id: 'saw-tzx', from: 'SAW', to: 'TZX', km: 880, hc: 9150, m: 62, dISA: 0, tod: 'gece', wx: 'yagmur', lvl: 'Zor', text: 'Gece, yağmur ve deniz kenarında kısa pist.' }
  ];

  /* ---------- olaylar ----------
     when(f): tetik koşulu; go(f): arızayı başlatır; steps: [metin, koşul, düğme, yardım]; end(f): sonuç; bad(f): başarısızlık metni; good: 3 yıldız süresi (s) */
  const idle = ['Gazı rölantiye çek', f => f.e.tla < 5, 'tla', f => f.gas(0)], cut = ['Yakıt kolunu kapat', f => !f.e.fuelLever, 'fuel', f => { f.e.fuelLever = false; }];
  const RELIGHT = [idle, ['Yakıt kolunu kapat: türbinde yakıt birikmesin', (f, e, v) => !e.fuelLever || e.flame > .5, 'fuel', cut[3]], ['Ateşlemeyi A+B yap', (f, e) => e.s.ign === 3 || e.flame > .5, 'ign', f => { f.e.s.ign = 3; }], ['Yakıt kolunu yeniden aç', (f, e) => e.fuelLever, 'fuel', f => { f.e.fuelLever = true; }], ['Alev tutsun, N2 %60’ı geçsin', (f, e) => e.flame > .9 && e.n2 > .6, null, null]];
  const EV = {
    birdLo: {
      n: 'Kuş çarpması, V1 öncesi', good: 16, why: 'rto', when: f => f.ph === 'takeoff' && f.v > f.V1 * .62 && f.v < f.V1 - 9, go: f => f.hook('bird'), say: 'Kuş! Kalkıştan vazgeçiyoruz, dur!',
      bad: f => f.gnd ? null : 'Durmak için geç kalındı, uçak havalandı.',
      steps: [['Gazı hemen rölantiye kes', f => f.e.tla < 5, 'tla', f => f.gas(0)], ['Ters itkiyi aç', (f, e) => e.reverser || f.v < 25, 'rev', f => { f.e.reverser = true; }], ['Uçak dursun', f => f.v < 1, null, null]], end: f => { f.rto = true; f.e.reverser = false; f.finish('Kalkıştan güvenle vazgeçildi.'); }
    },
    birdHi: {
      n: 'Kuş çarpması, V1 sonrası', good: 40, why: 'v1', when: f => f.ph === 'takeoff' && !f.gnd && f.agl > 15, go: f => f.hook('bird'), say: 'Kuş çarptı! V1’i geçtik, devam ediyoruz. Gücü koru.',
      steps: [['Güce dokunma, 300 metreye tırmanalım', f => f.agl > 300, null, null], ['Titreşim 3’ün altına inene kadar gazı azalt', (f, e) => e.vib < 3 || !e.fuelLever, 'tla', f => f.gas(f.e.tla - 1.5)], ['10 saniye izle: titreşim artmıyor', (f, e, v) => v.k2 > 10, null, null]],
      tick: (f, v, dt) => { v.k2 = v.k === 2 ? (v.k2 || 0) + dt : 0; }, bad: (f, v) => v.k === 0 && f.agl < 250 && f.e.tla < 60 ? 'Güç alçakta kesildi; uçak tırmanışını kaybetti.' : null, end: f => f.divert('Fan hasarlı. Geri dönüyoruz.')
    },
    fire: {
      n: 'Motor yangını', good: 12, why: 'yangin', when: f => (f.ph === 'takeoff' && f.agl > 150) || (f.ph === 'climb' && f.agl > 700), go: f => { f.e.f.fire = true; }, say: 'Bir numarada yangın uyarısı! Yangın maddelerini uygula.',
      steps: [idle, cut, ['Yangın kolunu çek', (f, e) => e.fireHandle, 'fire', f => { f.e.fireHandle = true; }], ['Söndürücüyü boşalt', (f, e) => !e.f.fire, 'bottle', f => f.hook('bottle')]], end: f => f.divert('Yangın söndü. Tek motorla dönüyoruz.')
    },
    surge: {
      n: 'Kompresör surge', good: 18, why: 'surge', when: f => f.ph === 'climb' && f.h > 2600, go: f => { f.e.f.stall = true; }, say: 'Patlama sesi! Kompresör tıkanıyor, gazı çek.',
      steps: [['Gazı rölantiye çek', f => f.e.tla < 5, 'tla', f => f.gas(0)], ['Kompresör toparlansın', (f, e) => { e.f.stall = false; return e.surge < .01 && e._h.x > 1.05; }, null, null], ['Gazı yavaşça tırmanış gücüne aç', (f, e) => e.n1 > f.n1Climb() - .03 && e.surge < .01, 'tla', f => f.gas(Math.min(90, f.e.tla + .8))]]
    },
    flameout: { n: 'Alev sönmesi', good: 25, why: 'alev', when: f => f.ph === 'descent' && f.h < f.hc - 1500, go: f => { f.e.flame = 0; f.e.s.ign = 0; f.e.emit('flameout'); }, say: 'Bir numara söndü. Yeniden ateşle.', steps: RELIGHT, bad: f => f.e.f.seized ? 'Kilitlenen motor yeniden çalışmaz.' : null },
    oil: {
      n: 'Yağ kaçağı', good: 30, why: 'yag', when: f => f.ph === 'cruise' && f.cruT > 6 || f.ph === 'climb' && f.h > 6500, go: f => { f.e.f.oil = true; }, say: 'Yağ miktarı düşüyor. Basıncı izle, yataklar kilitlenmeden karar ver.',
      steps: [idle, ['Yağ basıncı 13 psi altına inmeden yakıtı kes', (f, e) => !e.fuelLever, 'fuel', cut[3]]], bad: f => f.e.f.seized ? 'Yağsız dönen yatak kilitlendi.' : null, end: f => { f.e.f.oil = false; f.divert('Motoru zamanında durdurduk. En yakın meydana iniyoruz.'); }
    },
    filter: {
      n: 'Yakıt filtresi tıkanması', good: 25, why: 'suzgec', when: f => f.ph === 'climb' && f.h > 3600, go: f => { f.e.f.filter = true; }, say: 'Yakıt filtresi tıkanıyor. Akışı azalt.',
      steps: [['Filtre fark basıncı 18 psid’i geçince fark et', (f, e) => e.sys.dpF > 18 || e.tla < 80, null, null], ['Gazı, fark basıncı 14 psid altına inene kadar azalt', (f, e) => e.sys.dpF < 14, 'tla', f => f.gas(f.e.tla - 1)], ['Yan geçiş vanası açılana dek 12 saniye bekle', (f, e, v) => v.w > 12, null, null]],
      tick: (f, v, dt) => { v.w = v.k === 2 ? (v.w || 0) + dt : 0; }, end: f => { f.e.f.filter = false; f.tell('Filtre yan geçişi açıldı, akış normale döndü. Tırmanış gücüne dönebilirsin.'); }
    },
    fadec: { n: 'FADEC A kanalı arızası', good: 12, why: 'fadec', when: f => f.ph === 'climb' && f.h > 2000 || f.ph === 'cruise', go: f => { f.e.f.chA = true; }, say: 'FADEC kanal değiştirdi. Seçiciyi sağlam kanala al.', steps: [['FADEC seçicisini B yap', (f, e) => e.s.fadec === 2, 'fadec', f => { f.e.s.fadec = 2; }]] },
    ign: {
      n: 'Ateşleyici A arızası', good: 60, why: 'pool', when: f => f.ph === 'start' && f.e.s.ign === 1 && f.e.fuelLever && f.e.n2 > .2, go: f => { f.e.f.ignA = true; }, quiet: true, say: 'Alev yok. Yakıtı kes, motoru üfle, öbür ateşleyiciyi dene.',
      steps: [['Alev yok: yakıt kolunu kapat', (f, e) => !e.fuelLever, 'fuel', cut[3]], ['Kipi KURU yap, birikmiş yakıtı üfle', (f, e) => e.s.mode === 1 && e.sys.pool < .02, 'mode', f => { f.e.s.mode = 1; f.e.starter = true; }], ['Kipi NORMAL, ateşlemeyi B yap', (f, e) => e.s.mode === 0 && e.s.ign >= 2, 'ign', f => { f.e.s.mode = 0; f.e.s.ign = 2; }], ['Yakıtı aç, rölantiye ulaş', (f, e) => e.n2 > .57 && e.flame > .9, 'fuel', f => { if (f.e.n2 > .2) f.e.fuelLever = true; f.e.starter = true; }]], bad: f => f.e.egt > 725 && f.e.n2 < .55 ? 'Sıcak marş: birikmiş yakıt temizlenmeden ateşlendi.' : null
    },
    pas: {
      n: 'Pas geçme', good: 34, why: 'pasgec', when: f => f.ph === 'approach' && f.k > 0 && f.agl < 130 && f.agl > 60 && !f.out, go: f => { f.ga = true; f.gaN++; f.at = false; f.asst = 0; }, say: 'Pistte araç var! Pas geçiyoruz, tam gaz!',
      steps: [['Gazı sonuna kadar aç', (f, e) => e.tla > 95, 'tla', f => f.gas(100)], ['Motor hızlansın: N1 %90’ı geçsin', (f, e) => e.n1 > .88 * e.n1Max(), null, f => f.gas(100)], ['Gücü koru, 450 metreye tırman', f => f.agl > 450, null, f => f.gas(100)]],
      bad: f => f.gnd ? 'Güç geç geldi, tekerler piste değdi.' : null, end: f => { f.ga = f.gs = false; f.k = 0; f.tell('Güzel. Yeniden yaklaşıyoruz: gazı topla, yavaşla.'); }
    },
    relight: { n: 'Motor havada durdu', good: 25, why: 'alev', when: () => false, go: () => { }, say: 'Bir numara durdu! Yeniden ateşle.', steps: RELIGHT, bad: f => f.e.f.seized ? 'Kilitlenen motor yeniden çalışmaz.' : null },
    /* zor görevlere özgü */
    hail: {
      n: 'İki motorda alev sönmesi', good: 45, why: 'dolu', when: f => f.mis && f.mis.id === 'dolu' && f.t > 6, go: f => { f.kill(f.e); f.kill(f.e2); }, say: 'İki motor da söndü! Sen birinciyi ateşle, ben süzülüyorum.', steps: [idle, ['APU gücünü aç: ateşleyiciler elektrik ister', (f, e) => e.sys.v115 > 90 && e.s.power, 'power', f => { f.e.s.power = true; }], ...RELIGHT.slice(1)],
      bad: f => f.agl < 350 ? 'Yere çok yaklaştık; yeniden ateşleme yetişmedi.' : null, end: f => { f.start2 = 1; f.tell('Birinci geldi! İkinciyi de ben çalıştırıyorum.'); f.finish('Motorlar geri geldi, uçak düz uçuşta.'); }
    },
    ash: {
      n: 'Volkanik kül', good: 120, why: 'kul', when: f => f.mis && f.mis.id === 'kul' && f.t > 7, go: f => { f.ash = true; f.kill(f.e); f.kill(f.e2); }, say: 'Motorlar birer birer söndü! Külün içindeyiz. Süzülerek altına iniyorum.',
      steps: [idle, ['Yakıt kolunu kapat: külde ateşleme tutmaz', (f, e) => !e.fuelLever, 'fuel', cut[3]], ['Kül tabakasının altına (4.100 m) süzül; Hızlandır’ı kullan', f => !f.ash, 'bWarp', f => { f.fast = true; }], ['APU gücünü aç: ateşleyiciler elektrik ister', (f, e) => e.sys.v115 > 90 && e.s.power, 'power', f => { f.e.s.power = true; }], ...RELIGHT.slice(2)],
      bad: (f, v) => f.agl < 500 ? 'Yere çok yaklaştık; yeniden ateşleme yetişmedi.' : null, end: f => { f.start2 = 1; f.finish('Motorlar temiz havada geri geldi.'); }
    }
  };
  const CARD = { normal: ['fadec', 'filter', 'surge', 'flameout', 'ign', 'oil', 'pas'], zor: ['birdLo', 'birdHi', 'fire', 'oil', 'surge', 'flameout', 'filter', 'ign', 'pas'] };

  /* ---------- zor görevler ---------- */
  const MIS = [
    { id: 'sicak', name: 'Sıcak yayladan ağır kalkış', to: 'ERZ', at: 'rwy', m: 74, dISA: 24, tod: 'gun', wx: 'acik', text: 'Erzurum, 1.757 metre, 28 °C, 74 ton. Hava ince ve sıcak: motor da kanat da zayıf. Pist bitmeden havalanın.', goal: f => f.agl > 450 && 'Havalandık, 450 metre.' },
    { id: 'tek', name: 'Tek motorla iniş', to: 'ESB', at: 'app', m: 56, dISA: 0, tod: 'gun', wx: 'bulut', dead2: true, text: 'İki numaralı motor kapalı. Bütün itki sizin motorunuzda; yaklaşma hızını siz tutuyorsunuz.' },
    { id: 'hamle', name: 'Fırtınada Trabzon’a iniş', to: 'TZX', at: 'app', m: 58, dISA: 0, tod: 'gece', wx: 'yagmur', gust: 4.2, text: 'Hamleli rüzgâr hızı sürekli bozar, pist kısa ve ıslak. Gazı geç kalmadan düzeltin.' },
    { id: 'dolu', name: 'Dolu fırtınası', real: 'Gerçek olay: 24 Mayıs 1988, TACA 110. Boeing 737-300’ün iki motoru New Orleans yakınında dolu ve yağmurda söndü. Uçak bir sel seddine indi, herkes kurtuldu.', to: 'TZX', at: 'desc', h0: 4600, m: 57, dISA: 3, tod: 'aksam', wx: 'yagmur', text: 'Alçalırken yoğun dolu iki motoru da söndürür. Yere varmadan motorunuzu yeniden ateşleyin.' },
    { id: 'kul', name: 'Kül bulutu', real: 'Gerçek olay: 24 Haziran 1982, British Airways 9. Boeing 747’nin dört motoru Endonezya’da Galunggung’un külünde söndü. Uçak süzülerek külden çıktı ve motorlar yeniden çalıştı.', to: 'SAW', at: 'cruise', h0: 8850, m: 58, dISA: 5, tod: 'gece', wx: 'acik', text: 'Gece seyirde motorlar birer birer susar. Külün içinde ateşleme tutmaz; doğru anı bekleyin.' }
  ];

  /* ---------- uçuş aşamaları: [metin, koşul(f,e), düğme, yardım] ---------- */
  const near = (f, tol) => { const g = f.goalN1(); return g != null && Math.abs(f.e.n1 - g) < tol; };
  const PH = {
    prep: {
      n: 'Kapıda', say: 'Kapılar kapandı. Sağ motor çalışıyor, sol motor sende. Önce uçağı hazırla.', steps: [
        ['APU gücünü aç', (f, e) => e.sys.v28 > 20, 'power', f => { f.e.s.power = true; }], ['Yakıt vanasını ve besleme pompasını aç', (f, e) => e.sys.pf > 18 || e.f.pump && e.s.boost && e.sys.lpvPos > .95, 'lpv', f => { f.e.s.lpv = f.e.s.boost = true; }], ['APU havasını aç: marş bu havayla döner', (f, e) => e.sys.pa > 25, 'air', f => { f.e.s.air = true; }]], next: 'start'
    },
    start: {
      n: 'Motor çalıştırma', say: 'Saha temiz. Bir numarayı çalıştır.', steps: [
        ['Marş vanasını aç', (f, e) => e.starter || e.n2 > .2, 'starter', f => { f.e.starter = true; }], ['Ateşlemeyi A ya da B yap', (f, e) => e.ign || e.flame > .5, 'ign', f => { f.e.s.ign = 1; }],
        ['N2 %22’yi geçince yakıt kolunu aç', (f, e) => e.fuelLever && e.n2 > .2, 'fuel', f => { if (f.e.n2 > .22) f.e.fuelLever = true; }], ['Rölantiye ulaşsın; EGT 725 °C’yi geçerse yakıtı kes', (f, e) => e.n2 > .57 && e.flame > .9, null, null]], next: 'after'
    },
    after: {
      n: 'Çalıştırma sonrası', say: 'Güzel. Elektriği motordan alalım, APU’yu bırakalım.', steps: [
        ['Jeneratörü aç', (f, e) => e.s.gen && (e.sys.kw > 0 || !e.s.genKW), 'gen', f => { f.e.s.gen = true; }], ['Hidroliği aç', (f, e) => e.s.hyd, 'hyd', f => { f.e.s.hyd = true; }], ['Ateşlemeyi ve APU havasını kapat', (f, e) => !e.s.ign && !e.s.air, 'ign', f => { f.e.s.ign = 0; f.e.s.air = false; }], ['APU gücünü kapat', (f, e) => !e.s.power, 'power', f => { f.e.s.power = false; }], [f => f.icy ? 'Buz önlemeyi aç: yağış var, hava soğuk' : 'Buz önleme: hava uygun, kapalı kalabilir', (f, e) => !f.icy || e.s.ai, 'ai', f => { f.e.s.ai = true; }]], next: 'taxi'
    },
    taxi: {
      n: 'Taksi', say: 'Taksi izni var. Gazı biraz aç, uçak yürüsün; sonra azalt.', warp: 4, steps: [
        ['Gazı %15 aç, uçak yürüsün', f => f.v > 4 || f.taxi < 500, 'tla', f => f.gas(15)], ['Rölantiye al; fren kaptanda', f => f.e.tla < 6 || f.taxi < 60, 'tla', f => f.gas(3)], ['Yağ 31 °C’yi geçsin, pist başına gel', (f, e) => e.oilT >= 31 && f.taxi <= 0 && f.v < .3, 'bWarp', f => { f.fast = true; if (f.v < 2 && f.taxi > 0) f.gas(9); else if (f.taxi <= 0) f.gas(0); }]], next: 'takeoff'
    },
    takeoff: {
      n: 'Kalkış', say: 'Kalkış izni var. Önce %40 N1, motorlar eşitlensin.', steps: [
        ['N1’i %40’a getir, motor oturunca devam et', (f, e) => e.n1 > .37, 'tla', f => f.gas(22)], ['Kalkış gücü: N1 ibresini mavi hedefe getir', f => near(f, .015) || !f.gnd, 'tla', f => f.gas(100)], ['Gücü koru: V1 ve dönüş', f => !f.gnd, null, f => f.gas(100)], ['1.500 feete kadar güce dokunma', f => f.agl > 450, null, f => f.gas(100)]], next: 'climb'
    },
    climb: {
      n: 'Tırmanış', say: 'Tırmanış gücü.', warp: 12, steps: [
        ['Gazı tırmanış gücüne çek: N1 mavi hedefte', f => near(f, .015), 'tla', f => f.gas(90)], [f => f.hurt ? 'Dönüş irtifasına tırman; hasarlı motoru zorlama, gücü kaptan öteki motordan alıyor' : 'Seyir irtifasına tırman; Hızlandır’ı kullanabilirsin', f => f.h > f.hc - 60, 'bWarp', f => { f.gas(f.hurt ? 40 : 90); f.fast = true; }]], next: 'cruise'
    },
    cruise: {
      n: 'Seyir', say: 'Seyir irtifası. Hızı gazla tut.', warp: 30, steps: [
        [f => `Mach ${nf(f.Mc, 2)} tut (±0,01), 10 saniye`, f => f.cruOk > 10, 'tla', f => f.auto(.05)], ['Alçalma noktasına kadar bekle; hızlandırınca hızı kaptan tutar', f => f.left <= f.dDesc, 'bWarp', f => { f.auto(.05); f.fast = true; }]], next: 'descent'
    },
    descent: {
      n: 'Alçalma', say: 'Alçalıyoruz. Gaz rölantiye.', warp: 12, steps: [
        ['Gazı rölantiye çek', f => f.e.tla < 5, 'tla', f => f.gas(0)], ['Yaklaşma irtifasına in; bulutta buz önlemeyi aç', f => f.h < f.elev + 640, 'bWarp', f => { f.gas(0); f.fast = true; }]], next: 'approach'
    },
    approach: {
      n: 'Yaklaşma', say: 'Yavaşlıyoruz. Takımlar ve flaplar iniyor, sürükleme artacak: hızı gazla karşıla.', warp: 3, steps: [
        [f => `Hız ${nf(f.Vapp / KT + 8)} kt’ye inene kadar rölantide bekle`, f => f.v * f.sq < f.Vapp + 8 * KT || f.agl < 300, 'tla', f => f.auto(.05)], [f => `Hızı ${nf(f.Vapp / KT)} kt’de tut (+10 / −5)`, f => f.agl < 15 || f.gnd, 'tla', f => f.auto(.05)], ['Teker koyarken gazı kapat', f => f.gnd, 'tla', f => { if (f.agl < 10) f.gas(0); else f.auto(.05); }]], next: 'roll'
    },
    roll: {
      n: 'İniş rulesi', say: 'Yerdeyiz. Ters itki!', steps: [
        ['Ters itkiyi aç', (f, e) => e.rev > .8 || f.v < 28, 'rev', f => { f.e.reverser = true; }], ['Gazı %70’e aç: motor uçağı yavaşlatsın', f => f.e.tla > 55 || f.v < 34, 'tla', f => f.gas(70)], ['60 kt altında gazı kapat, ters itkiyi topla', (f, e) => f.v < 32 && e.tla < 5 && !e.reverser, 'rev', f => { if (f.v < 34) { f.gas(0); f.e.reverser = false; } }], ['Taksi hızına in', f => f.v < 11, null, f => { }]], next: 'taxiin'
    },
    taxiin: { n: 'Kapıya taksi', say: 'Pisti boşalttık. Rölantide kal, türbin soğusun.', warp: 3, steps: [['Rölantide kapıya git', f => f.taxi <= 0 && f.v < .3, 'bWarp', f => { f.gas(f.v < 3 && f.taxi > 60 ? 10 : 0); f.fast = true; }]], next: 'shut' },
    shut: {
      n: 'Kapatma', say: 'Park ettik. Soğumadan yakıtı kesme.', steps: [
        ['APU gücünü aç', (f, e) => e.s.power, 'power', f => { f.e.s.power = true; }], ['Jeneratörü ve hidroliği kapat', (f, e) => !e.s.gen && !e.s.hyd, 'gen', f => { f.e.s.gen = f.e.s.hyd = false; }], [f => `Türbin diski ${COOL} °C altındayken yakıtı kes (şimdi ${nf(f.e.sys.disk)} °C)`, (f, e) => !e.fuelLever, 'fuel', f => { if (f.e.sys.disk < COOL) f.e.fuelLever = false; }], ['Besleme pompasını ve yakıt vanasını kapat', (f, e) => !e.s.boost && !e.s.lpv, 'boost', f => { f.e.s.boost = f.e.s.lpv = false; }]], next: null
    }
  };
  /* Çalıştırmayı engelleyen ters konumlar: listenin yerine geçer, düzelince liste kaldığı yerden sürer. [koşul(f, e, v), adım] */
  const stop = (when, t, key, fix) => [when, [[t, () => false, key, fix]]], PWR = stop((f, e) => !e.s.power && !(e.sys.v28 > 20), 'APU gücünü aç', 'power', f => { f.e.s.power = true; }), LPV = stop((f, e) => !e.s.lpv || !e.s.boost, 'Yakıt vanasını ve besleme pompasını aç', 'lpv', f => { f.e.s.lpv = f.e.s.boost = true; }), NORM = stop((f, e) => e.s.mode > 0 && e.sys.pool < .02, 'Kipi NORMAL yap', 'mode', f => { f.e.s.mode = 0; }),
    HAND = stop((f, e) => e.fireHandle && !e.f.fire, 'Yangın kolunu yerine it', 'fire', f => { f.e.fireHandle = false; }), CHAN = stop((f, e) => !e.s.fadec, 'FADEC seçicisini sağlam kanala al', 'fadec', f => { f.e.s.fadec = f.e.f.chA ? 2 : 1; }), REV = stop((f, e) => e.reverser, 'Ters itkiyi kapat: uçağı durduruyor', 'rev', f => { f.e.reverser = false; });
  const BLOCK = [HAND, stop((f, e) => e.fuelLever && (e.n2 < .05 || f.noF > 12), 'Alev yok: yakıt kolunu kapat', 'fuel', f => { f.e.fuelLever = false; }), stop((f, e) => e.tla > 2 && e.n2 < .2, 'Gazı rölantiye çek', 'tla', f => f.gas(0)), PWR, LPV, stop((f, e) => !e.s.air, 'APU havasını aç', 'air', f => { f.e.s.air = true; }), CHAN, stop((f, e) => !e.fuelLever && e.sys.pool > .03 && e.s.mode !== 1, 'Kipi KURU yap, birikmiş yakıtı üfle', 'mode', f => { f.e.s.mode = 1; f.e.starter = true; }), stop((f, e) => e.s.mode === 1 && e.sys.pool >= .02 && !e.starter, 'Marş vanasını aç: kuru çevirme yakıtı temizlesin', 'starter', f => { f.e.starter = true; }), NORM,
    stop((f, e) => !e.fuelLever && f.k > 1 && !e.s.ign || e.s.ign === 1 && e.f.ignA || e.s.ign === 2 && e.f.ignB, 'Ateşlemeyi sağlam ateşleyiciye al', 'ign', f => { f.e.s.ign = f.e.f.ignA ? 2 : 1; })], BLOCK2 = [HAND, PWR, LPV, CHAN, NORM, stop((f, e, v) => v.k === v.d.steps.length - 1 && !e.fuelLever, 'Yakıt kolunu yeniden aç', 'fuel', f => { f.e.fuelLever = true; }), stop((f, e, v) => v.k === v.d.steps.length - 1 && !e.s.ign, 'Ateşlemeyi A+B yap', 'ign', f => { f.e.s.ign = 3; })];
  const ORDER = Object.keys(PH), LAME = [['Kaptan iki numaralı motorla dönüyor; Hızlandır ile ilerleyebilirsin', () => false, 'bWarp', f => { f.fast = true; }]];

  class Flight {
    /* hook(ad): 3B/ses gerektiren işler (bird, bottle); say(metin): kaptan */
    constructor(o) { this.e = o.e; this._set = o.setTla || (v => { this.e.tla = v; }); this.hook = o.hook || (() => { }); this.log = o.log || (() => { }); this.onSay = o.say || (() => { }); this.onChange = o.onChange || (() => { }); this.rnd = o.rnd || Math.random; this.on = false; this.last = null; this.e.on((t, d) => this._on(t, d)); }

    /* plan: {route | mis, tod, wx, trouble: 'yok'|'normal'|'zor', from: 'kapi'|'rolanti'|'pist', at: bool} */
    start(plan) {
      const e = this.e, r = plan.route ? { ...ROUTES.find(x => x.id === plan.route) } : null, m = plan.mis ? MIS.find(x => x.id === plan.mis) : null, b = r || m; if (!b) return false;
      this.plan = plan; this.route = r; this.mis = m; this.A = PORTS[r ? r.from : m.to]; this.B = PORTS[r ? r.to : m.to]; this.wxId = plan.wx || b.wx; this.wx = { ...WX[this.wxId] }; if (m && m.gust) this.wx.gust = m.gust; this.tod = plan.tod || b.tod;
      this.m = b.m * 1e3; this.m0 = this.m; this.hc = b.hc || 9000; this.km = b.km || 0; this.dISA = this.wxId === 'kar' ? Math.min(b.dISA, -16) : b.dISA; /* kar sıcak havada yağmaz */ this.t = 0; this.T = 0; this.x = 0; this.s = 0; this.gam = 0; this.pit = 0; this.v = 0; this.taxi = 700; this.gear = 1; this.flap = .4; this.spl = 0; this.fast = false; this.w = 1; this.cruT = this.cruOk = 0; this.gu = 0; this.left = this.km * 1e3; this.dDesc = 150e3;
      this.gnd = true; this.elev = this.A.el; this.h = this.elev; this.rwx = 0; this.out = false; this.ash = false; this.ga = false; this.gaN = 0; this.gs = false; this.rto = false; this.dv = null; this.start2 = 0; this.lift = null; this.td = null; this.ref = null; this.helps = 0; this.at = !!plan.at; this.atUsed = 0; this._i = 0; this.marks = {}; this.acc = {}; this.done = null; this.evs = []; this.ev = null; this.seen = []; this.calls = new Set(); this.trail = []; this.fuel0 = 0; this.fuel = 0; this.asst = 0; this.tl2 = null; this.lim = 0; this.sur0 = 0; this.last = null; this.hot = 0; this.spT = -99; this.acl = null; this._gp = 0; this._tr = 0; this.noF = 0; this.rel = 0;
      const at = m ? m.at : { kapi: 'gate', rolanti: 'idle', pist: 'rwy' }[plan.from || 'kapi']; this.at0 = at;
      /* motorlar */
      e.reset(); e.s.guard = true; const e2 = this.e2 = new J.Engine(); e2.s.vent = true; this.dead2 = !!(m && m.dead2);
      if (at === 'app' || at === 'desc' || at === 'cruise') { this.gnd = false; this.elev = this.B.el; this.h = at === 'app' ? this.elev + 600 : m.h0; this.gear = this.flap = 0; }
      this._speeds(); if (at === 'app') { this.v = this.Vapp * 1.12 / this.sq; this.gear = 1; this.flap = .8; this.gs = true; } else if (at === 'desc') this.v = 280 * KT / this.sq; else if (at === 'cruise') { this.hc = this.h; this.v = this.Mc * this.snd; }
      this._env(); for (const q of [e, e2]) { q.alt = this.h; q.mach = this.M; q.dISA = this.dISA; q.reset === 0; q.ambient(); }
      const tl = at === 'app' ? 38 : at === 'cruise' ? 78 : 0;
      if (at !== 'gate') { this._run(e, tl); } else { e.oilT = Math.max(-25, e.Ta - 273.15); e.sys.stT = e.Ta - 273.15; e.s.vent = true; }
      if (this.dead2) { e2.alt = this.h; e2.mach = this.M; e2.update(6); } else this._run(e2, tl); this.gas(tl);
      this.ph = { gate: 'prep', idle: 'taxi', rwy: 'takeoff', app: 'approach', desc: 'descent', cruise: 'cruise' }[at]; this.k = 0; if (at === 'rwy') this.taxi = 0; this.fuel1 = e.fuelUsed; e.fuelUsed = 0; e.lifeUsed = 0; this.sur0 = e.surgeCount; this.on = true;
      /* olay destesi */
      const lv = plan.trouble || 'normal', n = m ? 0 : lv === 'yok' ? 0 : lv === 'zor' ? 2 : this.rnd() < .6 ? 1 : 0, pool = (CARD[lv] || []).filter(k => !(k === 'ign' && at !== 'gate') && k !== plan.last);
      for (let i = 0; i < n && pool.length; i++) this.evs.push(pool.splice(Math.floor(this.rnd() * pool.length), 1)[0]); if (plan.events) this.evs = [...plan.events];
      if (this.evs.includes('birdLo')) this.evs = ['birdLo']; if (m) { if (m.id === 'dolu') this.evs = ['hail']; if (m.id === 'kul') this.evs = ['ash']; }
      this.log(r ? `Uçuş: ${this.A.c} → ${this.B.c}` : 'Zor görev: ' + m.name); this.tell(m ? { sicak: 'Pist başındayız. Bütün güce ihtiyacımız olacak.', tek: 'İki numara kapalı. Hız sende, süzülüş hattı bende.', hamle: 'Rüzgâr hamleli. Hızı hedefte tut, ani sapmaya erken karşılık ver.', dolu: 'Önümüzde kötü bir hücre var. Alçalıyoruz.', kul: 'Dışarıda garip bir ışıma var. Motorları izle.' }[m.id] : PH[this.ph].say); this._phaseIn(); this.onChange(); return true;
    }
    _run(q, tl) { q.warm(tl, 10); q.s.gen = q.s.hyd = true; q.s.power = false; q.s.ign = 0; q.oilT = Math.max(q.oilT, 58); q.s.guard = q === this.e; q.systems(.5); q.sys.v28 = 28; q.sys.v115 = 115; }
    kill(q) { q.flame = 0; if (q === this.e) { q.s.ign = 0; q.emit('flameout'); } else { q.fuelLever = false; } }
    stop() { if (!this.on) return; this.on = false; this.e.f.stall = false; this.log('Uçuş bırakıldı'); this.onChange(); }
    gas(v) { this._set(clamp(v, 0, 100)); }
    tell(t) { this.msg = t; this.msgT = 0; this.onSay(t); }
    call(k, t) { if (this.calls.has(k)) return; this.calls.add(k); this.tell(t); }

    /* ---------- hava ve hızlar ---------- */
    _env() { const a = J.atmosphere(this.h, this.dISA); this.rho = a.P / (J.R * a.T); this.snd = Math.sqrt(1.4 * J.R * a.T); this.sq = Math.sqrt(this.rho / R0); this.M = this.v / this.snd; }
    _speeds() { this._env(); const W = this.m * G, vs = c => Math.sqrt(2 * W / (R0 * AC.S * c)); this.VsC = vs(AC.clC); this.Vr = vs(AC.clT) * 1.1; this.V1 = this.Vr - 3 * KT; this.V2 = vs(AC.clT) * 1.2; this.VsL = vs(AC.clL); this.Vapp = this.VsL * 1.3 + 3 * KT; this.Mc = this.hc > 9000 ? .75 : this.hc > 8000 ? .73 : this.hc > 7300 ? .71 : .68; } // EAS
    get agl() { return Math.max(0, this.h - this.elev); }
    get eas() { return this.v * this.sq; }
    /* yatayla 3° inişte hızı korumak için gereken itki (N) */
    get need() { return Math.max(0, this.m * G * (1 / Math.max(4, this.LD || 9) - Math.sin(3 * RAD))); }
    get thrust() { return this.e.a.thrust + this.e2.a.thrust; }
    n1At(u) { const e = this.e, i = e._n1idle || .21; return i + (e.n1Max() - i) * u; }
    n1Climb() { return this.n1At(.9); }
    /* N1 ibresinin hedefi; hız tutulan aşamalarda yoktur */
    goalN1() { if (this.ev && !this.ev.d.quiet) return null; if (this.ph === 'takeoff') return this.k === 0 ? .4 : this.e.n1Max(); if (this.ph === 'climb' && !this.hurt) return this.n1Climb(); return null; }
    /* hız hedefi (EAS, m/s): [hedef, alt, üst] */
    goalV() {
      if (this.ph === 'cruise') { const c = this.Mc * this.snd * this.sq, d = .01 * this.snd * this.sq; return [c, c - d, c + d]; }
      if (this.ph === 'approach' && this.k > 0) return [this.Vapp, this.Vapp - 5 * KT, this.Vapp + 10 * KT]; if (this.ph === 'climb' || this.ph === 'descent') { const v = this._sched(); return [v, v - 10 * KT, v + 10 * KT]; } return null;
    }
    _sched() { if (this.ph === 'takeoff') return this.V2 + 8 * KT; if (this.dv && this.out) return Math.max(210 * KT, this.VsC * 1.35); const lim = this.agl < 900 ? 210 : this.h < 3048 ? 250 : 285; return Math.min(lim * KT, (this.ph === 'descent' ? .76 : this.Mc) * this.snd * this.sq); }

    /* Otomatik gaz: aşamaya göre güç ya da hız tutar */
    auto(dt, q) {
      const g = this.goalV(), a = this.acl || 0; let u = q ? this.tl2 : this.e.tla;
      if (this.ph === 'takeoff') u = this.k === 0 ? 22 : 100; else if (this.ph === 'climb' && !(this.dv && this.h > this.hc - 200)) u = q && (this.out || this.hurt) ? 97 : this.hurt ? 40 : 90; else if (this.ph === 'descent') u = 0;
      else if (this.ph === 'cruise' || this.ph === 'climb' || this.ph === 'approach') { const t = this.ph === 'approach' ? this.Vapp + (this.k ? 2 * KT : 0) : g ? g[0] : this._sched(); u = this.ph === 'approach' && this.agl < 12 ? 0 : this._pi(dt, t, u, a); }
      else u = 0;
      if (q) this.tl2 = u; else this.gas(u);
    }
    /* hız hatasını ivme isteğine, ivme farkını gaz hızına çevirir; hızlandırılmış zamanda daha sakin davranır */
    _pi(dt, t, u, a) { const er = clamp(t - this.eas, -6, 6), ap = this.ph === 'approach'; return clamp(u + dt * (ap ? 11 : 24) * (er / Math.max(10, 6 * this.w) - a), 0, 100); }

    /* ---------- ana adım: dt motor zamanı ---------- */
    step(dt) {
      if (!this.on) return; const e = this.e, e2 = this.e2; this.t += dt; this.msgT = (this.msgT || 0) + dt; if (this.asst > 0) this.asst -= dt;
      if (e.reverser && !this.gnd && this.agl > 2) { e.reverser = false; this.call('rev' + Math.floor(this.t / 20), 'Havada ters itki kilitli; tekerler yere değince açılır.'); }
      this.noF = this.ph === 'start' && e.fuelLever && e.flame < .02 ? this.noF + dt : 0; this.out = !this.gnd && (e.flame < .1 || !e.fuelLever); if ((this.at || this.cruAuto || this.asst > 0) && !this.out && !this.ev && !['taxi', 'roll', 'taxiin', 'shut', 'prep', 'start', 'after'].includes(this.ph)) { this.auto(dt); if (this.at) this.atUsed += dt; }
      /* 2 numaralı motor: kollar birlikte; birincisi durunca kaptan yönetir */
      if (!this.dead2) { if (this.tl2 == null) this.tl2 = e.tla; if (this.out || this.hurt && this.ph === 'climb' || this.ev && !this.gnd && this.ev.d.n !== EV.hail.n && e.tla < 60) this.auto(dt, 1); else this.tl2 += clamp(e.tla - this.tl2, -60 * dt, 60 * dt); e2.tla = this.tl2; e2.reverser = this.ph === 'roll' || this.ev && this.gnd ? e.reverser || e.n2 < .4 : false; e2.s.ai = e.wet; }
      if (this.start2 && e2.n2 > .08 && !e2.fuelLever) { e2.s.ign = 3; e2.fuelLever = true; e2.tla = 0; }
      e2.alt = this.h; e2.mach = this.M; e2.dISA = this.dISA; e2.update(dt); e.ext = !this.gnd && e2.n2 > .5; e2.ext = e.sys.v28 > 20;
      /* zaman sıkıştırma: yalnız sakin aşamada, olayda ve aşama sonunda 1'e döner */
      const mx = this.maxWarp(), tw = this.fast ? mx : 1; this.w += clamp(tw - this.w, -40 * dt, mx * .8 * dt); this.w = clamp(this.w, 1, Math.max(1, mx));
      const D = dt * this.w; this.T += D; let r = D; while (r > 1e-9) { const h = Math.min(r, .1); this._air(h); r -= h; }
      e.alt = this.h; e.mach = this.M; e.dISA = this.dISA; const cl = this.inCloud; e.wet = !!(this.wx.rain && this.h < this.elev + this.wx.top || this.wx.cloudWet && cl);
      this.dt0 = dt; this._score(dt); this._events(dt); if (this.on) this._phase(dt); if (this.on) this._calls();
      this._tr = (this._tr || 0) + D; if (this._tr > 4) { this._tr = 0; this.trail.push([+(this.x / 1e3).toFixed(2), Math.round(this.h), this.ph]); if (this.trail.length > 700) this.trail = this.trail.filter((_, i) => i % 2); }
    }
    /* kalan yol (m): alçalmada ve yaklaşmada süzülüş hattından */
    get dist() { if (!this.route || this.gnd && this.ph !== 'takeoff') return 0; const ap = this.ph === 'approach' ? this.agl / Math.tan(3 * RAD) : null; return ap != null ? ap : this.ph === 'descent' ? Math.max(0, this.h - this.elev - 600) / Math.tan(3.6 * RAD) + 16e3 : Math.max(0, this.left); }
    get icy() { return this.e.wet && this.e.T2 < 281 && this.e.T2 > 252; }
    get inCloud() { const b = this.elev + this.wx.base, t = this.elev + this.wx.top; return this.wx.cover > .6 && this.h > b && this.h < t; }
    maxWarp() {
      if (this.ev) return this.ash && this.ev.k === 2 ? 10 : 1; const p = PH[this.ph]; if (!p.warp) return 1;
      if (this.ph === 'taxi') return this.k < 2 || this.taxi < 40 ? 1 : 4; if (this.ph === 'climb') return this.k < 1 && !this.out ? 1 : this.hc - this.h < 120 ? 3 : p.warp; if (this.ph === 'cruise') return this.k < 1 && !this.out && !this.mis ? 1 : this.left - this.dDesc < 6e3 ? 3 : Math.round(clamp((this.cruD || 0) / this.v / 40, 6, p.warp)); /* seyir yaklaşık 40 saniye sürsün */ if (this.ph === 'descent') return this.h - this.elev < 1000 ? 2 : p.warp;
      if (this.ph === 'approach') return this.agl < 300 ? 1 : p.warp; return p.warp;
    }
    /* seyir hızlandırılınca hızı kaptan tutar; hız yakalama becerisi gerçek zamanda ölçülür */
    get cruAuto() { return this.ph === 'cruise' && this.w > 2 && !this.ash; }
    get canWarp() { return this.maxWarp() > 1; }

    /* Uçağın hareketi: kaptan hattı tutar, hız itki ve sürüklemeden çıkar */
    _air(dt) {
      this._env(); const W = this.m * G, q = .5 * this.rho * this.v * this.v, S = AC.S, T = this.thrust; this.fuel += (this.e.wf + this.e2.wf) * dt; this.m -= (this.e.wf + this.e2.wf) * dt;
      const ap = this.ph === 'approach', to = this.ph === 'takeoff'; let gt = 0, a;
      /* kanatçık ve iniş takımı: kaptan */
      const fT = this.gnd ? (['roll'].includes(this.ph) ? 1 : ['taxiin', 'shut', 'prep', 'start'].includes(this.ph) ? 0 : .4) : ap && this.ga ? .5 : ap ? clamp((215 * KT - this.eas) / (215 * KT - this.Vapp * 1.05), .15, 1) : this.eas < 195 * KT && this.ph !== 'descent' ? .4 : 0, gT = this.gnd || ap && !(this.ga && this.agl > 160) && (this.agl < 560 || this.eas < 175 * KT) || to && this.agl < 25 ? 1 : 0;
      this.flap += clamp(fT - this.flap, -dt / 18, dt / 14); this.gear += clamp(gT - this.gear, -dt / 8, dt / 8); this.spl += clamp((this.gnd && (this.ph === 'roll' || this.ev && this.v > 5) ? 1 : 0) - this.spl, -dt / 1.5, dt / .8);
      const cl = this.gnd ? .25 : Math.min(2.8, W * Math.cos(this.gam) / Math.max(1, q * S)), mc = Math.max(0, this.M - .72), cd = AC.cd0 + AC.k * cl * cl + AC.gear * this.gear + AC.flap * this.flap + 20 * mc ** 4 + (this.spl > .05 ? .05 * this.spl : 0), drag = q * S * cd; this.LD = cl / cd;
      if (this.gnd) {
        const N = Math.max(0, W - q * S * cl * (1 - .8 * this.spl)), hold = this._brake(); let f = T - drag - .014 * N * Math.min(1, this.v * 3); if (hold > 0) f -= hold * W; a = f / this.m; if (this.v + a * dt < 0) { a = -this.v / dt; } this.v = Math.max(0, this.v + a * dt); this.gam = 0;
        const rot = to && !this.ev && this.eas > this.Vr || to && this.ev && this.eas > this.Vr; this.pit += clamp((rot ? 13 : 0) - this.pit, -2 * dt, 3 * dt); if (rot && this.pit > 7.5) { this.gnd = false; this.lift = { left: this.A.len - this.rwx, v: this.eas }; }
        this.h = this.elev; this.rwx += this.v * dt; if (['taxi', 'taxiin'].includes(this.ph)) this.taxi -= this.v * dt;
      } else {
        const gu = this.wx.gust; let dg = 0; this.gu += clamp((Math.sin(this.T * .37) * .55 + Math.sin(this.T * .83 + 1.7) * .45 + Math.sin(this.T * 1.9 + .4) * .3) * gu - this.gu, -2.2 * dt, 2.2 * dt); if (this.w > 2 || this.agl > 1500) this.gu *= 1 - Math.min(1, dt); dg = this._dg(); // hamle hız göstergesini bozar; uygulanmadığı adımda da izlenir ki sonradan sıçramasın
        const Vt = this._sched() / this.sq, low = this.v < (this.flap > .7 ? this.VsL : this.flap > .3 ? this.VsL * 1.12 : this.VsC) / this.sq * 1.08, lvl = h => Math.asin(clamp((h - this.h) * .06, -16, 26) / Math.max(40, this.v));
        const hold = (lo, hi) => { const ac = clamp((Vt - this.v) * .1, -.6, .7); return clamp(Math.asin(clamp((T - drag) / W - ac / G, -.3, .3)), lo * RAD, hi * RAD); };
        if (to) gt = hold(1, 15); else if (this.ph === 'climb') { gt = hold(this.out ? -2 : 0, 12); gt = Math.min(gt, Math.max(lvl(this.hc), 0)); } else if (this.ph === 'cruise') gt = this.ev && this.ash ? hold(-6, 0) : this.out && this.dead2 ? hold(-6, 0) : lvl(this.hc); else if (this.ph === 'descent') { gt = Math.max(hold(-6, this.ev || this.out ? 1 : -1), Math.min(0, lvl(this.elev + 600))); if (this.ev && !this.out) gt = hold(-6, 0); }
        else if (ap && this.ga) gt = clamp(hold(1, 12), this.e.n1 > .75 ? 1 * RAD : -3 * RAD, 12 * RAD);
        else if (ap) { if (!this.gs) { gt = lvl(this.elev + 600); if (this.eas < (this.gaN ? 160 : 190) * KT && this.agl > (this.gaN ? 560 : 0)) this.gs = true; } else if (this.agl > 15) gt = -3 * RAD; else gt = -Math.max(.75, 3 * this.agl / 15 * .9) * RAD - Math.max(0, this.Vapp - 6 * KT - this.eas) * .004; }
        if (low && !(ap && this.agl < 60)) { gt = Math.min(gt, -3 * RAD - (ap ? 1.5 * RAD : 0)); if (!this.lame && !this.ev) this.call('low' + Math.floor(this.T / 25), 'Hız çok düşük, gaz ver!'); this.acc.low = (this.acc.low || 0) + dt; }
        this.gam += clamp(gt - this.gam, -.035 * dt - (ap && this.agl < 20 ? .02 * dt : 0), (.035 + (ap && this.agl < 20 ? .05 : 0)) * dt);
        a = (T - drag) / this.m - G * Math.sin(this.gam); this.v = Math.max(20, this.v + a * dt + (gu && this.agl < 1500 && this.w < 2.5 ? dg : 0)); this.h += this.v * Math.sin(this.gam) * dt;
        const clA = this.flap > .5 ? .85 : this.flap > .2 ? .45 : .2, al = clamp((cl - clA) / 5.2 / RAD, -3, 12); this.pit += clamp(this.gam / RAD + al - this.pit, -2.5 * dt, 2.5 * dt); if (this.pit > 16) this.pit = 16;
        if (this.h <= this.elev && (ap || this.ph === 'descent')) { this.h = this.elev; this.gnd = true; this.td = { vs: -this.v * Math.sin(this.gam), v: this.eas, x: 350 + Math.max(0, this.eas - this.Vapp) * 45 }; this.rwx = this.td.x; this.call('td', this.td.vs < 1.6 ? 'Temas. Güzel iniş.' : this.td.vs < 2.8 ? 'Temas.' : 'Sert indik!'); }
        this.rwx += 0;
      }
      this.acl = this.acl == null ? a : this.acl + (a - this.acl) * Math.min(1, dt / .5); this.vs = this.v * Math.sin(this.gam); const dx = this.v * Math.cos(this.gam) * dt; this.s += dx; this.x += dx; if (this.route && !this.gnd) this.left -= dx;
      if (this.ph === 'cruise') this.elev += clamp(this.B.el - this.elev, -8 * dt, 8 * dt);
    }
    _dg() { const g = this.gu - (this._gp || 0); this._gp = this.gu; return g; }
    /* Kaptanın freni (g): park, taksi hız sınırı, iniş ve kalkıştan vazgeçme */
    _brake() {
      const p = this.ph, v = this.v, mu = this.wx.mu; if (['prep', 'start', 'after', 'shut'].includes(p)) return 1; if (p === 'takeoff') return this.ev && this.ev.d === EV.birdLo ? (this.e.tla < 40 ? mu : 0) : this.k === 0 && v < 2 ? 1 : 0;
      if (p === 'taxi' || p === 'taxiin') return this.taxi <= 0 ? .25 : v * v > 2 * .8 * this.taxi ? .12 : v > 9.5 ? .08 : 0; if (p === 'roll') return v > 10 ? Math.min(mu, .24) * (this.t - this.tRoll > 1.5 ? 1 : 0) : v > 8 ? .05 : 0; return 0;
    }

    /* ---------- aşamalar ---------- */
    _phaseIn() { const p = this.ph; if (p === 'cruise') this.cruD = this.left - this.dDesc; this.k = 0; this.tPh = this.t; if (p === 'roll') this.tRoll = this.t; if (p === 'taxiin') this.taxi = 420; if (p === 'takeoff') { this.rwx = 60; this._speeds(); } if (p === 'approach') { this._speeds(); this.elev = this.B.el; } if (p === 'descent') this.elev = this.B.el; if (p === 'cruise') { this.cruT = this.cruOk = 0; if (this.route) this.dDesc = (this.hc - this.B.el - 600) / Math.tan(3.35 * RAD) + 22e3; } if (p === 'climb' && this.dv) this.k = 1; }
    go(p) { this.ph = p; this._phaseIn(); this.tell(PH[p].say); this.log('Aşama: ' + PH[p].n); this.onChange(); }
    /* motor 1 durmuş, kaptan ikinciyle dönüyor */
    get lame() { return !!this.dv && this.e.flame < .1 && this.ph !== 'shut'; }
    /* fanı hasarlı motorla dönüş: tırmanış gücünü iki numara verir */
    get hurt() { return !!this.dv && this.e.f.damage > 0; }
    get blk() {
      const e = this.e, v = this.ev; if (!v && e.reverser && this.gnd && ['taxi', 'takeoff', 'taxiin'].includes(this.ph)) return REV[1]; if (e.flame > .02 || (v ? !['flameout', 'relight', 'hail', 'ash'].includes(v.id) : this.ph !== 'start')) return null;
      const b = (v ? BLOCK2 : BLOCK).find(x => x[0](this, e, v)); return b ? b[1] : null;
    }
    get steps() { const b = this.blk; if (b) return b; if (this.lame && !this.ev) return LAME; return this.ev && !(this.ev.d.quiet && !this.ev.shown) ? this.ev.d.steps : PH[this.ph].steps; }
    get stepK() { if (this.blk || this.lame && !this.ev) return 0; return this.ev && !(this.ev.d.quiet && !this.ev.shown) ? this.ev.k : this.k; }
    stepText(s) { return typeof s[0] === 'function' ? s[0](this) : s[0]; }
    get phaseName() { return PH[this.ph].n; }
    /* "Bu adımı yap": sıradaki adımı uygular */
    help(quiet) { const s = this.steps[this.stepK]; if (!s || !s[3]) return false; if (!quiet) { this.helps++; if (!this.ev && ['cruise', 'approach'].includes(this.ph)) this.asst = 8; } s[3](this); return true; } // hız tutmada 8 saniye kaptan ayarlar
    _phase(dt) {
      if (this.ev) return; const P = PH[this.ph], e = this.e; if (this.ph === 'cruise') { this.cruT += dt; this.cruOk = Math.abs(this.M - this.Mc) < .01 ? this.cruOk + dt : 0; if (this.mis && this.mis.id === 'kul') return; }
      if (this.out && ['climb', 'cruise', 'descent', 'approach'].includes(this.ph) && !this.dv && !this.mis) { if (e.f.damage > .7 || this.rel > 1) { e.fuelLever = false; this.divert('Bu motor sürekli duruyor. Kapalı kalsın, tek motorla dönüyoruz.'); } else { this.rel++; this._begin('relight'); } return; }
      if (this.dv && this.out) { // tek motorla dönüş: motor 1 güvende, kaptan ikinciyle uçar
        if (this.ph === 'climb' && this.h > this.hc - 80 || this.ph === 'cruise') { this.go('descent'); return; } if (this.ph === 'takeoff' && this.agl > 450) { this.go('climb'); return; } if (this.ph === 'climb') return;
        if (this.ph === 'descent') { if (this.h < this.elev + 640) this.go('approach'); return; } if (this.ph === 'approach') return;
      }
      if (this.dv && this.gnd && e.flame < .1) { if (this.ph === 'approach') { this.go('roll'); this.tell('Yerdeyiz. Fren ve ters itki bende.'); } if (this.ph === 'roll') { if (this.v < 11) this.finish('Tek motorla güvenle indik.'); return; } }
      /* yerde motor durursa liste başa döner; marş edilemeyen motorla uçulmaz */
      if (['prep', 'start'].includes(this.ph) && e.flame < .05 && e.n2 < .5 && (e.f.sav || e.f.seized)) { this.fail(e.f.sav ? 'Marş motoru arızalandı; uçak kapıda kaldı.' : 'Motor kilitlendi; uçak kapıda kaldı.'); return; } if (this.gnd && e.f.stall && e.tla < 5) e.f.stall = false;
      if (this.ph === 'start' && this.k === 3 && !e.fuelLever && e.flame < .05 && e.n2 < .5) { this.k = 2; this.onChange(); }
      if (this.ph === 'start' && this.k > 0 && !e.starter && e.n2 < .5 && e.flame < .05) { this.k = 0; this.call('re' + Math.floor(this.t / 12), e.sys.trip ? 'Koruma yakıtı kesti. İçerideki yakıtı üfle, sonra yeniden dene.' : 'Marş kesildi. Baştan alalım.'); this.onChange(); }
      if (this.gnd && e.flame < .05 && e.n2 < .5 && !this.dv) { if (['after', 'taxi'].includes(this.ph)) { this.go('prep'); this.tell('Motor durdu. Baştan çalıştıralım.'); return; } if (this.ph === 'takeoff' && !this.mis && this.eas < this.V1) { this.fail('Motor kalkışta durdu; kaptan kalkıştan vazgeçti.'); return; } }
      if (this.ph === 'approach' && !this.ga && !this.out && this.gaN < 1 && this.agl < 90 && this.agl > 40 && this.eas > this.Vapp + 25 * KT) { this._begin('pas', 'Çok hızlıyız, pist yetmez. Pas geçiyoruz, tam gaz!'); return; }
      if (['prep', 'after', 'shut'].includes(this.ph) && this.k) { const i = P.steps.findIndex(s => !s[1](this, e, this)); if (i >= 0 && i < this.k) { this.k = i; this.onChange(); } } // geri alınan adım yeniden istenir
      if (this.dv && this.ph === 'takeoff' && this.agl > 250) { this.go('climb'); return; }
      let g = 0; while (this.k < P.steps.length && P.steps[this.k][1](this, e, this) && g++ < 9) { this.k++; this.onChange(); }
      if (this.mis && this.mis.goal) { const d = this.mis.goal(this); if (d) { this.finish(d); return; } }
      if (this.ph === 'approach' && this.gnd && this.k < 2) this.k = 2; if (this.k >= P.steps.length) { if (this.mis && this.ph === 'roll') this.finish('Uçak durdu, yolcular güvende.'); else if (P.next) this.go(this.dv && P.next === 'cruise' ? 'descent' : P.next); else this.finish('Uçuş tamamlandı.'); }
      if (this.on && this.gnd && this.ph === 'takeoff' && this.rwx > this.A.len) this.fail('Pist bitti; uçak havalanamadı.');
      if (this.on && this.gnd && this.ph === 'roll' && this.rwx > this.B.len && this.v > 12) { this.over = true; this.fail('Pist sonunu aştık.'); }
      if (this.on && !this.gnd && this.ph === 'approach' && this.eas < this.VsL * 1.03 && this.agl > 5) this.fail('Uçak tutunma kaybına yaklaştı; kaptan pas geçti.');
    }
    divert(t) { this.dv = t; this.tell(t); this.B = this.A; this.fast = true; this.hc = Math.max(this.elev + 1500, Math.min(this.h + (this.h < this.elev + 1500 ? 1500 : 0), this.elev + 6000)); this._speeds(); this.wx = { ...this.wx }; this.left = 0; this.dDesc = 1; if (this.h > this.elev + 2500 || this.ph === 'cruise') this.go('descent'), this.tell(t); }

    /* ---------- olaylar ---------- */
    _begin(k, say) { const d = EV[k]; this.ev = { id: k, d, k: 0, t: 0, m: 0, shown: !d.quiet }; this.w = 1; d.go(this); if (!d.quiet) this.tell(say || d.say); this.log('Olay: ' + d.n); this.onChange(); }
    _events(dt) {
      if (!this.ev) { const i = this.evs.findIndex(k => EV[k].when(this)); if (i >= 0 && !this.dv) this._begin(this.evs.splice(i, 1)[0]); else if (!this.gnd && !this.dv && !this.mis) { const e = this.e, k = e.f.fire ? 'fire' : e.f.oil ? 'oil' : e.f.stall ? 'surge' : null; if (k) this._begin(k); } /* Serbest sekmesinden verilen arıza da olaydır */ return; }
      const v = this.ev, d = v.d, e = this.e; v.t += dt; if (d.quiet && !v.shown && v.t > 6) { v.shown = true; this.tell(d.say); this.onChange(); } if (d.quiet && !v.shown) return; if (d.tick) d.tick(this, v, dt);
      if (this.ash && this.h < 4100) { this.ash = false; this.tell('Külden çıktık! Şimdi ateşle.'); } if (this.ash) e.flame = 0; // külde alev tutmaz
      const b = d.bad && d.bad(this, v); if (b) { this._endEv(false, b); if (this.on && this.mis) this.fail(b); else if (this.on && e.f.seized) this.divert('Motor kilitlendi. Tek motorla iniyoruz.'); else if (this.on && v.id === 'birdLo') this.divert('Geç kaldık, havalandık. Fan hasarlı, geri dönüyoruz.'); return; }
      const lim = d.good * 4 + (this.ash != null && v.id === 'ash' ? 400 : 60); if (v.t > lim) { this._endEv(false, 'Süre doldu.'); if (this.mis) this.fail('Süre doldu.'); else if (this.out || e.f.fire || v.id === 'birdHi') { e.f.fire = false; this.divert('Ben hallediyorum, dönüyoruz.'); e.fuelLever = false; } else if (e.f.stall) { e.f.stall = false; this.gas(0); this.tell('Gazı ben çektim, kompresör toparlandı. Gücü yavaşça geri ver.'); } return; }
      while (v.k < d.steps.length && d.steps[v.k][1](this, e, v)) { v.k++; this.onChange(); } if (v.k >= d.steps.length) { this._endEv(true); if (d.end) d.end(this); else this.tell('Aferin, motor sağlam. Uçuşa devam.'); }
    }
    _endEv(ok, why) { const v = this.ev, good = v.d.good; this.ev = null; if (v.id === 'pas' && !ok) { this.ga = this.gs = false; this.k = 0; } const s = ok ? clamp(1 - Math.max(0, v.t - good) / (good * 3), .4, 1) : 0; this.seen.push({ id: v.id, n: v.d.n, ok, t: v.t, why: why || '' }); this.marks['ev:' + v.id + this.seen.length] = { n: v.d.n, got: 20 * s, max: 20, note: ok ? `${nf(v.t)} saniyede çözüldü` : why }; if (!ok) this.tell(why); this.onChange(); }
    _on(t, d) { if (!this.on) return; if (t === 'surge' && !this.ev && !this.e.f.stall) this.acc.surge = (this.acc.surge || 0) + 1; if (t === 'trip') { this.acc.trip = d; if (this.gnd && this.ph !== 'takeoff') return; } if (t === 'hotstop') this.acc.hot = d; }

    /* ---------- kaptan çağrıları ---------- */
    _calls() {
      const k = this.eas / KT; if (this.ph === 'takeoff' && !this.ev) { if (k > 80 && this.gnd) this.call('80', 'Seksen.'); if (this.eas > this.V1) this.call('v1', 'V1.'); if (this.eas > this.Vr) this.call('vr', 'Dönüş.'); if (this.agl > 12) this.call('pos', 'Pozitif tırmanış. Takımlar yukarı.'); }
      if (this.ph === 'roll' && this.e.tla > 20 && this.e.rev < .3 && this.t - this.tRoll > 2.5) this.call('gaz', 'Gaz hâlâ açık! Kapat ya da ters itkiyi aç.');
      if (this.ph === 'climb' && this.h > 3048) this.call('10k', 'On bin feet. Hızlanıyoruz.'); if (this.ph === 'approach') { if (this.agl < 300 && !this.gnd) this.call('1000', 'Bin feet. Hız kontrol.'); if (this.agl < 152 && this.agl > 90) this.call('500', 'Beş yüz.'); if (this.agl < 60) this.call('200', 'İki yüz. İniyoruz.'); if (!this.gnd) for (const [m, t] of [[15.3, 'Elli.'], [12.2, 'Kırk.'], [9.2, 'Otuz, gaz kapat.'], [6.1, 'Yirmi.'], [3, 'On.']]) if (this.agl < m) this.call(t, t); }
      this._speedCalls(k);
      if (this.icy && !this.e.s.ai && this.e.n2 > .5 && !['start', 'after', 'shut', 'roll'].includes(this.ph)) this.call('ai' + this.ph, this.inCloud ? 'Buluttayız, hava soğuk. Buz önlemeyi aç.' : 'Yağış var, hava soğuk. Buz önlemeyi aç.');
      if (this.e.s.ai && !this.e.wet && this.ph === 'cruise') this.call('aioff', 'Bulutun üstündeyiz, hava kuru. Buz önlemeyi kapatabilirsin.');
    }

    /* yaklaşmada hız uyarıları; gaz uzun süre açık unutulursa kaptan çeker */
    _speedCalls(k) {
      if (this.ph === 'approach' && this.t - this.tPh > 480) { this.fail('Yakıt azaldı; kaptan inişi kendisi tamamladı.'); return; }
      if (this.ph !== 'approach' || this.gnd || this.out || this.ev || this.at || this.hurt || this.lame) { this.hot = 0; return; }
      const d = k - this.Vapp / KT, say = t => { if (this.t - (this.spT || -99) < 14) return; this.spT = this.t; this.tell(t); };
      if (this.k < 1) { this.hot = this.e.tla > 25 && d > 12 && this.t - this.tPh > 5 ? (this.hot || 0) + this.dt0 : 0; if (this.hot > 3) say('Yavaşlamamız gerek. Gazı rölantiye çek.'); }
      else { this.hot = d > 45 ? (this.hot || 0) + this.dt0 : 0; if (d > 14) say('Hız yüksek, gazı azalt.'); else if (d < -7 && this.acl < .1 && this.agl > 25) say('Hız düşüyor, gaz ekle.'); }
      if (this.hot > 30) { this.hot = 0; this.helps++; this.gas(0); this.spT = this.t; this.tell('Gazı ben çektim, çok hızlıydık. Hız göstergesini izle.'); }
    }

    /* ---------- puan ---------- */
    _avg(k, err, dt) { const a = this.acc[k] || (this.acc[k] = [0, 0]); a[0] += err * dt; a[1] += dt; }
    _score(dt) {
      const e = this.e, half = this.at ? .5 : 1; if (this.ph === 'start') this.acc.egt = Math.max(this.acc.egt || 0, e.egt); if (this.ph === 'takeoff' && e.n1 > .8 && this.acc.oil == null) this.acc.oil = e.oilT;
      if (this.ph === 'takeoff' && this.gnd && e.n1 > .85 && (!this.ref || e.a.thrust > this.ref.F)) this.ref = { F: e.a.thrust, W: e.a.W0, rho: this.rho, ff: e.a.ff, h: this.h };
      if (!this.ev && !(this.out && !this.gnd) && !this.lame) {
        if (this.ph === 'takeoff' && this.eas > 80 * KT) this._avg('to', Math.min(1, Math.abs(e.n1 - e.n1Max()) / .05) + (1 - half), dt); if (this.ph === 'climb' && !this.out && !this.hurt && this.t - this.tPh > 6) this._avg('cl', Math.min(1, Math.abs(e.n1 - this.n1Climb()) / .06) + (1 - half), dt);
        if (this.ph === 'cruise' && !this.out && this.cruT > 5 && this.route && !this.cruAuto) this._avg('cr', clamp((Math.abs(this.M - this.Mc) - .006) / .025, 0, 1) + (1 - half), dt);
        if (this.ph === 'approach' && this.k >= 1 && !this.gnd && this.agl < 420 && !this.out) { const d = (this.eas - this.Vapp) / KT; this._avg('ap', clamp((d > 0 ? d - 6 : -d - 3) / 14, 0, 1) + (1 - half), dt); }
      }
      if (e.egt > J.LIM.EGT || e.n1 > 1.045 || e.n2 > 1.055 || this.gnd === false && e.n2 > .5 && e.oilP < 13 && !this.ev) this.lim += dt;
      if (e.sys.ice > .35 && !this.gnd) this.acc.ice = Math.max(this.acc.ice || 0, e.sys.ice);
    }
    _total() {
      const M = this.marks, A = this.acc, put = (k, n, max, s, note) => { M[k] = { n, max, got: max * clamp(s, 0, 1), note }; }, avg = k => A[k] && A[k][1] > 1 ? 1 - Math.min(1, A[k][0] / A[k][1]) : null, e = this.e;
      if (this.at0 === 'gate' && A.egt) put('st', 'Motor çalıştırma', 10, A.egt < 725 ? 1 : 1 - (A.egt - 725) / 60, `en yüksek EGT ${nf(A.egt)} °C`); if (A.oil != null) put('oil', 'Kalkıştan önce ısınma', 5, (A.oil - 11) / 20, `yağ ${nf(A.oil)} °C`);
      for (const [k, n, mx, t] of [['to', 'Kalkış gücü', 15, 'N1 hedefe uyum'], ['cl', 'Tırmanış gücü', 10, 'N1 hedefe uyum'], ['cr', 'Seyir hızı', 10, 'Mach tutma'], ['ap', 'Yaklaşma hızı', 20, 'hız tutma']]) { const s = avg(k); if (s != null) put(k, n, mx, s, `${t} %${nf(s * 100)}`); }
      if (this.lift && this.mis && this.mis.id === 'sicak') put('lf', 'Pist payı', 15, this.lift.left / 700, `kalkışta kalan pist ${nf(Math.max(0, this.lift.left))} m`);
      if (this.td) { put('td', 'Teker koyma', 10, 1 - Math.max(0, this.td.vs - 1.4) / 2.2 - Math.max(0, Math.abs(this.td.v - this.Vapp) / KT - 8) / 30, `${nf(this.td.vs, 1)} m/s, ${nf(this.td.v / KT)} kt`); if (this.v < 12) put('rl', 'Durma', 5, (this.B.len - this.rwx) / 500, `kalan pist ${nf(Math.max(0, this.B.len - this.rwx))} m`); }
      if (this.ph === 'shut') put('co', 'Kapatmadan önce soğutma', 10, A.hot ? 1 - (A.hot - COOL) / 60 : 1, A.hot ? `disk ${nf(A.hot)} °C iken kesildi` : 'disk yeterince soğudu');
      if (A.ice) put('ice', 'Buz önleme', 10, 1 - (A.ice - .35) / .5, `fanda en çok %${nf(A.ice * 100)} buz`); put('lim', 'Motor sınırları', 10, 1 - this.lim / 12 - (A.surge || 0) * .4 - (A.trip ? .6 : 0), A.trip ? 'koruma motoru kesti: ' + A.trip : A.surge ? `${A.surge} kez surge` : this.lim > .5 ? `${nf(this.lim)} saniye sınır dışı` : 'hiçbir sınır aşılmadı');
      const L = Object.values(M), got = L.reduce((a, x) => a + x.got, 0), max = L.reduce((a, x) => a + x.max, 0); return Math.round(clamp(100 * got / max - this.helps * 1.5, 0, 100));
    }
    finish(t) { if (!this.on) return; const p = this._total(); const st = p >= 85 ? 3 : p >= 68 ? 2 : p >= 45 ? 1 : 0, miss = this.seen.filter(x => !x.ok); /* çözülemeyen olay yıldızı sınırlar */ this._close(true, t, p, Math.min(st, miss.some(x => ['birdLo', 'fire'].includes(x.id)) ? 1 : miss.length ? 2 : 3)); }
    fail(t) { if (!this.on) return; const p = Math.round(Math.min(40, this._total() * .4) * (this.mis ? 1 : (ORDER.indexOf(this.ph) + 1) / ORDER.length)); /* yarıda kalan uçuş, geldiği aşama kadar puan alır */ this._close(false, t, p, 0); }
    _close(ok, t, p, st) {
      this.on = false; const e = this.e; this.last = { id: this.mis ? this.mis.id : this.route.id, mis: !!this.mis, name: this.mis ? this.mis.name : `${this.A.c} → ${this.dv ? this.A.c + ' (geri dönüş)' : this.B.c}`, ok, text: t, score: p, stars: st, marks: Object.values(this.marks), min: this.T / 60, fuel: this.fuel, life: e.lifeUsed, ev: this.seen, helps: this.helps, at: this.atUsed > 5, trail: this.trail, td: this.td, egt: this.acc.egt || null, gate: this.at0 === 'gate', tod: this.tod, one: !!this.dv && e.flame < .1 || this.dead2, daily: this.plan.daily, real: this.mis && this.mis.real };
      this.tell(ok ? st === 3 ? 'Kusursuz iş. Seninle yine uçarım.' : st === 2 ? 'İyi uçuştu.' : 'İndik. Birkaç şeyi konuşalım.' : t); this.log(`${this.last.name}: ${p} puan, ${st} yıldız`); this.onChange();
    }

    /* 3B sahne durumu */
    world() {
      const p = this.ph, place = !this.gnd ? 'air' : ['prep', 'start', 'after', 'shut'].includes(p) ? 'apron' : ['taxi', 'taxiin'].includes(p) ? 'taxi' : 'rwy', B = p === 'approach' || p === 'roll' || p === 'taxiin' || p === 'shut', ap = B ? this.B : this.A;
      const rw = !this.gnd && p === 'approach' ? { a: this.s + Math.max(0, (this.agl - 15) / Math.tan(3 * RAD)) - 0, len: ap.len, no: ap.no } : place === 'rwy' || p === 'takeoff' ? { a: this.s - this.rwx, len: ap.len, no: ap.no } : null;
      return { on: true, tod: this.tod, cover: this.wx.cover, base: this.elev + this.wx.base, top: this.elev + this.wx.top, elev: this.elev, agl: this.agl, alt: this.h, v: this.v, s: this.s, rwy: rw, place, pitch: this.pit, bank: 0, gear: this.gear, flap: this.flap, spoiler: this.spl, rev2: this.e2.rev, n12: this.e2.n1, snow: this.wx.snow || 0, terrain: ap.ter, lights: this.tod !== 'gun' || this.h < 3048 };
    }
  }
  root.JetFlight = { Flight, ROUTES, MIS, PORTS, WX, TOD, EV, PH, ORDER, KT, FT };
  if (typeof module !== 'undefined') module.exports = root.JetFlight;
})(typeof window !== 'undefined' ? window : globalThis);
