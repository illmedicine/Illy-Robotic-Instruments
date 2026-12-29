import { h } from "../dom.js";

// The vendor and contract fields, shared by the review panel on Renewal documents and the edit drawers on Vendors & contracts.
const TRI = [["", "Not recorded"], ["true", "Yes"], ["false", "No"]];

export const VENDOR_FIELDS = [
  { key: "name", label: "Vendor name", type: "text", wide: true },
  { key: "category", label: "Category", type: "select", options: "categories" },
  { key: "criticality", label: "Criticality", type: "select", options: ["Low", "Medium", "High", "Critical"] },
  { key: "dataSensitivity", label: "Data it handles", type: "select", options: "sensitivity" },
  { key: "owner", label: "Business owner", type: "text" },
  { key: "website", label: "Website", type: "text" },
  { key: "status", label: "Status", type: "select", options: ["Prospective", "Active", "Retired"] },
  { key: "notes", label: "Notes", type: "area", wide: true },
];

export const CONTRACT_FIELDS = [
  { key: "title", label: "Contract title", type: "text", wide: true },
  { key: "number", label: "Contract number", type: "text" },
  { key: "type", label: "Type", type: "text" },
  { key: "status", label: "Status", type: "select", options: ["Draft", "Active", "Terminated"] },
  { key: "effectiveDate", label: "Start date", type: "date" },
  { key: "endDate", label: "End date", type: "date" },
  { key: "renewalDate", label: "Next renewal date", type: "date" },
  { key: "termMonths", label: "Term (months)", type: "number" },
  { key: "autoRenew", label: "Renews automatically", type: "tri" },
  { key: "noticeDays", label: "Notice needed (days)", type: "number" },
  { key: "annualValue", label: "Yearly value", type: "number" },
  { key: "totalValue", label: "Total value", type: "number" },
  { key: "currency", label: "Currency", type: "text" },
  { key: "paymentTerms", label: "Payment terms", type: "text" },
  { key: "priceEscalatorPct", label: "Yearly price rise (%)", type: "number" },
  { key: "terminationForConvenience", label: "Can end it early", type: "tri" },
  { key: "hasBaa", label: "HIPAA business associate agreement", type: "tri" },
  { key: "dataSensitivity", label: "Data it handles", type: "select", options: "sensitivity", blank: true },
  { key: "licenceQuantity", label: "Licences / seats", type: "number" },
  { key: "licenceMetric", label: "Counted in", type: "text" },
  { key: "liabilityCap", label: "Liability cap", type: "text", wide: true },
  { key: "slaSummary", label: "Service level", type: "text", wide: true },
  { key: "governingLaw", label: "Governing law", type: "text" },
  { key: "dataLocation", label: "Where data is kept", type: "text" },
  { key: "owner", label: "Contract owner", type: "text" },
  { key: "department", label: "Department", type: "text" },
  { key: "notes", label: "Notes", type: "area", wide: true },
];

/**
 * A form for `fields`, filled from `values`. `lists` supplies the named option lists; `evidence` the sentence each value came from.
 * Returns {el, value(), dirty()}: value() is what to send (blank text and numbers as "", blank yes/no as null so a cleared field is cleared).
 */
export function buildForm(fields, values = {}, lists = {}, evidence = {}) {
  const inputs = {};
  let dirty = false;
  const els = fields.map((f) => {
    const v = values[f.key];
    let input;
    if (f.type === "select") {
      const opts = Array.isArray(f.options) ? f.options : lists[f.options] || [];
      input = h("select", { class: "select" }, f.blank ? h("option", { value: "", text: "Not recorded" }) : null,
        opts.map((o) => h("option", { value: o, text: o, selected: String(v ?? "") === o ? true : null })));
    } else if (f.type === "tri") {
      input = h("select", { class: "select" }, TRI.map(([val, label]) => h("option", { value: val, text: label, selected: String(v ?? "") === val ? true : null })));
    } else if (f.type === "area") {
      input = h("textarea", { class: "input", rows: "3", maxlength: "1000" });
      input.value = v ?? "";
    } else {
      input = h("input", { class: "input", type: f.type === "number" ? "number" : f.type === "date" ? "date" : "text", step: f.type === "number" ? "any" : null, maxlength: f.type === "text" ? "240" : null });
      input.value = v ?? "";
    }
    inputs[f.key] = input;
    const ev = evidence[f.key];
    return h("label", { class: "field" + (f.wide ? " wide" : "") },
      h("span", { text: f.label }), input, ev ? h("span", { class: "muted cm-ev", title: ev, text: `From the document: \u201C${ev.length > 150 ? ev.slice(0, 150) + "\u2026" : ev}\u201D` }) : null);
  });
  const el = h("div", { class: "cm-form", oninput: () => { dirty = true; }, onchange: () => { dirty = true; } }, els);
  const value = () => {
    const out = {};
    for (const f of fields) {
      const x = inputs[f.key].value;
      if (f.type === "tri") out[f.key] = x === "" ? null : x === "true";
      else if (f.type === "number") out[f.key] = x === "" ? "" : Number(x);
      else out[f.key] = x.trim();
    }
    return out;
  };
  return { el, value, dirty: () => dirty };
}

export const money = (v) => (typeof v === "number" ? "$" + Math.round(v).toLocaleString() : "-");
