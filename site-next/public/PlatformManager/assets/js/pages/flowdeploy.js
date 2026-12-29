import { h, icon, pill } from "../dom.js";
import { api } from "../api.js";

const banner = (kind, ...kids) => h("div", { class: `banner ${kind}` }, ...kids);
const card = (title, ...kids) => h("div", { class: "card" }, h("h3", { text: title }), ...kids.filter(Boolean));

// The card under an AI draft that creates it in Power Automate as the signed-in person: owner and creator are them and Dataverse applies their own permissions.
// Returns null when this server does not build flows for people.
export async function deployCard(draft, preferredEnv) {
  const st = await api.maker.status().catch(() => null);
  if (!st?.available || !st.environments.length || !draft.definition) return null;
  const env = h("select", { class: "select", "aria-label": "Create in environment" }, st.environments.map((e) => h("option", { value: e.id, text: e.name, selected: e.id === preferredEnv })));
  const solution = h("select", { class: "select", "aria-label": "Solution" }, h("option", { value: "", text: "No solution (Default solution)" }));
  const name = h("input", { class: "input", type: "text", maxlength: "100", value: draft.name || "New flow", "aria-label": "Flow name" });
  const go = h("button", { class: "btn primary", type: "button", disabled: !draft.validation?.ok }, icon("flow"), "Create the flow (switched off)");
  const out = h("div", {});
  const loadSolutions = async () => {
    solution.replaceChildren(h("option", { value: "", text: "No solution (Default solution)" }));
    try { const r = await api.maker.get("solutions", { env: env.value }); r.solutions.forEach((s) => solution.append(h("option", { value: s.name, text: s.title }))); } catch { /* the Default solution always works */ }
  };
  env.addEventListener("change", loadSolutions);
  loadSolutions();
  go.addEventListener("click", async () => {
    go.disabled = true;
    out.replaceChildren(h("div", { class: "loading", text: "Creating..." }));
    try {
      const r = await api.maker.post("create", { env: env.value, name: name.value, definition: draft.definition, solution: solution.value || undefined, description: draft.summary });
      out.replaceChildren(created(r, env.value));
    } catch (e) { out.replaceChildren(banner("error", e.message)); go.disabled = false; }
  });
  const needs = draft.connectors?.length ? banner("info", icon("shield"), `This flow uses ${draft.connectors.join(", ")}. Platform Manager does not create or share connections: it adds an empty connection reference, and you choose your own connection for it once in Power Automate before turning the flow on.`) : null;
  return card("Create it in Power Automate as you", h("p", { class: "muted", text: "The flow is created switched off, in your name. You own it, Dataverse applies your own permissions, and it appears in the environment and solution you pick." }),
    needs, draft.validation?.ok ? null : banner("error", "The draft has structural problems (see Checks), so it cannot be created."),
    h("div", { class: "toolbar" }, h("label", { class: "muted", text: "Environment" }), env, h("label", { class: "muted", text: "Solution" }), solution), name, h("div", { class: "actions" }, go), out);
}

function created(r, envId) {
  const steps = [];
  if (r.connections?.length) {
    steps.push(h("ol", {}, r.connections.map((c) => h("li", {}, `Open the flow and choose your ${c.connector.replace("shared_", "")} connection. `, pill(c.yours ? "you already have one" : "you have none yet: create it in Power Automate", c.yours ? "ok" : "warn")))));
  } else {
    const confirm = h("input", { class: "input", type: "text", placeholder: `Type "${r.name}" to turn it on`, "aria-label": "Confirm the flow name" });
    const on = h("button", { class: "btn", type: "button", disabled: true }, "Turn it on");
    const done = h("div", {});
    confirm.addEventListener("input", () => { on.disabled = confirm.value.trim() !== r.name.trim(); });
    on.addEventListener("click", async () => {
      on.disabled = true;
      try { await api.maker.post("state", { env: envId, id: r.id, on: true, confirm: confirm.value }); done.replaceChildren(banner("info", "The flow is on.")); } catch (e) { done.replaceChildren(banner("error", e.message)); on.disabled = false; }
    });
    steps.push(confirm, h("div", { class: "actions" }, on), done);
  }
  return banner("info", icon("shield"), h("div", {}, h("b", { text: `Created "${r.name}" (switched off). ` }), h("a", { href: r.link, target: "_blank", rel: "noopener noreferrer", text: "Open it in Power Automate" }),
    r.warnings?.map((w) => h("div", { class: "muted", text: w })), ...steps));
}
