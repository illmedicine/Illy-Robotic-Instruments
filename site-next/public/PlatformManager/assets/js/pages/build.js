import { hashNow, go as routeGo, replaceRoute } from "../route.js";
import { h, icon } from "../dom.js";
import { api } from "../api.js";
import { pageHead } from "./common.js";
import { openHowItWorks } from "./howitworks.js";
import * as aibuilder from "./aibuilder.js";
import * as assistant from "./assistant.js";
import * as builder from "./builder.js";
import * as flowbrowser from "./flowbrowser.js";
import * as flowrepair from "./flowrepair.js";
import * as flowchange from "./flowchange.js";

// One Build page per product. Every kind of work follows the same path: choose what you are working on (something of yours that already exists, or something new),
// then choose what to do with it. The pages that used to be separate (the AI Builder, Fix a flow, Edit in Power Automate, CLI recipes) are the actions here.
const PRODUCTS = {
  m365: { title: "Microsoft 365", how: "m365", noun: "item", sub: "Draft PowerShell and Graph calls for users, licences, mailboxes and teams." },
  powerplatform: { title: "Power Platform", how: "flowbuilder", noun: "flow", sub: "Build, fix or edit cloud flows. Start from one of your flows, or from nothing." },
  powerbi: { title: "Power BI & Fabric", how: "powerbi", noun: "item", sub: "Draft DAX, Power Query and admin scripts, starting from a report or dataset you use." },
  dynamics: { title: "Dynamics 365", how: "dynamics", noun: "item", sub: "Draft Dataverse queries and setup steps, starting from something you have worked in." },
  sharepoint: { title: "SharePoint", how: "sharepoint", noun: "site", sub: "Draft scripts, search queries and formatting, starting from a site you have worked in." },
  copilot: { title: "Microsoft Copilot", how: "copilot", noun: "item", sub: "Draft licence and adoption scripts and agent designs." },
};
// Which section of the person's own product view lists what they have worked on, and what to call each row.
const OWN_ITEMS = { powerbi: "items", sharepoint: "sites", dynamics: "objects" };

const banner = (kind, ...kids) => h("div", { class: `banner ${kind}` }, ...kids);
const card = (title, ...kids) => h("div", { class: "card" }, h("h3", { text: title }), ...kids.filter(Boolean));

async function loadMine(product, ctx) {
  if (product === "powerplatform") {
    const r = await api.flowRepair.flows().catch((e) => ({ flows: [], error: e.message, note: "" }));
    return { error: r.error || "", note: progress(r), building: !!r.indexing?.building, canFind: true, items: r.flows.map(flowItem) };
  }
  const section = OWN_ITEMS[product];
  if (!section || !ctx.me?.upn) return { items: [], note: "Platform Manager does not hold a list of your items for this product, so describe what you want in the next step." };
  try {
    const v = await api.personProduct(product, ctx.me.upn);
    const s = (v.sections || []).find((x) => x.id === section);
    return { items: (s?.rows || []).slice(0, 60).map((r) => ({ key: `${r.kind || ""}|${r.object}|${r.workspace || ""}`, name: r.object, kind: r.kind || "", sub: [r.kind, r.workspace, r.last ? `last ${String(r.last).slice(0, 10)}` : ""].filter(Boolean).join(", ") })),
      note: s ? "What the activity logs show you worked in recently." : "No activity of yours was found for this product yet." };
  } catch (e) {
    // No activity read for this person and product is not an error: the page says so.
    if (e.status === 404) return { items: [], note: "No activity of yours was found for this product yet." };
    return { items: [], error: e.message };
  }
}

const flowItem = (f) => ({ key: `${f.env}|${f.id}`, name: f.name, kind: "flow", env: f.env, flow: f.id,
  sub: `${f.envName}, ${f.state}${f.failed28 ? `, ${f.failed28} failed` : ""}${f.via && f.via !== "creator" ? `, you can edit it: ${f.via}` : ""}` });
const progress = (r) => (r.indexing?.building ? `${r.note} (${(r.indexing.done || 0).toLocaleString()} of ${(r.indexing.total || 0).toLocaleString()} read)` : (r.indexing?.error || r.note));

function actionsFor(product, item, ctx, maker) {
  const admin = ctx.me?.role === "admin";
  const recipes = admin ? [{ id: "recipes", label: "CLI recipes", run: () => builder.page(product)(ctx) }] : [];
  if (product === "powerplatform") {
    const change = maker?.available && item ? [{ id: "change", label: "Change it with AI", run: () => flowchange.render(ctx, { env: item.env, flow: item.flow, name: item.name }) }] : [];
    return item
      ? [...change, { id: "fix", label: "Fix it", run: () => flowrepair.render(ctx, { env: item.env, flow: item.flow }) },
        { id: "edit", label: "Edit it in Power Automate", run: () => flowbrowser.render(ctx, { mode: "flow", env: item.env, flow: item.flow }) }, ...recipes]
      : [{ id: "new", label: "Build it with AI", run: () => aibuilder.render(ctx) },
        { id: "edit", label: "Build it in Power Automate", run: () => flowbrowser.render(ctx, { mode: "new" }) }, ...recipes];
  }
  const about = item ? `the ${item.kind || "item"} "${item.name}"` : "";
  return [{ id: "new", label: item ? "Ask the AI about it" : "Draft with AI", run: () => assistant.page(product)(ctx, { about }) }, ...recipes];
}

export function page(product) {
  const cfg = PRODUCTS[product];
  return async (ctx) => {
    const wanted = hashNow().split("/")[1] || "";
    const root = h("div", {}, pageHead(`Build: ${cfg.title}`, cfg.sub,
      h("button", { class: "btn how", type: "button", onclick: (e) => openHowItWorks(cfg.how, e.currentTarget) }, icon("flow"), "See how it works")));
    const mine = await loadMine(product, ctx);
    const maker = product === "powerplatform" ? await api.maker.status().catch(() => null) : null;
    let item = null, tab = wanted;

    const pick = h("div", {}), work = h("div", {}), tabs = h("div", {});
    root.append(card("What are you working on?", pick), card("What would you like to do?", tabs), work);

    const choose = (next) => { item = next; tab = ""; paintPick(); paintTabs(); };
    function paintPick() {
      const q = h("input", { class: "input", type: "search", placeholder: `Find one of your ${cfg.noun}s`, "aria-label": "Filter", hidden: mine.items.length < 8 });
      const list = h("div", { class: "build-list" });
      const row = (it) => h("button", { type: "button", class: "btn" + (item?.key === it.key ? " primary" : ""), "aria-pressed": String(item?.key === it.key), onclick: () => choose(it) },
        h("b", { text: it.name }), it.sub ? h("span", { class: "muted", text: `  ${it.sub}` }) : null);
      const fill = () => {
        const f = q.value.trim().toLowerCase();
        list.replaceChildren(...mine.items.filter((it) => !f || `${it.name} ${it.sub}`.toLowerCase().includes(f)).slice(0, 40).map(row));
        if (!list.children.length) list.append(h("div", { class: "muted", text: mine.items.length ? "Nothing matches." : "" }));
      };
      q.addEventListener("input", fill);
      fill();
      const fresh = h("button", { type: "button", class: "btn" + (item ? "" : " primary"), "aria-pressed": String(!item), onclick: () => choose(null) }, icon("flow"), `Start something new`);
      const extra = [];
      if (mine.canFind) {
        const note = h("div", { class: "muted", text: mine.note }), find = h("button", { class: "btn", type: "button" }, "Refresh my flows");
        const show = (r) => { mine.items = r.flows.map(flowItem); note.textContent = progress(r); fill(); };
        if (mine.building) api.flowRepair.watch(show, () => note.isConnected).catch(() => {});
        find.addEventListener("click", async () => {
          find.disabled = true;
          try { await api.flowRepair.watch(show, () => note.isConnected, true); } catch (e) { note.textContent = e.message; }
          find.disabled = false;
        });
        const link = h("input", { class: "input", type: "text", placeholder: "or paste the link of a flow from Power Automate", "aria-label": "Flow link" });
        const use = h("button", { class: "btn", type: "button" }, "Use this link");
        use.addEventListener("click", async () => {
          if (!link.value.trim()) return;
          use.disabled = true;
          try { const c = await api.flowRepair.post("check", { link: link.value.trim() }); choose({ key: `${c.env}|${c.flow}`, name: "The flow you linked", kind: "flow", env: c.env, flow: c.flow, sub: "" }); } catch (e) { note.textContent = e.message; }
          use.disabled = false;
        });
        extra.push(note, h("div", { class: "actions" }, find), h("div", { class: "actions" }, link, use));
      } else if (mine.note) extra.push(h("div", { class: "muted", text: mine.note }));
      pick.replaceChildren(...[mine.error ? banner("error", mine.error) : null, wanted === "fix" && !item ? banner("info", "Choose the flow you want to fix.") : null, h("div", { class: "actions" }, fresh), mine.items.length ? q : null, list, ...extra].filter(Boolean));
    }

    function paintTabs() {
      const acts = actionsFor(product, item, ctx, maker);
      if (!acts.some((a) => a.id === tab)) tab = acts[0].id;
      const select = (a) => { tab = a.id; paintTabs(); };
      tabs.replaceChildren(h("div", { class: "seg", role: "tablist" }, acts.map((a) => h("button", { type: "button", role: "tab", "aria-pressed": String(a.id === tab), onclick: () => select(a) }, a.label))));
      const a = acts.find((x) => x.id === tab), mark = Symbol();
      work.mark = mark;
      work.replaceChildren(h("div", { class: "loading", text: "Loading..." }));
      Promise.resolve(a.run()).then((view) => {
        if (work.mark !== mark) return; // another choice was made meanwhile
        view?.querySelectorAll?.(":scope > .page-head").forEach((x) => x.remove()); // the combined page has one heading
        work.replaceChildren(view || h("div", {}));
      }).catch((e) => { if (work.mark === mark) work.replaceChildren(banner("error", e.message)); });
    }

    paintPick();
    paintTabs();
    return root;
  };
}
