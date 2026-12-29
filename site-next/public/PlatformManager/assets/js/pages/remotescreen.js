import { h } from "../dom.js";
import { api } from "../api.js";

// The person's private browser window, streamed as pictures into a canvas; clicks, keys, paste and scrolling go back to the server.
// With `stream` the window arrives as one continuous picture stream in an <img> (smooth enough to work in); otherwise it is polled into a canvas.
// `host` is any element of the page: the window is closed when it leaves the document. Returns {screen, where, left, back, close}.
const PLAIN_KEYS = ["Enter", "Tab", "Escape", "Backspace", "Delete", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End", "PageDown", "PageUp"];
const COMBOS = ["Control+a", "Control+c", "Control+z", "Control+y"];
const STUDIO_COMBOS = [...COMBOS, "Control+s", "Control+x", "Control+f", "Control+/", "Control+Enter", "Shift+Enter", "Shift+Tab", "Control+Shift+p"];

export function remoteScreen({ id, viewport, host, onClosed, stream = false }) {
  const [W, H] = viewport;
  let alive = true, inFlight = Promise.resolve(), typed = "", typeTimer = null, wheel = 0, wheelTimer = null;
  const screen = stream
    ? h("div", { class: "studio-screen", tabindex: "0", "aria-label": "Workspace. Click it, then type." }, h("img", { src: `/api/browser/stream?id=${id}`, alt: "", draggable: "false" }))
    : h("canvas", { class: "remote-screen", width: String(W), height: String(H), tabindex: "0", "aria-label": "Browser window. Click it, then type." });
  const ctx = stream ? null : screen.getContext("2d");
  const where = h("span", { class: "muted", text: "" });
  const left = h("span", { class: "muted", text: "" });
  const send = (body) => (inFlight = inFlight.then(() => api.browser.post("input", { id, ...body })).catch(() => null));
  const flushText = () => { clearTimeout(typeTimer); if (typed) { const t = typed; typed = ""; send({ kind: "text", text: t }); } };
  const pos = (ev) => { const r = screen.getBoundingClientRect(); return { x: Math.round((ev.clientX - r.left) * W / r.width), y: Math.round((ev.clientY - r.top) * H / r.height) }; };
  const combos = stream ? STUDIO_COMBOS : COMBOS;
  screen.addEventListener("mousedown", (ev) => {
    screen.focus(); flushText();
    if (stream && ev.button === 2) return; // the context menu event carries a right click
    send({ kind: stream && ev.detail >= 2 ? "dblclick" : "click", ...pos(ev) });
  });
  if (stream) screen.addEventListener("contextmenu", (ev) => { ev.preventDefault(); flushText(); send({ kind: "context", ...pos(ev) }); });
  screen.addEventListener("keydown", (ev) => {
    if (ev.key === "v" && (ev.ctrlKey || ev.metaKey)) return; // the paste event carries the text
    if (["Shift", "Control", "Alt", "Meta"].includes(ev.key)) return;
    if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); typed += ev.key; clearTimeout(typeTimer); typeTimer = setTimeout(flushText, 120); return; }
    const name = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    const key = ev.ctrlKey ? `Control+${ev.shiftKey ? "Shift+" : ""}${name}` : ev.shiftKey && stream ? `Shift+${name}` : name;
    if (!PLAIN_KEYS.includes(key) && !combos.includes(key)) return;
    ev.preventDefault(); flushText(); send({ kind: "key", key });
  });
  screen.addEventListener("paste", (ev) => { ev.preventDefault(); typed += ev.clipboardData.getData("text").slice(0, 2000); flushText(); });
  screen.addEventListener("wheel", (ev) => { ev.preventDefault(); wheel += ev.deltaY; clearTimeout(wheelTimer); wheelTimer = setTimeout(() => { const dy = wheel; wheel = 0; send({ kind: "scroll", dy }); }, 100); }, { passive: false });
  const back = () => send({ kind: "back" });

  const ended = (text) => { if (alive) { alive = false; onClosed?.(text); } };
  const close = async () => { if (!alive) return; alive = false; try { await api.browser.post("stop", { id }); } catch { /* already closed */ } onClosed?.("You closed the window. Nothing from it is kept."); };

  if (!stream) {
    (async () => {
      while (alive && host.isConnected) {
        try {
          const r = await fetch(`/api/browser/frame?id=${id}`, { credentials: "same-origin" });
          if (r.ok) ctx.drawImage(await createImageBitmap(await r.blob()), 0, 0);
          else if (r.status === 404 || r.status === 410) return ended("The window closed (idle or time limit).");
        } catch { /* try again */ }
        await new Promise((ok) => setTimeout(ok, 600));
      }
      if (alive) { alive = false; api.browser.post("stop", { id }).catch(() => null); }
    })();
  }
  (async () => {
    while (alive && host.isConnected) {
      try { const s = await api.browser.state(id); where.textContent = (s.url || "").replace(/^https:\/\//, "").slice(0, 80); left.textContent = `closes after ${Math.max(1, Math.ceil(s.secondsLeft / 60))} min without activity`; } catch (e) {
        if (stream && (e.status === 404 || e.status === 410)) return ended("The window closed (idle or time limit).");
      }
      await new Promise((ok) => setTimeout(ok, 3000));
    }
    if (stream && alive) { alive = false; api.browser.post("stop", { id }).catch(() => null); }
  })();
  return { screen, where, left, back, close, get alive() { return alive; } };
}
