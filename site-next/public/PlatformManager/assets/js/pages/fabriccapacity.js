import { h, fmt, pill, icon } from "../dom.js";
import { dataTable } from "../ui.js";
import { barList } from "../charts.js";

// Power BI & Fabric > Monitor: the capacities the tenant has and what runs on each, from the Fabric admin API.

const KIND = { trial: ["Fabric trial", "warn"], fabric: ["Fabric (F SKU)", "ok"], premium: ["Premium", ""], ppu: ["Premium Per User", "info"], other: ["Other", ""] };
const n = (v) => (v == null ? "-" : fmt.n(v));
const card = (title, sub, body) => h("div", { class: "card" }, h("h3", {}, title, sub ? h("span", { class: "sub", text: sub }) : null), body);
const kpi = (label, value, note) => h("div", { class: "card kpi", style: { cursor: "default" } }, h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "note", text: note }));

export function fabricCapacities(pbi) {
  const out = h("div", { class: "section" }, h("h2", { text: "Fabric capacities and what runs on them" }));
  const caps = pbi.fabric;
  for (const w of (pbi.warnings || []).filter((x) => /fabric/i.test(x))) out.append(h("div", { class: "banner warn" }, icon("alert"), w));
  if (!caps) {
    out.append(h("div", { class: "banner info" }, icon("alert"), "The items on each capacity have not been read yet. They come from the Fabric admin API at the next Power BI sync."));
    return out;
  }
  const trials = caps.filter((c) => c.kind === "trial");
  const items = caps.reduce((a, c) => a + (c.fabricItems || 0), 0);
  if (trials.length) out.append(h("div", { class: "banner info" }, icon("alert"),
    `${trials.map((c) => c.name).join(", ")} ${trials.length === 1 ? "is a Fabric trial capacity" : "are Fabric trial capacities"}. A trial is not an Azure resource: it has no subscription, resource group or bill, so it does not appear in the Azure portal. It is managed in the Fabric admin portal (Capacity settings, Trial), where its end date is shown; the API does not return it.`));
  out.append(h("div", { class: "grid g-kpi" },
    kpi("Capacities", n(caps.length), `${trials.length} trial, ${caps.filter((c) => c.kind === "fabric").length} F SKU, ${caps.filter((c) => c.kind === "premium").length} Premium`),
    kpi("Fabric items", n(items), "lakehouses, warehouses, notebooks, pipelines and the like")));
  out.append(dataTable({
    rows: caps, csvName: "fabric-capacities", pageSize: 10, searchText: (r) => `${r.name} ${r.sku} ${r.region}`,
    columns: [{ key: "name", label: "Capacity" }, { key: "kind", label: "Type", render: (r) => pill(...(KIND[r.kind] || KIND.other)), sort: (r) => r.kind },
      { key: "sku", label: "SKU" }, { key: "units", label: "Capacity units", num: true, render: (r) => n(r.units), sort: (r) => r.units ?? -1 },
      { key: "state", label: "State" }, { key: "region", label: "Region" },
      { key: "workspaceCount", label: "Workspaces with items", num: true, render: (r) => (r.read ? n(r.workspaceCount) : "not read"), sort: (r) => r.workspaceCount ?? -1 },
      { key: "fabricItems", label: "Fabric items", num: true, render: (r) => (r.read ? n(r.fabricItems) : "not read"), sort: (r) => r.fabricItems ?? -1 },
      { key: "powerBiItems", label: "Power BI items", num: true, render: (r) => (r.read ? n(r.powerBiItems) : "not read"), sort: (r) => r.powerBiItems ?? -1 }] }));

  for (const c of caps.filter((x) => x.fabricItems)) {
    out.append(h("div", { class: "section" }, h("h3", { text: `${c.name}: ${n(c.fabricItems)} Fabric items in ${n(c.workspaces.filter((w) => w.fabricItems).length)} workspaces` }),
      c.truncated ? h("div", { class: "banner warn" }, icon("alert"), "The item list was cut short, so these counts are partial.") : null,
      h("div", { class: "grid g-2" },
        card("By item type", "Fabric items", barList(c.byType.filter((t) => t.fabric).map((t) => ({ label: t.type, value: t.count })), { warm: true })),
        card("By workspace", "Fabric items", barList(c.workspaces.filter((w) => w.fabricItems).map((w) => ({ label: w.name, value: w.fabricItems }))))),
      dataTable({ rows: c.rows, csvName: `fabric-items-${c.name}`, pageSize: 15, searchText: (r) => `${r.type} ${r.name} ${r.workspace}`, filters: [{ key: "type", label: "Type" }, { key: "workspace", label: "Workspace" }],
        columns: [{ key: "type", label: "Type" }, { key: "name", label: "Item" }, { key: "workspace", label: "Workspace" }, { key: "updated", label: "Last updated" }] })));
  }
  return out;
}
