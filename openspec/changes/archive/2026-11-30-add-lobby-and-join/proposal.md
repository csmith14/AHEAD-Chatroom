# Proposal: Lobby and join

## Why

This is the first working feature of the chat app. Covers sections 2.a and 2.b of
[instructions.md](../../../instructions.md): a visitor sees everyone who has ever joined along with
who is online right now, and can join by name. Neither half can be shown on its own (the list stays
empty and online status means nothing until people can join), so they ship as one slice. The chat
room (2.c) builds on the identity and presence this change introduces.

## What Changes

- On load, the app shows every user who has ever joined and whether each is online, and keeps that
  list updated live.
- A visitor joins by entering a name. A new name creates a user; an existing name (ignoring case and
  surrounding whitespace) rejoins as that user.
- Names: letters, digits, `-` and `_` only, 1–32 characters after trimming surrounding whitespace.
  Matching is case-insensitive; the name is shown as it was first entered. Documented in the README.
- Online status comes from live connections only and is never stored. A user is online while at
  least one tab or device is connected as them, and goes offline when the last one disconnects,
  including unclean disconnects such as a closed laptop or lost network.
- The browser remembers the joined name, so a refresh or a server restart rejoins automatically.
- All tabs of a browser share one session: logging out, or joining as a different name, in one tab
  applies to every tab of that browser. Other devices stay joined.
- After joining, the user sees a placeholder view of the single shared chat room. Messages come in
  the next slice.

## Capabilities

### New Capabilities

- `user-identity`: Joining by name, name rules and case-insensitive matching, remembered
  session with auto-rejoin, and logout.
- `user-presence`: The list of all users with live online/offline status, derived from active
  connections.

### Modified Capabilities

None (no existing specs).

## Out of scope

- Chat messages and message history (next slice, section 2.c).
- Authentication: anyone can join as any existing name, as the brief allows.
- Logging out other devices remotely.
- Lookalike Unicode names (ruled out by the ASCII-only name rules).
- Running multiple server instances (noted in the design, not supported).

## Impact

- **DB:** new `users` table (id, display name, unique lowercase name key, created at) and its first
  Drizzle migration.
- **Shared:** Zod schema for names; Socket.IO event names and payload types for the user snapshot,
  join, logout and presence events.
- **BE:** Socket.IO server attached to the existing Express server; a user service (find-or-create
  by name) and the presence logic in Socket.IO connection handlers.
- **FE:** Socket.IO client connection; lobby view (user list with status, join form with
  validation); a hook for the session (remembered name, auto-rejoin, logout synced across tabs);
  placeholder room view with a logout button.
- **Docs:** README gains the name rules and the presence approach.
