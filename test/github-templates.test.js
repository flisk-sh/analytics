import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');

describe('.github templates', () => {
  test('ISSUE_TEMPLATE/bug_report.yml asks for URL, steps, and expected result', () => {
    const p = join(root, '.github', 'ISSUE_TEMPLATE', 'bug_report.yml');
    expect(existsSync(p)).toBe(true);
    const content = readFileSync(p, 'utf8');
    expect(content).toMatch(/url/i);
    expect(content).toMatch(/steps/i);
    expect(content).toMatch(/expected/i);
  });

  test('ISSUE_TEMPLATE/config.yml points questions to Discussions or README', () => {
    const p = join(root, '.github', 'ISSUE_TEMPLATE', 'config.yml');
    expect(existsSync(p)).toBe(true);
    const content = readFileSync(p, 'utf8');
    expect(content).toMatch(/discussions|readme/i);
  });

  test('PULL_REQUEST_TEMPLATE.md asks for summary and test command', () => {
    const p = join(root, '.github', 'PULL_REQUEST_TEMPLATE.md');
    expect(existsSync(p)).toBe(true);
    const content = readFileSync(p, 'utf8');
    expect(content).toMatch(/summary/i);
    expect(content).toMatch(/test/i);
  });
});
