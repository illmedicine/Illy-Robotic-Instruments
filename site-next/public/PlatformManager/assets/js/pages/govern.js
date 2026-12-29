import { hashNow, go as routeGo, replaceRoute } from "../route.js";
import { h, fmt, icon, pill } from "../dom.js";
import { api } from "../api.js";
import { dataTable, openDrawer } from "../ui.js";
import { barList } from "../charts.js";
import { mark } from "./foundrykit.js";
import { pageHead, noData } from "./common.js";

// Power BI & Fabric > Govern. Two views of how data is classified: Purview sensitivity labels (on content and containers) and Azure resource tags (on Azure resources).
// Everything here is read from the tenant; a source that was not read says so and is never shown as zero.

const TABS = [["pbilabels", "Purview sensitivity labels"], ["pbitags", "Azure resource tags"]];
const SRC_STATE = { ok: ["Read", "ok"], error: ["Failed", "risk"], missing: ["Not collected", "warn"] };
const LEVEL = { good: "insight-good", warn: "insight-warn", risk: "insight-bad", info: "insight-info" };
const n = (v) => (v == null ? "-" : fmt.n(v));
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const pl = (k, word) => `${n(k)} ${word}${k === 1 ? "" : "s"}`;

function tabs(active) {
  return h("div", { class: "seg gv-tabs", role: "tablist" }, TABS.map(([id, label]) => h("button", { type: "button", role: "tab", pressed: id === active, text: label, onclick: () => { routeGo("#" + id); } })));
}

const kpi = (label, value, note) => h("div", { class: "card kpi", style: { cursor: "default" } }, h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "note", text: note || "" }));
const card = (title, sub, body) => h("div", { class: "card" }, h("h3", {}, title, sub ? h("span", { class: "sub", text: sub }) : null), body);
const finding = (f) => h("div", { class: "banner " + (LEVEL[f.level] || "insight-info") }, icon(f.level === "good" ? "check" : "alert"), h("span", { text: f.text }));
const chip = (label, value, kind = "") => h("span", { class: "gv-chip " + kind }, h("b", { text: value }), h("span", { text: label }));
const bar = (value, total, kind = "") => h("div", { class: "gv-meter " + kind, role: "img", "aria-label": `${pct(value, total)}%` }, h("div", { style: { width: pct(value, total) + "%" } }));
const band = (title, ...marks) => h("div", { class: "gv-band" }, h("span", { class: "gv-band-title", text: title }), h("span", { class: "gv-marks" }, marks));

// One row of the poster: a heading, the idea in a sentence or two, and what this tenant actually shows for it.
const lane = (heading, text, lead, live) => h("div", { class: "gv-lane" }, h("div", { class: "gv-lead" }, lead), h("div", { class: "gv-lane-body" }, h("h4", { text: heading }), h("p", { text }), h("div", { class: "gv-live" }, live)));
const office = () => h("div", { class: "gv-apps" }, [["W", "#2b579a", "Word"], ["X", "#217346", "Excel"], ["P", "#c43e1c", "PowerPoint"], ["O", "#0f6cbd", "Outlook"]].map(([t, c, name]) => h("span", { class: "gv-app", style: { background: c }, title: name, text: t })));
const m365apps = () => h("div", { class: "gv-apps" }, [["S", "#038387", "SharePoint"], ["D", "#0364b8", "OneDrive"], ["T", "#5b5fc7", "Teams"]].map(([t, c, name]) => h("span", { class: "gv-app", style: { background: c }, title: name, text: t })));

function sourceStrip(sources) {
  return h("div", { class: "gv-sources" }, sources.map((s) => {
    const [label, kind] = SRC_STATE[s.state] || ["?", ""];
    return h("div", { class: "gv-source", title: s.detail || "" }, h("div", { class: "gv-source-name", text: s.name }), pill(label, kind),
      h("div", { class: "note", text: s.state === "ok" ? (s.rows == null ? "" : `${n(s.rows)} ${s.id === "definitions" ? "labels" : s.id === "groups" ? "groups" : "events"}`) : (s.detail || "").slice(0, 160) }));
  }));
}

// ------------------------------------------------------------------ Purview sensitivity labels

export async function labels(ctx) {
  const root = h("div", {}, pageHead("Sensitivity labels", "How content and containers are classified with Microsoft Purview, read from this tenant."), tabs("pbilabels"));
  let v;
  try { v = await api.govern.labels(); } catch (e) { root.append(h("div", { class: "banner error" }, icon("alert"), e.message)); return root; }
  const t = v.totals, c = v.containers, wl = (name) => v.workloads.find((x) => x.workload === name);
  const none = !v.sources.some((s) => s.state === "ok");
  if (none) root.append(noData(ctx, "labels", "Sensitivity labels"));
  root.append(sourceStrip(v.sources));

  const ex = wl("Exchange"), sp = wl("SharePoint"), od = wl("OneDrive");
  const hasAudit = v.sources.find((s) => s.id === "audit")?.state === "ok";
  const top = [...v.labels].sort((a, b) => b.applied + b.changed - (a.applied + a.changed))[0];
  const encrypting = v.labels.filter((r) => r.protected).length;
  const defined = v.sources.find((s) => s.id === "definitions")?.state === "ok";
  const fileEvents = (sp?.events || 0) + (od?.events || 0);

  root.append(h("div", { class: "card gv-poster" },
    band("SENSITIVITY LABELS  |  CONTENT CLASSIFICATION", mark("purview", 30), mark("m365", 30)),
    lane("Office + Outlook", "Word, Excel, PowerPoint and email. The user manually selects a sensitivity: public, private or sensitive.", office(),
      hasAudit ? [chip("manual applications or changes", n(t.manual)), chip("email label events", n(ex?.events || 0)), top && top.applied + top.changed ? chip("most used: " + top.name, n(top.applied + top.changed)) : null]
        : h("span", { class: "muted", text: "Label events are not in the audit data yet." })),
    lane("SharePoint + OneDrive + Teams", "Label supported files. Teams channel files reside in SharePoint, so they are labelled there.", m365apps(),
      [hasAudit ? chip("SharePoint label events", n(sp?.events || 0)) : null, hasAudit ? chip("OneDrive label events", n(od?.events || 0)) : null,
        c ? chip("labelled Teams", `${n(c.teamsLabeled)} of ${n(c.teams)}`) : h("span", { class: "muted", text: "Labelled Teams: groups were not read." })]),
    lane("Files are not containers", "A Team, group or site label does not automatically label its files. Document the supported behaviour separately.", h("div", { class: "gv-apps" }, h("span", { class: "gv-app neutral", text: "≠" })),
      c ? h("div", { class: "gv-versus" },
        h("div", {}, h("span", { text: "Containers labelled" }), h("b", { text: `${n(c.labeled)} of ${n(c.total)} (${c.labeledPct}%)` }), bar(c.labeled, c.total)),
        hasAudit ? h("div", {}, h("span", { text: "File label events in the audit window" }), h("b", { text: n(fileEvents) }), bar(fileEvents, Math.max(fileEvents, c.labeled), "warm")) : null)
        : h("span", { class: "muted", text: "Containers were not read." })),
    h("div", { class: "gv-foot" }, h("b", { text: "Pilot: " }), "visible classification indicators. No new encryption, DLP enforcement or access restrictions.",
      defined ? (encrypting ? pill(`${encrypting} of ${t.defined} labels encrypt`, "warn") : pill(`None of the ${t.defined} labels encrypt`, "ok")) : pill("Label settings not read", "warn"))));

  root.append(h("div", { class: "grid g-kpi", style: { marginBottom: "14px" } },
    kpi("Labels defined", defined ? n(t.defined) : "-", defined ? `${n(t.appliable)} can be applied; ${n(t.protected)} apply encryption` : "definitions not read"),
    kpi("Containers labelled", c ? `${c.labeledPct}%` : "-", c ? `${n(c.labeled)} of ${n(c.total)} Microsoft 365 groups and Teams` : "groups not read"),
    kpi("Label applications", hasAudit ? n(t.applied) : "-", hasAudit ? `${n(t.changed)} changed, ${n(t.removed)} removed in the window` : "audit events not read"),
    kpi("Manual vs automatic", hasAudit ? `${n(t.manual)} / ${n(t.automatic)}` : "-", hasAudit ? `${n(t.default)} by default policy, ${n(t.recommended)} recommended` : "audit events not read"),
    kpi("People who labelled", hasAudit ? n(t.people) : "-", "distinct people in the audit window"),
    kpi("Labelled Power BI activity", t.powerBiLabelled == null ? "-" : n(t.powerBiLabelled), "events on items that carry a label")));

  if (v.findings.length) root.append(h("div", { class: "section" }, h("h2", { text: "What this shows" }), v.findings.map(finding)));

  root.append(h("div", { class: "section" }, h("h2", { text: "Label catalogue" }),
    h("p", { class: "muted", text: "Every label any source knows about. A label seen only on groups or in activity, and not in the definitions, is shown as unknown." }),
    dataTable({
      rows: v.labels, csvName: "sensitivity-labels", pageSize: 25, searchText: (r) => `${r.name} ${r.id}`,
      onRow: (r) => openDrawer(r.name, [["Label id", h("code", { text: r.id })], ["Tooltip", r.tooltip], ["Encryption", r.protected == null ? "Not read" : r.protected ? "Applies encryption" : "No encryption"],
        ["Content", r.formats.join(", ")], ["Applied", n(r.applied)], ["Changed", n(r.changed)], ["Removed", n(r.removed)], ["Opened", n(r.opened)], ["Groups", n(r.groups)], ["Teams", n(r.teams)], ["Power BI items", n(r.powerBiItems)]]),
      columns: [
        { key: "name", label: "Label", render: (r) => h("span", {}, r.color ? h("i", { class: "gv-dot", style: { background: r.color } }) : null, r.name) },
        { key: "status", label: "Status", sort: (r) => (r.defined ? (r.active === false ? 2 : r.appliable === false ? 1 : 0) : 3),
          render: (r) => (!r.defined ? pill("Unknown", "warn") : r.active === false ? pill("Inactive", "") : r.appliable === false ? pill("Group heading", "info") : pill("Appliable", "ok")) },
        { key: "protected", label: "Encryption", render: (r) => (r.protected == null ? "-" : r.protected ? pill("Encrypts", "warn") : "No"), sort: (r) => (r.protected ? 1 : 0) },
        { key: "groups", label: "Groups", num: true, render: (r) => n(r.groups) }, { key: "teams", label: "Teams", num: true, render: (r) => n(r.teams) },
        { key: "powerBiItems", label: "Power BI items", num: true, render: (r) => n(r.powerBiItems) },
        { key: "applied", label: "Applied", num: true, render: (r) => n(r.applied) }, { key: "changed", label: "Changed", num: true, render: (r) => n(r.changed) },
        { key: "removed", label: "Removed", num: true, render: (r) => n(r.removed) }, { key: "manual", label: "Manual", num: true, render: (r) => n(r.manual) }, { key: "automatic", label: "Automatic", num: true, render: (r) => n(r.automatic) }] })));

  root.append(h("div", { class: "grid g-2" },
    card("Where labels were applied", "audit window, by workload", v.workloads.length ? barList(v.workloads.map((w) => ({ label: w.workload, value: w.events }))) : h("div", { class: "empty", text: hasAudit ? "No label events in the window." : "Audit events not read." })),
    card("Who labels most", "people, by label events", v.people.length ? barList(v.people.map((p) => ({ label: p.user, value: p.events })), { warm: true }) : h("div", { class: "empty", text: hasAudit ? "No label events in the window." : "Audit events not read." }))));

  if (c) {
    root.append(h("div", { class: "section" }, h("h2", { text: "Microsoft 365 groups and Teams" }),
      h("div", { class: "grid g-2" },
        card("Containers by label", `${n(c.labeled)} of ${n(c.total)} labelled`, c.byLabel.length ? barList(c.byLabel.map((l) => ({ label: l.name, value: l.groups }))) : h("div", { class: "empty", text: "No group carries a label." })),
        card("Containers with no label", `${n(c.unlabeled)} groups, ${n(c.publicUnlabeled)} of them public`, c.unlabeledSample.length
          ? dataTable({ rows: c.unlabeledSample, csvName: "unlabelled-groups", pageSize: 10, searchText: (r) => r.name, columns: [{ key: "name", label: "Group" }, { key: "kind", label: "Kind" }, { key: "visibility", label: "Visibility" }] })
          : h("div", { class: "empty", text: "Every group read carries a label." })))));
  }

  root.append(h("div", { class: "section" }, h("h2", { text: "Recent label activity" }),
    v.recent.length ? dataTable({
      rows: v.recent, csvName: "label-activity", pageSize: 15, searchText: (r) => `${r.user} ${r.label} ${r.operation} ${r.object}`,
      columns: [{ key: "time", label: "When", render: (r) => fmt.dt(r.time), sort: (r) => r.time || "" }, { key: "user", label: "Person" }, { key: "workload", label: "Where" },
        { key: "operation", label: "Action" }, { key: "label", label: "Label", render: (r) => (r.oldLabel ? `${r.oldLabel} → ${r.label}` : r.label) },
        { key: "source", label: "How", render: (r) => (r.source === "unknown" ? "-" : r.source) }, { key: "object", label: "Item", render: (r) => h("span", { class: "gv-trim", title: r.object, text: r.object }) }] })
      : h("div", { class: "banner info" }, icon("alert"), hasAudit ? "No label events were in the audit window read." : "Label events fill in at the next full sync of the Purview module.")));
  root.append(h("p", { class: "muted" }, "Azure resources are classified separately, with tags: ", h("a", { href: "#pbitags", text: "see Azure resource tags" }), "."));
  return root;
}

// ------------------------------------------------------------------ Azure resource tags

const GROUP_LABEL = { sql: "Azure SQL and other databases", storage: "Storage accounts and Data Lake", other: "Other data services" };
const STATE_LABEL = { classified: ["Classified", "ok"], badValue: ["Value not in standard", "warn"], otherKey: ["Different tag name", "warn"], missing: ["No classification tag", "risk"] };

function tagFindings(v) {
  const out = [], T = v.totals, std = v.standard, add = (level, text) => out.push({ level, text });
  const g = Object.fromEntries(v.groups.map((x) => [x.group, x]));
  if (T.dataResources) add(T.classifiedPct >= 90 ? "good" : T.classifiedPct >= 50 ? "warn" : "risk", `${n(T.classified)} of ${n(T.dataResources)} data resources (${T.classifiedPct}%) carry the ${std.key} tag with a standard value (${std.values.join(" | ")}).`);
  else add("info", "No Azure SQL, storage or data lake resource was found in the subscriptions read.");
  const bad = v.groups.reduce((a, x) => a + x.badValue, 0), other = v.groups.reduce((a, x) => a + x.otherKey, 0), inh = v.groups.reduce((a, x) => a + x.groupHas, 0);
  if (bad) add("warn", `${pl(bad, "resource")} ${bad === 1 ? "uses" : "use"} ${std.key} with a value outside the standard. Values in use: ${v.values.filter((x) => !x.standard).slice(0, 5).map((x) => x.value).join(", ")}.`);
  if (other) add("warn", `${pl(other, "resource")} ${other === 1 ? "is" : "are"} classified under a different tag name (for example ${v.dataResources.find((r) => r.state === "otherKey")?.key || "another key"}), so a query on ${std.key} misses ${other === 1 ? "it" : "them"}.`);
  if (inh) add("info", `${pl(inh, "unclassified resource")} ${inh === 1 ? "sits" : "sit"} in a resource group that carries a classification: Azure does not copy resource group tags to the resources inside (an Azure Policy can).`);
  if (g.sql && g.sql.total && !g.sql.classified) add("risk", "No Azure SQL resource carries the classification tag.");
  if (v.secretSuspects.length) add("risk", `${pl(v.secretSuspects.length, "tag")} ${v.secretSuspects.length === 1 ? "looks" : "look"} like ${v.secretSuspects.length === 1 ? "it holds" : "they hold"} a secret (a password, key or token). The values are not kept here; remove them from the tags and rotate the secret: tags are readable by anyone with Reader.`);
  for (const s of v.subscriptions.filter((x) => x.error)) add("warn", `${s.name}: ${s.error}`);
  for (const s of v.subscriptions.filter((x) => x.note)) add("warn", `${s.name}: ${s.note}`);
  return out;
}

export async function tags(ctx) {
  const root = h("div", {}, pageHead("Azure resource tags", "How Azure resources are classified with tags, read from the subscriptions Platform Manager can see."), tabs("pbitags"));
  let v;
  try { v = await api.govern.tags(); } catch (e) {
    if (e.status === 404) root.append(noData(ctx, "azuretags", "Azure resource tags"));
    else root.append(h("div", { class: "banner error" }, icon("alert"), e.message));
    root.append(h("p", { class: "muted" }, "Reading tags needs the Reader role on each subscription. Purview labels are on the other tab: ", h("a", { href: "#pbilabels", text: "Purview sensitivity labels" }), "."));
    return root;
  }
  const T = v.totals, std = v.standard, g = Object.fromEntries(v.groups.map((x) => [x.group, x]));
  const sqlg = g.sql || { total: 0, classified: 0 }, stg = g.storage || { total: 0, classified: 0 };
  const resource = (title, key, x, sub) => h("div", { class: "gv-resource" }, h("span", { class: "gv-resource-mark" }, mark(key, 34)), h("div", {}, h("b", { text: title }), h("div", { class: "note", text: sub }),
    x.total ? h("div", { class: "gv-live" }, bar(x.classified, x.total, x.classified === x.total ? "" : "warm"), h("b", { text: `${n(x.classified)} of ${n(x.total)} classified (${pct(x.classified, x.total)}%)` })) : h("div", { class: "note", text: "None found in the subscriptions read." })));
  const nonstd = v.values.filter((x) => !x.standard).reduce((a, x) => a + x.resources, 0);

  root.append(h("div", { class: "card gv-poster" },
    band("AZURE RESOURCE TAGS  |  RESOURCE CLASSIFICATION", mark("azure", 30), mark("azuresql", 30), mark("azurestorage", 30)),
    h("div", { class: "gv-flow" },
      h("div", { class: "gv-step" }, h("b", { text: "Manually apply a resource tag" }), h("p", { text: "with a matching classification value." })),
      h("div", { class: "gv-arrow", "aria-hidden": "true", text: "→" }),
      h("div", { class: "gv-resources" }, resource("Azure SQL resource", "azuresql", sqlg, "servers, databases, managed instances"), resource("Data Lake / Storage account", "azurestorage", stg, "storage accounts and data lake stores")),
      h("div", { class: "gv-standard" }, h("div", { class: "gv-standard-head", text: "Proposed tag key: confirm the standard" }), h("code", { class: "gv-key", text: `${std.key} = ${std.values.join(" | ")}` }),
        h("div", { class: "gv-chips" }, v.values.filter((x) => x.standard).map((x) => chip(x.value, n(x.resources))), nonstd ? chip("outside the standard", n(nonstd), "warn") : null))),
    h("div", { class: "gv-warnbox" }, h("b", {}, icon("alert"), "Same classification name ≠ same mechanism"),
      h("ul", {}, ["The tag stays on the Azure resource.", "It does not label SQL rows, stored files or exported documents.", "It does not encrypt or restrict access.", "Never put secrets in tags."].map((x) => h("li", { text: x }))),
      v.secretSuspects.length ? pill(`${v.secretSuspects.length} tags look like secrets`, "risk") : pill("No tag looks like a secret", "ok")),
    h("div", { class: "gv-foot" }, "Existing Azure RBAC governs tag visibility and changes.", pill(`${n(v.subscriptions.filter((s) => !s.error).length)} of ${n(v.subscriptions.length)} subscriptions read`, v.subscriptions.some((s) => s.error || s.note) ? "warn" : "ok"))));

  root.append(h("div", { class: "grid g-kpi", style: { marginBottom: "14px" } },
    kpi("Resources read", n(T.resources), `${n(T.resourceGroups)} resource groups in ${n(v.subscriptions.length)} subscriptions`),
    kpi("Resources with any tag", `${pct(T.tagged, T.resources)}%`, `${n(T.tagged)} tagged, ${n(T.untagged)} with no tag`),
    kpi("Tag names in use", n(T.keys), "across subscriptions, resource groups and resources"),
    kpi("Data resources", n(T.dataResources), "SQL, storage, data lake and other data services"),
    kpi("Classified", `${T.classifiedPct}%`, `${n(T.classified)} carry ${std.key} with a standard value`),
    kpi("Secret-looking tags", n(v.secretSuspects.length), "values are never kept")));

  root.append(h("div", { class: "section" }, h("h2", { text: "What this shows" }), tagFindings(v).map(finding)));

  root.append(h("div", { class: "section" }, h("h2", { text: "Label names and tag values" }),
    h("p", { class: "muted", text: "A tag value and a Purview label can share a name without sharing a mechanism: the tag marks the Azure resource, the label marks content. This table only shows where the names coincide." }),
    dataTable({ rows: v.crosswalk, csvName: "tag-label-names", pageSize: 10, columns: [{ key: "value", label: `${std.key} value` }, { key: "tagged", label: "Azure resources tagged", num: true, render: (r) => n(r.tagged) },
      { key: "labels", label: "Purview label with the same name", render: (r) => (r.labels.length ? r.labels.join(", ") : v.labelsKnown ? "None" : "Label definitions not read"), sort: (r) => r.labels.join() }] })));

  root.append(h("div", { class: "section" }, h("h2", { text: "Classification by service" }),
    dataTable({ rows: v.groups, csvName: "classification-by-service", pageSize: 10, columns: [
      { key: "label", label: "Service", render: (r) => GROUP_LABEL[r.group] || r.label }, { key: "total", label: "Resources", num: true, render: (r) => n(r.total) },
      { key: "classified", label: "Classified", num: true, render: (r) => n(r.classified) }, { key: "badValue", label: "Value not in standard", num: true, render: (r) => n(r.badValue) },
      { key: "otherKey", label: "Different tag name", num: true, render: (r) => n(r.otherKey) }, { key: "missing", label: "No tag", num: true, render: (r) => n(r.missing) },
      { key: "groupHas", label: "Group has a tag it lacks", num: true, render: (r) => n(r.groupHas), title: "Unclassified resources in a resource group that carries a classification tag" }] })));

  root.append(h("div", { class: "section" }, h("h2", { text: "Data resources" }),
    v.dataResources.length ? dataTable({
      rows: v.dataResources, csvName: "azure-data-resources", pageSize: 20, searchText: (r) => `${r.name} ${r.type} ${r.rg} ${r.sub} ${r.value}`,
      filters: [{ key: "state", label: "State", get: (r) => STATE_LABEL[r.state][0] }, { key: "sub", label: "Subscription" }, { key: "type", label: "Type" }],
      columns: [{ key: "name", label: "Resource" }, { key: "type", label: "Type", render: (r) => r.type.replace("microsoft.", "") }, { key: "rg", label: "Resource group" }, { key: "sub", label: "Subscription" },
        { key: "state", label: "State", render: (r) => pill(...STATE_LABEL[r.state]), sort: (r) => Object.keys(STATE_LABEL).indexOf(r.state) },
        { key: "value", label: "Tag", render: (r) => (r.key ? `${r.key} = ${r.value}` : r.groupHas ? "Resource group has one" : "-") }] })
      : h("div", { class: "banner info" }, icon("alert"), "No data resource was found.")));

  root.append(h("div", { class: "section" }, h("h2", { text: "Every tag name in use" }),
    dataTable({
      rows: v.keys, csvName: "azure-tag-names", pageSize: 15, searchText: (r) => r.key,
      onRow: (r) => openDrawer(r.key, [["On resources", n(r.resources)], ["On resource groups", n(r.groups)], ["On subscriptions", n(r.subscriptions)], ["Distinct values", n(r.distinctValues)],
        ["Hidden values", r.hiddenValues ? `${n(r.hiddenValues)} (look like secrets)` : ""]], [], h("div", { class: "section" }, h("h3", { text: "Most used values" }), r.values.length ? barList(r.values.map((x) => ({ label: x.value || "(empty)", value: x.count }))) : h("div", { class: "empty", text: "No values kept." }))),
      columns: [{ key: "key", label: "Tag name", render: (r) => h("span", {}, r.key, r.isClassification ? h("span", { class: "gv-flag", text: "classification" }) : null) }, { key: "resources", label: "Resources", num: true, render: (r) => n(r.resources) },
        { key: "groups", label: "Resource groups", num: true, render: (r) => n(r.groups) }, { key: "subscriptions", label: "Subscriptions", num: true, render: (r) => n(r.subscriptions) },
        { key: "distinctValues", label: "Distinct values", num: true, render: (r) => n(r.distinctValues) }, { key: "values", label: "Top values", render: (r) => r.values.slice(0, 3).map((x) => x.value).join(", "), sort: (r) => r.values[0]?.value || "" }] })));

  root.append(h("div", { class: "grid g-2" },
    card("Resource types with the most untagged resources", "resources with no tag at all", barList(v.types.map((x) => ({ label: x.type.replace("microsoft.", ""), value: x.total - x.tagged })).filter((x) => x.value).sort((a, b) => b.value - a.value).slice(0, 12), { warm: true })),
    card("Subscriptions", "what each one holds", dataTable({ rows: v.subscriptions, csvName: "azure-subscriptions", pageSize: 10, columns: [{ key: "name", label: "Subscription" }, { key: "resources", label: "Resources", num: true, render: (r) => n(r.resources) },
      { key: "tagged", label: "Tagged", num: true, render: (r) => n(r.tagged) }, { key: "groups", label: "Resource groups", num: true, render: (r) => n(r.groups) }, { key: "error", label: "Read", render: (r) => (r.error ? pill("Failed", "risk") : r.note ? pill("Partly", "warn") : pill("Read", "ok")) }] }))));

  if (v.secretSuspects.length) {
    root.append(h("div", { class: "section" }, h("h2", { text: "Tags that look like secrets" }),
      h("p", { class: "muted", text: "Only where the tag is and its name are listed. The value is not stored by Platform Manager." }),
      dataTable({ rows: v.secretSuspects, csvName: "secret-looking-tags", pageSize: 10, searchText: (r) => `${r.name} ${r.key} ${r.rg}`,
        columns: [{ key: "scope", label: "On" }, { key: "name", label: "Name" }, { key: "key", label: "Tag name" }, { key: "rg", label: "Resource group" }, { key: "sub", label: "Subscription" }] })));
  }
  root.append(h("p", { class: "muted" }, "Content is classified separately, with Purview labels: ", h("a", { href: "#pbilabels", text: "see Purview sensitivity labels" }), "."));
  return root;
}
