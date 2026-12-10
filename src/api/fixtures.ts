/** A project exactly as the public website API sends it, per the agreed contract. Used by the API client's tests. */
export const apiProject = {
  id: 7,
  slug: 'aegean-cliff-villa',
  title: 'Aegean Cliff Villa',
  type: 'villa',
  status: 'completed',
  client: 'Private client',
  location: { city: 'Mykonos', country: 'Greece', countryCode: 'GR', lat: 37.4467, lng: 25.3289, approximate: false },
  year: 2024,
  description: 'A whitewashed family villa.',
  thumbnail: '/api/public/website/files/1',
  hero: { src: '/api/public/website/files/2', alt: 'The villa' },
  gallery: [{ src: '/api/public/website/files/3', alt: 'The pool' }],
  showInConveyor: true,
  conveyorOrder: 3,
};

/** A job's summary exactly as the careers endpoints send it. */
export const apiJobSummary = {
  slug: 'site-engineer',
  title: 'Site engineer',
  city: 'Beirut',
  country: 'Lebanon',
  countryCode: 'LB',
  workplace: 'on_site',
  contractType: 'full_time',
  pay: { min: 1500, max: 2500, currency: 'USD' },
  closesOn: '2027-01-31',
  openedAt: '2026-12-01T09:00:00',
};

/** One job, as `GET /careers/{slug}` sends it. */
export const apiJob = {
  summary: apiJobSummary,
  description: 'Run our residential sites from the slab to the keys.\n\nYou report to the head of execution.',
  mustHave: ['Five years on residential sites', 'A civil engineering degree'],
  niceToHave: ['AutoCAD'],
  portfolio: 'optional',
};
