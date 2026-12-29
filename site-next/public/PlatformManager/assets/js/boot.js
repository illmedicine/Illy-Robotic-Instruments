// GitHub Pages and the website host the neutral demo snapshot without a live API. Live installations
// keep their normal sign-in and application boot path.
import { parsePath } from "./route.js";

const onSite = /(^|\.)illyrobotic-ai\.com$/i.test(location.hostname);
const demoHost = location.hostname.endsWith("github.io") || onSite;
const cleanAddress = /^\/PlatformManager\/[^/]+$/.test(location.pathname) && !location.pathname.endsWith("/app.html");

if (onSite && cleanAddress && !location.hash) {
  // Earlier clean addresses on the website (for example /PlatformManager/overview) open the same screen as app.html#overview.
  const route = parsePath(location.pathname);
  location.replace("/PlatformManager/app.html" + (route ? "#" + route : ""));
} else if (demoHost) {
  await import("./github-demo.js");
} else {
  const hash = location.hash.slice(1).split("/")[0];
  const probe = await fetch("/api/me", { cache: "no-store", headers: { "X-PPM": "1" } }).catch(() => null);
  if (probe && probe.status === 401) {
    if (!hash || hash === "home") {
      await import("./publichome.js");
    } else {
      try { sessionStorage.setItem("ppm-return", location.hash); } catch { /* storage blocked */ }
      location.assign("/auth/login");
    }
  } else {
    await import("./main.js"); // signed in, sign-in switched off, or a server from before the sign-in update: main.js decides what to show
  }
}
