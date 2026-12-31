# IRBIS | NMEA 0183 · NSS → IRBIS

**Cursor uygulama talimatı · 31 Aralık 2026 · IRMARINETECH**

IRBIS’e **Simrad Ethernet** adında bir NMEA 0183 veri kaynağı ekle. NSS ve MPU tek Simrad kontrolcüsü profili kullanır. IRBIS seçilen Ethernet kartından kontrolcünün NMEA çıkışına TCP istemcisi olarak bağlanır. Konum, gerçek ve manyetik pruva, hız, rota, zaman ve geçerli sensör verilerini mevcut IRBIS veri akışına aktar. Operatör aynı kaynağı haritada, üst bilgi çubuğunda ve radar bindirmesinde kullanabilsin.

Bu görevde TTM/TLL, hedef kontrolü, radar ayarları ve navigasyon yayını geliştirme. Uygulama TCP akışını yalnızca okur. Kontrolcüye veri yazmaz. Radarın TX durumunu değiştirme. Radar görüntüsü, NMEA girişinden bağımsız kalır.

## 1. Bağlantı ve doğrulanmış ölçümler

| Alan | Laboratuvar değeri |
|---|---|
| Kontrolcü ekranı | Ethernet/Wi-Fi üzerinden NMEA0183 → Ethernet |
| Uzak IPv4 ve port | `169.254.205.130:10110` |
| PC’nin seçtiği yerel IPv4 | `169.254.50.13` |
| Yön | PC TCP bağlantısını açar, Simrad veri gönderir |
| Kayıt | `NMEA_20261231_113404.zip` → `akim.tsv`, yaklaşık 60 saniye |
| TCP | 773 okuma bloğu, 69.094 bayt, 2.076 geçerli cümle, sıfır checksum hatası |
| Mesaj çeşitliliği | 29 farklı konuşmacı ve cümle birleşimi, 23 farklı cümle türü |
| Ayrı UDP kanalı | 7527 üzerinde 603 pruva ve 603 navigasyon NKOE mesajı |

Adresler test örneğidir. Gerçek bağlantıda kullanıcı kendi cihazının **Ethernet** alanındaki adresi ve portu girer. PC’nin yerel adresini ağ kartı listesinden seçer. 10110 düzenlenebilir varsayılan porttur. Yerel kaynak portunu işletim sistemi atar. Hotspot adresi, radar IP’si ve NKOE multicast grubu bu alana yazılmaz.

**Kaynak ayrımı** — Paketteki `ethernet_full(6).pcapng` 31 Ekim radar ayar testine aittir. Bu bölümdeki NMEA ölçümleri 31 Aralık TCP testinden gelir. Son bölümde gerçek cümle örnekleri bulunur. Tam Aralık ham kaydı bu ZIP’in içinde değildir.

## 2. Mevcut kodla entegrasyon

1. Önce depoda `apps/desktop/electron/nmeaService.cjs`, preload, ayar deposu, sensör kaynak seçimi, `App.tsx`, `SettingsPanel.tsx`, `ChartMap.tsx` ve `NautilusViewport.tsx` dosyalarını veya güncel karşılıklarını bul. Mevcut TCP istemcisi varsa onu genişlet. Aynı hedefe ikinci soket açma.
2. Electron ana süreçte Node.js `net.Socket` kullan. Renderer yalnızca tipli preload işlemlerini çağırır. Mevcut seri port, UDP, AIS ve simülasyon kaynaklarını koru. Ana süreçte tek bağlantı yöneticisi ve kaynak başına tek tampon kullan.
3. Ağ kartlarını yerel IPv4, bağdaştırıcı adı ve kalıcı kimliğiyle listele. Windows’ta aynı kartın birden fazla IPv4 adresini ayrı seçilebilir göster. Kalıcı kimliği kaydet, başlangıçta güncel IPv4’ü tekrar çöz. Seçilen adres kaybolduğunda başka karta sessizce geçme.
4. Uzak IPv4 ve 1–65535 arası tam sayı portu ana süreçte doğrula. Kayıtlı profil etkinse açılışta bağlan. Elle bağlantıyı kesince tekrar denemeyi durdur. Aynı profil için eşzamanlı iki oturuma izin verme.
5. Normalleştirilmiş ölçümleri mevcut tekne durum deposuna yayınla. Harita veya üst çubuk doğrudan soket açmasın. Ölçüm frekansını koru, toplu UI güncellemelerini en fazla 10 Hz ile başlat. Her cümlede tüm haritayı yeniden oluşturma.

Örnek yerel profil ve bağlantı çağrısı

```ts
const profile = {
  id: 'simrad-main',
  kind: 'nmea0183-tcp-client',
  interfaceId: chosenInterfaceId,
  localAddress: selectedIPv4,
  host: simradEthernetIPv4,
  port: 10110,
  autoConnect: true
}

socket.connect({
  host: profile.host,
  port: profile.port,
  family: 4,
  localAddress: profile.localAddress
})
```

Bu parça bağlantı parametrelerini gösterir. Dinleyicileri bağlantıdan önce kur. Ayar değişince zamanlayıcıları iptal et, eski soketi kapat ve tamponu temizle. Her oturuma yeni kimlik ver. Eski soketin gecikmiş olayları yeni veriyi değiştirmesin.

## 3. TCP akışının çözülmesi

- Bir TCP okumasında yarım cümle, tek cümle veya birden fazla cümle olabilir. ASCII veriyi bağlantı bazında biriktir. CRLF, LF ve CR sınırlarını destekle. Parçalanmış son satırı sonraki bloğa bırak.
- Başlangıç karakteri dolar veya ünlem olmalı. Yıldızdan sonraki iki hex haneyi doğrula. XOR hesabı başlangıç karakteri ile yıldız arasındaki baytlara uygulanır. Eksik veya bozuk sağlama toplamını tanılamada say, canlı değerleri güncelleme.
- Önerilen üst sınır satır başına 2.048 bayt. Sınır aşılırsa anormal satırı at ve bir sonraki geçerli başlangıçtan devam et. Boş alanları koru. Sayıya çevirmeden önce boşluk, geçerlilik ve aralık kontrolü yap. Sayısal sıfır geçerli olabilir.
- Standart cümleleri son üç harfe göre işle. Konuşmacıyı da sakla. Örneğin GNGGA, GPGGA ve GLGGA aynı çözücüyü kullanır. Üreticiye özel cümleleri gelişigüzel GPS mesajı olarak yorumlama.
- Tanınmayan geçerli cümleleri tür ve kaynak bazında say. Son örneği tanılamada göster. Ham akışı ancak kullanıcı kayıt açtığında dosyaya yaz.

## 4. Veri sözlüğü ve ekrana bağlama

| Veri | Alanlar, cümle adından sonra 1’den başlar | Davranış |
|---|---|---|
| Konum | RMC 3–6, GGA 2–5, GLL 1–4 | RMC 2=A, GLL 6=A ve geçerli mod, GGA uygun fix kalitesi. Aynı an için geçerli RMC → GGA → GLL sırası. |
| UTC | RMC 1 ve 9, ZDA 1–4 | UTC sakla, sunumda kullanıcı saat dilimine çevir. GGA saatine tarih eklerken gece yarısını dikkate al. |
| Gerçek pruva | HDT 1/T, geçerli THS veya VHW 1/T, OSD 1 ve 2=A | Bu testte VHW ile OSD kullanıldı. HDT gelmesini bekleme. |
| Manyetik pruva | HDG 1, HDM 1/M, VHW 3/M | HDG yaklaşık 10 Hz. HDG içindeki sapma ve varyasyon alanlarını ayrı sakla. |
| SOG | RMC 7 veya VTG 5/N | Knot sakla. 0,0 geçerli. Boş hız ile karıştırma. |
| COG | RMC 8 veya VTG 1/T | Gerçek yer rotası. Bu testte boş. Ekranda çizgi göster. |
| GNSS kalitesi | GGA 6–9, GSA, GSV | Fix, kullanılan uydu, HDOP ve irtifayı ayrı tut. GSV çok parçalıdır. Konuşmacıları toplayarak uydu sayısını şişirme. |
| Derinlik | DBT 3/M veya desteklenen DPT | Metre. DBT bu kayıtta boş. |
| Su sıcaklığı | MTW 1/C | Geçerli sayısal ölçüm varsa °C. |
| Rüzgâr | MWV, MWD | Referans ve birimleri koru. MWV durum V ise geçersizdir. |
| Diğer | GLC, AAM, APB, BOD, RMB, XTE, VLW, RSD, XDR | Türünü, sayısını ve son örneği göster. Boş alanlardan seyir değeri üretme. |

### Gerçek ve manyetik pruva

Son örnekte VHW **124,9° T** ile **118,8° M** değerlerini birlikte verdi. OSD gerçek pruvayı 124,9° ve geçerli durumla bildirdi. HDG ise 118,8° ve 6,0° E varyasyon taşıdı. Gerçek pruva göstergesi VHW/OSD ile çalışmalı. HDG’yi doğrudan gerçek yön alanına yazma. Zaten gerçek olan açıya tekrar varyasyon ekleme. Bu sürümde hesaplanmış pruvayı otomatik devreye alma.

Üst çubukta gerçek pruva, manyetik yön ve COG ayrı alanlar olsun. **COG hiçbir koşulda pruva yerine geçmez.** Ham UDP NKOE açısı deneysel tanılamada kalır. TCP okumalarını UDP örnekleriyle ortalama. 10 Hz manyetik yönü, 1 Hz ölçülen gerçek pruva gibi etiketleme.

### Konum dönüşümü

`derece = floor(ham / 100)`, `dakika = ham - derece × 100`, `ondalık = derece + dakika / 60`. S ve W işareti negatiftir. Dakika 60’tan küçük olmalı. Enlem ve boylam aralıklarını denetle. Aynı cümlenin koordinat çiftini birlikte güncelle.

Örnek sonuç **40.836920° N, 29.306185° E**. Harita API’sinin beklediği dizilim boylam-enlem ise `[29.306185, 40.836920]` gönder. Aynı saniyedeki RMC, GLL ve GGA’yı üç ayrı seyir izi noktası olarak kaydetme.

## 5. Bağlantı ve veri geçerliliği

Aşağıdakiler ayarlanabilir uygulama varsayımlarıdır.

- Durumlar **Kapalı → Bağlanıyor → Bağlı, veri bekleniyor → Veri alınıyor**. Soket açıkken geçerli cümle gelmiyorsa bunu ayrıca göster.
- Bağlantı kurma süresi 5 saniye. Kopma halinde 1, 2, 4, 8, 15 ve en fazla 30 saniye arayla yeniden dene. Hata ve kapanış olaylarının iki ayrı zamanlayıcı kurmasını önle. İlk geçerli akıştan sonra gecikmeyi sıfırla.
- Bağlantı açıkken 10 saniye boyunca hiç bayt gelmezse yeniden bağlan. Geçersiz veri gelmeye devam ediyorsa tanılamada kontrol toplamı ve biçim sayaçlarını göster.
- Her ölçümde kaynak kimliği, cümle, birim, alınma zamanı, varsa sensör UTC zamanı ve geçerliliği sakla. Eskimeyi monoton saatle hesapla. Başlangıç eşikleri gerçek pruva ve GPS için 3 saniye, manyetik pruva için 2 saniye. Aynı kaynaktan yeni geçersiz durum gelirse ilgili ölçümü hemen geçersiz kıl.
- Seçili kontrolcüden taze konum veya gerçek pruva alınamıyorsa hareketli tekne profilinde radarın coğrafi bindirmesini askıya al. Son konumu yaş etiketiyle sakla. Haritayı sıfır koordinatına taşıma. Konum ve yön yeniden geçerli olunca bindirmeyi güncelle.
- Kullanıcı birden fazla kaynak seçebiliyorsa önceliği ölçüm bazında uygula. Simülatörü gerçek cihazın yerine kendiliğinden geçirme. Kaynağı değiştirirken eski ve yeni ölçümleri birleştirme.

## 6. Kullanıcı akışı

**Ayarlar → Veri kaynakları → Kaynak ekle → Simrad Ethernet** yolunu mevcut Türkçe ayarlar düzenine ekle. Kullanıcı ağ kartını ve yerel IPv4’ü seçer, Simrad Ethernet IP’sini ve portu girer, **Bağlantıyı test et** ile canlı önizlemeyi görür, ardından **Kaydet ve bağlan** seçer. Test ve canlı kullanım aynı bağlantı yöneticisini paylaşır.

Kart üzerinde son geçerli cümle zamanı, cümle/s, GPS geçerliliği, gerçek pruva, manyetik yön ve aktif kaynağı göster. Ayrıntılar açılınca mesaj türleri, son örnek, hata sayıları ve yeniden bağlantı nedeni görülsün. Normal çalışmada yalnızca bağlantı ve durum değişikliklerini kaydet. Konum içeren ham veriyi sürekli günlüğe yazma.

## 7. Kabul testleri

- [ ] Aşağıdaki örnekleri CRLF ile birleştir. Tamamını tek blokta, ardından tek baytlık parçalarla çalıştır. Aynı 29 örnek aynı sırada ayrıştırılmalı.
- [ ] RMC, GGA ve GLL ile konumu kontrol et. SOG sıfır, COG boş kalmalı. Geçersiz durum ve bozuk checksum testlerinde yeni geçerli konum üretilmemeli.
- [ ] HDT bulunmadığında VHW ve OSD’den gerçek pruva geliyor. HDG yalnızca manyetik alanı güncelliyor. DBT, MTW ve MWV örnekleri hayalî ölçüm üretmiyor.
- [ ] Kullanıcı kartı değiştirince önceki oturum kapanıyor. Kablo kesilince değerler eski duruma geçiyor. Yeniden bağlanınca tek istemci çalışıyor.
- [ ] Mevcut seri ve UDP kaynakları çalışmaya devam ediyor. Radar TX, Standby, hedef veya NKOE paketi gönderilmiyor.
- [ ] Harita ve üst çubuk aynı durumu kullanıyor. Boş alanlar sıfır görünmüyor. Hareket halinde COG için ayrıca canlı doğrulama yapılıyor.
- [ ] Tam 31 Aralık kaydı mevcutsa TSV içindeki yalnızca TCP satırlarının üçüncü alanını Base64 çöz, sırayla birleştir ve 2.076 geçerli cümle bekle. Yeni canlı testlerde adet eşitliği arama.
- [ ] Cursor tesliminde değişen dosyaları, çalıştırılan testleri ve canlı donanım bekleyen kontrolleri ayrı bildir.

## 8. Gerçek kayıtla çevrimdışı test

Aşağıdaki satırlar her konuşmacı/cümle birleşiminin son örneğidir. Farklı zamanlardan geldikleri için zaman uyumu testi yerine ayrıştırıcı testi olarak kullan. NMEA bloğundaki satırları değiştirmeden test dosyasına aktar.


```text
$IIHDG,118.8,,,6.0,E*24
$GNGGA,083504,4050.2152,N,02918.3711,E,1,11,0.60,-20,M,39.7,M,,*6F
$GPGLC,9960,,,,,,,,,,,,*75
$GPGLL,4050.2152,N,02918.3711,E,083505,A,A*4F
$GNGSA,A,3,14,13,30,20,17,22,24,15,69,79,,,1.10,0.60,1.00*18
$GNGSV,3,3,12,69,59,269,33,79,61,321,35,78,38,047,,68,34,194,*67
$GPRMC,083505,A,4050.2152,N,02918.3711,E,0.0,,311226,6.1,E,A*3F
$GPVTG,,T,,M,0.0,N,0.0,K,A*23
$GPZDA,083505,31,12,2026,-01,00*68
$GPAAM,,,,N,*38
$GPAPB,,,,,,,,,,,,,,,N*26
$GPBOD,,T,,M,,*47
$GPRMB,,,,,,,,,,,,,,N*04
$GPXTE,,,,,N,N*5E
$SDDBT,,,,,,*45
$SDMTW,,C*1A
$SDVLW,,N,0.0,N,4.7,N,,N*59
$SDVHW,124.9,T,118.8,M,,N,,K*4C
$WIMWD,,T,,M,,N,,M*5A
$WIMWV,,T,,N,V*32
$RAOSD,124.9,A,,,0.0,P,,,N*36
$RARSD,,,,,,,,,,,1.00,N,H*63
$IIXDR,C,,C,AIRTEMP,A,,D,HEEL,A,,D,TRIM,P,,B,BARO,A,,D,RUDDER*07
$GPGGA,083503,4050.2152,N,02918.3710,E,1,09,0.60,-20,M,39.7,M,,*7E
$GPGSA,A,3,14,13,30,20,17,22,24,23,19,,,,1.10,0.60,0.90*02
$GPGSV,3,3,11,15,57,254,,19,51,134,24,12,23,244,*40
$GLGGA,083459,4050.2151,N,02918.3710,E,1,06,0.60,-20,M,39.7,M,,*60
$GLGSA,A,3,69,79,88,80,81,87,,,,,,,1.10,0.60,0.90*1E
$GLGSV,3,3,09,87,10,025,39*5F
```

| Cümle | 60 saniyedeki adet |
|---|---:|
| `$GLGGA` | 2 |
| `$GLGSA` | 2 |
| `$GLGSV` | 6 |
| `$GNGGA` | 53 |
| `$GNGSA` | 53 |
| `$GNGSV` | 144 |
| `$GPAAM` | 60 |
| `$GPAPB` | 60 |
| `$GPBOD` | 60 |
| `$GPGGA` | 5 |
| `$GPGLC` | 60 |
| `$GPGLL` | 60 |
| `$GPGSA` | 5 |
| `$GPGSV` | 10 |
| `$GPRMB` | 60 |
| `$GPRMC` | 60 |
| `$GPVTG` | 60 |
| `$GPXTE` | 60 |
| `$GPZDA` | 60 |
| `$IIHDG` | 596 |
| `$IIXDR` | 60 |
| `$RAOSD` | 60 |
| `$RARSD` | 60 |
| `$SDDBT` | 60 |
| `$SDMTW` | 60 |
| `$SDVHW` | 60 |
| `$SDVLW` | 60 |
| `$WIMWD` | 60 |
| `$WIMWV` | 120 |
