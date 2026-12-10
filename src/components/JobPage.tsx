import { useEffect } from 'react';
import type { Job } from '../data/job';
import type { JobState } from '../hooks/useCareers';
import type { Page } from '../hooks/useSiteRoute';
import { dayText, hasJobPosting, jobFacts, jobPosting, payText } from '../lib/jobs';
import { ApplicationForm } from './ApplicationForm';
import { ArrowLeftIcon, ArrowRightIcon } from './icons';
import { PageLink } from './PageLink';

interface JobPageProps {
  state: JobState;
  /** Where the visitor's link came from (`?source=`), sent with the application. */
  source: string | null;
  onNavigate: (page: Page) => void;
}

/**
 * A job's page: what it is, what it needs, and its form. A job that no longer
 * takes applications says so and offers the general form instead.
 */
export function JobPage({ state, source, onNavigate }: JobPageProps) {
  useJobPosting(state.status === 'ready' ? state.job : null);

  if (state.status === 'loading') return <main className="page" id="content" aria-busy="true" />;

  if (state.status !== 'ready') {
    const closed = state.status === 'closed';
    return (
      <main className="page" id="content">
        <header className="page__intro">
          <p className="eyebrow page__eyebrow">Careers</p>
          <h1 className="page__title">{closed ? 'This job is closed' : 'This job could not be loaded'}</h1>
          <p className="page__lead">
            {closed
              ? 'It no longer takes applications, or its link has changed. See the roles open now, or send us your CV for the next ones.'
              : 'Reload the page to try again, or see the roles open now.'}
          </p>
        </header>
        <PageLink page="careers" className="text-action page__action" onNavigate={onNavigate}>
          See open positions
          <ArrowRightIcon />
        </PageLink>
        {closed && (
          <section className="page__section">
            <ApplicationForm job={null} source={source} onNavigate={onNavigate} />
          </section>
        )}
      </main>
    );
  }

  const { summary, description, mustHave, niceToHave, portfolio } = state.job;
  const terms = [summary.pay && payText(summary.pay), summary.closesOn && `Apply by ${dayText(summary.closesOn)}`].filter(Boolean);

  return (
    <main className="page" id="content">
      <PageLink page="careers" className="text-action job__back" onNavigate={onNavigate}>
        <ArrowLeftIcon />
        All open positions
      </PageLink>
      <header className="page__intro">
        <p className="eyebrow page__eyebrow">Careers</p>
        <h1 className="page__title">{summary.title}</h1>
        <p className="page__lead">{jobFacts(summary)}</p>
        {terms.length > 0 && <p className="job__terms">{terms.join(' · ')}</p>}
      </header>

      <div className="job">
        <div className="job__text">
          <section aria-labelledby="job-role">
            <h2 className="section-title" id="job-role">
              The role
            </h2>
            <p className="job__description">{description}</p>
          </section>
          {mustHave.length > 0 && (
            <section aria-labelledby="job-must">
              <h2 className="section-title" id="job-must">
                What you need
              </h2>
              <ul className="job__list">
                {mustHave.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          )}
          {niceToHave.length > 0 && (
            <section aria-labelledby="job-nice">
              <h2 className="section-title" id="job-nice">
                Good to have
              </h2>
              <ul className="job__list">
                {niceToHave.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <ApplicationForm
          key={summary.slug}
          job={{ slug: summary.slug, country: summary.country, portfolio, payCurrency: summary.pay?.currency ?? null }}
          source={source}
          onNavigate={onNavigate}
        />
      </div>
    </main>
  );
}

/**
 * The job as schema.org JobPosting data in the page's head while it is open, for Google's job search. Google reads
 * data added by the page's script; a closed job's page has none, so the job leaves the search. When the server
 * already put this job's JobPosting in the head (the job the visit landed on), the page adds none of its own.
 */
function useJobPosting(job: Job | null) {
  useEffect(() => {
    if (!job) return;
    const posting = jobPosting(job, window.location.origin);
    const existing = [...document.head.querySelectorAll('script[type="application/ld+json"]')].map((tag) => tag.textContent ?? '');
    if (hasJobPosting(existing, String(posting.url))) return;
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(posting);
    document.head.appendChild(script);
    return () => script.remove();
  }, [job]);
}
