import { h } from "./dom.js";
import { SCOPES, scope, setScope, onScope } from "./tenants.js";
import { play } from "./sound.js";

// The tenant switch in the middle of the top bar: ACME CORP, Both, or Illy. A tactile slider: drag the thumb or tap a slot.
// Each slot has its own click, and the slider clicks again every time the thumb passes over a slot while it is dragged.

const LABEL = { acme: "ACME CORP", both: "Both", illy: "Illy GCC" };
const TONE = { acme: "slotLow", both: "slotMid", illy: "slotHigh" };

export function mountTenantSwitch(host) {
  if (!host) return;
  const thumb = h("span", { class: "tsw-thumb", "aria-hidden": "true" });
  const slots = SCOPES.map((s) => h("span", { class: "tsw-slot", role: "radio", "data-scope": s, text: LABEL[s] }));
  const track = h("div", { class: "tsw-track", role: "radiogroup", "aria-label": "Tenant shown on this page" }, thumb, ...slots);
  host.replaceChildren(h("div", { class: "tsw" }, track, h("span", { class: "tsw-hint", "aria-live": "polite" })));
  const hint = host.querySelector(".tsw-hint");

  function paint(s = scope(), at = SCOPES.indexOf(s)) {
    thumb.style.transform = `translateX(${at * 100}%)`;
    track.dataset.scope = s;
    slots.forEach((el, i) => {
      const on = i === at;
      el.setAttribute("aria-checked", String(on));
      el.tabIndex = on ? 0 : -1;
    });
    hint.textContent = s === "both" ? "Showing both tenants" : `Showing ${LABEL[s]} only`;
  }

  // A thumb position from a pointer (or during a drag): the slot under it.
  const slotAt = (x) => {
    const r = track.getBoundingClientRect();
    const i = Math.floor(((x - r.left) / r.width) * SCOPES.length);
    return Math.min(SCOPES.length - 1, Math.max(0, i));
  };

  let drag = null; // { last } while a drag is in progress
  track.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    drag = { last: slotAt(e.clientX) };
    track.setPointerCapture(e.pointerId);
    paint(SCOPES[drag.last], drag.last);
    play(TONE[SCOPES[drag.last]], true);
  });
  track.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const i = slotAt(e.clientX);
    if (i === drag.last) return;
    drag.last = i;
    paint(SCOPES[i], i);
    play(TONE[SCOPES[i]], true); // a click for each slot the thumb passes over
  });
  const finish = () => {
    if (!drag) return;
    const s = SCOPES[drag.last];
    drag = null;
    setScope(s);
    paint();
  };
  track.addEventListener("pointerup", finish);
  track.addEventListener("pointercancel", () => { drag = null; paint(); });

  // Keyboard: left and right move the slider one slot, and Home and End jump to the ends.
  track.addEventListener("keydown", (e) => {
    const i = SCOPES.indexOf(scope());
    let to = null;
    if (e.key === "ArrowLeft") to = Math.max(0, i - 1);
    else if (e.key === "ArrowRight") to = Math.min(SCOPES.length - 1, i + 1);
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = SCOPES.length - 1;
    if (to == null) return;
    e.preventDefault();
    if (to !== i) {
      setScope(SCOPES[to]);
      play(TONE[SCOPES[to]], true);
    }
    slots[to].focus();
  });

  paint();
  onScope((s) => paint(s));
}
