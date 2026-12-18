/**
 * Smoke: mevcut vendor PERMIT + SERIAL + M_KEY ile TR S-63 library aç.
 * Usage:
 *   node tools/smoke-s63-tr.mjs
 *   set IRBIS_S63_MKEY=92482 && set IRBIS_S63_USER_PERMIT=CE3F... && node tools/smoke-s63-tr.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const exe = path.join(root, "native", "nautilus-renderer", "build", "Release", "nautilus-renderer.exe");
const exchange = path.join(root, "vendor", "enc", "2022_Hafta_17", "2022_Hafta_17", "enc_file");
const permitTxt = path.join(
  root,
  "vendor",
  "enc",
  "2022_Hafta_17",
  "2022_Hafta_17",
  "permit_file",
  "20220511_KB-02.01",
  "PERMIT.TXT",
);
const permitFallback = path.join(
  root,
  "vendor",
  "enc",
  "2022_Hafta_17",
  "2022_Hafta_17",
  "permit_file",
  "PERMIT.TXT",
);
const certificate = path.join(exchange, "IHO.CRT");
const library = path.join(process.env.TEMP || "C:/Temp", "irbis-s63-smoke-lib");

// vendor/permits KB-2 — klasör 20220511_KB-02.01 ile eşleşir
const KB2 = "9C1ED7B164EC2A9A67790E963850";
const mKey = process.env.IRBIS_S63_MKEY || "92482"; // OEM HG
const userPermit = (process.env.IRBIS_S63_USER_PERMIT || KB2).toUpperCase();
const permitPath = fs.existsSync(permitTxt) ? permitTxt : permitFallback;

function jp(p) {
  return p.replace(/\\/g, "/");
}

if (!fs.existsSync(exe)) {
  console.error("nautilus-renderer.exe yok:", exe);
  process.exit(1);
}
for (const [label, p] of [
  ["SERIAL/exchange", path.join(exchange, "SERIAL.ENC")],
  ["permit", permitPath],
  ["IHO.CRT", certificate],
]) {
  if (!fs.existsSync(p)) {
    console.error("eksik", label, p);
    process.exit(1);
  }
}

fs.mkdirSync(library, { recursive: true });
console.log("exe", exe);
console.log("mKey", mKey, "userPermit", userPermit.slice(0, 8) + "…");
console.log("permit", permitPath);
console.log("exchange", exchange);
console.log("library", library);

const child = spawn(exe, [], {
  stdio: ["pipe", "pipe", "pipe"],
  env: {
    ...process.env,
    PATH: [
      process.env.PATH,
      "K:\\SevenCs\\Nautilus\\1.10.2.4\\bin",
      "C:\\Qt\\5.15.2\\msvc2019_64\\bin",
    ]
      .filter(Boolean)
      .join(";"),
  },
});

let buf = "";
const pending = new Map();
let nextId = 1;

child.stdout.setEncoding("utf8");
child.stdout.on("data", (chunk) => {
  buf += chunk;
  let idx;
  while ((idx = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      console.log("RAW", line.slice(0, 200));
      continue;
    }
    const id = msg.requestId;
    if (pending.has(id)) {
      const { resolve } = pending.get(id);
      pending.delete(id);
      resolve(msg);
    } else {
      console.log("EVT", JSON.stringify(msg).slice(0, 300));
    }
  }
});
child.stderr.setEncoding("utf8");
child.stderr.on("data", (d) => process.stderr.write(d));

function req(cmd, extra = {}) {
  const requestId = nextId++;
  const payload = { cmd, requestId, ...extra };
  const line = JSON.stringify(payload) + "\n";
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      pending.delete(requestId);
      reject(new Error("timeout " + cmd));
    }, 120000);
    pending.set(requestId, {
      resolve: (msg) => {
        clearTimeout(t);
        resolve(msg);
      },
    });
    child.stdin.write(line);
  });
}

try {
  let r = await req("configureS63", {
    userPermit,
    mKey,
    certificate: jp(certificate),
  });
  console.log("configureS63", r.ok ? "OK" : r, r.error || "");

  r = await req("openLibrary", { path: jp(library) });
  console.log("openLibrary", r.ok ? "OK" : r.error || r);

  r = await req("importPermits", { path: jp(permitPath) });
  console.log("importPermits", r.ok ? "OK" : r.error || r);

  r = await req("importExchange", { path: jp(exchange) });
  console.log("importExchange", r.ok ? "OK" : r.error || r);

  r = await req("listLibrary", {});
  const cells = Array.isArray(r.cells) ? r.cells : [];
  const tr = cells.filter((c) => /^TR/i.test(c.name || ""));
  const loadable = tr.filter((c) => c.canLoad);
  console.log("library total", cells.length, "TR", tr.length, "TR canLoad", loadable.length);
  console.log(
    "sample TR",
    tr.slice(0, 12).map((c) => `${c.name}:${c.canLoad ? "Y" : "N"}`).join(" "),
  );

  if (loadable.length) {
    const name = loadable[0].name;
    const out = path.join(library, `${name}-smoke.png`);
    r = await req("loadLibraryCell", {
      name,
      width: 1280,
      height: 720,
      dpi: 96,
    });
    console.log("loadLibraryCell", name, r.ok ? "OK" : r.error || r);
    if (r.ok) {
      r = await req("render", { out: jp(out) });
      console.log("render", r.ok ? out : r.error || r);
    }
  } else {
    console.log(
      "SONUÇ: TR canLoad=0 — UserPermit M_ID ile M_KEY eşleşmiyor olabilir (KB permit M_ID≈3850, OEM HG/HH ayrı).",
    );
  }

  await req("quit", {});
} catch (e) {
  console.error("FAIL", e.message || e);
  process.exitCode = 1;
} finally {
  try {
    child.stdin.end();
  } catch {}
  setTimeout(() => child.kill(), 2000);
}
