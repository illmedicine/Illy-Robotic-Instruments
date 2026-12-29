import { h } from "./dom.js";
import { page } from "./pages/home.js";
import { illyCredit } from "./credit.js";

// The home page for someone who has not signed in: the explanation of Platform Manager, with the topology maps. Launch Platform Manager goes to the company sign-in and returns to the person's own landing page.
window.__ppmReady = true; // the boot watchdog (boot-check.js) can stand down
try { sessionStorage.removeItem("ppm-boot-retry"); } catch { /* storage blocked */ }
document.body.classList.add("home-mode", "public-mode");
document.title = "Platform Manager";
const ctx = {
  me: null,
  go: () => {},
  launch() {
    try { sessionStorage.setItem("ppm-return", "#launch"); } catch { /* storage blocked */ }
    location.assign("/auth/login");
  },
};
document.getElementById("main").replaceChildren(page(ctx), h("footer", { class: "sitefoot" },
  h("div", {}, illyCredit()),
  h("span", { class: "muted", text: "Platform Manager for your organization. Sign in with your company account to launch it." })));
