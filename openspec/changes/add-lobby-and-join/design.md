# Design: Lobby and join

## Context

The app is a scaffold: Express serves the built client, the Drizzle client and an empty schema exist,
and Socket.IO is installed but not wired up. This change adds the first table, the Socket.IO server
and client, and the first real UI. See `proposal.md` for scope and `specs/` for required behavior.

## Goals / Non-Goals

**Goals:**

- One Socket.IO connection per tab carries everything: the user list, joins, logout and presence.
- Presence is derived from Socket.IO's own connection tracking, with no custom heartbeat or stored flag.
- Set up the shared contracts (event types, Zod schemas) and the folder pattern later slices reuse.

**Non-Goals:**

- Multi-server presence (see "Multiple server instances" below).
- A grace period that hides the brief offline blip when a single-tab user refreshes.

## Decisions

### 1. Connect anonymously on load, join on the same socket

Each tab connects as soon as the page loads, before the visitor joins. The server sends the user list
on every new connection, and the join happens later over the same socket.

- The lobby is live for visitors who haven't joined (spec: live updates reach every viewer).
- Every reconnect gets a fresh snapshot, so a client that missed events during a drop or a server
  restart resyncs without extra code.
- An unjoined socket does not count towards anyone's presence.

_Alternative:_ HTTP `GET /api/users` followed by a socket subscription. Rejected: events that arrive
between the fetch and the subscription are lost, and it adds a second transport.

### 2. Presence = Socket.IO rooms

A joined socket joins the room `user:<id>`. A user is online while that room exists.

- **On join:** `socket.join(room)`, then if the room now has exactly 1 socket, broadcast `user:online`.
- **On disconnect or logout:** once the socket has left the room, if the room is empty (or gone),
  broadcast `user:offline`.
- **Snapshot:** online = users whose `user:<id>` room currently exists.

Room membership is read synchronously from the default in-memory adapter. Node runs one event loop,
so a join and its size check can't interleave with another socket's. Two tabs joining at once
therefore produce exactly one `user:online`. Socket.IO removes sockets from their rooms before
emitting `disconnect`, so the size check there sees the updated count.

Unclean disconnects are handled by Socket.IO's heartbeat. With the defaults (`pingInterval` 25s,
`pingTimeout` 20s), a dead connection is detected within about 45 seconds, which meets the
one-minute requirement. No custom code is needed.

_Alternative:_ an in-memory `Map<userId, count>`. Rejected: it duplicates what the adapter already
tracks and can drift from it.

### 3. Small presence events that carry the user

| Direction         | Event            | Payload                                          |
| ----------------- | ---------------- | ------------------------------------------------ |
| server -> client  | `users:snapshot` | `{ id, name, online }[]`                         |
| server -> client  | `user:online`    | `{ id, name }`                                   |
| server -> client  | `user:offline`   | `{ id }`                                         |
| client -> server  | `user:join`      | `{ name }`, ack `{ ok: true, user }` or `{ ok: false, error }` |
| client -> server  | `user:logout`    | none, ack                                        |

`user:online` carries the full user, so the client upserts it into its list. A brand-new user
therefore needs no separate "user created" event: the client adds anyone it hasn't seen before.
Event names and payloads are typed in `src/shared` using Socket.IO's `ServerToClientEvents` /
`ClientToServerEvents` generics, so both ends are checked by the compiler.

### 4. Names: one Zod schema, normalized key in the database

- `src/shared` exports one name schema: trim, then 1–32 characters matching `^[A-Za-z0-9_-]+$`. The
  join form and the server's `user:join` handler both use it.
- Table `users`: `id` (identity), `name` (display name as first entered), `name_key` (lowercase,
  unique), `created_at`.
- Find-or-create is a single statement: `INSERT ... ON CONFLICT (name_key) DO UPDATE SET name_key =
  excluded.name_key RETURNING *`. The no-op update makes `RETURNING` produce the existing row. The
  unique index settles simultaneous joins atomically, so there's no read-then-write race.

_Alternative:_ a case-insensitive `citext` column. Rejected: it needs a Postgres extension, while an
explicit key column is plain and easy to see.

### 5. Client session: localStorage + Socket.IO reconnect

- **Join succeeds:** store the name in `localStorage`.
- **Socket `connect` fires** (first load, and each automatic reconnect after a drop or a server
  restart): if a name is remembered, emit `user:join`. If the server rejects it, for example after a
  rule change, forget the name and show the lobby.
- **Logout:** emit `user:logout`, remove the stored name, show the lobby. Removing it fires the
  browser's `storage` event in the other tabs, and they log out too. Other browsers and devices
  have their own storage, so they are unaffected.
- **Server side of logout:** the socket leaves its user room (and can trigger `user:offline`) but
  stays connected, so the lobby stays live.

A socket that sends `user:join` while already joined as someone else leaves the old room first, as
if it had logged out.

### 6. Code layout

```
src/shared/       names.ts (Zod schema)  events.ts (event types)
src/server/db/    schema.ts (+ users)  migrations/ (generated)
src/server/services/   users.ts (findOrCreate, listAll; no Socket.IO)
src/server/realtime/   index.ts (attach Socket.IO to the HTTP server)
                       presence.ts (room helpers: isOnline, onlineUserIds)
                       userHandlers.ts (snapshot, join, logout, disconnect)
src/client/realtime/   socket.ts (typed client)
src/client/hooks/      useUsers.ts (snapshot + events)  useSession.ts (join, rejoin, logout)
src/client/components/ UserList, JoinForm, Lobby, Room (placeholder)
```

The services don't know about sockets, and the handlers don't contain SQL.

## Brief scenarios (instructions.md section 5)

| #   | Scenario                     | This slice                                                                                   |
| --- | ---------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | Two tabs / devices, close one | Handled: online while the user room is non-empty (decision 2).                              |
| 2   | Refresh                      | Handled: auto-rejoin (decision 5). A single-tab user blips offline for others for about a second; accepted (see risks). |
| 3   | Unclean disconnect           | Handled: Socket.IO heartbeat, offline within about 45s.                                       |
| 4   | Simultaneous same-name join  | Handled: atomic upsert on the unique `name_key`; both become the same user.                   |
| 5   | `dj` / `DJ` / `" DJ "`       | Handled: trim, then match on the lowercase key; the display name is kept as first entered.   |
| 6   | Empty / very long messages   | Deferred: the messages slice. The same rules apply to names here (empty and over 32 rejected). |
| 7   | Server restart               | Handled: users are in Postgres; clients reconnect and rejoin automatically; presence rebuilds. |
| 8   | 100,000 messages             | Deferred: the messages slice.                                                                |

## Multiple server instances

Not supported. Each instance's in-memory adapter only knows its own sockets, so presence and
broadcasts would be split per instance. The standard fix is the Socket.IO Redis adapter for
broadcasts, plus presence based on cluster-wide room membership (`fetchSockets()` or a Redis set per
user). That makes the room-size checks asynchronous, so the "first in, last out" checks would need
an atomic counter (Redis `INCR`/`DECR`) to stay race-free. The users table and upsert already work
with any number of instances.

## Risks / Trade-offs

- [Single-tab refresh shows a brief offline/online blip to others] → Accepted. A grace period
  (delay `user:offline` a few seconds and cancel it on rejoin) is the known fix, but it's custom
  timing code for a cosmetic issue. Listed in the README.
- [No authentication: anyone can join as any name] → Allowed by the brief. Documented.
- [Up to about 45s before an unclean disconnect shows as offline] → Socket.IO defaults; the timeouts
  can be lowered at the cost of more ping traffic.
- [The user list grows without bound and is sent in full on every connection] → Fine at
  take-home scale. Pagination or search would be the fix at thousands of users.
- [localStorage unavailable (private mode, blocked storage)] → Join still works for that tab; only
  auto-rejoin is lost.

## Migration Plan

The first Drizzle migration creates `users`. Setup becomes: `npm run db:migrate` before
`npm run dev` (already in the README). Nothing to roll back, since there is no prior schema.
