# Tasks

## 1. Shared contracts

Suggested commit: `Add shared name schema and Socket.IO event types`

- [x] 1.1 Add `src/shared/names.ts`: a Zod name schema (trim, 1–32 characters, `^[A-Za-z0-9_-]+$`) with
      user-facing error messages for empty, too long and disallowed characters, plus a `nameKey()`
      helper that lowercases; verify with `npm run typecheck`
- [x] 1.2 Add `src/shared/events.ts`: the `User` / `UserWithStatus` types, the join ack type (success,
      or an error with `kind: 'invalid' | 'server'` and a message) and the Socket.IO
      `ServerToClientEvents` / `ClientToServerEvents` interfaces for `users:snapshot`, `user:online`,
      `user:offline`, `user:join` and `user:logout` (design decision 3); verify with
      `npm run typecheck`
- [x] 1.3 Document the name rules (characters, length, trimming, case-insensitive matching, display
      name kept as first entered) under Assumptions in `README.md`; verify the README matches the
      schema in 1.1
- [x] 1.4 Add `src/shared/names.test.ts` covering the spec's name-format scenarios (`Dj_Mix-2` valid,
      `" DJ "` trimmed to `DJ`, `d j` and `dj!` rejected, empty and whitespace-only rejected, 32 chars
      accepted, 33 rejected) and `nameKey()`; verify `npm test`, `npm run lint` and
      `npm run typecheck` pass

## 2. Users table and user service

Suggested commit: `Add users table and user service`

- [ ] 2.1 Add the `users` table to `src/server/db/schema.ts` (identity `id`, `name`, unique `name_key`,
      `created_at` defaulting to now) and run `npm run db:generate`; verify a migration SQL file
      appears in `src/server/db/migrations/` and `npm run db:migrate` applies it to the Docker database
- [ ] 2.2 Add `@electric-sql/pglite` as a dev dependency and a test helper that creates an in-memory
      Postgres, applies the Drizzle migrations and returns a Drizzle database, so tests need no
      Docker; verify a test using the helper can query an empty `users` table
- [ ] 2.3 Add `src/server/services/users.ts` with `findOrCreateUser(db, name)` (one
      `INSERT ... ON CONFLICT (name_key) DO UPDATE ... RETURNING` statement) and `listUsers(db)`,
      taking the database as a parameter typed as Drizzle's generic `PgDatabase` for the schema (so
      both `node-postgres` and PGlite instances fit) and with no Socket.IO imports; verify with
      `npm run typecheck`
- [ ] 2.4 Add `src/server/services/users.test.ts` (PGlite): a new name creates a user; `DJ` and `" dj "`
      return the existing `dj` with its original display name; `findOrCreateUser` called for `dj` and
      `DJ` together returns the same user and leaves one row, with a comment that PGlite runs queries
      one at a time, so this checks upsert semantics and the real concurrency guarantee is the unique
      index (design decision 4); `listUsers` returns all users; verify `npm test`, `npm run lint` and
      `npm run typecheck` pass

## 3. Socket.IO server, join, logout and presence

Suggested commit: `Add Socket.IO server with join, logout and presence`

- [ ] 3.1 Add `src/server/realtime/presence.ts` with per-user room helpers built on the in-memory
      adapter (`userRoom(id)`, `isOnline(io, id)`, and `onlineUserIds(io)`, which reads only rooms
      named `user:*` and ignores the per-socket rooms); verify with `npm run typecheck`
- [ ] 3.2 Add `src/server/realtime/userHandlers.ts` (design decisions 1–3, 5):
      - on connection, send `users:snapshot`
      - `user:join`: validate with the shared schema (ack `kind: 'invalid'` on failure); bump a
        per-socket join counter in `socket.data`; await `findOrCreateUser` (ack `kind: 'server'` on
        error); stop if the socket disconnected or the counter moved on; then synchronously leave the
        previous user room only if it is a different user (broadcasting `user:offline` if it empties),
        join `user:<id>`, record the user in `socket.data`, ack, and broadcast `user:online` when the
        room size becomes 1
      - `user:logout`: bump the join counter, leave the room and broadcast `user:offline` when it
        becomes empty; the socket stays connected
      - `disconnect`: broadcast `user:offline` when the socket's user room is now empty

      Verify with `npm run typecheck`
- [ ] 3.3 Add `src/server/realtime/index.ts` to create the typed Socket.IO server on an HTTP server, and
      update `src/server/index.ts` to create that HTTP server from the Express app and pass in the
      database; verify `npm run dev` starts without errors and the server logs that Socket.IO is
      attached (the browser client is added in group 4; behavior is covered by 3.5)
- [ ] 3.4 Document the real-time architecture in `README.md`: the single shared room, one socket per
      tab, presence derived from per-user Socket.IO rooms (not chat rooms) and heartbeats, the event
      list, and the limitations (single-tab refresh blip, up to about 45s to detect unclean
      disconnects, no auth, all tabs in a browser share one identity, single server only, with the
      multi-server approach); verify against `design.md`
- [ ] 3.5 Add `src/server/realtime/userHandlers.test.ts` using a real Socket.IO server on a random port,
      `socket.io-client` and PGlite, covering: snapshot on connect with correct online flags; join
      acks the user; an invalid name is rejected with `kind: 'invalid'` and creates no user; two
      sockets joining as the same user produce one `user:online`; closing one of them sends no
      `user:offline` and closing the last does; logout sends `user:offline` and the socket keeps
      receiving events; rejoining as a different name moves presence; rejoining as the same name on
      the same socket sends no `user:offline`; a socket that disconnects while its join is in flight
      leaves the user offline (e.g. delay `findOrCreateUser` with a wrapped db); logout sent while a
      join is in flight leaves the user offline; verify `npm test`, `npm run lint` and
      `npm run typecheck` pass

## 4. Client: lobby, join and session

Suggested commit: `Add lobby, join form and session handling to the client`

- [ ] 4.1 Add `src/client/realtime/socket.ts`: a typed `socket.io-client` instance using the shared event
      types; verify with `npm run typecheck`
- [ ] 4.2 Add `src/client/hooks/useUsers.ts`: takes the socket as a parameter; a reducer applying
      `users:snapshot`, `user:online` (upsert) and `user:offline`; presence events that arrive on a
      connection before its snapshot are buffered and replayed in order after it, and the buffer
      resets on each `connect` (design decision 1); returns users sorted by name; verify with
      `npm run typecheck`
- [ ] 4.3 Add `src/client/hooks/useSession.ts`: takes the socket as a parameter; join (store the name
      in `localStorage` on success); auto rejoin on every socket `connect` when a name is remembered,
      forgetting it only on a `kind: 'invalid'` rejection and keeping it on `kind: 'server'` or an ack
      timeout; logout (emit `user:logout`, clear storage); follow any change to the stored name from
      another tab via the `storage` event (removed: log out to the lobby; set to a different name:
      join as that name); wrap `localStorage` access in try/catch; verify with `npm run typecheck`
- [ ] 4.4 Add components `UserList` (names with online/offline status), `JoinForm` (validates with the
      shared schema, shows the error, shows server errors from the ack), `Lobby` (list + form),
      `Room` (placeholder for the single shared room with the user list, current user and a logout
      button), and wire them into `App` (lobby when not joined, room when joined), passing the socket
      from `socket.ts` to the hooks; verify `npm run build` succeeds
- [ ] 4.5 Add client tests (Testing Library, jsdom) using a fake socket: the `useUsers` reducer handles
      snapshot, a new user coming online, an existing user going online and offline, and events
      received before the snapshot are replayed after it (a user missing from the snapshot still
      appears); `JoinForm` shows the right error for invalid names and does not submit; `UserList`
      shows online and offline users; a `storage` event clearing the name logs the session out and
      one setting a different name joins as it; a `kind: 'server'` rejoin failure keeps the stored
      name; update `src/client/App.test.tsx` for the new `App`; verify `npm test`, `npm run lint` and
      `npm run typecheck` pass

## 5. End-to-end check

Suggested commit: none unless fixes are needed (`Fix <issue> found in end-to-end check`)

- [ ] 5.1 With `npm run db:up`, `npm run db:migrate` and `npm run dev`, check every spec scenario by
      hand in the running app: lobby before joining; join new and existing names (`dj`, `DJ`,
      `" DJ "`); invalid names; two tabs (close one, then both); refresh rejoins; logout in one tab
      logs out the other tab while a second browser stays joined; joining as a different name in one
      tab switches the other tab; DevTools offline mode shows the user offline within a minute; stop
      and restart the server and confirm users persist and clients rejoin. Note anything that fails
      and fix it before archiving

## Workflow follow-up

- Archive the change once the end-to-end check passes. The README sections written in 1.3 and 3.4
  should already be current, so at archive review them against the final code rather than rewrite
  them, and fill in "Known limitations" and "What I'd do with more time" per the project's archive
  guidance.
