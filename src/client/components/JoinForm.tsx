import { type FormEvent, useState } from 'react';
import type { JoinAck } from '../../shared/events';
import { NAME_MAX_LENGTH, nameSchema } from '../../shared/names';

interface JoinFormProps {
  onJoin: (name: string) => Promise<JoinAck>;
}

export function JoinForm({ onJoin }: JoinFormProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // Same schema the server uses, so most mistakes are caught without a round trip.
    const parsed = nameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid name.');
      return;
    }
    setError(null);
    setSubmitting(true);
    const ack = await onJoin(parsed.data);
    setSubmitting(false);
    if (!ack.ok) setError(ack.error.message);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-2">
      <label htmlFor="join-name" className="block font-medium">
        Your name
      </label>
      <div className="flex gap-2">
        <input
          id="join-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={error !== null}
          aria-describedby="join-help join-error"
          className="rounded border border-gray-300 px-2 py-1"
        />
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
        >
          {submitting ? 'Joining…' : 'Join'}
        </button>
      </div>
      <p id="join-help" className="text-sm text-gray-500">
        Up to {NAME_MAX_LENGTH} letters, digits, - and _. Use an existing name to rejoin as that user.
      </p>
      {error && (
        <p id="join-error" role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}
