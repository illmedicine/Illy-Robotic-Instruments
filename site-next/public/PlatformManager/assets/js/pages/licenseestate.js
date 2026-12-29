import { h, fmt, pill, icon } from "../dom.js";
import { api } from "../api.js";
import { dataTable } from "../ui.js";
import { barList } from "../charts.js";
import { pageHead, noData } from "./common.js";
import { productBySku, productById } from "../analyze/data/products.js";

// License estate: what each Microsoft licence held in the sample organization costs at Microsoft's commercial list price,
// who holds it, whether anyone uses it, and what can be saved by reclaiming seats or stepping E5 seats down to E3.

const DAY = 86400000;
const ACTIVE_DAYS = 90;    // a seat used within this many days is active; older use is inactive
const MONTHS = 12;

// Where each licence's use shows up in the activity data. "source:app" reads one app inside that source.
const USE = {
  ENTERPRISEPACK: ["m365", "sharepoint"],
  SPE_E5: ["m365", "sharepoint"],
  Microsoft_365_Copilot: ["copilot"],
  POWER_AUTOMATE_PREMIUM: ["powerplatform:Power Automate"],
  POWER_BI_PRO: ["powerbi"],
  DYN365_ENTERPRISE_SALES: ["dynamics"],
};
// Free licences carry no Microsoft list price, so they are priced at zero.
const FREE = { FLOW_FREE: "Power Automate (free)" };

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

function priceOf(sku) {
  if (FREE[sku]) return 0;
  const p = productBySku(sku);
  return p && typeof p.listPriceUsd === "number" ? p.listPriceUsd : null;
}

function nameOf(sku) {
  return FREE[sku] || productBySku(sku)?.name || `${sku} (no Microsoft list price)`;
}

// Most recent use of a licence, read from the sources that show it. Null means no recorded use.
function lastUse(p, sku) {
  let best = null;
  for (const spec of USE[sku] || []) {
    const [src, app] = spec.split(":");
    const r = p.use[src];
    const t = app ? r?.apps?.[app]?.last : r?.last;
    if (t && (!best || t > best)) best = t;
  }
  return best;
}

// active | inactive (no use for ACTIVE_DAYS or more) | never (no recorded use) | unmeasured (no usage data for this licence)
function useStatus(p, sku, now) {
  if (!USE[sku]) return "unmeasured";
  const last = lastUse(p, sku);
  if (!last) return "never";
  return now - Date.parse(last) > ACTIVE_DAYS * DAY ? "inactive" : "active";
}

async function load() {
  const [m365, sharepoint, copilot, powerplatform, powerbi, usage] = await Promise.all([
    api.peopleUsage("m365"), api.peopleUsage("sharepoint"), api.peopleUsage("copilot"),
    api.peopleUsage("powerplatform"), api.peopleUsage("powerbi"), api.data("productusage"),
  ]);
  const feeds = { m365, sharepoint, copilot, powerplatform, powerbi };
  const people = new Map();
  for (const [key, feed] of Object.entries(feeds)) {
    for (const r of feed?.rows || []) {
      const p = people.get(r.upn) || { upn: r.upn, name: r.name || r.upn, dept: r.dept || "", manager: r.manager || "", licences: new Set(), use: {} };
      (r.licences || []).forEach((s) => p.licences.add(s));
      p.use[key] = r;
      people.set(r.upn, p);
    }
  }
  const dyn = usage?.products?.dynamics;
  for (const p of people.values()) if (dyn?.users?.[p.upn]) p.use.dynamics = dyn.users[p.upn];
  const holders = [...people.values()].filter((p) => p.licences.size);
  if (!holders.length) return null;
  return { holders, dynamicsWindow: dyn?.windowDays ?? 30 };
}

function blank(sku) {
  return { sku, seats: 0, active: 0, inactive: 0, never: 0, unmeasured: 0, stepDownSeats: 0, noReviewSeats: 0 };
}

// Review status of one licence: what the usage says about the seats, not a judgement on the licence itself.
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
  const bySku = new Map();
  const events = [];   // seats never used or inactive
  const steps = [];    // E5 seats to step down to E3

  for (const p of holders) {
    const usesPowerBi = Boolean(p.use.powerbi?.last);
    for (const sku of p.licences) {
      const s = bySku.get(sku) || blank(sku);
      bySku.set(sku, s);
      const st = useStatus(p, sku, now);
      s.seats++;
      s[st]++;
      if (st === "never" || st === "inactive") {
        events.push({ p, sku, st, last: lastUse(p, sku) });
      } else if (st === "active") {
        if (sku === "SPE_E5" && !usesPowerBi) {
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
    return { ...s, name: nameOf(s.sku), price, annualList, reclaim, stepDown, savings, status, kind };
  }).sort((a, b) => (b.savings ?? -1) - (a.savings ?? -1) || b.seats - a.seats);

  const totals = rows.reduce((t, r) => {
    t.seats += r.seats; t.never += r.never; t.inactive += r.inactive; t.noReviewSeats += r.noReviewSeats;
    if (r.annualList != null) t.listSpend += r.annualList;
    if (r.savings != null) t.savings += r.savings;
    if (r.status === "No review needed") t.cleanLicences++;
    return t;
  }, { seats: 0, never: 0, inactive: 0, noReviewSeats: 0, listSpend: 0, savings: 0, cleanLicences: 0 });

  const eventRows = events.map(({ p, sku, st, last }) => ({
    name: p.name, upn: p.upn, dept: p.dept, manager: p.manager, licence: nameOf(sku), sku, status: st, last,
    annual: priceOf(sku) == null ? null : priceOf(sku) * MONTHS,
    window: USE[sku]?.some((x) => x.startsWith("dynamics")) ? `${dynamicsWindow} days` : null,
  })).sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === "never" ? -1 : 1));

  const stepRows = steps.map(({ p }) => ({
    name: p.name, upn: p.upn, dept: p.dept, manager: p.manager,
    current: productById("m365-e5")?.listPriceUsd ?? null, proposed: e3, annual: ((productById("m365-e5")?.listPriceUsd ?? 0) - e3) * MONTHS,
  })).sort((a, b) => b.annual - a.annual || a.name.localeCompare(b.name));

  return { rows, totals, eventRows, stepRows };
}

function kpi(label, value, sub) {
  return h("div", {}, h("div", { class: "cap", text: label }), h("div", { class: "big", text: value }), h("div", { class: "cap", text: sub }));
}

export async function render(ctx) {
  const root = h("div", {}, pageHead("License estate", "The sample organization's Microsoft licences: what they cost at Microsoft's list price, who uses them, and what can be saved."));
  const data = await load();
  if (!data) return root.append(noData(ctx, "licensing", "Licence activity")), root;

  const { totals, rows, eventRows, stepRows } = analyse(data.holders, Date.now(), data.dynamicsWindow);
  const dynWin = `${data.dynamicsWindow} days`;

  root.append(h("div", { class: "banner info" }, "Demo data. Prices are Microsoft's published commercial list prices in USD per user per month, paid yearly. They are not your negotiated rates, and the Workspace rate card is not applied here."));

  root.append(h("div", { class: "card hero" }, h("div", { class: "row" },
    kpi("Annual cost at Microsoft list", money(totals.listSpend), "priced seats, USD, paid yearly"),
    kpi("Identified annual savings", money(totals.savings), "reclaimed seats and E5 to E3 step-downs"),
    kpi("Never used", fmt.n(totals.never), "seats with no recorded use"),
    kpi(`Inactive ${ACTIVE_DAYS}+ days`, fmt.n(totals.inactive), "seats last used long ago"),
    kpi("Seats that need no review", fmt.n(totals.noReviewSeats), "active, and not flagged for a step-down"))));

  const saved = rows.filter((r) => r.savings > 0);
  const clean = rows.filter((r) => r.noReviewSeats > 0);
  root.append(h("div", { class: "section grid g-2" },
    h("div", { class: "card" }, h("h3", { text: "Savings by Microsoft licence" }),
      barList(saved.map((r) => ({ label: r.name, value: r.savings })), { format: (v) => money(v) }),
      saved.length ? null : h("div", { class: "muted", text: "Nothing to save in the sample." })),
    h("div", { class: "card" }, h("h3", { text: "Seats that do not need review" }),
      clean.length ? h("div", { class: "list" }, clean.map((r) => h("div", { class: "row" },
        h("span", { text: r.name }), pill(`${fmt.n(r.noReviewSeats)} seat(s) active`, "ok"))))
        : h("div", { class: "muted", text: "No seat in the sample is clear of review yet." }))));

  root.append(h("div", { class: "section" }, h("h2", { text: "License estate by Microsoft licence" }), dataTable({
    rows, csvName: "license-estate", initialSort: "savings",
    columns: [
      { key: "name", label: "Licence", render: (r) => h("div", {}, h("b", { text: r.name }), h("div", { class: "muted", text: r.sku })) },
      { key: "price", label: "List price per user per month", num: true, render: (r) => (r.price == null ? "Not priced" : money(r.price)), csv: (r) => (r.price == null ? "" : r.price) },
      { key: "seats", label: "Seats", num: true },
      { key: "active", label: `Active ${ACTIVE_DAYS}d`, num: true },
      { key: "inactive", label: `Inactive ${ACTIVE_DAYS}d+`, num: true },
      { key: "never", label: "Never used", num: true, title: "No recorded use in the activity data" },
      { key: "annualList", label: "Annual list cost", num: true, render: (r) => (r.annualList == null ? "Not priced" : money(r.annualList)), csv: (r) => r.annualList ?? "" },
      { key: "savings", label: "Annual savings", num: true, render: (r) => (r.savings == null ? "Not priced" : money(r.savings)), csv: (r) => r.savings ?? "" },
      { key: "status", label: "Review", render: (r) => pill(r.status, r.kind) },
    ],
  })));

  root.append(h("div", { class: "section" }, h("h2", { text: "Never used and inactive seats" }), eventRows.length
    ? dataTable({
      rows: eventRows, csvName: "unused-seats", pageSize: 25, searchText: (r) => `${r.name} ${r.upn} ${r.dept} ${r.licence}`,
      filters: [{ key: "licence", label: "Licence" }, { key: "status", label: "Status", get: (r) => (r.status === "never" ? "Never used" : "Inactive"), values: ["Never used", "Inactive"] }],
      columns: [
        { key: "name", label: "Person", render: (r) => h("div", {}, h("b", { text: r.name }), h("div", { class: "muted", text: r.upn })) },
        { key: "dept", label: "Department" },
        { key: "manager", label: "Reports to" },
        { key: "licence", label: "Licence" },
        { key: "status", label: "Status", render: (r) => (r.status === "never" ? pill(r.window ? `No use in ${r.window}` : "Never used", "warn") : pill(`Inactive ${ACTIVE_DAYS}+ days`, "warn")),
          csv: (r) => (r.status === "never" ? "Never used" : "Inactive") },
        { key: "last", label: "Last use", render: (r) => when(r.last) },
        { key: "annual", label: "Annual list cost", num: true, render: (r) => (r.annual == null ? "Not priced" : money(r.annual)), csv: (r) => r.annual ?? "" },
      ],
    })
    : h("div", { class: "card empty", text: "Every licence holder has used their licence recently." })));

  root.append(h("div", { class: "section" }, h("h2", { text: "E5 seats to step down to E3" }), stepRows.length
    ? dataTable({
      rows: stepRows, csvName: "e5-step-down", pageSize: 25, searchText: (r) => `${r.name} ${r.upn} ${r.dept}`,
      columns: [
        { key: "name", label: "Person", render: (r) => h("div", {}, h("b", { text: r.name }), h("div", { class: "muted", text: r.upn })) },
        { key: "dept", label: "Department" },
        { key: "current", label: "Now: Microsoft 365 E5", num: true, render: (r) => money(r.current) },
        { key: "proposed", label: "Step down to Microsoft 365 E3", num: true, render: (r) => money(r.proposed) },
        { key: "annual", label: "Annual saving", num: true, render: (r) => money(r.annual), csv: (r) => r.annual },
      ],
    })
    : h("div", { class: "card empty", text: "No active E5 seat is a step-down candidate." })));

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
      h("li", { text: `Active: a recorded use in the last ${ACTIVE_DAYS} days. Inactive: last use ${ACTIVE_DAYS}+ days ago. Never used: no recorded use in the activity data (Dynamics 365 covers the last ${dynWin} only).` }),
      h("li", { text: "Reclaim saving = seats never used or inactive × annual list cost." }),
      h("li", { text: `E5 step-down: an active Microsoft 365 E5 seat with no Power BI activity moves to Microsoft 365 E3, saving $${(productById("m365-e5")?.listPriceUsd ?? 0) - (productById("m365-e3")?.listPriceUsd ?? 0)} per user per month. Defender, Purview and other E5-only services are not in this data, so confirm before changing a seat.` }),
      h("li", { text: "Visio Plan 2 has no usage data here, so its seats are not reviewed or counted as savings. Office 365 Business Premium (O365_BUSINESS_PREMIUM) has no confirmed Microsoft list price in the catalogue, so it is shown as Not priced and left out of the totals." }))));

  return root;
}
