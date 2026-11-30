// A stand-in for the Socket.IO client in tests: tests play the server by calling `serverEmit`, and
// script replies to requests with `respondTo` (or `respondToJoin`).
import { vi } from 'vitest';
import type { HistoryAck, JoinAck, SendAck } from '../../shared/events';
import type { ChatClientSocket } from '../realtime/socket';

type Handler = (...args: unknown[]) => void;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- payloads differ per event
type Responder = (payload: any) => unknown;

export function createFakeSocket() {
  const handlers = new Map<string, Set<Handler>>();
  const responders = new Map<string, Responder>([
    ['user:join', ({ name }: { name: string }): JoinAck => ({ ok: true, user: { id: 1, name } })],
    ['messages:history', (): HistoryAck => ({ ok: true, messages: [] })],
    [
      'message:send',
      ({ clientId, body }: { clientId: string; body: string }): SendAck => ({
        ok: true,
        message: {
          id: 1,
          clientId,
          body,
          createdAt: new Date().toISOString(),
          author: { id: 1, name: 'dj' },
        },
      }),
    ],
  ]);

  const fake = {
    connected: false,
    on(event: string, handler: Handler) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(handler);
      return fake;
    },
    off(event: string, handler: Handler) {
      handlers.get(event)?.delete(handler);
      return fake;
    },
    connect: vi.fn(() => {
      fake.connected = true;
      fake.serverEmit('connect');
      return fake;
    }),
    disconnect: vi.fn(() => {
      fake.connected = false;
      return fake;
    }),
    timeout: () => fake,
    get volatile() {
      return fake;
    },
    emitWithAck: vi.fn(async (event: string, payload?: unknown) => responders.get(event)?.(payload)),
    emit: vi.fn((_event: string, ...args: unknown[]) => {
      const ack = args.at(-1);
      if (typeof ack === 'function') ack();
      return fake;
    }),

    /** Delivers an event to the client as if the server sent it. */
    serverEmit(event: string, ...args: unknown[]) {
      for (const handler of handlers.get(event) ?? []) handler(...args);
    },
    /** Scripts the server's reply to a request. Return a promise to control timing, or throw to time out. */
    respondTo(event: string, responder: Responder) {
      responders.set(event, responder);
    },
    respondToJoin(responder: (name: string) => JoinAck | Promise<JoinAck>) {
      responders.set('user:join', ({ name }: { name: string }) => responder(name));
    },
  };

  return Object.assign(fake, { asSocket: () => fake as unknown as ChatClientSocket });
}

export type FakeSocket = ReturnType<typeof createFakeSocket>;
