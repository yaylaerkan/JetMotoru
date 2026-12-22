/* Metinler: parçalar, uyarılar, arızalar, görevler */
(function () {
  'use strict';
  const f0 = x => Math.round(x).toLocaleString('tr-TR'), f1 = x => (Math.abs(x) < .05 ? 0 : x).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), pc = x => '%' + f1(x * 100), C = K => f0(K - 273.15) + ' °C', bar = p => f1(p / 1e5) + ' bar', MW = w => f1(w / 1e6) + ' MW';
  // [kimlik, ad, x, yarıçap (etiket ucu), açıklama, canlı değerler, etiket 3B görünümde mi]
  const PARTS = [
    ['fan', 'Fan', .1, .6, 'Yirmi dört geniş, burulmuş titanyum kanat havayı hızlandırır. Havanın yaklaşık altıda beşi çekirdeğe girmeden dış kanaldan geçer; itkinin çoğu buradan gelir. %100 devirde kanat uçları ses hızını aşar.', e => [['Devir (N1)', f0(e.n1 * 5175) + ' dev/dk'], ['Kanat ucu hızı', f0(e.n1 * 5175 / 60 * 2 * Math.PI * .775) + ' m/s'], ['Emilen hava', f0(e.a.W0) + ' kg/s'], ['Harcadığı güç', MW(e.a.pF)], ['Fan itkisi', f1(e.a.Fb / 1e3) + ' kN']], 1],
    ['ogv', 'Çıkış yönlendirici kanatlar', .64, .7, 'Fan havayı döndürerek iter. Bu sabit kanatlar dönmeyi düzeltir ve onu basınca çevirir. Kalın dikmeler motorun yükünü gövdeye taşır.', e => [['Dış kanal debisi', f0(Math.max(0, e.Wb)) + ' kg/s'], ['Dış kanal basıncı', bar(e.P13)], ['Sıcaklık', C(e.T13)]]],
    ['booster', 'Alçak basınç kompresörü', .52, .42, 'Fanla aynı milde dönen üç küçük kademe. Çekirdeğe giren havayı yüksek basınç kompresöründen önce sıkıştırır.', e => [['Basınç oranı', f1(e.P25 / e.P2)], ['Çıkış sıcaklığı', C(e.T25)], ['Çekirdek debisi', f1(Math.max(0, e.W25)) + ' kg/s'], ['Surge payı', '%' + f0(e.a.smL)]], 1],
    ['vbv', 'Ayarlı tahliye kapakları (VBV)', .84, .5, 'Düşük devirde alçak basınç kompresörü, arkasındakinin yutabileceğinden fazla hava basar. Bu sarı kapaklar fazlasını dış kanala bırakır ve stall’ı önler.', e => [['Açıklık', pc(e.vbv)], ['Tahliye debisi', f1(e._o.Wvbv) + ' kg/s']]],
    ['hpc', 'Yüksek basınç kompresörü', 1.24, .31, 'Dokuz kademe havayı on kattan fazla sıkıştırır. Kanatlar arkaya doğru küçülür, çünkü sıkışan hava daha az yer kaplar. Çıkışta hava, yakıt yanmadan önce bile fırından sıcaktır.', e => [['Devir (N2)', f0(e.n2 * 14460) + ' dev/dk'], ['Basınç oranı', f1(e.P3 / e.P25)], ['Çıkış', bar(e.P3) + ', ' + C(e.T3)], ['Harcadığı güç', MW(e.a.pH)], ['Surge payı', '%' + f0(e.a.smH)]], 1],
    ['vsv', 'Ayarlanabilir stator kanatları (VSV)', 1.12, .4, 'İlk dört stator sırası kendi ekseninde döner. Halkalar ve sarı kollar, devir düştükçe kanatları kapatarak havanın rotora doğru açıyla gelmesini sağlar.', e => [['Kanat açısı', f0(e.a.vsv) + '°'], ['Düzeltilmiş N2', pc(e._o.n2c)]]],
    ['comb', 'Yanma odası', 1.72, .34, 'Halka biçimli odada yakıt sürekli yanar. Alev, metalin erime noktasından sıcaktır; gömlek, deliklerden giren ince soğuk hava filmiyle korunur.', e => [['Alev sonrası sıcaklık', C(e.T4)], ['Basınç', bar(e.P4)], ['Yakıt / hava', f1(e.a.far * 100) + ' / 100'], ['Isı gücü', MW(e.wf * e.flame * 43.1e6)]], 1],
    ['inj', 'Yakıt memeleri', 1.61, .47, 'Yirmi meme yakıtı girdaplı hava içine ince damlacıklar hâlinde püskürtür. Sarı halka yakıt manifoldudur.', e => [['Toplam yakıt', f0(e.a.ff) + ' kg/h'], ['Meme başına', f1(e.wf / 20 * 1000) + ' g/s'], ['Alev', e.flame > .02 ? 'yanıyor' : 'yok']]],
    ['hpt', 'Yüksek basınç türbini', 1.95, .34, 'Tek kademe, dokuz kademeli kompresörü döndürecek gücü üretir. Kanatların içi boştur; kompresörden alınan havayla içeriden soğutulur.', e => [['Giriş', C(e.T4)], ['Çıkış', C(e.T45)], ['Ürettiği güç', MW(e.a.pHT)], ['Basınç düşüşü', f1(e.P4 / e.P45) + ' kat']], 1],
    ['lpt', 'Alçak basınç türbini', 2.3, .46, 'Dört kademe kalan enerjiyi toplar ve uzun iç mille en öndeki fanı çevirir. Gaz genişledikçe kanatlar uzar.', e => [['Egzoz gazı (EGT)', f0(e.egt) + ' °C'], ['Çıkış', C(e.T5)], ['Ürettiği güç', MW(e.a.pLT)], ['Basınç düşüşü', f1(e.P45 / e.P5) + ' kat']], 1],
    ['acc', 'Boşluk denetim boruları', 2.25, .56, 'Türbin gövdesini saran ince halkalar soğuk fan havası püskürtür. Gövde büzülünce kanat ucu ile duvar arasındaki boşluk azalır, kaçak gaz ve yakıt tüketimi düşer.', e => [['Soğutma havası', C(e.T13)], ['Türbin gazı', C(e.T45)], ['Metal sıcaklığı', C(e.tMetal)]]],
    ['exh', 'Egzoz lülesi', 2.85, .42, 'Daralan lüle gazı hızlandırır. Ortadaki koni akışın düzgün birleşmesini sağlar.', e => [['Çekirdek jet hızı', f0(e.a.v8) + ' m/s'], ['Fan jet hızı', f0(e.a.v18) + ' m/s'], ['Çekirdek itkisi', f1(e.a.Fc / 1e3) + ' kN'], ['Lüle Mach', f1(e.a.M8)]], 1],
    ['shaft', 'Miller', 1.3, .06, 'İki mil iç içe, birbirinden bağımsız döner. İçteki uzun mil fanı alçak basınç türbinine, dıştaki kısa mil yüksek basınç kompresörünü türbinine bağlar.', e => [['İç mil', f0(e.n1 * 5175) + ' dev/dk'], ['Dış mil', f0(e.n2 * 14460) + ' dev/dk'], ['Fan milindeki tork', f0(e.n1 > .02 ? e.a.pLT / (e.n1 * 542) / 1e3 : 0) + ' kN·m']]],
    ['bearing', 'Rulmanlar', .5, .15, 'Milleri taşıyan bilyalı ve makaralı yataklar sürekli yağla soğutulur. Yağ kesilirse bir dakika içinde kilitlenebilirler.', e => [['Yağ basıncı', f0(e.oilP) + ' psi'], ['Yağ sıcaklığı', f0(e.oilT) + ' °C'], ['Titreşim', f1(e.vib)]]],
    ['reverser', 'Ters itki düzeni', 1.7, .87, 'Kaportanın arka yarısı geriye kayar, dış kanal kapanır ve fan havası kaskat ızgaralardan öne doğru çıkar. Çekirdek egzozu düz akmaya devam eder.', e => [['Konum', e.rev < .02 ? 'kapalı' : e.rev > .98 ? 'açık' : 'hareket ediyor'], ['Net itki', f1(e.a.thrust / 1e3) + ' kN']]],
    ['nacelle', 'Kaporta', -.6, .85, 'Hava alığı akışı fan yüzünde düzgün ve sesten yavaş olacak şekilde ayarlar. Parlak metal dudak, kompresör havasıyla ısıtılarak buzdan korunur.', e => [['Uçuş hızı', f0(e.V0 * 3.6) + ' km/h'], ['Fan girişi', C(e.T2)]]],
    ['agb', 'Aksesuar dişli kutusu', .45, .92, 'Dış milden güç alarak jeneratörü, yakıt pompasını, yağ pompasını ve hidroliği çevirir. Marş motoru da motoru buradan döndürür.', e => [['Giriş devri', pc(e.n2)], ['Marş', e.starter ? 'devrede' : 'boşta']]],
    ['oil', 'Yağ deposu', .4, .92, 'Yağ yatakları yağlar ve soğutur, sonra ısısını yakıta bırakır.', e => [['Miktar', '%' + f0(e.oilQ)], ['Basınç', f0(e.oilP) + ' psi'], ['Sıcaklık', f0(e.oilT) + ' °C']]],
    ['fadec', 'FADEC', .5, .92, 'Motorun iki kanallı bilgisayarı. Gaz kolunu yakıta çevirir; devir, sıcaklık ve hızlanma sınırlarını korur. Kapatırsanız bu korumalar kalkar.', e => [['Durum', e.fadec ? 'denetimde' : 'kapalı'], ['Yakıt komutu', f0(e.wfCmd * 3600) + ' kg/h']]],
    ['bleed', 'Hava alma boruları', 1.3, .55, 'Kompresörden alınan sıcak hava kabini basınçlandırır, kanat ve hava alığını buzdan korur.', e => [['Kabin havası', e.bleedOn ? 'açık' : 'kapalı'], ['Kaynak basıncı', bar(e.P3)]]],
    ['pipes', 'Yakıt, yağ ve hava boruları', 1.5, .5, 'Gövdeyi saran borular yakıtı, yağı, soğutma havasını ve sensör hatlarını taşır.', e => [['Yakıt', f0(e.a.ff) + ' kg/h'], ['Yağ', f0(e.oilP) + ' psi']]],
    ['bell', 'Çan ağzı', -.35, .85, 'Deney hücresinde hava alığının yerini tutar. Geniş kıvrımı havayı kayıpsız içeri alır; boğazındaki basınçtan motorun emdiği hava hesaplanır. Tel kafes yabancı cisimleri tutar.', e => [['Emilen hava', f0(e.a.W0) + ' kg/s'], ['Giriş sıcaklığı', C(e.T2)], ['Giriş basıncı', bar(e.P2)]]],
    ['rake', 'Ölçüm tarakları', 2.95, .3, 'Akışın içine giren ince çubuklar farklı yarıçaplarda sıcaklık ve basınç ölçer. İtki, verim ve tüketim bu ölçümlerden hesaplanır. Yalnız deney hücresinde takılır.', e => [['Lüle girişi sıcaklığı', C(e.T5)], ['Fan çıkışı basıncı', bar(e.P13)], ['Titreşim', f1(e.vib) + ' ips']]],
    ['cowl', 'Çekirdek kaportası', 1.6, .6, 'Dış kanalın iç duvarıdır; soğuk fan havasını sıcak çekirdekten ayırır.', e => [['Dış kanal', C(e.T13)], ['Yanma odası', C(e.T4)]]]
  ].map(([id, name, x, r, text, live, tag]) => ({ id, name, x, r, text, live, tag }));

  // [koşul, düzey w = kırmızı / c = sarı, başlık, ne yapmalı]
  const ALERTS = [
    [e => e.f.fire, 'w', 'Motor yangını', 'Gazı rölantiye al, yakıtı kes, yangın kolunu çek, söndür.'],
    [e => e.surge > .02 || e.surgeHold > 0, 'w', 'Kompresör surge', 'Gazı rölantiye çek; sürerse yakıtı kes.'],
    [e => e.sys.trip, 'w', 'Koruma motoru kesti', e => e.sys.trip + '. Nedeni gider, sonra yeniden çalıştır.'],
    [e => e.f.seized, 'w', 'Dış mil kilitlendi', 'Motor bu uçuşta yeniden çalışmaz. Sıfırla.'],
    [e => e.fuelLever && !e.starter && e.flame < .02 && e.n2 > .05, 'w', 'Alev yok', 'Yakıtı kes. Kuru çevirip temizle, sonra yeniden ateşle.'],
    [e => e.egt > (e.n2 < .5 ? 725 : 950), 'w', 'Egzoz sıcaklığı sınırda', 'Yakıtı azalt; marşta ise yakıtı kes.'],
    [e => e.n1 > 1.045 || e.n2 > 1.055, 'w', 'Aşırı devir', 'Gazı hemen azalt.'],
    [e => e.n2 > .5 && e.oilP < 13, 'w', 'Yağ basıncı düşük', 'Motoru kapat; yataklar hasar görüyor.'],
    [e => e.rev > .05 && e.mach > .3, 'w', 'Uçuşta ters itki', 'Ters itkiyi kapat.'],
    [e => e.f.damage > .7 && e.n1 > .1, 'w', 'Fan kanadı koptu', 'Gazı rölantiye al, yakıtı hemen kes.'],
    [e => e.sys.pool > .12 && e.flame < .05, 'c', 'Türbinde yakıt birikti', 'Yakıtı kes, kipi Kuru yap ve 25 saniye çevir. Yoksa marş sıcak olur.'],
    [e => e.fuelLever && e.n2 > .3 && e.sys.pf < 8, 'c', 'Yakıt giriş basıncı düşük', 'Ana yakıt vanasını ve besleme pompasını denetle.'],
    [e => e.sys.dpF > 18, 'c', 'Yakıt filtresi tıkanıyor', 'Gazı azalt; motoru durdurup filtreyi değiştir.'],
    [e => e.s.fadec && e.sys.chan && e.sys.chan !== e.s.fadec, 'c', 'FADEC kanal değiştirdi', 'Seçili kanal arızalı; motor öteki kanalla yönetiliyor.'],
    [e => e.sys.ice > .15, 'c', 'Fanda buz', 'Buz önlemeyi aç; titreşim buz kopana kadar artar.'],
    [e => e.n1 > .55 && e.oilT < 35, 'c', 'Yağ soğuk', 'Rölantiye dön ve yağ 40 °C olana dek ısıt.'],
    [e => e.sys.stT > 150, 'c', 'Marş motoru ısındı', 'Marşı kapat ve soğumasını bekle.'],
    [e => e.sys.chip > 2, 'c', 'Yağda metal talaşı', 'Yatak veya türbin sürtmesi olabilir; motoru durdurup incele.'],
    [e => e.sys.cellT > 5, 'c', 'Hücre ısınıyor', 'Hücre fanını aç; ölçümler bozulur.'],
    [e => e.sys.v28 < 18 && e.n2 > .05, 'c', 'Elektrik yok', 'Gücü ya da jeneratörü aç; göstergeler karanlık.'],
    [e => e.vib > 3, 'c', 'Yüksek titreşim', 'Gazı titreşim azalana kadar düşür.'],
    [e => e.oilT > 140, 'c', 'Yağ sıcaklığı yüksek', 'Gazı azalt, yağ basıncını izle.'],
    [e => e.f.hung && e.starter && e.flame > .1, 'c', 'Marşta takılma', 'Devir yükselmiyor: yakıtı kes, marşı durdur.'],
    [e => e.f.vsv, 'c', 'Stator kanatları takılı', 'Gazı yavaş hareket ettir; surge payı düşük.'],
    [e => !e.fadec && e.n2 > .05, 'c', 'Yakıt elle yönetiliyor', 'FADEC sınırları devrede değil. Gazı yavaş hareket ettir.']
  ];

  const FAULTS = [['bird', 'Kuş çarpması'], ['blade', 'Fan kanadı kopması'], ['stall', 'Kompresör surge'], ['vsv', 'Stator kanatları takılı'], ['flameout', 'Alev sönmesi'], ['fire', 'Motor yangını'], ['oil', 'Yağ kaçağı'], ['hung', 'Zayıf marş havası'], ['ignA', 'Ateşleyici A arızası'], ['chA', 'FADEC A kanalı arızası'], ['pump', 'Besleme pompası arızası'], ['filter', 'Yakıt filtresi tıkanması'], ['sav', 'Marş vanası takılı']];

  const off = (e, o) => { e.reset(); Object.assign(e, o || {}); };
  const MISSIONS = [
    { id: 'e-soguk', par: [50, 80], name: 'Soğuk motoru çalıştır', text: 'Hücre karanlık, motor soğuk. Her adımı kendiniz yapın.', setup: e => off(e), tla: 0, steps: [['Ana gücü ve hücre fanını aç', e => e.s.power && e.s.vent], ['Yakıt vanasını ve besleme pompasını aç', e => e.sys.pf > 18], ['Marş havasını aç', e => e.sys.pa > 28], ['Marş vanasını aç', e => e.starter], ['Ateşlemeyi A veya B yap', e => e.ign], ['N2 %22’yi geçince yakıt kolunu aç', e => e.fuelLever && e.n2 > .2], ['EGT 725 °C altında kalarak rölantiye ulaş', e => e.n2 > .57 && e.flame > .9]], fail: e => e.fuelLever && e.n2 < .17 && e.flame < .01 ? 'Yakıt erken açıldı.' : e.egt > 725 && e.n2 < .55 ? 'EGT marş sınırını aştı.' : null },
    { id: 'e-ates', par: [65, 100], name: 'Ateşleyici arızası', text: 'A ateşleyicisi çalışmıyor. Biriken yakıtı temizlemeden yeniden denerseniz türbin yanar.', setup: e => { off(e); e.supply(true); e.f.ignA = true; e.s.ign = 1; }, tla: 0, steps: [['Marşı aç, N2 %22’de yakıtı ver', e => e.fuelLever && e.n2 > .2 && e.sys.pool > .04], ['Alev yok: yakıt kolunu kes', e => !e.fuelLever], ['Kipi Kuru yap ve yakıtı temizle', e => e.s.mode === 1 && e.sys.pool < .02 && e.n2 > .12], ['Kipi Normal, ateşlemeyi B yap', e => e.s.mode === 0 && e.s.ign > 1], ['Yakıtı ver ve rölantiye ulaş', e => e.n2 > .57 && e.flame > .9]], fail: e => e.egt > 725 && e.n2 < .55 ? 'Sıcak marş: birikmiş yakıt temizlenmeden ateşlendi.' : null },
    { id: 'e-pas', par: [6.5, 9], name: 'Pas geçme', text: 'Rölantideki motoru en çabuk şekilde kalkış gücüne çıkarın.', setup: e => { off(e, { mach: .2 }); e.warm(0, 12); }, tla: 0, steps: [['Gazı sonuna kadar aç', e => e.tla > 98], ['N1 %95’e 9 saniyede ulaşsın', e => e.n1 / e.n1Max() > .95], ['Net itki 85 kN’u geçsin', e => e.a.thrust > 85e3]], limit: 15 },
    { id: 'e-surge', par: [16, 28], name: 'Surge’den kurtul', text: 'Kompresör tıkanıyor. Patlamaları durdurun ve gücü geri kazanın.', setup: e => { off(e); e.warm(85, 12); e.f.stall = true; }, tla: 85, steps: [['Gazı rölantiye çek', e => e.tla < 5, e => { e.f.stall = false; }], ['Kompresör toparlansın', e => e.surge < .01 && e._h.x > 1.05 && e.n2 > .5], ['Gazı yavaşça %60 üstüne aç', e => e.tla > 60 && e.n1 > .6]] },
    { id: 'e-hava', par: [16, 30], name: 'Havada yeniden ateşle', text: '7.000 metrede alev söndü. Fan rüzgârla dönüyor.', setup: e => { off(e, { alt: 7000, mach: .65 }); e.warm(50, 12); e.fuelLever = false; e.update(9); }, tla: 50, steps: [['Gazı rölantiye çek', e => e.tla < 5], ['Ateşlemeyi aç', e => e.ign], ['Yakıtı aç', e => e.fuelLever], ['Alev tutsun ve N2 %60’ı geçsin', e => e.flame > .9 && e.n2 > .6]] },
    { id: 'e-yangin', par: [7, 14], name: 'Motor yangını', text: 'Tırmanışta yangın uyarısı çaldı. Sıra önemli.', setup: e => { off(e, { alt: 1500, mach: .35 }); e.warm(85, 12); e.f.fire = true; }, tla: 85, steps: [['Gazı rölantiye çek', e => e.tla < 5], ['Yakıtı kes', e => !e.fuelLever], ['Yangın kolunu çek', e => e.fireHandle], ['Söndürücüyü boşalt', e => !e.f.fire]] }
  ];
  const FLY = [['Yer, standart gün', 0, 0, 0], ['Kalkış', 60, .22, 0], ['Tırmanış', 5000, .6, 0], ['Seyir', 10700, .78, 0], ['Sıcak yayla (Erzurum)', 1760, .0, 20], ['Kutup kışı', 0, 0, -30]];
  window.JetContent = { PARTS, ALERTS, FAULTS, MISSIONS, FLY, f0, f1 };
})();
