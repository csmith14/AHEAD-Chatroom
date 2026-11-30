// The room's messages: the newest page from the server plus everything that arrives live.
//
// The hook subscribes to `message:new` before requesting history, so a message stored while the
// history query runs is either in the page or broadcast after the subscription; it is never missed.
// Every source (the page, send acks, broadcasts) goes through one merge by id, so arrival order
// doesn't matter and nothing shows twice.
import { useCallback, useEffect, useState } from 'react';
import type { Message, SendAck } from '../../shared/events';
import type { SendMessagePayload } from '../../shared/messages';
import type { ChatClientSocket } from '../realtime/socket';

const REQUEST_TIMEOUT_MS = 5000;

/** Adds messages that aren't already present (by id), keeping the list ordered by id. */
export function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const known = new Set(current.map((m) => m.id));
  const added = incoming.filter((m) => !known.has(m.id) && known.add(m.id));
  if (added.length === 0) return current;
  return [...current, ...added].sort((a, b) => a.id - b.id);
}

export function useMessages(socket: ChatClientSocket) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const merge = useCallback((incoming: Message[]) => {
    setMessages((current) => mergeMessages(current, incoming));
  }, []);

  useEffect(() => {
    let active = true;
    const onMessage = (message: Message) => merge([message]);
    socket.on('message:new', onMessage); // before the history request: see the comment above

    socket
      .timeout(REQUEST_TIMEOUT_MS)
      .emitWithAck('messages:history', {})
      .then((ack) => {
        if (!active) return;
        if (ack.ok) merge(ack.messages);
        else setError(ack.error.message);
      })
      .catch(() => {
        if (active) setError('Could not load messages.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      socket.off('message:new', onMessage);
    };
  }, [socket, merge]);

  /**
   * Sends a message. `volatile` drops the packet if the socket is disconnected at that instant, so a
   * failed send is never delivered later; the timeout then reports it as possibly not sent.
   */
  const send = useCallback(
    async (payload: SendMessagePayload): Promise<SendAck> => {
      try {
        const ack = await socket.timeout(REQUEST_TIMEOUT_MS).volatile.emitWithAck('message:send', payload);
        if (ack.ok) merge([ack.message]);
        return ack;
      } catch {
        return {
          ok: false,
          error: {
            kind: 'server',
            message: 'Your message may not have been sent. Send it again to retry.',
          },
        };
      }
    },
    [socket, merge],
  );

  return { messages, loading, error, send };
}
