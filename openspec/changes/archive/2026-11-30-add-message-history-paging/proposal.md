# Proposal: Message history paging and catch-up

## Why

`add-chat-messages` shows only the 50 most recent messages and rebuilds the room after every
reconnect, losing the draft. This change completes section 2.c of
[instructions.md](../../../instructions.md) ("all past chat messages") and the brief's scenarios 7
(server restart) and 8 (100,000 messages): every past message becomes reachable a page at a time, and
a reconnect keeps the room on screen and fills in only what was missed. Paging and catch-up ship
together because both extend the same history query and the same client merge.

## What Changes

- A **Load older messages** button at the top of the conversation loads the previous 50 messages
  above the current ones, keeping the reader's place. When everything is loaded it says "Start of the
  conversation" instead.
- After a reconnect (network drop or server restart), the room stays on screen: the draft, the loaded
  history and the reader's place are kept, and messages sent while disconnected are filled in with no
  gaps or duplicates. After a long outage the room reloads the most recent messages instead.
- If an automatic rejoin fails with a server error while the room is shown, the room stays, with the
  error and a **Try again** button. An invalid name still returns to the lobby, and joining as a
  different name in another tab still switches this tab.

## Capabilities

### New Capabilities

- `message-history`: Paging back through every past message, and catching up after reconnects while
  keeping the room on screen.

### Modified Capabilities

None. `chat-messages` (from `add-chat-messages`) keeps its requirements; its recent-history-on-join
behavior is unchanged. The lobby's "Rejoining…" screen remains for the first load of a remembered
session.

## Out of scope

- Infinite scroll (loading when the top is reached), virtualization, a "jump to newest" control and
  the full accessible feed pattern. Recorded in the README under "What I'd do with more time".
- Search, unread counts and notifications.
- Running multiple server instances (noted in the design, not supported).

## Impact

- **DB:** none; paging uses the existing primary key.
- **Shared:** `messages:history` gains optional `before` / `after` cursors (only one at a time) and
  returns `hasOlder` or `hasNewer`.
- **BE:** `listMessages` gains the cursors and fetches one extra row to tell whether more exist; the
  history handler validates and passes them through.
- **FE:** `useSession` keeps the room shown during a rejoin as the same user and exposes a join
  counter; `useMessages` gains `loadOlder()` and catch-up; `MessageList` gains the Load older button
  and start-of-conversation marker; `Room` shows a rejoin error with Try again.
- **Docs:** README updates the history and reconnect sections and the scenario table.
