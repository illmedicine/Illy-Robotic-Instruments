/**
 * Live visitors from Google Analytics for the homepage widget.
 *
 * GET /api/analytics/live -> { liveUsers, liveCities: [{city, users}], stats, asOf }
 *
 * Reads the GA4 Realtime report (last 30 minutes) for the illyrobotic-ai.com property. The function
 * runs as the App Engine default service account, which the GA property grants Viewer. `stats` holds the
 * homepage totals (all time, today, last 7 days, top countries and cities), cached for 10 minutes. Only aggregate
 * counts are returned: no IPs, no client IDs. Responses are cached for 60 seconds.
 */

import { onRequest } from "firebase-functions/v2/https";
import { GoogleAuth } from "google-auth-library";

const PROPERTY = "properties/536598801"; // GA4 property for illyrobotic-ai.com
const CACHE_MS = 30 * 1000;
const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/analytics.readonly"] });
let cache = { at: 0, data: null };

const STATS_MS = 10 * 60 * 1000;
let statsCache = { at: 0, data: null };

async function runGa(method, token, body) {
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/${PROPERTY}:${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`GA ${method} ${r.status}`);
  return r.json();
}
const runRealtime = (token, body) => runGa("runRealtimeReport", token, body);

// Historical totals. GA can take some hours to finish processing the current day.
async function siteStats(token) {
  if (statsCache.data && Date.now() - statsCache.at < STATS_MS) return statsCache.data;
  const all = [{ startDate: "2020-01-01", endDate: "today" }];
  const report = (body) => runGa("runReport", token, body);
  const totals = (dateRanges) => report({
    dateRanges,
    metrics: ["totalUsers", "activeUsers", "engagedSessions", "screenPageViews", "userEngagementDuration", "engagementRate"].map((name) => ({ name })),
  }).then((r) => {
    const v = (r.rows?.[0]?.metricValues || []).map((m) => Number(m.value) || 0);
    const [users = 0, active = 0, engaged = 0, views = 0, seconds = 0, rate = 0] = v;
    return { users, engagedSessions: engaged, pageViews: views, avgEngagementSec: active ? Math.round(seconds / active) : 0, engagementRate: rate };
  });
  const top = (dimension, limit) => report({
    dateRanges: all,
    dimensions: [{ name: dimension }],
    metrics: [{ name: "totalUsers" }],
    orderBys: [{ metric: { metricName: "totalUsers" }, desc: true }],
    limit: 300,
  }).then((r) => {
    const rows = (r.rows || [])
      .map((x) => [x.dimensionValues[0].value, Number(x.metricValues[0].value)])
      .filter(([name]) => name && name !== "(not set)");
    return { count: rows.length, top: rows.slice(0, limit) };
  });
  const [allTime, today, week, countries, cities] = await Promise.all([
    totals(all),
    totals([{ startDate: "today", endDate: "today" }]),
    totals([{ startDate: "6daysAgo", endDate: "today" }]),
    top("country", 5),
    top("city", 9),
  ]);
  const data = { allTime, today, week, countryCount: countries.count, countries: countries.top, cities: cities.top, asOf: new Date().toISOString() };
  statsCache = { at: Date.now(), data };
  return data;
}

async function liveVisitors(_req, res) {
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
    // A failed totals report must not take the live count down with it.
    const stats = await siteStats(token).catch((e) => { console.error("analytics/stats", e); return statsCache.data; });
    cache = { at: Date.now(), data: { liveUsers, liveCities, stats, asOf: new Date().toISOString() } };
    return res.json(cache.data);
  } catch (e) {
    console.error("analytics/live", e);
    return res.status(503).json({ error: "live visitors unavailable" });
  }
}

// Its own function, so the marketing API keeps its runtime identity.
export const analyticsLive = onRequest(
  { serviceAccount: "isocial-e5297@appspot.gserviceaccount.com", invoker: "public" },
  liveVisitors
);
