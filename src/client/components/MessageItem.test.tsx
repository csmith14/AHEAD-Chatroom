import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Message } from '../../shared/events';
import { formatMessageTime, MessageItem } from './MessageItem';

function renderMessage(body: string) {
  const message: Message = {
    id: 1,
    clientId: 'client-1',
    body,
    createdAt: '2026-11-30T12:34:00.000Z',
    author: { id: 1, name: 'dj' },
  };
  render(
    <ol>
      <MessageItem message={message} />
    </ol>,
  );
}

describe('MessageItem', () => {
  test('shows markup as plain text', () => {
    renderMessage('<b>hi</b>');

    expect(screen.getByText('<b>hi</b>')).toBeDefined();
    expect(document.querySelector('b')).toBeNull();
  });

  test('keeps line breaks', () => {
    renderMessage('line 1\nline 2');

    const body = screen.getByText(/line 1/);
    expect(body.textContent).toBe('line 1\nline 2');
    expect(body.className).toContain('whitespace-pre-wrap');
  });

  test('shows the author and a machine-readable time', () => {
    renderMessage('hello');

    expect(screen.getByText('dj')).toBeDefined();
    expect(document.querySelector('time')?.getAttribute('dateTime')).toBe('2026-11-30T12:34:00.000Z');
  });
});

describe('formatMessageTime', () => {
  test('shows only the time for today and adds the date otherwise', () => {
    const iso = '2026-11-30T12:34:00.000Z';
    const sameDay = new Date(iso);
    const nextWeek = new Date(sameDay.getTime() + 7 * 24 * 60 * 60 * 1000);

    expect(formatMessageTime(iso, sameDay)).toBe(
      sameDay.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    );
    expect(formatMessageTime(iso, nextWeek)).not.toBe(formatMessageTime(iso, sameDay));
  });
});
