# Simrad HALO — elimizdeki bilginin tam envanteri

**Tarih:** 28 Aralık 2026  
**Proje:** IRBIS / IRMARINETECH  
**Donanım hedefi:** Simrad HALO24, Ethernet, NSS ile birlikte veya NSS olmadan  
**Belge türü:** Mevcut bilgi, kayıt ve kod envanteri  
**Durum:** IRBIS içinde radar istemcisi yok. Protokol bilgisi, laboratuvar kayıtları ve ayrı bir referans uygulama var.

Bu belge resmi Navico/Simrad SDK dokümanı değildir. Kaynaklar kendi cihaz testlerimiz, laboratuvar raporları, master plan, NDATAREADER kodu ve diskteki kayıt dosyalarıdır. Belirsiz alanlar burada da belirsiz bırakılmıştır. Bir UDP paketinin gönderilmiş olması, radarın o komutu kabul ettiği anlamına gelmez. `05 D4` bayt değişimi, hedefin kararlı takip edildiği anlamına gelmez. Ethernet kaydında `$RATTM` olmaması, hedef bilgisinin hiçbir yerde olmadığı anlamına gelmez.

---

## 1. Tek cümlelik durum

HALO24 ile konuşmak için elimizde saha kanıtı, ham PCAP, seri `$RATTM` kaydı, lab EXE’leri ve NDATAREADER içinde çalışan bir referans yığın var. IRBIS ise şu anda yalnızca radar düğmeleri ve haritada dekoratif halkalar gösteriyor; keşif, spoke alma, komut gönderme, PPI, TTM ve hedef yönetimi uygulamada yok.

---

## 2. IRBIS’te bugün ne var

### 2.1 Uygulama kodu

Electron ana süreçte radar kelimesi geçmiyor. `apps/desktop/electron` altında HALO soketi, multicast dinleyici, radar IPC kanalı veya TTM parser yok. `preload` içinde radar API’si yok.

| Yer | Bugünkü davranış |
|---|---|
| `apps/desktop/src/App.tsx` | `radarOn`, `radarInfo`, `radarArpa`, `radarLetter` yerel state. TX düğmesi yalnızca state çevirir ve durum satırına `Radar A · TX` veya `STOP` yazar. Ağa paket gitmez. |
| Dock | TX/STOP, A/B seçimi, ARPA ve bilgi katmanı düğmeleri var. |
| `apps/desktop/src/chart/ChartMap.tsx` | Own-ship etrafında üç daire: `radar-ring` yarıçap 90, `radar-info` yarıçap 55, `radar-arpa` yarıçap 28. Bunlar gerçek eko veya menzil değil, sabit piksel yarıçaplı süs katmanı. |
| `apps/desktop/src/components/NautilusViewport.tsx` | `radarVisible` açıkken tekne konumuna `nautilus-radar-ring` çizer. |
| `apps/desktop/src/components/SettingsPanel.tsx` | Radar sekmesi boş: “Radar kaynağı, ARPA ve katman ayarları burada olacak.” |
| `apps/desktop/electron/nmeaService.cjs` | Okunan cümleler: RMC, HDT, HDM, HDG, DPT, DBT, VDM, VDO. `$RATTM` ve `$RATLL` yok. |

IRBIS’in bugün hazır olan ve radar için sonra kullanılacak parçaları: GNSS/heading NMEA yolu, AIS, harita, own-ship, Windows Electron kabuğu. Heading ile COG ayrımı NMEA tarafında zaten var. Radar overlay’in north-up çizilebilmesi bu heading’e bağlı olacak.

### 2.2 Ürün planındaki yeri

`belgeler/urun/yol-haritasi.md` HALO’yu **Faz 3** olarak koyar.

- Radar, NDATAREADER tarzı multicast ve ayrı child-process olarak düşünülmüş.
- Kablolu Ethernet zorunlu.
- Heading kaybında overlay durmalı; COG, heading yerine kullanılmamalı.
- `radar_pi` GPL kodu kopyalanmamalı.
- Radar çökmesi haritayı ve kamerayı düşürmemeli.
- Faz 3 maddesi hâlâ TODO.

Uygulama spesifikasyonu:

`belgeler/radar/06-eski-plan/halo-radar-master-plan.md`  
Sürüm 1.0, 28 Ekim 2026. Aynı dosyanın kopyası `Downloads\IRBIS_HALO24_RADAR_ENTEGRASYON_CURSOR_MASTER_PLAN.md` altında da duruyor.

Master planın istediği sıra:

1. Önce pasif alma ve offline replay.
2. Sonra doğrulanmış kontrol komutları.
3. Sonra hedef edinme ve NSS ile birlikte çalışma.
4. En son NSS’siz navigasyon yayını.

Canlı Transmit, Acquire ve NKOE yayını operatörün açık seçimi olmadan başlamamalı.

---

## 3. Donanım ve bağlantı

### 3.1 Cihaz

Hedef cihaz Simrad **HALO24**. Aynı protokol ailesinde HALO 20 / 20+ / 24 anılır. HALO 20+ ve HALO 24 dual-range’dir; ağda A ve B diye iki sanal radar görünür. HALO 20’de dual-range yoktur.

Bağlantı 100Base-T Ethernet’tir. PC, radar ve varsa NSS aynı kablolu switch üzerinde olmalıdır. Spoke trafiği kabaca 1 MB/s civarındadır; WiFi bu multicast akışını güvenilir taşımaz.

HALO dome’da eski Broadband RI-10 heading kutusu gerekmez. Heading, MFD veya yazılım tarafından ağ üzerinden verilir. Doppler / VelocityTrack ve üretici MARPA için kaliteli heading ve GPS gerekir.

### 3.2 Laboratuvar topolojisi

28 Ekim 2026 test tezgâhı, ProtocolLab v3 ve v6 kayıtlarında:

| Rol | IP | MAC | Not |
|---|---|---|---|
| Test PC | `192.168.1.34` | `74:d4:dd:bc:c5:4d` | Realtek PCIe GbE, Windows adı `Ethernet` |
| NSS / NSO adayı | `169.254.205.130` | `00:0e:91:0e:78:ac` | NKOE, keepalive, `02 D1` |
| HALO radar | `192.168.1.156` | `00:0e:91:11:ca:af` | Spoke ve raporlar |
| Switch | Antaira LNX-500A | — | Yönetilemeyen switch; port mirroring yok |

31 Ekim v7 kaydında radar kaynağı `169.254.91.250` olarak göründü. NSS yine `169.254.205.130` idi. PC yine `192.168.1.34` idi.

27 Ekim ayrı kayıtlarında görülen adresler farklıdır:

- Radar `169.254.230.10`
- Simrad kontrolcü `169.254.212.184`
- NMEA/gateway `169.254.192.88`

**Kural:** kaynak IP sabit kodlanmaz. `169.254.*` görüldü diye cihaz NSS sayılmaz. Kimlik için MAC, Navico discovery, cihaz rolü ve kullanıcının seçtiği ağ kartı birlikte kullanılır. Aynı Windows kartında `192.168.*` ve `169.254.*` adreslerinin durması, her unicast yönün erişilebilir olduğunu kanıtlamaz. Multicast alma, multicast yazma ve IP yönlendirme ayrı ayrı denenir.

Yönetilemeyen switch, PC’nin görmediği unicast trafiği saklayabilir. Yakalanan paketler “PC’ye ulaşanlar”dır.

### 3.3 Ağ kartı kuralı

Lab araçları Windows’ta adı tam olarak `Ethernet` olan ve açıklaması `Realtek PCIe GbE Family Controller` olan kartı seçer. Wi-Fi, sanal kart ve VPN dışarıda bırakılır. Kablo yoksa kayıt başlamaz.

17 Kasım 2026 AutoLogger denemesi bu kuralın dışına çıkmış bir makinede yapılmış. Seçilen kart `Intel(R) Ethernet Connection I217-LM`, IPv4 `192.168.10.3`. Bu kayıt HALO multicast’i içermiyor; radar kanıtı sayılmaz.

---

## 4. Kanıt seviyeleri

Aşağıdaki işler birbirinin yerine geçmez:

| Seviye | Anlamı |
|---|---|
| PCAP okundu | Paket diskte görüldü. |
| UDP soketi gönderdi | Windows paketi yolladı. |
| Radar cevap verdi | Durum raporu veya spoke akışı değişti. |
| NSS ekranı gösterdi | Operatör veya kayıt, MFD’de sembol gördü. |
| `$RATTM` alındı | Hedefin mesafe, açı, hız, rota, CPA, TCPA bilgisi NMEA olarak geldi. |

Bugünkü en yüksek kanıtlar:

- Transmit / Standby: radar durum raporu ve spoke akışı ile doğrulandı.
- Menzil: `02 C4` onayı ile doğrulandı. Birim desimetredir.
- Spoke yayını: ağda görüldü. IRBIS’te çözücü yok.
- NSS heading/nav: v6 ve v7 kayıtlarında görüldü.
- PC `01 D1`: radar `05 D4` bayt 8 ile zaman olarak eşleşti. Kararlı takip bununla kanıtlanmadı.
- `$RATTM`: 27 Ekim COM5 seri kaydında var. 28 Ekim v6 Ethernet kaydında yok.
- NSS’siz çalışma: kanıtlanmadı.
- Gain / sea / rain kabulü: 31 Ekim v7 sonuç JSON’u bunu doğrulamadı.

---

## 5. Multicast haritası

Adresler firmware, kanal ve moda göre değişebilir. Tablo HALO24 adaptörüne aittir; genel radar sistemine gömülmemelidir.

| UDP multicast | Görev | Yön | Kanıt |
|---|---|---|---|
| `236.6.7.5:6878` | Navico discovery, `01 B1` / `01 B2` | İki yön | Topluluk ve NDATAREADER. Kimlik çözümlemesi ayrıca bakılmalı. |
| `236.6.7.8:6678` | Spoke / PPI görüntüsü | Radar → istemci | 28 ve 31 Ekim kayıtlarında görüldü. Büyük datagramlar IPv4 parçalı. |
| `236.6.7.9:6679` | Radar B durum ve rapor | Radar → istemci | `01 C4`, `02 C4` burada. |
| `236.6.7.13:6003` | Radar A durum | Radar → istemci | v3 kaydında A, oturum boyunca Standby `1` kaldı. |
| `236.6.7.10:6680` | Kontrol: TX, standby, menzil, keepalive | PC/NSS → multicast | Gerçek cihazda çalıştı. |
| `236.6.7.14:6002` | Paralel kontrol kanalı | NSS → multicast | Kaydedildi; aktif gönderim için ayrıca bakılmalı. |
| `236.6.7.20:6690` | B tarafı watch target `01 D1`, `02 D1`, ayrıca `01 D3` | PC/NSS → multicast | Gerçek cihazda görüldü. |
| `236.6.7.15:6005` | Paralel hedef / hız mesajları | NSS → multicast | Firmware ve kanala bağlı. |
| `236.6.7.19:6689` | Radar B `05 D4`, `03 D4`, `01 D4` | Radar → istemci | Hedef durumu burada izlendi. |
| `236.6.7.13:6006` | Radar A hedef raporları | Radar → istemci | B ile aynı değişkende tutulmamalı. |
| `239.238.55.73:7527` | NKOE heading `12 F1` ve nav `02 F8` | NSS, bazı modlarda PC → multicast | 72 bayt. |
| `236.6.7.13:6891` | NDATAREADER’ın dinlediği ek HALO kanalı | Radar tarafı | Yerel istemci bu grubu da açıyor. Master plan A raporunu `6003` olarak ayırıyor. İki tablo birebir aynı değil; canlı keşifte ikisi de kontrol edilmeli. |

---

## 6. Doğrulanmış komutlar

### 6.1 Transmit ve Standby

İki ayrı UDP datagram gerekir. Birleştirilmez.

```text
Transmit:
  00 C1 01
  01 C1 01

Standby:
  00 C1 01
  01 C1 00
```

Gözlenen B durumu `01 C4`:

| Değer | Anlam |
|---|---|
| `1` | Standby |
| `5` | Geçiş / ısınıyor |
| `2` | Transmit |

28 Ekim v6 kaydında PC Transmit sonrası B `1 → 5 → 2` oldu ve spoke başladı. Oturum sonunda Standby ile B `2 → 1` döndü.

Aynı oturumda A ve B ayrı izlenmezse log sahte `1 → 2 → 1` üretir. v3 raporunun bulduğu logger hatası buydu: A `236.6.7.13:6003` boyunca Standby kalırken B Transmit olmuştu.

### 6.2 Menzil

```text
03 C1 + uint32 little-endian, birim desimetre
```

| İstenen menzil | Paket | Ham değer |
|---|---|---|
| 50 m | `03 C1 F4 01 00 00` | 500 |
| 75 m | `03 C1 EE 02 00 00` | 750 |
| 100 m | `03 C1 E8 03 00 00` | 1000 |
| 1000 m | ham `10000` | 10000 |

Radar onayı B kanalı `02 C4` içindedir. v6 logger bunu `RAW_DM` ve metre olarak yazdı: ham `1000` = `100.0` m.

28 Ekim v6 ayrıntısı:

- Oturum başında B menzili ham `1000`, yani 100 m idi.
- 15:53:38’de PC `03 C1 E8 03 00 00` gönderdi. Radar zaten 100 m’deydi; bu adım raporlanan menzili değiştirmedi.
- 15:54:04’te NSS `03 C1 EE 02 00 00` gönderdi. `02 C4` ham değeri `1000 → 750`, yani 100 m → 75 m oldu.
- Hemen ardından NSS `03 C1 F4 01 00 00` gönderdi. Ham değer `750 → 500`, yani 75 m → 50 m oldu.

Erken ProtocolLab v3 raporu ham `F4 01` ve `E8 03` değerlerini 500 m ve 1000 m diye yazmıştı. Sonraki v6 logu ve master plan aynı ham değeri desimetre olarak okur. IRBIS için geçerli birim **desimetredir**. v3 raporundaki metre yorumu düzeltilmiş kabul edilir; ham paket saatleri yine kanıttır.

### 6.3 Keepalive

v6 ve saha notlarında görülen paketler:

```text
A0 C1
03 C2
04 C2
05 C2
0A C2
```

NDATAREADER native istemcisi bağlanınca `A0 C1` ve discovery sorgusunu yaklaşık 2 saniyede bir tekrarlar, ayrıca durum isteği `01 C2` ve `04 C2` yollar.

Tek seferlik keepalive’ın NSS yokken yeterli olduğu kanıtlanmadı. NSS bağlıyken onun keepalive’ı ikinci kez başlatılmamalı. Aralıklar OpenCPN `RadarStayAlive()` davranışına bakılarak, sonra cihazda ölçülerek seçilmeli.

### 6.4 Hedef edinme ve bırakma

Watch target paketi 22 bayttır ve `236.6.7.20:6690` üzerine gider.

v6’da NSS ve PC’nin birebir aynı gönderdiği paket:

```text
01 D1 00 00 00 00 00 00 00 00 20 00 00 00 BE 03 00 00 00 00 00 00
```

- `payload[10..13]` = `32` little-endian. Mesafe adayı **32 metre**.
- `payload[14..15]` = `958`. Açı adayı **95,8°**.
- True / relative / ekran referansı henüz tam belirlenmedi.
- Diğer sıfır alanların anlamı doğrulanmadı. Körlemesine değiştirilmez.

Aynı v6 kaydında başka bir NSS denemesi:

```text
01 D1 ... 1A 00 00 00 DB 09 ...
```

Bu paket 26 m ve 252,3° adayıdır. `status_correlated` false kaldı.

Bırakma adayı:

```text
02 D1 + hedef kimliği
```

Gözlenen örnekler:

- `02 D1 01 00 00 00` — NSS, hedef 1 adayı
- `02 D1 02 00 00 00` — NSS, PC denemesinden sonra

`02 D1` içindeki kimlik ile `$RATTM` hedef numarası aynı kabul edilmez. Eşleme kanıtı gerekir.

### 6.5 `05 D4` durum baytı

Radar B `05 D4` raporu 42 bayttır. Sıfır tabanlı **bayt 8** bazı edinme denemelerinden sonra `0 → 1`, bırakmadan sonra `1 → 0` oldu.

v3 örneği, 28 Ekim 13:48:

Önce:

```text
05 D4 0A 00 00 00 64 00 00 00 02 03 03 01 ...
```

PC’nin ikinci watch isteğinden sonra, yaklaşık 45 ms:

```text
05 D4 0A 00 00 00 64 00 01 00 02 03 03 01 ...
```

NSS `02 D1` sonrası, yaklaşık 1 ms içinde bayt 8 yeniden `00` oldu. Değişen tek kontrol edilen alan bu bayttı.

v6 zamanları:

| Olay | Zaman | Frame | Gecikme |
|---|---|---|---|
| NSS `01 D1`, 32 m / 95,8° | 15:54:18.071267 | 31251 | — |
| `05 D4` bayt 8 `0 → 1` | 15:54:18.071885 | 31255 | 0,617 ms |
| Bayt 8 `1 → 0` | 15:54:28.351563 | 36533 | yaklaşık 10,28 s sonra |
| PC aynı `01 D1` | 15:55:24.301432 | 65235 | — |
| `05 D4` bayt 8 `0 → 1` | 15:55:24.352441 | 65266 | 51,008 ms |
| Bayt 8 `1 → 0` | 15:55:34.405118 | 70442 | yaklaşık 10,05 s sonra |

Bu baytın resmi adı bilinmiyor. “Track acquired” veya “hedef onaylandı” denmez. Kullanılacak ifade: tracking ile ilişkili, gözlenmiş aktif aday.

v3’te ilk 11 m / 230,9° denemesinden sonra bayt 8 `1` olmadı. İkinci deneme 25 m / 230,9° idi ve bayt 8 değişti. İlk isteğin başarısız olduğu kesin değil; menzil, gecikme veya başka alan olasılıkları açık kaldı.

A kanalındaki `05 D4` bu bayt 8 değişimini göstermedi.

### 6.6 Gelişmiş ayar komutları — gönderildi, kabul kanıtı yok

NDATAREADER native istemcisinde duran ve v7 labın denediği komutlar:

| Ayar | Gönderilen örnek | Not |
|---|---|---|
| Gain | `06 C1 ...` | NDATAREADER manuel gain için 12 baytlık varyant kullanıyor. v7 otomatik gain `06 C1 00 00 00 00 01 00 00 00 80`, manuel %25 `... 42`, manuel %60 `... 9B` gönderdi. |
| Sea | `11 C1 00 <değer> 00 02` | NDATAREADER manuel sea. |
| Rain | `06 C1 04 ...` | Değer 0–255 ölçeğine çekiliyor. |
| Mode | `10 C1 <mode> 00` | custom 0, harbor 1, offshore 2, weather 3, bird 4. v7 kılavuzu Weather için 5 yazıyor. İki kaynak aynı değil; firmware raporu ile doğrulanmadan sabitlenmez. |

31 Ekim v7 kaydı `RADAR_20261031_144023`:

- NSS NKOE heading ve nav paketleri geldi.
- Radar B başlangıçta Standby idi, menzil ham 500 yani 50 m idi.
- PC Transmit sonrası B `1 → 5 → 2` oldu.
- 25 ayar adımı sırayla UDP’ye çıktı: gain, sea, rain, interference, noise, target expansion, Doppler, sea state, Harbor/Weather, filtre sıfırlama, Standby.
- `advanced_results.json` her adımda `seen: false` ve `02C4_count 0 → 0` yazdı.
- Aynı oturumun `radar_events.log` dosyasında ise `02 C4` paketleri ve `RADAR_B_MENZIL` olayı var.

Sonuç: v7 kaydı radarın ağda olduğunu ve Transmit’in işlediğini gösteriyor. Gain/sea/rain gibi ayarların radar tarafından kabul edildiğini bu sonuç JSON’u kanıtlamıyor. JSON’daki sayaçlar raporları okuyamamış. Ayar protokolü, PCAP yeniden çözülmeden IRBIS kontrol paneline bağlanmamalı.

v7 kılavuzunun kendi notu da şunu söyler: UDP gönderimi cihazın ayarı kabul ettiği anlamına gelmez; `02 C4` / `08 C4` değişmelidir. Kılavuz yazıldığında v7.0’ın canlı cihazda henüz çalıştırılmadığı da yazılıdır. Sonraki 31 Ekim klasörü bu aracın çalıştırıldığını gösterir; kabul sonucu ise yukarıdaki gibi eksik kalmıştır.

---

## 7. Spoke görüntüsü

Canlı görüntü `236.6.7.8:6678` üzerindedir. Radar Transmit olmadan spoke gelmez. Standby’da PPI boş kalır.

Gözlenen özellikler:

- Büyük datagramlar çoğu zaman IPv4 parçalı gelir. v4/v6 notunda yaklaşık 12 parça görülmüş; bu sayı sabit format değildir.
- Canlı sokette Windows parçaları genelde kendisi birleştirir.
- Offline PCAP okuyucu parçaları kendisi birleştirmelidir.
- `09 C4` ve 399 baytlık durum yükü spoke değildir. 31 Ekim kaydının başında bu paket görüldü.

NDATAREADER native çözücüsünün kullandığı yerleşim, Mayara uyumlu kabul edilerek yazılmış:

```text
8 bayt frame başlığı
tekrar:
  24 bayt satır başlığı
  512 bayt, 4-bit paketli örnek
satır boyu = 536
```

Çözücünün sabitleri:

- Tur başına 2048 spoke
- Açılmış spoke uzunluğu 1024 örnek
- Geçerli durum baytları: `0x02`, `0x12`, `0xC2`
- Açı ham değeri 2’ye bölünüp 2048’e göre alınır
- Menzil: büyük menzil alanı `0x80` ise küçük alandan, değilse iki alanın çarpımından hesaplanır
- 4-bit örnekler düşük nibble önce açılır, 0–15 değeri yaklaşık 0–255’e çekilir

Master plan bu sabitlerin kanıtsız kabul edilmemesini ister. Farklı firmware veya mod için ayrı fixture testi gerekir. v7 notu açıyı 4096 birim olarak yazar. NDATAREADER 2048 spoke kullanır. Bu iki ifade aynı ölçeğin farklı yazımı olabilir; IRBIS çözücüsü yazılmadan önce kendi PCAP’imizden ölçülmelidir.

PPI için gerekenler henüz IRBIS’te yok: polar doku, menzil halkası, sweep, palet, trail. Haritaya coğrafi bindirme ancak gerçek GPS ve true heading varken yapılabilir. Heading yoksa eko yalnızca relative PPI’da gösterilir. COG, heading yerine konmaz.

---

## 8. Heading ve navigasyon paketleri

NSS, `239.238.55.73:7527` üzerine 72 bayt NKOE yayınlar. Master plan v6 için **2.222 heading** ve **2.222 nav** mesajı yazar. v6 test JSON’u oturum boyunca sayacın arttığını gösterir; 7. faz sonunda heading sayacı 2107, nav sayacı 2107’dir. Oturum özeti ayrıca frame sayısı verir: 86.687 frame, 3 dakika 44 saniye, TTM 0.

NKOE yerleşimi, master plan ve NSS kaydına göre:

```text
[0..3]    ASCII "NKOE"
[4..7]    00 01 90 02
[8..9]    big-endian sıra sayacı
[10..35]  üretici / çoğu bilinmiyor
[36..37]  12 F1 heading, veya 02 F8 navigation
[38..39]  01 00
[40..47]  zaman damgası alanı, little-endian
[48..55]  üretici alanı
[56..64]  bilinmiyor; GPS lat/lon olduğu doğrulanmadı
heading:  [65..66] unsigned LE, açı = ham * 360 / 63488
nav:      [66..67] COG, [68..69] SOG, üretici ölçeği
```

`0xFFFF` geçersiz göstergedir; 360° veya sıfır diye okunmaz. Bilinmeyen alanlara GPS koordinatı yazılmaz.

31 Ekim kaydından gerçek örnekler:

```text
NKOE ... 12 F1   heading
NKOE ... 02 F8   navigation
kaynak 169.254.205.130
```

NDATAREADER native istemcisi TX açıkken yaklaşık 10 Hz heading ve nav paketi, ayrıca 23 bayt `01 D3` hız paketi üretir. Heading yoksa paket basmaz. NSS varken IRBIS ikinci bir heading kaynağı yayınlamamalıdır. Sahte veya sıfır unknown alanlı paketin her firmware’de kabul edildiği iddia edilmez.

Hız mesajı `01 D3`, NKOE ile aynı şey değildir. `236.6.7.20:6690` ve `236.6.7.15:6005` üzerinde görülmüştür.

Standalone için şartlar:

- Gerçek heading: HDT, THS veya uygun NMEA 2000 heading.
- Gerçek GNSS: RMC, GGA, GNS veya uygun konum PGN’i.
- COG heading değildir.
- NMEA 2000 için gerçek gateway gerekir; Ethernet’e ham PGN dökmek yetmez.
- NSS kaybolunca IRBIS kendiliğinden kontrolü almaz. Operatör onayı gerekir.

---

## 9. Hedef bilgisi: üç ayrı yön

Bu üç yön karıştırılmaz.

| Veri | Yön | Format |
|---|---|---|
| Hedef edinme / bırakma | IRBIS → HALO24 | UDP `01 D1` / `02 D1` |
| Takip sonucunu okumak | NSS NMEA çıkışı veya gateway → IRBIS | `$RATTM`, `$RATLL` |
| IRBIS’in doğrulanmış hedefini başkasına vermek | IRBIS → diğer uygulama | NMEA TTM/TLL, ayrı ve izinli |

TTM, radara “takibi başlat” diye gönderilmez. `01 D1` paketinden hız, rota, CPA veya TCPA üretilmez.

### 9.1 Seri kayıtta görülen gerçek TTM

27 Ekim 2026 COM5 kayıtları `.rx.ebl` içindedir. Ayrı `.nmea.txt` bu isimle bulunamadı; cümleler ebl içinde ASCII olarak duruyor.

`COM5 USB Serial Port_20261027_132018.rx.ebl` — 10.042 bayt, 110 adet `RATTM`.

```text
$RATTM,03,4.88,289.6,T,0.0,0.0,T,4.87,-0.0,N,3 (Halo24-640 A),T,,132017,M*47
$RATTM,01,3.51,263.3,T,1.0,169.4,T,3.49,2.3,N,1 (Halo24-640 A),T,,132018,M*68
$RATTM,02,0.92,268.5,T,0.0,0.0,T,0.90,-0.0,N,2 (Halo24-640 A),T,,132019,M*48
```

`COM5 USB Serial Port_20261027_135913.rx.ebl` — 6.675 bayt, 72 adet `RATTM`.

```text
$RATTM,01,3.51,263.1,T,1.6,328.9,T,3.19,-52.0,N,1 (Halo24-640 A),T,,135911,M*7F
```

Görülen alanlar:

- Talker `RA`
- Hedef no, mesafe, açı, `T` true bearing
- Hedef hızı ve rotası
- CPA ve TCPA
- Birim `N`
- Ad alanı `Halo24-640 A`
- Durum `T`
- Edinme `M`, manuel

`M` manuel edinmedir. Otomatik zone hedefleri de 27 Ekim notlarında anılır. COM5 o tezgâhın port adıdır; IRBIS port adını sabitlemez.

Bu TTM’lerin NSS veya gateway tarafından üretilmiş olması muhtemeldir; topoloji kesin kapanmamıştır. NSS kaldırılınca seri TTM akışı kesilebilir. O durumda hız ve CPA uydurulmaz.

### 9.2 Ethernet’te TTM yok

28 Ekim v6 oturum özeti:

```text
paket=86687 radar=85430 diger=1257 event=70 TTM=0
```

`test_sonuclari.json` boyunca `ttm: 0`. ProtocolLab v3 de aynı oturum ailesinde `$RATTM` / `$RATLL` bulmadı.

### 9.3 ZoneTrack

27 Ekim kaydı `yeni zone track.pcapng`, 67.250.524 bayt. Master plana göre `14 D1` 19 bayt paketinde iki bölgenin menzil ve açı sınırları güçlü biçimde eşleşmiş, `01 D4` raporunda aynı veri görülmüş. `17 D1` bir zone status sorgu hipotezidir; kapatma komutu diye çağrılmaz.

ZoneTrack bugünkü temel işin dışındadır. Canlı UI ancak ayrı deney bayrağı ve kalibrasyonla açılır.

### 9.4 Yazılım izleyici

NSS’siz ortamda TTM yoksa ayrı bir sınıf olarak PC tarafı izleyici düşünülebilir: spoke, eşik, blob, tarama eşleme, hız ve CPA. Bu çıktı Navico MARPA ile eşdeğer değildir. Ekranda ayrı kaynak adı gerekir. Deniz testi olmadan çarpışma uyarısının tek kaynağı yapılmaz.

NDATAREADER’da `ArpaTracker.js` basit yazılım ARPA’sı vardır: polar tampon, eşik, blob, menzil/kerteriz, CPA/TCPA. Bu kod IRBIS’e henüz taşınmadı.

---

## 10. Çalışma modları

Master plan dört iş modu ve bir otomatik seçim tablosu tanımlar. Bunlar IRBIS’te henüz uygulanmadı.

### 10.1 NSS_SHARED

NSS, HALO ve PC aynı switch’tedir. Varsayılan politika **OBSERVE_ONLY**.

IRBIS bu modda:

- Radarı ve NSS yayınlarını tespit eder.
- Spoke ve durumu pasif alır.
- Own-ship için kendi NMEA yolunu kullanır.
- NSS’nin `12 F1`, `02 F8`, keepalive ve `01 D1` olaylarını okur, yeniden yayınlamaz.
- Operatör izin vermeden Transmit, Standby, Range, Acquire göndermez.
- NSS heading varken ikinci heading basmaz.

IRBIS komut gönderirse NSS ekranı aynı radar durumunu görebilir. İki kontrolcü yarışabilir. Sahiplik, son yazan, bekleme süresi ve ACK gerekir.

### 10.2 STANDALONE

NSS yoktur. IRBIS gerçek heading ve GNSS alırsa temel görüntü ve kontrol denenebilir.

İki seviye ayrı tutulur:

- `STANDALONE_BASIC`: kontrol, görüntü, heading ile PPI.
- `STANDALONE_TRACKING_VERIFIED`: hedef kinematiği gerçekten doğrulanmış.

İkinci seviyeye otomatik geçilmez. PC’nin NKOE yayınını radarın kabul ettiği, NSS’siz ayrı cihaz testiyle ölçülmelidir. v6 kaydı NSS açıkken alındığı için bu testi tek başına kapatmaz.

### 10.3 REPLAY

PCAP, olay logu, sonuç JSON’u ve COM5 kaydı oynatılır. Ağa komut çıkmaz. v6 fixture’ında NSS `01 D1`, PC `01 D1`, iki `05 D4` geçişi ve NSS `02 D1` görünmelidir.

### 10.4 PASSIVE_DIAGNOSTICS

İlk güvenli bağlantı modu. Transmit, NKOE ve keepalive gönderilmez. Paket sayıları, multicast grupları, A/B durumu ve ham hex yalnızca okunur.

### 10.5 Otomatik öneri

| Gözlenen durum | Öneri | Kontrol |
|---|---|---|
| Radar + NSS yayını var | `NSS_SHARED` | Pasif; komut için elle izin |
| Radar var, NSS yok, geçerli HDT + GNSS var | `STANDALONE_BASIC` | Operatör onayı |
| Radar var, heading yok | `PASSIVE_DIAGNOSTICS` | Görüntü mümkünse; hedef işlemi kapalı |
| NSS ve PC birlikte heading basıyor | `NAV_SOURCE_CONFLICT` | PC yayını durur |
| Radar yok, kayıt seçili | `REPLAY` | Ağ çıkışı yok |
| Kimlik çelişkili | `DEGRADED` | Yeni komut yok |

NSS varlığı tek IP ile anlaşılmaz. NKOE, keepalive, discovery ve cihaz kimliği birlikte puanlanır. NSS’nin görünmemesi, NSS’nin kesin kapalı olduğu anlamına gelmez.

---

## 11. Diskteki kayıt ve araç envanteri

Tarih: 28 Aralık 2026 taraması. IRBIS reposunun içinde ham radar PCAP’i yok.

### 11.1 Asıl laboratuvar kayıtları

| Yol | İçerik | Boyut / not |
|---|---|---|
| `C:\Users\Kaan\Downloads\kayitlar\RADAR_20261028_155230\ethernet_full.pcapng` | v6 tam Ethernet kaydı | 109.936.068 bayt, 15:56 |
| aynı klasör `radar_events.log` | v6 olay indeksi | 12.713.114 bayt |
| aynı klasör `test_sonuclari.json` | v6 8 adımlı test sonucu | 10.979 bayt |
| `...\RADAR_20261031_143227\ethernet_full.pcapng` | v7 pasif kayıt | 36.759.740 bayt |
| aynı klasör `radar_events.log` | Spoke ve fragment satırları var | 10.538.415 bayt |
| `...\RADAR_20261031_144023\ethernet_full.pcapng` | v7 gelişmiş ayar kaydı | 147.910.520 bayt |
| aynı klasör `radar_events.log` | Komut ve rapor indeksi | 16.661.976 bayt |
| aynı klasör `advanced_results.json` | 25 adım; sayaçlar 0 kalmış | 31.888 bayt |
| `C:\Users\Kaan\Downloads\watch target .pcapng` | 27 Ekim watch target | 60.145.840 bayt |
| `C:\Users\Kaan\Downloads\yeni zone track.pcapng` | 27 Ekim zone track | 67.250.524 bayt |
| `C:\Users\Kaan\Downloads\COM5 USB Serial Port_20261027_132018.rx.ebl` | Seri `$RATTM` | 10.042 bayt, 110 cümle |
| `C:\Users\Kaan\Downloads\COM5 USB Serial Port_20261027_135913.rx.ebl` | Seri `$RATTM` | 6.675 bayt, 72 cümle |

Planda geçen şu adlar diskte **bu isimlerle bulunamadı**:

- `SIMRAD_HALO24_V6_SON_DOGRULAMA_RAPORU_20261028.md`
- `SIMRAD_HALO24_V6_HEDEF_KANIT_PAKETLERI.csv`
- `SIMRAD-HALO24-TARGET-TRACK-PROTOKOL-ANALIZI.md`
- `ethernet_full(5).pcapng`
- `ethernet_full(4).pcapng`
- `ethernet_full(2).pcapng`
- `COM5 USB Serial Port_20261027_132018.nmea.txt`

İçeriklerinin bir kısmı v6 PCAP/JSON, COM5 ebl ve master planda duruyor. Ham dosya adları plandaki numaralı adlarla aynı değil.

### 11.2 Raporlar ve kılavuzlar

| Yol | Ne |
|---|---|
| `belgeler\radar\06-eski-plan\halo-radar-master-plan.md` | Eski IRBIS uygulama spesifikasyonu |
| `Downloads\New folder\SIMRAD_ProtocolLab_v3_Dogrulama_Raporu_2026-10-28.md` | v3 paket doğrulama raporu, 50.913 frame |
| `Downloads\New folder\SIMRAD_HALO24_NSS_KOMUT_ANALIZ_RAPORU_20261028.pdf` | NSS komut analiz PDF’i, 12.739.447 bayt |
| `Downloads\New folder\SIMRAD_HALO24_OZEL_KOMUTLAR_20261028.csv` | NSS TX, watch, stop, standby saatleri |
| `Downloads\New folder\_control_packets.csv` | Kontrol paket dökümü |
| `Downloads\simrad_halo_nmea_ttm_dokuman.html` | TTM alan notu |
| `Downloads\Halo_Series_Technical_Guide.pdf` | Üretici teknik kılavuz |
| `Downloads\Simrad_HALO20 _Teknik_Dossier.pdf` | HALO20 dosyası |
| `Downloads\HALO20_Etiket_102x54mm.pdf` | Etiket |
| `Yazılım\NDATAREADER\RADAR_HALO_RESEARCH.md` | 14 Temmuz 2026 araştırma notu |

v3 CSV’den NSS’nin kendi komut saatleri, 28 Ekim 13:12 civarı:

- `00 C1 01` sonra `01 C1 01` → B `01 C4 05`, ardından `01 C4 02`, ardından spoke.
- Watch örnekleri 11 m / açı adayı içeren `01 D1` paketleri.
- Bırakma `02 D1 01`, `02 D1 02`, `02 D1 03`.
- Standby `01 C1 00` sonrası `01 C4 01`.

### 11.3 Lab programları

| Dosya | Rol |
|---|---|
| `Downloads\Simrad_HALO_NSS_ReferenceLab_v5.exe` | v5 referans lab |
| `Downloads\Simrad_HALO_Final_ReferenceLab_v6.exe` | v6 hedef korelasyon labı, 28 Ekim |
| `Downloads\HALO24_AdvancedLab_v7.exe` ve `_v7_1`, `_v7_2` | Gelişmiş ayar labı |
| `Downloads\HALO24_v7_EXE_Kaynak_ve_Kilavuz.zip` | v7 Go kaynağı, `README_TR.md`, `IRBIS_RADAR_SETTINGS_CURSOR_NOTLARI.md`, PPI önizleme |
| `Downloads\Simrad_HALO_AutoLogger.exe` | Pasif kayıt |
| `Desktop\logger\Simrad_HALO_AutoLogger.exe` | Aynı ailenin masaüstü kopyası |
| `Desktop\logger\kaynak_kod\` | AutoLogger Go kaynağı; ağa paket basmaz, dumpcap/Npcap ister |

v7 ZIP içindeki kaynak dosyalar: `control.go`, `nav.go`, `sequence.go`, `ppi.go`, `reference_tracker.go`, `settings_status.go`, `main.go`, test dosyaları. Master plan v6 Go kaynağının `control.go`, `reference_tracker.go`, `nav.go`, `main.go` olarak refactor edilmesini önerir. v6 kaynak ZIP’i bu taramada ayrı bir klasör olarak çıkmadı; v6 EXE duruyor.

### 11.4 Radar kaydı olmayan dosyalar

Bunlar envantere yanlışlıkla karışmaması için ayrıldı:

- `Documents\bilgi.pcapng` — 23 Temmuz 2026, USBPcap, 118.444 bayt. HALO multicast ve NMEA yok.
- `Downloads\ethernet_full.pcapng` — 17 Kasım 2026, 371.700 bayt. Yanındaki `radar_events.log` başka bir makinede, `192.168.10.3` kartında alınmış. HALO grubu ve `$RATTM` yok.
- `Desktop\Yazılım\AlexDesktop\...\NETWORK_CAPTURE.pcapng` — FLIR M232 tanılama kaydı.
- Mail uygulamasındaki `SIMRAD_LOGO.png` dosyaları.
- Ranger radar PDF’leri ve Kıbrıs RadarIO raporları. Bunlar HALO24 Ethernet protokol kanıtı değil.

---

## 12. 28 Ekim v6 testinin adımları

Kayıt: `RADAR_20261028_155230`  
Başlangıç: 15:53:03  
Bitiş: 15:56:14  
Sonuç yazısı: `8/8 test tamamlandi; Standby ve kayit kapatildi`  
Hüküm: `PC_05D4_CORRELATED__TRACKING_NEEDS_SCREEN_CONFIRMATION`  
İstenen menzil: 100 m

| No | Adım | Kayıtta görülen |
|---|---|---|
| 1 | Gerçek NMEA ve NSS heading | Heading ve nav sayaçları arttı. Radar B Standby, menzil 100 m. |
| 2 | PC Transmit | B durumu 2 oldu. Spoke geldi. |
| 3 | PC menzil | PC 100 m komutu gönderdi. Radar zaten 100 m’deydi. |
| 4 | NSS gerçek hedef izleme | NSS `01 D1` sayısı 3, `02 D1` sayısı 1, `05 D4` değişimi 2. Bu fazın sonunda menzil 50 m. Bir NSS denemesi 32 m / 95,8° ile korele oldu; 26 m denemeleri korele olmadı. |
| 5 | NSS hedef bırakma / kaybolma | Bayt 8 faz sonunda 0. |
| 6 | Durumun sıfırlanması | Karşılaştırma için ara. |
| 7 | PC, NSS’nin aynı `01 D1` paketini gönderdi | `pc_01d1 = 1`, `05d4_changes = 4`, `nss_02d1 = 2`. TTM hâlâ 0. |
| 8 | Standby ve kayıt kapatma | B `2 → 1`. |

Ekran gözlemi JSON’da:

```text
nss: tracked
pc: unknown
```

Master plan ayrıca operatör gözlemi olarak şunu yazar: kullanıcı PC hedefinin NSS üzerinde de göründüğünü, iki hedefin yaklaşık 10 saniye sonra düştüğünü gördü. JSON’daki `pc: unknown` ile bu cümle aynı dosyada kapanmış bir ekran onayı değildir. PC hedefinin NSS ekranındaki sonucu, JSON’a göre hâlâ `unknown` kaydıdır. Master plandaki operatör cümlesi ayrı bir gözlem notudur.

Testin kendi uyarıları:

- `05 D4` bayt 8, takibin başarısını tek başına kanıtlamaz.
- Yalnızca NSS referansında korele olan `01 D1` birebir tekrar edilir.
- Aynı koordinatı tekrar seçmek, eko değiştiyse aynı fiziksel hedefi garanti etmez.
- UDP gönderildi diye radar hedefi edindi denmez.
- Bu testte PC navigasyon, heading veya GPS göndermedi. Gerçek NMEA NSS’ye bağlı kaldı.
- Yönetilemeyen switch bütün unicast’i göstermeyebilir.

---

## 13. NDATAREADER’da çalışan referans

Yol: `C:\Users\Kaan\Desktop\Yazılım\NDATAREADER`

Bu proje IRBIS’e bağlı değildir. Faz 3 öncesi referans kaynaktır. İçinde LICENSE dosyası bu taramada bulunamadı.

| Dosya | İş |
|---|---|
| `src/radar/NativeNavicoClient.js` | Yerel HALO istemcisi |
| `src/radar/NavicoDiscovery.js` | Multicast varlık kontrolü |
| `src/radar/MayaraClient.js` | `mayara-server` HTTP/WS istemcisi |
| `src/radar/RadarMessage.proto` | Mayara spoke protobuf |
| `src/radar/DemoRadar.js` | Donanımsız demo |
| `src/radar/ArpaTracker.js` | Yazılım ARPA |
| `src/parsers/TtmParser.js` | TTM ve TLL |
| `tools/mayara-server.exe` | Mayara ikilisi |
| `tools/mayara354/mayara-server.exe` | İkinci Mayara kopyası |

Native istemcinin yaptıkları:

- Ethernet kartı seçer; kart yoksa bağlanmaz.
- Discovery, spoke, report ve ek HALO grubunu dinler.
- `01 B1` sorgusu gönderir.
- `01 B2` beacon görünce radar IP’sini kaydeder.
- Bağlanınca durum isteği ve keepalive başlatır.
- TX açılınca heading varsa 10 Hz NKOE ve hız paketi basar.
- Spoke’ları yaklaşık 40 ms’de bir toplu yayınlar.
- TX, standby, menzil, gain, sea, rain, mode komutu gönderir.
- Kapanırken TX açıksa Standby dener.

NDATAREADER README’nin kendi cümlesi: bağlanınca uygulama otomatik Transmit gönderir. `main.js` hem Mayara hem native yolda `opts.transmit !== false` ise TX açar. IRBIS master planı bunun tersini ister: ilk bağlantı pasif olmalı, Transmit operatör onayına kalmalı.

Mayara yolu:

```text
mayara-server --brand navico --targets arpa
HTTP/WS: http://127.0.0.1:6502
```

Mayara spoke’u protobuf WebSocket ile verir, kontrol ve yazılım ARPA sunar. Heading yoksa Doppler çalışmaz. Lisans modeli ayrı süreç + API istemcisi olduğu için gömülü GPL kopyadan daha temiz kabul edilir; yine de lisans dosyası ürün öncesi okunmalıdır.

NDATAREADER araştırma notunun dış referansları:

- OpenCPN `radar_pi`, GPLv2. Protokol anayasası olarak okunur, kod kopyalanmaz.
- `rolker/unh_marine_radar`, ROS2 HALO sürücüsü. Kontrol listesi için bakılır, runtime bağımlılığı yapılmaz.
- MarineYachtRadar `mayara-server`.
- HALO spoke için kablolu Ethernet şartı.

`12.nmea` ve `13.nmea` NDATAREADER kökünde duruyor. Bu taramada içlerinde `RATTM` araması eşleşme vermedi; COM5 HALO TTM kaydı değiller.

---

## 14. Master planın IRBIS’e koyduğu mimari

Plan, mevcut Electron uygulamasını bozmadan ayrı bir radar motoru ister. React doğrudan Ethernet veya seri port açmaz. Yoğun spoke verisi JSON olarak her karede renderer’a dökülmez; binary çerçeve ile taşınır.

Önerilen parçalar henüz repoda yok:

- Electron main içinde radar yöneticisi, mod, komut yetkisi, kaynak seçimi, kayıt, teşhis.
- Preload’da tipli radar API.
- PPI, kontrol paneli, hedef tablosu, teşhis çekmecesi.
- Native sidecar. Plan Go sidecar önerir; mevcut farklı bir motor varsa aynı adaptör arayüzünden bağlanır, iki motor birden zorla çalıştırılmaz.
- Replay için PCAP okuyucu.
- Track store: TTM, harici kaynak ve yazılım izi ayrı `source` alanında durur.

Önerilen kabul kapıları:

1. Taşıma: keşif, sayaç, A/B durum, TX/menzil/standby onayı, PCAP replay.
2. PPI: gerçek spoke, doğru açı ve menzil, hareketli sweep.
3. NSS shared tracking: `01 D1`, `05 D4` korelasyonu, mümkünse TTM, ekran gözlemi ayrı.
4. Standalone navigasyon: NSS yok, gerçek HDT/GNSS, PC NKOE, radarın bu kaynağı kabul ettiğine dair ayrı saha kanıtı.
5. Bağımsız takip: kararlı hedef verisi. Bu test yapılmadan “IRBIS, NSS MARPA’sının yerini aldı” denmez.

Sprint sırası:

| Sprint | İş |
|---|---|
| P0 | Adaptör, IPC, NIC seçimi, PCAP replay, A/B ayrı durum, kayıt, Device Center radar kartı |
| P1 | Canlı spoke, çözücü, PPI, yalnızca geçerli GPS+heading ile harita overlay |
| P2 | Güvenli TX/standby/menzil, NSS varlık ve sahiplik, korumalı `01 D1` |
| P3 | TTM/TLL parser ve hedef katmanı |
| P4 | NSS yokken NKOE yayıncısı, çakışma kilidi |
| P5 | Ayrı onayla zone ve ileri takip |

Her sprint sonunda çalışan yapı korunur. Canlı donanım bekleyen iş, replay ile geçmiş işten ayrı yazılır.

---

## 15. IRBIS’e geçerken bağlayıcı kurallar

1. Önce pasif dinleme ve mevcut PCAP replay.
2. A ve B durumu ayrı tutulur.
3. Menzil ham değeri desimetredir.
4. IP sabitlenmez.
5. NSS varken varsayılan yalnızca izlemedir.
6. NSS heading basıyorsa PC heading basmaz.
7. Transmit, hedef edinme ve NKOE yayını operatör izni ister.
8. `05 D4` bayt 8 takip onayı diye yazılmaz.
9. `02 D1` kimliği TTM numarası sayılmaz.
10. TTM yoksa hız, CPA, TCPA uydurulmaz.
11. Heading yoksa haritaya north-up radar rasterı konmaz.
12. COG, heading yerine kullanılmaz.
13. `radar_pi` kodu kapalı kaynak IRBIS’e kopyalanmaz.
14. Mayara kullanılırsa ayrı süreç olarak kalır; lisans ayrıca okunur.
15. NDATAREADER’daki otomatik TX davranışı IRBIS’e taşınmaz.
16. Gain/sea/rain, v7 PCAP’i yeniden çözülüp `02 C4` / `08 C4` değişimi görülmeden “çalışıyor” diye bağlanmaz.
17. Ham PCAP kişisel ağ bilgisi taşıyabilir; public depoya konmaz.
18. IRBIS sertifikalı ECDIS veya ARPA olduğunu iddia etmez.
19. Radar yayını laboratuvar ve güvenli montaj koşulunda denenir.
20. Renderer ham UDP açmaz. Kontrol uçları dış ağa açılmaz.

---

## 16. Hâlâ açık olanlar

- Spoke çözücüsünün kendi HALO24 firmware’imizdeki satır boyu, açı ölçeği ve Doppler baytı.
- `01 D1` açısının true, relative veya ekran referansı.
- `01 D1` içindeki sıfır alanlar.
- `05 D4` bayt 8’in resmi anlamı ve birden fazla hedefteki davranışı.
- `02 D1` kimliği ile `$RATTM` numarası eşlemesi.
- NSS yokken PC NKOE paketini radarın kabul edip etmediği.
- NKOE içindeki bilinmeyen alanlarda GPS olup olmadığı.
- Keepalive aralığının NSS’siz uzun oturumda yeterliliği.
- Seri `$RATTM` akışının tam olarak hangi cihazdan çıktığı.
- v7 gain/sea/rain/mode komutlarının `02 C4` / `08 C4` üzerinde gerçekten değişip değişmediği.
- Mode numarası: NDATAREADER weather=3, v7 kılavuzu Weather=5.
- A rapor portu: master plan `6003`, NDATAREADER ek kanal `6891`.
- Planda adı geçen üç v6 markdown/CSV dosyasının başka bir diskte olup olmadığı. Bu makinede o adlarla yok.
- NDATAREADER lisans dosyasının konumu.
- v6 Go kaynağının EXE dışında açık klasör olarak durup durmadığı.

---

## 17. Kaynak listesi

Okunan ve bu envantere giren başlıca yerler:

- `belgeler/radar/06-eski-plan/halo-radar-master-plan.md`
- `belgeler/urun/yol-haritasi.md`
- `apps/desktop/src/App.tsx`
- `apps/desktop/src/chart/ChartMap.tsx`
- `apps/desktop/src/components/NautilusViewport.tsx`
- `apps/desktop/src/components/SettingsPanel.tsx`
- `apps/desktop/electron/nmeaService.cjs`
- `C:\Users\Kaan\Downloads\kayitlar\RADAR_20261028_155230\`
- `C:\Users\Kaan\Downloads\kayitlar\RADAR_20261031_143227\`
- `C:\Users\Kaan\Downloads\kayitlar\RADAR_20261031_144023\`
- `C:\Users\Kaan\Downloads\New folder\SIMRAD_ProtocolLab_v3_Dogrulama_Raporu_2026-10-28.md`
- `C:\Users\Kaan\Downloads\New folder\SIMRAD_HALO24_OZEL_KOMUTLAR_20261028.csv`
- COM5 `.rx.ebl` kayıtları
- `C:\Users\Kaan\Desktop\Yazılım\NDATAREADER\src\radar\`
- `C:\Users\Kaan\Desktop\Yazılım\NDATAREADER\RADAR_HALO_RESEARCH.md`
- `C:\Users\Kaan\Desktop\Yazılım\NDATAREADER\README.md`
- `C:\Users\Kaan\Downloads\HALO24_v7_EXE_Kaynak_ve_Kilavuz.zip` içindeki `README_TR.md` ve ayar notları
- `C:\Users\Kaan\Desktop\logger\KULLANIM_TR.txt`

Dış okuma, kod kopyalamadan:

- https://github.com/opencpn-radar-pi/radar_pi
- https://github.com/MarineYachtRadar/mayara-server
- https://github.com/rolker/unh_marine_radar

---

## 18. Sonraki iş, henüz başlanmadı

Bu belge yazıldığı anda radar kodu değiştirilmedi. Master plana göre ilk uygulama işi P0’dır: IRBIS içine pasif radar adaptörü, PCAP replay, A/B durum ayrımı ve kayıt. Canlı Transmit bu adımdan sonra, operatör izniyle gelir.

## 19. Ek bulgu — 31 Aralık 2026

Bu bölüm önceki envanter satırlarını silmez.

- 31 Ekim v7 kaydı ve 31 Aralık canlı sorgusu, HALO24 `01 B2` beacon’ında iki tarayıcı adresi gösterir.
- Belgedeki B kanalı: görüntü `236.6.7.8:6678`, rapor `236.6.7.9:6679`, kontrol `236.6.7.10:6680`, hedef raporu `236.6.7.19:6689`.
- Belgedeki A kanalı: görüntü `236.6.7.13:6001`, rapor `236.6.7.13:6003`, kontrol `236.6.7.14:6002`, hedef raporu `236.6.7.13:6006`.
- `6001` spoke akışı, A standby iken görülmedi. A Transmit kabulü ayrıca izlenir.
- Saha notundaki `6679 = A kanalı` etiketi, sonraki kayıtlardaki B raporu etiketiyle birlikte okunur. Sonraki kayıtlar `6679` portunu B raporu olarak kullanır.
- IRBIS ikinci istasyondur. Açılışta TX, kapanışta Standby, NKOE ve keepalive yayını yoktur.
