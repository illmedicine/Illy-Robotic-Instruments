// Answers the application's reads from what a snapshot captured, so the real pages run unchanged inside a standalone HTML file.
// A read that was not captured, and anything that needs the live server (AI, syncing, saving), answers with an error the page already knows how to show.

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const NO_AI = { enabled: false, provider: "", deployment: null, includePersonalData: false, demo: false };

export function installReplay(snap) {
  const real = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const raw = typeof input === "string" ? input : input.url;
    const path = raw.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, "").replace(/^file:\/\/\/?/, "/");
    if (!path.startsWith("/api/") && !path.startsWith("/auth/")) return real(input, init);
    const method = String(init.method || (typeof input === "object" && input.method) || "GET").toUpperCase();
    if (method === "GET") {
      const [bare] = path.split("?");
      if (bare === "/api/status") return json(200, snap.status);
      if (bare === "/api/me") return json(200, snap.me);
      if (bare === "/api/ai/status") return json(200, NO_AI);
      if (path in snap.get) return json(200, snap.get[path]);
      return json(404, { error: "That was not part of this snapshot: it holds what the pages loaded when it was exported." });
    }
    const hits = snap.post[path.split("?")[0]];
    if (hits?.length) {
      const body = String(init.body || "");
      return json(200, (hits.find((x) => x.body === body) || hits[hits.length - 1]).resp);
    }
    return json(503, { error: "This needs the live Platform Manager server (it is not available in a snapshot)." });
  };
}
