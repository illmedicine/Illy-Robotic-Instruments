import { h, icon, fmt, pill } from "../dom.js";
import { api } from "../api.js";
import { pageHead } from "./common.js";
import { dataTable } from "../ui.js";
import { rosterSection } from "./roster.js";

const ROLE_TONE = { admin: "risk", contracts: "warn", user: "info" };
const EVENT = { signin: ["Signed in", "ok"], signout: ["Signed out", ""], denied: ["Refused", "risk"], blocked: ["Address blocked", "risk"],
  "role-added": ["Role added", "ok"], "role-removed": ["Role removed", "warn"], "role-change-refused": ["Role change refused", "risk"], "group-viewed": ["Group opened", ""], "group-reviewed": ["Group reviewed", ""], "people-find": ["People search", ""] };
const SNIPPET = `"sso": {
  "enabled": true,
  "publicUrl": "https://<this-server>:8780",
  "defaultRole": "user",
  "roles": {
    "admin":     { "appRole": "Admin",     "users": ["you@example.com"], "groups": [] },
    "contracts": { "appRole": "Contracts", "users": [], "groups": ["<group object id>"] },
    "user":      { "appRole": "User",      "users": [], "groups": [] }
  }
},
"tls": { "certFile": "config/tls/server.pem", "keyFile": "config/tls/server.key" }`;

function table(cols, rows, empty) {
  if (!rows.length) return h("div", { class: "empty", text: empty });
  return h("table", { class: "dt wrap" }, h("thead", {}, h("tr", {}, cols.map((c) => h("th", { text: c })))), h("tbody", {}, rows));
}

function setup() {
  return h("div", { class: "card" }, h("h3", { text: "Sign-in is not switched on" }),
    h("p", { text: "Everyone who can reach this address is treated as an administrator. Turn sign-in on to use company accounts and the three roles." }),
    h("ol", { class: "steps" },
      h("li", { text: "Serve the site over HTTPS: add a tls section with a certificate, or put an HTTPS reverse proxy in front. Microsoft Entra only accepts https redirect addresses (http is allowed for localhost only)." }),
      h("li", { text: "Register the redirect address and the three app roles on the Entra application: python tools\\configure_sso.py --public-url https://<this-server>:8780" }),
      h("li", { text: "Give people a role: assign users or groups to the roles under Enterprise applications, Users and groups, or list addresses and group ids in the config." }),
      h("li", { text: "Add the sso section below to config/powerplatform.json and restart the service. Keep your own address under admin so you cannot lock yourself out." })),
    h("pre", { class: "defpre", text: SNIPPET }));
}

function clientsSection(access) {
  const isLocal = (ip) => ip === "127.0.0.1" || ip === "::1";
  return h("div", { class: "section" }, h("h2", { text: "Who has opened Platform Manager" }),
    h("p", { class: "muted", text: `${access.clients.length} client${access.clients.length === 1 ? "" : "s"} since ${fmt.dt(access.since)}. The machine name comes from reverse DNS, so it is blank when DNS has no record for that address.` }),
    access.clients.length ? dataTable({
      rows: access.clients, csvName: "platform-manager-access",
      searchText: (c) => `${c.ip} ${c.host} ${(c.people || []).join(" ")}`,
      columns: [
        { key: "people", label: "Signed in as", sort: (c) => (c.people || []).join(", "), csv: (c) => (c.people || []).join("; "), render: (c) => ((c.people || []).length ? c.people.join(", ") : h("span", { class: "muted", text: "-" })) },
        { key: "host", label: "Machine name", sort: (c) => c.short || "", csv: (c) => c.host,
          render: (c) => h("span", { title: c.host || "" }, c.short || h("span", { class: "muted", text: "(no DNS name)" }), isLocal(c.ip) ? h("span", { class: "muted", text: " this server" }) : "") },
        { key: "ip", label: "IP address" },
        { key: "firstSeen", label: "First seen", render: (c) => fmt.dt(c.firstSeen) },
        { key: "lastSeen", label: "Last seen", sort: (c) => c.lastSeen, render: (c) => h("span", { title: fmt.dt(c.lastSeen), text: fmt.ago(c.lastSeen) }) },
        { key: "visits", label: "Page loads", num: true },
        { key: "requests", label: "Requests", num: true },
      ],
    }) : h("div", { class: "empty", text: "Nobody has connected yet." }));
}

function refusedSection(recent, reload) {
  const note = h("div", {});
  const people = new Map();
  for (const e of recent || []) {
    if (e.event !== "denied") continue;
    const typed = e.account || ((/typed '([^']*)'/.exec(e.detail || "") || [])[1] || "");
    const key = (e.upn || typed || e.pc || e.ip || "?").toLowerCase();
    const p = people.get(key) || { name: "", upn: "", account: "", listed: "", noRole: false, pcs: new Set(), ips: new Set(), count: 0, last: e.time };
    p.name = p.name || e.name || ""; p.upn = p.upn || e.upn || ""; p.account = p.account || typed; p.listed = p.listed || e.listed || "";
    p.noRole = p.noRole || /^no role/.test(e.detail || "");
    if (e.pc) p.pcs.add(e.pc);
    if (e.ip) p.ips.add(e.ip);
    p.count += 1;
    if (e.time > p.last) p.last = e.time;
    people.set(key, p);
  }
  const rows = [...people.values()].sort((a, b) => (b.last > a.last ? 1 : -1));
  const next = (p) => {
    if (p.listed) return `Already listed (${p.listed}); Windows still refused the logon. The access sync adds them to this server's Remote Desktop Users group within 5 minutes; if it keeps happening, check their password or whether the account is locked.`;
    if (p.noRole) return "Signed in but has no role here: give them access.";
    if (p.name) return "Not on any role, so the server's logon right is missing: give them access and Windows will accept them.";
    return "Not found in the directory: ask what they typed, or whether it is a domain account.";
  };
  return h("div", { class: "section" }, h("h2", { text: "Refused sign-ins by person" }),
    h("p", { class: "muted", text: "Who was refused lately, from what they typed at the Windows prompt matched to the directory, with the PC and address it came from. Give access adds them as a User; change the role above if they need more." }), note,
    h("div", { class: "card" }, table(["Person", "Typed", "PC", "Address", "Refused", "Last", "What to do", ""], rows.map((p) => {
      const go = p.upn.includes("@") && !p.listed ? h("button", { class: "btn primary", type: "button", "aria-label": `Give ${p.name || p.upn} access` }, "Give access") : null;
      if (go) go.addEventListener("click", async () => {
        go.disabled = true;
        try { await api.rosterPost("add", { role: "user", upn: p.upn }); reload(); } catch (e) { go.disabled = false; note.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); }
      });
      return h("tr", {}, h("td", {}, p.name ? h("b", { text: p.name }) : h("span", { class: "muted", text: "Unknown" }), p.upn ? h("div", { class: "muted", text: p.upn }) : null),
        h("td", { text: p.account || "-" }), h("td", { text: [...p.pcs].join(", ") || "-" }), h("td", { text: [...p.ips].join(", ") || "-" }), h("td", { class: "num", text: fmt.n(p.count) }),
        h("td", { title: fmt.dt(p.last), text: fmt.ago(p.last) }), h("td", { class: "muted", text: next(p) }), h("td", {}, go));
    }), "Nobody has been refused lately.")));
}

export async function render() {
  const root = h("div", {}, pageHead("Users & roles", "Who can open Platform Manager, what each role allows, and who has signed in."));
  let a;
  try {
    a = await api.authAudit();
  } catch (e) {
    return root.append(h("div", { class: "banner error" }, e.status === 404 ? "The running server does not have sign-in yet: restart it to turn it on." : e.message)), root;
  }
  if (!a.enabled) return root.append(setup()), root;

  root.append(h("div", { class: "grid g-2" },
    h("div", { class: "card" }, h("h3", {}, icon("shield"), "Sign-in", pill("On", "ok")),
      h("dl", { class: "kv" }, [["Address", a.publicUrl], ["People with no role", a.defaultRole ? `Get the ${a.defaultRole} role` : "Are refused"],
        ["Session length", `${a.sessionHours} hours, or ${a.idleMinutes} minutes idle`]].flatMap(([k, v]) => [h("dt", { text: k }), h("dd", { text: v })]))),
    h("div", { class: "card" }, h("h3", { text: "How people get a role" }),
      h("p", { class: "muted", text: "In order of strength: named in the config, an app role assigned in Entra, or membership of a listed group. The highest role found wins. A change reaches a person at their next sign-in." }))));

  root.append(h("div", { class: "section" }, h("h2", { text: "Roles" }), h("div", { class: "card" }, table(["Role", "What it allows", "Entra app role", "Listed groups", "Listed people", "Listed domains"],
    a.roles.map((r) => h("tr", {}, h("td", {}, pill(r.label, ROLE_TONE[r.role])), h("td", { text: r.summary }), h("td", { text: r.appRole }),
      h("td", { class: "num", text: fmt.n(r.groups) }), h("td", { class: "num", text: fmt.n(r.users) }), h("td", { text: (r.domains || []).join(", ") || "-" }))), "No roles."))));

  root.append(await rosterSection(a.recent, () => render().then((n) => root.replaceWith(n))));
  root.append(refusedSection(a.recent, () => render().then((n) => root.replaceWith(n))));

  root.append(h("div", { class: "section" }, h("h2", { text: `People who have signed in (${(a.people || []).length})` }),
    h("p", { class: "muted", text: "One row per person, newest first, from the sign-in audit. A person with several open sessions (a few tabs or computers) is counted once." }),
    h("div", { class: "card" }, table(["Person", "Role", "Last signed in", "First signed in", "Sign-ins", "Open now", "Computers"],
      (a.people || []).map((p) => h("tr", {}, h("td", {}, h("b", { text: p.name || p.upn }), p.name ? h("div", { class: "muted", text: p.upn }) : null), h("td", {}, p.role ? pill(p.role, ROLE_TONE[p.role]) : "-"),
        h("td", { title: fmt.dt(p.last), text: fmt.ago(p.last) }), h("td", { title: fmt.dt(p.first), text: fmt.date(p.first) }), h("td", { class: "num", text: fmt.n(p.count) }),
        h("td", {}, p.now ? pill(`${p.now} session${p.now === 1 ? "" : "s"}`, "ok") : "-"), h("td", { class: "muted", text: p.pcs.join(", ") || "-" }))), "Nobody has signed in yet."))));

  root.append(h("div", { class: "section" }, h("h2", { text: `Signed in now (${a.sessions.length})` }), h("div", { class: "card" }, table(["Person", "Role", "Signed in", "Last active"],
    a.sessions.map((s) => h("tr", {}, h("td", {}, h("b", { text: s.name || s.upn }), h("div", { class: "muted", text: s.upn })), h("td", {}, pill(s.role, ROLE_TONE[s.role])),
      h("td", { title: fmt.dt(s.since), text: fmt.ago(s.since) }), h("td", { title: fmt.dt(s.last), text: fmt.ago(s.last) }))), "Nobody is signed in."))));

  root.append(h("div", { class: "section" }, h("h2", { text: "Recent sign-ins" }),
    h("p", { class: "muted", text: "Kept in data/auth_audit.jsonl on the server. A refusal means the person signed in to Microsoft but has no role here, or the sign-in could not be verified." }),
    h("div", { class: "card" }, table(["When", "Event", "Person", "Role", "From", "PC", "Detail"],
      a.recent.map((e) => { const [label, tone] = EVENT[e.event] || [e.event, ""]; return h("tr", {}, h("td", { title: fmt.dt(e.time), text: fmt.ago(e.time) }), h("td", {}, pill(label, tone)),
        h("td", {}, e.name && e.name !== e.upn ? h("b", { text: e.name }) : null, e.upn ? h("div", { class: e.name && e.name !== e.upn ? "muted" : "", text: e.upn }) : h("span", { text: "-" })),
        h("td", { text: e.role || "-" }), h("td", { text: e.ip || "-" }), h("td", { text: e.pc || "-" }), h("td", { class: "muted", text: e.detail || "" })); }), "No sign-ins recorded yet."))));

  const access = await api.access().catch(() => null);
  if (access) root.append(clientsSection(access));
  return root;
}
