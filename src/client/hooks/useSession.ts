// The browser's session: the joined name, remembered in localStorage and shared by every tab.
//
// - Joining stores the name; every (re)connection rejoins with it, so refreshes and server restarts
//   don't log the user out.
// - A rejoin rejected as `invalid` forgets the name; `server` errors and timeouts keep it for the next
//   connection.
// - Other tabs follow changes to the stored name through the browser's `storage` event: removed means
//   log out, a different name means join as it.
// - Rejoining as the user already shown (after a reconnect) is silent: `status` stays `joined`, so the
//   room, its draft and its messages stay on screen. A `server` failure then keeps the room and sets
//   `rejoinError` for a Try again button; `invalid` still returns to the lobby.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { JoinAck, User } from '../../shared/events';
import type { ChatClientSocket } from '../realtime/socket';

export const SESSION_STORAGE_KEY = 'chat.name';
const JOIN_TIMEOUT_MS = 5000;

export interface Session {
  /**
   * `joining` is shown only while rejoining automatically from the lobby (first load of a remembered
   * session, or another tab switching user); the join form tracks its own submits.
   */
  status: 'lobby' | 'joining' | 'joined';
  user: User | null;
  /** Why the last automatic rejoin failed, shown in the lobby. */
  error: string | null;
  /** Why a silent rejoin failed while the room stayed on screen, shown in the room. */
  rejoinError: string | null;
  /** Incremented on every successful join, so the room can catch up after a rejoin. */
  joinCount: number;
}

export function useSession(socket: ChatClientSocket) {
  const [session, setSession] = useState<Session>(() => ({
    status: readName() ? 'joining' : 'lobby',
    user: null,
    error: null,
    rejoinError: null,
    joinCount: 0,
  }));
  const userRef = useRef<User | null>(null);
  useEffect(() => {
    userRef.current = session.user;
  }, [session.user]);

  const onJoined = useCallback((user: User) => {
    writeName(user.name);
    setSession((s) => ({
      status: 'joined',
      user,
      error: null,
      rejoinError: null,
      joinCount: s.joinCount + 1,
    }));
  }, []);

  const toLobby = useCallback((error: string | null) => {
    setSession((s) => ({ ...s, status: 'lobby', user: null, error, rejoinError: null }));
  }, []);

  /** Joins from the join form. Returns the result so the form can show errors. */
  const join = useCallback(
    async (name: string): Promise<JoinAck> => {
      const ack = await requestJoin(socket, name);
      if (ack.ok) onJoined(ack.user);
      return ack;
    },
    [socket, onJoined],
  );

  const rejoin = useCallback(
    async (name: string) => {
      // Same user already shown (a reconnect): keep the room on screen while rejoining.
      const silent = userRef.current?.name === name;
      if (!silent) setSession((s) => ({ ...s, status: 'joining', error: null }));

      const ack = await requestJoin(socket, name);
      if (ack.ok) return onJoined(ack.user);
      if (ack.error.kind === 'invalid') {
        clearName();
        return toLobby(ack.error.message);
      }
      if (silent) setSession((s) => ({ ...s, rejoinError: ack.error.message }));
      else toLobby(ack.error.message);
    },
    [socket, onJoined, toLobby],
  );

  /** The room's Try again button after a silent rejoin failed. */
  const retryRejoin = useCallback(() => {
    const name = readName() ?? userRef.current?.name;
    if (name) void rejoin(name);
  }, [rejoin]);

  /** Leaves on this tab only; `logout` also clears storage so the other tabs follow. */
  const leave = useCallback(() => {
    socket.emit('user:logout', () => {});
    toLobby(null);
  }, [socket, toLobby]);

  const logout = useCallback(() => {
    clearName();
    leave();
  }, [leave]);

  useEffect(() => {
    const onConnect = () => {
      const name = readName();
      if (name) void rejoin(name);
    };
    const onStorage = (event: StorageEvent) => {
      // `key` is null when another tab cleared all storage.
      if (event.key !== null && event.key !== SESSION_STORAGE_KEY) return;
      const name = event.key === null ? null : event.newValue;
      if (name === null) leave();
      else if (name !== userRef.current?.name) void rejoin(name);
    };

    socket.on('connect', onConnect);
    window.addEventListener('storage', onStorage);
    return () => {
      socket.off('connect', onConnect);
      window.removeEventListener('storage', onStorage);
    };
  }, [socket, rejoin, leave]);

  return { ...session, join, logout, retryRejoin };
}

async function requestJoin(socket: ChatClientSocket, name: string): Promise<JoinAck> {
  try {
    return await socket.timeout(JOIN_TIMEOUT_MS).emitWithAck('user:join', { name });
  } catch {
    return {
      ok: false,
      error: { kind: 'server', message: 'The server did not respond. Please try again.' },
    };
  }
}

// localStorage can be unavailable (private mode, blocked storage). Joining still works; only
// remembering the session and syncing tabs are lost.
function readName(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeName(name: string): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, name);
  } catch {
    // ignore: see above
  }
}

function clearName(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore: see above
  }
}
