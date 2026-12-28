import { expect, test } from 'bun:test';
import { dashboardPage, loginPage, sideMenu, sitesPage } from '../src/ui.js';

test('the signed-in pages ask for the Flisk side menu, the public page does not', () => {
  expect(sitesPage('sample-user')).toContain('window.fliskMenu=');
  expect(loginPage()).not.toContain('window.fliskMenu');
});
test("a site's own page is about that site: the person's sites to choose from, and the parts of the page", () => {
  const page = dashboardPage('sample-user', 'a.example', false, ['a.example', 'b.example']);
  expect(page).toContain('"scope":{"label":"Site","name":"a.example"');
  expect(page).toContain('"href":"/site/b.example"');
  expect(page).toContain('"href":"#stuck"');
});
test("pages for Flisk's own people are not offered to others", () => {
  expect(sideMenu('/').rows.map((r) => r.href)).toEqual(['/', '/tokens']);
  expect(sideMenu('/', { own: true }).rows.map((r) => r.href)).toContain('/visitors');
});
