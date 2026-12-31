import { useEffect, useRef, useState } from "react";

const DIRECTIONS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

function deltaAngle(angle: number, middle: number): number {
  return ((angle - middle + 540) % 360) - 180;
}

export function formatCoordParts(lat: number, lon: number): { lat: string; lon: string } {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  const absLat = Math.abs(lat);
  const absLon = Math.abs(lon);
  const latDeg = Math.floor(absLat);
  const lonDeg = Math.floor(absLon);
  const latMin = ((absLat - latDeg) * 60).toFixed(3);
  const lonMin = ((absLon - lonDeg) * 60).toFixed(3);
  return {
    lat: `${String(latDeg).padStart(2, "0")}°${latMin}′ ${ns}`,
    lon: `${String(lonDeg).padStart(3, "0")}°${lonMin}′ ${ew}`,
  };
}

function padDeg(raw: string): string {
  if (!raw || raw === "--" || raw === "—") return "—";
  const n = Number(raw);
  if (!Number.isFinite(n)) return "—";
  return String(Math.round(((n % 360) + 360) % 360)).padStart(3, "0");
}

function SvgCompass({ heading, live }: { heading: number | null; live: boolean }) {
  const hostRef = useRef<HTMLElement | null>(null);
  const [geom, setGeom] = useState({ width: 320, height: 56 });
  const start = heading ?? 0;
  const targetRef = useRef(start);
  const displayRef = useRef(start);
  const [displayHdg, setDisplayHdg] = useState(start);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (heading == null) return;
    targetRef.current = ((heading % 360) + 360) % 360;
  }, [heading]);

  useEffect(() => {
    let alive = true;
    const tick = () => {
      if (!alive) return;
      const cur = displayRef.current;
      const tgt = targetRef.current;
      const d = ((tgt - cur + 540) % 360) - 180;
      const ease = d * 0.14;
      const cap = 150 / 60;
      const step = Math.abs(ease) < 0.04 ? d : Math.sign(ease) * Math.min(Math.abs(ease), cap);
      const next = Math.abs(d) < 0.08 ? tgt : (cur + step + 360) % 360;
      displayRef.current = next;
      setDisplayHdg(next);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      alive = false;
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const measure = () => {
      setGeom({ width: Math.max(el.clientWidth, 140), height: 56 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { width, height } = geom;
  const degreesPerView = width < 280 ? 90 : width < 420 ? 120 : 160;
  const pixelsPerDegree = width / degreesPerView;
  const labelEvery = width < 280 ? 30 : width < 420 ? 20 : 10;
  const ticks: Array<{ x: number; major: boolean; label?: string }> = [];
  if (live && heading != null) {
    for (let degree = 0; degree < 360; degree += 2) {
      const diff = deltaAngle(degree, displayHdg);
      const x = width / 2 + diff * pixelsPerDegree;
      if (x < 8 || x > width - 8) continue;
      const major = degree % 10 === 0;
      const cardinal = degree % 45 === 0;
      ticks.push({
        x,
        major,
        label:
          major && degree % labelEvery === 0 && Math.abs(x - width / 2) > 16
            ? cardinal
              ? DIRECTIONS[degree / 45]
              : String(degree).padStart(3, "0")
            : undefined,
      });
    }
  }

  return (
    <section className="compass" aria-label="Pusula" ref={hostRef}>
      <svg className="compass-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Yatay pusula">
        <line x1={0} y1={40} x2={width} y2={40} className="track" />
        {ticks.map((t, i) => (
          <g key={`${Math.round(t.x * 10)}-${i}`}>
            <line
              x1={t.x}
              y1={t.major ? 30 : 34}
              x2={t.x}
              y2={t.major ? 48 : 44}
              className={t.major ? "tick major" : "tick"}
            />
            {t.label ? (
              <text x={t.x} y={16} textAnchor="middle" className="direction">
                {t.label}
              </text>
            ) : null}
          </g>
        ))}
        <line x1={width / 2} y1={22} x2={width / 2} y2={52} className="compass-center" />
      </svg>
    </section>
  );
}

function Metric({
  label,
  value,
  unit,
  note,
  coordinate,
}: {
  label: string;
  value?: string;
  unit?: string;
  note?: string | null;
  coordinate?: { lat: string; lon: string } | null;
}) {
  return (
    <div className={`metric${coordinate ? " coordinate" : ""}`}>
      <span className="metric-label">{label}</span>
      {coordinate ? (
        <div className="coords">
          <span>{coordinate.lat}</span>
          <span>{coordinate.lon}</span>
        </div>
      ) : (
        <div className="metric-readout">
          <span className="metric-value">{value ?? "—"}</span>
          {unit ? <span className="metric-unit">{unit}</span> : null}
        </div>
      )}
      {note ? <span className="metric-note">{note}</span> : null}
    </div>
  );
}

function statusNote(missing: boolean, stale: boolean, linked: boolean): string | null {
  if (!linked) return "Bağlantı yok";
  if (missing) return null;
  if (stale) return "Veri eski";
  return null;
}

export function MarineTopbar({
  emblemUrl,
  depth,
  sog,
  cog,
  headingDeg,
  hdgUnit,
  pos,
  cursor,
  depthMissing,
  sogMissing,
  cogMissing,
  hdgMissing,
  depthStale,
  sogStale,
  cogStale,
  hdgStale,
  linked,
  theme,
  onThemeToggle,
  maximized,
  onMinimize,
  onMaximizeToggle,
  onClose,
  showWindowControls = true,
}: {
  emblemUrl: string;
  depth: string;
  sog: string;
  cog: string;
  headingDeg: number | null;
  hdgUnit: string;
  pos: { lat: string; lon: string } | null;
  cursor: { lat: string; lon: string } | null;
  depthMissing?: boolean;
  sogMissing?: boolean;
  cogMissing?: boolean;
  hdgMissing?: boolean;
  depthStale?: boolean;
  sogStale?: boolean;
  cogStale?: boolean;
  hdgStale?: boolean;
  linked: boolean;
  theme: "light" | "dark";
  onThemeToggle: () => void;
  maximized: boolean;
  onMinimize: () => void;
  onMaximizeToggle: () => void;
  onClose: () => void;
  showWindowControls?: boolean;
}) {
  const headingLive = headingDeg != null && Number.isFinite(headingDeg) && !hdgMissing;
  const heading = headingLive ? ((headingDeg % 360) + 360) % 360 : null;
  const unitClean = hdgUnit.replace(/°/g, "").trim();
  const sogText = !linked || sogMissing || sog === "--" ? "—" : sog;
  const cogText = !linked || cogMissing ? "—" : padDeg(cog);
  const depthText = !linked || depthMissing || depth === "--" ? "—" : depth;
  const hdgText = !headingLive ? "—" : String(Math.round(heading ?? 0)).padStart(3, "0");

  return (
    <header className="navigation-bar" id="navigationBar">
      <div className="logo-section">
        <img className="brand-logo" src={emblemUrl} alt="IRBIS" draggable={false} />
        <span className="brand-name">IRBIS</span>
      </div>

      <section className="left-metrics" aria-label="Seyir verileri">
        <Metric
          label="SOG · Hız"
          value={sogText}
          unit={sogText === "—" ? undefined : "kn"}
          note={statusNote(!!sogMissing, !!sogStale, linked)}
        />
        <Metric
          label="COG · Rota"
          value={cogText}
          unit={cogText === "—" ? undefined : "°"}
          note={statusNote(!!cogMissing, !!cogStale, linked)}
        />
        <Metric
          label="Derinlik"
          value={depthText}
          unit={depthText === "—" ? undefined : "m"}
          note={statusNote(!!depthMissing, !!depthStale, linked)}
        />
      </section>

      <section className="heading-block" aria-label="Pruva">
        <div className="heading-main">
          <span className="metric-label">HDG · Pruva</span>
          <span className="heading-value">
            {hdgText}
            {hdgText !== "—" ? <span className="metric-unit">° {unitClean || "T"}</span> : null}
          </span>
          {statusNote(!!hdgMissing, !!hdgStale, linked) ? (
            <span className="metric-note">{statusNote(!!hdgMissing, !!hdgStale, linked)}</span>
          ) : null}
        </div>
        <SvgCompass heading={heading} live={headingLive && !hdgStale} />
      </section>

      <section className="right-metrics" aria-label="Konum">
        <Metric
          label="Tekne konumu"
          coordinate={pos ?? { lat: "—", lon: "—" }}
          note={!pos ? (linked ? null : "Bağlantı yok") : null}
        />
        <Metric label="İmleç konumu" coordinate={cursor ?? { lat: "—", lon: "—" }} />
      </section>

      <div className="nav-tools no-drag">
        <button
          type="button"
          className="theme-toggle"
          aria-label={theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"}
          title={theme === "dark" ? "Açık tema" : "Koyu tema"}
          onClick={onThemeToggle}
        >
          {theme === "dark" ? (
            <svg viewBox="0 0 24 24" aria-hidden>
              <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M16 3.5A8.5 8.5 0 1 0 20.5 16 7 7 0 0 1 16 3.5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
          )}
        </button>
        {showWindowControls ? (
          <nav className="window-controls" aria-label="Pencere kontrolleri">
            <button className="window-button" type="button" title="Simge durumuna küçült" aria-label="Simge durumuna küçült" onClick={onMinimize}>
              <svg viewBox="0 0 20 20">
                <path d="M4 10h12" />
              </svg>
            </button>
            <button
              className="window-button"
              type="button"
              title={maximized ? "Geri yükle" : "Ekranı kapla"}
              aria-label={maximized ? "Geri yükle" : "Ekranı kapla"}
              onClick={onMaximizeToggle}
            >
              {maximized ? (
                <svg viewBox="0 0 20 20">
                  <path d="M6 8h8v8H6zM8 6h8v8" fill="none" />
                </svg>
              ) : (
                <svg viewBox="0 0 20 20">
                  <rect x="4" y="4" width="12" height="12" rx="1.1" />
                </svg>
              )}
            </button>
            <button className="window-button close" type="button" title="Kapat" aria-label="Kapat" onClick={onClose}>
              <svg viewBox="0 0 20 20">
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </nav>
        ) : null}
      </div>
    </header>
  );
}
