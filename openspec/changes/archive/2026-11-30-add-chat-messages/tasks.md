# Tasks

## 1. Shared message contracts

Suggested commit: `Add shared message schemas and Socket.IO event types`

- [x] 1.1 Add `src/shared/messages.ts`: the body schema (trim, 1–2,000 characters, line breaks kept)
      with user-facing errors for empty and too long, and the send payload schema (`clientId` UUID,
      `body`); verify with `npm run typecheck`
- [x] 1.2 Extend `src/shared/events.ts` with `Message`, the message error kinds (`invalid`,
      `not-joined`, `server`), the history and send ack types, `messages:history` (`{}` payload),
      `message:send` and `message:new` (design decision 3); verify with `npm run typecheck`
- [x] 1.3 Add `src/shared/messages.test.ts`: `hello` accepted; `"  hello  "` trimmed; two lines kept;
      empty, spaces-only and line-breaks-only rejected with the "can't be empty" message; 2,000
      accepted and 2,001 rejected with the limit message; a non-UUID `clientId` rejected; verify
      `npm test`, `npm run lint` and `npm run typecheck` pass

## 2. Messages table and message service

Suggested commit: `Add messages table and message service`

- [x] 2.1 Add the `messages` table to `src/server/db/schema.ts` (identity `id`, unique `client_id`
      uuid, `user_id` referencing `users`, `body` with the `char_length` 1–2,000 check, `created_at`
      defaulting to now) and run `npm run db:generate`; verify the migration SQL contains the foreign
      key, unique constraint and check constraint, and `npm run db:migrate` applies it
- [x] 2.2 Add `src/server/services/messages.ts` with `createMessage(db, author, { clientId, body })`
      (`INSERT ... ON CONFLICT (client_id) DO NOTHING RETURNING`; on conflict return the existing row
      flagged `existing`, or reject it if it belongs to another user) and `listMessages(db)` (newest
      50 by `id DESC`, joined to `users`, returned ascending), taking the database as a parameter
      with no Socket.IO imports; verify with `npm run typecheck`
- [x] 2.3 Add `src/server/services/messages.test.ts` (PGlite): create returns the message with its
      author; the same `clientId` twice stores one row and flags the second as `existing`; the same
      `clientId` from another user is rejected; `listMessages` returns at most 50, the newest,
      ascending, with author names; the database check rejects an empty and a 2,001-character body;
      verify `npm test`, `npm run lint` and `npm run typecheck` pass

## 3. Socket.IO message handlers

Suggested commit: `Add message history, send and broadcast handlers`

- [x] 3.1 Add `JOINED_ROOM` and join it in the join handler's synchronous block in
      `src/server/realtime/userHandlers.ts`; leave it in `leave()` (design decision 5); verify the
      existing `userHandlers.test.ts` still passes
- [x] 3.2 Add `src/server/realtime/messageHandlers.ts`: `messages:history` and `message:send`, both
      refusing `not-joined`; send validates with the shared schema (`invalid`), captures the author,
      calls `createMessage` (`server` on error), broadcasts `message:new` to `JOINED_ROOM` only for a
      new insert, and acks if still connected; register it in `src/server/realtime/index.ts`; verify
      with `npm run typecheck`
- [x] 3.3 Add `src/server/realtime/messageHandlers.test.ts` (real Socket.IO server, `socket.io-client`,
      PGlite): an unjoined socket is refused for history and send and nothing is stored; a joined
      send is acked and every joined socket, including the sender's second socket, gets one
      `message:new`; a lobby socket gets none; a logged-out socket gets none; an invalid body is
      refused and nothing is stored; resending the same `clientId` acks the same message without a
      second broadcast; history returns the newest page in order; verify `npm test`, `npm run lint`
      and `npm run typecheck` pass
- [x] 3.4 Update `README.md`: message rules under Assumptions; how a message fans out (send, insert,
      broadcast to the joined room, merge by id) and the idempotent send under Architecture; verify
      against `design.md`

## 4. Client: messages, composer and room

Suggested commit: `Add message list, composer and live messages to the room`

- [x] 4.1 Add `src/client/hooks/useConnection.ts` (`connected` from `connect` / `disconnect`) and
      `src/client/hooks/useMessages.ts` (subscribe to `message:new`, then request history; one
      merge-by-id for the page, acks and broadcasts; exposes messages, loading and error, and lets
      the composer register a pending `clientId`) (design decision 6); verify with
      `npm run typecheck`
- [x] 4.2 Add `MessageItem` (author, `<time dateTime>` with local time plus date if not today, body as
      plain text with `pre-wrap`), `MessageList` (ordered list in a `column-reverse` scroll container,
      empty state) and `Composer` (labelled textarea; Enter sends, Shift+Enter breaks a line; shared
      schema validation; `clientId` per message, kept on timeout and renewed on edit or success;
      "may not have been sent" on timeout; cleared by a matching `message:new`; disabled with
      "Reconnecting…" while disconnected); replace the placeholder in `Room`; verify `npm run build`
      succeeds
- [x] 4.3 Add client tests (Testing Library, jsdom, fake socket): the merge ignores duplicates and
      orders by id; a `message:new` received before the history page still appears once in the right
      place; `Composer` blocks empty and over-length text with the right error, sends on Enter, not
      on Shift+Enter, keeps the text and `clientId` on timeout, clears on a matching `message:new`,
      and is disabled while disconnected; `MessageItem` renders `<b>hi</b>` as text and keeps line
      breaks; update `Room` tests if present; verify `npm test`, `npm run lint` and
      `npm run typecheck` pass

## 5. End-to-end check

Suggested commit: none unless fixes are needed (`Fix <issue> found in end-to-end check`)

- [x] 5.1 With `npm run db:up`, `npm run db:migrate` and `npm run dev`, check every spec scenario by
      hand: send from one browser and see it live in another and in the sender's second tab, once
      each; the lobby gets nothing; empty, whitespace-only and 2,001-character messages are refused;
      Shift+Enter and multi-line display; `<b>hi</b>` shows as text; with more than 50 messages
      (seed with a script or SQL) the newest 50 show with the newest in view; DevTools offline shows
      "Reconnecting…" and disables sending; restart the server and confirm messages persist. Note
      anything that fails and fix it before archiving

## Workflow follow-up

- Archive the change once the end-to-end check passes, updating the README's scenario table (6
  handled, 8 partly) and limitations per the project's archive guidance.
- Then implement `add-message-history-paging`.
