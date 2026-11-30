import type { UserWithStatus } from '../../shared/events';

interface UserListProps {
  users: UserWithStatus[];
  loaded: boolean;
  currentUserId?: number;
}

export function UserList({ users, loaded, currentUserId }: UserListProps) {
  if (!loaded) return <p className="text-sm text-gray-500">Loading users…</p>;
  if (users.length === 0) return <p className="text-sm text-gray-500">No one has joined yet.</p>;

  return (
    <ul aria-label="Users" className="space-y-1">
      {users.map((user) => (
        <li key={user.id} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${user.online ? 'bg-green-500' : 'bg-gray-300'}`}
          />
          <span>
            {user.name}
            {user.id === currentUserId && ' (you)'}
          </span>
          <span className="text-sm text-gray-500">{user.online ? 'online' : 'offline'}</span>
        </li>
      ))}
    </ul>
  );
}
