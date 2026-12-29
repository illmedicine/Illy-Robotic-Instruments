import { h, download } from "./dom.js";
import { api } from "./api.js";

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const slug = (s) => String(s).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const RECORD_POST = new Set(["/api/fabric/plan"]); // calculations a page asks for as it opens; every other POST is an action and is never recorded

// A page counts as drawn when nothing says Loading and the content has stopped changing for a moment.
async function settle(stage, maxMs = 15000) {
  const t0 = Date.now();
  let last = Date.now();
  const mo = new MutationObserver(() => { last = Date.now(); });
  mo.observe(stage, { subtree: true, childList: true, characterData: true });
  try {
    await sleep(400);
    while (Date.now() - t0 < maxMs) {
      if (!stage.querySelector(".loading") && Date.now() - last > 700) return;
      await sleep(150);
    }
  } finally { mo.disconnect(); }
}

// While the pages are opened here, every read they make is kept: the snapshot answers those same reads later with no server.
function startRecording() {
  const rec = { get: {}, post: {} };
  const real = window.fetch;
  window.fetch = async (input, init = {}) => {
    const res = await real(input, init);
    try {
      const u = new URL(typeof input === "string" ? input : input.url, location.href);
      if (u.origin === location.origin && u.pathname.startsWith("/api/") && res.ok) {
        const method = String(init.method || "GET").toUpperCase();
        const body = await res.clone().json().catch(() => undefined);
        if (body !== undefined && method === "GET") rec.get[u.pathname + u.search] = body;
        else if (body !== undefined && RECORD_POST.has(u.pathname)) (rec.post[u.pathname] ||= []).push({ body: String(init.body || ""), resp: body });
      }
    } catch { /* recording must never break the page */ }
    return res;
  };
  return { rec, stop: () => { window.fetch = real; } };
}

// The application's own scripts, with every relative import turned into a named one so they can be loaded from memory by an import map.
const SPEC = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"'\n]+)\2/g;
const join = (from, spec) => {
  const parts = from.split("/").slice(0, -1);
  for (const s of spec.split("/")) { if (s === "." || s === "") continue; if (s === "..") parts.pop(); else parts.push(s); }
  return parts.join("/");
};
async function collectModules(entry) {
  const out = {};
  const queue = [entry];
  while (queue.length) {
    const name = queue.pop();
    if (out[name] !== undefined) continue;
    const r = await fetch(`assets/js/${name}`, { cache: "no-store" });
    if (!r.ok) throw new Error(`could not read ${name} (${r.status})`);
    out[name] = (await r.text()).replace(SPEC, (m, pre, q, spec) => { const t = join(name, spec); queue.push(t); return `${pre}${q}ppm/${t}${q}`; });
  }
  return out;
}

const dataUrl = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(""); r.readAsDataURL(blob); });
async function collectImages(sources) {
  const names = new Set(["assets/img/favicon.svg"]);
  for (const src of Object.values(sources)) for (const m of src.matchAll(/assets\/img\/[A-Za-z0-9_./-]+\.(?:svg|png|jpe?g|gif|webp)/g)) names.add(m[0]);
  const out = {};
  for (const n of names) {
    try { const r = await fetch(n); if (r.ok) out[n] = await dataUrl(await r.blob()); } catch { /* a missing picture stays missing */ }
  }
  return out;
}

async function gzipB64(text) {
  const buf = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

const BOOT = `(async function () {
  var unz = async function (b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  };
  try {
    var src = JSON.parse(await unz(document.getElementById('ppm-src').textContent.trim()));
    window.__PPM_STATIC = JSON.parse(await unz(document.getElementById('ppm-data').textContent.trim()));
    var urls = {};
    Object.keys(src).forEach(function (k) { urls['ppm/' + k] = URL.createObjectURL(new Blob([src[k]], { type: 'text/javascript' })); });
    var im = document.createElement('script'); im.type = 'importmap'; im.textContent = JSON.stringify({ imports: urls }); document.head.appendChild(im);
    await import('ppm/staticmain.js');
  } catch (e) {
    document.getElementById('boot').textContent = 'This snapshot could not start: ' + e.message + '. Open it in a current Microsoft Edge or Chrome.';
  }
})();`;

const EXTRA_CSS = `
body.export .main { margin: var(--bar-h) auto 0; max-width: 1560px; }
body.export .titlebar { position: fixed; }
body.export .xstamp { color: var(--ink-inv); font-size: 12px; opacity: .85; margin-right: 8px; }
.xnote { margin-bottom: 14px; }
.xtabs { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 18px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.xtabs a { font: 600 13px var(--font); padding: 7px 14px; border: 1px solid var(--line-strong, var(--line)); border-radius: 999px; background: var(--surface); color: var(--ink); text-decoration: none; }
.xtabs a:hover { background: var(--surface-hover); }
.xtabs a[aria-current="page"] { background: var(--accent); border-color: var(--accent); color: #fff; }
#boot { padding: 40px; font: 14px var(--font); }
`;

// Opens every page of one product menu here to record the reads they make, then writes ONE standalone HTML file that holds the application's own scripts and that data:
// the pages in it run unchanged (sorting, filtering, tabs, the migration topology runs, the calculators), with no server behind them.
export async function exportSection({ name, pages, ctx }, progress = () => {}) {
  const stage = h("div", { class: "main export-stage", style: { position: "fixed", left: "-20000px", top: "0", width: "1320px", margin: "0", padding: "24px 28px", maxWidth: "none" } });
  document.body.append(stage);
  window.__ppmExport = true;
  const realReplace = history.replaceState;
  history.replaceState = () => {}; // some pages rewrite the address as they open; recording must not move the administrator
  const recorder = startRecording();
  const failed = [];
  try {
    for (const [i, p] of pages.entries()) {
      progress(`Reading ${i + 1} of ${pages.length}: ${p.label}`);
      stage.replaceChildren();
      try {
        stage.append(await p.render(ctx));
        await settle(stage);
        // A tab that loads its data when it is first opened is opened once here, so what it reads is in the snapshot too.
        for (const t of [...stage.querySelectorAll('[role="tab"]')].slice(0, 12)) { t.click(); await settle(stage, 8000); }
      } catch (e) {
        failed.push(`${p.label}: ${e.message}`);
      }
    }
  } finally {
    recorder.stop();
    history.replaceState = realReplace;
    window.__ppmExport = false;
    stage.remove();
  }
  progress("Packaging the pages...");
  const sources = await collectModules("staticmain.js");
  const images = await collectImages(sources);
  const css = await (await fetch("assets/css/app.css")).text();
  const modules = (ctx.status?.modules || []).filter((m) => m.lastSync).map((m) => m.lastSync).sort();
  const stamp = new Date();
  const demo = ctx.status?.mode === "demo";
  const status = { mode: ctx.status?.mode || "live", pulls: {}, syncing: false, tenant: {}, manualSync: false, schedule: null,
    modules: (ctx.status?.modules || []).map((m) => ({ id: m.id, label: m.label, enabled: m.enabled, state: m.state, lastSync: m.lastSync, counts: m.counts || {} })) };
  const me = { role: "admin", roleLabel: "Snapshot", caps: ["self", "builder", "renewal", "contracts", "admin"], upn: "", name: "", sso: false, mode: status.mode, how: "" };
  const storage = {};
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith("ppm.analyze.")) storage[k] = localStorage.getItem(k); } } catch { /* storage blocked */ }
  const data = { section: name, pages: pages.map((p) => p.id), status, me, get: recorder.rec.get, post: recorder.rec.post, images, storage, capturedLabel: stamp.toLocaleDateString(),
    note: `Snapshot of ${name}, captured ${stamp.toLocaleString()}${modules.length ? `; the newest data in it was read ${new Date(modules[modules.length - 1]).toLocaleString()}` : ""}. The pages work as they do in Platform Manager, over the data they had when it was exported; nothing refreshes and anything that needs the live server (saving, AI, syncing, looking up something that was not on these pages) is unavailable. ${demo ? "This copy holds demo data, not a tenant." : "It contains tenant data: share it only with people who are entitled to see it."}` };
  progress("Building the file...");
  const [srcB64, dataB64] = await Promise.all([gzipB64(JSON.stringify(sources)), gzipB64(JSON.stringify(data))]);
  const doc = `<!doctype html>
<html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="generator" content="Platform Manager snapshot">
<title>${esc(name)} - Platform Manager snapshot</title><style>${css}\n${EXTRA_CSS}</style></head>
<body><div id="boot">Opening the ${esc(name)} snapshot...</div>
<script id="ppm-src" type="application/octet-stream">${srcB64}</script>
<script id="ppm-data" type="application/octet-stream">${dataB64}</script>
<script>${BOOT}</script></body></html>`;
  await api.exportAudit({ section: name, pages: pages.map((p) => p.id) }); // recorded first: no file without an audit entry
  download(`platform-manager-${slug(name)}-${stamp.toISOString().slice(0, 10)}.html`, doc, "text/html");
  if (failed.length) alert(`Exported, but these pages could not be read completely:\n${failed.join("\n")}`);
}
