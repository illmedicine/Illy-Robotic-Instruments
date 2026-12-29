import { h, icon, pill, copyText } from "../dom.js";
import { api } from "../api.js";
import { pageHead } from "./common.js";
import { TENANTS, TENANT_IDS, SOURCES, CONNECTED, tenantBadge } from "../tenants.js";

// Reference & setup > Connect your tenant. The installer is the consultant with full rights, so this page is a short path to add a
// tenant. The permissions and prerequisites are on their own page, linked from the footer.

const KEY = "ppm.setup.v2";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const keep = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked */ } };

// Every connected tenant, with the sources it has connected and the ones it has not.
function tenantsPanel() {
  const need = { required: ["Required", "risk"], recommended: ["Recommended", "warn"], optional: ["Optional", ""] };
  return h("div", { class: "section" }, h("h2", { text: `Connected tenants (${TENANT_IDS.length})` }),
    h("p", { class: "muted", text: "Every tenant Platform Manager reads, and which sources each one has connected. A tenant does not have to connect every source: a tenant with no Azure or no Dataverse leaves those unconnected." }),
    h("div", { class: "grid g-2" }, TENANT_IDS.map((id) => {
      const t = TENANTS[id];
      const on = new Set(CONNECTED[id] || []);
      const connected = SOURCES.filter((s) => on.has(s.id));
      const missing = SOURCES.filter((s) => !on.has(s.id));
      return h("div", { class: "card tenant-card" },
        h("div", { class: "row" },
          h("div", {}, tenantBadge(id), h("b", { text: t.name }), h("div", { class: "muted", text: `${t.domain} · ${t.cloud} cloud${t.employees ? ` · ${t.employees.toLocaleString()} employees` : ""}` })),
          pill("Connected", "ok")),
        h("div", { class: "muted", text: t.licensing }),
        h("div", { class: "cap", text: `${connected.length} of ${SOURCES.length} sources connected` }),
        h("ul", { class: "src-list" }, connected.map((s) => h("li", {}, pill("Connected", "ok"), " ", s.name))),
        missing.length ? h("div", {}, h("div", { class: "cap", text: "Available, not connected" }),
          h("ul", { class: "src-list" }, missing.map((s) => h("li", {}, pill(need[s.need][0], need[s.need][1]), " ", s.name)))) : null);
    })));
}

// Adding a tenant: the installer runs four commands. The tenant and client IDs are remembered in this browser.
function addTenant() {
  const mem = { tenantId: "", clientId: "", publicUrl: "", ...load() };
  const field = (key, label, ph, help) => {
    const i = h("input", { class: "input", value: mem[key] || "", placeholder: ph, "aria-label": label });
    i.addEventListener("input", () => { mem[key] = i.value.trim(); keep(mem); paint(); });
    return h("label", { class: "fld" }, h("span", { text: label }), i, help ? h("small", { text: help }) : null);
  };
  const commands = () => [
    { title: "Create the app registration", sub: "As a Global Administrator, from the installation folder. Creates the read-only permissions and saves the secret on this machine.",
      line: `python tools/provision_entra_app.py --tenant ${mem.tenantId || "<tenant-id>"}` },
    { title: "Register the Power Platform management app", sub: "Needs a Power Platform Administrator, once per tenant.",
      line: `.\\scripts\\Register-ManagementApp.ps1 -ApplicationId ${mem.clientId || "<client-id>"}` },
    { title: "Turn on sign-in for your people", sub: "Microsoft Entra sign-in, at the address people will open.",
      line: `python tools/configure_sso.py --public-url ${mem.publicUrl || "https://<your-address>"} --apply` },
    { title: "Start Platform Manager", sub: "Then the new tenant appears in Connected tenants.", line: "python tools/server.py" },
  ];
  const list = h("div", { class: "cs-list" });
  function paint() {
    list.replaceChildren(...commands().map((c, i) => h("div", { class: "card cs-src" },
      h("div", { class: "row" }, h("div", {}, h("b", { text: `${i + 1}. ${c.title}` }), h("div", { class: "muted", text: c.sub })),
        h("button", { class: "btn sm", type: "button", onclick: (e) => copyText(c.line, e.currentTarget) }, icon("copy"), "Copy")),
      h("pre", { class: "defpre", text: c.line }))));
  }
  paint();
  return h("div", { class: "section" }, h("h2", { text: "Add a tenant" }),
    h("p", { class: "muted", text: "Run these once for each new tenant. Nothing here changes a tenant until you run a command yourself." }),
    h("div", { class: "card" }, h("div", { class: "fwhat-row" },
      field("tenantId", "Tenant ID (Directory ID)", "00000000-0000-0000-0000-000000000000", "Entra admin center, Overview"),
      field("clientId", "Client ID of the app registration", "filled in after step 1", "Shown when step 1 finishes"),
      field("publicUrl", "Address people will open", "https://platform.yourcompany.com", "Needed for sign-in"))),
    list);
}

export async function render() {
  const root = h("div", { class: "connect" }, pageHead("Connect your tenant", `${TENANT_IDS.map((id) => TENANTS[id].name).join(" and ")} are connected. To add another tenant, follow the steps below.`));
  root.append(tenantsPanel());
  root.append(addTenant());
  root.append(h("footer", { class: "sitefoot" }, h("a", { href: "#permissions", text: "Permissions and prerequisites" }),
    h("span", { class: "muted", text: "What each source reads, the Microsoft permission behind it, and what the installer needs" })));
  return root;
}

const PREREQS = [
  "A Global Administrator (or Privileged Role Administrator with Application Administrator) to create the app registration and grant admin consent. The installer is assumed to hold these rights.",
  "A Power Platform Administrator, or a Global Administrator, to register the management app for Power Platform.",
  "Microsoft Entra ID P1 or P2 for last sign-in dates and the sign-in logs.",
  "Audit log search turned on in the Microsoft Purview portal (Audit). Content can take up to 12 hours to appear after the first subscription.",
  "A Fabric Administrator to allow the read-only admin APIs for Power BI, and the gateway settings for Fabric.",
  "An Owner or User Access Administrator on each Azure subscription, to grant Reader and Cost Management Reader to the app.",
  "An Environment Admin in each Dataverse environment to add the app as an application user.",
];

// The appendix: every source, the Microsoft permissions it needs, and the prerequisites above.
export async function appendix() {
  const g = await api.setup.guide();
  const root = h("div", { class: "connect" }, pageHead("Permissions and prerequisites", "What each source reads and the Microsoft permission behind it. The installer needs the rights below once, to grant them."));
  root.append(h("div", { class: "section card" }, h("h2", { text: "Prerequisites" }), h("ul", { class: "cs-ul" }, PREREQS.map((t) => h("li", { text: t })))));
  root.append(h("div", { class: "section" }, h("h2", { text: "Sources and permissions" }),
    h("div", { class: "tablewrap" }, h("table", { class: "dt" },
      h("thead", {}, h("tr", {}, ["Source", "Needed", "What it reads", "Microsoft permissions or roles", "Set up with"].map((c) => h("th", { text: c })))),
      h("tbody", {}, g.sources.map((s) => h("tr", {},
        h("td", { text: s.name }),
        h("td", {}, pill(s.required ? "Required" : "Optional", s.required ? "risk" : "")),
        h("td", { class: "muted", text: s.reads }),
        h("td", {}, s.perms.length ? s.perms.map((p) => h("div", {}, h("code", { text: p.name }), h("span", { class: "muted", text: ` ${p.resource}${p.optional ? ", optional" : ""}` }))) : h("span", { class: "muted", text: "None" })),
        h("td", { class: "muted", text: s.global[0] || "" }))))))));
  root.append(h("footer", { class: "sitefoot" }, h("a", { href: "#connect", text: "Back to Connect your tenant" })));
  return root;
}
