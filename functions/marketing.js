/**
 * Marketing admin API: LinkedIn connection and an approval queue.
 *
 * Nothing is published until an admin approves a draft in the dashboard and
 * then presses Publish. Posts go through LinkedIn's official REST API under the
 * company page. Tokens live in Firestore (marketing_secrets/linkedin), which the
 * security rules deny to browsers; only this server reads them.
 *
 * Routes (all under /api, served by the `api` function):
 *   GET  /api/linkedin/connect            admin  -> { url } to start OAuth
 *   GET  /api/linkedin/callback           LinkedIn redirect target
 *   GET  /api/linkedin/status             admin  -> { connected, expiresAt }
 *   GET  /api/marketing/posts             admin  -> queue, newest first
 *   POST /api/marketing/posts             admin  -> create draft { text, imagePath? }
 *   POST /api/marketing/posts/:id/approve admin
 *   POST /api/marketing/posts/:id/reject  admin
 *   POST /api/marketing/posts/:id/publish admin  (approved posts only)
 */

import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { randomBytes } from "crypto";
import { mountYouTube } from "./youtube.js";

const LINKEDIN_VERSION = "202506";
const REDIRECT_URI = "https://www.illyrobotic-ai.com/api/linkedin/callback";
const SCOPES = "w_organization_social r_organization_social";
const OAUTH_TTL_MS = 10 * 60 * 1000;
const ADMIN_BACK = "https://www.illyrobotic-ai.com/admin/";

const db = () => getFirestore();

function linkedinHeaders(token, json = true) {
  const h = {
    Authorization: `Bearer ${token}`,
    "LinkedIn-Version": LINKEDIN_VERSION,
    "X-Restli-Protocol-Version": "2.0.0",
  };
  if (json) h["Content-Type"] = "application/json";
  return h;
}

export function mountMarketing(app, { linkedinClientSecret, youtubeClientSecret }) {
  const clientId = () => process.env.LINKEDIN_CLIENT_ID || "";
  const orgUrn = () => `urn:li:organization:${process.env.LINKEDIN_ORG_ID}`;
  const adminEmail = () => (process.env.ADMIN_EMAIL || "").toLowerCase();

  // Verifies the Firebase ID token and that it belongs to the owner's verified email.
  async function requireAdmin(req, res, next) {
    try {
      const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
      if (!m) return res.status(401).json({ error: "Sign in required." });
      const decoded = await getAuth().verifyIdToken(m[1]);
      const email = (decoded.email || "").toLowerCase();
      if (!decoded.email_verified || !adminEmail() || email !== adminEmail()) {
        return res.status(403).json({ error: "Not authorised." });
      }
      req.admin = decoded;
      return next();
    } catch (err) {
      return res.status(401).json({ error: "Invalid or expired session." });
    }
  }

  // ---------- LinkedIn connection ----------

  app.get("/api/linkedin/connect", requireAdmin, async (_req, res) => {
    const state = randomBytes(24).toString("hex");
    await db().collection("marketing_oauth").doc(state).set({ createdAt: Date.now() });
    const url =
      "https://www.linkedin.com/oauth/v2/authorization" +
      `?response_type=code&client_id=${encodeURIComponent(clientId())}` +
      `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
      `&state=${state}&scope=${encodeURIComponent(SCOPES)}`;
    return res.json({ url });
  });

  app.get("/api/linkedin/callback", async (req, res) => {
    const { code, state, error, error_description } = req.query;
    if (error || !code || !state) {
      // LinkedIn sends the reason back here (for example an unapproved scope). Log it and show it in the admin.
      console.error("LinkedIn authorization returned an error", { error, error_description });
      const reason = String(error || "missing_code").slice(0, 80);
      return res.redirect(`${ADMIN_BACK}?linkedin=error&reason=${encodeURIComponent(reason)}`);
    }
    try {
      const ref = db().collection("marketing_oauth").doc(String(state));
      const snap = await ref.get();
      await ref.delete();
      if (!snap.exists || Date.now() - snap.data().createdAt > OAUTH_TTL_MS) {
        return res.redirect(`${ADMIN_BACK}?linkedin=expired`);
      }
      const body = new URLSearchParams({
        grant_type: "authorization_code",
        code: String(code),
        redirect_uri: REDIRECT_URI,
        client_id: clientId(),
        client_secret: linkedinClientSecret.value(),
      });
      const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      const tok = await tokenRes.json();
      if (!tokenRes.ok || !tok.access_token) {
        console.error("LinkedIn token exchange failed", tok);
        return res.redirect(`${ADMIN_BACK}?linkedin=error`);
      }
      await db().collection("marketing_secrets").doc("linkedin").set({
        accessToken: tok.access_token,
        expiresAt: Date.now() + (tok.expires_in || 0) * 1000,
        scope: tok.scope || SCOPES,
        connectedAt: FieldValue.serverTimestamp(),
      });
      return res.redirect(`${ADMIN_BACK}?linkedin=connected`);
    } catch (err) {
      console.error("LinkedIn callback error", err);
      return res.redirect(`${ADMIN_BACK}?linkedin=error`);
    }
  });

  app.get("/api/linkedin/status", requireAdmin, async (_req, res) => {
    const snap = await db().collection("marketing_secrets").doc("linkedin").get();
    if (!snap.exists) return res.json({ connected: false });
    const { expiresAt } = snap.data();
    return res.json({ connected: Date.now() < expiresAt, expiresAt });
  });

  // ---------- Approval queue ----------

  app.get("/api/marketing/posts", requireAdmin, async (_req, res) => {
    const snap = await db().collection("marketing_posts").orderBy("createdAt", "desc").limit(50).get();
    const posts = snap.docs.filter((d) => d.data().platform !== "youtube").map((d) => {
      const x = d.data();
      return {
        id: d.id,
        text: x.text,
        imagePath: x.imagePath || null,
        status: x.status,
        error: x.error || null,
        linkedinPostId: x.linkedinPostId || null,
        createdAt: x.createdAt?.toMillis?.() || null,
        publishedAt: x.publishedAt?.toMillis?.() || null,
      };
    });
    return res.json({ posts });
  });

  app.post("/api/marketing/posts", requireAdmin, async (req, res) => {
    const text = String(req.body?.text || "").trim();
    const imagePath = req.body?.imagePath ? String(req.body.imagePath) : null;
    if (!text || text.length > 3000) {
      return res.status(400).json({ error: "Post text is required (max 3000 characters)." });
    }
    if (imagePath && !/^marketing\/[\w\-./]+\.(png|jpe?g)$/i.test(imagePath)) {
      return res.status(400).json({ error: "Image must be a PNG or JPEG under marketing/ in Storage." });
    }
    const ref = await db().collection("marketing_posts").add({
      text,
      imagePath,
      status: "draft",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return res.status(201).json({ id: ref.id });
  });

  async function setStatus(id, from, to, res) {
    const ref = db().collection("marketing_posts").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "Post not found." });
    const status = snap.data().status;
    if (!from.includes(status)) {
      return res.status(409).json({ error: `Cannot move a ${status} post to ${to}.` });
    }
    await ref.update({ status: to, updatedAt: FieldValue.serverTimestamp(), error: null });
    return res.json({ id, status: to });
  }

  app.post("/api/marketing/posts/:id/approve", requireAdmin, (req, res) =>
    setStatus(req.params.id, ["draft"], "approved", res));

  app.post("/api/marketing/posts/:id/reject", requireAdmin, (req, res) =>
    setStatus(req.params.id, ["draft", "approved"], "rejected", res));

  app.post("/api/marketing/posts/:id/publish", requireAdmin, async (req, res) => {
    const ref = db().collection("marketing_posts").doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "Post not found." });
    const post = snap.data();
    if (post.platform === "youtube") {
      return res.status(409).json({ error: "This is a YouTube video. Publish it from the YouTube tab." });
    }
    if (post.status !== "approved") {
      return res.status(409).json({ error: "Only approved posts can be published." });
    }
    const tokenSnap = await db().collection("marketing_secrets").doc("linkedin").get();
    if (!tokenSnap.exists || Date.now() >= tokenSnap.data().expiresAt) {
      return res.status(409).json({ error: "LinkedIn is not connected or the token has expired. Connect again." });
    }
    try {
      const postId = await publishToLinkedIn(post, tokenSnap.data().accessToken, orgUrn());
      await ref.update({
        status: "published",
        linkedinPostId: postId,
        publishedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        error: null,
      });
      return res.json({ id: ref.id, status: "published", linkedinPostId: postId });
    } catch (err) {
      console.error("LinkedIn publish failed", err);
      await ref.update({ status: "failed", error: String(err.message || err).slice(0, 500), updatedAt: FieldValue.serverTimestamp() });
      return res.status(502).json({ error: String(err.message || err) });
    }
  });

  // ---------- YouTube (see youtube.js) ----------
  mountYouTube(app, { requireAdmin, youtubeClientSecret });
}

// Uploads an image (if any) and creates the organisation post. Returns the post URN.
async function publishToLinkedIn(post, token, author) {
  let media = null;
  if (post.imagePath) {
    const init = await fetch("https://api.linkedin.com/rest/images?action=initializeUpload", {
      method: "POST",
      headers: linkedinHeaders(token),
      body: JSON.stringify({ initializeUploadRequest: { owner: author } }),
    });
    const initJson = await init.json();
    if (!init.ok) throw new Error(`Image upload init failed: ${JSON.stringify(initJson)}`);
    const { uploadUrl, image } = initJson.value;
    const [bytes] = await getStorage().bucket().file(post.imagePath).download();
    const put = await fetch(uploadUrl, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
      body: bytes,
    });
    if (!put.ok) throw new Error(`Image upload failed with status ${put.status}`);
    media = { id: image, altText: "Platform Manager" };
  }

  const body = {
    author,
    commentary: post.text,
    visibility: "PUBLIC",
    distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
    ...(media ? { content: { media } } : {}),
  };
  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: linkedinHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`LinkedIn rejected the post (${res.status}): ${detail.slice(0, 300)}`);
  }
  return res.headers.get("x-restli-id");
}
