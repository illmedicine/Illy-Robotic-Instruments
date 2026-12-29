import { h, icon, pill } from "../dom.js";
import { pageHead } from "./common.js";

// What the tool is for, who should use it, and the practical things to do first. Each task links to the page that does it; a task a person's role cannot open is not shown.
const WHO = [
  ["Administrators", "Microsoft 365, Power Platform and licensing administrators", "Answer questions about people, licences, usage and governance in minutes instead of exporting reports from several portals.", "admin"],
  ["Licence and contract owners", "Renewals, vendors and Microsoft agreements", "Check recorded keep or remove decisions against real usage, review quotes and contracts, and track notice dates.", "contracts"],
  ["Builders and makers", "Anyone who creates flows, apps and reports", "Describe a flow in plain words and have it built in your name, or have a broken flow diagnosed and fixed.", "builder"],
  ["Team leads", "Application and project team leads", "Plan a team's people, projects and time off, assign hours, and see cost and forecast finish dates. Only the leads and viewers of a group see it.", "capacity"],
  ["Everyone", "Any signed-in colleague", "See your own Microsoft footprint next to colleagues in your department and role.", "self"],
];

const GROUPS = [
  { title: "Licences and people", tasks: [
    { q: "Who reports to a manager and holds a Copilot licence?", a: "Type the manager's name and the licence. Works for any licence, department, job title or last sign-in.", go: "findpeople", label: "Find people", need: "admin", tag: "Try it" },
    { q: "Which Copilot licences are not being used?", a: "Everyone holding a Copilot licence who has not signed in for 90 days.", go: "findpeople/" + encodeURIComponent("people with a Copilot licence who have not signed in for 90 days"), label: "Run this search", need: "admin" },
    { q: "Which disabled accounts still hold a licence?", a: "Accounts that are switched off but still cost a licence, ready to download.", go: "findpeople/" + encodeURIComponent("disabled accounts with a licence"), label: "Run this search", need: "admin" },
    { q: "What does one person have and use?", a: "Search a name for their licences, groups and latest activity in every product.", go: "overview", label: "Search a person", need: "admin" },
    { q: "Who is using Copilot, and who is paying for it without using it?", a: "Licence holders next to their actual use, and what a seat costs per prompt.", go: "copilotpeople", label: "Copilot usage", need: "admin" },
    { q: "Who can email this group, and who owns it?", a: "Search a group for its size, owners, nested members and who may send.", go: "groups", label: "Group lookup", need: "admin" },
  ] },
  { title: "Spend and savings", tasks: [
    { q: "Where can we cut licence and capacity spend?", a: "Unused premium licences, orphaned flows and idle capacity, ranked by saving.", go: "savings", label: "Savings & insights", need: "admin" },
    { q: "What does AI cost, and who should have a seat?", a: "Seat cost per prompt, break-even use, and the monthly cost of each path.", go: "foundryspend", label: "AI spend", need: "admin" },
    { q: "How big a Fabric capacity do we need after Premium?", a: "Sizing from the real workspaces, with the retirement timeline.", go: "fabric", label: "Fabric planner", need: "admin" },
  ] },
  { title: "Governance and support", tasks: [
    { q: "Which flows are failing, suspended or have no owner?", a: "Every flow with its owner and health, and what to do about each.", go: "governance", label: "Governance", need: "admin" },
    { q: "A person cannot sign in or open an app. Why?", a: "Describe the problem; the sign-in evidence is read and the likely causes ranked.", go: "issuetriage", label: "Triage an issue", need: "admin" },
    { q: "What does our data estate look like?", a: "Assets and sources in Microsoft Purview, by type.", go: "purviewmap", label: "Data Map", need: "admin" },
  ] },
  { title: "Renewals and contracts", tasks: [
    { q: "Do the keep and remove decisions for the renewal match real usage?", a: "Upload the decisions export; each row is checked against sign-ins and licences, with a confidence score.", go: "triage", label: "Validate renewal decisions", need: "contracts" },
    { q: "What is wrong with this quote or contract?", a: "Add a document or a picture of a page: missing terms, legal risks, prices against target and a timeline of the dates.", go: "contractregister/review", label: "Contract review", need: "contracts" },
    { q: "Which contracts renew soon, and when is the last day to give notice?", a: "Every vendor and contract on one timeline with the notice deadline.", go: "contractregister", label: "Vendors & contracts", need: "contracts" },
  ] },
  { title: "Building", tasks: [
    { q: "Build a flow from a description.", a: "Say what you want; it is drafted and created in your own name with your own permissions.", go: "ppbuild/new", label: "Build a flow", need: "builder" },
    { q: "Fix a flow that keeps failing.", a: "Pick one of your flows; the fault is found and a fix proposed for you to confirm.", go: "ppbuild/fix", label: "Fix a flow", need: "builder" },
  ] },
  { title: "Planning", tasks: [
    { q: "Plan a team's projects, people and time off.", a: "Create a resource group, add people from the directory, enter time off, add projects and assign hours a week.", go: "capacityplanner", label: "Capacity planner", need: "capacity" },
    { q: "What will it cost, and when will each project finish?", a: "Forecast finish against target, cost by project, who is free and who is over-booked.", go: "capacityreport", label: "Capacity report", need: "capacity" },
  ] },
  { title: "For you", tasks: [
    { q: "How do I compare with my colleagues?", a: "Your licences and use in each product next to people in your department and job title.", go: "me", label: "My overview", need: "self" },
  ] },
];

export function page(ctx) {
  const caps = ctx.me?.caps || ["self"];
  const may = (need) => caps.includes(need);
  const root = h("div", { class: "start" }, pageHead("Start here", "What Platform Manager is for, who should use it, and the first things worth trying."));

  root.append(h("div", { class: "card" }, h("h3", { text: "What it is" }),
    h("p", { text: "Platform Manager is your organization's one place to see and manage Microsoft 365, Power Platform, Power BI, Dynamics 365, SharePoint and Microsoft Copilot. Every night it reads who holds which licence, who uses what, and what exists in each service. You then ask questions of that data, check renewal decisions against real usage, review contracts, and build or fix flows, without opening a separate admin portal for each answer." }),
    h("p", { class: "muted", text: "It reads from Microsoft. The few things it can change, such as building a flow or fixing one you own, wait for you to confirm every change and are recorded." })));

  root.append(h("div", { class: "section" }, h("h2", { text: "Who should use it" }),
    h("div", { class: "grid g-2" }, WHO.map(([title, who, body, need]) => h("div", { class: "card" }, h("h3", {}, title, may(need) ? pill("you can use this", "ok") : null),
      h("div", { class: "muted", text: who }), h("p", { text: body }))))));

  for (const g of GROUPS) {
    const tasks = g.tasks.filter((t) => may(t.need));
    if (!tasks.length) continue;
    root.append(h("div", { class: "section" }, h("h2", { text: g.title }),
      h("div", { class: "grid g-2" }, tasks.map((t) => h("div", { class: "card usecase" }, h("h3", {}, t.q, t.tag ? pill(t.tag, "info") : null), h("p", { class: "muted", text: t.a }),
        h("a", { class: "btn" + (t.tag ? " primary" : ""), href: `#${t.go}` }, icon("chart"), t.label))))));
  }
  return root;
}
