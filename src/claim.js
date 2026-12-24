// Which domains a person who is not on Flisk's own list may add (docs/adr/0006-sign-in-is-open-with-limits.md). Whoever adds a domain
// first reads its numbers, so the ones that are surely not theirs are refused here. Any other domain is first come, first served.
import { isOrg } from './org.js';

const FLISK = /(^|\.)(flisk\.si|flisk\.sh)$|^flisk-sh\.github\.io$/;
// Flisk's own apps on Ship. Read the other way they would be apps of the GitHub account "sh".
const FLISK_APP = /-flisk-sh(-[0-9a-f]{6})?$/;
const APP = /^([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\.app\.flisk\.si$/;

// Addresses that many different sites live under. Not the whole Public Suffix List (thousands of names): only the ones people type.
const SHARED = new Set(('github.io gitlab.io codeberg.page pages.dev workers.dev vercel.app now.sh netlify.app web.app firebaseapp.com '
  + 'herokuapp.com onrender.com railway.app fly.dev surge.sh glitch.me replit.app repl.co deno.dev render.com sevalla.app kinsta.app '
  + 'azurewebsites.net cloudfront.net amazonaws.com appspot.com run.app streamlit.app hf.space ngrok.io ngrok.app ngrok-free.app '
  + 'trycloudflare.com blogspot.com wordpress.com wixsite.com weebly.com webflow.io framer.website notion.site substack.com carrd.co '
  + 'tumblr.com lovable.app bolt.host').split(' '));
const COUNTRY_SUFFIX = /^(com|co|net|org|gov|edu|ac)\.[a-z]{2}$/;

const MAX = 40;
const SHORTENED = 33;
// How much of a long GitHub name must be left in an address that Ship cut short.
const ENOUGH = 12;
const plain = (login) => String(login).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Does this slug end in -<owner>? `max` is where Ship cuts it; a hyphen left at the cut goes too, so it can be one shorter.
function endsInOwner(slug, owner, max) {
  if (slug.endsWith(`-${owner}`)) return true;
  if (slug.length < max - 1) return false;
  for (let n = owner.length - 1; n >= ENOUGH; n--) if (slug.endsWith(`-${owner.slice(0, n)}`)) return true;
  return false;
}

// Ship names an app <repo>-<owner>, cut at 40 characters, or <the first 33 of it>-<6 hex> when that name is taken (slugFor and
// freeSlug in flisk-sh/ship src/domain.js). The hyphen can be read two ways: a-b-c is repo a-b of c, and repo a of b-c. So this
// says "it can be theirs", not "it is theirs".
export function isTheirShipApp(login, domain) {
  const slug = APP.exec(domain)?.[1], owner = plain(login);
  if (!slug || !owner || (FLISK_APP.test(slug) && owner !== 'flisk-sh')) return false;
  return endsInOwner(slug, owner, MAX) || (/-[0-9a-f]{6}$/.test(slug) && endsInOwner(slug.slice(0, -7), owner, SHORTENED));
}

// Why this person cannot add this domain, in words, or ''.
export function refusal(login, domain) {
  if (FLISK.test(domain) || isOrg(domain)) {
    if (isTheirShipApp(login, domain)) return '';
    return APP.test(domain)
      ? `That is a Ship app of another GitHub account. You can add an app from a repository of ${login}: its address ends in -${plain(login)}.app.flisk.si.`
      : "That is one of Flisk's own addresses. Add your own website, or your app on Ship.";
  }
  if (SHARED.has(domain) || COUNTRY_SUFFIX.test(domain)) return `Many different websites live under ${domain}. Add the whole address of yours, like my-site.${domain}.`;
  return '';
}
