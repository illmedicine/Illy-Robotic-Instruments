// Answers the application's reads from what a snapshot captured, so the real pages run unchanged inside a standalone HTML file.
// A read that was not captured, and anything that needs the live server (AI, syncing, saving), answers with an error the page already knows how to show.

import { peopleFrom, findIn } from "./staticpeople.js";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const NO_AI = { enabled: false, provider: "", deployment: null, includePersonalData: false, demo: false };

// `tenants` maps a tenant id to a loader for that tenant's own snapshot (for example Illy Robotic Instruments). A request with
// tenant=<id> reads that snapshot; it is loaded the first time it is needed.
export function installReplay(snap, tenants = {}) {
  const real = window.fetch.bind(window);
  const loaded = new Map();
  const tenantSnap = (id) => {
    if (!loaded.has(id)) loaded.set(id, tenants[id] ? tenants[id]() : Promise.resolve(null));
    return loaded.get(id);
  };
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
      const q = new URLSearchParams(path.split("?")[1] || "");
      const tenant = q.get("tenant");
      if (tenant) {
        q.delete("tenant");
        const plain = bare + (q.toString() ? `?${q}` : "");
        const t = await tenantSnap(tenant);
        if (t && plain in t.get) return json(200, t.get[plain]);
        return json(404, { error: `${tenant === "illy" ? "Illy Robotic Instruments" : tenant} does not connect this source.` });
      }
      if (path in snap.get) return json(200, snap.get[path]);
      return json(404, { error: "No data for this view." });
    }
    if (method === "POST" && path.split("?")[0] === "/api/people/find") {
      const tenant = new URLSearchParams(path.split("?")[1] || "").get("tenant") || "acme";
      const src = tenant === "acme" ? snap.get : (await tenantSnap(tenant))?.get;
      if (!src) return json(404, { error: "No data for this view." });
      return json(200, findIn(peopleFrom(src), JSON.parse(String(init.body || "{}"))));
    }
    const hits = snap.post[path.split("?")[0]];
    if (hits?.length) {
      const body = String(init.body || "");
      return json(200, (hits.find((x) => x.body === body) || hits[hits.length - 1]).resp);
    }
    return json(503, { error: "This needs the live Platform Manager server." });
  };
}
