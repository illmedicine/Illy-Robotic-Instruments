// GitHub Pages cannot run the live Platform Manager API. Load the neutral demo replay
// and start the full application shell using the same page registry as the live application.

// The sample data sets live in Firebase Storage, so they load quickly from anywhere. The copy in this site is the fallback.
const SAMPLES = "https://firebasestorage.googleapis.com/v0/b/isocial-e5297.firebasestorage.app/o/samples%2Fv1%2F";
const sample = async (name) => {
  try {
    const r = await fetch(`${SAMPLES}${name}?alt=media`);
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } catch {
    const r = await fetch(`assets/data/${name}`, { cache: "no-store" });
    if (!r.ok) throw new Error(`Sample data could not be loaded (${r.status}).`);
    return r.json();
  }
};

const snapshot = await sample("ppm-static.json");
const { installReplay } = await import("./staticapi.js");
// Illy Robotic Instruments is a second connected tenant with its own sample set, read only when a screen asks for it.
installReplay(snapshot, { illy: () => sample("illy-static.json").catch(() => null) });
window.__PPM_STATIC = snapshot;
await import("./main.js");
