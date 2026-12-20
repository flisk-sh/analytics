// The website copies the tracker when this workflow signals it; its sync-tracker.yml listens for analytics-deployed.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const yml = readFileSync(new URL('../.github/workflows/notify-website.yml', import.meta.url), 'utf8');

test('after a passing Deploy run, the website is told to sync the tracker', () => {
  expect(yml).toContain('workflows: [Deploy]');
  expect(yml).toContain("if: github.event.workflow_run.conclusion == 'success'");
  expect(yml).toContain('repos/flisk-sh/website/dispatches -f event_type=analytics-deployed');
  expect(readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8')).toMatch(/^name: Deploy$/m);
});
