# IRBIS • Seyir konsolu ve görünüm ayarları

## Cursor için uygulama görevi

Mevcut Electron + React + TypeScript uygulamasının üst seyir şeridini, alt komut çubuğunu ve sağ ayar panelini güncelle. Öncelik, seyir sırasında gerçek pruva, yer hızı, rota, derinlik ve tekne konumunu tek bakışta okuyabilmek. Referans ekran 1920 × 1032. HTML dosyası görsel prototiptir. Prototipteki örnek ölçümleri, arka plan görüntüsünü ve geçici navigasyon simgesini uygulamaya taşıma. Mevcut IRBIS logosunu ve canlı kaynakları kullan.

### Değişiklik sınırı

- Orijinal PNG karoları, karo sunucusu, önbellek, kaynak yolları, projeksiyon, harita stili, rotasyon, ölçek ve koordinat dönüşümleri aynen kalacak. Canvas, WebGL, video ve radar görüntüsüne tema, opaklık, CSS filter, invert, blend-mode veya renk dönüşümü uygulama. Haritayı ekran fotoğrafıyla değiştirme.
- Harita kapsayıcısını aynı React ağacında ve aynı key ile koru. Tema değişiminde haritayı yeniden oluşturma, merkezleme yapma, zoom veya radar menzili değiştirme. Mevcut viewport boyutunu korumak için arayüzü kardeş bir katmanda konumlandır. Mevcut harita kontrol düğmelerini kapatma. Gerekirse yalnızca HTML kontrol katmanına üst ve alt güvenli boşluk ver.
- Sunum değişiklikleri NMEA, radar, IPC, kamera bağlantısı veya hedef takip davranışını değiştirmeyecek. Mevcut işlevleri, kısayolları, pencere kontrol düğmelerini ve ilk açılış tercihlerini koru. Ayarlar açılınca harita yerinden oynamasın.
- Önce App.tsx, SettingsPanel.tsx ve mevcut header, dock, store, tema ve stil dosyalarının gerçek konumlarını bul. Mevcut bileşenleri iyileştir. İkinci bir veri deposu veya paralel tasarım sistemi kurma.

## 1. Üst seyir şeridi

Mevcut yarı saydam yüzeyin altında sarı, beyaz ve siyah harita ayrıntıları kaldığı için kontrast sürekli değişiyor. Opak yüzey, ince ayırıcılar ve tek bir mavi vurgu kullan. Gradient, yoğun gölge, cam efekti ve her değer için ayrı kutu kullanma.

| Bölge | İçerik | 1920 px hedefi |
|---|---|---|
| Sol | Mevcut logo, SOG · Hız, COG · Rota, Derinlik | Değerler 40–44 px, birimler 17–19 px |
| Orta | HDG, 187° T ve yatay pusula | Pruva 46–52 px, ölçek 14–16 px |
| Sağ | Tekne konumu, imleç konumu, tema ve pencere kontrolleri | Koordinatlar 21–23 px, iki satır |
| Etiketler | Kısa Türkçe ad ve gerektiğinde standart kısaltma | 14–16 px, 600 ağırlık |

- Standart yükseklik 104 px, büyük yazıda yaklaşık 116 px. İçerik genişliğini CSS Grid ile yönet. Orta şeride kalan alanı ver. Büyük yazı profilinde önce pusulanın yatay uzunluğunu azalt. Birimleri değerden koparma.
- Segoe UI Variable, Segoe UI, system-ui kullan. Ölçümlerde 650–700 ağırlık, tabular-nums ve lining-nums etkin olsun. Sabit basamak genişliği ayır. 099° → 100° geçişinde komşu alanlar hareket etmesin.
- Pusulada sabit merkez işareti, hareketli dereceler, 10° ana ve 2° ara çizgiler kullan. Dar alanda etiket sıklığını azalt. 359° → 000° geçişini en kısa açı farkıyla işle. Gerçek yönü T ve manyetik yönü M ile işaretle. Pruva değerini şeridin altına taşan ikinci bir balonda tekrarlama.
- Enlem ve boylam aynı blokta iki satır olsun. Örnek 40°50.208′ N ve 029°18.365′ E. İmleç olmayınca imleç alanı çizgi gösterir, tekne konumunu kopyalamaz.
- SOG 0.0 kn gerçek sıfırdır. Boş COG ve derinlik için — göster. Eski veya geçersiz değeri canlı gibi gösterme. Mevcut geçerlilik durumunu “Veri eski”, “Bağlantı yok” gibi metinle belirt. Pruva yokken COG ile doldurma.
- Electron sürükleme bölgesini boş başlık alanlarıyla sınırla. Butonlarda ve seçim alanlarında no-drag kullan. Pencere düğmeleri için alan ayır.

## 2. Alt komut çubuğu

Yükseklik 72–80 px. Sol tarafta GNSS ve seçili kaynak durumu, ortada görünüm ve operasyon düğmeleri, sağda saat, tarih ve Ayarlar olsun. Ortadaki grubu yan alanların uzunluğundan bağımsız ortala. Durum değişimlerinde buton konumu sabit kalsın.

- Mevcut harita, tekneye dön, kamera, radar, kanal, ARPA, bilgi ve yayın kontrollerini aksiyon kimlikleriyle eşleştir. Hiçbir mevcut işlevi kaldırma. Her düğmede tek eylem. Görünürlük ile fiziksel TX/Bekleme ayrı düğmelerde kalmalı.
- Birincil düğmeler en az 48 × 48 px, geniş ekranda 52–56 px. Aynı SVG ailesi, 22–24 px ikon ve 1,8–2 px çizgi. Dar ekranda ikonlara erişilebilir ad ve tooltip ekle. Tam genişlikte kısa metinleri koru.
- Seçili görünümde yumuşak mavi zemin ve vurgu metni kullan. Sağlıklı bağlantı yeşil, uyarı amber, gerçek arıza kırmızı. Kapalı ARPA’yı hata gibi kırmızı gösterme. Beklemede, Yayında ve Yanıt bekleniyor durumlarını metinle ayır.
- İkincil radar kontrolleri açılır grupta kalsın. Genişleme ana düğmeleri kaydırmasın. Eski dar ok yerine geniş dokunma alanı ve aria-expanded kullan.

## 3. Ayarlar çekmecesi

Sağ panel için genişlik min(460px, 100vw - 28px). Üst ve alt şeritle arasında 14 px bırak. Başlık ve sekmeler sabit, içerik kendi içinde kaydırılabilir. Panel zemininde sidebar, gruplarda surface kullan. Tek katmanlı gruplar, 16 px iç boşluk, 12 px aralık, 10–14 px köşe yarıçapı. Metinler 16 px, satır yüksekliği en az 48 px. Sekmeler Seyir / Kamera / Radar / Genel. Seçili sekme mavi alt çizgi ve belirgin yazıyla gösterilsin.

### Seyir

İlk grupta iki satırlı tekne konumu ve GNSS geçerliliği. Altında 2 × 2 gösterge düzeni ile gerçek pruva, SOG, COG ve derinlik. Değerler 30–36 px. Sonraki açılır gruplarda imleç konumu ve veri kaynağı. Mevcut kaynaktan geliyorsa manyetik pruva, fix, uydu sayısı, son ölçüm yaşı ve bağlantı durumunu göster. Karo sayısı gibi teknik bilgileri Genel → Tanılama altına taşı.

### Kamera

Tek, İkili, Dörtlü seçeneklerini gerçek bölünme düzenini gösteren küçük çizimlerle sun. Yalnızca ilgili düzende kullanılabilen kanal yuvalarını göster. Sürükle-bırak ve klavyeyle kamera seçimi sun. Kanaldan çıkar ile kayıtlı kamerayı sil farklı eylemler olsun. Kamera havuzu ve ONVIF ekleme gruplarını ayrı tut. Sekme değiştirirken canlı yayınları yeniden başlatma.

### Radar

Üst satırda mevcut radar, A/B kanalı ve cihazdan gelen durum. Altında onaylanmış menzil, mevcut kademe seçici ve desteklenen hızlı kısayollar. Yalnızca 50/75/100 m ile sınırlama. Kazanç, deniz ve yağış filtrelerini ayrı açılır gruplara ayır. Otomatik/Manuel seçimi belirgin olsun. Otomatik modda elle ayar kilitli olsun. Ham 0–255 değerini yalnız doğrulanmış doğrusal aralıkta yüzdeye çevir. Bu değişikliği görüntü katmanında yap, mevcut komut kodlamasını koru. Uygulanmayı bekleyen ayarla gerçek cihaz raporunu ayrı göster. Desteklenmeyen işlevi çalışıyormuş gibi sunma.

### Genel

Açık/Koyu tema ve Standart/Büyük seyir yazısı seçimi ekle. Tercihleri var olan kalıcı ayar altyapısına yaz. İlk boyamadan önce yükle. Üstteki güneş/ay düğmesi ve Genel sekmesi aynı durumu kullansın. Masaüstünde tema geçişi harita, video, sensör bağlantıları ve açık sekmeyi değiştirmesin. Çalışmayan yer tutucu bırakma.

## 4. Tema değişkenleri

Aşağıdaki paleti yalnız arayüz katmanında kapsamla. s, s2, s3 yüzey sırasıdır. a etkileşim vurgusu, ink vurgu yazısı, soft seçili zemindir. Koyu durum zeminleri tasarım için eklenmiştir. Grafik sırası mavi, mor, teal, amber, gül, yeşil ve gridir. Grafik renklerini harita veya radar ekolarına uygulama.

```css
.irbis-ui[data-theme="light"]{--bg:#eef1f5;
  --side:#f8f9fb;
  --s:#ffffff;
  --s2:#f1f3f7;
  --s3:#e6eaf0;
  --fg:#14171f;
  --sub:#5d6776;
  --line:rgba(20,30,50,.08);
  --edge:#c5ccd7;
  --a:#2563eb;
  --ink:#2563eb;
  --soft:#e8effe;
  --ok:#166534;
  --okbg:#e5f5ea;
  --warn:#92400e;
  --warnbg:#fdf1d8;
  --error:#b42318;
  --errorbg:#fdecea;
  --chart1:#3b76f0;
  --chart2:#8457e8;
  --chart3:#0f9f9a;
  --chart4:#d9860b;
  --chart5:#df4a78;
  --chart6:#22a35a;
  --chart7:#7b8698}
.irbis-ui[data-theme="dark"]{color-scheme:dark;
  --bg:#0b0c0f;
  --side:#101216;
  --s:#17191e;
  --s2:#20232a;
  --s3:#2b2f38;
  --fg:#f3f4f6;
  --sub:#9aa1ae;
  --line:rgba(255,255,255,.06);
  --edge:#3d424c;
  --a:#7ba6ff;
  --ink:#9dbdff;
  --soft:rgba(123,166,255,.14);
  --ok:#86d9a0;
  --okbg:#192d24;
  --warn:#f2c46d;
  --warnbg:#342b1d;
  --error:#f4a29a;
  --errorbg:#382124;
  --chart1:#6f9dff;
  --chart2:#a78bfa;
  --chart3:#3cc8c0;
  --chart4:#f0b04a;
  --chart5:#f47aa0;
  --chart6:#4cc47a;
  --chart7:#7d8696}
```

## 5. Duyarlı yerleşim ve kabul testleri

- 1600 px üzerinde iki koordinat bloğunu koru. 1200–1599 px arasında logo yazısını kaldır ve boşlukları daralt. Daha dar görünümde önce imleç konumunu Seyir paneline taşı. Gerekirse iki satıra geç. HDG, SOG, COG ve derinliği küçülterek okunmaz hale getirme.
- Başlık, kontrol ve değerler için gerçek pencere genişliği ile CSS container query kullan. Windows %100, %125, %150 ölçeklerinde 1920×1080, 1366×768 ve 1280×720 çözünürlüklerini test et. Standart ve büyük yazıyı iki temada da dene.
- Normal metin için en az 4,5:1, büyük değerler ve önemli kontrol sınırları için en az 3:1 kontrast hedefle. Griye düşürülmüş renklerle canlı değerleri soluklaştırma. Klavye odağı görünür olsun. Escape çekmeceyi kapatsın ve odağı açan düğmeye döndürsün.
- Aynı merkez ve zoom’da tema değişimi öncesi ile sonrası sabit bir harita kaydını karşılaştır. Arayüz ve hareketli nesneler dışındaki PNG pikselleri aynı olmalı. Harita zoom’u, radar menzili, koordinatlar ve kamera oturumları değişmemeli.
- Pencere yeniden boyutlandırma, 359° geçişi, veri kesilmesi, gerçek sıfır, uzun koordinatlar ve bilgi paneli açıkken dokunma senaryolarını dene. Sekmeyi değiştirmek veya tema seçmek donanım komutu üretmemeli.
- Değişen dosyaları, test sonuçlarını, iki tema ve dört sekmenin ekran görüntülerini teslim et. Mevcut projedeki tip kontrolü, lint ve build komutlarını çalıştır. Canlı cihaz gerektiren kontrolleri ayrıca belirt.
