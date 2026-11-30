// Integration tests: a real Socket.IO server on a random port, real socket.io-client connections and
// an in-memory Postgres (PGlite).
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type {
  ClientToServerEvents,
  JoinAck,
  ServerToClientEvents,
  UserWithStatus,
} from '../../shared/events';
import { createTestDatabase } from '../db/testing';
import type { Database } from '../db/types';
import { findOrCreateUser, listUsers } from '../services/users';
import { createRealtimeServer } from '.';
import { isOnline } from './presence';
import type { ChatServer } from './types';

// Lets a test hold findOrCreateUser mid-flight, to exercise events that arrive during a join's
// database call. Inactive unless a test sets `gate.wait`.
const gate = vi.hoisted(() => ({
  wait: null as Promise<void> | null,
  onWaiting: null as (() => void) | null,
}));
vi.mock('../services/users', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/users')>();
  return {
    ...actual,
    findOrCreateUser: async (...args: Parameters<typeof actual.findOrCreateUser>) => {
      if (gate.wait) {
        gate.onWaiting?.();
        await gate.wait;
      }
      return actual.findOrCreateUser(...args);
    },
  };
});

type Client = ClientSocket<ServerToClientEvents, ClientToServerEvents>;
type PresenceEvent = { event: 'user:online' | 'user:offline'; id: number };

let db: Database;
let httpServer: HttpServer;
let io: ChatServer;
let url: string;
const clients: Client[] = [];

beforeEach(async () => {
  gate.wait = null;
  gate.onWaiting = null;
  db = await createTestDatabase();
  httpServer = createServer();
  io = createRealtimeServer(httpServer, db);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const client of clients.splice(0)) client.disconnect();
  await io.close();
});

/** Connects a client and resolves once its snapshot arrives (so the server has registered it). */
async function connect(): Promise<{ client: Client; snapshot: UserWithStatus[] }> {
  const client: Client = connectClient(url, {
    autoConnect: false,
    forceNew: true,
    transports: ['websocket'],
  });
  clients.push(client);
  const snapshot = new Promise<UserWithStatus[]>((resolve) => client.once('users:snapshot', resolve));
  client.connect();
  return { client, snapshot: await snapshot };
}

/** A connected, unjoined client that records every presence event it receives. */
async function observer() {
  const { client } = await connect();
  const events: PresenceEvent[] = [];
  client.on('user:online', ({ id }) => events.push({ event: 'user:online', id }));
  client.on('user:offline', ({ id }) => events.push({ event: 'user:offline', id }));
  return {
    events,
    /**
     * Waits until every broadcast the server has sent so far has reached this client. Events on one
     * socket arrive in order, so once a round trip completes, earlier broadcasts have been delivered.
     */
    flush: () => client.emitWithAck('user:logout'),
  };
}

function join(client: Client, name: string): Promise<JoinAck> {
  return client.emitWithAck('user:join', { name });
}

/** Disconnects a client and waits until the server has processed it. */
async function close(client: Client): Promise<void> {
  const before = io.sockets.sockets.size;
  client.disconnect();
  await vi.waitFor(() => expect(io.sockets.sockets.size).toBe(before - 1));
}

/** Holds findOrCreateUser until `release()`; `waiting` resolves once a join is held. */
function holdJoins() {
  let release!: () => void;
  gate.wait = new Promise<void>((resolve) => (release = resolve));
  const waiting = new Promise<void>((resolve) => (gate.onWaiting = resolve));
  return { waiting, release };
}

describe('snapshot', () => {
  test('is sent on connect with every user and their current online status', async () => {
    await findOrCreateUser(db, 'sam');
    const { client: djTab } = await connect();
    const ack = await join(djTab, 'dj');

    const { snapshot } = await connect();

    expect(ack.ok).toBe(true);
    expect(snapshot).toEqual([
      { id: expect.any(Number), name: 'dj', online: true },
      { id: expect.any(Number), name: 'sam', online: false },
    ]);
  });
});

describe('user:join', () => {
  test('acknowledges with the user and broadcasts user:online', async () => {
    const watcher = await observer();
    const { client } = await connect();

    const ack = await join(client, 'dj');
    await watcher.flush();

    expect(ack).toEqual({ ok: true, user: { id: expect.any(Number), name: 'dj' } });
    if (!ack.ok) return;
    expect(watcher.events).toEqual([{ event: 'user:online', id: ack.user.id }]);
  });

  test('rejects an invalid name as invalid and creates no user', async () => {
    const { client } = await connect();

    const ack = await join(client, 'd j');

    expect(ack).toEqual({
      ok: false,
      error: { kind: 'invalid', message: 'Name may only contain letters, digits, - and _.' },
    });
    expect(await listUsers(db)).toEqual([]);
  });

  test('two connections as the same user broadcast user:online once', async () => {
    const watcher = await observer();
    const { client: tab1 } = await connect();
    const { client: tab2 } = await connect();

    await Promise.all([join(tab1, 'dj'), join(tab2, 'DJ')]);
    await watcher.flush();

    expect(watcher.events.filter((e) => e.event === 'user:online')).toHaveLength(1);
  });

  test('rejoining as a different name moves presence to the new user', async () => {
    const watcher = await observer();
    const { client } = await connect();
    const dj = await join(client, 'dj');

    const sam = await join(client, 'sam');
    await watcher.flush();

    if (!dj.ok || !sam.ok) throw new Error('joins failed');
    expect(watcher.events).toEqual([
      { event: 'user:online', id: dj.user.id },
      { event: 'user:offline', id: dj.user.id },
      { event: 'user:online', id: sam.user.id },
    ]);
    expect(isOnline(io, dj.user.id)).toBe(false);
    expect(isOnline(io, sam.user.id)).toBe(true);
  });

  test('rejoining as the same name on the same socket does not go offline', async () => {
    const watcher = await observer();
    const { client } = await connect();
    const first = await join(client, 'dj');

    const second = await join(client, 'DJ');
    await watcher.flush();

    if (!first.ok || !second.ok) throw new Error('joins failed');
    expect(second.user).toEqual(first.user);
    expect(watcher.events).toEqual([{ event: 'user:online', id: first.user.id }]);
    expect(isOnline(io, first.user.id)).toBe(true);
  });
});

describe('disconnect', () => {
  test('closing one of two connections keeps the user online; closing the last goes offline', async () => {
    const watcher = await observer();
    const { client: tab1 } = await connect();
    const { client: tab2 } = await connect();
    const ack = await join(tab1, 'dj');
    await join(tab2, 'dj');
    if (!ack.ok) throw new Error('join failed');

    await close(tab1);
    await watcher.flush();
    expect(watcher.events).toEqual([{ event: 'user:online', id: ack.user.id }]);

    await close(tab2);
    await watcher.flush();
    expect(watcher.events).toEqual([
      { event: 'user:online', id: ack.user.id },
      { event: 'user:offline', id: ack.user.id },
    ]);
  });

  test('a connection that closes while its join is in flight leaves the user offline', async () => {
    const watcher = await observer();
    const { client } = await connect();
    const { waiting, release } = holdJoins();

    void join(client, 'dj').catch(() => {}); // never acknowledged: the socket is gone
    await waiting;
    await close(client);
    release();

    const [dj] = await vi.waitFor(async () => {
      const users = await listUsers(db);
      expect(users).toHaveLength(1);
      return users;
    });
    await watcher.flush();
    expect(watcher.events).toEqual([]);
    expect(isOnline(io, dj!.id)).toBe(false);
  });
});

describe('user:logout', () => {
  test('broadcasts user:offline and the socket keeps receiving events', async () => {
    const watcher = await observer();
    const { client } = await connect();
    const received: number[] = [];
    client.on('user:online', ({ id }) => received.push(id));
    const dj = await join(client, 'dj');
    if (!dj.ok) throw new Error('join failed');

    await client.emitWithAck('user:logout');
    received.length = 0; // drop this socket's own online event, delivered before the logout ack
    const { client: other } = await connect();
    const sam = await join(other, 'sam');
    await watcher.flush();
    await client.emitWithAck('user:logout'); // flush the logged-out socket too

    if (!sam.ok) throw new Error('join failed');
    expect(watcher.events).toEqual([
      { event: 'user:online', id: dj.user.id },
      { event: 'user:offline', id: dj.user.id },
      { event: 'user:online', id: sam.user.id },
    ]);
    expect(received).toEqual([sam.user.id]);
  });

  test('a logout sent while a join is in flight leaves the user offline', async () => {
    const watcher = await observer();
    const { client } = await connect();
    const { waiting, release } = holdJoins();

    const pendingJoin = join(client, 'dj');
    await waiting;
    await client.emitWithAck('user:logout');
    release();
    const ack = await pendingJoin;
    await watcher.flush();

    expect(ack).toEqual({ ok: false, error: { kind: 'server', message: 'Join was cancelled.' } });
    expect(watcher.events).toEqual([]);
    const [dj] = await listUsers(db);
    expect(isOnline(io, dj!.id)).toBe(false);
  });
});
