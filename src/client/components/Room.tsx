import { useMemo } from 'react';
import type { User, UserWithStatus } from '../../shared/events';
import { useConnection } from '../hooks/useConnection';
import { useMessages } from '../hooks/useMessages';
import type { ChatClientSocket } from '../realtime/socket';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import { UserList } from './UserList';

interface RoomProps {
  socket: ChatClientSocket;
  user: User;
  users: UserWithStatus[];
  loaded: boolean;
  /** From `useSession`; a change means the socket rejoined, so missed messages are fetched. */
  joinCount: number;
  /** Why rejoining after a reconnect failed; the room stays on screen with a Try again button. */
  rejoinError: string | null;
  onRetryRejoin: () => void;
  onLogout: () => void;
}

/**
 * The single shared chat room. Stays mounted across reconnects as the same user (keyed by user id in
 * `App`), so the draft and loaded messages survive.
 */
export function Room({
  socket,
  user,
  users,
  loaded,
  joinCount,
  rejoinError,
  onRetryRejoin,
  onLogout,
}: RoomProps) {
  const connected = useConnection(socket);
  const { messages, loading, error, hasOlder, loadingOlder, loadOlder, send } = useMessages(
    socket,
    joinCount,
  );
  const deliveredClientIds = useMemo(() => new Set(messages.map((m) => m.clientId)), [messages]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p>
          Signed in as <strong>{user.name}</strong>
        </p>
        <button type="button" onClick={onLogout} className="rounded border border-gray-300 px-3 py-1">
          Log out
        </button>
      </div>
      {rejoinError && (
        <div role="alert" className="flex items-center justify-between gap-4 rounded bg-red-50 p-3">
          <p className="text-sm text-red-700">Couldn't rejoin the chat: {rejoinError}</p>
          <button type="button" onClick={onRetryRejoin} className="rounded border border-red-300 px-3 py-1">
            Try again
          </button>
        </div>
      )}
      <section aria-labelledby="messages-heading" className="space-y-2">
        <h2 id="messages-heading" className="text-lg font-semibold">
          Messages
        </h2>
        <MessageList
          messages={messages}
          loading={loading}
          error={error}
          hasOlder={hasOlder}
          loadingOlder={loadingOlder}
          onLoadOlder={() => void loadOlder()}
        />
        <Composer
          onSend={send}
          connected={connected}
          paused={rejoinError !== null}
          deliveredClientIds={deliveredClientIds}
        />
      </section>
      <section aria-labelledby="users-heading" className="space-y-2">
        <h2 id="users-heading" className="text-lg font-semibold">
          Users
        </h2>
        <UserList users={users} loaded={loaded} currentUserId={user.id} />
      </section>
    </div>
  );
}
