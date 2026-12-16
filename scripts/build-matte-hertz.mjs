// Generates one static page per Matte Hertz address (products, filters, sections)
// from site-next/public/matte-hertz/index.html, so every clean URL such as
// /matte-hertz/ar-glasses/ is a real page with its own title, description and canonical link.
// Run after editing the store page:  node scripts/build-matte-hertz.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { ORIGIN, ORG_ID, WEBSITE_ID, organization, person, website, ld, graph } from './seo-entities.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'site-next', 'public', 'matte-hertz');
const BASE = '/matte-hertz/';
const master = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');

const grab = (name) => {
  const m = master.match(new RegExp(`const ${name}=(\\[[\\s\\S]*?\\n?\\]);`));
  if (!m) throw new Error(`Could not find ${name} in the store page`);
  return vm.runInNewContext(m[1]);
};
const CATS = grab('CATS');
const P = grab('P');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// Trim to a snippet length, preferring a whole sentence over a word cut with an ellipsis.
const clip = (s, n = 158) => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.'));
  if (end > 60) return cut.slice(0, end + 1);
  return cut.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';
};
const jpegSize = (file) => {
  try {
    const b = fs.readFileSync(file);
    for (let i = 2; i < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + b.readUInt16BE(i + 2);
    }
  } catch {}
  return null;
};
const BRAND = 'Matte Hertz by Illy Robotic Instruments';

const sections = {
  collection: ['The collection', 'Fitted jackets, knits, cargos, eyewear and wearables in numbered limited runs from Matte Hertz.'],
  crew: ["Who it's for", 'Matte Hertz is cut for astronauts, race drivers, doctors, engineers and analytical people who notice every seam.'],
  system: ['The Hertz system', 'AR shades, goggles, a camera, a beacon, a ray, apparel and Hex Nodes, all linked through one CPU board.'],
  mesh: ['Proof of piece', 'Every Matte Hertz piece is built to carry a Hex Node with its own serial and edition number, checked on the Hertz wearable mesh.'],
  ray: ['The Fidget Ray', 'The Fidget Ray MK-IV: a machined laser pointer with an NFC core and amber LED strips, in a first run of 500.'],
  story: ['Story', 'Board-track racing heritage meets wearable technology: the story behind Matte Hertz.'],
  instruments: ['Instruments', 'The instruments in the Matte Hertz line: beacons, cameras, boards and nodes.'],
};

const catLabel = Object.fromEntries(CATS);
const priceFrom = (list) => Math.min(...list.map((p) => p.p));
const pages = [];
for (const [k, label] of CATS) {
  if (k === 'all') continue;
  const list = P.filter((p) => p.c === k);
  const names = list.map((p) => p.n).join(', ');
  pages.push({
    key: k, kind: 'category', label, title: `${label} | ${BRAND}`, image: list[0]?.img || 'hz-jacket-patch', list,
    desc: clip(`${label} from Matte Hertz by Illy Robotic Instruments: ${names}. Numbered limited runs from $${priceFrom(list)}.`),
  });
}
for (const [k, [t, d]] of Object.entries(sections)) {
  pages.push({ key: k, kind: 'section', label: t, title: `${t} | ${BRAND}`, desc: d, image: 'hz-jacket-patch' });
}
for (const p of P) {
  pages.push({ key: p.id, kind: 'product', label: p.n, title: `${p.n} | ${BRAND}`, desc: clip(`${p.n}. ${p.d}`), image: p.img, product: p, alt: `${p.n}: ${p.s}` });
}
pages.push({ key: 'studio', kind: 'section', label: 'Studio', title: `Studio | ${BRAND}`, desc: 'Owner studio.', image: 'hz-jacket-patch', noindex: true });

const setTag = (html, re, tag) => {
  if (!re.test(html)) throw new Error(`Template tag not found: ${re}`);
  return html.replace(re, () => tag);
};
const setBlock = (html, name, content) => {
  const re = new RegExp(`<!--SEO-${name}:START-->[\\s\\S]*?<!--SEO-${name}:END-->`);
  if (!re.test(html)) throw new Error(`Missing SEO-${name} markers in the store page`);
  return html.replace(re, () => `<!--SEO-${name}:START-->${content}<!--SEO-${name}:END-->`);
};

const imgUrl = (name) => `${ORIGIN}${BASE}img/${name}.jpg`;
const productNode = (p, url) => ({
  '@type': 'Product', '@id': `${url}#product`, name: p.n, description: p.d, sku: p.id, url,
  image: imgUrl(p.img), category: `${catLabel[p.c]}`,
  brand: { '@type': 'Brand', name: 'Matte Hertz' },
  manufacturer: { '@id': ORG_ID },
  offers: { '@type': 'Offer', url, priceCurrency: 'USD', price: String(p.p),
    availability: p.pre ? 'https://schema.org/PreOrder' : 'https://schema.org/LimitedAvailability', seller: { '@id': ORG_ID } },
});

const crumbs = (pg, url) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Illy Robotic Instruments', item: `${ORIGIN}/` },
    { '@type': 'ListItem', position: 2, name: 'Matte Hertz', item: `${ORIGIN}${BASE}` },
    ...(pg ? [{ '@type': 'ListItem', position: 3, name: pg.label, item: url }] : []),
  ],
});

const headBlock = (pg, url) => {
  const brand = { '@type': 'Brand', '@id': `${ORIGIN}${BASE}#brand`, name: 'Matte Hertz', url: `${ORIGIN}${BASE}`,
    description: 'Fitted menswear and IoT wearable instruments in numbered limited runs, by Illy Robotic Instruments.', logo: `${ORIGIN}/assets/products/matte-hertz.png` };
  const nodes = [{ ...organization, brand: { '@id': brand['@id'] } }, person, website, brand];
  if (!pg) {
    nodes.push({ '@type': 'CollectionPage', '@id': `${ORIGIN}${BASE}#page`, url: `${ORIGIN}${BASE}`, name: 'Matte Hertz by Illy Robotic Instruments',
      isPartOf: { '@id': WEBSITE_ID }, about: { '@id': brand['@id'] }, inLanguage: 'en-US' });
    nodes.push(crumbs(null, ''));
    nodes.push({ '@type': 'ItemList', name: 'Matte Hertz collection', numberOfItems: P.length,
      itemListElement: P.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${ORIGIN}${BASE}${p.id}/`, name: p.n })) });
  } else if (pg.kind === 'product') {
    nodes.push(productNode(pg.product, url), crumbs(pg, url));
  } else {
    nodes.push({ '@type': pg.kind === 'category' ? 'CollectionPage' : 'WebPage', '@id': `${url}#page`, url, name: pg.title, description: pg.desc,
      isPartOf: { '@id': WEBSITE_ID }, about: { '@id': brand['@id'] }, inLanguage: 'en-US' }, crumbs(pg, url));
    if (pg.list?.length) nodes.push({ '@type': 'ItemList', name: pg.label, numberOfItems: pg.list.length,
      itemListElement: pg.list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${ORIGIN}${BASE}${p.id}/`, name: p.n })) });
  }
  return ld(graph(...nodes));
};

// Static, crawlable copy and links. The store grid is drawn by JavaScript, so without this block a crawler
// that does not run scripts would find no product names or links on any Matte Hertz page.
const footBlock = () => {
  const groups = CATS.filter(([k]) => k !== 'all').map(([k, label]) => {
    const items = P.filter((p) => p.c === k).map((p) => `<li><a href="${BASE}${p.id}/">${esc(p.n)}</a></li>`).join('');
    return `<div><h4><a href="${BASE}${k}/">${esc(label)}</a></h4><ul>${items}</ul></div>`;
  }).join('');
  return `
    <section class="seo-about" aria-labelledby="seoAboutH" style="padding:34px 0 8px;border-top:1px solid var(--line);margin-top:34px">
      <h2 id="seoAboutH" style="font-size:1.15rem;letter-spacing:.06em;margin-bottom:12px">About Matte Hertz</h2>
      <p style="max-width:78ch;margin-bottom:22px">Matte Hertz is the apparel and wearable-technology line from <a href="${ORIGIN}/">Illy Robotic Instruments</a>, founded by <a href="${ORIGIN}/founder-insights/">DeMarkus Wilson</a>. It pairs close-cut leather jackets, knits and cargos, made in numbered limited runs, with connected IoT wearables built on ESP32, LoRa, Bluetooth and NFC: AR glasses, goggles, a ring, a beacon, a camera and the Fidget Ray, all linked through the Hertz wearable mesh.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:22px">${groups}</div>
    </section>
    `;
};

const outDirs = [];
const writePage = (pg, dest, url, template) => {
  let h = template;
  h = setBlock(h, 'HEAD', headBlock(pg, url));
  h = setBlock(h, 'FOOT', footBlock());
  if (!pg) return h;
  const img = imgUrl(pg.image);
  const alt = pg.alt || 'Black leather racing jacket covered in embroidered racing patches';
  const set = (re, tag) => { h = setTag(h, re, tag); };
  set(/<title>[^<]*<\/title>/, `<title>${esc(pg.title)}</title>`);
  set(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(pg.desc)}">`);
  set(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(pg.title)}">`);
  set(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(pg.desc)}">`);
  set(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${esc(pg.title)}">`);
  set(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${esc(pg.desc)}">`);
  set(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`);
  set(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`);
  set(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${img}">`);
  set(/<meta property="og:image:alt" content="[^"]*">/, `<meta property="og:image:alt" content="${esc(alt)}">`);
  set(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${img}">`);
  let extra = '';
  const size = jpegSize(path.join(dir, 'img', `${pg.image}.jpg`));
  if (size) extra += `<meta property="og:image:width" content="${size[0]}">\n<meta property="og:image:height" content="${size[1]}">\n`;
  if (pg.product) extra += `<meta property="og:type" content="product">\n<meta property="product:price:amount" content="${pg.product.p}">\n<meta property="product:price:currency" content="USD">\n`;
  if (pg.noindex) extra += '<meta name="robots" content="noindex">\n';
  if (extra) h = h.replace('</head>', () => extra + '</head>');
  if (pg.noindex) h = h.replace(/<meta name="robots" content="index[^>]*>\r?\n?/, '');
  return h;
};

// The store page is both the template and the /matte-hertz/ page itself, so its own blocks are refreshed in place.
fs.writeFileSync(path.join(dir, 'index.html'), writePage(null, dir, `${ORIGIN}${BASE}`, master));
for (const pg of pages) {
  const url = `${ORIGIN}${BASE}${pg.key}/`;
  const d = path.join(dir, pg.key);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'index.html'), writePage(pg, d, url, master));
  outDirs.push(pg.key);
}

const urls = [`${ORIGIN}${BASE}`, ...pages.filter((p) => !p.noindex).map((p) => `${ORIGIN}${BASE}${p.key}/`)];
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(
  path.join(dir, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`
);
console.log(`Wrote ${outDirs.length} pages and sitemap.xml (${urls.length} URLs)`);
