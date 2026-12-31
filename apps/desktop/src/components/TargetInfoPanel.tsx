import type { AisTarget } from "../hooks/useAis";
import type { RadarStatus } from "../hooks/useRadar";
import { formatRadarRange } from "../radar/haloRanges";

function dash(value: string | number | null | undefined): string {
  if (value == null || value === "") return "—";
  return String(value);
}

function stateLabel(state: string | undefined): string {
  if (state === "transmit") return "Transmit";
  if (state === "warming") return "Isınıyor";
  if (state === "standby") return "Standby";
  return state || "Bekleniyor";
}

function InfoTable({ rows }: { rows: Array<{ k: string; v: string }> }) {
  return (
    <dl className="bridge-info-table">
      {rows.map((row) => (
        <div key={row.k} className="bridge-info-row">
          <dt>{row.k}</dt>
          <dd>{row.v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function TargetInfoPanel({
  radarOpen,
  radarArpa,
  radarLetter,
  radar,
  aisOpen,
  aisCount,
  aisTarget,
  onCloseRadar,
  onCloseAis,
}: {
  radarOpen: boolean;
  radarArpa: boolean;
  radarLetter: "A" | "B";
  radar: RadarStatus | null;
  aisOpen: boolean;
  aisCount: number;
  aisTarget: AisTarget | null;
  onCloseRadar: () => void;
  onCloseAis: () => void;
}) {
  if (!radarOpen && !aisOpen) return null;

  return (
    <div className="bridge-info" role="dialog" aria-label="Hedef bilgisi">
      {radarOpen ? (
        <section className="bridge-info-card">
          <header className="bridge-info-head">
            <div>
              <div className="bridge-info-tag">Radar {radarLetter}</div>
              <strong>{stateLabel(radar?.state)}</strong>
            </div>
            <button type="button" aria-label="Radar bilgi kapat" onClick={onCloseRadar}>
              ×
            </button>
          </header>
          <InfoTable
            rows={[
              { k: "Durum", v: stateLabel(radar?.state) },
              { k: "Menzil", v: formatRadarRange(radar?.rangeM) },
              { k: "Gain", v: radar?.gain != null ? `${radar.gain}${radar.gainAuto ? " · oto" : ""}` : "—" },
              { k: "Sea", v: dash(radar?.sea) },
              { k: "Rain", v: dash(radar?.rain) },
              { k: "Mod", v: dash(radar?.mode) },
              ...(radarArpa
                ? [
                    { k: "ARPA", v: radar?.tracks?.length ? `${radar.tracks.length} iz` : "TTM yok" },
                    { k: "Rapor", v: String(radar?.targetReports ?? 0) },
                  ]
                : []),
            ]}
          />
        </section>
      ) : null}

      {aisOpen ? (
        <section className="bridge-info-card">
          <header className="bridge-info-head">
            <div>
              <div className="bridge-info-tag">AIS</div>
              <strong>{aisTarget?.name || (aisTarget ? `MMSI ${aisTarget.mmsi}` : `${aisCount} hedef`)}</strong>
            </div>
            <button type="button" aria-label="AIS bilgi kapat" onClick={onCloseAis}>
              ×
            </button>
          </header>
          {aisTarget ? (
            <InfoTable
              rows={[
                { k: "Ad", v: dash(aisTarget.name) },
                { k: "MMSI", v: String(aisTarget.mmsi) },
                { k: "Sınıf", v: dash(aisTarget.class) },
                { k: "SOG", v: aisTarget.sogKn != null ? `${aisTarget.sogKn.toFixed(1)} kn` : "—" },
                { k: "COG", v: aisTarget.cogDeg != null ? `${Math.round(aisTarget.cogDeg)}°` : "—" },
                { k: "HDG", v: aisTarget.headingDeg != null ? `${Math.round(aisTarget.headingDeg)}°` : "—" },
                { k: "Durum", v: aisTarget.lost ? "Kayıp" : "Canlı" },
                {
                  k: "Konum",
                  v: `${aisTarget.lat.toFixed(5)}, ${aisTarget.lon.toFixed(5)}`,
                },
              ]}
            />
          ) : (
            <p className="bridge-info-empty">Haritadaki bir AIS hedefine basınca bilgisi burada açılır.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
