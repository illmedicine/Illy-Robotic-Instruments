import { h, icon, pill, fmt } from "../dom.js";
import { api } from "../api.js";

// The Microsoft documentation the builder agents read: what has been collected, a button to update it, and topics an administrator can add.
export async function learnSection() {
  const sec = h("div", { class: "section" }, h("h2", { text: "Microsoft documentation library" }));
  const body = h("div", {});
  sec.append(body);
  let st;
  try { st = await api.foundry.learn(); } catch (e) { body.append(h("div", { class: "banner info" }, icon("alert"), e.status === 404 ? "The running server does not have the documentation library yet: restart it to turn it on." : e.message)); return sec; }

  const draw = (s) => {
    st = s;
    const update = h("button", { class: "btn primary", type: "button", disabled: s.running || !s.enabled }, s.running ? "Updating..." : "Update now");
    update.addEventListener("click", async () => {
      update.disabled = true;
      try { await api.foundry.learnPost("refresh", {}); } catch (e) { note.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); }
      poll();
    });
    const note = h("div", {});
    const product = h("select", { class: "select", "aria-label": "Product" }, s.products.map((p) => h("option", { value: p.id, text: p.label })));
    const topic = h("input", { class: "input", type: "text", maxlength: "120", placeholder: "A task to look up, for example: create a calculated column in a SharePoint list", "aria-label": "Topic to add" });
    const add = h("button", { class: "btn", type: "button" }, "Add topic");
    add.addEventListener("click", async () => {
      add.disabled = true;
      try { await api.foundry.learnPost("topic", { product: product.value, query: topic.value }); topic.value = ""; draw(await api.foundry.learn()); } catch (e) { note.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); add.disabled = false; }
    });
    const added = s.products.flatMap((p) => p.added.map((q) => [p, q]));
    body.replaceChildren(...[
      h("div", { class: "banner info" }, icon("shield"), "The agents that build in Microsoft 365 are given the passages of Microsoft's own step-by-step documentation that fit what they are asked and what is on the screen. "
        + "Only topic phrases go to Microsoft's public documentation server; no tenant data and no person's request does. The articles are read again each week."),
      !s.enabled ? h("div", { class: "banner info" }, icon("alert"), "The library is switched off (learn.enabled in the config).") : null,
      h("div", { class: "grid g-kpi" }, kpi("Articles kept", fmt.n(s.pages), `of up to ${fmt.n(s.maxPages)}`), kpi("Last updated", s.updated ? fmt.ago(s.updated) : "never", s.lastRun?.seconds ? `took ${s.lastRun.seconds} s, ${fmt.n(s.lastRun.new)} new, ${fmt.n(s.lastRun.changed)} changed` : ""),
        kpi("Topics", fmt.n(s.products.reduce((n, p) => n + p.topics, 0)), "looked up each update")),
      s.running ? h("div", { class: "banner info" }, icon("alert"), `${s.progress.step || "Working"} (${fmt.n(s.progress.done)} of ${fmt.n(s.progress.total)})`) : null,
      s.lastRun?.errorCount ? h("p", { class: "muted", text: `${s.lastRun.errorCount} request(s) failed on the last update, for example: ${s.lastRun.errors?.[0] || ""}` }) : null,
      h("div", { class: "card" }, h("table", { class: "ftable" }, h("thead", {}, h("tr", {}, ["Product", "Articles", "Topics", "Last read"].map((c) => h("th", { text: c })))),
        h("tbody", {}, s.products.map((p) => h("tr", {}, h("td", { text: p.label }), h("td", { class: "num", text: fmt.n(p.pages) }), h("td", { class: "num", text: fmt.n(p.topics) }), h("td", { class: "muted", text: p.read ? fmt.ago(p.read) : "-" })))))),
      h("div", { class: "toolbar" }, update, h("span", { class: "muted", text: s.licence })),
      h("div", { class: "card" }, h("h3", { text: "Add a topic" }), h("p", { class: "muted", text: "Describe a procedure in a few words and the next update collects the best matching articles." }), h("div", { class: "actions" }, product, topic, add), note,
        added.length ? h("ul", { class: "flist" }, added.map(([p, q]) => { const rm = h("button", { class: "btn sm", type: "button" }, "Remove"); rm.addEventListener("click", async () => { rm.disabled = true; try { await api.foundry.learnPost("topic/remove", { product: p.id, query: q }); draw(await api.foundry.learn()); } catch (e) { note.replaceChildren(h("div", { class: "banner error" }, icon("alert"), e.message)); rm.disabled = false; } }); return h("li", {}, pill(p.label, "info"), h("span", { text: ` ${q} ` }), rm); })) : null)].filter(Boolean));
  };

  async function poll() {
    for (let i = 0; i < 400 && sec.isConnected; i++) {
      await new Promise((ok) => setTimeout(ok, 4000));
      try { const s = await api.foundry.learn(); draw(s); if (!s.running) return; } catch { return; }
    }
  }
  draw(st);
  if (st.running) poll();
  return sec;
}

const kpi = (label, value, note) => h("div", { class: "card kpi", style: { cursor: "default" } }, h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "note", text: note }));
