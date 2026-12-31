import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChartMap, type ChartFeatureHit } from "./chart/ChartMap";
import { storeScheme, type ChartScheme } from "./chart/scheme";
import { useOwnShip } from "./hooks/useOwnShip";
import { useRadar } from "./hooks/useRadar";
import { useAis, type AisTarget } from "./hooks/useAis";
import { useCameras } from "./hooks/useCameras";
import type { MobPoint } from "./nav/types";
import emblemUrl from "./assets/brand/irbis-emblem.png";
import { CommandBar } from "./components/CommandBar";
import { MarineTopbar, formatCoordParts } from "./components/MarineTopbar";
import { SettingsPanel } from "./components/SettingsPanel";
import { TargetInfoPanel } from "./components/TargetInfoPanel";
import { formatRadarRange, nextHaloRange } from "./radar/haloRanges";
import { CameraWall } from "./components/CameraWall";
import { NautilusViewport } from "./components/NautilusViewport";
import { PtzPad, type PtzDir } from "./components/PtzPad";
import { loadCamLayout, saveCamLayout, type CamLayoutState } from "./camera/cameraLayout";
import { getMapCatalog, hasElectronBridge, subscribeLiveNav } from "./runtime/bridge";
import { SHOW_NAUTILUS_ENC } from "./runtime/versionFlags";
import { applyUiPrefs, clampTextScale, loadUiPrefs, saveUiPrefs, type UiPrefs } from "./runtime/uiPrefs";

function formatCoord(lat: number, lon: number): string {
  const p = formatCoordParts(lat, lon);
  return `${p.lat} ${p.lon}`;
}

function formatClock(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function formatDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}.${mo}.${d.getFullYear()}`;
}

function summarizeProps(props: Record<string, unknown>): Array<{ k: string; v: string }> {
  const prefer = ["OBJL", "objl", "OBJNAM", "objnam", "DRVAL1", "drval1", "DRVAL2", "drval2", "LITCHR", "COLOUR"];
  const rows: Array<{ k: string; v: string }> = [];
  const seen = new Set<string>();
  for (const k of prefer) {
    if (k in props && props[k] != null && props[k] !== "") {
      rows.push({ k, v: String(props[k]) });
      seen.add(k);
    }
  }
  for (const [k, v] of Object.entries(props)) {
    if (seen.has(k) || v == null || v === "") continue;
    if (typeof v === "object") continue;
    rows.push({ k, v: String(v) });
    if (rows.length >= 12) break;
  }
  return rows;
}

type CtrlId =
  | "radarSource"
  | "radarInfo"
  | "radarArpa"
  | "camAutoFocus"
  | "camSwitch"
  | "camHome"
  | "camVideoTrack"
  | "camCursor"
  | "camAisLock"
  | "centerOwn"
  | "aisOn"
  | "radarOn";

type RadarLetter = "A" | "B";
/** Harita → kamera PiP → split → kamera → harita PiP → … */
type ViewMode = "map" | "map-cam-pip" | "split" | "camera" | "camera-map-pip";

const VIEW_ORDER: ViewMode[] = ["map", "map-cam-pip", "split", "camera", "camera-map-pip"];

const VIEW_LABEL: Record<ViewMode, string> = {
  map: "Sadece harita",
  "map-cam-pip": "Harita · kamera pencere",
  split: "Bölünmüş görünüm",
  camera: "Sadece kamera",
  "camera-map-pip": "Kamera · harita pencere",
};

export function App() {
  const [cursor, setCursor] = useState({ lat: 39.24, lon: -76.55, zoom: 12 });
  const [pointer, setPointer] = useState<{ lat: number; lon: number } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [chartReload, setChartReload] = useState(0);
  const electronBridge = hasElectronBridge();
  const [mapEngine, setMapEngine] = useState<"navionics" | "nautilus">("navionics");
  const [nautilusCellId, setNautilusCellId] = useState<string | null>(null);
  const [maximized, setMaximized] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [uiPrefs, setUiPrefs] = useState<UiPrefs>(() => loadUiPrefs());
  const [radarPending, setRadarPending] = useState<"transmit" | "standby" | null>(null);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);
  const [scheme, setScheme] = useState<ChartScheme>("night");
  const [featureHit, setFeatureHit] = useState<ChartFeatureHit | null>(null);
  const [mob, setMob] = useState<MobPoint | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("map");
  const [camZoom, setCamZoom] = useState(1);

  const [aisOn, setAisOn] = useState(true);
  const [aisInfo, setAisInfo] = useState(false);
  const [selectedAis, setSelectedAis] = useState<AisTarget | null>(null);
  const [radarOn, setRadarOn] = useState(false);
  const [radarInfo, setRadarInfo] = useState(false);
  const [radarArpa, setRadarArpa] = useState(false);
  const [radarLetter, setRadarLetter] = useState<RadarLetter>("B");
  const [radarMenuOpen, setRadarMenuOpen] = useState(false);
  const [camAutoFocus, setCamAutoFocus] = useState(false);
  const [camIndex, setCamIndex] = useState(0);
  const [camVideoTrack, setCamVideoTrack] = useState(false);
  const [camCursor, setCamCursor] = useState(false);
  const [camAisLock, setCamAisLock] = useState(false);
  const [camLayout, setCamLayout] = useState<CamLayoutState>(() => loadCamLayout());
  const [followOwn, setFollowOwn] = useState(false);
  const [simRunning, setSimRunning] = useState(false);
  const [cruiseRoute, setCruiseRoute] = useState<
    Array<{ lat: number; lon: number; name?: string | null }>
  >([]);

  const own = useOwnShip();
  const ais = useAis();
  const radar = useRadar();
  const cams = useCameras();

  const updateCamLayout = useCallback((next: CamLayoutState) => {
    setCamLayout(next);
    saveCamLayout(next);
  }, []);

  useEffect(() => {
    if (!cams.cameras.length) return;
    setCamLayout((prev) => {
      if (prev.slots.some((s) => s.cameraId)) return prev;
      const first = cams.cameras[0]!;
      const next: CamLayoutState = {
        ...prev,
        slots: [
          { cameraId: first.id, stream: "visible" },
          prev.slots[1]!,
          prev.slots[2]!,
          prev.slots[3]!,
        ],
      };
      saveCamLayout(next);
      return next;
    });
  }, [cams.cameras]);

  const focusedCamId = camLayout.slots[camLayout.focus]?.cameraId ?? null;
  const focusedCam = cams.cameras.find((c) => c.id === focusedCamId) ?? cams.active;

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!statusNote) return;
    const id = window.setTimeout(() => setStatusNote(null), 2200);
    return () => window.clearTimeout(id);
  }, [statusNote]);

  useEffect(() => {
    void window.irbis?.simStatus?.().then((s) => {
      if (s?.route?.length) setCruiseRoute(s.route);
    });
  }, []);

  useEffect(() => {
    void window.irbis?.windowIsMaximized?.().then((s) => setMaximized(!!s?.maximized));
    const unsub = window.irbis?.onWindowState?.((payload) => {
      const p = payload as { maximized?: boolean };
      setMaximized(!!p?.maximized);
    });
    return () => unsub?.();
  }, []);

  useEffect(() => {
    const unsub = window.irbis?.onChartChanged?.(() => {
      setChartReload((n) => n + 1);
    });
    return () => unsub?.();
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("runtime-web", !electronBridge);
  }, [electronBridge]);

  useEffect(() => {
    const applyCatalog = (c: {
      engine?: string;
      nautilusCellId?: string | null;
      nautilusCells?: Array<{ id: string }>;
    } | null) => {
      if (!c) return;
      setMapEngine(SHOW_NAUTILUS_ENC && c.engine === "nautilus" ? "nautilus" : "navionics");
      setNautilusCellId(c.nautilusCellId ?? c.nautilusCells?.[0]?.id ?? null);
    };

    void getMapCatalog()
      .then((c) => applyCatalog(c as Parameters<typeof applyCatalog>[0]))
      .catch(() => {
        if (!electronBridge) setMapEngine("navionics");
      });

    return subscribeLiveNav({
      onMap: (payload) => {
        applyCatalog(payload as Parameters<typeof applyCatalog>[0]);
        setChartReload((n) => n + 1);
      },
    });
  }, [electronBridge]);

  useEffect(() => {
    const id = window.setTimeout(() => window.dispatchEvent(new Event("resize")), 40);
    return () => window.clearTimeout(id);
  }, [viewMode]);

  useEffect(() => {
    setScheme("night");
    storeScheme("night");
    document.documentElement.dataset.scheme = "night";
    applyUiPrefs(uiPrefs);
  }, [uiPrefs]);

  const setTheme = (theme: UiPrefs["theme"]) => {
    setUiPrefs((prev) => {
      const next = { ...prev, theme };
      saveUiPrefs(next);
      return next;
    });
  };

  const setTextSize = (textScale: number) => {
    setUiPrefs((prev) => {
      const next = { ...prev, textScale: clampTextScale(textScale) };
      saveUiPrefs(next);
      return next;
    });
  };

  const cursorGate = useRef(0);
  const pointerGate = useRef(0);
  const onMove = useCallback((info: { lat: number; lon: number; zoom: number }) => {
    const now = performance.now();
    if (now - cursorGate.current < 120) return;
    cursorGate.current = now;
    setCursor(info);
  }, []);

  const onCursorMove = useCallback((info: { lat: number; lon: number } | null) => {
    if (!info) {
      setPointer(null);
      return;
    }
    const now = performance.now();
    if (now - pointerGate.current < 80) return;
    pointerGate.current = now;
    setPointer(info);
  }, []);

  const onFeatureQuery = useCallback((hit: ChartFeatureHit | null) => {
    setFeatureHit(hit);
  }, []);

  const posParts = own.position ? formatCoordParts(own.position.lat, own.position.lon) : null;
  const pointerParts = pointer ? formatCoordParts(pointer.lat, pointer.lon) : null;
  const headingNum = own.state?.headingDegTrue?.value ?? own.state?.headingDegMagnetic?.value ?? null;
  const headingDeg = headingNum != null && Number.isFinite(headingNum) ? headingNum : null;
  const linked = !!own.state && (own.msgPerSec > 0 || !!own.state.lastSentenceAtUtc);
  const radarStateLabel =
    radar.status?.state === "transmit"
      ? "Yayında"
      : radar.status?.state === "warming"
        ? "Isınıyor"
        : radar.status?.state === "standby"
          ? "Beklemede"
          : "Durum yok";

  const scaleNm = useMemo(() => {
    const mpp = (156543.03392 * Math.cos((cursor.lat * Math.PI) / 180)) / 2 ** cursor.zoom;
    const barM = mpp * 100;
    return Math.max(0.1, barM / 1852);
  }, [cursor.lat, cursor.zoom]);

  const propRows = featureHit ? summarizeProps(featureHit.properties) : [];
  const stepRadarRange = (dir: 1 | -1) => {
    const current = radar.status?.rangeM ?? 50;
    const next = nextHaloRange(current, dir);
    if (Math.abs(next - current) < 1.5) {
      setStatusNote(dir > 0 ? "Radar menzil 48 NM üst sınırında" : "Radar menzil 50 m alt sınırında");
      return;
    }
    void window.irbis?.radarSetting?.("range", next).then((result) => {
      setStatusNote(result?.ok ? `Radar menzil ${formatRadarRange(next)} istendi` : result?.error || "Menzil gönderilemedi");
    });
  };

  const requestRadarTx = () => {
    const live = radar.status?.state === "transmit" || radar.status?.state === "warming";
    if (live && !radarOn) {
      setRadarOn(true);
      void window.irbis?.radarOverlay?.(true);
      setStatusNote(`Radar ${radarLetter} görüntü açık`);
      return;
    }
    if (live || radarOn) {
      setRadarOn(false);
      void window.irbis?.radarOverlay?.(false);
      setRadarPending("standby");
      void window.irbis?.radarStandby?.().then((result) => {
        if (!result?.ok) {
          setRadarPending(null);
          setStatusNote(result?.error || "Radar standby gönderilemedi");
        } else setStatusNote(`Radar ${radarLetter} standby istendi`);
      });
      return;
    }
    setRadarOn(true);
    void window.irbis?.radarOverlay?.(true);
    setRadarPending("transmit");
    void window.irbis?.radarTransmit?.().then((result) => {
      if (!result?.ok) {
        setRadarPending(null);
        setRadarOn(false);
        void window.irbis?.radarOverlay?.(false);
        setStatusNote(result?.error || "Radar TX gönderilemedi");
        return;
      }
      setStatusNote(`Radar ${radarLetter} TX istendi`);
    });
  };

  useEffect(() => {
    if (!radarPending) return;
    const state = radar.status?.state;
    if (radarPending === "standby" && state === "standby") setRadarPending(null);
    if (radarPending === "transmit" && (state === "transmit" || state === "warming")) setRadarPending(null);
    const id = window.setTimeout(() => setRadarPending(null), 8000);
    return () => window.clearTimeout(id);
  }, [radarPending, radar.status?.state]);

  const centerOwnShip = () => {
    const lat = own.position?.lat;
    const lon = own.position?.lon;
    if (lat == null || lon == null) {
      setStatusNote("OwnShip konumu yok");
      return;
    }
    window.dispatchEvent(new CustomEvent("irbis:map-center", { detail: { lat, lon } }));
    setStatusNote("Tekne merkezlendi");
  };

  const cycleViewMode = () => {
    setViewMode((cur) => {
      const i = VIEW_ORDER.indexOf(cur);
      const next = VIEW_ORDER[(i + 1) % VIEW_ORDER.length]!;
      setStatusNote(VIEW_LABEL[next]);
      return next;
    });
  };

  const mapPrimary = viewMode === "map" || viewMode === "map-cam-pip" || viewMode === "split";
  const cameraVisible = viewMode !== "map";
  const mapVisible = viewMode !== "camera";
  const cameraIsPip = viewMode === "map-cam-pip";
  const mapIsPip = viewMode === "camera-map-pip";

  const focusedStream: "visible" | "thermal" =
    camLayout.slots[camLayout.focus]?.stream === "thermal" && focusedCam?.streams.thermal ? "thermal" : "visible";
  const ptzCamIdRef = useRef<string | null>(null);
  const ptzKindRef = useRef<"visible" | "thermal">("visible");
  useEffect(() => {
    ptzCamIdRef.current = focusedCam?.id ?? cams.active?.id ?? null;
    ptzKindRef.current = focusedStream;
  }, [focusedCam?.id, cams.active?.id, focusedStream]);

  const ptzHoldStart = useCallback(
    (dir: Exclude<PtzDir, "home">) => {
      const id = ptzCamIdRef.current;
      const cam = (id ? cams.cameras.find((c) => c.id === id) : null) ?? focusedCam ?? cams.active;
      if (!cam?.capabilities.ptz) {
        if (dir === "zoomin") setCamZoom((z) => Math.min(8, +(z + 0.5).toFixed(1)));
        else if (dir === "zoomout") setCamZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)));
        return;
      }
      ptzCamIdRef.current = cam.id;
      // Hold sırasında setActive çağırma — re-render stop’u tetikliyordu
      void cams.ptz(dir, { id: cam.id, kind: ptzKindRef.current });
    },
    [cams, focusedCam],
  );

  const ptzHoldEnd = useCallback(() => {
    const id = ptzCamIdRef.current;
    if (!id) return;
    void cams.ptz("stop", { id });
  }, [cams]);

  const ptzHome = useCallback(() => {
    const cam = focusedCam ?? cams.active;
    setCamZoom(1);
    setCamCursor(false);
    setCamAisLock(false);
    if (!cam?.capabilities.ptz) {
      setStatusNote("Kamera ana");
      return;
    }
    if (cam.id !== cams.activeId) void cams.setActive(cam.id);
    void cams.ptz("home", { id: cam.id, kind: focusedStream }).then((r) => {
      if (r && "ok" in r && !r.ok) setStatusNote(r.error || "PTZ home hata");
      else setStatusNote(`PTZ home · ${cam.name}`);
    });
  }, [cams, focusedCam, focusedStream]);

  const runCtrl = (id: CtrlId) => {
    switch (id) {
      case "radarSource": {
        // kept for ChipBtn typing; dock uses setRadarLetter directly
        const next: RadarLetter = radarLetter === "A" ? "B" : "A";
        setRadarLetter(next);
        setStatusNote(`Radar kaynağı · ${next}`);
        break;
      }
      case "radarInfo":
        setRadarInfo((v) => {
          const next = !v;
          const range = radar.status?.rangeM;
          setStatusNote(
            next
              ? `Radar ${radarLetter} bilgi · ${radar.status?.state ?? "durum yok"}${range ? ` · ${Math.round(range)} m` : ""}`
              : "Radar bilgi kapalı",
          );
          return next;
        });
        break;
      case "radarArpa":
        setRadarArpa((v) => {
          const next = !v;
          const reports = radar.status?.targetReports ?? 0;
          const tracks = radar.status?.tracks?.length ?? 0;
          setStatusNote(
            next
              ? tracks
                ? `ARPA ${radarLetter} · ${tracks} iz`
                : `ARPA ${radarLetter} · hedef raporu ${reports} · TTM yok`
              : "ARPA kapalı",
          );
          return next;
        });
        break;
      case "camAutoFocus":
        setCamAutoFocus((v) => {
          setStatusNote(!v ? "Oto focus açık" : "Oto focus kapalı");
          return !v;
        });
        break;
      case "camSwitch": {
        if (cams.cameras.length > 0) {
          void cams.cycleActive().then(() => {
            setStatusNote(`Aktif kamera · ${cams.active?.name ?? "CAM"}`);
          });
        } else {
          const next = (camIndex + 1) % 4;
          setCamIndex(next);
          setStatusNote(`Aktif kamera · CAM ${next + 1}`);
        }
        break;
      }
      case "camHome":
        ptzHome();
        break;
      case "camVideoTrack":
        setCamVideoTrack((v) => {
          setStatusNote(!v ? "Video track açık" : "Video track kapalı");
          return !v;
        });
        break;
      case "camCursor":
        setCamCursor((v) => {
          const on = !v;
          if (on) setCamAisLock(false);
          setStatusNote(on ? "Kamera → imleç" : "İmleç takibi kapalı");
          return on;
        });
        break;
      case "camAisLock":
        setCamAisLock((v) => {
          const on = !v;
          if (on) setCamCursor(false);
          setStatusNote(on ? "Kamera AIS kilidi" : "AIS kilidi kapalı");
          return on;
        });
        break;
      case "centerOwn":
        centerOwnShip();
        break;
      case "aisOn": {
        const next = !aisOn;
        setAisOn(next);
        setAisInfo(next);
        if (!next) setSelectedAis(null);
        setStatusNote(next ? `AIS açık · ${ais.count} hedef` : "AIS kapalı");
        break;
      }
      case "radarOn":
        requestRadarTx();
        break;
    }
  };

  return (
    <div
      className={`app-shell irbis-ui${panelOpen ? "" : " panel-collapsed"}`}
      data-theme={uiPrefs.theme}
      data-text={uiPrefs.textScale >= 115 ? "large" : "standard"}
    >
      <MarineTopbar
        emblemUrl={emblemUrl}
        depth={own.metrics.depth.value}
        sog={own.metrics.sog.value}
        cog={own.metrics.cog.value}
        headingDeg={headingDeg}
        hdgUnit={own.metrics.hdg.unit || "T"}
        pos={posParts}
        cursor={pointerParts}
        depthMissing={own.metrics.depth.missing}
        sogMissing={own.metrics.sog.missing}
        cogMissing={own.metrics.cog.missing}
        hdgMissing={own.metrics.hdg.missing}
        depthStale={own.metrics.depth.stale}
        sogStale={own.metrics.sog.stale}
        cogStale={own.metrics.cog.stale}
        hdgStale={own.metrics.hdg.stale}
        linked={linked}
        theme={uiPrefs.theme}
        onThemeToggle={() => setTheme(uiPrefs.theme === "dark" ? "light" : "dark")}
        maximized={maximized}
        onMinimize={() => void window.irbis?.windowMinimize?.()}
        onMaximizeToggle={() => void window.irbis?.windowMaximizeToggle?.().then((s) => setMaximized(!!s?.maximized))}
        onClose={() => void window.irbis?.windowClose?.()}
        showWindowControls={electronBridge}
      />

      <div className="workspace">
        <main className={`chart-stage stage-swap view-${viewMode}`} aria-label="Ana sahne">
          {mob ? (
            <div className="mob-banner" role="alert">
              MOB AKTİF · {formatCoord(mob.lat, mob.lon)}
              <button type="button" className="mob-clear" onClick={() => setMob(null)}>
                Kapat
              </button>
            </div>
          ) : null}

          <div className="stage-pane stage-map" data-role={mapIsPip ? "pip" : "primary"} hidden={!mapVisible}>
            {mapEngine === "nautilus" ? (
              <NautilusViewport
                cellId={nautilusCellId}
                reloadToken={chartReload}
                ownShip={own.position}
                headingDeg={own.state?.headingDegTrue?.value}
                aisTargets={ais.targets}
                aisVisible={aisOn}
                radarVisible={radarOn}
                followOwn={followOwn}
                cruiseRoute={simRunning ? cruiseRoute : []}
                onCursorMove={onCursorMove}
                onFeatureQuery={(hit) => {
                  if (!hit) {
                    setFeatureHit(null);
                    return;
                  }
                  setFeatureHit({
                    layerId: hit.title || "nautilus-pick",
                    sourceLayer: "Nautilus Pick",
                    properties: {
                      ...hit.props,
                      ...(hit.lat != null ? { lat: hit.lat } : {}),
                      ...(hit.lon != null ? { lon: hit.lon } : {}),
                    },
                  });
                }}
              />
            ) : (
              <ChartMap
                onMove={onMove}
                onCursorMove={onCursorMove}
                ownShip={own.position}
                followOwn={followOwn}
                headingDeg={own.state?.headingDegTrue?.value}
                aisTargets={ais.targets}
                aisVisible={aisOn}
                radarVisible={radarOn}
                radarInfo={radarInfo}
                radarArpa={radarArpa}
                radarRangeM={radar.status?.rangeM ?? null}
                radarTracks={radarArpa ? radar.status?.tracks ?? [] : []}
                reloadToken={chartReload}
                scheme={scheme}
                onFeatureQuery={onFeatureQuery}
                onAisSelect={(hit) => {
                  if (!hit) {
                    setSelectedAis(null);
                    return;
                  }
                  setAisInfo(true);
                  setSelectedAis({
                    mmsi: hit.mmsi,
                    name: hit.name,
                    class: hit.class,
                    lat: hit.lat,
                    lon: hit.lon,
                    sogKn: hit.sogKn ?? undefined,
                    cogDeg: hit.cogDeg ?? undefined,
                    headingDeg: hit.headingDeg ?? undefined,
                    lost: hit.lost,
                  });
                }}
              />
            )}
            {mapIsPip ? (
              <button type="button" className="pip-hit" aria-label="Görünümü değiştir" onClick={cycleViewMode}>
                <span>HARİTA</span>
                <small>Dokun · sonraki görünüm</small>
              </button>
            ) : null}
          </div>

          <div className="stage-pane stage-camera" data-role={cameraIsPip ? "pip" : "primary"} hidden={!cameraVisible}>
            <CameraWall
              layout={camLayout.layout}
              slots={camLayout.slots}
              focus={camLayout.focus}
              cameras={cams.cameras}
              pip={cameraIsPip}
              onFocus={(index) => {
                const id = camLayout.slots[index]?.cameraId;
                updateCamLayout({ ...camLayout, focus: index });
                if (id) void cams.setActive(id);
              }}
              onAssign={(index, cameraId) => {
                const slots = camLayout.slots.map((s, i) =>
                  i === index ? { ...s, cameraId } : s,
                ) as CamLayoutState["slots"];
                updateCamLayout({ ...camLayout, slots, focus: index });
                void cams.setActive(cameraId);
                setStatusNote(`Kanal ${index + 1} · atandı`);
              }}
              onClear={(index) => {
                const slots = camLayout.slots.map((s, i) =>
                  i === index ? { ...s, cameraId: null } : s,
                ) as CamLayoutState["slots"];
                updateCamLayout({ ...camLayout, slots });
              }}
              onLayoutChange={
                cameraIsPip
                  ? undefined
                  : (layout) => updateCamLayout({ ...camLayout, layout, focus: Math.min(camLayout.focus, layout - 1) })
              }
              onStreamChange={(index, stream) => {
                const slots = camLayout.slots.map((s, i) => (i === index ? { ...s, stream } : s)) as CamLayoutState["slots"];
                updateCamLayout({ ...camLayout, slots, focus: index });
              }}
            />
            {cameraIsPip && focusedCam?.streams.thermal ? (
              <div className="cam-pip-streams" role="group" aria-label="Kamera kanalı">
                <button
                  type="button"
                  className={camLayout.slots[camLayout.focus]?.stream !== "thermal" ? "active" : ""}
                  onClick={() => {
                    const index = camLayout.focus;
                    const slots = camLayout.slots.map((s, i) => (i === index ? { ...s, stream: "visible" as const } : s)) as CamLayoutState["slots"];
                    updateCamLayout({ ...camLayout, slots });
                  }}
                >
                  Görünür
                </button>
                <button
                  type="button"
                  className={camLayout.slots[camLayout.focus]?.stream === "thermal" ? "active" : ""}
                  onClick={() => {
                    const index = camLayout.focus;
                    const slots = camLayout.slots.map((s, i) => (i === index ? { ...s, stream: "thermal" as const } : s)) as CamLayoutState["slots"];
                    updateCamLayout({ ...camLayout, slots });
                  }}
                >
                  Termal
                </button>
              </div>
            ) : null}
            {cameraIsPip ? (
              <button type="button" className="pip-hit" aria-label="Görünümü değiştir" onClick={cycleViewMode}>
                <span>
                  {focusedCam?.name ?? `CH ${(camLayout.focus % 4) + 1}`}
                  {focusedCam ? ` · ${camLayout.slots[camLayout.focus]?.stream === "thermal" ? "Termal" : "Görünür"}` : ""}
                </span>
                <small>Dokun · sonraki görünüm</small>
              </button>
            ) : null}
          </div>

          {cameraVisible ? (
            <PtzPad
              label={`${focusedCam?.name ?? `CAM ${camIndex + 1}`} · ${focusedStream === "thermal" ? "Termal" : "Görünür"}`}
              ptzReady={!!focusedCam?.capabilities.ptz}
              onHoldStart={ptzHoldStart}
              onHoldEnd={ptzHoldEnd}
              onHome={ptzHome}
            />
          ) : null}

          <TargetInfoPanel
            radarOpen={radarInfo || radarArpa}
            radarArpa={radarArpa}
            radarLetter={radarLetter}
            radar={radar.status}
            aisOpen={aisInfo}
            aisCount={ais.count}
            aisTarget={
              selectedAis
                ? ais.targets.find((target) => target.mmsi === selectedAis.mmsi) ?? selectedAis
                : null
            }
            onCloseRadar={() => {
              setRadarInfo(false);
              setRadarArpa(false);
            }}
            onCloseAis={() => {
              setAisInfo(false);
              setSelectedAis(null);
            }}
          />

          {mapPrimary && radarOn ? (
            <div className="radar-range-cluster no-drag" role="group" aria-label="Radar menzil">
              <button type="button" aria-label="Radar menzil artır" onClick={() => stepRadarRange(1)}>
                +
              </button>
              <span>{formatRadarRange(radar.status?.rangeM)}</span>
              <button type="button" aria-label="Radar menzil azalt" onClick={() => stepRadarRange(-1)}>
                −
              </button>
            </div>
          ) : null}

          {statusNote ? (
            <div className="status-toast" role="status">
              {statusNote}
            </div>
          ) : null}

          {featureHit && mapPrimary ? (
            <div className="feature-query" role="dialog" aria-label="Nesne sorgusu">
              <div className="feature-query-head">
                <div>
                  <div className="feature-query-tag">Sorgu</div>
                  <div className="feature-query-title">{featureHit.sourceLayer || featureHit.layerId}</div>
                </div>
                <button type="button" aria-label="Kapat" onClick={() => setFeatureHit(null)}>
                  ×
                </button>
              </div>
              <dl className="feature-query-props">
                {propRows.length === 0 ? (
                  <div className="ais-empty">Özellik yok</div>
                ) : (
                  propRows.map((r) => (
                    <div key={r.k} className="feature-query-row">
                      <dt>{r.k}</dt>
                      <dd>{r.v}</dd>
                    </div>
                  ))
                )}
              </dl>
            </div>
          ) : null}

          {mapPrimary ? (
            <div className="hud-tools">
              <div className="scale-bar">~{scaleNm.toFixed(1)} NM</div>
            </div>
          ) : null}

          <CommandBar
            viewMode={viewMode}
            viewTitle={`${VIEW_LABEL[viewMode]}. Sonraki görünüme geç`}
            aisOn={aisOn}
            radarLetter={radarLetter}
            radarMenuOpen={radarMenuOpen}
            radarArpa={radarArpa}
            radarInfo={radarInfo}
            radarStateLabel={radarStateLabel}
            radarPending={radarPending != null}
            panelOpen={panelOpen}
            clock={formatClock(now)}
            date={formatDate(now)}
            settingsRef={(node) => {
              settingsBtnRef.current = node;
            }}
            onCycleView={cycleViewMode}
            onCenterOwn={centerOwnShip}
            onCycleCamera={() => runCtrl("camSwitch")}
            onToggleAis={() => runCtrl("aisOn")}
            onRadarTx={requestRadarTx}
            onToggleRadarMenu={() => setRadarMenuOpen((v) => !v)}
            onToggleChannel={() => {
              const next = radarLetter === "A" ? "B" : "A";
              void window.irbis?.radarChannel?.(next);
              setRadarLetter(next);
              setStatusNote(`Radar kaynağı · ${next}`);
            }}
            onToggleArpa={() => runCtrl("radarArpa")}
            onToggleInfo={() => runCtrl("radarInfo")}
            onToggleSettings={() => setPanelOpen((v) => !v)}
          />
        </main>

        {panelOpen ? (
          <SettingsPanel
            cams={cams}
            camLayout={camLayout}
            onCamLayoutChange={updateCamLayout}
            onClose={() => {
              setPanelOpen(false);
              settingsBtnRef.current?.focus();
            }}
            onNote={setStatusNote}
            onMapEngineChange={() => setChartReload((n) => n + 1)}
            radarStatus={radar.status}
            uiPrefs={uiPrefs}
            onThemeChange={setTheme}
            onTextChange={setTextSize}
            navInfo={{
              cursor: pointerParts,
              pos: posParts,
              posValid: !!own.position && !own.position.stale,
              linked,
              hdg: own.metrics.hdg.missing ? "—" : `${own.metrics.hdg.value}${own.metrics.hdg.unit || "°"}`,
              hdgMagnetic: own.state?.headingDegMagnetic
                ? `${Math.round(own.state.headingDegMagnetic.value)}° M`
                : "—",
              cog: own.metrics.cog.missing ? "—" : `${own.metrics.cog.value}${own.metrics.cog.unit || "°"}`,
              sog: own.metrics.sog.missing ? "—" : `${own.metrics.sog.value} ${own.metrics.sog.unit || "kn"}`,
              depth: own.metrics.depth.missing ? "—" : `${own.metrics.depth.value} ${own.metrics.depth.unit || "m"}`,
              ageLabel: own.state?.lastSentenceAtUtc
                ? `${Math.max(0, Math.round((now.getTime() - Date.parse(own.state.lastSentenceAtUtc)) / 1000))} sn`
                : "—",
            }}
          />
        ) : null}
      </div>
    </div>
  );
}



