import { ApiError } from '../api/errors';
import type { JobPortfolio } from '../data/job';
import { EMAIL_PATTERN, isPhone } from './contactForm';

/**
 * The job application form: what it asks, its checks before sending, the
 * form data it sends, and what a failed send means for the applicant. The API
 * checks everything again (`docs/talent.md` in the API repository).
 */

/**
 * Which version of the privacy notice's part for applicants the form agrees to. The API keeps it with each
 * application, so change it whenever that part of `components/PrivacyPage.tsx` changes.
 */
export const APPLICANT_NOTICE_VERSION = '2026-12-10';

export const CV_MAX_BYTES = 10 * 1024 * 1024;
const CV_EXTENSIONS = ['.pdf', '.docx', '.jpg', '.jpeg', '.png'];
/** For the file input's `accept`: the file picker offers only these. */
export const CV_ACCEPT = CV_EXTENSIONS.join(',');

/** Currencies offered for the pay someone expects, after the job's own. */
const PAY_CURRENCIES = ['USD', 'EUR', 'LBP'];
const MAX_PAY = 100_000_000;
const NAME_MAX_LENGTH = 120;
const EMAIL_MAX_LENGTH = 254;
const PHONE_MAX_LENGTH = 50;
const PLACE_MAX_LENGTH = 100;
const URL_MAX_LENGTH = 500;
const HEARD_FROM_MAX_LENGTH = 100;
const SOURCE_PATTERN = /^[a-z0-9_-]{1,50}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type RightToWork = 'yes' | 'needs_visa';

/** What the form asks of a job; the general form has none. */
export interface FormJob {
  slug: string;
  /** The country it is in, for "can you work in …?". */
  country: string;
  portfolio: JobPortfolio;
  /** The job's pay currency when it shows its pay, offered first for the pay they expect. */
  payCurrency: string | null;
}

export interface ApplicationValues {
  name: string;
  email: string;
  /** Optional, as on the contact form. Labelled for WhatsApp, which is how most people here are reached. */
  phone: string;
  city: string;
  country: string;
  /** `yyyy-mm-dd` from the date input, or empty. */
  earliestStart: string;
  /** As typed; optional. */
  expectedPay: string;
  expectedPayCurrency: string;
  /** Asked only for a job. */
  rightToWork: RightToWork | '';
  portfolioUrl: string;
  heardFrom: string;
  consent: boolean;
  keepForFuture: boolean;
  /** Honeypot: a field hidden from people, so only bots fill it in. The API answers 202 and keeps nothing. */
  website: string;
}

export type ApplicationField = Exclude<keyof ApplicationValues, 'expectedPayCurrency' | 'keepForFuture' | 'website'> | 'cv';
export type ApplicationErrors = Partial<Record<ApplicationField, string>>;

export const emptyApplication = (job: FormJob | null): ApplicationValues => ({
  name: '',
  email: '',
  phone: '',
  city: '',
  country: '',
  earliestStart: '',
  expectedPay: '',
  expectedPayCurrency: payCurrencies(job)[0],
  rightToWork: '',
  portfolioUrl: '',
  heardFrom: '',
  consent: false,
  keepForFuture: false,
  website: '',
});

/** The currencies to choose from, the job's own first. */
export function payCurrencies(job: FormJob | null): string[] {
  return [...new Set([job?.payCurrency, ...PAY_CURRENCIES].filter((code): code is string => Boolean(code)))];
}

/** "2.4 MB", "640 KB": how big a file is, for the applicant. */
export function fileSizeText(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * The CV's check before it is sent, by its name and size, so a wrong file is caught before a long upload. The
 * API decides by the file's contents.
 */
export function checkCv(file: { name: string; size: number } | null): string | undefined {
  if (!file) return 'Choose your CV.';
  const name = file.name.toLowerCase();
  if (!CV_EXTENSIONS.some((extension) => name.endsWith(extension))) {
    return 'Send your CV as a PDF, a Word file (.docx) or a JPEG or PNG picture.';
  }
  if (file.size === 0) return 'This file is empty. Choose your CV again.';
  if (file.size > CV_MAX_BYTES) return `This file is ${fileSizeText(file.size)}. Your CV must be 10 MB or smaller.`;
  return undefined;
}

/** The pay as a number, from "1,500" or "1500.50"; null when it isn't one. */
function payAmount(typed: string): number | null {
  const cleaned = typed.replace(/[\s,]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const amount = Number(cleaned);
  return amount <= MAX_PAY ? amount : null;
}

function isWebLink(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.');
  } catch {
    return false;
  }
}

const tooLong = (value: string, max: number) => value.length > max;

/** Checks the form before sending; returns a message for each field that needs fixing. */
export function validateApplication(values: ApplicationValues, cv: { name: string; size: number } | null, job: FormJob | null): ApplicationErrors {
  const errors: ApplicationErrors = {};
  const name = values.name.trim();
  const email = values.email.trim();
  const phone = values.phone.trim();
  const portfolioUrl = values.portfolioUrl.trim();

  if (!name) errors.name = 'Enter your name.';
  else if (tooLong(name, NAME_MAX_LENGTH)) errors.name = `Keep your name under ${NAME_MAX_LENGTH} characters.`;

  if (!email) errors.email = 'Enter your email address.';
  else if (tooLong(email, EMAIL_MAX_LENGTH) || !EMAIL_PATTERN.test(email)) errors.email = 'Enter an email address like name@example.com.';

  if (phone && (tooLong(phone, PHONE_MAX_LENGTH) || !isPhone(phone))) errors.phone = 'Enter a phone number using digits, spaces and an optional +.';

  if (tooLong(values.city.trim(), PLACE_MAX_LENGTH)) errors.city = `Keep the city under ${PLACE_MAX_LENGTH} characters.`;
  if (tooLong(values.country.trim(), PLACE_MAX_LENGTH)) errors.country = `Keep the country under ${PLACE_MAX_LENGTH} characters.`;

  if (values.earliestStart && (!DATE_PATTERN.test(values.earliestStart) || Number.isNaN(Date.parse(values.earliestStart)))) {
    errors.earliestStart = 'Enter a date, or leave it empty.';
  }

  if (values.expectedPay.trim() && payAmount(values.expectedPay) === null) errors.expectedPay = 'Enter the pay as a number, like 1500.';

  if (job && !values.rightToWork) errors.rightToWork = `Say whether you can work in ${job.country}.`;

  if (job?.portfolio === 'required' && !portfolioUrl) errors.portfolioUrl = 'This job asks for a link to your portfolio.';
  else if (job?.portfolio !== 'not_asked' && portfolioUrl && (tooLong(portfolioUrl, URL_MAX_LENGTH) || !isWebLink(portfolioUrl))) {
    errors.portfolioUrl = 'Enter the full web address, starting with https://.';
  }

  if (tooLong(values.heardFrom.trim(), HEARD_FROM_MAX_LENGTH)) errors.heardFrom = `Keep this under ${HEARD_FROM_MAX_LENGTH} characters.`;

  const cvError = checkCv(cv);
  if (cvError) errors.cv = cvError;

  if (!values.consent) errors.consent = 'Agree to the privacy notice to apply.';

  return errors;
}

/**
 * The application as the API takes it: the answers trimmed, empty ones left out, the job's slug (none for the
 * general form), where the visitor came from (`?source=`), the notice they agreed to, and the CV.
 */
export function applicationForm(values: ApplicationValues, cv: Blob, cvName: string, job: FormJob | null, source: string | null): FormData {
  const form = new FormData();
  const add = (key: string, value: string) => {
    if (value.trim()) form.append(key, value.trim());
  };
  if (job) add('job', job.slug);
  add('name', values.name);
  add('email', values.email);
  add('phone', values.phone);
  add('city', values.city);
  add('country', values.country);
  add('earliestStart', values.earliestStart);
  const pay = payAmount(values.expectedPay);
  if (pay !== null) {
    form.append('expectedPay', String(pay));
    form.append('expectedPayCurrency', values.expectedPayCurrency);
  }
  if (job && values.rightToWork) form.append('rightToWork', values.rightToWork);
  if (job?.portfolio !== 'not_asked') add('portfolioUrl', values.portfolioUrl);
  add('heardFrom', values.heardFrom);
  if (source) form.append('source', source);
  form.append('consent', String(values.consent));
  form.append('privacyNoticeVersion', APPLICANT_NOTICE_VERSION);
  form.append('keepForFuture', String(values.keepForFuture));
  form.append('website', values.website);
  form.append('cv', cv, cvName);
  return form;
}

/** The channel a job link was shared on (`/careers/site-engineer?source=linkedin`), when it is one the API takes. */
export function sourceFrom(search: string): string | null {
  const source = new URLSearchParams(search).get('source')?.trim().toLowerCase() ?? '';
  return SOURCE_PATTERN.test(source) ? source : null;
}

/**
 * What a failed send means for the applicant: fields the server rejected (shown beside each, like the form's own
 * checks), the job closing since the page opened, too many applications from one address today, too many from
 * their connection this hour (429), or anything else (no connection, the server failing).
 */
export type ApplicationFailure =
  | { kind: 'fields'; errors: ApplicationErrors }
  | { kind: 'closed' }
  | { kind: 'limit' }
  | { kind: 'busy' }
  | { kind: 'failed' };

/** The API's field names and the form's: the currency's error shows beside the pay. */
const SERVER_FIELDS: Record<string, ApplicationField> = {
  name: 'name',
  email: 'email',
  phone: 'phone',
  city: 'city',
  country: 'country',
  earliestStart: 'earliestStart',
  expectedPay: 'expectedPay',
  expectedPayCurrency: 'expectedPay',
  rightToWork: 'rightToWork',
  portfolioUrl: 'portfolioUrl',
  heardFrom: 'heardFrom',
  consent: 'consent',
  cv: 'cv',
};

export function applicationFailure(error: unknown): ApplicationFailure {
  if (!(error instanceof ApiError)) return { kind: 'failed' };
  if (error.isValidation) {
    const errors: ApplicationErrors = {};
    for (const [key, messages] of Object.entries(error.fieldErrors)) {
      const field = SERVER_FIELDS[key];
      if (field && messages[0] && !errors[field]) errors[field] = messages[0];
    }
    if (Object.keys(errors).length > 0) return { kind: 'fields', errors };
  }
  if (error.code === 'file_type_not_allowed' || error.code === 'file_too_large') return { kind: 'fields', errors: { cv: error.message } };
  // the website's proxy refuses a body over its limit before the API sees it
  if (error.status === 413) return { kind: 'fields', errors: { cv: 'This file is too big. Your CV must be 10 MB or smaller.' } };
  if (error.code === 'job_closed') return { kind: 'closed' };
  if (error.code === 'application_limit') return { kind: 'limit' };
  if (error.status === 429) return { kind: 'busy' };
  return { kind: 'failed' };
}
