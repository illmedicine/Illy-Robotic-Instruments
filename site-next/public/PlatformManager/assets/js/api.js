import { scope, tenantIds } from "./tenants.js";

const cache = new Map();

// A read for each tenant in the scope. ACME CORP is the default; any other tenant asks for its own copy with tenant=<id>.
// A tenant that has no such data answers 404 and is left out; when no tenant has it, the 404 is passed on.
async function fromTenants(path, tenants = tenantIds(scope())) {
  const got = [];
  let missing = null;
  for (const t of tenants) {
    const url = t === "acme" ? path : `${path}${path.includes("?") ? "&" : "?"}tenant=${t}`;
    try {
      got.push({ tenant: t, body: await req(url) });
    } catch (e) {
      if (e.status !== 404) throw e;
      missing ||= e;
    }
  }
  if (!got.length) throw missing;
  return got;
}

// Adds the tenant to every person and licence in a licensing answer.
function tagLicensing(body, t) {
  return { ...body, skus: (body.skus || []).map((s) => ({ ...s, tenant: t })), users: (body.users || []).map((u) => ({ ...u, tenant: t })) };
}

function mergeLicensing(parts) {
  if (parts.length === 1) return tagLicensing(parts[0].body, parts[0].tenant);
  const first = parts[0].body;
  return {
    ...first,
    skus: parts.flatMap((p) => (p.body.skus || []).map((s) => ({ ...s, tenant: p.tenant }))),
    users: parts.flatMap((p) => (p.body.users || []).map((u) => ({ ...u, tenant: p.tenant }))),
    totalUsers: parts.reduce((n, p) => n + (p.body.totalUsers || 0), 0),
    signInActivity: parts.every((p) => p.body.signInActivity),
  };
}

// Product use per person: each tenant's users keep their tenant, and the products are combined.
function mergeProductUsage(parts) {
  const tagged = parts.map((p) => {
    const products = {};
    for (const [key, prod] of Object.entries(p.body.products || {})) {
      const users = {};
      for (const [upn, rec] of Object.entries(prod.users || {})) users[upn] = { ...rec, tenant: p.tenant };
      products[key] = { ...prod, users };
    }
    return { ...p.body, products };
  });
  const products = {};
  for (const body of tagged) {
    for (const [key, prod] of Object.entries(body.products)) {
      const into = products[key] || { ...prod, users: {}, events: 0 };
      Object.assign(into.users, prod.users);
      into.events = (into.events || 0) + (prod.events || 0);
      products[key] = into;
    }
  }
  return {
    ...tagged[0],
    warnings: tagged.flatMap((b) => b.warnings || []),
    products,
    counts: {
      signIns: tagged.reduce((n, b) => n + (b.counts?.signIns || 0), 0),
      users: tagged.reduce((n, b) => n + (b.counts?.users || 0), 0),
    },
  };
}

// Answers to a people question from one or more tenants, combined. Team counts add up; each row and manager keeps its tenant.
function mergeFind(parts) {
  const first = parts[0].body;
  const sum = (f) => parts.reduce((n, p) => n + (f(p.body) || 0), 0);
  const rows = parts.flatMap((p) => (p.body.rows || []).map((r) => ({ ...r, tenant: p.tenant })));
  const managers = parts.flatMap((p) => (p.body.managers || []).map((m) => ({ ...m, tenant: p.tenant })));
  const total = sum((b) => b.total);
  const messages = parts.map((p) => p.body.message).filter(Boolean);
  return {
    ...first, total, inScope: sum((b) => b.inScope), summary: `${total} found`, rows, managers,
    team: { direct: sum((b) => b.team?.direct), all: sum((b) => b.team?.all) },
    message: total ? undefined : messages.join(" ") || undefined, // a tenant with no match is only a message when nobody matches
    understood: [...new Set(parts.flatMap((p) => p.body.understood || []))],
    truncated: parts.some((p) => p.body.truncated),
  };
}

// People in a usage list: the rows of every tenant in the scope, each row tagged with its tenant.
function mergePeople(parts) {
  const first = parts[0].body;
  const rows = parts.flatMap((p) => (p.body.rows || []).map((r) => ({ ...r, tenant: p.tenant })));
  const apps = [...new Set(parts.flatMap((p) => p.body.apps || []))];
  return {
    ...first,
    available: parts.some((p) => p.body.available),
    apps,
    rows,
    total: parts.reduce((n, p) => n + (p.body.total || rows.length), 0),
    source: [...new Set(parts.map((p) => p.body.source).filter(Boolean))].join(" and "),
    note: [...new Set(parts.map((p) => p.body.note).filter(Boolean))].join(" ") || undefined,
  };
}

// The session ended (or never began): sign in again in the background (Windows sign-in needs no page), and only leave the page when that fails.
let quiet = null;
function silentSignIn() {
  quiet ||= fetch("/auth/login", { cache: "no-store", credentials: "same-origin" })
    .then((r) => r.ok && new URL(r.url).origin === location.origin).catch(() => false)
    .finally(() => setTimeout(() => { quiet = null; }, 5000));
  return quiet;
}

// The session ended (or never began): remember where the person was, go through the company sign-in, and come back to the same page.
let leaving = false;
function toSignIn() {
  if (!leaving) {
    leaving = true;
    try { sessionStorage.setItem("ppm-return", location.hash); } catch { /* storage blocked */ }
    location.assign("/auth/login");
  }
  return new Promise(() => {}); // the page is leaving: nothing downstream should run or show an error
}

// Reads that describe the app itself, not a tenant: they are never sent with a tenant.
const GLOBAL_READ = /^\/api\/(status|me(\/|\?|$)|ai\/|setup|docs|uploads|analyzer|auth|browser|maker|triage|workspace|people\/(profile|product|find)|people\?)/;

// With Illy Robotic Instruments in the scope, every tenant read asks for Illy's own copy, so a screen shows Illy's figures.
function tenantPath(path, opts) {
  const method = (opts.method || "GET").toUpperCase();
  if (method !== "GET" || !path.startsWith("/api/") || path.includes("tenant=") || GLOBAL_READ.test(path)) return path;
  if (scope() !== "illy") return path;
  return `${path}${path.includes("?") ? "&" : "?"}tenant=illy`;
}

async function req(path, opts = {}, retried = false) {
  path = tenantPath(path, opts);
  const r = await fetch(path, { cache: "no-store", ...opts, headers: { "X-PPM": "1", "Content-Type": "application/json" } });
  let body = null;
  try { body = await r.json(); } catch { /* empty body */ }
  if (r.status === 401 && body?.login) return !retried && await silentSignIn() ? req(path, opts, true) : toSignIn();
  if (!r.ok) {
    const e = new Error((body && body.error) || `HTTP ${r.status}`);
    e.status = r.status;
    e.body = body;
    throw e;
  }
  return body;
}

async function postFile(path, file, retried = false) {
  const r = await fetch(path, {
    method: "POST", cache: "no-store", body: file,
    headers: { "X-PPM": "1", "X-PPM-Filename": encodeURIComponent(file.name), "Content-Type": "application/octet-stream" },
  });
  let body = null;
  try { body = await r.json(); } catch { /* empty body */ }
  if (r.status === 401 && body?.login) return !retried && await silentSignIn() ? postFile(path, file, true) : toSignIn();
  if (!r.ok) {
    const e = new Error((body && body.error) || `HTTP ${r.status}`);
    e.status = r.status;
    throw e;
  }
  cache.clear();
  return body;
}

export const api = {
  browser: {
    studio: (agent) => req("/api/browser/studio?agent=" + encodeURIComponent(agent)).catch((e) => (e.status === 404 ? { workspace: false } : Promise.reject(e))),
    status: () => req("/api/browser/status").catch((e) => (e.status === 404 ? { available: false, why: "The running server does not have this feature yet: restart it to turn it on." } : Promise.reject(e))),
    state: (id) => req(`/api/browser/state?id=${encodeURIComponent(id)}`),
    edgeStatus: () => req("/api/browser/edge/status"),
    post: (route, body) => req(`/api/browser/${route}`, { method: "POST", body: JSON.stringify(body) }),
  },
  me: () => req("/api/me"),
  exportAudit: (body) => req("/api/export/audit", { method: "POST", body: JSON.stringify(body) }),
  triage: {
    run: (body) => req("/api/triage/run", { method: "POST", body: JSON.stringify(body) }),
    investigate: (id) => req(`/api/triage/${encodeURIComponent(id)}/investigate`, { method: "POST", body: "{}" }),
    investigation: (id) => req(`/api/triage/${encodeURIComponent(id)}/investigation`),
    history: () => req("/api/triage/history"),
    get: (id) => req(`/api/triage/${encodeURIComponent(id)}`),
    update: (id, body) => req(`/api/triage/${encodeURIComponent(id)}/update`, { method: "POST", body: JSON.stringify(body) }),
    remove: (id) => req(`/api/triage/${encodeURIComponent(id)}/delete`, { method: "POST", body: "{}" }),
  },
  maker: {
    status: () => req("/api/maker/status").catch((e) => (e.status === 404 ? { available: false, environments: [], why: "The running server does not have this feature yet: restart it to turn it on." } : Promise.reject(e))),
    get: (route, params) => req(`/api/maker/${route}` + (params ? "?" + new URLSearchParams(params) : "")),
    post: (route, body) => req(`/api/maker/${route}`, { method: "POST", body: JSON.stringify(body) }),
  },
  latest: (product) => req("/api/latest?product=" + encodeURIComponent(product)),
  meInsights: () => req("/api/me/insights"),
  builderEnvironments: () => req("/api/builder/environments"),
  authAudit: () => req("/api/auth/audit"),
  roster: () => req("/api/roster"),
  rosterBlocked: () => req("/api/roster/blocked"),
  rosterSearch: (q) => req("/api/roster/search?q=" + encodeURIComponent(q)),
  rosterPost: (route, body) => req(`/api/roster/${route}`, { method: "POST", body: JSON.stringify(body) }),
  privacy: () => req("/api/privacy"),
  groupSearch: (q) => req("/api/groups/search?q=" + encodeURIComponent(q)),
  groupDetail: (id, nested) => req("/api/groups/detail?id=" + encodeURIComponent(id) + (nested ? "&nested=1" : "")),
  groupInsights: (ids) => req("/api/groups/insights", { method: "POST", body: JSON.stringify({ ids }) }),
  signOut: () => fetch("/auth/logout", { method: "POST", headers: { "X-PPM": "1" } }),
  status: () => req("/api/status"),
  insights: () => req("/api/insights"),
  access: () => req("/api/access"),
  history: () => req("/api/history"),
  analytics: () => req("/api/analytics").catch((e) => (e.status === 404 ? null : Promise.reject(e))),
  aiStatus: () => req("/api/ai/status"),
  dlp: () => req("/api/dlp").catch((e) => (e.status === 404 ? null : Promise.reject(e))),
  directory: (q) => req("/api/directory?q=" + encodeURIComponent(q)),
  tenantProfile: () => req("/api/tenant/profile").catch((e) => (e.status === 404 ? null : Promise.reject(e))),
  workspaceSuggest: () => req("/api/workspace/suggest").catch((e) => (e.status === 404 ? null : Promise.reject(e))),
  remediationSummary: () => req("/api/remediation/summary").catch((e) => (e.status === 404 ? null : Promise.reject(e))),
  remediationScript: (body) => req("/api/remediation/script", { method: "POST", body: JSON.stringify(body) }),
  aiInsights: () => req("/api/ai/insights", { method: "POST", body: "{}" }),
  generateFlow: (description, environmentId) => req("/api/builder/generate", { method: "POST", body: JSON.stringify({ description, environmentId }) }),
  assist: (product, description) => req("/api/builder/assist", { method: "POST", body: JSON.stringify({ product, description }) }),
  copilotCompare: (upn) => req("/api/people/copilot-compare", { method: "POST", body: JSON.stringify({ upn }) }),
  flowRepair: {
    status: () => req("/api/flowrepair/status").catch((e) => (e.status === 404 ? { available: false, why: "The running server does not have this feature yet: restart it to turn it on." } : Promise.reject(e))),
    flows: (scan) => req("/api/flowrepair/flows" + (scan ? "?scan=1" : "")),
    // Reads the list, hands it to `on`, and asks again every few seconds while the server is still reading who can edit each flow, for as long as `alive()` is true.
    watch: async (on, alive = () => true, scan = false) => {
      const r = await req("/api/flowrepair/flows" + (scan ? "?scan=1" : ""));
      on(r);
      if (r.indexing?.building && alive()) setTimeout(() => api.flowRepair.watch(on, alive).catch(() => {}), 4000);
      return r;
    },
    post: (route, body) => req(`/api/flowrepair/${route}`, { method: "POST", body: JSON.stringify(body) }),
  },
  setup: {
    guide: () => req("/api/setup/guide"),
    requests: (p) => req("/api/setup/requests?" + new URLSearchParams(p).toString()),
    config: (body) => req("/api/setup/config", { method: "POST", body: JSON.stringify(body) }),
  },
  foundry: {
    learn: () => req("/api/foundry/learn"),
    learnPost: (route, body) => req(`/api/foundry/learn/${route}`, { method: "POST", body: JSON.stringify(body) }),
    overview: () => req("/api/foundry/overview"),
    models: () => req("/api/foundry/models"),
    landscape: () => req("/api/foundry/landscape"),
    agent: (id) => req(`/api/foundry/agents/${encodeURIComponent(id)}`),
    preview: (id, q) => req(`/api/foundry/agents/${encodeURIComponent(id)}/preview?q=${encodeURIComponent(q || "")}`),
    save: (id, body) => req(`/api/foundry/agents/${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify(body) }),
    test: (id, prompt) => req(`/api/foundry/agents/${encodeURIComponent(id)}/test`, { method: "POST", body: JSON.stringify({ prompt }) }),
    forget: (id, rid) => req(`/api/foundry/agents/${encodeURIComponent(id)}/forget`, { method: "POST", body: JSON.stringify({ id: rid }) }),
    upload: (id, file) => postFile(`/api/foundry/agents/${encodeURIComponent(id)}/knowledge`, file),
    removeFile: (id, kid) => req(`/api/foundry/agents/${encodeURIComponent(id)}/knowledge/${encodeURIComponent(kid)}/delete`, { method: "POST", body: "{}" }),
    use: (agent) => req("/api/foundry/use", { method: "POST", body: JSON.stringify({ agent }) }).catch(() => null),
    feedback: (id, useful) => req("/api/foundry/feedback", { method: "POST", body: JSON.stringify({ id, useful }) }),
  },
  authState: () => req("/api/auth/state"),
  // Resource capacity planner (Microsoft 365 > Plan): the server checks the person's access to each group on every call.
  capacity: {
    status: () => req("/api/capacity/status"),
    group: (id) => req(`/api/capacity/groups/${encodeURIComponent(id)}`),
    people: (q) => req(`/api/capacity/people?q=${encodeURIComponent(q)}`),
    report: (group, start, end, manager) => req(`/api/capacity/report?group=${encodeURIComponent(group || "all")}&start=${encodeURIComponent(start || "")}&end=${encodeURIComponent(end || "")}&manager=${encodeURIComponent(manager || "")}`),
    post: (path, body = {}) => req(`/api/capacity/${path}`, { method: "POST", body: JSON.stringify(body) }),
  },
  // Contracts Management: vendors, contracts and the documents behind them (the contracts role and above).
  contracts: {
    status: () => req("/api/contractmgmt/status"),
    artifacts: () => req("/api/contractmgmt/artifacts"),
    artifact: (id) => req(`/api/contractmgmt/artifacts/${encodeURIComponent(id)}`),
    addArtifact: (file) => postFile("/api/contractmgmt/artifacts", file),
    ocr: (file) => postFile("/api/contractmgmt/ocr", file),
    artifactAction: (id, action, body = {}) => req(`/api/contractmgmt/artifacts/${encodeURIComponent(id)}/${action}`, { method: "POST", body: JSON.stringify(body) }),
    fileUrl: (id) => `/api/contractmgmt/artifacts/${encodeURIComponent(id)}/file`,
    registry: () => req("/api/contractmgmt/registry"),
    insights: () => req("/api/contractmgmt/insights"),
    saveVendor: (v) => req("/api/contractmgmt/vendors", { method: "POST", body: JSON.stringify(v) }),
    deleteVendor: (id) => req(`/api/contractmgmt/vendors/${encodeURIComponent(id)}/delete`, { method: "POST", body: "{}" }),
    saveContract: (c) => req("/api/contractmgmt/contracts", { method: "POST", body: JSON.stringify(c) }),
    deleteContract: (id) => req(`/api/contractmgmt/contracts/${encodeURIComponent(id)}/delete`, { method: "POST", body: "{}" }),
    assessDraft: (vendorId) => req(`/api/contractmgmt/vendors/${encodeURIComponent(vendorId)}/assess`),
    saveAssessment: (a) => req("/api/contractmgmt/assessments", { method: "POST", body: JSON.stringify(a) }),
    snow: () => req("/api/contractmgmt/snow"),
    snowImport: (body) => req("/api/contractmgmt/snow-import", { method: "POST", body: JSON.stringify(body) }),
  },
  authStart: () => req("/api/auth/start", { method: "POST", body: "{}" }),
  sync: (module) => req("/api/sync", { method: "POST", body: JSON.stringify(module ? { module } : {}) }),
  pull: (source) => req("/api/pull", { method: "POST", body: JSON.stringify({ source }) }),
  uploads: () => req("/api/uploads"),
  uploadRows: (id, sheet, offset = 0, limit = 100) =>
    req(`/api/uploads/${encodeURIComponent(id)}?sheet=${encodeURIComponent(sheet)}&offset=${offset}&limit=${limit}`),
  deleteUpload: (id) => req(`/api/uploads/${encodeURIComponent(id)}/delete`, { method: "POST", body: "{}" }),
  search: (q, limit = 200) => req(`/api/search?q=${encodeURIComponent(q)}&limit=${limit}`),
  person: (q) => req(`/api/person?q=${encodeURIComponent(q)}`),
  peopleSearch: (q) => req(`/api/people?q=${encodeURIComponent(q)}`),
  personProfile: (upn, { fast = false } = {}) => req(`/api/people/profile?upn=${encodeURIComponent(upn)}${fast ? "&fast=1" : ""}`),
  personPart: (upn, part) => req(`/api/people/profile?upn=${encodeURIComponent(upn)}&part=${encodeURIComponent(part)}`),
  // A question about people, asked of each tenant in the scope and combined (each row keeps its tenant).
  findPeople: async (body, { tenants } = {}) => {
    const got = [];
    for (const t of tenants || tenantIds(scope())) {
      got.push({ tenant: t, body: await req(t === "acme" ? "/api/people/find" : `/api/people/find?tenant=${t}`, { method: "POST", body: JSON.stringify(body) }) });
    }
    return mergeFind(got);
  },
  personProduct: (product, upn) => req(`/api/people/product?product=${encodeURIComponent(product)}&upn=${encodeURIComponent(upn)}`),
  personProducts: (upn) => req(`/api/people/products?upn=${encodeURIComponent(upn)}`),
  e7Evidence: () => req("/api/e7/evidence").catch((e) => (e.status === 404 || e.status === 409 ? null : Promise.reject(e))),
  peopleUsage: (product, { tenants } = {}) => fromTenants(`/api/people/usage?product=${encodeURIComponent(product)}`, tenants).then(mergePeople).catch((e) => (e.status === 404 || e.status === 409 ? { available: false, reason: e.status === 404 ? "The running server does not have this feature yet: restart it to turn it on." : e.message, apps: [], rows: [] } : Promise.reject(e))),
  fabric: () => req("/api/fabric"),
  fabricPlan: (body) => req("/api/fabric/plan", { method: "POST", body: JSON.stringify(body) }),
  fabricTopology: () => req("/api/fabric/topology"),
  fabricSources: () => req("/api/fabric/sources"),
  fabricGateways: () => req("/api/fabric/gateways"),
  azureFabric: () => req("/api/azure/fabric"),
  azureFabricAction: (body) => req("/api/azure/fabric/action", { method: "POST", body: JSON.stringify(body) }),
  azureSubscription: (id) => req(`/api/azure/subscription/${encodeURIComponent(id)}`),
  fabricSourceSize: (body) => req("/api/fabric/sources/size", { method: "POST", body: JSON.stringify(body) }),
  // The Tableau team's data source export, assessed for the move to Fabric. Upload sends the raw file; a 404 means none is imported yet.
  tableau: {
    inventory: () => req("/api/tableau/inventory"),
    upload: (file) => postFile("/api/tableau/inventory", file),
    remove: () => req("/api/tableau/inventory/delete", { method: "POST", body: "{}" }),
  },
  govern: { labels: () => req("/api/govern/labels"), tags: () => req("/api/govern/tags") },
  home: { topology: () => req("/api/home/topology"), landscape: () => req("/api/home/landscape") },
  docs: () => req("/api/docs"),
  doc: (id) => req(`/api/docs/${encodeURIComponent(id)}`),
  decisions: (dataset, sheet, insight, days) =>
    req(`/api/decisions?dataset=${encodeURIComponent(dataset)}${sheet ? `&sheet=${encodeURIComponent(sheet)}` : ""}${insight ? `&insight=${encodeURIComponent(insight)}&days=${days || 365}` : ""}`),
  decisionInsights: (dataset, sheet, days = 365) =>
    req(`/api/decision-insights?dataset=${encodeURIComponent(dataset)}&sheet=${encodeURIComponent(sheet)}&days=${days}`),
  // Sent as a raw body so the server never has to parse multipart.
  upload: (file) => postFile("/api/uploads", file),
  // `join` says how the file is matched to live tenant data: "" picks the best match, "none" turns it off, or "Column::entity" (person, flow, app, environment).
  analyzer: {
    list: () => req("/api/analyzer"),
    get: (id, sheet, join) => req(`/api/analyzer/${encodeURIComponent(id)}?sheet=${encodeURIComponent(sheet || "")}&join=${encodeURIComponent(join || "")}`),
    rows: (id, sheet, offset, limit, q, join) => req(`/api/analyzer/${encodeURIComponent(id)}/rows?sheet=${encodeURIComponent(sheet)}&offset=${offset}&limit=${limit}&q=${encodeURIComponent(q || "")}&join=${encodeURIComponent(join || "")}`),
    column: (id, sheet, col, join) => req(`/api/analyzer/${encodeURIComponent(id)}/column?sheet=${encodeURIComponent(sheet)}&col=${encodeURIComponent(col)}&join=${encodeURIComponent(join || "")}`),
    ask: (id, sheet, question, join) => req(`/api/analyzer/${encodeURIComponent(id)}/ask`, { method: "POST", body: JSON.stringify({ sheet, question, join: join || "" }) }),
    ai: (id, sheet, question, review, join) => req(`/api/analyzer/${encodeURIComponent(id)}/ai`, { method: "POST", body: JSON.stringify({ sheet, question, review: !!review, join: join || "" }) }),
    remove: (id) => req(`/api/analyzer/${encodeURIComponent(id)}/delete`, { method: "POST", body: "{}" }),
    upload: (file) => postFile("/api/analyzer", file),
  },
  // Returns null (not an error) when the module has no data yet.
  async data(module, { tenants } = {}) {
    const key = `${module}@${tenants ? tenants.join("+") : scope()}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.t < 15000) return hit.v;
    try {
      const parts = await fromTenants(`/api/data/${module}`, tenants);
      const v = module === "licensing" ? mergeLicensing(parts)
        : module === "productusage" ? mergeProductUsage(parts)
          : parts.length === 1 ? parts[0].body : parts[0].body;
      cache.set(key, { t: Date.now(), v });
      return v;
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  },
  clear: () => cache.clear(),
};
