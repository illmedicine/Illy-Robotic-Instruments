import { hashNow, go as routeGo, replaceRoute } from "../route.js";
import { h, icon, fmt } from "../dom.js";
import { api } from "../api.js";
import { dataTable, openDrawer } from "../ui.js";
import { pageHead } from "./common.js";
import { insightsPanel } from "./insights.js";
import { documentsPanel } from "./artifacts.js";

const VERDICT = {
  agree: { label: "Agrees", cls: "ok", note: "Live data supports the recorded decision." },
  disagree: { label: "Disagrees", cls: "risk", note: "Live data points the other way." },
  unverified: { label: "Can't verify", cls: "warn", note: "No live evidence for this account." },
};

const money = (v) => (typeof v === "number" ? "$" + fmt.n(Math.round(v)) : "");
const ENTRA = { Disabled: "risk", "Not in Entra": "risk", Active: "ok", "Not visible": "" };

function card(label, value, note) {
  return h("div", { class: "card kpi" },
    h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "note" }, note || ""));
}

function empty(message, hint) {
  return h("div", { class: "banner" }, icon("alert"), h("span", {}, h("b", { text: message + " " }), hint || ""));
}

// ---------------------------------------------------------------- imported workbooks and exports

// The list of imported spreadsheets and the insights read from them, under the renewal documents upload. `onChange` runs after a workbook is removed.
export function workbooksPanel(onChange = () => {}) {
  const list = h("div", {});
  const insightBox = h("div", {});

  async function paint() {
    const { datasets } = await api.uploads();
    insightBox.replaceChildren();
    insightsPanel(datasets).then((p) => { if (p) insightBox.replaceChildren(p); })
      .catch((e) => insightBox.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)));
    if (!datasets.length) {
      list.replaceChildren(empty("No exports imported yet.",
        "Import an .xlsx or .csv export from Microsoft 365 or the renewal team to search it and check its decisions."));
      return;
    }
    const rows = datasets.flatMap((d) => d.sheets.map((s) => ({ ...s, dsId: d.id, dsName: d.name, uploaded: d.uploaded })));
    list.replaceChildren(dataTable({
      rows,
      csvName: "imported-exports",
      initialSort: "uploaded",
      columns: [
        { key: "dsName", label: "File" },
        { key: "name", label: "Sheet" },
        { key: "rowCount", label: "Rows", num: true, render: (r) => fmt.n(r.rowCount) },
        { key: "columns", label: "Columns", num: true, sort: (r) => r.columns.length, render: (r) => fmt.n(r.columns.length) },
        { key: "profile", label: "Type", render: (r) => h("span", { class: "pill" + (r.profile === "renewal-decisions" ? " ok" : ""), text: r.profile }) },
        { key: "uploaded", label: "Imported", render: (r) => fmt.ago(r.uploaded) },
      ],
      onRow: (r) => openDrawer(`${r.dsName} - ${r.name}`, [
        ["Rows", fmt.n(r.rowCount)],
        ["Type", r.profile],
        ["Columns", r.columns.join(", ")],
      ], [
        r.profile === "renewal-decisions"
          ? h("button", { class: "btn primary", type: "button", onclick: () => { routeGo(`triage/${r.dsId}/${encodeURIComponent(r.name)}`); } }, icon("shield"), "Check decisions")
          : null,
        r.profile === "signin-log"
          ? h("p", { class: "muted", text: "Entra sign-in log. Successful sign-ins to the Dataverse resource, interactive or not, are used as Dynamics usage evidence when checking decisions." })
          : null,
        h("button", {
          class: "btn", type: "button",
          onclick: async () => {
            if (!confirm(`Remove "${r.dsName}" and everything imported with it?`)) return;
            await api.deleteUpload(r.dsId).catch((e) => alert(e.message));
            document.querySelector(".scrim")?.click();
            paint();
            onChange();
          },
        }, icon("close"), "Remove file"),
      ].filter(Boolean)),
    }));
  }

  return { el: h("div", {}, insightBox, list), paint };
}

// ---------------------------------------------------------------- triage

const sheetsOf = (datasets) => datasets.flatMap((d) => d.sheets.filter((s) => s.profile === "renewal-decisions")
  .map((s) => ({ id: d.id, name: d.name, sheet: s.name, rowCount: s.rowCount })));

// Validate renewal decisions: the dropdown of uploaded decision sheets, the check against live data, and the renewal documents that feed it (#triage/documents opens that tab).
export async function triage(ctx) {
  let checkable = sheetsOf((await api.uploads()).datasets);
  const parts = hashNow().split("/");
  const docsFirst = parts[1] === "documents";
  const wanted = parts[1] && !docsFirst ? { id: parts[1], sheet: decodeURIComponent(parts[2] || "") } : null;
  let pick = (wanted && checkable.find((c) => c.id === wanted.id && (!wanted.sheet || c.sheet === wanted.sheet))) || checkable[0] || null;
  // A link from an insight tile carries the insight id and the no-use threshold.
  let insight = wanted && pick && pick.id === wanted.id && parts[3] ? parts[3] : null;
  const idleDays = Number(parts[4]) || 365;

  const body = h("div", {});
  const docs = h("div", {});
  let docsBuilt = false;
  const select = h("select", {
    class: "select", "aria-label": "Uploaded renewal decision sheet",
    onchange: (e) => { pick = checkable[Number(e.target.value)]; insight = null; load(); },
  });
  const recheck = h("button", { class: "btn", type: "button", onclick: () => load() }, icon("refresh"), "Re-check");
  function fillSelect() {
    select.replaceChildren(...(checkable.length
      ? checkable.map((c, i) => h("option", { value: String(i), selected: c === pick ? "" : null, text: `${c.name} - ${c.sheet} (${fmt.n(c.rowCount)} rows)` }))
      : [h("option", { value: "", text: "No decisions export uploaded yet" })]));
    select.disabled = recheck.disabled = !checkable.length;
  }
  fillSelect();

  // A workbook was added or removed on the documents tab: the dropdown follows, and a new decisions sheet is selected and checked.
  async function onSheets(ds) {
    const before = pick;
    checkable = sheetsOf((await api.uploads()).datasets);
    const fresh = ds && checkable.find((c) => c.id === ds.id);
    pick = fresh || (before && checkable.find((c) => c.id === before.id && c.sheet === before.sheet)) || checkable[0] || null;
    fillSelect();
    const same = before && pick && pick.id === before.id && pick.sheet === before.sheet;
    if (!same) { insight = null; load(); }
    return fresh ? `${fresh.name} (${fresh.sheet}) is now selected at the top of the page and is being checked against live data. Open the Decisions tab to see the result.` : null;
  }

  const tabBar = h("div", { class: "seg", role: "tablist", style: { marginBottom: "12px" } });
  async function showTab(key, first = false) {
    [...tabBar.children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === key)));
    body.hidden = key !== "decisions";
    docs.hidden = key !== "documents";
    if (!first) replaceRoute(key === "documents" ? "#triage/documents" : pick ? `#triage/${pick.id}/${encodeURIComponent(pick.sheet)}` : "#triage");
    if (key === "documents" && !docsBuilt) {
      docsBuilt = true;
      docs.replaceChildren(h("div", { class: "loading", text: "Loading..." }));
      try { docs.replaceChildren(await documentsPanel(onSheets)); } catch (e) { docsBuilt = false; docs.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); }
    }
  }
  [["decisions", "Decisions"], ["documents", "Renewal documents"]].forEach(([k, l]) => tabBar.append(h("button", { type: "button", role: "tab", "data-k": k, text: l, onclick: () => showTab(k) })));

  async function load() {
    if (!pick) {
      body.replaceChildren(empty("No decision data imported yet.", "Add the renewal decisions export (it needs a UPN column and a decision column) on the Renewal documents tab. It is then selected here and checked against live data."),
        h("div", { class: "toolbar" }, h("button", { class: "btn primary", type: "button", onclick: () => showTab("documents") }, icon("download"), "Add renewal documents")));
      return;
    }
    body.replaceChildren(h("div", { class: "loading", text: "Checking decisions against live data..." }));
    let r;
    try {
      r = await api.decisions(pick.id, pick.sheet, insight, idleDays);
    } catch (e) {
      body.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message));
      return;
    }
    const s = r.summary;
    const hasLive = r.liveData !== false;
    const filterBar = r.insight ? h("div", { class: `banner insight-${r.insight.tone}` },
      h("span", { class: "trend", "aria-hidden": "true", text: r.insight.trend === "up" ? "\u25B2" : r.insight.trend === "down" ? "\u25BC" : "\u25AC" }),
      h("span", {}, h("b", { text: `${r.insight.title}: ` }),
        `${fmt.n(r.checked)} rows, no-use threshold ${r.insight.idleDays} days. `,
        hasLive ? "" : "No live data has been synced, so the live verdict is unavailable; the workbook's own usage figure is shown. "),
      h("button", { class: "btn sm", type: "button", onclick: () => { routeGo(`triage/${pick.id}/${encodeURIComponent(pick.sheet)}`); } }, "Show all decisions"),
      h("button", { class: "btn sm", type: "button", onclick: () => { routeGo("triage/documents"); } }, "Back to insights")) : null;
    const sources = r.usageSources || [];
    const sourceBar = h("div", { class: "banner info" }, icon("shield"), h("span", {}, sources.length
      ? sources.map((u) => `${u.label} usage evidence: ${fmt.n(u.users)} people, ${u.from} to ${u.to} (${u.windowDays} days). Source: ${u.source}.`).join(" ")
      : "No Dynamics / Dataverse usage source is loaded, so Dynamics rows cannot be checked and show Can't verify. A sign-in to any Microsoft 365 service does not show Dynamics use. Upload the Entra sign-in log export for the Dataverse resource on the Renewal documents tab, or turn on the productusage module."));
    const gone = s.noEntra || { count: 0, keepCount: 0, keepCost: 0 };
    const goneBar = gone.keepCount ? h("div", { class: "banner error" }, icon("alert"),
      h("span", {}, h("b", { text: `${fmt.n(gone.keepCount)} licences (${money(gone.keepCost)} a year) are marked Keep on accounts that are disabled or gone from Entra. ` }),
        "Entra marks these people as no longer with the company, so the recommendation is Remove whatever the usage shows. Use the Entra account filter to review them.")) : null;
    const total = s.agreedCost + s.unverifiedCost + s.potentialSaving + s.riskExposure;
    const sourceTable = (r.sources || []).length ? h("details", { class: "card" },
      h("summary", { text: "Where each licence's Usage comes from" }),
      h("p", { class: "muted", text: "Every Usage figure on this screen comes from one of these. Interactive and non-interactive sign-ins both count as activity. A licence with no rows of data here is not being checked against usage." }),
      dataTable({
        rows: r.sources, csvName: "usage-sources", pageSize: 50,
        columns: [
          { key: "license", label: "Licence" },
          { key: "source", label: "Source of the Usage figure" },
          { key: "rows", label: "Rows", num: true, render: (x) => fmt.n(x.rows) },
          { key: "withData", label: "Rows with usage data", num: true, render: (x) => fmt.n(x.withData) },
        ],
      })) : null;
    // Inside an insight the workbook's own evidence is the point; live verdicts only add to it.
    const cards = r.insight
      ? h("div", { class: "grid g-kpi" },
        card("Rows", fmt.n(s.total), `${money(total)} a year`),
        card("Not finalized", fmt.n(r.rows.filter((x) => !String(x.stage || "").toLowerCase().startsWith("finalized")).length), "can still be changed"),
        card("Live data agrees", fmt.n(s.agree), "the decision holds"),
        card("Live data disagrees", fmt.n(s.disagree), h("b", { text: `${fmt.n(s.highConfidenceDisagreements)} at 60%+ confidence` })),
        card("Not visible live", fmt.n(s.unverified), "no live sign-in data for the account"))
      : h("div", { class: "grid g-kpi" },
        card("Checked", fmt.n(s.total), `${fmt.n(r.liveAccounts)} live licensed accounts`),
        card("Disabled or gone from Entra", fmt.n(gone.count), h("b", { text: `${fmt.n(gone.keepCount)} still marked Keep` })),
        card("Live data agrees", fmt.n(s.agree), money(s.agreedCost) + " a year"),
        card("Live data disagrees", fmt.n(s.disagree), h("b", { text: `${fmt.n(s.highConfidenceDisagreements)} at 60%+ confidence` })),
        card("Could not verify", fmt.n(s.unverified), money(s.unverifiedCost) + " a year"),
        card("Possible saving", `${money(s.potentialSaving)} a year`, `${fmt.n(s.keepButUnused.count)} kept but unused`),
        card("Risk if removed", `${money(s.riskExposure)} a year`, h("b", { text: `${fmt.n(s.removeButActive.count)} removed but in use` })));

    const table = dataTable({
      rows: r.rows,
      csvName: "decision-triage",
      initialSort: r.insight ? "annualCost" : "confidence",
      pageSize: 50,
      searchText: (x) => `${x.employee} ${x.upn} ${x.license} ${x.decidedBy}`,
      filters: [{ key: "verdict", label: "Verdict" }, { key: "decision", label: "Decision" }, { key: "license", label: "Licence" }, { key: "entraState", label: "Entra account" }, { key: "stage", label: "Stage" }],
      columns: [
        { key: "verdict", label: "Verdict", render: (x) => h("span", { class: "pill " + VERDICT[x.verdict].cls, text: VERDICT[x.verdict].label }) },
        { key: "confidence", label: "Confidence", num: true, render: (x) => (x.verdict === "unverified" ? "" : `${x.confidence}%`) },
        { key: "employee", label: "Person", render: (x) => (x.employee && x.employee !== "#N/A" ? x.employee : x.upn) },
        { key: "license", label: "Licence" },
        { key: "entraState", label: "Entra account", render: (x) => h("span", { class: "pill " + (ENTRA[x.entraState] || ""), text: x.entraState }) },
        { key: "decision", label: "Recorded" },
        { key: "usage", label: "Usage", sort: (x) => x.usage?.days ?? -1, render: (x) => h("span", { title: x.usage?.source ? `Source: ${x.usage.source}` : null, text: x.usage?.label || "" }), csv: (x) => x.usage?.label || "" },
        { key: "expected", label: "Live says" },
        { key: "annualCost", label: "Annual cost (USD)", num: true, render: (x) => money(x.annualCost) },
        { key: "stage", label: "Stage" },
        { key: "decidedBy", label: "Decided by" },
      ],
      onRow: (x) => openDrawer(x.employee || x.upn, [
        ["UPN", x.upn],
        ["Licence", x.license],
        ["Annual cost", money(x.annualCost)],
        ["Recorded decision", x.decision],
        ["Stage", x.stage],
        ["Answer came from", x.source],
        ["Decided by", x.decidedBy],
        ["Stated reason", x.statedReason],
        ["Usage", x.usage ? `${x.usage.label}${x.usage.source ? ` (${x.usage.source}${x.usage.text ? `: ${x.usage.text}` : ""})` : ""}` : ""],
        ["Account type", x.accountType],
        ["Live data says", x.expected],
        ["Verdict", `${VERDICT[x.verdict].label} - ${VERDICT[x.verdict].note}`],
        ["Confidence", x.verdict === "unverified" ? "no live evidence" : `${x.confidence}%`],
        ["Evidence", h("div", {}, x.evidence.map((e) => h("div", { class: "note" }, h("b", { text: e.signal + ": " }), e.detail)))],
        ["Suggested", x.suggested],
      ]),
    });
    body.replaceChildren(...(filterBar ? [filterBar] : []), sourceBar, ...(goneBar ? [goneBar] : []), ...(sourceTable ? [sourceTable] : []), cards,
      h("p", { class: "muted", text: r.truncated
        ? `Showing the ${fmt.n(r.returned)} rows most worth reviewing out of ${fmt.n(r.checked)} checked, disagreements first. Confidence reflects how strong the live evidence is, not how certain the original decision was. Nothing here changes a licence; it is a review aid.`
        : "Confidence reflects how strong the live evidence is, not how certain the original decision was. Nothing here changes a licence; it is a review aid." }),
      table);
  }

  const view = h("div", {},
    pageHead("Validate renewal decisions",
      "Every recorded keep or remove, re-checked against what the tenant shows now, with a confidence-rated vote and the evidence behind it. Upload the renewal documents it rests on in the second tab."),
    h("div", { class: "toolbar" }, select, recheck),
    tabBar, body, docs);
  const firstLoad = load();
  if (!docsFirst && pick) await firstLoad;
  await showTab(docsFirst || !pick ? "documents" : "decisions", true);
  return view;
}
