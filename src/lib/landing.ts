/** What the visit landed with, read once as the site loads, before the grid tidies the address. Kept in memory only. */
export const landingSearch = typeof window === 'undefined' ? '' : window.location.search;

/** The campaign tags of a link, as the contact form sends them. */
export interface LandingTags {
  source?: string;
  medium?: string;
  campaign?: string;
}

const TAG_MAX_LENGTH = 100;

/**
 * The utm_source, utm_medium and utm_campaign of the address a visit landed
 * on, so the studio can tell which link brought an enquiry. A tag that is
 * missing or empty is left out, and nothing else of the address is read.
 */
export function landingTags(search: string): LandingTags {
  const params = new URLSearchParams(search);
  const tags: LandingTags = {};
  for (const key of ['source', 'medium', 'campaign'] as const) {
    const value = params.get(`utm_${key}`)?.trim().slice(0, TAG_MAX_LENGTH);
    if (value) tags[key] = value;
  }
  return tags;
}
