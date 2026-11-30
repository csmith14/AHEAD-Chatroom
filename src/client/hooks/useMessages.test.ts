import { act, renderHook } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { HistoryAck, Message, MessagePage } from '../../shared/events';
import type { HistoryCursor } from '../../shared/messages';
import { createFakeSocket } from '../testing/fakeSocket';
import { CATCH_UP_OVERLAP, catchUpCursor, mergeMessages, useMessages } from './useMessages';

function message(id: number, body = `message ${id}`): Message {
  return {
    id,
    clientId: `client-${id}`,
    body,
    createdAt: '2026-11-30T12:00:00.000Z',
    author: { id: 1, name: 'dj' },
  };
}

describe('mergeMessages', () => {
  test('adds new messages in id order', () => {
    expect(mergeMessages([message(1), message(3)], [message(2)]).map((m) => m.id)).toEqual([1, 2, 3]);
  });

  test('ignores messages already present', () => {
    const current = [message(1), message(2)];
    expect(mergeMessages(current, [message(2), message(1)])).toBe(current);
  });

  test('ignores duplicates within the incoming batch', () => {
    expect(mergeMessages([], [message(1), message(1)]).map((m) => m.id)).toEqual([1]);
  });
});

describe('useMessages', () => {
  test('a message received before the history page appears once, in its place', async () => {
    const socket = createFakeSocket();
    let respond!: (ack: HistoryAck) => void;
    socket.respondTo('messages:history', () => new Promise((resolve) => (respond = resolve)));
    const { result } = renderHook(() => useMessages(socket.asSocket(), 1));

    // Stored after the history query read the table, so it isn't in the page.
    act(() => socket.serverEmit('message:new', message(3)));
    await act(async () => respond({ ok: true, messages: [message(1), message(2), message(3)] }));

    expect(result.current.loading).toBe(false);
    expect(result.current.messages.map((m) => m.id)).toEqual([1, 2, 3]);
  });

  test('subscribes to message:new before requesting history', () => {
    const socket = createFakeSocket();
    const order: string[] = [];
    const on = socket.on.bind(socket);
    vi.spyOn(socket, 'on').mockImplementation((event, handler) => {
      order.push(`on ${event}`);
      return on(event, handler);
    });
    socket.emitWithAck.mockImplementation(async (event: string) => {
      order.push(`emit ${event}`);
      return { ok: true, messages: [] };
    });

    renderHook(() => useMessages(socket.asSocket(), 1));

    expect(order).toEqual(['on message:new', 'emit messages:history']);
  });

  test('a successful send merges the acknowledged message', async () => {
    const socket = createFakeSocket();
    const { result } = renderHook(() => useMessages(socket.asSocket(), 1));

    await act(() => result.current.send({ clientId: crypto.randomUUID(), body: 'hello' }));

    expect(result.current.messages.map((m) => m.body)).toEqual(['hello']);
  });

  test('a send with no response reports that it may not have been sent', async () => {
    const socket = createFakeSocket();
    socket.respondTo('message:send', () => {
      throw new Error('operation has timed out');
    });
    const { result } = renderHook(() => useMessages(socket.asSocket(), 1));

    const ack = await act(() => result.current.send({ clientId: crypto.randomUUID(), body: 'hi' }));

    expect(ack).toEqual({
      ok: false,
      error: {
        kind: 'server',
        message: 'Your message may not have been sent. Send it again to retry.',
      },
    });
  });
});

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const page = (from: number, to: number, more: Partial<MessagePage> = {}): HistoryAck => ({
  ok: true,
  messages: range(from, to).map((id) => message(id)),
  ...more,
});

/** A hook whose history requests are answered by `history(cursor)`; `requests` records the cursors. */
async function withHistory(history: (cursor: HistoryCursor) => HistoryAck | Promise<HistoryAck>) {
  const socket = createFakeSocket();
  const requests: HistoryCursor[] = [];
  socket.respondTo('messages:history', (cursor: HistoryCursor) => {
    requests.push(cursor);
    return history(cursor);
  });
  const hook = renderHook(({ joinCount }) => useMessages(socket.asSocket(), joinCount), {
    initialProps: { joinCount: 1 },
  });
  await vi.waitFor(() => expect(hook.result.current.loading).toBe(false));
  const ids = () => hook.result.current.messages.map((m) => m.id);
  return { socket, hook, requests, ids };
}

describe('catchUpCursor', () => {
  test('is the id of the 20th-newest message when at least 20 are loaded', () => {
    const loaded = range(31, 80).map((id) => message(id));
    expect(catchUpCursor(loaded)).toBe(80 - CATCH_UP_OVERLAP + 1);
  });

  test('is one below the oldest when fewer are loaded', () => {
    expect(catchUpCursor(range(5, 10).map((id) => message(id)))).toBe(4);
  });

  test('is null when no valid cursor exists (reset instead)', () => {
    expect(catchUpCursor([])).toBeNull();
    expect(catchUpCursor([message(1), message(2)])).toBeNull();
  });
});

describe('useMessages: older pages', () => {
  test('loadOlder prepends the page before the oldest message', async () => {
    const { hook, requests, ids } = await withHistory((cursor) =>
      cursor.before ? page(21, 70, { hasOlder: true }) : page(71, 120, { hasOlder: true }),
    );

    await act(() => hook.result.current.loadOlder());

    expect(requests).toEqual([{}, { before: 71 }]);
    expect(ids()).toEqual(range(21, 120));
    expect(hook.result.current.hasOlder).toBe(true);
  });

  test('loadOlder sends nothing when there are no older messages', async () => {
    const { hook, requests } = await withHistory(() => page(1, 10, { hasOlder: false }));

    await act(() => hook.result.current.loadOlder());

    expect(requests).toEqual([{}]);
  });

  test('loadOlder sends one request at a time', async () => {
    let release!: () => void;
    const { hook, requests } = await withHistory((cursor) =>
      cursor.before
        ? new Promise((resolve) => (release = () => resolve(page(21, 70, { hasOlder: false }))))
        : page(71, 120, { hasOlder: true }),
    );

    await act(async () => {
      const first = hook.result.current.loadOlder();
      void hook.result.current.loadOlder();
      release();
      await first;
    });

    expect(requests).toEqual([{}, { before: 71 }]);
    expect(hook.result.current.hasOlder).toBe(false);
  });
});

describe('useMessages: catch-up after a rejoin', () => {
  test('requests after the 20th-newest message and merges the overlap without duplicates', async () => {
    const { hook, requests, ids } = await withHistory((cursor) =>
      cursor.after ? page(cursor.after + 1, 103, { hasNewer: false }) : page(51, 98, { hasOlder: true }),
    );

    hook.rerender({ joinCount: 2 });

    await vi.waitFor(() => expect(ids()).toEqual(range(51, 103)));
    expect(requests).toEqual([{}, { after: 79 }]); // 98 is newest; the 20th-newest is 79
  });

  test('fills in a message with a lower id than one already received', async () => {
    const { socket, hook, requests, ids } = await withHistory((cursor) =>
      cursor.after ? page(cursor.after + 1, 101, { hasNewer: false }) : page(61, 98, { hasOlder: true }),
    );
    // 99 was stored first but committed after 100; this tab got 100 live, then disconnected.
    act(() => socket.serverEmit('message:new', message(100)));

    hook.rerender({ joinCount: 2 });

    await vi.waitFor(() => expect(ids()).toEqual(range(61, 101)));
    expect(requests.at(-1)).toEqual({ after: 80 }); // loaded 61–98 and 100: the 20th-newest is 80
  });

  test('resets to the newest page when more than a page was missed, keeping newer live messages', async () => {
    const { socket, hook, requests, ids } = await withHistory(() => page(1, 30, { hasOlder: false }));
    // After the rejoin: more than a page was missed, and 201 arrives live while the reset page loads.
    socket.respondTo('messages:history', (cursor: HistoryCursor) => {
      requests.push(cursor);
      if (cursor.after) return page(cursor.after + 1, cursor.after + 50, { hasNewer: true });
      socket.serverEmit('message:new', message(201));
      return page(151, 200, { hasOlder: true });
    });

    hook.rerender({ joinCount: 2 });

    await vi.waitFor(() => expect(ids()).toEqual(range(151, 201)));
    expect(requests).toEqual([{}, { after: 11 }, {}]); // loaded 1–30: the 20th-newest is 11
    expect(hook.result.current.hasOlder).toBe(true);
  });
});
