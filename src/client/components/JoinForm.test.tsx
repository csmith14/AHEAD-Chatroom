import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { JoinAck } from '../../shared/events';
import { JoinForm } from './JoinForm';

function setup(response: JoinAck = { ok: true, user: { id: 1, name: 'dj' } }) {
  const onJoin = vi.fn(async () => response);
  render(<JoinForm onJoin={onJoin} />);
  const submit = (name: string) => {
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
  };
  return { onJoin, submit };
}

describe('JoinForm', () => {
  test.each([
    ['', 'Name is required.'],
    ['   ', 'Name is required.'],
    ['d j', 'Name may only contain letters, digits, - and _.'],
    ['a'.repeat(33), 'Name must be at most 32 characters.'],
  ])('shows an error for %j and does not submit', async (name, message) => {
    const { onJoin, submit } = setup();

    submit(name);

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(onJoin).not.toHaveBeenCalled();
  });

  test('submits the trimmed name', async () => {
    const { onJoin, submit } = setup();

    submit(' DJ ');

    await vi.waitFor(() => expect(onJoin).toHaveBeenCalledWith('DJ'));
  });

  test('shows the error from the server', async () => {
    const { submit } = setup({
      ok: false,
      error: { kind: 'server', message: 'Could not join. Please try again.' },
    });

    submit('dj');

    expect((await screen.findByRole('alert')).textContent).toBe('Could not join. Please try again.');
  });
});
