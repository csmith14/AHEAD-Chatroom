import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/events';

export type ChatClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * The app's single connection, to the server that served the page. It doesn't connect on import:
 * `App` connects it after the hooks have subscribed, so the snapshot sent on connect isn't missed.
 * Socket.IO reconnects automatically after drops and server restarts.
 */
export const socket: ChatClientSocket = io({ autoConnect: false });
