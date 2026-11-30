# Design: Lobby and join

## Context

The app is a scaffold: Express serves the built client, the Drizzle client and an empty schema exist,
and Socket.IO is installed but not wired up. This change adds the first table, the Socket.IO server
and client, and the first real UI. See `proposal.md` for scope and `specs/` for required behavior.

The app has exactly one shared public chat room. Everyone who joins enters the same room, and there is
no room model, room ID or room selection.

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

**Ordering between the snapshot and live events.** The server builds the snapshot with an async
database query, and the socket already receives broadcasts while that query runs. If someone joins in
that window, the client can get `user:online` before a snapshot that doesn't include that user. If the
snapshot simply replaced the list, the new user would disappear until the next reconnect.

The client therefore buffers presence events received on a connection before that connection's
snapshot, and replays them in order on top of the snapshot. This is correct because Socket.IO delivers
events on one socket in order: every buffered event was emitted before the snapshot, and online flags
in the snapshot are read at the moment it is sent, so replaying the buffer can only add users the
query missed and re-apply status changes in their original order. The buffer is reset on each
`connect`.

_Alternative:_ HTTP `GET /api/users` followed by a socket subscription. Rejected: it has the same
ordering gap, needs the same buffering to close it, and adds a second transport.

### 2. Presence = one Socket.IO room per user

Socket.IO "rooms" are the library's way of grouping connections so the server can address them
together. This design uses one per user, named `user:<id>`, purely to track which tabs and devices are
connected as that user. They are not chat rooms: the app has a single shared chat room (see Context),
and later slices broadcast messages to every connected socket.

A joined socket joins `user:<id>`. A user is online while that room exists.

- **On join:** `socket.join(room)`, then if the room now has exactly 1 socket, broadcast `user:online`.
- **On disconnect or logout:** once the socket has left the room, if the room is empty (or gone),
  broadcast `user:offline`.
- **Snapshot:** online = users whose `user:<id>` room currently exists. The adapter's room map also
  contains a room per socket ID, so `onlineUserIds` keeps only rooms whose names start with `user:`.

Room membership is read synchronously from the default in-memory adapter. Node runs one event loop,
so a synchronous join-and-check can't interleave with another socket's. Two tabs joining at once
therefore produce exactly one `user:online`. Socket.IO removes sockets from their rooms before
emitting `disconnect`, so the size check there sees the updated count.

**The await in `user:join`.** The join handler awaits `findOrCreateUser` before it can join the room,
and other events for the same socket (disconnect, logout, another join) can run during that await.
Socket.IO itself turns `socket.join()` into a no-op once a socket has disconnected, so a late join
can't leave a dead socket in a room. The handler still has to notice what happened during the await:
a logout sent meanwhile must win rather than be undone by the join completing, a later join must
replace an earlier one, and a disconnected socket must not be acknowledged as joined. The handler
therefore:

1. Validates the name, then increments a per-socket join counter in `socket.data` and records its value.
2. Awaits `findOrCreateUser`.
3. Stops (acking an error if the socket is still connected) if `socket.connected` is false or the
   counter has moved on, meaning a later join or logout superseded this one.
4. Otherwise, synchronously: leaves the previous user room if it belongs to a different user (with
   the usual empty-room `user:offline` check), joins `user:<id>`, records the user in `socket.data`,
   acks, and broadcasts `user:online` if the room size is 1.

`user:logout` also increments the counter, so a logout sent while a join is in flight wins. Because
the room is left only after the await, and not at all when the user is unchanged, rejoining as the
same user on the same socket never empties the room and never flickers offline.

Unclean disconnects are handled by Socket.IO's heartbeat. With the defaults (`pingInterval` 25s,
`pingTimeout` 20s), a dead connection is detected within about 45 seconds, which meets the
one-minute requirement. No custom code is needed.

_Alternative:_ an in-memory `Map<userId, count>`. Rejected: it duplicates what the adapter already
tracks and can drift from it.

### 3. Small presence events that carry the user

| Direction        | Event            | Payload                                                                              |
| ---------------- | ---------------- | ------------------------------------------------------------------------------------ |
| server -> client | `users:snapshot` | `{ id, name, online }[]`                                                             |
| server -> client | `user:online`    | `{ id, name }`                                                                       |
| server -> client | `user:offline`   | `{ id }`                                                                             |
| client -> server | `user:join`      | `{ name }`, ack `{ ok: true, user }` or `{ ok: false, error: { kind, message } }`     |
| client -> server | `user:logout`    | none, ack                                                                            |

The join error `kind` is `invalid` (the name fails the shared schema) or `server` (anything else,
such as a database error or a superseded join). The client uses it to decide whether to forget a
remembered name (decision 5).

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
- The service functions take the database as a parameter typed as Drizzle's generic `PgDatabase`
  for this schema, so the same code runs against `node-postgres` in the app and PGlite in tests.

Testing note: PGlite runs on a single connection and executes queries one at a time, so a test that
fires two `findOrCreateUser` calls together proves the upsert returns one row for both names, not that
real concurrent transactions are safe. That guarantee comes from Postgres's unique index and
`ON CONFLICT`; the test and README say so.

_Alternative:_ a case-insensitive `citext` column. Rejected: it needs a Postgres extension, while an
explicit key column is plain and easy to see.

### 5. Client session: localStorage + Socket.IO reconnect

The remembered name in `localStorage` is the browser's session, and every tab follows it.

- **Join succeeds:** store the name in `localStorage`.
- **Socket `connect` fires** (first load, and each automatic reconnect after a drop or a server
  restart): if a name is remembered, emit `user:join`.
  - Error `kind: 'invalid'` (for example after a rule change): forget the name and show the lobby.
  - Error `kind: 'server'` or an ack timeout: keep the name and show the lobby with the error; the
    next `connect` tries again. A temporary failure during a server restart therefore
    doesn't log the user out.
- **Logout:** emit `user:logout`, remove the stored name, show the lobby.
- **Other tabs follow any change to the stored name**, through the browser's `storage` event:
  removed means log out to the lobby; set to a different name means join as that name. So logging
  out, or joining as someone else, in one tab applies to every tab of that browser. Other browsers
  and devices have their own storage, so they are unaffected.
- **Server side of logout:** the socket leaves its user room (and can trigger `user:offline`) but
  stays connected, so the lobby stays live.

A socket that sends `user:join` while already joined as someone else leaves the old room once the new
user is resolved (decision 2).

**Testability:** `src/client/realtime/socket.ts` creates the one typed socket, and the hooks receive
it as a parameter (`useUsers(socket)`, `useSession(socket)`), with `App` passing the real one. Tests
pass a fake socket instead of mocking the module.

### 6. Code layout

```
src/shared/       names.ts (Zod schema)  events.ts (event types)
src/server/db/    schema.ts (+ users)  migrations/ (generated)
src/server/services/   users.ts (findOrCreate, listAll; no Socket.IO)
src/server/realtime/   index.ts (attach Socket.IO to the HTTP server)
                       presence.ts (per-user room helpers: userRoom, isOnline, onlineUserIds)
                       userHandlers.ts (snapshot, join, logout, disconnect)
src/client/realtime/   socket.ts (typed client)
src/client/hooks/      useUsers.ts (snapshot + buffered events)  useSession.ts (join, rejoin, logout, tab sync)
src/client/components/ UserList, JoinForm, Lobby, Room (placeholder for the single shared room)
```

The services don't know about sockets, and the handlers don't contain SQL.

## Brief scenarios (instructions.md section 5)

| #   | Scenario                      | This slice                                                                                                                 |
| --- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | Two tabs / devices, close one | Handled: online while the user room is non-empty (decision 2). Tabs in one browser share the session (decision 5).         |
| 2   | Refresh                       | Handled: auto-rejoin (decision 5). A single-tab user blips offline for others for about a second; accepted (see risks).    |
| 3   | Unclean disconnect            | Handled: Socket.IO heartbeat, offline within about 45s. A tab that closes mid-join is never added to the room (decision 2). |
| 4   | Simultaneous same-name join   | Handled: atomic upsert on the unique `name_key`; both become the same user.                                                |
| 5   | `dj` / `DJ` / `" DJ "`        | Handled: trim, then match on the lowercase key; the display name is kept as first entered.                                 |
| 6   | Empty / very long messages    | Deferred: the messages slice. The same rules apply to names here (empty and over 32 rejected).                             |
| 7   | Server restart                | Handled: users are in Postgres; clients reconnect and rejoin automatically, keeping the name on server errors; presence rebuilds. |
| 8   | 100,000 messages              | Deferred: the messages slice.                                                                                              |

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
  auto-rejoin and tab sync are lost.
- [All tabs in a browser share one identity] → Deliberate: joining as someone else in one tab
  switches every tab. Two identities need two browsers or a private window. Documented.
- [The concurrent-join test runs on single-connection PGlite] → It checks upsert semantics only; the
  concurrency guarantee rests on Postgres's unique index. Documented in the test and README.

## Migration Plan

The first Drizzle migration creates `users`. Setup becomes: `npm run db:migrate` before
`npm run dev` (already in the README). Nothing to roll back, since there is no prior schema.
