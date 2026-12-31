# IRBIS / SIMRAD HALO24 — AdvancedLab v7.0 Ham PCAPNG Teknik Doğrulama

**Kayıt:** 31 Ekim 2026, 14:40:24–14:44:44 (Europe/Istanbul).  
**Dosyalar:** `radar_events(6).log`, `ethernet_full(6).pcapng`, `advanced_results.json`.  
**Test:** NSS + gerçek NMEA + PC + HALO; 25/25 otomatik test aşaması tamamlandı.  
**Yakalama:** 114.357 Ethernet frame, 0 kayıp (dumpcap raporu).  
**PC:** `192.168.1.34`; **NSS:** `169.254.205.130`; **RADAR:** `169.254.91.250`.  
**B kontrol/durum kanalı:** `236.6.7.10:6680` (PC komut), `236.6.7.9:6679` (radar B yanıtı). A durumu `236.6.7.13:6003` ve testte standby kaldı.

## Özet karar

**Gelişmiş radar kontrollerinin çok büyük kısmı başarıyla radara gönderildi ve `02 C4`/`08 C4` durum yanıtlarında değişti.** `advanced_results.json` içinde `seen=false` ve sayaçların sıfır olması gerçek cihaz başarısızlığı değil, v7 durum ayrıştırıcı filtresindeki yazılım hatasıdır. Testin 25/25 bitmesi, bütün komutların kabulünün tek başına kanıtı değildir; kabul edilenler aşağıda ayrı işaretlidir.

### Kesin uygulama hatası

`HALO_AdvancedLab_v7/src/settings_status.go`, `radarSettingsMonitor.observe`:

```go
if port != 6679 || len(data) < 3 || data[1] != 0xc4 || len(src) < 11 || src[:11] != "192.168.1." {
    return
}
```

Gerçek radar IP'si `169.254.91.250` olduğu için bütün `02 C4`/`08 C4` durumları göz ardı ediliyor. Bu nedenle `seen=false`, `report_02c4_count=0`, `report_08c4_count=0`; ayrıca `originalMode()` ve `originalSeaState()` başlangıç değerlerini hiç okuyamıyor. **Kaynak alt ağının sabit `192.168.1.*` olduğu varsayılmamalı.** Radar IP/MAC otomatik keşfedilmeli, kanal/port ve tanınan paket imzası ile birlikte kontrol edilmeli; radar A/B ayrı kalmalı.

## Ham PCAPNG bulguları

* NSS `NKOE 12 F1` heading: **2.601** mesaj; `02 F8` navigation: **2.600** mesaj.
* PC -> radar B: **33** kontrol UDP paketi (çift paketli Transmit/Standby ve bazı çift gönderimler dahil).
* Radar B'den `01 C4`: **133** mesaj, `02 C4`: **75** mesaj, `08 C4`: **77** mesaj.
* Radar A'dan `01 C4`: **130** mesaj ve hepsi Standby. A/B birleştirilmemeli.
* `236.6.7.8:6678` radar görüntü kanalı: **7.781** ilk/tek UDP datagramı, bunların **7.779**'u IP fragmentli; toplam ilgili IP frame **93.350**. Bu sayılar canlı eko akışının mevcut olduğunu destekler, UI'nin ekranda doğru çizdiğini tek başına doğrulamaz.

### Komut / radar cevabı — Kanal B

| İşlem | PC TX | Radar cevabı (`02 C4` / `08 C4`) | Yorum |
| --- | --- | --- | --- |
| Transmit | 14:40:40 `00C101`, `01C101` | `01 C4`: 1 -> 5 -> 2 | **Doğrulandı** |
| Gain Auto | 14:40:50 `06C1...80` | gain 64 -> 128, auto zaten 1 | **Gain uygulanmış**; Auto açık kalmış |
| Gain %25 | 14:41:00 `06C1...42` | gain-auto 1 -> 0; gain 128 -> 66 | **Doğrulandı** (%25,9) |
| Gain %60 | 14:41:10 `06C1...9B` | gain 66 -> 155 | **Doğrulandı** (%60,8) |
| Sea Auto | 14:41:20 `11C101000001`, `...04` | `08 C4` auto-sea alanı 1 -> 0; `02 C4` sea-auto 1 kalıyor | **Karışık alanlar:** tam otomatik semantiği ayrıca teyit edilmeli |
| Sea Manual 20 | 14:41:30 `11C100000001`, `...141402` | sea-auto 1 -> 0, `08 C4` sea-clutter 0 -> 20, `02 C4` sea raw 0 -> 51 (%20) | **Doğrulandı** |
| Rain %35 | 14:41:40 `06C104...5B` | rain 0 -> 91 (%35,7) | **Doğrulandı** |
| Rain Off | 14:41:50 `06C104...00` | rain 91 -> 0 | **Doğrulandı** |
| Interference = 2 | 14:42:01 `08C102` | Başlangıç zaten 2; yeni değişim yok | **Ayrı geçiş doğrulanamaz** |
| Interference Off | 14:42:11 `08C100` | interference 2 -> 0 | **Doğrulandı** |
| Noise = 2 | 14:42:21 `21C102` | Başlangıç zaten 2 | **Ayrı geçiş doğrulanamaz** |
| Noise Off | 14:42:31 `21C100` | `08 C4`: noise 2 -> 0 | **Doğrulandı** |
| Target Expansion On | 14:42:41 `12C101` | Başlangıç zaten 1 | **Ayrı geçiş doğrulanamaz** |
| Target Expansion Off | 14:42:51 `12C100` | `02 C4`: expansion 1 -> 0 | **Doğrulandı** |
| Doppler On | 14:43:01 `23C101` | `08 C4` doppler 2 -> 1 | **Doğrulandı**; 1/2 mod anlamı ayrıca işlenmeli |
| Doppler Off | 14:43:11 `23C100` | doppler 1 -> 0 | **Doğrulandı** |
| Sea State 1 | 14:43:21 `0BC101` | Başlangıç zaten 1 | **Ayrı geçiş doğrulanamaz** |
| Sea State 2 | 14:43:31 `0BC102` | `08 C4` sea-state 1 -> 2 | **Doğrulandı** |
| Restore Sea State | 14:43:41 | Yazılım ilk değeri bilmediği için TX atlandı | **Yapılmadı** |
| Harbor | 14:43:52 `10C101` | `02 C4` mode 0 -> 1; scan-speed 1 -> 3, noise 0 -> 2, target separation 1 -> 2 | **Doğrulandı** |
| Weather | 14:44:02 `10C105` | mode 1 -> 5; scan-speed 3 -> 0, noise 2 -> 3, target separation 2 -> 0 | **Doğrulandı** |
| Restore Mode | 14:44:12 | Yazılım ilk değeri bilmediği için TX atlandı | **Yapılmadı** |
| Restore filters | 14:44:22–25 | Gain Auto; Sea Auto; Rain/IR/Noise/Expand/Doppler Off komutları gönderildi | **Varsayılan değerler, başlangıcın birebir kopyası değil** |
| Standby | 14:44:32 `00C101`, `01C100` | `01 C4`: 2 -> 1 | **Doğrulandı** |

**Protokol çözümleme kaynağı:** [OpenCPN radar_pi / NavicoReceive.cpp](https://github.com/opencpn-radar-pi/radar_pi/blob/master/src/navico/NavicoReceive.cpp). `02 C4` uzunluğu 99 bayt: offset 7 mode, 8-11 Gain Auto, 12 gain, 13 sea-auto, 17 sea value, 22 rain, 34 interference, 38 expansion. `08 C4` uzunluğu bu kayıtta 32 bayt: offset 2 Sea State, 4 Scan Speed, 12 Noise, 13 Target Separation, 14 Sea Clutter, 15 Auto Sea, 18 Doppler State. **Aynı byte dizisinin protokol semantiğini bu veri ve kaynak kod sınırlarında yorumlayın.**

### Oturum sonunda radarın ayarları (kanal B'de son gözlenen durum)

Başlangıç: **mode 0 Custom; sea-state 1; gain auto, raw 64; interference 2; noise 2; target expansion 1; Doppler 2.**  
Bitiş: **mode 5 Weather; sea-state 2; gain auto, raw 128; interference 0; noise 3; target expansion 0; Doppler 0.**  
İki durumda da menzil **50 metre**. Radar **Standby** konumuna döndü.

**ÖNEMLİ:** v7, deniz durumu ve radar modunun ilk değerlerini geri yüklememiş! Ayrıca Weather moduyla noise yeniden 3'e çıkmış. Operatör NSS ekranından istenen çalışma profilini manuel doğrulamalı/geri yüklemeli. Başlangıç ayarları otomatik olarak birebir geri getirildi diye raporlanmamalı.

## IRBIS / Cursor'a yapılacaklar

1. `radarSettingsMonitor.observe` için sabit kaynak prefix kontrolünü kaldır; radar keşif IP/MAC ve channel B multicast portu ile doğrula. NSS IP'si ve PC kaynak IP'sini radarla karıştırma. `radarA`, `radarB` raporlarını ayrı işle.
2. Parser için gerçek kaydın `02 C4` 99 bayt, `08 C4` 32 bayt paketlerini fixture olarak kaydet. Testler gerçek `169.254.91.250` kaynak IP'si ve önceki `192.168.1.156` IP'sini kapsamalı.
3. `seen` ve rapor sayaçlarını doğru güncelle; her komut için öncesi/sonrası değer, yanıt frame ve milisaniye gecikmesini yaz. Bir ayar zaten hedef değerdeyse `already_at_target` raporla, `verified_transition` deme.
4. Radar ilk durumunu tüm raporlardan (`02 C4`, `08 C4`) alıp snapshot'a yaz. Snapshot hazır değilse cihaz ayarlarını değiştiren **otomatik test başlamasın**. Tüm restore işlemlerini sonunda doğrula.
5. Başlangıçtaki Sea Auto ve 08C4 offset15 anlamları farklı görünüyor; bunları tek boolean gibi birleştirmeden kaynak kod ve gerçek cihazla yeniden test et.
6. PPI'yi gerçek spoke ve IP fragment reassembly üstünden çiz; akışın gelmesi `radar çizildi` için yeterli kanıt sayılmasın. A/B range ve spoke kanallarını ayır.
7. `IRBIS Radar Settings` modülünde `Gain`, `Sea`, `Rain`, `Noise`, `Interference`, `Target Expansion`, `Doppler`, `Sea State`, `Radar Mode` kontrollerini gerçek cihaz durumuyla iki yönlü senkronize et. Üretim kullanımı için sahada doğrulama ve güvenli durum kuralları koy.

**Güven:** Gain, Rain, Manuel Sea, Noise Off, Interference Off, Expansion Off, Doppler, Sea State 2, Harbor, Weather ve TX/Standby için **yüksek** (doğrudan radar yanıtı). Önceden aynı değerdeki `On` aşamaları için doğrudan bir geçiş kanıtı yok. Tüm ayarların orijinale döndüğü iddiası **yanlış**.

## Ek bulgu — 31 Aralık 2026

Bu raporun B kanalı sonuçları durur. Aynı v7 kaydında A `01 C4` değerlerinin tamamı Standby `1` kaldı. PC ayar ve TX paketleri `236.6.7.10:6680` üzerindeydi. `236.6.7.14:6002` üzerinde NSS periyodik kontrol paketleri vardı; bu kayıtta oraya TX yazılmadı.

31 Aralık beacon’ı A kontrol adresini `6002`, A görüntü adresini `6001`, A raporunu `6003` olarak verir. A kanalı ayar kabulü bu v7 tablosunun yerine geçmez. `02 C4` sea-auto ile `08 C4` auto-sea alanları ayrı okunur. Radar kaynak IP’si `192.168.1.*` önekine bağlanmaz.
