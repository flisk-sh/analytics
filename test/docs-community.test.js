import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '..');

test('SECURITY.md exists and explains how to report privately', () => {
  const path = resolve(root, 'SECURITY.md');
  expect(existsSync(path)).toBe(true);
  const content = readFileSync(path, 'utf8');
  expect(content).toContain('security/advisories/new');
  expect(content).toContain('hello@flisk.sh');
});

test('CONTRIBUTING.md exists and names the test command', () => {
  const path = resolve(root, 'CONTRIBUTING.md');
  expect(existsSync(path)).toBe(true);
  const content = readFileSync(path, 'utf8');
  expect(content).toContain('bun test');
});
