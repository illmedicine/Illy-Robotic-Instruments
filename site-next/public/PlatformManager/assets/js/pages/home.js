import { h, fmt } from "../dom.js";
import { api } from "../api.js";
import { parseSvg } from "./fabrictopology.js";
import { embed as aiStory } from "./foundrylandscape.js";

// Public demo home page: generic Platform Manager capabilities and sample outcomes.
const SECTIONS = [
  { id: "core", kicker: "Platform Manager", title: "One view of every Microsoft tenant",
    body: "Platform Manager brings Microsoft 365 and Power Platform data into one place. It reads the tenant's APIs on a schedule and on demand, giving administrators answers about usage, licences, workflows and spend from data that is current.",
    tags: ["Commercial tenant: live sweeps", "GCC High tenant: imported evidence", "Read-only collection"], flow: ["sweep", "read", "insight"],
    nodes: ["Commercial tenant", "GCC High exports", "Power Platform", "Sweep engine", "Analytics", "Insights", "Admin view"], caption: "Deep read on one tenant",
    aside: { title: "Who it is for", items: [
      "Your organization Microsoft 365 and Power Platform administrators who need the answer now.",
      "Platform and network teams watching capacity, adoption and risk.",
      "Business content publishers: BI creators, flow publishers and anyone who publishes to shared workspaces and environments.",
      "IT, finance and business leaders who gain the insight to make strategic adjustments to operations, spend and capabilities.",
      "Licence and contract owners preparing the Microsoft renewal for the Commercial and GCC High tenants."] }, stats: true },
  { id: "agents", kicker: "AI agents & builders", title: "Copilot, that does the work",
    body: "Agents tuned to your organization's environment and to each Microsoft product (SharePoint, Power Platform, Power BI, Dynamics, Copilot) act on a person's behalf instead of only advising. Every agent is managed in one place, in the Azure AI Foundry hub, so the organisation gets more capability and spends less on language models.",
    tags: ["Foundry hub", "Role-based access", "Policy & governance"], flow: ["ask", "check", "answer"],
    nodes: ["Request", "Router", "Policy & RBAC", "SharePoint agent", "Power BI agent", "Copilot agent", "Answer"], caption: "Power BI question",
    aside: { title: "Smarter agents, one control point", items: [
      "Right model, right task. Route work to the model that fits, and watch the spend by agent.",
      "Governed by default. RBAC and policy decide who can use which agent and what it may touch.",
      "Learns your estate. What the platform stores makes every later answer sharper."] },
    shot: { kind: "ai", title: "AI topology: the governed Foundry target for your organization", open: ["foundrytopology", "Open the AI topology"] } },
  { id: "fabric", kicker: "Fabric & Power BI", title: "Your data, wired end to end",
    body: "See how Microsoft Fabric is laid out across your organization's workspaces, then plan the move. The topology map shows what feeds what, and the Fabric planner sizes the step from Premium capacity to Fabric, so the estate grows on purpose.",
    tags: ["Topology map", "Fabric planner", "Plan before you build"], flow: ["plan", "build", "report"],
    nodes: ["Workspace", "Capacity", "Lakehouse", "Pipeline", "Semantic model", "Report"], caption: "Workspace pipeline plan",
    aside: { title: "What you get", items: [
      "A live map of workspaces, capacities and the links between them.",
      "A planner that turns your organization's real usage into a reviewable plan.",
      "Capacity and cost in view beside the architecture, not in another tool."] },
    shot: { kind: "fabric", title: "Migration topology: the target Power BI and Fabric estate", open: ["fabrictopology", "Play the runs on the interactive topology"] } },
  { id: "contracts", kicker: "Contracts & renewals", title: "Renew on your terms",
    body: "Contract management built into the platform. See every renewal coming for the Commercial and GCC High tenants, compare what your organization pays with what people actually use, and walk into the negotiation with evidence.",
    tags: ["Renewal position", "Contract analysis", "Vendor leverage"], flow: ["calendar", "usage", "brief"],
    nodes: ["Renewal calendar", "Usage", "Spend", "Contract review", "Negotiation brief", "Renewal decision"], caption: "Renewal brief",
    aside: { title: "Built to negotiate", items: [
      "Renewals on one calendar, with owners and lead times.",
      "Spend against usage shows where seats and licences go unused, Commercial and GCC High side by side.",
      "A contract agent reads terms and flags what to push back on."] } },
  { id: "builders", kicker: "Flows, sites & apps", title: "Say it. Ship it.",
    body: "Your organization colleagues describe what they want and the agents build it: flows created in their own name, scripts, queries and designs for the products around them. A broken flow gets a repair agent that finds the fault and proposes the fix.",
    tags: ["Flow builder", "Flow repair", "Product agents"], flow: ["brief", "build", "publish"],
    nodes: ["Brief", "Plan", "Flow", "Review", "Governance", "Published"], caption: "Flow for a team",
    aside: { title: "For every builder and publisher", items: [
      "Build flows from a plain-language brief, created as you with your own permissions.",
      "Change or repair the flows you already own, with a preview before anything changes.",
      "Stay inside policy. The same governance that guards the agents guards what they build."] } },
  { id: "start", kicker: "Start", title: "It gets smarter every day",
    body: "Platform Manager keeps what it learns from every sweep and every question. The answers people rate useful are kept and used for the next person who asks something similar.",
    tags: [], flow: ["sweep", "learn", "act"], nodes: ["Sweep", "Store", "Insight", "Action", "Learn"], caption: "Learn from a question", launch: true },
];
const JUMPS = [["core", "The core"], ["agents", "Agents"], ["fabric", "Fabric"], ["contracts", "Contracts"], ["builders", "Builders"], ["start", "Start"]];
const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const has = (v) => v != null && v !== "";
const when = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : ""; };

function diagram(sec, root) {
  const box = h("div", { class: "home-diagram", hidden: true, "aria-live": "polite" });
  const nodes = sec.nodes.map((n) => h("span", { class: "home-node", text: n }));
  box.append(h("div", { class: "home-nodes" }, nodes.flatMap((n, i) => (i ? [h("span", { class: "home-arrow", "aria-hidden": "true", text: "\u2192" }), n] : [n]))), h("div", { class: "home-cap", text: `Workflow: ${sec.caption}` }));
  let timer = null, at = 0;
  const light = () => {
    if (!root.isConnected || box.hidden) { clearInterval(timer); timer = null; return; }
    nodes.forEach((n, i) => n.classList.toggle("on", i === at % nodes.length));
    at += 1;
  };
  const btn = h("button", { class: "btn home-how", type: "button", "aria-expanded": "false" }, h("b", { text: "How it works" }), h("span", { class: "muted", text: ` ${sec.flow.join(", ")}` }));
  btn.addEventListener("click", () => {
    box.hidden = !box.hidden;
    btn.setAttribute("aria-expanded", String(!box.hidden));
    clearInterval(timer);
    timer = null;
    if (box.hidden) return;
    at = 0;
    if (calm()) { nodes.forEach((n) => n.classList.add("on")); return; }
    light();
    timer = setInterval(light, 900);
  });
  return [btn, box];
}

const tile = ([label, value]) => h("div", { class: "home-tile" }, h("b", { text: fmt.n(value) }), h("span", { text: label }));

// Your own figures, from the data this server already holds. Only administrators can read them, so everyone else simply does not get the strip.
async function fillStats(ctx, host) {
  if (ctx.me?.role !== "admin") return;
  const get = (p) => p.catch(() => null);
  const [plat, lic, pbi, ups] = await Promise.all([get(api.data("platform")), get(api.data("licensing")), get(api.data("powerbi")), get(api.uploads())]);
  const commercial = [["Entra users", lic?.totalUsers], ["Licensed users", lic?.users?.length], ["Environments", plat?.environments?.length], ["Cloud flows", plat?.flows?.length], ["Apps", plat?.apps?.length],
    ["Connections", plat?.connections?.length], ["Power BI workspaces in the tenant", pbi?.workspaces], ["Capacities", pbi?.capacities?.length]].filter((x) => has(x[1]));
  const sets = [...(ups?.datasets || [])].sort((a, b) => String(b.uploaded).localeCompare(String(a.uploaded)));
  const sheet = (re) => sets[0]?.sheets?.find((s) => re.test(s.name))?.rowCount;
  const imported = [["Renewal workbooks loaded", sets.length], ["Licence lines in the latest workbook", sheet(/^License detail$/i)], ["GCC High licences reviewed", sheet(/^GCC review$/i)], ["Possible departures flagged", sheet(/^Possible departures$/i)]].filter((x) => has(x[1]));
  if (!commercial.length && !imported.length) return;
  host.append(h("div", { class: "home-stat-group" }, h("h3", { text: "Commercial tenant" }), h("div", { class: "home-note", text: `Swept live${ctx.me?.dataAsOf ? `, data as of ${when(ctx.me.dataAsOf)}` : ""}` }), h("div", { class: "home-tiles" }, commercial.map(tile))),
    h("div", { class: "home-stat-group" }, h("h3", { text: "GCC High tenant" }), h("div", { class: "home-note", text: "Imported evidence from the renewal workbooks: not swept live, and not checked against a GCC High endpoint" }),
      h("div", { class: "home-tiles" }, imported.length ? imported.map(tile) : h("span", { class: "muted", text: "No workbook has been imported yet." }))));
  host.hidden = false;
}

// A real diagram from this installation, drawn when its section first scrolls into view. Every signed-in person sees the topology maps from here; the pages that hold them in the navigation stay for administrators.
function shotCard(ctx, spec) {
  const body = h("div", { class: "home-shot-body" }), note = h("span", { class: "home-note" });
  const card = h("figure", { class: "home-shot", hidden: true }, h("figcaption", { text: spec.title }), body, ctx.me?.role === "admin" ? h("div", { class: "home-actions" }, h("a", { class: "btn", href: "#" + spec.open[0], text: spec.open[1] }), note) : h("div", { class: "home-actions" }, note));
  card.load = async () => {
    try {
      if (spec.kind === "fabric") {
        const t = await api.home.topology();
        const svg = parseSvg(t.svg);
        svg.classList.add("home-topo-svg");
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", "Target Power BI and Fabric topology");
        const f = t.figures || {};
        const facts = [["workspaces in the scan", f.ws_total], ["reports", f.reports], ["semantic models", f.models], ["gateways", f.gw], ["refreshes a week", f.week]].filter((x) => has(x[1]));
        body.replaceChildren(h("div", { class: "home-facts" }, facts.map(([k, v]) => h("span", {}, h("b", { text: fmt.n(v) }), ` ${k}`))), svg);
        note.textContent = t.scannedAt ? `From the read-only scan of ${when(t.scannedAt)}` : "";
      } else {
        const s = await aiStory("target", await api.home.landscape());
        body.replaceChildren(s.el);
        note.textContent = "Drawn from this server's own figures";
        new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting && !calm() ? s.start() : s.stop())), { threshold: 0.3 }).observe(s.el);
      }
      card.hidden = false;
    } catch { /* no diagram yet: the section reads fine without it */ }
  };
  return card;
}

export function page(ctx) {
  const root = h("div", { class: "home" });
  const launch = () => (ctx.launch ? ctx.launch() : ctx.go(ctx.landing || "overview"));
  const jump = (id) => root.querySelector(`#home-${id}`)?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
  const launchBtn = (text) => h("button", { class: "btn primary home-launch", type: "button", onclick: launch }, text);
  const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.card?.load(); seen.unobserve(e.target); } }), { rootMargin: "400px" });

  root.append(h("nav", { class: "home-jump", "aria-label": "On this page" }, JUMPS.map(([id, label]) => h("button", { type: "button", class: "home-link", onclick: () => jump(id), text: label })), h("span", { class: "spacer" }), launchBtn("Launch Platform Manager")));
  SECTIONS.forEach((s, i) => {
    const left = h("div", { class: "home-text" }, h("div", { class: "home-kicker", text: s.kicker }), h(i === 0 ? "h1" : "h2", { text: s.title }), h("p", { class: "home-lead", text: s.body }),
      s.tags.length ? h("ul", { class: "home-tags" }, s.tags.map((t) => h("li", { text: t }))) : null, h("div", { class: "home-actions" }, s.launch || i === 0 ? launchBtn("Launch Platform Manager") : null, ...diagram(s, root)));
    const right = s.aside ? h("aside", { class: "home-aside" }, h("h3", { text: s.aside.title }), h("ul", {}, s.aside.items.map((t) => h("li", { text: t })))) : null;
    const extra = [];
    if (s.stats) { const host = h("div", { class: "home-stats", hidden: true }); extra.push(host); fillStats(ctx, host); }
    const card = s.shot ? shotCard(ctx, s.shot) : null;
    if (card) extra.push(card);
    const sec = h("section", { class: "home-sec" + (i % 2 ? " alt" : "") + (i === 0 ? " home-hero" : ""), id: `home-${s.id}` }, h("div", { class: "home-wrap" }, left, right, ...extra));
    if (card) { sec.card = card; seen.observe(sec); }
    root.append(sec);
  });
  return root;
}
