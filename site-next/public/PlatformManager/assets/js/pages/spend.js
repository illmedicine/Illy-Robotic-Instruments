import { h, fmt } from "../dom.js";
import { api } from "../api.js";
import { dataTable } from "../ui.js";
import { barList } from "../charts.js";
import { pageHead, noData } from "./common.js";

const kpi = (label, value, note) => h("div", { class: "card kpi", style: { cursor: "default" } }, h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "note", text: note }));
const card = (title, sub, body) => h("div", { class: "card" }, h("h3", {}, title, sub ? h("span", { class: "sub", text: sub }) : null), body);
const money = (cur, v) => fmt.usd(v, cur);
const gb = (v) => (v == null ? "-" : `${fmt.n(Math.round(v * 10) / 10)} GB`);
const monthLabel = (m) => { const d = new Date(`${m}-01T00:00:00`); return isNaN(d) ? m : d.toLocaleDateString(undefined, { month: "short", year: "numeric" }); };

const note = (text) => h("div", { class: "banner info", text });

// Which Azure subscriptions these figures come from, with the label set in the config (for example Production).
const sources = (cs) => h("div", { class: "banner info", text: "Source: Azure Cost Management for " + cs.scopes.filter((x) => !x.error).map((x) => `${x.label ? x.label + " " : ""}subscription ${x.name || x.scope} (${money(cs.currency, x.cost)})`).join("; ") + "." });

// Pay-as-you-go lines from Azure Cost Management, as a table.
function lineTable(cs, rows, csvName) {
  return dataTable({
    rows, csvName, pageSize: 15, searchText: (r) => `${r.service} ${r.category}`,
    columns: [{ key: "service", label: "Service" }, { key: "category", label: "Meter category" },
      { key: "cost", label: `Total, last ${cs.days} days`, title: "US dollars (USD) billed in the period", num: true, render: (r) => fmt.usd(r.cost, cs.currency), sort: (r) => r.cost },
      ...cs.byMonth.map((m) => ({ key: m.month, label: monthLabel(m.month), num: true, render: (r) => (r.byMonth[m.month] == null ? "-" : fmt.usd(r.byMonth[m.month], cs.currency)), sort: (r) => r.byMonth[m.month] ?? 0 }))],
  });
}

// What Microsoft Copilot costs: licences held (from the directory) and Copilot Studio pay-as-you-go (from Azure).
export async function copilot(ctx) {
  const root = h("div", {}, pageHead("Microsoft Copilot spend", "What Copilot costs: licences held, and Copilot Studio pay-as-you-go billed to Azure."));
  const [people, cs, az] = await Promise.all([api.peopleUsage("copilot"), api.data("costmgmt").catch(() => null), api.data("azure").catch(() => null)]);
  const s = people.available ? people.spend : null;
  const studio = cs?.copilotStudio;
  root.append(note("Microsoft does not report tokens or Copilot Credits per person or per prompt for Microsoft 365 Copilot. Licence spend is the licence price; Copilot Studio pay-as-you-go is the only usage-based Copilot cost in Azure. Prepaid Copilot Credits are in the Power Platform admin center (Licensing, Copilot Studio) and are not collected."));
  root.append(h("div", { class: "grid g-kpi" },
    ...(s ? [kpi("Licences held", fmt.n(s.licensed), `${money(s.currency, s.monthly)} a month at ${fmt.usd(s.pricePerLicence, s.currency, 2)} each`),
      kpi("Licence spend", `${money(s.currency, s.annual)} a year`, s.priceSource),
      kpi("Idle licences", fmt.n(s.idle), `${money(s.currency, s.idleAnnual)} a year on licences with no use in the audit period`)] : []),
    ...(studio ? [kpi("Copilot Studio pay-as-you-go", money(cs.currency, studio.cost), `over the last ${cs.days} days`),
      kpi("Copilot Credits implied", fmt.n(studio.credits), `cost divided by ${fmt.usd(studio.creditUsd, cs.currency, 2)} a credit`)] : [])));
  const studioSubs = az?.cost?.bySub ? az.subscriptions.map((sb) => { const l = (az.cost.bySub[sb.id]?.byService || []).filter((x) => /copilot studio|copilot credit/i.test(x.service)); const sum = (k) => l.reduce((a, x) => a + x[k], 0); return { name: sb.name || sb.id, last30: sum("last30"), prev30: sum("prev30"), cost: sum("cost") }; }).filter((r) => r.cost) : [];
  if (studioSubs.length) {
    const now = studioSubs.reduce((a, r) => a + r.last30, 0), before = studioSubs.reduce((a, r) => a + r.prev30, 0), cur = az.cost.currency;
    root.append(h("div", { class: "section" }, h("h2", { text: "Copilot Studio across all subscriptions" }),
      h("p", { class: "muted", text: `${money(cur, now)} in the last 30 days against ${money(cur, before)} in the 30 days before${before > 0 ? ` (${now >= before ? "+" : ""}${Math.round(((now - before) / before) * 100)}%)` : ""}, from Azure Cost Management in ${az.subscriptions.length} subscriptions.` }),
      dataTable({ rows: studioSubs, csvName: "copilot-studio-by-subscription", pageSize: 10, searchText: (r) => r.name,
        columns: [{ key: "name", label: "Subscription" }, { key: "last30", label: "Last 30 days", num: true, render: (r) => money(cur, r.last30), sort: (r) => r.last30 }, { key: "prev30", label: "Before that", num: true, render: (r) => money(cur, r.prev30), sort: (r) => r.prev30 },
          { key: "cost", label: `Last ${az.days || 90} days`, num: true, render: (r) => money(cur, r.cost), sort: (r) => r.cost }] })));
  }
  if (!cs) root.append(noData(ctx, "costmgmt", "Azure Cost Management"));
  else {
    root.append(sources(cs));
    const lines = cs.lines.filter((l) => /copilot/i.test(`${l.service} ${l.category}`));
    root.append(h("div", { class: "grid g-2" },
      card("Copilot Studio by month", "pay-as-you-go cost", studio.byMonth.length ? barList(studio.byMonth.map((m) => ({ label: monthLabel(m.month), value: Math.round(m.cost) })), { warm: true, format: (v) => fmt.usd(v) }) : h("div", { class: "empty", text: "No Copilot pay-as-you-go cost in the period." })),
      card("Copilot Credits by month", "implied", studio.byMonth.length ? barList(studio.byMonth.map((m) => ({ label: monthLabel(m.month), value: m.credits || 0 }))) : h("div", { class: "empty", text: "None." }))));
    if (lines.length) root.append(h("div", { class: "section" }, h("h2", { text: "Copilot lines in Azure" }), lineTable(cs, lines, "copilot-spend")));
    for (const sc of cs.scopes.filter((x) => x.error)) root.append(h("div", { class: "banner warn", text: `${sc.scope}: ${sc.error}` }));
  }
  return root;
}

const PART = { base: "Base", incremental: "Per licence", addon: "Add-on" };
const TYPE = { database: "Database", file: "File", log: "Log" };

// What the tenant is entitled to against what it uses, from the Power Platform licensing API.
function entitlement(t) {
  const pct = (x) => (x.usedPct == null ? "" : ` (${x.usedPct}%)`);
  const hot = t.types.filter((x) => x.usedPct >= 85);
  const out = h("div", { class: "section" }, h("h2", { text: "Tenant entitlement" }));
  out.append(h("div", { class: hot.length ? "banner warn" : "banner info", text: `${t.message || "Capacity status: " + (t.status || "unknown")} Licence model: ${t.model || "unknown"}. Entitlement is what Microsoft grants from your licences and add-ons; used is the stored size, counted against it as the rated figure.` }));
  out.append(h("div", { class: "grid g-kpi" }, ...t.types.map((x) => kpi(`${TYPE[x.type]} storage`, `${gb(x.used)} of ${gb(x.entitled)}`, `${x.usedPct == null ? "" : x.usedPct + "% used, "}${gb(x.free)} free${x.renews ? ", entitlement runs to " + x.renews : ""}${x.updated ? ", read " + x.updated : ""}`))));
  out.append(h("div", { class: "grid g-2" },
    card("Used against entitled", "GB", barList(t.types.flatMap((x) => [{ label: `${TYPE[x.type]} used${pct(x)}`, value: x.used || 0 }, { label: `${TYPE[x.type]} entitled`, value: x.entitled || 0 }]), { warm: true })),
    card("Where the entitlement comes from", "GB", dataTable({
      rows: t.types.map((x) => ({ type: TYPE[x.type], ...x.parts, entitled: x.entitled, rated: x.rated })), csvName: "dataverse-entitlement", pageSize: 10,
      columns: [{ key: "type", label: "Type" }, ...Object.keys(PART).map((k) => ({ key: k, label: PART[k], num: true, render: (r) => gb(r[k] ?? 0), sort: (r) => r[k] ?? 0 })),
        { key: "entitled", label: "Entitled", num: true, render: (r) => gb(r.entitled), sort: (r) => r.entitled ?? 0 }, { key: "rated", label: "Rated use", num: true, render: (r) => gb(r.rated), sort: (r) => r.rated ?? 0 }] }))));
  const lic = t.types.flatMap((x) => x.licences.map((l) => ({ type: TYPE[x.type], ...l })));
  if (lic.length) out.append(card("Largest contributing licences", "per storage type", dataTable({
    rows: lic, csvName: "dataverse-entitlement-licences", pageSize: 10, searchText: (r) => `${r.type} ${r.name}`,
    columns: [{ key: "type", label: "Type" }, { key: "name", label: "Licence" }, { key: "users", label: "Licensed users", num: true, render: (r) => fmt.n(r.users), sort: (r) => r.users },
      { key: "gb", label: "Capacity", num: true, render: (r) => gb(r.gb), sort: (r) => r.gb }] })));
  return out;
}

// Dataverse storage by environment, and the other Power Platform pay-as-you-go lines.
export async function capacity(ctx) {
  const root = h("div", {}, pageHead("Spend & capacity", "Dataverse storage by environment, and what Power Platform pay-as-you-go cost in Azure."));
  const [cap, cs] = await Promise.all([api.data("capacity").catch(() => null), api.data("costmgmt").catch(() => null)]);
  root.append(note("Per-table detail is in the Power Platform admin center (Licensing, Dataverse). Azure Cost Management shows only what is billed to an Azure subscription: prepaid licences and capacity are not in it."));
  if (!cap) root.append(noData(ctx, "capacity", "Dataverse storage"));
  else {
    const t = cap.totals;
    if (cap.tenant) root.append(entitlement(cap.tenant));
    else for (const w of (cap.warnings || []).filter((x) => /entitlement/i.test(x))) root.append(h("div", { class: "banner warn", text: w }));
    if (!t.reported) root.append(h("div", { class: "banner warn", text: (cap.warnings || [])[0] || "No environment returned storage figures." }));
    root.append(h("div", { class: "grid g-kpi" }, kpi("Database", gb(t.database), `${fmt.n(t.reported)} of ${fmt.n(t.environments)} environments reported`), kpi("File", gb(t.file), "Dataverse file storage"), kpi("Log", gb(t.log), "audit and trace logs")));
    const rows = cap.environments.filter((e) => e.reported);
    if (rows.length) {
      root.append(h("div", { class: "grid g-2" }, card("Largest environments", "database + file + log, GB", barList(rows.slice(0, 10).map((e) => ({ label: e.name, value: Math.round(e.total * 10) / 10 })), { warm: true })),
        card("By storage type", "tenant total, GB", barList([{ label: "Database", value: t.database }, { label: "File", value: t.file }, { label: "Log", value: t.log }]))));
      root.append(h("div", { class: "section" }, h("h2", { text: "Environments" }), dataTable({
        rows, csvName: "dataverse-storage", pageSize: 15, searchText: (r) => `${r.name} ${r.type}`,
        columns: [{ key: "name", label: "Environment" }, { key: "type", label: "Type" }, { key: "database", label: "Database", num: true, render: (r) => gb(r.database), sort: (r) => r.database ?? 0 },
          { key: "file", label: "File", num: true, render: (r) => gb(r.file), sort: (r) => r.file ?? 0 }, { key: "log", label: "Log", num: true, render: (r) => gb(r.log), sort: (r) => r.log ?? 0 },
          { key: "total", label: "Total", num: true, render: (r) => gb(r.total), sort: (r) => r.total }] })));
    }
  }
  if (!cs) root.append(noData(ctx, "costmgmt", "Azure Cost Management"));
  else {
    root.append(sources(cs));
    root.append(h("div", { class: "grid g-kpi" }, kpi("Power Platform and Copilot in Azure", money(cs.currency, cs.matched), `last ${cs.days} days, of ${money(cs.currency, cs.total)} across ${fmt.n(cs.scopes.length)} scope(s)`)));
    if (cs.lines.length) root.append(h("div", { class: "section" }, h("h2", { text: "Pay-as-you-go lines" }), lineTable(cs, cs.lines, "power-platform-pay-as-you-go")));
    for (const sc of cs.scopes.filter((x) => x.error)) root.append(h("div", { class: "banner warn", text: `${sc.scope}: ${sc.error}` }));
  }
  return root;
}
