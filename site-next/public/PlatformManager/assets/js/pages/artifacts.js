import { h, icon, fmt, pill } from "../dom.js";
import { api } from "../api.js";
import { dataTable } from "../ui.js";
import { workbooksPanel } from "./imports.js";
import { buildForm, VENDOR_FIELDS, CONTRACT_FIELDS } from "./contractforms.js";

const SHEET = /\.(xlsx|xlsm|csv|tsv)$/i;
const STATUS = { "needs-review": ["Needs review", "warn"], filed: ["Filed", "ok"], dismissed: ["Dismissed", ""] };
const CONTRACT_LIKE = new Set(["Master agreement", "Order form", "Statement of work", "Amendment", "Software licence", "Subscription agreement", "Quote or proposal", "Renewal notice", "Business associate agreement", "NDA"]);
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
const note = (kind, ...kids) => h("div", { class: "banner " + kind }, icon(kind === "ok" ? "check" : kind === "error" ? "alert" : "refresh"), h("span", {}, ...kids));
const bullets = (title, items) => (items && items.length ? h("div", {}, h("h4", { text: title }), h("ul", { class: "cm-list" }, items.map((x) => h("li", { text: x })))) : null);

// The renewal documents panel on Validate renewal decisions. `onSheets(dataset)` runs when a workbook was imported or removed, so the page's dropdown of
// decision sheets follows; it may return a sentence to show under the upload.
export async function documentsPanel(onSheets = async () => null) {
  const wrap = h("div", {});
  const status = h("div", {});
  const reviewHost = h("div", {});
  const listHost = h("div", {});
  const books = workbooksPanel(() => onSheets(null));
  let info = null;
  let timer = null;

  // ------------------------------------------------------------- upload
  async function take(files) {
    status.replaceChildren();
    let last = null;
    for (const f of files) {
      const line = note("info", `Reading ${f.name}...`);
      status.append(line);
      try {
        if (SHEET.test(f.name)) {
          const ds = await api.upload(f);
          line.replaceWith(note("ok", `${f.name} was imported as a workbook: ${fmt.n(ds.rowCount)} rows across ${ds.sheetNames.length} sheet(s). It appears under Workbooks & exports below.`));
          await books.paint();
          const said = await onSheets(ds);
          if (said) status.append(note("ok", said));
        } else {
          const a = await api.contracts.addArtifact(f);
          line.replaceWith(note("ok", `${f.name} was read. Check what was found, then add it to the register.`));
          last = a;
        }
      } catch (e) {
        line.replaceWith(note("error", `${f.name}: ${e.message}`));
      }
    }
    await paintList();
    if (last) await openReview(last.id);
  }

  const picker = h("input", { type: "file", multiple: true, class: "cm-file", "aria-label": "Choose files to upload", onchange: (e) => { const fs = [...e.target.files]; e.target.value = ""; take(fs); } });
  const zone = h("div", {
    class: "cm-drop", tabindex: "0", role: "button", "aria-label": "Drop files here or press Enter to choose files",
    onclick: () => picker.click(),
    onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); picker.click(); } },
    ondragover: (e) => { e.preventDefault(); zone.classList.add("over"); },
    ondragleave: () => zone.classList.remove("over"),
    ondrop: (e) => { e.preventDefault(); zone.classList.remove("over"); take([...e.dataTransfer.files]); },
  }, icon("download"), h("b", { text: "Drop files here, or click to choose" }),
  h("span", { class: "muted", text: "Only what the renewal rests on: the decisions export and spend workbook, Entra sign-in log exports, quotes and price sheets, order forms, agreements, renewal notices, emails and pictures of pages. Up to 25 MB each." }), picker);

  // ------------------------------------------------------------- the list of documents
  async function paintList() {
    const { artifacts } = await api.contracts.artifacts();
    if (!artifacts.length) {
      listHost.replaceChildren(h("div", { class: "banner" }, icon("alert"), "No documents yet. Drop one above."));
      return;
    }
    listHost.replaceChildren(dataTable({
      rows: artifacts, csvName: "artifacts", initialSort: "uploadedAt",
      columns: [
        { key: "name", label: "Document" },
        { key: "kind", label: "Kind" },
        { key: "vendor", label: "Vendor found", sort: (r) => r.extraction?.vendor?.name || "", render: (r) => r.extraction?.vendor?.name || "" },
        { key: "docType", label: "Looks like", sort: (r) => r.extraction?.docType || "", render: (r) => r.extraction?.docType || "" },
        { key: "status", label: "Status", render: (r) => pill(STATUS[r.status]?.[0] || r.status, STATUS[r.status]?.[1] || "") },
        { key: "uploadedAt", label: "Added", render: (r) => fmt.ago(r.uploadedAt) },
      ],
      onRow: (r) => openReview(r.id),
    }));
  }

  // ------------------------------------------------------------- review one document
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

  async function openReview(id) {
    stopTimer();
    let a;
    try {
      a = await api.contracts.artifact(id);
    } catch (e) {
      reviewHost.replaceChildren(note("error", e.message));
      return;
    }
    const { vendors } = await api.contracts.registry();
    const forms = paintReview(a, vendors);
    reviewHost.scrollIntoView?.({ behavior: "smooth", block: "start" });
    if (a.ai === "running") {
      let tries = 0;
      timer = setInterval(async () => {
        if (!document.body.contains(wrap) || ++tries > 60) return stopTimer();
        try {
          const b = await api.contracts.artifact(id);
          if (b.ai === "running") return;
          stopTimer();
          if (!forms.dirty()) paintReview(b, vendors);
          else reviewHost.prepend(note("info", "The model finished reading this document. ", h("button", { class: "btn sm", type: "button", onclick: () => paintReview(b, vendors) }, "Replace the fields below with its answer"), " (your edits will be lost)."));
          await paintList();
        } catch { stopTimer(); }
      }, 3000);
    }
  }

  function paintReview(a, vendors) {
    const ex = a.extraction || {};
    const lists = info || {};
    const match = vendors.find((v) => norm(v.name) === norm(ex.vendor?.name) || (v.aliases || []).some((x) => norm(x) === norm(ex.vendor?.name)));
    const vendorForm = buildForm(VENDOR_FIELDS, { criticality: "Medium", ...ex.vendor, status: "Active", dataSensitivity: ex.contract?.dataSensitivity || "None" }, lists);
    const contractForm = buildForm(CONTRACT_FIELDS, { status: "Active", currency: "USD", ...ex.contract, type: ex.contract?.type || (ex.docType !== "Other" ? ex.docType : ""), title: ex.contract?.title || a.name }, lists, ex.evidence || {});
    const withContract = h("input", { type: "checkbox", id: "cm-withc", checked: CONTRACT_LIKE.has(ex.docType) || !ex.docType ? true : null });
    const pick = h("select", { class: "select", "aria-label": "Vendor", onchange: () => { vendorForm.el.hidden = pick.value !== ""; } },
      h("option", { value: "", text: ex.vendor?.name ? `New vendor: ${ex.vendor.name}` : "New vendor" }),
      vendors.map((v) => h("option", { value: v.id, text: `Existing: ${v.name}`, selected: match && match.id === v.id ? true : null })));
    vendorForm.el.hidden = pick.value !== "";
    const out = h("div", {});

    async function file() {
      out.replaceChildren(note("info", "Adding to the register..."));
      try {
        const body = { contract: withContract.checked ? contractForm.value() : null };
        if (pick.value) body.vendorId = pick.value;
        else body.vendor = vendorForm.value();
        const r = await api.contracts.artifactAction(a.id, "file", body);
        out.replaceChildren(note("ok", `${r.createdVendor ? "Added vendor" : "Used vendor"} ${r.vendor.name}${r.contract ? `${r.createdContract ? " and added" : " and updated"} the contract "${r.contract.title}"` : ""}. `,
          h("a", { href: "#contractregister", text: "Open Vendors & contracts" })));
        await paintList();
      } catch (e) {
        out.replaceChildren(note("error", e.message));
      }
    }
    const act = (label, ic, fn, cls = "btn") => h("button", { class: cls, type: "button", onclick: fn }, icon(ic), label);
    const aiState = a.ai === "running" ? pill("AI is reading it...", "info") : a.ai === "done" ? pill("Read by AI and wording rules", "ok") : a.ai === "failed" ? pill("AI could not read it: wording rules only", "warn") : pill("Wording rules only (AI is off)", "");
    const card = h("div", { class: "card cm-review" },
      h("h3", {}, icon("license"), a.name, h("span", { class: "sub", text: `${a.kind}, ${kb(a.bytes)}` })),
      h("div", { class: "toolbar" }, aiState, pill(`${ex.confidence || "low"} confidence`, ex.confidence === "high" ? "ok" : ex.confidence === "medium" ? "warn" : "risk"), ex.docType ? pill(ex.docType) : null,
        h("a", { class: "btn sm", href: api.contracts.fileUrl(a.id), download: a.name }, icon("download"), "Original")),
      a.note ? h("div", { class: "banner" }, icon("alert"), a.note) : null,
      ex.summary ? h("p", { text: ex.summary }) : null,
      h("div", { class: "cm-split" },
        h("div", {}, h("h4", { text: "Vendor" }), pick, vendorForm.el,
          h("h4", {}, "Contract ", h("label", { class: "cm-inline" }, withContract, " add a contract record")), contractForm.el),
        h("div", {}, h("h4", { text: "What the document says" }),
          ex.parties?.length ? h("p", { class: "muted", text: "Parties: " + ex.parties.join("; ") }) : null,
          bullets("Risks to look at", ex.risks), bullets("What we must do", ex.obligations),
          bullets("Dates in the document", (ex.keyDates || []).map((k) => `${k.label}: ${k.date}`)),
          !ex.risks?.length && !ex.obligations?.length ? h("p", { class: "muted", text: a.ai === "done" ? "The model found no risks or obligations to list." : "Risks and obligations are listed when AI is on. Values the wording rules found show the sentence they came from, under each field." }) : null,
          h("details", {}, h("summary", { text: "Text that was read" }), h("pre", { class: "cm-text", text: a.excerpt || "(no text could be read)" })))),
      h("div", { class: "toolbar" },
        act("Add to register", "check", file, "btn primary"),
        a.ai === "running" ? null : act("Read again with AI", "refresh", async () => { try { await api.contracts.artifactAction(a.id, "reread"); await openReview(a.id); } catch (e) { out.replaceChildren(note("error", e.message)); } }),
        act(a.status === "dismissed" ? "Reopen" : "Not needed", "close", async () => { await api.contracts.artifactAction(a.id, a.status === "dismissed" ? "reopen" : "dismiss"); await paintList(); await openReview(a.id); }),
        act("Remove document", "close", async () => {
          if (!confirm(`Remove "${a.name}"? The register entries made from it stay, without the document.`)) return;
          await api.contracts.artifactAction(a.id, "delete").catch((e) => alert(e.message));
          reviewHost.replaceChildren();
          await paintList();
        })),
      out);
    reviewHost.replaceChildren(card);
    return { dirty: () => vendorForm.dirty() || contractForm.dirty() };
  }

  // ------------------------------------------------------------- the page
  info = await api.contracts.status();
  wrap.replaceChildren(
    h("p", { class: "muted", text: "A decisions export added here appears in the list at the top of the page and is checked against live data. Other documents are read and the facts that matter are pulled out for you to check before anything is added to the register." }),
    h("div", { class: "banner " + (info.ai ? "ok" : "info") }, icon(info.ai ? "check" : "alert"), info.ai
      ? "AI is on: the model reads each document as well as the wording rules, and lists risks and obligations. Its answer is checked and you confirm every value."
      : "AI is off: documents are read by wording rules only. Dates, amounts, renewal and notice terms are found where they are written in plain words. Turn AI on for fuller reading."),
    zone, status, reviewHost,
    h("div", { class: "section" }, h("h2", { text: "Documents" }), listHost),
    h("div", { class: "section" }, h("h2", { text: "Workbooks & exports" }),
      h("p", { class: "muted", text: "Spreadsheets you uploaded: the renewal decisions and spend exports and Entra sign-in logs. They feed the checks on this page." }), books.el));
  await Promise.all([paintList(), books.paint()]);
  return wrap;
}
