import { useEffect, useState } from "react";
import type { useCameras } from "../hooks/useCameras";
import type { CamLayout, CamLayoutState, CamSlot } from "../camera/cameraLayout";
import { CAM_DRAG_MIME } from "../camera/cameraLayout";
import { SHOW_NAUTILUS_ENC } from "../runtime/versionFlags";
import { formatRadarRange, nextHaloRange } from "../radar/haloRanges";
import { TEXT_SCALE_MAX, TEXT_SCALE_MIN, TEXT_SCALE_STEP, type UiPrefs } from "../runtime/uiPrefs";
import {
  getMapCatalog,
  nautilusRescan,
  setMapEngine,
  setNautilusCell,
} from "../runtime/bridge";

export type SettingsTab = "seyir" | "kamera" | "radar" | "genel";
type MapEngine = "navionics" | "nautilus";

type DiscoverHit = {
  hostname: string;
  port: number;
  name?: string;
};

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "seyir", label: "Seyir" },
  { id: "radar", label: "Radar" },
  { id: "kamera", label: "Kamera" },
  { id: "genel", label: "Genel" },
];

function SetIcon({ name }: { name: "pin" | "compass" | "cursor" | "signal" | "layout" | "layers" | "video" | "net" | "trash" | "radar" | "tune" | "monitor" | "sun" | "moon" | "pulse" | "text" }) {
  const common = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (name === "pin") {
    return (
      <svg {...common}>
        <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z" />
        <circle cx="12" cy="10" r="2.2" />
      </svg>
    );
  }
  if (name === "compass") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="m14.8 9.2-1.7 4.9-4.9 1.7 1.7-4.9z" />
      </svg>
    );
  }
  if (name === "cursor") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" />
      </svg>
    );
  }
  if (name === "signal") {
    return (
      <svg {...common}>
        <path d="M5 16.5a9.5 9.5 0 0 1 14 0" />
        <path d="M8 13.6a5.6 5.6 0 0 1 8 0" />
        <circle cx="12" cy="18" r="1.1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (name === "layout") {
    return (
      <svg {...common}>
        <rect x="4" y="4" width="7" height="7" rx="1.4" />
        <rect x="13" y="4" width="7" height="7" rx="1.4" />
        <rect x="4" y="13" width="7" height="7" rx="1.4" />
        <rect x="13" y="13" width="7" height="7" rx="1.4" />
      </svg>
    );
  }
  if (name === "layers") {
    return (
      <svg {...common}>
        <path d="m12 4 8 4-8 4-8-4z" />
        <path d="m4 12 8 4 8-4" />
        <path d="m4 16 8 4 8-4" />
      </svg>
    );
  }
  if (name === "video") {
    return (
      <svg {...common}>
        <rect x="3.5" y="7" width="12" height="10" rx="2" />
        <path d="m15.5 10.5 5-2.5v8l-5-2.5z" />
      </svg>
    );
  }
  if (name === "radar") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 12 17 8.2" />
        <path d="M12 6.2a5.8 5.8 0 0 1 4.8 2.5" />
      </svg>
    );
  }
  if (name === "tune") {
    return (
      <svg {...common}>
        <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="8" cy="17" r="2" />
      </svg>
    );
  }
  if (name === "monitor") {
    return (
      <svg {...common}>
        <rect x="3.5" y="5" width="17" height="11" rx="1.6" />
        <path d="M8 19h8M12 16v3" />
      </svg>
    );
  }
  if (name === "sun") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="3.4" />
        <path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18" />
      </svg>
    );
  }
  if (name === "moon") {
    return (
      <svg {...common}>
        <path d="M15.5 4.5A7.5 7.5 0 1 0 19.5 15 6 6 0 0 1 15.5 4.5z" />
      </svg>
    );
  }
  if (name === "pulse") {
    return (
      <svg {...common}>
        <path d="M3 12h4l2-5 3 10 2-5h7" />
      </svg>
    );
  }
  if (name === "text") {
    return (
      <svg {...common}>
        <path d="M5 18 10 6h1.2L16 18" />
        <path d="M7.2 14h6.4" />
        <path d="M16.5 18V9.5h2.2" />
      </svg>
    );
  }
  if (name === "trash") {
    return (
      <svg {...common}>
        <path d="M5 7h14" />
        <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
        <path d="M7.5 7.5 8.2 19a1.5 1.5 0 0 0 1.5 1.4h4.6A1.5 1.5 0 0 0 15.8 19l.7-11.5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="9" y="3.5" width="6" height="5" rx="1.2" />
      <rect x="3.5" y="15.5" width="6" height="5" rx="1.2" />
      <rect x="14.5" y="15.5" width="6" height="5" rx="1.2" />
      <path d="M12 8.5v3.2M12 11.7H6.5v3.8M12 11.7h5.5v3.8" />
    </svg>
  );
}

function SetRows({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className="set-rows">
      {rows.map((row) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

type Cams = ReturnType<typeof useCameras>;

export function SettingsPanel({
  cams,
  camLayout,
  onCamLayoutChange,
  onClose,
  onNote,
  onMapEngineChange,
  radarStatus,
  navInfo,
  uiPrefs,
  onThemeChange,
  onTextChange,
}: {
  cams: Cams;
  camLayout: CamLayoutState;
  onCamLayoutChange: (next: CamLayoutState) => void;
  onClose: () => void;
  onNote: (msg: string) => void;
  onMapEngineChange?: () => void;
  navInfo?: {
    cursor: { lat: string; lon: string } | null;
    pos: { lat: string; lon: string } | null;
    posValid?: boolean;
    linked?: boolean;
    hdg: string;
    hdgMagnetic?: string;
    cog: string;
    sog: string;
    depth?: string;
    ageLabel?: string;
  };
  uiPrefs: UiPrefs;
  onThemeChange: (theme: UiPrefs["theme"]) => void;
  onTextChange: (textScale: number) => void;
  radarStatus?: {
    channel: "A" | "B";
    state: string;
    rangeM: number | null;
    gain: number | null;
    gainAuto?: number | null;
    sea: number | null;
    rain: number | null;
    mode: number | null;
    interference?: number | null;
    expansion?: number | null;
    noise?: number | null;
    doppler?: number | null;
    controllerFresh?: boolean;
    tracks?: Array<{ number: string; distanceNm: number | null; bearingDeg: number | null; status: string }>;
  } | null;
}) {
  const [tab, setTab] = useState<SettingsTab>("seyir");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("80");
  const [user, setUser] = useState("admin");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoverHit[] | null>(null);
  const [selectedHit, setSelectedHit] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [mapCatalog, setMapCatalog] = useState<Awaited<
    ReturnType<NonNullable<Window["irbis"]>["getMapCatalog"]>
  > | null>(null);
  const [mapBusy, setMapBusy] = useState(false);
  const [gainDraft, setGainDraft] = useState(radarStatus?.gain ?? 0);
  const [gainAsked, setGainAsked] = useState<number | null>(null);
  const [rangeAsked, setRangeAsked] = useState<number | null>(null);
  const [pickedSlot, setPickedSlot] = useState(0);

  const refreshCatalog = () => {
    void getMapCatalog()
      .then((c) => setMapCatalog(c as typeof mapCatalog))
      .catch(() => setMapCatalog(null));
  };

  useEffect(() => {
    refreshCatalog();
  }, []);

  useEffect(() => {
    if (radarStatus?.gain != null) setGainDraft(radarStatus.gain);
    if (gainAsked != null && radarStatus?.gain === gainAsked) setGainAsked(null);
    if (rangeAsked != null && radarStatus?.rangeM != null && Math.abs(radarStatus.rangeM - rangeAsked) < 1.5) {
      setRangeAsked(null);
    }
  }, [radarStatus?.gain, radarStatus?.rangeM, gainAsked, rangeAsked]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pickEngine = (engine: MapEngine) => {
    setMapBusy(true);
    void setMapEngine(engine)
      .then(() => {
        onNote(engine === "nautilus" ? "Harita · Nautilus ENC" : "Harita · Navionics");
        refreshCatalog();
        onMapEngineChange?.();
      })
      .catch((e: { message?: string }) => onNote(String(e?.message || e)))
      .finally(() => setMapBusy(false));
  };

  const pickCell = (cellId: string) => {
    setMapBusy(true);
    void setNautilusCell(cellId)
      .then(() => setMapEngine("nautilus"))
      .then(() => {
        onNote(`Nautilus hücre · ${cellId}`);
        refreshCatalog();
        onMapEngineChange?.();
      })
      .catch((e: { message?: string }) => onNote(String(e?.message || e)))
      .finally(() => setMapBusy(false));
  };

  const setLayout = (layout: CamLayout) => onCamLayoutChange({ ...camLayout, layout });

  const assignSlot = (index: number, cameraId: string | null, stream: CamSlot["stream"] = "visible") => {
    const slots = camLayout.slots.map((s, i) =>
      i === index ? { ...s, cameraId, stream: cameraId ? stream : "visible" } : s,
    ) as CamLayoutState["slots"];
    onCamLayoutChange({ ...camLayout, slots, focus: index });
  };

  const setSlotStream = (index: number, stream: CamSlot["stream"]) => {
    const slots = camLayout.slots.map((s, i) => (i === index ? { ...s, stream } : s)) as CamLayoutState["slots"];
    onCamLayoutChange({ ...camLayout, slots, focus: index });
  };

  const runDiscover = () => {
    setDiscovering(true);
    setDiscovered(null);
    setSelectedHit(null);
    void cams
      .discover()
      .then((list) => {
        const hits: DiscoverHit[] = (list ?? [])
          .filter((d) => d?.hostname)
          .map((d) => ({
            hostname: d.hostname,
            port: Number(d.port) || 80,
            name: d.name || d.hostname,
          }));
        setDiscovered(hits);
        onNote(hits.length ? `ONVIF keşif · ${hits.length} cihaz` : "ONVIF keşif · cihaz yok");
      })
      .catch((e: { message?: string }) => {
        setDiscovered([]);
        onNote(String(e?.message || e));
      })
      .finally(() => setDiscovering(false));
  };

  const pickHit = (hit: DiscoverHit) => {
    setSelectedHit(`${hit.hostname}:${hit.port}`);
    setHost(hit.hostname);
    setPort(String(hit.port || 80));
    setAddOpen(true);
  };

  return (
    <aside className="side-panel side-panel-bridge side-panel-slim settings-panel" aria-label="Ayarlar">
      <div className="bridge-head settings-head-compact">
        <div className="bridge-brand">
          <div>
            <div className="bridge-kicker">IRBIS</div>
            <div className="bridge-title">Ayarlar</div>
          </div>
        </div>
        <button type="button" className="bridge-x settings-close" aria-label="Ayarları kapat" onClick={onClose}>
          ×
        </button>
      </div>

      <nav className="settings-tabs" aria-label="Ayar kategorileri">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`settings-tab${tab === t.id ? " active" : ""}`}
            aria-pressed={tab === t.id}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className="bridge-body settings-body">
        {tab === "seyir" ? (
          <div className="settings-pane settings-cam">
            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="pin" />
                  Tekne Konumu
                </span>
                <em className={`set-pill${navInfo?.posValid ? " ok" : navInfo?.linked ? " warn" : ""}`}>
                  {navInfo?.posValid ? "GNSS geçerli" : navInfo?.linked ? "GNSS eski" : "Bağlantı yok"}
                </em>
              </header>
              <SetRows
                rows={[
                  { label: "Enlem", value: navInfo?.pos?.lat ?? "—" },
                  { label: "Boylam", value: navInfo?.pos?.lon ?? "—" },
                ]}
              />
            </section>

            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="compass" />
                  Seyir Bilgileri
                </span>
              </header>
              <SetRows
                rows={[
                  { label: "Pruva (HDG)", value: navInfo?.hdg ?? "—" },
                  { label: "Hız (SOG)", value: navInfo?.sog ?? "—" },
                  { label: "Rota (COG)", value: navInfo?.cog ?? "—" },
                  { label: "Derinlik", value: navInfo?.depth ?? "—" },
                ]}
              />
            </section>

            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="cursor" />
                  İmleç Konumu
                </span>
              </header>
              <SetRows
                rows={[
                  { label: "Enlem", value: navInfo?.cursor?.lat ?? "—" },
                  { label: "Boylam", value: navInfo?.cursor?.lon ?? "—" },
                ]}
              />
            </section>

            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="signal" />
                  Veri Kaynağı
                </span>
                <em className={`set-pill${navInfo?.linked ? " ok" : ""}`}>{navInfo?.linked ? "Bağlı" : "Bağlantı yok"}</em>
              </header>
              <SetRows
                rows={[
                  { label: "Kaynak", value: navInfo?.linked ? "NSS / MPU" : "—" },
                  { label: "Manyetik pruva", value: navInfo?.hdgMagnetic ?? "—" },
                  { label: "Fix türü", value: "—" },
                  { label: "Uydu sayısı", value: "—" },
                  { label: "Son ölçüm", value: navInfo?.ageLabel ?? "—" },
                ]}
              />
            </section>

            {SHOW_NAUTILUS_ENC ? (
              <>
                <section className="settings-card settings-card-tight">
                  <div className="settings-card-head">
                    <span>Harita kaynağı</span>
                    <em>{mapBusy ? "…" : mapCatalog?.engine ?? "—"}</em>
                  </div>
                  <div className="map-engine-picks">
                    {(mapCatalog?.sources ?? [
                      { id: "navionics", label: "IRBIS base harita", available: false, detail: "yükleniyor" },
                      { id: "nautilus", label: "Nautilus ENC", available: false, detail: "yükleniyor" },
                    ]).map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        className={`map-engine-pick${mapCatalog?.engine === src.id ? " active" : ""}`}
                        disabled={!src.available || mapBusy}
                        onClick={() => pickEngine(src.id as MapEngine)}
                        aria-pressed={mapCatalog?.engine === src.id}
                      >
                        <strong>{src.label}</strong>
                        <small>{src.detail}</small>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="settings-card settings-card-tight">
                  <div className="settings-card-head">
                    <span>Nautilus ENC listesi</span>
                    <em>{mapCatalog?.nautilusCells?.length ?? 0}</em>
                  </div>
                  {(mapCatalog?.nautilusCells?.length ?? 0) === 0 ? (
                    <p className="settings-muted tight">SDK testdata hücre yok / bridge kapalı.</p>
                  ) : (
                    <ul className="map-cell-list">
                      {mapCatalog!.nautilusCells.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            className={`map-cell-row${mapCatalog?.nautilusCellId === c.id ? " active" : ""}`}
                            disabled={mapBusy}
                            onClick={() => pickCell(c.id)}
                          >
                            <strong>{c.id}</strong>
                            <small>{c.source}</small>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    className="settings-btn ghost settings-btn-block"
                    disabled={mapBusy}
                    onClick={() => {
                      setMapBusy(true);
                      void nautilusRescan()
                        .then(() => {
                          refreshCatalog();
                          onNote("Nautilus hücreler tarandı");
                        })
                        .catch((e: { message?: string }) => onNote(String(e?.message || e)))
                        .finally(() => setMapBusy(false));
                    }}
                  >
                    ENC listesini yenile
                  </button>
                </section>
              </>
            ) : null}

          </div>
        ) : null}

        {tab === "kamera" ? (
          <div className="settings-pane settings-cam">
            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="layout" />
                  Ekran Düzeni
                </span>
              </header>
              <div className="set-layout-picks">
                {([1, 2, 4] as CamLayout[]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`set-layout-pick${camLayout.layout === n ? " active" : ""}`}
                    onClick={() => setLayout(n)}
                    aria-pressed={camLayout.layout === n}
                  >
                    <span className={`set-layout-glyph g${n}`} aria-hidden />
                    <strong>{n === 1 ? "Tek" : n === 2 ? "İkili" : "Dörtlü"}</strong>
                  </button>
                ))}
              </div>
            </section>

            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="layers" />
                  Kanallar
                </span>
              </header>
              <div className="set-channels">
                {camLayout.slots.slice(0, camLayout.layout).map((slot, i) => {
                  const cam = cams.cameras.find((c) => c.id === slot.cameraId);
                  return (
                    <ChannelDrop
                      key={i}
                      index={i}
                      slot={slot}
                      name={cam?.name}
                      hasThermal={!!cam?.streams.thermal}
                      selected={pickedSlot === i}
                      onSelect={() => setPickedSlot(i)}
                      onClear={() => assignSlot(i, null)}
                      onDropCam={(id) => assignSlot(i, id)}
                      onStream={(stream) => setSlotStream(i, stream)}
                    />
                  );
                })}
              </div>
            </section>

            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="video" />
                  Kamera Havuzu
                </span>
                {cams.cameras.some((c) => c.status === "online") ? <em className="set-pill ok">Bağlı</em> : null}
              </header>
              {cams.cameras.length === 0 ? (
                <p className="set-empty">Henüz kamera yok. Aşağıdan ekle.</p>
              ) : (
                <div className="set-pool">
                  {cams.cameras.map((c) => (
                    <div key={c.id} className="set-pool-row">
                      <button
                        type="button"
                        className="set-pool-id"
                        draggable
                        title="Seçili kanala ata veya sürükle"
                        onClick={() => assignSlot(pickedSlot, c.id, "visible")}
                        onDragStart={(e) => {
                          e.dataTransfer.setData(CAM_DRAG_MIME, c.id);
                          e.dataTransfer.setData("text/plain", c.id);
                          e.dataTransfer.effectAllowed = "copy";
                        }}
                      >
                        <strong>{c.name}</strong>
                        <small>{c.host}</small>
                      </button>
                      <button
                        type="button"
                        className="set-icon-btn danger"
                        title="Kamerayı sil"
                        aria-label={`Kamerayı sil · ${c.name}`}
                        onClick={() => void cams.remove(c.id).then(() => onNote(`Silindi · ${c.name}`))}
                      >
                        <SetIcon name="trash" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="net" />
                  ONVIF Ekle
                </span>
              </header>
              <div className="set-onvif-actions">
                <button type="button" className="set-btn primary" disabled={discovering || busy} onClick={runDiscover}>
                  {discovering ? "Aranıyor…" : "Ağda keşfet"}
                </button>
                <button
                  type="button"
                  className={`set-btn${addOpen ? " active" : ""}`}
                  aria-pressed={addOpen}
                  onClick={() => setAddOpen((v) => !v)}
                >
                  Manuel ekle
                </button>
              </div>

              {discovering ? (
                <div className="settings-discover-status" role="status">
                  <span className="settings-spinner" aria-hidden />
                  <div>
                    <strong>Aranıyor</strong>
                    <small>ONVIF cihazlar taranıyor…</small>
                  </div>
                </div>
              ) : null}

              {!discovering && discovered !== null ? (
                <div className="settings-discover-results">
                  <div className="set-subhead">
                    <span>Bulunan</span>
                    <em>{discovered.length}</em>
                  </div>
                  {discovered.length === 0 ? (
                    <p className="set-empty">Cihaz yok. IP’yi elle gir.</p>
                  ) : (
                    <ul className="settings-discover-list">
                      {discovered.map((hit) => {
                        const key = `${hit.hostname}:${hit.port}`;
                        return (
                          <li key={key}>
                            <button
                              type="button"
                              className={`settings-cam-row${selectedHit === key ? " active" : ""}`}
                              onClick={() => pickHit(hit)}
                            >
                              <span className="settings-cam-name">{hit.name || hit.hostname}</span>
                              <small>
                                {hit.hostname}:{hit.port}
                              </small>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : null}

              {addOpen ? (
                <div className="settings-add-block">
                  <div className="settings-fields-grid">
                    <label className="settings-field">
                      <span className="settings-field-label">Host</span>
                      <input value={host} onChange={(e) => setHost(e.target.value)} placeholder="192.168.1.64" />
                    </label>
                    <label className="settings-field">
                      <span className="settings-field-label">Port</span>
                      <input
                        value={port}
                        onChange={(e) => setPort(e.target.value.replace(/[^\d]/g, ""))}
                        placeholder="80"
                      />
                    </label>
                    <label className="settings-field">
                      <span className="settings-field-label">Kullanıcı</span>
                      <input value={user} onChange={(e) => setUser(e.target.value)} />
                    </label>
                    <label className="settings-field">
                      <span className="settings-field-label">Şifre</span>
                      <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} />
                    </label>
                  </div>
                  <button
                    type="button"
                    className="settings-btn primary settings-btn-block"
                    disabled={busy || discovering || !host.trim()}
                    onClick={() => {
                      setBusy(true);
                      void cams
                        .add({ host: host.trim(), port: Number(port) || 80, username: user, password: pass })
                        .then((r) => {
                          if (!r || !("cameras" in r)) {
                            onNote("Kamera eklenemedi");
                            return;
                          }
                          onNote(`Eklendi · ${r.count ?? "?"} kamera`);
                          setPass("");
                          const id = r.cameras?.find((c) => c.host === host.trim())?.id;
                          if (id) {
                            const empty = camLayout.slots.findIndex((s) => !s.cameraId);
                            if (empty >= 0 && empty < camLayout.layout) assignSlot(empty, id);
                          }
                        })
                        .catch((e: { message?: string }) => {
                          const raw = String(e?.message || e).replace(/^Error invoking remote method '[^']+':\s*/i, "");
                          if (/NotAuthorized|401|Unauthorized/i.test(raw)) onNote("Kamera kullanıcı adı veya şifresi yanlış");
                          else if (/ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|timeout/i.test(raw)) onNote("Kameraya ulaşılamadı. IP adresini kontrol et");
                          else if (/SOAP|ONVIF/i.test(raw)) onNote("Bu adres doğru kamera değil veya ONVIF yanıtı vermedi");
                          else onNote(raw || "Kamera eklenemedi");
                        })
                        .finally(() => setBusy(false));
                    }}
                  >
                    {busy ? "Ekleniyor…" : "Kamerayı kaydet"}
                  </button>
                </div>
              ) : null}
            </section>
          </div>
        ) : null}

        {tab === "radar" ? (
          <div className="settings-pane settings-cam">
            <div className="set-radar-status">
              <strong>Radar {radarStatus?.channel ?? "—"}</strong>
              <em className={`set-pill${radarStatus?.state === "transmit" ? " ok" : radarStatus?.state === "standby" || radarStatus?.state === "warming" ? " warn" : ""}`}>
                {radarStatus?.state === "standby"
                  ? "Beklemede"
                  : radarStatus?.state === "transmit"
                    ? "Yayında"
                    : radarStatus?.state === "warming"
                      ? "Isınıyor"
                      : "Rapor yok"}
              </em>
            </div>

            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="radar" />
                  Ayarlar
                </span>
              </header>
              <div className="set-ctrl-list">
                <div className="set-ctrl-row">
                  <span>Menzil</span>
                  <div className="set-stepper">
                    <button
                      type="button"
                      aria-label="Menzili azalt"
                      onClick={() => {
                        const metres = nextHaloRange(radarStatus?.rangeM, -1);
                        setRangeAsked(metres);
                        void window.irbis?.radarSetting?.("range", metres).then((result) => {
                          onNote(result?.ok ? `Radar menzil ${formatRadarRange(metres)} istendi` : result?.error || "Menzil gönderilemedi");
                        });
                      }}
                    >
                      −
                    </button>
                    <strong>{formatRadarRange(rangeAsked ?? radarStatus?.rangeM)}</strong>
                    <button
                      type="button"
                      aria-label="Menzili artır"
                      onClick={() => {
                        const metres = nextHaloRange(radarStatus?.rangeM, 1);
                        setRangeAsked(metres);
                        void window.irbis?.radarSetting?.("range", metres).then((result) => {
                          onNote(result?.ok ? `Radar menzil ${formatRadarRange(metres)} istendi` : result?.error || "Menzil gönderilemedi");
                        });
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="set-ctrl-row">
                  <span>Mod</span>
                  <strong className="set-ctrl-read">{radarStatus?.mode != null ? String(radarStatus.mode) : "—"}</strong>
                </div>
                <div className="set-ctrl-row">
                  <span>Kazanç</span>
                  <div className="set-seg set-seg-inline">
                    <button
                      type="button"
                      className={radarStatus?.gainAuto ? "active" : ""}
                      aria-pressed={!!radarStatus?.gainAuto}
                      onClick={() => {
                        void window.irbis?.radarSetting?.("gain_auto").then((result) => {
                          onNote(result?.ok ? "Radar kazanç otomatik istendi" : result?.error || "Kazanç gönderilemedi");
                        });
                      }}
                    >
                      Otomatik
                    </button>
                    <button
                      type="button"
                      className={!radarStatus?.gainAuto ? "active" : ""}
                      aria-pressed={!radarStatus?.gainAuto}
                      onClick={() => {
                        setGainAsked(gainDraft);
                        void window.irbis?.radarSetting?.("gain", gainDraft).then((result) => {
                          onNote(result?.ok ? `Radar kazanç ${rawToPct(gainDraft)}% istendi` : result?.error || "Kazanç gönderilemedi");
                        });
                      }}
                    >
                      Manuel
                    </button>
                  </div>
                </div>
                <div className="set-ctrl-row set-ctrl-row-stack">
                  <span>Seviye</span>
                  <div className="set-level">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      disabled={!!radarStatus?.gainAuto}
                      value={rawToPct(gainDraft)}
                      aria-label="Kazanç seviyesi"
                      onChange={(e) => setGainDraft(pctToRaw(Number(e.target.value)))}
                      onPointerUp={() => {
                        if (radarStatus?.gainAuto) return;
                        setGainAsked(gainDraft);
                        void window.irbis?.radarSetting?.("gain", gainDraft).then((result) => {
                          onNote(result?.ok ? `Radar kazanç ${rawToPct(gainDraft)}% istendi` : result?.error || "Kazanç gönderilemedi");
                        });
                      }}
                    />
                    <strong>{radarStatus?.gain != null ? `${rawToPct(radarStatus.gain)}%` : "—"}</strong>
                  </div>
                </div>
              </div>
            </section>

            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="tune" />
                  Gelişmiş Ayarlar
                </span>
              </header>
              <div className="set-ctrl-list">
                <div className="set-ctrl-row">
                  <span>Deniz filtresi</span>
                  <strong className="set-ctrl-read">{radarStatus?.sea != null ? `${rawToPct(radarStatus.sea)}%` : "—"}</strong>
                </div>
                <div className="set-ctrl-row">
                  <span>Yağış filtresi</span>
                  <div className="set-ctrl-actions">
                    <strong className="set-ctrl-read">{radarStatus?.rain != null ? `${rawToPct(radarStatus.rain)}%` : "—"}</strong>
                    <button
                      type="button"
                      className="set-mini-btn"
                      onClick={() => {
                        void window.irbis?.radarSetting?.("rain_0").then((result) => {
                          onNote(result?.ok ? "Yağış filtresi kapalı istendi" : result?.error || "Yağış komutu gönderilemedi");
                        });
                      }}
                    >
                      Kapat
                    </button>
                  </div>
                </div>
                <div className="set-ctrl-row">
                  <span>Gürültü azalt</span>
                  <div className="set-ctrl-actions">
                    <strong className="set-ctrl-read">{radarStatus?.noise != null ? String(radarStatus.noise) : "—"}</strong>
                    <button
                      type="button"
                      className="set-mini-btn"
                      onClick={() => {
                        void window.irbis?.radarSetting?.("noise_0").then((result) => {
                          onNote(result?.ok ? "Gürültü azaltma kapalı istendi" : result?.error || "Gürültü komutu gönderilemedi");
                        });
                      }}
                    >
                      Kapat
                    </button>
                  </div>
                </div>
                <div className="set-ctrl-row">
                  <span>Hedef genişlet</span>
                  <div className="set-ctrl-actions">
                    <strong className="set-ctrl-read">{radarStatus?.expansion != null ? String(radarStatus.expansion) : "—"}</strong>
                    <button
                      type="button"
                      className="set-mini-btn"
                      onClick={() => {
                        void window.irbis?.radarSetting?.("expansion_0").then((result) => {
                          onNote(result?.ok ? "Hedef genişletme kapalı istendi" : result?.error || "Genişletme komutu gönderilemedi");
                        });
                      }}
                    >
                      Kapat
                    </button>
                  </div>
                </div>
                <div className="set-ctrl-row">
                  <span>Girişim bastır</span>
                  <div className="set-ctrl-actions">
                    <strong className="set-ctrl-read">{radarStatus?.interference != null ? String(radarStatus.interference) : "—"}</strong>
                    <button
                      type="button"
                      className="set-mini-btn"
                      onClick={() => {
                        void window.irbis?.radarSetting?.("interference_0").then((result) => {
                          onNote(result?.ok ? "Girişim bastırma kapalı istendi" : result?.error || "Girişim komutu gönderilemedi");
                        });
                      }}
                    >
                      Kapat
                    </button>
                  </div>
                </div>
                <div className="set-ctrl-row">
                  <span>Doppler</span>
                  <div className="set-ctrl-actions">
                    <strong className="set-ctrl-read">{radarStatus?.doppler != null ? String(radarStatus.doppler) : "—"}</strong>
                    <button
                      type="button"
                      className="set-mini-btn"
                      onClick={() => {
                        void window.irbis?.radarSetting?.("doppler_0").then((result) => {
                          onNote(result?.ok ? "Doppler kapalı istendi" : result?.error || "Doppler komutu gönderilemedi");
                        });
                      }}
                    >
                      Kapat
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        ) : null}

        {tab === "genel" ? (
          <div className="settings-pane settings-cam">
            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="sun" />
                  Tema
                </span>
              </header>
              <div className="set-theme-picks">
                <button
                  type="button"
                  className={`set-theme-pick${uiPrefs.theme === "light" ? " active" : ""}`}
                  aria-pressed={uiPrefs.theme === "light"}
                  onClick={() => onThemeChange("light")}
                >
                  <span className="set-theme-preview light" aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="set-theme-label">
                    <SetIcon name="sun" />
                    Açık
                  </span>
                </button>
                <button
                  type="button"
                  className={`set-theme-pick${uiPrefs.theme === "dark" ? " active" : ""}`}
                  aria-pressed={uiPrefs.theme === "dark"}
                  onClick={() => onThemeChange("dark")}
                >
                  <span className="set-theme-preview dark" aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="set-theme-label">
                    <SetIcon name="moon" />
                    Koyu
                  </span>
                </button>
              </div>
            </section>
            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="text" />
                  Seyir Yazı Boyutu
                </span>
                <em className="set-scale-value">{uiPrefs.textScale}%</em>
              </header>
              <div className="set-text-bar">
                <span aria-hidden>A</span>
                <input
                  type="range"
                  min={TEXT_SCALE_MIN}
                  max={TEXT_SCALE_MAX}
                  step={TEXT_SCALE_STEP}
                  value={uiPrefs.textScale}
                  aria-label="Seyir yazı boyutu"
                  onChange={(e) => onTextChange(Number(e.target.value))}
                />
                <span className="lg" aria-hidden>
                  A
                </span>
              </div>
              <div className="set-text-preview">
                <span>Pruva (HDG)</span>
                <strong style={{ fontSize: `${Math.round(22 * (uiPrefs.textScale / 100))}px` }}>{navInfo?.hdg ?? "—"}</strong>
              </div>
            </section>
            <section className="set-card">
              <header className="set-card-head">
                <span className="set-card-title">
                  <SetIcon name="pulse" />
                  Tanılama
                </span>
              </header>
              <dl className="set-rows">
                <div>
                  <dt>Veri kaynağı</dt>
                  <dd>{navInfo?.linked ? "NSS / MPU" : "—"}</dd>
                </div>
                <div>
                  <dt>NMEA 0183</dt>
                  <dd>
                    <em className={`set-pill${navInfo?.linked ? " ok" : ""}`}>{navInfo?.linked ? "Bağlı" : "Yok"}</em>
                  </dd>
                </div>
                <div>
                  <dt>Radar {radarStatus?.channel ?? ""}</dt>
                  <dd>
                    <em className={`set-pill${radarStatus?.state === "transmit" ? " ok" : radarStatus?.state === "standby" ? " warn" : ""}`}>
                      {radarStatus?.state === "standby" ? "Beklemede" : radarStatus?.state === "transmit" ? "Yayında" : radarStatus?.state === "warming" ? "Isınıyor" : "Yok"}
                    </em>
                  </dd>
                </div>
                <div>
                  <dt>Kamera</dt>
                  <dd>
                    <em className={`set-pill${cams.cameras.some((c) => c.status === "online") ? " ok" : ""}`}>
                      {cams.cameras.some((c) => c.status === "online") ? "Bağlı" : cams.count ? "Bekliyor" : "Yok"}
                    </em>
                  </dd>
                </div>
                <div>
                  <dt>Son ölçüm</dt>
                  <dd>{navInfo?.ageLabel ?? "—"}</dd>
                </div>
              </dl>
            </section>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

function rawToPct(raw: number): number {
  return Math.round((Math.max(0, Math.min(255, raw)) / 255) * 100);
}

function pctToRaw(pct: number): number {
  return Math.round((Math.max(0, Math.min(100, pct)) / 100) * 255);
}

function ChannelDrop({
  index,
  slot,
  name,
  hasThermal,
  selected,
  onSelect,
  onClear,
  onDropCam,
  onStream,
}: {
  index: number;
  slot: CamSlot;
  name?: string;
  hasThermal?: boolean;
  selected?: boolean;
  onSelect: () => void;
  onClear: () => void;
  onDropCam: (id: string) => void;
  onStream: (stream: CamSlot["stream"]) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <div
      className={`set-channel${slot.cameraId ? " filled" : ""}${over ? " over" : ""}${selected ? " selected" : ""}`}
      tabIndex={0}
      role="button"
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const id = e.dataTransfer.getData(CAM_DRAG_MIME) || e.dataTransfer.getData("text/plain");
        if (id) onDropCam(id);
      }}
    >
      <div className="set-channel-top">
        <span className="set-channel-idx">CH {index + 1}</span>
        <strong>{slot.cameraId ? name || slot.cameraId : "Boş kanal"}</strong>
        {slot.cameraId ? (
          <button
            type="button"
            className="set-channel-x"
            onClick={(e) => {
              e.stopPropagation();
              onClear();
            }}
          >
            Çıkar
          </button>
        ) : null}
      </div>
      {slot.cameraId ? (
        <div className="set-seg" role="group" aria-label={`CH ${index + 1} kanal`}>
          <button
            type="button"
            className={slot.stream !== "thermal" ? "active" : ""}
            aria-pressed={slot.stream !== "thermal"}
            onClick={(e) => {
              e.stopPropagation();
              onStream("visible");
            }}
          >
            Görünür
          </button>
          <button
            type="button"
            className={slot.stream === "thermal" ? "active" : ""}
            aria-pressed={slot.stream === "thermal"}
            disabled={!hasThermal}
            onClick={(e) => {
              e.stopPropagation();
              onStream("thermal");
            }}
          >
            Termal
          </button>
        </div>
      ) : (
        <span className="set-channel-hint">Kamerayı buraya bırak</span>
      )}
    </div>
  );
}
