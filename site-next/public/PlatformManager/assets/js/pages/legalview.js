import { h, icon, pill } from "../dom.js";
import { dataTable } from "../ui.js";
import { downloadBlob, stamp, toCSV } from "../analyze/core.js";
import { GROUPS, documentTimeline, legalReview } from "../analyze/engines/legal.js";
import { dayLabel, gantt } from "./gantt.js";
import { empty, kpi, levelPill, note } from "./widgets.js";

const DAY = 86400000;
const TITLE = { high: "Needs legal attention", med: "Worth negotiating", low: "Check", info: "For information", ok: "In place" };

function exportCsv(review) {
  const rows = review.topics.map((t) => ({ area: t.group, clause: t.topic, found: t.present ? "yes" : "no", level: t.level, finding: t.headline, why_it_matters: t.detail, ask: t.ask, wording: t.evidence.join(" | ") }));
  downloadBlob(`legal-review-${stamp()}.csv`, toCSV(rows, ["area", "clause", "found", "level", "finding", "why_it_matters", "ask", "wording"]), "text/csv;charset=utf-8");
}

/** The legal read of one document: what each clause says, what it means for your organization, and what to ask counsel. */
export function legalTab(d) {
  d.legal ||= legalReview(d.text ?? "", { facts: d.analysis.facts });
  const r = d.legal;
  let only = "attention";
  const list = h("div", {});

  const row = (t) => h("div", { class: `lg-row ${t.level}` },
    h("h4", {}, t.topic, levelPill(t.level), t.present ? null : pill("not found", t.level === "ok" || t.level === "info" ? "" : "warn")),
    h("p", {}, h("b", { text: t.headline })),
    t.detail ? h("p", { class: "muted", text: t.detail }) : null,
    t.evidence.length ? h("details", {}, h("summary", { class: "muted", text: `Wording found (${t.evidence.length})` }), t.evidence.map((e) => h("blockquote", { text: e }))) : null,
    t.ask ? h("p", {}, h("b", { text: "Ask: " }), t.ask) : null);

  const show = () => {
    const keep = (t) => (only === "attention" ? ["high", "med", "low"].includes(t.level) : only === "ok" ? ["ok", "info"].includes(t.level) : true);
    const blocks = GROUPS.map((g) => {
      const ts = r.topics.filter((t) => t.group === g && keep(t)).sort((a, b) => r.order[a.level] - r.order[b.level]);
      return ts.length ? h("div", {}, h("h3", { text: g }), ts.map(row)) : null;
    }).filter(Boolean);
    list.replaceChildren(...(blocks.length ? blocks : [h("p", { class: "muted", text: "Nothing in this view." })]));
  };
  const bar = h("div", { class: "seg", style: { marginBottom: "12px" } });
  [["attention", `Needs attention (${r.counts.high + r.counts.med + r.counts.low})`], ["ok", `In place or for information (${r.counts.ok + r.counts.info})`], ["all", `All (${r.topics.length})`]].forEach(([k, l]) =>
    bar.append(h("button", { type: "button", "data-k": k, text: l, "aria-pressed": String(k === only), onclick: () => { only = k; [...bar.children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === only))); show(); } })));
  show();

  return h("div", {},
    note("This is an automated reading of the wording against the clauses a reviewer checks. It is not legal advice and cannot judge what a clause is worth in a dispute: take the questions below to counsel.", "demo"),
    h("div", { class: "grid g-kpi" },
      kpi(TITLE.high, String(r.counts.high), "clauses missing or one-sided", r.counts.high ? "warn" : ""), kpi(TITLE.med, String(r.counts.med), "to negotiate"),
      kpi(TITLE.low, String(r.counts.low), "to confirm"), kpi(TITLE.ok, String(r.counts.ok), `of ${r.topics.length} clauses read`)),
    r.clocks.length ? h("div", {}, h("h3", { text: "Numbers and clocks in the wording" }), h("div", { class: "lg-clocks" }, r.clocks.map((c) =>
      h("div", { class: "statbox" }, h("div", { class: "l", text: c.label }), h("div", { class: "v", text: c.value }), h("div", { class: "n", text: c.topic }))))) : null,
    h("div", { class: "toolbar" }, h("button", { class: "btn", type: "button", onclick: () => exportCsv(r) }, icon("download"), "Legal review (CSV)"),
      h("span", { class: "muted", text: `${r.asks.length} question${r.asks.length === 1 ? "" : "s"} for counsel` })),
    bar, list,
    r.asks.length ? h("div", { class: "card" }, h("h3", { text: "Questions for counsel, most important first" }),
      h("ol", {}, r.asks.map((a) => h("li", { style: { marginBottom: "6px" } }, levelPill(a.level), " ", h("b", { text: `${a.topic}: ` }), a.ask)))) : null);
}

/** One document's dates as a Gantt chart with a table underneath: the term, the notice deadline, the next term if it renews, and the other dates it names. */
export function documentTimelineTab(d) {
  const t = documentTimeline(d.analysis, d.text ?? "");
  const today = new Date();
  if (!t.rows.length) return h("div", {}, empty("No dates were found in this document.", "A start date and a term, or an end date, is enough to draw the term."), ...t.notes.map((n) => note(n, "demo")));
  const items = [];
  for (const r of t.rows) {
    if (r.group) continue;
    for (const b of r.bars || []) items.push({ what: `${r.label}${b.text && b.text !== r.label ? `: ${b.text}` : ""}`, when: `${dayLabel(b.from)} to ${dayLabel(b.to)}`, sort: new Date(b.from).getTime(), days: Math.round((new Date(b.to) - today) / DAY), note: "ends" });
    for (const m of r.marks || []) items.push({ what: m.label ? `${r.label}: ${m.label}` : r.label, when: dayLabel(m.date), sort: new Date(m.date).getTime(), days: Math.round((new Date(m.date) - today) / DAY), note: "" });
  }
  items.sort((a, b) => a.sort - b.sort);
  return h("div", {},
    ...t.notes.map((n) => note(n, "demo")),
    gantt(t.rows, { label: `Timeline for ${d.analysis.name}`, today }),
    dataTable({
      rows: items, csvName: "contract-timeline", pageSize: 30,
      columns: [{ key: "what", label: "What" }, { key: "when", label: "When", sort: (r) => r.sort },
        { key: "days", label: "Days from today", num: true, render: (r) => (r.days < 0 ? `${-r.days} ago` : String(r.days)) }],
    }),
    h("p", { class: "muted", text: "Dates are read from the wording and can be wrong: check each against the document. A date marked 'worked out' is calculated, not written in the contract." }));
}
