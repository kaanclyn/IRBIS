import type { ReactNode } from "react";
import { AisShipIcon, RadarIcon, RadarIconAB, RadarIconInfo, RadarIconMarpa } from "./DockIcons";

export type ViewMode = "map" | "map-cam-pip" | "split" | "camera" | "camera-map-pip";

const VIEW_LABEL: Record<ViewMode, string> = {
  map: "Harita",
  "map-cam-pip": "Harita",
  split: "Bölünmüş",
  camera: "Kamera",
  "camera-map-pip": "Kamera",
};

function DockBtn({
  label,
  title,
  active,
  pressed,
  expanded,
  tone,
  onClick,
  buttonRef,
  children,
}: {
  label: string;
  title: string;
  active?: boolean;
  pressed?: boolean;
  expanded?: boolean;
  tone?: "ok" | "warn" | "error";
  onClick: () => void;
  buttonRef?: (node: HTMLButtonElement | null) => void;
  children: ReactNode;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`dock-icon-btn${active ? " active" : ""}${tone ? ` tone-${tone}` : ""}`}
      title={title}
      aria-label={title}
      aria-pressed={pressed}
      aria-expanded={expanded}
      onClick={onClick}
    >
      {children}
      <span className="dock-btn-label">{label}</span>
    </button>
  );
}

export function CommandBar({
  viewMode,
  viewTitle,
  aisOn,
  radarLetter,
  radarMenuOpen,
  radarArpa,
  radarInfo,
  radarStateLabel,
  radarPending,
  panelOpen,
  clock,
  date,
  settingsRef,
  onCycleView,
  onCenterOwn,
  onCycleCamera,
  onToggleAis,
  onRadarTx,
  onToggleRadarMenu,
  onToggleChannel,
  onToggleArpa,
  onToggleInfo,
  onToggleSettings,
}: {
  viewMode: ViewMode;
  viewTitle: string;
  aisOn: boolean;
  radarLetter: "A" | "B";
  radarMenuOpen: boolean;
  radarArpa: boolean;
  radarInfo: boolean;
  radarStateLabel: string;
  radarPending: boolean;
  panelOpen: boolean;
  clock: string;
  date: string;
  settingsRef: (node: HTMLButtonElement | null) => void;
  onCycleView: () => void;
  onCenterOwn: () => void;
  onCycleCamera: () => void;
  onToggleAis: () => void;
  onRadarTx: () => void;
  onToggleRadarMenu: () => void;
  onToggleChannel: () => void;
  onToggleArpa: () => void;
  onToggleInfo: () => void;
  onToggleSettings: () => void;
}) {
  const txActive = radarStateLabel === "Yayında" || radarStateLabel === "Isınıyor";
  return (
    <nav className="dock-bar no-drag" aria-label="Ana menü">
      <div className="dock-island">
        <DockBtn label={VIEW_LABEL[viewMode]} title={viewTitle} active onClick={onCycleView}>
          <ViewModeIcon mode={viewMode} />
        </DockBtn>
        <DockBtn label="Tekne" title="Tekneye dön" onClick={onCenterOwn}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M12 3v3M12 18v3M3 12h3M18 12h3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </DockBtn>
        <DockBtn label="Kamera" title="Aktif kamerayı değiştir" onClick={onCycleCamera}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <rect x="3" y="7" width="13" height="10" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M16 10.5 21 8v8l-5-2.5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
        </DockBtn>
        <DockBtn label="AIS" title={aisOn ? "AIS açık" : "AIS kapalı"} active={aisOn} pressed={aisOn} onClick={onToggleAis}>
          <AisShipIcon />
        </DockBtn>
        <div className={`dock-radar${radarMenuOpen ? " open" : ""}`}>
          <DockBtn
            label={radarPending ? "Bekleniyor" : txActive ? "Bekleme" : "Yayın"}
            title={radarPending ? "Yanıt bekleniyor" : txActive ? "Radarı beklemeye al" : "Radar yayını başlat"}
            active={txActive}
            tone={radarPending ? "warn" : txActive ? "ok" : undefined}
            onClick={onRadarTx}
          >
            <RadarIcon />
          </DockBtn>
          <button
            type="button"
            className={`dock-icon-btn dock-radar-caret${radarMenuOpen ? " active" : ""}`}
            title={radarMenuOpen ? "Radar menüsünü kapat" : "Radar menüsünü aç"}
            aria-label={radarMenuOpen ? "Radar menüsünü kapat" : "Radar menüsünü aç"}
            aria-expanded={radarMenuOpen}
            onClick={onToggleRadarMenu}
          >
            <span className="dock-radar-caret-glyph" aria-hidden>
              {radarMenuOpen ? "‹" : "›"}
            </span>
          </button>
          <div className="dock-radar-extra" aria-hidden={!radarMenuOpen}>
            <DockBtn label={`Kanal ${radarLetter}`} title={`Radar ${radarLetter}. A ile B arasında geç`} active onClick={onToggleChannel}>
              <RadarIconAB letter={radarLetter} />
            </DockBtn>
            <DockBtn label="ARPA" title="ARPA katmanı" active={radarArpa} pressed={radarArpa} onClick={onToggleArpa}>
              <RadarIconMarpa />
            </DockBtn>
            <DockBtn label="Bilgi" title="Radar bilgi katmanı" active={radarInfo} pressed={radarInfo} onClick={onToggleInfo}>
              <RadarIconInfo />
            </DockBtn>
          </div>
        </div>
        <span className={`dock-radar-state${radarPending ? " pending" : ""}`}>{radarPending ? "Yanıt bekleniyor" : radarStateLabel}</span>
        <div className="dock-clock">
          <strong>{clock}</strong>
          <span>{date}</span>
        </div>
        <DockBtn
          label="Ayarlar"
          title="Ayarlar"
          active={panelOpen}
          pressed={panelOpen}
          buttonRef={settingsRef}
          onClick={onToggleSettings}
        >
          <SettingsGlyph />
        </DockBtn>
      </div>
    </nav>
  );
}

function SettingsGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.07 7.07 0 0 0-1.63-.94l-.36-2.54A.5.5 0 0 0 13.8 2h-3.6a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.13.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.8 8.48a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.92 14.66a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.43.34.68.22l2.39-.96c.5.39 1.04.7 1.63.94l.36 2.54c.05.24.26.42.5.42h3.6c.24 0 .45-.18.5-.42l.36-2.54c.59-.24 1.13-.55 1.63-.94l2.39.96c.25.12.54.02.68-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z" />
    </svg>
  );
}

function ViewModeIcon({ mode }: { mode: ViewMode }) {
  const stroke = "currentColor";
  switch (mode) {
    case "map":
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <rect x="3" y="4" width="18" height="16" rx="2.5" fill="none" stroke={stroke} strokeWidth="1.8" />
          <path d="M3 10.5h18M12 4v16" fill="none" stroke={stroke} strokeWidth="1.2" opacity="0.45" />
        </svg>
      );
    case "map-cam-pip":
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <rect x="2.5" y="3.5" width="19" height="17" rx="2.5" fill="none" stroke={stroke} strokeWidth="1.8" />
          <rect x="13" y="12" width="7" height="6.5" rx="1.2" fill="currentColor" opacity="0.85" />
        </svg>
      );
    case "split":
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <rect x="2.5" y="3.5" width="19" height="17" rx="2.5" fill="none" stroke={stroke} strokeWidth="1.8" />
          <path d="M12 3.5v17" stroke={stroke} strokeWidth="1.8" />
        </svg>
      );
    case "camera":
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <rect x="2.5" y="6" width="14" height="12" rx="2.2" fill="none" stroke={stroke} strokeWidth="1.8" />
          <path d="M16.5 10l5-2.5v9L16.5 14z" fill="none" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case "camera-map-pip":
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <rect x="2.5" y="3.5" width="19" height="17" rx="2.5" fill="none" stroke={stroke} strokeWidth="1.8" />
          <rect x="13" y="12" width="7" height="6.5" rx="1.2" fill="none" stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
  }
}
