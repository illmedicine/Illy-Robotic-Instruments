/**
 * Cloud Functions for illyrobotic-ai.com
 * ---------------------------------------
 * One Express app served as the `api` function. Hosting rewrites /api/** to it.
 *
 * Routes:
 *   /api/health                       status beacon
 *   /api/linkedin/*, /api/marketing/* marketing admin (see marketing.js)
 */

import { onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret } from "firebase-functions/params";
import express from "express";
import cors from "cors";
import { initializeApp } from "firebase-admin/app";
import { mountMarketing } from "./marketing.js";
import { publishDueYoutube } from "./youtube.js";

// Live visitors for the homepage widget (own function, runs as the GA-authorised account).
export { analyticsLive } from "./analytics.js";

initializeApp();

// LinkedIn app secret (set via `firebase functions:secrets:set LINKEDIN_CLIENT_SECRET`).
const LINKEDIN_CLIENT_SECRET = defineSecret("LINKEDIN_CLIENT_SECRET");
// Google OAuth client secret for YouTube (set via `firebase functions:secrets:set YOUTUBE_CLIENT_SECRET`).
const YOUTUBE_CLIENT_SECRET = defineSecret("YOUTUBE_CLIENT_SECRET");

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

mountMarketing(app, { linkedinClientSecret: LINKEDIN_CLIENT_SECRET, youtubeClientSecret: YOUTUBE_CLIENT_SECRET });

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Public HTTP entry point. Admin routes check the caller's Google ID token inside the app
// (see marketing.js); the LinkedIn callback must be reachable without a Google session.
export const api = onRequest({ secrets: [LINKEDIN_CLIENT_SECRET, YOUTUBE_CLIENT_SECRET], invoker: "public" }, app);

// Uploads approved YouTube videos whose scheduled time has passed. Checks every 15 minutes.
export const publishYoutubeScheduled = onSchedule(
  { schedule: "every 15 minutes", timeZone: "America/New_York", secrets: [YOUTUBE_CLIENT_SECRET] },
  async () => {
    const done = await publishDueYoutube(process.env.YOUTUBE_CLIENT_ID || "", YOUTUBE_CLIENT_SECRET.value());
    console.log(`YouTube scheduled publish: ${done} uploaded`);
  }
);
