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
  test('returns an empty page when there are no messages', async () => {
    expect(await listMessages(db)).toEqual({ messages: [], hasOlder: false });
  });

  test('returns the newest page, oldest first, with author names', async () => {
    for (let i = 1; i <= PAGE_SIZE + 10; i++) await send(i % 2 ? dj : sam, `message ${i}`);

    const { messages: page } = await listMessages(db);

    expect(page).toHaveLength(PAGE_SIZE);
    expect(page[0]?.body).toBe('message 11');
    expect(page.at(-1)?.body).toBe(`message ${PAGE_SIZE + 10}`);
    expect(page[0]?.author).toEqual(dj);
    expect(page[1]?.author).toEqual(sam);
  });

  describe('cursors (120 messages, ids 1–120)', () => {
    beforeEach(async () => {
      for (let i = 1; i <= 120; i++) await send(dj, `message ${i}`);
    });

    async function ids(cursor?: Parameters<typeof listMessages>[1]) {
      const page = await listMessages(db, cursor);
      return { ...page, messages: page.messages.map((m) => m.id) };
    }

    const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

    test('newest: ids 71–120, with older messages', async () => {
      expect(await ids()).toEqual({ messages: range(71, 120), hasOlder: true });
    });

    test('before 71: ids 21–70, with older messages', async () => {
      expect(await ids({ before: 71 })).toEqual({ messages: range(21, 70), hasOlder: true });
    });

    test('before 21: ids 1–20, the start of the conversation', async () => {
      expect(await ids({ before: 21 })).toEqual({ messages: range(1, 20), hasOlder: false });
    });

    test('after 100: ids 101–120, nothing newer', async () => {
      expect(await ids({ after: 100 })).toEqual({ messages: range(101, 120), hasNewer: false });
    });

    test('after 10: the next 50, with more newer', async () => {
      expect(await ids({ after: 10 })).toEqual({ messages: range(11, 60), hasNewer: true });
    });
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
