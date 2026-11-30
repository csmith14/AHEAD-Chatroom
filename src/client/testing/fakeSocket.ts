// A stand-in for the Socket.IO client in tests: tests play the server by calling `serverEmit`, and
// decide how joins are answered with `joinResponse`.
import { vi } from 'vitest';
import type { JoinAck } from '../../shared/events';
import type { ChatClientSocket } from '../realtime/socket';

type Handler = (...args: unknown[]) => void;

export function createFakeSocket() {
  const handlers = new Map<string, Set<Handler>>();
  let joinResponse: (name: string) => JoinAck | Promise<JoinAck> = (name) => ({
    ok: true,
    user: { id: 1, name },
  });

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
    emitWithAck: vi.fn(async (event: string, payload?: { name: string }) =>
      event === 'user:join' ? joinResponse(payload!.name) : undefined,
    ),
    emit: vi.fn((_event: string, ...args: unknown[]) => {
      const ack = args.at(-1);
      if (typeof ack === 'function') ack();
      return fake;
    }),

    /** Delivers an event to the client as if the server sent it. */
    serverEmit(event: string, ...args: unknown[]) {
      for (const handler of handlers.get(event) ?? []) handler(...args);
    },
    respondToJoin(response: typeof joinResponse) {
      joinResponse = response;
    },
  };

  return Object.assign(fake, { asSocket: () => fake as unknown as ChatClientSocket });
}

export type FakeSocket = ReturnType<typeof createFakeSocket>;
