import { h, svg, fmt, icon, pill } from "../dom.js";
import { api } from "../api.js";
import { dataTable } from "../ui.js";
import { barList } from "../charts.js";
import { pageHead } from "./common.js";
import { tabs, fill, kpi } from "./widgets.js";

// Power BI & Fabric > Optimize: the Tableau team's data source export, assessed for the move to Fabric.
// Everything here is read from that export. What it cannot say (sizes, use, refresh schedules, most origins) is listed under "What the export does not say", never estimated.

const n = (v) => (v == null ? "-" : fmt.n(v));
const pl = (c, one, many) => `${fmt.n(c)} ${c === 1 ? one : many}`;
const card = (title, sub, ...body) => h("div", { class: "card" }, h("h3", {}, title, sub ? h("span", { class: "sub", text: sub }) : null), ...body);
const TONE = { save: "ok", info: "info", warn: "warn" };
const KIND_TONE = { datalake: "info", relational: "warn", file: "", prep: "warn", extract: "warn", unknown: "risk", admin: "", sample: "" };
const TIER = ["Lake and files only", "Prep flows or Custom SQL", "Databases on-premises"];

function importer(reload, current) {
  const msg = h("div", { class: "note" });
  const file = h("input", { type: "file", accept: ".xlsx,.xlsm,.csv,.tsv,.txt", hidden: true, "aria-label": "Tableau data source export", onchange: async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    msg.textContent = "Reading the export...";
    try {
      const out = await api.tableau.upload(f);
      msg.textContent = `Imported ${out.name}: ${n(out.rows)} rows.`;
      reload();
    } catch (err) { msg.textContent = err.message; }
  } });
  const remove = h("button", { class: "btn", type: "button", onclick: async () => {
    if (!confirm("Remove the imported Tableau export from the server? The assessment goes with it.")) return;
    try { await api.tableau.remove(); reload(); } catch (err) { msg.textContent = err.message; }
  } }, "Remove");
  return h("div", { class: "toolbar" }, file,
    h("button", { class: "btn primary", type: "button", onclick: () => file.click() }, icon("database"), current ? "Replace the export" : "Import the Tableau export"),
    current && !current.demo ? remove : null,
    current ? h("span", { class: "muted", text: `${current.demo ? "Example only: " : ""}${current.name}${current.asOf ? `, imported ${fmt.ago(current.asOf)}` : ""}` }) : null, msg);
}

function finding(f) {
  return h("div", { class: "banner " + (f.level === "warn" ? "demo" : "info") }, icon(f.level === "warn" ? "alert" : "check"), f.text);
}

// The target architecture drawn from the counts: sources, how they are ingested, OneLake, semantic models, reports.
function architecture(a) {
  const A = a.architecture, W = 1000, rows = A.sources;
  const box = (x, y, w, hh, cls, title, sub) => [
    svg("rect", { x, y, width: w, height: hh, rx: 10, class: "fx-box " + cls }),
    svg("text", { x: x + w / 2, y: y + 22, "text-anchor": "middle", class: "fx-box-t", "font-size": "13" }, title),
    sub ? svg("text", { x: x + w / 2, y: y + 40, "text-anchor": "middle", class: "fx-box-s" }, sub) : null];
  const wire = (x1, y1, x2, y2) => svg("path", { d: `M${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`, class: "fx-wire still" });
  const el = [];
  const ys = rows.map((_, i) => 40 + i * 58);
  rows.forEach((r, i) => el.push(...box(10, ys[i], 210, 48, "before", r.label, `${fmt.n(r.count)} ${r.count === 1 ? r.unit.replace(/s$/, "") : r.unit}${r.detail ? " · " + r.detail : ""}`)));
  const ing = [["On-premises data gateway", A.ingest.gateway ? pl(A.ingest.connections, "connection", "connections") : "not needed"], ["Pipelines and copy jobs", "lake, databases, files"], ["Dataflows Gen2 and notebooks", `${pl(A.ingest.dataflows, "Prep flow", "Prep flows")} rebuilt`]];
  const iy = [60, 140, 220];
  ing.forEach(([t, s], i) => el.push(...box(270, iy[i], 190, 56, "stay", t, s)));
  const lake = [["Bronze lakehouse", "raw copy of each source"], ["Silver lakehouse", "cleaned, conformed tables"], [`Gold, one per area (${fmt.n(A.workspaces.reporting)})`, "tables the reports read"]];
  lake.forEach(([t, s], i) => el.push(...box(510, iy[i], 190, 56, "after", t, s)));
  el.push(...box(750, 100, 110, 100, "before", "Models", pl(A.models, "semantic model", "semantic models")));
  el.push(...box(890, 100, 100, 100, "after", "Reports", `${fmt.n(A.reports)} · ${pl(A.pages, "page", "pages")}`));
  const into = [1, 0, 1, 1, 2];  // data lake and files and extracts go through pipelines, databases through the gateway, Prep outputs through dataflows
  rows.forEach((_, i) => el.push(wire(220, ys[i] + 24, 270, iy[into[i] ?? 1] + 28)));
  [0, 1, 2].forEach((i) => { el.push(wire(460, iy[i] + 28, 510, iy[i] + 28)); });
  el.push(wire(700, iy[2] + 28, 750, 150), wire(860, 150, 890, 150));
  el.push(svg("text", { x: 115, y: 24, "text-anchor": "middle", class: "fx-box-s" }, "Where the data is now"), svg("text", { x: 365, y: 44, "text-anchor": "middle", class: "fx-box-s" }, "Bring in"),
    svg("text", { x: 605, y: 44, "text-anchor": "middle", class: "fx-box-s" }, "OneLake"), svg("text", { x: 805, y: 84, "text-anchor": "middle", class: "fx-box-s" }, "Model"), svg("text", { x: 940, y: 84, "text-anchor": "middle", class: "fx-box-s" }, "Report"));
  return svg("svg", { viewBox: `0 0 ${W} 330`, class: "fx-flow", role: "img", "aria-label": `Target Fabric architecture: ${A.sources.length} kinds of source, a gateway and pipelines into OneLake, ${A.models} semantic models and ${A.reports} reports` }, ...el.flat().filter(Boolean));
}

function overview(a) {
  const t = a.totals, e = a.effort, k = a.kinds, none = k.filter((x) => x.kind === "unknown" || x.kind === "extract").reduce((s, x) => s + x.logical, 0), live = t.liveSources;
  return h("div", {},
    h("div", { class: "grid g-kpi" },
      kpi("Data source records", n(t.records), `${n(t.logical)} distinct: the same source is published again for each workbook`),
      kpi("Workbooks to move", n(t.workbooksMigrating), `of ${n(t.workbooks)}; ${n(t.views)} dashboards and sheets listed`),
      kpi("Retire or replace (workbooks)", n(t.workbooks - t.workbooksMigrating), `and ${n(t.records - (a.disposition.dataSources.migrate || 0))} data source records: samples, tests, archives, Tableau's own data`),
      kpi("Prep flows", n(t.flowsMigrating), "each rebuilt in Fabric"),
      kpi("Semantic models", n(t.clusters), `workbooks that share a source are one model; ${n(a.clusterSummary.shared)} groups hold more than one`),
      kpi("Origin not stated", live ? `${Math.round(100 * none / live)}%` : "-", `${n(none)} of ${n(live)} distinct sources: ask their owners`),
      kpi("Owners", n(t.owners), t.serviceAccounts ? `people, and ${n(t.serviceAccounts)} service account that needs named owners` : "people who own content"),
      kpi("Effort (person-days)", n(e.personDays), `about ${n(e.elapsedDays)} working days with a team of ${n(e.teamSize)}`)),
    a.demo ? h("div", { class: "banner demo" }, icon("alert"), "This is an example, not the Tableau team's export. Import the real export to see the assessment.") : null,
    h("h3", { text: "What stands out" }), a.findings.map(finding),
    card("What each source becomes", "distinct sources", dataTable({
      rows: k, csvName: "tableau-source-kinds", pageSize: 10, columns: [
        { key: "label", label: "Kind of source", render: (r) => pill(r.label, KIND_TONE[r.kind] || "") },
        { key: "logical", label: "Distinct", num: true, render: (r) => n(r.logical) }, { key: "records", label: "Records", num: true, render: (r) => n(r.records) },
        { key: "workbooks", label: "Workbook links", num: true, render: (r) => n(r.workbooks) },
        { key: "inferred", label: "Read from the name", num: true, render: (r) => (r.inferred ? `${n(r.inferred)} of ${n(r.logical)}` : "-") },
        { key: "target", label: "In Fabric" }] })),
    card("What the export does not say", "so none of it is estimated here", h("ul", { class: "muted", style: { margin: 0, paddingLeft: "18px" } }, a.gaps.map((g) => h("li", { text: g })))));
}

function archPanel(a) {
  const A = a.architecture, t = a.totals;
  const tip = (label, text) => h("li", {}, h("b", { text: label + " " }), text);
  return h("div", {},
    h("div", { class: "fx-panel" }, architecture(a)),
    card("How it is laid out", "derived from the export",
      h("ul", { class: "muted", style: { margin: 0, paddingLeft: "18px" } },
        tip("Workspaces.", `One platform workspace for the Bronze and Silver lakehouses, pipelines and dataflows, and ${pl(A.workspaces.reporting, "reporting workspace", "reporting workspaces")}, one for each business area, holding that area's Gold tables, semantic models and reports. It follows the project structure Tableau already has, so owners keep working in their own area.`),
        tip("Semantic models.", `${pl(t.clusters, "model", "models")}, not ${n(t.workbooksMigrating)}: workbooks that read the same data sources are one model with several reports. ${pl(a.clusterSummary.shared, "group holds", "groups hold")} more than one workbook${a.clusterSummary.largest ? `; the largest holds ${pl(a.clusterSummary.largest.workbooks, "workbook", "workbooks")} on ${pl(a.clusterSummary.largest.sources, "source", "sources")}` : ""}.`),
        tip("Data lake.", a.lake.length ? `${pl(a.lake.length, "schema", "schemas")} and ${pl(a.lake.reduce((s, x) => s + x.tables, 0), "named table", "named tables")} are read from source names. If Fabric can reach the lake, the Silver tables can read it directly; if not, a copy job brings the tables in. That has to be confirmed with the platform owners: it is not in the export.` : "No data lake sources were found."),
        tip("Databases.", a.systems.length ? `${pl(a.systems.length, "database connection is", "database connections are")} stated on ${pl(new Set(a.systems.map((s) => s.server.toLowerCase())).size, "server", "servers")}, all on-premises, so the on-premises data gateway carries them. Windows-authenticated ones need a gateway service account with access.` : "No database connections are stated."),
        tip("Extracts.", "A Tableau extract has no direct equivalent: the Import-mode model is refreshed from the source on a schedule. The refresh schedules are not in the export, so the Fabric refresh plan cannot be drawn from it."),
        tip("Prep flows.", `${pl(t.flowsMigrating, "flow becomes", "flows become")} Dataflow Gen2 for light transformations, or a pipeline with a notebook where the flow does more. They are rebuilt by hand.`),
        tip("Not in the export.", "Row-level security (user filters), calculated fields, parameters and actions are not listed, so they are the main unknown in the rebuild effort."))),
    h("p", { class: "muted", text: "Which Fabric item suits each source follows Microsoft's published options and is not verified against this tenant: confirm connector support for the data lake and DB2 in a pilot before committing the plan." }));
}

function plan(a) {
  const e = a.effort, w = e.weights;
  const max = Math.max(...a.waves.map((x) => x.elapsedDays), 1);
  return h("div", {},
    card("Effort", `${n(e.personDays)} person-days, about ${n(e.elapsedDays)} working days with a team of ${n(e.teamSize)}`, dataTable({
      rows: e.lines, csvName: "tableau-effort", pageSize: 20, columns: [{ key: "label", label: "Work" }, { key: "count", label: "Count", num: true, render: (r) => (r.count == null ? "-" : `${n(r.count)} ${r.count === 1 ? r.unit.replace(/s$/, "").replace(/ie$/, "y") : r.unit}`) }, { key: "days", label: "Person-days", num: true, render: (r) => n(Math.round(r.days)) }] }),
      h("p", { class: "muted", text: `Planning weights, not a Microsoft rule: ${w.workbookBase} days a workbook plus ${w.perView} a view and ${w.perExtraSource} for each extra source, ${w.perFlow} a Prep flow, ${w.perSystem} to connect each upstream system, ${w.perLakeSchema} a data lake schema, ${w.perFile} a file, ${w.perCustomSql} a Custom SQL query. Change them with fabric.tableauWeights, and the team with fabric.tableauTeamSize, in the config.` })),
    card("Waves", "sequential, working days with the team above", barList(a.waves.map((x) => ({ label: x.label, value: x.elapsedDays })), { warm: true }), dataTable({
      rows: a.waves, csvName: "tableau-waves", pageSize: 12, columns: [
        { key: "label", label: "Wave" }, { key: "areas", label: "Areas", render: (r) => (r.areas.length ? r.areas.join(", ") : "Platform, gateway, connections, retire what is not moving") },
        { key: "workbooks", label: "Workbooks", num: true, render: (r) => n(r.workbooks) }, { key: "flows", label: "Flows", num: true, render: (r) => n(r.flows) },
        { key: "effortDays", label: "Person-days", num: true, render: (r) => n(r.effortDays) }, { key: "elapsedDays", label: "Working days", num: true, render: (r) => n(r.elapsedDays) },
        { key: "start", label: "From", render: (r) => fmt.date(r.start) }, { key: "end", label: "To", render: (r) => fmt.date(r.end) }, { key: "note", label: "Why" }] }),
      h("p", { class: "muted", text: `The dates start today and run the waves one after another; waves can overlap with more people. The longest bar is ${n(max)} working days.` })),
    card("By business area", "where the work sits", dataTable({
      rows: a.areas, csvName: "tableau-areas", pageSize: 30, searchText: (r) => `${r.area} ${r.owners.join(" ")}`, columns: [
        { key: "area", label: "Area" }, { key: "workbooks", label: "Workbooks", num: true, render: (r) => n(r.workbooks) }, { key: "views", label: "Views", num: true, render: (r) => n(r.views) },
        { key: "flows", label: "Flows", num: true, render: (r) => n(r.flows) }, { key: "sources", label: "Sources", num: true, render: (r) => n(r.sources) },
        { key: "days", label: "Person-days", num: true, render: (r) => n(Math.round(r.days)) },
        { key: "tier", label: "Needs", render: (r) => pill(TIER[r.tier], r.tier === 2 ? "warn" : r.tier === 1 ? "info" : "ok"), sort: (r) => r.tier },
        { key: "waves", label: "Wave", render: (r) => (r.waves.length ? r.waves.join(", ") : "-"), sort: (r) => r.waves[0] ?? 99 },
        { key: "owners", label: "Owners", render: (r) => h("span", { class: "gv-trim", title: r.owners.join(", "), text: r.owners.slice(0, 3).join(", ") + (r.owners.length > 3 ? ` +${r.owners.length - 3}` : "") }) }] })));
}

function workbooks(a) {
  return dataTable({
    rows: a.workbooks, csvName: "tableau-workbooks", pageSize: 25, searchText: (r) => `${r.name} ${r.project} ${r.owner}`,
    filters: [{ key: "area", label: "Area" }, { key: "complexity", label: "Complexity" }, { key: "decision", label: "Decision", get: (r) => (r.retire ? "Retire" : "Move"), values: ["Move", "Retire"] }],
    columns: [
      { key: "name", label: "Workbook" }, { key: "area", label: "Area" }, { key: "team", label: "Team folder" }, { key: "owner", label: "Owner" },
      { key: "views", label: "Views", num: true, render: (r) => n(r.views) }, { key: "sources", label: "Sources", num: true, render: (r) => n(r.sources) },
      { key: "complexity", label: "Size", render: (r) => pill(r.complexity, r.complexity === "complex" ? "risk" : r.complexity === "medium" ? "warn" : "ok") },
      { key: "days", label: "Person-days", num: true, render: (r) => (r.retire ? "-" : n(r.days)) },
      { key: "retire", label: "Decision", render: (r) => (r.retire ? pill("Retire: " + (a.disposition.labels[r.retire] || r.retire), "") : pill("Move", "ok")), sort: (r) => (r.retire ? 1 : 0) }] });
}

function sources(a) {
  const label = Object.fromEntries(a.kinds.map((k) => [k.kind, k.label]));
  return h("div", {},
    dataTable({
      rows: a.sources, csvName: "tableau-data-sources", pageSize: 25, searchText: (r) => `${r.name} ${r.schema} ${r.owners.join(" ")}`,
      filters: [{ key: "kind", label: "Kind", get: (r) => label[r.kind] || r.kind }, { key: "decision", label: "Decision", get: (r) => (r.retire ? "Retire" : "Move"), values: ["Move", "Retire"] },
        { key: "unused", label: "Used", get: (r) => (r.unused ? "By no workbook" : "By a workbook"), values: ["By no workbook", "By a workbook"] }],
      columns: [
        { key: "name", label: "Data source", render: (r) => h("span", { class: "gv-trim", title: r.name, text: r.name }) },
        { key: "kind", label: "Kind", render: (r) => h("span", {}, pill(label[r.kind] || r.kind, KIND_TONE[r.kind] || ""), r.basis !== "stated" ? " " : "", r.basis !== "stated" ? pill("read from the name", "info") : null) },
        { key: "records", label: "Records", num: true, render: (r) => n(r.records) }, { key: "workbooks", label: "Workbooks", num: true, render: (r) => n(r.workbooks) },
        { key: "area", label: "Area" }, { key: "owners", label: "Owner", render: (r) => r.owners.join(", ") }] }),
    card("Data lake schemas", "read from source names, so inferred", dataTable({
      rows: a.lake, csvName: "tableau-lake-schemas", pageSize: 10, columns: [{ key: "schema", label: "Schema" }, { key: "tables", label: "Named tables", num: true }, { key: "sources", label: "Sources", num: true }, { key: "workbooks", label: "Workbooks", num: true }] })),
    card("Connections the export states", "type, server, database and the account", dataTable({
      rows: a.systems, csvName: "tableau-connections", pageSize: 10, columns: [
        { key: "type", label: "Type" }, { key: "server", label: "Server" }, { key: "database", label: "Database" }, { key: "auth", label: "Sign-in", render: (r) => r.auth.join(", ") || "-" },
        { key: "users", label: "Account", render: (r) => r.users.join(", ") || "-" }, { key: "records", label: "Records", num: true }] })));
}

function people(a) {
  return h("div", {},
    card("Owners", "who has to be asked", dataTable({
      rows: a.owners, csvName: "tableau-owners", pageSize: 20, searchText: (r) => r.name, columns: [
        { key: "name", label: "Owner", render: (r) => h("span", {}, r.name, r.serviceAccount ? " " : "", r.serviceAccount ? pill("service account", "warn") : null) },
        { key: "workbooks", label: "Workbooks", num: true }, { key: "dataSources", label: "Data sources", num: true }, { key: "flows", label: "Flows", num: true },
        { key: "areas", label: "Areas", render: (r) => r.areas.join(", ") }] })),
    card("Prep flows", "each is rebuilt", dataTable({
      rows: a.flows, csvName: "tableau-flows", pageSize: 15, searchText: (r) => `${r.name} ${r.project} ${r.owner}`, columns: [
        { key: "name", label: "Flow" }, { key: "owner", label: "Owner" }, { key: "project", label: "Project" }, { key: "outputs", label: "Linked sources", num: true }] })),
    card("Workbooks that share data", "built as one semantic model", dataTable({
      rows: a.clusters.filter((c) => c.workbooks > 1), csvName: "tableau-groups", pageSize: 10, columns: [
        { key: "workbooks", label: "Workbooks", num: true }, { key: "sources", label: "Shared sources", num: true }, { key: "areas", label: "Areas", render: (r) => r.areas.join(", ") }, { key: "names", label: "Includes", render: (r) => r.names.join(", ") }] })));
}

export async function render(ctx) {
  const root = h("div", {}, pageHead("Tableau estate", "The Tableau team's data source export, assessed for the move to Fabric: what to retire, what each source becomes, how workbooks group into models, who owns what, the effort and the waves to move them in."));
  const body = h("div");
  root.append(body);
  async function draw() {
    let a;
    try { a = await api.tableau.inventory(); } catch (e) {
      fill(body, importer(draw, null), h("div", { class: "banner" }, icon("alert"), h("span", {}, h("b", { text: e.status === 404 ? "No export imported yet. " : "" }), e.status === 404
        ? "Import the data source export the Tableau team supplies (an Excel or CSV file with the columns DS Name, DS Owner, Parent Type, Parent Name, Effective Project Name and View Name). It is kept on this server, for administrators only." : e.message)));
      return;
    }
    fill(body, importer(draw, a), tabs({
      "Assessment": () => overview(a), "Target architecture": () => archPanel(a), "Waves and effort": () => plan(a),
      "Workbooks": () => workbooks(a), "Data sources": () => sources(a), "Owners and flows": () => people(a),
    }, ctx.tableauTab));
  }
  await draw();
  return root;
}
