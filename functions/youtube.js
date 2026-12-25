/**
 * YouTube publishing for the marketing admin.
 *
 * Uses the official YouTube Data API v3 (videos.insert) with a Google OAuth
 * connection to the channel's owner account. Like LinkedIn, nothing uploads until an
 * admin approves a video in the dashboard. Approved videos can be published now, or
 * queued with a time and uploaded by the scheduler (publishDueYoutube).
 *
 * Tokens live in Firestore (marketing_secrets/youtube), which browsers cannot read.
 *
 * Routes (all under /api, served by the `api` function):
 *   GET  /api/youtube/connect                   admin -> { url } to start OAuth
 *   GET  /api/youtube/callback                  Google redirect target
 *   GET  /api/youtube/status                    admin -> { connected, channelTitle, channelId, customUrl }
 *   GET  /api/youtube/videos                    admin -> video queue (campaign, status, links)
 *   POST /api/youtube/videos                    admin -> create draft { videoPath, title, description, privacy, campaign, scheduledFor, tags }
 *   POST /api/youtube/videos/:id/publish        admin -> upload now (approved videos only)
 * Approve and reject reuse /api/marketing/posts/:id/approve and /reject.
 */

import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { randomBytes } from "crypto";

export const YOUTUBE_SCOPES = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly";
const REDIRECT_URI = "https://www.illyrobotic-ai.com/api/youtube/callback";
const ADMIN_BACK = "https://www.illyrobotic-ai.com/admin/";
const OAUTH_TTL_MS = 10 * 60 * 1000;
const PRIVACY = ["private", "unlisted", "public"];
const CATEGORY_SCIENCE_TECH = "28";
const MAX_UPLOAD_BYTES = 128 * 1024 * 1024; // multipart upload limit used here; larger files need a resumable upload

const db = () => getFirestore();

/** Exchanges the stored refresh token for a short-lived access token. */
export async function youtubeAccessToken(clientId, clientSecret) {
  const snap = await db().collection("marketing_secrets").doc("youtube").get();
  if (!snap.exists || !snap.data().refreshToken) throw new Error("YouTube is not connected. Connect the channel first.");
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: snap.data().refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) throw new Error(`YouTube token refresh failed: ${json.error_description || json.error || res.status}`);
  return json.access_token;
}

/** Uploads one MP4 with its metadata (multipart). Returns the new video id. */
export async function uploadYoutubeVideo({ bytes, meta, accessToken }) {
  const boundary = "illyyt" + randomBytes(12).toString("hex");
  const head = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\nContent-Type: video/mp4\r\n\r\n`
  );
  const tail = Buffer.from(`\r\n--${boundary}--`);
  const body = Buffer.concat([head, bytes, tail]);
  const res = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
      "Content-Length": String(body.length),
    },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.id) throw new Error(`YouTube rejected the upload (${res.status}): ${JSON.stringify(json.error || json).slice(0, 300)}`);
  return json.id;
}

/** Downloads the video from Storage, uploads it, and records the result on the queue item. */
export async function publishVideoDoc(ref, post, clientId, clientSecret) {
  const [bytes] = await getStorage().bucket().file(post.videoPath).download();
  if (bytes.length > MAX_UPLOAD_BYTES) throw new Error("Video is larger than 128 MB; split or compress it before publishing.");
  const accessToken = await youtubeAccessToken(clientId, clientSecret);
  const tags = Array.isArray(post.tags) ? post.tags.slice(0, 30) : [];
  const meta = {
    snippet: { title: post.title, description: post.description || "", tags, categoryId: CATEGORY_SCIENCE_TECH },
    status: { privacyStatus: post.privacy || "private", selfDeclaredMadeForKids: false },
  };
  const videoId = await uploadYoutubeVideo({ bytes, meta, accessToken });
  await ref.update({
    status: "published",
    youtubeVideoId: videoId,
    youtubeUrl: `https://youtu.be/${videoId}`,
    publishedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    error: null,
  });
  return videoId;
}

/** Scheduler entry point: uploads approved videos whose scheduled time has passed. */
export async function publishDueYoutube(clientId, clientSecret) {
  const now = Date.now();
  const snap = await db().collection("marketing_posts").where("platform", "==", "youtube").where("status", "==", "approved").get();
  let done = 0;
  for (const doc of snap.docs) {
    const post = doc.data();
    // Only videos with a scheduled time go out automatically. Unscheduled approved videos wait for Publish.
    if (!post.scheduledFor || post.scheduledFor > now) continue;
    try {
      await publishVideoDoc(doc.ref, post, clientId, clientSecret);
      done++;
    } catch (err) {
      console.error("Scheduled YouTube publish failed", doc.id, err);
      await doc.ref.update({ status: "failed", error: String(err.message || err).slice(0, 500), updatedAt: FieldValue.serverTimestamp() });
    }
  }
  return done;
}

/** Mounts the YouTube routes. `requireAdmin` and the secret come from marketing.js. */
export function mountYouTube(app, { requireAdmin, youtubeClientSecret }) {
  const clientId = () => process.env.YOUTUBE_CLIENT_ID || "";
  const clientSecret = () => youtubeClientSecret.value();

  app.get("/api/youtube/connect", requireAdmin, async (_req, res) => {
    if (!clientId()) return res.status(409).json({ error: "YouTube is not configured yet (YOUTUBE_CLIENT_ID is missing)." });
    const state = randomBytes(24).toString("hex");
    await db().collection("marketing_oauth").doc(state).set({ createdAt: Date.now(), provider: "youtube" });
    const url =
      "https://accounts.google.com/o/oauth2/v2/auth" +
      `?response_type=code&client_id=${encodeURIComponent(clientId())}` +
      `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
      `&scope=${encodeURIComponent(YOUTUBE_SCOPES)}` +
      `&access_type=offline&prompt=consent&include_granted_scopes=true&state=${state}`;
    return res.json({ url });
  });

  app.get("/api/youtube/callback", async (req, res) => {
    const { code, state, error } = req.query;
    if (error || !code || !state) {
      console.error("YouTube authorization returned an error", { error });
      return res.redirect(`${ADMIN_BACK}?youtube=error&reason=${encodeURIComponent(String(error || "missing_code").slice(0, 80))}`);
    }
    try {
      const ref = db().collection("marketing_oauth").doc(String(state));
      const snap = await ref.get();
      await ref.delete();
      if (!snap.exists || snap.data().provider !== "youtube" || Date.now() - snap.data().createdAt > OAUTH_TTL_MS) {
        return res.redirect(`${ADMIN_BACK}?youtube=expired`);
      }
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: String(code),
          redirect_uri: REDIRECT_URI,
          client_id: clientId(),
          client_secret: clientSecret(),
        }),
      });
      const tok = await tokenRes.json();
      if (!tokenRes.ok || !tok.access_token) {
        console.error("YouTube token exchange failed", tok);
        return res.redirect(`${ADMIN_BACK}?youtube=error&reason=token`);
      }
      if (!tok.refresh_token) {
        return res.redirect(`${ADMIN_BACK}?youtube=error&reason=no_refresh_token`);
      }
      // Which channel did the signed-in account authorise?
      const chRes = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
        headers: { Authorization: `Bearer ${tok.access_token}` },
      });
      const ch = await chRes.json();
      const channel = ch.items && ch.items[0];
      if (!channel) {
        return res.redirect(`${ADMIN_BACK}?youtube=error&reason=no_channel`);
      }
      await db().collection("marketing_secrets").doc("youtube").set({
        refreshToken: tok.refresh_token,
        channelId: channel.id,
        channelTitle: channel.snippet?.title || "",
        customUrl: channel.snippet?.customUrl || "",
        scope: tok.scope || YOUTUBE_SCOPES,
        connectedAt: FieldValue.serverTimestamp(),
      });
      return res.redirect(`${ADMIN_BACK}?youtube=connected`);
    } catch (err) {
      console.error("YouTube callback error", err);
      return res.redirect(`${ADMIN_BACK}?youtube=error&reason=server`);
    }
  });

  app.get("/api/youtube/status", requireAdmin, async (_req, res) => {
    const snap = await db().collection("marketing_secrets").doc("youtube").get();
    if (!snap.exists) return res.json({ connected: false, configured: !!clientId() });
    const d = snap.data();
    return res.json({ connected: true, configured: !!clientId(), channelId: d.channelId, channelTitle: d.channelTitle, customUrl: d.customUrl });
  });

  // Chooses which channel on the connected Google account the dashboard uses. The account can own
  // several channels (a personal one and brand channels); this picks the one with the given handle.
  app.post("/api/youtube/channel/select", requireAdmin, async (req, res) => {
    const handle = String(req.body?.handle || "illmedicineai").replace(/^@/, "").toLowerCase();
    try {
      const accessToken = await youtubeAccessToken(clientId(), clientSecret());
      const chRes = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true&maxResults=50", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const ch = await chRes.json();
      const items = ch.items || [];
      const match = items.find((c) => (c.snippet?.customUrl || "").replace(/^@/, "").toLowerCase() === handle);
      if (!match) {
        return res.status(404).json({ error: `No channel with handle @${handle} is on this Google account. Channels found: ${items.map((c) => c.snippet?.customUrl || c.snippet?.title).join(", ") || "none"}` });
      }
      await db().collection("marketing_secrets").doc("youtube").update({
        channelId: match.id,
        channelTitle: match.snippet?.title || "",
        customUrl: match.snippet?.customUrl || "",
        channelSelectedAt: FieldValue.serverTimestamp(),
      });
      return res.json({ channelId: match.id, channelTitle: match.snippet?.title || "", customUrl: match.snippet?.customUrl || "" });
    } catch (err) {
      console.error("YouTube channel select failed", err);
      return res.status(502).json({ error: String(err.message || err) });
    }
  });

  app.get("/api/youtube/videos", requireAdmin, async (_req, res) => {
    const snap = await db().collection("marketing_posts").where("platform", "==", "youtube").get();
    const videos = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        title: x.title || "",
        description: x.description || "",
        videoPath: x.videoPath || null,
        privacy: x.privacy || "private",
        campaign: x.campaign || "Unassigned",
        tags: x.tags || [],
        status: x.status,
        scheduledFor: x.scheduledFor || null,
        youtubeUrl: x.youtubeUrl || null,
        error: x.error || null,
        createdAt: x.createdAt?.toMillis?.() || 0,
      };
    }).sort((a, b) => b.createdAt - a.createdAt);
    return res.json({ videos });
  });

  app.post("/api/youtube/videos", requireAdmin, async (req, res) => {
    const videoPath = String(req.body?.videoPath || "");
    const title = String(req.body?.title || "").trim();
    const description = String(req.body?.description || "").trim();
    const privacy = String(req.body?.privacy || "private");
    const campaign = String(req.body?.campaign || "").trim().slice(0, 80) || "Unassigned";
    const tags = Array.isArray(req.body?.tags) ? req.body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 30) : [];
    let scheduledFor = null;
    if (req.body?.scheduledFor) {
      scheduledFor = Date.parse(req.body.scheduledFor);
      if (!Number.isFinite(scheduledFor)) return res.status(400).json({ error: "Scheduled time is not a valid date." });
    }
    if (!/^marketing\/[\w\-./]+\.mp4$/i.test(videoPath)) {
      return res.status(400).json({ error: "Choose an MP4 from the marketing folder in Storage." });
    }
    if (!title || title.length > 100) return res.status(400).json({ error: "Title is required (max 100 characters)." });
    if (description.length > 5000) return res.status(400).json({ error: "Description is too long (max 5000 characters)." });
    if (!PRIVACY.includes(privacy)) return res.status(400).json({ error: "Privacy must be private, unlisted or public." });
    const ref = await db().collection("marketing_posts").add({
      platform: "youtube",
      videoPath, title, description, privacy, campaign, tags,
      scheduledFor,
      status: "draft",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return res.status(201).json({ id: ref.id });
  });

  app.post("/api/youtube/videos/:id/publish", requireAdmin, async (req, res) => {
    const ref = db().collection("marketing_posts").doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data().platform !== "youtube") return res.status(404).json({ error: "Video not found." });
    const post = snap.data();
    if (post.status !== "approved" && post.status !== "failed") {
      return res.status(409).json({ error: "Only approved videos can be published." });
    }
    try {
      const videoId = await publishVideoDoc(ref, post, clientId(), clientSecret());
      return res.json({ id: ref.id, status: "published", youtubeUrl: `https://youtu.be/${videoId}` });
    } catch (err) {
      console.error("YouTube publish failed", err);
      await ref.update({ status: "failed", error: String(err.message || err).slice(0, 500), updatedAt: FieldValue.serverTimestamp() });
      return res.status(502).json({ error: String(err.message || err) });
    }
  });
}
