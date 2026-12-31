# SIMRAD HALO24 — NSS / NSO / MPU Watch Target ve ZoneTrack Ethernet Protokol Analizi

**Araştırma tarihi:** 28 Ekim 2026  
**Kaynak veri tarihi:** 27 Ekim 2026  
**Amaç:** NSS / NSO / MPU cihazlarının HALO24 radarına gönderdiği manuel (Watch Target) ve otomatik (ZoneTrack) hedef takip komutlarını Wireshark ve seri port kayıtlarından belirlemek; bağımsız PC uygulamasına entegrasyon yolunu tanımlamak.

> **Kanıt seviyesi notu:** Bu belge gerçek paketlerde görülen ham baytları içerir. Resmî, üretici onaylı bir komut spesifikasyonu değildir. `14 D1` ile bölge yapılandırma eşleşmesi çok güçlüdür; `01 D1` ile manuel hedef edinme ilişkisi güçlüdür ancak parametreler tamamen çözülmemiştir. Aktif seyir güvenliği uygulamalarında doğrulanmamış komutlar kullanılmamalıdır.

## 1. Kullanılan kaynaklar

Yerel dosyalar:
- `watch target (1).pcapng`: 50.086 paket; 86,689 s; ilk paket 2026-10-27 13:20:33.171751 UTC.
- `yeni zone track(1).pcapng`: 56.426 paket; 96,292 s; ilk paket 2026-10-27 13:58:54.369658 UTC.
- `COM5 USB Serial Port_20261027_132018.rx(2).ebl`: 110 adet `$RATTM` cümlesi.
- `COM5 USB Serial Port_20261027_135913.rx(2).ebl`: 72 adet `$RATTM` cümlesi.
- `bulgu.txt`: Cursor'ın ön analiz sonuçları; bağımsız paket incelemesiyle karşılaştırıldı.

Dış referanslar:
- OpenCPN radar_pi README: https://github.com/opencpn-radar-pi/radar_pi
- NavicoControl.cpp: https://raw.githubusercontent.com/opencpn-radar-pi/radar_pi/master/src/navico/NavicoControl.cpp
- NavicoReceive.cpp: https://raw.githubusercontent.com/opencpn-radar-pi/radar_pi/master/src/navico/NavicoReceive.cpp
- Simrad HALO Dome: https://www.simrad-yachting.com/halo-dome-radar/
- HALO20+/24 yazılım güncellemesi: https://aegeanel.com/en/the-halo20-24-radar-software-update-is-released-2/

**Cihaz / yazılım:** HALO24-640 A radar. MFD tarafında `Brand: Simrad`, `AppVersion: 70.1.41` duyurusu görüldü. Tek başına bu kayıt NSS mi NSO MPU mu modelini kesin belirlemez.

## 2. Doğrulanan ağ topolojisi

| Adres | Rol | Güven |
|---|---|---|
| `169.254.230.10` | Radar: spoke, status ve ZoneTrack geri bildirimini yayımlıyor | Yüksek |
| `169.254.212.184` | Simrad kontrol / görüntüleme ünitesi: komutlar, NKOE ve Simrad cihaz duyuruları | Yüksek |
| `169.254.192.88` | NMEA / GPS / heading gateway yayınları | Yüksek |
| `169.254.122.93` | İkinci istemci / ağ katılımcısı; radar keep-alive mesajları var | Orta, model belirsiz |

| UDP hedefi | Gözlenen amaç |
|---|---|
| `236.6.7.8:6678` | Radar spoke görüntü verileri (çok sayıda IP fragment) |
| `236.6.7.9:6679` | Radar status/report, A kanalı |
| `236.6.7.10:6680` | Radar control / keep-alive; `A0 C1`, `03/04/05 C2`, `A0 C2` |
| `236.6.7.20:6690` | HALO kontrol / navigation mesajları **ve takip komutları** |
| `236.6.7.19:6689` | HALO report/status, **ZoneTrack `01 D4` durumu** |
| `236.6.7.15:6005` | Paralel navigasyon/sürat yayını; aynı `01 D3` ailesi |
| `239.238.55.73:7527` | `NKOE` ile başlayan heading/navigation mesajları |
| `169.254.255.255:60001` | NMEA 0183 GPS ve heading cümleleri |
| `169.254.255.255:20000` | `$MXPGN` NMEA 2000 dönüştürülmüş gateway cümleleri |

**Önemli ayrım:** `$RATTM` bir radara gönderilen takip başlatma komutu değil, izlenen hedefin çıktısıdır. İki Ethernet kaydında düz metin `$RATTM` bulunmadı; seri COM5 kayıtlarında mevcut. MFD'nin bunu seri çıkışa yayınlaması olasıdır; doğrulanmış bir radar–Ethernet target listesi şeması bulunmadı.

## 3. Watch Target: yakalanan manuel takip komutu

**27.10.2026 13:20:45.919 UTC**  
**Kaynak:** `169.254.212.184:6690`  
**Hedef:** `236.6.7.20:6690`  
**UDP payload (22 bayt, aynen):**

```hex
01 D1 00 00 00 00 00 00 00 00 2E 0F 00 00 41 08 00 00 00 00 00 00
```

- `01 D1`: **Watch / acquire target için güçlü aday opcode**.
- Bayt 10–13 `2E 0F 00 00` little-endian unsigned integer `3886` verir. Eğer metre ise `3886 / 1852 = 2,0983 NM`.
- Seri çıktı `13:20:45` sırasında **hedef 04** için `2.10 NM`, `303.7° True`, durum `Q` (acquisition/query), acquisition `M` gösteriyor. **3886 metre ≈ 2.10 NM eşleşmesi çok güçlü.**
- Bayt 14–17 `41 08 00 00` little-endian integer `2113`; bunun heading-relative bearing, ekran açısı veya başka bir koordinat olduğunu henüz kanıtlayamıyoruz. `211.3°` varsayımı yalnızca hipotezdir; gerçek TTM true bearing `303.7°` olduğundan doğrudan eşit değildir.
- Başlangıçtaki diğer sıfır alanların ve 22 baytın tamamının anlamı bilinmiyor.

**27.10.2026 13:20:56.082 UTC**  
Aynı kaynaktan aynı multicast hedefe 6 baytlık komut:

```hex
02 D1 54 01 00 00
```

- `02 D1`: **Watch Target kapat / release / cancel için güçlü aday.**
- `54 01 00 00` little-endian `340`, ancak bunun dahili hedef ID'si olduğu **doğrulanmadı**; NMEA TTM ID `04` ile eşitlemeyin.
- Hedef 04 seri çıktıda `13:20:45`, `13:20:49`, `13:20:53` zamanlarında `Q` durumu gösteriyor; sonrasında görünmüyor. Bu olay sıralaması `02 D1` ile takibi iptal etme hipotezini destekliyor.
- Başka bir hedefi manuel Watch seçip kaldırırken yeni iki ayrı pcap alınarak parametreler karşılaştırılmalı.

## 4. ZoneTrack: 14 D1 komut ailesi — en güçlü bulgu

**27.10.2026 13:59:18.660 UTC**

```hex
14 D1 00 01 01 00 00 14 06 00 00 6D 12 00 00 94 09 0F 0E
```

Kaynak `169.254.212.184:6690`, hedef `236.6.7.20:6690`. **Tam 19 bayt.**

Olası alan dökümü (bayt indeksleri sıfır tabanlı):

| Bayt | Ham | Olası yorum | Doğrulama |
|---|---|---|---|
| 0–1 | `14 D1` | ZoneTrack parametre ayarlama opcode'u | Çok yüksek |
| 2 | `00` | Zone indeks 0 | Yüksek |
| 3 | `01` | Şekil/mode alanı | Belirsiz |
| 4 | `01` | Zone etkin (1) / pasif (0) | Yüksek |
| 5–6 | `00 00` | Bilinmiyor | Belirsiz |
| 7–10 | `14 06 00 00` | `1556` metre = **0,840 NM** | Yüksek |
| 11–14 | `6D 12 00 00` | `4717` metre = **2,547 NM** | Yüksek |
| 15–16 | `94 09` | `2452 / 10 = 245,2°` | Yüksek |
| 17–18 | `0F 0E` | `3599 / 10 = 359,9°` | Yüksek |

**İki ayrı menzil ve iki ayrı açı değeri:** Bölge geometrisine uyuyor. Bu açıların tam olarak referans sistemi (true/relative), başlama/bitme şekli, şekil kodu henüz bağımsız test edilmedi.

### Açı değişikliği: byte-level karşılaştırma

`13:59:32.536` — son açı 45,0° olarak değiştiriliyor:

```hex
14 D1 00 01 01 00 00 14 06 00 00 6D 12 00 00 94 09 C2 01
```

`13:59:34.211` — son açı tekrar 359,9°:

```hex
14 D1 00 01 01 00 00 14 06 00 00 6D 12 00 00 94 09 0F 0E
```

Yalnızca son iki baytın 450 ↔ 3599 olarak değişmesi ve radarın durum raporunda aynı değişikliğin görülmesi **0,1° çözünürlük yorumunu kuvvetlendirir.**

### İkinci bölge kapalı / varsayılan parametreler

`13:59:43.377`:

```hex
14 D1 01 01 00 00 00 F4 01 00 00 DC 05 00 00 00 00 58 02
```

- Bölge index = `01`.
- Etkinlik adayı = `00` (**kapalı**).
- 500 metre, 1500 metre, 0,0°, 60,0° alanları mevcut.
- Radarın yanıtındaki ikinci-zone durum baytı da `00` → `01` gibi bir durum güncellemesi gösteriyor (iç alan semantiği tamamıyla belgelenmiş değil); sonuç raporunda gönderilen geometri aynen korunuyor.

### RADARDAN GERİ BİLDİRİM — çok güçlü ispat

**`13:59:18.660 UTC`:** Radar `169.254.230.10:56425` → `236.6.7.19:6689` adresine **56 baytlık `01 D4` durum raporu** yolladı. Rapor içinde `14 D1`'deki veri bloğu aynen geçiyor:

```hex
01 D4 2C 01 00 00 B4 00 00 00 00 02 10 00 01 01 00 00
14 06 00 00 6D 12 00 00 94 09 0F 0E
00 00 00 00 F4 01 00 00 DC 05 00 00 00 00 58 02
00 00 00 00 00 00 00 00 00 00
```

- `01 D4`: ZoneTrack state / report **güçlü biçimde doğrulandı**.
- `13:59:32.536` son açı `45,0°` yapıldığında radar durum raporu da bunu `C2 01` olarak yansıtıyor.
- `13:59:34.211` `359,9°` geri getirildiğinde rapor da `0F 0E` olarak güncelleniyor.
- Bu korelasyon, `14 D1`'in gerçekten **radar tarafından tüketilip kabul edilen bir zone-konfigürasyon mesajı** olduğunu gösterir. Sadece ekranda çizilmiş yerel bir koordinat değildir.

### 17 D1 — durum sorgusu hipotezi

Zone kaydında 4 kez:

```hex
A0 C2 00 00 00 00 00 00 00 00 00
17 D1 00 00 00 00 00
```

İlki `236.6.7.10:6680`, ikincisi `236.6.7.20:6690` adresine gidiyor. Olay zamanları yaklaşık `13:59:26.8`, `13:59:38.9`, `13:59:51.5`, `14:00:20.4`.

- `17 D1`'den hemen sonra `01 D4` zone-state raporu görülüyor.
- Dolayısıyla `17 D1` mesajının **zone durumunu sorgulamak/yenilemek** için kullanılması güçlü bir hipotez. Bunu 'takibi kapat' olarak kabul etmek yanlış olabilir.
- `A0 C2`'nin ilişkisi gözlendi ama kesin işlevi henüz belirlenmedi.

## 5. NMEA çıktısıyla korelasyon

**Manuel takip seri kaydı (A):** 110 `$RATTM` mesajı, hedef ID 01–04, acquisition flag `M` (manual). Hedef 04 `Q` statüsündeydi, `2.10 NM`, `303.7° True`.

**Otomatik bölge seri kaydı (B):** 72 `$RATTM` mesajı, ID 01 `M`, ID 30–36 `A` (automatic). Bu hedefler ağırlıkla `0,9–1,35 NM` civarında ve 267–290° bearing bölgesinde; 14 D1'den çözümlenen `0,84–2,55 NM`, `245,2–359,9°` sınırlarıyla uyumlu.

NMEA örnekleri:

```text
$RATTM,04,2.10,303.7,T,,,T,,,N,4 (Halo24-640 A),Q,,132045,M*56
$RATTM,30,1.23,267.7,T,0.0,0.0,T,1.19,-0.0,N,30 (Halo24-640 A),T,,135917,A*72
```

**Önemli korelasyon sınırı:** Otomatik ID 30, ilk görülen `14 D1` komutundan yaklaşık 1–2 saniye **önce** TTM çıktısına giriyor. Bu yüzden yakalanan `14 D1` paketinin ilk 'açma' olayı olduğu söylenemez; büyük olasılıkla o anda zaten etkin olan zone'un parametre gönderimi/güncellemesi. Yine de `14 D1` ⇄ `01 D4` yapılandırma eşleşmesi doğrudan kanıttır.

## 6. OpenCPN kaynak kodu neyi doğruluyor?

`src/navico/NavicoControl.cpp`:

```cpp
static const uint8_t COMMAND_STAY_ON_A[2] = {0xa0, 0xc1};
static const uint8_t COMMAND_STAY_ON_B[2] = {0x03, 0xc2};
static const uint8_t COMMAND_STAY_ON_C[2] = {0x04, 0xc2};
static const uint8_t COMMAND_STAY_ON_D[2] = {0x05, 0xc2};
static const uint8_t COMMAND_STAY_ON_E[2] = {0x0a, 0xc2};
```

Bunlar ağımızdaki periyodik 2 baytlık paketlerle **birebir eşleşiyor**, dolayısıyla kontrol kanalı ve protokol ailesi doğru tanımlanmış. Radar_pi, MFD olmadan Navico/HALO görüntüsünü okuyabiliyor ve bazı radar ayarlarını gönderebiliyor. **Fakat radar_pi'nin kendi MARPA/ARPA hedef izleme algoritması olması, HALO24'ün gömülü Watch Target / ZoneTrack komutları tam olarak belgelenmiştir anlamına gelmiyor**. `01 D1`, `02 D1`, `14 D1`, `17 D1`, `01 D4` haritalaması bu kayıtlardan türetilmiştir.

`NavicoReceive.cpp`:
- `NKOE` başlıklı 72 baytlık heading/navigation paketleri.
- `239.238.55.73:7527` üzerinden heading/navigation yayını.
- `236.6.7.20:6690` üzerinde HALO speed/navigation yayını.

Heading ve GPS doğruluk şartları önemli. HALO'nun NMEA 2000 kablosuna doğrudan bağlanmaması gerekebilir; MFD'den Ethernet üzerinden uygun navigation mesajlarını alması ayrı konudur.

## 7. NSS / NSO / MPU / SDK bağımlılığı için karar

**Fiziksel NSS/NSO mutlaka gerekli mi?** Gömülü radar kontrol protokolü uygulamamız tarafından doğru şekilde gerçekleştirilebilirse teorik olarak hayır. Ancak MFD olmadan watchdog, heading/GPS aktarımı, radar kontrol durumu ve dahili tracking ile TTM çıktısının üretilmesi laboratuvarda **henüz doğrulanmadı**.

**Navico SDK şart mı?** Resmî, belgelenmiş bir SDK destek/garanti sağlar; UDP protokolü doğrudan uygulanacaksa teknik olarak zorunlu görünmez. Resmî API ve lisans hakları ayrı doğrulanmalıdır.

**MFD olmadan en düşük riskli ilk aşama:** NSS bağlıyken PC uygulaması yalnızca dinlesin; `$RATTM` çıkışını ve radar spoke paketlerini görselleştirsin. Sonra test tezgâhında MFD etkisizleştirerek PC'nin navigation/keepalive/control paketleriyle bağlantıyı sürdürüp sürdüremediğini ölçün.

## 8. IRBIS / bağımsız uygulama mimarisi

```text
                        RADAR ETHERNET / UDP
SIMRAD HALO24 ========================================== PC (IRBIS)
   |                         |                              |
   |  Spoke 236.6.7.8:6678   |                         Radar Receiver
   |------------------------>|                         UDP / Reassembly
   |                         |                              |
   |  Report 236.6.7.19:6689 |                         Track Controller
   |------------------------>|                         01 D4 decoder
   |                         |                              |
   |  Command 236.6.7.20:6690|                         Watch / Zone (TEST)
   |<------------------------|                         01 D1 / 14 D1
   |                         |
   |  Heading/NKOE/Navigation|                         Navigation Input
   |<------------------------|
   |                         |
   +------- NMEA TTM <--- MFD serial out / approved gateway ---> Track Overlay
```

Uygulamada mantıksal modüller:
1. `RadarDiscoveryService`: arayüz bulma, IP/multicast üyeliği, radar kimliği.
2. `RadarSpokeReceiver`: UDP fragmented paketleri doğru birleştirme, PPI çözümleme.
3. `RadarNavigationService`: heading/GPS ve NKOE formatları; valid/invalid kalite kontrolü.
4. `RadarTrackCommandCodec`: salt hex örneklerinden parametrik mesaj üretimi; **önce offline test**.
5. `RadarStatusDecoder`: `01 D4` zone report; komut ve rapor değerlerini karşılaştırma.
6. `Nmea0183TtmParser`: `$RATTM` → ID, range, bearing, speed, course, CPA, TCPA, A/M, Q/T.
7. `TrackStore`: hedef yaşam döngüsü / güncellenme / son görülme zamanları / kayıp.
8. `RadarPpiOverlay`: NMEA hedeflerine radar üzerinde konum hesaplama; video-radar ses/uyarı sistemi bağımsız.

## 9. Wireshark filtreleri

Tüm HALO tracking komutlarını incelemek:

```wireshark
ip.src == 169.254.212.184 && udp.dstport == 6690
```

Watch Target:

```wireshark
udp.dstport == 6690 && udp.payload[0:2] == 01:d1
```

Manual target iptali adayı:

```wireshark
udp.dstport == 6690 && udp.payload[0:2] == 02:d1
```

ZoneTrack yapılandırma:

```wireshark
udp.dstport == 6690 && udp.payload[0:2] == 14:d1
```

ZoneTrack durum sorgusu adayı:

```wireshark
udp.dstport == 6690 && udp.payload[0:2] == 17:d1
```

Radar ZoneTrack raporu:

```wireshark
udp.dstport == 6689 && udp.payload[0:2] == 01:d4
```

**Not:** Büyük radar görüntü datagramları IPv4 fragmente edildiğinden sadece ilk IP fragmentinde UDP başlığı bulunur. Tüm fragmanları yanlışlıkla ayrı birer UDP mesajı gibi yorumlamayın. Wireshark'ın IP reassembly özelliğini kullanın.

## 10. Kesin doğrulama için bir sonraki veri alma prosedürü

Tek cihaz, tek radar menzili, kararlı GPS/heading ve emniyetli test düzeneği kullanın.

1. Radar ve MFD zaten açıkken **30 saniye baseline** kayıt alın, hiçbir menüye dokunmayın.
2. Tam olarak bir görünür hedefte **Watch** yapın; tıklama anını saat/milisaniye ile kaydedin; **20 saniye** kayıt alın.
3. Aynı hedef için **Stop watching** yapın; tekrar **20 saniye** kayıt alın.
4. Başka mesafedeki ve bearing'deki tek hedefte Watch işlemini tekrarlayın; `01 D1` baytlarında hangi alanların değiştiğini karşılaştırın.
5. Önce kapalı olan Zone 0'ı açın, sadece iç menzili değiştirin; sonra yalnız dış menzil, sonra açı, sonra disable. Her işlem için ayrı PCAP alın.
6. Zone 1 için aynı testleri yapın; indeks, etkinleştirme ve şekil byte'larını ayırın.
7. Her kontrolün ardından `01 D4` raporunu ve NMEA `$RATTM` durumunu eşleştirin.
8. **Ancak rapor + TTM + MFD görsel onayı alındıktan sonra** laboratuvar düzeneğinde sentetik komut gönderimini düşünün. Önce paketleri birebir replay etmek yerine codec'in sadece ürettiği baytları birim testinde kontrol edin.

**Güvenlik:** Aktif seyir/çarpışmadan kaçınma sisteminde test yapmayın. Çoklu MFD kontrolünün çakışması, heading/GPS eksikliği ve firmware sürüm farkları hedef takibini hatalı gösterebilir.

## 11. Güven düzeyi ve nihai sonuç

| İddia | Kanıt | Güven |
|---|---|---|
| MFD `169.254.212.184` üzerinden radar komutları yayımlıyor | Navico kontrol opcode'ları, Simrad JSON duyurusu | Yüksek |
| `14 D1` = ZoneTrack zone parametre gönderimi | 19 bayt alanları, art arda açı değişimi, eş zamanlı `01 D4` radar status | Çok yüksek |
| `01 D4` = ZoneTrack durum raporu | Radar kaynak IP, komutla birebir geometri alanları | Çok yüksek |
| `01 D1` = Watch / manual acquisition | Zaman korelasyonu, 3886m=2.10NM ve seri `Q` | Yüksek ama ek test gerekli |
| `02 D1` = Stop Watching | Watch kaydında daha sonra görülmesi | Orta |
| `17 D1` = Zone status sorgusu | Hemen ardından `01 D4` yanıtı | Yüksek ama tekrar testi gerekli |
| NSS olmadan HALO24 tracking başlatıldı | MFD bağlantısı koparılmış test yok | **Henüz kanıtlanmadı** |
| Target listesi Ethernet'te düz `$RATTM` | PCAP'lerde bulunmadı | **Desteklenmiyor** |

### Son söz

**Radarın ZoneTrack kontrol mesajı paket seviyesinde büyük ölçüde çözüldü.** `14 D1` yapılandırma, `01 D4` geri bildirim hattı ve `01 D1` Watch Target adayı, bağımsız Windows/Node uygulaması için somut başlangıç noktalarıdır. MFD'yi tamamen kaldırabilmek için özellikle heading/navigation yayınını ve tracking çıktısını NSS olmadan çalıştırmayı deneysel olarak kanıtlamak gerekir.

## 12. Ek bulgu — 31 Aralık 2026

Bu bölüm yukarıdaki 27 Ekim gözlemlerini silmez.

Bölüm 2 tablosunda `236.6.7.9:6679` satırı “Radar status/report, A kanalı” diye yazılmıştır. Sonraki v6 ve v7 kayıtları ile onaylı entegrasyon belgesi aynı portu B raporu olarak kullanır. A durum raporları `236.6.7.13:6003` üzerindedir. 31 Aralık beacon’ı A görüntüsünü `236.6.7.13:6001`, A kontrolünü `236.6.7.14:6002` olarak verir. Hedef adındaki `Halo24-640 A` yazısı ağ kanalı değildir.

`01 D4` bölge raporu ve `$RATTM` çıktısı bu belgede durur. IRBIS bölge yazmaz ve serbest hedef seçimi açmaz. Sayısal iz, checksum’u geçen TTM cümlesinden gelir. TTM yoksa hedef konumu uydurulmaz.
