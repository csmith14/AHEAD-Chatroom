import { describe, expect, test } from 'vitest';
import { nameKey, nameSchema } from './names';

function errorFor(input: string): string | undefined {
  const result = nameSchema.safeParse(input);
  return result.success ? undefined : result.error.issues[0]?.message;
}

describe('nameSchema', () => {
  test('accepts letters, digits, - and _', () => {
    expect(nameSchema.parse('Dj_Mix-2')).toBe('Dj_Mix-2');
  });

  test('trims surrounding whitespace', () => {
    expect(nameSchema.parse(' DJ ')).toBe('DJ');
  });

  test.each(['d j', 'dj!', 'dé'])('rejects disallowed characters in %j', (input) => {
    expect(errorFor(input)).toBe('Name may only contain letters, digits, - and _.');
  });

  test.each(['', '   '])('rejects empty or whitespace-only %j', (input) => {
    expect(errorFor(input)).toBe('Name is required.');
  });

  test('accepts 32 characters and rejects 33', () => {
    expect(nameSchema.parse('a'.repeat(32))).toHaveLength(32);
    expect(errorFor('a'.repeat(33))).toBe('Name must be at most 32 characters.');
  });

  test('measures length after trimming', () => {
    expect(nameSchema.parse(`  ${'a'.repeat(32)}  `)).toHaveLength(32);
  });
});

describe('nameKey', () => {
  test('matches names that differ only by case or surrounding whitespace', () => {
    expect(nameKey('dj')).toBe('dj');
    expect(nameKey('DJ')).toBe('dj');
    expect(nameKey(' DJ ')).toBe('dj');
  });
});
