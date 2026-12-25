// Adds search metadata to the main static pages (canonical, Open Graph, Twitter, JSON-LD) and writes
// robots.txt, sitemap.xml and llms.txt for site-next/public. Safe to re-run: it rewrites its own marked blocks.
// Matte Hertz pages are generated separately by build-matte-hertz.mjs.
//   node scripts/build-seo.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORIGIN, ORG_ID, PERSON_ID, WEBSITE_ID, STORE_URL, organization, person, website, ld, graph } from './seo-entities.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'site-next', 'public');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const abs = (p) => (p.startsWith('http') ? p : `${ORIGIN}${p}`);

const FAQ = [
  ['What is Illy Robotic Instruments?',
    'Illy Robotic Instruments is a Microsoft solutions company. It designs, builds and publishes software for Microsoft 365 administration, vendor and licence contract management and AI governance, and builds IoT products such as the Echo Vue room-sensing system and the Matte Hertz wearables. It was founded by DeMarkus Wilson.'],
  ['Who is DeMarkus Wilson?',
    'DeMarkus Darnell Wilson is the founder and Chief Visionary Architect of Illy Robotic Instruments. He is a Buffalo-born Full Stack AI Engineer and Cloud Solutions Architect.'],
  ['What is Platform Manager SE Pro?',
    'Platform Manager SE Pro is a control plane for a Microsoft estate. It connects the APIs behind Microsoft 365, Power Platform, Fabric and Copilot, sweeps them on a schedule and answers questions about usage, licences, workflows and spend. It is featured on the Microsoft App Store.'],
  ['Which Microsoft products does Illy Robotic Instruments work with?',
    'Microsoft 365, Azure, Power Platform, Fabric, Purview, Graph, Copilot and Foundry. Illy Robotic Instruments is an official Microsoft partner.'],
  ['What IoT products does Illy Robotic Instruments make?',
    'Echo Vue is privacy-first smart environment sensing that reads anonymised occupancy from the WiFi a building already has, with no cameras. Matte Hertz is a line of fitted gear and IoT wearables built on ESP32, LoRa, Bluetooth and NFC, including AR glasses, a beacon, a ring and the Fidget Ray.'],
];

const PM_FAQ = [
  ['What is Platform Manager SE Pro?',
    'Platform Manager SE Pro is a control plane for a Microsoft estate. It connects the APIs behind Microsoft 365, Power Platform, Fabric and Copilot, sweeps them on a schedule and answers questions about usage, licences, workflows and spend.'],
  ['How is Platform Manager different from the Microsoft 365 admin center?',
    'The Microsoft 365 admin center is the baseline for tenant administration. Platform Manager adds one view across Microsoft 365, Power Platform, Fabric and Copilot, scheduled sweeps, and answers about licences and spend, with each managed tenant kept separate.'],
  ['Can Platform Manager show Power Platform, Fabric and Copilot as well as Microsoft 365?',
    'Yes. It connects the APIs for Microsoft 365, Power Platform, Fabric and Copilot in one place, so administrators see the whole environment from one view.'],
  ['Does Platform Manager change anything in my tenant?',
    'Platform Manager reads your environment by default. Write actions stay off until a system administrator with elevated permissions enables them.'],
  ['Can Platform Manager be installed and customised for my organisation?',
    'Yes. Illy Robotic Instruments installs and configures Platform Manager in your environment and builds custom enhancements for it. See Platform Manager installation and custom builds.'],
  ['Can Platform Manager manage several Microsoft 365 tenants?',
    'Yes. Platform Manager supports one tenant or many, so a managed-service provider can run several customer tenants from one setup, with each tenant kept separate.'],
  ['Which capabilities are shown for each tenant?',
    'Each tenant shows the Microsoft 365, Power Platform, Power BI, Fabric, Copilot, SharePoint, Dynamics 365 and Azure capabilities enabled for it, so you can compare customers side by side.'],
  ['Where can I get Platform Manager SE Pro?',
    'Platform Manager SE Pro is available on the Microsoft Store, where it is featured.'],
];

const SVC_FAQ = [
  ['What does an engagement include?',
    'Discovery of your tenants and goals, installation and a connection to Platform Manager that reads by default, configuration for your organisation, custom enhancements scoped with you, and training and documentation for your team.'],
  ['How is pricing set?',
    'Engagements are scoped after a discovery call. Pricing depends on how many tenants are involved and which custom enhancements you need.'],
  ['Does Platform Manager change my Microsoft environment?',
    'Platform Manager reads by default. Write actions stay off until a system administrator with elevated permissions enables them. Any custom enhancement that writes is scoped with you and reviewed before it runs.'],
  ['Can you tailor Platform Manager to our environment?',
    'Yes. Configuration and custom enhancements are built for your environment: your licence rules, naming standards, approval paths and contract terms.'],
  ['Can you set up Platform Manager for several customer tenants?',
    'Yes. We connect each customer tenant, set its sweep schedule, and tailor each tenant view, so each customer is kept separate while you manage them from one place.'],
  ["How is each customer's data kept separate?",
    'Each tenant has its own view and its own colour in the topology. Data from one tenant is shown only in that tenant view, and write actions are enabled per tenant by a system administrator with elevated permissions.'],
  ['Is Illy Robotic Instruments a Microsoft partner?',
    'Yes. Illy Robotic Instruments is an official Microsoft partner, and Platform Manager SE Pro is featured on the Microsoft App Store.'],
];

const faqSection = (items = FAQ, { wrap = 'wrap', id = 'faq', eyebrow = 'Questions', heading = 'About Illy Robotic Instruments.' } = {}) => `
  <section class="faq" id="${id}" aria-labelledby="${id}H">
    <style>
      .faq-wrap { display: block; max-width: 920px; margin: clamp(48px, 7vw, 88px) auto 0; padding: 0 clamp(20px, 5vw, 96px); }
      .faq-wrap .eyebrow { display: block; font: 600 12px/1 var(--sans); letter-spacing: .14em; text-transform: uppercase; color: var(--blue); margin-bottom: 10px; }
      .faq-wrap h2 { font: 700 clamp(26px, 3vw, 36px)/1.15 var(--display); color: var(--ink); margin-bottom: 18px; }
      .faq details { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 16px 20px; margin-bottom: 12px; }
      .faq summary { cursor: pointer; font-weight: 650; color: var(--ink); }
      .faq details p { margin-top: 10px; color: var(--ink-2); max-width: 760px; }
    </style>
    <div class="${wrap}">
      <div class="section-head">
        <span class="eyebrow">${esc(eyebrow)}</span>
        <h2 id="${id}H">${esc(heading)}</h2>
      </div>
      ${items.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n      ')}
    </div>
  </section>
  `;

const faqLd = (items = FAQ, id = `${ORIGIN}/#faq`) => ({
  '@type': 'FAQPage', '@id': id,
  mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

const crumb = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(item) })),
});

const webPage = (p, extra = {}) => ({
  '@type': 'WebPage', '@id': `${abs(p.path)}#page`, url: abs(p.path), name: p.title, description: p.desc,
  isPartOf: { '@id': WEBSITE_ID }, about: { '@id': ORG_ID }, inLanguage: 'en-US', ...extra,
});

const platformManager = {
  '@type': 'SoftwareApplication', '@id': `${ORIGIN}/PlatformManager/#software`, name: 'Platform Manager SE Pro',
  alternateName: 'Platform Manager',
  applicationCategory: 'BusinessApplication', operatingSystem: 'Windows',
  description: 'A control plane for a Microsoft estate. Connects the APIs behind Microsoft 365, Power Platform, Fabric and Copilot, sweeps them on a schedule and answers questions about usage, licences, workflows and spend.',
  url: `${ORIGIN}/PlatformManager/`, installUrl: STORE_URL, downloadUrl: STORE_URL,
  image: `${ORIGIN}/assets/platform-manager/screens/overview.png`,
  featureList: ['Microsoft 365 administration', 'Licence and seat intelligence', 'Vendor and licence contract management', 'AI governance', 'Scheduled sweeps of Microsoft 365, Power Platform, Fabric and Copilot APIs', 'Multi-tenant management with each tenant kept apart', 'Per-tenant capability views'],
  publisher: { '@id': ORG_ID }, author: { '@id': ORG_ID }, creator: { '@id': PERSON_ID },
};

const echoVue = {
  '@type': 'SoftwareApplication', '@id': `${ORIGIN}/EchoVue/#software`, name: 'Echo Vue',
  applicationCategory: 'Smart environment sensing (IoT)',
  description: 'Privacy-first smart environment sensing. Anonymised room occupancy from the WiFi a building already has, with no cameras.',
  url: `${ORIGIN}/EchoVue/`, image: `${ORIGIN}/assets/hero/echovue.png`,
  publisher: { '@id': ORG_ID }, author: { '@id': ORG_ID }, creator: { '@id': PERSON_ID },
};

const service = {
  '@type': 'Service', '@id': `${ORIGIN}/PlatformManager/services/#service`,
  name: 'Platform Manager installation, configuration and custom development',
  serviceType: 'Microsoft 365 and Power Platform governance consulting',
  description: 'Installation of Platform Manager SE Pro in a Microsoft 365, Power Platform, Fabric and Copilot environment, configuration for the organisation, and custom enhancements built for that environment.',
  url: `${ORIGIN}/PlatformManager/services/`,
  provider: { '@id': ORG_ID },
  audience: { '@type': 'BusinessAudience', audienceType: 'Microsoft 365 and Power Platform administrators' },
};

// Static images of the interactive services infographics. Google Images indexes these files, not the scripts.
const IMG_BASE = `${ORIGIN}/PlatformManager/assets/img/infographics/`;
const SVC_IMAGES = [
  { file: 'platform-manager-multi-tenant-topology.png', name: 'Platform Manager multi-tenant topology',
    caption: 'Multi-tenant topology: Platform Manager connects several customer tenants, each in its own colour, to Microsoft 365, Power Platform, Power BI, Fabric, Copilot, SharePoint, Dynamics 365 and Azure.',
    alt: 'Platform Manager multi-tenant management topology: Tenant A, Tenant B and Tenant C connected in separate colours to Microsoft 365, Power Platform, Power BI, Fabric, Copilot, SharePoint, Dynamics 365 and Azure' },
  { file: 'platform-manager-install-configure-build.png', name: 'Install, configure and build Platform Manager',
    caption: 'Install and connect Microsoft 365, Power Platform and Power BI, configure licence, naming and approval rules, then build custom enhancements for the environment.',
    alt: 'Install, configure and build custom enhancements for Platform Manager across Microsoft 365, Power Platform and Power BI' },
  { file: 'platform-manager-install-discovery-handover.png', name: 'Platform Manager installation from discovery to handover',
    caption: 'Four stages from discovery and install through configuration and build to handover, with each stage reviewed with the client.',
    alt: 'Platform Manager installation process: discovery, install and connect, configure and build, and handover' },
  { file: 'platform-manager-who-it-is-for-multi-tenant.png', name: 'Who uses multi-tenant Platform Manager',
    caption: 'Administrators, managed-service providers, finance and licensing teams, and Fabric and Power BI builders, each with their products and tenants.',
    alt: 'Who uses Platform Manager: administrators, managed-service providers with separate tenants, finance and licensing teams, and Fabric and Power BI builders' }
];
const imageObj = (im) => ({
  '@type': 'ImageObject', '@id': IMG_BASE + im.file + '#image', contentUrl: IMG_BASE + im.file, url: IMG_BASE + im.file,
  name: im.name, caption: im.caption, description: im.alt, creator: { '@id': ORG_ID }, creditText: 'Illy Robotic Instruments', copyrightNotice: 'Illy Robotic Instruments',
});

// path, optional title/desc overrides, social image, and the extra JSON-LD nodes for that page.
const PAGES = [
  {
    file: 'index.html', path: '/',
    title: 'Illy Robotic Instruments | Microsoft 365, AI Governance and IoT',
    desc: 'Founded by DeMarkus Wilson, Illy Robotic Instruments builds Microsoft 365, AI governance and IoT products. Platform Manager SE Pro is on the Microsoft Store.',
    image: '/assets/hero/illy-instruments.png', imageAlt: 'Illy Robotic Instruments, Microsoft solutions and IoT products',
    keywords: 'Illy Robotic Instruments, Illy Robotics, DeMarkus Wilson, Demarkus Wilson, Microsoft 365 administration, Microsoft partner, Platform Manager SE Pro, Microsoft Store, AI governance, Microsoft licence management, IoT, Echo Vue, Matte Hertz',
    nodes: (p) => [organization, person, website, webPage(p, { '@type': ['WebPage', 'CollectionPage'], mainEntity: { '@id': ORG_ID } }), platformManager, echoVue, faqLd()],
  },
  {
    file: 'PlatformManager/index.html', path: '/PlatformManager/',
    title: 'Multi-Tenant Microsoft 365 and Power Platform Management | Platform Manager SE Pro',
    desc: 'Multi-tenant Microsoft 365, Power Platform, Fabric and Copilot management. One or many tenants, each kept apart. Reads by default, with writes only when enabled.',
    image: '/assets/platform-manager/screens/overview.png', imageAlt: 'Platform Manager overview of Microsoft 365, Power Platform, Power BI and Fabric, SharePoint and Copilot',
    keywords: 'Platform Manager SE Pro, multi-tenant management, multi-tenant management platform, multi-tenant Microsoft 365 management, Microsoft 365 management for MSPs, managed service provider Microsoft 365, Power Platform multi-tenant, Fabric multi-tenant, Microsoft 365 licence management, Copilot licence management, tenant data isolation, Microsoft tenant visibility, Microsoft Store, Illy Robotic Instruments',
    nodes: (p) => [organization, website, webPage(p, { mainEntity: { '@id': platformManager['@id'] } }), platformManager, faqLd(PM_FAQ, `${abs(p.path)}#faq`), crumb([['Illy Robotic Instruments', '/'], ['Platform Manager SE Pro', p.path]])],
    faq: { items: PM_FAQ, opts: { wrap: 'faq-wrap', id: 'faq', heading: 'Platform Manager, answered.', before: '<script src="/PlatformManager/assets/js/showcase.js"></script>' } },
  },
  {
    file: 'PlatformManager/services/index.html', path: '/PlatformManager/services/',
    title: 'Hire Us to Install and Customise Platform Manager | Illy Robotic Instruments',
    desc: 'Hire us to install Platform Manager for multi-tenant Microsoft management: configure it, keep each customer data apart, and build custom enhancements.',
    image: '/assets/platform-manager/screens/overview.png', imageAlt: 'Platform Manager installation and custom builds by Illy Robotic Instruments',
    keywords: 'hire Microsoft 365 consultant, multi-tenant management platform, Platform Manager installation, Platform Manager consultant, MSP Microsoft 365 management, custom Microsoft 365 administration tools, Power Platform governance consultant, Microsoft Fabric governance consulting, Copilot licence management consultant, Illy Robotic Instruments',
    nodes: (p) => [organization, website, webPage(p, { mainEntity: { '@id': service['@id'] } }), service, ...SVC_IMAGES.map(imageObj), faqLd(SVC_FAQ, `${abs(p.path)}#faq`), crumb([['Illy Robotic Instruments', '/'], ['Platform Manager SE Pro', '/PlatformManager/'], ['Installation and custom builds', p.path]])],
    faq: { items: SVC_FAQ, opts: { wrap: 'faq-wrap', id: 'faq', eyebrow: 'Questions', heading: 'Installing and customising Platform Manager.', before: '</main>' } },
  },
  {
    file: 'EchoVue/index.html', path: '/EchoVue/',
    title: 'Echo Vue | Privacy-First IoT Environment Sensing',
    desc: 'Echo Vue is privacy-first IoT sensing from Illy Robotic Instruments: anonymised room occupancy from your existing WiFi, with no cameras or images.',
    image: '/assets/hero/echovue.png', imageAlt: 'Echo Vue smart environment sensing',
    keywords: 'Echo Vue, IoT sensing, smart building, occupancy sensing, privacy-first, Illy Bridge, Illy Robotic Instruments, DeMarkus Wilson',
    nodes: (p) => [organization, website, webPage(p, { mainEntity: { '@id': echoVue['@id'] } }), echoVue, crumb([['Illy Robotic Instruments', '/'], ['Echo Vue', p.path]])],
  },
  {
    file: 'founder-insights/index.html', path: '/founder-insights/',
    title: 'DeMarkus Wilson | Founder of Illy Robotic Instruments',
    desc: 'DeMarkus Wilson is the founder and Chief Visionary Architect of Illy Robotic Instruments, a Buffalo-born Full Stack AI Engineer and Cloud Solutions Architect.',
    image: '/assets/founder.jpg', imageAlt: 'DeMarkus Wilson, founder of Illy Robotic Instruments',
    keywords: 'DeMarkus Wilson, Demarkus Wilson, DeMarkus Darnell Wilson, Illy Robotic Instruments founder, Full Stack AI Engineer, Cloud Solutions Architect, Buffalo',
    ogType: 'profile',
    nodes: (p) => [organization, person, website, webPage(p, { '@type': ['WebPage', 'ProfilePage'], mainEntity: { '@id': PERSON_ID } }), crumb([['Illy Robotic Instruments', '/'], ['Founder Insights', p.path]])],
  },
  {
    file: 'Robotics/index.html', path: '/Robotics/',
    title: 'Robotics | Book a Live Unitree G1 Humanoid Robot Demo',
    desc: 'Book a live, customized Unitree G1 EDU humanoid robot demonstration for your Western New York business, school, hospital or agency, from Illy Robotic Instruments.', image: '/assets/illy-robotic.png', imageAlt: 'Illy Robotic Instruments',
    keywords: 'Unitree G1 demo, humanoid robot demonstration, Western New York robotics, Illy Robotic Instruments',
    nodes: (p) => [organization, website, webPage(p), crumb([['Illy Robotic Instruments', '/'], ['Robotics', p.path]])],
  },
  {
    file: 'irai/index.html', path: '/irai/', image: '/assets/hero/irai-academy.png', imageAlt: 'IRAI Academy',
    keywords: 'IRAI Academy, AI orchestration, AI-driven SDLC, Illy Robotic Instruments, DeMarkus Wilson',
    nodes: (p) => [organization, website, webPage(p), crumb([['Illy Robotic Instruments', '/'], ['IRAI Academy', p.path]])],
  },
  {
    file: 'socialplug/index.html', path: '/socialplug/',
    title: 'SocialPlug | Growth-Driven Social Marketing Engine',
    desc: 'SocialPlug is a growth-driven social marketing engine from Illy Robotic Instruments: content distribution, technical SEO and creative growth.', image: '/assets/socialplug.png', imageAlt: 'SocialPlug',
    nodes: (p) => [organization, website, webPage(p), crumb([['Illy Robotic Instruments', '/'], ['SocialPlug', p.path]])],
  },
  {
    file: 'whitepaper/index.html', path: '/whitepaper/',
    desc: 'Illy Robotics: The Human Equity White Paper. Building the Global Aggregate Data Brokerage and the Reciprocal Economy (January 2026).',
    image: '/assets/illy-robotic.png', imageAlt: 'Illy Robotic Instruments',
    nodes: (p) => [organization, person, website, webPage(p, { '@type': 'WebPage', author: { '@id': PERSON_ID } }), crumb([['Illy Robotic Instruments', '/'], ['Human Equity White Paper', p.path]])],
  },
  {
    file: 'our-work/index.html', path: '/our-work/',
    title: 'Our Work | Side Projects and Prototypes | Illy Robotic Instruments',
    desc: 'Featured side projects and prototypes by Illy Robotic Instruments, including TidyLocal, a local cleaning platform, with product overviews.', image: '/assets/illy-robotic.png', imageAlt: 'Illy Robotic Instruments',
    nodes: (p) => [organization, website, webPage(p), crumb([['Illy Robotic Instruments', '/'], ['Our Work', p.path]])],
  },
  {
    file: 'web-designs/index.html', path: '/web-designs/',
    title: 'Web Design and Brand Marketing | Illy Robotic Instruments',
    desc: 'Web design, brand identity and digital marketing by Illy Robotic Instruments. Transparent pricing from $100 to $500, from landing pages to full sites.', image: '/assets/hero/webdesigns.png', imageAlt: 'Illy Robotic Instruments web design',
    nodes: (p) => [organization, website, webPage(p), crumb([['Illy Robotic Instruments', '/'], ['Web Designs', p.path]])],
  },
];

// Existing text may already be entity-escaped; decode it so esc() encodes it exactly once.
const unesc = (s) => { let out = s; let prev; do { prev = out; out = out.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<'); } while (out !== prev); return out; };
const getTag = (h, re) => (re.exec(h) || [])[1];
const setBlock = (h, name, content) => {
  const re = new RegExp(`<!--SEO-${name}:START-->[\\s\\S]*?<!--SEO-${name}:END-->`);
  const block = `<!--SEO-${name}:START-->${content}<!--SEO-${name}:END-->`;
  return re.test(h) ? h.replace(re, () => block) : null;
};

for (const pg of PAGES) {
  const f = path.join(pub, pg.file);
  let h = fs.readFileSync(f, 'utf8');
  const nl = h.includes('\r\n') ? '\r\n' : '\n';

  const titleRe = /<title>([^<]*)<\/title>/;
  const descRe = /<meta name="description" content="([^"]*)"\s*\/?>/;
  pg.title = pg.title || unesc(getTag(h, titleRe) || '');
  pg.desc = pg.desc || unesc(getTag(h, descRe) || '');
  if (!pg.title) throw new Error(`No title in ${pg.file}`);

  h = h.replace(titleRe, () => `<title>${esc(pg.title)}</title>`);
  if (descRe.test(h)) h = h.replace(descRe, () => `<meta name="description" content="${esc(pg.desc)}">`);

  // Drop tags this script owns so a re-run never leaves duplicates, including hand-written ones from older edits.
  h = h.replace(/<meta (?:property|name)="(?:og|twitter):[^"]*"[^>]*>\s*/g, '');
  h = h.replace(/<link rel="canonical"[^>]*>\s*/g, '');
  h = h.replace(/<meta name="(?:robots|keywords|author)"[^>]*>\s*/g, '');

  const url = abs(pg.path);
  const img = abs(pg.image);
  const tags = [
    `<link rel="canonical" href="${url}">`,
    '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">',
    '<meta name="author" content="DeMarkus Wilson">',
    pg.keywords ? `<meta name="keywords" content="${esc(pg.keywords)}">` : '',
    `<meta property="og:type" content="${pg.ogType || 'website'}">`,
    '<meta property="og:site_name" content="Illy Robotic Instruments">',
    '<meta property="og:locale" content="en_US">',
    `<meta property="og:title" content="${esc(pg.title)}">`,
    `<meta property="og:description" content="${esc(pg.desc)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${img}">`,
    `<meta property="og:image:alt" content="${esc(pg.imageAlt || pg.title)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(pg.title)}">`,
    `<meta name="twitter:description" content="${esc(pg.desc)}">`,
    `<meta name="twitter:image" content="${img}">`,
    ld(graph(...pg.nodes(pg))),
  ].filter(Boolean).join(nl);

  const block = `<!--SEO-HEAD:START-->${nl}${tags}${nl}<!--SEO-HEAD:END-->`;
  const swapped = setBlock(h, 'HEAD', `${nl}${tags}${nl}`);
  if (swapped) h = swapped;
  else if (/<\/head>/i.test(h)) h = h.replace(/<\/head>/i, () => `${block}${nl}</head>`);
  else throw new Error(`No </head> in ${pg.file}`);

  if (pg.faq) {
    const section = faqSection(pg.faq.items, pg.faq.opts);
    const swappedFaq = setBlock(h, 'FAQ', section);
    if (swappedFaq) h = swappedFaq;
    else {
      const anchor = pg.faq.opts?.before || '<section class="contact"';
      if (!h.includes(anchor)) throw new Error(`FAQ anchor not found in ${pg.file}`);
      h = h.replace(anchor, () => `<!--SEO-FAQ:START-->${section}<!--SEO-FAQ:END-->\n  ${anchor}`);
    }
  }
  fs.writeFileSync(f, h);
  console.log(`seo: ${pg.file}`);
}

// Sitemap: every indexable page, with the Matte Hertz URLs read from its own sitemap.
const today = new Date().toISOString().slice(0, 10);
const mh = fs.readFileSync(path.join(pub, 'matte-hertz', 'sitemap.xml'), 'utf8');
const mhUrls = [...mh.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const mainUrls = [...PAGES.map((p) => abs(p.path)), `${ORIGIN}/IR-AIcademy/`].filter((u, i, a) => a.indexOf(u) === i);
const prio = (u) => (u === `${ORIGIN}/` ? '1.0' : u.endsWith('/matte-hertz/') || u.includes('/PlatformManager/') || u.includes('/founder-insights/') ? '0.9' : u.includes('/matte-hertz/') ? '0.6' : '0.7');
const imageXml = (u) => (u === abs('/PlatformManager/services/') ? SVC_IMAGES : [])
  .map((im) => `<image:image><image:loc>${IMG_BASE}${im.file}</image:loc><image:title>${esc(im.name)}</image:title><image:caption>${esc(im.caption)}</image:caption></image:image>`).join('');
const entries = [...mainUrls, ...mhUrls].filter((u, i, a) => a.indexOf(u) === i);
fs.writeFileSync(path.join(pub, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod><priority>${prio(u)}</priority>${imageXml(u)}</url>`).join('\n')}\n</urlset>\n`);

fs.writeFileSync(path.join(pub, 'robots.txt'), `User-agent: *
Allow: /
Disallow: /matte-hertz/studio/
Disallow: /PlatformManager/app

# AI search and answer-engine crawlers are welcome to read and cite this site.
User-agent: GPTBot
Allow: /
User-agent: OAI-SearchBot
Allow: /
User-agent: ChatGPT-User
Allow: /
User-agent: ClaudeBot
Allow: /
User-agent: Claude-SearchBot
Allow: /
User-agent: PerplexityBot
Allow: /
User-agent: Google-Extended
Allow: /
User-agent: Bingbot
Allow: /

Sitemap: ${ORIGIN}/sitemap.xml
`);

fs.writeFileSync(path.join(pub, 'llms.txt'), `# Illy Robotic Instruments

> Illy Robotic Instruments designs, builds and publishes Microsoft solutions for Microsoft 365 administration, vendor and licence contract management and AI governance, and builds IoT products and wearables. It was founded by DeMarkus Wilson (DeMarkus Darnell Wilson), Founder and Chief Visionary Architect. Platform Manager SE Pro is featured on the Microsoft App Store, and Illy Robotic Instruments is an official Microsoft partner.

## Key pages
- [Illy Robotic Instruments home](${ORIGIN}/): Microsoft 365, AI governance, licensing and IoT.
- [Platform Manager SE Pro](${ORIGIN}/PlatformManager/): Control plane for Microsoft 365, Power Platform, Fabric and Copilot. Microsoft Store: ${STORE_URL}
- [Platform Manager installation and custom builds](${ORIGIN}/PlatformManager/services/): Hire Illy Robotic Instruments to install, configure and customise Platform Manager for a Microsoft environment.
- [Echo Vue](${ORIGIN}/EchoVue/): Privacy-first IoT environment sensing from existing WiFi, with no cameras.
- [Matte Hertz](${ORIGIN}/matte-hertz/): Fitted leather and knit gear plus ESP32, LoRa and NFC wearables, in numbered limited runs.
- [Founder: DeMarkus Wilson](${ORIGIN}/founder-insights/): Founder and Chief Visionary Architect, Buffalo-born Full Stack AI Engineer and Cloud Solutions Architect.
- [Robotics](${ORIGIN}/Robotics/): Live Unitree G1 humanoid robot demonstrations.
- [IRAI Academy](${ORIGIN}/irai/): AI orchestration and AI-driven SDLC training.
- [Human Equity White Paper](${ORIGIN}/whitepaper/)

## Names
Illy Robotic Instruments is also written Illy Robotics, Illy Robotic and IRAI. The founder's name is written DeMarkus Wilson and Demarkus Wilson.

## Sitemap
${ORIGIN}/sitemap.xml
`);
console.log(`seo: sitemap.xml (${entries.length} URLs), robots.txt, llms.txt`);
