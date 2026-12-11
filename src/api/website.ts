import type { Job, JobSummary } from '../data/job';
import type { Office } from '../data/offices';
import type { Project } from '../data/project';
import type { ContactInfo, Service, SiteSettings, SocialLink } from '../data/site';
import type { ContactMessage } from '../lib/contactForm';
import type { LandingTags } from '../lib/landing';
import { apiBaseUrl } from './config';
import { ApiError, apiErrorFrom } from './errors';
import {
  ParseError,
  parseCareers,
  parseContactInfo,
  parseJob,
  parseList,
  parseLocation,
  parseProject,
  parseService,
  parseSiteSettings,
  parseSocialLink,
} from './parsers';

/**
 * The public website API (`/api/public/website`, built in the ID-Indetails
 * backend), where everything the site shows comes from. Every call is
 * anonymous and read-only except the contact form and job applications.
 */

async function request<T>(path: string, parse: (body: unknown) => T, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers: { Accept: 'application/json', ...init.headers } });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'network_error', 'The server could not be reached.');
  }

  const body: unknown = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw apiErrorFrom(response.status, body);
  try {
    return parse(body);
  } catch (error) {
    if (error instanceof ParseError) {
      console.error(`Unexpected reply from ${path}`, error);
      throw new ApiError(0, 'bad_response', 'The server sent something the site cannot read.');
    }
    throw error;
  }
}

const get = <T>(path: string, parse: (body: unknown) => T, signal?: AbortSignal) => request(path, parse, { signal });

/** Every published project: all go on the globe and the grid below it; the strip shows those marked for it. */
export const getProjects = (signal?: AbortSignal): Promise<Project[]> =>
  get('/projects', (body) => parseList(body, parseProject, 'project'), signal);

/** One project, for a shared `/projects/<slug>` link that should show before the full list arrives. */
export const getProject = (slug: string, signal?: AbortSignal): Promise<Project> =>
  get(`/projects/${encodeURIComponent(slug)}`, parseProject, signal);

export const getServices = (signal?: AbortSignal): Promise<Service[]> =>
  get('/services', (body) => parseList(body, parseService, 'service'), signal);

export const getLocations = (signal?: AbortSignal): Promise<Office[]> =>
  get('/locations', (body) => parseList(body, parseLocation, 'location'), signal);

export const getContactInfo = (signal?: AbortSignal): Promise<ContactInfo> => get('/contact', parseContactInfo, signal);

export const getSocialLinks = (signal?: AbortSignal): Promise<SocialLink[]> =>
  get('/social-links', (body) => parseList(body, parseSocialLink, 'social link'), signal);

export const getSiteSettings = (signal?: AbortSignal): Promise<SiteSettings> => get('/settings', parseSiteSettings, signal);

/**
 * Sends the contact form (the API answers 202). `website` is the hidden
 * honeypot field: people leave it empty; the API quietly drops messages
 * where a bot filled it in. Validation errors come back as an ApiError with
 * `fieldErrors` keyed name/email/phone/message.
 */
export const postContactMessage = (message: ContactMessage & LandingTags, signal?: AbortSignal): Promise<void> =>
  request(
    '/contact-messages',
    () => undefined,
    { method: 'POST', body: JSON.stringify(message), headers: { 'Content-Type': 'application/json' }, signal },
  );

/** The jobs taking applications, newest first. */
export const getCareers = (signal?: AbortSignal): Promise<JobSummary[]> => get('/careers', parseCareers, signal);

/** One job with its text; a job that no longer takes applications, or never existed, is a 404. */
export const getJob = (slug: string, signal?: AbortSignal): Promise<Job> => get(`/careers/${encodeURIComponent(slug)}`, parseJob, signal);

/**
 * Sends a job application with its CV, as multipart form data (the API answers
 * 202). It goes through XMLHttpRequest rather than fetch, which can't tell how
 * much of an upload has gone: `onProgress` gets the share sent so far, from 0
 * to 1, so a slow connection shows its progress. Failures are an `ApiError`
 * like every other call (`applicationFailure` in `lib/application.ts` says
 * what to tell the applicant).
 */
export function postApplication(form: FormData, onProgress: (sent: number) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const request = new XMLHttpRequest();
    request.open('POST', `${apiBaseUrl}/careers/applications`);
    request.setRequestHeader('Accept', 'application/json');
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve();
        return;
      }
      let body: unknown = null;
      try {
        body = JSON.parse(request.responseText);
      } catch {
        // not the API's error shape (a proxy's page, for example): apiErrorFrom reads the status alone
      }
      reject(apiErrorFrom(request.status, body));
    };
    request.onerror = () => reject(new ApiError(0, 'network_error', 'The server could not be reached.'));
    request.onabort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal?.addEventListener('abort', () => request.abort(), { once: true });
    request.send(form);
  });
}
