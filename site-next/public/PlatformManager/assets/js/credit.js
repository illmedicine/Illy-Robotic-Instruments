import { h } from "./dom.js";

// The maker's credit at the foot of every Platform Manager page. It links back to the Illy Robotic Instruments homepage.
export const ILLY_HOME = "https://www.illyrobotic-ai.com/";

export function illyCredit() {
  return h("a", { class: "illy-powered", href: ILLY_HOME, title: "Illy Robotic Instruments", "aria-label": "Powered by Illy Robotic Instruments, back to the homepage" },
    h("img", { src: "/PlatformManager/assets/img/illy-shield.png", alt: "", width: 18, height: 18 }),
    h("span", { text: "Powered by Illy Robotic Instruments" }));
}
