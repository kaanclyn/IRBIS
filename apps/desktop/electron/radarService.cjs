const dgram = require("node:dgram");
const os = require("node:os");

const IFACE = process.env.IRBIS_RADAR_IFACE || "169.254.50.13";
const SPOKES = 2048;
const SAMPLES = 1024;
const LINE = 536;
const HEADER = 8;
const PPI = 512;
const STALE_MS = 3000;
const REPORT_STALE_MS = 5000;
const CONTROLLER_STALE_MS = 8000;
const DISCOVERY_LISTEN_MS = 2000;
const NM_M = 1852;
const HALO24_RANGE_STEPS_M = [
  50, 75, 100,
  Math.round(NM_M / 8), Math.round(NM_M / 4), Math.round(NM_M / 2), Math.round(NM_M * 0.75),
  NM_M, Math.round(NM_M * 1.5), NM_M * 2, NM_M * 3, NM_M * 4, NM_M * 6, NM_M * 8,
  NM_M * 12, NM_M * 16, NM_M * 24, NM_M * 36, NM_M * 48,
];

const DEFAULTS = {
  B: {
    imageGroup: "236.6.7.8",
    imagePort: 6678,
    reportGroup: "236.6.7.9",
    reportPort: 6679,
    controlGroup: "236.6.7.10",
    controlPort: 6680,
    targetGroup: "236.6.7.19",
    targetPort: 6689,
  },
  A: {
    imageGroup: "236.6.7.13",
    imagePort: 6001,
    reportGroup: "236.6.7.13",
    reportPort: 6003,
    controlGroup: "236.6.7.14",
    controlPort: 6002,
    targetGroup: "236.6.7.13",
    targetPort: 6006,
  },
};

function ifacePresent(ip) {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === "IPv4" && item.address === ip) return true;
    }
  }
  return false;
}

function colorFor(sample) {
  if (sample <= 0) return 0;
  const t = sample / 15;
  const r = Math.round(40 + t * 215);
  const g = Math.round(180 + t * 50);
  const b = Math.round(40 + (1 - t) * 40);
  const a = Math.round(70 + t * 170);
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

function emptyChannel(spec) {
  return {
    spec: { ...spec },
    stateCode: null,
    rangeM: null,
    gain: null,
    sea: null,
    rain: null,
    mode: null,
    gainAuto: null,
    seaAuto: null,
    interference: null,
    expansion: null,
    seaState: null,
    noise: null,
    doppler: null,
    zones: [],
    reportAt: 0,
    spokeAt: 0,
    spokeLines: 0,
    datagrams: 0,
    targetReports: 0,
    targetAt: 0,
    trackFlag: null,
    zoneSeen: false,
    polar: new Uint8Array(SPOKES * SAMPLES),
    seen: new Uint8Array(SPOKES),
  };
}

function stateName(code) {
  if (code === 1) return "standby";
  if (code === 2) return "transmit";
  if (code === 5) return "warming";
  return "unknown";
}

function parseBeacon(msg) {
  if (msg.length < 36 || msg[0] !== 0x01 || msg[1] !== 0xb2) return null;
  const found = [];
  for (let i = 0; i < msg.length - 5; i += 1) {
    if (msg[i] !== 0xec || msg[i + 1] !== 0x06 || msg[i + 2] !== 0x07) continue;
    found.push({
      group: `${msg[i]}.${msg[i + 1]}.${msg[i + 2]}.${msg[i + 3]}`,
      port: msg.readUInt16BE(i + 4),
    });
  }
  if (!found.length) return null;
  const next = {
    A: { ...DEFAULTS.A },
    B: { ...DEFAULTS.B },
  };
  for (const item of found) {
    const channel = item.port >= 6000 && item.port < 6100 ? "A" : item.port >= 6678 && item.port <= 6690 ? "B" : null;
    if (!channel) continue;
    const spec = next[channel];
    if (item.port === spec.imagePort || item.port === DEFAULTS[channel].imagePort) {
      spec.imageGroup = item.group;
      spec.imagePort = item.port;
    } else if (item.port === DEFAULTS[channel].reportPort) {
      spec.reportGroup = item.group;
      spec.reportPort = item.port;
    } else if (item.port === DEFAULTS[channel].controlPort) {
      spec.controlGroup = item.group;
      spec.controlPort = item.port;
    } else if (item.port === DEFAULTS[channel].targetPort) {
      spec.targetGroup = item.group;
      spec.targetPort = item.port;
    }
  }
  const serial = msg.subarray(2, 18).toString("ascii").replace(/\0/g, "").trim();
  return { serial, channels: next };
}

/**
 * @param {{
 *   broadcast: (channel: string, payload: unknown) => void,
 *   getNav: () => { lat?: number, lon?: number, heading?: number, fresh?: boolean },
 * }} opts
 */
function createRadarService(opts) {
  const channels = {
    A: emptyChannel(DEFAULTS.A),
    B: emptyChannel(DEFAULTS.B),
  };
  let channel = "B";
  let radarIp = null;
  let radarSerial = null;
  let beaconAt = 0;
  let controllerAt = 0;
  let sharedControl = false;
  let overlay = false;
  let listenStartedAt = 0;
  let stopped = true;
  let timer = null;
  let control = null;
  let discovery = null;
  let discoveryTries = 0;
  /** @type {import('node:dgram').Socket[]} */
  const sockets = [];

  function selected() {
    return channels[channel];
  }

  function channelStatus(id) {
    const item = channels[id];
    const now = Date.now();
    return {
      channel: id,
      stateCode: item.stateCode,
      state: stateName(item.stateCode),
      rangeM: item.rangeM,
      gain: item.gain,
      sea: item.sea,
      rain: item.rain,
      mode: item.mode,
      gainAuto: item.gainAuto,
      seaAuto: item.seaAuto,
      interference: item.interference,
      expansion: item.expansion,
      seaState: item.seaState,
      noise: item.noise,
      doppler: item.doppler,
      zones: item.zones,
      reportAgeMs: item.reportAt ? now - item.reportAt : null,
      spokeAgeMs: item.spokeAt ? now - item.spokeAt : null,
      spokeLines: item.spokeLines,
      imageReady: item.spokeAt > 0 && now - item.spokeAt < STALE_MS,
      targetReports: item.targetReports,
      targetAgeMs: item.targetAt ? now - item.targetAt : null,
      trackFlag: item.trackFlag,
      zoneSeen: item.zoneSeen,
      image: `${item.spec.imageGroup}:${item.spec.imagePort}`,
      control: `${item.spec.controlGroup}:${item.spec.controlPort}`,
    };
  }

  function statusPayload() {
    const now = Date.now();
    const current = channelStatus(channel);
    return {
      ...current,
      radarIp,
      radarSerial,
      overlay,
      beaconAgeMs: beaconAt ? now - beaconAt : null,
      controllerAgeMs: controllerAt ? now - controllerAt : null,
      controllerFresh: controllerAt > 0 && now - controllerAt <= CONTROLLER_STALE_MS,
      sharedControl,
      tracks: typeof opts.getTracks === "function" ? opts.getTracks() : [],
      channels: {
        A: channelStatus("A"),
        B: channelStatus("B"),
      },
    };
  }

  function publishStatus() {
    opts.broadcast("irbis:radar", statusPayload());
  }

  function decodeImage(id, msg) {
    if (msg.length < HEADER + LINE) return;
    if ((msg.length - HEADER) % LINE !== 0) return;
    const item = channels[id];
    const lines = (msg.length - HEADER) / LINE;
    const now = Date.now();
    for (let i = 0; i < lines; i += 1) {
      const off = HEADER + i * LINE;
      const marker = msg[off] === 0x18 && (msg[off + 1] === 0x02 || msg[off + 1] === 0xc2);
      if (!marker) continue;
      const raw = msg.readUInt16LE(off + 8);
      const index = Math.floor(raw / 2) % SPOKES;
      const base = index * SAMPLES;
      const data = off + 24;
      for (let s = 0; s < 512; s += 1) {
        const b = msg[data + s];
        item.polar[base + s * 2] = b & 0x0f;
        item.polar[base + s * 2 + 1] = b >> 4;
      }
      item.seen[index] = 1;
      item.spokeLines += 1;
    }
    item.spokeAt = now;
    item.datagrams += 1;
  }

  function parseReport(id, msg, rinfo) {
    const item = channels[id];
    radarIp = rinfo.address;
    item.reportAt = Date.now();
    if (msg.length >= 3 && msg[0] === 0x01 && msg[1] === 0xc4) {
      item.stateCode = msg[2];
    }
    if (msg.length >= 23 && msg[0] === 0x02 && msg[1] === 0xc4) {
      const dm = msg.readUInt32LE(2);
      if (dm > 0 && dm < 2000000) {
        const nextRange = dm / 10;
        if (item.rangeM && item.rangeM !== nextRange) {
          item.polar.fill(0);
          item.seen.fill(0);
        }
        item.rangeM = nextRange;
      }
      item.mode = msg[7];
      item.gainAuto = msg[8];
      item.gain = msg[12];
      item.seaAuto = msg[13];
      item.sea = msg[17];
      item.rain = msg[22];
      if (msg.length >= 39) {
        item.interference = msg[34];
        item.expansion = msg[38];
      }
    }
    if (msg.length >= 19 && msg[0] === 0x08 && msg[1] === 0xc4) {
      item.seaState = msg[2];
      item.noise = msg[12];
      item.doppler = msg[18];
    }
  }

  function parseTarget(id, msg) {
    if (msg.length < 2 || msg[1] !== 0xd4) return;
    const item = channels[id];
    item.targetReports += 1;
    item.targetAt = Date.now();
    if (msg[0] === 0x05 && msg.length >= 9) item.trackFlag = msg[8];
    if (msg[0] === 0x01 && msg.length >= 56) {
      item.zoneSeen = true;
      item.zones = parseZones(msg);
    }
  }

  function parseZones(msg) {
    const zones = [];
    for (const start of [18, 34]) {
      if (msg.length < start + 12) break;
      const innerM = msg.readUInt32LE(start);
      const outerM = msg.readUInt32LE(start + 4);
      const startDeg = msg.readUInt16LE(start + 8) / 10;
      const endDeg = msg.readUInt16LE(start + 10) / 10;
      if (outerM > 0 && outerM < 200000) {
        zones.push({ innerM, outerM, startDeg, endDeg });
      }
    }
    return zones;
  }

  function join(group, port, onMsg) {
    const sock = dgram.createSocket({ type: "udp4", reuseAddr: true });
    sockets.push(sock);
    sock.on("message", onMsg);
    sock.on("error", (err) => console.error("[irbis] radar udp", err.message));
    sock.bind(port, "0.0.0.0", () => {
      try {
        sock.addMembership(group, ifacePresent(IFACE) ? IFACE : undefined);
      } catch (err) {
        console.error("[irbis] radar membership", group, err.message);
      }
    });
    return sock;
  }

  function sendDiscovery() {
    if (!discovery || discoveryTries >= 3 || beaconAt) return;
    if (Date.now() - listenStartedAt < DISCOVERY_LISTEN_MS) return;
    discoveryTries += 1;
    discovery.send(Buffer.from([0x01, 0xb1]), 6878, "236.6.7.5", (err) => {
      if (err) console.error("[irbis] radar discovery", err.message);
    });
  }

  function applyBeacon(msg, rinfo) {
    const parsed = parseBeacon(msg);
    if (!parsed) return;
    radarSerial = parsed.serial || radarSerial;
    radarIp = rinfo.address;
    beaconAt = Date.now();
    for (const id of ["A", "B"]) {
      channels[id].spec = { ...channels[id].spec, ...parsed.channels[id] };
    }
    publishStatus();
  }

  function renderFrame() {
    if (!overlay) return;
    const nav = opts.getNav() || {};
    const item = selected();
    const freshSpoke = item.spokeAt && Date.now() - item.spokeAt < STALE_MS;
    if (!freshSpoke || !nav.fresh || nav.lat == null || nav.lon == null || nav.heading == null || !item.rangeM) {
      opts.broadcast("irbis:radar-frame", null);
      return;
    }
    const rgba = Buffer.alloc(PPI * PPI * 4);
    const half = PPI / 2;
    const heading = nav.heading;
    for (let y = 0; y < PPI; y += 1) {
      for (let x = 0; x < PPI; x += 1) {
        const dx = x - half + 0.5;
        const dy = half - y - 0.5;
        const dist = Math.hypot(dx, dy);
        if (dist > half) continue;
        const trueBrg = (Math.atan2(dx, dy) * 180) / Math.PI;
        const rel = (trueBrg - heading + 360) % 360;
        const spoke = Math.round((rel / 360) * SPOKES) % SPOKES;
        if (!item.seen[spoke]) continue;
        const sampleIndex = Math.min(SAMPLES - 1, Math.floor((dist / half) * SAMPLES));
        const sample = item.polar[spoke * SAMPLES + sampleIndex];
        if (!sample) continue;
        const packed = colorFor(sample);
        const o = (y * PPI + x) * 4;
        rgba[o] = packed & 255;
        rgba[o + 1] = (packed >> 8) & 255;
        rgba[o + 2] = (packed >> 16) & 255;
        rgba[o + 3] = (packed >> 24) & 255;
      }
    }
    const dLat = item.rangeM / 111320;
    const dLon = item.rangeM / (111320 * Math.cos((nav.lat * Math.PI) / 180));
    opts.broadcast("irbis:radar-frame", {
      width: PPI,
      height: PPI,
      rgba: rgba.toString("base64"),
      rangeM: item.rangeM,
      channel,
      coordinates: [
        [nav.lon - dLon, nav.lat + dLat],
        [nav.lon + dLon, nav.lat + dLat],
        [nav.lon + dLon, nav.lat - dLat],
        [nav.lon - dLon, nav.lat - dLat],
      ],
    });
  }

  function start() {
    stopped = false;
    listenStartedAt = Date.now();
    sharedControl = false;
    for (const id of ["A", "B"]) {
      const spec = channels[id].spec;
      join(spec.reportGroup, spec.reportPort, (msg, rinfo) => parseReport(id, msg, rinfo));
      join(spec.imageGroup, spec.imagePort, (msg) => decodeImage(id, msg));
      join(spec.targetGroup, spec.targetPort, (msg) => parseTarget(id, msg));
      join(spec.controlGroup, spec.controlPort, (_msg, rinfo) => {
        if (rinfo.address !== radarIp) controllerAt = Date.now();
      });
    }
    discovery = dgram.createSocket({ type: "udp4", reuseAddr: true });
    sockets.push(discovery);
    discovery.on("message", (msg, rinfo) => applyBeacon(msg, rinfo));
    discovery.on("error", (err) => console.error("[irbis] radar discovery udp", err.message));
    discovery.bind(6878, "0.0.0.0", () => {
      try {
        discovery.addMembership("236.6.7.5", ifacePresent(IFACE) ? IFACE : undefined);
        if (ifacePresent(IFACE)) discovery.setMulticastInterface(IFACE);
      } catch (err) {
        console.error("[irbis] radar discovery membership", err.message);
      }
    });
    join("239.238.55.73", 7527, (msg, rinfo) => {
      if (msg.length >= 4 && msg.subarray(0, 4).toString("ascii") === "NKOE") {
        controllerAt = Date.now();
        if (!radarIp) radarIp = null;
        void rinfo;
      }
    });
    control = dgram.createSocket({ type: "udp4", reuseAddr: true });
    control.bind(0, ifacePresent(IFACE) ? IFACE : undefined, () => {
      try {
        if (ifacePresent(IFACE)) control.setMulticastInterface(IFACE);
      } catch (err) {
        console.error("[irbis] radar control iface", err.message);
      }
    });
    timer = setInterval(() => {
      if (!beaconAt) sendDiscovery();
      publishStatus();
      renderFrame();
    }, 250);
    console.log("[irbis] radar dinleme · TX yok");
    publishStatus();
  }

  function stop() {
    stopped = true;
    overlay = false;
    if (timer) clearInterval(timer);
    timer = null;
    for (const sock of sockets) {
      try {
        sock.close();
      } catch {
        /* ignore */
      }
    }
    sockets.length = 0;
    discovery = null;
    try {
      control?.close();
    } catch {
      /* ignore */
    }
    control = null;
  }

  function setChannel(next) {
    channel = next === "A" ? "A" : "B";
    opts.broadcast("irbis:radar-frame", null);
    publishStatus();
    return statusPayload();
  }

  function setOverlay(on) {
    overlay = !!on;
    if (!overlay) opts.broadcast("irbis:radar-frame", null);
    publishStatus();
    return statusPayload();
  }

  function sendControl(buf) {
    return new Promise((resolve, reject) => {
      if (!control) {
        reject(new Error("radar kontrol soketi yok"));
        return;
      }
      const spec = selected().spec;
      if (!spec.controlGroup || !spec.controlPort) {
        reject(new Error("bu kanal için kontrol adresi yok"));
        return;
      }
      control.send(buf, spec.controlPort, spec.controlGroup, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  function commandReady() {
    if (stopped) return "radar kapalı";
    const item = selected();
    if (!item.reportAt || Date.now() - item.reportAt > REPORT_STALE_MS) return `Radar ${channel} raporu yok`;
    if (!controllerAt || Date.now() - controllerAt > CONTROLLER_STALE_MS) return "Simrad kontrolcüsü görünmüyor";
    return null;
  }

  function enableSharedControl() {
    sharedControl = true;
    publishStatus();
    return statusPayload();
  }

  async function requestTransmit() {
    const blocked = commandReady();
    if (blocked) return { ok: false, error: blocked };
    const item = selected();
    sharedControl = true;
    if (item.stateCode === 2) return { ok: true, ...statusPayload(), result: "already_at_target" };
    await sendControl(Buffer.from([0x00, 0xc1, 0x01]));
    await sendControl(Buffer.from([0x01, 0xc1, 0x01]));
    return { ok: true, ...statusPayload(), result: "sent" };
  }

  async function requestStandby() {
    const blocked = commandReady();
    if (blocked) return { ok: false, error: blocked };
    const item = selected();
    sharedControl = true;
    if (item.stateCode === 1) return { ok: true, ...statusPayload(), result: "already_at_target" };
    await sendControl(Buffer.from([0x00, 0xc1, 0x01]));
    await sendControl(Buffer.from([0x01, 0xc1, 0x00]));
    return { ok: true, ...statusPayload(), result: "sent" };
  }

  async function requestSetting(kind, value) {
    const blocked = commandReady();
    if (blocked) return { ok: false, error: blocked };
    sharedControl = true;
    const item = selected();
    if (kind === "range") {
      const metres = Math.round(Number(value));
      if (!HALO24_RANGE_STEPS_M.includes(metres)) return { ok: false, error: "bu menzil kademesi HALO 24 listesinde yok" };
      if (item.rangeM != null && Math.abs(item.rangeM - metres) < 1.5) return { ok: true, ...statusPayload(), result: "already_at_target" };
      const dm = Math.round(metres * 10);
      const buf = Buffer.alloc(6);
      buf[0] = 0x03;
      buf[1] = 0xc1;
      buf.writeUInt32LE(dm, 2);
      await sendControl(buf);
      return { ok: true, ...statusPayload(), result: "sent" };
    }
    if (kind === "gain") {
      const raw = Math.round(Number(value));
      if (!Number.isFinite(raw) || raw < 0 || raw > 255) return { ok: false, error: "gain 0-255 olmalı" };
      if (item.gainAuto === 0 && item.gain === raw) return { ok: true, ...statusPayload(), result: "already_at_target" };
      await sendControl(Buffer.from([0x06, 0xc1, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, raw]));
      return { ok: true, ...statusPayload(), result: "sent" };
    }
    const packets = {
      gain_auto: Buffer.from([0x06, 0xc1, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x80]),
      rain_0: Buffer.from([0x06, 0xc1, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
      interference_0: Buffer.from([0x08, 0xc1, 0x00]),
      noise_0: Buffer.from([0x21, 0xc1, 0x00]),
      expansion_0: Buffer.from([0x12, 0xc1, 0x00]),
      doppler_0: Buffer.from([0x23, 0xc1, 0x00]),
    };
    const packet = packets[kind];
    if (!packet) return { ok: false, error: "bu ayar komutu yok" };
    await sendControl(packet);
    return { ok: true, ...statusPayload(), result: "sent" };
  }

  return {
    start,
    stop,
    setChannel,
    setOverlay,
    enableSharedControl,
    requestTransmit,
    requestStandby,
    requestSetting,
    getStatus: statusPayload,
  };
}

module.exports = { createRadarService, parseBeacon };
