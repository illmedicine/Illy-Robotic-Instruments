import { hashNow, go as routeGo, replaceRoute } from "../route.js";
import { h, icon, fmt, pill } from "../dom.js";
import { api } from "../api.js";
import { dataTable, openDrawer } from "../ui.js";
import { barList } from "../charts.js";
import { pageHead } from "./common.js";
import { gantt } from "./gantt.js";
import { render as reviewPage } from "./contracts.js";
import { buildForm, VENDOR_FIELDS, CONTRACT_FIELDS, money } from "./contractforms.js";

const STATE = {
  "locked-in": ["Locked in", "risk"], "notice-due": ["Notice due", "risk"], "past-end": ["Past end date", "risk"], "renewing-soon": ["Renewing soon", "warn"],
  watch: ["Watch", "info"], ok: ["OK", "ok"], "no-date": ["No date", "warn"], terminated: ["Terminated", ""], draft: ["Draft", ""],
};
const RISK = { high: "risk", medium: "warn", low: "ok" };
const closeDrawer = () => document.querySelector(".scrim")?.click();
const when = (days) => (days == null ? "" : days < 0 ? `${-days} d ago` : days === 0 ? "today" : `in ${days} d`);

function stat(label, value, sub, kind) {
  return h("div", { class: "statbox" + (kind ? " " + kind : "") }, h("div", { class: "l", text: label }), h("div", { class: "v", text: value }), h("div", { class: "n", text: sub || "" }));
}

function timeline(months) {
  const max = Math.max(1, ...months.map((m) => m.value));
  return h("div", { class: "cm-tl", role: "img", "aria-label": "Yearly value of contracts ending or renewing in each of the next twelve months" }, months.map((m) =>
    h("div", { class: "cm-col", title: `${m.month}: ${m.count} contract${m.count === 1 ? "" : "s"}, ${money(m.value)} a year` },
      h("div", { class: "cm-count", text: m.count ? String(m.count) : "" }),
      h("div", { class: "cm-bar" }, h("div", { class: "cm-fill", style: { height: (m.value / max) * 100 + "%" } })),
      h("div", { class: "cm-mon", text: m.month.slice(5) + "/" + m.month.slice(2, 4) }))));
}

// Vendors & contracts and Contract review share one page: the register, and the review of documents for a renewal. #contractregister/review opens the second.
export async function render(ctx) {
  const tabs = [["register", "Vendors & contracts", () => registerPage(ctx)], ["review", "Contract review", () => reviewPage(ctx)]];
  const body = h("div", {});
  const built = {};
  const bar = h("div", { class: "seg", role: "tablist", style: { marginBottom: "12px" } });
  async function open(key) {
    [...bar.children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === key)));
    replaceRoute(key === "review" ? "#contractregister/review" : "#contractregister");
    try { built[key] ||= await tabs.find((t) => t[0] === key)[2](); } catch (e) { body.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); return; }
    body.replaceChildren(built[key]);
  }
  tabs.forEach(([k, label]) => bar.append(h("button", { type: "button", role: "tab", "data-k": k, text: label, onclick: () => open(k) })));
  await open(hashNow().split("/")[1] === "review" ? "review" : "register");
  return h("div", {}, bar, body);
}

async function registerPage(ctx) {
  const wrap = h("div", {});
  let st = null, data = null, snow = null;
  let gMonths = 24, gAll = false;

  async function load() {
    [st, data, snow] = await Promise.all([api.contracts.status(), api.contracts.insights(), api.contracts.snow().catch(() => null)]);
    paint();
  }
  const reload = () => load().catch((e) => wrap.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)));
  const vendorOf = (id) => data.vendors.find((v) => v.id === id);

  // ------------------------------------------------------------- forms in drawers
  function vendorDrawer(v) {
    const form = buildForm(VENDOR_FIELDS, v || { status: "Active", criticality: "Medium", dataSensitivity: "None", category: "Other" }, st);
    const msg = h("div", {});
    openDrawer(v ? `Edit ${v.name}` : "Add a vendor", [], [
      h("button", { class: "btn primary", type: "button", onclick: async () => {
        try { await api.contracts.saveVendor({ ...(v ? { id: v.id } : {}), ...form.value() }); closeDrawer(); await reload(); } catch (e) { msg.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); }
      } }, icon("check"), "Save"),
    ], h("div", {}, form.el, msg));
  }

  function contractDrawer(c, vendorId) {
    const form = buildForm(CONTRACT_FIELDS, c || { status: "Active", currency: "USD" }, st);
    const pick = h("select", { class: "select", "aria-label": "Vendor" }, data.vendors.map((v) => h("option", { value: v.id, text: v.name, selected: (c ? c.vendorId : vendorId) === v.id ? true : null })));
    const msg = h("div", {});
    openDrawer(c ? `Edit ${c.title}` : "Add a contract", [], [
      h("button", { class: "btn primary", type: "button", onclick: async () => {
        try { await api.contracts.saveContract({ ...(c ? { id: c.id } : {}), vendorId: pick.value, ...form.value() }); closeDrawer(); await reload(); } catch (e) { msg.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); }
      } }, icon("check"), "Save"),
    ], h("div", {}, h("label", { class: "field" }, h("span", { text: "Vendor" }), pick), form.el, msg));
  }

  async function assessDrawer(v) {
    const d = await api.contracts.assessDraft(v.id);
    const rows = d.items.map((it) => {
      const sel = h("select", { class: "select", "aria-label": it.text }, ["met", "gap", "unknown"].map((s) => h("option", { value: s, text: { met: "Met", gap: "Not met or not recorded", unknown: "Unknown" }[s], selected: it.status === s ? true : null })));
      const nt = h("input", { class: "input", type: "text", maxlength: "300", placeholder: "Note (optional)" });
      return { it, sel, nt, el: h("div", { class: "cm-check" }, h("div", { text: it.text }), sel, nt) };
    });
    const rating = h("select", { class: "select", "aria-label": "Overall rating" }, ["low", "medium", "high"].map((r) => h("option", { value: r, text: `${r[0].toUpperCase()}${r.slice(1)} risk`, selected: d.rating === r ? true : null })));
    const msg = h("div", {});
    openDrawer(`Assess ${v.name}`, [["Contracts read", String(d.contracts)], ["Result", d.summary]], [
      h("button", { class: "btn primary", type: "button", onclick: async () => {
        try {
          await api.contracts.saveAssessment({ vendorId: v.id, rating: rating.value, items: rows.map((r) => ({ key: r.it.key, status: r.sel.value, note: r.nt.value })) });
          closeDrawer(); await reload();
        } catch (e) { msg.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); }
      } }, icon("check"), "Save assessment"),
    ], h("div", {}, h("p", { class: "muted", text: d.basis }), rows.map((r) => r.el), h("label", { class: "field" }, h("span", { text: "Overall rating" }), rating), msg));
  }

  // ------------------------------------------------------------- details
  function contractDetail(c) {
    const v = vendorOf(c.vendorId);
    openDrawer(c.title || "Contract", [
      ["Vendor", v?.name], ["State", STATE[c.state]?.[0]], ["Starts", c.effectiveDate], ["Ends", c.endDate], ["Next renewal", c.renewalDate],
      ["Last day to give notice", c.noticeBy ? `${c.noticeBy} (${when(c.daysToNotice)})` : ""], ["Renews automatically", c.autoRenew == null ? "" : c.autoRenew ? "Yes" : "No"],
      ["Yearly value", c.annualValue != null ? money(c.annualValue) : ""], ["Total value", c.totalValue != null ? money(c.totalValue) : ""], ["Price rise", c.priceEscalatorPct != null ? `${c.priceEscalatorPct}% a year` : ""],
      ["Can end it early", c.terminationForConvenience == null ? "" : c.terminationForConvenience ? "Yes" : "No"], ["Liability cap", c.liabilityCap], ["HIPAA business associate agreement", c.hasBaa == null ? "" : c.hasBaa ? "Yes" : "No"],
      ["Service level", c.slaSummary], ["Payment terms", c.paymentTerms], ["Governing law", c.governingLaw], ["Owner", c.owner], ["Documents", c.artifactIds?.length ? `${c.artifactIds.length} attached` : "None attached"], ["Source", c.source],
    ].map(([k, x]) => [k, x == null ? "" : String(x)]), [
      h("button", { class: "btn", type: "button", onclick: () => { closeDrawer(); contractDrawer(c); } }, icon("copy"), "Edit"),
      h("button", { class: "btn", type: "button", onclick: async () => { if (!confirm(`Remove "${c.title}" from the register?`)) return; await api.contracts.deleteContract(c.id).catch((e) => alert(e.message)); closeDrawer(); await reload(); } }, icon("close"), "Remove"),
    ], h("div", {},
      c.flags.length ? h("div", {}, h("h4", { text: "Why it needs a look" }), h("ul", { class: "cm-list" }, c.flags.map((f) => h("li", {}, pill(f.level, RISK[f.level]), " ", f.text)))) : h("p", { class: "muted", text: "Nothing in the recorded terms stands out." }),
      c.artifactIds?.length ? h("p", {}, c.artifactIds.map((id) => h("a", { class: "btn sm", href: api.contracts.fileUrl(id), download: "" }, icon("download"), "Document"))) : null));
  }

  function vendorDetail(v) {
    const cs = data.contracts.filter((c) => c.vendorId === v.id);
    const ms = /microsoft/i.test(v.name);
    openDrawer(v.name, [
      ["Category", v.category], ["Criticality", v.criticality], ["Data it handles", v.dataSensitivity], ["Owner", v.owner], ["Status", v.status], ["Website", v.website],
      ["Active contracts", String(v.contracts)], ["Yearly value", money(v.annualValue)], ["Next date", v.nextDueDays == null ? "" : when(v.nextDueDays)], ["Assessment", v.assessed ? `${v.assessmentRating} risk` : "Not assessed"],
      ["Came from", (v.sources || []).join(", ")], ["Notes", v.notes],
    ], [
      h("button", { class: "btn", type: "button", onclick: () => { closeDrawer(); vendorDrawer(v); } }, icon("copy"), "Edit"),
      h("button", { class: "btn", type: "button", onclick: () => { closeDrawer(); contractDrawer(null, v.id); } }, icon("license"), "Add contract"),
      h("button", { class: "btn", type: "button", onclick: () => { closeDrawer(); assessDrawer(v); } }, icon("shield"), "Assess"),
      ms ? h("a", { class: "btn", href: "/renewal/" }, icon("external"), "Open Microsoft Renewal") : null,
      h("button", { class: "btn", type: "button", onclick: async () => { if (!confirm(`Remove ${v.name} and its ${cs.length} contract(s) from the register?`)) return; await api.contracts.deleteVendor(v.id).catch((e) => alert(e.message)); closeDrawer(); await reload(); } }, icon("close"), "Remove"),
    ].filter(Boolean), h("div", {}, h("h4", { text: "Contracts" }), cs.length ? h("ul", { class: "cm-list" }, cs.map((c) => h("li", {}, h("a", { href: "#contractregister", onclick: (e) => { e.preventDefault(); closeDrawer(); contractDetail(c); }, text: c.title || "Untitled" }),
      " ", pill(STATE[c.state]?.[0] || c.state, STATE[c.state]?.[1] || ""), " ", c.endDate ? `ends ${c.endDate}` : "", c.annualValue != null ? `, ${money(c.annualValue)} a year` : ""))) : h("p", { class: "muted", text: "No contracts recorded." })));
  }

  // ------------------------------------------------------------- the page
  // Each contract's term and notice window against the calendar: the contracts that end or renew soonest first.
  function termsCard() {
    const body = h("div", {});
    const months = h("select", { class: "select", "aria-label": "How far ahead" }, [12, 24, 36].map((m) => h("option", { value: String(m), text: `Next ${m} months`, selected: m === gMonths ? true : null })));
    const all = h("input", { type: "checkbox", checked: gAll ? true : null, "aria-label": "Show every contract" });
    const draw = () => {
      const today = new Date(), lo = new Date(today.getTime() - 45 * 86400000), hi = new Date(today.getFullYear(), today.getMonth() + gMonths, today.getDate());
      const dated = data.contracts.filter((c) => !(["terminated", "draft"].includes(c.state)));
      const due = (c) => new Date(c.renewalDate || c.endDate);
      const inside = dated.filter((c) => (c.renewalDate || c.endDate) && due(c) >= lo && due(c) <= hi).sort((a, b) => due(a) - due(b));
      const shown = gAll ? inside : inside.slice(0, 20);
      const undated = dated.filter((c) => !(c.renewalDate || c.endDate)).length;
      const risky = (c) => ["locked-in", "notice-due", "past-end"].includes(c.state);
      const rows = shown.map((c) => ({
        label: c.vendorName || "Vendor", sub: c.title || "", data: c,
        bars: [{ from: c.effectiveDate ? new Date(c.effectiveDate) : lo, to: due(c), kind: risky(c) ? "term-risk" : "term", label: STATE[c.state]?.[0] || "", text: c.title || "Contract" },
          ...(c.noticeBy && new Date(c.noticeBy) < due(c) ? [{ from: new Date(c.noticeBy), to: due(c), kind: "notice", text: "Notice window" }] : [])],
        marks: [...(c.noticeBy ? [{ date: new Date(c.noticeBy), kind: "deadline", label: "Notice by" }] : []), { date: due(c), kind: c.renewalDate ? "renewal" : "expiry", label: c.renewalDate ? "Renews" : "Ends" }],
      }));
      body.replaceChildren(rows.length ? gantt(rows, { from: lo, to: hi, label: "Contract terms and notice windows", onRow: (r) => contractDetail(r.data) })
        : h("p", { class: "muted", text: "No contract with an end or renewal date falls in this period." }),
      h("p", { class: "muted", text: `${shown.length} of ${inside.length} contract${inside.length === 1 ? "" : "s"} in this period${inside.length > shown.length ? " (the 20 soonest)" : ""}.${undated ? ` ${undated} active contract${undated === 1 ? " has" : "s have"} no end date and ${undated === 1 ? "is" : "are"} not shown.` : ""} Click a row to open the contract.` }));
    };
    months.addEventListener("change", () => { gMonths = Number(months.value); draw(); });
    all.addEventListener("change", () => { gAll = all.checked; draw(); });
    draw();
    return h("div", { class: "card" }, h("h3", {}, icon("chart"), "Contract timeline", h("span", { class: "sub", text: "term, notice window, renewal and end dates" })),
      h("div", { class: "gt-ctl" }, months, h("label", {}, all, " Show every contract")), body);
  }

  // ------------------------------------------------------------- the page
  function snowCard() {
    const cs = (snow?.contracts || []).filter((c) => !c.inRegister), vs = (snow?.vendors || []).filter((v) => !v.inRegister);
    if (!snow?.connected || (!cs.length && !vs.length)) return null;
    const boxes = [];
    const row = (kind, item, label) => {
      const b = h("input", { type: "checkbox", checked: true, "aria-label": label });
      boxes.push({ kind, id: item.snowId, b });
      return h("li", {}, h("label", {}, b, " ", label));
    };
    const out = h("div", {});
    return h("div", { class: "card" }, h("h3", {}, icon("database"), "Found in ServiceNow", h("span", { class: "sub", text: snow.instance })),
      h("p", { class: "muted", text: "Records this ServiceNow account can read that are not in the register yet. Nothing is added until you choose." }),
      h("ul", { class: "cm-list" }, cs.map((c) => row("contracts", c, `${c.contract.title || c.contract.number} (${c.vendor || "no vendor"}${c.contract.endDate ? ", ends " + c.contract.endDate : ""})`)), vs.map((v) => row("vendors", v, `Vendor: ${v.name}`))),
      h("div", { class: "toolbar" }, h("button", { class: "btn primary", type: "button", onclick: async () => {
        const pick = (k) => boxes.filter((x) => x.kind === k && x.b.checked).map((x) => x.id);
        try { const r = await api.contracts.snowImport({ contracts: pick("contracts"), vendors: pick("vendors") }); out.replaceChildren(h("span", { class: "muted", text: `Added ${r.vendors} vendor(s) and ${r.contracts} contract(s).` })); await reload(); } catch (e) { out.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); }
      } }, icon("check"), "Add the selected to the register"), out));
  }

  function paint() {
    const t = data.totals;
    const empty = !data.vendors.length;
    const actions = [
      h("button", { class: "btn", type: "button", onclick: () => vendorDrawer(null) }, icon("users"), "Add vendor"),
      h("button", { class: "btn", type: "button", disabled: empty ? "" : null, onclick: () => contractDrawer(null, data.vendors[0]?.id) }, icon("license"), "Add contract"),
      h("a", { class: "btn primary", href: "#triage/documents" }, icon("download"), "Renewal documents"),
    ];
    const kids = [
      pageHead("Vendors & contracts", "Every vendor and contract in one place, with the renewal and notice dates that need action, what is spent, and what is not yet recorded.", ...actions),
      st.demo ? h("div", { class: "banner demo" }, icon("alert"), h("span", {}, h("b", { text: "DEMO DATA. " }), "These vendors and contracts are made up.")) : null,
    ];
    if (empty) {
      kids.push(h("div", { class: "card" }, h("h3", {}, icon("database"), "Nothing in the register yet"),
        h("p", { text: "Drop a contract, order form, quote or invoice on the Renewal documents tab of Validate renewal decisions and the vendor and contract are filled in for you to check. Or add a vendor by hand." }),
        h("div", { class: "toolbar" }, h("a", { class: "btn primary", href: "#triage/documents" }, icon("download"), "Renewal documents"), h("button", { class: "btn", type: "button", onclick: () => vendorDrawer(null) }, "Add a vendor"))));
      kids.push(snowCard());
      wrap.replaceChildren(...kids.filter(Boolean));
      return;
    }
    kids.push(h("div", { class: "stats-row" },
      stat("Vendors", fmt.n(t.vendors)), stat("Active contracts", fmt.n(t.contracts)), stat("Recorded yearly spend", money(t.annualValue), t.otherCurrency ? `${t.otherCurrency} in another currency not counted` : ""),
      stat("Renewing in 90 days", money(t.due90), `${money(t.due180)} within 180 days`), stat("High-risk contracts", fmt.n(t.highRisk), "", t.highRisk ? "bad" : ""), stat("Actions", fmt.n(t.actions), "deadlines and lapses", t.actions ? "bad" : "")));

    const notes = data.notes.length ? h("ul", { class: "cm-list" }, data.notes.map((n) => h("li", {}, pill(n.level, RISK[n.level] || ""), " ", n.vendorId
      ? h("a", { href: "#contractregister", onclick: (e) => { e.preventDefault(); const v = data.vendors.find((x) => x.id === n.vendorId); if (v) vendorDetail(v); }, text: n.text }) : n.text)))
      : h("p", { class: "muted", text: "Nothing needs attention from what is recorded." });
    const acts = data.actions.length ? h("ul", { class: "cm-list" }, data.actions.slice(0, 8).map((a) => h("li", {}, pill(a.level, RISK[a.level]), " ", h("b", { text: a.vendor }), ": ", a.text,
      " ", h("button", { class: "btn sm", type: "button", onclick: () => contractDetail(data.contracts.find((c) => c.id === a.contractId)) }, "Open")))) : h("p", { class: "muted", text: "No notice deadlines or lapses in the next three months." });
    kids.push(h("div", { class: "grid g-2" },
      h("div", { class: "card" }, h("h3", {}, icon("alert"), "Needs attention", h("span", { class: "sub", text: `as of ${data.asOf}` })), notes),
      h("div", { class: "card" }, h("h3", {}, icon("refresh"), "Deadlines", h("span", { class: "sub", text: "notice dates, lapses and renewals" })), acts)));

    kids.push(termsCard());

    const g = data.gaps;
    kids.push(h("div", { class: "grid g-2" },
      h("div", { class: "card" }, h("h3", {}, icon("chart"), "Renewals and end dates, next 12 months", h("span", { class: "sub", text: "bar = yearly value, number = contracts" })), timeline(data.timeline)),
      h("div", { class: "card" }, h("h3", {}, icon("shield"), "What is not recorded yet"),
        h("ul", { class: "cm-list" },
          h("li", {}, `${g.noOwner} active vendor(s) have no business owner.`), h("li", {}, `${g.noDocument} active contract(s) have no document attached.`),
          h("li", {}, `${g.noAssessment} vendor(s) with contracts have not been assessed.`), h("li", {}, `${g.phiNoBaa} contract(s) with a PHI vendor have no business associate agreement recorded.`)))));

    const cats = data.categories.filter((c) => c.annualValue > 0).slice(0, 8);
    const top = [...data.vendors].filter((v) => v.annualValue > 0).sort((a, b) => b.annualValue - a.annualValue).slice(0, 8);
    kids.push(h("div", { class: "grid g-2" },
      h("div", { class: "card" }, h("h3", {}, icon("env"), "Yearly spend by category", h("span", { class: "sub", text: "USD" })), barList(cats.map((c) => ({ label: `${c.category} (${c.vendors})`, value: Math.round(c.annualValue) })))),
      h("div", { class: "card" }, h("h3", {}, icon("chart"), "Largest vendors", h("span", { class: "sub", text: data.concentration.top ? `top vendor ${data.concentration.topShare}%, top five ${data.concentration.top5Share}%` : "" })),
        barList(top.map((v) => ({ label: v.name, value: Math.round(v.annualValue) })), { warm: true }))));

    if (data.overlaps.length) {
      kids.push(h("div", { class: "card" }, h("h3", {}, icon("copy"), "Possible overlap"), h("ul", { class: "cm-list" }, data.overlaps.map((o) => h("li", {}, h("b", { text: o.category }), `: ${o.vendors.join(", ")}`)))));
    }
    kids.push(snowCard());

    kids.push(h("div", { class: "section" }, h("h2", { text: "Contracts" }), dataTable({
      rows: data.contracts, csvName: "contracts", initialSort: "daysToDue",
      searchText: (r) => `${r.vendorName} ${r.title} ${r.number || ""} ${r.category}`,
      filters: [{ key: "risk", label: "Risk" }, { key: "state", label: "State", get: (r) => r.state }, { key: "category", label: "Category" }],
      columns: [
        { key: "vendorName", label: "Vendor" }, { key: "title", label: "Contract" },
        { key: "state", label: "State", render: (r) => pill(STATE[r.state]?.[0] || r.state, STATE[r.state]?.[1] || "") },
        { key: "daysToDue", label: "Ends / renews", num: true, sort: (r) => (r.daysToDue == null ? null : r.daysToDue), render: (r) => (r.renewalDate || r.endDate ? `${r.renewalDate || r.endDate} (${when(r.daysToDue)})` : "") },
        { key: "noticeBy", label: "Notice by", render: (r) => r.noticeBy || "" },
        { key: "annualValue", label: "Yearly value", num: true, render: (r) => (r.annualValue != null ? money(r.annualValue) : "") },
        { key: "risk", label: "Risk", render: (r) => pill(r.risk, RISK[r.risk]) }, { key: "flagCount", label: "Flags", num: true, sort: (r) => r.flags.length, render: (r) => String(r.flags.length) },
      ],
      onRow: contractDetail,
    })));
    kids.push(h("div", { class: "section" }, h("h2", { text: "Vendors" }), dataTable({
      rows: data.vendors, csvName: "vendors", initialSort: "annualValue",
      searchText: (r) => `${r.name} ${r.category} ${r.owner || ""}`,
      filters: [{ key: "category", label: "Category" }, { key: "criticality", label: "Criticality" }, { key: "risk", label: "Risk" }],
      columns: [
        { key: "name", label: "Vendor" }, { key: "category", label: "Category" }, { key: "criticality", label: "Criticality" }, { key: "dataSensitivity", label: "Data" },
        { key: "contracts", label: "Contracts", num: true, render: (r) => fmt.n(r.contracts) },
        { key: "annualValue", label: "Yearly value", num: true, render: (r) => money(r.annualValue) },
        { key: "nextDueDays", label: "Next date", num: true, sort: (r) => r.nextDueDays, render: (r) => (r.nextDueDays == null ? "" : when(r.nextDueDays)) },
        { key: "risk", label: "Risk", render: (r) => pill(r.risk, RISK[r.risk]) },
        { key: "assessed", label: "Assessed", render: (r) => (r.assessed ? pill(`${r.assessmentRating} risk`, RISK[r.assessmentRating] || "") : "") },
      ],
      onRow: vendorDetail,
    })));
    wrap.replaceChildren(...kids.filter(Boolean));
  }

  await load();
  return wrap;
}
