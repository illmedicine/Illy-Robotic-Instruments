import { hashNow, go as routeGo, replaceRoute } from "../route.js";
import { h, icon, fmt, pill } from "../dom.js";
import { api } from "../api.js";
import { dataTable, openDrawer } from "../ui.js";
import { pageHead } from "./common.js";
import { field, num, text, date, select, kpi, empty, fill } from "./widgets.js";

// Microsoft 365 > Plan > Capacity planner. A team lead keeps resource groups (like boards): people found in the company directory, their time off, projects with scores,
// and who works on what, hours a week. Every hour costs the salary assumption shown on the page. The server checks the person's access to each group on every call.

export const GROUP_KEY = "ppm.capacity.group";
export const STATUS_TONE = { "Not started": "", "In progress": "info", "On hold": "warn", "At risk": "risk", Completed: "ok", Cancelled: "" };
const PRIORITY_WORD = { 10: "Critical", 9: "Very high", 8: "High", 7: "High", 6: "Medium", 5: "Medium", 4: "Low", 3: "Low", 2: "Very low", 1: "Minimal" };
const EFFORT_WORD = { 1: "Tiny", 2: "Very small", 3: "Small", 4: "Small to medium", 5: "Medium", 6: "Medium to large", 7: "Large", 8: "Very large", 9: "Huge", 10: "Massive" };
const PRIORITY = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => [String(n), `${n} - ${PRIORITY_WORD[n]}`]);
const EFFORT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [String(n), `${n} - ${EFFORT_WORD[n]}`]);
const closeDrawer = () => document.querySelector(".scrim")?.click();
const n0 = (v) => (v == null ? "-" : fmt.n(Math.round(v * 10) / 10));
export const usd = (v) => fmt.usd(v);
export const NO_MANAGER = "No manager recorded";
// How a person's plan sits against their available hours: under 50% is under-used (dark red), 75 to 95% is healthy (orange), 96% and over is over-allocated (green). The bands come from the server.
export const HEALTH = { under: "Under-used", low: "Below target", ok: "Healthy", high: "Over-allocated", off: "Off" };
const BANDS = { under: 50, healthyFrom: 75, highFrom: 96 };
export function healthOf(allocated, available, th = BANDS) {
  if (available <= 0) return allocated > 0 ? "high" : "off";
  const pct = Math.floor((allocated / available) * 100 + 0.5);
  return pct < th.under ? "under" : pct < th.healthyFrom ? "low" : pct < th.highFrom ? "ok" : "high";
}
export const healthPill = (health, util) => h("span", { class: "cap-pill " + health, title: HEALTH[health], text: health === "off" ? "-" : `${Math.round(util * 100)}%` });
export function healthLegend(th = BANDS) {
  const items = [["under", `under ${th.under}%: under-used`], ["low", `${th.under} to ${th.healthyFrom - 1}%`], ["ok", `${th.healthyFrom} to ${th.highFrom - 1}%: healthy`], ["high", `${th.highFrom}% and over: over-allocated`], ["off", "off all week"]];
  return h("div", { class: "cap-legend" }, items.map(([k, l]) => h("span", {}, h("i", { class: "cap-hcell " + k }), l)));
}

// ---- dates (local calendar days, written as YYYY-MM-DD)
export const toIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromIso = (s) => new Date(`${s}T00:00:00`);
export const mondayOf = (d) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const workdaysBetween = (a, b) => { let c = 0; for (let d = new Date(a); d <= b; d = addDays(d, 1)) if (d.getDay() % 6 !== 0) c++; return c; };
export const fday = (s) => (s ? fromIso(s).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "-");
const shortDay = (s) => fromIso(s).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const dueText = (days) => (days == null ? "" : days < 0 ? `${-days} d past` : days === 0 ? "today" : `in ${days} d`);

export function banner(kind, msg) {
  return h("div", { class: "banner " + kind }, icon(kind === "error" || kind === "demo" ? "alert" : "check"), msg);
}

// A search box over the company directory (the same one used to give people roles). Picking a result calls onPick(person).
export function peopleSearch(onPick, placeholder = "Search by name or company address") {
  const q = h("input", { class: "input", type: "search", placeholder, "aria-label": placeholder, autocomplete: "off" });
  const out = h("div", { class: "scroll-y" });
  let timer = null, seq = 0;
  q.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const t = q.value.trim(), mine = ++seq;
      if (t.length < 2) return out.replaceChildren();
      out.replaceChildren(h("div", { class: "loading", text: "Searching..." }));
      try {
        const found = await api.capacity.people(t);
        if (mine !== seq) return;
        out.replaceChildren(found.length ? h("table", { class: "dt wrap" }, h("tbody", {}, found.map((p) => {
          const pick = h("button", { class: "btn sm primary", type: "button", "aria-label": `Add ${p.name}` }, "Add");
          pick.addEventListener("click", async () => { pick.disabled = true; try { await onPick(p); q.value = ""; out.replaceChildren(); } catch (e) { out.prepend(banner("error", e.message)); pick.disabled = false; } });
          return h("tr", {}, h("td", {}, h("b", { text: p.name }), h("div", { class: "muted", text: [p.title, p.dept].filter(Boolean).join(", ") || p.upn })), h("td", {}, pick));
        }))) : h("div", { class: "empty", text: "Nobody found. Only enabled company people in the directory can be added." }));
      } catch (e) { out.replaceChildren(banner("error", e.message)); }
    }, 250);
  });
  return h("div", {}, q, out);
}

// A list of directory people with remove buttons and a search box (group leads and viewers).
function peopleList(list, label) {
  const box = h("div", {});
  const paint = () => box.replaceChildren(
    list.length ? h("div", { class: "actions" }, list.map((m, i) => h("span", { class: "pill info" }, m.name || m.upn, " ",
      h("button", { type: "button", class: "btn sm", "aria-label": `Remove ${m.name || m.upn}`, onclick: () => { list.splice(i, 1); paint(); } }, "x")))) : h("div", { class: "muted", text: "Nobody yet." }),
    peopleSearch((p) => { if (!list.some((m) => m.upn === p.upn)) list.push({ upn: p.upn, name: p.name }); paint(); }, `Search to add ${label}`));
  paint();
  return box;
}

export async function loadStatus() {
  const st = await api.capacity.status();
  let gid = localStorage.getItem(GROUP_KEY) || "";
  if (!st.groups.some((g) => g.id === gid)) gid = st.groups[0]?.id || "";
  return { st, gid };
}

export async function render(ctx) {
  const root = h("div", {});
  let st, gid, view = null, tab = hashNow().split("/")[1] || "projects";
  const TABS = [["projects", "Projects"], ["people", "People"], ["timeoff", "Time off"], ["workload", "Workload"]];
  if (!TABS.some(([k]) => k === tab)) tab = "projects";
  let year = new Date().getFullYear();
  let notice = "";
  let byManager = false;

  async function load() {
    ({ st, gid } = await loadStatus());
    view = gid ? await api.capacity.group(gid) : null;
    paint();
  }
  const reload = () => load().catch((e) => root.replaceChildren(pageHead("Capacity planner", ""), banner("error", e.message)));
  const canEdit = () => view && view.group.role !== "viewer";
  const rateNote = () => `Assumes ${usd(st.annualSalary)} a year per person and ${st.hoursPerWeek} working hours a week: ${fmt.usd(st.rate, "USD", 2)} an hour, salary only.`;
  const call = async (path, body) => { try { const r = await api.capacity.post(path, body); closeDrawer(); await reload(); return r; } catch (e) { throw e; } };
  const errBox = () => h("div", {});
  const show = (box, e) => box.replaceChildren(banner("error", e.message));

  // ---- groups
  function groupDrawer(g) {
    const name = text(g?.name || "", { maxlength: "120", "aria-label": "Group name" });
    const desc = h("textarea", { class: "input", rows: "2", maxlength: "600", "aria-label": "Description" });
    desc.value = g?.description || "";
    const leads = (g?.leads || []).map((m) => ({ upn: m.upn, name: m.name })), viewers = (g?.viewers || []).map((m) => ({ upn: m.upn, name: m.name }));
    const box = errBox();
    const save = h("button", { class: "btn primary", type: "button" }, icon("check"), g ? "Save" : "Create group");
    save.addEventListener("click", async () => {
      save.disabled = true;
      try {
        const out = await api.capacity.post("groups", { ...(g ? { id: g.id } : {}), name: name.value, description: desc.value, leads, viewers });
        localStorage.setItem(GROUP_KEY, out.id);
        const n = out.access?.listed || 0;
        notice = n ? `${n} ${n === 1 ? "person was" : "people were"} listed as ${n === 1 ? "a User" : "Users"} so they can sign in, and the server is being told to allow their Windows sign-in. Leads and viewers see only the groups they are named on.` : "";
        closeDrawer();
        await reload();
      } catch (e) { show(box, e); save.disabled = false; }
    });
    const actions = g?.role === "viewer" ? [] : [save];
    if (g && g.role !== "viewer") {
      actions.push(h("button", { class: "btn", type: "button", onclick: async () => {
        if (!confirm(`Delete the group "${g.name}" with all its people, time off, projects and allocations? This cannot be undone.`)) return;
        try { await api.capacity.post(`groups/${g.id}/delete`); localStorage.removeItem(GROUP_KEY); closeDrawer(); await reload(); } catch (e) { show(box, e); }
      } }, "Delete group"));
    }
    openDrawer(g ? `Settings for ${g.name}` : "New resource group", [], actions, h("div", {},
      h("p", { class: "muted", text: "A resource group is one team's board: its own people, projects and capacity. A lead can have several." }),
      field("Group name", name), field("Description", desc),
      h("h3", { text: "Leads" }), h("p", { class: "muted", text: "Can change everything in this group." }), peopleList(leads, "a lead"),
      h("h3", { text: "Viewers" }), h("p", { class: "muted", text: "Can see the group and its report but not change it, for example management." }), peopleList(viewers, "a viewer"), box));
  }

  // ---- projects
  function projectDrawer(p) {
    const f = { name: text(p?.name || "", { maxlength: "140", "aria-label": "Project name" }), manager: text(p?.manager || "", { maxlength: "120", "aria-label": "Manager", placeholder: "optional" }), desc: h("textarea", { class: "input", rows: "3", maxlength: "1000", "aria-label": "Description" }),
      status: select(st.statuses.map((s) => [s, s]), p?.status || "Not started"), priority: select(PRIORITY, String(p?.priority || 5)), effort: select(EFFORT, String(p?.effort || 5)),
      start: date(p?.start || toIso(new Date())), target: date(p?.target || ""), est: num(p?.estimateHours || "", { min: "0", step: "1", placeholder: "optional" }) };
    f.desc.value = p?.description || "";
    const box = errBox();
    const wide = (x) => (x.classList.add("wide"), x);
    const save = h("button", { class: "btn primary", type: "button" }, icon("check"), "Save");
    save.addEventListener("click", async () => {
      save.disabled = true;
      try { await call("projects", { ...(p ? { id: p.id } : {}), groupId: gid, name: f.name.value, manager: f.manager.value, description: f.desc.value, status: f.status.value, priority: Number(f.priority.value), effort: Number(f.effort.value), start: f.start.value, target: f.target.value, estimateHours: f.est.value }); } catch (e) { show(box, e); save.disabled = false; }
    });
    const actions = [save];
    if (p) actions.push(h("button", { class: "btn", type: "button", onclick: async () => {
      if (!confirm(`Delete "${p.name}" and its allocations?`)) return;
      try { await call(`projects/${p.id}/delete`); } catch (e) { show(box, e); }
    } }, "Delete"));
    openDrawer(p ? `Edit ${p.name}` : "Add a project", [], actions, h("div", {},
      h("div", { class: "cm-form" }, wide(field("Project name", f.name)), field("Manager", f.manager), wide(field("Description", f.desc)), field("Status", f.status), field("Priority score", f.priority, "10 is the most important"), field("Relative effort score", f.effort, "10 is the most work"),
        field("Start date", f.start), field("Target completion date", f.target), field("Hours estimate", f.est, "Total hours the work should take. Lets the report forecast the finish.")), box));
  }

  function allocationDrawer(a, project) {
    const people = view.people;
    if (!people.length) return void alert("Add people to the group first (People tab).");
    const proj = view.projects.find((x) => x.id === (a?.projectId || project?.id)) || view.projects[0];
    const f = { project: select(view.projects.map((x) => [x.id, x.name]), proj.id), person: select(people.map((x) => [x.id, x.name]), a?.personId || people[0].id),
      hpw: num(a?.hoursPerWeek ?? 20, { min: "0.5", max: "80", step: "0.5" }), start: date(a?.start || proj.start || toIso(new Date())), end: date(a?.end || proj.target || toIso(addDays(new Date(), 28))), note: text(a?.note || "", { maxlength: "200" }) };
    const box = errBox(), prev = h("div", { class: "card" });
    let timer = null, seq = 0;
    const body = () => ({ ...(a ? { id: a.id } : {}), groupId: gid, projectId: f.project.value, personId: f.person.value, hoursPerWeek: f.hpw.value, start: f.start.value, end: f.end.value, note: f.note.value });
    async function refresh() {
      const mine = ++seq;
      if (!f.start.value || !f.end.value || !f.hpw.value) return prev.replaceChildren(h("div", { class: "muted", text: "Choose dates and hours to see the cost." }));
      try {
        const r = await api.capacity.post("allocations/preview", body()).catch((e) => ({ error: e.message }));
        if (mine !== seq) return;
        if (r.error) return prev.replaceChildren(h("div", { class: "muted", text: r.error }));
        fill(prev, h("div", { class: "grid g-kpi" }, kpi("Hours planned", n0(r.hours), `${r.workdays} working days, ${r.offDays} off`), kpi("Cost", usd(r.cost), `at ${fmt.usd(r.rate, "USD", 2)} an hour`),
          kpi("Free after this", n0(r.freeAfter), `of ${n0(r.available)} available, ${n0(r.alreadyAllocated)} already planned`, r.freeAfter < 0 ? "bad" : "")),
          r.weeksOverbooked ? banner("demo", `${r.weeksOverbooked} week${r.weeksOverbooked === 1 ? "" : "s"} would be planned beyond this person's available hours.`) : null);
      } catch (e) { prev.replaceChildren(h("div", { class: "muted", text: e.message })); }
    }
    const again = () => { clearTimeout(timer); timer = setTimeout(refresh, 200); };
    [f.project, f.person, f.hpw, f.start, f.end].forEach((x) => { x.addEventListener("input", again); x.addEventListener("change", again); });
    f.start.addEventListener("change", () => { if (f.end.value && f.end.value < f.start.value) f.end.value = f.start.value; again(); });
    refresh();
    const save = h("button", { class: "btn primary", type: "button" }, icon("check"), "Save");
    save.addEventListener("click", async () => { save.disabled = true; try { await call("allocations", body()); } catch (e) { show(box, e); save.disabled = false; } });
    const actions = [save];
    if (a) actions.push(h("button", { class: "btn", type: "button", onclick: async () => { try { await call(`allocations/${a.id}/delete`); } catch (e) { show(box, e); } } }, "Remove"));
    const chips = h("div", { class: "actions" }, [8, 16, 20, 24, 32, 40].map((x) => h("button", { class: "btn sm", type: "button", onclick: () => { f.hpw.value = String(x); again(); } }, `${x} h`)));
    openDrawer(a ? "Edit allocation" : "Assign someone to a project", [], actions, h("div", {},
      h("div", { class: "cm-form" }, field("Project", f.project), field("Person", f.person), field("Hours a week", f.hpw), field("Quick pick", chips), field("From", f.start), field("To", f.end), (() => { const x = field("Note", f.note); x.classList.add("wide"); return x; })()),
      prev, h("p", { class: "muted", text: "Hours are spread over Monday to Friday and skip the person's time off." }), box));
  }

  function projectsTab() {
    const rows = view.projects;
    const assign = (p) => allocationDrawer(null, p);
    return h("div", {}, canEdit() ? h("div", { class: "toolbar" }, h("button", { class: "btn primary", type: "button", onclick: () => projectDrawer(null) }, icon("check"), "Add project")) : null,
      rows.length ? dataTable({ rows, csvName: "capacity-projects", filters: [{ key: "status", label: "Status" }, { key: "manager", label: "Manager" }], searchText: (p) => `${p.name} ${p.description} ${p.manager}`, columns: [
        { key: "name", label: "Project", render: (p) => h("div", {}, h("b", { text: p.name }), p.description ? h("div", { class: "muted", text: p.description.slice(0, 90) }) : null) },
        { key: "manager", label: "Manager", render: (p) => p.manager || "-" },
        { key: "status", label: "Status", render: (p) => pill(p.status, STATUS_TONE[p.status]) },
        { key: "priority", label: "Priority", num: true, render: (p) => h("span", { title: PRIORITY_WORD[p.priority], text: String(p.priority) }) },
        { key: "effort", label: "Effort", num: true, render: (p) => h("span", { title: EFFORT_WORD[p.effort], text: String(p.effort) }) },
        { key: "target", label: "Target", render: (p) => (p.target ? h("span", {}, fday(p.target), " ", h("span", { class: "muted", text: dueText(p.daysToTarget) })) : "-") },
        { key: "plannedHours", label: "Allocated / estimate (h)", num: true, render: (p) => `${n0(p.plannedHours)} / ${p.estimateHours ? n0(p.estimateHours) : "-"}` },
        { key: "plannedCost", label: "Cost", num: true, render: (p) => usd(p.plannedCost) },
        { key: "people", label: "People", num: true },
        { key: "flags", label: "Check", sort: (p) => p.flags.length, csv: (p) => p.flags.join("; "), render: (p) => (p.flags.length ? h("div", { class: "actions", style: { marginTop: "0" } }, p.flags.map((x) => pill(FLAG[x] || x, "warn"))) : "") },
        { key: "id", label: "", csv: () => "", render: (p) => (canEdit() ? h("div", { class: "actions" }, h("button", { class: "btn sm", type: "button", onclick: () => assign(p) }, "Assign"), h("button", { class: "btn sm", type: "button", onclick: () => projectDrawer(p) }, "Edit")) : null) },
      ] }) : empty("No projects yet.", canEdit() ? "Add one, then assign people to it." : ""),
      view.allocations.length ? h("div", { class: "section" }, h("h2", { text: "Who is assigned" }), dataTable({ rows: view.allocations, csvName: "capacity-allocations", pageSize: 50, columns: [
        { key: "project", label: "Project" }, { key: "person", label: "Person" }, { key: "hoursPerWeek", label: "Hours a week", num: true },
        { key: "start", label: "From", render: (a) => fday(a.start) }, { key: "end", label: "To", render: (a) => fday(a.end) },
        { key: "hours", label: "Hours planned", num: true, render: (a) => n0(a.hours) }, { key: "cost", label: "Cost", num: true, csv: (a) => Math.round(a.hours * st.rate), sort: (a) => a.hours, render: (a) => usd(a.hours * st.rate) },
        { key: "id", label: "", csv: () => "", render: (a) => (canEdit() ? h("button", { class: "btn sm", type: "button", onclick: () => allocationDrawer(a) }, "Edit") : null) }] })) : null);
  }

  // ---- people
  const offDaysIn = (pid, y) => view.timeOff.filter((t) => t.personId === pid).reduce((s, t) => s + workdaysBetween(new Date(Math.max(fromIso(t.start), new Date(y, 0, 1))), new Date(Math.min(fromIso(t.end), new Date(y, 11, 31)))), 0);
  function peopleTab() {
    const add = canEdit() ? h("div", { class: "card" }, h("h3", { text: "Add a person" }), h("p", { class: "muted", text: "Search the company directory. Each person starts with the standard working week; change it for part-time." }),
      peopleSearch(async (p) => { await api.capacity.post("people", { groupId: gid, upn: p.upn }); await reload(); })) : null;
    return h("div", {}, add, view.people.length ? h("div", {}, dataTable({ rows: view.people, csvName: "capacity-people", pageSize: 50, filters: [{ key: "manager", label: "Manager" }], searchText: (p) => `${p.name} ${p.manager} ${p.title} ${(p.projects || []).join(" ")}`, columns: [
      { key: "name", label: "Person", render: (p) => h("div", {}, h("b", { text: p.name }), h("div", { class: "muted", text: [p.title, p.dept].filter(Boolean).join(", ") })) },
      { key: "manager", label: "Manager", render: (p) => (p.manager === NO_MANAGER ? h("span", { class: "muted", text: "-", title: NO_MANAGER }) : p.manager) },
      { key: "hoursPerWeek", label: "Hours a week", num: true, render: (p) => {
        if (!canEdit()) return String(p.hoursPerWeek);
        const i = num(p.hoursPerWeek, { min: "1", max: "80", step: "0.5", "aria-label": `Hours a week for ${p.name}` });
        i.style.width = "80px";
        i.addEventListener("change", async () => { try { await api.capacity.post("people", { groupId: gid, id: p.id, hoursPerWeek: i.value }); await reload(); } catch (e) { alert(e.message); } });
        return i;
      } },
      { key: "off", label: `Days off ${year}`, num: true, sort: (p) => offDaysIn(p.id, year), render: (p) => String(offDaysIn(p.id, year)) },
      { key: "util", label: "Planned, next 26 weeks", num: true, csv: (p) => `${Math.round(p.util * 100)}%`, render: (p) => healthPill(p.health, p.util) },
      { key: "projects", label: "Assigned to", sort: (p) => p.projects.length, csv: (p) => p.projects.join("; "), render: (p) => (p.projects.length ? p.projects.join(", ") : h("span", { class: "muted", text: "no project" })) },
      { key: "free", label: "Free hours", num: true, render: (p) => n0(p.free) },
      { key: "firstFreeWeek", label: "Next free week", render: (p) => (p.firstFreeWeek ? shortDay(p.firstFreeWeek) : "-") },
      { key: "id", label: "", csv: () => "", render: (p) => (canEdit() ? h("div", { class: "actions" }, h("button", { class: "btn sm", type: "button", onclick: () => offDrawer(null, p.id) }, "Add time off"),
        h("button", { class: "btn sm", type: "button", onclick: async () => { if (confirm(`Remove ${p.name} from this group? Their time off and allocations here are removed too.`)) { try { await api.capacity.post(`people/${p.id}/delete`); await reload(); } catch (e) { alert(e.message); } } } }, "Remove")) : null) },
    ] }), healthLegend(st.thresholds)) : empty("Nobody in this group yet.", canEdit() ? "Search the directory above to add people." : ""));
  }

  // ---- time off
  function offDrawer(t, personId) {
    if (!view.people.length) return void alert("Add people to the group first (People tab).");
    const f = { person: select(view.people.map((x) => [x.id, x.name]), t?.personId || personId || view.people[0].id), kind: select(st.offKinds.map((k) => [k, k]), t?.kind || "Vacation"),
      start: date(t?.start || toIso(new Date())), end: date(t?.end || t?.start || toIso(new Date())), note: text(t?.note || "", { maxlength: "200" }) };
    const info = h("div", { class: "muted" }), box = errBox();
    const days = () => { if (!f.start.value || !f.end.value || f.end.value < f.start.value) return info.replaceChildren("Choose the first and last day."); const d = workdaysBetween(fromIso(f.start.value), fromIso(f.end.value)); info.replaceChildren(`${d} working day${d === 1 ? "" : "s"} (weekends are not counted).`); };
    f.start.addEventListener("change", () => { if (!f.end.value || f.end.value < f.start.value) f.end.value = f.start.value; days(); });
    f.end.addEventListener("change", days);
    days();
    const save = h("button", { class: "btn primary", type: "button" }, icon("check"), "Save");
    save.addEventListener("click", async () => { save.disabled = true; try { await call("timeoff", { ...(t ? { id: t.id } : {}), groupId: gid, personId: f.person.value, kind: f.kind.value, start: f.start.value, end: f.end.value, note: f.note.value }); } catch (e) { show(box, e); save.disabled = false; } });
    const actions = [save];
    if (t) actions.push(h("button", { class: "btn", type: "button", onclick: async () => { try { await call(`timeoff/${t.id}/delete`); } catch (e) { show(box, e); } } }, "Remove"));
    openDrawer(t ? "Edit time off" : "Add time off", [], actions, h("div", {}, h("div", { class: "cm-form" }, field("Person", f.person), field("Type", f.kind), field("First day", f.start), field("Last day", f.end), (() => { const x = field("Note", f.note); x.classList.add("wide"); return x; })()), info, box));
  }

  function yearStrip(p) {
    const first = mondayOf(new Date(year, 0, 1)), weeks = 53, cells = Array(weeks).fill(0), tip = Array.from({ length: weeks }, () => []);
    for (const t of view.timeOff.filter((x) => x.personId === p.id)) {
      for (let d = fromIso(t.start); d <= fromIso(t.end); d = addDays(d, 1)) {
        if (d.getFullYear() !== year || d.getDay() % 6 === 0) continue;
        const w = Math.floor((mondayOf(d) - first) / (7 * 864e5));
        if (w >= 0 && w < weeks) { cells[w]++; if (!tip[w].includes(t.kind)) tip[w].push(t.kind); }
      }
    }
    return h("div", { class: "cap-strip", role: "img", "aria-label": `Time off for ${p.name} in ${year}` }, cells.map((c, i) =>
      h("span", { class: "cap-cell " + (c ? "off l" + Math.min(c, 5) : ""), title: `Week of ${shortDay(toIso(addDays(first, i * 7)))}: ${c ? `${c} day${c === 1 ? "" : "s"} off (${tip[i].join(", ")})` : "working"}` })));
  }
  function timeOffTab() {
    const years = [...new Set([new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1, year, ...view.timeOff.map((t) => Number(t.start.slice(0, 4)))])].sort();
    const ysel = select(years.map((y) => [String(y), String(y)]), String(year), { "aria-label": "Calendar year" });
    ysel.addEventListener("change", () => { year = Number(ysel.value); paint(); });
    const rows = view.timeOff.filter((t) => t.start.slice(0, 4) === String(year) || t.end.slice(0, 4) === String(year));
    return h("div", {}, h("div", { class: "toolbar" }, h("label", { class: "field" }, h("span", { class: "muted", text: "Calendar year" }), ysel), canEdit() ? h("button", { class: "btn primary", type: "button", onclick: () => offDrawer(null) }, icon("check"), "Add time off") : null,
      h("span", { class: "muted", text: "Each person has the standard week unless days off are entered. Keep this up to date and the availability is right." })),
      view.people.length ? h("div", { class: "card" }, h("h3", { text: `Time off in ${year}`, }, h("span", { class: "sub", text: "one square per week; darker means more days off" })),
        h("div", { class: "cap-months" }, ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m) => h("span", { text: m }))),
        view.people.map((p) => h("div", { class: "cap-rowline" }, h("div", { class: "cap-name", title: p.name, text: p.name }), yearStrip(p), h("div", { class: "cap-total", text: `${offDaysIn(p.id, year)} d` })))) : empty("Add people to the group first.", ""),
      rows.length ? h("div", { class: "section" }, h("h2", { text: "Entries" }), dataTable({ rows, csvName: `capacity-time-off-${year}`, pageSize: 50, filters: [{ key: "kind", label: "Type" }], columns: [
        { key: "person", label: "Person" }, { key: "kind", label: "Type" }, { key: "start", label: "From", render: (t) => fday(t.start) }, { key: "end", label: "To", render: (t) => fday(t.end) },
        { key: "days", label: "Working days", num: true }, { key: "note", label: "Note" }, { key: "id", label: "", csv: () => "", render: (t) => (canEdit() ? h("button", { class: "btn sm", type: "button", onclick: () => offDrawer(t) }, "Edit") : null) }] })) : null);
  }

  // ---- workload: planned hours against available hours, week by week
  function workloadTab() {
    if (!view.people.length) return empty("Add people to the group to see their workload.", "");
    const weeks = view.weeks, th = st.thresholds, cols = `170px repeat(${weeks.length}, minmax(34px, 1fr))`;
    const cell = (w, label) => {
      const lv = healthOf(w.allocated, w.available, th);
      return h("div", { class: "cap-hcell " + lv, title: `${label}, week of ${shortDay(w.week)}: ${n0(w.allocated)} h planned of ${n0(w.available)} h available${w.available > 0 ? ` (${Math.round((100 * w.allocated) / w.available)}%)` : ""}` }, lv === "off" ? "off" : String(Math.round(w.allocated)));
    };
    const people = byManager ? [...view.people].sort((a, b) => a.manager.localeCompare(b.manager) || a.name.localeCompare(b.name)) : view.people;
    const rows = [];
    let current = null;
    for (const p of people) {
      if (byManager && p.manager !== current) {
        current = p.manager;
        const team = people.filter((x) => x.manager === current), av = team.reduce((s, x) => s + x.available, 0), al = team.reduce((s, x) => s + x.allocated, 0);
        rows.push(h("div", { class: "cap-mgr" }, h("b", { text: current === NO_MANAGER ? NO_MANAGER : `Manager: ${current}` }), ` \u00b7 ${team.length} ${team.length === 1 ? "person" : "people"} \u00b7 planned `, healthPill(healthOf(al, av, th), av ? al / av : 0)));
      }
      rows.push(h("div", { class: "cap-name", title: p.manager && p.manager !== NO_MANAGER ? `${p.name} (manager: ${p.manager})` : p.name, text: p.name }), (p.weeks || []).map((w) => cell(w, p.name)));
    }
    const grid = h("div", { class: "cap-heat", style: { gridTemplateColumns: cols } }, h("div", {}), weeks.map((w) => h("div", { class: "cap-hhead", text: shortDay(w.week).replace(" ", "\u00a0") })), rows,
      h("div", { class: "cap-name", text: "Team" }), weeks.map((w) => cell(w, "Team")));
    const toggle = h("div", { class: "seg", role: "tablist", style: { marginBottom: "10px" } }, [["person", "By person", false], ["manager", "By manager", true]].map(([k, l, v]) =>
      h("button", { type: "button", role: "tab", text: l, pressed: byManager === v, onclick: () => { byManager = v; paint(); } })));
    return h("div", {}, toggle, h("div", { class: "card" }, h("h3", { text: "Planned hours by week" }, h("span", { class: "sub", text: "the next 26 weeks" })), h("div", { class: "scroll-y tall" }, grid), healthLegend(th)),
      h("p", { class: "muted", text: "The number is hours planned that week; the colour is the share of the person's available hours (time off already taken out). Management's target is the green band." }));
  }

  function paint() {
    const head = pageHead("Capacity planner", "Plan projects and people by group: who is available, what they work on, and what it costs.");
    const bar = h("div", { class: "toolbar" });
    if (st.groups.length) {
      const sel = select(st.groups.map((g) => [g.id, `${g.name}${g.role === "viewer" ? " (view only)" : ""}`]), gid, { "aria-label": "Resource group" });
      sel.addEventListener("change", () => { localStorage.setItem(GROUP_KEY, sel.value); reload(); });
      bar.append(h("label", { class: "field" }, h("span", { class: "muted", text: "Resource group" }), sel));
    }
    bar.append(h("button", { class: "btn primary", type: "button", onclick: () => groupDrawer(null) }, icon("users"), "New group"));
    if (view) bar.append(h("button", { class: "btn", type: "button", onclick: () => groupDrawer(view.group) }, view.group.role === "viewer" ? "Group details" : "Group settings"), h("span", { class: "muted", text: rateNote() }));
    if (!view) return root.replaceChildren(head, bar, empty("No resource groups yet.", "Create one to start planning. A group is one team's board: its own people, projects and capacity."));
    const nav = h("div", { class: "seg", role: "tablist", style: { marginBottom: "12px" } }, TABS.map(([k, l]) => h("button", { type: "button", role: "tab", text: l, pressed: tab === k, onclick: () => { tab = k; replaceRoute(`#capacityplanner/${k}`); paint(); } })));
    const open = view.projects.filter((p) => ["Not started", "In progress", "On hold", "At risk"].includes(p.status));
    const stats = h("div", { class: "grid g-kpi", style: { marginBottom: "14px" } }, kpi("People", String(view.people.length), view.group.description || ""), kpi("Open projects", String(open.length), `${view.projects.length} in total`),
      kpi("Planned next 26 weeks", n0(view.people.reduce((s, p) => s + p.allocated, 0)) + " h", `of ${n0(view.people.reduce((s, p) => s + p.available, 0))} h available`),
      kpi("Free next 26 weeks", n0(view.people.reduce((s, p) => s + p.free, 0)) + " h", usd(view.people.reduce((s, p) => s + p.free, 0) * st.rate) + " of unplanned time"));
    const body = { projects: projectsTab, people: peopleTab, timeoff: timeOffTab, workload: workloadTab }[tab]();
    fill(root, head, bar, notice ? banner("info", notice) : null, view.group.role === "viewer" ? banner("info", "You can view this group but not change it.") : null, stats, nav, body,
      h("p", { class: "muted", text: "Priority score: 10 is the most important. Relative effort score: 10 is the most work. Both are for comparing projects with each other." }));
    notice = "";
  }

  await load().catch((e) => root.replaceChildren(pageHead("Capacity planner", ""), banner("error", e.message)));
  return root;
}

const FLAG = { unstaffed: "Nobody assigned", late: "Past target", "forecast-late": "Forecast late", short: "Under-staffed", "time-off-clash": "Time off clash" };
