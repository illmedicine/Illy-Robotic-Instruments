import { h, fmt, icon, pill } from "../dom.js";
import { api } from "../api.js";
import { dataTable, openDrawer } from "../ui.js";
import { barList } from "../charts.js";
import { pageHead, noData } from "./common.js";

// Power BI & Fabric > Optimize: every data source the Power BI models read from, where it lives, and the size an administrator has recorded for it.
// Power BI does not know how large a source is, so a size is "not known" until it is entered or imported; it is never estimated here.

const n = (v) => (v == null ? "-" : fmt.n(v));
const gb = (v) => (v == null ? "not known" : v >= 1024 ? `${fmt.n(Math.round(v / 10.24) / 100)} TB` : `${fmt.n(Math.round(v * 10) / 10)} GB`);
const kpi = (label, value, note) => h("div", { class: "card kpi", style: { cursor: "default" } }, h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "note", text: note || "" }));
const card = (title, sub, body) => h("div", { class: "card" }, h("h3", {}, title, sub ? h("span", { class: "sub", text: sub }) : null), body);
const LOC = { "On-premises": "warn", "Azure / cloud": "ok", "Microsoft 365 / Dynamics": "info", "Power Platform": "info", External: "risk", Other: "", Unknown: "" };

const HOWTO = [
  ["SQL Server", "SELECT DB_NAME(database_id) AS [database], SUM(size) * 8 / 1024 / 1024.0 AS gb FROM sys.master_files GROUP BY database_id;"],
  ["Azure SQL", "Portal, the database, Metrics, 'Database size', or: SELECT SUM(CAST(FILEPROPERTY(name, 'SpaceUsed') AS bigint)) * 8 / 1024.0 / 1024 AS gb FROM sys.database_files WHERE type_desc = 'ROWS';"],
  ["DB2 (LUW)", "CALL GET_DBSIZE_INFO(?, ?, ?, -1);  the second value is the database size in bytes. DB2 for z/OS or IBM i is sized differently: ask the DBA."],
  ["Oracle", "SELECT SUM(bytes) / 1024 / 1024 / 1024 AS gb FROM dba_segments;"],
  ["File share", "(Get-ChildItem '\\\\server\\share\\folder' -Recurse -File | Measure-Object Length -Sum).Sum / 1GB"],
  ["SharePoint", "SharePoint admin center, Active sites: the Storage used column."],
];

function editor(r, reload) {
  const gbIn = h("input", { class: "input", type: "number", min: "0", step: "any", value: r.sizeGb ?? "", "aria-label": "Size in GB", placeholder: "Size in GB" });
  const note = h("input", { class: "input", type: "text", maxlength: "200", value: r.sizeNote || "", "aria-label": "Where the figure came from", placeholder: "Where the figure came from (DBA, date)" });
  const msg = h("div", { class: "note" });
  const save = async (clear) => {
    try {
      await api.fabricSourceSize({ key: r.key, gb: clear ? null : gbIn.value, note: note.value });
      document.querySelector(".scrim")?.click();
      reload();
    } catch (e) { msg.textContent = e.message; }
  };
  return h("div", { class: "section" }, h("h3", { text: "Recorded size" }), h("div", { class: "toolbar" }, gbIn, note),
    h("div", { class: "toolbar", style: { marginTop: "10px" } }, h("button", { class: "btn primary", type: "button", onclick: () => save(false), text: "Save size" }),
      r.sizeGb != null ? h("button", { class: "btn", type: "button", onclick: () => save(true), text: "Clear" }) : null), msg,
    r.sizeAt ? h("div", { class: "note", text: `Last set ${fmt.dt(r.sizeAt)}${r.sizeBy ? " by " + r.sizeBy : ""}.` }) : null);
}

function importer(reload) {
  const msg = h("div", { class: "note" });
  const file = h("input", { type: "file", accept: ".csv,text/csv", hidden: true, onchange: async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const lines = (await f.text()).split(/\r?\n/).filter((l) => l.trim());
    const split = (l) => l.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const head = split(lines.shift() || "").map((c) => c.toLowerCase());
    const col = (names) => head.findIndex((c) => names.includes(c));
    const [s, d, g] = [col(["server", "host", "source"]), col(["database", "db", "schema"]), col(["gb", "size gb", "sizegb", "size_gb", "size (gb)"])];
    if (s < 0 || g < 0) { msg.textContent = "The first row must name a server column and a gb column (database is optional)."; return; }
    try {
      const out = await api.fabricSourceSize({ rows: lines.map((l) => { const c = split(l); return { server: c[s], database: d < 0 ? "" : c[d], gb: c[g] }; }) });
      msg.textContent = `Saved ${n(out.saved)} source(s); ${n(out.unmatchedCount)} row(s) matched no source${out.unmatched?.length ? ", for example " + out.unmatched.slice(0, 3).map((r) => r.server).join(", ") : ""}.`;
      reload();
    } catch (err) { msg.textContent = err.message; }
  } });
  return h("div", { class: "toolbar" }, file, h("button", { class: "btn", type: "button", onclick: () => file.click() }, "Import sizes (CSV)"), msg);
}

export async function render(ctx) {
  const root = h("div", {}, pageHead("Data sources to migrate", "Every data source behind the Power BI models, where it lives, and its size, so nothing is missed in the move to Fabric."));
  const body = h("div");
  root.append(body);
  async function draw() {
    let v;
    try { v = await api.fabricSources(); } catch (e) {
      body.replaceChildren(e.status === 404 ? noData(ctx, "pbisources", "The Power BI data sources") : h("div", { class: "banner error" }, icon("alert"), e.message));
      return;
    }
    const T = v.totals, P = v.progress, kids = [];
    kids.push(h("div", { class: "banner info" }, icon("alert"), "Power BI reports what each model connects to, not how large the source is. A size shows as not known until you enter it or import it, and nothing here estimates it. Sources used only by personal workspaces are not included."));
    if (P.read < P.datasets) kids.push(h("div", { class: "banner warn" }, icon("alert"), `${n(P.read)} of ${n(P.datasets)} datasets read so far. Power BI limits this call to a few hundred an hour, so the rest is read on the next syncs${P.throttledUntil ? " (it asked to wait until " + fmt.dt(P.throttledUntil) + ")" : ""}. The list below is partial until then.`));
    kids.push(h("div", { class: "grid g-kpi" },
      kpi("Data sources found", n(T.sources), `behind ${n(P.read)} datasets`), kpi("On-premises", n(T.onPrem), `${n(T.onPremUnsized)} with no size recorded`),
      kpi("Sizes recorded", `${n(T.sized)} of ${n(T.sources)}`, T.sized ? `${gb(T.knownGb)} in total` : "none yet"), kpi("Datasets read", `${n(P.read)} of ${n(P.datasets)}`, P.errors ? `${n(P.errors)} could not be read` : "in shared workspaces")));

    kids.push(h("div", { class: "section" }, h("h2", { text: "Capacity check" }),
      h("p", { class: "muted", text: "Each capacity's figures from the planner, beside the same capacity read a second way from the Fabric admin API. Storage sizes are estimates for every capacity: Power BI's admin API does not return model sizes." }),
      dataTable({ rows: v.capacityCheck, csvName: "capacity-check", pageSize: 10, columns: [
        { key: "capacity", label: "Capacity" }, { key: "sku", label: "SKU", render: (r) => r.sku || "-" }, { key: "units", label: "Capacity units", num: true, render: (r) => n(r.units) },
        { key: "workspaces", label: "Workspaces", num: true, render: (r) => n(r.workspaces) }, { key: "models", label: "Models (planner)", num: true, render: (r) => n(r.models) },
        { key: "fabricModels", label: "Models (Fabric API)", num: true, render: (r) => (r.fabricModels == null ? "not read" : n(r.fabricModels)) },
        { key: "modelGap", label: "Difference", num: true, render: (r) => (r.modelGap == null ? "-" : r.modelGap === 0 ? pill("Match", "ok") : pill(`${r.modelGap > 0 ? "+" : ""}${n(r.modelGap)}`, "warn")), sort: (r) => r.modelGap ?? 0 },
        { key: "largeModels", label: "Large format", num: true, render: (r) => n(r.largeModels) }, { key: "reports", label: "Reports", num: true, render: (r) => n(r.reports) },
        { key: "fabricReports", label: "Reports (Fabric API)", num: true, render: (r) => (r.fabricReports == null ? "not read" : n(r.fabricReports)) }] }),
      h("p", { class: "muted", text: "A difference means the two sources count different things: the planner counts models in active shared workspaces, the Fabric API counts every item assigned to the capacity. The reason for a gap is not read from either source." })));

    kids.push(h("div", { class: "grid g-2" },
      card("By location", "data sources", barList(v.byLocation.map((x) => ({ label: x.location, value: x.sources })), { warm: true })),
      card("By type", "data sources", barList(v.byType.slice(0, 12).map((x) => ({ label: x.type, value: x.sources }))))));

    kids.push(h("div", { class: "section" }, h("h2", { text: "Data sources" }), importer(draw),
      dataTable({
        rows: v.sources, csvName: "power-bi-data-sources", pageSize: 20, searchText: (r) => `${r.label} ${r.server} ${r.database} ${r.location} ${r.capacities.join(" ")}`,
        filters: [{ key: "location", label: "Where" }, { key: "label", label: "Type" }, { key: "gateway", label: "Gateway", get: (r) => (r.gateway ? "Via a gateway" : "Direct"), values: ["Via a gateway", "Direct"] },
          { key: "size", label: "Size", get: (r) => (r.sizeGb == null ? "Not known" : "Recorded"), values: ["Not known", "Recorded"] }],
        onRow: (r) => openDrawer(r.server || r.label, [["Type", r.label], ["Server or path", r.server], ["Database", r.database], ["Where", r.location], ["Models using it", n(r.datasets)], ["Workspaces", n(r.workspaces)],
          ["Capacities", r.capacities.join(", ")], ["Gateway", r.gateway ? "Read through a gateway" : "No gateway"], ["Recorded size", gb(r.sizeGb)], ["Note", r.sizeNote]], [], editor(r, draw)),
        columns: [{ key: "label", label: "Type" }, { key: "server", label: "Server or path", render: (r) => h("span", { class: "gv-trim", title: r.server, text: r.server }) }, { key: "database", label: "Database" },
          { key: "location", label: "Where", render: (r) => pill(r.location, LOC[r.location] || "") }, { key: "gateway", label: "Gateway", render: (r) => (r.gateway ? "Yes" : "-"), sort: (r) => (r.gateway ? 1 : 0) },
          { key: "datasets", label: "Models", num: true, render: (r) => n(r.datasets) }, { key: "workspaces", label: "Workspaces", num: true, render: (r) => n(r.workspaces) },
          { key: "capacities", label: "Capacity", render: (r) => r.capacities.join(", ") },
          { key: "sizeGb", label: "Size", num: true, render: (r) => (r.sizeGb == null ? h("span", { class: "muted", text: "not known" }) : gb(r.sizeGb)), sort: (r) => r.sizeGb ?? -1 }] })));

    kids.push(h("div", { class: "section" }, h("h2", { text: "How to get a size" }),
      h("p", { class: "muted", text: "Ask the owner of each source for its size, or run these. Then click a row to enter it, or import a CSV with the columns server, database and gb." }),
      dataTable({ rows: HOWTO.map(([what, how]) => ({ what, how })), csvName: "how-to-size-sources", pageSize: 10, columns: [{ key: "what", label: "Source" }, { key: "how", label: "How", render: (r) => h("code", { text: r.how, style: { whiteSpace: "normal", wordBreak: "break-word" } }) }] })));
    body.replaceChildren(...kids);
  }
  await draw();
  return root;
}
