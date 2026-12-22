/* Uçuş sonrası sorular ve terimler sözlüğü. Sorular "Neden?" kartlarıyla aynı kimliği taşır: yalnız görülen konu sorulur.
   QUIZ[kimlik] = [soru, üç seçenek, doğru seçeneğin sırası, açıklama] */
(function (root) {
  'use strict';
  const QUIZ = {
    mars: ['Marşta yakıtı N2 %22’yi beklemeden açarsanız ne olur?', ['Motor daha çabuk çalışır', 'Az hava yüzünden türbin aşırı ısınır', 'Fan ters döner'], 1, 'Buna sıcak marş denir. Yakıtı yakacak ve gazı serinletecek hava henüz gelmemiştir.'],
    alev: ['Marşta EGT sınırı aşıyor. İlk iş nedir?', ['Gazı biraz açmak', 'Ateşlemeyi kapatmak', 'Yakıt kolunu kapatmak'], 2, 'Isıyı yakıt üretir; önce o kesilir. Marş döndürmeyi sürdürür ve motoru soğutur.'],
    rolanti: ['Türbinin ürettiği gücün büyük bölümü nereye gider?', ['Kompresörü ve fanı döndürmeye', 'Elektrik üretmeye', 'Yakıt pompasına'], 0, 'Elektrik ve pompalar bu gücün çok küçük bir parçasını alır.'],
    yag: ['Soğuk yağda basınç neden yüksek okunur?', ['Yağ miktarı arttığı için', 'Koyu yağ ince kanallardan zor geçtiği için', 'Pompa soğukta hızlı döndüğü için'], 1, 'Yüksek basınç bol yağ demek değildir: yatağa ulaşan yağ azdır.'],
    kalkis: ['Fan havasının çoğunun çekirdeğe girmemesi neye yarar?', ['Aynı itkiyi daha az yakıtla vermeye', 'Motoru hafifletmeye', 'Egzozu ısıtmaya'], 0, 'Çok havayı az hızlandırmak, az havayı çok hızlandırmaktan verimlidir.'],
    hiz: ['Gaz sabitken uçak hızlandıkça net itki neden azalır?', ['Yakıt azaldığı için', 'Motorun havaya ekleyebildiği hız azaldığı için', 'Fan yavaşladığı için'], 1, 'Net itki, çıkan hava ile giren hava arasındaki hız farkından doğar.'],
    v1: ['V1’i 10 knot geçtiniz ve bir motor arızalandı. Ne yapılır?', ['Hemen fren yapılır', 'Gaz kesilip pistte beklenir', 'Kalkışa devam edilir'], 2, 'Kalan pist durmaya yetmeyebilir; uçak ise tek motorla havalanabilir.'],
    sicakgun: ['Yaz öğleni kalkış mesafesi, kış sabahına göre nasıldır?', ['Daha uzun', 'Daha kısa', 'Aynı'], 0, 'Sıcak hava seyrektir: hem motorun itkisi hem kanadın taşıması azalır.'],
    tirman: ['Kalkış gücünü saatlerce kullanmanın asıl bedeli nedir?', ['Kabinin ısınması', 'Türbin kanatlarının ömrünün hızla tükenmesi', 'Yağın donması'], 1, 'Sıcak metal yük altında yavaş yavaş uzar. Sıcaklık arttıkça bu hızlanır.'],
    irtifa: ['11.000 metrede itki neden yerdekinin küçük bir bölümüdür?', ['Hava soğuk olduğu için', 'Motordan saniyede daha az kilogram hava geçtiği için', 'Yakıt koyulaştığı için'], 1, 'Soğuk hava motora iyi gelir. İtkiyi düşüren, havanın seyrekliğidir.'],
    soguk: ['Hangi hava kompresörün işini kolaylaştırır?', ['Soğuk hava', 'Sıcak hava', 'Fark etmez'], 0, 'Aynı basınç oranı için soğuk havada daha az iş gerekir; türbin de daha serin çalışır.'],
    seyir: ['İtki azaldığı hâlde yüksekten uçmak neden kazançlıdır?', ['Yer çekimi orada çok azaldığı için', 'Rüzgâr hep arkadan estiği için', 'Seyrek havada aynı sürüklemeyle daha hızlı gidildiği için'], 2, 'Göstergedeki hız aynı kalırken gerçek hız artar.'],
    mach: ['Ses hızına yaklaşınca sürükleme neden birden artar?', ['Kanat üstünde şok dalgaları oluştuğu için', 'Motor ısındığı için', 'Hava koyulaştığı için'], 0, 'Uçak sesten yavaşken bile kanadın üstündeki hava sesi geçebilir.'],
    buz: ['Motorda buz en çok nerede oluşur?', ['Yanma odasında', 'Fanda ve hava alığında', 'Egzoz lülesinde'], 1, 'Hava orada henüz sıkıştırılıp ısınmamıştır.'],
    alcal: ['Alçalırken rölanti neden yerdekinden yüksek tutulur?', ['Uçak daha yavaş insin diye', 'Kabin havası ve çabuk hızlanma için', 'Yakıt çabuk bitsin diye'], 1, 'Kabin basıncı kompresörün havasıyla sağlanır. Yüksek N2 hızlanmayı da kısaltır.'],
    yaklas: ['Yaklaşmada hız hedefin altına inmeye başladı. Doğru hareket hangisi?', ['Gazı erken ve az açmak', 'Hız iyice düşünce sonuna kadar açmak', 'Beklemek'], 0, 'Motor gecikmeyle yanıt verir; küçük ve erken düzeltme hızı tutar.'],
    ters: ['Ters itki nasıl oluşur?', ['Fan ters döner', 'Çekirdek egzozu öne çevrilir', 'Fan havası yandan öne doğru yönlendirilir'], 2, 'Motorun dönüş yönü hiç değişmez.'],
    sogu: ['İnişten sonra motoru rölantide bekletmek neyi önler?', ['Kanat uçlarının gövdeye sürtmesini', 'Yakıtın donmasını', 'Lastiklerin ısınmasını'], 0, 'İnce gövde diskten çabuk soğuyup büzülür. Beklemek aradaki sıcaklık farkını azaltır.'],
    rto: ['V1’den önce kuş çarptı ve motor titriyor. Neden durulur?', ['Motor hemen parçalanacağı için', 'Yakıt yetmeyeceği için', 'Pist yettiği ve yerde kalmak daha güvenli olduğu için'], 2, 'V1, durma kararının verilebildiği son hızdır.'],
    kus: ['Hasarlı fanda devri %10 azaltmak sarsan kuvveti yaklaşık ne kadar azaltır?', ['%5', '%20', '%50'], 1, 'Kuvvet devrin karesiyle değişir: 0,9 × 0,9 = 0,81.'],
    pasgec: ['Pas geçerken motorun çabuk güç vermesini ne sağlar?', ['Yaklaşmada orta devirde tutulması', 'Kabin havasının açık olması', 'Yakıtın soğuk olması'], 0, 'Rölantiden tam güce çıkmak, orta devirden çıkmaktan belirgin biçimde uzun sürer.'],
    yangin: ['Motor yangınında doğru sıra hangisidir?', ['Söndür, yakıtı kes, gazı çek', 'Gazı çek, yakıtı kes, yangın kolunu çek, söndür', 'Yangın kolunu çek, gazı aç, söndür'], 1, 'Önce yangını besleyen yakıt kesilir. Akan yakıta söndürücü yetmez.'],
    surge: ['Surge sırasında gazı kesmek neden işe yarar?', ['Yanma odası basıncı düşer, hava yeniden arkaya akar', 'Motor tamamen durur', 'Fan ters yönde temizlenir'], 0, 'Kompresörün yenmesi gereken basınç azalınca kanatlar yeniden tutunur.'],
    sondu: ['Havada sönen motoru yakmak için uçak neden çok yavaşlamamalı?', ['Kabin soğumasın diye', 'Motoru hava akışı döndürdüğü için', 'Yakıt kanattan akamadığı için'], 1, 'Rüzgâr gülü gibi dönen motor, ateşleme için gereken havayı kendi sıkıştırır.'],
    yagbitti: ['Yağ basıncı tükenen motor neden durdurulur?', ['EGT düşeceği için', 'Yataklar saniyeler içinde kızıp kilitlenebileceği için', 'Yakıt yağa karışacağı için'], 1, 'Zamanında durdurulan motor onarılabilir; kilitlenen motorun hasarı çok daha büyüktür.'],
    suzgec: ['Yakıt filtresi tıkanırken gazı azaltmak neden yardımcı olur?', ['Yakıt akışı ve basınç farkı azaldığı için', 'Filtre kendini temizlediği için', 'Yakıt soğuduğu için'], 0, 'Filtredeki basınç farkı akışla birlikte büyür.'],
    fadec: ['FADEC’in iki kanalı olmasının nedeni nedir?', ['Biri yerde, biri havada çalışsın diye', 'Biri bozulunca öteki devralsın diye', 'Her kanal ayrı motora baksın diye'], 1, 'Her kanalın algılayıcısı ve elektrik beslemesi ayrıdır.'],
    pool: ['Alev tutmayan denemenin ardından hemen ateşlemek neden tehlikelidir?', ['Akü biter', 'Marş motoru ters döner', 'İçeride biriken yakıt birden yanar'], 2, 'Kuru çevirme bu yakıtı hava akışıyla dışarı atar.'],
    dolu: ['Dolu, motoru en kolay hangi güçte söndürür?', ['Rölantide', 'Kalkış gücünde', 'Güçle ilgisi yoktur'], 0, 'Rölantide yakıt ve hava azdır; alev en zayıf hâlindedir.'],
    kul: ['Volkanik kül bulutuna girince doğru hareket hangisidir?', ['Tam gazla yükselmek', 'Gazı azaltıp buluttan çıkmak', 'Aynı güçte beklemek'], 1, 'Gaz azalınca yanma odası serinler ve kül daha az erir.']
  };
  const TERMS = [
    ['APU', 'Kuyruktaki küçük türbin. Motorlar çalışmadan önce elektrik ve marş havası sağlar.'],
    ['Buz önleme', 'Kompresörden alınan sıcak havayla hava alığının dudağını ısıtır.'],
    ['By-pass oranı', 'Dış kanaldan geçen havanın, çekirdekten geçen havaya oranı. 5,4 ise çekirdeğe giren her kilogram için 5,4 kg hava dıştan geçer.'],
    ['Çekirdek', 'Yüksek basınç kompresörü, yanma odası ve türbinlerin bulunduğu iç bölüm.'],
    ['EGT', 'Egzoz gazı sıcaklığı. Türbinin ne kadar zorlandığını gösteren başlıca ölçüdür.'],
    ['FADEC', 'Motorun iki kanallı bilgisayarı. Gaz koluna bakar; yakıtı, kanatçıkları ve sınırları kendi ayarlar.'],
    ['Feet ve knot', 'Havacılıkta irtifa feet (0,305 m), hız knot (1,852 km/h) ile ölçülür.'],
    ['Gösterge hızı', 'Kanadın hissettiği hız. Yükseldikçe gerçek hızın altında kalır, çünkü hava seyrelir.'],
    ['İtki', 'Motorun uçağı ileri iten kuvveti. 10 kN yaklaşık bir tonun ağırlığıdır.'],
    ['Mach', 'Hızın ses hızına oranı. Ses hızı soğuk havada azalır.'],
    ['N1 ve N2', 'Fan milinin ve çekirdek milinin devri; yüzde olarak verilir. İki mil birbirine bağlı değildir.'],
    ['Özgül yakıt', 'Bir kilonewton itki için saniyede yakılan yakıt. Küçük olması iyidir.'],
    ['P3', 'Kompresör çıkışındaki basınç; motorun en yüksek basınçlı yeri.'],
    ['PAPI', 'Pist kenarındaki dört ışık. İki beyaz, iki kırmızı: doğru süzülüş açısı.'],
    ['Pas geçme', 'İnişten vazgeçip tam güçle yeniden tırmanmak.'],
    ['Rölanti', 'Motorun sönmeden çalıştığı en düşük güç.'],
    ['Surge', 'Kompresörde akışın kopup basınçlı havanın öne patlaması. Surge payı bu sınıra kalan uzaklıktır.'],
    ['Ters itki', 'Fan havasını yandan öne yönlendirerek uçağı yavaşlatan düzen.'],
    ['V1, VR, V2', 'Sırasıyla karar hızı, burnu kaldırma hızı ve tek motorla güvenli tırmanma hızı.'],
    ['VBV', 'Düşük güçte iki kompresör arasındaki fazla havayı dışarı bırakan kapaklar.'],
    ['VSV', 'Kompresörün açısı değişen sabit kanatçıkları. Düşük devirde kapanıp surge’ü önler.']
  ];
  root.JetQuiz = { QUIZ, TERMS }; if (typeof module !== 'undefined') module.exports = root.JetQuiz;
})(typeof window !== 'undefined' ? window : globalThis);
