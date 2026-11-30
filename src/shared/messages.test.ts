import { describe, expect, test } from 'vitest';
import { messageBodySchema, sendMessageSchema } from './messages';

function errorFor(input: string): string | undefined {
  const result = messageBodySchema.safeParse(input);
  return result.success ? undefined : result.error.issues[0]?.message;
}

describe('messageBodySchema', () => {
  test('accepts a normal message', () => {
    expect(messageBodySchema.parse('hello')).toBe('hello');
  });

  test('trims surrounding whitespace', () => {
    expect(messageBodySchema.parse('  hello  ')).toBe('hello');
  });

  test('keeps line breaks inside the message', () => {
    expect(messageBodySchema.parse('\nline 1\nline 2\n')).toBe('line 1\nline 2');
  });

  test.each(['', '   ', '\n\n', ' \t\n '])('rejects empty or whitespace-only %j', (input) => {
    expect(errorFor(input)).toBe("Message can't be empty.");
  });

  test('accepts 2,000 characters and rejects 2,001', () => {
    expect(messageBodySchema.parse('a'.repeat(2000))).toHaveLength(2000);
    expect(errorFor('a'.repeat(2001))).toBe('Message must be at most 2,000 characters.');
  });

  test('measures length after trimming', () => {
    expect(messageBodySchema.parse(`  ${'a'.repeat(2000)}  `)).toHaveLength(2000);
  });
});

describe('sendMessageSchema', () => {
  test('accepts a UUID clientId and trims the body', () => {
    const clientId = crypto.randomUUID();
    expect(sendMessageSchema.parse({ clientId, body: ' hi ' })).toEqual({ clientId, body: 'hi' });
  });

  test('rejects a clientId that is not a UUID', () => {
    expect(sendMessageSchema.safeParse({ clientId: 'abc', body: 'hi' }).success).toBe(false);
  });
});
