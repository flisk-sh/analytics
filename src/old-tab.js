// A tab that was opened as one account must not show or change anything of another that was switched to later (flisk-sh/connectors
// ADR 0133, rule 3). A signed-in page carries the GitHub id it was drawn for: its forms send ?as=, its fetch calls a header, and the
// org bar's Log out sends the id in data-flisk-as (flisk.si assets/bar.js). Another id is refused. A page without an id is from before this check.
export const isOldTab = (request, session) => {
  // In a GET, ?as= is the account to offer in the picker (flisk-session.js).
  const as = request.headers.get('x-flisk-account') || (request.method === 'POST' && new URL(request.url).searchParams.get('as'));
  return Boolean(session && as) && as !== String(session.id);
};
const CALLS = (id) => `<script>(function(f){window.fetch=function(u,o){if(typeof u!=='string'||!/^\\/(?!\\/)/.test(u))return f.call(window,u,o);var h=new Headers(o&&o.headers);h.set('x-flisk-account','${id}');return f.call(window,u,Object.assign({},o,{headers:h}))}})(window.fetch)</script>`;
export const forAccount = (page, id) => page
  .replace('</head>', () => `${CALLS(id)}</head>`)
  .replace('data-flisk-login>', `data-flisk-login data-flisk-as="${id}">`)
  .replace(/(<form\b[^>]*? method="post" action="\/[^"?#]*)(?=["#])/g, `$1?as=${id}`);
