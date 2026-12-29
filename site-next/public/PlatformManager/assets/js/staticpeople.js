// The Find people answers for the demo. The live server searches the directory; here each tenant's own people list is searched
// with the same filters the page sends (reports to, licences, department, title, sign-in age, account status) and a question
// typed in plain words is read for the same few things.

// Friendly licence words the page offers, and the licence part numbers they mean (matched inside each person's licence list).
const LIC = {
  copilot: ["microsoft_365_copilot"], e3: ["enterprisepack", "spe_e3"], e5: ["spe_e5", "m365_e5_community"], "power bi pro": ["power_bi_pro"],
  "power bi premium": ["pbi_premium_per_user"], "power automate": ["power_automate_premium", "flow_per_user"], "power apps": ["powerapps_per_user"],
  dynamics: ["dyn365"], visio: ["visioclient"], "teams premium": ["microsoft_teams_premium"], entra: ["aad_premium"], project: ["projectpremium", "projectprofessional"],
  f3: ["desklesspack", "spe_f1"], e7: ["e7"],
};
const DAY = 86400000;

// Every person in a tenant, from its licensing list (name, department, manager, sign-in, account state and licences).
export function peopleFrom(get) {
  const lic = get["/api/data/licensing"];
  return (lic?.users || []).map((u) => ({
    name: u.name || u.upn, upn: u.upn, title: u.title || "", dept: u.dept || "", manager: u.manager || "",
    enabled: u.enabled !== false, lastSignIn: u.lastSignIn || null, skus: new Set(u.skus || []),
  }));
}

const hasLic = (skus, term) => {
  const t = term.toLowerCase();
  const keys = LIC[t] || [t.replace(/\s+/g, "_")];
  return [...skus].some((s) => keys.some((k) => s.toLowerCase().includes(k)));
};

// Reads a plain-words question for the same filters the page sends.
function readQuestion(q, understood, f) {
  const t = q.toLowerCase();
  const rep = t.match(/reports? to (.+?)(?: and |, | who |$)/);
  if (rep) { f.reportsTo = rep[1].trim(); understood.push(`Reports to ${f.reportsTo}`); }
  for (const term of Object.keys(LIC)) {
    if (t.includes(term)) { f.licences.push(term.replace(/\b\w/g, (c) => c.toUpperCase())); understood.push(`Holds ${term.replace(/\b\w/g, (c) => c.toUpperCase())}`); }
  }
  const days = t.match(/(\d+) days/);
  if (days && /sign/.test(t)) { f.inactiveDays = Number(days[1]); understood.push(`Not signed in for ${f.inactiveDays} days or more`); }
  if (/disabled/.test(t) && !/enabled/.test(t)) { f.status = "disabled"; understood.push("Disabled accounts"); }
  const dept = t.match(/in the (.+?) department/);
  if (dept) { f.dept = dept[1].trim(); understood.push(`Department ${f.dept}`); }
}

export function findIn(pop, body = {}) {
  const f = {
    reportsTo: body.reportsTo || "", indirect: !!body.indirect, licences: [...(body.licences || [])], without: [...(body.without || [])],
    dept: body.dept || "", title: body.title || "", inactiveDays: Number(body.inactiveDays || 0), status: body.status || "enabled",
  };
  const understood = [];
  if (body.q) readQuestion(body.q, understood, f);
  if (body.q && !understood.length) f.reportsTo = body.q.trim(); // nothing read: treat the words as a name to look up

  // Managers: the people the reports-to text matches, and the team under each one.
  const reports = new Map();
  for (const p of pop) {
    if (!p.manager) continue;
    if (!reports.has(p.manager)) reports.set(p.manager, []);
    reports.get(p.manager).push(p);
  }
  // Everyone under a manager, level by level: direct reports are level 1, their reports level 2, and so on.
  const below = (name) => {
    const out = [];
    const seen = new Set();
    let frontier = (reports.get(name) || []).map((person) => ({ person, level: 1 }));
    while (frontier.length) {
      const next = [];
      for (const x of frontier) {
        if (seen.has(x.person.upn)) continue;
        seen.add(x.person.upn);
        out.push(x);
        for (const c of reports.get(x.person.name) || []) next.push({ person: c, level: x.level + 1 });
      }
      frontier = next;
    }
    return out;
  };
  let managers = [];
  let team = null;
  let scope = pop;
  if (f.reportsTo) {
    const t = f.reportsTo.toLowerCase();
    let matches = pop.filter((p) => p.name.toLowerCase().includes(t) || p.upn.toLowerCase().includes(t));
    if (body.reportsToIds?.length) matches = matches.filter((p) => body.reportsToIds.includes(p.upn));
    managers = matches.filter((p) => reports.has(p.name)).slice(0, 10).map((p) => ({
      id: p.upn, name: p.name, title: p.title, dept: p.dept, direct: (reports.get(p.name) || []).length, all: below(p.name).length,
    }));
    if (!managers.length) {
      return { total: 0, inScope: 0, summary: "0 found", understood, message: `No one matches "${f.reportsTo}".`, reportsTo: f.reportsTo, managers: [], team: { direct: 0, all: 0 }, rows: [], asOf: new Date().toISOString(), filters: f };
    }
    const picked = new Set(matches.filter((p) => managers.some((m) => m.id === p.upn)).map((p) => p.name));
    const teamRows = [];
    for (const name of picked) for (const x of below(name)) if (f.indirect || x.level === 1) teamRows.push(x);
    const uniq = new Map(teamRows.map((x) => [x.person.upn, x]));
    scope = [...uniq.values()].map((x) => ({ ...x.person, level: x.level }));
    team = { direct: [...picked].reduce((n, name) => n + (reports.get(name) || []).length, 0), all: [...picked].reduce((n, name) => n + below(name).length, 0) };
  }

  const now = Date.now();
  const rows = scope.filter((p) => {
    if (f.licences.some((l) => !hasLic(p.skus, l))) return false;
    if (f.without.some((l) => hasLic(p.skus, l))) return false;
    if (f.dept && !p.dept.toLowerCase().includes(f.dept.toLowerCase())) return false;
    if (f.title && !p.title.toLowerCase().includes(f.title.toLowerCase())) return false;
    if (f.inactiveDays && p.lastSignIn && now - Date.parse(p.lastSignIn) < f.inactiveDays * DAY) return false;
    if (f.status === "enabled" && !p.enabled) return false;
    if (f.status === "disabled" && p.enabled) return false;
    return true;
  }).map((p) => ({
    name: p.name, upn: p.upn, title: p.title, dept: p.dept, manager: p.manager, level: p.level ?? 0,
    skus: [...p.skus].sort(), matched: f.licences.length ? [...p.skus].filter((s) => f.licences.some((l) => hasLic(new Set([s]), l))) : [],
    lastSignIn: p.lastSignIn, enabled: p.enabled,
  }));

  if (f.reportsTo) understood.unshift(`Team of ${managers.map((m) => m.name).join(", ")}${f.indirect ? " including everyone below" : ""}`);
  const message = rows.length || understood.length || f.dept || f.licences.length || f.inactiveDays || f.status !== "enabled" || f.reportsTo ? undefined : "Ask a question or set a filter.";
  return {
    total: rows.length, inScope: scope.length, summary: `${rows.length} found`, understood, message, reportsTo: f.reportsTo,
    managers, team: team || { direct: 0, all: 0 }, rows: rows.slice(0, 5000), truncated: rows.length > 5000,
    asOf: new Date().toISOString(), filters: f,
  };
}
