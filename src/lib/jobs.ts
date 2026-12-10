import { contractTypeLabel, workplaceLabel, type Job, type JobContractType, type JobPay, type JobSummary } from '../data/job';

/** The company named as the employer in Google's job search. */
const HIRING_ORGANIZATION = 'ID-Indetails';

const money = (amount: number, currency: string) =>
  new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);

/** "$1,500–$2,500 a month", "From $1,500 a month", "Up to $2,500 a month". */
export function payText({ min, max, currency }: JobPay): string {
  if (min !== null && max !== null) return min === max ? `${money(min, currency)} a month` : `${money(min, currency)}–${money(max, currency)} a month`;
  if (min !== null) return `From ${money(min, currency)} a month`;
  return `Up to ${money(max ?? 0, currency)} a month`;
}

/** "31 January 2027", from the API's `2027-01-31`, whatever the visitor's time zone. */
export function dayText(isoDate: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}

/** "Beirut, Lebanon · On site · Full time". */
export function jobFacts(summary: JobSummary): string {
  return [`${summary.city}, ${summary.country}`, workplaceLabel[summary.workplace], contractTypeLabel[summary.contractType]].join(' · ');
}

const EMPLOYMENT_TYPES: Record<JobContractType, string> = {
  full_time: 'FULL_TIME',
  part_time: 'PART_TIME',
  contract: 'CONTRACTOR',
  internship: 'INTERN',
};

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The job's text as the HTML Google asks for: its paragraphs, then its requirements as lists. */
function descriptionHtml(job: Job): string {
  const paragraphs = job.description
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`);
  const list = (title: string, lines: string[]) =>
    lines.length === 0 ? [] : [`<p>${title}</p>`, `<ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`];
  return [...paragraphs, ...list('What you need:', job.mustHave), ...list('Good to have:', job.niceToHave)].join('');
}

function salary({ min, max, currency }: JobPay) {
  const value = min !== null && max !== null && min !== max ? { minValue: min, maxValue: max } : { value: min ?? max };
  return { '@type': 'MonetaryAmount', currency, value: { '@type': 'QuantitativeValue', ...value, unitText: 'MONTH' } };
}

/**
 * The job as schema.org `JobPosting` structured data, so it can show in Google's job search
 * (developers.google.com/search/docs/appearance/structured-data/job-posting). A remote job names the country
 * people can apply from instead of a place of work.
 */
export function jobPosting(job: Job, origin: string): Record<string, unknown> {
  const { summary } = job;
  const place =
    summary.workplace === 'remote'
      ? { jobLocationType: 'TELECOMMUTE', applicantLocationRequirements: { '@type': 'Country', name: summary.country } }
      : {
          jobLocation: {
            '@type': 'Place',
            address: { '@type': 'PostalAddress', addressLocality: summary.city, addressCountry: summary.countryCode },
          },
        };
  return {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: summary.title,
    description: descriptionHtml(job),
    datePosted: summary.openedAt,
    ...(summary.closesOn ? { validThrough: `${summary.closesOn}T23:59:59` } : {}),
    employmentType: EMPLOYMENT_TYPES[summary.contractType],
    hiringOrganization: { '@type': 'Organization', name: HIRING_ORGANIZATION, sameAs: origin },
    ...place,
    ...(summary.pay ? { baseSalary: salary(summary.pay) } : {}),
    directApply: true,
    url: `${origin}/careers/${encodeURIComponent(summary.slug)}`,
  };
}

/**
 * Whether the page's head already has a JobPosting for the job at `url`: the server puts one there for the job the
 * visit landed on (in a JSON-LD `@graph`, or on its own), and a second copy would give Google the same job twice.
 * Takes the text of each JSON-LD script; one that isn't valid JSON is skipped. Jobs are matched by their address's
 * path, so the site's www and bare names count as one.
 */
export function hasJobPosting(scripts: readonly string[], url: string): boolean {
  return scripts.some((text) => {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return false;
    }
    const roots = Array.isArray(data) ? data : [data];
    const items = roots.flatMap((root) => (isRecord(root) && Array.isArray(root['@graph']) ? root['@graph'] : [root]));
    return items.some((item) => isRecord(item) && item['@type'] === 'JobPosting' && pathOf(item.url) === pathOf(url));
  });
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function pathOf(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  try {
    return new URL(url).pathname;
  } catch {
    return null;
  }
}
