import { h, icon, fmt, pill } from "../dom.js";
import { api } from "../api.js";
import { dataTable } from "../ui.js";
import { barList, lineChart } from "../charts.js";
import { pageHead, noData } from "./common.js";

const STATE = { readable: "ok", "no access": "risk", "not available": "warn", error: "risk" };

function stat(label, value, sub) {
  return h("div", { class: "statbox" }, h("div", { class: "l", text: label }), h("div", { class: "v", text: value }), h("div", { class: "n", text: sub || "" }));
}

function panel(t) {
  const bars = (title, items, warm) => h("div", { class: "card" }, h("h3", { text: title }), barList(items.map((i) => ({ label: i.name, value: i.count })), { warm }));
  return h("div", {},
    h("div", { class: "stats-row" },
      stat("Open now", fmt.n(t.open), `${fmt.n(t.openOver30)} over 30 days, ${fmt.n(t.openOver90)} over 90`), stat(`Opened, last ${t.days} days`, fmt.n(t.openedRecent)),
      stat(`Resolved, last ${t.days} days`, fmt.n(t.resolvedRecent)), stat("Median days to resolve", t.medianDaysToResolve == null ? "-" : String(t.medianDaysToResolve)),
      stat("Oldest open (days)", t.oldestOpenDays == null ? "-" : fmt.n(t.oldestOpenDays))),
    t.capped ? h("div", { class: "banner info" }, icon("alert"), `Only the first ${fmt.n(t.rowsRead)} rows were read. Raise servicenow.maxRows to read more.`) : null,
    h("div", { class: "card" }, h("h3", {}, icon("chart"), "Opened and resolved each week", h("span", { class: "sub", text: "last 12 weeks" })),
      t.weekly.length ? lineChart(t.weekly.map((w) => ({ date: w.week, opened: w.opened, resolved: w.resolved })), [{ key: "opened", label: "Opened" }, { key: "resolved", label: "Resolved" }]) : h("p", { class: "muted", text: "No tickets in the window." })),
    h("div", { class: "grid g-2", style: { marginTop: "14px" } }, bars("By priority", t.byPriority), bars("By category", t.byCategory, true), bars("By service or configuration item", t.byService), bars("By group", t.byGroup, true)),
    t.topics.length ? h("div", { class: "card", style: { marginTop: "14px" } }, h("h3", {}, icon("search"), "What the tickets mention", h("span", { class: "sub", text: "counted in ticket text; the text is not kept" })), barList(t.topics.map((i) => ({ label: i.name, value: i.count })))) : null);
}

export async function render(ctx) {
  const d = await api.data("servicenow");
  const root = h("div", {}, pageHead("ServiceNow", "Tickets in the groups you work in, and which ServiceNow tables this account can read. Read only: nothing is created or changed in ServiceNow."));
  if (!d) {
    root.append(noData(ctx, "servicenow", "ServiceNow"));
    return root;
  }
  const ok = d.tables.filter((t) => t.state === "readable").length;
  root.append(h("div", { class: "banner ok" }, icon("check"), h("span", {}, h("b", { text: d.instance + ": " }), `signed in as ${d.me?.name || "this account"}${d.me?.title ? ", " + d.me.title : ""}. `,
    `${ok} of ${d.tables.length} tables readable. Groups: ${d.groups.length ? d.groups.join(", ") : "none found"}.`)));
  for (const w of d.warnings || []) root.append(h("div", { class: "banner info" }, icon("alert"), w));

  const keys = Object.keys(d.tickets);
  const host = h("div", {});
  const tabs = h("div", { class: "toolbar" });
  const show = (k) => {
    host.replaceChildren(panel(d.tickets[k]));
    [...tabs.children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === k)));
  };
  if (keys.length) {
    keys.forEach((k) => tabs.append(h("button", { class: "btn", type: "button", "data-k": k, onclick: () => show(k) }, `${d.tickets[k].label} (${fmt.n(d.tickets[k].open)} open)`)));
    root.append(h("div", { class: "section" }, h("h2", { text: "Tickets" }), tabs, host));
    show(keys[0]);
  } else {
    root.append(h("div", { class: "banner info" }, icon("alert"), "No ticket tables were read. Either the account cannot read them, or no groups were found for it."));
  }

  const cand = d.candidates || { contracts: [], vendors: [] };
  root.append(h("div", { class: "section" }, h("h2", { text: "Contracts and vendors in ServiceNow" }),
    h("div", { class: "card" }, h("p", { text: `${fmt.n(cand.contracts.length)} contract record(s) and ${fmt.n(cand.vendors.length)} vendor record(s) were readable with this account.` }),
      h("a", { class: "btn primary", href: "#contractregister" }, icon("license"), "Review them in Vendors & contracts"))));

  root.append(h("div", { class: "section" }, h("h2", { text: "Tables this account can read" }),
    h("p", { class: "muted", text: "ServiceNow's own access rules decide this. A table that says no access is not worked around; ask the table's owner for read access." }),
    dataTable({ rows: d.tables, csvName: "servicenow-tables", columns: [
      { key: "label", label: "Data" }, { key: "table", label: "Table", render: (r) => h("code", { text: r.table }) },
      { key: "state", label: "This account", render: (r) => pill(r.state, STATE[r.state] || "") },
      { key: "rows", label: "Rows", num: true, render: (r) => (r.rows == null ? "" : fmt.n(r.rows)) }, { key: "detail", label: "Detail" }] })));
  return root;
}
