import type { Message } from '../../shared/events';

/** Local time, plus the date when the message isn't from today. */
export function formatMessageTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export function MessageItem({ message }: { message: Message }) {
  return (
    <li className="py-1">
      <div className="flex items-baseline gap-2">
        <span className="font-semibold">{message.author.name}</span>
        <time dateTime={message.createdAt} className="text-xs text-gray-500">
          {formatMessageTime(message.createdAt)}
        </time>
      </div>
      {/* Plain text: React escapes markup; pre-wrap keeps line breaks. */}
      <p className="break-words whitespace-pre-wrap">{message.body}</p>
    </li>
  );
}
