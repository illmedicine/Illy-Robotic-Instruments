import { h, icon, fmt, pill } from "../dom.js";
import { api } from "../api.js";
import { barList } from "../charts.js";
import { dataTable } from "../ui.js";
import { pageHead } from "./common.js";

const TONE = { confirmed: "risk", likely: "warn", unverified: "info", "ruled-out": "ok" };
const LABEL = { confirmed: "Confirmed", likely: "Likely", unverified: "Not verified", "ruled-out": "Ruled out" };
const EXAMPLE = "Show me all error logs related to guest accounts, conditional access policy and reauthentication: what is our current policy, how many guests are affected, how often, and who keeps being hit.";
const STATUS = { open: "Open", resolved: "Resolved", routed: "Sent to another team" };
const STATUS_TONE = { open: "warn", resolved: "ok", routed: "info" };

const stat = (l, v, n) => h("div", { class: "statbox" }, h("div", { class: "l", text: l }), h("div", { class: "v", text: v }), h("div", { class: "n", text: n || "" }));
const list = (items, tag = "ul") => h(tag, { class: "cm-list" }, items.map((x) => h("li", { text: x })));
const when = (t) => (t ? t.slice(0, 16).replace("T", " ") + " UTC" : "never");

function cause(x) {
  return h("div", { class: "card tr-cause tr-" + x.verdict },
    h("h3", {}, pill(LABEL[x.verdict], TONE[x.verdict]), x.title),
    list(x.why),
    x.evidence.length ? h("p", { class: "muted", text: "Evidence: " + x.evidence.join("; ") }) : null,
    x.fix.length ? h("div", {}, h("h4", { text: x.verdict === "ruled-out" ? "Nothing to do" : "What to do" }), x.verdict === "ruled-out" ? null : list(x.fix, "ol")) : null);
}

const span = (v) => (v == null ? "n/a" : v < 48 ? `${v} h` : `${(v / 24).toFixed(1)} days`);
const card = (title, sub, body) => h("div", { class: "card" }, h("h3", {}, title, sub ? h("span", { class: "sub", text: sub }) : null), body);

// A name that matched several accounts: the rest of the triage is already answered, these let one more person be added.
function chooser(r, pick) {
  if (!r.candidates?.length) return null;
  return h("div", { class: "card" }, h("h3", { text: "A name in the report matched more than one account" }), h("p", { class: "muted", text: "The rest of the triage did not wait for this. Choose an account to add that person's own sign-in evidence." }),
    r.candidates.map((c) => h("div", { class: "toolbar" }, pill(c.for || "match", "info"), h("b", { text: c.displayName }), pill(c.userType || "", c.userType === "Guest" ? "warn" : "info"), h("span", { class: "muted", text: `${c.mail || c.userPrincipalName}${c.companyName ? " - " + c.companyName : ""}` }),
      h("button", { class: "btn", type: "button", onclick: () => pick(c.id) }, "Triage this account"))));
}

// The other people the report names, each read the same way; the first person gets the full detail below.
function others(r) {
  if (!r.others?.length) return null;
  return h("div", { class: "card" }, h("h3", { text: "Also named in the report" }), h("table", { class: "table" }, h("thead", {}, h("tr", {}, ["Person", "Type", "Last sign-in here", "Had to sign in again", "Longest wait", "Likely causes"].map((c) => h("th", { text: c })))),
    h("tbody", {}, r.others.map((o) => h("tr", {}, h("td", { text: o.person.name || o.person.upn }), h("td", { text: o.person.type || "" }), h("td", { text: when(o.person.lastSignIn) }), h("td", { text: fmt.n(o.summary.reauth.count) }),
      h("td", { text: o.summary.reauth.longestMinutes != null ? `${Math.floor(o.summary.reauth.longestMinutes / 60)} h ${o.summary.reauth.longestMinutes % 60} min` : "none" }),
      h("td", {}, o.top.length ? o.top.map((t) => pill(t.title, TONE[t.verdict])) : "none found"))))));
}

// How many guests are made to sign in again by conditional access, how often, and who: the evidence for changing the policy.
function populationView(r) {
  const p = r.population;
  if (!p) return null;
  const g = p.gap || {};
  const rows = p.list.map((x) => ({ person: x.name || x.upn, upn: x.upn, home: x.home, forcedSignIns: x.episodes, refusals: x.events, daysAffected: x.days, mostInOneDay: x.maxPerDay, medianGapHours: x.medianGapH, firstSeen: x.first, lastSeen: x.last, apps: x.apps.join(", ") }));
  const pols = (r.policies || []).filter((x) => x.guests);
  return h("div", { class: "section" }, h("h2", { text: "Guests made to sign in again by conditional access" }),
    h("div", { class: "stats-row" }, stat("Guests affected", fmt.n(p.people), `last ${p.days} days`, p.people ? "bad" : ""), stat("Refused", fmt.n(p.events), "error 70043 or 70044"), stat("Forced sign-ins", fmt.n(p.episodes), "refusals within 30 minutes count once"),
      stat("Hit on 3 or more days", fmt.n(p.repeat.threeDays), `${fmt.n(p.repeat.sevenDays)} on 7 or more`, p.repeat.threeDays ? "bad" : ""), stat("Typical gap between them", span(g.medianH), g.likelyIntervalH ? `looks like a ${g.likelyIntervalH}-hour frequency (an estimate)` : "")),
    r.policies ? card("Conditional access policies that include guests", `${r.policies.length} read`, pols.length ? h("table", { class: "table" }, h("thead", {}, h("tr", {}, ["Policy", "State", "Sign-in frequency", "Applies to", "Grant", "Changed"].map((c) => h("th", { text: c })))),
      h("tbody", {}, pols.map((x) => h("tr", {}, h("td", { text: x.name }), h("td", {}, pill(x.state, x.state === "enabled" ? "ok" : "info")), h("td", { text: x.signInFrequency || "not set" }), h("td", { text: x.apps }), h("td", { text: x.grant.join(", ") }), h("td", { text: x.modified }))))) : h("p", { class: "muted", text: "No policy read includes guests." })) : null,
    h("div", { class: "grid g-2", style: { marginTop: "14px" } },
      card("Refusals per day", `guests: ${p.perDay.map((d) => d.people).slice(-3).join(", ")} on the latest days`, barList(p.perDay.map((d) => ({ label: d.date.slice(5), value: d.events })), { warm: true })),
      card("By application", "refusals", barList(p.byApp.map((a) => ({ label: `${a.name} (${a.people})`, value: a.events })))),
      card("By home organisation", "refusals, guests in brackets", barList(p.byHome.map((o) => ({ label: `${o.name} (${o.people})`, value: o.events })))),
      card("Time between forced sign-ins", "how often a guest is asked again", barList((g.buckets || []).map((b) => ({ label: b.label, value: b.count }))))),
    h("div", { class: "section" }, h("h2", { text: `Who is affected${p.listTotal > p.list.length ? ` (the ${fmt.n(p.list.length)} most affected of ${fmt.n(p.listTotal)})` : ` (${fmt.n(p.listTotal)})`}` }), h("p", { class: "muted", text: "Most forced sign-ins first. Download the table as the evidence for the policy change." }),
      dataTable({ rows, csvName: "guests-forced-to-sign-in-again", pageSize: 15, searchText: (x) => `${x.person} ${x.upn} ${x.home} ${x.apps}`,
        columns: [{ key: "person", label: "Guest" }, { key: "home", label: "Home organisation" }, { key: "forcedSignIns", label: "Forced sign-ins", num: true, render: (x) => fmt.n(x.forcedSignIns), sort: (x) => x.forcedSignIns },
          { key: "refusals", label: "Refusals", num: true, render: (x) => fmt.n(x.refusals), sort: (x) => x.refusals }, { key: "daysAffected", label: "Days affected", num: true, render: (x) => fmt.n(x.daysAffected), sort: (x) => x.daysAffected },
          { key: "mostInOneDay", label: "Most in one day", num: true, render: (x) => fmt.n(x.mostInOneDay), sort: (x) => x.mostInOneDay }, { key: "medianGapHours", label: "Typical gap (h)", num: true, render: (x) => (x.medianGapHours == null ? "-" : String(x.medianGapHours)), sort: (x) => x.medianGapHours ?? 0 },
          { key: "lastSeen", label: "Latest", render: (x) => when(x.lastSeen) }, { key: "apps", label: "Applications" }] })));
}

const TOOL_LABEL = { find_person: "Looked up an account", person_signins: "Read a person's sign-ins", signin_search: "Searched the sign-in log", guest_signin_frequency: "Checked guest sign-in frequency refusals",
  conditional_access_policies: "Read the conditional access policies", idle_session_settings: "Read the idle session settings", service_health: "Checked Microsoft service health", platform_inventory: "Checked the Power Platform inventory",
  past_cases: "Searched earlier triages", data_sources: "Checked the collected data sources", read: "Read from Microsoft or Platform Manager's collected data" };
const STEP_TONE = { ok: "ok", none: "info", forbidden: "warn", error: "risk" };
const STEP_WORD = { ok: "read", none: "nothing found", forbidden: "not allowed", error: "failed" };

// The investigation: what the AI chose to check, what each check returned, and where it ended. People are shown by name here; the AI only ever saw person-N.
function investigationCard(job, again) {
  if (!job || job.state === "off" || job.state === "none") return null;
  const names = Object.entries(job.aliases || {}).sort((a, b) => b[0].length - a[0].length);
  const unalias = (t) => names.reduce((s, [a, n]) => s.replace(new RegExp(`\\b${a}\\b`, "g"), n), t || "");
  const running = job.state === "running" || job.state === "queued", f = job.final, vs = job.engine === "vscode";
  const steps = (job.steps || []).map((s) => h("details", { class: "tr-step" },
    h("summary", {}, h("b", { text: `${s.n}. ${TOOL_LABEL[s.tool] || s.tool}` }), " ", h("span", { class: "muted", text: Object.keys(s.args || {}).length ? unalias(JSON.stringify(s.args)) : "" }), " ", pill(STEP_WORD[s.state] || s.state, STEP_TONE[s.state] || "info")),
    s.say ? h("p", { class: "muted", text: unalias(s.say) }) : null, h("pre", { class: "tr-pre", text: unalias(s.summary) })));
  return h("div", { class: "card tr-ai" },
    h("h3", {}, icon("flow"), "Investigation", job.state === "queued" ? pill("waiting for VS Code", "info") : running ? pill("working", "info") : job.state === "done" ? pill(`finished in ${job.seconds ?? "?"} s`, "ok") : pill("stopped", "warn"),
      h("span", { class: "sub", text: vs ? "VS Code's Copilot model chooses read-only reads from Microsoft and reasons over what they return" : "the AI chooses read-only checks and reasons over what they return; it only ever sees person-1, person-2, ..." })),
    job.state === "queued" && job.worker && !job.worker.connected ? h("div", { class: "banner info" }, icon("alert"), "VS Code is not connected. On the Platform Manager PC, open VS Code on the Platform Manager folder with the Platform Manager bridge extension installed (Command Palette: Developer: Install Extension from Location, then tools\\vscode_bridge).") : null,
    steps.length ? h("div", { class: "tr-steps" }, steps) : null,
    running ? h("div", { class: "loading", text: job.state === "queued" ? "Waiting for VS Code to pick this up..." : steps.length ? `Reading the result of step ${steps.length} and deciding what to check next...` : "Deciding what to check first..." }) : null,
    !running && job.error && !(f && f.summary) ? h("div", { class: "banner info" }, icon("alert"), vs ? job.error : `The investigation did not finish (${job.error}). The ranked causes below are still the evidence-based answer.`) : null,
    f && f.summary ? h("div", { class: "section" },
      h("h4", {}, "Conclusion", f.confidence ? pill(`${f.confidence} confidence`, f.confidence === "high" ? "ok" : f.confidence === "medium" ? "warn" : "info") : null), h("p", { text: unalias(f.summary) }),
      f.knowledge ? h("div", { class: "banner info" }, icon("flow"), "Added to the knowledge base: " + f.knowledge) : null,
      f.areas.map((x) => h("div", { class: "card tr-cause tr-" + x.verdict },
        h("h3", {}, pill(LABEL[x.verdict] || x.verdict, TONE[x.verdict] || "info"), unalias(x.title)), h("p", { text: unalias(x.why) }),
        x.evidence.length ? h("p", { class: "muted", text: "Evidence: step" + (x.evidence.length > 1 ? "s " : " ") + x.evidence.join(", ") }) : h("p", { class: "muted", text: "No check backs this up yet." }),
        x.investigate.length ? h("div", {}, h("h4", { text: "Where to investigate" }), list(x.investigate.map(unalias), "ol")) : null)),
      f.askUser?.length ? h("div", {}, h("h4", { text: "Ask the reporter" }), list(f.askUser.map(unalias))) : null) : null,
    !running ? h("div", { class: "toolbar" }, h("button", { class: "btn", type: "button", onclick: again }, icon("refresh"), "Investigate again")) : null);
}

function result(r, again, aiBox, pick) {
  if (r.engine === "vscode") return h("div", {}, aiBox);  // VS Code does the investigating: nothing is guessed here before it answers
  const s = r.summary, p = r.person, sys = r.system, hasPerson = !!(p && p.id);
  const open = r.hypotheses.filter((x) => x.verdict !== "ruled-out"), closed = r.hypotheses.filter((x) => x.verdict === "ruled-out");
  const asOf = sys?.dataAsOf ? when(sys.dataAsOf) : "";
  return h("div", {},
    r.note ? h("div", { class: "banner info" }, icon("alert"), r.note) : null,
    aiBox,
    chooser(r, pick),    hasPerson ? h("div", { class: "card" }, h("h3", {}, icon("users"), p.name || p.upn, pill(p.type || "Account", p.type === "Guest" ? "warn" : "info"), h("span", { class: "sub", text: p.upn })),
      h("dl", { class: "kv" }, [["Mail", p.mail], ["Company", p.company], ["Account", p.enabled === false ? "Disabled" : "Enabled"], ["Invitation", p.inviteState ? `${p.inviteState}${p.inviteChanged ? " " + p.inviteChanged.slice(0, 10) : ""}` : ""],
        ["Identity from", p.homeIssuer ? p.homeIssuer.replace("ExternalAzureADGovernment", "Azure Government (another Microsoft cloud)") : ""], ["Licences", String(p.licences)], ["Teams", r.groups.teams.join(", ") || "none"],
        ["Last sign-in here", when(p.lastSignIn)]].filter(([, v]) => v).flatMap(([k, v]) => [h("dt", { text: k }), h("dd", { text: v })]))) : null,
    r.targets?.length ? h("div", { class: "toolbar" }, h("span", { class: "muted", text: "Matched in the tenant:" }), r.targets.map((t) => pill(t, "info"))) : null,
    sys?.relevant ? h("div", { class: "stats-row" }, stat("Environments", fmt.n(sys.environments), sys.environmentsNotReady ? `${sys.environmentsNotReady} not ready` : "all ready", sys.environmentsNotReady ? "bad" : ""),
      stat("Flows", fmt.n(sys.flows), `${sys.suspended} suspended, ${sys.failing} with failed runs`, sys.suspended || sys.failing ? "bad" : ""), stat("Apps", fmt.n(sys.apps)),
      stat("Connections in error", fmt.n(sys.connectionsInError), "", sys.connectionsInError ? "bad" : ""), stat("Failed runs, 7 days", fmt.n(sys.failedRuns7d), `of ${fmt.n(sys.runs7d)} in Dataverse`),
      stat("Microsoft open issues", sys.incidents == null ? "not read" : fmt.n(sys.incidents), asOf ? "data as of " + asOf : "", sys.incidents ? "bad" : "")) : null,
    hasPerson && s ? h("div", { class: "stats-row" }, stat("Sign-in events read", fmt.n(s.total), `last ${r.days} days`), stat("About this issue", fmt.n(s.relevant)), stat("Succeeded", fmt.n(s.ok), s.lastOk ? "latest " + when(s.lastOk) : ""),
      stat("Interrupted, then succeeded", fmt.n(s.stepped)), stat("Had to sign in again", fmt.n(s.reauth.count), s.reauth.longestMinutes != null ? `longest wait ${Math.floor(s.reauth.longestMinutes / 60)} h ${s.reauth.longestMinutes % 60} min` : "", s.reauth.count ? "bad" : ""),
      stat("Rejected", fmt.n(s.blocking), s.lastBlocked ? "latest " + when(s.lastBlocked) : "", s.blocking ? "bad" : ""), stat("Conditional access failures", fmt.n(s.caFailures)),
      stat("Newest event", s.newest ? when(s.newest) : "none", s.silentHours != null ? `${s.silentHours} h ago` : "", s.silentHours > 24 ? "bad" : "")) : null,
    others(r),
    populationView(r),
    h("div", { class: "section" }, h("h2", { text: "Probable causes, most likely first" }), open.length ? open.map(cause) : h("div", { class: "banner info" }, icon("alert"), "Nothing in the data points to a cause. See what could not be checked below.")),
    closed.length ? h("div", { class: "section" }, h("h2", { text: "Ruled out by the data" }), closed.map(cause)) : null,
    h("div", { class: "grid g-2" },
      h("div", { class: "card" }, h("h3", { text: "What could not be checked" }),
        r.notChecked.length ? h("ul", { class: "cm-list" }, r.notChecked.map((n) => h("li", {}, h("b", { text: n.what }), ": " + n.why + " ", h("span", { class: "muted", text: n.how })))) : h("p", { class: "muted", text: "Everything this check reads was readable." }),
        h("div", { class: "toolbar" }, r.reads.map((x) => pill(`${x.name}: ${x.state === "ok" ? "read" : x.state === "forbidden" ? "not allowed" : "failed"}`, x.state === "ok" ? "ok" : x.state === "forbidden" ? "warn" : "risk")))),
      h("div", { class: "card" }, h("h3", { text: "Ask the user" }), list(r.ask))),
    hasPerson && s?.byResource.length ? h("div", { class: "grid g-2", style: { marginTop: "14px" } },
      h("div", { class: "card" }, h("h3", { text: "Successful sign-ins by day" }), h("p", { class: "muted", text: s.quietDays.length ? `Quiet days (under a quarter of normal): ${s.quietDays.map((d) => d.slice(5)).join(", ")}.` : "No quiet working days." }),
        barList(s.daily.map((d) => ({ label: d.day.slice(5), value: d.count })), { warm: true })),
      h("div", { class: "card" }, h("h3", { text: "Sign-ins by service" }), barList(s.byResource.map((i) => ({ label: i.name, value: i.count })))),
      h("div", { class: "card" }, h("h3", { text: "Errors seen" }), s.codes.length ? h("ul", { class: "cm-list" }, s.codes.map((c) => h("li", {}, h("b", { text: String(c.code) }), ` x${c.count}: ${c.meaning}`))) : h("p", { class: "muted", text: "No errors in these events." }))) : null,
    h("div", { class: "toolbar", style: { marginTop: "14px" } }, h("button", { class: "btn", type: "button", onclick: again }, icon("refresh"), "Read the tenant again")));
}

// Notes on one saved triage: status, the cause in the administrator's words, the ticket, and what fixed it.
function notesPanel(rec, causeNames, onSaved, onGone) {
  const status = h("select", { class: "select", "aria-label": "Status" }, Object.entries(STATUS).map(([v, t]) => h("option", { value: v, text: t, selected: rec.status === v ? true : null })));
  const cause = h("input", { class: "input", list: "tr-causes", maxlength: "120", "aria-label": "Cause", value: rec.cause || "", placeholder: rec.causeTitle || "Name the cause" });
  const ticket = h("input", { class: "input", maxlength: "40", "aria-label": "Ticket", value: rec.ticket || "", placeholder: "Ticket number" });
  const note = h("textarea", { class: "input", rows: "4", maxlength: "3000", "aria-label": "What fixed it", placeholder: "What fixed it or worked around it, so the next person with this issue can use it." }, rec.note || "");
  const msg = h("span", { class: "muted", text: `Saved ${when(rec.createdAt)}${rec.createdBy ? " by " + rec.createdBy : ""}.` });
  const save = async () => {
    msg.textContent = "Saving...";
    try { const r = await api.triage.update(rec.id, { status: status.value, cause: cause.value, ticket: ticket.value, note: note.value }); Object.assign(rec, r); msg.textContent = "Saved."; onSaved(); } catch (e) { msg.textContent = e.message; }
  };
  const del = async () => {
    if (!confirm("Delete this saved triage? Its notes go with it.")) return;
    try { await api.triage.remove(rec.id); onGone(); } catch (e) { msg.textContent = e.message; }
  };
  return h("div", { class: "card" }, h("h3", {}, icon("flow"), "Your notes on this triage", h("span", { class: "sub", text: "kept on this server, visible to administrators only" })),
    h("datalist", { id: "tr-causes" }, causeNames.map((c) => h("option", { value: c }))),
    h("div", { class: "toolbar" }, h("label", { class: "muted", text: "Status" }), status, h("label", { class: "muted", text: "Cause" }), cause, h("label", { class: "muted", text: "Ticket" }), ticket), note,
    h("div", { class: "toolbar", style: { marginTop: "8px" } }, h("button", { class: "btn primary", type: "button", onclick: save }, "Save notes"), h("button", { class: "btn", type: "button", onclick: del }, "Delete this triage"), msg));
}

// "Seen before": earlier triages that share a likely cause or are about the same person, with what was written on them.
function seenBefore(similar, open) {
  if (!similar?.length) return null;
  return h("div", { class: "banner info tr-seen" }, icon("alert"), h("div", {}, h("b", { text: `This looks like ${similar.length === 1 ? "an issue" : similar.length + " issues"} triaged before.` }),
    h("ul", { class: "cm-list" }, similar.map((s) => h("li", {},
      h("a", { href: "#issuetriage", onclick: (e) => { e.preventDefault(); open(s.id); } }, `${s.person || "Someone"}, ${when(s.createdAt).slice(0, 10)}`), ` - ${s.cause || "no cause found"}${s.samePerson ? " (same person)" : ""}`, pill(STATUS[s.status] || s.status, STATUS_TONE[s.status] || "info"),
      s.note ? h("div", { class: "muted", text: "What worked: " + s.note }) : null)))));
}

// Saved triages and the known fixes grouped by cause.
function historyView(data, open, ui) {
  const q = h("input", { class: "input", type: "search", "aria-label": "Search saved triages", placeholder: "Search by person, cause, ticket or note" });
  const st = h("select", { class: "select", "aria-label": "Filter by status" }, h("option", { value: "", text: "Every status" }), Object.entries(STATUS).map(([v, t]) => h("option", { value: v, text: t })));
  const rows = h("div", {}), known = h("div", {});
  const draw = () => {
    const needle = q.value.trim().toLowerCase();
    const hit = data.records.filter((r) => (!st.value || r.status === st.value) && (!needle || [r.person.name, r.person.upn, r.person.company, r.cause, r.causeTitle, r.ticket, r.note, r.text].join(" ").toLowerCase().includes(needle)));
    rows.replaceChildren(hit.length ? h("table", { class: "table" }, h("thead", {}, h("tr", {}, ["When", "Person", "Cause", "Status", "Ticket", "Notes", ""].map((c) => h("th", { text: c })))),
      h("tbody", {}, hit.map((r) => h("tr", {}, h("td", { text: when(r.createdAt).slice(0, 16) }), h("td", { text: r.person.name || r.person.upn }), h("td", { text: r.cause || r.causeTitle || "No cause found" }),
        h("td", {}, pill(STATUS[r.status] || r.status, STATUS_TONE[r.status] || "info")), h("td", { text: r.ticket || "" }), h("td", { text: (r.note || "").slice(0, 90) + ((r.note || "").length > 90 ? "..." : "") }),
        h("td", {}, h("button", { class: "btn", type: "button", onclick: () => open(r.id) }, "Open")))))) : h("p", { class: "muted", text: data.records.length ? "No saved triage matches." : "Nothing saved yet. Every triage you run is saved here." }));
    const needleLib = data.library;
    known.replaceChildren(...(needleLib.length ? needleLib.map((g) => h("div", { class: "card" }, h("h3", {}, g.cause, pill(`${g.count} triage${g.count === 1 ? "" : "s"}`, "info"), g.resolved ? pill(`${g.resolved} resolved`, "ok") : null),
      h("p", { class: "muted", text: "People: " + g.people.join(", ") + (g.tickets.length ? "  Tickets: " + g.tickets.join(", ") : "") }),
      g.notes.length ? h("ul", { class: "cm-list" }, g.notes.map((n) => h("li", {}, n.text, " ", h("a", { href: "#issuetriage", onclick: (e) => { e.preventDefault(); open(n.id); }, text: "open" })))) : h("p", { class: "muted", text: "No fix written down yet. Open one of these and add what worked." }))) : [h("p", { class: "muted", text: "Nothing to show yet." })]));
  };
  q.addEventListener("input", draw); st.addEventListener("change", draw); draw();
  const fold = (key, title, ...kids) => h("details", { class: "section tr-fold", open: ui[key] ? true : null, ontoggle: (e) => { ui[key] = e.target.open; } }, h("summary", {}, h("b", { text: title })), ...kids);
  return h("div", {}, fold("saved", `Saved triages (${data.records.length})`, h("div", { class: "toolbar" }, q, st), rows),
    fold("known", `Known causes and what fixed them (${data.library.length})`, known));
}

export async function render(ctx) {
  const box = h("textarea", { class: "input", rows: "5", maxlength: "4000", "aria-label": "Describe the issue", placeholder: "Type the issue as it was reported. Include the person's name or address, the product and what happens." });
  const out = h("div", {}), hist = h("div", {}), ui = { saved: false, known: false };
  let last = null, data = { records: [], library: [] };

  async function loadHistory() {
    try { data = await api.triage.history(); hist.replaceChildren(historyView(data, openSaved, ui)); } catch (e) { hist.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); }
  }

  let watching = 0;  // a newer triage or a reopened one ends the polling of the previous investigation
  async function watch(rid, box, start) {
    const mine = ++watching;
    const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
    try {
      let job = start ? await api.triage.investigate(rid) : await api.triage.investigation(rid);
      for (;;) {
        if (mine !== watching) return;
        box.replaceChildren(...[investigationCard(job, () => watch(rid, box, true))].filter(Boolean));
        if (!(["running", "queued"].includes(job.state))) return;
        await sleep(2500);
        job = await api.triage.investigation(rid);
      }
    } catch (e) {
      if (mine === watching) box.replaceChildren(h("div", { class: "banner info" }, icon("alert"), "The investigation could not run: " + e.message));
    }
  }

  function show(rec, r, similar, auto) {
    last = { userId: r.person?.id, saveId: rec.id };
    const aiBox = h("div", {});
    out.replaceChildren(...[seenBefore(similar, openSaved), notesPanel(rec, [...new Set(data.library.map((g) => g.cause))], loadHistory, () => { last = null; watching++; out.replaceChildren(); loadHistory(); }),
      result(r, () => go(null, rec.id), aiBox, (id) => go(id))].filter(Boolean));
    const saved = r.agent;
    if (saved && saved.state !== "running") { watching++; aiBox.replaceChildren(...[investigationCard(saved, () => watch(rec.id, aiBox, true))].filter(Boolean)); return; }
    if (!auto && !saved) {
      watching++;
      aiBox.replaceChildren(h("div", { class: "toolbar" }, h("button", { class: "btn", type: "button", onclick: () => watch(rec.id, aiBox, true) }, icon("flow"), "Investigate with AI"), h("span", { class: "muted", text: "Lets the AI choose read-only checks and reason over what they return." })));
      return;
    }
    aiBox.replaceChildren(h("div", { class: "loading", text: "Starting the investigation..." }));
    watch(rec.id, aiBox, !saved);
  }

  async function openSaved(id) {
    out.replaceChildren(h("div", { class: "loading", text: "Opening the saved triage..." }));
    try {
      const rec = await api.triage.get(id);
      box.value = rec.text;
      show(rec, rec.result, rec.similar);
      out.scrollIntoView?.({ behavior: "smooth", block: "start" });
    } catch (e) {
      out.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message));
    }
  }

  function fresh() {
    last = null; watching++; box.value = ""; out.replaceChildren(); box.focus();
  }

  async function go(userId, saveId) {
    out.replaceChildren(h("div", { class: "loading", text: "Reading the tenant: people, flows, connections, run history and Microsoft service health..." }));
    try {
      const r = await api.triage.run({ text: box.value, userId: userId || undefined, saveId: saveId || undefined });
      last = { userId: r.person?.id, saveId: r.saved?.id };
      if (r.state === "choose") {
        out.replaceChildren(h("div", { class: "card" }, h("h3", { text: "Which account?" }), h("p", { class: "muted", text: "More than one account looks like a match." }),
          r.candidates.map((c) => h("div", { class: "toolbar" }, h("b", { text: c.displayName }), pill(c.userType || "", c.userType === "Guest" ? "warn" : "info"), h("span", { class: "muted", text: `${c.mail || c.userPrincipalName}${c.companyName ? " - " + c.companyName : ""}` }),
            h("button", { class: "btn primary", type: "button", onclick: () => go(c.id) }, "Use this account")))));
      } else {
        show(r.saved, r, r.similar, true);
        loadHistory();
      }
    } catch (e) {
      out.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message));
    }
  }

  loadHistory();

  return h("div", {},
    pageHead("Triage an issue", "Type anything, in your own words: a problem, or a question about a person, a group, a licence or access. The question is investigated fresh each time by VS Code's Copilot model on the Platform Manager PC, which chooses read-only reads from Microsoft, shows every step it took, and ends with an answer. When it is confident, the finding is added to the knowledge base. Every triage is saved, and the notes you add are kept with it."),
    h("div", { class: "card" }, box,
      h("div", { class: "toolbar", style: { marginTop: "10px" } },
        h("button", { class: "btn primary", type: "button", onclick: () => { last = null; go(null); } }, icon("search"), "Triage"),
        h("button", { class: "btn", type: "button", onclick: () => { box.value = EXAMPLE; } }, "Use an example"),
        h("button", { class: "btn", type: "button", onclick: fresh }, icon("refresh"), "New triage"),
        h("span", { class: "muted", text: "Reads are read only and recorded in the audit trail with who asked." }))),
    out, hist);
}
