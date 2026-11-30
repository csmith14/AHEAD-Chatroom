// Message data access. No Socket.IO here: the realtime layer calls these and decides what to broadcast.
import { desc, eq } from 'drizzle-orm';
import type { Message, User } from '../../shared/events';
import type { SendMessagePayload } from '../../shared/messages';
import { messages, users } from '../db/schema';
import type { Database } from '../db/types';

/** Messages per history page. */
export const PAGE_SIZE = 50;

export type CreateMessageResult =
  /** Stored now. */
  | { kind: 'created'; message: Message }
  /** A retry: this clientId was already stored by the same author. */
  | { kind: 'existing'; message: Message }
  /** This clientId belongs to another author's message. */
  | { kind: 'conflict' };

/**
 * Stores a message idempotently: the unique `client_id` constraint means a retried send (same
 * clientId) never stores a second copy. `body` must already be validated with `messageBodySchema`.
 */
export async function createMessage(
  db: Database,
  author: User,
  { clientId, body }: SendMessagePayload,
): Promise<CreateMessageResult> {
  const [inserted] = await db
    .insert(messages)
    .values({ clientId, userId: author.id, body })
    .onConflictDoNothing({ target: messages.clientId })
    .returning();
  if (inserted) return { kind: 'created', message: toMessage({ ...inserted, author }) };

  const [stored] = await selectMessages(db).where(eq(messages.clientId, clientId));
  if (!stored) throw new Error(`Message ${clientId} conflicted but could not be read`);
  if (stored.author.id !== author.id) return { kind: 'conflict' };
  return { kind: 'existing', message: toMessage(stored) };
}

/** The newest page of messages, oldest first. A keyset read on the primary key at any table size. */
export async function listMessages(db: Database): Promise<Message[]> {
  const newestFirst = await selectMessages(db).orderBy(desc(messages.id)).limit(PAGE_SIZE);
  return newestFirst.reverse().map(toMessage);
}

/** Messages joined to their author; callers add filters, ordering and limits. */
function selectMessages(db: Database) {
  return db
    .select({
      id: messages.id,
      clientId: messages.clientId,
      body: messages.body,
      createdAt: messages.createdAt,
      author: { id: users.id, name: users.name },
    })
    .from(messages)
    .innerJoin(users, eq(messages.userId, users.id))
    .$dynamic();
}

function toMessage(row: {
  id: number;
  clientId: string;
  body: string;
  createdAt: Date;
  author: User;
}): Message {
  return {
    id: row.id,
    clientId: row.clientId,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    author: row.author,
  };
}
