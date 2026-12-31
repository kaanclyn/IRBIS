const dgram = require("node:dgram");
const net = require("node:net");
const os = require("node:os");
const { createAisAssembler } = require("./aisDecode.cjs");

const DEFAULT_PORT = 10110;
const AIS_LOST_MS = 60000;
const TCP_CONNECT_MS = 5000;
const TCP_IDLE_MS = 10000;
const TCP_LINE_MAX = 2048;
const RETRY_SEC = [1, 2, 4, 8, 15, 30];

const SIMRAD_HOST = process.env.IRBIS_SIMRAD_HOST || "169.254.205.130";
const SIMRAD_PORT = Number(process.env.IRBIS_SIMRAD_PORT || DEFAULT_PORT);
const SIMRAD_LOCAL = process.env.IRBIS_SIMRAD_LOCAL || "169.254.50.13";

function checksumOk(sentence) {
  const star = sentence.lastIndexOf("*");
  if (star < 0 || star + 3 > sentence.length) return false;
  if (sentence[0] !== "$" && sentence[0] !== "!") return false;
  const body = sentence.slice(1, star);
  const expected = sentence.slice(star + 1, star + 3).toUpperCase();
  let cs = 0;
  for (let i = 0; i < body.length; i += 1) cs ^= body.charCodeAt(i);
  return cs.toString(16).toUpperCase().padStart(2, "0") === expected;
}

function strip(sentence) {
  const s = sentence.trim();
  const star = s.lastIndexOf("*");
  const core = star >= 0 ? s.slice(0, star) : s;
  return core.startsWith("$") || core.startsWith("!") ? core.slice(1) : core;
}

function sentenceType(body) {
  const comma = body.indexOf(",");
  const tag = comma >= 0 ? body.slice(0, comma) : body;
  return tag.length >= 3 ? tag.slice(-3).toUpperCase() : tag.toUpperCase();
}

function dmToDeg(dm, hemi) {
  if (!dm || dm.length < 3) return undefined;
  const n = Number(dm);
  if (!Number.isFinite(n)) return undefined;
  const deg = Math.trunc(n / 100);
  const minutes = n - deg * 100;
  if (minutes < 0 || minutes >= 60) return undefined;
  let d = deg + minutes / 60;
  if (hemi === "S" || hemi === "W") d = -d;
  if (hemi === "N" || hemi === "S") {
    if (d < -90 || d > 90) return undefined;
  } else if (hemi === "E" || hemi === "W") {
    if (d < -180 || d > 180) return undefined;
  } else {
    return undefined;
  }
  return d;
}

function num(value) {
  if (value == null || String(value).trim() === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function headingOk(value) {
  return value !== undefined && value >= 0 && value < 360;
}

function stamp(value, source, at) {
  return { value, receivedAtUtc: at, source };
}

function applyPatch(state, patch, source, at) {
  const next = { ...state, lastSentenceAtUtc: at };
  if (patch.lat !== undefined) next.lat = stamp(patch.lat, source, at);
  if (patch.lon !== undefined) next.lon = stamp(patch.lon, source, at);
  if (patch.sogKn !== undefined) next.sogKn = stamp(patch.sogKn, source, at);
  if (patch.cogDegTrue !== undefined) next.cogDegTrue = stamp(patch.cogDegTrue, source, at);
  if (patch.headingDegTrue !== undefined) next.headingDegTrue = stamp(patch.headingDegTrue, source, at);
  if (patch.headingDegMagnetic !== undefined) next.headingDegMagnetic = stamp(patch.headingDegMagnetic, source, at);
  if (patch.depthM !== undefined) next.depthM = stamp(patch.depthM, source, at);
  return next;
}

function positionPatch(latRaw, latHemi, lonRaw, lonHemi) {
  const lat = dmToDeg(latRaw, latHemi);
  const lon = dmToDeg(lonRaw, lonHemi);
  if (lat === undefined || lon === undefined) return null;
  return { lat, lon };
}

function parseOwnShipLine(raw) {
  const line = raw.trim();
  if (!line) return null;
  if (!checksumOk(line)) return { error: "checksum" };
  const body = strip(line.split("\r")[0].split("\n")[0]);
  if (!body) return null;
  const type = sentenceType(body);
  const f = body.split(",");

  if (type === "RMC") {
    if (f[2] !== "A") return { invalid: "position" };
    const pos = positionPatch(f[3], f[4], f[5], f[6]);
    if (!pos) return { invalid: "position" };
    const patch = { ...pos };
    const sog = num(f[7]);
    if (sog !== undefined) patch.sogKn = sog;
    const cog = num(f[8]);
    if (headingOk(cog)) patch.cogDegTrue = cog;
    return { patch };
  }
  if (type === "GGA") {
    const fix = num(f[6]);
    if (fix === undefined || fix < 1) return { invalid: "position" };
    const pos = positionPatch(f[2], f[3], f[4], f[5]);
    return pos ? { patch: pos } : { invalid: "position" };
  }
  if (type === "GLL") {
    if (f[6] !== "A") return { invalid: "position" };
    const pos = positionPatch(f[1], f[2], f[3], f[4]);
    return pos ? { patch: pos } : { invalid: "position" };
  }
  if (type === "VTG") {
    const patch = {};
    const cog = num(f[1]);
    if (f[2] === "T" && headingOk(cog)) patch.cogDegTrue = cog;
    const sog = num(f[5]);
    if (f[6] === "N" && sog !== undefined) patch.sogKn = sog;
    return Object.keys(patch).length ? { patch } : null;
  }
  if (type === "HDT") {
    const h = num(f[1]);
    return f[2] === "T" && headingOk(h) ? { patch: { headingDegTrue: h } } : null;
  }
  if (type === "THS") {
    const h = num(f[1]);
    return f[2] === "A" && headingOk(h) ? { patch: { headingDegTrue: h } } : null;
  }
  if (type === "HDM") {
    const h = num(f[1]);
    return f[2] === "M" && headingOk(h) ? { patch: { headingDegMagnetic: h } } : null;
  }
  if (type === "HDG") {
    const h = num(f[1]);
    return headingOk(h) ? { patch: { headingDegMagnetic: h } } : null;
  }
  if (type === "VHW") {
    const patch = {};
    const tru = num(f[1]);
    const mag = num(f[3]);
    if (f[2] === "T" && headingOk(tru)) patch.headingDegTrue = tru;
    if (f[4] === "M" && headingOk(mag)) patch.headingDegMagnetic = mag;
    return Object.keys(patch).length ? { patch } : null;
  }
  if (type === "OSD") {
    const h = num(f[1]);
    if (f[2] !== "A") return { invalid: "heading" };
    return headingOk(h) ? { patch: { headingDegTrue: h } } : null;
  }
  if (type === "DPT") {
    const d = num(f[1]);
    return d !== undefined ? { patch: { depthM: d } } : null;
  }
  if (type === "DBT") {
    const m = num(f[3]);
    if (m !== undefined) return { patch: { depthM: m } };
    const ft = num(f[1]);
    if (ft !== undefined) return { patch: { depthM: ft * 0.3048 } };
    return null;
  }
  if (type === "VDM" || type === "VDO") {
    return { aisBody: body };
  }
  if (type === "TTM") {
    return { ttm: parseTtm(f) };
  }
  return null;
}

function blank(value) {
  return value == null || value === "";
}

function parseTtm(f) {
  const number = blank(f[1]) ? null : f[1];
  if (!number) return null;
  const distance = num(f[2]);
  const bearing = num(f[3]);
  const bearingRef = f[4] === "T" || f[4] === "R" ? f[4] : null;
  const speed = blank(f[5]) ? null : num(f[5]) ?? null;
  const course = blank(f[6]) ? null : num(f[6]) ?? null;
  const courseRef = f[7] === "T" || f[7] === "R" ? f[7] : null;
  const cpa = blank(f[8]) ? null : num(f[8]) ?? null;
  const tcpa = blank(f[9]) ? null : num(f[9]) ?? null;
  const units = f[10] === "N" || f[10] === "K" ? f[10] : null;
  const status = f[12] === "Q" || f[12] === "T" || f[12] === "L" ? f[12] : "unknown";
  const acquisition = f[15] === "M" || f[15] === "A" ? f[15] : null;
  return {
    number,
    name: blank(f[11]) ? null : f[11],
    distanceNm: units === "N" ? distance ?? null : null,
    bearingDeg: headingOk(bearing) || bearing === 0 ? bearing : null,
    bearingRef,
    speedKn: units === "N" ? speed : null,
    courseDeg: course,
    courseRef,
    cpaNm: units === "N" ? cpa : null,
    tcpaMin: tcpa,
    status,
    acquisition,
    measuredAt: blank(f[14]) ? null : f[14],
  };
}

function emptyState(mode) {
  return { mode, msgPerSec: 0, checksumErrors: 0, udpPort: DEFAULT_PORT };
}

function localAddressPresent(ip) {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === "IPv4" && item.address === ip) return true;
    }
  }
  return false;
}

/**
 * @param {{ broadcast: (channel: string, payload: unknown) => void }} opts
 */
function createNmeaService(opts) {
  const port = Number(process.env.IRBIS_NMEA_PORT || DEFAULT_PORT);
  let state = emptyState("waiting");
  /** @type {Map<number, object>} */
  const targets = new Map();
  const ais = createAisAssembler();
  let socket = null;
  let tcp = null;
  let tcpBuf = "";
  let tcpSession = 0;
  let tcpStatus = "closed";
  let retryIndex = 0;
  let retryTimer = null;
  let connectTimer = null;
  let idleTimer = null;
  let lastTcpByteMs = 0;
  let stopped = false;
  let msgCountWindow = 0;
  let checksumErrors = 0;
  /** @type {Map<string, { number: string, name: string | null, distanceNm: number | null, bearingDeg: number | null, bearingRef: string | null, speedKn: number | null, courseDeg: number | null, courseRef: string | null, cpaNm: number | null, tcpaMin: number | null, status: string, acquisition: string | null, measuredAt: string | null, receivedAt: number, source: string }>} */
  const radarTracks = new Map();
  let rateTimer = null;
  let publishTimer = null;

  function upsertAis(decoded, at, source) {
    if (!decoded?.mmsi) return;
    const prev = targets.get(decoded.mmsi) || { mmsi: decoded.mmsi };
    const next = {
      ...prev,
      ...decoded,
      lastSeenUtc: at,
      source,
      lost: false,
    };
    if (decoded.name) next.name = decoded.name;
    if (decoded.callSign) next.callSign = decoded.callSign;
    if (decoded.shipType !== undefined) next.shipType = decoded.shipType;
    if (decoded.lat === undefined && prev.lat !== undefined) next.lat = prev.lat;
    if (decoded.lon === undefined && prev.lon !== undefined) next.lon = prev.lon;
    targets.set(decoded.mmsi, next);
  }

  function pruneLost(nowMs) {
    for (const [mmsi, t] of targets) {
      const age = nowMs - Date.parse(t.lastSeenUtc || 0);
      if (age > AIS_LOST_MS) {
        targets.set(mmsi, { ...t, lost: true });
      }
      if (age > AIS_LOST_MS * 3) targets.delete(mmsi);
    }
  }

  function targetsList() {
    return [...targets.values()]
      .filter((t) => t.lat !== undefined && t.lon !== undefined)
      .map((t) => ({
        mmsi: t.mmsi,
        name: t.name || null,
        class: t.class || null,
        msgType: t.msgType,
        lat: t.lat,
        lon: t.lon,
        sogKn: t.sogKn,
        cogDeg: t.cogDeg,
        headingDeg: t.headingDeg,
        shipType: t.shipType,
        lost: !!t.lost,
        lastSeenUtc: t.lastSeenUtc,
        source: t.source,
      }));
  }

  function publish() {
    pruneLost(Date.now());
    const payload = {
      ...state,
      checksumErrors,
      msgPerSec: state.msgPerSec,
      udpPort: port,
      tcp: {
        status: tcpStatus,
        host: SIMRAD_HOST,
        port: SIMRAD_PORT,
      },
      serverTimeUtc: new Date().toISOString(),
    };
    opts.broadcast("irbis:ownship", payload);
    opts.broadcast("irbis:ais", { targets: targetsList(), count: targets.size });
  }

  function ingest(raw, source) {
    const at = new Date().toISOString();
    const parsed = parseOwnShipLine(raw);
    if (!parsed) return;
    if (parsed.error === "checksum") {
      checksumErrors += 1;
      return;
    }
    msgCountWindow += 1;
    if (parsed.aisBody) {
      const decoded = ais.feed(parsed.aisBody);
      if (decoded) upsertAis(decoded, at, source);
      state = { ...state, mode: "live" };
      return;
    }
    if (parsed.ttm) {
      const key = `${source}:${parsed.ttm.number}`;
      radarTracks.set(key, { ...parsed.ttm, receivedAt: Date.now(), source });
      state = { ...state, mode: "live" };
      return;
    }
    if (parsed.invalid === "position") {
      const next = { ...state };
      delete next.lat;
      delete next.lon;
      state = next;
      return;
    }
    if (parsed.invalid === "heading") {
      const next = { ...state };
      delete next.headingDegTrue;
      state = next;
      return;
    }
    if (!parsed.patch) return;
    state = applyPatch(state, parsed.patch, source, at);
    state = { ...state, mode: "live" };
  }

  function clearTcpTimers() {
    if (retryTimer) clearTimeout(retryTimer);
    if (connectTimer) clearTimeout(connectTimer);
    if (idleTimer) clearInterval(idleTimer);
    retryTimer = null;
    connectTimer = null;
    idleTimer = null;
  }

  function scheduleReconnect(reason) {
    if (stopped || retryTimer) return;
    const wait = RETRY_SEC[Math.min(retryIndex, RETRY_SEC.length - 1)];
    retryIndex += 1;
    tcpStatus = "connecting";
    console.log(`[irbis] Simrad TCP yeniden ${wait}s (${reason})`);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      connectTcp();
    }, wait * 1000);
  }

  function closeTcp() {
    const sock = tcp;
    tcp = null;
    tcpBuf = "";
    if (!sock) return;
    sock.removeAllListeners();
    try {
      sock.destroy();
    } catch {
      /* ignore */
    }
  }

  function armIdleWatch(session) {
    if (idleTimer) clearInterval(idleTimer);
    idleTimer = setInterval(() => {
      if (session !== tcpSession || !tcp) return;
      if (Date.now() - lastTcpByteMs > TCP_IDLE_MS) {
        console.log("[irbis] Simrad TCP veri yok, yeniden bağlanıyor");
        closeTcp();
        tcpStatus = "connecting";
        scheduleReconnect("idle");
      }
    }, 1000);
  }

  function feedTcp(chunk, session) {
    if (session !== tcpSession) return;
    lastTcpByteMs = Date.now();
    tcpBuf += chunk;
    if (tcpBuf.length > TCP_LINE_MAX * 4) {
      const next = tcpBuf.search(/[$!]/);
      tcpBuf = next >= 0 ? tcpBuf.slice(next) : "";
    }
    while (true) {
      const idx = tcpBuf.search(/[\r\n]/);
      if (idx < 0) {
        if (tcpBuf.length > TCP_LINE_MAX) tcpBuf = "";
        break;
      }
      const line = tcpBuf.slice(0, idx).trim();
      tcpBuf = tcpBuf.slice(idx).replace(/^[\r\n]+/, "");
      if (!line) continue;
      if (line.length > TCP_LINE_MAX) continue;
      ingest(line, `tcp:${SIMRAD_HOST}:${SIMRAD_PORT}`);
    }
  }

  function connectTcp() {
    if (stopped) return;
    closeTcp();
    clearTcpTimers();
    const session = ++tcpSession;
    tcpStatus = "connecting";
    const sock = net.connect({
      host: SIMRAD_HOST,
      port: SIMRAD_PORT,
      family: 4,
      localAddress: localAddressPresent(SIMRAD_LOCAL) ? SIMRAD_LOCAL : undefined,
    });
    tcp = sock;
    connectTimer = setTimeout(() => {
      if (session !== tcpSession) return;
      console.log("[irbis] Simrad TCP bağlantı süresi doldu");
      closeTcp();
      scheduleReconnect("timeout");
    }, TCP_CONNECT_MS);

    sock.on("connect", () => {
      if (session !== tcpSession) return;
      if (connectTimer) clearTimeout(connectTimer);
      connectTimer = null;
      tcpStatus = "connected";
      lastTcpByteMs = Date.now();
      retryIndex = 0;
      console.log(`[irbis] Simrad TCP bağlı ${SIMRAD_HOST}:${SIMRAD_PORT}`);
      armIdleWatch(session);
    });
    sock.on("data", (buf) => {
      if (session !== tcpSession) return;
      if (tcpStatus === "connected") tcpStatus = "receiving";
      feedTcp(buf.toString("utf8"), session);
    });
    sock.on("error", (err) => {
      if (session !== tcpSession) return;
      console.error("[irbis] Simrad TCP hata", err.message);
    });
    sock.on("close", () => {
      if (session !== tcpSession) return;
      closeTcp();
      if (stopped) return;
      tcpStatus = "connecting";
      scheduleReconnect("close");
    });
  }

  function start() {
    stopped = false;
    socket = dgram.createSocket({ type: "udp4", reuseAddr: true });
    socket.on("message", (buf, rinfo) => {
      const text = buf.toString("utf8");
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) ingest(line, `udp:${rinfo.address}:${port}`);
      }
    });
    socket.on("error", (err) => {
      console.error("[irbis] nmea udp error", err.message);
    });
    socket.bind(port, "0.0.0.0", () => {
      console.log(`[irbis] NMEA UDP listening 0.0.0.0:${port}`);
    });

    rateTimer = setInterval(() => {
      state = { ...state, msgPerSec: msgCountWindow, checksumErrors };
      msgCountWindow = 0;
    }, 1000);

    publishTimer = setInterval(publish, 250);
    connectTcp();
    publish();
  }

  function stop() {
    stopped = true;
    tcpSession += 1;
    clearTcpTimers();
    closeTcp();
    tcpStatus = "closed";
    if (rateTimer) clearInterval(rateTimer);
    if (publishTimer) clearInterval(publishTimer);
    try {
      socket?.close();
    } catch {
      /* ignore */
    }
    socket = null;
  }

  function getState() {
    return {
      ...state,
      checksumErrors,
      udpPort: port,
      tcp: { status: tcpStatus, host: SIMRAD_HOST, port: SIMRAD_PORT },
    };
  }

  function getAis() {
    return { targets: targetsList(), count: targets.size };
  }

  function getRadarTracks() {
    const now = Date.now();
    const tracks = [];
    for (const [key, track] of radarTracks) {
      if (now - track.receivedAt > 30000) {
        radarTracks.delete(key);
        continue;
      }
      tracks.push(track);
    }
    return tracks;
  }

  return { start, stop, getState, getAis, getRadarTracks, port };
}

module.exports = { createNmeaService, DEFAULT_PORT };
