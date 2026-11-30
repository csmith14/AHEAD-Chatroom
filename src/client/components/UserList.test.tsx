import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { UserList } from './UserList';

describe('UserList', () => {
  test('shows each user with their online or offline status', () => {
    render(
      <UserList
        loaded
        users={[
          { id: 1, name: 'dj', online: true },
          { id: 2, name: 'sam', online: false },
        ]}
        currentUserId={1}
      />,
    );

    const items = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(items).toEqual(['dj (you)online', 'samoffline']);
  });

  test('says when no one has joined yet', () => {
    render(<UserList loaded users={[]} />);

    expect(screen.getByText('No one has joined yet.')).toBeDefined();
  });

  test('shows a loading message until the list arrives', () => {
    render(<UserList loaded={false} users={[]} />);

    expect(screen.getByText('Loading users…')).toBeDefined();
  });
});
