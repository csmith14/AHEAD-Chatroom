import { act, renderHook } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { HistoryAck, Message } from '../../shared/events';
import { createFakeSocket } from '../testing/fakeSocket';
import { mergeMessages, useMessages } from './useMessages';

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
    const { result } = renderHook(() => useMessages(socket.asSocket()));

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

    renderHook(() => useMessages(socket.asSocket()));

    expect(order).toEqual(['on message:new', 'emit messages:history']);
  });

  test('a successful send merges the acknowledged message', async () => {
    const socket = createFakeSocket();
    const { result } = renderHook(() => useMessages(socket.asSocket()));

    await act(() => result.current.send({ clientId: crypto.randomUUID(), body: 'hello' }));

    expect(result.current.messages.map((m) => m.body)).toEqual(['hello']);
  });

  test('a send with no response reports that it may not have been sent', async () => {
    const socket = createFakeSocket();
    socket.respondTo('message:send', () => {
      throw new Error('operation has timed out');
    });
    const { result } = renderHook(() => useMessages(socket.asSocket()));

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
