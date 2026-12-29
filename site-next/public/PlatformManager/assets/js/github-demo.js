// GitHub Pages cannot run the live Platform Manager API. Load the neutral demo replay
// and start the full application shell using the same page registry as the live application.
const response = await fetch("assets/data/ppm-static.json", { cache: "no-store" });
if (!response.ok) throw new Error(`Demo data could not be loaded (${response.status}).`);
const snapshot = await response.json();
const { installReplay } = await import("./staticapi.js");
installReplay(snapshot);
window.__PPM_STATIC = snapshot;
await import("./main.js");
