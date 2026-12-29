import { h, icon, pill, fmt } from "../dom.js";
import { api } from "../api.js";
import { dataTable, openDrawer } from "../ui.js";

// Azure Fabric capacities: a live running or paused indicator in the title bar, and (only when an administrator has switched it on) pause and resume buttons.

const PHASE_TEXT = { on: "Running", off: "Paused", changing: "Changing", problem: "Problem", unknown: "Unknown" };
const PHASE_PILL = { on: "ok", off: "", changing: "warn", problem: "risk", unknown: "" };
const DOT = { on: "ok pulse", off: "off", changing: "warn pulse", problem: "error", unknown: "off" };

// What the title bar shows: the state of what can be read, or an amber notice when a capacity named in the configuration cannot be seen yet.
export function beaconView(d) {
  const caps = d?.capacities || [], missing = d?.missing || [];
  if (!caps.length) {
    if (!missing.length) return null;
    return { kind: "missing", dot: "warn", text: `Fabric ${missing[0]}: not visible to Platform Manager`, title: `${missing.join(", ")} cannot be read. Platform Manager's Azure app needs the Reader role on the subscription that holds it.` };
  }
  const on = caps.filter((c) => c.phase === "on").length, changing = caps.filter((c) => c.phase === "changing").length, bad = caps.filter((c) => c.phase === "problem").length;
  const kind = bad ? "problem" : changing ? "changing" : on ? "on" : "off";
  const one = caps.length === 1 ? caps[0] : null;
  const text = one ? `Fabric ${one.name} (${one.sku}): ${PHASE_TEXT[one.phase].toLowerCase()}` : `Fabric: ${on} of ${caps.length} running${changing ? `, ${changing} changing` : ""}${bad ? `, ${bad} with a problem` : ""}`;
  return { kind, dot: DOT[kind], text, title: caps.map((c) => `${c.name} (${c.sku || "?"}, ${c.location}): ${c.state || "unknown"}`).join("\n") + (missing.length ? `\nNot visible: ${missing.join(", ")}` : "") };
}

// Polls the capacity state every 30 seconds while the tab is visible and paints the chip.
export function startBeacon(chip, go) {
  const dot = chip.querySelector(".dot"), text = chip.querySelector(".beacon-text");
  let timer = null;
  const paint = (d) => {
    const v = beaconView(d);
    chip.hidden = !v;
    if (!v) return;
    dot.className = "dot " + v.dot;
    text.textContent = v.text;
    chip.title = v.title + "\nClick for details.";
  };
  const tick = async () => {
    if (document.visibilityState === "visible") {
      try { paint(await api.azureFabric()); } catch { chip.hidden = true; }
    }
    timer = setTimeout(tick, 30000);
  };
  chip.addEventListener("click", () => go("azuresubscription"));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { clearTimeout(timer); tick(); } });
  window.addEventListener("ppm-fabric-changed", async () => { try { paint(await api.azureFabric()); } catch { /* the next poll will try again */ } });
  tick();
}

function confirmDrawer(cap, action, done) {
  const word = action === "resume" ? "Resume" : "Pause";
  const input = h("input", { class: "input", type: "text", "aria-label": "Type the capacity name", placeholder: cap.name, autocomplete: "off" });
  const msg = h("div", { class: "note" });
  const go = h("button", { class: "btn primary", type: "button", text: `${word} ${cap.name}`, onclick: async () => {
    go.disabled = true;
    try {
      await api.azureFabricAction({ id: cap.id, action, confirm: input.value });
      document.querySelector(".scrim")?.click();
      window.dispatchEvent(new Event("ppm-fabric-changed"));
      done();
    } catch (e) { msg.textContent = e.message; go.disabled = false; }
  } });
  openDrawer(`${word} ${cap.name}`, [["Capacity", cap.name], ["Size", cap.sku], ["Region", cap.location], ["State now", cap.state]], [], h("div", { class: "section" },
    h("p", { class: "muted", text: action === "resume" ? "Resuming starts billing for this capacity at its hourly rate until it is paused again." : "Pausing stops billing for compute and interrupts anything running on the capacity. Workspaces and items are kept." }),
    h("p", { text: "Type the capacity name to confirm." }), input, h("div", { class: "toolbar", style: { marginTop: "10px" } }, go), msg));
}

export function fabricPanel(d, subName, reload) {
  const root = h("div", { class: "section" }, h("h2", { text: "Fabric capacities in Azure" }));
  const caps = d?.capacities || [];
  if (!caps.length) {
    root.append(d?.missing?.length
      ? h("div", { class: "banner warn" }, icon("alert"), `Platform Manager cannot see ${d.missing.join(", ")}, so it cannot say whether it is running. Give its Azure app the Reader role on the subscription that holds it (see Azure > Subscriptions for the command).`)
      : h("div", { class: "banner info" }, icon("alert"), "No Azure Fabric capacity was found in the subscriptions Platform Manager can read. A Fabric trial capacity is not an Azure resource and never appears here."));
    return root;
  }
  if (!d.enabled) root.append(h("div", { class: "banner info" }, icon("alert"), "Platform Manager only shows whether each capacity is running. To pause and resume from here, an administrator turns on fabricControl in the configuration and names the capacities."));
  root.append(dataTable({
    rows: caps, csvName: "fabric-capacities-azure", pageSize: 10, searchText: (r) => `${r.name} ${r.rg} ${r.sku}`,
    columns: [{ key: "name", label: "Capacity" }, { key: "sub", label: "Subscription", render: (r) => subName(r.sub) }, { key: "rg", label: "Resource group" }, { key: "sku", label: "Size" }, { key: "location", label: "Region" },
      { key: "phase", label: "State", render: (r) => pill(`${PHASE_TEXT[r.phase] || r.phase}${r.state && r.state !== PHASE_TEXT[r.phase] ? " (" + r.state + ")" : ""}`, PHASE_PILL[r.phase] || ""), sort: (r) => r.phase },
      { key: "act", label: "", render: (r) => {
        if (!r.control) return h("span", { class: "muted", text: d.enabled ? "not on the control list" : "" });
        if (r.phase === "off") return h("button", { class: "btn", type: "button", text: "Resume", onclick: () => confirmDrawer(r, "resume", reload) });
        if (r.phase === "on") return h("button", { class: "btn", type: "button", text: "Pause", onclick: () => confirmDrawer(r, "suspend", reload) });
        return h("span", { class: "muted", text: "wait for it to settle" });
      } }] }));
  root.append(h("p", { class: "muted", text: `State read ${d.asOf ? fmt.dt(d.asOf) : "just now"}. It refreshes every 30 seconds while this page is open.` }));
  for (const e of d.errors || []) root.append(h("div", { class: "banner warn" }, icon("alert"), `${subName(e.sub)}: ${e.error}`));
  return root;
}
