import { useEffect, useState } from "react";
import { hasElectronBridge } from "../runtime/bridge";

export type RadarChannelStatus = {
  channel: "A" | "B";
  stateCode: number | null;
  state: "standby" | "transmit" | "warming" | "unknown";
  rangeM: number | null;
  gain: number | null;
  sea: number | null;
  rain: number | null;
  mode: number | null;
  reportAgeMs: number | null;
  spokeAgeMs: number | null;
  imageReady: boolean;
  targetReports: number;
  targetAgeMs: number | null;
  trackFlag: number | null;
  zoneSeen: boolean;
  gainAuto: number | null;
  seaAuto: number | null;
  interference: number | null;
  expansion: number | null;
  seaState: number | null;
  noise: number | null;
  doppler: number | null;
  zones: Array<{ innerM: number; outerM: number; startDeg: number; endDeg: number }>;
};

export type RadarTrack = {
  number: string;
  name: string | null;
  distanceNm: number | null;
  bearingDeg: number | null;
  bearingRef: "T" | "R" | null;
  speedKn: number | null;
  courseDeg: number | null;
  courseRef: "T" | "R" | null;
  cpaNm: number | null;
  tcpaMin: number | null;
  status: string;
  acquisition: "M" | "A" | null;
};

export type RadarStatus = RadarChannelStatus & {
  radarIp: string | null;
  radarSerial: string | null;
  overlay: boolean;
  controllerAgeMs: number | null;
  controllerFresh: boolean;
  sharedControl: boolean;
  tracks: RadarTrack[];
  channels: { A: RadarChannelStatus; B: RadarChannelStatus };
};

export type RadarFrame = {
  width: number;
  height: number;
  rgba: string;
  rangeM: number;
  coordinates: [[number, number], [number, number], [number, number], [number, number]];
};

function sameRadarStatus(prev: RadarStatus | null, next: RadarStatus): boolean {
  if (!prev) return false;
  return (
    prev.channel === next.channel &&
    prev.state === next.state &&
    prev.rangeM === next.rangeM &&
    prev.gain === next.gain &&
    prev.gainAuto === next.gainAuto &&
    prev.sea === next.sea &&
    prev.rain === next.rain &&
    prev.mode === next.mode &&
    prev.overlay === next.overlay &&
    prev.controllerFresh === next.controllerFresh &&
    prev.targetReports === next.targetReports &&
    prev.tracks.length === next.tracks.length &&
    prev.tracks.every((track, index) => {
      const other = next.tracks[index];
      return (
        other &&
        track.number === other.number &&
        track.distanceNm === other.distanceNm &&
        track.bearingDeg === other.bearingDeg &&
        track.status === other.status
      );
    })
  );
}

export function useRadar() {
  const [status, setStatus] = useState<RadarStatus | null>(null);

  useEffect(() => {
    if (!hasElectronBridge()) return;
    const apply = (payload: unknown) => {
      if (!payload) return;
      const next = payload as RadarStatus;
      setStatus((prev) => (sameRadarStatus(prev, next) ? prev : next));
    };
    void window.irbis?.radarStatus?.().then(apply);
    const offStatus = window.irbis?.onRadar?.(apply);
    return () => {
      offStatus?.();
    };
  }, []);

  return { status };
}
