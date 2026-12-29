// GitHub Pages and the website host the neutral demo snapshot without a live API. Live installations
// keep their normal sign-in and application boot path.
const demoHost = location.hostname.endsWith("github.io") || /(^|\.)illyrobotic-ai\.com$/i.test(location.hostname);

if (demoHost) {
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
