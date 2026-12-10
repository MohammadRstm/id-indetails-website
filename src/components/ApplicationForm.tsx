import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { postApplication } from '../api/website';
import type { Page } from '../hooks/useSiteRoute';
import {
  applicationFailure,
  applicationForm,
  checkCv,
  CV_ACCEPT,
  emptyApplication,
  payCurrencies,
  validateApplication,
  type ApplicationErrors,
  type ApplicationField,
  type ApplicationValues,
  type FormJob,
} from '../lib/application';
import { PageLink } from './PageLink';

type SendState =
  | { status: 'idle' }
  /** `progress`: the share of the upload sent, 0 to 1. */
  | { status: 'sending'; progress: number }
  | { status: 'sent'; email: string }
  | { status: 'failed'; reason: 'closed' | 'limit' | 'busy' | 'failed' };

type TextField = 'name' | 'email' | 'phone' | 'city' | 'country';

const PERSON_FIELDS: { name: TextField; label: string; type: string; autoComplete: string; optional?: boolean }[] = [
  { name: 'name', label: 'Full name', type: 'text', autoComplete: 'name' },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
  { name: 'phone', label: 'Phone (WhatsApp)', type: 'tel', autoComplete: 'tel', optional: true },
  { name: 'city', label: 'City you live in', type: 'text', autoComplete: 'address-level2', optional: true },
  { name: 'country', label: 'Country you live in', type: 'text', autoComplete: 'country-name', optional: true },
];

const FAILED: Record<'limit' | 'busy' | 'failed', string> = {
  limit: 'You have sent as many applications as you can today from this email address. Please try again tomorrow.',
  busy: 'Many applications have been sent from your connection in the last hour. Please try again later.',
  failed: 'Your application could not be sent. Check your connection and try again.',
};

interface ApplicationFormProps {
  /** The job applied for; null for the general form ("send us your CV"). */
  job: FormJob | null;
  /** The channel the visitor's link came from (`?source=`), sent with the application. */
  source: string | null;
  onNavigate: (page: Page) => void;
}

/**
 * A job application, or a general one: the person's details, the CV (checked
 * for its type and size as soon as it is chosen, before any upload), a few
 * questions, and their agreement to the privacy notice. The upload shows its
 * progress, for slow connections. Nothing here asks for a photo, a date of
 * birth, gender, marital status, nationality or religion.
 */
export function ApplicationForm({ job, source, onNavigate }: ApplicationFormProps) {
  const [values, setValues] = useState<ApplicationValues>(() => emptyApplication(job));
  const [cv, setCv] = useState<File | null>(null);
  const [errors, setErrors] = useState<ApplicationErrors>({});
  const [send, setSend] = useState<SendState>({ status: 'idle' });
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const sending = useRef<AbortController | null>(null);

  useEffect(() => () => sending.current?.abort(), []);
  useEffect(() => {
    if (send.status === 'sent') doneRef.current?.focus();
  }, [send.status]);

  // A corrected field stops showing its error as soon as it is valid.
  const recheck = (next: ApplicationValues, nextCv: File | null, field: ApplicationField) => {
    if (errors[field]) setErrors((current) => ({ ...current, [field]: validateApplication(next, nextCv, job)[field] }));
  };

  const change = <K extends keyof ApplicationValues>(field: K, value: ApplicationValues[K]) => {
    const next = { ...values, [field]: value };
    setValues(next);
    if (field !== 'expectedPayCurrency' && field !== 'keepForFuture' && field !== 'website') recheck(next, cv, field as ApplicationField);
  };

  const update = (field: TextField | 'earliestStart' | 'expectedPay' | 'portfolioUrl' | 'heardFrom' | 'expectedPayCurrency') =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => change(field, event.target.value);

  // The type and size are checked as soon as a file is chosen, so a wrong one is caught before a long upload.
  const chooseCv = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setCv(file);
    setErrors((current) => ({ ...current, cv: checkCv(file) }));
  };

  const showErrors = (found: ApplicationErrors): boolean => {
    setErrors(found);
    const firstInvalid = (Object.keys(found) as ApplicationField[]).find((field) => found[field]);
    if (firstInvalid) formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
    return Boolean(firstInvalid);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (send.status === 'sending' || showErrors(validateApplication(values, cv, job)) || !cv) return;
    const controller = new AbortController();
    sending.current = controller;
    setSend({ status: 'sending', progress: 0 });
    try {
      await postApplication(
        applicationForm(values, cv, cv.name, job, source),
        (progress) => setSend({ status: 'sending', progress }),
        controller.signal,
      );
      setSend({ status: 'sent', email: values.email.trim() });
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      const failure = applicationFailure(error);
      if (failure.kind === 'fields') {
        setSend({ status: 'idle' });
        showErrors(failure.errors);
        return;
      }
      if (failure.kind === 'failed') console.error('The application failed to send', error);
      setSend({ status: 'failed', reason: failure.kind });
    }
  };

  if (send.status === 'sent') {
    return (
      <div className="application__sent">
        <h2 className="application__done" ref={doneRef} tabIndex={-1}>
          Thank you. Your application has been sent.
        </h2>
        <p className="application__note">A confirmation is on its way to {send.email}.</p>
      </div>
    );
  }

  const describedBy = (field: ApplicationField, hint?: string) =>
    [hint, errors[field] ? `apply-${field}-error` : undefined].filter(Boolean).join(' ') || undefined;
  const fieldError = (field: ApplicationField) =>
    errors[field] && (
      <p className="field__error" id={`apply-${field}-error`}>
        {errors[field]}
      </p>
    );
  const asksPortfolio = !job || job.portfolio !== 'not_asked';
  const pct = send.status === 'sending' ? Math.round(send.progress * 100) : 0;

  return (
    <form ref={formRef} className="application" noValidate onSubmit={handleSubmit} aria-labelledby="apply-title">
      <h2 className="section-title application__title" id="apply-title">
        {job ? 'Apply for this job' : 'Send us your CV'}
      </h2>

      {PERSON_FIELDS.map((field) => (
        <div key={field.name} className="field" data-invalid={Boolean(errors[field.name])}>
          <label className="field__label" htmlFor={`apply-${field.name}`}>
            {field.label}
            {field.optional && <span className="field__optional"> (optional)</span>}
          </label>
          <input
            id={`apply-${field.name}`}
            className="field__input"
            name={field.name}
            type={field.type}
            autoComplete={field.autoComplete}
            value={values[field.name]}
            onChange={update(field.name)}
            required={!field.optional}
            aria-invalid={Boolean(errors[field.name])}
            aria-describedby={describedBy(field.name)}
          />
          {fieldError(field.name)}
        </div>
      ))}

      <div className="field field--wide" data-invalid={Boolean(errors.cv)}>
        <label className="field__label" htmlFor="apply-cv">
          Your CV
        </label>
        <input
          id="apply-cv"
          className="field__file"
          name="cv"
          type="file"
          accept={CV_ACCEPT}
          onChange={chooseCv}
          required
          aria-invalid={Boolean(errors.cv)}
          aria-describedby={describedBy('cv', 'apply-cv-hint')}
        />
        <p className="field__hint" id="apply-cv-hint">
          A PDF, a Word file (.docx), or a JPG or PNG picture, up to 10 MB. There’s no need to include a photo, your date of birth,
          marital status, nationality or religion.
        </p>
        {fieldError('cv')}
      </div>

      <div className="field" data-invalid={Boolean(errors.earliestStart)}>
        <label className="field__label" htmlFor="apply-earliestStart">
          Earliest start date<span className="field__optional"> (optional)</span>
        </label>
        <input
          id="apply-earliestStart"
          className="field__input"
          name="earliestStart"
          type="date"
          value={values.earliestStart}
          onChange={update('earliestStart')}
          aria-invalid={Boolean(errors.earliestStart)}
          aria-describedby={describedBy('earliestStart')}
        />
        {fieldError('earliestStart')}
      </div>

      <div className="field" data-invalid={Boolean(errors.expectedPay)}>
        <label className="field__label" htmlFor="apply-expectedPay">
          Expected monthly pay<span className="field__optional"> (optional)</span>
        </label>
        <div className="field__group">
          <input
            id="apply-expectedPay"
            className="field__input"
            name="expectedPay"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={values.expectedPay}
            onChange={update('expectedPay')}
            aria-invalid={Boolean(errors.expectedPay)}
            aria-describedby={describedBy('expectedPay')}
          />
          <select
            className="field__input field__currency"
            name="expectedPayCurrency"
            aria-label="Currency"
            value={values.expectedPayCurrency}
            onChange={update('expectedPayCurrency')}
          >
            {payCurrencies(job).map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
        {fieldError('expectedPay')}
      </div>

      {job && (
        <fieldset
          className="field field--wide choice"
          data-invalid={Boolean(errors.rightToWork)}
          aria-describedby={describedBy('rightToWork')}
        >
          <legend className="field__label">Can you work in {job.country}?</legend>
          {(
            [
              ['yes', 'Yes'],
              ['needs_visa', 'I would need a visa or work permit'],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="choice__option">
              <input
                type="radio"
                name="rightToWork"
                value={value}
                checked={values.rightToWork === value}
                onChange={() => change('rightToWork', value)}
              />
              <span>{label}</span>
            </label>
          ))}
          {fieldError('rightToWork')}
        </fieldset>
      )}

      {asksPortfolio && (
        <div className="field field--wide" data-invalid={Boolean(errors.portfolioUrl)}>
          <label className="field__label" htmlFor="apply-portfolioUrl">
            Link to your portfolio
            {job?.portfolio !== 'required' && <span className="field__optional"> (optional)</span>}
          </label>
          <input
            id="apply-portfolioUrl"
            className="field__input"
            name="portfolioUrl"
            type="url"
            placeholder="https://"
            autoComplete="url"
            value={values.portfolioUrl}
            onChange={update('portfolioUrl')}
            required={job?.portfolio === 'required'}
            aria-invalid={Boolean(errors.portfolioUrl)}
            aria-describedby={describedBy('portfolioUrl')}
          />
          {fieldError('portfolioUrl')}
        </div>
      )}

      <div className="field field--wide" data-invalid={Boolean(errors.heardFrom)}>
        <label className="field__label" htmlFor="apply-heardFrom">
          {job ? 'How did you hear about this job?' : 'How did you hear about us?'}
          <span className="field__optional"> (optional)</span>
        </label>
        <input
          id="apply-heardFrom"
          className="field__input"
          name="heardFrom"
          type="text"
          autoComplete="off"
          value={values.heardFrom}
          onChange={update('heardFrom')}
          aria-invalid={Boolean(errors.heardFrom)}
          aria-describedby={describedBy('heardFrom')}
        />
        {fieldError('heardFrom')}
      </div>

      <div className="application__notice field--wide" id="apply-notice">
        <p>
          Only the people at ID-Indetails who handle hiring see your answers and CV, in our own hiring system. An AI tool may help us
          read your CV against the job’s requirements, but a person reads every application and makes every decision.
        </p>
        <p>
          We delete your application six months after the job closes (or after you send it, when it is for no particular job), or
          after 12 months if you ask us below to keep your CV for other roles. You can ask us to delete it sooner at any time.{' '}
          <a href="/privacy#applicants" target="_blank" rel="noopener">
            Read the privacy notice for applicants
          </a>
          .
        </p>
      </div>

      <div className="field field--wide" data-invalid={Boolean(errors.consent)}>
        <label className="check">
          <input
            type="checkbox"
            name="consent"
            checked={values.consent}
            onChange={(event) => change('consent', event.target.checked)}
            aria-invalid={Boolean(errors.consent)}
            aria-describedby={describedBy('consent', 'apply-notice')}
          />
          <span>I agree to the privacy notice for applicants.</span>
        </label>
        {fieldError('consent')}
      </div>

      <div className="field field--wide">
        <label className="check">
          <input type="checkbox" name="keepForFuture" checked={values.keepForFuture} onChange={(event) => change('keepForFuture', event.target.checked)} />
          <span>Keep my CV for 12 months, and consider me for other roles.</span>
        </label>
      </div>

      {/* Honeypot: hidden from people and from assistive technology; only bots fill it in. */}
      <div className="contact-form__trap" aria-hidden="true">
        <label htmlFor="apply-website">Leave this field empty</label>
        <input
          id="apply-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={(event) => change('website', event.target.value)}
        />
      </div>

      <div className="contact-form__footer field--wide">
        <button type="submit" className="button" disabled={send.status === 'sending'}>
          {send.status === 'sending' ? 'Sending…' : 'Send application'}
        </button>
        {send.status === 'sending' && (
          <div className="application__progress">
            <progress max={100} value={pct} aria-labelledby="apply-progress" />
            <span id="apply-progress">{pct < 100 ? `Uploading your CV, ${pct}%` : 'Saving your application…'}</span>
          </div>
        )}
        <p className="contact-form__status" role="status" data-tone={send.status === 'failed' ? 'error' : undefined}>
          {send.status === 'failed' &&
            (send.reason === 'closed' ? (
              <>
                This job stopped taking applications. You can still send us your CV from the{' '}
                <PageLink page="careers" onNavigate={onNavigate}>
                  careers page
                </PageLink>
                .
              </>
            ) : (
              FAILED[send.reason]
            ))}
        </p>
      </div>
    </form>
  );
}
