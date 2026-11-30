// Message data access. No Socket.IO here: the realtime layer calls these and decides what to broadcast.
import { asc, desc, eq, gt, lt } from 'drizzle-orm';
import type { Message, MessagePage, User } from '../../shared/events';
import type { HistoryCursor, SendMessagePayload } from '../../shared/messages';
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

/**
 * A page of up to PAGE_SIZE messages, oldest first:
 * - `{}`: the newest page; `hasOlder` says whether earlier messages exist.
 * - `{ before }`: the page just before that id; `hasOlder` as above.
 * - `{ after }`: the messages just after that id; `hasNewer` says whether more follow.
 *
 * Each is a keyset read on the primary key that fetches one extra row to answer has-more without a
 * count, so it touches at most PAGE_SIZE + 1 index entries at any table size.
 */
export async function listMessages(db: Database, cursor: HistoryCursor = {}): Promise<MessagePage> {
  if (cursor.after !== undefined) {
    const rows = await selectMessages(db)
      .where(gt(messages.id, cursor.after))
      .orderBy(asc(messages.id))
      .limit(PAGE_SIZE + 1);
    return { messages: rows.slice(0, PAGE_SIZE).map(toMessage), hasNewer: rows.length > PAGE_SIZE };
  }

  let query = selectMessages(db);
  if (cursor.before !== undefined) query = query.where(lt(messages.id, cursor.before));
  const newestFirst = await query.orderBy(desc(messages.id)).limit(PAGE_SIZE + 1);
  return {
    messages: newestFirst.slice(0, PAGE_SIZE).reverse().map(toMessage),
    hasOlder: newestFirst.length > PAGE_SIZE,
  };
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
