import type { JoinAck, UserWithStatus } from '../../shared/events';
import { JoinForm } from './JoinForm';
import { UserList } from './UserList';

interface LobbyProps {
  users: UserWithStatus[];
  loaded: boolean;
  /** Why an automatic rejoin failed, if it did. */
  error: string | null;
  onJoin: (name: string) => Promise<JoinAck>;
}

export function Lobby({ users, loaded, error, onJoin }: LobbyProps) {
  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <section aria-labelledby="join-heading" className="space-y-2">
        <h2 id="join-heading" className="text-lg font-semibold">
          Join the chat
        </h2>
        <JoinForm onJoin={onJoin} />
      </section>
      <section aria-labelledby="users-heading" className="space-y-2">
        <h2 id="users-heading" className="text-lg font-semibold">
          Users
        </h2>
        <UserList users={users} loaded={loaded} />
      </section>
    </div>
  );
}
