import { h } from "../dom.js";

// Which Azure subscriptions the Azure pages show: one, several or all. The choice is kept in this browser only.

const KEY = "ppm.azure.subs";
const ORDER = { high: 0, medium: 1, low: 2 };

export function selection(v) {
  const ids = v.subscriptions.map((s) => s.id);
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { saved = null; }
  const keep = Array.isArray(saved) ? saved.filter((i) => ids.includes(i)) : [];
  return new Set(keep.length ? keep : ids);
}

function persist(set, total) {
  try { if (set.size === total) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify([...set])); } catch { /* storage may be off: the choice then lasts for the page only */ }
}

export function scopeLabel(v, sel) {
  const total = v.subscriptions.length;
  if (sel.size === total) return `All ${total} subscription${total === 1 ? "" : "s"}`;
  if (sel.size === 1) return v.subscriptions.find((s) => sel.has(s.id))?.name || "1 subscription";
  return `${sel.size} of ${total} subscriptions`;
}

// The picker: a drop-down with a filter box, a tick box per subscription and Apply. onApply runs after the choice is saved.
export function picker(v, onApply) {
  const total = v.subscriptions.length, draft = new Set(selection(v)), boxes = [];
  const note = h("span", { class: "muted" });
  const sync = () => { note.textContent = `${draft.size} of ${total} selected`; };
  const list = h("div", { class: "subpick-list" });
  for (const s of v.subscriptions) {
    const cb = h("input", { type: "checkbox", "aria-label": s.name || s.id });
    cb.checked = draft.has(s.id);
    cb.addEventListener("change", () => { if (cb.checked) draft.add(s.id); else draft.delete(s.id); sync(); });
    const row = h("label", { class: "subpick-row" }, cb, h("span", { text: s.name || s.id }));
    boxes.push({ cb, row, id: s.id, text: `${s.name || ""} ${s.id}`.toLowerCase() });
    list.append(row);
  }
  const filter = h("input", { type: "search", class: "subpick-filter", placeholder: "Filter subscriptions", "aria-label": "Filter subscriptions" });
  filter.addEventListener("input", () => { const q = filter.value.trim().toLowerCase(); boxes.forEach((b) => { b.row.style.display = !q || b.text.includes(q) ? "" : "none"; }); });
  const setAll = (on) => boxes.forEach((b) => { if (b.row.style.display === "none") return; b.cb.checked = on; if (on) draft.add(b.id); else draft.delete(b.id); });
  const apply = h("button", { class: "btn primary", type: "button", text: "Apply", onclick: () => { if (!draft.size) { note.textContent = "Pick at least one subscription."; return; } persist(draft, total); onApply(); } });
  sync();
  return h("details", { class: "subpick" },
    h("summary", { class: "btn", text: scopeLabel(v, selection(v)) }),
    h("div", { class: "subpick-panel" }, filter,
      h("div", { class: "subpick-actions" }, h("button", { class: "btn", type: "button", text: "Select all", onclick: () => { setAll(true); sync(); } }), h("button", { class: "btn", type: "button", text: "Clear", onclick: () => { setAll(false); sync(); } }), note),
      list, h("div", { class: "subpick-actions" }, apply)));
}

const sum = (rows, k) => Math.round(rows.reduce((a, x) => a + (x[k] || 0), 0) * 100) / 100;

function movers(items, n = 6) {
  const diff = items.map((x) => ({ ...x, change: Math.round((x.last30 - x.prev30) * 100) / 100 })).filter((x) => Math.abs(x.change) >= 1);
  return { up: diff.filter((x) => x.change > 0).sort((a, b) => b.change - a.change).slice(0, n), down: diff.filter((x) => x.change < 0).sort((a, b) => a.change - b.change).slice(0, n) };
}

function mergeBy(parts, field, key, fields) {
  const m = new Map();
  for (const p of parts) for (const x of p[field] || []) {
    const e = m.get(x[key]) || { [key]: x[key], ...Object.fromEntries(fields.map((f) => [f, 0])) };
    fields.forEach((f) => { e[f] += x[f] || 0; });
    m.set(x[key], e);
  }
  return [...m.values()];
}

function scopedCost(v, sel, subs) {
  const c = v.cost;
  if (!c) return { cost: null };
  if (sel.size === v.subscriptions.length) return { cost: c };
  if (!c.bySub) return { cost: null, stale: true };
  const parts = [...sel].map((id) => c.bySub[id]).filter(Boolean);
  if (!parts.length) return { cost: null, notRead: subs.filter((s) => s.cost == null).length };
  const days = mergeBy(parts, "byDay", "date", ["cost"]).sort((a, b) => a.date.localeCompare(b.date));
  const months = mergeBy(parts, "byMonth", "month", ["cost"]).sort((a, b) => a.month.localeCompare(b.month));
  const services = mergeBy(parts, "byService", "service", ["cost", "last30", "prev30"]).sort((a, b) => b.cost - a.cost);
  const groups = c.byGroup.filter((g) => sel.has(g.sub));
  return { cost: { currency: c.currency, last: c.last, total: sum(parts, "total"), byDay: days, byMonth: months, byService: services, byGroup: groups, movers: { groups: movers(groups), services: movers(services) } },
    notRead: subs.filter((s) => s.cost == null).length };
}

function scopedAdvisor(v, sel) {
  const A = v.advisor, all = sel.size === v.subscriptions.length;
  if (all || !A.bySub) {
    if (all) return { ...A, items: A.items };
    const items = A.items.filter((x) => sel.has(x.sub)), tally = (k) => items.reduce((m, x) => (m.set(x[k], (m.get(x[k]) || 0) + 1), m), new Map());
    return { ...A, total: items.length, items, byCategory: [...tally("category")].map(([category, count]) => ({ category, label: A.byCategory.find((x) => x.category === category)?.label || category, count })), byImpact: [...tally("impact")].map(([impact, count]) => ({ impact, count })) };
  }
  const total = [...sel].reduce((a, id) => a + (A.bySub[id]?.total || 0), 0);
  const count = (field, k) => [...sel].reduce((a, id) => a + (A.bySub[id]?.[field]?.[k] || 0), 0);
  const items = A.items.filter((x) => sel.has(x.sub));
  return { ...A, total, items, capped: items.length < total,
    byCategory: A.byCategory.map((x) => ({ ...x, count: count("byCategory", x.category) })).filter((x) => x.count).sort((a, b) => b.count - a.count),
    byImpact: A.byImpact.map((x) => ({ ...x, count: count("byImpact", x.impact) })).filter((x) => x.count).sort((a, b) => (ORDER[a.impact.toLowerCase()] ?? 3) - (ORDER[b.impact.toLowerCase()] ?? 3)) };
}

// Everything the pages show, limited to the chosen subscriptions.
export function scoped(v, sel) {
  const subs = v.subscriptions.filter((s) => sel.has(s.id)), groups = v.groups.filter((g) => sel.has(g.sub));
  const known = subs.filter((s) => s.resources != null);
  const c = scopedCost(v, sel, subs);
  return { subs, groups, cost: c.cost, costStale: !!c.stale, costNotRead: c.notRead || 0, advisor: scopedAdvisor(v, sel),
    totals: { subscriptions: subs.length, read: subs.filter((s) => !Object.keys(s.errors || {}).length).length, resourceGroups: groups.length, untaggedGroups: groups.filter((g) => !g.tagCount).length, resources: known.length ? known.reduce((a, s) => a + s.resources, 0) : null } };
}
