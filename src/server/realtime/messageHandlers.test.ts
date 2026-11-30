// Integration tests: a real Socket.IO server on a random port, real socket.io-client connections and
// an in-memory Postgres (PGlite).
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { ClientToServerEvents, Message, ServerToClientEvents } from '../../shared/events';
import { messages } from '../db/schema';
import { createTestDatabase } from '../db/testing';
import type { Database } from '../db/types';
import { createRealtimeServer } from '.';
import type { ChatServer } from './types';

type Client = ClientSocket<ServerToClientEvents, ClientToServerEvents>;

let db: Database;
let io: ChatServer;
let url: string;
const clients: Client[] = [];

beforeEach(async () => {
  db = await createTestDatabase();
  const httpServer = createServer();
  io = createRealtimeServer(httpServer, db);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const client of clients.splice(0)) client.disconnect();
  await io.close();
});

/** A connected client that records every `message:new` it receives. */
async function connect() {
  const client: Client = connectClient(url, { forceNew: true, transports: ['websocket'] });
  clients.push(client);
  const received: Message[] = [];
  client.on('message:new', (message) => received.push(message));
  await new Promise<void>((resolve) => client.once('users:snapshot', () => resolve()));
  return {
    client,
    received,
    /**
     * Waits until every broadcast sent so far has reached this client: events on one socket arrive
     * in order, so once a round trip completes, earlier broadcasts have been delivered.
     */
    flush: () => client.emitWithAck('user:logout').then(() => undefined),
  };
}

async function joined(name: string) {
  const connection = await connect();
  const ack = await connection.client.emitWithAck('user:join', { name });
  if (!ack.ok) throw new Error(`join failed: ${ack.error.message}`);
  // A joined client can't flush with user:logout (it would log out), so use a history round trip.
  return { ...connection, flush: () => connection.client.emitWithAck('messages:history', {}) };
}

function send(client: Client, body: string, clientId: string = crypto.randomUUID()) {
  return client.emitWithAck('message:send', { clientId, body });
}

async function storedCount() {
  return (await db.select().from(messages)).length;
}

describe('unjoined connections', () => {
  test('are refused history and sending, and nothing is stored', async () => {
    const { client } = await connect();

    const history = await client.emitWithAck('messages:history', {});
    const sent = await send(client, 'hello');

    const notJoined = { ok: false, error: { kind: 'not-joined', message: 'Join the chat first.' } };
    expect(history).toEqual(notJoined);
    expect(sent).toEqual(notJoined);
    expect(await storedCount()).toBe(0);
  });
});

describe('message:send', () => {
  test('acks the message and broadcasts it once to every joined socket, not the lobby', async () => {
    const djTab1 = await joined('dj');
    const djTab2 = await joined('dj');
    const sam = await joined('sam');
    const lobby = await connect();

    const ack = await send(djTab1.client, '  hello  ');
    await Promise.all([djTab1.flush(), djTab2.flush(), sam.flush(), lobby.flush()]);

    if (!ack.ok) throw new Error('send failed');
    expect(ack.message).toMatchObject({ body: 'hello', author: { name: 'dj' } });
    expect(djTab1.received).toEqual([ack.message]);
    expect(djTab2.received).toEqual([ack.message]);
    expect(sam.received).toEqual([ack.message]);
    expect(lobby.received).toEqual([]);
  });

  test('a logged-out socket stops receiving messages', async () => {
    const dj = await joined('dj');
    const sam = await joined('sam');
    await sam.client.emitWithAck('user:logout');

    await send(dj.client, 'hello');
    await sam.client.emitWithAck('user:logout'); // round trip to flush; still logged out

    expect(sam.received).toEqual([]);
  });

  test.each([
    ['an empty body', '   ', "Message can't be empty."],
    ['a 2,001-character body', 'a'.repeat(2001), 'Message must be at most 2,000 characters.'],
  ])('refuses %s as invalid and stores nothing', async (_label, body, message) => {
    const dj = await joined('dj');

    const ack = await send(dj.client, body);
    await dj.flush();

    expect(ack).toEqual({ ok: false, error: { kind: 'invalid', message } });
    expect(dj.received).toEqual([]);
    expect(await storedCount()).toBe(0);
  });

  test('resending the same clientId acks the stored message without a second broadcast', async () => {
    const dj = await joined('dj');
    const sam = await joined('sam');
    const clientId = crypto.randomUUID();

    const first = await send(dj.client, 'hello', clientId);
    const retry = await send(dj.client, 'hello', clientId);
    await sam.flush();

    if (!first.ok) throw new Error('send failed');
    expect(retry).toEqual(first);
    expect(sam.received).toEqual([first.message]);
    expect(await storedCount()).toBe(1);
  });

  test("another user's clientId is refused", async () => {
    const dj = await joined('dj');
    const sam = await joined('sam');
    const clientId = crypto.randomUUID();
    await send(dj.client, 'hello', clientId);

    const ack = await send(sam.client, 'hijack', clientId);

    expect(ack).toEqual({ ok: false, error: { kind: 'invalid', message: 'Invalid message id.' } });
    expect(await storedCount()).toBe(1);
  });
});

describe('messages:history', () => {
  test('returns the newest page, oldest first', async () => {
    const dj = await joined('dj');
    for (let i = 1; i <= 55; i++) await send(dj.client, `message ${i}`);

    const history = await dj.client.emitWithAck('messages:history', {});

    if (!history.ok) throw new Error('history failed');
    expect(history.messages).toHaveLength(50);
    expect(history.messages[0]?.body).toBe('message 6');
    expect(history.messages.at(-1)?.body).toBe('message 55');
  });

  test('passes cursors through and refuses both together', async () => {
    const dj = await joined('dj');
    for (let i = 1; i <= 55; i++) await send(dj.client, `message ${i}`);
    const newest = await dj.client.emitWithAck('messages:history', {});
    if (!newest.ok) throw new Error('history failed');
    const oldestShown = newest.messages[0]!.id;

    const older = await dj.client.emitWithAck('messages:history', { before: oldestShown });
    const both = await dj.client.emitWithAck('messages:history', { before: 10, after: 5 });

    expect(newest.hasOlder).toBe(true);
    expect(older).toMatchObject({ ok: true, hasOlder: false });
    if (!older.ok) throw new Error('history failed');
    expect(older.messages.map((m) => m.body)).toEqual(
      Array.from({ length: 5 }, (_, i) => `message ${i + 1}`),
    );
    expect(both).toEqual({
      ok: false,
      error: { kind: 'invalid', message: 'Use either before or after, not both.' },
    });
  });
});
