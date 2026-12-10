import { useEffect, useState } from 'react';
import { ApiError } from '../api/errors';
import { getCareers, getJob } from '../api/website';
import type { Job, JobSummary } from '../data/job';

export type CareersState = { status: 'loading' } | { status: 'ready'; jobs: JobSummary[] } | { status: 'error' };

/** The jobs taking applications, for the careers page. */
export function useCareers(): CareersState {
  const [state, setState] = useState<CareersState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    getCareers(controller.signal)
      .then((jobs) => setState({ status: 'ready', jobs }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error('Jobs failed to load', error);
        setState({ status: 'error' });
      });
    return () => controller.abort();
  }, []);

  return state;
}

/** `closed`: the API no longer shows the job (it closed, or its link is wrong), which it answers with a 404. */
export type JobState = { status: 'loading' } | { status: 'ready'; job: Job } | { status: 'closed' } | { status: 'error' };

/** One job, while a job's address is open; `slug` is null on every other page. */
export function useJob(slug: string | null): JobState {
  // kept with the slug it is for, so moving to another job reads as loading until that one arrives
  const [loaded, setLoaded] = useState<{ slug: string; state: JobState } | null>(null);

  useEffect(() => {
    if (slug === null) return;
    const controller = new AbortController();
    getJob(slug, controller.signal)
      .then((job) => setLoaded({ slug, state: { status: 'ready', job } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 404) {
          setLoaded({ slug, state: { status: 'closed' } });
          return;
        }
        console.error('The job failed to load', error);
        setLoaded({ slug, state: { status: 'error' } });
      });
    return () => controller.abort();
  }, [slug]);

  return loaded !== null && loaded.slug === slug ? loaded.state : { status: 'loading' };
}
