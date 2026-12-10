/** A job opening, as the careers endpoints of the public website API send it (`docs/talent.md` in the API repository). */

export type JobWorkplace = 'on_site' | 'hybrid' | 'remote';

export type JobContractType = 'full_time' | 'part_time' | 'contract' | 'internship';

/** Whether a job's form asks for a portfolio link. */
export type JobPortfolio = 'not_asked' | 'optional' | 'required';

export const workplaceLabel: Record<JobWorkplace, string> = { on_site: 'On site', hybrid: 'Hybrid', remote: 'Remote' };

export const contractTypeLabel: Record<JobContractType, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  contract: 'Contract',
  internship: 'Internship',
};

export const portfolioLabel: Record<JobPortfolio, string> = { not_asked: 'Not asked', optional: 'Optional', required: 'Required' };

/** A month's pay: a range, or only its bottom or top. */
export interface JobPay {
  min: number | null;
  max: number | null;
  /** ISO 4217, upper case ("USD"). */
  currency: string;
}

export interface JobSummary {
  /** The job's address is `/careers/<slug>`; it stays the same once the job has opened. */
  slug: string;
  title: string;
  city: string;
  country: string;
  /** ISO 3166-1 alpha-2, upper case ("LB"). */
  countryCode: string;
  workplace: JobWorkplace;
  contractType: JobContractType;
  /** Null when the job doesn't show its pay. */
  pay: JobPay | null;
  /** The last day it takes applications (`2027-01-31`), or null when it has none. */
  closesOn: string | null;
  /** When it was posted, an ISO date and time. */
  openedAt: string;
}

export interface Job {
  summary: JobSummary;
  description: string;
  mustHave: string[];
  niceToHave: string[];
  portfolio: JobPortfolio;
}
