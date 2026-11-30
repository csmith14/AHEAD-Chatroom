// Socket.IO handlers for the user list, joining, logging out and presence. Data access goes through
// the user service; presence comes from per-user rooms (see presence.ts).
import type { JoinAck, User } from '../../shared/events';
import { nameSchema } from '../../shared/names';
import type { Database } from '../db/types';
import { findOrCreateUser, listUsers } from '../services/users';
import { connectionCount, isOnline, JOINED_ROOM, onlineUserIds, userRoom } from './presence';
import type { ChatServer, ChatSocket } from './types';

export function registerUserHandlers(io: ChatServer, db: Database): void {
  io.on('connection', (socket) => {
    void sendSnapshot(io, db, socket);

    socket.on('user:join', (payload, ack) => {
      if (typeof ack !== 'function') return; // malformed client
      void join(io, db, socket, payload, ack);
    });

    socket.on('user:logout', (ack) => {
      nextJoinSeq(socket); // supersedes any join still in flight
      if (socket.data.user) leave(io, socket, socket.data.user);
      if (typeof ack === 'function') ack();
    });

    socket.on('disconnect', () => {
      // Socket.IO has already removed this socket from its rooms.
      const user = socket.data.user;
      if (user && !isOnline(io, user.id)) io.emit('user:offline', { id: user.id });
    });
  });
}

async function sendSnapshot(io: ChatServer, db: Database, socket: ChatSocket): Promise<void> {
  try {
    const users = await listUsers(db);
    // Online flags are read when the snapshot is sent, after the query. Events broadcast during the
    // query reach this socket first; the client replays them on top of the snapshot.
    const online = onlineUserIds(io);
    socket.emit(
      'users:snapshot',
      users.map((user) => ({ ...user, online: online.has(user.id) })),
    );
  } catch (error) {
    console.error('Failed to send user snapshot', error);
  }
}

async function join(
  io: ChatServer,
  db: Database,
  socket: ChatSocket,
  payload: unknown,
  ack: (result: JoinAck) => void,
): Promise<void> {
  const parsed = nameSchema.safeParse((payload as { name?: unknown } | null)?.name);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Invalid name.';
    ack({ ok: false, error: { kind: 'invalid', message } });
    return;
  }

  const seq = nextJoinSeq(socket);
  let user: User;
  try {
    user = await findOrCreateUser(db, parsed.data);
  } catch (error) {
    console.error('Failed to join', error);
    ack({ ok: false, error: { kind: 'server', message: 'Could not join. Please try again.' } });
    return;
  }

  // While awaiting, the socket may have disconnected, logged out or started another join.
  if (!socket.connected) return;
  if (socket.data.joinSeq !== seq) {
    ack({ ok: false, error: { kind: 'server', message: 'Join was cancelled.' } });
    return;
  }

  // From here on everything is synchronous, so no other event can interleave.
  const previous = socket.data.user;
  const alreadyJoined = previous?.id === user.id;
  if (previous && !alreadyJoined) leave(io, socket, previous);

  // Joined in the same synchronous block as the user's room, so a cancelled join never receives
  // messages.
  socket.join([userRoom(user.id), JOINED_ROOM]);
  socket.data.user = user;
  ack({ ok: true, user });
  if (!alreadyJoined && connectionCount(io, user.id) === 1) io.emit('user:online', user);
}

/**
 * Removes the socket from the user's room and the joined room; broadcasts offline if it was the
 * user's last connection.
 */
function leave(io: ChatServer, socket: ChatSocket, user: User): void {
  socket.leave(userRoom(user.id));
  socket.leave(JOINED_ROOM);
  socket.data.user = undefined;
  if (!isOnline(io, user.id)) io.emit('user:offline', { id: user.id });
}

function nextJoinSeq(socket: ChatSocket): number {
  socket.data.joinSeq = (socket.data.joinSeq ?? 0) + 1;
  return socket.data.joinSeq;
}
