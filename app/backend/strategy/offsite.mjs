// Third-party places where a business should appear with the same name, address and phone.
// Answer engines lean on sources outside the business's own site. This list is a starting point; the run adds the
// client's current listings and, when an AI visibility run exists for the brand, the sites those engines actually cited.

export const INDUSTRIES = {
  medical: 'Clinic or medical centre', dental: 'Dental clinic', beauty: 'Beauty and wellness', restaurant: 'Restaurant or cafe',
  hotel: 'Hotel or tourism', 'real-estate': 'Real estate', legal: 'Law firm', education: 'Education or training',
  'home-services': 'Home services (moving, cleaning, repairs)', retail: 'Shop or e-commerce', auto: 'Cars and auto services',
  'b2b-services': 'B2B services, agency or software', other: 'Other',
};
export const INDUSTRY_IDS = Object.keys(INDUSTRIES);

const P = (name, url, kind, why) => ({ name, url, kind, why });
export const UNIVERSAL = [
  P('Google Business Profile', 'https://business.google.com/', 'profile', 'Google Maps and local results; the most important listing.'),
  P('Bing Places for Business', 'https://www.bingplaces.com/', 'profile', 'Bing Maps; Bing results also feed ChatGPT search and Copilot.'),
  P('Apple Business Connect', 'https://businessconnect.apple.com/', 'profile', 'Apple Maps and Siri on iPhones.'),
  P('Facebook page', 'https://www.facebook.com/pages/create', 'profile', 'Name, address, phone and hours that match the website.'),
  P('Instagram professional account', 'https://www.instagram.com/', 'profile', 'Linked from the website and listed in sameAs.'),
  P('LinkedIn company page', 'https://www.linkedin.com/company/setup/new/', 'profile', 'Company entity and the experts\' profiles linked to it.'),
  P('YouTube channel', 'https://www.youtube.com/', 'profile', 'Answers in video; YouTube suggestions show what people ask.'),
];
export const BY_INDUSTRY = {
  medical: [P('Vezeeta Jordan', 'https://jordan.vezeeta.com/', 'booking', 'Doctor booking platform in Jordan with reviews.'), P('Altibbi', 'https://altibbi.com/', 'directory', 'Arabic health platform with a doctor directory.')],
  dental: [P('Vezeeta Jordan', 'https://jordan.vezeeta.com/', 'booking', 'Doctor booking platform in Jordan with reviews.'), P('Altibbi', 'https://altibbi.com/', 'directory', 'Arabic health platform with a doctor directory.')],
  beauty: [],
  restaurant: [P('Talabat', 'https://www.talabat.com/jordan', 'marketplace', 'Delivery listing with menu and reviews.'), P('Tripadvisor', 'https://www.tripadvisor.com/Owners', 'review', 'Reviews that answer engines often cite for restaurants.')],
  hotel: [P('Tripadvisor', 'https://www.tripadvisor.com/Owners', 'review', 'Reviews that answer engines often cite for hotels.'), P('Booking.com', 'https://join.booking.com/', 'booking', 'Booking listing with verified reviews.')],
  'real-estate': [P('OpenSooq', 'https://jo.opensooq.com/', 'marketplace', 'Large classifieds site in Jordan.')],
  legal: [],
  education: [],
  'home-services': [P('OpenSooq', 'https://jo.opensooq.com/', 'marketplace', 'Large classifieds site in Jordan, used for services.')],
  retail: [],
  auto: [P('OpenSooq', 'https://jo.opensooq.com/', 'marketplace', 'Large classifieds site in Jordan, used for cars.')],
  'b2b-services': [P('Clutch', 'https://clutch.co/', 'directory', 'B2B reviews; often cited for "best agency" questions.'), P('GoodFirms', 'https://www.goodfirms.co/', 'directory', 'B2B directory with reviews.'), P('TechBehemoths', 'https://techbehemoths.com/', 'directory', 'IT and agency directory.'), P('DesignRush', 'https://www.designrush.com/', 'directory', 'Agency directory.'), P('Sortlist', 'https://www.sortlist.com/', 'directory', 'Agency marketplace.')],
  other: [],
};

// Always part of the plan, whatever the industry.
export const EXPERT_SIGNALS = [
  'An author page for each expert: photo, job title, credentials, licence or registration number, memberships, years of experience, links to LinkedIn and professional profiles.',
  'Person schema on author pages (jobTitle, worksFor, alumniOf, memberOf, knowsAbout, sameAs) and the author named on every article.',
  'Quotes from the expert in every key page (2 or more), in their own words.',
  'The same expert name and title on the website, Google Business Profile, LinkedIn and every directory.',
  'Expert answers published outside the site: local news, association newsletters, podcasts, LinkedIn articles.',
];

export function placesFor(industry) {
  const seen = new Set(); const out = [];
  for (const p of [...UNIVERSAL, ...(BY_INDUSTRY[industry] || [])]) if (!seen.has(p.url)) { seen.add(p.url); out.push(p); }
  return out;
}

// Gap sources from the latest AI visibility run (sites cited when the brand was not named).
export function gapSourcesFromVisibility(v) {
  if (!v || !Array.isArray(v.gapSources)) return [];
  return v.gapSources.slice(0, 15).map((g) => ({ host: g.host, answers: g.answers }));
}
