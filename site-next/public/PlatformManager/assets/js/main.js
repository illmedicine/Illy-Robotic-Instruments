import { h, icon, fmt } from "./dom.js";
import { api } from "./api.js";
import { initSound } from "./sound.js";
import { PAGES } from "./pages.js";
import { exporter } from "./exportui.js";
import { exportSection } from "./export.js";
import { syncWorkspace } from "./tenantprofile.js";
import { startBeacon } from "./pages/fabriccontrol.js";
import { hashNow, go, onRoute, replaceRoute, redraw } from "./route.js";
import { mountTenantSwitch } from "./tenantswitch.js";
import { scope, onScope, TENANT_IDS } from "./tenants.js";
import { illyCredit } from "./credit.js";
import { STORE_URL, STORE_NAME, PARTNER_NOTE } from "./listing.js";

// Every module above loaded: tell the boot watchdog (assets/js/boot-check.js) the app can start.
window.__ppmReady = true;
try { sessionStorage.removeItem("ppm-boot-retry"); } catch (e) { /* storage blocked */ }

const main = document.getElementById("main");
const nav = document.getElementById("nav");
mountTenantSwitch(document.getElementById("tenantswitch"));
// Moving the tenant switch redraws the screen in view, so its people, numbers and rows follow the tenants shown.
onScope(() => redraw());
const ctx = {
  status: null,
  go: (id) => go(id),
  // Why the manual sync and deep-read buttons are disabled, or "" when they work.
  manualOff() {
    const s = this.status;
    return s && s.manualSync === false ? `Manual sync is turned off. Everything is read by the daily sync at ${s.schedule?.time || "01:00"}, including the Copilot and SharePoint deep reads.` : "";
  },
  async sync(module) {
    if (ctx.manualOff()) return;
    await api.sync(module).catch((e) => alert(e.message));
    await refreshStatus(true);
  },
  refreshStatus: () => refreshStatus(),
  async pull(source) {
    if (ctx.manualOff()) return;
    await api.pull(source).catch((e) => alert(e.message));
    await refreshStatus(true);
  },
};

let current = null, renderToken = 0, lastSyncKey = "", stale = false, lastActive = Date.now();

// A background sync must never pull the page out from under someone who is reading or typing: refresh once they pause.
for (const ev of ["pointerdown", "keydown", "wheel"]) document.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true });
const userBusy = () => document.querySelector(".drawer") || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") || Date.now() - lastActive < 10000;

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
};

// Which capability a page needs (the server enforces the same rules on every call; this only hides what a person cannot open).
// A page not listed here is admin-only. "self" is the personal profile, "builder" the AI Builder agents, "renewal" the Microsoft Renewal tool, "contracts" the renewal and contracts area.
const NEED = {
  me: "self", start: "self", personuse: "self", privacy: "self", home: "self", flowrepair: "builder", flowbrowser: "builder",
  m365builder: "builder", aibuilder: "builder", pbibuilder: "builder", dynbuilder: "builder", spbuilder: "builder", copilotbuilder: "builder",
  m365build: "builder", ppbuild: "builder", pbibuild: "builder", dynbuild: "builder", spbuild: "builder", copilotbuild: "builder",
  imports: "contracts", triage: "contracts", search: "contracts", renewalposition: "contracts", contracts: "contracts", advisor: "contracts", contractagent: "contracts",
  contractregister: "contracts", msrenewal: "renewal", capacityplanner: "capacity", capacityreport: "capacity",
  workspace: "contracts", products: "contracts", transitions: "contracts", terms: "contracts",
};
const needOf = (p) => NEED[p.id] || "admin";
const CONTRACT_PAGES = new Set(["triage", "contracts", "contractagent", "contractregister"]);

// Every page learns its product menu and section from where it sits in the list above, before any page is filtered out.
let curGroup = "", curSection = "";
for (const p of PAGES.filter((x) => !x.top && !x.hidden)) {
  if (p.product) { curGroup = p.product; curSection = ""; }
  if (p.section) curSection = p.section;
  p.grp = curGroup;
  p.sec = curSection;
}

// A server from before the sign-in update has no /api/me: it has no roles either, so everyone is an administrator, as before.
async function loadMe() {
  try {
    return await api.me();
  } catch (e) {
    if (e.status === 404) return { role: "admin", roleLabel: "Admin", caps: ["self", "builder", "renewal", "capacity", "contracts", "admin"], upn: "", name: "", sso: false, mode: null };
    throw e;
  }
}
let me;
try {
  me = await loadMe();
} catch (e) {
  main.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.status === 503 ? e.message : `Could not start: ${e.message}`));
  throw e;
}
ctx.me = me;
const isAdmin = me.role === "admin";
const mayOpen = (p) => me.caps.includes(needOf(p)) && !(p.id === "me" && !me.upn);
PAGES.find((p) => p.id === "me").label = isAdmin ? "My profile" : "My overview";
const LANDING = isAdmin ? "overview" : "me";
ctx.landing = LANDING;
// The administrator's data feeds and sync controls do not exist for anyone else.
if (!isAdmin) ctx.status = { mode: me.mode, modules: [], pulls: {}, syncing: false, tenant: {}, manualSync: false };

// Products (collapsible menus) with their labelled sections, in order. Standalone pages are kept apart.
// People who are not administrators get one "AI Builder" menu holding the agents, instead of a Build section inside every product.
const TOP = PAGES.filter((p) => p.top && mayOpen(p));
const GROUPS = [];
for (const p of PAGES.filter((x) => !x.top && !x.hidden && mayOpen(x))) {
  const flat = !isAdmin && needOf(p) === "builder";
  const gname = flat ? "AI Builder" : p.grp, sname = flat ? "" : p.sec;
  let g = GROUPS.find((x) => x.name === gname);
  if (!g) GROUPS.push(g = { name: gname, sections: [] });
  let s = g.sections.find((x) => x.name === sname);
  if (!s) g.sections.push(s = { name: sname, pages: [] });
  s.pages.push(flat ? { ...p, label: p.agent || p.label } : p);
}
const groupOf = (id) => GROUPS.find((g) => g.sections.some((s) => s.pages.some((p) => p.id === id)))?.name;
const PRODUCT_USAGE_PAGE = { powerplatform: "usage", powerbi: "pbipeople", dynamics: "dynamics", sharepoint: "sppeople", copilot: "copilotpeople", m365: "m365people" };
const groupPages = (g) => g.sections.flatMap((s) => s.pages);

// The Export button (an administrator's standalone HTML snapshot of one product menu) is offered on every page of a menu except the interactive ones.
const NO_EXPORT = new Set(["connect", "sources", "access", "msrenewal", "capacityplanner"]);
function exportTarget(id) {
  if (!isAdmin) return null;
  const g = GROUPS.find((x) => x.sections.some((s) => s.pages.some((p) => p.id === id)));
  const pages = g ? groupPages(g).filter((p) => p.render && !p.href && needOf(p) !== "builder" && !NO_EXPORT.has(p.id)) : [];
  return pages.some((p) => p.id === id) ? { name: g.name, pages, ctx, run: exportSection } : null;
}

// Pinned by default; the user unpins to get the full width and reopens the navigation from the menu button.
let pinned = store.get("ppm-nav-pinned", true) !== false;
let flyoutOpen = false;
// null until the user first collapses or expands something: then only the current product starts open.
let openGroups = store.get("ppm-nav-products", null);
const menubtn = document.getElementById("menubtn");
menubtn.replaceChildren(icon("menu"));

function isOpen(name) {
  return openGroups ? openGroups.includes(name) : name === groupOf(current);
}

function toggleGroup(name) {
  const open = new Set(openGroups ?? [groupOf(current)]);
  open.has(name) ? open.delete(name) : open.add(name);
  openGroups = [...open];
  store.set("ppm-nav-products", openGroups);
  buildNav(ctx.findings);
}

function applyPin() {
  document.body.classList.toggle("nav-unpinned", !pinned);
  nav.classList.toggle("open", pinned || flyoutOpen);
  menubtn.setAttribute("aria-expanded", String(!pinned && flyoutOpen));
}

function setPinned(value) {
  pinned = value;
  flyoutOpen = false;
  store.set("ppm-nav-pinned", pinned);
  applyPin();
  buildNav(ctx.findings);
}

function closeFlyout() {
  if (pinned || !flyoutOpen) return;
  flyoutOpen = false;
  applyPin();
}

function buildNav(findings = 0) {
  const focusKey = document.activeElement?.dataset?.navKey;
  const link = (p) => h("a", { href: p.href || "#" + p.id, "aria-current": p.id === current ? "page" : null, onclick: closeFlyout }, icon(p.icon), p.label,
    p.badge && findings ? h("span", { class: "badge", text: findings }) : null);
  const pinLabel = pinned ? "Unpin navigation (use the full width)" : "Pin navigation open";
  nav.replaceChildren(
    h("div", { class: "nav-tools" },
      h("span", { class: "nav-title", text: "Navigation" }),
      h("button", { type: "button", class: "nav-pin", "aria-pressed": String(pinned), title: pinLabel, "aria-label": pinLabel, "data-nav-key": "pin", onclick: () => setPinned(!pinned) }, icon("pin"))),
    ...TOP.map((p) => h("div", { class: "nav-top" }, link(p))),
    ...GROUPS.map((g) => {
      const open = isOpen(g.name);
      const badge = !open && groupPages(g).some((p) => p.badge) && findings ? h("span", { class: "badge", text: findings }) : null;
      return h("div", { class: "grp" + (open ? "" : " closed") },
        h("button", { type: "button", class: "grp-head", "aria-expanded": String(open), "data-nav-key": "g:" + g.name, onclick: () => toggleGroup(g.name) },
          icon("chevron"), h("span", { text: g.name }), badge),
        h("div", { class: "grp-body" }, g.sections.map((s) => [s.name ? h("div", { class: "sec", text: s.name }) : null, s.pages.map(link)])));
    }));
  if (focusKey) nav.querySelector(`[data-nav-key="${focusKey}"]`)?.focus();
  applyPin();
}

async function show() {
  const id = (hashNow().slice(1) || "home").split("/")[0]; // everyone starts on the home page; Launch Platform Manager goes on to their own landing page
  if (id === "launch") { go(LANDING, { replace: true }); return; }
  const found = PAGES.find((p) => p.id === id);
  const refused = found && !mayOpen(found);
  const page = found && !refused ? found : PAGES.find((p) => p.id === LANDING);
  if (page.redirect) { go(page.redirect, { replace: true }); return; }
  // A person's product view sits under that product's own Usage page in the navigation; without that page it sits under the profile.
  current = page.id === "personuse" ? (isAdmin ? PRODUCT_USAGE_PAGE[hashNow().split("/")[1]] : "me") || page.id : page.id;
  const g = groupOf(current);
  if (g && openGroups && !openGroups.includes(g)) {
    openGroups = [...openGroups, g];
    store.set("ppm-nav-products", openGroups);
  }
  const token = ++renderToken;
  exporter.current = exportTarget(current);
  document.title = `${page.label} - Platform Manager`;
  document.body.classList.toggle("home-mode", page.id === "home"); // the home page is a full-width landing page without the navigation
  document.body.classList.toggle("no-tenant-switch", page.id === "connect" || page.id === "permissions"); // the connect page is the admin view of every tenant: no tenant switch
  buildNav(ctx.findings);
  // Screens that follow the tenant switch are marked in the page list. The connect page is the admin view of every tenant, so it has no switch.
  const multi = Boolean(page.tenants) || page.id === "connect" || page.id === "permissions";
  main.replaceChildren(h("div", { class: "loading", text: "Loading..." }), siteFoot());
  try {
    const view = await page.render(ctx);
    if (token !== renderToken) return;
    if (CONTRACT_PAGES.has(page.id)) api.foundry.use("contracts"); // opening the renewal pages counts as use of the Contract Renewal Agent
    main.replaceChildren(
      ...(refused || (found == null && id !== LANDING) ? [h("div", { class: "banner info" }, icon("shield"), refused ? `${me.roleLabel} access does not include that page. Here is your overview instead.` : "That page does not exist. Here is your overview instead.")] : []),
      ...(!multi && scope() === "both" ? [tenantNote("Figures on this screen are ACME CORP's for now. Illy Robotic Instruments is shown on the screens that combine both tenants.")] : []), view, siteFoot());
  } catch (e) {
    if (token !== renderToken) return;
    // A source the tenant does not connect is a valid state, not a failure: say so plainly for that tenant.
    if (e.status === 404 && scope() === "illy") {
      main.replaceChildren(tenantNote(`${page.label} reads a source that Illy Robotic Instruments does not connect, so there is nothing to show for it here.`), siteFoot());
    } else {
      main.replaceChildren(h("div", { class: "banner error" }, `Could not load this page: ${e.message}`), siteFoot());
    }
  }
  window.scrollTo(0, 0);
}

// The last thing on every screen: where people read how sign-in works and what is recorded.
function siteFoot() {
  // The privacy link and the maker's credit (back to the Illy homepage), then the Store listing.
  return h("footer", { class: "sitefoot" },
    h("div", {}, h("a", { href: "#privacy", text: "Privacy & security" }), " · ", illyCredit()),
    h("span", { class: "muted", text: "How you sign in, what is recorded about you, and the controls around it" }),
    h("div", {}, h("a", { href: STORE_URL, target: "_blank", rel: "noopener", text: `${STORE_NAME} is featured on Microsoft Store` }), " · ", PARTNER_NOTE));
}

function tenantNote(text) {
  return h("div", { class: "banner info tenant-note" }, icon("shield"), h("span", { text }));
}


const livechip = document.getElementById("livechip"), livetext = document.getElementById("livetext");
const syncbtn = document.getElementById("syncbtn");

function paintChip() {
  const s = ctx.status;
  if (!s) return;
  const on = s.modules.filter((m) => m.enabled);
  const bad = on.filter((m) => m.state === "error").length, warn = on.filter((m) => m.state === "warn").length;
  const last = on.map((m) => m.lastSync).filter(Boolean).sort().at(-1);
  const kind = s.mode === "demo" ? "demo" : s.syncing ? "warn pulse" : bad ? "error" : warn ? "warn" : last ? "ok" : "warn";
  const running = on.find((m) => m.progress);
  const pulling = Object.entries(s.pulls || {}).find(([, v]) => v.progress);
  const working = running || on.find((m) => m.state === "running");
  const saved = on.some((m) => m.fromSnapshot) && s.snapshot?.savedAt;
  const syncingText = pulling ? `Deep read of ${pulling[0]}: ${fmt.n(pulling[1].progress.done)}${pulling[1].progress.total ? "/" + fmt.n(pulling[1].progress.total) : ""} ${pulling[1].progress.label}`
    : running ? `Syncing ${running.id}: ${fmt.n(running.progress.done)}${running.progress.total ? "/" + fmt.n(running.progress.total) : ""} ${running.progress.label}`
    : working ? `Syncing ${working.id}...` : "Syncing...";
  livechip.querySelector(".dot").className = "dot " + (saved && !s.syncing ? "warn" : kind);
  livetext.textContent = s.mode === "demo" ? `${TENANT_IDS.length} tenants connected` : s.syncing ? syncingText : saved ? `Saved data from ${fmt.dt(saved)} (${fmt.ago(saved)})` : last ? `${on.length - bad} of ${on.length} sources live, ${fmt.ago(last)}` : "Waiting for first sync";
  syncbtn.replaceChildren(icon("refresh"), s.syncing ? "Syncing" : "Sync");
  syncbtn.disabled = s.mode === "demo" || s.syncing || !!ctx.manualOff();
  syncbtn.title = ctx.manualOff() || "Refresh all data sources now";
  if (stale && s.mode !== "demo") livetext.textContent += " - new data, refreshing when you pause";
  const next = s.schedule?.daily;
  livechip.title = next ? `Full sync every day at ${s.schedule.time} (${s.schedule.timezone}). Next: ${fmt.dt(next)}.` : "";
}

async function refreshStatus(force) {
  if (!isAdmin) return; // the data feeds, their health and the sync controls are the administrator's
  try {
    ctx.status = await api.status();
    ctx.findings = ctx.status.mode === "demo" || ctx.status.modules.some((m) => m.lastSync) ? (await api.insights()).filter((i) => i.severity === "high").length : 0;
  } catch (e) {
    livetext.textContent = "Server unreachable";
    return;
  }
  const key = ctx.status.modules.map((m) => m.lastSync).join("|") + "#" + Object.entries(ctx.status.pulls || {}).map(([k, v]) => k + (v.at || "")).join("|");
  if (force || (key !== lastSyncKey && lastSyncKey !== "")) { api.clear(); stale = true; }
  lastSyncKey = key;
  if (stale && (force ? !document.querySelector(".drawer") : !userBusy())) { stale = false; show(); }
  paintChip();
  buildNav(ctx.findings);
}

syncbtn.addEventListener("click", () => ctx.sync());
const themebtn = document.getElementById("themebtn");
const paintTheme = () => themebtn.replaceChildren(icon(document.documentElement.dataset.theme === "dark" ? "sun" : "moon"));
themebtn.addEventListener("click", () => {
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("ppm-theme", t); } catch { /* storage blocked */ }
  paintTheme();
});
paintTheme();
initSound(document.getElementById("soundbtn"), icon);

onRoute(show);
menubtn.addEventListener("click", () => { flyoutOpen = !flyoutOpen; applyPin(); if (flyoutOpen) nav.querySelector(".grp-head, a")?.focus(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pinned && flyoutOpen) { closeFlyout(); menubtn.focus(); } });
document.addEventListener("click", (e) => {
  // composedPath, because rebuilding the navigation detaches the clicked button before this runs.
  const inside = e.composedPath();
  if (!pinned && flyoutOpen && !inside.includes(nav) && !inside.includes(menubtn)) closeFlyout();
});
await refreshStatus();
if (me.caps.includes("contracts")) await syncWorkspace();

// Who is signed in: their name and role, and a way out. Hidden when there is no sign-in at all (an install that has not switched it on).
const userchip = document.getElementById("userchip");
if (!isAdmin) { livechip.hidden = true; syncbtn.hidden = true; }
if (me.upn) {
  const out = me.sso ? h("button", { class: "btn", type: "button", title: "Sign out of Platform Manager", onclick: async () => { await api.signOut().catch(() => {}); location.assign("/auth/signed-out"); } }, "Sign out") : null;
  userchip.replaceChildren(...[h("span", { class: "who", title: me.upn }, h("b", { text: me.name || me.upn }), h("span", { class: "role", text: me.roleLabel })), out].filter(Boolean));
  userchip.hidden = false;
}

// Back from the company sign-in: return to the page the person was on when their session ended.
try {
  const back = sessionStorage.getItem("ppm-return");
  sessionStorage.removeItem("ppm-return");
  if (back && !hashNow()) go(back.replace(/^#/, ""));
} catch { /* storage blocked */ }
await show();
if (isAdmin) startBeacon(document.getElementById("fabricbeacon"), ctx.go);
if (isAdmin) (async function poll() {
  await new Promise((r) => setTimeout(r, ctx.status?.syncing ? 3000 : 15000));
  await refreshStatus();
  poll();
})();
