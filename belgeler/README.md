# belgeler — IRBIS doküman, plan ve üretici notları

Uygulama kodu burada değildir. Kod: `apps/`, `packages/`, `native/`, `maps/`.
Kurulum paketleri ve S-63 üretici anahtarı `vendor/` altındadır.

| Klasör | İçerik |
|--------|--------|
| `urun/` | Yol haritası ve teknik ürün mimarisi |
| `nautilus/handoff/` | Nautilus devir notları |
| `nautilus/tile-motoru/` | Tile, zoom ve renderer kararları |
| `nautilus/olcum/` | Checklist, benchmark, akıcılık karşılaştırması |
| `nmea/01-onayli/` | Onaylı NSS/MPU TCP NMEA 0183 uygulama belgesi |
| `radar/01-onayli/` | Onaylı HALO24 NSS/MPU entegrasyon belgesi |
| `radar/02-saha/` | 27–28 Ekim hedef ve ZoneTrack kanıtı |
| `radar/03-ayarlar/` | 31 Ekim v7 ayar doğrulaması |
| `radar/04-kayit/` | Ham Ethernet kaydı (yalnızca yerel) |
| `radar/05-envanter/` | Eldeki radar bilgisinin envanteri |
| `radar/06-eski-plan/` | Önceki master plan |
| `sevencs/` | ChartServer yazışması ve S-64 test standardı (yalnızca yerel) |
| `harita/` | İzmir XYZ offline prefetch aracı |
| `planlar/` | Ürün ve ONVIF kamera planları |
| `kabul/` | Faz kabul kriterleri |
| `durum/yapilanlar/` | Biten işler |
| `durum/kalanlar/` | Kalan işler |
| `marka/` | Logo ve amblem |
| `arayuz/` | Topbar HTML taslağı |
| `pdf/` | Fizibilite ve köprü kılavuzu |

## Okuma sırası

1. Radar için: [`radar/01-onayli/01-nss-mpu-entegrasyon.md`](radar/01-onayli/01-nss-mpu-entegrasyon.md)
2. NMEA için: [`nmea/01-onayli/01-nss-tcp-nmea0183.md`](nmea/01-onayli/01-nss-tcp-nmea0183.md)
3. Nautilus için: [`nautilus/handoff/01-handoff-guncel.md`](nautilus/handoff/01-handoff-guncel.md)
4. Ürün için: [`urun/yol-haritasi.md`](urun/yol-haritasi.md)

## vendor

| Yol | Kullanım |
|-----|----------|
| `vendor/sevencs/chartserver-2.0.11/` | Nautilus ChartServer 2.0.11 kurulum paketi. IRBIS şu an Kernel kullanır. |
| `vendor/s63/S63-uretici-anahtarlari.txt` | S-63 üretici anahtar notu. Git’e girmez. |
