/**
 * Live visitors from Google Analytics for the homepage widget.
 *
 * GET /api/analytics/live -> { liveUsers, liveCities: [{city, users}], asOf }
 *
 * Reads the GA4 Realtime report (last 30 minutes) for the illyrobotic-ai.com property using this
 * function's own service account, which is granted Viewer on the property. Only aggregate counts
 * are returned: no IPs, no client IDs. Responses are cached for 60 seconds.
 */

import { GoogleAuth } from "google-auth-library";

const PROPERTY = "properties/536598801"; // GA4 property for illyrobotic-ai.com
const CACHE_MS = 60 * 1000;
const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/analytics.readonly"] });
let cache = { at: 0, data: null };

async function runRealtime(token, body) {
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/${PROPERTY}:runRealtimeReport`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`GA realtime ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

export function mountAnalytics(app) {
  app.get("/api/analytics/live", async (_req, res) => {
    res.set("Cache-Control", "public, max-age=30");
    if (cache.data && Date.now() - cache.at < CACHE_MS) return res.json(cache.data);
    try {
      const client = await auth.getClient();
      const { token } = await client.getAccessToken();
      const [total, cities] = await Promise.all([
        runRealtime(token, { metrics: [{ name: "activeUsers" }] }),
        runRealtime(token, { dimensions: [{ name: "city" }], metrics: [{ name: "activeUsers" }], limit: 5 }),
      ]);
      const liveUsers = Number(total.rows?.[0]?.metricValues?.[0]?.value || 0);
      const liveCities = (cities.rows || [])
        .map((r) => ({ city: r.dimensionValues[0].value, users: Number(r.metricValues[0].value) }))
        .filter((c) => c.city && c.city !== "(not set)" && c.users > 0);
      cache = { at: Date.now(), data: { liveUsers, liveCities, asOf: new Date().toISOString() } };
      return res.json(cache.data);
    } catch (e) {
      console.error("analytics/live", e);
      return res.status(503).json({ error: "live visitors unavailable" });
    }
  });
}
