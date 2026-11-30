import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from './App';
import { createFakeSocket } from './testing/fakeSocket';

test('shows the live user list in the lobby, then the room after joining', async () => {
  const socket = createFakeSocket();
  render(<App socket={socket.asSocket()} />);

  expect(socket.connect).toHaveBeenCalled();
  act(() => socket.serverEmit('users:snapshot', [{ id: 2, name: 'sam', online: false }]));
  act(() => socket.serverEmit('user:online', { id: 2, name: 'sam' }));
  expect(screen.getByRole('heading', { name: 'Join the chat' })).toBeDefined();
  expect(screen.getByRole('listitem').textContent).toBe('samonline');

  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'dj' } });
  fireEvent.click(screen.getByRole('button', { name: 'Join' }));

  expect(await screen.findByText('Signed in as')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
  expect(screen.getByRole('heading', { name: 'Join the chat' })).toBeDefined();
});
