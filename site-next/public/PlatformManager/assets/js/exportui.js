import { h, icon } from "./dom.js";

// Which product menu the current page belongs to and the pages an administrator can export from it; main.js sets this on every page change (administrators only).
export const exporter = { current: null };

// The Export button that sits in a page's header. It builds the snapshot in this browser, so the file never passes through the server.
export function exportButton() {
  const x = exporter.current;
  if (!x || window.__ppmExport) return null;
  const label = h("span", { text: `Export ${x.name} as HTML` });
  const btn = h("button", { class: "btn", type: "button", "data-export": "1", title: `Download one standalone HTML file with ${x.pages.length === 1 ? "this page" : `all ${x.pages.length} ${x.name} pages as tabs`}, working like the application over a copy of the data as it is now, to send for evaluation.`,
    onclick: async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        await x.run(x, (t) => { label.textContent = t; });
        label.textContent = "Exported";
      } catch (e) {
        label.textContent = `Export ${x.name} as HTML`;
        alert(`The export did not finish: ${e.message}`);
      } finally {
        setTimeout(() => { btn.disabled = false; label.textContent = `Export ${x.name} as HTML`; }, 2500);
      }
    } }, icon("download"), label);
  return btn;
}
