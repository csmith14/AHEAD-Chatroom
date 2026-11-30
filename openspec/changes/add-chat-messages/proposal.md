# Proposal: Chat messages

## Why

Joined users currently land in a placeholder room. This change makes it a working chat: sections 2.c
and 2.d of [instructions.md](../../../instructions.md) (past messages with author and timestamp,
sending, and live delivery to everyone without a refresh), and the brief's scenario 6 (empty and very
long messages). Sending, recent history and live delivery ship together because none of them is
demonstrable alone.

Reaching messages older than the most recent page, catching up after a reconnect without reloading,
and keeping the room on screen across reconnects are the next slice (`add-message-history-paging`),
which completes "all past messages" and scenario 8.

## What Changes

- Inside the room, joined users see the 50 most recent messages, oldest at the top, each with its
  author and time, and the feed opens at the newest message.
- Joined users can send messages, which appear live for every joined user, including the sender's
  other tabs and devices, exactly once each.
- Message rules: surrounding whitespace is trimmed, line breaks inside a message are kept, and a
  message must be 1–2,000 characters. Enter sends; Shift+Enter starts a new line. Messages are plain
  text.
- Only joined users receive messages and history; the lobby still shows only the user list.
- While disconnected, the room says it is reconnecting and sending is disabled. A send that gets no
  response says it may not have been sent and keeps the text; retrying it never creates a duplicate.

## Capabilities

### New Capabilities

- `chat-messages`: The conversation in the single shared chat room: message rules, sending, recent
  history on join, and live delivery to joined users.

### Modified Capabilities

None. `user-identity` and `user-presence` requirements are unchanged; this change builds on joining
and logout.

## Out of scope

- Loading messages older than the most recent 50, catch-up after a reconnect, and keeping the room
  and draft on screen across reconnects (next slice: `add-message-history-paging`).
- Feed virtualization, infinite scroll, a "jump to newest" control, and the full accessible feed
  pattern (keyboard navigation between messages, screen-reader announcements of new messages).
  Recorded in the README under "What I'd do with more time".
- Editing or deleting messages, typing indicators, read receipts, uploads, direct messages and
  multiple rooms (out of scope per the brief).
- Formatting such as Markdown, links or mentions.
- Queueing messages offline or retrying automatically.
- Running multiple server instances (noted in the design, not supported).

## Impact

- **DB:** new `messages` table (id, client-generated `client_id` with a unique constraint, author
  `user_id` referencing `users`, body, `created_at`) with a check constraint on body length; a Drizzle
  migration.
- **Shared:** Zod message body schema; the `Message` type and Socket.IO events for recent history,
  sending and new-message broadcasts.
- **BE:** a message service (create idempotently, list the newest page); Socket.IO handlers for
  history and sending, restricted to joined sockets; joined sockets grouped in one internal Socket.IO
  room for broadcasts, joined and left together with the per-user presence room.
- **FE:** a messages hook (recent history plus live merge by id); a connection-state hook; message
  list, message and composer components replacing the room placeholder.
- **Docs:** README gains the message rules, how messages fan out, the idempotent send, and the
  updated scenario table.
