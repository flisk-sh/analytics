import { expect, test } from 'bun:test';
import { CSS } from '../src/css.js';
import { PAL_JS, dashboardPage, installPage, sitesPage, tokensPage } from '../src/ui.js';

const dash = dashboardPage('alice', 'flisk.sh');
const js = dash.split('<script>').pop().split('</script>')[0];

// Dogfood 2026-12-18: none of these controls could take keyboard focus.
test('the range switch, tabs, KPI tiles, interval and log tabs are keyboard buttons', () => {
  expect(dash).toMatch(/<a data-r="7d" tabindex="0" role="button"/);
  for (const attr of ['data-by', 'data-p', 'data-lk', 'data-m']) {
    expect(js).toMatch(new RegExp(`${attr}="'\\+[^;]*tabindex="0" role="button"`));
  }
  expect(PAL_JS).toContain("closest('[role=button][tabindex]:not(button)')");
  expect(installPage('alice', 'flisk.sh')).toMatch(/<a class="on" tabindex="0" role="button" data-t="jekyll">/);
});

test('revoking an API key asks first', () => {
  const html = tokensPage('alice', [{ id: 'k1', label: 'claude-code', created: 1 }]);
  expect(html).toContain("b.name!=='revoke'");
  expect(html).toContain('confirm(');
  expect(html).toContain('cannot be undone');
});

test('Copy is a button and says Copied only after the clipboard accepts the text', () => {
  const html = installPage('alice', 'flisk.sh');
  expect(html).toContain('<button type="button" class="cp" data-copy>Copy</button>');
  expect(html).toContain(".then(function(){done('Copied')},pick)");
  expect(html).not.toContain("writeText(c.parentNode.querySelector('pre').textContent);c.textContent='Copied'");
});

test('the palette matches words in any order and says so when nothing matches', () => {
  expect(PAL_JS).toContain('ws.every(');
  expect(dash).toContain('id="pnone" hidden');
  expect(sitesPage('alice')).toContain('Ask: <q>how do I add a website?</q>');
  expect(sitesPage('alice')).toContain('How do I add a website?');
});

test('the hero chips and Channels card always get channel data', () => {
  expect(js).toContain("if(p.indexOf('channels')<0)p.push('channels')");
  expect(js).toContain('load(need())');
});

test('hero wording: totals are not shown as growth, and the 24-hour range reads right', () => {
  expect(js).not.toContain("<b>+'+fmt(x.v)");
  expect(js).toContain("</b> from '+esc(x.k)");
  expect(js).toContain("PRV={today:'24 hours before'");
  expect(js).toContain('The same number of daily visitors as the ');
});

test('the page never scrolls sideways', () => {
  expect(CSS).toContain('html,body{overflow-x:clip}');
});
