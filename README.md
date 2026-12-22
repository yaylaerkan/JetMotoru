<div align="center">

<img src="docs/motor.webp" alt="Parçalarına ayrılmış motor toplanır, ateşlenir ve tam güce çıkar" width="860">

# Bir jet motorunu siz çalıştırın

Yolcu uçaklarındaki turbofanın tarayıcıda çalışan canlı bir modeli.<br>
Soğuk motoru ateşleyin, sınırına kadar zorlayın, geliştirin; sonra kanadın altına takıp uçurun.

### [Tarayıcıda aç](https://yaylaerkan.github.io/JetMotoru/)

Ücretsiz, kurulum yok. Bilgisayarda ve telefonda çalışır.

</div>

<br>

![Başlangıç ekranı](docs/baslangic.jpg)

## Beş adım

| | | |
|---|---|---|
| **1** | **Tanı** | Motoru kesin, parçalarına ayırın, havanın yolunu fandan egzoza kadar izleyin. 24 parçanın her biri canlı değerleriyle anlatılır. |
| **2** | **Çalıştır** | Elektrik, yakıt, marş, ateşleme. Doğru sırayı siz kurun ya da motorun kendini çalıştırmasını izleyin. |
| **3** | **Zorla** | Kuş atın, kanat koparın, kompresörü boğun, yangın çıkarın. 13 arızanın her birine motor modeli kendi tepkisini verir. |
| **4** | **Geliştir** | Tasarımı değiştirin, deney hücresinde ölçün, 7 hedefi tutturmaya çalışın. |
| **5** | **Uçur** | Kurduğunuz motorla beş seferden birine çıkın. Uçağı kaptan uçurur, motorlar sizden sorulur. |

Yol kilitli değildir; isteyen doğrudan uçabilir.

<table>
<tr>
<td width="50%"><img src="docs/ariza.jpg" alt="Bir fan kanadı koptuktan sonra motor"><br><b>Zorla:</b> bir fan kanadı koptu. Görüntü kendiliğinden ağır çekime geçer.</td>
<td width="50%"><img src="docs/guc.jpg" alt="Tam güçte çalışan motorun kesiti"><br><b>Tam güç:</b> fan saniyede 86 tur atıyor, kanatlar bulanık bir diske dönüşüyor.</td>
</tr>
<tr>
<td><img src="docs/kalkis.jpg" alt="Kalkıştan hemen sonra uçak"><br><b>Uçur:</b> şafakta kalkış, takımlar yukarı.</td>
<td><img src="docs/kokpit.jpg" alt="Kokpit göstergesi"><br><b>Kokpit:</b> hız, irtifa ve ufuk camda, motor göstergeleri elinizin altında.</td>
</tr>
</table>

## Hazır animasyon yok

Ekranda gördüğünüz ve duyduğunuz her şey, siz oynarken çalışan bir motor hesabından çıkar.

- **Fizik:** İki milli turbofan modeli saniyede 4.000 adımla basınç, sıcaklık, debi ve devir hesaplar. Kompresörün boğulması bir senaryo değildir; hesabın kendisinden doğar.
- **Görüntü:** Motor, uçak, pist, bulutlar ve metal yüzeyler kodla üretilir. Projede hazır 3D model, doku ya da resim kullanılmaz.
- **Ses:** Kayıt yoktur. Fan uğultusu, alevin tutması ve patlamalar motorun o anki durumuna göre anında sentezlenir.
- **Öğrenme:** “Neden?” kartları olan biteni o anki sayılarla açıklar. On mini deneyde önce tahmin eder, sonra sonucu görürsünüz.

## Bilgisayarınızda çalıştırın

Depoyu indirin ve `index.html` dosyasına çift tıklayın. Derleme adımı ve sunucu gerekmez; internet yalnız yazı tipleri için kullanılır.

Fizik, uçuş ve görev mantığını 260 deneme denetler. Çalıştırmak için Node.js yeterlidir:

```
node test/hepsi.js
```

Kullanım ayrıntıları, klavye kısayolları ve dosyaların görevleri için [kullanım kılavuzuna](OKUBENI.md) bakın.

## Kaynaklar ve haklar

- Proje [PolyForm Noncommercial 1.0.0](LICENSE) lisansıyla yayınlanır: ticari olmayan amaçlarla ücretsiz kullanabilir, değiştirebilir ve paylaşabilirsiniz; telif satırını ve lisans metnini korumanız gerekir. Satış ve diğer ticari kullanımlar için izin alınmalıdır.
- 3D çizim için [Three.js](https://threejs.org) r147 kullanılır (MIT, [lisans metni](vendor/LICENSE)). Yazı tipleri Barlow ve B612, Google Fonts’tan yüklenir.
- Motor, CFM56-7B sınıfı bir turbofandan; uçak, 737-800 sınıfından esinlenir. Proje CFM International, Boeing ya da başka bir üreticiyle bağlantılı değildir.
- Yalnız eğitim ve eğlence içindir. Değerleri gerçek uçuşta ya da bakımda kullanmayın.
- Fikir ve yön: Erkan Yayla. Kod, Claude ile birlikte yazıldı.

## In English

A turbofan engine simulator that runs in the browser, with a Turkish interface. Start a cold engine, break it in 13 ways, tune its design in a test cell, then hang it under a wing and fly. Thermodynamics, 3D geometry and sound are all computed live, with no recorded audio, models or textures. [Play it in the browser](https://yaylaerkan.github.io/JetMotoru/), or download the repository and open `index.html`. Free for noncommercial use under the [PolyForm Noncommercial License 1.0.0](LICENSE).
