// Socket.IO contract shared by client and server. Both ends are typed against these interfaces, so
// a renamed event or changed payload fails to compile on whichever side wasn't updated.

export interface User {
  id: number;
  name: string;
}

export interface UserWithStatus extends User {
  online: boolean;
}

/**
 * Why a join failed. `invalid`: the name fails the shared schema, so retrying won't help.
 * `server`: anything else (database error, superseded join), which may succeed on retry.
 */
export type JoinErrorKind = 'invalid' | 'server';

export type JoinAck =
  { ok: true; user: User } | { ok: false; error: { kind: JoinErrorKind; message: string } };

export interface ServerToClientEvents {
  /** Every user who has ever joined, sent once on each new connection. */
  'users:snapshot': (users: UserWithStatus[]) => void;
  /** A user's first connection joined. May be a user the client hasn't seen yet. */
  'user:online': (user: User) => void;
  /** A user's last connection left. */
  'user:offline': (user: Pick<User, 'id'>) => void;
}

export interface ClientToServerEvents {
  'user:join': (payload: { name: string }, ack: (result: JoinAck) => void) => void;
  'user:logout': (ack: () => void) => void;
}
