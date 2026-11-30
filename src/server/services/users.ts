// User data access. No Socket.IO here: the realtime layer calls these and decides what to broadcast.
import { asc, sql } from 'drizzle-orm';
import { nameKey } from '../../shared/names';
import type { User } from '../../shared/events';
import { users } from '../db/schema';
import type { Database } from '../db/types';

const userColumns = { id: users.id, name: users.name };

/**
 * Returns the user with this name (ignoring case), creating it if it doesn't exist. `name` must
 * already be validated with `nameSchema`.
 *
 * One atomic statement: the unique `name_key` constraint decides between insert and existing row, so
 * simultaneous joins with the same name can't create duplicates. The no-op update on conflict makes
 * `RETURNING` produce the existing row, keeping its original display name.
 */
export async function findOrCreateUser(db: Database, name: string): Promise<User> {
  const [user] = await db
    .insert(users)
    .values({ name, nameKey: nameKey(name) })
    .onConflictDoUpdate({ target: users.nameKey, set: { nameKey: sql`excluded.name_key` } })
    .returning(userColumns);
  if (!user) throw new Error('Upsert returned no row');
  return user;
}

/** Every user who has ever joined, ordered by name. */
export async function listUsers(db: Database): Promise<User[]> {
  return db.select(userColumns).from(users).orderBy(asc(users.nameKey));
}
