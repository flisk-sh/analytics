import { test, expect } from 'bun:test';
import { countryFlag, flagOf, suggestLanguages } from '../src/languages.js';

test('a country name gets its flag, anything else gets none', () => {
  expect(countryFlag('Ukraine')).toBe('🇺🇦');
  expect(countryFlag('Netherlands')).toBe('🇳🇱');
  expect(countryFlag('United States')).toBe('🇺🇸');
  expect(countryFlag('Germany')).toBe('🇩🇪');
  expect(countryFlag('Myanmar (Burma)')).toBe('🇲🇲');
  expect(countryFlag('Russia')).toBe('🇷🇺');
  expect(countryFlag('Serbia')).toBe('🇷🇸');
  expect(countryFlag('United Kingdom')).toBe('🇬🇧');
  expect(countryFlag('Atlantis')).toBe('');
  expect(countryFlag('')).toBe('');
});

test('suggested languages carry a flag', () => {
  const [s] = suggestLanguages([{ k: 'Ukraine', v: 9 }], []);
  expect(s).toMatchObject({ k: 'Ukrainian', flag: flagOf('uk') });
  expect(s.flag).toBe('🇺🇦');
});
