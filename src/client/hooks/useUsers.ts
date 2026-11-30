import { useEffect, useMemo, useReducer } from 'react';
import type { User, UserWithStatus } from '../../shared/events';
import type { ChatClientSocket } from '../realtime/socket';

type PresenceAction = { type: 'online'; user: User } | { type: 'offline'; id: number };

export type UsersAction =
  { type: 'connect' } | { type: 'snapshot'; users: UserWithStatus[] } | PresenceAction;

export interface UsersState {
  users: UserWithStatus[];
  /** Presence events received on this connection before its snapshot; null once it has arrived. */
  pending: PresenceAction[] | null;
  loaded: boolean;
}

export const initialUsersState: UsersState = { users: [], pending: [], loaded: false };

/**
 * The server queries the user list asynchronously, so presence events can reach this connection
 * before its snapshot does. Those events are held and replayed on top of the snapshot, in order;
 * otherwise a user who joined while the snapshot was being built would be missing from the list.
 */
export function usersReducer(state: UsersState, action: UsersAction): UsersState {
  switch (action.type) {
    case 'connect':
      return { ...state, pending: [] };
    case 'snapshot':
      return {
        users: (state.pending ?? []).reduce(applyPresence, action.users),
        pending: null,
        loaded: true,
      };
    case 'online':
    case 'offline':
      return state.pending
        ? { ...state, pending: [...state.pending, action] }
        : { ...state, users: applyPresence(state.users, action) };
  }
}

function applyPresence(users: UserWithStatus[], action: PresenceAction): UserWithStatus[] {
  if (action.type === 'offline') {
    return users.map((u) => (u.id === action.id ? { ...u, online: false } : u));
  }
  const online = { ...action.user, online: true };
  return users.some((u) => u.id === online.id)
    ? users.map((u) => (u.id === online.id ? online : u))
    : [...users, online];
}

/** Every user who has ever joined with live online status, sorted by name. */
export function useUsers(socket: ChatClientSocket): { users: UserWithStatus[]; loaded: boolean } {
  const [state, dispatch] = useReducer(usersReducer, initialUsersState);

  useEffect(() => {
    const onConnect = () => dispatch({ type: 'connect' });
    const onSnapshot = (users: UserWithStatus[]) => dispatch({ type: 'snapshot', users });
    const onOnline = (user: User) => dispatch({ type: 'online', user });
    const onOffline = ({ id }: { id: number }) => dispatch({ type: 'offline', id });

    socket.on('connect', onConnect);
    socket.on('users:snapshot', onSnapshot);
    socket.on('user:online', onOnline);
    socket.on('user:offline', onOffline);
    return () => {
      socket.off('connect', onConnect);
      socket.off('users:snapshot', onSnapshot);
      socket.off('user:online', onOnline);
      socket.off('user:offline', onOffline);
    };
  }, [socket]);

  const users = useMemo(
    () => [...state.users].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())),
    [state.users],
  );
  return { users, loaded: state.loaded };
}
