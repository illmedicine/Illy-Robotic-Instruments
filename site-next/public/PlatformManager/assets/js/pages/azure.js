import { hashNow, go as routeGo, replaceRoute } from "../route.js";
import { h, fmt, icon, pill, copyText } from "../dom.js";
import { api } from "../api.js";
import { dataTable, openDrawer } from "../ui.js";
import { barList, lineChart } from "../charts.js";
import { pageHead, noData } from "./common.js";
import { visualizer } from "./azurevisual.js";
import { fabricPanel } from "./fabriccontrol.js";
import { picker, selection, scoped, scopeLabel } from "./azurescope.js";

// Azure: what the app can read per subscription (resource groups, cost, Advisor). A part it may not read is said to be unread, never shown as zero.

const n = (v) => (v == null ? "-" : fmt.n(v));
const kpi = (label, value, note) => h("div", { class: "card kpi", style: { cursor: "default" } }, h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "note", text: note || "" }));
const card = (title, sub, body) => h("div", { class: "card" }, h("h3", {}, title, sub ? h("span", { class: "sub", text: sub }) : null), body);
const money = (cur, v) => (v == null ? "-" : fmt.usd(v, cur));
const change = (now, before) => (before > 0 ? Math.round((1000 * (now - before)) / before) / 10 : null);
const arrow = (c) => (c == null ? "-" : `${c > 0 ? "+" : ""}${c}%`);
const monthLabel = (m) => { const d = new Date(`${m}-01T00:00:00`); return isNaN(d) ? m : d.toLocaleDateString(undefined, { month: "short", year: "numeric" }); };
const groupName = (s) => s || "(no resource group)";
const IMPACT = { high: "risk", medium: "warn", low: "info" };

async function load(ctx, root, what) {
  try { return await api.data("azure"); } catch (e) {
    if (e.status === 404) root.append(noData(ctx, "azure", what));
    else root.append(h("div", { class: "banner error" }, icon("alert"), e.message));
    root.append(h("p", { class: "muted" }, "Reading Azure needs the Reader and Cost Management Reader roles on each subscription. ", h("a", { href: "#connect", text: "Open Connect your tenant" }), "."));
    return null;
  }
}

const warnings = (v) => (v.warnings || []).map((w) => h("div", { class: "banner warn" }, icon("alert"), w));
const rerender = () => window.dispatchEvent(new Event("hashchange"));

// The picker, what it covers, and a note when the chosen subscriptions have a part the data does not hold.
function scopeBar(v, sel, S) {
  return [h("div", { class: "azscope" }, picker(v, rerender), h("span", { class: "muted", text: `Showing ${scopeLabel(v, sel).toLowerCase()}. Your choice is kept in this browser.` })),
    S.costStale ? h("div", { class: "banner warn" }, icon("alert"), "Cost by subscription is not in the data held yet. Run a sync of Azure to see it for a chosen subscription.") : null,
    S.cost && S.costNotRead ? h("div", { class: "banner warn" }, icon("alert"), `Cost was not read for ${S.costNotRead} of the chosen subscription${S.costNotRead === 1 ? "" : "s"}, so the cost shown leaves ${S.costNotRead === 1 ? "it" : "them"} out.`) : null].filter(Boolean);
}

// ------------------------------------------------------------------ Summary

export async function summary(ctx) {
  const root = h("div", {}, pageHead("Azure summary", "Subscriptions, resource groups, cost and Azure Advisor findings, read from the subscriptions Platform Manager can see."));
  const v = await load(ctx, root, "The Azure overview");
  if (!v) return root;
  const sel = selection(v), S = scoped(v, sel), c = S.cost, A = S.advisor, T = S.totals;
  root.append(...scopeBar(v, sel, S));
  const now30 = c ? c.byService.reduce((a, x) => a + x.last30, 0) : 0, prev30 = c ? c.byService.reduce((a, x) => a + x.prev30, 0) : 0;
  const high = A.byImpact.find((x) => x.impact.toLowerCase() === "high")?.count || 0;
  const cat = (k) => A.byCategory.find((x) => x.category === k)?.count || 0;
  root.append(h("div", { class: "grid g-kpi" },
    kpi("Subscriptions read", `${n(T.read)} of ${n(T.subscriptions)}`, "a subscription with a part it cannot read is flagged below"),
    kpi("Resource groups", n(T.resourceGroups), `${n(T.untaggedGroups)} carry no tags${T.resources == null ? "" : `; ${n(T.resources)} resources`}`),
    c ? kpi("Cost, last 30 days", money(c.currency, now30), `${arrow(change(now30, prev30))} on the 30 days before, to ${c.last}`) : kpi("Cost", "-", "not read"),
    kpi("Advisor findings", n(A.total), `${n(high)} high impact; ${n(cat("Security"))} security, ${n(cat("Cost"))} cost, ${n(cat("HighAvailability"))} availability`)));
  root.append(...warnings(v));

  root.append(h("div", { class: "grid g-2" },
    card("Cost by day", c ? `US dollars (USD) per day, last ${v.days} days` : "", c ? lineChart(c.byDay, [{ key: "cost", label: "Cost per day" }]) : h("div", { class: "empty", text: "Cost was not read." })),
    card("Advisor by category", `${n(A.total)} findings`, A.total ? barList(A.byCategory.map((x) => ({ label: x.label, value: x.count })), { warm: true, link: () => "#azureadvisor" }) : h("div", { class: "empty", text: "No Advisor findings were read." }))));

  root.append(h("div", { class: "section" }, h("h2", { text: "Subscriptions" }), dataTable({
    rows: S.subs, csvName: "azure-subscriptions", pageSize: 20, searchText: (r) => `${r.name} ${r.id}`,
    columns: [{ key: "name", label: "Subscription", render: (r) => h("a", { href: `#azuresubscription/${r.id}`, text: r.name || r.id }) }, { key: "id", label: "Id", render: (r) => h("code", { text: r.id }) },
      { key: "groups", label: "Resource groups", num: true, render: (r) => n(r.groups) }, { key: "resources", label: "Resources", num: true, render: (r) => n(r.resources) },
      { key: "cost", label: `Cost, last ${v.days} days`, title: "US dollars (USD), billed in the period shown", num: true, render: (r) => (r.cost == null ? "-" : fmt.usd(r.cost, c?.currency)), sort: (r) => r.cost ?? -1 },
      { key: "advisor", label: "Advisor", num: true, render: (r) => n(r.advisor) },
      { key: "errors", label: "Read", sort: (r) => Object.keys(r.errors).length, render: (r) => (Object.keys(r.errors).length ? pill(`Not read: ${Object.keys(r.errors).join(", ")}`, "warn") : pill("All parts", "ok")) }] })));

  const subName = (id) => v.subscriptions.find((s) => s.id === id)?.name || id;
  root.append(fabricPanel(await api.azureFabric().catch(() => null), subName, () => window.dispatchEvent(new Event("hashchange"))));

  root.append(h("div", { class: "section" }, h("h2", { text: "Resource groups" }),
    h("p", { class: "muted" }, "Cost is over the window read. Tags with a value that looks like a secret are counted and never shown. For classification tags on data resources see ", h("a", { href: "#pbitags", text: "Azure resource tags" }), "."),
    dataTable({
      rows: S.groups, csvName: "azure-resource-groups", pageSize: 20, searchText: (r) => `${r.name} ${r.subName} ${r.location} ${Object.entries(r.tags).map(([k, x]) => k + " " + x).join(" ")}`,
      filters: [{ key: "subName", label: "Subscription" }],
      columns: [{ key: "name", label: "Resource group" }, { key: "subName", label: "Subscription" }, { key: "location", label: "Region" },
        { key: "cost", label: `Cost, last ${v.days} days`, title: "US dollars (USD), billed in the period shown", num: true, render: (r) => (r.cost == null ? "-" : fmt.usd(r.cost, c?.currency)), sort: (r) => r.cost ?? -1 },
        { key: "chg", label: "vs previous 30 days", num: true, render: (r) => arrow(change(r.last30, r.prev30)), sort: (r) => change(r.last30 ?? 0, r.prev30 ?? 0) ?? -1e9 },
        { key: "advisor", label: "Advisor", num: true, render: (r) => n(r.advisor) },
        { key: "tagCount", label: "Tags", render: (r) => (r.tagCount ? Object.entries(r.tags).map(([k, x]) => `${k}=${x}`).join(", ") || `${r.tagCount} hidden` : pill("None", "warn")), sort: (r) => r.tagCount }] })));
  return root;
}

// ------------------------------------------------------------------ Cost

export async function cost(ctx) {
  const root = h("div", {}, pageHead("Azure cost", "What the subscriptions cost, by resource group and service, and what changed in the last 30 days."));
  const v = await load(ctx, root, "Azure cost");
  if (!v) return root;
  const sel = selection(v), S = scoped(v, sel), c = S.cost;
  root.append(...scopeBar(v, sel, S), ...warnings(v));
  if (!c) { if (!S.costStale) root.append(h("div", { class: "banner warn" }, icon("alert"), "Cost was not read for the subscriptions shown. It needs Cost Management Reader.")); return root; }
  const now = c.byService.reduce((a, x) => a + x.last30, 0), before = c.byService.reduce((a, x) => a + x.prev30, 0), cur = c.currency;
  root.append(h("div", { class: "banner info", text: "Cost Management reports what is billed to the subscriptions read. The latest day or two can be incomplete, and prepaid licences are not in it." }));
  root.append(h("div", { class: "grid g-kpi" },
    kpi("Last 30 days", money(cur, now), `to ${c.last}`), kpi("Previous 30 days", money(cur, before), arrow(change(now, before)) + " change"),
    kpi(`Total, ${v.days} days`, money(cur, c.total), `${n(c.byGroup.length)} resource groups, ${n(c.byService.length)} services`)));
  root.append(h("div", { class: "grid g-2" },
    card("Cost by day", "US dollars (USD) per day", lineChart(c.byDay, [{ key: "cost", label: "Cost per day" }])),
    card("Cost by month", "US dollars (USD); the first and last month are partial", barList(c.byMonth.map((m) => ({ label: monthLabel(m.month), value: Math.round(m.cost) })), { warm: true, format: (x) => fmt.usd(x) }))));

  const mv = (items, label) => items.length ? barList(items.map((x) => ({ label: label(x), value: Math.round(Math.abs(x.change)) })), { warm: true, format: (v) => fmt.usd(v) }) : h("div", { class: "empty", text: "No change of note." });
  root.append(h("div", { class: "section" }, h("h2", { text: "What changed" }), h("p", { class: "muted", text: `Last 30 days against the 30 days before, in ${cur}.` }),
    h("div", { class: "grid g-2" },
      card("Resource groups costing more", "biggest increases", mv(c.movers.groups.up, (x) => groupName(x.name))), card("Resource groups costing less", "biggest decreases", mv(c.movers.groups.down, (x) => groupName(x.name))),
      card("Services costing more", "biggest increases", mv(c.movers.services.up, (x) => x.service)), card("Services costing less", "biggest decreases", mv(c.movers.services.down, (x) => x.service)))));

  const subName = Object.fromEntries(v.subscriptions.map((s) => [s.id, s.name || s.id]));
  const cols = [
    { key: "cost", label: `Total, ${v.days} days`, num: true, render: (r) => fmt.usd(r.cost, cur), sort: (r) => r.cost },
    { key: "last30", label: "Last 30 days", num: true, render: (r) => fmt.usd(r.last30, cur), sort: (r) => r.last30 },
    { key: "prev30", label: "Previous 30 days", num: true, render: (r) => fmt.usd(r.prev30, cur), sort: (r) => r.prev30 },
    { key: "chg", label: "Change", num: true, render: (r) => arrow(change(r.last30, r.prev30)), sort: (r) => change(r.last30, r.prev30) ?? -1e9 }];
  root.append(h("div", { class: "section" }, h("h2", { text: "By resource group" }), dataTable({
    rows: c.byGroup, csvName: "azure-cost-by-resource-group", pageSize: 15, searchText: (r) => `${r.name} ${subName[r.sub] || ""}`,
    columns: [{ key: "name", label: "Resource group", render: (r) => groupName(r.name) }, { key: "sub", label: "Subscription", render: (r) => subName[r.sub] || r.sub }, ...cols] })));
  root.append(h("div", { class: "section" }, h("h2", { text: "By service" }), dataTable({
    rows: c.byService, csvName: "azure-cost-by-service", pageSize: 15, searchText: (r) => r.service, columns: [{ key: "service", label: "Service" }, ...cols] })));
  return root;
}

// ------------------------------------------------------------------ Advisor

export async function advisor(ctx) {
  const root = h("div", {}, pageHead("Azure Advisor", "What Azure itself recommends for cost, security, availability and operations, across the subscriptions Platform Manager can see."));
  const v = await load(ctx, root, "Azure Advisor findings");
  if (!v) return root;
  const sel = selection(v), S = scoped(v, sel), A = S.advisor, subName = Object.fromEntries(v.subscriptions.map((s) => [s.id, s.name || s.id]));
  root.append(...scopeBar(v, sel, S), ...warnings(v));
  root.append(h("div", { class: "grid g-kpi" }, kpi("Findings", n(A.total), A.capped ? `the list below shows the first ${n(A.items.length)}` : "all read"),
    ...A.byCategory.map((x) => kpi(x.label, n(x.count), "findings")),
    ...A.byImpact.map((x) => kpi(`${x.impact} impact`, n(x.count), "across all categories"))));
  if (!A.total) { root.append(h("div", { class: "banner info" }, icon("check"), "Advisor returned no findings for the subscriptions shown.")); return root; }
  root.append(h("div", { class: "section" }, dataTable({
    rows: A.items, csvName: "azure-advisor", pageSize: 25, searchText: (r) => `${r.name} ${r.type} ${r.problem} ${r.rg} ${r.category}`,
    filters: [{ key: "category", label: "Category" }, { key: "impact", label: "Impact" }, { key: "rg", label: "Resource group" }],
    onRow: (r) => openDrawer(r.name || r.type || "Recommendation", [["Category", r.category], ["Impact", r.impact], ["Resource type", r.type], ["Resource", r.name], ["Resource group", r.rg], ["Subscription", subName[r.sub] || r.sub],
      ["Problem", r.problem], ["Recommended fix", r.solution], ["Updated", r.updated]]),
    columns: [{ key: "impact", label: "Impact", render: (r) => (r.impact ? pill(r.impact, IMPACT[r.impact.toLowerCase()] || "") : "-"), sort: (r) => ({ high: 0, medium: 1, low: 2 })[r.impact.toLowerCase()] ?? 3 },
      { key: "category", label: "Category" }, { key: "problem", label: "Finding", render: (r) => r.problem || "-" }, { key: "name", label: "Resource", render: (r) => r.name || "-" },
      { key: "type", label: "Type" }, { key: "rg", label: "Resource group" }, { key: "sub", label: "Subscription", render: (r) => subName[r.sub] || r.sub }] })));
  return root;
}

// ------------------------------------------------------------------ Subscriptions, from the top down

export async function subscription(ctx) {
  const id = (hashNow().split("/")[1] || "").toLowerCase();
  const root = h("div", {}, pageHead("Azure subscriptions", id ? "One subscription from the top down: its resource groups, resources and the links between them, cost, Advisor and Fabric capacities." : "Every Azure subscription Platform Manager can read. Open one to see what is in it."));
  const v = await load(ctx, root, "The Azure overview");
  if (!v) return root;
  const cur = v.cost?.currency || "";
  if (!id) {
    root.append(h("div", { class: "grid g-3" }, v.subscriptions.map((s) => h("a", { class: "card sub-card", href: `#azuresubscription/${s.id}` },
      h("h3", { text: s.name || s.id }), h("div", { class: "note" }, h("code", { text: s.id })),
      h("div", { class: "sub-stats" }, [[n(s.groups), "resource groups"], [n(s.resources), "resources"], [s.cost == null ? "-" : money(cur, s.cost), `cost over ${v.days} days`], [n(s.advisor), "Advisor findings"]].map(([a, b]) => h("div", {}, h("b", { text: a }), h("span", { text: " " + b })))),
      Object.keys(s.errors).length ? pill(`Not read: ${Object.keys(s.errors).join(", ")}`, "warn") : pill("All parts read", "ok")))));
    root.append(h("div", { class: "section" }, fabricPanel(await api.azureFabric().catch(() => null), (x) => v.subscriptions.find((s) => s.id === x)?.name || x, () => window.dispatchEvent(new Event("hashchange")))));
    const cid = ctx.status?.tenant?.clientId || "<client-id>";
    const cmd = `for S in $(az account list --query "[].id" -o tsv); do\n  for R in "Reader" "Cost Management Reader"; do\n    az role assignment create --assignee ${cid} --role "$R" --scope /subscriptions/$S --only-show-errors\n  done\ndone`;
    const copy = h("button", { class: "btn", type: "button", text: "Copy the command", onclick: () => copyText(cmd, copy) });
    root.append(h("div", { class: "section" }, h("h2", { text: "Subscriptions Platform Manager cannot see" }),
      h("p", { class: "muted", text: `Platform Manager lists only the subscriptions its Azure app has a role on (${v.subscriptions.length} now). Your main production subscription, and the Identity subscription that holds the Fabric capacity, appear here once the app has the Reader role on them. Run this in Cloud Shell as someone who can assign roles: it grants Reader and Cost Management Reader on every subscription that person can see, and reports the ones they cannot change.` }),
      h("pre", { class: "code" }, h("code", { text: cmd })), copy));
    return root;
  }
  let d;
  try { d = await api.azureSubscription(id); } catch (e) { root.append(h("div", { class: "banner error" }, icon("alert"), e.status === 404 ? "That subscription was not read. Pick one from the list." : e.message), h("a", { class: "btn", href: "#azuresubscription", text: "All subscriptions" })); return root; }
  const s = d.subscription, c = d.cost, inv = d.inventory;
  root.append(h("div", { class: "toolbar" }, h("a", { class: "btn", href: "#azuresubscription", text: "All subscriptions" }), h("h2", { style: { margin: "0 12px" }, text: s.name || s.id }), h("code", { text: s.id })));
  for (const w of d.warnings || []) root.append(h("div", { class: "banner warn" }, icon("alert"), w));
  for (const [part, why] of Object.entries(s.errors || {})) root.append(h("div", { class: "banner warn" }, icon("alert"), `${part} was not read: ${why}`));
  root.append(h("div", { class: "grid g-kpi" }, kpi("Resource groups", n(s.groups), `${d.groups.filter((g) => !g.tagCount).length} carry no tags`), kpi("Resources", n(s.resources), inv ? `${inv.byCategory.slice(0, 3).map((x) => `${x.count} ${x.category.toLowerCase()}`).join(", ")}` : "not listed"),
    c ? kpi("Cost, last 30 days", money(c.currency, c.last30), `${arrow(change(c.last30, c.prev30))} on the 30 days before`) : kpi("Cost", "-", "not read"), kpi("Advisor findings", n(d.advisor.length), `${d.advisor.filter((a) => a.impact.toLowerCase() === "high").length} high impact`)));
  if (d.fabric.length) root.append(fabricPanel({ enabled: (await api.azureFabric().catch(() => ({}))).enabled, capacities: d.fabric, errors: [], asOf: null }, () => s.name || s.id, () => window.dispatchEvent(new Event("hashchange"))));

  const live = Object.fromEntries(d.fabric.map((f) => [f.name.toLowerCase(), f]));
  const groupsOnly = !inv && d.groups.length ? { resources: d.groups.map((g) => ({ id: `/subscriptions/${s.id}/resourceGroups/${g.name}`, name: g.name, type: "microsoft.resources/resourcegroups", label: "Resource group", category: "Management", rg: "(resource groups)", location: g.location || "", kind: "", sku: "", state: "", tagCount: g.tagCount })), edges: [], capped: 0, byCategory: [] } : null;
  root.append(h("div", { class: "section" }, h("h2", { text: "Resource visualizer" }),
    groupsOnly ? h("div", { class: "banner warn" }, icon("alert"), "The resources inside these groups were not listed, because Platform Manager's Azure app lacks the Reader role here, so this diagram shows the resource groups only. Grant Reader (see Azure > Subscriptions) and sync to see every resource and its links.") : null,
    visualizer(inv || groupsOnly, live)));

  const per = {};
  for (const r of inv?.resources || []) per[r.rg] = (per[r.rg] || 0) + 1;
  root.append(h("div", { class: "section" }, h("h2", { text: "Resource groups" }), dataTable({
    rows: d.groups, csvName: "azure-subscription-resource-groups", pageSize: 20, searchText: (r) => `${r.name} ${r.location} ${Object.entries(r.tags).map(([k, x]) => k + " " + x).join(" ")}`,
    columns: [{ key: "name", label: "Resource group" }, { key: "location", label: "Region" }, { key: "res", label: "Resources", num: true, render: (r) => (inv ? n(per[r.name.toLowerCase()] || 0) : "-"), sort: (r) => per[r.name.toLowerCase()] || 0 },
      { key: "cost", label: `Cost, last ${v.days} days`, title: "US dollars (USD), billed in the period shown", num: true, render: (r) => (r.cost == null ? "-" : fmt.usd(r.cost, cur)), sort: (r) => r.cost ?? -1 },
      { key: "advisor", label: "Advisor", num: true, render: (r) => n(r.advisor) },
      { key: "tagCount", label: "Tags", render: (r) => (r.tagCount ? Object.entries(r.tags).map(([k, x]) => `${k}=${x}`).join(", ") || `${r.tagCount} hidden` : pill("None", "warn")), sort: (r) => r.tagCount }] })));
  if (d.advisor.length) root.append(h("div", { class: "section" }, h("h2", { text: "Advisor findings" }), dataTable({
    rows: d.advisor, csvName: "azure-subscription-advisor", pageSize: 10, searchText: (r) => `${r.name} ${r.problem} ${r.rg}`,
    columns: [{ key: "impact", label: "Impact", render: (r) => (r.impact ? pill(r.impact, IMPACT[r.impact.toLowerCase()] || "") : "-") }, { key: "category", label: "Category" }, { key: "problem", label: "Finding" }, { key: "name", label: "Resource" }, { key: "rg", label: "Resource group" }] })));
  return root;
}
