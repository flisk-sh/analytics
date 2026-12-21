// The two GitHub org pages as sites in the plain list: the public one (the README in flisk-sh/.github) and the one members
// see (flisk-sh/.github-private). GitHub runs no script of ours, so a view of them cannot be counted. A click can: its link
// carries the page's utm_medium and a utm_campaign that names it, and the site it opens sends both. The beacon then writes
// the visit a second time, under the org page, with the link's name as the page. The rows in D1 come from
// migrations/0004_org_page.sql; without them nothing is written twice.
// No real domain can clash: there is no .github or .github-private top-level domain.
const URL_ = 'https://github.com/flisk-sh';
export const ORG_PAGES = {
  'org-profile': { site: 'flisk-sh.github', name: '.github (org page)', url: URL_ },
  'org-members': { site: 'flisk-sh.github-private', name: '.github-private (members page)', url: `${URL_}?view_as=member` },
};
const BY_SITE = new Map(Object.values(ORG_PAGES).map((p) => [p.site, p]));
export const orgPage = (domain) => BY_SITE.get(domain);
export const isOrg = (domain) => BY_SITE.has(domain);
export const siteName = (domain) => orgPage(domain)?.name ?? domain;

// Which org page and link a visit or event came through: { site, link }, or null.
export function orgVisit(medium, link) {
  return link && Object.hasOwn(ORG_PAGES, medium) ? { site: ORG_PAGES[medium].site, link } : null;
}

// The visit's or event's blobs (see BLOBS in ingest.js) as an org page counts them: the page is the link that was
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
