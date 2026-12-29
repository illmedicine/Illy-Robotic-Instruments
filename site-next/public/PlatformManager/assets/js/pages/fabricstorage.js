import { h, fmt, icon, pill } from "../dom.js";
import { dataTable } from "../ui.js";
import { barList } from "../charts.js";
import { noData } from "./common.js";

// Fabric planner: what storage the move to F64 has to hold (known where measured, estimated from item counts otherwise), and the Tableau estate that comes with it.

const n = (v) => (v == null ? "-" : fmt.n(v));
const gbText = (v) => (v == null ? "-" : v >= 1024 ? `${(v / 1024).toFixed(1)} TB` : `${fmt.n(Math.round(v * 10) / 10)} GB`);
const BASIS = { measured: ["Measured", "ok"], estimated: ["Estimated", "warn"], mixed: ["Part measured", "info"], stated: ["Stated in config", "info"] };

const kpi = (label, value, note) => h("div", { class: "card kpi", style: { cursor: "default" } }, h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "note", text: note || "" }));
const card = (title, sub, ...body) => h("div", { class: "card" }, h("h3", {}, title, sub ? h("span", { class: "sub", text: sub }) : null), ...body);

export function storageCard(ov) {
  const s = ov.storage;
  if (!s || !s.rows.length) {
    return card("Capacity and storage", "known vs estimated", h("div", { class: "banner" }, icon("alert"), "No Power BI workspace contents have been counted yet, so storage cannot be estimated. Sync the Power BI module."));
  }
  const f = s.f64, [bl, bk] = BASIS[s.basis] || ["", ""];
  const exports = ov.storageExports || [];
  const over = s.rows.filter((r) => r.overLimit);
  return h("div", { class: "section" }, h("h2", { text: "Capacity and storage" }),
    h("div", { class: "grid g-kpi" },
      kpi("Power BI storage", gbText(s.powerBiGb), `${gbText(s.measuredGb)} measured, ${gbText(s.estimatedGb)} estimated`),
      kpi("Tableau storage", s.tableauGb == null ? "not connected" : gbText(s.tableauGb), s.tableauGb == null ? "no Tableau data yet" : "active workbooks, taken as the size in Fabric"),
      kpi("F64 has to hold", gbText(s.totalGb), `${BASIS[s.basis]?.[0] || ""}; OneLake at $${f.onelakeUsdPerGbMonth} a GB a month is $${fmt.n(f.annualUsd)} a year`),
      kpi("Largest model known", f.largestKnownGb == null ? "not measured" : gbText(f.largestKnownGb), `F64 allows ${f.memoryGb} GB per model, about ${f.refreshSafeModelGb} GB once a refresh holds a second copy`),
      kpi("Large-format models", n(f.largeFormatModels), "stored in the large format: the ones to check against the limit first")),
    h("p", {}, pill(bl, bk), " ", s.basis === "measured" ? "Every capacity has a measured size from an uploaded export." : "Capacities without an uploaded size are estimated from their model counts, not measured."),
    s.basis !== "measured" ? h("div", { class: "banner info" }, icon("alert"), h("span", {}, h("b", { text: "How to replace the estimate with a measurement. " }),
      `The Power BI admin API does not return model sizes. Upload an export that has a size column in a stated unit (Storage (GB), Dataset size (MB), Size (bytes)) and a Capacity column on the Renewal documents tab of Validate renewal decisions, for example from the Fabric Capacity Metrics app. Until then each model is assumed to hold ${s.assumptions.modelGb} GB and each large-format model ${s.assumptions.largeModelGb} GB (fabric.assumedModelGb and fabric.assumedLargeModelGb in the config).`)) : null,
    over.length ? h("div", { class: "banner demo" }, icon("alert"), `${over.map((r) => r.capacity).join(", ")}: the largest known model needs more than ${f.memoryGb} GB while it refreshes, so it will not fit on F64 as it is.`) : null,
    s.statedGb != null ? h("p", { class: "muted", text: `The Power BI total is the ${gbText(s.statedGb)} stated in config (fabric.onelakeGb); the per-capacity figures below are shown for reference.` }) : null,
    h("div", { class: "grid g-2" },
      card("Known against estimated", "GB, Power BI Premium capacities", barList([{ label: "Measured", value: Math.round(s.measuredGb) }, { label: "Estimated", value: Math.round(s.estimatedGb) }, ...(s.tableauGb ? [{ label: "Tableau (active workbooks)", value: Math.round(s.tableauGb) }] : [])], { warm: true })),
      card("Per-model memory limit by size", "Microsoft's published figure", barList([["F32", 10], ["F64", 25], ["F128", 50], ["F256", 100]].map(([label, value]) => ({ label, value }))))),
    dataTable({
      rows: s.rows, csvName: "fabric-storage", pageSize: 25, searchText: (r) => r.capacity,
      columns: [{ key: "capacity", label: "Capacity" }, { key: "sku", label: "SKU", render: (r) => r.sku || "-" }, { key: "fEquivalent", label: "Fabric equivalent", render: (r) => r.fEquivalent || "-" },
        { key: "workspaces", label: "Workspaces", num: true, render: (r) => n(r.workspaces) }, { key: "models", label: "Models", num: true, render: (r) => n(r.models) }, { key: "largeModels", label: "Large format", num: true, render: (r) => n(r.largeModels) },
        { key: "knownGb", label: "Known", num: true, render: (r) => gbText(r.knownGb), sort: (r) => r.knownGb ?? -1 }, { key: "estimatedGb", label: "Estimated", num: true, render: (r) => gbText(r.estimatedGb) },
        { key: "gb", label: "Used in the plan", num: true, render: (r) => h("span", {}, gbText(r.gb), " ", pill(BASIS[r.basis][0], BASIS[r.basis][1])), sort: (r) => r.gb },
        { key: "largestKnownGb", label: "Largest model", num: true, render: (r) => gbText(r.largestKnownGb), sort: (r) => r.largestKnownGb ?? -1 },
        { key: "memoryLimitGb", label: "Per-model limit", num: true, render: (r) => (r.memoryLimitGb ? `${r.memoryLimitGb} GB` : "-") }] }),
    exports.length ? h("p", { class: "muted", text: `Sizes read from: ${exports.map((e) => `${e.source} (${gbText(e.totalGb)} in ${fmt.n(e.items)} rows)`).join("; ")}.` }) : null);
}

const ROLE_NOTE = "Creators and people who can publish map to Power BI creators (they need Pro). Explorers and viewers map to viewers (free on F64 and above).";

// What the imported Tableau data source export adds: the assessed effort, and the team that would finish it before Premium ends.
function exportBlock(a) {
  const v = a.inventory, f = a.finishBy;
  return h("div", { class: "section" }, h("h3", {}, "From the Tableau data source export ", pill("assessed", "info")),
    h("div", { class: "grid g-kpi" },
      kpi("Workbooks to move", n(a.workbooks), `of ${n(a.workbooksTotal)}; ${n(v.retired)} are samples, tests, archives or Tableau's own data`),
      kpi("Content owners", n(v.owners), a.live ? "people who own content in the export (the planner counts creators from the server)" : "counted as creators: who only views is not in the export"),
      kpi("Migration effort (person-days)", n(v.personDays), `about ${n(v.elapsedDays)} working days with a team of ${n(v.teamSize)}`),
      kpi("Team to finish by Premium end", f ? n(f.team) : "-", f ? `people, with ${n(f.workingDays)} working days left until ${fmt.date(f.date)}` : "no end date set: set fabric.premiumEndDate to see it")),
    h("p", { class: "muted" }, "Tableau content is built on Fabric after the capacity exists, so this effort is shown beside the Power BI move and does not move the Premium deadline. ",
      h("a", { href: "#tableauestate", text: "Open the Tableau estate assessment" }), " for the waves, the target architecture and every workbook."));
}

export function tableauCard(ctx, ov, toggle) {
  const t = ov.tableau, a = ov.tableauAddition;
  if (!a) {
    return h("div", { class: "section" }, h("h2", { text: "Tableau" }),
      noData(ctx, "tableau", "Tableau"),
      h("p", { class: "muted" }, "Until Tableau is connected or its data source export is imported, its users, workbooks and extracts are not in this plan. Connecting needs the Tableau server address and a personal access token: see Connect your tenant, Tableau. The export is imported on the ",
        h("a", { href: "#tableauestate", text: "Tableau estate" }), " page."));
  }
  if (!t) {
    return h("div", { class: "section" }, h("h2", {}, "Tableau", " ", pill("from the data source export", "info")),
      h("label", { class: "gv-toggle" }, toggle, " Include Tableau in the plan below (the people who own Tableau content, and the migration effort)"),
      exportBlock(a),
      h("p", { class: "muted", text: "The Tableau server is not connected, so viewers, storage and how much each workbook is used are not known and are not in the plan. Connect it (Connect your tenant, Tableau) to add them." }));
  }
  const u = t.users, wb = t.workbooks, ds = t.datasources;
  return h("div", { class: "section" }, h("h2", {}, "Tableau", " ", pill(`${t.server}${t.site && t.site !== "Default" ? " / " + t.site : ""}`, "info")),
    h("label", { class: "gv-toggle" }, toggle, " Include Tableau in the plan below (people who are not already Power BI users, extract storage and migration effort)"),
    a.inventory ? exportBlock(a) : null,
    (t.warnings || []).map((w) => h("div", { class: "banner info" }, icon("alert"), w)),
    h("div", { class: "grid g-kpi" },
      kpi("Licensed users", n(u.licensed), `${n(u.creators)} creators, ${n(u.publishers)} can publish, ${n(u.viewers)} explorers and viewers`),
      kpi(`Active in ${u.inactiveDays} days`, n(u.active.creators + u.active.publishers + u.active.viewers), `${n(u.inactive)} inactive, ${n(u.neverSignedIn)} never signed in`),
      kpi("Workbooks", `${n(wb.active)} of ${n(wb.total)}`, `${n(wb.unused)} unused: no views and not updated in ${wb.staleDays} days`),
      kpi("Workbook storage", gbText(wb.sizeMb / 1024), `${gbText(wb.activeSizeMb / 1024)} in active workbooks; largest ${gbText(wb.largestMb / 1024)}`),
      kpi("Data sources", n(ds.total), `${n(ds.withExtracts)} with extracts`),
      kpi("Added to the plan", `+${n(a.extraCreators + a.extraViewers)} people`, `${n(a.extraCreators)} creators and ${n(a.extraViewers)} viewers; ` + (a.overlap ? `${n(a.overlap.creators + a.overlap.viewers)} Tableau users already use Power BI and are not counted twice` : "overlap with Power BI users is unknown (Tableau names are not email addresses), so everyone is counted"))),
    h("p", { class: "muted", text: a.basis === "inventory" ? `${ROLE_NOTE} Workbook storage is taken as the size the data would occupy in Fabric, which is an assumption. The migration effort comes from the imported data source export, below.`
      : `${ROLE_NOTE} Migration effort added: about ${n(a.migrationDays)} working days (${a.weights.perWorkbook} a workbook in use, ${a.weights.perExtract} an extract data source): a planning heuristic, not a Microsoft rule. Workbook size is taken as the size the data would occupy in Fabric, which is an assumption.` }),
    h("div", { class: "grid g-2" },
      card("Users by Tableau role", `${n(u.total)} users`, barList(u.byRole.map((r) => ({ label: r.role, value: r.count })))),
      card("Largest projects", "workbook storage, GB", barList(wb.byProject.slice(0, 10).map((p) => ({ label: p.project, value: Math.round(p.sizeMb / 1024) })), { warm: true }))),
    h("div", { class: "section" }, h("h3", { text: "Largest workbooks" }), dataTable({
      rows: wb.top, csvName: "tableau-workbooks", pageSize: 10, searchText: (r) => `${r.name} ${r.project}`,
      columns: [{ key: "name", label: "Workbook" }, { key: "project", label: "Project" }, { key: "sizeMb", label: "Size", num: true, render: (r) => gbText(r.sizeMb / 1024), sort: (r) => r.sizeMb },
        { key: "views", label: "Views", num: true, render: (r) => n(r.views) }, { key: "updated", label: "Updated" }, { key: "active", label: "In use", render: (r) => (r.active ? pill("Yes", "ok") : pill("No", "")) }] })));
}
