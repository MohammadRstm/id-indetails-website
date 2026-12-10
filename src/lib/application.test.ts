import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/errors';
import {
  APPLICANT_NOTICE_VERSION,
  applicationFailure,
  applicationForm,
  checkCv,
  CV_MAX_BYTES,
  emptyApplication,
  fileSizeText,
  payCurrencies,
  sourceFrom,
  validateApplication,
  type ApplicationValues,
  type FormJob,
} from './application';

const job: FormJob = { slug: 'site-engineer', country: 'Lebanon', portfolio: 'optional', payCurrency: 'EUR' };
const pdf = { name: 'Rana Khoury CV.PDF', size: 240_000 };

const filled = (change: Partial<ApplicationValues> = {}): ApplicationValues => ({
  ...emptyApplication(job),
  name: '  Rana Khoury ',
  email: 'rana@example.com',
  rightToWork: 'yes',
  consent: true,
  ...change,
});

describe('checkCv', () => {
  it('takes a PDF, a Word file and a picture, whatever the case of its name', () => {
    for (const name of ['cv.pdf', 'CV.DOCX', 'scan.jpg', 'scan.jpeg', 'scan.png']) {
      expect(checkCv({ name, size: 1000 }), name).toBeUndefined();
    }
    expect(checkCv({ name: 'cv.pdf', size: CV_MAX_BYTES })).toBeUndefined();
  });

  it('refuses no file, another type, an empty file and one over 10 MB', () => {
    expect(checkCv(null)).toBe('Choose your CV.');
    expect(checkCv({ name: 'cv.doc', size: 1000 })).toMatch(/PDF, a Word file/);
    expect(checkCv({ name: 'cv.pdf.exe', size: 1000 })).toMatch(/PDF, a Word file/);
    expect(checkCv({ name: 'cv.pdf', size: 0 })).toMatch(/empty/);
    expect(checkCv({ name: 'cv.pdf', size: 12 * 1024 * 1024 })).toBe('This file is 12.0 MB. Your CV must be 10 MB or smaller.');
  });
});

describe('fileSizeText', () => {
  it('says sizes in KB under a megabyte and in MB above', () => {
    expect(fileSizeText(200)).toBe('1 KB');
    expect(fileSizeText(640 * 1024)).toBe('640 KB');
    expect(fileSizeText(2.45 * 1024 * 1024)).toBe('2.5 MB');
  });
});

describe('payCurrencies', () => {
  it('offers the job’s currency first, once', () => {
    expect(payCurrencies(job)).toEqual(['EUR', 'USD', 'LBP']);
    expect(payCurrencies({ ...job, payCurrency: 'GHS' })).toEqual(['GHS', 'USD', 'EUR', 'LBP']);
    expect(payCurrencies(null)).toEqual(['USD', 'EUR', 'LBP']);
    expect(emptyApplication(job).expectedPayCurrency).toBe('EUR');
  });
});

describe('validateApplication', () => {
  it('passes a filled-in application', () => {
    expect(validateApplication(filled(), pdf, job)).toEqual({});
  });

  it('asks for the name, the email, the CV and the agreement', () => {
    const errors = validateApplication({ ...emptyApplication(job), rightToWork: 'yes' }, null, job);
    expect(Object.keys(errors).sort()).toEqual(['consent', 'cv', 'email', 'name']);
  });

  it('asks a job’s applicants whether they can work in its country, but not the general form’s', () => {
    expect(validateApplication(filled({ rightToWork: '' }), pdf, job).rightToWork).toBe('Say whether you can work in Lebanon.');
    expect(validateApplication(filled({ rightToWork: '' }), pdf, null)).toEqual({});
  });

  it('follows the job’s portfolio rule', () => {
    const required = { ...job, portfolio: 'required' as const };
    expect(validateApplication(filled(), pdf, required).portfolioUrl).toBe('This job asks for a link to your portfolio.');
    expect(validateApplication(filled({ portfolioUrl: 'https://rana.example/work' }), pdf, required)).toEqual({});
    expect(validateApplication(filled({ portfolioUrl: 'rana.example' }), pdf, job).portfolioUrl).toMatch(/https:/);
    expect(validateApplication(filled({ portfolioUrl: 'javascript:alert(1)' }), pdf, job).portfolioUrl).toMatch(/https:/);
    // a job that doesn't ask for one ignores whatever is there
    expect(validateApplication(filled({ portfolioUrl: 'nonsense' }), pdf, { ...job, portfolio: 'not_asked' })).toEqual({});
  });

  it('checks the optional answers only when they are given', () => {
    const errors = validateApplication(
      filled({ phone: 'call me', expectedPay: 'a lot', earliestStart: '2027-13-45', city: 'x'.repeat(101), heardFrom: 'y'.repeat(101) }),
      pdf,
      job,
    );
    expect(Object.keys(errors).sort()).toEqual(['city', 'earliestStart', 'expectedPay', 'heardFrom', 'phone']);
    expect(validateApplication(filled({ phone: '+961 70 123 456', expectedPay: '1,500', earliestStart: '2027-01-04' }), pdf, job)).toEqual({});
  });
});

describe('applicationForm', () => {
  const cv = new Blob(['%PDF-1.7'], { type: 'application/pdf' });

  it('sends the answers trimmed, leaves out the empty ones, and adds the job, the source, the notice and the CV', () => {
    const form = applicationForm(
      filled({ city: ' Jounieh ', expectedPay: '1,500', earliestStart: '2027-01-04', keepForFuture: true }),
      cv,
      'rana-cv.pdf',
      job,
      'linkedin',
    );
    const entries = Object.fromEntries([...form.entries()].filter(([key]) => key !== 'cv'));
    expect(entries).toEqual({
      job: 'site-engineer',
      name: 'Rana Khoury',
      email: 'rana@example.com',
      city: 'Jounieh',
      earliestStart: '2027-01-04',
      expectedPay: '1500',
      expectedPayCurrency: 'EUR',
      rightToWork: 'yes',
      source: 'linkedin',
      consent: 'true',
      privacyNoticeVersion: APPLICANT_NOTICE_VERSION,
      keepForFuture: 'true',
      website: '',
    });
    expect((form.get('cv') as File).name).toBe('rana-cv.pdf');
  });

  it('sends no job, right to work or source for a general application, and the honeypot as it is', () => {
    const form = applicationForm(filled({ website: 'http://spam.example' }), cv, 'cv.pdf', null, null);
    expect(form.has('job')).toBe(false);
    expect(form.has('rightToWork')).toBe(false);
    expect(form.has('source')).toBe(false);
    expect(form.has('expectedPay')).toBe(false);
    expect(form.get('website')).toBe('http://spam.example');
  });

  it('leaves out a portfolio link the job doesn’t ask for', () => {
    const values = filled({ portfolioUrl: 'https://rana.example' });
    expect(applicationForm(values, cv, 'cv.pdf', job, null).get('portfolioUrl')).toBe('https://rana.example');
    expect(applicationForm(values, cv, 'cv.pdf', { ...job, portfolio: 'not_asked' }, null).has('portfolioUrl')).toBe(false);
  });
});

describe('sourceFrom', () => {
  it('reads the channel a link was shared on, in lower case', () => {
    expect(sourceFrom('?source=linkedin')).toBe('linkedin');
    expect(sourceFrom('?utm_medium=x&source=WhatsApp')).toBe('whatsapp');
    expect(sourceFrom('?source=job_board-2')).toBe('job_board-2');
  });

  it('ignores a missing or unusable source', () => {
    for (const search of ['', '?source=', '?source=linked in', '?source=<script>', `?source=${'a'.repeat(51)}`]) {
      expect(sourceFrom(search), search).toBeNull();
    }
  });
});

describe('applicationFailure', () => {
  const failed = (status: number, code: string, fieldErrors: Record<string, string[]> = {}, message = 'Message.') =>
    applicationFailure(new ApiError(status, code, message, fieldErrors));

  it('shows field errors beside their fields, the currency’s beside the pay', () => {
    expect(failed(400, 'validation_failed', { email: ['Enter a valid email.'], expectedPayCurrency: ['Choose the currency.'] })).toEqual({
      kind: 'fields',
      errors: { email: 'Enter a valid email.', expectedPay: 'Choose the currency.' },
    });
  });

  it('shows a refused file beside the CV', () => {
    expect(failed(422, 'file_type_not_allowed', {}, 'Send your CV as a PDF.')).toEqual({ kind: 'fields', errors: { cv: 'Send your CV as a PDF.' } });
    expect(failed(422, 'file_too_large', {}, 'Too large.')).toEqual({ kind: 'fields', errors: { cv: 'Too large.' } });
    expect(failed(413, 'http_error')).toMatchObject({ kind: 'fields', errors: { cv: expect.stringMatching(/10 MB/) } });
  });

  it('tells a closed job, the daily limit and a busy connection apart from other failures', () => {
    expect(failed(422, 'job_closed')).toEqual({ kind: 'closed' });
    expect(failed(422, 'application_limit')).toEqual({ kind: 'limit' });
    expect(failed(429, 'too_many_requests')).toEqual({ kind: 'busy' });
    expect(failed(503, 'storage_unavailable')).toEqual({ kind: 'failed' });
    expect(failed(400, 'validation_failed', { privacyNoticeVersion: ['Required.'] })).toEqual({ kind: 'failed' });
    expect(applicationFailure(new Error('boom'))).toEqual({ kind: 'failed' });
  });
});
