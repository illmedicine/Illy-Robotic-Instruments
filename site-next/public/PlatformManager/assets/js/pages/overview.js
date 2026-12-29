import { h, icon, fmt, pill, stateKind } from "../dom.js";
import { api } from "../api.js";
import { lineChart, barList } from "../charts.js";
import { pageHead, noData } from "./common.js";
import { latestPanel } from "./latest.js";
import { personSearch } from "./person.js";
import { SOURCES, feedStrip, legend, openZoom, sourceCard } from "./sources.js";
import { CONNECTED, TENANTS, scope, tenantBadge } from "../tenants.js";

const SEV = { high: "risk", medium: "warn", low: "info", info: "" };

// Connection state of a product, from the data modules that feed it.
function productState(ctx, ids) {
  const mods = ctx.status.modules.filter((m) => ids.includes(m.id) && m.enabled);
  if (!mods.length) return { text: "Not connected", kind: "" };
  if (mods.some((m) => m.state === "running")) return { text: "Collecting", kind: "info" };
  if (mods.some((m) => m.state === "error")) return { text: "Error", kind: "risk" };
  if (mods.some((m) => m.fromSnapshot)) return { text: "Saved snapshot", kind: "info" };
  if (!mods.some((m) => m.lastSync)) return { text: "Waiting for first sync", kind: "warn" };
  return ctx.status.mode === "demo" ? { text: "Connected", kind: "ok" } : { text: "Live", kind: "ok" };
}

function logo(p) {
  if (!p.logo) return icon(p.icon);
  const img = h("img", { class: "plogo", src: `assets/img/products/${p.logo}`, alt: "", width: "28", height: "28" });
  img.addEventListener("error", () => img.replaceWith(icon(p.icon)), { once: true });
  return img;
}

// Per-tenant figures for the product cards. A tenant reads only the sources it connects: anything it has not connected shows as
// "Not connected", and a figure it has not been read for shows as "-".
const TENANT_SOURCE = { m365: ["m365"], powerplatform: ["powerplatform"], powerbi: ["powerbi"], azure: ["azure"], dynamics: ["dynamics"], sharepoint: ["sharepoint"], copilot: ["copilot"] };
const connects = (t, key) => !TENANT_SOURCE[key] || TENANT_SOURCE[key].some((s) => (CONNECTED[t] || []).includes(s));
const dash = (v) => (v == null ? "-" : fmt.n(v));
const liveState = (ctx) => (ctx.status?.mode === "demo" ? { text: "Connected", kind: "ok" } : { text: "Live", kind: "ok" });

// Every figure a card can show, for one tenant.
async function loadTenant(t) {
  const only = { tenants: [t] };
  const [plat, lic, pur, pbi, dyn, az, m365, sp, cop, pp, pbiP] = await Promise.all([
    api.data("platform", only), api.data("licensing", only), api.data("purview", only), api.data("powerbi", only),
    api.data("productusage", only), api.data("azure", only),
    api.peopleUsage("m365", only), api.peopleUsage("sharepoint", only), api.peopleUsage("copilot", only),
    api.peopleUsage("powerplatform", only), api.peopleUsage("powerbi", only)]);
  const ups = t === "acme" ? await api.uploads().catch(() => ({ datasets: [] })) : { datasets: [] };
  const fab = t === "acme" ? await api.azureFabric().catch(() => null) : null;
  return { plat, lic, pur, pbi, dyn, az, fab, ups, m365, sp, cop, pp, pbiP };
}

// The product cards for one tenant. ACME CORP keeps its audit-log and inventory figures; the other tenant reads its own feeds.
function productsFor(ctx, t, D) {
  const acme = t === "acme";
  const { plat: p, lic, pur, pbi, dyn, az, fab, ups, m365, sp, cop, pp, pbiP } = D;
  const flows = p?.flows ?? [], conns = p?.connections ?? [];
  const susp = flows.filter((f) => f.state === "Suspended").length;
  const failing = flows.filter((f) => f.failed28 > 0).length;
  const checked = flows.some((f) => f.runHealth && f.runHealth !== "Not checked");
  const connErr = conns.filter((c) => !["Connected", "Unknown"].includes(c.status)).length;
  const dynUsers = dyn?.products?.dynamics ? Object.keys(dyn.products.dynamics.users).length : null;
  const datasets = ups?.datasets ?? [];
  const wl = (w) => pur?.audit?.byWorkload?.find((x) => x.workload === w);
  const wsum = (ws, k) => (pur?.audit ? ws.reduce((n, w) => n + (wl(w)?.[k] || 0), 0) : null);
  const wmax = (ws, k) => (pur?.audit ? Math.max(0, ...ws.map((w) => wl(w)?.[k] || 0)) : null);
  const events = (feed, apps) => (feed ? (feed.rows || []).reduce((n, r) => n + apps.reduce((m, a) => m + (r.apps?.[a]?.count || 0), 0), 0) : null);
  const people = (feed, apps) => (feed ? (feed.rows || []).filter((r) => apps.some((a) => r.apps?.[a]?.last)).length : null);
  const state = (key, mods) => (!connects(t, key) ? { text: "Not connected", kind: "" } : acme ? productState(ctx, mods) : liveState(ctx));
  const notConnected = [["-", "-"], ["-", "-"], ["-", "-"]];
  const m365Apps = m365?.apps ?? [], spApps = ["SharePoint", "OneDrive"];
  return [
    { id: "m365", name: "Microsoft 365", icon: "users", logo: "microsoft-365.svg", page: "m365activity", state: state("m365", ["licensing", "purview"]),
      stats: acme
        ? [["Entra users", fmt.n(lic?.totalUsers)], ["Apps in audit log", fmt.n(pur?.audit ? Object.keys(pur.audit.workloadsSeen || {}).length : null)],
          ["App audit events", fmt.n(pur?.audit ? Object.values(pur.audit.workloadsSeen || {}).reduce((n, v) => n + v, 0) : null)]]
        : [["Entra users", dash(lic?.totalUsers)], ["Apps in audit log", dash(m365 ? m365Apps.length : null)], ["App audit events", dash(events(m365, m365Apps))]],
      foot: acme ? "Teams, Exchange, SharePoint, OneDrive, Copilot and more, read from the Purview audit log; people from Entra." : "Microsoft 365 apps read from Entra sign-in and the Microsoft 365 usage feed." },
    { id: "powerplatform", name: "Power Platform", icon: "flow", logo: "power-platform.svg", page: "ppsummary", state: state("powerplatform", ["platform", "licensing", "usage", "dataverse"]),
      stats: acme
        ? [["Environments", fmt.n(p?.environments.length)], ["Cloud flows", fmt.n(p ? flows.length : null)], ["Apps", fmt.n(p?.apps.length)]]
        : [["Environments", "-"], ["Cloud flows", "-"], ["Apps", "-"]],
      foot: acme
        ? (p ? `${fmt.n(lic?.users.length)} licensed users; ${susp} suspended flows; ${checked ? `${failing} flows with failed runs (28 days); ` : ""}${fmt.n(connErr)} connections in error.` : "Flows, apps, connections, DLP and licences.")
        : `${dash(people(pp, ["Power Apps", "Power Automate"]))} people use Power Apps or Power Automate. Environments and flows are not read for this tenant yet.` },
    { id: "powerbi", name: "Power BI & Fabric", icon: "chart", logo: "power-bi.svg", page: "pbiactivity", state: state("powerbi", ["powerbi"]),
      stats: acme
        ? [["Capacities", fmt.n(pbi?.capacities?.length)], ["Workspaces", fmt.n(pbi?.workspaces)], ["Activity events", fmt.n(pbi?.activities)]]
        : [["Capacities", "-"], ["Workspaces", "-"], ["Activity events", dash(events(pbiP, ["Power BI activity"]))]],
      foot: "Capacity planning for Premium to Fabric." },
    { id: "azure", name: "Azure", icon: "env", page: "azuresummary", state: state("azure", ["azure"]),
      stats: acme
        ? [["Subscriptions read", az ? `${fmt.n(az.counts.subscriptions)} of ${fmt.n(az.totals.subscriptions)}` : "-"], ["Resources", fmt.n(az?.totals?.resources)],
          ["Fabric capacities running", fab?.capacities?.length ? `${fab.capacities.filter((c) => c.phase === "on").length} of ${fab.capacities.length}` : "-"]]
        : notConnected,
      foot: acme
        ? (az ? `${fmt.n(az.totals.resourceGroups)} resource groups and ${fmt.n(az.advisor.total)} Advisor findings. Resources and Fabric capacity state are read from Azure Resource Manager; capacity state is live.` : "Subscriptions, resource groups, resources, cost and Advisor, from Azure Resource Manager.")
        : "Not connected for this tenant." },
    { id: "dynamics", name: "Dynamics 365", icon: "license", logo: "dynamics-365.svg", page: "dynamics", state: state("dynamics", ["productusage"]),
      stats: acme ? [["Users signed in", fmt.n(dynUsers)], ["Sign-ins", fmt.n(dyn?.counts?.signIns)], ["Days covered", fmt.n(dyn?.days)]] : notConnected,
      foot: acme ? "Per-user sign-ins to the Dataverse resource." : "Not connected for this tenant." },
    { id: "sharepoint", name: "SharePoint", icon: "database", logo: "sharepoint.svg", page: "spactivity", state: state("sharepoint", ["purview"]),
      stats: acme
        ? [["Events", fmt.n(wsum(spApps, "events"))], ["People (most active)", fmt.n(wmax(spApps, "users"))], ["Workloads", fmt.n(pur?.audit ? spApps.filter(wl).length : null)]]
        : [["Events", dash(events(sp, spApps))], ["People (most active)", dash(people(sp, spApps))], ["Workloads", dash(sp ? spApps.length : null)]],
      foot: acme ? "Sites and OneDrive activity from the Purview audit log (Audit.SharePoint feed)." : "Sites and OneDrive activity from the SharePoint usage feed." },
    { id: "copilot", name: "Microsoft Copilot", icon: "app", logo: "microsoft-copilot.svg", page: "copilotactivity", state: state("copilot", ["purview", "licensing"]),
      stats: acme
        ? [["Interactions", fmt.n(wsum(["Copilot"], "events"))], ["People", fmt.n(wsum(["Copilot"], "users"))]]
        : [["Interactions", dash(events(cop, ["Copilot"]))], ["People", dash(people(cop, ["Copilot"]))]],
      foot: "Who holds a Copilot licence and who has used it." },
    { name: "Contracts Management", icon: "database", logo: "microsoft.svg", page: "contractregister", state: datasets.length ? { text: "Ready", kind: "ok" } : { text: "No artifacts yet", kind: "" },
      stats: [["Exports loaded", fmt.n(datasets.length)], ["Rows", fmt.n(datasets.reduce((n, d) => n + (d.rowCount || 0), 0))], ["Sheets", fmt.n(datasets.reduce((n, d) => n + (d.sheetNames?.length || 0), 0))]],
      foot: "Vendors, contracts and renewal workbooks checked against live usage." },
  ].map((x) => ({ ...x, state: x.state }));
}

function tenantRow(v) {
  const t = TENANTS[v.tenant];
  return h("div", { class: "tenant-row", role: "listitem" },
    h("div", { class: "tr-head" }, tenantBadge(v.tenant), h("b", { text: t?.name || v.tenant }), h("span", { class: "tr-state" }, pill(v.state.text, v.state.kind))),
    h("div", { class: "tr-stats" }, v.stats.map(([label, value, risk]) =>
      h("div", { class: "tr-stat" }, h("b", { class: risk ? "risk" : "", text: value }), h("span", { text: label })))));
}

function productCard(ctx, p) {
  const go = () => ctx.go(p.page);
  const multi = p.views.length > 1;
  const first = p.views[0];
  const strip = p.id ? feedStrip(ctx, p.id) : null;
  if (strip) {
    strip.classList.add("click");
    strip.setAttribute("role", "button");
    strip.setAttribute("tabindex", "0");
    strip.setAttribute("aria-label", `${p.name}: show which sources feed it`);
    const zoom = (e) => { e.stopPropagation(); openZoom(ctx, "product", p.id); };
    strip.addEventListener("click", zoom);
    strip.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zoom(e); } });
  }
  return h("div", { class: "card prod", tabindex: "0", role: "link", onclick: go, onkeydown: (e) => e.key === "Enter" && go() },
    h("h3", {}, logo(p), p.name, multi ? null : tenantBadge(first.tenant), h("span", { class: "sub" }, multi ? pill(`${p.views.length} tenants`, "") : pill(first.state.text, first.state.kind))),
    multi
      ? h("div", { class: "tenant-rows", role: "list", "aria-label": `${p.name} by tenant` }, p.views.map(tenantRow))
      : h("div", { class: "stats" }, first.stats.map(([label, value, risk]) =>
        h("div", { class: "stat" }, h("div", { class: "n" + (risk ? " risk" : ""), text: value }), h("div", { class: "l", text: label })))),
    h("div", { class: "foot", text: multi ? "Each tenant's own figures are listed above. Scroll inside the card to see more tenants." : first.foot }), strip);
}

// One page across every end-user Microsoft product this tool can see. The tenant switch decides which tenants each card reads.
export async function render(ctx) {
  const sc = scope();
  const loaded = sc === "both" ? ["acme", "illy"] : [sc];
  const perTenant = Object.fromEntries(await Promise.all(loaded.map(async (t) => [t, productsFor(ctx, t, await loadTenant(t))])));
  const cards = sc === "both"
    ? perTenant.acme.map((a, i) => ({ ...a, views: [{ tenant: "acme", ...a }, { tenant: "illy", ...perTenant.illy[i] }] }))
    : perTenant[sc].map((a) => ({ ...a, views: [{ tenant: sc, ...a }] }));
  const findings = perTenant.acme ? await api.insights() : null;
  const root = h("div", {}, pageHead("Overview", "Every Microsoft product your users have, and what this tool can see about each one."), sc === "acme" ? personSearch() : null,
    h("div", { class: "card" }, h("h3", { text: "What would you like to do?" }),
      h("div", { class: "fp-chips" }, [["Find people and licences", "findpeople"], ["Check renewal decisions", "triage"], ["Review a contract", "contractregister/review"], ["Triage a user's issue", "issuetriage"],
        ["Build or fix a flow", "ppbuild"], ["See every use case", "start"]].map(([l, go]) => h("a", { class: "chip", href: `#${go}`, text: l })))));
  root.append(h("div", { class: "section" }, h("h2", { text: "Products" }), legend(), h("div", { class: "grid g-prod" }, cards.map((x) => productCard(ctx, x)))));

  root.append(h("details", { class: "section" }, h("summary", { class: "sectionsum" }, h("b", { text: "Data sources" }), h("span", { class: "muted", text: " what each one helps identify and which products it reaches" })),
    h("p", { class: "muted", text: "Click one to zoom in on its connections." }),
    h("div", { class: "grid g-src" }, SOURCES.map((s) => sourceCard(ctx, s, () => openZoom(ctx, "source", s.id))))));

  const top = (findings || []).slice(0, 6);
  root.append(h("div", { class: "section" },
    h("div", { class: "card" }, h("h3", {}, icon("shield"), "Needs attention", h("span", { class: "sub", text: findings ? `${findings.length} findings` : "ACME CORP only" })),
      !findings ? h("div", { class: "empty", text: "Findings are read for ACME CORP. Move the switch to ACME CORP or Both to see them." })
        : top.length ? top.map((i) => h("div", { class: "finding", onclick: () => ctx.go("governance") },
          pill(i.severity, SEV[i.severity]), h("div", {}, h("div", { class: "t", text: i.title }), h("div", { class: "d", text: i.detail })),
          h("b", { text: fmt.n(i.count) }))) : h("div", { class: "empty", text: "No findings." }))));

  return root;
}

export async function powerPlatform(ctx) {
  const [p, lic, usage, hist] = await Promise.all([api.data("platform"), api.data("licensing"), api.data("usage"), api.history()]);
  const root = h("div", {}, pageHead("Power Platform summary", "Live status of environments, flows, apps and connections."));
  root.append(await latestPanel("powerplatform"));
  if (!p) { root.append(noData(ctx, "platform", "Power Platform inventory")); }

  const flows = p?.flows ?? [], apps = p?.apps ?? [], conns = p?.connections ?? [];
  const susp = flows.filter((f) => f.state === "Suspended").length;
  const failing = flows.filter((f) => f.failed28 > 0).length;
  const checked = flows.some((f) => f.runHealth && f.runHealth !== "Not checked");
  const connErr = conns.filter((c) => !["Connected", "Unknown"].includes(c.status)).length;
  const lu = lic?.users ?? [];
  const kpi = (label, value, note, page) => h("div", { class: "card kpi", tabindex: "0", role: "link", onclick: () => ctx.go(page),
    onkeydown: (e) => e.key === "Enter" && ctx.go(page) }, h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "note" }, note));
  root.append(h("div", { class: "grid g-kpi" },
    kpi("Environments", fmt.n(p?.environments.length), `${p?.environments.filter((e) => e.type === "Production").length ?? 0} production`, "environments"),
    kpi("Cloud flows", fmt.n(p ? flows.length : null), [`${flows.filter((f) => f.state === "Started").length} on, `, susp ? h("b", { text: `${susp} suspended` }) : "0 suspended", ...(checked ? [", ", failing ? h("b", { text: `${failing} with failed runs` }) : "none failing"] : [])], "flows"),
    kpi("Apps", fmt.n(p ? apps.length : null), `${apps.filter((a) => a.plan === "Premium").length} premium`, "apps"),
    kpi("Connections", fmt.n(p ? conns.length : null), connErr ? h("b", { text: `${connErr} in error` }) : "all healthy", "connections"),
    kpi("Licensed users", fmt.n(lic ? lu.length : null), lic?.signInActivity ? h("b", { text: `${lu.filter((u) => u.inactive).length} inactive 90d` }) : "sign-in data off", "licensing"),
    kpi("Sign-ins", fmt.n(usage?.signIns), usage ? `${usage.uniqueUsers} users, ${usage.days} days` : "not collected", "usage")));

  root.append(h("div", { class: "section" },
    h("div", { class: "card" }, h("h3", {}, icon("chart"), "Trend", h("span", { class: "sub", text: `source: ${hist.source}` })),
      hist.points.length > 1 ? lineChart(hist.points, [{ key: "flows", label: "Flows" }, { key: "apps", label: "Apps" }, { key: "connections", label: "Connections" }])
        : h("div", { class: "empty", text: "Trend builds up with each sync. Enable the datalake module to keep long-term history." }))));

  if (p) {
    const byEnv = {}, byConn = {};
    flows.forEach((f) => { byEnv[f.envName] = (byEnv[f.envName] || 0) + 1; f.connectors.forEach((c) => (byConn[fmt.connector(c)] = (byConn[fmt.connector(c)] || 0) + 1)); });
    const toItems = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([label, value]) => ({ label, value }));
    root.append(h("div", { class: "section grid g-2" },
      h("div", { class: "card" }, h("h3", { text: "Flows by environment" }), barList(toItems(byEnv, 8))),
      h("div", { class: "card" }, h("h3", { text: "Most used connectors (flows)" }), barList(toItems(byConn, 8), { warm: true }))));
  }
  return root;
}
