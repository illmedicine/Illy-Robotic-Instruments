// Shared schema.org entities for illyrobotic-ai.com. Imported by build-matte-hertz.mjs and build-seo.mjs
// so the same Organization / founder / WebSite ids are referenced on every page.
export const ORIGIN = 'https://www.illyrobotic-ai.com';
export const ORG_ID = `${ORIGIN}/#organization`;
export const PERSON_ID = `${ORIGIN}/founder-insights/#person`;
export const WEBSITE_ID = `${ORIGIN}/#website`;
export const STORE_URL = 'https://apps.microsoft.com/detail/9phr976qbhkz';

export const organization = {
  '@type': 'Organization',
  '@id': ORG_ID,
  name: 'Illy Robotic Instruments',
  alternateName: ['Illy Robotics', 'Illy Robotic', 'IRAI', 'Illy Robotic Instruments Microsoft Solutions'],
  url: `${ORIGIN}/`,
  logo: { '@type': 'ImageObject', url: `${ORIGIN}/assets/illy-shield.png`, width: 512, height: 512 },
  image: `${ORIGIN}/assets/illy-shield.png`,
  description:
    'Illy Robotic Instruments designs, builds and publishes Microsoft solutions for Microsoft 365 administration, licence and vendor contract management and AI governance, plus IoT wearables and smart-environment sensing. Founded by DeMarkus Wilson.',
  founder: { '@id': PERSON_ID },
  sameAs: ['https://www.linkedin.com/company/illy-robotic-instruments', 'https://github.com/illmedicine', STORE_URL],
  knowsAbout: [
    'Microsoft 365 administration', 'Microsoft Power Platform', 'Microsoft Fabric', 'Microsoft Purview', 'Microsoft Graph',
    'Microsoft Azure', 'Microsoft Copilot', 'AI governance', 'Licence and vendor contract management',
    'Internet of Things (IoT)', 'ESP32', 'LoRa', 'Wearable technology', 'Privacy-first environment sensing', 'Humanoid robotics',
  ],
};

export const person = {
  '@type': 'Person',
  '@id': PERSON_ID,
  name: 'DeMarkus Darnell Wilson',
  alternateName: ['DeMarkus Wilson', 'Demarkus Wilson', 'Demarkus D. Wilson'],
  givenName: 'DeMarkus',
  familyName: 'Wilson',
  jobTitle: 'Founder & Chief Visionary Architect',
  description:
    'DeMarkus Darnell Wilson is the founder of Illy Robotic Instruments, a Buffalo-born Full Stack AI Engineer and Cloud Solutions Architect who builds Microsoft solutions, AI governance software and IoT wearables.',
  url: `${ORIGIN}/founder-insights/`,
  image: `${ORIGIN}/assets/founder.jpg`,
  worksFor: { '@id': ORG_ID },
  knowsAbout: ['Microsoft 365', 'Microsoft Azure', 'AI engineering', 'Cloud solutions architecture', 'AI governance', 'Internet of Things (IoT)'],
  sameAs: ['https://www.linkedin.com/company/illy-robotic-instruments'],
};

export const website = {
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  url: `${ORIGIN}/`,
  name: 'Illy Robotic Instruments',
  alternateName: 'illyrobotic-ai.com',
  inLanguage: 'en-US',
  publisher: { '@id': ORG_ID },
};

export const ld = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
export const graph = (...nodes) => ({ '@context': 'https://schema.org', '@graph': nodes });
