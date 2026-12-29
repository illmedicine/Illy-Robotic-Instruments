import { h, icon } from "../dom.js";
import { api } from "../api.js";

const banner = (kind, ...kids) => h("div", { class: `banner ${kind}` }, ...kids);
const card = (title, ...kids) => h("div", { class: "card" }, h("h3", { text: title }), ...kids.filter(Boolean));

// Change one of your flows by saying what you want. The AI proposes, you review the difference, and Platform Manager applies it as you (owner rights, through Dataverse).
export async function render(ctx, { env, flow, name }) {
  const root = h("div", {});
  const st = await api.maker.status().catch((e) => ({ available: false, why: e.message, environments: [] }));
  if (!st.available || !st.environments.some((e) => e.id === env)) {
    root.append(banner("info", icon("shield"), st.available ? "Platform Manager is not connected for building in this flow's environment, so it cannot change this flow. Use Fix it instead." : st.why || "Changing flows as yourself is not available."));
    return root;
  }
  const ask = h("textarea", { class: "input", maxlength: "1500", placeholder: "What should change? For example: add a step after the last one that posts a Teams message, or retry the HTTP call three times.", "aria-label": "What should change" });
  const go = h("button", { class: "btn primary", type: "button" }, h("span", { class: "spark" }), "Propose the change");
  const out = h("div", {});
  go.addEventListener("click", async () => {
    go.disabled = true;
    out.replaceChildren(h("div", { class: "loading", text: "Reading the flow and drafting the change..." }));
    try { out.replaceChildren(...result(await api.maker.post("propose", { env, id: flow, request: ask.value }))); } catch (e) { out.replaceChildren(banner("error", e.message)); }
    go.disabled = false;
  });

  function result(r) {
    if (!r.proposal) return [banner("info", r.note, r.summary ? ` ${r.summary}` : "", r.needsPerson?.length ? ` You would have to: ${r.needsPerson.join("; ")}` : "")];
    const p = r.proposal, d = p.diff, on = r.flow.on;
    const confirm = h("input", { class: "input", type: "text", placeholder: `Type "${r.flow.name}" to confirm`, "aria-label": "Confirm the flow name" });
    const apply = h("button", { class: "btn primary", type: "button", disabled: true }, on ? "Turn it off and apply this change" : "Apply this change");
    confirm.addEventListener("input", () => { apply.disabled = confirm.value.trim() !== r.flow.name.trim(); });
    const done = h("div", {});
    apply.addEventListener("click", async () => {
      apply.disabled = true;
      try {
        const a = await api.maker.post("apply", { proposal: p.id, confirm: confirm.value, turnOff: on });
        const back = a.wasOn ? h("button", { class: "btn", type: "button" }, "Turn it back on") : null;
        back?.addEventListener("click", async () => { try { await api.maker.post("state", { env, id: flow, on: true, confirm: confirm.value }); done.replaceChildren(banner("info", "The flow is on again.")); } catch (e) { done.replaceChildren(banner("error", e.message)); } });
        done.replaceChildren(banner("info", icon("shield"), h("b", { text: "Changed and checked. " }), `The flow was read back and matches the proposal. The original is saved as ${a.backup}. `, h("a", { href: a.link, target: "_blank", rel: "noopener noreferrer", text: "Open it in Power Automate" }), a.wasOn ? " It was on, so it is now off." : ""), back);
      } catch (e) { done.replaceChildren(banner("error", e.message)); apply.disabled = false; }
    });
    return [card(`Proposed change to "${r.flow.name}"`, p.summary ? h("p", { text: p.summary }) : null,
      h("ul", {}, p.changes.map((c) => h("li", {}, h("b", { text: c.title }), c.why ? ` - ${c.why}` : ""))),
      h("div", { class: "muted", text: `${d.changed.length} action(s) changed${d.changed.length ? ` (${d.changed.join(", ")})` : ""}, ${d.added.length} added${d.added.length ? ` (${d.added.join(", ")})` : ""}, ${d.removed.length} removed${d.removed.length ? ` (${d.removed.join(", ")})` : ""}${d.trigger ? ", trigger changed" : ""}. Valid for ${p.minutes} minutes.` }),
      p.needsPerson.length ? banner("info", "You still have to: " + p.needsPerson.join("; ")) : null, p.risks.map((x) => banner("demo", x)), p.warnings.map((x) => banner("demo", x)),
      on ? banner("demo", "This flow is on. Power Automate does not accept a changed definition while it is on, so applying turns it off first; turn it back on afterwards.") : null,
      h("details", {}, h("summary", { text: "See the definition before and after" }), h("div", { class: "grid g-2" }, h("pre", { class: "code", text: p.before }), h("pre", { class: "code", text: p.after }))),
      confirm, h("div", { class: "actions" }, apply), done)];
  }
  root.append(card(`Change "${name || "this flow"}"`, h("p", { class: "muted", text: "Works on flows that are in a solution. The change is made in your name; the old version is saved first and the flow is read back to check it." }), ask, h("div", { class: "actions" }, go)), out);
  return root;
}
