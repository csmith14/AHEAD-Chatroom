import { beforeEach, describe, expect, test } from 'vitest';
import { nameSchema } from '../../shared/names';
import { users } from '../db/schema';
import { createTestDatabase } from '../db/testing';
import type { Database } from '../db/types';
import { findOrCreateUser, listUsers } from './users';

let db: Database;

beforeEach(async () => {
  db = await createTestDatabase();
});

describe('test database', () => {
  test('starts with an empty, migrated users table', async () => {
    expect(await db.select().from(users)).toEqual([]);
  });
});

describe('findOrCreateUser', () => {
  test('creates a user for a new name', async () => {
    const user = await findOrCreateUser(db, 'dj');

    expect(user).toEqual({ id: expect.any(Number), name: 'dj' });
    expect(await listUsers(db)).toEqual([user]);
  });

  test('returns the existing user, with its original display name, regardless of case or whitespace', async () => {
    const dj = await findOrCreateUser(db, 'dj');

    // The realtime layer passes names through nameSchema first, which trims them.
    expect(await findOrCreateUser(db, nameSchema.parse('DJ'))).toEqual(dj);
    expect(await findOrCreateUser(db, nameSchema.parse(' dj '))).toEqual(dj);
    expect(await listUsers(db)).toHaveLength(1);
  });

  test('simultaneous calls with the same name return one user', async () => {
    // PGlite runs on a single connection and executes these one at a time, so this checks the
    // upsert's semantics (both callers get the same row, one row exists), not true concurrency.
    // In Postgres, the guarantee for concurrent transactions comes from the unique name_key
    // constraint, which ON CONFLICT relies on (design decision 4).
    const [a, b] = await Promise.all([findOrCreateUser(db, 'dj'), findOrCreateUser(db, 'DJ')]);

    expect(a).toEqual(b);
    expect(await listUsers(db)).toHaveLength(1);
  });
});

describe('listUsers', () => {
  test('returns every user ordered by name, ignoring case', async () => {
    await findOrCreateUser(db, 'sam');
    await findOrCreateUser(db, 'Alex');
    await findOrCreateUser(db, 'dj');

    expect((await listUsers(db)).map((u) => u.name)).toEqual(['Alex', 'dj', 'sam']);
  });
});
