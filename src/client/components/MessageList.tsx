import type { Message } from '../../shared/events';
import { MessageItem } from './MessageItem';

interface MessageListProps {
  messages: Message[];
  loading: boolean;
  error: string | null;
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
}

/**
 * The scroll container is `flex-col-reverse` around a single wrapper: browsers then start it
 * scrolled to the bottom and keep it there as messages are appended, with no scroll code, while the
 * DOM stays in chronological order. Its scroll offset is measured from the bottom, so older messages
 * inserted at the top don't move what the reader is looking at.
 */
export function MessageList({
  messages,
  loading,
  error,
  hasOlder,
  loadingOlder,
  onLoadOlder,
}: MessageListProps) {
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
          <>
            <div className="mb-2 text-center text-sm text-gray-500">
              {loadingOlder ? (
                <p role="status">Loading…</p>
              ) : hasOlder ? (
                <button
                  type="button"
                  onClick={onLoadOlder}
                  className="rounded border border-gray-300 px-3 py-1 text-gray-700"
                >
                  Load older messages
                </button>
              ) : (
                <p>Start of the conversation</p>
              )}
            </div>
            <ol aria-label="Messages">
              {messages.map((message) => (
                <MessageItem key={message.id} message={message} />
              ))}
            </ol>
          </>
        )}
      </div>
    </div>
  );
}
