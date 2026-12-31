# SIMRAD HALO24 – v6 Referans Tekrarı Son Doğrulama Raporu

**Tarih:** 28 Ekim 2026  
**Kaynaklar:** `ethernet_full(5).pcapng`, `radar_events(5).log`, `test_sonuclari(1).json`, kullanıcının eşzamanlı NSS ekran gözlemi.  
**Amaç:** NSS'nin gerçek `01 D1` hedef edinme komutunu PC'den birebir gönderdiğimizde radardan benzer bir yanıt ve NSS'de hedef simgesi alıp almadığımızı doğrulamak.

## Son karar (kanıt düzeyleriyle)

- **Yüksek güven — NSS ile PC'nin aynı komut yükünü yayınlaması:** `01D1000000000000000020000000BE03000000000000` (22 bayt), 32 m ve 95,8° adayı, hedef `236.6.7.20:6690`, kaynak port `6690`.
- **Yüksek güven — radar tepkisi:** Her iki gönderimden hemen sonra radarın *B kanalındaki* `05 D4` yanıtında ofset 8 değerinin `0 → 1` değişmesi; NSS için 0,617 ms, PC için 51,008 ms.
- **Yüksek güven — NSS hedef yönetimi:** NSS'den gelen `02 D1 01 00 00 00` (ilk hedef) ve `02 D1 02 00 00 00` (PC denemesi sonrasındaki ikinci hedef) ile radar durumunun `1 → 0` değerine geri dönmesi.
- **Gözlemsel doğrulama — NSS ekranı:** Kullanıcı, NSS'nin PC tarafından tetiklenen hedef simgesini de gösterdiğini, her iki hedefin kararlı takibe dönüşmeden otomatik düştüğünü bildirdi. Uygulamanın JSON dosyasında PC ekran sonucu `unknown` görünüyor; çünkü test sırasında işaretleme unutuldu. Bu, kullanıcı beyanıyla tamamlanan **ayrı bir gözlemdir**, ağ kaydının tek başına ispatı değildir.
- **Henüz doğrulanmayan:** Kalıcı hedef izleme / gerçek MARPA hareket çözümü; `$RATTM` hedef çıktısı; NSS tümüyle kapalıyken gerçek sensör girdisiyle aynı işlevin sürmesi.

## Ham dosya bütünlüğü ve ağ topolojisi

- Tam PCAPNG: **86.687 Enhanced Packet Block** (86.687 Ethernet frame), yaklaşık **109,94 MB (ondalık)**.
- Wireshark dumpcap raporu: **86.687 alındı / 0 raporlanmış kayıp**. Unmanaged switch olması nedeniyle görünmeyen unicast trafik olabilir.
- İlk paket **15:52:33.531**, son paket yaklaşık **15:56:15.676**. Uygulamanın 8/8 test süresi **15:53:03.734–15:56:14.430**.
- PC: `192.168.1.34`; NSS: `169.254.205.130`; HALO: `192.168.1.156`.
- Radar B hedef durum raporu: `236.6.7.19:6689`; radar A eş akış: `236.6.7.13:6006`; komut kanalı: `236.6.7.20:6690`.

## İki referans denemesi: kanıt zinciri

| Adım | NSS hedefi (ID 1 adayı) | PC hedefi (ID 2 adayı) |
|---|---|---|
| Gönderen | `169.254.205.130` | `192.168.1.34` |
| `01 D1` | 15:54:18.071267, frame **31251** | 15:55:24.301432, frame **65235** |
| İçerik | `01D1000000000000000020000000BE03000000000000` | **Aynı 22 bayt** |
| `05 D4` 0→1 | 15:54:18.071884, frame **31255** | 15:55:24.352440, frame **65266** |
| Tepki gecikmesi | **0,617 ms** | **51,008 ms** |
| NSS `02 D1` | 15:54:28.350, frame **36529**, `02D101000000` | 15:55:34.404, frame **70438**, `02D102000000` |
| `05 D4` 1→0 | 15:54:28.351562, frame **36533** | 15:55:34.405117, frame **70442** |
| Aktif durum aralığı | **~10,28 sn** | **~10,05 sn** |

İlk iki NSS `01 D1` denemesinde (26 m / 252,3°) radar B'nin ofset 8 alanı 1'e geçmedi. Üçüncü denemede (32 m / 95,8°) geçti; v6 bu üçüncü paketi referans seçerek kullandı.

## Radar B/A durum ayrımı

- `05 D4` gönderimi iki kanalda incelendi. Radar A (`6006`): **91 paketin tamamında ofset 8 = 0**.
- Radar B (`6689`): **98 rapor**, 10'unda ofset 8 = 1; sıfır-bir-sıfır geçişleri her iki denemede de doğrulandı.
- Ofset 8'in resmi protokol adı kesin bilinmiyor. Hedef sayısı/aktif izleme durumu olduğu kuvvetle düşünülse de salt bu değerden hedefin kararlı izlemeye geçtiği sonucu çıkarılamaz.

## NSS neden 10 saniye sonra düşürüyor?

Her iki denemede yaklaşık 10 saniye sonra **NSS kaynaklı** `02 D1` paketi, radar B `05 D4` alanının sıfırlanmasından önce görülüyor. Dolayısıyla “radar kendiliğinden kapattı” iddiası bu dosyada gösterilmiş değil. NSS'nin sonuç alamadığı/iz kaybettiği hedefi otomatik temizlemesi veya bir zaman aşımı olasılığı var. Kullanıcının kapalı ev ortamı ve gerçek/stabil bir hedef bulunmayışı açıklaması makul fakat paketlerden tek başına kanıtlanamaz.

## Navigasyon ve NMEA

- `169.254.205.130` kaynaklı **2.222 adet `NKOE 12 F1` (heading)** ve **2.222 adet `NKOE 02 F8` (navigasyon)** paketi bulundu; hepsi 72 bayt.
- Heading ofset 65–66 little-endian, `raw * 360 / 63488` ölçeğine göre **273,55°–281,90°**, ortalama **277,80°**. İlgili komut anlarında NSS heading yayını sürüyor.
- `02 F8` paketlerindeki ofset 65–66 değeri bu oturumda **0xFFFF** (COG geçersiz işareti olarak yorumlanıyor). Bu, NSS'deki GPS'in veya bütün diğer veri kaynaklarının yok olduğu anlamına gelmez.
- PCAPNG içinde `$RATTM` ASCII dizisi **bulunmadı**. Bu, seri/NMEA 2000 çıkışlarında hiç TTM olmadığı sonucunu vermez; o kaynaklar bu Ethernet kaydının kapsamında değil.
- PC kendi heading/GPS yayını üretmedi. **Bu deney NSS'nin navigasyon kaynağına bağımlılığı ortadan kaldırdığımızı kanıtlamaz.**

## Kontrol işlevleri

- PC'den Transmit: `00C101` + `01C101`. Radar B `01 C4` sırası 1 → 5 → 2.
- PC menzil isteği: `03C1E8030000` = **100 m** (değer desimetre). NSS test sırasında menzili ayrıca 75 m ve 50 m'ye düşürmüş; bu, manuel NSS arayüz değişikliğine uygun olabilir. `01 D1` hedef testleri sırasında radar B **50 m** menzildeydi.
- PC Standby: `00C101` + `01C100`. Radar B `01 C4` tekrar 1 oldu. **8/8 test tamamlandı** ve kayıt kapatıldı.

## Çıkarım ve sonraki mühendislik adımları

**Tamamlanmış/kanıtlı alt hedef:** PC'nin NSS ile aynı `01 D1` edinme isteğini göndermesi ve radar + NSS ekosisteminin bunun ardından hedefe bağlı durum üretmesi; kullanıcı gözleminde NSS hedef simgesinin görünmesi. Bu hedef edinme komutunu artık ileri düzey prototipte temel kabul etmek makul.

**Kapanmamış alt hedefler:** Radarın kalıcı hedefi takip edebilmesi, gerçek hedefin mesafe/açı/hız/CPA/TCPA çıktısını almak, bağımsız NMEA/heading/GNSS kaynağını PC üzerinden radara sağlamak, NSS'siz tek cihaz mimarisini doğrulamak. Sonraki üretim tasarımında gözlemlenebilir hedef durumu, kimlik yönetimi, hata/timeout yönetimi ve serbest bırakma (`02 D1`) için emniyetli kontrol yapılmalı.

**Sonuç:** `01 D1` kontrol paketi formatı ve radarın hedef durumu tepkisi **yüksek güvenle doğrulandı**. Ancak “NSS bütünüyle gereksiz” veya “kararlı MARPA çözülmüş” iddiaları bu test verilerinden çıkarılamaz.

## Ek bulgu — 31 Aralık 2026

Bu raporun B hedef kanalı `236.6.7.19:6689` ve A eş akışı `236.6.7.13:6006` ayrımı geçerlidir. 31 Aralık beacon’ı aynı eşleşmeyi taşır. `05 D4` bayt 8, bu ek notta da takip başarısı sayılmaz. Kararlı iz için TTM veya eşdeğer sayısal çıktı gerekir.
