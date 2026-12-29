/*
 * engines/legal.js: a plain-English legal read of a contract, and the dates and clocks in it.
 *
 * It reads the wording with fixed rules (no AI, nothing leaves the browser), finds each clause a reviewer checks, says what the wording means for your organization, and
 * lists what to ask counsel. It reads wording, not law: it cannot know what a clause is worth in a dispute, so every finding says what it saw and the person decides.
 */
import { splitSentences } from "./contracts.js";

const DAY = 86400000;
const clip = (s, n = 300) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, "forty-five": 45, sixty: 60, ninety: 90, "one hundred twenty": 120, "one hundred eighty": 180 };
const numberOf = (s) => {
  const v = String(s).toLowerCase().trim().replace(/\s+/g, " ");
  return /^\d+$/.test(v) ? Number(v) : WORDS[v] ?? null;
};
const NUM = "(\\d{1,3}|one hundred (?:twenty|eighty)|forty-five|sixty|ninety|thirty|twenty|fifteen|twelve|ten|seven|six|five|four|three|two|one)";

export const GROUPS = ["Liability and risk", "Term and exit", "Data, privacy and compliance", "Money and service", "Disputes and boilerplate"];

/** A number of days or hours written next to a pattern: "within seventy-two (72) hours", "thirty (30) days". Returns {value, unit} or null. */
function period(s, lead) {
  const re = new RegExp(`${lead}[^.;]{0,90}?\\b${NUM}\\s*\\)?\\s*(?:\\(\\s*(\\d{1,4})\\s*\\)\\s*)?[- ]?(hours?|business days?|calendar days?|days?|months?)`, "i");
  const m = s.match(re);
  if (!m) return null;
  const n = m[2] ? Number(m[2]) : numberOf(m[1]);
  return n == null ? null : { value: n, unit: /hour/i.test(m[3]) ? "hours" : /month/i.test(m[3]) ? "months" : "days" };
}

const has = (hits, re) => hits.some((s) => re.test(s));

/*
 * Each topic: `find` picks the sentences that bear on it; `assess({hits, text, facts, sentences})` returns
 * { level: high|med|low|ok|info, headline, detail?, clock? } for what the wording says (hits is empty when the clause is absent).
 * `absent` is what a missing clause means. `ask` is what to put to counsel or the vendor.
 */
export const TOPICS = [
  // ---- Liability and risk
  {
    id: "liability-cap", group: GROUPS[0], topic: "Limit of liability", find: /(limitation of liability|liability[^.]{0,80}(?:shall not exceed|limited to|capped)|aggregate liability|in no event[^.]{0,60}liab)/i,
    absent: { level: "high", headline: "No cap on liability was found.", detail: "With no stated cap, each side's exposure is set by law and by what a court allows, which is hard to price and hard to insure." },
    assess: ({ hits, text }) => {
      const joined = hits.join(" ");
      const months = joined.match(/(?:fees|amounts?|charges)[^.]{0,60}?(?:paid|payable)[^.]{0,60}?(?:preceding|prior|previous|last)\s+(?:the\s+)?(?:twelve|12)\s*\(?\d*\)?\s*months/i) || joined.match(/(?:twelve|12)\s*\(?\d*\)?\s*months/i);
      const unlimited = /(unlimited|no limit|not (?:be )?(?:subject to|limited))/i.test(joined);
      const carve = /(except|excluding|does not apply|shall not apply|exclusions?)[^.]{0,160}(confidential|indemn|gross negligence|wil+ful|data breach|hipaa|security incident)/i.test(text);
      if (unlimited && !months) return { level: "info", headline: "Some liability is stated as unlimited or outside the cap.", detail: "Check who benefits: unlimited liability for the vendor protects your organization, unlimited liability for your organization does not." };
      if (months) return { level: "med", headline: `The cap is tied to about twelve months of fees${carve ? ", with carve-outs for serious breaches" : ", and no carve-outs were found"}.`, detail: carve ? "A fees-based cap is common; the carve-outs decide whether a data breach or confidentiality breach is inside it." : "A fees-based cap can be far below the harm from a data breach. Data breach, confidentiality, indemnity, gross negligence and wilful misconduct are normally carved out or given a higher cap." };
      return { level: "med", headline: "A limit of liability is present; its size was not clear from the wording.", detail: "Confirm the amount, whether it applies to both sides, and what sits outside it." };
    },
    ask: "What is the cap, does it apply equally to both sides, and are data breach, confidentiality, indemnity, gross negligence and wilful misconduct outside it or under a higher cap?",
  },
  {
    id: "consequential", group: GROUPS[0], topic: "Exclusion of indirect and consequential damages", find: /(consequential|indirect|incidental|special|punitive|lost profits?)[^.]{0,80}damages|damages[^.]{0,60}(consequential|indirect)/i,
    absent: { level: "low", headline: "No exclusion of indirect or consequential damages was found.", detail: "Without one, a claim could in principle include lost profit and other knock-on loss; both sides usually exclude it." },
    assess: ({ hits, text }) => {
      const oneWay = /(in no event shall (?:provider|vendor|supplier|licensor|microsoft)|(?:provider|vendor|supplier|licensor) (?:shall|will) not be liable)[^.]{0,200}(consequential|indirect)/i.test(hits.join(" ")) && !/(customer|org|licensee)[^.]{0,80}(?:shall|will) not be liable[^.]{0,120}(consequential|indirect)|neither party/i.test(text);
      return oneWay ? { level: "med", headline: "The exclusion appears to protect the vendor only.", detail: "Ask for it to be mutual, and for the exclusion not to apply to data breach costs (notification, credit monitoring, regulator fines)." }
        : { level: "ok", headline: "Indirect and consequential damages are excluded.", detail: "Check that breach notification, credit monitoring and regulatory fines are treated as direct damages." };
    },
    ask: "Is the exclusion mutual, and are breach response costs and regulatory penalties treated as direct damages?",
  },
  {
    id: "indemnity", group: GROUPS[0], topic: "Indemnification", find: /indemnif|hold harmless/i,
    absent: { level: "high", headline: "No indemnification clause was found.", detail: "Without an indemnity, your organization has no contractual right to be defended and repaid if the vendor's product infringes someone's rights or its failure causes a third-party claim." },
    assess: ({ hits, text }) => {
      const vendor = /(provider|vendor|supplier|licensor|contractor|microsoft|company)[^.]{0,40}(?:shall|will|agrees to)\s+(?:defend|indemnify)/i.test(text);
      const customer = /(customer|licensee|org|client|subscriber)[^.]{0,40}(?:shall|will|agrees to)\s+(?:defend|indemnify)/i.test(text);
      const ip = /(infring|misappropriat)[^.]{0,120}/i.test(hits.join(" ")) && vendor;
      if (customer && !vendor) return { level: "high", headline: "Only the customer indemnifies; the vendor does not.", detail: "A one-way indemnity moves risk to your organization. Ask for the vendor to indemnify for intellectual property claims, data breach and its own negligence." };
      if (vendor && ip) return { level: "ok", headline: "The vendor indemnifies, including for infringement claims.", detail: customer ? "Your organization also indemnifies in some cases: check those are narrow and capped." : "Check the process (notice, control of the defence) and whether the cap applies to it." };
      if (vendor) return { level: "med", headline: "The vendor indemnifies, but infringement claims were not clearly covered.", detail: "Intellectual property infringement is the indemnity most buyers expect from a software or services vendor." };
      return { level: "med", headline: "An indemnity is mentioned; who gives it was not clear.", detail: "Confirm each side's duties and whether they are inside or outside the liability cap." };
    },
    ask: "Does the vendor defend and indemnify your organization for infringement, data breach and its own negligence, and is that outside the liability cap?",
  },
  {
    id: "insurance", group: GROUPS[0], topic: "Insurance", find: /(maintain|carry|keep)[^.]{0,60}insurance|insurance (coverage|policy|policies)|cyber (liability|insurance)/i,
    absent: { level: "low", headline: "No insurance requirement was found.", detail: "A vendor that handles member data should be required to carry cyber and professional liability cover, so a large claim is backed by more than its balance sheet." },
    assess: ({ hits }) => ({ level: /cyber|network security|privacy liability|data breach/i.test(hits.join(" ")) ? "ok" : "low", headline: /cyber|network security|privacy liability|data breach/i.test(hits.join(" ")) ? "Insurance is required, including cyber cover." : "Insurance is required, but cyber cover was not named.", detail: "Check the amounts against the liability cap and ask for a certificate of insurance." }),
    ask: "What cyber, professional and general liability limits must the vendor carry, and will it provide a certificate?",
  },

  // ---- Term and exit
  {
    id: "renewal", group: GROUPS[1], topic: "Automatic renewal and notice", find: /auto(?:matic(?:ally)?)?[- ]?renew|renew(?:s|ed)? automatically|evergreen|non-?renewal|notice of (?:non-?)?renewal/i,
    absent: { level: "info", headline: "No automatic renewal was found.", detail: "The agreement should simply end on its end date. Check the end date and that nothing continues by conduct." },
    assess: ({ hits, facts }) => {
      const notice = (facts.notices || []).find((n) => n.renewalRelated)?.days ?? period(hits.join(" "), "(?:notice|notif)")?.value;
      if (notice && notice >= 60) return { level: "high", headline: `Renews automatically unless notice is given ${notice} days before the end.`, detail: "A long notice window is easy to miss and locks in another term. Put the date in the calendar now, and ask for a reminder from the vendor.", clock: { label: "Notice to stop renewal", value: `${notice} days before the end` } };
      if (notice) return { level: "med", headline: `Renews automatically unless notice is given ${notice} days before the end.`, detail: "Diarise the notice date. Ask that the vendor sends a written reminder before it.", clock: { label: "Notice to stop renewal", value: `${notice} days before the end` } };
      return { level: "high", headline: "Renews automatically, and the notice period was not found.", detail: "Without a clear notice date the contract can renew without anyone deciding to renew it." };
    },
    ask: "Can automatic renewal become renewal by agreement, or can notice be shortened to 30 days with a written reminder from the vendor beforehand?",
  },
  {
    id: "term-cause", group: GROUPS[1], topic: "Termination for cause and cure period", find: /(terminat\w*)[^.]{0,120}(material breach|breach)|cure (?:period|the breach)|(?:fails?|failure) to cure/i,
    absent: { level: "med", headline: "No right to terminate for breach was found.", detail: "Your organization would have to rely on general law to leave over a serious failure." },
    assess: ({ hits }) => {
      const p = period(hits.join(" "), "(?:cure|remed|within)");
      return { level: "ok", headline: p ? `A right to terminate for breach, with a ${p.value}-${p.unit.replace(/s$/, "")} cure period.` : "A right to terminate for material breach is present.", detail: "Check it works both ways, and that repeated breaches, loss of required licences or a security breach allow termination without a cure period.", clock: p ? { label: "Cure period", value: `${p.value} ${p.unit}` } : null };
    },
    ask: "Can your organization terminate at once for a security or privacy breach, and is the cure period the same for both sides?",
  },
  {
    id: "term-convenience", group: GROUPS[1], topic: "Termination for convenience", find: /terminat\w*[^.]{0,40}for convenience|for any (?:reason|or no reason)[^.]{0,60}terminat|terminat\w*[^.]{0,60}without cause/i,
    absent: { level: "med", headline: "Your organization cannot end the agreement early without a reason.", detail: "Without termination for convenience, your organization pays to the end of the term even if it no longer needs the service." },
    assess: ({ hits, text }) => {
      const vendorOnly = /(provider|vendor|supplier|licensor|microsoft)[^.]{0,60}may terminate[^.]{0,60}(convenience|without cause)/i.test(text) && !/(customer|org|licensee)[^.]{0,60}may terminate[^.]{0,60}(convenience|without cause)/i.test(text);
      const refund = /(refund|pro[- ]?rat)/i.test(hits.join(" "));
      if (vendorOnly) return { level: "high", headline: "Only the vendor can terminate for convenience.", detail: "Your organization could lose a service it depends on at short notice and stay bound itself. Ask for the right to be mutual, with a long notice period and a refund of prepaid fees." };
      return { level: "ok", headline: "Termination for convenience is allowed.", detail: refund ? "A refund or pro-rata credit is mentioned." : "Check whether prepaid fees are refunded and how much notice is needed." };
    },
    ask: "Can your organization end the agreement, or reduce quantities, for convenience, with a pro-rata refund of prepaid fees?",
  },
  {
    id: "exit", group: GROUPS[1], topic: "Transition help and return of data on exit", find: /(transition|exit)\s+(assistance|services|period|plan)|return (?:of )?(?:all )?(?:customer )?data|(?:delete|destroy)[^.]{0,40}(?:customer data|data)[^.]{0,40}(?:terminat|expir)|data (?:return|retrieval|export)/i,
    absent: { level: "med", headline: "Nothing was found on help leaving, or on getting data back.", detail: "If the service ends, your organization needs a fixed period to export its data in a usable format and have the rest deleted, with proof." },
    assess: ({ hits }) => {
      const p = period(hits.join(" "), "(?:within|for|period of|following)");
      return { level: "ok", headline: "Exit help or return of data is addressed.", detail: "Check the format of the export, how long data stays available, and that deletion is certified in writing.", clock: p ? { label: "Exit or data return window", value: `${p.value} ${p.unit}` } : null };
    },
    ask: "How long after the end can your organization export its data, in what format and at what cost, and will deletion be certified?",
  },
  {
    id: "survival", group: GROUPS[1], topic: "Terms that survive the end", find: /surviv/i,
    absent: { level: "low", headline: "No survival clause was found.", detail: "Confidentiality, data protection, indemnity and payment duties should be stated to continue after the agreement ends." },
    assess: () => ({ level: "ok", headline: "A survival clause is present.", detail: "Check that confidentiality, data protection, indemnity and audit rights are on the list." }),
    ask: "Do confidentiality, data protection, indemnity and audit rights survive termination?",
  },

  // ---- Data, privacy and compliance
  {
    id: "hipaa", group: GROUPS[2], topic: "HIPAA business associate agreement", find: /business associate|\bBAA\b|protected health information|\bHIPAA\b|\bPHI\b/i,
    absent: { level: "high", headline: "No HIPAA business associate terms were found.", detail: "If this vendor will see, store or process member data, HIPAA requires a business associate agreement before it does. If it will not touch protected health information, record that decision." },
    assess: ({ hits }) => /business associate agreement|\bBAA\b/i.test(hits.join(" ")) ? { level: "ok", headline: "A business associate agreement is named.", detail: "Check it is signed, that it covers every service, and that it sits above the main agreement if they conflict." } : { level: "med", headline: "PHI or HIPAA is mentioned, but a business associate agreement is not named.", detail: "Confirm a BAA exists as a separate signed document, and that this agreement points to it." },
    ask: "Is a BAA signed for every service that touches PHI, and does it take priority over the main agreement?",
  },
  {
    id: "breach", group: GROUPS[2], topic: "Breach notification", find: /(notif|notice|report)[^.]{0,100}(security (?:incident|breach)|data breach|breach of security|unauthori[sz]ed (?:access|disclosure|use))|(security incident|data breach)[^.]{0,100}(notif|notice|report)/i,
    absent: { level: "high", headline: "No duty to tell your organization about a security incident was found.", detail: "Your organization has its own deadlines to notify members and regulators, and it can only meet them if the vendor tells it quickly." },
    assess: ({ hits }) => {
      const p = period(hits.join(" "), "(?:within|no later than|not later than)");
      if (!p) return { level: "med", headline: "The vendor must notify your organization of incidents, but no time limit was found.", detail: "'Without undue delay' is not a deadline. Ask for a fixed number of hours." };
      const hrs = p.unit === "hours" ? p.value : p.unit === "days" ? p.value * 24 : p.value * 720;
      return { level: hrs <= 72 ? "ok" : hrs <= 240 ? "med" : "high", headline: `Incidents must be reported within ${p.value} ${p.unit}.`, detail: hrs <= 72 ? "That is within the window most health insurers require." : "That is long compared with the 72 hours many regulators and health plans expect. Ask for 72 hours or less.", clock: { label: "Breach notice", value: `${p.value} ${p.unit}` } };
    },
    ask: "Can the vendor commit to telling your organization about a suspected security incident within 72 hours, with details and ongoing updates?",
  },
  {
    id: "security", group: GROUPS[2], topic: "Security standards and certifications", find: /SOC\s?[12]|ISO\/?IEC?\s?27001|ISO 27001|HITRUST|NIST|security (?:controls|program|standards|requirements)|penetration test|encrypt/i,
    absent: { level: "med", headline: "No security standard or certification was named.", detail: "A vendor that holds member data should commit to a named standard (for example SOC 2 Type II, ISO 27001 or HITRUST) and to encryption of data at rest and in transit." },
    assess: ({ hits }) => ({ level: "ok", headline: `Security commitments are stated${/SOC\s?2/i.test(hits.join(" ")) ? " (SOC 2)" : /HITRUST/i.test(hits.join(" ")) ? " (HITRUST)" : /27001/.test(hits.join(" ")) ? " (ISO 27001)" : ""}.`, detail: "Check the commitment is a duty to keep the certification, and to share the report each year." }),
    ask: "Will the vendor keep a current SOC 2 Type II (or equivalent) and share the report each year, and encrypt PHI at rest and in transit?",
  },
  {
    id: "audit", group: GROUPS[2], topic: "Audit and inspection rights", find: /\baudit(?:s|ing)?\b[^.]{0,100}(right|access|inspect|records|books)|(?:right|access)[^.]{0,60}\baudit\b|inspect(?:ion)? (?:of )?(?:records|facilities|books)/i,
    absent: { level: "med", headline: "No right for your organization or its regulators to audit the vendor was found.", detail: "Insurers are examined by regulators, who can ask for evidence about vendors that handle member data or perform insured functions." },
    assess: () => ({ level: "ok", headline: "Audit or inspection rights are present.", detail: "Check they extend to regulators, cover subcontractors, and are not limited to once a year with long notice." }),
    ask: "Can your organization and its regulators audit the vendor and its subcontractors, and is cooperation with regulator requests required?",
  },
  {
    id: "subprocessors", group: GROUPS[2], topic: "Subcontractors and where data is held", find: /sub-?contract|sub-?processor|offshore|outside the united states|data (?:residency|location|center)|stored (?:in|within)/i,
    absent: { level: "med", headline: "Nothing was found on subcontractors or where data is held.", detail: "Your organization should know who else touches member data and in which country it sits." },
    assess: ({ hits }) => /(united states|u\.s\.|\bUS\b|within the us)/i.test(hits.join(" ")) ? { level: "ok", headline: "Data location or subcontracting is addressed, including the United States.", detail: "Check that subcontractors are bound by the same terms and that moving data abroad needs your organization's consent." } : { level: "low", headline: "Subcontracting or data location is mentioned, without a clear United States limit.", detail: "Ask that data stays in the United States and that new subcontractors need prior written notice." },
    ask: "Is member data kept in the United States, are subcontractors bound by the same duties, and is notice given before a new one is added?",
  },
  {
    id: "gov-programs", group: GROUPS[2], topic: "Medicare, Medicaid and regulator flow-down terms", find: /medicare|medicaid|\bCMS\b|flow-?down|downstream|first[- ]tier|regulator|department of insurance|books and records/i,
    absent: { level: "info", headline: "No government-program or regulator terms were found.", detail: "If this service supports a Medicare Advantage, Medicaid or federal programme, the contract normally has to carry the programme's required terms. If it does not, nothing is needed." },
    assess: () => ({ level: "ok", headline: "Regulator or government-programme terms are mentioned.", detail: "Check they are the full set the programme requires and not only a general reference." }),
    ask: "Does this service support a government programme, and if so are the required flow-down terms included?",
  },
  {
    id: "confidentiality", group: GROUPS[2], topic: "Confidentiality", find: /confidential(?:ity| information)/i,
    absent: { level: "med", headline: "No confidentiality clause was found.", detail: "Information shared under the agreement is not protected by contract." },
    assess: ({ hits }) => {
      const years = hits.join(" ").match(new RegExp(`${NUM}\\s*(?:\\(\\d+\\)\\s*)?years?`, "i"));
      const y = years ? numberOf(years[1]) : null;
      return { level: y && y < 3 ? "low" : "ok", headline: y ? `Confidentiality applies, for about ${y} years after the end.` : "A confidentiality clause is present.", detail: y && y < 3 ? "A short tail is risky for member and strategy information: ask that it lasts as long as the information stays confidential, and for ever for PHI." : "Check that it is mutual and that PHI and trade secrets are protected for as long as they stay confidential.", clock: y ? { label: "Confidentiality after the end", value: `${y} years` } : null };
    },
    ask: "Is confidentiality mutual and does it last as long as the information stays confidential?",
  },

  // ---- Money and service
  {
    id: "unilateral", group: GROUPS[3], topic: "Vendor changing the terms or prices on its own", find: /(?:may|reserves? the right to|can)\s+(?:modify|change|update|amend|revise)[^.]{0,100}(?:terms|agreement|policies|pricing|fees|prices|service)|(?:terms|policies)[^.]{0,60}(?:posted|available) (?:at|on)[^.]{0,40}(?:website|url|portal)|incorporated by reference[^.]{0,40}(?:url|website|online)/i,
    absent: { level: "ok", headline: "No right for the vendor to change terms or prices on its own was found.", detail: "Changes should need a signed amendment." },
    assess: () => ({ level: "high", headline: "The vendor may change terms, prices or linked online policies without your organization's signature.", detail: "Terms that can move after signing are not terms. Ask that changes need written agreement, or at least 90 days' notice with a right to leave without penalty." }),
    ask: "Can changes to terms, prices and online policies only take effect by signed amendment, or with notice and a right to terminate if they harm your organization?",
  },
  {
    id: "escalator", group: GROUPS[3], topic: "Price increases", find: /(?:price|fee|rate)s?[^.]{0,60}(?:increase|escalat|adjust|uplift)|annual (?:increase|uplift)|CPI|consumer price index/i,
    absent: { level: "med", headline: "No limit on price increases was found.", detail: "Without a cap, renewal prices are whatever the vendor proposes. Ask for price protection for the whole term and a cap on increases at renewal." },
    assess: ({ hits, facts }) => {
      const cap = (facts.percentages || []).find((p) => p.kind === "increase-cap") ?? null;
      const pct = (cap?.value ?? Number((hits.join(" ").match(/(\d{1,2}(?:\.\d+)?)\s?%/) || [])[1])) || null;
      if (pct && pct > 5) return { level: "med", headline: `Price increases of up to ${pct}% are allowed.`, detail: "Compare with inflation and with the discount you are getting. An uncapped or high escalator erodes any savings you negotiate.", clock: { label: "Price increase", value: `${pct}%` } };
      if (pct) return { level: "ok", headline: `Price increases are limited to ${pct}%.`, detail: "Check whether the cap applies every year and at renewal.", clock: { label: "Price increase", value: `${pct}%` } };
      return { level: "med", headline: "Price increases are mentioned, without a clear cap.", detail: "Ask for a fixed percentage cap or a link to an index." };
    },
    ask: "What is the cap on price increases per year and at renewal, and are prices fixed for the initial term?",
  },
  {
    id: "payment", group: GROUPS[3], topic: "Payment terms, late fees and disputed invoices", find: /(?:net|payable within|due within|invoices?[^.]{0,60}(?:paid|due))\s*\(?\d|late (?:fee|charge|payment)|interest (?:at|of)[^.]{0,30}%|dispute[^.]{0,40}invoice|withh?old(?:ing)? (?:payment|disputed)/i,
    absent: { level: "low", headline: "No payment terms were found.", detail: "State when invoices are due, that disputed amounts can be withheld, and that late fees are capped." },
    assess: ({ hits, text }) => {
      const p = period(hits.join(" "), "(?:net|within|due)") || (hits.join(" ").match(/net\s*(\d{2,3})/i) ? { value: Number(hits.join(" ").match(/net\s*(\d{2,3})/i)[1]), unit: "days" } : null);
      const dispute = /dispute[^.]{0,80}(?:withh?old|good faith)|withh?old[^.]{0,40}disputed/i.test(text);
      return { level: p && p.value < 30 ? "low" : "ok", headline: `${p ? `Invoices are due within ${p.value} ${p.unit}` : "Payment terms are stated"}${dispute ? ", and disputed amounts can be withheld" : ""}.`, detail: `${p && p.value < 30 ? "Under 30 days is short for an insurer's approval cycle. " : ""}${dispute ? "" : "No right to withhold disputed amounts was found. "}Check late fees and interest.`, clock: p ? { label: "Payment due", value: `${p.value} ${p.unit}` } : null };
    },
    ask: "Can your organization pay in 45 to 60 days, withhold a disputed amount in good faith, and is any late fee capped?",
  },
  {
    id: "sla", group: GROUPS[3], topic: "Service levels and credits", find: /service level|\bSLA\b|uptime|availability|service credit|response time/i,
    absent: { level: "med", headline: "No service levels were found.", detail: "Without a stated service level, your organization cannot claim a credit or leave for poor performance." },
    assess: ({ hits, text }) => {
      const pctm = hits.join(" ").match(/(\d{2,3}(?:\.\d+)?)\s?%/);
      const sole = /sole and exclusive remed/i.test(text);
      const credit = /(service )?credits?/i.test(hits.join(" "));
      return { level: sole ? "med" : credit ? "ok" : "low", headline: `A service level is stated${pctm ? ` (${pctm[1]}% availability)` : ""}${credit ? ", with service credits" : ", without credits"}${sole ? ", and credits are the only remedy" : ""}.`, detail: sole ? "If credits are the sole remedy, a long outage still only earns a small credit. Ask for the right to terminate after repeated or serious failures." : "Check how it is measured, what is excluded, and what happens after repeated misses.", clock: pctm ? { label: "Availability promised", value: `${pctm[1]}%` } : null };
    },
    ask: "What availability is promised, how is a credit earned, and can your organization terminate after repeated or long failures?",
  },
  {
    id: "warranty", group: GROUPS[3], topic: "Warranties and disclaimers", find: /warrant(?:y|ies|s)|as[- ]is|disclaim/i,
    absent: { level: "med", headline: "No warranties were found.", detail: "Your organization should receive at least a promise that the service works as described and is provided with reasonable care and skill." },
    assess: ({ hits }) => /as[- ]is/i.test(hits.join(" ")) ? { level: "med", headline: "The service is provided 'as is', or warranties are disclaimed.", detail: "A broad disclaimer leaves your organization with little remedy. Ask for a warranty of conformity to documentation, compliance with law and no malicious code." } : { level: "ok", headline: "Warranties are stated.", detail: "Check they cover conformity to documentation, compliance with law and no malicious code, and for how long." },
    ask: "Will the vendor warrant conformity to its documentation, compliance with law, and no malicious code?",
  },
  {
    id: "ip-data", group: GROUPS[3], topic: "Ownership of your organization's data and of work product", find: /(?:customer|your|client) data[^.]{0,80}(?:own|property|belongs|title)|ownership of|work product|intellectual property rights?|(?:grants?|license)[^.]{0,40}(?:non-?exclusive|perpetual)/i,
    absent: { level: "med", headline: "Ownership of data and work product was not addressed.", detail: "State that your organization owns its data and anything made for it, and that the vendor may use data only to provide the service." },
    assess: ({ hits }) => /(?:use|aggregate|anonymi[sz]e|de-?identif)[^.]{0,80}(?:data|information)[^.]{0,60}(?:improve|analytics|product|any purpose|marketing)/i.test(hits.join(" ")) ? { level: "high", headline: "The vendor may use your own data for its own purposes.", detail: "Using member data, even de-identified, for the vendor's products or analytics needs a deliberate decision and, for PHI, a clear HIPAA basis." } : { level: "ok", headline: "Ownership or licensing of data and work product is addressed.", detail: "Check that your organization owns its data and that the vendor's use is limited to providing the service." },
    ask: "Does your organization own its data and any work made for it, and is the vendor barred from using it for anything but the service?",
  },
  {
    id: "commitment", group: GROUPS[3], topic: "Minimums, exclusivity and take-or-pay", find: /minimum (?:commitment|purchase|spend|quantity|volume)|take[- ]or[- ]pay|exclusiv(?:e|ity)|most favou?red|reduction[^.]{0,40}(?:not|may not|cannot)|no (?:reduction|decrease)/i,
    absent: { level: "info", headline: "No minimum commitment, exclusivity or reduction limit was found.", detail: "Confirm you can reduce quantities at renewal." },
    assess: ({ hits }) => /exclusiv/i.test(hits.join(" ")) ? { level: "high", headline: "An exclusivity commitment was found.", detail: "Exclusivity limits your organization's choice of other vendors. Make sure it is narrow, time-limited and paid for with a better price." } : { level: "med", headline: "A minimum commitment or limit on reducing quantities was found.", detail: "Check what happens if your organization needs fewer licences: ask for annual true-down rights." },
    ask: "Can your organization reduce quantities at each anniversary without penalty, and is any exclusivity removed?",
  },

  // ---- Disputes and boilerplate
  {
    id: "governing-law", group: GROUPS[4], topic: "Governing law and venue", find: /governed by|governing law|laws of the (?:state|commonwealth)|jurisdiction|venue|exclusive (?:jurisdiction|courts?)/i,
    absent: { level: "med", headline: "No governing law was found.", detail: "Without one, a dispute starts with an argument about which law applies." },
    assess: ({ hits }) => {
      const j = hits.join(" ").match(/laws? of (?:the )?(?:[Ss]tate of |[Cc]ommonwealth of )?([A-Z][A-Za-z ]{2,24}?)(?:[,.;]| without| and| excluding)/);
      const law = j ? j[1].trim() : null;
      return { level: "low", headline: law ? `Governed by the law of ${law}. Check that this law, and the courts named, are acceptable.` : "A governing law or venue clause is present; the state was not clear.", detail: "Check that the courts named are convenient and that your organization is not giving up a right to sue where it operates.", clock: law ? { label: "Governing law", value: law } : null };
    },
    ask: "Is the governing law and venue acceptable to your organization, and is it the same for the BAA?",
  },
  {
    id: "arbitration", group: GROUPS[4], topic: "Arbitration, jury and class action waivers", find: /arbitrat|waive[^.]{0,40}jury|jury (?:trial )?waiver|class action/i,
    absent: { level: "ok", headline: "No arbitration or waiver of jury trial was found.", detail: "Disputes would go to the courts named in the governing law clause." },
    assess: ({ hits }) => ({ level: "med", headline: "Disputes go to arbitration, or court rights are waived.", detail: /binding/i.test(hits.join(" ")) ? "Binding arbitration is private and hard to appeal. Make sure it excludes injunctions to protect data and confidentiality." : "Check the rules, the place and who pays.", }),
    ask: "Does arbitration still allow your organization to ask a court for an injunction to protect data and confidential information?",
  },
  {
    id: "assignment", group: GROUPS[4], topic: "Assignment and change of control", find: /assign(?:ment|s|ed)?\b[^.]{0,100}(?:consent|without|permitted|successor)|change of control|merger|acqui(?:re|sition)/i,
    absent: { level: "low", headline: "No assignment or change-of-control clause was found.", detail: "Your organization should be told, and be able to leave, if the vendor is bought or passes the contract to another company." },
    assess: ({ hits }) => /(?:either party|customer|org)[^.]{0,60}(?:may not|shall not|cannot) assign[^.]{0,80}(?:without|consent)/i.test(hits.join(" ")) && !/(provider|vendor|supplier|licensor|microsoft)[^.]{0,40}(?:may|can) assign[^.]{0,60}(?:without|any)/i.test(hits.join(" ")) ? { level: "ok", headline: "Neither side may assign without consent.", detail: "Check that your organization can leave if the vendor is acquired." } : { level: "med", headline: "The vendor may be able to assign the agreement without your organization's consent.", detail: "A change of owner can change who holds your organization's data. Ask for notice, consent for competitors, and a right to terminate." },
    ask: "Does your organization get notice of, and a right to leave after, a sale or assignment of the vendor?",
  },
  {
    id: "force-majeure", group: GROUPS[4], topic: "Force majeure", find: /force majeure|act of god|beyond (?:its|their|the) reasonable control/i,
    absent: { level: "low", headline: "No force majeure clause was found.", detail: "Neither side has a stated excuse for events outside its control, and no stated limit on how long an excuse can last." },
    assess: ({ hits }) => /(cyber|ransomware|attack|labou?r|strike|supplier|subcontractor|failure of (?:third|internet))/i.test(hits.join(" ")) ? { level: "med", headline: "Force majeure appears to excuse cyber events, labour disputes or supplier failures.", detail: "Those are risks a vendor is paid to manage. Ask that cyber incidents and subcontractor failure are not excuses, and that your organization can terminate after 30 days." } : { level: "ok", headline: "A force majeure clause is present.", detail: "Check there is a right to terminate if it continues for 30 days or more, and that payment duties stop." },
    ask: "Do cyber attacks and subcontractor failures count as force majeure, and can your organization leave if it lasts 30 days?",
  },
  {
    id: "precedence", group: GROUPS[4], topic: "Order of precedence and entire agreement", find: /order of precedence|conflict between|in the event of (?:a )?(?:conflict|inconsistency)|entire agreement|supersede/i,
    absent: { level: "low", headline: "No order of precedence was found.", detail: "With several documents (order form, BAA, online terms) it must be clear which one wins when they disagree." },
    assess: () => ({ level: "ok", headline: "An order of precedence or entire-agreement clause is present.", detail: "Check that the BAA and your organization's security requirements rank above the vendor's standard terms." }),
    ask: "Which document wins on a conflict, and do the BAA and your organization's security terms rank above the vendor's standard terms?",
  },
  {
    id: "publicity", group: GROUPS[4], topic: "Publicity and use of your organization's name", find: /publicity|press release|(?:use|reference)[^.]{0,40}(?:name|logo|trademark)[^.]{0,60}(?:customer|marketing|reference)/i,
    absent: { level: "ok", headline: "No publicity clause was found.", detail: "Nothing in the wording lets the vendor name your organization as a customer." },
    assess: ({ hits }) => /(?:without|prior)[^.]{0,40}(?:written )?(?:consent|approval)/i.test(hits.join(" ")) ? { level: "ok", headline: "Publicity needs your organization's written consent.", detail: "No change needed." } : { level: "low", headline: "The vendor may use your organization's name or logo.", detail: "Ask that this needs prior written consent." },
    ask: "Can the vendor only use your organization's name or logo with prior written consent?",
  },
];

/** The legal read of one document: a result per topic, counts, the clocks found, and what to ask. */
export function legalReview(text, { facts = {} } = {}) {
  const sentences = splitSentences(text);
  const out = [];
  for (const t of TOPICS) {
    const hits = [];
    for (const s of sentences) {
      if (t.find.test(s) && !hits.includes(clip(s))) hits.push(clip(s));
      if (hits.length >= 4) break;
    }
    const r = hits.length ? t.assess({ hits, text, facts, sentences }) : { ...t.absent };
    out.push({ id: t.id, group: t.group, topic: t.topic, present: hits.length > 0, level: r.level, headline: r.headline, detail: r.detail || "", evidence: hits.slice(0, 3), clock: r.clock || null, ask: ["ok", "info"].includes(r.level) ? "" : t.ask });
  }
  const order = { high: 0, med: 1, low: 2, info: 3, ok: 4 };
  const counts = { high: 0, med: 0, low: 0, ok: 0, info: 0 };
  out.forEach((x) => counts[x.level]++);
  return {
    topics: out, counts, order,
    clocks: out.filter((x) => x.clock).map((x) => ({ topic: x.topic, ...x.clock })),
    asks: out.filter((x) => x.ask).sort((a, b) => order[a.level] - order[b.level]).map((x) => ({ level: x.level, topic: x.topic, ask: x.ask })),
    words: text.split(/\s+/).filter(Boolean).length,
  };
}

/* -----------------------------------------------------------------------------
 * Dates: the term, the notice deadline, the next term, and every other dated sentence, for the timeline.
 * -------------------------------------------------------------------------- */
const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
const DATE_RE = new RegExp(`(?:${MONTHS})[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}/\\d{4}`, "gi");
const asDate = (s) => { const d = new Date(String(s).replace(/(\d)(st|nd|rd|th)/i, "$1")); return Number.isNaN(d.getTime()) ? null : d; };
const addMonths = (d, n) => { const r = new Date(d); r.setMonth(r.getMonth() + n); return r; };
const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** How long each renewal term lasts if the contract renews: "successive one-year terms", else a year. */
export function renewalTermMonths(text) {
  const m = text.match(new RegExp(`renew[^.]{0,120}?(?:successive|additional|subsequent|further)?\\s*(?:renewal )?(?:terms?|periods?)? ?(?:of )?${NUM}[ -](?:\\(\\d+\\)\\s*)?(year|month)s?`, "i"));
  const n = m ? numberOf(m[1]) : null;
  return n ? (/year/i.test(m[2]) ? n * 12 : n) : 12;
}

/** Dates named in the document with the words that lead up to each, except the ones already shown as the term. */
export function datedMilestones(text, skip = [], limit = 14) {
  const seen = new Set(skip.filter(Boolean).map((d) => day(d).getTime()));
  const out = [];
  for (const s of splitSentences(text)) {
    let prevEnd = 0;
    for (const m of s.matchAll(DATE_RE)) {
      const from = prevEnd;
      prevEnd = m.index + m[0].length;
      const d = asDate(m[0]);
      if (!d) continue;
      const t = day(d).getTime();
      if (seen.has(t) || d.getFullYear() < 2000 || d.getFullYear() > 2100) continue;
      seen.add(t);
      const lead = s.slice(Math.max(from, m.index - 70), m.index).replace(/^[\s,;:()-]*(?:and|or)?\s+/i, "").replace(/\s+/g, " ").trim().split(" ").slice(-7).join(" ");
      out.push({ date: day(d), label: clip(lead.replace(/[:(,-]+$/, "").trim() || "Date named", 48), sentence: clip(s) });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/**
 * Gantt rows for one document, from what the analysis extracted. `today` is a parameter so the result can be tested.
 * Returns { rows, notes }: notes explain what could not be drawn.
 */
export function documentTimeline(analysis, text, today = new Date()) {
  const f = analysis.facts || {};
  const notes = [];
  const eff = f.effectiveDate?.value ? day(f.effectiveDate.value) : null;
  let end = f.expirationDate?.value ? day(f.expirationDate.value) : null;
  const term = f.termMonths?.value ?? null;
  let derived = false;
  if (!end && eff && term) { end = addMonths(eff, term); derived = true; }
  let start = eff;
  if (!start && end && term) { start = addMonths(end, -term); notes.push(`The start date is not written; it is counted back ${term} months from the end date.`); }
  const renewal = f.renewalDate?.value ? day(f.renewalDate.value) : null;
  const noticeDays = (f.notices || []).find((n) => n.renewalRelated)?.days ?? null;
  const auto = Boolean(f.autoRenew);
  const rows = [];

  if (end) {
    if (derived) notes.push(`The end date is not written; it is worked out as the start date plus ${term} months.`);
    const late = end.getTime() < day(today).getTime();
    rows.push({
      label: "Initial term", sub: start ? "start to end date" : "start date not stated",
      bars: [{ from: start ?? (late ? addMonths(end, -12) : day(today)), to: end, kind: late ? "term-risk" : "term", label: late ? "Past its end date" : "In force", text: "Initial term" }],
      marks: [...(eff ? [{ date: eff, kind: "milestone", label: "" }] : []), { date: end, kind: "expiry", label: derived ? "Ends (worked out)" : "Ends" }],
    });
    if (noticeDays) {
      const nd = new Date(end.getTime() - noticeDays * DAY);
      rows.push({ label: "Notice window", sub: `${noticeDays} days before the end`, bars: [{ from: nd, to: end, kind: "notice", label: `${noticeDays} days`, text: "Notice window" }], marks: [{ date: nd, kind: "deadline", label: auto ? "Last day to stop renewal" : "Notice due" }] });
    } else if (auto) notes.push("The agreement renews automatically but no notice period was found, so the last day to stop renewal cannot be drawn.");
    if (auto) {
      const m = renewalTermMonths(text);
      rows.push({ label: "If it renews", sub: `next ${m}-month term`, bars: [{ from: end, to: addMonths(end, m), kind: "projected", label: `Renewed for ${m} months`, text: "Next term if not stopped" }] });
    }
  } else notes.push("No end date could be worked out, so the term bar is not drawn. Add the start date and term, or paste the clause that gives the end date.");
  if (renewal && (!end || Math.abs(renewal - end) > DAY)) rows.push({ label: "Renewal date", marks: [{ date: renewal, kind: "renewal", label: "Renews" }] });

  const others = datedMilestones(text, [eff, end, renewal, end && noticeDays ? new Date(end.getTime() - noticeDays * DAY) : null]);
  if (others.length) rows.push({ group: "Other dates named in the document" }, ...others.map((o) => ({ label: o.label, sub: o.sentence.slice(0, 60), marks: [{ date: o.date, kind: "milestone", label: "" }] })));
  return { rows, notes, end, start, noticeDays };
}
