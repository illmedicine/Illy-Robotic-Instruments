import { hashNow, go as routeGo, replaceRoute } from "../route.js";
import { h, icon, fmt, pill } from "../dom.js";
import { api } from "../api.js";
import { dataTable } from "../ui.js";
import { pageHead } from "./common.js";
import { skuName } from "./names.js";
import { openDrawer } from "../ui.js";
import { tenantBadge } from "../tenants.js";

// Questions an administrator can start from. A chip that needs a name fills the box and waits for it.
const EXAMPLES = [
  ["Everyone who reports to ... and has a Copilot licence", "everyone who reports to ", true],
  ["Copilot licence holders who have not signed in for 90 days", "people with a Copilot licence who have not signed in for 90 days"],
  ["Licensed people who have not signed in for 180 days", "licensed people who have not signed in for 180 days"],
  ["People in the Claims department with a Power BI Pro licence", "people in the Claims department with a Power BI Pro licence"],
  ["Disabled accounts that still hold a licence", "disabled accounts with a licence"],
];
const LICENCES = ["Copilot", "E3", "E5", "E7", "F3", "Power BI Pro", "Power BI Premium", "Power Apps", "Power Automate", "Dynamics", "Visio", "Project", "Teams Premium", "Exchange", "Entra"];
const QUIET = [["", "Any time"], ["30", "30 days or more"], ["60", "60 days or more"], ["90", "90 days or more"], ["180", "180 days or more"], ["365", "A year or more"]];
const ACCOUNTS = [["enabled", "Enabled accounts"], ["disabled", "Disabled accounts"], ["any", "Enabled and disabled"]];

const field = (label, el, hint) => h("label", { class: "field" }, h("span", { class: "muted", text: label }), el, hint ? h("small", { class: "muted", text: hint }) : null);
const list = (s) => String(s || "").split(/[,;]+/).map((x) => x.trim()).filter(Boolean);

export async function render(ctx) {
  const root = h("div", {}, pageHead("Find people",
    "Ask who reports to someone, who holds a licence, or who has not signed in lately. Type a question the way you would say it, or use the fields. The answer comes from the Entra directory read by the last sync."));

  const q = h("input", { class: "input", type: "search", placeholder: "For example: everyone who reports to Jane Doe and has a Copilot licence", "aria-label": "Ask a question about people", autocomplete: "off" });
  const ask = h("button", { class: "btn primary", type: "button" }, icon("search"), "Ask");
  const reports = h("input", { class: "input", type: "text", placeholder: "A name or sign-in address", "aria-label": "Reports to", autocomplete: "off" });
  const below = h("input", { type: "checkbox", "aria-label": "Include everyone below them" });
  const has = h("input", { class: "input", type: "text", list: "fp-lic", placeholder: "Copilot, E5, Power BI Pro...", "aria-label": "Holds the licence" });
  const lacks = h("input", { class: "input", type: "text", list: "fp-lic", placeholder: "Copilot, E5...", "aria-label": "Does not hold the licence" });
  const dept = h("input", { class: "input", type: "text", placeholder: "Part of the department name", "aria-label": "Department" });
  const title = h("input", { class: "input", type: "text", placeholder: "Part of the job title", "aria-label": "Job title" });
  const quiet = h("select", { class: "select", "aria-label": "Has not signed in for" }, QUIET.map(([v, l]) => h("option", { value: v, text: l })));
  const acct = h("select", { class: "select", "aria-label": "Accounts" }, ACCOUNTS.map(([v, l]) => h("option", { value: v, text: l })));
  const out = h("div", {});
  let picked = null; // the manager ids chosen from the chips when a name fits several people

  const body = () => ({
    reportsTo: reports.value.trim(), reportsToIds: picked || undefined, indirect: below.checked, licences: list(has.value), without: list(lacks.value),
    dept: dept.value.trim(), title: title.value.trim(), inactiveDays: quiet.value ? Number(quiet.value) : 0, status: acct.value,
  });

  function fillFields(r) {
    const f = r.filters || {};
    reports.value = r.reportsTo || "";
    below.checked = !!f.indirect;
    has.value = (f.licences || []).join(", ");
    lacks.value = (f.without || []).join(", ");
    dept.value = f.dept || "";
    title.value = f.title || "";
    const d = String(f.inactiveDays || "");
    if (d && !QUIET.some(([v]) => v === d)) quiet.append(h("option", { value: d, text: `${d} days or more` }));
    quiet.value = d;
    acct.value = f.status || "enabled";
  }

  async function run(payload, fromQuestion) {
    out.replaceChildren(h("div", { class: "loading", text: "Looking..." }));
    let r;
    try { r = await api.findPeople(payload); } catch (e) { out.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); return; }
    if (fromQuestion) { picked = null; fillFields(r); }
    show(r, fromQuestion);
  }

  function chips(r) {
    if (!r.managers.length) return null;
    const ids = new Set(picked || r.managers.map((m) => m.id));
    const one = r.managers.length === 1;
    return h("div", { class: "card" }, h("h3", { text: one ? "Who this means" : `"${r.reportsTo}" fits ${r.managers.length} people` }),
      one ? null : h("p", { class: "muted", text: "Pick the person you mean. With none picked, everyone below is shown together." }),
      h("div", { class: "fp-chips" }, r.managers.map((m) => {
        const on = ids.has(m.id) && !one;
        const b = h("button", { class: "chip", type: "button", "aria-pressed": String(on) },
          h("b", { text: m.name }), h("span", { class: "muted", text: ` ${[m.title, m.dept].filter(Boolean).join(", ")} - ${fmt.n(m.direct)} direct, ${fmt.n(m.all)} in all` }));
        if (!one) b.addEventListener("click", () => { picked = [m.id]; run(body(), false); });
        return b;
      })), one || !picked ? null : h("button", { class: "btn sm", type: "button", onclick: () => { picked = null; run(body(), false); } }, "Show all of them"));
  }

  function show(r, fromQuestion) {
    const parts = [];
    if (fromQuestion && r.understood?.length) parts.push(h("div", { class: "fp-read" }, h("span", { class: "muted", text: "How I read it: " }), r.understood.map((s) => pill(s, "info")),
      h("span", { class: "muted", text: " Change anything below and search again." })));
    if (r.message) parts.push(h("div", { class: "banner info" }, icon("alert"), r.message));
    const c = chips(r);
    if (c) parts.push(c);
    if (!r.message) {
      const t = r.team || {};
      const tiles = [["Found", fmt.n(r.total), r.truncated ? "list is cut at 5,000" : r.summary?.replace(/: \d+ found$/, "") || ""]];
      if (r.managers.length && t.direct != null) tiles.push(["Direct reports", fmt.n(t.direct), `${fmt.n(t.all)} including everyone below`]);
      if (r.managers.length) tiles.push(["Checked", fmt.n(r.inScope), "people in that team before the other filters"]);
      parts.push(h("div", { class: "grid g-kpi" }, tiles.map(([l, v, n]) => h("div", { class: "card kpi", style: { cursor: "default" } }, h("div", { class: "label", text: l }), h("div", { class: "value", text: v }), h("div", { class: "note", text: n })))));
      parts.push(r.rows.length ? dataTable({
        rows: r.rows, csvName: "find-people", pageSize: 100, initialSort: r.managers.length ? "level" : "name",
        searchText: (x) => `${x.name} ${x.upn} ${x.title} ${x.dept} ${x.manager}`,
        columns: [
          { key: "tenant", label: "Tenant", sort: (x) => x.tenant || "", render: (x) => (x.tenant ? tenantBadge(x.tenant) : h("span", { class: "muted", text: "-" })), csv: (x) => x.tenant || "" },
          { key: "name", label: "Name", render: (x) => h("b", { text: x.name || x.upn }) },
          { key: "upn", label: "Sign-in address" },
          { key: "title", label: "Job title" }, { key: "dept", label: "Department" }, { key: "manager", label: "Reports to" },
          ...(r.managers.length ? [{ key: "level", label: "Level", sort: (x) => x.level || 0, render: (x) => (x.level === 1 ? "Direct" : `Level ${x.level}`), csv: (x) => (x.level === 1 ? "Direct" : `Level ${x.level}`) }] : []),
          { key: "skus", label: "Licences", sort: (x) => x.skus.length, csv: (x) => x.skus.map(skuName).join("; "),
            render: (x) => {
              const shown = (x.matched.length ? x.matched : x.skus).slice(0, 2);
              return x.skus.length ? h("span", { title: x.skus.map(skuName).join(", ") }, shown.map((s) => pill(skuName(s), x.matched.includes(s) ? "ok" : "")), x.skus.length > shown.length ? h("span", { class: "muted", text: ` +${x.skus.length - shown.length} more` }) : null) : h("span", { class: "muted", text: "none" });
            } },
          { key: "lastSignIn", label: "Last sign-in", sort: (x) => x.lastSignIn || "", render: (x) => (x.lastSignIn ? h("span", { title: fmt.dt(x.lastSignIn), text: fmt.ago(x.lastSignIn) }) : pill("never seen", "warn")), csv: (x) => x.lastSignIn || "" },
          { key: "enabled", label: "Account", render: (x) => (x.enabled ? "Enabled" : pill("Disabled", "risk")), csv: (x) => (x.enabled ? "Enabled" : "Disabled") },
        ],
        // A person page is read from ACME CORP only for now; other tenants open the details here.
        onRow: (x) => (x.tenant && x.tenant !== "acme" ? openDrawer(x.name || x.upn, [["Sign-in address", x.upn], ["Department", x.dept], ["Reports to", x.manager], ["Licences", x.skus.map(skuName).join(", ") || "None"], ["Last sign-in", x.lastSignIn ? fmt.dt(x.lastSignIn) : "never"], ["Account", x.enabled ? "Enabled" : "Disabled"]]) : ctx.go(`person/${encodeURIComponent(x.upn)}`)),
      }) : h("div", { class: "banner" }, icon("alert"), "Nobody fits all of that. Loosen a filter and search again."));
      if (r.asOf) parts.push(h("p", { class: "muted", text: `Directory read ${fmt.dt(r.asOf)}. A person's manager is whatever Entra holds for them.` }));
    }
    out.replaceChildren(...parts);
  }

  const submitQ = () => { if (q.value.trim()) run({ q: q.value.trim() }, true); };
  ask.addEventListener("click", submitQ);
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") submitQ(); });
  const go = h("button", { class: "btn primary", type: "button", onclick: () => { picked = null; run(body(), false); } }, icon("search"), "Search with these fields");
  const clear = h("button", { class: "btn", type: "button", onclick: () => { for (const el of [q, reports, has, lacks, dept, title]) el.value = ""; below.checked = false; quiet.value = ""; acct.value = "enabled"; picked = null; out.replaceChildren(); } }, "Clear");

  root.append(
    h("datalist", { id: "fp-lic" }, LICENCES.map((l) => h("option", { value: l }))),
    h("div", { class: "card" },
      h("div", { class: "fp-ask" }, q, ask),
      h("div", { class: "fp-chips" }, EXAMPLES.map(([label, text, wait]) => h("button", { class: "chip", type: "button", onclick: () => { q.value = text; q.focus(); if (!wait) submitQ(); } }, label)))),
    h("details", { class: "card" }, h("summary", { text: "Or use the fields" }),
      h("div", { class: "grid g-3 fp-fields" },
        field("Reports to", reports), field("Holds the licence", has, "Several: separate with commas"), field("Does not hold the licence", lacks),
        field("Department", dept), field("Job title", title), field("Has not signed in for", quiet), field("Accounts", acct),
        h("label", { class: "field fp-check" }, below, h("span", { text: " Include everyone below them, not only direct reports" }))),
      h("div", { class: "toolbar" }, go, clear)),
    out);

  const start = decodeURIComponent(hashNow().split("/")[1] || "");
  if (start) { q.value = start; submitQ(); }
  return root;
}
