# IRBIS | Simrad HALO24 radar entegrasyonu

**IRMARINETECH · Teknik başvuru ve uygulama planı · 28 Aralık 2026**

**Sistem kuralı** — Her kurulumda en az bir Simrad NSS veya MPU bulunur. IRBIS, aynı kablolu ağdaki HALO24 görüntüsünü ve durumunu alan, yetki verildiğinde ortak ayarları değiştiren ikinci operatör istasyonudur. Navigasyon verisini Simrad tarafı sağlar. IRBIS bağlantı kopunca kontrolü devralmaz.

Bu belge IRBIS geliştirme ekibi ve Cursor için hazırlanmıştır. Protokol alanları kendi laboratuvar kayıtlarımızdan çıkarılmıştır. Bu belgede NSS ve MPU aynı işlevi üstlenen Simrad kontrolcüsüdür. IRBIS her ikisi için tek bağlantı profili, tek komut akışı ve ortak kabul testleri kullanır.

## İçindekiler

1. [Bağlantılar ve sorumluluklar](#baglanti)
2. [Keşif ve ağ kanalları](#ag)
3. [Ortak kontrol ve durum yönetimi](#kontrol)
4. [Radar komutları ve ayarlar](#ayar)
5. [Görüntü, PPI ve harita](#ppi)
6. [Pruva, konum ve zaman](#nav)
7. [Manuel hedef takibi](#takip)
8. [TTM, TLL ve otomatik bölgeler](#ttm)
9. [IRBIS yazılımı ve operatör ekranı](#uygulama)
10. [Kayıt, kabul testleri ve devreye alma](#test)
11. [Paket kayıtları ve kaynaklar](#kanit)
12. [Ek bulgu — 31 Aralık 2026](#ek-2026-12-31)

<a id="baglanti"></a>
## 1. Bağlantılar ve sorumluluklar

| Bileşen | Bağlantı | Görev |
|---|---|---|
| HALO24 | Kablolu radar Ethernet ağı | Eko satırlarını, çalışma durumunu ve ayar raporlarını üretir. |
| NSS veya MPU | Aynı Ethernet ağı ve kurulumdaki sensör ağı | Ana operatör istasyonu, navigasyon yayını, normal radar oturumu ve hedef yönetimi. |
| GNSS ve pruva sensörü | Uygun NMEA bağlantısıyla Simrad tarafına | Zaman, konum, gerçek pruva ve mevcutsa yer hızı ile yer rotası. |
| IRBIS PC | Kullanıcının seçtiği kablolu ağ kartı | Görüntüyü işler, durumları okur, izinli operatör taleplerini iletir. |
| NMEA çıkışı veya ağ geçidi | Seri port veya yapılandırılmış veri girişi | Mevcutsa hedef ve navigasyon cümlelerini IRBIS’e taşır. |
| Kamera sistemi | IRBIS kamera servisi | Seçilen izin konumuyla kalibre edilmiş kameraları ilişkilendirir. Radar kontrolünden bağımsızdır. |

### 1.1 Verinin izlediği yol

- **Eko** — HALO24 tarafından yayımlanan multicast görüntü akışını IRBIS doğrudan dinler. Simrad ekranının video kopyasına ihtiyaç yoktur.
- **Ayar** — Simrad kontrolcüsü veya izinli IRBIS operatörü komutu gönderir. Her iki arayüz de radarın raporladığı gerçek durumu izler.
- **Navigasyon** — Sensörler Simrad tarafını besler. IRBIS ayrıca kendi haritası için kaynağı belli, zaman damgalı konum ve pruva alır. Aynı sensörlerin iki yoldan gelmesi iki bağımsız ölçüm sayılmaz.
- **Hedef** — Seçim isteği, radarın durum tepkisi, Simrad ekranındaki sembol ve sayısal hedef çıktısı dört ayrı olaydır. Her biri ayrı kaydedilir.
- **Yayın sahipliği** — IRBIS ikinci bir NKOE, hız veya periyodik keepalive yayını başlatmaz. Uygulama açılırken TX, kapanırken Standby göndermez.

### 1.2 Birden fazla radar veya kontrolcü

Fiziksel radar, onun A/B menzil kanalları ve Simrad kontrolcüsü ayrı varlıklardır. Radarın seri numarası ya da doğrulanmış cihaz kimliği altında her kanal ayrı tutulur. İki fiziksel radarın A kanalı aynı kayıt nesnesini paylaşmaz. Birden fazla kontrolcü varsa kullanıcı hangi radarın hangi kontrolcüyle çalışacağını seçer. Bir kontrolcüde pruva görülmesi, diğerinde GNSS konumunun da bulunduğunu göstermez. Her veri türünün kaynağı ve güncelliği ayrı ölçülür.

<a id="ag"></a>
## 2. Keşif ve ağ kanalları

### 2.1 İlk bağlantı

1. Windows ağ kartlarını kalıcı kimlik, ad, IPv4, MAC, bağlantı durumu ve hızla listele. Kablolu kartı kullanıcı seçsin. IP değiştiğinde kart kimliğini yeniden çöz.
2. Multicast üyeliklerini seçilen arayüzde aç. Çıkış arayüzünü de aynı karta bağla. Kart değiştiğinde eski üyelik ve bekleyen komutları kapat.
3. Pasif olarak cihaz duyurularını, raporları ve kontrolcü trafiğini gözle. Discovery kanalında `01 B1` sorgu, `01 B2` yanıt adayıdır. Yalnızca dinleme aşamasında sorgu gönderme.
4. Kaynak adresi, cihaz kimliği, paket tipi, hedef grup ve portu birlikte değerlendir. Tek bir IP öneki veya tek bir NKOE paketi cihaz kimliğini doğrulamaz.
5. Kullanıcı eşleşmeyi doğruladıktan sonra kanal durumlarını doldur. İlk rapor gelene kadar durum **Bilinmiyor** kalır.
6. Kontrolcü kimliği veya seçilen radar belirsizse canlı komutları kilitle. Bağlantı geri geldiğinde eski istekleri tekrar oynatma.

### 2.2 Laboratuvarda görülen UDP multicast uçları

Aşağıdaki A/B adları laboratuvar kayıtlarının etiketleridir. Kurulumda cihaz duyuruları ve gerçek trafik ile eşleştir. Portlar UDP hedef portlarıdır.

| Grup ve port | Trafik | Uygulama davranışı |
|---|---|---|
| `236.6.7.5:6878` | Navico keşfi | Kimlik ve kanal eşleştirmesi |
| `236.6.7.8:6678` | B görüntü akışı | Spoke çözücüye aktar |
| `236.6.7.9:6679` | B raporları | 01/02/08 C4 durumlarını işle |
| `236.6.7.10:6680` | B kontrolü | Doğrulanmış profil ve operatör yetkisiyle kullan |
| `236.6.7.13:6003` | A durum raporları | B durumundan ayrı işle |
| `236.6.7.14:6002` | Paralel kontrol | Önce dinle, B komutlarını buraya çoğaltma |
| `236.6.7.20:6690` | B hedef istekleri ve 01 D3 | Göndereni ve zamanı kaydet |
| `236.6.7.19:6689` | B hedef raporları | 01/03/05 D4 tiplerini ayır |
| `236.6.7.15:6005` | Paralel hedef ve hız trafiği | Kaynağa göre ayrı izle |
| `236.6.7.13:6006` | A hedef raporları | Kanal kimliğiyle sakla |
| `239.238.55.73:7527` | NKOE | Simrad kontrolcüsü yayınını izle |
| `236.6.7.13:6891` | Referans istemcide ek grup | Rolü kurulumda doğrula |

A kanalının görüntü adresi ilk keşif sırasında belirlenmelidir. 6003 durum portunu görüntü kaynağı olarak kullanma. Ethernet anahtarında multicast iletimini, VLAN üyeliğini ve işletim sistemi güvenlik duvarını kontrol et. Yönetilemeyen anahtarda PC başka iki cihaz arasındaki bütün tekil trafiği göremeyebilir.

### 2.3 Ek bulgu — 31 Aralık 2026 beacon

Bu bölüm yukarıdaki tabloyu değiştirmez. 31 Ekim v7 kaydındaki `01 B2` yanıtı ve 31 Aralık 2026’da aynı HALO24’ten alınan `01 B2` yanıtı, keşif yükünde iki tarayıcı adresi taşır. Portlar UDP hedef portudur. Adresler kurulumda yeniden beacon ile doğrulanır.

| Belgedeki kanal | Görüntü | Kontrol | Rapor | Hedef raporu |
|---|---|---|---|---|
| B | `236.6.7.8:6678` | `236.6.7.10:6680` | `236.6.7.9:6679` | `236.6.7.19:6689` |
| A | `236.6.7.13:6001` | `236.6.7.14:6002` | `236.6.7.13:6003` | `236.6.7.13:6006` |

31 Aralık yanıtının kaynağı keşif anında `169.254.213.219` göründü. Aynı oturumda durum raporları `192.168.1.136` kaynağından geldi. Tek bir kaynak IP cihaz kimliği sayılmaz. Seri alanı bu yanıtta `2106505722` okundu. 31 Ekim kaydındaki seri alanı `130289224` idi. Seri değişimi ayrı kurulum kaydı ister.

`6001` beacon’da A görüntü adresi olarak durur. v7 kaydında A standby kaldığı için bu portta spoke görülmedi. A kanalında Transmit kabulü, seçilen kanalın `01 C4` geçişi ve spoke akışı ile ayrıca doğrulanır. `6002` üzerinde v7 boyunca NSS periyodik `A0 C1` ve `03/04/05 C2` görüldü. Aynı kayıtta Transmit ve ayar komutları `6680` üzerindeydi.

<a id="kontrol"></a>
## 3. Ortak kontrol ve durum yönetimi

IRBIS oturumu **İzleme** yetkisiyle açılır. **Ortak kontrol** kullanıcı tarafından seçilir ve yalnızca seçili radar/kanal için geçerlidir. Bu izin IRBIS içinde uygulanır. Simrad tarafında fiziksel bir kontrol kilidi sağladığı varsayılmaz.

| Olay | IRBIS davranışı |
|---|---|
| Simrad kontrolcüsü üzerinden ayar değişti | Raporu ekrana yansıt. Aynı komutu geri gönderme. |
| IRBIS ayarı değiştirildi | Önceki değer, istenen değer ve komut anını kaydet. Gerçek değeri rapordan güncelle. |
| İstenen değer zaten aktif | Yeni geçiş doğrulaması üretme. Gereksiz gönderimi atla. |
| Eş zamanlı farklı istek görüldü | Otomatik tekrarı durdur. Son radar değerini ve çakışmayı göster. |
| Rapor süresi doldu | Son ölçümü zamanıyla göster. Komutu onaysız işaretle. |
| Simrad kontrolcüsü görünürlüğü kayboldu | Kontrolleri kapat, bekleyen istekleri iptal et, görüntü ve sensörlerin yaşını ayrı göster. |
| IRBIS kapandı | Yerel soketleri ve kayıtları kapat. Ortak radarın ayarlarını değiştirme. |

**Komut sonucu** — `sent` yalnızca yerel gönderimi, `observed_transition` radar alanında beklenen değişimi, `already_at_target` önceden aynı değeri, `timeout` yanıt alınamadığını, `conflict` eş zamanlı müdahaleyi gösterir. Durum raporu işlem numaralı bir ACK sağlamadığında değişimin tek sebebini kesinleştirme.

**Zamanlama** — Son rapor, son spoke, son kontrolcü mesajı ve son geçerli sensör ölçümü ayrı sayaçlardır. Zaman aşımını kurulumda ölçülen mesaj aralığına göre yapılandır. Isınma geçişi ile tek ayar cevabı için aynı süreyi kullanma. On saniyelik laboratuvar adımları cihazın protokol zaman aşımı değildir.

<a id="ayar"></a>
## 4. Radar komutları ve ayarlar

Bayt konumları UDP yükünün başından sıfır tabanlıdır. Hex değerleri laboratuvar örnekleridir. Her satırın cihaz ve kanal uygunluğu test edilmelidir.

### 4.1 Yayın durumu ve menzil

| İşlem | UDP içeriği | Beklenen radar raporu |
|---|---|---|
| Transmit | Önce `00 C1 01`, ardından ayrı datagramda `01 C1 01` | B kanalında `01 C4` bayt 2, 1 → 5 → 2 ve görüntü akışı |
| Standby | Önce `00 C1 01`, ardından ayrı datagramda `01 C1 00` | Durum 1 ve görüntü akışının durması |
| Menzil | `03 C1` + dört bayt işaretsiz küçük sonlu desimetre | Aynı kanalda `02 C4` menzil alanı |

Durum 1 bekleme, 5 gözlenen geçiş, 2 yayın anlamında kullanılır. Tanınmayan kodları ham değeriyle göster. Standby ortak radarın yayınını etkiler. Sadece haritadaki radar katmanını gizlemek için yerel görünürlük düğmesini kullan.

| Metre | Ham değer | Komut |
|---:|---:|---|
| 50 | 500 | `03 C1 F4 01 00 00` |
| 75 | 750 | `03 C1 EE 02 00 00` |
| 100 | 1000 | `03 C1 E8 03 00 00` |
| 1000 | 10000 | `03 C1 10 27 00 00` (hesaplanmış örnek) |

28 Ekim’de PC 100 m talep ettiğinde cihaz zaten 100 m’deydi. Simrad kontrolcüsü üzerinden 100 → 75 → 50 m geçişleri görüldü. Desteklenen menzil kademelerini seçili cihaz profilinden al. Bir deniz mili 1852 metredir.

### 4.2 Ayarların işlevi

- **Gain** alıcı kazancıdır. Düşük değer zayıf ekoları kaybettirebilir. Yüksek değer arka plan gürültüsünü artırabilir.
- **Sea** özellikle yakın mesafedeki deniz yüzeyi yansımalarını bastırır. **Rain** yağış kaynaklı geniş ekoları azaltır. İki filtreyi ayrı tut.
- **Interference** diğer radarların oluşturduğu girişimi, **Noise** görüntüdeki gürültüyü azaltmak için kullanılır.
- **Target Expansion** ekonun görüntüde kapladığı alanı değiştirir. Ekrandaki genişlik fiziksel hedef boyutu olarak kullanılmaz.
- **Doppler** göreli radyal hareketin görsel ayrımına yardımcı olur. Hedefin gerçek rotası ve yer hızı için ayrıca iz verisi gerekir.
- **Sea State** deniz koşulu profilidir. **Mode** birden fazla filtreyi ve tarama davranışını birlikte değiştirebilir. Mod değişince bütün ayarları yeniden oku.

### 4.3 Durum raporları

| Rapor | Gözlenen uzunluk | Bayt konumu ve yorum |
|---|---:|---|
| `01 C4` | En az 3 | 2 çalışma durumu |
| `02 C4` | 99 | 2–5 menzil ham değeri, 7 mod, 8–11 otomatik gain, 12 gain, 13 otomatik sea, 17 sea, 22 rain, 34 interference, 38 expansion |
| `08 C4` | 32 | 2 sea state, 4 tarama hızı, 12 noise, 13 hedef ayrımı, 14 sea clutter, 15 otomatik sea ile ilişkili alan, 18 Doppler |
| `05 D4` | 42 | 8 hedef işlemiyle ilişkili durum |
| `01 D4` | 56 gözlendi | Bölge yapılandırmasıyla eşleşen alanlar |

Ayrıştırıcı paket tipini, uzunluğu, radar kimliğini ve kanalı denetler. Yeni uzunlukta gelen paketleri ayrı örnek olarak kaydeder. `02 C4[13]` ve `08 C4[15]` farklı davranabildiğinden ikisini tek bir otomatik sea alanına indirgeme.

### 4.4 Gerçek cihaz denemeleri

Tablo 31 Ekim oturumunun B kanalına aittir. Sonuçlar komut sonrasında gözlenen alanı anlatır. Yüzde etiketleri laboratuvar uygulamasındaki taleptir. Ham değerin tam karşılığı farklı olabilir.

| Test | Paketler (sırayla) | Gözlem |
|---|---|---|
| gain_auto | `06 C1 00 00 00 00 01 00 00 00 80` | Gain 64 → 128, otomatik zaten açık |
| gain_manual_25 | `06 C1 00 00 00 00 00 00 00 00 42` | Otomatik 1 → 0, gain 128 → 66 |
| gain_manual_60 | `06 C1 00 00 00 00 00 00 00 00 9B` | Gain 66 → 155 |
| sea_auto | `11 C1 01 00 00 01` → `11 C1 01 00 00 04` | 08 C4 alanı değişti, iki raporun anlamı birlikte doğrulanmalı |
| sea_manual_20 | `11 C1 00 00 00 01` → `11 C1 00 14 14 02` | Sea 0 → 51, diğer raporda 0 → 20 |
| rain_35 | `06 C1 04 00 00 00 00 00 00 00 5B` | Rain 0 → 91 |
| rain_0 | `06 C1 04 00 00 00 00 00 00 00 00` | Rain 91 → 0 |
| interference_2 | `08 C1 02` | Zaten 2 |
| interference_0 | `08 C1 00` | 2 → 0 |
| noise_2 | `21 C1 02` | Zaten 2 |
| noise_0 | `21 C1 00` | 2 → 0 |
| target_expand_on | `12 C1 01` | Zaten 1 |
| target_expand_off | `12 C1 00` | 1 → 0 |
| doppler_on | `23 C1 01` | 2 → 1 |
| doppler_off | `23 C1 00` | 1 → 0 |
| sea_state_1 | `0B C1 01` | Zaten 1 |
| sea_state_2 | `0B C1 02` | 1 → 2 |
| mode_1 | `10 C1 01` | Harbor etiketi, mod 0 → 1 |
| mode_5 | `10 C1 05` | Weather etiketi, mod 1 → 5 |

Mod 5 ile birlikte noise 3, tarama hızı 0 ve hedef ayrımı 0 raporlandı. Arayüz etiketlerini cihaz ekranıyla eşleştir. Mod veya filtre değişikliği sırasında diğer alanları eski yerel değerlerine zorlamadan güncelle. Test profilini geri yüklemek için önce gerçek başlangıç değerlerini kaydet, önce modu sonra bağımlı alanları uygula ve sonucu geri oku. Operatörün araya girerek yaptığı değişiklikleri otomatik olarak geri alma.

<a id="ppi"></a>
## 5. Görüntü, PPI ve harita

**PPI**, radarın bulunduğu noktayı merkez alan plan görünümüdür. Her spoke, tek bir açıda yakından uzağa ölçülen eko şiddetlerini taşır. Satırları açılarına göre bir polar tamponda biriktir. Görüntü yenilenirken yalnızca değişen satırları GPU’ya aktar.

### 5.1 31 Ekim kaydından ölçülen veri düzeni

| Özellik | Ölçüm |
|---|---:|
| Birleştirilmiş UDP görüntü yükü | 7.781 |
| 17.160 baytlık yük | 7.779 |
| 544 baytlık yük | 2 |
| Ortak başlık | 8 bayt |
| Satır | 536 bayt |
| Normal yük | 8 + 32 × 536 bayt |
| Kısa yük | 8 + 1 × 536 bayt |
| Toplam satır | 248.930 |
| Satır başlangıcı | 248.928 adet 18 02 ve 2 adet 18 C2 |
| Ölçülen farklı açı | 2.048 |
| Ham açı aralığı | 0–4094, çift sayılar |

Canlı UDP soketine genellikle birleştirilmiş datagram ulaşır. PCAPNG okurken IPv4 parçalarını kaynak, hedef, protokol, IP kimliği ve sınırlı zaman penceresiyle yeniden birleştir. Eksik parçaları sıfırla doldurma. Parça kaybı, eksik datagram ve çözülemeyen satır sayaçlarını ayrı tut.

### 5.2 Çözücü

1. Doğru görüntü kanalı ve cihazı seç. Yük uzunluğu en az 544 bayt olmalı. Bu profil için `(uzunluk - 8) % 536 == 0` koşulunu denetle.
2. Sekiz baytlık genel başlığı geç. Her satırın ilk 24 baytını başlık, izleyen 512 baytını örnek verisi olarak işle.
3. Satırın 8–9. baytlarını küçük sonlu işaretsiz sayı olarak oku. Ölçülen profilde `açı = ham × 360 / 4096`, `satır = ham / 2`. Ardışık 248.929 geçişin 248.925’inde mod 4096 artışı 2 idi.
4. Referans istemcide her örnek baytının önce düşük, sonra yüksek dört biti açılır. Bu yöntemle 1024 örnek elde edilir. Ham 0–15 değerlerini sakla. Doppler sınıfları doğrulanmadan özel renk atama.
5. Kısa paketler ve 18 C2 satırları için ayrı test oluştur. Biçim eşleşmesi tek başına görüntüde kullanılabilir eko anlamına gelmez.
6. Satırın fiziksel kapsamasını menzil raporu ve bilinen uzaklıktaki sabit yansıtıcılarla kalibre et. Son örneğin ekran menziline eşit olduğunu varsayma.
7. Açı ve menzil değiştiğinde eski tamponun yanlış ölçekte görünmesini önle. Veri akışı kesilirse son taramanın yaşını göster ve eski ekoyu canlı gibi sunma.

### 5.3 Gösterim ve bindirme

| Görünüm | Gereken kaynak | Davranış |
|---|---|---|
| Pruva yukarı | Geçerli göreli açı ve anten hizası | Tekne pruvası üstte, eko tekneye göre çizilir. |
| Kuzey yukarı | Gerçek pruva ve doğrulanmış açı referansı | Gerçek kuzey üstte kalır. |
| Harita bindirmesi | Konum, gerçek pruva, zaman uyumu, anten ofseti | Ekolar harita koordinatına dönüştürülür. |
| Sabit kıyı kurulumu | Ölçülmüş anten koordinatı ve kuzey yönü | Sabit profil açıkça seçilir. Mobil sensör kaybında kendiliğinden etkinleşmez. |

Göreli ve saat yönünde artan kerteriz için `gerçek açı = (göreli açı + gerçek pruva + montaj düzeltmesi) mod 360`. Açı zaten gerçek kuzeye göre ise ikinci kez pruva ekleme. Küçük yerel düzlemde doğu bileşeni `r × sin(θ)`, kuzey bileşeni `r × cos(θ)` olur. Trigonometrik fonksiyona radyan ver. Harita motorunda gerçek koordinata dönüşüm için jeodezik hesap kullan.

Antenin GNSS referans noktasına göre ileri ve sancak ofsetini kaydet. Her satırı mümkünse ölçüm anındaki pruvayla döndür. Dönüş sırasında yalnızca en son pruvayı bütün tura uygulamak kıyı çizgisini bozabilir. Pruva veya konum güncelliği kaybolursa coğrafi bindirmeyi durdur.

**Yerel araçlar** — VRM değişken mesafe halkası, EBL elektronik kerteriz çizgisidir. Palet, saydamlık, iz süresi, halka sayısı ve katman görünürlüğü IRBIS görüntü ayarlarıdır. Ekrandaki yakınlaştırma radarın fiziksel menzilini değiştirmez.

<a id="nav"></a>
## 6. Pruva, konum ve zaman

| Ölçüm | Kullanım | Kaynak örneği |
|---|---|---|
| Gerçek pruva | Antenin baktığı yön | HDT veya geçerli gerçek yön kaynağı |
| Manyetik pruva | Manyetik yön | HDM, HDG. Gerçek yön için geçerli sapma ve varyasyon bilgisi gerekir. |
| COG | Teknenin yere göre hareket yönü | RMC |
| SOG | Teknenin yere göre hızı | RMC |
| Konum ve zaman | Harita referansı, iz zamanı | Geçerli RMC veya uygun GNSS kaynağı |
| Derinlik | Bilgi satırı | DPT, DBT |

Pruva ve COG ayrı alanlardır. Tekne dururken veya akıntıda aralarındaki fark büyüyebilir. Her ölçümde kaynak, ölçüm zamanı, alınma zamanı, birim ve geçerlilik saklanır. NMEA 2000 verisi için desteklenen ağ geçidinin gerçek çıkış biçimini kullan.

### 6.1 Simrad navigasyon yayınını izleme

`239.238.55.73:7527` grubundaki 72 baytlık NKOE yükleri kontrolcü trafiğini gözlemek için kullanılır. IRBIS bu yayını üretmez.

| Bayt | Gözlenen içerik |
|---|---|
| 0–3 | ASCII NKOE |
| 4–7 | 00 01 90 02 |
| 8–9 | Büyük sonlu sıra sayacı |
| 36–37 | 12 F1 pruva veya 02 F8 navigasyon |
| 38–39 | 01 00 |
| 40–47 | Zaman alanı adayı |
| 56–64 | Anlamı doğrulanmamış alan |
| 65–66 | Pruva paketinde küçük sonlu ham açı. Referans formülü ham × 360 / 63488 |
| 66–69 | Navigasyon paketinde COG ve SOG aday alanları |

Geçersiz ham 0xFFFF değerini sıfır olarak kullanma. Pruva ölçeğini eşzamanlı HDT ile doğrula. NKOE navigasyon paketinin varlığından geçerli enlem ve boylam sonucu çıkarma. 31 Ekim kaydında 2.601 pruva ve 2.600 navigasyon mesajı görüldü. 01 D3 hız mesajı ve A0 C1, 03 C2, 04 C2, 05 C2, 0A C2 periyodik kontrol mesajlarını ayrı sayaçlara al.

<a id="takip"></a>
## 7. Manuel hedef takibi

### 7.1 Operatör akışı

1. Operatör canlı eko üzerindeki noktayı seçer. IRBIS ilgili radar, kanal, görüntü zamanı, menzil ve açı referansını kaydeder.
2. Seçim sırasında menzil veya radar değişmişse yeni seçim ister. Eski görüntüden kontrol komutu üretmez.
3. Hedef edinme işlevi, doğrulanmış açı profili ve ortak kontrol izni varsa kullanılabilir. Komut gönderildiğinde **İstek gönderildi** gösterilir.
4. Aynı kanalın hedef raporu değişirse **Radar tepkisi gözlendi** gösterilir. Birden fazla bekleyen istek varsa tek bayt üzerinden hedef kimliği atanmaz.
5. Simrad ekranındaki hedef sembolü operatör gözlemi olarak kaydedilebilir. Sayısal iz, eşleştirilmiş ve güncel hedef kaynağından gelir.
6. İz kaybolursa son konum ve son görülme zamanı gösterilir. Manuel iptal, kontrolcü temizlemesi ve veri zaman aşımı ayrı olaylardır.

### 7.2 28 Ekim referans isteği

Kontrolcü ve PC tarafından aynı içerikle yayımlanan 22 baytlık yük, B hedef kanalı `236.6.7.20:6690` üzerinde kaydedildi.

```text
01 D1 00 00 00 00 00 00 00 00 20 00 00 00 BE 03 00 00 00 00 00 00
```

| Alan | Yorum |
|---|---|
| 0–1 | 01 D1, manuel hedef edinme isteği |
| 10–13 | Küçük sonlu 32, mesafe adayı 32 m |
| 14–15 | Küçük sonlu 958, açı adayı 95,8° |
| Diğer alanlar | Anlamı ve açı alanının tam genişliği kesinleşmedi |

27 Ekim’deki başka bir örnekte 3886 m ile seri kayıttaki 2,10 NM uyumluydu. Aynı örnekte açı adayı 211,3°, TTM gerçek kerterizi 303,7° idi. Haritadan serbest hedef seçimi açılmadan önce bilinen sabit hedefler üzerinde göreli ve gerçek açı eşleştirmesi yapılmalıdır.

| Olay | Kontrolcü | IRBIS referans PC |
|---|---:|---:|
| İstek çerçevesi | 31251 | 65235 |
| B kanalı 05 D4 bayt 8, 0 → 1 | 31255 | 65266 |
| Gecikme | 0,617 ms | 51,008 ms |
| Kontrolcüden 02 D1 | 36529 | 70438 |
| 05 D4 bayt 8, 1 → 0 | 36533 | 70442 |

PC isteği Simrad ekranında görüldü. Operatör her iki denemede de yaklaşık on saniye sonra simgenin düştüğünü ve “Seçilen hedef takip edilemedi” mesajını bildirdi. İki sıfırlamadan hemen önce kontrolcü kaynaklı temizleme mesajı var. Bu süre sabit protokol kuralı olarak kullanılmamalı. Uzun süreli hareket çözümü için ayrı saha kabulü gerekiyor.

**Hedef bırakma** — Kayıtlarda `02 D1 01 00 00 00` ve `02 D1 02 00 00 00` görüldü. İç kimlik ile TTM numarası arasında doğrulanmış eşleme bulunana kadar bırakma işlemini Simrad ekranından yürüt. 05 D4 bayt 8’i hedef sayısı, hedef kimliği veya başarılı takip göstergesi olarak yorumlama.

<a id="ttm"></a>
## 8. TTM, TLL ve otomatik bölgeler

### 8.1 Sayısal hedef girişi

Simrad sisteminin NMEA çıkışını veya bağlı ağ geçidini IRBIS’in veri kaynakları ekranında seç. Port, hız, taşıma biçimi ve hedef kaynağı kurulum bazında kaydedilir. Laboratuvardaki COM5 adı sabitlenmez. Ethernet radar akışında TTM görünmese de seri giriş ayrı izlenir.

27 Ekim kaydından örnek cümle

```text
$RATTM,01,3.51,263.3,T,1.0,169.4,T,3.49,2.3,N,1 (Halo24-640 A),T,,132018,M*68
```

| Alan sırası | Örnek | Anlam |
|---|---|---|
| 1 | 01 | Hedef numarası |
| 2–4 | 3.51, 263.3, T | Mesafe, kerteriz, gerçek yön referansı |
| 5–7 | 1.0, 169.4, T | Hız, rota, rota referansı |
| 8–9 | 3.49, 2.3 | En yakın yaklaşma mesafesi ve bu noktaya kalan süre |
| 10 | N | Deniz mili ve knot birim grubu |
| 11 | 1 (Halo24-640 A) | Hedef adı |
| 12 | T | İz durumu |
| 13 | Boş | Referans hedef alanı |
| 14 | 132018 | UTC ölçüm saati |
| 15 | M | Manuel edinme |

Cümle sonundaki yıldızdan sonraki iki hex haneyi, dolar işareti ile yıldız arasındaki karakterlerin XOR toplamıyla kontrol et. Boş alanları koru. Eksik hızı sıfıra çevirme. TCPA işaretini koru. T ve R yön referanslarını, durum alanındaki T ile karıştırma. Edinme alanında M manuel, A otomatik edinmeyi ifade eder. Durum Q edinme aşaması, T takip ve L kayıp olarak ayrı işlenir.

| 27 Ekim seri kaydı | T/M | Q/M | T/A | Q/A | Toplam cümle |
|---|---:|---:|---:|---:|---:|
| 13:20:18 | 107 | 3 | 0 | 0 | 110 |
| 13:59:13 | 16 | 0 | 49 | 7 | 72 |
| Toplam | 123 | 3 | 49 | 7 | 182 |

Bu sayılar 182 mesajı ifade eder. Aynı hedef birden fazla mesaj üretir. Otomatik edinme alanı bulunan 56 cümle vardır. 28 Ekim PC hedefi bu ayrı günün seri kayıtlarına bağlanamaz.

**TLL** — Kaynak sağlıyorsa hedef numarası, enlem, boylam, ad, zaman ve durum bilgilerini işle. TLL konumunu ve TTM hareket alanlarını yalnızca aynı kaynak, uyumlu kimlik ve yakın ölçüm zamanıyla birleştir. TLL desteğini kayıtla doğrulanana kadar isteğe bağlı tut.

**Kimlik** — İz anahtarı en az kaynak cihazı, akışı, numarayı ve oturum neslini kapsar. Kanal güvenilir biçimde biliniyorsa anahtara ekle. Sadece hedef adındaki A harfinden ağ kanalı çıkarma. AIS MMSI’si, radar iç numarası ve TTM numarası ayrı tutulur.

**Dışa aktarım** — Doğrulanmış hedef akışı gerekiyorsa kullanıcı ayrı bir NMEA çıkışı seçer. Alınan veriyi geldiği porta geri basma. Ham isteği kullanarak TTM üretme. Birden fazla çıkışta tekrar ve döngü denetimi uygula. Kaybolan hedefi sürekli güncelmiş gibi yayımlama.

### 8.2 ZoneTrack

27 Ekim kaydında 19 baytlık bölge parametreleri, 56 baytlık 01 D4 raporunda da görüldü.

```text
14 D1 00 01 01 00 00 14 06 00 00 6D 12 00 00 94 09 0F 0E
```

| Konum | Örnek yorum |
|---|---|
| 2 | Bölge indeksi adayı 0 |
| 3–6 | Yapılandırma ve etkinlik alanları, ayrı gözlem gerekir |
| 7–10 | İç yarıçap 1556 m |
| 11–14 | Dış yarıçap 4717 m |
| 15–16 | Başlangıç açısı 245,2° |
| 17–18 | Bitiş açısı 359,9° |

İkinci bölge örneğinde 500–1500 m ve 0–60° sınırları görüldü. 17 D1 sonrasında 01 D4 gelmesi durum sorgusuyla uyumlu. 17 D1’i kapatma işlemi olarak kullanma. Otomatik hedeflerden biri ilk kaydedilen 14 D1 mesajından önce görüldüğü için o mesajın bölgeyi ilk kez etkinleştirdiği kesinleşmedi. İlk sürümde bölgeyi kontrolcüden yönet, IRBIS’te raporlanan sınırları göster. Kuzeyi geçen sektörlerde açı sarmalamasını test et.

<a id="uygulama"></a>
## 9. IRBIS yazılımı ve operatör ekranı

### 9.1 Bileşenler

| Katman | Önerilen uygulama | Sorumluluk |
|---|---|---|
| Radar motoru | Yerel Go süreci | Ağ kartı, multicast, ayrıştırma, komut kuyruğu, sayaçlar ve kayıt oynatma |
| Electron ana süreç | Radar yöneticisi | Süreç yaşam döngüsü, kullanıcı yetkisi, cihaz eşleştirme ve IPC |
| Preload | Tipli sınırlı API | Tanımlı komut ve olaylar. Serbest UDP gönderme yetkisi vermez. |
| React / TypeScript | Radar paneli | Görüntü, ayarlar, hedefler ve bağlantı durumu |
| WebGL | Polar doku ve harita katmanı | Değişen satırların çizimi, saydamlık, renk ve izler |
| NMEA servisi | Mevcut ayrıştırıcının genişletilmesi | TTM, TLL ve sensör geçerliliği |
| SQLite | Yerel kalıcılık | Profiller, cihaz eşlemeleri, komut geçmişi ve oturum özeti |

Kontrolcü için ortak tek sürücü kullan. Cihaz adı yalnızca tanımlama ve tanılama amaçlıdır. Farklı paket biçimi gözlenirse ayrımı model adına göre tahmin etmek yerine keşfedilen yetenek profiline bağla. Radar motoru durduğunda kamera ve harita açık kalır. Yeniden başlatılan motor yalnızca izleme yetkisiyle bağlanır.

### 9.2 Servis sözleşmesi örneği

```ts
type Channel = 'A' | 'B'
type RadarKey = { radarId: string; channel: Channel }
type Session = RadarKey & {
  controllerId: string
  interfaceId: string
  access: 'observe' | 'sharedControl'
  controllerSeenAt: number | null
  reportSeenAt: number | null
  spokeSeenAt: number | null
}
type Request = RadarKey & {
  requestId: string
  controllerId: string
  sessionId: string
  issuedAt: number
  action:
    | { kind: 'transmit' | 'standby' }
    | { kind: 'range'; metres: number }
    | { kind: 'gain'; auto: boolean; raw: number }
    | { kind: 'rain'; raw: number }
    | { kind: 'acquire'; rangeM: number; bearingDeg: number;
        reference: 'relative' | 'true'; sweepTime: number }
}
type Track = {
  sourceId: string
  channel: Channel | null
  number: string
  generation: number
  status: 'Q' | 'T' | 'L' | 'unknown'
  acquisition: 'M' | 'A' | null
  measuredAt: number | null
  receivedAt: number
  rangeM: number | null
  bearingDeg: number | null
  bearingRef: 'T' | 'R' | null
  speedKn: number | null
  courseDeg: number | null
  courseRef: 'T' | 'R' | null
  cpaNm: number | null
  tcpaMin: number | null
}
```

Bu örnekteki istekler yetki kontrolünden sonra motor tarafından doğrulanır. Komutlar tek bir seçili kanala gider. Yoğun görüntü verisini JSON dizilerine dönüştürme. İkili aktarımda radar kimliği, kanal, satır indeksi, doku ölçüsü, menzil ve zaman damgasını beraber taşı. Renderer gecikirse eski görüntü güncellemelerini biriktirmek yerine her açı için en güncel satırı tut. Kontrol olaylarını görüntü kuyruğundan ayır.

### 9.3 Operatör ekranı

- **Üst çubuk** — Radar adı, kanal, kontrolcü bağlantısı, yetki, TX durumu, menzil, gerçek pruva, COG ve SOG.
- **Ana alan** — Harita, radar PPI ve kamera. Bölünmüş görünümde kamera ve harita yer değiştirebilir. Katman görünürlüğü ile fiziksel yayın kontrolü ayrı düğmelerdir.
- **Ayar çekmecesi** — Çalışma modu, kazanç ve parazit, Doppler, görüntü, hedefler ve tanılama grupları. Bekleyen değer ile cihazdan okunan değer ayrı gösterilir.
- **Hedef kartı** — Numara, kaynak, manuel/otomatik, durum, ölçüm yaşı, mesafe, kerteriz, hız, rota, CPA ve TCPA. Alınmayan alanlarda uzun çizgi gösterilir.
- **Tanılama** — Ağ kartı, kaynak cihaz, grup, kanal, son rapor yaşı, datagram/s, satır/s, eksik veri ve son komut sonucu.

### 9.4 Bir radar ve birden fazla kamera

Bir radar kaydına birden fazla kamera bağlanabilir. Her kameranın konumu, gerçek kuzey referansı, pan sıfırı, eksen yönü, mekanik sınırları ve görüş sektörü ayrı saklanır. Hedef konumunu önce radar koordinatından coğrafi koordinata dönüştür. Sonra her kameradan hedefe ayrı kerteriz hesapla. Radar ve kamera farklı noktalardaysa aynı pan açısını bütün kameralara gönderme.

Kamera yönlendirmesi operatör seçimi, güncel konum, geçerli kalibrasyon ve PTZ yetkisi gerektirir. İz kaybında otomatik yönlendirmeyi durdur. Kamera kontrolü ve hedef eşleştirmesi ayrı ürün kabul testlerine tabidir.

<a id="test"></a>
## 10. Kayıt, kabul testleri ve devreye alma

### 10.1 Kayıt düzeni

Normal kullanımda bağlantı değişimleri, komut, önceki değer, istenen değer, geri okunan değer, kaynak, kanal, gecikme ve sonuç saklanır. Her spoke için metin günlüğü oluşturma. Ham PCAPNG ve seri kayıt yalnızca seçilen tanılama oturumunda, süre ve boyut sınırıyla tutulur. Ağ adresleri ve konum içeren arşivleri özel depoda sakla.

Tekrar oynatma, mevcut oturum kayıtlarını ağ çıkışı kapalı bir test ortamında çalıştırır. Gerçek cihazlara hiçbir kayıt paketi iletilmez. Aynı kayıtta aynı durum geçişleri ve örnek sayıları elde edilmelidir.

### 10.2 Geliştirme ve kabul sırası

| Aşama | Teslim | Kabul ölçütü |
|---|---|---|
| P0 | Kart seçimi, keşif, kontrolcü eşleme, kayıt oynatma | A ve B ayrılır. Başlangıçta kontrol paketi çıkmaz. |
| P1 | PPI ve görüntü işleme | 31 Ekim kaydındaki 7.781 yük ve 2.048 açı yeniden elde edilir. Bilinen sabit hedefle yön ve mesafe kontrol edilir. |
| P2 | Ortak radar kontrolü | Kontrolcü üzerinden yapılan değişiklik IRBIS’e yansır. IRBIS isteği aynı kanalın raporunda izlenir. Otomatik geri gönderim olmaz. |
| P3 | Navigasyon ve harita | Gerçek pruva ve konum güncelken bindirme hizalıdır. Eski veriyle çizim durur. |
| P4 | TTM ve hedef tablosu | İki COM5 kaydında 110 ve 72 cümle ayrılır. Manuel ve otomatik edinme ayrı görünür. |
| P5 | Manuel seçim | Bilinen hedefte açının referansı doğrulanır. İstek, ekran sembolü ve sayısal iz zamanları ayrı kaydedilir. |
| P6 | Bölge ve kameralar | Bölge sınırları kontrolcü ekranıyla eşleşir. Her kamera kendi kalibrasyonuyla doğru hedefe yönelir. |

### 10.3 Kurulum kontrol listesi

- [ ] Fiziksel radar, kontrolcü ve ağ kartı kimlikleri kaydedildi.
- [ ] A/B kanalları ve aktif menzil eşleşti.
- [ ] Kontrolcü yayını ve IRBIS’in yalnızca dinlediği navigasyon trafiği doğrulandı.
- [ ] Konum, gerçek pruva, COG ve SOG ayrı ayrı kontrol edildi.
- [ ] Anten konumu, montaj yönü ve harita hizası sabit referanslarla sınandı.
- [ ] Kontrolcüde yapılan bir ayar IRBIS’te otomatik göründü.
- [ ] Ortak kontrol sırasında ayar öncesi ve sonrası raporlar kaydedildi.
- [ ] NMEA hedef çıkışının hangi cihazdan ve hangi porttan alındığı kaydedildi.
- [ ] Kontrolcü bağlantısı kesilince yeni isteklerin engellendiği doğrulandı.
- [ ] IRBIS kapandığında ortak radarın çalışma durumu değişmedi.
- [ ] Test sonunda ayarlar operatörün istediği profil ile karşılaştırıldı.

Canlı yayın testleri, üretici kurulum talimatlarına uygun ve yetkili operatörün kontrolündeki sahada yapılır. Kontrolcü üzerinden kullanılan seyir işlevleri korunur. Geliştirme aşamasındaki IRBIS ölçümleri tek başına seyir veya çarpışma önleme kararı için kullanılmaz.

<a id="kanit"></a>
## 11. Paket kayıtları ve kaynaklar

### 11.1 Başvuru kayıtları

| Kaynak | Kullanım |
|---|---|
| [`../05-envanter/eldeki-bilgi-envanteri.md`](../05-envanter/eldeki-bilgi-envanteri.md) | IRBIS proje yapısı, laboratuvar bağlantıları, NDATAREADER referansı |
| [`../06-eski-plan/halo-radar-master-plan.md`](../06-eski-plan/halo-radar-master-plan.md) | Mimari, NKOE, hedef veri modeli ve kabul planı |
| [`../02-saha/hedef-ve-zonetrack-analizi.md`](../02-saha/hedef-ve-zonetrack-analizi.md) | 27 Ekim manuel seçim ve ZoneTrack örnekleri |
| COM5 USB Serial Port_20261027_132018.rx.ebl ve 135913.rx.ebl | Seri hedef mesajları, İndirilenler |
| [`../02-saha/v6-hedef-dogrulama-raporu.md`](../02-saha/v6-hedef-dogrulama-raporu.md) | Ortak hedef seçimi ve operatör gözlemi |
| [`../02-saha/v6-hedef-kanit-paketleri.csv`](../02-saha/v6-hedef-kanit-paketleri.csv) | Hedef istekleri, rapor ve temizleme zamanları |
| [`../04-kayit/2026-10-31-v7-ethernet.pcapng`](../04-kayit/2026-10-31-v7-ethernet.pcapng) | 31 Ekim, 147.910.520 bayt, 114.357 Ethernet çerçevesi |
| [`../03-ayarlar/v7-ayar-dogrulama-raporu.md`](../03-ayarlar/v7-ayar-dogrulama-raporu.md) | Radar durum alanları, ayar geçişleri |
| [`../03-ayarlar/v7-komut-yanit-analizi.csv`](../03-ayarlar/v7-komut-yanit-analizi.csv) | Komut yükleri ve karşılık gelen rapor çerçeveleri |

### 11.2 Uygulama kararı

İlk teslimde ortak kontrolcü bağlantısı, gerçek PPI, ayarların geri okunması ve seri hedef ekranı birlikte ele alınır. Serbest hedef seçimi açı kalibrasyonuyla, hedef bırakma kimlik eşleştirmesiyle, bölge yazma ise kontrollü geçiş testiyle açılır. Aynı kurallar bütün Simrad kontrolcülerinde geçerlidir.

### 11.3 Ek bulgu — 31 Aralık 2026 uygulama notu

31 Ekim kaydı B kanalında TX, Standby ve ayar geri okumasını doğrular. A kanalının kontrol ve görüntü adresleri beacon’dan gelir. A kanalında operatör TX denemesi bu ek notun yazıldığı anda kayıtlı geçiş değildir. IRBIS açılışta TX göndermez, kapanışta Standby göndermez, NKOE veya keepalive yayımlamaz.
