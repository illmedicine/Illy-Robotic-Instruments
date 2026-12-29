import { h, svg } from "../dom.js";

// A Gantt-style time chart for contract timelines: bars for periods (a term, a notice window, a negotiation phase) and diamonds for dates (a deadline, a renewal, a milestone).
// rows: [{ label, sub?, group?, bars: [{ from, to, kind, label?, text? }], marks: [{ date, kind, label }], data? }]. A row with only `group` is a heading.
const DAY = 86400000;
const W = 980, HEAD = 40, PAD_R = 14;
const KINDS = {
  term: "Contract term", "term-risk": "Term, needs action", notice: "Notice window", projected: "If it renews", phase1: "Phase 1", phase2: "Phase 2", phase3: "Phase 3", phase4: "Phase 4",
  freeze: "Change freeze", deadline: "Deadline", expiry: "Ends", renewal: "Renewal", milestone: "Milestone", lever: "Microsoft quarter end",
};
const MARK_KINDS = new Set(["deadline", "expiry", "renewal", "milestone", "lever"]);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ms = (d) => (d instanceof Date ? d : new Date(d)).getTime();
export const dayLabel = (d) => new Date(ms(d)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const short = (s, n) => (s.length > n ? `${s.slice(0, Math.max(1, n - 1)).trimEnd()}…` : s);

/** Month, quarter or year ticks across the window, whichever keeps the axis readable. */
function ticks(lo, hi) {
  const months = (hi - lo) / (30.44 * DAY);
  const step = months <= 16 ? 1 : months <= 40 ? 3 : months <= 120 ? 12 : 60;
  const a = new Date(lo);
  const out = [];
  let m = a.getFullYear() * 12 + a.getMonth();
  m = Math.ceil(m / step) * step;
  for (; ; m += step) {
    const d = new Date(Math.floor(m / 12), m % 12, 1);
    if (d.getTime() > hi) break;
    if (d.getTime() >= lo) out.push({ t: d.getTime(), label: step === 1 ? MON[d.getMonth()] : step === 3 ? `Q${d.getMonth() / 3 + 1}` : String(d.getFullYear()), year: d.getMonth() === 0, y: d.getFullYear() });
  }
  return { list: out, step };
}

export function gantt(rows, opts = {}) {
  const { from, to, label = "Timeline", labelW = 210, today = new Date(), onRow = null } = opts;
  const list = rows.filter(Boolean);
  const times = [ms(today)];
  for (const r of list) {
    for (const b of r.bars || []) times.push(ms(b.from), ms(b.to));
    for (const k of r.marks || []) times.push(ms(k.date));
  }
  const finite = times.filter(Number.isFinite);
  let lo = from ? ms(from) : Math.min(...finite), hi = to ? ms(to) : Math.max(...finite);
  if (!from) lo -= Math.max(14 * DAY, (hi - lo) * 0.03);
  if (!to) hi += Math.max(14 * DAY, (hi - lo) * 0.03);
  if (hi - lo < 30 * DAY) hi = lo + 30 * DAY;

  const x0 = labelW, x1 = W - PAD_R;
  const x = (t) => x0 + ((Math.min(hi, Math.max(lo, t)) - lo) / (hi - lo)) * (x1 - x0);
  const tall = list.some((r) => r.sub);
  const rowH = tall ? 38 : 30;
  const H = HEAD + list.length * rowH + 10;
  const kids = [];
  const used = new Set();

  const { list: tk, step } = ticks(lo, hi);
  list.forEach((r, i) => { if (i % 2 === 0 && !r.group) kids.push(svg("rect", { class: "gt-zebra", x: 0, y: HEAD + i * rowH, width: W, height: rowH })); });
  for (const t of tk) {
    kids.push(svg("line", { class: "gt-grid", x1: x(t.t), x2: x(t.t), y1: HEAD - 14, y2: H - 6 }));
    kids.push(svg("text", { class: "gt-tick", x: x(t.t) + 3, y: HEAD - 4 }, t.label));
  }
  // Years across the top: at each January, and at the left edge. A yearly axis already says the year.
  const years = step >= 12 ? [] : [{ t: lo, y: new Date(lo).getFullYear() }, ...tk.filter((t) => t.year || t.label.length === 4).map((t) => ({ t: t.t, y: t.y }))].filter((v, i, a) => a.findIndex((u) => u.y === v.y) === i);
  for (const v of years) kids.push(svg("text", { class: "gt-year", x: Math.max(x0 + 2, x(v.t) + 3), y: 12 }, String(v.y)));

  list.forEach((r, i) => {
    const y = HEAD + i * rowH, mid = y + rowH / 2;
    if (r.group) {
      kids.push(svg("rect", { class: "gt-group", x: 0, y, width: W, height: rowH }), svg("text", { class: "gt-grouptext", x: 8, y: mid + 4 }, r.group));
      return;
    }
    const g = svg("g", { class: "gt-row" + (onRow ? " click" : ""), ...(onRow ? { tabindex: "0", role: "button", "aria-label": r.label } : {}) });
    const maxChars = Math.floor((labelW - 14) / 6.2);
    g.append(svg("text", { class: "gt-lab", x: 8, y: r.sub ? mid - 3 : mid + 4 }, short(r.label, maxChars), svg("title", {}, r.label + (r.sub ? ` - ${r.sub}` : ""))));
    if (r.sub) g.append(svg("text", { class: "gt-sub", x: 8, y: mid + 10 }, short(r.sub, maxChars + 4)));
    const shown = (r.bars || []).filter((b) => Number.isFinite(ms(b.from)) && Number.isFinite(ms(b.to)) && ms(b.to) >= lo && ms(b.from) <= hi);
    const geo = shown.map((b) => [x(ms(b.from)), Math.max(x(ms(b.from)) + 3, x(ms(b.to)))]);
    const markList = [...(r.marks || [])].filter((k) => Number.isFinite(ms(k.date)) && ms(k.date) >= lo && ms(k.date) <= hi).sort((p, q) => ms(p.date) - ms(q.date));
    for (const b of shown) {
      const a = ms(b.from), z = ms(b.to);
      used.add(b.kind);
      const xa = x(a), xb = Math.max(xa + 3, x(z));
      const tip = `${b.text || KINDS[b.kind] || ""}: ${dayLabel(a)} to ${dayLabel(z)}`;
      g.append(svg("rect", { class: `gt-bar gt-${b.kind}`, x: xa, y: y + 7, width: xb - xa, height: rowH - 14, rx: 3 }, svg("title", {}, tip)));
      const off = markList.some((k) => Math.abs(x(ms(k.date)) - xa) < 12) ? 12 : 0;
      const room = Math.floor((xb - xa - 8 - off) / 6);
      if (b.label && room >= 7) g.append(svg("text", { class: "gt-bartext", x: xa + 5 + off, y: mid + 4 }, short(b.label, room)));
    }
    let lastEnd = x0;
    for (const k of markList) {
      used.add(k.kind);
      const cx = x(ms(k.date)), s = 7;
      g.append(svg("polygon", { class: `gt-mark gt-${k.kind}`, points: `${cx},${mid - s} ${cx + s},${mid} ${cx},${mid + s} ${cx - s},${mid}` }, svg("title", {}, `${k.label || KINDS[k.kind]}: ${dayLabel(k.date)}`)));
      if (k.label) {
        // Right of the diamond unless it sits at the start of a bar or runs off the chart; a spot over a bar is a last resort (the text has a halo).
        const w = k.label.length * 5.7 + 6;
        const spots = [{ side: "r", l: cx + 10, r: cx + 10 + w }, { side: "l", l: cx - 10 - w, r: cx - 10 }];
        if (geo.some(([a]) => Math.abs(a - cx) < 3)) spots.reverse();
        const fits = (p) => p.l >= lastEnd + 2 && p.r <= x1;
        const bare = (p) => !geo.some(([a, z]) => a < p.r - 1 && z > p.l + 1);
        const pick = spots.find((p) => fits(p) && bare(p)) || spots.find(fits);
        if (pick) {
          g.append(svg("text", { class: "gt-marktext", x: pick.side === "r" ? pick.l : pick.r, y: mid + 4, "text-anchor": pick.side === "r" ? "start" : "end" }, k.label));
          lastEnd = pick.side === "r" ? pick.r : cx + 8;
        } else lastEnd = Math.max(lastEnd, cx + 8);
      } else lastEnd = Math.max(lastEnd, cx + 8);
    }
    if (onRow) {
      g.addEventListener("click", () => onRow(r));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onRow(r); } });
    }
    kids.push(g);
  });

  const tx = ms(today);
  if (tx >= lo && tx <= hi) {
    kids.push(svg("line", { class: "gt-today", x1: x(tx), x2: x(tx), y1: HEAD - 12, y2: H - 6 }), svg("text", { class: "gt-todaytext", x: x(tx), y: H - 0, "text-anchor": "middle" }, "Today"));
  }

  const chart = svg("svg", { class: "gt", viewBox: `0 0 ${W} ${H + 8}`, role: "img", "aria-label": label }, ...kids);
  const legend = h("div", { class: "gt-legend" }, [...used].map((k) => h("span", {}, h("i", { class: `gt-sw gt-${k}${MARK_KINDS.has(k) ? " dia" : ""}` }), KINDS[k] || k)),
    h("span", {}, h("i", { class: "gt-sw gt-todaysw" }), "Today"));
  return h("div", { class: "gantt" }, h("div", { class: "gt-scroll" }, chart), legend);
}

/** Rows for a renewal case timeline: the negotiation runway counted back from the expiry, the agreement term and notice window, and the dates others set. */
export function renewalRows(timeline, { effective = null, today = new Date() } = {}) {
  const by = (re) => timeline.filter((t) => re.test(t.label));
  const expiry = by(/^Agreement expires/)[0]?.date ?? null;
  const notice = by(/^Renewal notice/)[0] ?? null;
  const rows = [];
  if (expiry) {
    const back = (d) => new Date(ms(expiry) - d * DAY);
    const phases = [[270, 180, "Baseline usage", "phase1"], [180, 90, "Scenarios and quotes", "phase2"], [90, 30, "Negotiate", "phase3"], [30, 0, "Paper the terms", "phase4"]];
    rows.push({ label: "Negotiation runway", sub: "counted back from the end date", bars: phases.map(([a, b, text, kind]) => ({ from: back(a), to: back(b), kind, label: text, text: `${text} (T-${a} to T-${b})` })) });
    rows.push({
      label: "Agreement", sub: effective ? "start to end date" : "today to end date",
      bars: [{ from: effective ?? today, to: expiry, kind: ms(expiry) < ms(today) ? "term-risk" : "term", label: ms(expiry) < ms(today) ? "Past its end date" : "In force" }],
      marks: [{ date: expiry, kind: "expiry", label: "Ends" }],
    });
  }
  if (notice && expiry) rows.push({ label: "Notice window", sub: "last day to give notice to the end", bars: [{ from: notice.date, to: expiry, kind: "notice", label: `${Math.round((ms(expiry) - ms(notice.date)) / DAY)} days` }], marks: [{ date: notice.date, kind: "deadline", label: "Notice due" }] });
  const others = timeline.filter((t) => /^(Decisions due|Quote price)/.test(t.label));
  if (others.length) rows.push({ label: "Microsoft deadlines", marks: others.map((t) => ({ date: t.date, kind: "deadline", label: t.label })) });
  const quarters = timeline.filter((t) => t.lever);
  if (quarters.length) rows.push({ label: "Microsoft quarter ends", sub: "when pricing leverage is best", marks: quarters.map((t) => ({ date: t.date, kind: "lever", label: "" })) });
  return rows;
}
