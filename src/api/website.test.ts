import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './errors';
import { apiJob, apiJobSummary, apiProject } from './fixtures';
import { getCareers, getContactInfo, getJob, getProject, getProjects, postApplication, postContactMessage } from './website';

const json = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stubFetch(response: Response | Error) {
  const fetchMock = vi.fn((input: string, init?: RequestInit) => {
    void input;
    void init;
    return response instanceof Error ? Promise.reject(response) : Promise.resolve(response);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('website API client', () => {
  it('reads the projects from the public website API', async () => {
    const fetchMock = stubFetch(json(200, [apiProject]));
    const projects = await getProjects();
    expect(projects.map((project) => project.slug)).toEqual(['aegean-cliff-villa']);
    expect(fetchMock).toHaveBeenCalledWith('/api/public/website/projects', expect.objectContaining({ headers: { Accept: 'application/json' } }));
  });

  it('asks for one project by its slug, escaped', async () => {
    const fetchMock = stubFetch(json(200, apiProject));
    await getProject('aegean-cliff-villa');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/public/website/projects/aegean-cliff-villa');
  });

  it('turns an error reply into an ApiError', async () => {
    stubFetch(json(404, { code: 'not_found', message: 'No such project.' }));
    await expect(getProject('missing')).rejects.toMatchObject({ status: 404, code: 'not_found', message: 'No such project.' });
  });

  it('reports a server it cannot reach as a network error', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    await expect(getContactInfo()).rejects.toMatchObject({ status: 0, code: 'network_error' });
  });

  it('reports a reply it cannot read as a bad response', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(json(200, { email: 42 }));
    await expect(getContactInfo()).rejects.toMatchObject({ code: 'bad_response' });
  });

  it('lets an abort through as an abort', async () => {
    stubFetch(new DOMException('Aborted', 'AbortError'));
    await expect(getProjects()).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('posts the contact form as JSON, honeypot included, and accepts 202', async () => {
    const fetchMock = stubFetch(new Response(null, { status: 202 }));
    const message = { name: 'Rana', email: 'rana@example.com', phone: '', message: 'A villa near Batroun.', website: '' };
    await expect(postContactMessage(message)).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/public/website/contact-messages');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual(message);
  });

  it('passes field errors back from a rejected contact form', async () => {
    stubFetch(json(400, { code: 'validation_failed', message: 'Check the form.', errors: { email: ['Enter a valid email.'] } }));
    const error = await postContactMessage({ name: 'R', email: 'x', phone: '', message: 'A villa near Batroun.', website: '' }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).fieldErrors.email).toEqual(['Enter a valid email.']);
  });
});

describe('careers', () => {
  it('reads the open jobs and one job by its slug', async () => {
    const fetchMock = stubFetch(json(200, { jobs: [apiJobSummary] }));
    expect((await getCareers()).map((job) => job.slug)).toEqual(['site-engineer']);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/public/website/careers');

    stubFetch(json(200, apiJob));
    expect((await getJob('site-engineer')).summary.title).toBe('Site engineer');
  });

  it('reads a closed job as a 404', async () => {
    stubFetch(json(404, { code: 'not_found', message: 'No such job.' }));
    await expect(getJob('site-engineer')).rejects.toMatchObject({ status: 404 });
  });
});

/** Just enough of XMLHttpRequest for the upload: it records what was sent and answers as a test says. */
class FakeRequest {
  static last: FakeRequest | null = null;
  method = '';
  url = '';
  headers: Record<string, string> = {};
  body: unknown = null;
  status = 0;
  responseText = '';
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor() {
    FakeRequest.last = this;
  }

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  send(body: unknown) {
    this.body = body;
  }

  abort() {
    this.onabort?.();
  }

  answer(status: number, body?: unknown) {
    this.status = status;
    this.responseText = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
    this.onload?.();
  }
}

describe('postApplication', () => {
  const sent = () => {
    vi.stubGlobal('XMLHttpRequest', FakeRequest);
    const form = new FormData();
    form.append('name', 'Rana');
    const progress: number[] = [];
    const reply = postApplication(form, (share) => progress.push(share));
    return { form, progress, reply, request: FakeRequest.last! };
  };

  it('posts the form to the careers endpoint, reports the upload and accepts 202', async () => {
    const { form, progress, reply, request } = sent();
    expect(request.method).toBe('POST');
    expect(request.url).toBe('/api/public/website/careers/applications');
    expect(request.body).toBe(form);
    request.upload.onprogress?.({ lengthComputable: true, loaded: 250, total: 1000 });
    request.upload.onprogress?.({ lengthComputable: false, loaded: 0, total: 0 });
    request.answer(202);
    await expect(reply).resolves.toBeUndefined();
    expect(progress).toEqual([0.25]);
  });

  it('passes field errors back', async () => {
    const { reply, request } = sent();
    request.answer(400, { code: 'validation_failed', message: 'Check the form.', errors: { email: ['Enter a valid email.'] } });
    const error = await reply.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).fieldErrors.email).toEqual(['Enter a valid email.']);
  });

  it('reads a reply in another shape, such as the proxy refusing a big file, by its status', async () => {
    const { reply, request } = sent();
    request.answer(413, '<html>413 Request Entity Too Large</html>');
    await expect(reply).rejects.toMatchObject({ status: 413, code: 'http_error' });
  });

  it('reports a lost connection as a network error, and an abort as an abort', async () => {
    const lost = sent();
    lost.request.onerror?.();
    await expect(lost.reply).rejects.toMatchObject({ status: 0, code: 'network_error' });

    vi.stubGlobal('XMLHttpRequest', FakeRequest);
    const controller = new AbortController();
    const reply = postApplication(new FormData(), () => {}, controller.signal);
    controller.abort();
    await expect(reply).rejects.toMatchObject({ name: 'AbortError' });
  });
});
