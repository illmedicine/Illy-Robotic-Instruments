import { h, fmt, pill, icon } from "../dom.js";
import { api } from "../api.js";
import { dataTable } from "../ui.js";
import { barList } from "../charts.js";
import { pageHead, noData } from "./common.js";
import { productBySku, productById } from "../analyze/data/products.js";
import { tenantBadge, scope } from "../tenants.js";

// License estate: what each Microsoft licence held in the connected tenants costs at Microsoft's commercial list price, who holds
// it, whether anyone uses it (Entra sign-in and every product's own evidence), and what can be saved by reclaiming seats or stepping
// E5 seats down to E3. The tenant switch decides whose people and seats are counted.

const DAY = 86400000;
const ACTIVE_DAYS = 90;    // a seat used within this many days is active; older use is inactive
const MONTHS = 12;

// Evidence that a licence is in use. "entra" is the person's Entra sign-in; "source:app" reads one app inside a usage source.
const USE = {
  ENTERPRISEPACK: ["entra", "m365", "sharepoint"],
  SPE_E5: ["entra", "m365", "sharepoint", "defender", "purview", "entrap2"],
  M365_E5_COMMUNITY: ["entra", "m365", "sharepoint", "defender", "purview", "entrap2"],
  Microsoft_365_Copilot: ["copilot"],
  POWER_AUTOMATE_PREMIUM: ["powerplatform:Power Automate", "powerplatform:Dataverse"],
  POWER_BI_PRO: ["powerbi"],
  DYN365_ENTERPRISE_SALES: ["dynamics", "powerplatform:Dataverse"],
};
const EVIDENCE = {
  entra: "Entra sign-in", m365: "Microsoft 365 apps", sharepoint: "SharePoint & OneDrive", copilot: "Copilot",
  "powerplatform:Power Automate": "Power Automate", "powerplatform:Dataverse": "Dataverse", powerbi: "Power BI", dynamics: "Dynamics 365",
  defender: "Defender", purview: "Purview", entrap2: "Entra ID P2",
};
// The E5 services a seat is paid for beyond Microsoft 365 E3. A recent use of any of them keeps an E5 seat.
const E5_ONLY = [
  { key: "powerbi", name: "Power BI Pro" },
  { key: "defender", name: "Defender for Endpoint & Office 365" },
  { key: "purview", name: "Purview sensitivity labels & eDiscovery" },
  { key: "entrap2", name: "Entra ID P2 identity protection" },
];
const recentUse = (p, key, now) => { const t = p.use[key]?.last; return Boolean(t) && now - Date.parse(t) <= ACTIVE_DAYS * DAY; };
// Labels for licences that have no catalogue name.
const LABEL = {
  FLOW_FREE: "Power Automate (free)",
  M365_E5_COMMUNITY: "Microsoft 365 E5 Community (GCC)",
  O365_BUSINESS_PREMIUM: "Microsoft 365 Business Standard",
};
const FREE = new Set(["FLOW_FREE"]);

// Microsoft's published commercial list prices (USD per user per month, paid yearly) and where each one was read.
const PACKAGING = "https://www.microsoft.com/en-us/licensing/news/2026-m365-packaging-pricing-updates";
const PRICE_SOURCES = [
  { id: "m365-e5", url: PACKAGING, note: "2026 list price update" },
  { id: "m365-e3", url: PACKAGING, note: "2026 list price update; the E5 step-down target" },
  { id: "o365-e3", url: PACKAGING, note: "2026 list price update" },
  { id: "copilot-m365", url: "https://www.microsoft.com/en-us/microsoft-365-copilot/pricing", note: "Add-on, needs a qualifying Microsoft 365 plan" },
  { id: "power-automate-premium", url: "https://powerautomate.microsoft.com/en-us/pricing", note: "" },
  { id: "power-bi-pro", url: "https://www.microsoft.com/en-us/power-platform/products/power-bi/pricing", note: "" },
  { id: "visio-plan-2", url: "https://www.microsoft.com/en-us/microsoft-365/visio/visio-plans-and-pricing", note: "" },
  { id: "d365-sales-ent", url: "https://www.microsoft.com/en-us/dynamics-365/products/sales/pricing", note: "" },
];

const money = (n) => new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n || 0);
const when = (iso) => (iso ? fmt.date(iso) : "none");

// Licences priced at another catalogue product's list price. E5 Community is priced at the Microsoft 365 E5 list price.
const PRICED_AS = { M365_E5_COMMUNITY: "m365-e5" };
function priceOf(sku) {
  if (FREE.has(sku)) return 0;
  const p = PRICED_AS[sku] ? productById(PRICED_AS[sku]) : productBySku(sku);
  return p && typeof p.listPriceUsd === "number" ? p.listPriceUsd : null;
}

function nameOf(sku) {
  return LABEL[sku] || productBySku(sku)?.name || sku;
}

// The time of one piece of evidence for a person, or null when there is none.
function evidenceAt(p, spec) {
  if (spec === "entra") return p.signIn || null;
  const [src, app] = spec.split(":");
  const r = p.use[src];
  return (app ? r?.apps?.[app]?.last : r?.last) || null;
}

// Most recent use of a licence across its evidence. Null means nothing recorded.
function lastUse(p, sku) {
  let best = null;
  for (const spec of USE[sku] || []) {
    const t = evidenceAt(p, spec);
    if (t && (!best || t > best)) best = t;
  }
  return best;
}

// active | inactive (no use for ACTIVE_DAYS or more) | never (no evidence at all) | unmeasured (no usage evidence for this licence)
function useStatus(p, sku, now) {
  if (!USE[sku]) return "unmeasured";
  const last = lastUse(p, sku);
  if (!last) return "never";
  return now - Date.parse(last) > ACTIVE_DAYS * DAY ? "inactive" : "active";
}

// What was checked for a licence, and what each check found: "Entra sign-in: 3 months ago · Dataverse: none".
function evidenceText(p, sku, dynamicsWindow) {
  const specs = USE[sku] || [];
  if (!specs.length) return "No usage evidence for this licence";
  return specs.map((spec) => {
    const t = evidenceAt(p, spec);
    const label = spec === "dynamics" ? `${EVIDENCE[spec]} (last ${dynamicsWindow} days)` : EVIDENCE[spec];
    return `${label}: ${t ? fmt.ago(t) : "none"}`;
  }).join(" · ");
}

async function load() {
  const [m365, sharepoint, copilot, powerplatform, powerbi, defender, purview, entrap2, usage] = await Promise.all([
    api.peopleUsage("m365"), api.peopleUsage("sharepoint"), api.peopleUsage("copilot"),
    api.peopleUsage("powerplatform"), api.peopleUsage("powerbi"), api.peopleUsage("defender"), api.peopleUsage("purview"),
    api.peopleUsage("entrap2"), api.data("productusage"),
  ]);
  const feeds = { m365, sharepoint, copilot, powerplatform, powerbi, defender, purview, entrap2 };
  const people = new Map();
  for (const [key, feed] of Object.entries(feeds)) {
    for (const r of feed?.rows || []) {
      const id = `${r.tenant || "acme"}|${r.upn}`;
      const p = people.get(id) || { id, tenant: r.tenant || "acme", upn: r.upn, name: r.name || r.upn, dept: r.dept || "", manager: r.manager || "", licences: new Set(), use: {}, signIn: null };
      (r.licences || []).forEach((s) => p.licences.add(s));
      p.use[key] = r;
      if (r.lastSignIn && (!p.signIn || r.lastSignIn > p.signIn)) p.signIn = r.lastSignIn;
      people.set(id, p);
    }
  }
  const dyn = usage?.products?.dynamics;
  for (const p of people.values()) {
    const rec = dyn?.users?.[p.upn];
    if (rec && (!rec.tenant || rec.tenant === p.tenant)) p.use.dynamics = rec;
  }
  const holders = [...people.values()].filter((p) => p.licences.size);
  if (!holders.length) return null;
  return { holders, dynamicsWindow: dyn?.windowDays ?? 30 };
}

function blank(sku) {
  return { sku, seats: 0, active: 0, inactive: 0, never: 0, unmeasured: 0, stepDownSeats: 0, noReviewSeats: 0, tenants: new Set() };
}

// Review status of one licence: what the usage says about its seats, not a judgement on the licence itself.
function reviewStatus(s, price) {
  if (price === 0) return ["Free", ""];
  if (price == null) return ["Not priced", "info"];
  if (s.unmeasured === s.seats) return ["No usage data", "info"];
  if (s.inactive + s.never > 0) return ["Reclaim", "risk"];
  if (s.stepDownSeats > 0) return ["Review", "warn"];
  return ["No review needed", "ok"];
}

function analyse(holders, now, dynamicsWindow) {
  const e3 = productById("m365-e3")?.listPriceUsd ?? 0;
  const e5 = productById("m365-e5")?.listPriceUsd ?? 0;
  const bySku = new Map();
  const events = [];   // seats never used or inactive
  const steps = [];    // E5 seats to step down to E3

  for (const p of holders) {
    const usesE5Only = E5_ONLY.some((x) => recentUse(p, x.key, now));
    for (const sku of p.licences) {
      const s = bySku.get(sku) || blank(sku);
      bySku.set(sku, s);
      s.tenants.add(p.tenant);
      const st = useStatus(p, sku, now);
      s.seats++;
      s[st]++;
      if (st === "never" || st === "inactive") {
        events.push({ p, sku, st, last: lastUse(p, sku) });
      } else if (st === "active") {
        if (sku === "SPE_E5" && !usesE5Only) {
          s.stepDownSeats++;
          steps.push({ p });
        } else {
          s.noReviewSeats++;
        }
      }
    }
  }

  const rows = [...bySku.values()].map((s) => {
    const price = priceOf(s.sku);
    const priced = price != null;
    const annualList = priced ? s.seats * price * MONTHS : null;
    const reclaim = priced ? (s.inactive + s.never) * price * MONTHS : null;
    const stepDown = priced && s.sku === "SPE_E5" ? s.stepDownSeats * (price - e3) * MONTHS : 0;
    const savings = priced ? reclaim + stepDown : null;
    const [status, kind] = reviewStatus(s, price);
    return { ...s, tenantList: [...s.tenants].sort().join(","), name: nameOf(s.sku), price, annualList, reclaim, stepDown, savings, status, kind };
  }).sort((a, b) => (b.savings ?? -1) - (a.savings ?? -1) || b.seats - a.seats);

  const totals = rows.reduce((t, r) => {
    t.seats += r.seats; t.never += r.never; t.inactive += r.inactive; t.noReviewSeats += r.noReviewSeats;
    if (r.annualList != null) t.listSpend += r.annualList;
    if (r.savings != null) t.savings += r.savings;
    return t;
  }, { seats: 0, never: 0, inactive: 0, noReviewSeats: 0, listSpend: 0, savings: 0 });

  const eventRows = events.map(({ p, sku, st, last }) => ({
    name: p.name, upn: p.upn, tenant: p.tenant, dept: p.dept, manager: p.manager, licence: nameOf(sku), sku, status: st, last,
    evidence: evidenceText(p, sku, dynamicsWindow),
    annual: priceOf(sku) == null ? null : priceOf(sku) * MONTHS,
    window: USE[sku]?.includes("dynamics") ? `${dynamicsWindow} days` : null,
  })).sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === "never" ? -1 : 1));

  const stepRows = steps.map(({ p }) => ({
    name: p.name, upn: p.upn, tenant: p.tenant, dept: p.dept, manager: p.manager,
    current: e5, proposed: e3, annual: (e5 - e3) * MONTHS,
  })).sort((a, b) => b.annual - a.annual || a.name.localeCompare(b.name));

  const e5Holders = holders.filter((p) => p.licences.has("SPE_E5") || p.licences.has("M365_E5_COMMUNITY"));
  const e5Services = E5_ONLY.map((x) => {
    const r = { name: x.name, seats: e5Holders.length, active: 0, inactive: 0, never: 0, tenants: new Set() };
    for (const p of e5Holders) {
      if (recentUse(p, x.key, now)) { r.active++; r.tenants.add(p.tenant); }
      else if (p.use[x.key]?.last) r.inactive++;
      else r.never++;
    }
    return { ...r, tenantList: [...r.tenants].sort().join(",") };
  });
  return { rows, totals, eventRows, stepRows, holders: holders.length, e5Services };
}

function kpi(label, value, sub) {
  return h("div", {}, h("div", { class: "cap", text: label }), h("div", { class: "big", text: value }), h("div", { class: "cap", text: sub }));
}

function tenantCell(id) {
  return id ? tenantBadge(id) : h("span", { class: "muted", text: "-" });
}

export async function render(ctx) {
  const root = h("div", {}, pageHead("License estate", "The licences held in the connected tenants: what they cost at Microsoft's list price, who uses them, and what can be saved."));
  const data = await load();
  if (!data) return root.append(noData(ctx, "licensing", "Licence activity")), root;

  const { totals, rows, eventRows, stepRows, holders, e5Services } = analyse(data.holders, Date.now(), data.dynamicsWindow);
  const tenantsShown = scope() === "both" ? "ACME CORP and Illy" : scope() === "acme" ? "ACME CORP" : "Illy Robotic Instruments";

  root.append(h("div", { class: "banner info" }, `Showing ${tenantsShown}: ${fmt.n(holders)} licence holders. Prices are Microsoft's published commercial list prices in USD per user per month, paid yearly, not your negotiated rates. The Workspace rate card is not applied here.${scope() !== "illy" ? " ACME CORP's seats here are its 36 named people; its tenant has 8,000 users." : ""}`));

  root.append(h("div", { class: "card hero" }, h("div", { class: "row" },
    kpi("Annual cost at Microsoft list", money(totals.listSpend), "priced seats, USD, paid yearly"),
    kpi("Identified annual savings", money(totals.savings), "reclaimed seats and E5 to E3 step-downs"),
    kpi("Never used", fmt.n(totals.never), "seats with no evidence of use"),
    kpi(`Inactive ${ACTIVE_DAYS}+ days`, fmt.n(totals.inactive), "last use was long ago"),
    kpi("Seats that need no review", fmt.n(totals.noReviewSeats), "active, and not flagged for a step-down"))));

  const saved = rows.filter((r) => r.savings > 0);
  const clean = rows.filter((r) => r.noReviewSeats > 0);
  root.append(h("div", { class: "section grid g-2" },
    h("div", { class: "card" }, h("h3", { text: "Savings by Microsoft licence" }),
      barList(saved.map((r) => ({ label: r.name, value: r.savings })), { format: (v) => money(v) }),
      saved.length ? null : h("div", { class: "muted", text: "Nothing to save in this view." })),
    h("div", { class: "card" }, h("h3", { text: "Seats that do not need review" }),
      clean.length ? h("div", { class: "list" }, clean.map((r) => h("div", { class: "row" },
        h("span", { text: r.name }), pill(`${fmt.n(r.noReviewSeats)} seat(s) active`, "ok"))))
        : h("div", { class: "muted", text: "No seat in this view is clear of review yet." }))));

  root.append(h("div", { class: "section" }, h("h2", { text: "License estate by Microsoft licence" }), dataTable({
    rows, csvName: "license-estate", initialSort: "savings",
    filters: [{ key: "tenantList", label: "Tenant", get: (r) => r.tenantList, values: ["acme", "illy", "acme,illy"] }],
    columns: [
      { key: "name", label: "Licence", render: (r) => h("div", {}, h("b", { text: r.name }), h("div", { class: "muted", text: r.sku })) },
      { key: "tenantList", label: "Tenant", sort: (r) => r.tenantList, render: (r) => h("span", {}, [...r.tenants].sort().map((t) => tenantBadge(t))), csv: (r) => r.tenantList },
      { key: "price", label: "List price per user per month", num: true, render: (r) => (r.price == null ? "Not priced" : money(r.price)), csv: (r) => (r.price == null ? "" : r.price) },
      { key: "seats", label: "Seats", num: true },
      { key: "active", label: `Active ${ACTIVE_DAYS}d`, num: true },
      { key: "inactive", label: `Inactive ${ACTIVE_DAYS}d+`, num: true },
      { key: "never", label: "Never used", num: true, title: "No evidence of use in any source checked" },
      { key: "annualList", label: "Annual list cost", num: true, render: (r) => (r.annualList == null ? "Not priced" : money(r.annualList)), csv: (r) => r.annualList ?? "" },
      { key: "savings", label: "Annual savings", num: true, render: (r) => (r.savings == null ? "Not priced" : money(r.savings)), csv: (r) => r.savings ?? "" },
      { key: "status", label: "Review", render: (r) => pill(r.status, r.kind) },
    ],
  })));

  root.append(h("div", { class: "section" }, h("h2", { text: "Never used and inactive seats" }), eventRows.length
    ? dataTable({
      rows: eventRows, csvName: "unused-seats", pageSize: 25, searchText: (r) => `${r.name} ${r.upn} ${r.dept} ${r.licence}`,
      filters: [{ key: "tenant", label: "Tenant", values: ["acme", "illy"] }, { key: "licence", label: "Licence" },
        { key: "status", label: "Status", get: (r) => (r.status === "never" ? "Never used" : "Inactive"), values: ["Never used", "Inactive"] }],
      columns: [
        { key: "tenant", label: "Tenant", sort: (r) => r.tenant, render: (r) => tenantCell(r.tenant), csv: (r) => r.tenant },
        { key: "name", label: "Person", render: (r) => h("div", {}, h("b", { text: r.name }), h("div", { class: "muted", text: r.upn })) },
        { key: "dept", label: "Department" },
        { key: "manager", label: "Reports to" },
        { key: "licence", label: "Licence" },
        { key: "status", label: "Status", render: (r) => (r.status === "never" ? pill(r.window ? `No use in ${r.window}` : "Never used", "warn") : pill(`Inactive ${ACTIVE_DAYS}+ days`, "warn")),
          csv: (r) => (r.status === "never" ? "Never used" : "Inactive") },
        { key: "last", label: "Last use", render: (r) => when(r.last) },
        { key: "evidence", label: "Evidence checked", render: (r) => h("span", { class: "muted", text: r.evidence }), csv: (r) => r.evidence },
        { key: "annual", label: "Annual list cost", num: true, render: (r) => (r.annual == null ? "Not priced" : money(r.annual)), csv: (r) => r.annual ?? "" },
      ],
    })
    : h("div", { class: "card empty", text: "Every licence holder in this view has used their licence recently." })));

  root.append(h("div", { class: "section" }, h("h2", { text: "E5 services in use" }), dataTable({
    rows: e5Services, csvName: "e5-services", initialSort: "share",
    columns: [
      { key: "name", label: "E5 service", render: (r) => h("b", { text: r.name }) },
      { key: "tenantList", label: "Tenant", sort: (r) => r.tenantList, render: (r) => h("span", {}, [...r.tenants].sort().map((t) => tenantBadge(t))), csv: (r) => r.tenantList },
      { key: "seats", label: "E5 seats", num: true },
      { key: "active", label: `Used ${ACTIVE_DAYS}d`, num: true },
      { key: "inactive", label: `Inactive ${ACTIVE_DAYS}d+`, num: true },
      { key: "never", label: "Never used", num: true },
      { key: "share", label: "Share used", num: true, render: (r) => (r.seats ? `${Math.round((r.active / r.seats) * 100)}%` : "-"), sort: (r) => (r.seats ? r.active / r.seats : 0), csv: (r) => (r.seats ? Math.round((r.active / r.seats) * 100) : "") },
    ],
  })));

  root.append(h("div", { class: "section" }, h("h2", { text: "E5 seats to step down to E3" }), stepRows.length
    ? dataTable({
      rows: stepRows, csvName: "e5-step-down", pageSize: 25, searchText: (r) => `${r.name} ${r.upn} ${r.dept}`,
      filters: [{ key: "tenant", label: "Tenant", values: ["acme", "illy"] }],
      columns: [
        { key: "tenant", label: "Tenant", sort: (r) => r.tenant, render: (r) => tenantCell(r.tenant), csv: (r) => r.tenant },
        { key: "name", label: "Person", render: (r) => h("div", {}, h("b", { text: r.name }), h("div", { class: "muted", text: r.upn })) },
        { key: "dept", label: "Department" },
        { key: "current", label: "Now: Microsoft 365 E5", num: true, render: (r) => money(r.current) },
        { key: "proposed", label: "Step down to Microsoft 365 E3", num: true, render: (r) => money(r.proposed) },
        { key: "annual", label: "Annual saving", num: true, render: (r) => money(r.annual), csv: (r) => r.annual },
      ],
    })
    : h("div", { class: "card empty", text: "No active E5 seat in this view is a step-down candidate." })));

  root.append(h("div", { class: "section card" }, h("h3", {}, icon("license"), "How these numbers are calculated"),
    h("table", { class: "dt" },
      h("thead", {}, h("tr", {}, h("th", { text: "Microsoft licence" }), h("th", { class: "num", text: "List price per user per month" }), h("th", { text: "Source" }))),
      h("tbody", {}, PRICE_SOURCES.map((s) => {
        const p = productById(s.id);
        return h("tr", {}, h("td", { text: p?.name || s.id }), h("td", { class: "num", text: p?.listPriceUsd != null ? money(p.listPriceUsd) : "Not priced" }),
          h("td", {}, h("a", { href: s.url, target: "_blank", rel: "noopener", text: "Microsoft pricing page" }), s.note ? h("span", { class: "muted", text: ` ${s.note}` }) : null));
      }))),
    h("ul", {},
      h("li", { text: `Annual list cost = seats × Microsoft list price per user per month × ${MONTHS}.` }),
      h("li", { text: `Evidence of use: the person's Entra sign-in, Microsoft 365 apps, SharePoint, Copilot, Power Automate, Dataverse, Power BI and Dynamics 365, each read from its own activity data. Active: some evidence in the last ${ACTIVE_DAYS} days. Inactive: the latest evidence is ${ACTIVE_DAYS}+ days old. Never used: no evidence in any source checked. Dynamics 365 covers the last ${data.dynamicsWindow} days only.` }),
      h("li", { text: "Reclaim saving = seats never used or inactive × annual list cost." }),
      h("li", { text: `E5 step-down: an active Microsoft 365 E5 seat with no use of an E5-only service in the last ${ACTIVE_DAYS} days (Power BI Pro, Defender, Purview or Entra ID P2) moves to Microsoft 365 E3, saving $${(productById("m365-e5")?.listPriceUsd ?? 0) - (productById("m365-e3")?.listPriceUsd ?? 0)} per user per month. Confirm before changing a seat: the activity above is what the tenant reports, not a full audit of every E5 feature.` }),
      h("li", { text: "Visio Plan 2 has no usage evidence here, so its seats are not reviewed or counted as savings. Microsoft 365 E5 Community (GCC) is priced at the Microsoft 365 E5 list price. Microsoft 365 Business Standard has no confirmed Microsoft list price in the catalogue, so it is shown as Not priced and left out of the totals." }))));

  return root;
}
