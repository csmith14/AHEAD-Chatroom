import type { User, UserWithStatus } from '../../shared/events';
import { UserList } from './UserList';

interface RoomProps {
  user: User;
  users: UserWithStatus[];
  loaded: boolean;
  onLogout: () => void;
}

/** The single shared chat room. Messages are added in the next slice. */
export function Room({ user, users, loaded, onLogout }: RoomProps) {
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
      <section aria-labelledby="messages-heading" className="space-y-2">
        <h2 id="messages-heading" className="text-lg font-semibold">
          Messages
        </h2>
        <p className="text-sm text-gray-500">Messages are coming soon.</p>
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
