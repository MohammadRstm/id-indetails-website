import { describe, expect, it } from 'vitest';
import { apiJob } from '../api/fixtures';
import { parseJob } from '../api/parsers';
import type { Job } from '../data/job';
import { dayText, hasJobPosting, jobFacts, jobPosting, payText } from './jobs';

const job: Job = parseJob(apiJob);
const withSummary = (change: Partial<Job['summary']>): Job => ({ ...job, summary: { ...job.summary, ...change } });

describe('payText', () => {
  it('says a range, a bottom, a top or a single amount, by the month', () => {
    expect(payText({ min: 1500, max: 2500, currency: 'USD' })).toBe('$1,500–$2,500 a month');
    expect(payText({ min: 1500, max: null, currency: 'USD' })).toBe('From $1,500 a month');
    expect(payText({ min: null, max: 2500, currency: 'EUR' })).toBe('Up to €2,500 a month');
    expect(payText({ min: 2000, max: 2000, currency: 'USD' })).toBe('$2,000 a month');
  });
});

describe('dayText', () => {
  it('says the day the API gives, whatever the time zone', () => {
    expect(dayText('2027-01-31')).toBe('31 January 2027');
    expect(dayText('2027-03-01')).toBe('1 March 2027');
  });
});

describe('jobFacts', () => {
  it('says where, how and on what contract', () => {
    expect(jobFacts(job.summary)).toBe('Beirut, Lebanon · On site · Full time');
  });
});

describe('jobPosting', () => {
  const origin = 'https://id-indetails.example';

  it('describes the job for Google’s job search', () => {
    expect(jobPosting(job, origin)).toEqual({
      '@context': 'https://schema.org/',
      '@type': 'JobPosting',
      title: 'Site engineer',
      description:
        '<p>Run our residential sites from the slab to the keys.</p><p>You report to the head of execution.</p>' +
        '<p>What you need:</p><ul><li>Five years on residential sites</li><li>A civil engineering degree</li></ul>' +
        '<p>Good to have:</p><ul><li>AutoCAD</li></ul>',
      datePosted: '2026-12-01T09:00:00',
      validThrough: '2027-01-31T23:59:59',
      employmentType: 'FULL_TIME',
      hiringOrganization: { '@type': 'Organization', name: 'ID-Indetails', sameAs: origin },
      jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Beirut', addressCountry: 'LB' } },
      baseSalary: {
        '@type': 'MonetaryAmount',
        currency: 'USD',
        value: { '@type': 'QuantitativeValue', minValue: 1500, maxValue: 2500, unitText: 'MONTH' },
      },
      directApply: true,
      url: `${origin}/careers/site-engineer`,
    });
  });

  it('names the country people can apply from for a remote job, instead of a place of work', () => {
    const posting = jobPosting(withSummary({ workplace: 'remote' }), origin);
    expect(posting.jobLocation).toBeUndefined();
    expect(posting.jobLocationType).toBe('TELECOMMUTE');
    expect(posting.applicantLocationRequirements).toEqual({ '@type': 'Country', name: 'Lebanon' });
  });

  it('leaves out a pay that isn’t shown and a closing day there isn’t, and gives one amount as a value', () => {
    const posting = jobPosting(withSummary({ pay: null, closesOn: null, contractType: 'internship' }), origin);
    expect(posting.baseSalary).toBeUndefined();
    expect(posting.validThrough).toBeUndefined();
    expect(posting.employmentType).toBe('INTERN');
    expect(jobPosting(withSummary({ pay: { min: 900, max: null, currency: 'USD' } }), origin).baseSalary).toMatchObject({
      value: { value: 900, unitText: 'MONTH' },
    });
  });

  it('escapes the job’s text and keeps its line breaks', () => {
    const posting = jobPosting({ ...job, description: 'Sites <b>&</b> "keys"\nLine two', mustHave: ['<script>'], niceToHave: [] }, origin);
    expect(posting.description).toBe(
      '<p>Sites &lt;b&gt;&amp;&lt;/b&gt; &quot;keys&quot;<br>Line two</p><p>What you need:</p><ul><li>&lt;script&gt;</li></ul>',
    );
  });
});

describe('hasJobPosting', () => {
  const url = 'https://id-indetails.example/careers/site-engineer';
  const organization = { '@type': 'Organization', '@id': 'https://id-indetails.example/#organization', name: 'ID-Indetails' };
  const posting = { '@type': 'JobPosting', '@id': `${url}#job`, title: 'Site engineer', url };

  it('finds the job the server described, in a graph or on its own', () => {
    expect(hasJobPosting([JSON.stringify({ '@context': 'https://schema.org', '@graph': [organization, posting] })], url)).toBe(true);
    expect(hasJobPosting([JSON.stringify(organization), JSON.stringify(posting)], url)).toBe(true);
    expect(hasJobPosting([JSON.stringify([organization, posting])], url)).toBe(true);
  });

  it('matches the job by its path, whichever of the site’s names the server used', () => {
    const www = { ...posting, url: 'https://www.id-indetails.example/careers/site-engineer' };
    expect(hasJobPosting([JSON.stringify({ '@graph': [www] })], url)).toBe(true);
    expect(hasJobPosting([JSON.stringify({ '@graph': [{ ...posting, url: 42 }] })], url)).toBe(false);
  });

  it('adds the job when the head describes another job, or none', () => {
    const other = { ...posting, url: 'https://id-indetails.example/careers/architect' };
    expect(hasJobPosting([JSON.stringify({ '@graph': [organization, other] })], url)).toBe(false);
    expect(hasJobPosting([JSON.stringify({ '@graph': [organization] })], url)).toBe(false);
    expect(hasJobPosting([], url)).toBe(false);
  });

  it('skips a script that is not valid JSON', () => {
    expect(hasJobPosting(['{ not json', JSON.stringify(posting)], url)).toBe(true);
    expect(hasJobPosting(['{ not json', 'null', '42'], url)).toBe(false);
  });
});
