const NM_M = 1852;

/** HALO 24 scales: verified short steps plus NM scales up to 48 NM. */
export const HALO24_RANGE_STEPS_M = [
  50,
  75,
  100,
  Math.round(NM_M / 8),
  Math.round(NM_M / 4),
  Math.round(NM_M / 2),
  Math.round(NM_M * 0.75),
  NM_M,
  Math.round(NM_M * 1.5),
  NM_M * 2,
  NM_M * 3,
  NM_M * 4,
  NM_M * 6,
  NM_M * 8,
  NM_M * 12,
  NM_M * 16,
  NM_M * 24,
  NM_M * 36,
  NM_M * 48,
];

export function formatRadarRange(metres: number | null | undefined): string {
  if (metres == null || !Number.isFinite(metres)) return "—";
  if (metres < 1000) return `${Math.round(metres)} m`;
  const nm = metres / NM_M;
  const digits = nm >= 10 ? 0 : nm >= 1 ? 1 : 2;
  return `${nm.toFixed(digits)} NM`;
}

export function nextHaloRange(currentM: number | null | undefined, dir: 1 | -1): number {
  const current = currentM ?? HALO24_RANGE_STEPS_M[0];
  if (dir > 0) {
    return HALO24_RANGE_STEPS_M.find((step) => step > current + 1) ?? HALO24_RANGE_STEPS_M[HALO24_RANGE_STEPS_M.length - 1];
  }
  return [...HALO24_RANGE_STEPS_M].reverse().find((step) => step < current - 1) ?? HALO24_RANGE_STEPS_M[0];
}
