// The GitHub org page (the README in flisk-sh/.github) as a site in the plain list. GitHub runs no script of ours, so a
// view of the page cannot be counted. A click can: its link carries utm_medium=org-profile and a utm_campaign that names
// it, and the site it opens sends both. The beacon then writes the visit a second time, under ORG_SITE, with the link's
// name as the page. The row in D1 comes from migrations/0004_org_page.sql; without it nothing is written twice.
// No real domain can clash: there is no .github top-level domain.
export const ORG_SITE = 'flisk-sh.github';
export const ORG_MEDIUM = 'org-profile';
export const ORG_NAME = '.github (org page)';
export const ORG_URL = 'https://github.com/flisk-sh';
export const siteName = (domain) => (domain === ORG_SITE ? ORG_NAME : domain);

// The visit's or event's blobs (see BLOBS in ingest.js) as the org page counts them: the page is the link that was
// clicked, source and channel are the site it opened, and an event says which link its visitor came through.
export function orgBlobs(blobs, { site, link, visitor }) {
  const out = [...blobs];
  out[0] = `/${link}`;
  out[1] = site;
  out[2] = site;
  out[7] = visitor;
  out[9] = link;
  if (out[13] === 'event') out[14] = `${link} → ${out[14]}`;
  return out;
}
