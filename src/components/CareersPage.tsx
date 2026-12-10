import { useCareers } from '../hooks/useCareers';
import type { Page } from '../hooks/useSiteRoute';
import { dayText, jobFacts, payText } from '../lib/jobs';
import { ApplicationForm } from './ApplicationForm';
import { ArrowRightIcon } from './icons';
import { JobLink } from './PageLink';

interface CareersPageProps {
  /** Where the visitor's link came from (`?source=`), sent with an application. */
  source: string | null;
  onNavigate: (page: Page) => void;
  onOpenJob: (slug: string) => void;
}

/** The jobs taking applications, each with its own page, and the general form for everyone else. */
export function CareersPage({ source, onNavigate, onOpenJob }: CareersPageProps) {
  const careers = useCareers();

  return (
    <main className="page" id="content">
      <header className="page__intro">
        <p className="eyebrow page__eyebrow">Careers</p>
        <h1 className="page__title">Work with us.</h1>
        <p className="page__lead">See the roles open now, or send us your CV for the next ones.</p>
      </header>

      <section className="page__section" aria-labelledby="jobs-title">
        <h2 className="section-title" id="jobs-title">
          Open positions
        </h2>
        {careers.status === 'ready' && careers.jobs.length > 0 ? (
          <ul className="jobs">
            {careers.jobs.map((job) => {
              const terms = [job.pay && payText(job.pay), job.closesOn && `Apply by ${dayText(job.closesOn)}`].filter(Boolean);
              return (
                <li key={job.slug}>
                  <JobLink slug={job.slug} onOpen={onOpenJob} className="job-row">
                    <span className="job-row__title">{job.title}</span>
                    <span className="job-row__facts">{jobFacts(job)}</span>
                    {terms.length > 0 && <span className="job-row__terms">{terms.join(' · ')}</span>}
                    <ArrowRightIcon className="job-row__arrow" />
                  </JobLink>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="jobs__message" role="status">
            {careers.status === 'loading'
              ? 'Loading open positions'
              : careers.status === 'error'
                ? 'Open positions could not be loaded. Reload the page to try again.'
                : 'There are no open positions right now. You can still send us your CV below.'}
          </p>
        )}
      </section>

      <section className="page__section careers__general">
        <p className="careers__lead">Not seeing your role? Tell us what you do and send us your CV.</p>
        <ApplicationForm job={null} source={source} onNavigate={onNavigate} />
      </section>
    </main>
  );
}
