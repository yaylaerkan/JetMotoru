# Turbofan motor simülatörü

`index.html` dosyasına çift tıklayın; kurulum gerekmez. İnternet yalnızca yazı tipi için kullanılır.

## Ne yapılır
Uygulama bir başlangıç ekranıyla açılır: arkada motor parçalarına ayrılmış durur. **Başla** sesi açar, motoru toplar ve otomatik çalıştırmayı başlatır; **Doğrudan uç** uçuş bölümünü açar. Uçuş yolun son adımıdır. Üstteki **Motor | Uçuş** anahtarı iki bölüm arasında geçirir. Yol kilitli değildir, isteyen doğrudan uçabilir.

### Motor (deney hücresi)
- **Başla:** motor çalışırken görünümün üstündeki kart her aşamada ne olduğunu anlatır. Yanda beş adımlı yol durur: Tanı, Çalıştır, Zorla, Geliştir, Uçur. İlerleme bu tarayıcıda saklanır.
- **Tanı:** parça açıklamaları ve canlı sistem şemaları.
- **Çalıştır:** tek becerilik eğitimler ve denetim listeleri.
- **Zorla:** 13 arıza; altında yer, irtifa, hız, sıcaklık ve saat ayarları.
- **Geliştir:** deney hücresinde ölçüm, tasarım ayarları ve grafikler. Burada kurulan yapıyla uçuşa çıkılır.
- **Öğren:** on mini deney. Önce tahmin edilir, sonra deneyi motor modeli çalıştırır, sonra nedeni anlatılır. “Neden?” kartları bir defterde birikir; “Kendini sına” bu konulardan sorar. Altta kısa bir sözlük vardır.

İlk açılışta kumanda masası sadedir: göstergeler ve gaz kolu görünür. “Bütün kumandalar” düğmesi, düğme gerektiren sekmeler ve ciddi uyarılar masanın tamamını açar.

### Uçuş (motor uçağın kanadında)
- **Uçuş:** beş sefer ve her gün değişen “Günün uçuşu”. Kaptan uçağı uçurur, siz motorları ve gaz kollarını yönetirsiniz: soğuk motoru çalıştırma, taksi, kalkış, tırmanış, seyir, alçalma, yaklaşma, iniş, soğutup kapatma. Yolda sürpriz arıza çıkabilir. Sonunda puan, yıldız ve uçuşta görülen konulardan üç kısa soru gelir.
- **Görev:** kısa ve zor senaryolar; ikisi gerçek olaylardan esinlenir.
- **Motor:** uçarken sistemler, parçalar ve denetim listeleri.
- **Öğren, Serbest:** Motor bölümündeki panellerin aynısı; Serbest’te ortam ayarları önce gelir.

Uçaktaki motora ya da “Motorun içine bak” etiketine tıklayınca motorun kesiti açılır. Uçuş sürerken Motor bölümüne geçmek uçuşu bitirmez.

**Kameralar:** uçakta Motor, Kokpit (camda hız, irtifa, ufuk ve uçuş yolu göstergesiyle), Takip, Yandan, Kanat, İniş takımı, Kuyruk; Motor bölümünde yalnız motor kameraları. “Oto kamera” açıkken görünüm aşamaya göre kendisi değişir. Kesit, Ayır, Termal gibi görünüm düğmeleri yalnız motora yakından bakarken çıkar.

**Dönüş hızı:** kanatlar gerçek devire göre döner; hızlanınca gözdeki gibi bulanık bir diske dönüşür. “Ağır çekim” düğmesi 200 kat yavaşlatır; öteki hızlar Zorla ve Serbest sekmelerinin Görüntü bölümündedir. Kuş çarpması ve kanat kopmasında görüntü 4 saniyeliğine kendisi yavaşlar.

**Ses:** üstteki Ses düğmesi açar ve kapatır; düzeyi Zorla ve Serbest sekmelerinin Ses bölümündedir ve bu tarayıcıda saklanır.

**Her şeyi kapat** uçuşu bitirir, motoru durdurur ve bütün düğmeleri kapatır. **Sıfırla** ilk açılıştaki hâle döner; yıldızlar, ilerleme ve kurulan yapılar silinmez.

Klavye: W / S gaz, Boşluk duraklat, H hızlandır, G geniş görünüm, C kesit, L etiket, 1–9 kamera, N ölçüm noktası.

## Dosyalar
- `js/physics.js`: iki milli turbofan modeli (bileşen hacimleri + kompresör haritaları, 0,25 ms adım); yakıt, yağ, marş havası, elektrik, buz ve titreşim sistemleri
- `js/flight.js`: uçak modeli (itki, sürükleme, taşıma), kaptan, uçuş aşamaları, olaylar, puanlama. İkinci motor da aynı fizikle çalışır
- `js/learn.js`: “Neden?” kartları ve mini deneyler
- `js/quiz.js`: uçuş sonrası sorular ve sözlük
- `js/path.js`: Motor bölümünün açılışı; beş adımlı yol ve motor çalışırken anlatan kart
- `js/hud.js`: kokpit göstergesi
- `js/play.js`, `css/play.css`: Uçuş, Görev ve Öğren ekranları, uçuş şeridi, seyir defteri, rozetler
- `js/plane.js`: uçağın 3D modeli · `js/engine3d.js`: motor parçaları, kesit, ayırma, termal görünüm · `js/detail.js`: yüzey ayrıntısı
- `js/fx.js`: gökyüzü, pist, bulut, deney hücresi, akış, alev, buz, duman, kuş
- `js/program.js`: otomatik programlar, kayıt, yapı geçmişi · `js/bench.js`, `css/bench.css`: Sistemler, Kontrol listesi, Test ve Tasarım ekranları
- `js/deck.js`: kumanda paneli ve göstergeler · `js/charts.js`: grafikler · `js/audio.js`: motor sesi · `js/content.js`: metinler, uyarılar, arızalar, eğitimler · `js/main.js`: uygulama döngüsü

## Testler
- `node test/hepsi.js` (bütün denemeleri paralel çalıştırır, 1–3 dakika)
- `node test/physics.test.js`
- `node test/program.test.js`
- `node test/flight.test.js` (bölümler: `sefer`, `gorev`, `olay`, `inat`, `ekler`, `ogren`, `maymun`; ayrı ayrı ve aynı anda çalıştırılabilir; ikinci değer payı seçer, örnek: `inat 1/7`)

Model eğitim ve eğlence amaçlıdır. Meydan, hız ve işletme değerleri gerçek uçuşta kullanılmaz. Proje ticari olmayan kullanım için ücretsizdir (PolyForm Noncommercial 1.0.0, `LICENSE`). Three.js r147 MIT lisanslıdır (`vendor/LICENSE`).
