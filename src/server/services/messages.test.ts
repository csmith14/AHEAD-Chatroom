import { beforeEach, describe, expect, test } from 'vitest';
import type { User } from '../../shared/events';
import { messages } from '../db/schema';
import { createTestDatabase } from '../db/testing';
import type { Database } from '../db/types';
import { createMessage, listMessages, PAGE_SIZE } from './messages';
import { findOrCreateUser } from './users';

let db: Database;
let dj: User;
let sam: User;

beforeEach(async () => {
  db = await createTestDatabase();
  dj = await findOrCreateUser(db, 'dj');
  sam = await findOrCreateUser(db, 'sam');
});

function send(author: User, body: string, clientId: string = crypto.randomUUID()) {
  return createMessage(db, author, { clientId, body });
}

describe('createMessage', () => {
  test('stores the message and returns it with its author', async () => {
    const clientId = crypto.randomUUID();

    const result = await send(dj, 'hello', clientId);

    expect(result).toEqual({
      kind: 'created',
      message: {
        id: expect.any(Number),
        clientId,
        body: 'hello',
        createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        author: dj,
      },
    });
  });

  test('a retry with the same clientId stores one row and returns the stored message', async () => {
    const clientId = crypto.randomUUID();
    const first = await send(dj, 'hello', clientId);

    const retry = await send(dj, 'hello', clientId);

    if (first.kind !== 'created') throw new Error('first send failed');
    expect(retry).toEqual({ kind: 'existing', message: first.message });
    expect(await db.select().from(messages)).toHaveLength(1);
  });

  test("another author's clientId is a conflict and stores nothing", async () => {
    const clientId = crypto.randomUUID();
    await send(dj, 'hello', clientId);

    expect(await send(sam, 'hijack', clientId)).toEqual({ kind: 'conflict' });
    expect(await db.select().from(messages)).toHaveLength(1);
  });
});

describe('listMessages', () => {
  test('returns an empty list when there are no messages', async () => {
    expect(await listMessages(db)).toEqual([]);
  });

  test('returns the newest page, oldest first, with author names', async () => {
    for (let i = 1; i <= PAGE_SIZE + 10; i++) await send(i % 2 ? dj : sam, `message ${i}`);

    const page = await listMessages(db);

    expect(page).toHaveLength(PAGE_SIZE);
    expect(page[0]?.body).toBe('message 11');
    expect(page.at(-1)?.body).toBe(`message ${PAGE_SIZE + 10}`);
    expect(page.map((m) => m.id)).toEqual([...page.map((m) => m.id)].sort((a, b) => a - b));
    expect(page[0]?.author).toEqual(dj);
    expect(page[1]?.author).toEqual(sam);
  });
});

describe('database check constraint', () => {
  // The service relies on the shared schema; these insert directly to prove the database backstop.
  test.each([
    ['empty', ''],
    ['2,001 characters', 'a'.repeat(2001)],
  ])('rejects an %s body', async (_label, body) => {
    await expect(
      db.insert(messages).values({ clientId: crypto.randomUUID(), userId: dj.id, body }),
    ).rejects.toThrow();
    expect(await db.select().from(messages)).toEqual([]);
  });

  test('accepts 2,000 characters', async () => {
    await db
      .insert(messages)
      .values({ clientId: crypto.randomUUID(), userId: dj.id, body: 'a'.repeat(2000) });
    expect(await db.select().from(messages)).toHaveLength(1);
  });
});
