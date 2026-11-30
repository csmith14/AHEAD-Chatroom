import type { Server, Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents, User } from '../../shared/events';

/** Per-connection state Socket.IO keeps in `socket.data`. */
export interface SocketData {
  /** The user this socket is joined as, if any. */
  user?: User;
  /** Incremented by every join and logout, so an in-flight join can tell it was superseded. */
  joinSeq?: number;
}

// Third parameter: events between server instances (none; single server only).
export type ChatServer = Server<ClientToServerEvents, ServerToClientEvents, object, SocketData>;
export type ChatSocket = Socket<ClientToServerEvents, ServerToClientEvents, object, SocketData>;
