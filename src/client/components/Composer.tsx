import { type FormEvent, type KeyboardEvent, useState } from 'react';
import type { SendAck } from '../../shared/events';
import { messageBodySchema, type SendMessagePayload } from '../../shared/messages';

interface ComposerProps {
  onSend: (payload: SendMessagePayload) => Promise<SendAck>;
  connected: boolean;
  /**
   * Connected but no longer joined (a rejoin failed): the server would refuse sends, so sending is
   * paused until the user rejoins with Try again.
   */
  paused?: boolean;
  /** `clientId`s of messages already shown, so a timed-out send that was stored after all clears. */
  deliveredClientIds: ReadonlySet<string>;
}

export function Composer({ onSend, connected, paused = false, deliveredClientIds }: ComposerProps) {
  const canSend = connected && !paused;
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // The id for the text currently in the box. Kept after a failed send, so sending the same text
  // again is a safe retry (the server stores one copy per id); cleared once the text changes.
  const [clientId, setClientId] = useState<string | null>(null);

  // A send that timed out may have been stored after all. If it shows up, it was sent: reset while
  // rendering (React's pattern for adjusting state when props change).
  if (clientId !== null && !sending && deliveredClientIds.has(clientId)) {
    setClientId(null);
    setText('');
    setError(null);
  }

  async function submit() {
    if (sending || !canSend) return;
    const parsed = messageBodySchema.safeParse(text);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid message.');
      return;
    }
    const id = clientId ?? crypto.randomUUID();
    setClientId(id);
    setError(null);
    setSending(true);
    const ack = await onSend({ clientId: id, body: parsed.data });
    setSending(false);
    if (ack.ok) {
      setClientId(null);
      setText('');
    } else {
      setError(ack.error.message);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter falls through to the default (a line break). Skip while an input
    // method is composing text, where Enter confirms the composition.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-1">
      <label htmlFor="composer" className="block font-medium">
        Message
      </label>
      <div className="flex gap-2">
        <textarea
          id="composer"
          rows={2}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setClientId(null); // edited text is a new message
          }}
          onKeyDown={handleKeyDown}
          aria-invalid={error !== null}
          aria-describedby="composer-help composer-error"
          className="flex-1 resize-y rounded border border-gray-300 px-2 py-1"
        />
        <button
          type="submit"
          disabled={!canSend || sending}
          className="self-end rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
        >
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
      <p id="composer-help" className="text-sm text-gray-500">
        Enter to send, Shift+Enter for a new line.
      </p>
      {!connected ? (
        <p role="status" className="text-sm text-amber-700">
          Reconnecting… You can keep typing; sending is paused.
        </p>
      ) : paused ? (
        <p role="status" className="text-sm text-amber-700">
          Sending is paused until you rejoin the chat. You can keep typing.
        </p>
      ) : null}
      {error && (
        <p id="composer-error" role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}
