import { expect, test } from 'bun:test';
import { CSS } from '../src/css.js';

// At 375px the header's account form (name plus sign-out) was 5px wider than the screen, so every signed-in page
// scrolled sideways. Its side padding must shrink on phones.
test('the account form in the header fits a 375px phone', () => {
  const phone = /@media \(max-width:420px\)\{([^@]*?)\}\n/.exec(CSS);
  expect(phone).not.toBeNull();
  expect(phone[1]).toContain('.me{padding:0 8px}');
});
