// Workflows for the Sensitivity labels box on the migration topology: how a person labels content by hand, and what happens when they are restricted.
// They are drawn on the generated diagram, so each step only names boxes and lines that already exist in it (missing ones are skipped by the page).
// Behaviour follows Microsoft's documentation for sensitivity labels in Fabric and Power BI (Purview Information Protection), checked 2026-12-03.

const OPEN = { t: "Open the item's settings", n: ["en-users", "c-pbi", "p-report", "p-model"], e: [], where: "Power BI service", who: "Author with Edit permission", time: "" };

export const LABEL_NODE = { "pv-labels": "lbl-apply" };

export const LABEL_RUNS = [
  {
    id: "lbl-apply", name: "Manual label applied by a person", kind: "Labeling: allowed", tone: "good",
    summary: "What happens when someone who is allowed to label sets a sensitivity label by hand on a report, dashboard, semantic model or dataflow (or a .pbix in Desktop). The label is a clear-text tag from Purview Information Protection. In the service it does not change who can open the item; it follows the data out of Power BI and feeds policy and reporting.",
    steps: [
      { ...OPEN, d: "Report or dashboard: More options, Settings, Sensitivity label. Semantic model or dataflow: Settings, expand Sensitivity label. In Desktop it is the Sensitivity button on the toolbar. The person needs a Power BI Pro or Premium Per User licence and Create and Edit permission on the item (a Free licence only works in My workspace)." },
      { t: "Entra decides who may label", n: ["en-groups", "en-ca", "pv-labels"], e: [], where: "Fabric tenant settings, Entra ID", who: "Security groups", time: "",
        d: "The tenant setting 'Allow users to apply sensitivity labels for content' is on, for the whole organisation or for specific security groups (minus any excluded group). Only people it covers get the Sensitivity label control. Conditional Access and MFA apply to the sign-in as for any Power BI use." },
      { t: "Pick a label", n: ["pv-labels", "c-pbi"], e: ["pv-fab"], where: "Purview Information Protection", who: "Label policy", time: "",
        d: "The menu lists the labels the label policy publishes to this person. Parent labels, Do Not Forward, user-defined-permission and HYOK labels cannot be applied. A default label policy may already have filled one in for unlabeled content." },
      { t: "Label saved on the item", n: ["p-report", "p-model", "p-dash"], e: [], where: "Power BI service", who: "Author", time: "immediate",
        d: "The change applies as soon as it is chosen and is stored with the item. In the service the label does not decide who can open it: access is still decided by Power BI permissions. The label's encryption only applies when the data leaves." },
      { t: "Label flows downstream", n: ["p-model", "p-report", "p-dash", "g-df1"], e: ["model-report"], where: "Power BI service", who: "Automatic", time: "",
        d: "A label on a semantic model or report trickles down to content built from it (downstream inheritance), and a new report or dashboard inherits its parent's label on creation. If a label cannot be applied there, Power BI still creates the item." },
      { t: "Label leaves with the data", n: ["c-teams", "c-subs", "pv-labels"], e: ["pv-cons"], where: "Excel, PowerPoint, PDF, .pbix, Teams, SharePoint", who: "Viewer", time: "",
        d: "Export to Excel, PowerPoint (as image) or PDF, Analyze in Excel and Download to .pbix put the label, and its encryption if it has any, on the file. Embedded views in Teams and SharePoint show the label. The person who exports gets the rights the label grants, not owner rights." },
      { t: "Policies and coverage react", n: ["pv-dlp", "pv-hub"], e: [], where: "Purview", who: "Compliance", time: "",
        d: "Data loss prevention policies for Fabric and Power BI watch the same items for sensitive data, and the Purview hub and the OneLake catalog Govern report count labeled against unlabeled items." },
      { t: "Recorded", n: ["pv-audit", "pm"], e: ["pm-fab"], where: "Audit log, Platform Manager", who: "", time: "minutes",
        d: "Applying, changing and removing a label is written to the Power BI activity log and the unified audit log, with the label. Platform Manager reads the Power BI activity feed read only, so it is where to count who labels what and how often." },
    ],
  },
  {
    id: "lbl-off", name: "Restricted: label control not offered", kind: "Labeling: person not covered", tone: "bad",
    summary: "The person tries to label something and the control is simply not there. It is the most common restriction: it comes from a tenant setting, licensing, permission or account type, and it leaves unlabeled content behind rather than an error.",
    steps: [
      { ...OPEN, d: "Same place as for anyone else: the item's Settings, or the Sensitivity button in Desktop." },
      { t: "Eligibility check fails", n: ["en-groups", "pv-labels"], e: [], where: "Fabric tenant setting, Entra ID, licensing", who: "Policy", time: "", bad: true,
        d: "Any one of these removes the control: the tenant setting is off, does not cover them, or lists them in its excluded group; no Pro or Premium Per User licence; no Create and Edit permission on the item; a guest (B2B) account, because information protection does not support B2B or multi-tenant use; in Desktop, no labels published to them or a Desktop version older than December 2020." },
      { t: "The label control is missing", n: ["c-pbi", "p-report"], e: [], where: "Power BI service", who: "Author", time: "", bad: true,
        d: "The Sensitivity label section or button is not shown, or the setting is unavailable. Nothing is changed, so no 'label applied' event exists: the only trace of the refusal is an item without a label." },
      { t: "The item stays as it was", n: ["p-report", "p-model"], e: [], where: "Power BI service", who: "", time: "",
        d: "It keeps whatever label it had, or none. If a default label policy exists it gives unlabeled content the default label; otherwise the item stays unlabeled and what is exported from it carries no label or protection." },
      { t: "The gap shows up in coverage", n: ["pv-hub", "pv-audit"], e: [], where: "Purview hub, OneLake catalog", who: "Administrator", time: "",
        d: "Unlabeled items appear in the label coverage views and never produce a label event. This is how an administrator finds what the restriction left behind." },
    ],
    fix: ["Check who the tenant setting covers and any excluded group (Fabric admin portal, Tenant settings, Information protection).", "Check the person has a Pro or Premium Per User licence and Create and Edit permission on the item.",
      "Confirm in Purview that the label policy is published to them (it decides what Desktop offers).", "Many unlabeled items: an administrator can label in bulk with the Set labels as admin API; a default label policy covers the rest.", "Guests and B2B accounts cannot be given the control: have a member label the item for them."],
  },
  {
    id: "lbl-locked", name: "Restricted: label already set and protected", kind: "Labeling: change blocked", tone: "bad",
    summary: "The item already carries a label with encryption (for example Highly Confidential) and someone tries to lower or remove it. Power BI only lets authorised people change it.",
    steps: [
      { ...OPEN, t: "Person tries to change or remove the label", d: "On an item that already has a protected label the person opens Settings, Sensitivity label, to pick a different label or none." },
      { t: "Usage rights are checked", n: ["pv-labels", "en-groups"], e: ["pv-fab"], where: "Purview Information Protection", who: "Label rights", time: "", bad: true,
        d: "Only the person who applied the label, or someone granted OWNER, EXPORT, or EDIT and EDITRIGHTSDATA on that label in Purview, may change or remove a label that has encryption settings." },
      { t: "The change is refused", n: ["c-pbi", "p-model"], e: [], where: "Power BI service", who: "Author", time: "", bad: true,
        d: "The Sensitivity label setting is unavailable. The label stays. The person is told to ask whoever applied it, or the Microsoft 365 security administrator, for the usage rights. Nothing is written as a label change." },
      { t: "Automatic labels are relaxed", n: ["p-model", "p-report", "pv-labels"], e: ["model-report"], where: "Power BI service", who: "Automatic", time: "",
        d: "Labels applied by inheritance from data sources or downstream inheritance have no issuing person, so any one of OWNER, EXPORT or EDIT is enough to change them. A tenant setting also lets workspace admins override automatically applied labels." },
      { t: "Nobody can change it", n: ["pv-audit", "pm"], e: ["pm-fab"], where: "Power BI admin APIs, audit log", who: "Power BI administrator", time: "", bad: true,
        d: "If no one holds the rights (for example the person who set the label has left), only a Power BI administrator can change or remove it, with the Set labels as admin and Remove labels as admin APIs. Those actions are audited. Platform Manager is read only and never changes labels." },
    ],
    fix: ["Ask the person who applied the label, or the Microsoft 365 security administrator, for OWNER, EXPORT or EDIT rights on the label in Purview.", "Where the person who set the label has left, use the administrator APIs to reset it.",
      "Consider the tenant setting that lets workspace admins override automatically applied labels, so inherited labels never lock an item."],
  },
  {
    id: "lbl-mandatory", name: "Restricted: a label is required first", kind: "Labeling: required by policy", tone: "warn",
    summary: "A mandatory label policy means content cannot be saved, published or created without a label. It turns labeling from an option into a step the person cannot skip, which is why the people who may label matter more.",
    steps: [
      { t: "Person saves, publishes or creates", n: ["c-desk", "c-pbi", "p-report"], e: [], where: "Power BI Desktop, Power BI service", who: "Author", time: "",
        d: "A mandatory label policy from Purview applies in Desktop and in the service." },
      { t: "The policy finds no label", n: ["pv-labels", "p-report"], e: [], where: "Purview label policy", who: "Policy", time: "", bad: true,
        d: "Power BI checks the item for a label. An unlabeled item cannot be saved or published until one is chosen. A default label policy can supply a label automatically instead of asking." },
      { t: "Person is asked to choose", n: ["en-users", "pv-labels", "c-pbi"], e: ["pv-fab"], where: "Power BI", who: "Author", time: "",
        d: "The prompt lists only the labels published to that person. Someone with no labels published to them, or outside the group allowed to label, cannot satisfy it, so the save or publish cannot complete until that is fixed." },
      { t: "Exception: parent labels", n: ["p-model", "p-report"], e: [], where: "Power BI service", who: "", time: "",
        d: "An item that carries a parent label (a label that has sublabels) escapes the mandatory policy, so nobody is asked for a meaningful label. Applying a sublabel fixes it." },
      { t: "Recorded", n: ["pv-audit", "pm"], e: ["pm-fab"], where: "Audit log, Platform Manager", who: "", time: "minutes",
        d: "When the person chooses, the label applied is written to the audit log like any other manual label." },
    ],
    fix: ["Make sure everyone the policy covers is also covered by the 'apply sensitivity labels' tenant setting and has the label published to them.", "Use a default label policy for content created outside the service (imports, API publishing).", "Find items with a parent label and move them to a sublabel."],
  },
  {
    id: "lbl-export", name: "Restricted: export stopped by the label", kind: "Labeling: export blocked", tone: "bad",
    summary: "A label also travels when people export. If the label cannot be applied to the file, the export is stopped rather than sent out unlabeled; paths that cannot carry a label are the other place to control.",
    steps: [
      { t: "Viewer exports", n: ["en-users", "c-pbi", "p-report"], e: [], where: "Power BI service", who: "Viewer", time: "",
        d: "Export to Excel, PowerPoint or PDF, Analyze in Excel, or Download to .pbix." },
      { t: "Label is applied to the file", n: ["pv-labels", "c-teams", "c-subs"], e: ["pv-cons"], where: "Supported export paths", who: "Power BI", time: "",
        d: "On a supported path the file gets the item's label and its encryption. The person gets the file's rights from the label, not owner rights. Downloading a .pbix whose report and model have different labels applies the more restrictive one." },
      { t: "Export fails when the label cannot be applied", n: ["pv-labels", "c-pbi"], e: [], where: "Power BI service", who: "Viewer", time: "", bad: true,
        d: "If the label was unpublished or deleted by the security administrator, the item carries a parent label, or there is a temporary problem, the export fails; the report's info box says 'Sensitivity label can't be loaded'. A deleted label also blocks download, and Analyze in Excel warns and gives an .odc file with no label." },
      { t: "Unsupported paths carry nothing", n: ["c-subs", "pv-dlp"], e: [], where: "CSV and other paths", who: "Viewer", time: "",
        d: "CSV and other unsupported export paths get no label and no protection. The Power BI administrator can block export from non-supported paths with a tenant setting." },
      { t: "Recorded", n: ["pv-audit", "pm"], e: ["pm-fab"], where: "Audit log, Platform Manager", who: "", time: "minutes",
        d: "The export is in the audit log with the item's label, so exports of highly labeled content can be counted and reviewed." },
    ],
    fix: ["Keep labels published: never unpublish or delete a label that is on items without moving them to another label first.", "Move items with a parent label to a sublabel.", "Block export from non-supported paths if unlabeled copies of labeled data are not acceptable."],
  },
];
