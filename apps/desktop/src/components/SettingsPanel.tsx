import { useEffect, useState } from "react";
import type { useCameras } from "../hooks/useCameras";
import type { CamLayout, CamLayoutState, CamSlot } from "../camera/cameraLayout";
import { CAM_DRAG_MIME } from "../camera/cameraLayout";
import { SHOW_NAUTILUS_ENC } from "../runtime/versionFlags";
import { CamDragChip } from "./CameraWall";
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
  { id: "kamera", label: "Kamera" },
  { id: "radar", label: "Radar" },
  { id: "genel", label: "Genel" },
];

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
    hdg: string;
    cog: string;
    sog: string;
  };
  radarStatus?: {
    channel: "A" | "B";
    state: string;
    rangeM: number | null;
    gain: number | null;
    gainAuto?: number | null;
    sea: number | null;
    rain: number | null;
    mode: number | null;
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
  }, [radarStatus?.gain]);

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

  const assignSlot = (index: number, cameraId: string | null) => {
    const slots = camLayout.slots.map((s, i) =>
      i === index ? { ...s, cameraId } : s,
    ) as CamLayoutState["slots"];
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
        <button type="button" className="bridge-x" aria-label="Ayarları kapat" onClick={onClose}>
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
            <section className="settings-card settings-card-tight">
              <div className="settings-card-head">
                <span>Seyir</span>
              </div>
              <dl className="settings-nav-table">
                <div>
                  <dt>İmleç</dt>
                  <dd>{navInfo?.cursor ? `${navInfo.cursor.lat}  ${navInfo.cursor.lon}` : "—"}</dd>
                </div>
                <div>
                  <dt>POS</dt>
                  <dd>{navInfo?.pos ? `${navInfo.pos.lat}  ${navInfo.pos.lon}` : "—"}</dd>
                </div>
                <div>
                  <dt>HDG</dt>
                  <dd>{navInfo?.hdg ?? "—"}</dd>
                </div>
                <div>
                  <dt>COG</dt>
                  <dd>{navInfo?.cog ?? "—"}</dd>
                </div>
                <div>
                  <dt>SOG</dt>
                  <dd>{navInfo?.sog ?? "—"}</dd>
                </div>
              </dl>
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

            <section className="settings-card settings-card-tight">
              <div className="settings-card-head">
                <span>IRBIS base harita</span>
                <em>~{mapCatalog?.navionics?.cache?.count ?? "?"} karo</em>
              </div>
            </section>
          </div>
        ) : null}

        {tab === "kamera" ? (
          <div className="settings-pane settings-cam">
            <section className="settings-card settings-card-tight">
              <div className="settings-card-head">
                <span>Ekran düzeni</span>
                <em>max 4</em>
              </div>
              <div className="cam-layout-picks">
                {([1, 2, 4] as CamLayout[]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`cam-layout-pick${camLayout.layout === n ? " active" : ""}`}
                    onClick={() => setLayout(n)}
                    aria-pressed={camLayout.layout === n}
                  >
                    <span className={`cam-layout-glyph g${n}`} aria-hidden />
                    <strong>{n}</strong>
                    <small>{n === 1 ? "tek" : n === 2 ? "2 kanal" : "ızgara"}</small>
                  </button>
                ))}
              </div>
              <p className="settings-muted tight">
                PiP: 1 kanal · Split: 2 alt alta · Tam kamera: 2 yan yana · 4: ızgara
              </p>
            </section>

            <section className="settings-card settings-card-tight">
              <div className="settings-card-head">
                <span>Kanallar</span>
                <em>sürükle → bırak</em>
              </div>
              <div className={`settings-channel-matrix layout-${camLayout.layout}`}>
                {camLayout.slots.slice(0, camLayout.layout).map((slot, i) => (
                  <ChannelDrop
                    key={i}
                    index={i}
                    slot={slot}
                    name={cams.cameras.find((c) => c.id === slot.cameraId)?.name}
                    onClear={() => assignSlot(i, null)}
                    onDropCam={(id) => assignSlot(i, id)}
                  />
                ))}
              </div>
            </section>

            <section className="settings-card settings-card-tight">
              <div className="settings-card-head">
                <span>Kamera havuzu</span>
                <em>{cams.count}</em>
              </div>
              {cams.cameras.length === 0 ? (
                <p className="settings-muted tight">Henüz kamera yok — aşağıdan ekle.</p>
              ) : (
                <div className="cam-pool">
                  {cams.cameras.map((c) => (
                    <div key={c.id} className="cam-pool-row">
                      <CamDragChip id={c.id} name={c.name} host={c.host} />
                      <button
                        type="button"
                        className="settings-cam-del sm"
                        title="Kaldır"
                        onClick={() => void cams.remove(c.id).then(() => onNote(`Silindi · ${c.name}`))}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="settings-card settings-card-tight">
              <button
                type="button"
                className="settings-disclosure"
                aria-expanded={addOpen}
                onClick={() => setAddOpen((v) => !v)}
              >
                <span>ONVIF ekle</span>
                <em>{addOpen ? "−" : "+"}</em>
              </button>

              {addOpen ? (
                <div className="settings-add-block">
                  <button
                    type="button"
                    className="settings-btn ghost settings-btn-block"
                    disabled={discovering || busy}
                    onClick={runDiscover}
                  >
                    {discovering ? "Aranıyor…" : "Ağda keşfet"}
                  </button>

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
                      <div className="settings-card-head settings-card-head-sub">
                        <span>Bulunan</span>
                        <em>{discovered.length}</em>
                      </div>
                      {discovered.length === 0 ? (
                        <p className="settings-muted tight">Cihaz yok — IP elle gir.</p>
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
                          onNote(`Eklendi · ${r?.count ?? "?"} kamera`);
                          setPass("");
                          const id = r?.cameras?.find((c) => c.host === host.trim())?.id;
                          if (id) {
                            const empty = camLayout.slots.findIndex((s) => !s.cameraId);
                            if (empty >= 0 && empty < camLayout.layout) assignSlot(empty, id);
                          }
                        })
                        .catch((e: { message?: string }) => onNote(String(e?.message || e)))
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
            <section className="settings-card settings-card-tight">
              <div className="settings-card-head">
                <strong>Radar {radarStatus?.channel ?? "—"}</strong>
              </div>
              <p className="settings-muted tight">
                {radarStatus?.state ?? "rapor yok"}
                {radarStatus?.rangeM != null ? ` · ${Math.round(radarStatus.rangeM)} m` : ""}
                {radarStatus?.controllerFresh ? " · kontrolcü var" : " · kontrolcü yok"}
              </p>
              <p className="settings-muted tight">
                Gain {radarStatus?.gain ?? "—"}
                {radarStatus?.gainAuto ? " · oto" : ""} · Sea {radarStatus?.sea ?? "—"} · Rain {radarStatus?.rain ?? "—"} · Mod {radarStatus?.mode ?? "—"}
              </p>
              <label className="settings-gain">
                <span>Gain {gainDraft}</span>
                <input
                  type="range"
                  min={0}
                  max={255}
                  step={1}
                  value={gainDraft}
                  onChange={(e) => setGainDraft(Number(e.target.value))}
                  onPointerUp={() => {
                    void window.irbis?.radarSetting?.("gain", gainDraft).then((result) => {
                      onNote(result?.ok ? `Radar gain ${gainDraft} istendi` : result?.error || "Gain gönderilemedi");
                    });
                  }}
                />
              </label>
              <p className="settings-muted tight">İz {radarStatus?.tracks?.length ?? 0}</p>
              <p className="settings-muted tight">Menzil kademeleri 50 m ile 48 NM arasındadır.</p>
              <div className="settings-card-head">
                {[50, 75, 100].map((metres) => (
                  <button
                    key={metres}
                    type="button"
                    className="settings-btn ghost"
                    onClick={() => {
                      void window.irbis?.radarSetting?.("range", metres).then((result) => {
                        onNote(result?.ok ? `Radar menzil ${metres} m istendi` : result?.error || "Menzil gönderilemedi");
                      });
                    }}
                  >
                    {metres} m
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="settings-btn ghost settings-btn-block"
                onClick={() => {
                  void window.irbis?.radarSetting?.("gain_auto").then((result) => {
                    onNote(result?.ok ? "Radar gain auto istendi" : result?.error || "Gain gönderilemedi");
                  });
                }}
              >
                Gain auto
              </button>
            </section>
          </div>
        ) : null}

        {tab === "genel" ? (
          <div className="settings-pane settings-pane-empty">
            <p className="settings-empty-title">Genel</p>
            <p className="settings-empty-hint">Tema, dil ve sistem tercihleri burada olacak.</p>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

function ChannelDrop({
  index,
  slot,
  name,
  onClear,
  onDropCam,
}: {
  index: number;
  slot: CamSlot;
  name?: string;
  onClear: () => void;
  onDropCam: (id: string) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <div
      className={`settings-channel-slot${slot.cameraId ? " filled" : ""}${over ? " over" : ""}`}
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
      <span className="settings-channel-idx">CH{index + 1}</span>
      {slot.cameraId ? (
        <>
          <strong>{name || slot.cameraId}</strong>
          <button type="button" className="settings-channel-x" onClick={onClear} aria-label="Temizle">
            ×
          </button>
        </>
      ) : (
        <span className="settings-channel-hint">Bırak</span>
      )}
    </div>
  );
}
