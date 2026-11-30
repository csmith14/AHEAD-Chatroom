# Design: Message history paging and catch-up

## Context

`add-chat-messages` adds the `messages` table, a newest-page keyset read, `messages:history` with an
empty payload, merge-by-id in `useMessages`, and a `MessageList` inside a `column-reverse` scroll
container. `Room` is unmounted during every automatic rejoin ("Rejoining…"), so each reconnect loses
the draft and reloads the newest page. This change adds older pages and keeps the room across
reconnects. See `proposal.md` for scope and `specs/message-history/spec.md` for required behavior.

The app has one shared chat room; nothing here introduces a room model.

## Goals / Non-Goals

**Goals:**

- Every past message reachable, with each page a bounded index read at any table size.
- Reconnects that keep the room, draft and reader's place, and fill gaps without duplicates.
- No scroll code: the existing `column-reverse` container keeps the reader's place.

**Non-Goals:**

- Infinite scroll, virtualization, "jump to newest", and the accessible feed pattern (README, "What
  I'd do with more time").

## Decisions

### 1. Cursors on the existing keyset read

`messages:history` takes `{}`, `{ before: id }` or `{ after: id }`; the Zod schema rejects both
cursors together. `listMessages(db, cursor)`:

| Read     | Query                                    | Returns                         |
| -------- | ---------------------------------------- | ------------------------------- |
| newest   | `ORDER BY id DESC LIMIT 51`              | up to 50 ascending, `hasOlder`  |
| before X | `WHERE id < X ORDER BY id DESC LIMIT 51` | up to 50 ascending, `hasOlder`  |
| after X  | `WHERE id > X ORDER BY id ASC LIMIT 51`  | up to 50 ascending, `hasNewer`  |

Fetching one extra row tells whether more exist without a count query. Each read touches at most 51
primary key index entries, whatever the table size (scenario 8).

### 2. Load older: a button, no scroll code

`MessageList` shows, above the oldest message, either a **Load older messages** button, "Loading…",
or "Start of the conversation" when `hasOlder` is false. `loadOlder()` requests
`before: oldestId`, allows one request in flight, and does nothing when `hasOlder` is false.

Older messages are inserted above the current ones. In the `column-reverse` container the scroll
offset is measured from the bottom, so content added above doesn't move what the reader is looking at;
no scroll anchoring code is needed.

### 3. Room kept across reconnects (silent rejoin)

`useSession` changes how it handles an automatic rejoin on `connect` when a user is already shown:

- **Same name, room shown:** `status` stays `joined` during the rejoin. `App` therefore keeps `Room`
  mounted, with its draft and messages.
- **Success:** `joinCount` increments (it increments on every successful join). `useMessages` uses it
  to trigger catch-up.
- **`invalid`:** forget the name and show the lobby (unchanged).
- **`server` error or timeout:** keep the room and set `rejoinError`; `Room` shows it with a **Try
  again** button that calls `retryRejoin()`. No timers. A later `connect` also retries.
- **Different name** (another tab switched user through the storage event): not silent. `Room` is
  keyed by user id, so it remounts and `useMessages` starts fresh.

The "Rejoining…" screen remains for the first load of a remembered session. While the socket is
disconnected the composer stays disabled with "Reconnecting…" (from `add-chat-messages`).

### 4. Catch-up with an overlap

On a `joinCount` change after the first, `useMessages` requests `after: X`, where X is the id of the
20th-newest loaded message (or one below the oldest loaded id if fewer are loaded).

The overlap is needed because Postgres assigns identity values when a row is inserted, but
transactions can commit in a different order. Through the connection pool, message 100 can commit
after message 101. A client that received 101 live and then disconnected before 100 was broadcast
would never see 100 if it asked for `id > 101`. Only sends in flight at the moment of the disconnect
can commit out of order, so re-reading the last 20 covers it at this scale; merge-by-id drops the
duplicates.

- **`hasNewer` false:** merge the page. Loaded history and the reader's place are kept.
- **`hasNewer` true (a long outage):** reset. Request the newest page, replace the list with it,
  keep any messages newer than it that arrived meanwhile, and take `hasOlder` from it. The reader's
  place is lost, which the spec allows.

### 5. Code layout

```
src/shared/            messages.ts (+ history cursor schema)  events.ts (+ cursors, hasOlder / hasNewer)
src/server/services/   messages.ts (listMessages with cursors)
src/server/realtime/   messageHandlers.ts (validate and pass cursors)
src/client/hooks/      useSession.ts (silent rejoin, joinCount, rejoinError, retryRejoin)
                       useMessages.ts (loadOlder, hasOlder, catch-up)
src/client/components/ MessageList (Load older / start marker)  Room (rejoin error, keyed by user id)
```

## Brief scenarios (instructions.md section 5)

| #   | Scenario                    | This slice                                                                                            |
| --- | --------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | Two tabs / devices          | Unchanged; a user switch in another tab remounts the room with a fresh conversation.                  |
| 2   | Refresh                     | Unchanged: a refresh is a new page, so it rejoins and loads the newest page.                          |
| 3   | Unclean disconnect          | Handled: the room stays, then catches up on reconnect with no gap.                                    |
| 4   | Simultaneous same-name join | Not affected.                                                                                         |
| 5   | `dj` / `DJ` / `" DJ "`      | Not affected.                                                                                         |
| 6   | Empty / very long messages  | Not affected (`add-chat-messages`).                                                                   |
| 7   | Server restart              | Handled: silent rejoin keeps the room and draft; catch-up fills the gap; server errors offer Try again. |
| 8   | 100,000 messages            | Handled: every page is a bounded keyset read; older pages load only on request.                       |

## Multiple server instances

Not supported, as before. Paging and catch-up read Postgres, so they work across instances. With
several instances the out-of-order commit window covers sends from every instance, which the overlap
still handles as long as in-flight sends per disconnect stay well under 20.

## Risks / Trade-offs

- [Overlap of 20 is a heuristic] -> It covers sends in flight at the moment of a disconnect, which
  is a handful at most here. A strict fix is a commit-ordered sequence (for example, an outbox
  table) and is listed under "more time".
- [Every loaded message stays in the DOM] -> Fine for any realistic amount of paging back;
  virtualization is on the "more time" list.
- [`column-reverse` keeps the reader's place but a new message can nudge the view while reading
  history] -> Minor; a proper scroll model is on the "more time" list.
- [Try again is manual] -> Deliberately no retry timers; a reconnect also retries.

## Migration Plan

No database changes. Deploys with the client and server code.
