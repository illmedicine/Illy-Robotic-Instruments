// GitHub Pages cannot run the live Platform Manager API. Load the neutral demo replay
// and start the full application shell using the same page registry as the live application.
const response = await fetch("assets/data/ppm-static.json", { cache: "no-store" });
if (!response.ok) throw new Error(`Demo data could not be loaded (${response.status}).`);
const snapshot = await response.json();
const { installReplay } = await import("./staticapi.js");
// Illy Robotic Instruments is a second connected tenant with its own snapshot, read only when a screen asks for it.
installReplay(snapshot, {
  illy: () => fetch("assets/data/illy-static.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
});
window.__PPM_STATIC = snapshot;
await import("./main.js");
