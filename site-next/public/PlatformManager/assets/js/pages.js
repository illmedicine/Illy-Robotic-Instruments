import { h } from "./dom.js";
import * as overview from "./pages/overview.js";
import * as inv from "./pages/inventory.js";
import * as people from "./pages/people.js";
import * as gov from "./pages/governance.js";
import * as build from "./pages/build.js";
import * as savings from "./pages/savings.js";
import * as licenseestate from "./pages/licenseestate.js";
import * as dlp from "./pages/dlp.js";
import * as remediation from "./pages/remediation.js";
import * as imports from "./pages/imports.js";
import * as fabric from "./pages/fabric.js";
import * as fabrictopology from "./pages/fabrictopology.js";
import * as fabricsources from "./pages/fabricsources.js";
import * as gateways from "./pages/gateways.js";
import * as tableauestate from "./pages/tableauestate.js";
import * as govern from "./pages/govern.js";
import * as contractregister from "./pages/contractregister.js";
import * as findpeople from "./pages/findpeople.js";
import * as starthere from "./pages/starthere.js";
import * as servicenow from "./pages/servicenow.js";
import * as issuetriage from "./pages/issuetriage.js";
import * as reference from "./pages/reference.js";
import * as workspace from "./pages/workspace.js";
import * as dynamics from "./pages/dynamics.js";
import * as m365 from "./pages/m365.js";
import { page as peoplePage } from "./pages/peopleusage.js";
import * as person from "./pages/person.js";
import * as personuse from "./pages/personuse.js";
import * as products from "./pages/products.js";
import * as spend from "./pages/spend.js";
import * as privacy from "./pages/privacy.js";
import * as home from "./pages/home.js";
import * as groups from "./pages/groups.js";
import * as analyzer from "./pages/analyzer.js";
import * as assistant from "./pages/assistant.js";
import * as mine from "./pages/me.js";
import * as access from "./pages/access.js";
import * as foundry from "./pages/foundry.js";
import * as azure from "./pages/azure.js";
import * as foundryagents from "./pages/foundryagents.js";
import * as foundrytopo from "./pages/foundrylandscape.js";
import * as foundryspend from "./pages/foundryspend.js";
import * as connect from "./pages/connect.js";
import * as capacity from "./pages/capacity.js";
import * as capacityreport from "./pages/capacityreport.js";

// One main menu per Microsoft product. `top` pages sit above the products; `product` starts a menu; `section` starts a
// labelled run (Inventory, People, Govern, Optimize...) inside it. Page ids are the URLs, so moving a page never breaks a link.
// This list is shared by the application (main.js) and by the standalone HTML snapshots (staticmain.js).
export const PAGES = [
  { top: true, id: "start", label: "Start here", icon: "home", render: starthere.page },
  { top: true, id: "overview", tenants: true, label: "Overview", icon: "home", render: overview.render },
  { top: true, id: "me", label: "My overview", icon: "users", render: mine.render },
  { top: true, id: "findpeople", tenants: true, label: "Find people", icon: "search", render: findpeople.render },
  { top: true, id: "issuetriage", label: "Triage an issue", icon: "shield", render: issuetriage.render },
  { hidden: true, id: "person", label: "Person", icon: "users", render: person.page },
  { hidden: true, id: "personuse", label: "Person activity", icon: "users", render: personuse.page },
  { hidden: true, id: "privacy", label: "Privacy & security", icon: "shield", render: privacy.render },
  { hidden: true, id: "home", label: "Home", icon: "home", render: home.page },
  // The pages that used to be separate Build entries now live on one Build page per product; the old addresses still work.
  ...Object.entries({ m365builder: "m365build", m365recipes: "m365build/recipes", aibuilder: "ppbuild/new", flowrepair: "ppbuild/fix", flowbrowser: "ppbuild/edit", builder: "ppbuild/recipes",
    pbibuilder: "pbibuild", pbirecipes: "pbibuild/recipes", dynbuilder: "dynbuild", dynrecipes: "dynbuild/recipes", spbuilder: "spbuild", sprecipes: "spbuild/recipes",
    copilotbuilder: "copilotbuild", copilotrecipes: "copilotbuild/recipes",
    fabricflow: "fabric", support: "start" }).map(([id, redirect]) => ({ hidden: true, id, redirect, label: "Build", icon: "flow" })),

  { product: "Microsoft 365", section: "Monitor", id: "m365activity", label: "App activity", icon: "chart", render: m365.render },
  { section: "People", id: "m365people", tenants: true, label: "Usage", icon: "users", render: peoplePage("m365", "Microsoft 365 usage by person", "Who has used Teams, Exchange, SharePoint, OneDrive, Copilot and the other Microsoft 365 apps, and when. Licensed people with no activity show as No activity.", "m365-usage") },
  { id: "groups", label: "Group lookup", icon: "users", render: groups.render },
  { id: "analyzer", label: "Insights Analyzer", icon: "chart", render: analyzer.render },
  { section: "Govern", id: "purviewmap", label: "Data Map", icon: "database", render: gov.purviewMap },
  { hidden: true, id: "licencewaste", redirect: "savings", label: "Savings & insights", icon: "chart" },
  { section: "Plan", id: "capacityplanner", label: "Capacity planner", icon: "users", render: capacity.render },
  { id: "capacityreport", label: "Capacity report", icon: "chart", render: capacityreport.render },
  { section: "Build", id: "m365build", label: "Build", agent: "Microsoft 365", icon: "flow", render: build.page("m365") },

  { product: "Power Platform", section: "Monitor", id: "ppsummary", label: "Summary", icon: "home", render: overview.powerPlatform },
  { id: "flows", label: "Cloud flows", icon: "flow", render: inv.flows },
  { id: "apps", label: "Apps", icon: "app", render: inv.apps },
  { id: "connections", label: "Connections", icon: "plug", render: inv.connections },
  { id: "environments", label: "Environments", icon: "env", render: inv.environments },
  { section: "People", id: "licensing", tenants: true, label: "Licensing", icon: "license", render: people.licensing },
  { id: "usage", label: "Usage", icon: "chart", render: people.usage },
  { section: "Govern", id: "governance", label: "Governance", icon: "shield", render: gov.governance, badge: true },
  { id: "dlp", label: "DLP", icon: "shield", render: dlp.render },
  { id: "remediation", label: "Remediation", icon: "terminal", render: remediation.render },
  { section: "Optimize", id: "savings", label: "Savings & insights", icon: "chart", render: savings.render },
  { id: "ppspend", label: "Spend & capacity", icon: "env", render: spend.capacity },
  { section: "Build", id: "ppbuild", label: "Build, fix & edit", agent: "Power Platform", icon: "flow", render: build.page("powerplatform") },

  { product: "Power BI & Fabric", section: "Monitor", id: "pbiactivity", label: "Activity & capacities", icon: "chart", render: people.powerBi },
  { section: "People", id: "pbipeople", tenants: true, label: "Usage", icon: "users", render: peoplePage("powerbi", "Power BI usage by person", "Who has used Power BI and when, from the Power BI activity log.", "powerbi-usage") },
  { section: "Govern", id: "pbilabels", label: "Purview sensitivity labels", icon: "shield", render: govern.labels },
  { id: "pbitags", label: "Azure resource tags", icon: "database", render: govern.tags },
  { id: "pbigateways", label: "Gateways", icon: "plug", render: gateways.overview },
  { id: "pbiconnections", label: "Gateway connections", icon: "database", render: gateways.connections },
  { section: "Optimize", id: "fabric", label: "Fabric planner", icon: "chart", render: fabric.render },
  { section: "Optimize", id: "fabrictopology", label: "Migration topology", icon: "env", render: fabrictopology.render },
  { id: "fabricsources", label: "Data sources to migrate", icon: "database", render: fabricsources.render },
  { id: "tableauestate", label: "Tableau estate", icon: "database", render: tableauestate.render },
  { section: "Build", id: "pbibuild", label: "Build", agent: "Power BI & Fabric", icon: "flow", render: build.page("powerbi") },

  { product: "Dynamics 365", section: "People", id: "dynamics", label: "Usage", icon: "users", render: dynamics.render },
  { section: "Build", id: "dynbuild", label: "Build", agent: "Dynamics 365", icon: "flow", render: build.page("dynamics") },

  { product: "SharePoint", section: "Monitor", id: "spactivity", label: "Activity", icon: "chart", render: products.sharepoint },
  { section: "People", id: "sppeople", tenants: true, label: "Usage", icon: "users", render: peoplePage("sharepoint", "SharePoint usage by person", "Who has worked in SharePoint sites and OneDrive, and when. Licensed people with no activity show as No activity. Pick a person for the sites they used and their sharing changes.", "sharepoint-usage") },
  { section: "Build", id: "spbuild", label: "Build", agent: "SharePoint", icon: "flow", render: build.page("sharepoint") },

  { product: "Microsoft Copilot", section: "Monitor", id: "copilotactivity", label: "Activity", icon: "chart", render: products.copilot },
  { id: "copilotspend", label: "Spend", icon: "license", render: spend.copilot },
  { section: "People", id: "copilotpeople", tenants: true, label: "Usage", icon: "users", render: peoplePage("copilot", "Microsoft Copilot usage by person", "Who holds a Copilot licence and who has used it. A licence with no activity next to it is a licence nobody is using.", "copilot-usage") },
  { section: "Build", id: "copilotbuild", label: "Build", agent: "Microsoft Copilot", icon: "flow", render: build.page("copilot") },

  { product: "Azure", section: "Monitor", id: "azuresummary", label: "Summary", icon: "env", render: azure.summary },
  { id: "azuresubscription", label: "Subscriptions & visualizer", icon: "database", render: azure.subscription },
  { id: "azurecost", label: "Cost", icon: "license", render: azure.cost },
  { section: "Optimize", id: "azureadvisor", label: "Advisor", icon: "chart", render: azure.advisor },

  { product: "Azure AI Foundry", section: "Monitor", id: "foundryoverview", label: "Agent overview", icon: "home", render: foundry.overview },
  { id: "foundryspend", label: "AI spend", icon: "license", render: foundryspend.spend },
  { section: "Optimize", id: "foundrytopology", label: "AI topology", icon: "env", render: foundrytopo.render },
  { section: "Govern", id: "foundryagents", label: "Agent administration", icon: "shield", render: foundryagents.render },
  { id: "foundrymodels", label: "Models", icon: "database", render: foundry.models },

  { product: "ServiceNow", section: "Monitor", id: "servicenow", label: "Tickets & access", icon: "env", render: servicenow.render },

  { product: "Contracts Management", section: "Contracts", id: "contractregister", label: "Vendors & contracts", icon: "app", render: contractregister.render },
  { id: "contractagent", label: "Contract Renewal Agent", icon: "flow", render: assistant.page("contracts") },
  { section: "Microsoft Renewal", id: "msrenewal", tenants: true, label: "License estate", icon: "license", render: licenseestate.render },
  { id: "triage", label: "Validate renewal decisions", icon: "shield", render: imports.triage },
  // These pages were removed from Contracts Management; their old addresses go to the page that replaced them. Contract review is now a tab of Vendors & contracts.
  { hidden: true, id: "contracts", redirect: "contractregister/review", label: "Contract review", icon: "copy" },
  { hidden: true, id: "search", redirect: "triage/documents", label: "Renewal documents", icon: "database" },
  { hidden: true, id: "imports", redirect: "triage/documents", label: "Renewal documents", icon: "database" },
  { hidden: true, id: "advisor", redirect: "contractregister/review", label: "Contract review", icon: "copy" },
  { hidden: true, id: "renewalposition", redirect: "contractregister/review", label: "Contract review", icon: "copy" },

  { product: "Reference & setup", section: "Setup", id: "connect", label: "Connect your tenant", icon: "plug", render: connect.render },
  { hidden: true, id: "permissions", label: "Permissions and prerequisites", icon: "shield", render: connect.appendix },
  { id: "sources", label: "Data sources", icon: "database", render: gov.sources },
  { id: "access", label: "Users & roles", icon: "shield", render: access.render },
  { id: "workspace", label: "Workspace & rate card", icon: "env", render: workspace.render },
  { section: "Reference", id: "products", label: "Product catalogue", icon: "app", render: reference.products },
  { id: "transitions", label: "Licensing changes", icon: "refresh", render: reference.transitions },
  { id: "terms", label: "Contract terms", icon: "database", render: reference.terms },
];
