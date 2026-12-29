import { h, svg, icon, fmt, pill } from "../dom.js";
import { api } from "../api.js";
import { dataTable } from "../ui.js";
import { barList } from "../charts.js";
import { pageHead } from "./common.js";
import { field, date, select, kpi, empty, pct, fill } from "./widgets.js";
import { GROUP_KEY, STATUS_TONE, banner, loadStatus, toIso, mondayOf, addDays, usd, fday, healthPill, healthLegend, NO_MANAGER } from "./capacity.js";

// Microsoft 365 > Plan > Capacity report: forecasts, cost, effort and availability for one resource group or all of them, with the plain findings
// the server works out and, when the AI is on, a written read of the same figures (people are labelled Person 1, Person 2... unless the owner allows names).

const LEVEL = { risk: ["Act", "risk"], warn: ["Watch", "warn"], info: ["Note", "info"], ok: ["Good", "ok"] };
const n0 = (v) => (v == null ? "-" : fmt.n(Math.round(v * 10) / 10));
const FLAG = { unstaffed: "Nobody assigned", late: "Past target", "forecast-late": "Forecast late", short: "Under-staffed", "time-off-clash": "Time off clash" };
const card = (title, sub, ...body) => h("div", { class: "card" }, h("h3", {}, title, sub ? h("span", { class: "sub", text: sub }) : null), ...body);

function periods() {
  const y = new Date().getFullYear(), today = new Date(), mon = mondayOf(today);
  const weeks = (n) => [toIso(mon), toIso(addDays(mon, n * 7 - 1))];
  return [[`year-${y}`, `Calendar year ${y}`, [`${y}-01-01`, `${y}-12-31`]], [`year-${y + 1}`, `Calendar year ${y + 1}`, [`${y + 1}-01-01`, `${y + 1}-12-31`]], [`year-${y - 1}`, `Calendar year ${y - 1}`, [`${y - 1}-01-01`, `${y - 1}-12-31`]],
    ["w13", "Next 13 weeks", weeks(13)], ["w26", "Next 26 weeks", weeks(26)], ["w52", "Next 52 weeks", weeks(52)], ["custom", "Custom dates", null]];
}

// Planned against available hours for each week; red where more is planned than the people have.
function weeklyChart(weeks) {
  if (!weeks.length) return h("div", { class: "empty", text: "No weeks in this period." });
  const W = 860, H = 230, pad = { l: 40, r: 8, t: 10, b: 30 }, max = Math.max(1, ...weeks.map((w) => Math.max(w.available, w.allocated))) * 1.1;
  const iw = (W - pad.l - pad.r) / weeks.length, bw = Math.max(2, iw * 0.7), y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const kids = [];
  for (let i = 0; i <= 4; i++) {
    const v = (max * i) / 4;
    kids.push(svg("line", { class: "grid-line", x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v) }), svg("text", { x: pad.l - 5, y: y(v) + 3, "text-anchor": "end" }, String(Math.round(v))));
  }
  const step = Math.max(1, Math.ceil(weeks.length / 12));
  weeks.forEach((w, i) => {
    const x = pad.l + iw * i + (iw - bw) / 2;
    kids.push(svg("rect", { class: "cap-bar-av", x, y: y(w.available), width: bw, height: Math.max(0, H - pad.b - y(w.available)), rx: 2 }, svg("title", {}, `Week of ${w.week}: ${n0(w.available)} h available`)),
      svg("rect", { class: w.allocated > w.available + 0.01 ? "cap-bar-over" : "cap-bar-al", x: x + bw * 0.18, y: y(w.allocated), width: bw * 0.64, height: Math.max(0, H - pad.b - y(w.allocated)), rx: 2 }, svg("title", {}, `Week of ${w.week}: ${n0(w.allocated)} h planned`)));
    if (i % step === 0) kids.push(svg("text", { x: x + bw / 2, y: H - 10, "text-anchor": "middle" }, w.week.slice(5)));
  });
  return h("div", {}, svg("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Planned and available hours by week" }, ...kids),
    h("div", { class: "cap-legend" }, h("span", {}, h("i", { class: "cap-sw av" }), "available hours"), h("span", {}, h("i", { class: "cap-sw al" }), "planned hours"), h("span", {}, h("i", { class: "cap-sw over" }), "planned beyond available")));
}

// Priority (up) against relative effort (right); the size of a dot is the planned cost, its colour the status.
function matrix(projects) {
  const live = projects.filter((p) => p.status !== "Cancelled");
  if (!live.length) return h("div", { class: "empty", text: "No projects to plot." });
  const W = 560, H = 360, pad = { l: 44, r: 12, t: 14, b: 40 }, x = (v) => pad.l + ((v - 0.5) / 10) * (W - pad.l - pad.r), y = (v) => pad.t + (1 - (v - 0.5) / 10) * (H - pad.t - pad.b);
  const maxCost = Math.max(1, ...live.map((p) => p.plannedCost)), seen = {};
  const kids = [svg("rect", { class: "cap-quad", x: pad.l, y: pad.t, width: (W - pad.l - pad.r) / 2, height: (H - pad.t - pad.b) / 2 }),
    svg("text", { x: pad.l + 8, y: pad.t + 16, class: "cap-qlabel" }, "Quick wins"), svg("text", { x: W - pad.r - 8, y: pad.t + 16, class: "cap-qlabel", "text-anchor": "end" }, "Major projects"),
    svg("text", { x: pad.l + 8, y: H - pad.b - 8, class: "cap-qlabel" }, "Fill-ins"), svg("text", { x: W - pad.r - 8, y: H - pad.b - 8, class: "cap-qlabel", "text-anchor": "end" }, "Reconsider"),
    svg("line", { class: "grid-line", x1: x(5.5), x2: x(5.5), y1: pad.t, y2: H - pad.b }), svg("line", { class: "grid-line", x1: pad.l, x2: W - pad.r, y1: y(5.5), y2: y(5.5) }),
    svg("text", { x: (pad.l + W - pad.r) / 2, y: H - 8, "text-anchor": "middle" }, "Relative effort (10 is the most work)"), svg("text", { x: 12, y: H / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${H / 2})` }, "Priority (10 is the most important)")];
  for (let v = 1; v <= 10; v++) kids.push(svg("text", { x: x(v), y: H - pad.b + 14, "text-anchor": "middle" }, String(v)), svg("text", { x: pad.l - 6, y: y(v) + 3, "text-anchor": "end" }, String(v)));
  live.forEach((p) => {
    const k = `${p.effort}/${p.priority}`, j = seen[k] = (seen[k] || 0) + 1, off = (j - 1) * 14;
    kids.push(svg("circle", { class: "cap-dot " + (STATUS_TONE[p.status] || "none"), cx: x(p.effort) + off, cy: y(p.priority) - off * 0.4, r: 6 + 14 * Math.sqrt(p.plannedCost / maxCost) },
      svg("title", {}, `${p.name}: priority ${p.priority}, effort ${p.effort}, ${p.status}, ${usd(p.plannedCost)} planned`)));
  });
  return svg("svg", { class: "chart cap-matrix", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Projects by priority and relative effort" }, ...kids);
}

export async function render(ctx) {
  const root = h("div", {});
  let st, rep = null, ai = null, aiBusy = false, manager = "", group = "all", periodKey = periods()[0][0], custom = [`${new Date().getFullYear()}-01-01`, `${new Date().getFullYear()}-12-31`];
  const range = () => (periodKey === "custom" ? custom : periods().find((p) => p[0] === periodKey)[2]);

  async function load() {
    const loaded = await loadStatus();
    st = loaded.st;
    if (group !== "all" && !st.groups.some((g) => g.id === group)) group = "all";
    const [a, b] = range();
    rep = st.groups.length ? await api.capacity.report(group, a, b, manager) : null;
    ai = null;
    paint();
  }
  const reload = () => load().catch((e) => root.replaceChildren(pageHead("Capacity report", ""), banner("error", e.message)));

  async function askAi(btn, out) {
    if (aiBusy) return;
    aiBusy = true;
    btn.disabled = true;
    out.replaceChildren(h("div", { class: "loading", text: "Reading the plan..." }));
    try {
      const [a, b] = range();
      ai = await api.capacity.post("ai", { group, start: a, end: b });
      out.replaceChildren(aiView(ai));
    } catch (e) { out.replaceChildren(banner("error", e.message)); }
    aiBusy = false;
    btn.disabled = false;
  }
  const aiView = (r) => h("div", {}, h("p", { text: r.summary }), r.forecast ? h("p", {}, h("b", { text: "Forecast. " }), r.forecast) : null,
    r.risks.length ? h("div", {}, h("h4", { text: "Risks" }), h("ul", {}, r.risks.map((x) => h("li", {}, h("b", { text: x.title + ". " }), x.why)))) : null,
    r.recommendations.length ? h("div", {}, h("h4", { text: "Recommendations" }), h("ul", {}, r.recommendations.map((x) => h("li", {}, h("b", { text: x.title + ". " }), x.why)))) : null,
    h("p", { class: "muted", text: `Written by ${r.provider === "demo" ? "the demo model (example only)" : "the AI model"} from the figures above; people are labelled by number. Check it against the plan.` }));

  function paint() {
    const head = pageHead("Capacity report", "Forecasts, cost, effort and availability for the groups you can see.");
    if (!st.groups.length) return root.replaceChildren(head, empty("No resource groups yet.", "Create one in the Capacity planner first."));
    const gsel = select([["all", "All my groups"], ...st.groups.map((g) => [g.id, g.name])], group, { "aria-label": "Resource group" });
    gsel.addEventListener("change", () => { group = gsel.value; if (group !== "all") localStorage.setItem(GROUP_KEY, group); reload(); });
    const psel = select(periods().map((p) => [p[0], p[1]]), periodKey, { "aria-label": "Period" });
    psel.addEventListener("change", () => { periodKey = psel.value; reload(); });
    const msel = select([["", "All managers"], ...rep.managers.map((m) => [m.manager, `${m.manager} (${m.people})`])], manager, { "aria-label": "Manager" });
    msel.addEventListener("change", () => { manager = msel.value; reload(); });
    const bar = h("div", { class: "toolbar" }, field("Group", gsel), field("Manager", msel), field("Period", psel));
    if (periodKey === "custom") {
      const a = date(custom[0], { "aria-label": "From" }), b = date(custom[1], { "aria-label": "To" });
      const go = () => { if (a.value && b.value && b.value >= a.value) { custom = [a.value, b.value]; reload(); } };
      a.addEventListener("change", go);
      b.addEventListener("change", go);
      bar.append(field("From", a), field("To", b));
    }
    const t = rep.totals, multi = rep.groups.length > 1;
    bar.append(h("span", { class: "muted", text: `${fday(rep.period.start)} to ${fday(rep.period.end)}. ${fmt.usd(rep.settings.rate, "USD", 2)} an hour (${usd(rep.settings.annualSalary)} a year, salary only).` }));

    const kpis = h("div", { class: "grid g-kpi" }, kpi("People", String(t.people), `${rep.groups.length} group${rep.groups.length === 1 ? "" : "s"}`), kpi("Hours available", n0(t.available), `capacity worth ${usd(t.capacityCost)}`),
      kpi("Hours planned", n0(t.allocated), `${pct(t.util)} of available`, t.util > 1 ? "bad" : ""), kpi("Hours free", n0(t.free), `${usd(t.freeCost)} not planned on a project`),
      kpi("Planned cost in period", usd(t.plannedCost), "hours planned in the period"), kpi("Total project cost", usd(t.totalProjectCost), "all hours allocated, whole project"),
      kpi("Open projects", String(t.open), `${t.projects} in total`), kpi("Projects at risk", String(t.atRisk), "late, forecast late or under-staffed", t.atRisk ? "bad" : ""),
      kpi("Healthy allocation", `${t.healthyPeople} of ${t.people}`, `planned ${rep.thresholds.healthyFrom}% to ${rep.thresholds.highFrom - 1}% of available hours`, "healthy"),
      kpi("Under-used", String(t.underPeople), `planned under ${rep.thresholds.under}%`, t.underPeople ? "under" : ""), kpi("Over-allocated", String(t.highPeople), `planned ${rep.thresholds.highFrom}% or more`, t.highPeople ? "high" : ""));

    const aiOut = h("div", {});
    if (ai) aiOut.append(aiView(ai));
    const aiBtn = h("button", { class: "btn primary", type: "button" }, icon("sun"), "Write a summary with AI");
    aiBtn.addEventListener("click", () => askAi(aiBtn, aiOut));
    const insights = card("Insights", "worked out from the plan", rep.insights.length ? h("div", { class: "scroll-y tall" }, rep.insights.map((i) => h("div", { class: "banner " + (i.level === "risk" ? "insight-bad" : i.level === "warn" ? "insight-warn" : "insight-info") },
      pill(...(LEVEL[i.level] || [i.level, ""])), h("div", {}, h("b", { text: i.title }), h("div", { class: "muted", text: i.detail }))))) : h("div", { class: "empty", text: "Nothing to flag." }),
      st.ai ? h("div", { class: "toolbar", style: { marginTop: "10px" } }, aiBtn, h("span", { class: "muted", text: "Reads the same figures and writes a short management summary." })) : h("div", { class: "muted", text: "AI summaries are off. The findings above need no AI." }), aiOut);

    const byCost = [...rep.projects].filter((p) => p.plannedCost > 0).sort((a, b) => b.plannedCost - a.plannedCost).slice(0, 12).map((p) => ({ label: multi ? `${p.group}: ${p.name}` : p.name, value: p.plannedCost }));
    const projectsTable = dataTable({ rows: rep.projects, csvName: "capacity-projects-report", pageSize: 25, filters: [{ key: "status", label: "Status" }, { key: "manager", label: "Manager" }, ...(multi ? [{ key: "group", label: "Group" }] : [])], searchText: (p) => `${p.name} ${p.group} ${p.manager}`, columns: [
      ...(multi ? [{ key: "group", label: "Group" }] : []), { key: "name", label: "Project" }, { key: "manager", label: "Manager", render: (p) => p.manager || "-" }, { key: "status", label: "Status", render: (p) => pill(p.status, STATUS_TONE[p.status]) },
      { key: "priority", label: "Priority", num: true }, { key: "effort", label: "Effort", num: true },
      { key: "target", label: "Target", render: (p) => (p.target ? fday(p.target) : "-") }, { key: "estimateHours", label: "Estimate (h)", num: true, render: (p) => (p.estimateHours ? n0(p.estimateHours) : "-") },
      { key: "plannedHours", label: "Allocated (h)", num: true, render: (p) => n0(p.plannedHours) }, { key: "plannedCost", label: "Total cost", num: true, render: (p) => usd(p.plannedCost) },
      { key: "periodCost", label: "Cost in period", num: true, render: (p) => usd(p.periodCost) },
      { key: "forecastFinish", label: "Forecast finish", render: (p) => (p.forecastFinish ? fday(p.forecastFinish) : p.estimateHours ? "not enough hours" : "no estimate") },
      { key: "varianceDays", label: "Against target", num: true, render: (p) => (p.varianceDays == null ? "-" : p.varianceDays > 0 ? pill(`${p.varianceDays} d late`, p.varianceDays > 14 ? "risk" : "warn") : pill(p.varianceDays === 0 ? "on target" : `${-p.varianceDays} d early`, "ok")) },
      { key: "flags", label: "Check", sort: (p) => p.flags.length, csv: (p) => p.flags.map((f) => FLAG[f] || f).join("; "), render: (p) => (p.flags.length ? h("span", {}, p.flags.map((f) => pill(FLAG[f] || f, "warn"))) : "") }] });
    const peopleTable = dataTable({ rows: rep.people, csvName: "capacity-people-report", pageSize: 25, filters: [{ key: "manager", label: "Manager" }], searchText: (p) => `${p.name} ${p.group} ${p.manager} ${p.projects.join(" ")}`, columns: [
      ...(multi ? [{ key: "group", label: "Group" }] : []), { key: "name", label: "Person", render: (p) => h("div", {}, h("b", { text: p.name }), h("div", { class: "muted", text: p.title })) },
      { key: "manager", label: "Manager", render: (p) => (p.manager === NO_MANAGER ? h("span", { class: "muted", text: "-", title: NO_MANAGER }) : p.manager) },
      { key: "available", label: "Available (h)", num: true, render: (p) => n0(p.available) }, { key: "allocated", label: "Planned (h)", num: true, render: (p) => n0(p.allocated) },
      { key: "free", label: "Free (h)", num: true, render: (p) => n0(p.free) }, { key: "over", label: "Over (h)", num: true, render: (p) => (p.over >= 1 ? pill(n0(p.over), "risk") : "-") },
      { key: "util", label: "Planned share", num: true, csv: (p) => pct(p.util), render: (p) => healthPill(p.health, p.util) }, { key: "offDays", label: "Days off", num: true },
      { key: "firstFreeWeek", label: "Next free week", render: (p) => (p.firstFreeWeek ? fday(p.firstFreeWeek) : "-") }, { key: "projects", label: "Projects", csv: (p) => p.projects.join("; "), sort: (p) => p.projects.length, render: (p) => p.projects.join(", ") || "-" }] });
    const managersTable = rep.managers.length ? card("Teams by manager", "from the directory; planned share is hours planned over hours available", dataTable({ rows: rep.managers, csvName: "capacity-managers-report", pageSize: 20, columns: [
      { key: "manager", label: "Manager", render: (m) => (m.manager === NO_MANAGER ? h("span", { class: "muted", text: NO_MANAGER }) : h("b", { text: m.manager })) }, { key: "people", label: "People", num: true },
      { key: "available", label: "Available (h)", num: true, render: (m) => n0(m.available) }, { key: "allocated", label: "Planned (h)", num: true, render: (m) => n0(m.allocated) }, { key: "free", label: "Free (h)", num: true, render: (m) => n0(m.free) },
      { key: "util", label: "Planned share", num: true, csv: (m) => pct(m.util), render: (m) => healthPill(m.health, m.util) },
      { key: "under", label: "Under-used", num: true }, { key: "low", label: "Below target", num: true }, { key: "healthy", label: "Healthy", num: true }, { key: "high", label: "Over-allocated", num: true }, { key: "projects", label: "Projects", num: true },
      { key: "view", label: "", csv: () => "", render: (m) => h("button", { class: "btn sm", type: "button", onclick: () => { manager = m.manager === manager ? "" : m.manager; reload(); } }, m.manager === manager ? "Show everyone" : "View this team") }] }), healthLegend(rep.thresholds)) : null;
    const groupsTable = multi ? card("By group", "", dataTable({ rows: rep.groups, csvName: "capacity-groups-report", pageSize: 20, columns: [{ key: "name", label: "Group" }, { key: "people", label: "People", num: true }, { key: "projects", label: "Projects", num: true },
      { key: "available", label: "Available (h)", num: true, render: (g) => n0(g.available) }, { key: "allocated", label: "Planned (h)", num: true, render: (g) => n0(g.allocated) }, { key: "free", label: "Free (h)", num: true, render: (g) => n0(g.free) },
      { key: "plannedCost", label: "Planned cost", num: true, render: (g) => usd(g.plannedCost) }] })) : null;

    fill(root, head, bar, manager ? banner("info", `Showing only the people who report to ${manager}: their hours, cost, findings and the projects they are assigned to. Choose All managers to see everyone.`) : null, kpis, h("div", { class: "grid g-2", style: { marginTop: "14px", alignItems: "start" } }, insights, card("Planned against available hours", "by week", weeklyChart(rep.weeks))),
      h("div", { class: "grid g-2", style: { marginTop: "14px", alignItems: "start" } }, card("Priority and effort", "size is planned cost", matrix(rep.projects)), card("Where the money goes", "top projects, all allocated hours", barList(byCost, { format: usd, warm: true }))),
      managersTable ? h("div", { class: "section" }, managersTable) : null,
      groupsTable ? h("div", { class: "section" }, groupsTable) : null,
      h("div", { class: "section" }, h("h2", { text: "Projects: cost, effort and forecast" }), h("p", { class: "muted", text: "The forecast is the day the hours allocated to a project add up to its estimate. It needs an estimate and allocations." }), projectsTable),
      h("div", { class: "section" }, h("h2", { text: "People: availability" }), peopleTable, healthLegend(rep.thresholds)));
  }

  await reload();
  return root;
}
