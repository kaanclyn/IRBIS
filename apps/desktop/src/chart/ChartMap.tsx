import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { LayerSpecification, Map, StyleSpecification } from "maplibre-gl";
import { Protocol } from "pmtiles";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  type ChartScheme,
  WORLD_PALETTES,
  fetchSchemeStyle,
} from "./scheme";
import { resolveChartConfig } from "../runtime/bridge";

export type AisSelectHit = {
  mmsi: number;
  name: string | null;
  class: string | null;
  lat: number;
  lon: number;
  sogKn: number | null;
  cogDeg: number | null;
  headingDeg: number | null;
  lost: boolean;
};

export interface ChartConfig {
  baseUrl: string;
  pmtilesPath: string;
  stylePath: string;
  spritePath: string;
  center: [number, number];
  zoom: number;
  cellName: string;
  mode: string;
  bakeReady?: boolean;
  warning?: string;
  worldCenter?: [number, number];
  worldZoom?: number;
  s63Detected?: boolean;
  userPermitCount?: number;
  /** Prefer false — keep subtle nautical basemap under ENC (HeyCaptain-like). */
  hideWorldBasemap?: boolean;
  labBakeActive?: boolean;
  displayLabel?: string;
  fitBounds?: [number, number, number, number] | null;
  mapMode?: "navionics" | "s57-lab" | string;
  navionics?: {
    tileUrl: string;
    sonarUrl?: string | null;
    cacheDir?: string;
    offlineOnly?: boolean;
    cache?: { count?: number; bytesMb?: number };
  } | null;
  readyCells?: Array<{
    name: string;
    pmtilesPath: string;
    center?: [number, number];
    zoom?: number;
    bbox?: [number, number, number, number] | null;
  }>;
}

export interface ChartFeatureHit {
  layerId: string;
  sourceLayer?: string;
  properties: Record<string, unknown>;
}

let protocolRegistered = false;
let workerConfigured = false;

function ensureMaplibreWorker() {
  if (workerConfigured) return;
  let url = maplibreWorkerUrl;
  if (!url || url.includes("/.vite/deps/")) {
    url = new URL(
      "../../../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs",
      import.meta.url,
    ).href;
  }
  maplibregl.setWorkerUrl(url);
  workerConfigured = true;
}

function ensurePmtilesProtocol() {
  if (protocolRegistered) return;
  const protocol = new Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);
  protocolRegistered = true;
}

function coverageFeatureCollection(cells: NonNullable<ChartConfig["readyCells"]>) {
  return {
    type: "FeatureCollection" as const,
    features: cells
      .filter((c) => c.bbox && c.bbox.length === 4)
      .map((c) => {
        const [w, s, e, n] = c.bbox!;
        return {
          type: "Feature" as const,
          properties: { name: c.name },
          geometry: {
            type: "Polygon" as const,
            coordinates: [
              [
                [w, s],
                [e, s],
                [e, n],
                [w, n],
                [w, s],
              ],
            ],
          },
        };
      }),
  };
}

function cloneChartLayers(
  layers: LayerSpecification[],
  sourceId: string,
  cellName: string,
): LayerSpecification[] {
  return layers
    .filter((l) => "source" in l && (l as { source?: string }).source === "chart")
    .map((l) => {
      const copy = structuredClone(l) as LayerSpecification & { source?: string; id: string };
      copy.id = `${l.id}__${cellName}`;
      copy.source = sourceId;
      return copy;
    });
}

/** Offline void / S-57 quilt backdrop — no external basemap (OpenFreeMap removed). */
function voidLayersForScheme(scheme: ChartScheme): LayerSpecification[] {
  const p = WORLD_PALETTES[scheme];
  return [
    {
      id: "world-bg",
      type: "background",
      paint: { "background-color": p.background },
    },
  ];
}

function coverageLayersForScheme(scheme: ChartScheme): LayerSpecification[] {
  const p = WORLD_PALETTES[scheme];
  // No text labels here — remote glyphs removed; cell names via status / future local fonts.
  return [
    {
      id: "enc-coverage-fill",
      type: "fill",
      source: "enc_coverage",
      maxzoom: 10,
      paint: {
        "fill-color": p.coverageFill,
        "fill-opacity": scheme === "day" ? 0.22 : 0.28,
      },
    },
    {
      id: "enc-coverage-outline",
      type: "line",
      source: "enc_coverage",
      paint: {
        "line-color": p.coverageOutline,
        "line-width": ["interpolate", ["linear"], ["zoom"], 0, 0.6, 6, 1.4, 10, 2],
        "line-opacity": 0.9,
      },
    },
  ];
}

/** Drop symbol text that needs online glyph PBFs; keep icon-only symbols for offline Navionics / future S-63. */
function stripRemoteTextLayers(layers: LayerSpecification[]): LayerSpecification[] {
  return layers.filter((l) => {
    if (l.type !== "symbol") return true;
    const layout = (l as { layout?: Record<string, unknown> }).layout;
    const hasText = layout && "text-field" in layout && layout["text-field"] != null;
    const hasIcon = layout && "icon-image" in layout && layout["icon-image"] != null;
    if (hasText && !hasIcon) return false;
    if (hasText && hasIcon && layout) {
      delete layout["text-field"];
      delete layout["text-font"];
      delete layout["text-size"];
      delete layout["text-offset"];
      delete layout["text-anchor"];
      delete layout["text-optional"];
      delete layout["text-max-width"];
      delete layout["text-allow-overlap"];
    }
    return true;
  });
}

async function buildStyle(cfg: ChartConfig, scheme: ChartScheme): Promise<{
  style: StyleSpecification;
  styleMeta: { path: string; remapped: boolean };
}> {
  let style: StyleSpecification;
  let path = "inline";
  let remapped = false;
  const useNavionicsEarly = cfg.mapMode === "navionics" && !!cfg.navionics?.tileUrl;
  if (useNavionicsEarly && (!cfg.baseUrl || cfg.mode === "web-preview")) {
    // Web / Navionics-only: no tile57 style.json required.
    style = { version: 8, name: `irbis-navionics-${scheme}`, sources: {}, layers: [] };
  } else {
    try {
      const fetched = await fetchSchemeStyle(
        cfg.baseUrl,
        scheme,
        cfg.stylePath || "style.json",
      );
      style = fetched.style as StyleSpecification;
      path = fetched.path;
      remapped = fetched.remapped;
    } catch (err) {
      if (!useNavionicsEarly) throw err;
      style = { version: 8, name: `irbis-navionics-${scheme}`, sources: {}, layers: [] };
      path = "inline-fallback";
    }
  }
  // Empty readyCells = world basemap only (S-63 / no bake). Do not invent a fake NOAA quilt.
  const ready =
    cfg.readyCells && cfg.readyCells.length > 0
      ? cfg.readyCells
      : cfg.bakeReady && cfg.pmtilesPath
        ? [{ name: cfg.cellName, pmtilesPath: cfg.pmtilesPath, bbox: null }]
        : [];

  const chartSources: StyleSpecification["sources"] = {};
  for (const cell of ready) {
    if (!cell.pmtilesPath) continue;
    const id = `chart_${cell.name}`;
    chartSources[id] = {
      type: "vector",
      url: `pmtiles://${cfg.baseUrl}/${cell.pmtilesPath}`,
      encoding: "mlt",
    } as StyleSpecification["sources"][string];
  }

  if (ready.length > 0) {
    chartSources.chart = chartSources[`chart_${cfg.cellName}`] || {
      type: "vector",
      url: `pmtiles://${cfg.baseUrl}/${cfg.pmtilesPath}`,
      encoding: "mlt",
    };
  }

  const useNavionics = cfg.mapMode === "navionics" && !!cfg.navionics?.tileUrl;
  const p = WORLD_PALETTES[scheme];

  // Primary: offline Navionics. Fallback: solid void + optional S-57 quilt (S-63 path later).
  style.sources = {
    ...(useNavionics
      ? {
          navionics: {
            type: "raster" as const,
            tiles: [cfg.navionics!.tileUrl],
            tileSize: 256,
            maxzoom: 18,
            attribution: "",
          },
          ...(cfg.navionics?.sonarUrl
            ? {
                sonar: {
                  type: "raster" as const,
                  tiles: [cfg.navionics.sonarUrl],
                  tileSize: 256,
                  maxzoom: 18,
                  attribution: "",
                },
              }
            : {}),
        }
      : {}),
    enc_coverage: {
      type: "geojson",
      data: coverageFeatureCollection(ready),
    },
    ...chartSources,
  };
  style.sprite = `${cfg.baseUrl}/${cfg.spritePath}`;
  // No remote glyph CDN — offline only. ENC text layers stripped until local fonts ship with S-63/S-57 bake.
  delete (style as { glyphs?: string }).glyphs;

  const chartLayerTemplate = stripRemoteTextLayers(
    (style.layers || []).filter(
      (l) => "source" in l && (l as { source?: string }).source === "chart",
    ),
  );

  const encLayers = ready.flatMap((cell) =>
    cloneChartLayers(chartLayerTemplate, `chart_${cell.name}`, cell.name),
  );

  const voidBg: LayerSpecification = {
    id: "world-bg",
    type: "background",
    paint: { "background-color": p.background },
  };

  const navLayers: LayerSpecification[] = useNavionics
    ? [
        voidBg,
        {
          id: "navionics-raster",
          type: "raster",
          source: "navionics",
          paint: {
            "raster-opacity": 1,
            "raster-fade-duration": 0,
          },
        },
        ...(cfg.navionics?.sonarUrl
          ? [
              {
                id: "sonar-raster",
                type: "raster" as const,
                source: "sonar",
                paint: {
                  "raster-opacity": 0.55,
                  "raster-fade-duration": 0,
                },
              } satisfies LayerSpecification,
            ]
          : []),
      ]
    : voidLayersForScheme(scheme);

  style.layers = [...navLayers, ...coverageLayersForScheme(scheme), ...encLayers];
  return { style, styleMeta: { path, remapped } };
}

const AIS_PALETTE = [
  "#fbbf24",
  "#38bdf8",
  "#a78bfa",
  "#34d399",
  "#fb7185",
  "#f97316",
  "#2dd4bf",
  "#e879f9",
  "#84cc16",
  "#60a5fa",
  "#f472b6",
  "#22d3ee",
];

function colorIndexForMmsi(mmsi: number): number {
  return Math.abs(Number(mmsi) || 0) % AIS_PALETTE.length;
}

function drawShipIcon(
  fill: string,
  stroke = "#0b0d10",
  size = 72,
): ImageData | null {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  // vessel wedge (nose up = heading 0)
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(16, 24);
  ctx.lineTo(0, 14);
  ctx.lineTo(-16, 24);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  ctx.fill();
  ctx.stroke();
  // glow ring for prominence
  ctx.beginPath();
  ctx.arc(0, 2, 6, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}

function ensureOwnShipLayers(map: Map) {
  if (map.getSource("ownship")) return;
  map.addSource("ownship", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "ownship-halo",
    type: "circle",
    source: "ownship",
    paint: {
      "circle-radius": 18,
      "circle-color": "rgba(46, 184, 230, 0.22)",
      "circle-stroke-width": 2,
      "circle-stroke-color": "rgba(46, 184, 230, 0.65)",
    },
  });
  map.addLayer({
    id: "ownship-triangle",
    type: "symbol",
    source: "ownship",
    layout: {
      "icon-image": "ownship-arrow",
      "icon-size": 1.15,
      "icon-rotate": ["get", "heading"],
      "icon-rotation-alignment": "map",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  });
}

function ensureAisIcons(map: Map) {
  for (let i = 0; i < AIS_PALETTE.length; i += 1) {
    const id = `ais-ship-${i}`;
    if (map.hasImage(id)) continue;
    const data = drawShipIcon(AIS_PALETTE[i], "#061018");
    if (data) map.addImage(id, data, { pixelRatio: 2 });
  }
  if (!map.hasImage("ais-ship-lost")) {
    const lost = drawShipIcon("#94a3b8", "#334155");
    if (lost) map.addImage("ais-ship-lost", lost, { pixelRatio: 2 });
  }
}

function ensureAisLayers(map: Map, _scheme: ChartScheme = "day") {
  ensureAisIcons(map);

  // Drop legacy online-glyph label layer if a prior session added it.
  if (map.getLayer("ais-labels")) {
    try {
      map.removeLayer("ais-labels");
    } catch {
      /* ignore */
    }
  }

  if (!map.getSource("ais")) {
    map.addSource("ais", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
    map.addLayer({
      id: "ais-halo",
      type: "circle",
      source: "ais",
      paint: {
        "circle-radius": 14,
        "circle-color": [
          "case",
          ["==", ["get", "lost"], 1],
          "rgba(148,163,184,0.2)",
          ["concat", "rgba(", ["get", "rgb"], ",0.28)"],
        ],
        "circle-stroke-width": 1.5,
        "circle-stroke-color": [
          "case",
          ["==", ["get", "lost"], 1],
          "#94a3b8",
          ["get", "color"],
        ],
      },
    });
    // Fallback if rgb concat fails in some MapLibre builds — use color with opacity via match
    try {
      map.setPaintProperty("ais-halo", "circle-color", [
        "case",
        ["==", ["get", "lost"], 1],
        "rgba(148,163,184,0.25)",
        ["get", "color"],
      ]);
      map.setPaintProperty("ais-halo", "circle-opacity", 0.35);
    } catch {
      /* keep */
    }
    map.addLayer({
      id: "ais-ships",
      type: "symbol",
      source: "ais",
      layout: {
        "icon-image": [
          "case",
          ["==", ["get", "lost"], 1],
          "ais-ship-lost",
          ["concat", "ais-ship-", ["to-string", ["get", "colorIdx"]]],
        ],
        "icon-size": 1.05,
        "icon-rotate": ["coalesce", ["get", "heading"], ["get", "cog"], 0],
        "icon-rotation-alignment": "map",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    });
    // AIS names: click popup only (no remote glyph CDN).
    return;
  }
}

function ensureOwnShipIcon(map: Map) {
  if (map.hasImage("ownship-arrow")) return;
  const data = drawShipIcon("#2eb8e6", "#031018", 80);
  if (data) map.addImage("ownship-arrow", data, { pixelRatio: 2 });
}

function toAisFeatures(
  targets: Array<{
    mmsi: number;
    name: string | null;
    class: string | null;
    lat: number;
    lon: number;
    lost: boolean;
    sogKn?: number;
    cogDeg?: number;
    headingDeg?: number;
  }> | undefined,
) {
  return (targets ?? []).map((t) => {
    const colorIdx = colorIndexForMmsi(t.mmsi);
    const color = AIS_PALETTE[colorIdx];
    const heading = t.headingDeg ?? t.cogDeg ?? 0;
    return {
      type: "Feature" as const,
      properties: {
        mmsi: t.mmsi,
        name: t.name,
        label: t.name || String(t.mmsi),
        class: t.class || "A",
        lost: t.lost ? 1 : 0,
        sog: t.sogKn ?? "",
        cog: t.cogDeg ?? "",
        heading,
        colorIdx,
        color,
      },
      geometry: { type: "Point" as const, coordinates: [t.lon, t.lat] },
    };
  });
}

function chartQueryLayerIds(map: Map): string[] {
  const style = map.getStyle();
  if (!style?.layers) return [];
  return style.layers
    .filter((l) => {
      if (!("source" in l)) return false;
      const src = (l as { source?: string }).source ?? "";
      return src === "chart" || src.startsWith("chart_");
    })
    .map((l) => l.id);
}

export function ChartMap({
  onMove,
  onCursorMove,
  ownShip,
  followOwn = false,
  headingDeg,
  aisTargets,
  aisVisible = true,
  radarVisible = false,
  radarInfo = false,
  radarArpa = false,
  radarRangeM = null,
  radarTracks = [],
  radarFrame = null,
  reloadToken = 0,
  scheme = "day",
  onFeatureQuery,
  onAisSelect,
  onMapClick,
  clickCapture = false,
}: {
  onMove?: (info: { lat: number; lon: number; zoom: number }) => void;
  /** Mouse pointer lat/lon over the chart; null when pointer leaves. */
  onCursorMove?: (info: { lat: number; lon: number } | null) => void;
  ownShip?: { lat: number; lon: number; stale?: boolean } | null;
  followOwn?: boolean;
  headingDeg?: number;
  aisTargets?: Array<{
    mmsi: number;
    name: string | null;
    class: string | null;
    lat: number;
    lon: number;
    lost: boolean;
    sogKn?: number;
    cogDeg?: number;
    headingDeg?: number;
  }>;
  aisVisible?: boolean;
  radarVisible?: boolean;
  radarInfo?: boolean;
  radarArpa?: boolean;
  radarRangeM?: number | null;
  radarTracks?: Array<{
    number: string;
    distanceNm: number | null;
    bearingDeg: number | null;
    bearingRef: "T" | "R" | null;
  }>;
  radarFrame?: {
    width: number;
    height: number;
    rgba: string;
    rangeM?: number;
    coordinates: [[number, number], [number, number], [number, number], [number, number]];
  } | null;
  reloadToken?: number;
  scheme?: ChartScheme;
  onFeatureQuery?: (hit: ChartFeatureHit | null) => void;
  onAisSelect?: (hit: AisSelectHit | null) => void;
  onMapClick?: (ll: { lat: number; lon: number }) => void;
  /** When true, map clicks add waypoints instead of feature queries. */
  clickCapture?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const radarOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<Map | null>(null);
  const schemeRef = useRef(scheme);
  const onFeatureQueryRef = useRef(onFeatureQuery);
  const onAisSelectRef = useRef(onAisSelect);
  const onMapClickRef = useRef(onMapClick);
  const onCursorMoveRef = useRef(onCursorMove);
  const clickCaptureRef = useRef(clickCapture);
  const ownShipRef = useRef(ownShip);
  const headingRef = useRef(headingDeg);
  const aisRef = useRef(aisTargets);
  const aisVisibleRef = useRef(aisVisible);
  const radarPpiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const radarPaintRef = useRef<() => void>(() => {});
  const radarDrawRef = useRef({
    visible: radarVisible,
    info: radarInfo,
    rangeM: radarRangeM,
    frame: radarFrame,
    heading: headingDeg,
    ship: ownShip,
  });
  const [status, setStatus] = useState("Harita yükleniyor…");
  const [error, setError] = useState<string | null>(null);
  const cfgRef = useRef<ChartConfig | null>(null);
  const cameraRef = useRef<{ center: [number, number]; zoom: number } | null>(null);

  useEffect(() => {
    onFeatureQueryRef.current = onFeatureQuery;
  }, [onFeatureQuery]);

  useEffect(() => {
    onAisSelectRef.current = onAisSelect;
  }, [onAisSelect]);

  useEffect(() => {
    radarDrawRef.current = {
      ...radarDrawRef.current,
      visible: radarVisible,
      info: radarInfo,
      rangeM: radarRangeM ?? radarDrawRef.current.frame?.rangeM ?? null,
      frame: radarFrame ?? radarDrawRef.current.frame,
      heading: headingDeg,
      ship: ownShip,
    };
    radarPaintRef.current();
  }, [radarVisible, radarInfo, radarRangeM, radarFrame, headingDeg, ownShip]);

  useEffect(() => {
    const off = window.irbis?.onRadarFrame?.((payload) => {
      const frame = (payload as typeof radarFrame) ?? null;
      radarDrawRef.current.frame = frame;
      if (frame?.rangeM) radarDrawRef.current.rangeM = frame.rangeM;
      radarPaintRef.current();
    });
    return () => off?.();
  }, []);

  useEffect(() => {
    onCursorMoveRef.current = onCursorMove;
  }, [onCursorMove]);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    clickCaptureRef.current = clickCapture;
  }, [clickCapture]);

  useEffect(() => {
    ownShipRef.current = ownShip;
    headingRef.current = headingDeg;
    aisRef.current = aisTargets;
    aisVisibleRef.current = aisVisible;
  }, [ownShip, headingDeg, aisTargets, aisVisible]);

  function syncAisToMap(map: Map, targets: typeof aisTargets, visible: boolean) {
    ensureAisIcons(map);
    ensureAisLayers(map, schemeRef.current);
    const src = map.getSource("ais") as maplibregl.GeoJSONSource | undefined;
    const features = visible ? toAisFeatures(targets) : [];
    try {
      src?.setData({ type: "FeatureCollection", features });
    } catch (err) {
      console.warn("[irbis ais] setData", err);
    }
    for (const id of ["ais-halo", "ais-ships"]) {
      if (!map.getLayer(id)) continue;
      try {
        map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
      } catch (err) {
        console.warn("[irbis ais] visibility", id, err);
      }
    }
    if (!visible) onAisSelectRef.current?.(null);
  }

  function pushOverlays(map: Map, s: ChartScheme) {
    ensureOwnShipIcon(map);
    ensureOwnShipLayers(map);
    ensureAisLayers(map, s);
    const ship = ownShipRef.current;
    const ownSrc = map.getSource("ownship") as maplibregl.GeoJSONSource | undefined;
    if (ship) {
      ownSrc?.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { heading: headingRef.current ?? 0 },
            geometry: { type: "Point", coordinates: [ship.lon, ship.lat] },
          },
        ],
      });
    }
    syncAisToMap(map, aisRef.current, aisVisibleRef.current);
  }

  useEffect(() => {
    const onZoom = (e: Event) => {
      const map = mapRef.current;
      if (!map) return;
      const dir = (e as CustomEvent<number>).detail;
      map.zoomTo(map.getZoom() + dir, { duration: 200 });
    };
    const onCenter = (e: Event) => {
      const map = mapRef.current;
      if (!map) return;
      const d = (e as CustomEvent<{ lat: number; lon: number }>).detail;
      if (d?.lat == null || d?.lon == null) return;
      map.easeTo({ center: [d.lon, d.lat], duration: 450 });
    };
    window.addEventListener("irbis:map-zoom", onZoom as EventListener);
    window.addEventListener("irbis:map-center", onCenter as EventListener);
    return () => {
      window.removeEventListener("irbis:map-zoom", onZoom as EventListener);
      window.removeEventListener("irbis:map-center", onCenter as EventListener);
    };
  }, []);

  const lastFollowEase = useRef(0);
  useEffect(() => {
    if (!followOwn || !ownShip) return;
    const map = mapRef.current;
    if (!map) return;
    const now = Date.now();
    if (now - lastFollowEase.current < 800) return;
    lastFollowEase.current = now;
    map.easeTo({ center: [ownShip.lon, ownShip.lat], duration: 500, essential: true });
  }, [followOwn, ownShip?.lat, ownShip?.lon]);

  useEffect(() => {
    let cancelled = false;
    let map: Map | null = null;

    async function boot() {
      try {
        ensureMaplibreWorker();
        ensurePmtilesProtocol();
        const cfg = await resolveChartConfig();
        if (cancelled || !containerRef.current) return;
        cfgRef.current = cfg;

        const { style, styleMeta } = await buildStyle(cfg, schemeRef.current);
        if (cancelled || !containerRef.current) return;

        const useWorld = reloadToken === 0;
        const saved = cameraRef.current;
        const center = saved
          ? saved.center
          : useWorld
            ? (cfg.worldCenter ?? ([-20, 10] as [number, number]))
            : cfg.center;
        const zoom = saved ? saved.zoom : useWorld ? (cfg.worldZoom ?? 1.25) : cfg.zoom;

        map = new maplibregl.Map({
          container: containerRef.current,
          style,
          center,
          zoom,
          maxPitch: 0,
          attributionControl: false,
          fadeDuration: 0,
        });
        mapRef.current = map;

        map.addControl(
          new maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }),
          "top-right",
        );

        map.on("load", () => {
          if (!map) return;
          pushOverlays(map, schemeRef.current);
          if (!cancelled) setStatus("");
        });

        const setAisCursor = (on: boolean) => {
          if (!map) return;
          map.getCanvas().style.cursor = on ? "pointer" : "";
        };
        map.on("mouseenter", "ais-ships", () => setAisCursor(true));
        map.on("mouseleave", "ais-ships", () => setAisCursor(false));
        map.on("mouseenter", "ais-halo", () => setAisCursor(true));
        map.on("mouseleave", "ais-halo", () => setAisCursor(false));

        map.on("click", (e) => {
          if (!map) return;
          if (clickCaptureRef.current) {
            onMapClickRef.current?.({ lat: e.lngLat.lat, lon: e.lngLat.lng });
            return;
          }

          const liveMap = map;
          const aisLayerIds = ["ais-ships", "ais-halo"].filter((id) => !!liveMap.getLayer(id));
          const aisHits = aisLayerIds.length
            ? liveMap.queryRenderedFeatures(e.point, { layers: aisLayerIds })
            : [];
          if (aisHits.length) {
            const hit = aisHits[0];
            const props = { ...(hit.properties ?? {}) } as Record<string, unknown>;
            const g = hit.geometry as { type?: string; coordinates?: number[] };
            const coords: [number, number] =
              g?.type === "Point" && g.coordinates
                ? [g.coordinates[0], g.coordinates[1]]
                : [e.lngLat.lng, e.lngLat.lat];
            const num = (value: unknown) => {
              const n = Number(value);
              return Number.isFinite(n) ? n : null;
            };
            onAisSelectRef.current?.({
              mmsi: Number(props.mmsi) || 0,
              name: props.name ? String(props.name) : props.label ? String(props.label) : null,
              class: props.class ? String(props.class) : null,
              lat: coords[1],
              lon: coords[0],
              sogKn: num(props.sog),
              cogDeg: num(props.cog),
              headingDeg: num(props.heading),
              lost: Number(props.lost) === 1,
            });
            onFeatureQueryRef.current?.(null);
            return;
          }

          onAisSelectRef.current?.(null);
          const layers = chartQueryLayerIds(map);
          if (layers.length === 0) {
            onFeatureQueryRef.current?.(null);
            return;
          }
          const feats = map.queryRenderedFeatures(e.point, { layers });
          if (!feats.length) {
            onFeatureQueryRef.current?.(null);
            return;
          }
          const f = feats[0];
          const props = { ...(f.properties ?? {}) } as Record<string, unknown>;
          onFeatureQueryRef.current?.({
            layerId: f.layer.id,
            sourceLayer: f.sourceLayer,
            properties: props,
          });
        });

        map.on("error", (e) => {
          console.warn("[irbis map]", e.error?.message ?? e);
        });
        map.on("move", () => {
          if (!map || !onMove) return;
          const c = map.getCenter();
          cameraRef.current = { center: [c.lng, c.lat], zoom: map.getZoom() };
          onMove({ lat: c.lat, lon: c.lng, zoom: map.getZoom() });
        });

        map.on("mousemove", (e) => {
          onCursorMoveRef.current?.({ lat: e.lngLat.lat, lon: e.lngLat.lng });
        });
        map.on("mouseout", () => {
          onCursorMoveRef.current?.(null);
        });

        const c = map.getCenter();
        onMove?.({ lat: c.lat, lon: c.lng, zoom: map.getZoom() });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(err);
        if (!cancelled) setError(msg);
      }
    }

    void boot();

    return () => {
      cancelled = true;
      if (map) {
        const c = map.getCenter();
        cameraRef.current = { center: [c.lng, c.lat], zoom: map.getZoom() };
      }
      map?.remove();
      mapRef.current = null;
    };
  }, [onMove, reloadToken]);

  // Live scheme switch without tearing down camera/cells.
  useEffect(() => {
    const map = mapRef.current;
    const cfg = cfgRef.current;
    if (!map || !cfg || schemeRef.current === scheme) {
      schemeRef.current = scheme;
      return;
    }
    schemeRef.current = scheme;
    let cancelled = false;

    async function applyScheme() {
      try {
        const { style, styleMeta } = await buildStyle(cfg!, scheme);
        if (cancelled || !mapRef.current) return;
        const m = mapRef.current;
        const c = m.getCenter();
        const z = m.getZoom();
        m.setStyle(style, { diff: false });
        m.once("style.load", () => {
          if (!mapRef.current) return;
          mapRef.current.jumpTo({ center: c, zoom: z });
          pushOverlays(mapRef.current, scheme);
          setStatus("");
          setError(null);
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!cancelled) setError(msg);
      }
    }

    void applyScheme();
    return () => {
      cancelled = true;
    };
  }, [scheme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded() || !ownShip) return;
    ensureOwnShipIcon(map);
    ensureOwnShipLayers(map);
    const src = map.getSource("ownship") as maplibregl.GeoJSONSource | undefined;
    src?.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { heading: headingDeg ?? 0 },
          geometry: { type: "Point", coordinates: [ownShip.lon, ownShip.lat] },
        },
      ],
    });
  }, [ownShip, headingDeg, scheme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const run = () => {
      const live = mapRef.current;
      if (!live) return false;
      if (!live.isStyleLoaded()) return false;
      syncAisToMap(live, aisTargets, aisVisible);
      return true;
    };

    if (run()) return;

    // Style may still be loading (Navionics / scheme switch) — retry until applied.
    let tries = 0;
    const id = window.setInterval(() => {
      tries += 1;
      if (run() || tries > 40) window.clearInterval(id);
    }, 100);
    return () => window.clearInterval(id);
  }, [aisTargets, scheme, aisVisible]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const paint = () => {
      const live = mapRef.current;
      if (!live || !live.isStyleLoaded()) return false;
      ensureRadarLayers(live);
      const setVis = (id: string, on: boolean) => {
        if (!live.getLayer(id)) return;
        live.setLayoutProperty(id, "visibility", on ? "visible" : "none");
      };
      const rangeM = radarRangeM && radarRangeM > 0 ? radarRangeM : null;
      setVis("radar-ring", false);
      setVis("radar-info", false);
      setVis("radar-arpa", radarArpa && (!!rangeM || radarTracks.length > 0));
      setVis("radar-heading", false);
      if (map.getLayer("radar-ppi")) map.setLayoutProperty("radar-ppi", "visibility", "none");
      const src = live.getSource("radar") as maplibregl.GeoJSONSource | undefined;
      if (!ownShip || !src) return true;
      const features: Array<{
        type: "Feature";
        properties: { kind: string };
        geometry:
          | { type: "LineString"; coordinates: [number, number][] }
          | { type: "Point"; coordinates: [number, number] };
      }> = [];
      if (rangeM) {
        for (const fraction of [0.25, 0.5, 0.75, 1]) {
          features.push({
            type: "Feature",
            properties: { kind: fraction === 1 ? "range" : "ring" },
            geometry: { type: "LineString", coordinates: ringCoordinates(ownShip.lat, ownShip.lon, rangeM * fraction) },
          });
        }
      }
      if (headingDeg != null && rangeM) {
        features.push({
          type: "Feature",
          properties: { kind: "heading" },
          geometry: {
            type: "LineString",
            coordinates: [
              [ownShip.lon, ownShip.lat],
              destinationPoint(ownShip.lat, ownShip.lon, headingDeg, rangeM),
            ],
          },
        });
      }
      if (radarArpa) {
        for (const track of radarTracks) {
          if (track.distanceNm == null || track.bearingDeg == null) continue;
          const trueBearing =
            track.bearingRef === "R" && headingDeg != null
              ? (track.bearingDeg + headingDeg) % 360
              : track.bearingRef === "T"
                ? track.bearingDeg
                : null;
          if (trueBearing == null) continue;
          features.push({
            type: "Feature",
            properties: { kind: "arpa" },
            geometry: {
              type: "Point",
              coordinates: destinationPoint(ownShip.lat, ownShip.lon, trueBearing, track.distanceNm * 1852),
            },
          });
        }
      }
      src.setData({ type: "FeatureCollection", features });
      return true;
    };
    if (paint()) return;
    let tries = 0;
    const id = window.setInterval(() => {
      tries += 1;
      if (paint() || tries > 40) window.clearInterval(id);
    }, 100);
    return () => window.clearInterval(id);
  }, [radarVisible, radarInfo, radarArpa, radarRangeM, radarTracks, ownShip, headingDeg, scheme]);

  useEffect(() => {
    const map = mapRef.current;
    const overlay = radarOverlayRef.current;
    if (!map || !overlay) return;

    let paintedFrame: typeof radarFrame = null;
    let raf = 0;

    const rebuildPpi = () => {
      const frame = radarDrawRef.current.frame;
      if (!frame || !radarDrawRef.current.visible) {
        radarPpiCanvasRef.current = null;
        paintedFrame = null;
        return;
      }
      if (paintedFrame === frame && radarPpiCanvasRef.current) return;
      const canvas = radarPpiCanvasRef.current ?? document.createElement("canvas");
      canvas.width = frame.width;
      canvas.height = frame.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const raw = Uint8ClampedArray.from(atob(frame.rgba), (c) => c.charCodeAt(0));
      ctx.putImageData(new ImageData(raw, frame.width, frame.height), 0, 0);
      radarPpiCanvasRef.current = canvas;
      paintedFrame = frame;
    };

    const draw = () => {
      const live = mapRef.current;
      const canvas = radarOverlayRef.current;
      if (!live || !canvas) return;
      if (live.getLayer("radar-ppi")) live.setLayoutProperty("radar-ppi", "visibility", "none");
      const parent = canvas.parentElement;
      const width = parent?.clientWidth || live.getCanvas().clientWidth;
      const height = parent?.clientHeight || live.getCanvas().clientHeight;
      const dpr = window.devicePixelRatio || 1;
      const pixelW = Math.max(1, Math.round(width * dpr));
      const pixelH = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const state = radarDrawRef.current;
      const rangeM = state.rangeM ?? state.frame?.rangeM ?? null;
      if (!state.visible || !state.ship || !rangeM) return;
      const center = live.project([state.ship.lon, state.ship.lat]);
      const north = destinationPoint(state.ship.lat, state.ship.lon, 0, rangeM);
      const edge = live.project(north);
      const geoRadius = Math.hypot(edge.x - center.x, edge.y - center.y);
      const radius = Number.isFinite(geoRadius) ? geoRadius : 0;
      if (radius < 0.75) return;
      for (const id of ["radar-ring", "radar-info", "radar-heading"]) {
        if (live.getLayer(id)) live.setLayoutProperty(id, "visibility", "none");
      }
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.rotate((-live.getBearing() * Math.PI) / 180);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(2, 8, 16, 0.42)";
      ctx.fill();
      if (radarPpiCanvasRef.current) {
        ctx.globalAlpha = 0.92;
        ctx.drawImage(radarPpiCanvasRef.current, -radius, -radius, radius * 2, radius * 2);
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(34, 197, 94, 0.95)";
      ctx.lineWidth = 2;
      ctx.stroke();
      if (state.info || radius >= 28) {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.9)";
        ctx.lineWidth = 1.3;
        for (const fraction of [0.25, 0.5, 0.75]) {
          ctx.beginPath();
          ctx.arc(0, 0, radius * fraction, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      if (state.heading != null) {
        const rad = (state.heading * Math.PI) / 180;
        ctx.strokeStyle = "rgba(250, 204, 21, 0.95)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.sin(rad) * radius, -Math.cos(rad) * radius);
        ctx.stroke();
      }
      ctx.restore();
    };

    const paint = () => {
      rebuildPpi();
      draw();
    };
    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        paint();
      });
    };
    radarPaintRef.current = schedule;
    paint();
    map.on("move", schedule);
    map.on("zoom", schedule);
    map.on("resize", schedule);
    return () => {
      radarPaintRef.current = () => {};
      if (raf) window.cancelAnimationFrame(raf);
      map.off("move", schedule);
      map.off("zoom", schedule);
      map.off("resize", schedule);
    };
  }, [scheme, status, reloadToken]);

  useEffect(() => {
    const el = containerRef.current;
    const map = mapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      mapRef.current?.resize();
    });
    ro.observe(el);
    map?.resize();
    return () => ro.disconnect();
  }, []);

  return (
    <div className={`chart-map-root scheme-${scheme}`}>
      <div ref={containerRef} className="chart-map-canvas" />
      <canvas ref={radarOverlayRef} className="chart-radar-overlay" aria-hidden="true" />
      {error ? <div className="chart-watermark chart-watermark-error">Hata: {error}</div> : null}
    </div>
  );
}

function destinationPoint(lat: number, lon: number, bearingDeg: number, distanceM: number): [number, number] {
  const brg = (bearingDeg * Math.PI) / 180;
  const dLat = (distanceM * Math.cos(brg)) / 111320;
  const dLon = (distanceM * Math.sin(brg)) / (111320 * Math.cos((lat * Math.PI) / 180));
  return [lon + dLon, lat + dLat];
}

function ringCoordinates(lat: number, lon: number, radiusM: number): [number, number][] {
  const points: [number, number][] = [];
  for (let i = 0; i <= 72; i += 1) {
    points.push(destinationPoint(lat, lon, (i / 72) * 360, radiusM));
  }
  return points;
}

function ensureRadarLayers(map: Map) {
  if (!map.getSource("radar")) {
    map.addSource("radar", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
  }
  if (!map.getLayer("radar-ring")) {
    map.addLayer({
      id: "radar-ring",
      type: "line",
      source: "radar",
      filter: ["==", ["get", "kind"], "range"],
      layout: { visibility: "none" },
      paint: {
        "line-color": "rgba(34, 197, 94, 0.9)",
        "line-width": 2,
      },
    });
  }
  if (!map.getLayer("radar-info")) {
    map.addLayer({
      id: "radar-info",
      type: "line",
      source: "radar",
      filter: ["in", ["get", "kind"], ["literal", ["ring", "range"]]],
      layout: { visibility: "none" },
      paint: {
        "line-color": "rgba(56, 189, 248, 0.9)",
        "line-width": 1.4,
      },
    });
  }
  if (!map.getLayer("radar-heading")) {
    map.addLayer({
      id: "radar-heading",
      type: "line",
      source: "radar",
      filter: ["==", ["get", "kind"], "heading"],
      layout: { visibility: "none" },
      paint: {
        "line-color": "rgba(250, 204, 21, 0.95)",
        "line-width": 1.6,
      },
    });
  }
  if (!map.getLayer("radar-arpa")) {
    map.addLayer({
      id: "radar-arpa",
      type: "circle",
      source: "radar",
      filter: ["==", ["get", "kind"], "arpa"],
      layout: { visibility: "none" },
      paint: {
        "circle-radius": 6,
        "circle-color": "rgba(251, 146, 60, 0.95)",
        "circle-stroke-width": 2,
        "circle-stroke-color": "#fff7ed",
      },
    });
  }
}
