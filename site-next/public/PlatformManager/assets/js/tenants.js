import { h } from "./dom.js";

// Connected tenants and the tenant scope the person is viewing.
//
// The scope is one of "acme" (ACME CORP only), "illy" (Illy Robotic Instruments only) or "both". It defaults to "both" and is
// remembered in this browser once the person moves the switch, so it stays put across every screen and across restarts
// until they move it again.

export const TENANTS = {
  acme: {
    id: "acme", name: "ACME CORP", short: "ACME", domain: "example.com", cloud: "Commercial",
    licensing: "Microsoft 365 E5 and E3, Power Platform, Power BI, Dynamics 365, Microsoft 365 Copilot",
  },
  illy: {
    id: "illy", name: "Illy Robotic Instruments", short: "ILLY", domain: "illyrobotic-ai.com", cloud: "GCC", employees: 3500,
    licensing: "Microsoft 365 E5 Community with Entra ID P1, Microsoft 365 Copilot, Power Automate Premium, Power BI Pro",
  },
};
export const TENANT_IDS = ["acme", "illy"];

// Every source the product can read, and how it is needed. "required" comes first, then "recommended", then "optional".
export const SOURCES = [
  { id: "entra", name: "Entra ID sign-in", need: "required" },
  { id: "m365", name: "Microsoft 365 apps (Exchange, Teams, Planner, Forms)", need: "recommended" },
  { id: "sharepoint", name: "SharePoint & OneDrive", need: "recommended" },
  { id: "copilot", name: "Microsoft 365 Copilot", need: "recommended" },
  { id: "powerplatform", name: "Power Apps & Power Automate", need: "recommended" },
  { id: "dataverse", name: "Dataverse", need: "recommended" },
  { id: "powerbi", name: "Power BI & Fabric", need: "optional" },
  { id: "dynamics", name: "Dynamics 365", need: "optional" },
  { id: "azure", name: "Azure subscriptions & cost", need: "optional" },
  { id: "datalake", name: "Data lake (OneLake / ADLS)", need: "optional" },
  { id: "foundry", name: "Azure AI Foundry", need: "optional" },
  { id: "servicenow", name: "ServiceNow", need: "optional" },
];
// Which sources each tenant has connected. A tenant with no Azure or no Dataverse simply does not connect them.
export const CONNECTED = {
  acme: ["entra", "m365", "sharepoint", "copilot", "powerplatform", "dataverse", "powerbi", "dynamics", "azure", "datalake", "foundry", "servicenow"],
  illy: ["entra", "m365", "sharepoint", "copilot", "powerplatform", "powerbi"],
};

export const SCOPES = ["acme", "both", "illy"];
const KEY = "ppm-tenant-scope";
let current = (() => {
  try {
    const v = localStorage.getItem(KEY);
    return SCOPES.includes(v) ? v : "both";
  } catch {
    return "both";
  }
})();
const subs = new Set();

export const scope = () => current;
export const tenantIds = (s = current) => (s === "both" ? TENANT_IDS : [s]);

// Moves the scope and remembers it. Listeners run only when the scope actually changes.
export function setScope(s) {
  if (!SCOPES.includes(s) || s === current) return false;
  current = s;
  try { localStorage.setItem(KEY, s); } catch { /* storage blocked: the scope still holds for this visit */ }
  subs.forEach((fn) => fn(s));
  return true;
}
export function onScope(fn) { subs.add(fn); }

// A small tag that says which tenant a row belongs to.
export function tenantBadge(id) {
  const t = TENANTS[id];
  return h("span", { class: `tbadge tbadge-${id}`, title: t ? t.name : id, text: t ? t.short : String(id).toUpperCase() });
}
