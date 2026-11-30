import type { Message } from '../../shared/events';
import { MessageItem } from './MessageItem';

interface MessageListProps {
  messages: Message[];
  loading: boolean;
  error: string | null;
}

/**
 * The scroll container is `flex-col-reverse` around a single wrapper: browsers then start it
 * scrolled to the bottom and keep it there as messages are appended, with no scroll code, while the
 * DOM stays in chronological order.
 */
export function MessageList({ messages, loading, error }: MessageListProps) {
  return (
    <div className="flex h-96 flex-col-reverse overflow-y-auto rounded border border-gray-200 p-3">
      <div>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        {loading ? (
          <p className="text-sm text-gray-500">Loading messages…</p>
        ) : messages.length === 0 ? (
          <p className="text-sm text-gray-500">No messages yet. Say hello!</p>
        ) : (
          <ol aria-label="Messages">
            {messages.map((message) => (
              <MessageItem key={message.id} message={message} />
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
