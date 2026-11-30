// Presence is derived from Socket.IO's own room membership: every socket joined as a user is in that
// user's room, and the user is online while the room has any sockets. Nothing is stored.
//
// These per-user rooms only group a user's connections; they are not chat rooms (the app has a single
// shared room). Reads are synchronous against the default in-memory adapter, which is what makes the
// "first in / last out" checks in the handlers race-free on a single server.
import type { ChatServer } from './types';

const USER_ROOM_PREFIX = 'user:';

/**
 * Every joined socket, whichever user it is joined as. Messages are broadcast here, so lobby
 * visitors don't receive them. A group of connections, not a chat room (there is only one).
 */
export const JOINED_ROOM = 'joined';

export function userRoom(userId: number): string {
  return `${USER_ROOM_PREFIX}${userId}`;
}

/** Number of connections currently joined as this user. */
export function connectionCount(io: ChatServer, userId: number): number {
  return io.sockets.adapter.rooms.get(userRoom(userId))?.size ?? 0;
}

export function isOnline(io: ChatServer, userId: number): boolean {
  return connectionCount(io, userId) > 0;
}

/** IDs of every online user. Skips the per-socket rooms Socket.IO creates automatically. */
export function onlineUserIds(io: ChatServer): Set<number> {
  const ids = new Set<number>();
  for (const room of io.sockets.adapter.rooms.keys()) {
    if (room.startsWith(USER_ROOM_PREFIX)) ids.add(Number(room.slice(USER_ROOM_PREFIX.length)));
  }
  return ids;
}
