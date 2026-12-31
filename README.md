# IRBIS

Windows PC tabanlı denizcilik chartplotter ve cihaz entegrasyon platformu (IRMARINETECH).

Harita: **Navionics offline** (geçiş) + **Teledyne SevenCs Nautilus ENC** (hedef).

## Klasör yapısı

```
IRBIS/
├── apps/desktop/       # Electron + React + Vite
├── packages/           # core / connect / charts
├── native/             # nautilus-renderer (kalıcı C++)
├── maps/               # chart.info.txt + Nautilus PoC kaynak
├── samples/            # demo bake
├── tools/              # harita bake, Navionics prefetch, NMEA, S-63 smoke
│   ├── mock-nmea-sender/
│   ├── tile57/
│   └── tani/           # AIS / NMEA PCAP bakış araçları
├── vendor/             # gitignore — Navionics, permit, ENC, ChartServer, S-63 notu
├── belgeler/           # doküman, plan, marka, saha kaydı
│   ├── urun/
│   ├── nautilus/
│   ├── nmea/
│   ├── radar/
│   ├── sevencs/
│   ├── harita/
│   ├── planlar/
│   ├── kabul/
│   ├── durum/
│   ├── marka/
│   ├── arayuz/
│   └── pdf/
├── logs/
├── package.json
└── README.md
```

### Okuma

- Belgeler: [`belgeler/README.md`](belgeler/README.md)
- Radar: [`belgeler/radar/01-onayli/01-nss-mpu-entegrasyon.md`](belgeler/radar/01-onayli/01-nss-mpu-entegrasyon.md)
- NMEA: [`belgeler/nmea/01-onayli/01-nss-tcp-nmea0183.md`](belgeler/nmea/01-onayli/01-nss-tcp-nmea0183.md)
- Nautilus: [`belgeler/nautilus/handoff/01-handoff-guncel.md`](belgeler/nautilus/handoff/01-handoff-guncel.md)
- Ürün: [`belgeler/urun/yol-haritasi.md`](belgeler/urun/yol-haritasi.md)

### `vendor/` (gitignore)

| Yol | Kullanım |
|-----|----------|
| `navionics/` | Offline Navionics tile server |
| `permits/` | S-63 user permit |
| `enc/` | Deneme Türkiye ENC |
| `sevencs/chartserver-2.0.11/` | ChartServer kurulum paketi, henüz IRBIS motoru değil |
| `s63/S63-uretici-anahtarlari.txt` | Üretici anahtar notu |

Karolar: `%USERPROFILE%\Documents\NDataReader\bizim-harita` (`IRBIS_NAVIONICS_CACHE`).

### `maps/`

Runtime + PoC. Dokümanlar `belgeler/nautilus/` altında.

## Geliştirme

```bash
npm install
npm run dev
```

Log: `logs/irbis-main.log`. Ayarlar → Seyir: Navionics ↔ Nautilus.

```bash
npm start -w @irbis/mock-nmea-sender
```
