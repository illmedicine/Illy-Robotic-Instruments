import { h, svg, fmt, pill } from "../dom.js";
import { dataTable, extLink, openDrawer } from "../ui.js";

// The resource visualizer: one subscription's resources drawn by resource group, with a line wherever one resource's own settings name another.
// Everything is built with DOM calls (names come from the tenant), and what is drawn is capped so a large subscription stays readable: pick a resource group to see the rest.

const TILE_W = 176, TILE_H = 60, GAP = 14, PAD = 16, HEAD = 30, COLS = 5, MAX_TILES = 400;
const PHASE = { active: "on", succeeded: "on", running: "on", paused: "off", suspended: "off", pausing: "changing", suspending: "changing", resuming: "changing", starting: "changing", provisioning: "changing", updating: "changing", scaling: "changing", failed: "problem" };
const phaseOf = (s) => PHASE[String(s || "").toLowerCase()] || "";
const glyph = (label) => (label.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("") || "?").toUpperCase();
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const portal = (id) => `https://portal.azure.com/#@/resource${id}`;

export function visualizer(inv, live = {}) {
  const root = h("div", { class: "azv" });
  if (!inv || !inv.resources.length) {
    root.append(h("div", { class: "banner info" }, "No resources were listed for this subscription. Its resource groups may be empty, or the application may lack the Reader role that lists resources."));
    return root;
  }
  const rows = inv.resources;
  const st = { rg: "", cat: "", q: "", linked: false, view: "diagram" };
  const links = rows.map(() => ({ to: [], from: [] }));
  for (const [a, b] of inv.edges) { links[a].to.push(b); links[b].from.push(a); }

  const groups = [...new Set(rows.map((r) => r.rg))].sort();
  const cats = [...new Set(rows.map((r) => r.category))].sort();
  const sel = (label, values, key) => h("select", { class: "select", "aria-label": label, onchange: (e) => { st[key] = e.target.value; draw(); } },
    h("option", { value: "", text: `${label}: all` }), values.map((v) => h("option", { value: v, text: v })));
  const search = h("input", { class: "input", type: "search", placeholder: "Search resources...", "aria-label": "Search resources", oninput: (e) => { st.q = e.target.value.toLowerCase(); draw(); } });
  const only = h("input", { type: "checkbox", id: "azv-linked", onchange: (e) => { st.linked = e.target.checked; draw(); } });
  const seg = h("div", { class: "seg", role: "tablist" }, [["diagram", "Diagram"], ["list", "List view"]].map(([k, t]) =>
    h("button", { type: "button", role: "tab", text: t, pressed: k === st.view, onclick: () => { st.view = k; seg.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(["diagram", "list"][i] === k))); draw(); } })));
  const body = h("div");
  root.append(h("div", { class: "azv-bar" }, sel("Resource group", groups, "rg"), sel("Type", cats, "cat"), search, h("label", { class: "azv-check", for: "azv-linked" }, only, " Only linked resources"), seg), body);

  const wanted = () => {
    const hasLink = new Set(inv.edges.flat());
    return rows.map((r, i) => i).filter((i) => {
      const r = rows[i];
      return (!st.rg || r.rg === st.rg) && (!st.cat || r.category === st.cat) && (!st.q || `${r.name} ${r.label} ${r.rg} ${r.location}`.toLowerCase().includes(st.q)) && (!st.linked || hasLink.has(i));
    });
  };

  function detail(i) {
    const r = rows[i], lv = live[r.name.toLowerCase()];
    const names = (ix) => ix.map((j) => rows[j].name).join(", ");
    openDrawer(r.name, [["Type", r.label], ["Resource group", r.rg], ["Region", r.location], ["Size or SKU", r.sku], ["Kind", r.kind], ["State", lv ? `${lv.state} (live)` : r.state],
      ["Tags", r.tagCount ? String(r.tagCount) : "none"], ["Points to", names(links[i].to)], ["Pointed to by", names(links[i].from)]], [extLink(portal(r.id), "Open in the Azure portal")]);
  }

  function diagram(ix) {
    const shown = ix.slice(0, MAX_TILES);
    const byGroup = new Map();
    for (const i of shown) (byGroup.get(rows[i].rg) || byGroup.set(rows[i].rg, []).get(rows[i].rg)).push(i);
    const W = PAD * 2 + COLS * TILE_W + (COLS - 1) * GAP;
    let y = PAD;
    const pos = new Map(), panels = [];
    for (const [rg, list] of [...byGroup.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const rowsN = Math.ceil(list.length / COLS), height = HEAD + rowsN * (TILE_H + GAP) + PAD - GAP + GAP;
      panels.push(svg("rect", { class: "azv-panel", x: PAD / 2, y, width: W - PAD, height, rx: 8 }),
        svg("text", { class: "azv-ptitle", x: PAD + 4, y: y + 20 }, `${rg || "(no resource group)"}  ·  ${list.length}`));
      list.forEach((i, k) => pos.set(i, { x: PAD + (k % COLS) * (TILE_W + GAP), y: y + HEAD + Math.floor(k / COLS) * (TILE_H + GAP) }));
      y += height + GAP;
    }
    const edgeEls = new Map(), edgesOf = new Map();
    const lines = [];
    for (const [a, b] of inv.edges) {
      const p = pos.get(a), q = pos.get(b);
      if (!p || !q) continue;
      const x1 = p.x + TILE_W / 2, y1 = p.y + TILE_H / 2, x2 = q.x + TILE_W / 2, y2 = q.y + TILE_H / 2, bend = Math.abs(x2 - x1) < 4 ? 40 : 0;
      const el = svg("path", { class: "azv-edge", d: `M${x1} ${y1} C${x1 + bend} ${(y1 + y2) / 2} ${x2 + bend} ${(y1 + y2) / 2} ${x2} ${y2}` });
      lines.push(el);
      for (const k of [a, b]) (edgesOf.get(k) || edgesOf.set(k, []).get(k)).push([el, k === a ? b : a]);
    }
    const tiles = [];
    const tileEls = new Map();
    for (const i of shown) {
      const r = rows[i], p = pos.get(i), lv = live[r.name.toLowerCase()], ph = phaseOf(lv ? lv.state : r.state);
      const g = svg("g", { class: "azv-tile", tabindex: "0", role: "button", "aria-label": `${r.name}, ${r.label}`, transform: `translate(${p.x} ${p.y})` },
        svg("title", {}, `${r.name}\n${r.label}\n${r.location}${r.state ? "\n" + (lv ? lv.state + " (live)" : r.state) : ""}`),
        svg("rect", { class: "card", width: TILE_W, height: TILE_H, rx: 6 }),
        svg("circle", { class: "azv-c-" + r.category.replace(/[^A-Za-z]/g, ""), cx: 24, cy: 30, r: 15 }),
        svg("text", { class: "azv-glyph", x: 24, y: 34 }, glyph(r.label)),
        svg("text", { class: "azv-name", x: 44, y: 26 }, cut(r.name, 20)),
        svg("text", { class: "azv-type", x: 44, y: 43 }, cut(r.label, 24)),
        ph ? svg("circle", { class: "azv-dot " + ph, cx: TILE_W - 12, cy: 12, r: 5 }) : null);
      tileEls.set(i, g);
      g.addEventListener("click", () => detail(i));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); detail(i); } });
      tiles.push(g);
    }
    const root_ = svg("svg", { class: "azv-svg", viewBox: `0 0 ${W} ${Math.max(y, 80)}`, role: "img", "aria-label": "Resource visualizer" }, ...panels, ...lines, ...tiles);
    const focus = (i, on) => {
      root_.classList.toggle("dim", on);
      for (const [el, other] of edgesOf.get(i) || []) { el.classList.toggle("hl", on); tileEls.get(other)?.classList.toggle("hl", on); }
      tileEls.get(i).classList.toggle("hl", on);
    };
    for (const [i, g] of tileEls) {
      g.addEventListener("mouseenter", () => focus(i, true)); g.addEventListener("mouseleave", () => focus(i, false));
      g.addEventListener("focus", () => focus(i, true)); g.addEventListener("blur", () => focus(i, false));
    }
    return h("div", { class: "azv-scroll" }, root_);
  }

  function draw() {
    const ix = wanted();
    const kids = [];
    if (inv.capped) kids.push(h("div", { class: "banner warn" }, `${fmt.n(inv.capped)} resources beyond the first ${fmt.n(rows.length)} are not listed.`));
    if (st.view === "diagram") {
      if (ix.length > MAX_TILES) kids.push(h("div", { class: "banner info" }, `Showing the first ${MAX_TILES} of ${fmt.n(ix.length)} resources. Choose a resource group or a type to see the rest.`));
      kids.push(ix.length ? diagram(ix) : h("div", { class: "empty", text: "Nothing matches." }));
      kids.push(h("p", { class: "muted", text: "A line means one resource's own settings name the other (for example a network interface names its virtual network). Point at a resource to highlight its links; click it for details." }));
    } else {
      kids.push(dataTable({
        rows: ix.map((i) => ({ ...rows[i], links: links[i].to.length + links[i].from.length })), csvName: "azure-resources", pageSize: 25, searchText: (r) => `${r.name} ${r.label} ${r.rg}`,
        onRow: (r) => detail(rows.indexOf(rows.find((x) => x.id === r.id))),
        columns: [{ key: "name", label: "Resource" }, { key: "label", label: "Type" }, { key: "rg", label: "Resource group" }, { key: "location", label: "Region" }, { key: "sku", label: "Size or SKU" },
          { key: "state", label: "State", render: (r) => (r.state ? pill(r.state, phaseOf(r.state) === "on" ? "ok" : phaseOf(r.state) === "problem" ? "risk" : phaseOf(r.state) ? "warn" : "") : "-") },
          { key: "links", label: "Links", num: true, render: (r) => fmt.n(r.links) }],
      }));
    }
    body.replaceChildren(...kids);
  }
  draw();
  return root;
}
