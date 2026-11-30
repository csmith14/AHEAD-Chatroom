// The room's messages: the newest page from the server, older pages on request, everything that
// arrives live, and a catch-up after each rejoin.
//
// The hook subscribes to `message:new` before requesting history, so a message stored while the
// history query runs is either in the page or broadcast after the subscription; it is never missed.
// Every source (pages, send acks, broadcasts, catch-up) goes through one merge by id, so arrival order
// doesn't matter and nothing shows twice.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { HistoryAck, Message, SendAck } from '../../shared/events';
import type { HistoryCursor, SendMessagePayload } from '../../shared/messages';
import type { ChatClientSocket } from '../realtime/socket';

const REQUEST_TIMEOUT_MS = 5000;

/**
 * How many of the newest loaded messages catch-up re-reads. Ids are assigned at insert but
 * transactions can commit out of order, so a message with a lower id than one already received can
 * still appear; re-reading the last few covers sends that were in flight at the disconnect.
 */
export const CATCH_UP_OVERLAP = 20;

/** Adds messages that aren't already present (by id), keeping the list ordered by id. */
export function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const known = new Set(current.map((m) => m.id));
  const added = incoming.filter((m) => !known.has(m.id) && known.add(m.id));
  if (added.length === 0) return current;
  return [...current, ...added].sort((a, b) => a.id - b.id);
}

/** The `after` cursor for catch-up, or null when only a reset can guarantee no gap. */
export function catchUpCursor(messages: Message[]): number | null {
  const anchor =
    messages.length >= CATCH_UP_OVERLAP
      ? messages[messages.length - CATCH_UP_OVERLAP]!.id
      : (messages[0]?.id ?? 0) - 1;
  return anchor >= 1 ? anchor : null;
}

/**
 * @param joinCount from `useSession`; a change after the room mounted means the socket rejoined
 *   (after a reconnect), so messages sent meanwhile are fetched.
 */
export function useMessages(socket: ChatClientSocket, joinCount: number) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Read by async callbacks, which would otherwise see the messages from when they were created.
  const latest = useRef(messages);
  useEffect(() => {
    latest.current = messages;
  }, [messages]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const merge = useCallback((incoming: Message[]) => {
    setMessages((current) => mergeMessages(current, incoming));
  }, []);

  const requestHistory = useCallback(
    (cursor: HistoryCursor): Promise<HistoryAck> =>
      socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('messages:history', cursor),
    [socket],
  );

  // Initial load: subscribe, then request the newest page.
  useEffect(() => {
    let active = true;
    const onMessage = (message: Message) => merge([message]);
    socket.on('message:new', onMessage); // before the history request: see the comment above

    requestHistory({})
      .then((ack) => {
        if (!active) return;
        if (!ack.ok) return setError(ack.error.message);
        merge(ack.messages);
        setHasOlder(ack.hasOlder ?? false);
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
  }, [socket, merge, requestHistory]);

  const olderInFlight = useRef(false);
  /** Loads the page before the oldest loaded message. One request at a time. */
  const loadOlder = useCallback(async () => {
    const oldest = latest.current[0];
    if (!hasOlder || !oldest || olderInFlight.current) return;
    olderInFlight.current = true;
    setLoadingOlder(true);
    try {
      const ack = await requestHistory({ before: oldest.id });
      if (!mounted.current) return;
      if (!ack.ok) return setError(ack.error.message);
      merge(ack.messages);
      setHasOlder(ack.hasOlder ?? false);
    } catch {
      if (mounted.current) setError('Could not load older messages.');
    } finally {
      olderInFlight.current = false;
      if (mounted.current) setLoadingOlder(false);
    }
  }, [hasOlder, merge, requestHistory]);

  /**
   * After a rejoin: re-read from the 20th-newest loaded message and merge, keeping loaded history and
   * the reader's place. If more than a page was missed, reset to the newest page instead (keeping any
   * live messages newer than it), so there's never a gap.
   */
  const catchUp = useCallback(async () => {
    const after = catchUpCursor(latest.current);
    try {
      if (after !== null) {
        const ack = await requestHistory({ after });
        if (!mounted.current) return;
        if (!ack.ok) return setError(ack.error.message);
        if (!ack.hasNewer) return merge(ack.messages);
      }
      const page = await requestHistory({});
      if (!mounted.current) return;
      if (!page.ok) return setError(page.error.message);
      const newestInPage = page.messages.at(-1)?.id ?? 0;
      setMessages((current) =>
        mergeMessages(
          page.messages,
          current.filter((m) => m.id > newestInPage),
        ),
      );
      setHasOlder(page.hasOlder ?? false);
    } catch {
      if (mounted.current) setError('Could not load messages sent while you were disconnected.');
    }
  }, [merge, requestHistory]);

  // joinCount when the room mounted; the initial load covers that join.
  const mountedJoinCount = useRef(joinCount);
  useEffect(() => {
    if (joinCount === mountedJoinCount.current) return;
    mountedJoinCount.current = joinCount;
    setError(null);
    void catchUp();
  }, [joinCount, catchUp]);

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

  return { messages, loading, error, hasOlder, loadingOlder, loadOlder, send };
}
