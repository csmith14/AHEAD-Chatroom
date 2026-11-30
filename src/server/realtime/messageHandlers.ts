// Socket.IO handlers for message history and sending. Only joined sockets may use them; new messages
// fan out to JOINED_ROOM, so every joined tab (including the sender's) gets each one, and the lobby
// gets none.
import type { HistoryAck, MessageError, SendAck } from '../../shared/events';
import { historyCursorSchema, sendMessageSchema } from '../../shared/messages';
import type { Database } from '../db/types';
import { type CreateMessageResult, createMessage, listMessages } from '../services/messages';
import { JOINED_ROOM } from './presence';
import type { ChatServer, ChatSocket } from './types';

const NOT_JOINED: MessageError = { kind: 'not-joined', message: 'Join the chat first.' };

export function registerMessageHandlers(io: ChatServer, db: Database): void {
  io.on('connection', (socket) => {
    socket.on('messages:history', (payload, ack) => {
      if (typeof ack !== 'function') return; // malformed client
      void history(db, socket, payload, ack);
    });

    socket.on('message:send', (payload, ack) => {
      if (typeof ack !== 'function') return; // malformed client
      void send(io, db, socket, payload, ack);
    });
  });
}

async function history(
  db: Database,
  socket: ChatSocket,
  payload: unknown,
  ack: (result: HistoryAck) => void,
): Promise<void> {
  if (!socket.data.user) return ack({ ok: false, error: NOT_JOINED });

  const cursor = historyCursorSchema.safeParse(payload);
  if (!cursor.success) {
    const message = cursor.error.issues[0]?.message ?? 'Invalid history request.';
    return ack({ ok: false, error: { kind: 'invalid', message } });
  }

  try {
    ack({ ok: true, ...(await listMessages(db, cursor.data)) });
  } catch (error) {
    console.error('Failed to load messages', error);
    ack({ ok: false, error: { kind: 'server', message: 'Could not load messages.' } });
  }
}

async function send(
  io: ChatServer,
  db: Database,
  socket: ChatSocket,
  payload: unknown,
  ack: (result: SendAck) => void,
): Promise<void> {
  // Captured now: the socket may log out or switch user while the insert runs.
  const author = socket.data.user;
  if (!author) return ack({ ok: false, error: NOT_JOINED });

  const parsed = sendMessageSchema.safeParse(payload);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Invalid message.';
    return ack({ ok: false, error: { kind: 'invalid', message } });
  }

  let result: CreateMessageResult;
  try {
    result = await createMessage(db, author, parsed.data);
  } catch (error) {
    console.error('Failed to send message', error);
    if (socket.connected) {
      ack({ ok: false, error: { kind: 'server', message: 'Could not send. Please try again.' } });
    }
    return;
  }

  if (result.kind === 'conflict') {
    return ack({ ok: false, error: { kind: 'invalid', message: 'Invalid message id.' } });
  }
  // A retry ('existing') was broadcast when it was first stored; don't send it twice. The broadcast
  // happens even if the sender disconnected meanwhile: the message is stored, so others should see it.
  if (result.kind === 'created') io.to(JOINED_ROOM).emit('message:new', result.message);
  if (socket.connected) ack({ ok: true, message: result.message });
}
