import { h, icon } from "../dom.js";
import { api } from "../api.js";
import { pageHead } from "./common.js";
import { remoteScreen } from "./remotescreen.js";

const banner = (kind, ...kids) => h("div", { class: `banner ${kind}` }, ...kids);
const card = (title, ...kids) => h("div", { class: "card" }, h("h3", { text: title }), ...kids);

// When an administrator has set an agent to work in the Copilot window, its page shows this instead of a prompt box: a private browser window the server runs
// for the signed-in person, opened on Microsoft 365 Copilot. Returns null when the agent runs on a model here, so the caller shows its normal page.
const COPILOT = "https://m365.cloud.microsoft/chat";

export async function studioFor(agentId, title) {
  let st;
  try { st = await api.browser.studio(agentId); } catch { return null; }
  if (!st.workspace) return null;
  const root = h("div", {}, pageHead(title, "This assistant works in your own Microsoft 365 Copilot, signed in as you."));
  if (!st.available) return root.append(banner("info", icon("shield"), st.why || "The Copilot window is not available.")), root;
  root.append(banner("info", icon("shield"), "Copilot uses your own work account and your own Microsoft 365 Copilot licence, and answers only from what you can already open. It runs in Microsoft's cloud under your organization's Microsoft 365 agreement. "
    + `The window is private to you: it forgets your sign-in when you close it, when you leave this page, or after ${st.idleMinutes} minutes without activity.`));
  const stage = h("div", {});
  const open = h("button", { class: "btn primary", type: "button" }, "Open my Copilot here");
  const tab = h("a", { class: "btn", href: COPILOT, target: "_blank", rel: "noopener noreferrer", text: "Open it in a new tab instead" });
  stage.append(card("Your Copilot", h("p", { class: "muted", text: "Opening it here takes up to 30 seconds and asks you to sign in. A new tab uses the sign-in your browser already has and is faster." }), h("div", { class: "actions" }, open, tab)));
  root.append(stage);

  function show(s) {
    const stop = h("button", { class: "btn", type: "button" }, "Close the window");
    const panel = card("Your Copilot");
    const ctl = remoteScreen({ id: s.id, viewport: s.viewport, host: root, stream: true,
      onClosed: (text) => stage.replaceChildren(card("Window closed", h("p", { class: "muted", text: text || "The window is closed." }), h("div", { class: "actions" }, again()))) });
    stop.addEventListener("click", () => ctl.close());
    panel.append(h("div", { class: "actions" }, stop, ctl.where, ctl.left), ctl.screen);
    stage.replaceChildren(panel);
    ctl.screen.focus();
  }
  function again() {
    const b = h("button", { class: "btn primary", type: "button" }, "Open it again");
    b.addEventListener("click", start);
    return b;
  }
  async function start() {
    stage.replaceChildren(h("div", { class: "empty", text: "Opening your Copilot..." }));
    try { show(await api.browser.post("start", { mode: "studio", agent: agentId })); } catch (e) { stage.replaceChildren(banner("error", e.message), h("div", { class: "actions" }, again())); }
  }
  open.addEventListener("click", start);
  if (st.session) show({ id: st.session, viewport: st.viewport });
  return root;
}
