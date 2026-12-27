import { expect, test } from 'bun:test';
import { loginPage, sitesPage } from '../src/ui.js';

test('the signed-in pages ask for the Flisk side menu, the public page does not', () => {
  expect(sitesPage('sample-user')).toContain('window.fliskMenu=');
  expect(loginPage()).not.toContain('window.fliskMenu');
});
