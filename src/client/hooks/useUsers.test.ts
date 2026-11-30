import { describe, expect, test } from 'vitest';
import type { UserWithStatus } from '../../shared/events';
import { initialUsersState, usersReducer, type UsersAction, type UsersState } from './useUsers';

const dj = { id: 1, name: 'dj' };
const sam = { id: 2, name: 'sam' };

function run(...actions: UsersAction[]): UsersState {
  return actions.reduce(usersReducer, initialUsersState);
}

function snapshot(...users: UserWithStatus[]): UsersAction {
  return { type: 'snapshot', users };
}

describe('usersReducer', () => {
  test('a snapshot replaces the list and marks it loaded', () => {
    const state = run(snapshot({ ...dj, online: true }, { ...sam, online: false }));

    expect(state.loaded).toBe(true);
    expect(state.users).toEqual([
      { ...dj, online: true },
      { ...sam, online: false },
    ]);
  });

  test('a new user coming online is added', () => {
    const state = run(snapshot({ ...dj, online: false }), { type: 'online', user: sam });

    expect(state.users).toEqual([
      { ...dj, online: false },
      { ...sam, online: true },
    ]);
  });

  test('an existing user goes online and offline', () => {
    const online = run(snapshot({ ...dj, online: false }), { type: 'online', user: dj });
    expect(online.users).toEqual([{ ...dj, online: true }]);

    const offline = usersReducer(online, { type: 'offline', id: dj.id });
    expect(offline.users).toEqual([{ ...dj, online: false }]);
  });

  test('events received before the snapshot are replayed on top of it, in order', () => {
    const state = run(
      { type: 'connect' },
      { type: 'online', user: sam }, // joined while the server was building the snapshot
      { type: 'offline', id: dj.id },
      snapshot({ ...dj, online: true }), // doesn't include sam
    );

    expect(state.users).toEqual([
      { ...dj, online: false },
      { ...sam, online: true },
    ]);
  });

  test('events before the snapshot are not applied until it arrives', () => {
    const state = run({ type: 'connect' }, { type: 'online', user: sam });

    expect(state.users).toEqual([]);
    expect(state.loaded).toBe(false);
  });

  test('a reconnect buffers again until its own snapshot', () => {
    const state = run(snapshot({ ...dj, online: true }), { type: 'connect' }, { type: 'offline', id: dj.id });

    // The previous list stays visible; the event waits for the new snapshot.
    expect(state.users).toEqual([{ ...dj, online: true }]);

    expect(usersReducer(state, snapshot({ ...dj, online: true })).users).toEqual([{ ...dj, online: false }]);
  });
});
