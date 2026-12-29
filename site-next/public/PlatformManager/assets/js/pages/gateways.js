import { h, fmt, icon, pill } from "../dom.js";
import { api } from "../api.js";
import { dataTable, openDrawer } from "../ui.js";
import { pageHead, noData } from "./common.js";

// Power BI & Fabric > Govern: the on-premises gateways and their connections. How full each gateway is against its limit of people and groups, who holds which role,
// and which connections are idle, duplicated or owned by one person. Read through the Fabric API with the roles Platform Manager's group holds on each gateway.

const n = (v) => (v == null ? "-" : fmt.n(v));
const TYPE = { User: "Person", Group: "Group", ServicePrincipal: "App", EntireTenant: "Everyone" };
const kpi = (label, value, note, onclick, tone) => h("div", { class: "card kpi" + (tone ? " " + tone : ""), style: { cursor: onclick ? "pointer" : "default" }, onclick },
  h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "note", text: note || "" }));
const card = (title, sub, ...body) => h("div", { class: "card" }, h("h3", {}, title, sub ? h("span", { class: "sub", text: sub }) : null), ...body);
const GONE = "Removed or unreadable"; // what the collector names a holder it cannot find in Entra ID
const holder = (w) => (w.name === GONE ? "Not found in Entra ID" : w.enabled === false ? `${w.name} (disabled)` : w.name);
const accountState = (a) => (a.enabled === false ? (a.name === GONE ? "Not found in Entra ID" : "Disabled") : "Active");
const flagPill = (v, code) => pill(v.flagInfo[code].label, v.flagInfo[code].tone);

async function load(ctx, body, draw) {
  let v;
  try { v = await api.fabricGateways(); } catch (e) {
    body.replaceChildren(e.status === 404 ? noData(ctx, "pbigateways", "The Power BI gateways") : h("div", { class: "banner error" }, icon("alert"), e.message));
    return;
  }
  const kids = [];
  for (const w of v.warnings || []) kids.push(h("div", { class: "banner warn" }, icon("alert"), w));
  body.replaceChildren(...kids, ...draw(v));
}

export async function overview(ctx) {
  const root = h("div", {}, pageHead("Gateways", "Each on-premises gateway, how full it is against the limit of people and groups, and who holds access."));
  const body = h("div");
  root.append(body);
  await load(ctx, body, (v) => {
    const T = v.totals, kids = [];
    kids.push(h("div", { class: "banner info" }, icon("alert"), `Only the gateways where Platform Manager's security group holds a role are listed. Read ${fmt.dt(v.asOf)}. A gateway runs out of places at ${n(v.limit)} people and groups together, and a group counts as one. The count here is the holders the Fabric API lists; the portal's own counter (Manage users) can be a little higher, so go by the portal's figure when a gateway is close to full.`));
    for (const f of v.findings) kids.push(h("div", { class: "banner " + (f.tone === "risk" ? "error" : f.tone === "warn" ? "demo" : "info") }, icon("alert"), f.text));
    kids.push(h("div", { class: "grid g-kpi" },
      kpi("Gateways read", n(T.gateways), "with a role for the app"), kpi("People and groups holding access", n(T.principals), `${n(T.people)} people, ${n(T.groups)} groups`),
      kpi("Fullest gateway", T.fullest == null ? "-" : `${T.fullest}%`, `of its ${n(v.limit)} places`, null, T.fullest >= 90 ? "bad" : ""), kpi("Connections", n(T.connections), `${n(T.neverUsed + T.idle180)} never used or idle 180+ days`)));
    kids.push(h("div", { class: "grid g-2" }, v.gateways.map((g) => card(g.name, g.typeLabel,
      g.assignmentsRead ? h("div", {},
        h("div", { style: { display: "flex", justifyContent: "space-between", fontSize: "13px" } }, h("span", { text: `${n(g.principals)} of ${n(g.limit)} places used` }), pill(`${n(g.free)} free`, g.band === "ok" ? "ok" : g.band)),
        h("div", { class: "progress", role: "img", "aria-label": `${g.pct}% of the limit` }, h("div", { class: g.band === "ok" ? "" : "hot", style: { width: Math.min(100, g.pct) + "%" } })),
        h("dl", { class: "kv", style: { marginTop: "12px" } },
          h("dt", { text: "People" }), h("dd", { text: n(g.people) }), h("dt", { text: "Groups" }), h("dd", { text: n(g.groups) }),
          h("dt", { text: "Admin" }), h("dd", { text: n(g.roles.Admin) }), h("dt", { text: "Connection creator" }), h("dd", { text: n(g.roles.ConnectionCreator + g.roles.ConnectionCreatorWithResharing) }),
          h("dt", { text: "Connections" }), h("dd", { text: `${n(g.connections)} (${n(g.neverUsed)} never used, ${n(g.idle180)} idle 180+ days)` }),
          h("dt", { text: "Version" }), h("dd", { text: g.version || "-" })),
        g.disabledPeople ? h("p", { class: "muted", text: `${n(g.disabledPeople)} of the people are disabled or no longer in Entra ID.` }) : null)
        : h("div", { class: "banner info" }, icon("alert"), "Who holds access to this gateway was not read.")))));
    const rows = v.gateways.flatMap((g) => g.access.map((a) => ({ gateway: g.name, ...a, who: holder(a), typeLabel: TYPE[a.type] || a.type, roleLabel: v.roleLabel[a.role] || a.role, status: accountState(a) })));
    kids.push(h("div", { class: "section" }, h("h2", { text: "Who holds access" }), h("p", { class: "muted", text: "Every person, group and app holding a role on a gateway. Giving a team's access to one group takes one place instead of one for each person." }),
      dataTable({ rows, csvName: "gateway-access", pageSize: 20, searchText: (r) => `${r.gateway} ${r.who} ${r.upn} ${r.roleLabel}`,
        filters: [{ key: "gateway", label: "Gateway" }, { key: "typeLabel", label: "Holder" }, { key: "roleLabel", label: "Role" }, { key: "status", label: "Account" }],
        columns: [{ key: "gateway", label: "Gateway" }, { key: "who", label: "Name" }, { key: "upn", label: "Sign-in name", render: (r) => r.upn || "-" }, { key: "typeLabel", label: "Holder", render: (r) => pill(r.typeLabel, r.type === "Group" ? "ok" : "") },
          { key: "roleLabel", label: "Role" }, { key: "status", label: "Account", render: (r) => (r.enabled === false ? pill(r.status, "risk") : r.status) }] })));
    return kids;
  });
  return root;
}

function detail(v, c) {
  const flags = c.flags.length ? h("div", { class: "section" }, h("h3", { text: "What stands out" }),
    c.flags.map((f) => h("p", {}, flagPill(v, f), " ", h("span", { class: "muted", text: v.flagInfo[f].why })))) : h("div", { class: "note", text: "Nothing stands out about this connection." });
  const access = c.assignmentsRead ? dataTable({ rows: c.access.map((a) => ({ ...a, who: holder(a), typeLabel: TYPE[a.type] || a.type, roleLabel: v.roleLabel[a.role] || a.role })), csvName: "connection-access", pageSize: 12,
    columns: [{ key: "who", label: "Name" }, { key: "typeLabel", label: "Holder" }, { key: "roleLabel", label: "Role" }] }) : h("div", { class: "note", text: "Who holds access was not read." });
  openDrawer(c.name || c.id, [["Gateway", c.gateway], ["Connection type", c.type], ["Server or address", c.path], ["Credential", c.credential], ["Single sign-on", c.sso === "None" ? "" : c.sso], ["Privacy level", c.privacy],
    ["Created", fmt.date(c.created)], ["Last used", c.lastUsed ? `${fmt.date(c.lastUsed)} (${n(c.idleDays)} days ago)` : "never"], ["Bound to an item", c.lastBound ? fmt.date(c.lastBound) : "no"],
    ["Owners", c.owners.map(holder).join(", ")], ["Connection ID", c.id]], [], h("div", {}, flags, h("div", { class: "section" }, h("h3", { text: "Who holds access" }), access)));
}

export async function connections(ctx) {
  const root = h("div", {}, pageHead("Gateway connections", "Every connection on the gateways Platform Manager can read, who owns it, when it was last used, and what stands out."));
  const body = h("div");
  root.append(body);
  await load(ctx, body, (v) => {
    const T = v.totals, holderTable = h("div"), pick = h("select", { class: "select", "aria-label": "Show", onchange: (e) => { flag = e.target.value; drawTable(); } },
      h("option", { value: "", text: "Show: all connections" }), Object.entries(v.flagInfo).map(([k, f]) => h("option", { value: k, text: `Show: ${f.label}` })));
    let flag = "";
    const set = (code) => { flag = code; pick.value = code; drawTable(); };
    function drawTable() {
      const rows = flag ? v.connections.filter((c) => c.flags.includes(flag)) : v.connections;
      holderTable.replaceChildren(h("div", { class: "toolbar" }, pick, h("span", { class: "count", text: `${n(rows.length)} of ${n(v.connections.length)} connections` })), dataTable({
        rows, csvName: "gateway-connections", pageSize: 25, onRow: (c) => detail(v, c), searchText: (c) => `${c.name} ${c.path} ${c.gateway} ${c.type} ${c.owners.map((o) => o.name).join(" ")}`,
        filters: [{ key: "gateway", label: "Gateway" }, { key: "type", label: "Type" }, { key: "credential", label: "Credential" }],
        columns: [{ key: "name", label: "Connection", render: (c) => h("span", { class: "gv-trim", title: c.name, text: c.name }) }, { key: "gateway", label: "Gateway" }, { key: "type", label: "Type" },
          { key: "path", label: "Server or address", render: (c) => h("span", { class: "gv-trim", title: c.path, text: c.path || "-" }) },
          { key: "owner", label: "Owner", render: (c) => (c.assignmentsRead ? c.owners.map(holder).join(", ") || "-" : "not read"), sort: (c) => c.owners[0]?.name || "" },
          { key: "holders", label: "Holders", num: true, render: (c) => (c.assignmentsRead ? `${n(c.people)} / ${n(c.groups)}` : "-"), title: "People other than the owner / groups", sort: (c) => c.holders },
          { key: "lastUsed", label: "Last used", render: (c) => (c.lastUsed ? fmt.date(c.lastUsed) : h("span", { class: "muted", text: "never" })), sort: (c) => c.lastUsed || "" },
          { key: "flags", label: "What stands out", render: (c) => h("span", { class: "flags" }, c.flags.filter((f) => f !== "unread").slice(0, 2).map((f) => flagPill(v, f)), c.flags.length > 2 ? pill(`+${c.flags.length - 2}`) : null), sort: (c) => c.score }] }));
    }
    drawTable();
    return [
      h("div", { class: "banner info" }, icon("alert"), `Read ${fmt.dt(v.asOf)}. A connection is only listed if the app holds a role on its gateway. Last used is the last time its saved credentials were used by anyone; "never" means none is recorded. Nothing is changed from here: deleting or regrouping happens in the Power BI portal.`),
      h("div", { class: "grid g-kpi" },
        kpi("Never used", n(T.neverUsed), `of ${n(T.connections)} connections, no credential use recorded`, () => set("never-used"), T.neverUsed ? "bad" : ""),
        kpi("Idle 180+ days", n(T.idle180), "last used over six months ago", () => set("idle-180")), kpi("Duplicates", n(T.duplicateConnections), `${n(T.duplicateSets)} servers repeated on one gateway`, () => set("duplicate")),
        kpi("One owner", n(T.soleOwner), "one person, no group", () => set("sole-owner")), kpi("People only", n(T.noGroup), "no group holds access", () => set("no-group")),
        kpi("Owner left", n(T.ownerGone), "owner disabled or removed", () => set("owner-gone"), T.ownerGone ? "bad" : "")),
      h("div", { class: "section" }, h("h2", { text: "Connections" }), holderTable)];
  });
  return root;
}
