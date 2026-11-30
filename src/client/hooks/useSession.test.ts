import { act, renderHook } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { createFakeSocket } from '../testing/fakeSocket';
import { SESSION_STORAGE_KEY, useSession } from './useSession';

function setup() {
  const socket = createFakeSocket();
  const hook = renderHook(() => useSession(socket.asSocket()));
  const connect = () => act(() => void socket.connect());
  return { socket, hook, connect };
}

/** Simulates another tab changing the stored name (the browser fires `storage` in other tabs only). */
function changeInOtherTab(newValue: string | null) {
  if (newValue === null) localStorage.removeItem(SESSION_STORAGE_KEY);
  else localStorage.setItem(SESSION_STORAGE_KEY, newValue);
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: SESSION_STORAGE_KEY, newValue }));
  });
}

describe('useSession', () => {
  test('joining remembers the name', async () => {
    const { hook, connect } = setup();
    connect();

    await act(() => hook.result.current.join('dj'));

    expect(hook.result.current.status).toBe('joined');
    expect(hook.result.current.user).toEqual({ id: 1, name: 'dj' });
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe('dj');
  });

  test('rejoins with the remembered name on connect', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, 'dj');
    const { socket, hook, connect } = setup();
    expect(hook.result.current.status).toBe('joining');

    connect();

    await vi.waitFor(() => expect(hook.result.current.status).toBe('joined'));
    expect(socket.emitWithAck).toHaveBeenCalledWith('user:join', { name: 'dj' });
  });

  test('a server error on rejoin keeps the remembered name', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, 'dj');
    const { socket, hook, connect } = setup();
    socket.respondToJoin(() => ({
      ok: false,
      error: { kind: 'server', message: 'Could not join. Please try again.' },
    }));

    connect();

    await vi.waitFor(() => expect(hook.result.current.status).toBe('lobby'));
    expect(hook.result.current.error).toBe('Could not join. Please try again.');
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe('dj');
  });

  test('an invalid-name rejection on rejoin forgets the name', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, 'd j');
    const { socket, hook, connect } = setup();
    socket.respondToJoin(() => ({
      ok: false,
      error: { kind: 'invalid', message: 'Name may only contain letters, digits, - and _.' },
    }));

    connect();

    await vi.waitFor(() => expect(hook.result.current.status).toBe('lobby'));
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  test('logout forgets the name and tells the server', async () => {
    const { socket, hook, connect } = setup();
    connect();
    await act(() => hook.result.current.join('dj'));

    act(() => hook.result.current.logout());

    expect(hook.result.current.status).toBe('lobby');
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(socket.emit).toHaveBeenCalledWith('user:logout', expect.any(Function));
  });

  test('another tab clearing the name logs this tab out', async () => {
    const { socket, hook, connect } = setup();
    connect();
    await act(() => hook.result.current.join('dj'));

    changeInOtherTab(null);

    expect(hook.result.current.status).toBe('lobby');
    expect(socket.emit).toHaveBeenCalledWith('user:logout', expect.any(Function));
  });

  test('another tab setting a different name joins this tab as it', async () => {
    const { socket, hook, connect } = setup();
    connect();
    await act(() => hook.result.current.join('dj'));
    socket.respondToJoin((name) => ({ ok: true, user: { id: 2, name } }));

    changeInOtherTab('sam');

    await vi.waitFor(() => expect(hook.result.current.user).toEqual({ id: 2, name: 'sam' }));
  });

  test('another tab storing the same name does not rejoin', async () => {
    const { socket, hook, connect } = setup();
    connect();
    await act(() => hook.result.current.join('dj'));
    socket.emitWithAck.mockClear();

    changeInOtherTab('dj');

    expect(socket.emitWithAck).not.toHaveBeenCalled();
    expect(hook.result.current.status).toBe('joined');
  });
});
