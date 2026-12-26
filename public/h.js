/* Flisk Analytics h.js: link clicks, tagged clicks, the click map and scroll depth. a.js loads it once the visit is counted. */
(function (f) {
if (!f || f.h) return;
f.h = 1;
// Adding #flisk-ignore to an open page loads nothing by itself: reload so that a.js reads it.
addEventListener('hashchange', function () { if (location.hash == '#flisk-ignore') location.reload(); });
var P = f.P, l = location, O = {}, de = document.documentElement, G;
try {
G = new URL(performance.getEntriesByType('navigation')[0].name).searchParams;
if (/^org-(profile|members)$/.test(G.get('utm_medium'))) sessionStorage.setItem('_fo', G.get('utm_medium') + ' ' + G.get('utm_campaign'));
G = (sessionStorage.getItem('_fo') || '').split(' ');
} catch (x) { G = []; }
if (G[1]) (window.flisk = function (x) { P({ e: 'event', p: l.pathname, n: x, om: G[0], o: G[1] }); }).h = 1;
var C = function (t, s) { return t && (t.closest && t.closest(s) || C(t.getRootNode && t.getRootNode().host, s)); };
addEventListener('click', function (e) {
var a = C(e.composedPath()[0], 'a[href]'), u;
if (!a) return;
try { u = new URL(a.href, l.href); } catch (x) { return; }
if (!/^https?:$/.test(u.protocol)) return;
if (u.host != l.host || /\.(zip|pdf|dmg|exe|pkg|tgz|gz|csv|xlsx?|mp4)$/i.test(u.pathname)) P({ e: 'click', p: l.pathname, l: u.host + u.pathname });
}, true);
if (navigator.doNotTrack == '1' || navigator.globalPrivacyControl) return;
var q = [], qp = '', D = function () { return innerWidth < 768 ? 'mobile' : 'desktop'; };
var T = {}, M = 0, S = -1, sp = !f.R && l.pathname, Y = function () { M = Math.max(M, scrollY + innerHeight); };
var SF = function () { var H = de.scrollHeight, m, k; if (sp && H) { Y(); m = M / H; k = (de.getAttribute('data-flisk-topic') || '').split(' ').filter(function (x) { return x && !T[x] && (T[x] = 1); }); if (m > S || k[0]) P({ e: 'scroll', p: sp, v: D(), m: m, f: S, k: k[0] ? k : void 0 }), S = Math.max(m, S); } };
f.n = function (p) { SF(); sp = p; M = 0; S = -1; };
addEventListener('scroll', Y);
var F = function () { if (q.length) P({ e: 'clicks', p: qp, v: D(), c: q.splice(0) }); };
addEventListener('click', function (e) {
var t = e.composedPath()[0], c = C(t, 'a,button,input,label,select,textarea,summary,[role=button],[role=tab]'), k;
if (l.pathname != qp) { F(); qp = l.pathname; }
var g = C(t, '[data-flisk-event],[data-cta]'), n = g && (g.getAttribute('data-flisk-event') || g.getAttribute('data-cta'));
if (n && !O['_' + n]) window.flisk(n, O['_' + n] = 1);
k = c ? c.matches('input,textarea,select,label') ? (c.type || c.tagName).toLowerCase() : (c.getAttribute('aria-label') || c.innerText || c.tagName).replace(/\s+/g, ' ').trim().slice(0, 60) : t && t.tagName;
var el = c || t, x = C(el, '[id]'), a = c && C(c, 'a[href]'), o = { x: e.pageX / de.scrollWidth, y: Math.round(e.pageY), k: c ? 'ctl' : 'dead', t: k, h: de.scrollHeight, w: innerWidth, g: el.tagName, s: x && x.id, n: n };
if (a) try { a = new URL(a.href); o.a = a.host + a.pathname + a.hash; } catch (x) {}
if (!c && !el.isContentEditable) o.i = (el.textContent || '').trim().slice(0, 60);
q.push(o);
if (q.length >= 20) F();
}, true);
addEventListener('pagehide', function () { F(); SF(); });
document.addEventListener('visibilitychange', function () { if (document.visibilityState == 'hidden') { F(); SF(); } });
})(window.flisk);
