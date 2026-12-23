// The tracker is served by this Worker and nowhere else (docs/adr/0001-one-host-serves-the-tracker.md), and keeps the
// promises it makes to visitors.
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { read } from './tracker-src.js';

const root = new URL('../', import.meta.url);

test('public/ holds the tracker and the redirects only, and wrangler serves it on both hosts', () => {
  // The tracker and the redirects to the shared pages. Nothing else: both fonts load from the shared stylesheet, not from here.
  expect(readdirSync(new URL('public/', root)).sort()).toEqual(['_redirects', 'a.js', 'h.js']);
  const toml = readFileSync(new URL('wrangler.toml', root), 'utf8');
  expect(toml).toContain('[assets]\ndirectory = "public"');
  expect(toml).toContain('pattern = "flisk.sh/a.js*"');
  expect(toml).toContain('pattern = "flisk.sh/h.js*"');
});

test('the tracker sets no cookie, reads nothing typed, and stores only the opt-out', () => {
  const source = read('a.js') + read('h.js');
  expect(source).not.toMatch(/document\.cookie/);
  expect(source).not.toMatch(/\.value\b/);
  expect([...new Set([...source.matchAll(/\bW\.(\w+)/g)].map((m) => m[1]))]).toEqual(['f_no']);
  expect(source.match(/localStorage/g)).toHaveLength(1);
});

test('no page or header asks the browser to reach Google Fonts', () => {
  for (const f of ['src/ui.js', 'src/index.js']) {
    const source = readFileSync(new URL(f, root), 'utf8');
    expect(source).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  }
  expect(readFileSync(new URL('src/index.js', root), 'utf8')).toContain("font-src 'self' https://raw.githubusercontent.com;");
});
