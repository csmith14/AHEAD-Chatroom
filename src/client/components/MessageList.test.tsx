import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { Message } from '../../shared/events';
import { MessageList } from './MessageList';

const messages: Message[] = [
  {
    id: 1,
    clientId: 'client-1',
    body: 'hello',
    createdAt: '2026-11-30T12:00:00.000Z',
    author: { id: 1, name: 'dj' },
  },
];

function renderList(props: { hasOlder: boolean; loadingOlder?: boolean; onLoadOlder?: () => void }) {
  return render(
    <MessageList
      messages={messages}
      loading={false}
      error={null}
      loadingOlder={false}
      onLoadOlder={() => {}}
      {...props}
    />,
  );
}

describe('MessageList', () => {
  test('shows Load older messages while older messages exist', () => {
    const onLoadOlder = vi.fn();
    renderList({ hasOlder: true, onLoadOlder });

    fireEvent.click(screen.getByRole('button', { name: 'Load older messages' }));

    expect(onLoadOlder).toHaveBeenCalledOnce();
    expect(screen.queryByText('Start of the conversation')).toBeNull();
  });

  test('shows Loading… while an older page loads', () => {
    renderList({ hasOlder: true, loadingOlder: true });

    expect(screen.getByRole('status').textContent).toBe('Loading…');
    expect(screen.queryByRole('button', { name: 'Load older messages' })).toBeNull();
  });

  test('shows the start of the conversation once everything is loaded', () => {
    renderList({ hasOlder: false });

    expect(screen.getByText('Start of the conversation')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Load older messages' })).toBeNull();
  });
});
