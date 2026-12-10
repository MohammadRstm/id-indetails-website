// Each page of the website with its own status, title, tags and text (README, "Search engines").
//
// The site is a single-page app: on its own, every address would get the same empty index.html. So before answering
// a page, nginx asks the API how it reads (GET /api/public/website/page?path=, through /__page), puts the API's head
// tags between the <!--page-head--> markers, its text into <div id="root">, and answers with the page's own status:
// 404 for an address that is no page, 503 while the website is under construction. The app replaces the text once it
// runs; crawlers that run no scripts read it as it is.
//
// If the API doesn't answer as expected, the page is served as it was built, with 200: the website never goes down
// with the API.

import fs from 'fs';

const TEMPLATE = '/usr/share/nginx/html/index.html';
const HEAD = /<!--page-head-->[\s\S]*?<!--\/page-head-->/;
const BODY = '<!--page-body-->';
const STATUSES = [200, 404, 503];
/** How long a crawler should wait before trying a page again while the website is under construction, in seconds. */
const RETRY_AFTER = '3600';

async function page(r) {
  const html = fs.readFileSync(TEMPLATE, 'utf8');
  const described = await describe(r);
  r.headersOut['Content-Type'] = 'text/html; charset=utf-8';
  // checked on every visit, so a new deployment or a project's change shows at once
  r.headersOut['Cache-Control'] = 'no-cache';
  if (!described) {
    r.return(200, html);
    return;
  }

  if (described.status === 503) r.headersOut['Retry-After'] = RETRY_AFTER;
  // replaced through functions, so a "$" in a project's text is never read as a replacement pattern
  r.return(described.status, html.replace(HEAD, () => described.head).replace(BODY, () => described.body));
}

/** The page as the API describes it, or null when the API doesn't answer as expected. */
async function describe(r) {
  try {
    const reply = await r.subrequest('/__page', { args: `path=${encodeURIComponent(r.uri)}` });
    if (reply.status !== 200) {
      r.warn(`page: the API answered ${reply.status}`);
      return null;
    }

    const described = JSON.parse(reply.responseText);
    const valid = STATUSES.includes(described.status) && typeof described.head === 'string' && typeof described.body === 'string';
    if (!valid) r.warn('page: the API answered an unexpected page');
    return valid ? described : null;
  } catch (error) {
    r.warn(`page: ${error}`);
    return null;
  }
}

export default { page };
