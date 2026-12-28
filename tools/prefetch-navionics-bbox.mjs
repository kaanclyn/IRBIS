/**
 * Bulk-prefetch Navionics seachart tiles into bizim-harita.
 * Resume-safe: skips PNG files that already exist (>100 bytes).
 *
 * Usage:
 *   node tools/prefetch-navionics-bbox.mjs
 *   node tools/prefetch-navionics-bbox.mjs --z 16,17 --concurrency 10
 */
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const NavionicsTileServer = require("../vendor/navionics/NavionicsTileServer.js");

const SEACHART = { transparent: "false", ugc: "false", layer: "0", du: "1", sd: "2", sa: "false" };
const SONARCHART = { transparent: "true", ugc: "false", layer: "1", du: "1", sd: "2", sa: "false" };

/** Varsayılan: İzmir + Çeşme + Urla (+ Aliağa). --bbox W,S,E,N ile değiştir. */
const DEFAULT_BBOX = { west: 25.8, east: 27.6, south: 37.7, north: 39.0 };
const DEFAULT_ZOOMS = [16, 17, 18];

function arg(name, fallback = null) {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return fallback;
}

function parseBBox() {
  const raw = arg("--bbox", null);
  if (!raw) return { ...DEFAULT_BBOX };
  const p = raw.split(",").map((s) => Number(s.trim()));
  if (p.length !== 4 || p.some((n) => !Number.isFinite(n))) {
    throw new Error("--bbox W,S,E,N beklenir (örn. 24.5,35.5,29.5,40.5)");
  }
  const [west, south, east, north] = p;
  if (!(west < east && south < north)) throw new Error("Geçersiz bbox");
  return { west, south, east, north };
}

function lonLatToTile(lon, lat, z) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return { x, y };
}

function tileRange(bbox, z) {
  const tl = lonLatToTile(bbox.west, bbox.north, z);
  const br = lonLatToTile(bbox.east, bbox.south, z);
  return {
    x0: Math.min(tl.x, br.x),
    x1: Math.max(tl.x, br.x),
    y0: Math.min(tl.y, br.y),
    y1: Math.max(tl.y, br.y),
  };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function fmtBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

async function main() {
  const cacheDir =
    process.env.IRBIS_NAVIONICS_CACHE?.trim() ||
    path.join(os.homedir(), "Documents", "NDataReader", "bizim-harita");
  const BBOX = parseBBox();
  const zooms = (arg("--z", DEFAULT_ZOOMS.join(",")) || "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 22);
  // Browse-benzeri tempo: düşük concurrency (varsayılan 4). 28+ → Garmin 429.
  const concurrency = Math.max(1, Math.min(8, Number(arg("--concurrency", "4")) || 4));
  const delayMs = Math.max(0, Number(arg("--delay-ms", "40")) || 40);
  const logName = arg("--log", "prefetch-izmir.log");
  const layer = arg("--layer", "navionics") === "sonar" ? "sonar" : "navionics";
  const chartParams = layer === "sonar" ? SONARCHART : SEACHART;

  if (!zooms.length) {
    console.error("No zoom levels");
    process.exit(1);
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  const logPath = path.join(cacheDir, logName);
  const log = (msg) => {
    const line = `[${new Date().toISOString()}] ${msg}`;
    console.log(line);
    fs.appendFileSync(logPath, line + "\n");
  };

  const server = new NavionicsTileServer(18765, cacheDir);
  server.setOfflineOnly(false);
  const tokOk = await server.refreshTokens();
  if (!tokOk) {
    log("ERROR: Navionics token alınamadı");
    process.exit(1);
  }
  log(
    `START layer=${layer} bbox=${JSON.stringify(BBOX)} zooms=${zooms.join(",")} concurrency=${concurrency} delayMs=${delayMs} cache=${cacheDir} (NDataReader/NavionicsTileServer)`,
  );

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;
  let bytes = 0;
  let consecutiveFail = 0;
  const t0 = Date.now();

  async function refreshIfNeeded() {
    const left = (server.state.exp || 0) - Date.now() / 1000;
    if (left < 300) {
      log(`token refresh (left=${left.toFixed(0)}s)`);
      await server.refreshTokens();
    }
  }

  for (const z of zooms) {
    const { x0, x1, y0, y1 } = tileRange(BBOX, z);
    const total = (x1 - x0 + 1) * (y1 - y0 + 1);
    log(`z${z} grid x=${x0}..${x1} y=${y0}..${y1} tiles=${total}`);

    /** @type {{x:number,y:number}[]} */
    const queue = [];
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const fp = path.join(cacheDir, layer, String(z), String(x), `${y}.png`);
        try {
          if (fs.existsSync(fp) && fs.statSync(fp).size > 100) {
            skipped++;
            continue;
          }
        } catch (_) {}
        queue.push({ x, y });
      }
    }
    log(`z${z} todo=${queue.length} already=${total - queue.length}`);

    let idx = 0;
    let processed = 0;
    const attempts = new Map(); // "x,y" -> attempts
    const MAX_RETRY = 6;
    const startDl = downloaded;

    async function coolDown(sec, why) {
      if (globalThis.__navBackoff) {
        while (globalThis.__navBackoff) await sleep(400);
        return;
      }
      globalThis.__navBackoff = true;
      log(`WARN: ${why} — ${sec}s backoff + token refresh`);
      try {
        await server.refreshTokens();
      } catch (_) {}
      await sleep(sec * 1000);
      consecutiveFail = 0;
      globalThis.__navBackoff = false;
    }

    async function worker() {
      while (true) {
        const i = idx++;
        if (i >= queue.length) break;
        const { x, y } = queue[i];
        const key = `${x},${y}`;
        if (processed % 200 === 0) await refreshIfNeeded();
        while (globalThis.__navBackoff) await sleep(400);

        try {
          const r = await server.fetchTile(String(z), String(x), String(y), chartParams, layer);
          const miss = r.offlineMiss || !r.buf || r.buf.length < 100;
          if (miss) {
            failed++;
            consecutiveFail++;
            const n = (attempts.get(key) || 0) + 1;
            attempts.set(key, n);
            if (n < MAX_RETRY) queue.push({ x, y });
          } else if (r.fromCache) {
            skipped++;
            consecutiveFail = 0;
          } else {
            downloaded++;
            bytes += r.buf.length;
            consecutiveFail = 0;
          }
        } catch (e) {
          failed++;
          consecutiveFail++;
          const n = (attempts.get(key) || 0) + 1;
          attempts.set(key, n);
          if (n < MAX_RETRY) queue.push({ x, y });
          if (consecutiveFail === 1 || consecutiveFail % 100 === 0) {
            log(`fail z${z}/${x}/${y}: ${e.message || e}`);
          }
        }

        if (delayMs) await sleep(delayMs);
        processed++;
        if (consecutiveFail >= 20) await coolDown(120, "rate-limit");

        if (processed % 500 === 0) {
          const elapsed = (Date.now() - t0) / 1000;
          const rate = downloaded / Math.max(1, elapsed);
          const left = Math.max(0, queue.length - idx);
          const etaMin = rate > 0 ? left / rate / 60 : 0;
          log(
            `z${z} dl=${downloaded} (+${downloaded - startDl}) skip=${skipped} fail=${failed} · ${fmtBytes(bytes)} · ${rate.toFixed(1)} ok/s · ETA~${etaMin.toFixed(0)}m · qLeft=${left}`,
          );
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    log(`z${z} DONE · dl=${downloaded} failAttempts=${failed}`);
  }

  const elapsed = ((Date.now() - t0) / 1000 / 60).toFixed(1);
  log(
    `ALL DONE in ${elapsed} min · downloaded=${downloaded} skipped=${skipped} failed=${failed} · ${fmtBytes(bytes)}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
