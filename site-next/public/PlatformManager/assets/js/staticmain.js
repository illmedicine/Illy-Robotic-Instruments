import { h, icon } from "./dom.js";
import { PAGES } from "./pages.js";
import { installReplay } from "./staticapi.js";

// The shell of a standalone snapshot. The pages are the application's own, running over the data captured at export time; this file only replaces the navigation.
const S = window.__PPM_STATIC;
installReplay(S);
for (const [k, v] of Object.entries(S.storage || {})) { try { if (localStorage.getItem(k) == null) localStorage.setItem(k, v); } catch { /* storage blocked */ } }

// Pictures were captured as data addresses: a page that asks for a file from the application gets the captured copy.
const realSet = Element.prototype.setAttribute;
Element.prototype.setAttribute = function (k, v) {
  if (k === "src" && this.tagName === "IMG") v = S.images[String(v).replace(/^\//, "")] || v;
  return realSet.call(this, k, v);
};

const mine = S.pages.map((id) => PAGES.find((p) => p.id === id)).filter(Boolean);
const first = mine[0].id;
const SNAP_NOTE = "This is a snapshot: refreshing and saving need the live Platform Manager.";
const ctx = {
  status: S.status, me: S.me, landing: first,
  go: (id) => { location.hash = id; },
  manualOff: () => SNAP_NOTE,
  async sync() {}, async pull() {}, refreshStatus() {},
};

const brand = h("span", { class: "brand" }, h("img", { src: "assets/img/favicon.svg", alt: "" }), h("span", { text: "Platform Manager" }), h("small", { text: `${S.section} snapshot` }));
const themeBtn = h("button", { class: "btn", type: "button", "aria-label": "Toggle theme" });
const paintTheme = () => themeBtn.replaceChildren(icon(document.documentElement.dataset.theme === "dark" ? "sun" : "moon"));
themeBtn.addEventListener("click", () => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; paintTheme(); });
paintTheme();
const tabs = h("nav", { class: "xtabs", "aria-label": `${S.section} pages` });
const main = h("main", { class: "main", id: "main" });
document.body.className = "export";
document.body.replaceChildren(h("header", { class: "titlebar" }, brand, h("div", { class: "spacer" }), h("span", { class: "xstamp", text: S.capturedLabel }), themeBtn), main);
document.title = `${S.section} - Platform Manager snapshot`;

const note = () => h("div", { class: "banner info xnote" }, icon("alert"), h("span", { text: S.note }));
const put = (...kids) => main.replaceChildren(...kids.filter(Boolean));
let token = 0;
async function show() {
  const id = (location.hash.slice(1) || first).split("/")[0];
  const page = mine.find((p) => p.id === id);
  const live = PAGES.find((p) => p.id === id);
  if (live?.redirect && !page) { location.replace("#" + live.redirect); return; }
  const shown = page || mine[0];
  tabs.replaceChildren(...mine.map((p) => h("a", { href: "#" + p.id, "aria-current": p.id === shown.id ? "page" : null, text: p.label })));
  document.title = `${shown.label} - ${S.section} snapshot`;
  const mine_ = ++token;
  put(note(), mine.length > 1 && tabs, h("div", { class: "loading", text: "Loading..." }));
  try {
    const view = await shown.render(ctx);
    if (mine_ !== token) return;
    put(note(), mine.length > 1 && tabs,
      !page && id && id !== first && h("div", { class: "banner info" }, icon("alert"), live ? `"${live.label}" is part of the live Platform Manager and is not in this snapshot.` : "That page does not exist in this snapshot."), view);
  } catch (e) {
    if (mine_ === token) put(note(), mine.length > 1 && tabs, h("div", { class: "banner error" }, `Could not load this page: ${e.message}`));
  }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", show);
if (!location.hash) history.replaceState(null, "", "#" + first);
show();
