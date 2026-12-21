import { expect, test } from 'bun:test';
import { dashboardPage } from '../src/ui.js';

// flisk.sh's installers download from GitHub releases. GitHub counts each download per file, so the dashboard
// links there instead of counting installs itself. The releases web page shows no counts; the API's JSON does.
const URL_ = 'https://api.github.com/repos/flisk-sh/releases/releases/latest';

test('the flisk.sh dashboard links to the installer download counts on GitHub', () => {
  const html = dashboardPage('odykyi', 'flisk.sh');
  const a = html.match(new RegExp(`<a[^>]*href="${URL_}"[^>]*>`, 'g')) || [];
  expect(a.length).toBe(2); // the rail and the Ctrl K palette
  for (const tag of a) expect(tag).toContain('target="_blank" rel="noopener"');
  expect(html).toContain('Installer downloads on GitHub');
});

test('other sites get no installer link', () => {
  expect(dashboardPage('odykyi', 'chat.flisk.si')).not.toContain('api.github.com/repos');
});
