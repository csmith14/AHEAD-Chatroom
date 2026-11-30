import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { SendAck } from '../../shared/events';
import type { SendMessagePayload } from '../../shared/messages';
import { Composer } from './Composer';

const TIMEOUT: SendAck = {
  ok: false,
  error: { kind: 'server', message: 'Your message may not have been sent. Send it again to retry.' },
};

function setup({ connected = true, paused = false, ack = { ok: true } as unknown as SendAck } = {}) {
  const onSend = vi.fn<(payload: SendMessagePayload) => Promise<SendAck>>(async () => ack);
  const props = { onSend, connected, paused, deliveredClientIds: new Set<string>() };
  const view = render(<Composer {...props} />);
  const box = () => screen.getByLabelText('Message') as HTMLTextAreaElement;
  const type = (text: string) => fireEvent.change(box(), { target: { value: text } });
  const pressEnter = (shiftKey = false) =>
    act(async () => {
      fireEvent.keyDown(box(), { key: 'Enter', shiftKey });
    });
  return { onSend, props, view, box, type, pressEnter };
}

describe('Composer', () => {
  test('Enter sends the trimmed text and clears the box', async () => {
    const { onSend, box, type, pressEnter } = setup();

    type('  hello  ');
    await pressEnter();

    expect(onSend).toHaveBeenCalledWith({ clientId: expect.any(String), body: 'hello' });
    expect(box().value).toBe('');
  });

  test('Shift+Enter does not send', async () => {
    const { onSend, type, pressEnter } = setup();

    type('hello');
    await pressEnter(true);

    expect(onSend).not.toHaveBeenCalled();
  });

  test.each([
    ['empty', '  \n ', "Message can't be empty."],
    ['over-length', 'a'.repeat(2001), 'Message must be at most 2,000 characters.'],
  ])('blocks %s text with the right error', async (_label, text, message) => {
    const { onSend, type, pressEnter } = setup();

    type(text);
    await pressEnter();

    expect(screen.getByRole('alert').textContent).toBe(message);
    expect(onSend).not.toHaveBeenCalled();
  });

  test('a timed-out send keeps the text, and retrying reuses the same clientId', async () => {
    const { onSend, box, type, pressEnter } = setup({ ack: TIMEOUT });

    type('hello');
    await pressEnter();
    expect(box().value).toBe('hello');
    expect(screen.getByRole('alert').textContent).toBe(TIMEOUT.ok ? '' : TIMEOUT.error.message);

    await pressEnter();
    const [first, retry] = onSend.mock.calls.map(([payload]) => payload.clientId);
    expect(retry).toBe(first);
  });

  test('editing the text after a timeout uses a new clientId', async () => {
    const { onSend, type, pressEnter } = setup({ ack: TIMEOUT });

    type('hello');
    await pressEnter();
    type('hello again');
    await pressEnter();

    const [first, second] = onSend.mock.calls.map(([payload]) => payload.clientId);
    expect(second).not.toBe(first);
  });

  test('clears when the timed-out message arrives after all', async () => {
    const { onSend, props, view, box, type, pressEnter } = setup({ ack: TIMEOUT });
    type('hello');
    await pressEnter();
    const clientId = onSend.mock.calls[0]![0].clientId;

    view.rerender(<Composer {...props} deliveredClientIds={new Set([clientId])} />);

    expect(box().value).toBe('');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('is paused while disconnected, keeping the draft', async () => {
    const { onSend, box, type, pressEnter } = setup({ connected: false });

    type('hello');
    await pressEnter();

    expect(screen.getByRole('status').textContent).toContain('Reconnecting');
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
    expect(onSend).not.toHaveBeenCalled();
    expect(box().value).toBe('hello');
  });

  test('is paused while connected but not rejoined, keeping the draft', async () => {
    const { onSend, box, type, pressEnter } = setup({ paused: true });

    type('hello');
    await pressEnter();

    expect(screen.getByRole('status').textContent).toContain('paused until you rejoin');
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
    expect(onSend).not.toHaveBeenCalled();
    expect(box().value).toBe('hello');
  });
});
