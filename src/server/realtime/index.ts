import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { Database } from '../db/types';
import { registerMessageHandlers } from './messageHandlers';
import type { ChatServer } from './types';
import { registerUserHandlers } from './userHandlers';

/**
 * Attaches the typed Socket.IO server to an HTTP server. Socket.IO's defaults handle heartbeats
 * (pingInterval 25s, pingTimeout 20s) and client reconnection.
 */
export function createRealtimeServer(httpServer: HttpServer, db: Database): ChatServer {
  const io: ChatServer = new Server(httpServer);
  registerUserHandlers(io, db);
  registerMessageHandlers(io, db);
  return io;
}
