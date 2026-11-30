# Tasks

## 1. Shared contracts

Suggested commit: `Add shared name schema and Socket.IO event types`

- [ ] 1.1 Add `src/shared/names.ts`: a Zod name schema (trim, 1–32 characters, `^[A-Za-z0-9_-]+$`) with
      user-facing error messages for empty, too long and disallowed characters, plus a `nameKey()`
      helper that lowercases; verify with `npm run typecheck`
- [ ] 1.2 Add `src/shared/events.ts`: the `User` / `UserWithStatus` types, the join ack type and the
      Socket.IO `ServerToClientEvents` / `ClientToServerEvents` interfaces for `users:snapshot`,
      `user:online`, `user:offline`, `user:join` and `user:logout` (design decision 3); verify with
      `npm run typecheck`
- [ ] 1.3 Document the name rules (characters, length, trimming, case-insensitive matching, display
      name kept as first entered) under Assumptions in `README.md`; verify the README matches the
      schema in 1.1
- [ ] 1.4 Add `src/shared/names.test.ts` covering the spec's name-format scenarios (`Dj_Mix-2` valid,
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
      taking the database as a parameter and with no Socket.IO imports; verify with
      `npm run typecheck`
- [ ] 2.4 Add `src/server/services/users.test.ts` (PGlite): a new name creates a user; `DJ` and `" dj "`
      return the existing `dj` with its original display name; two concurrent `findOrCreateUser`
      calls for `dj` and `DJ` produce one row; `listUsers` returns all users; verify `npm test`,
      `npm run lint` and `npm run typecheck` pass

## 3. Socket.IO server, join, logout and presence

Suggested commit: `Add Socket.IO server with join, logout and presence`

- [ ] 3.1 Add `src/server/realtime/presence.ts` with room helpers built on the in-memory adapter
      (`userRoom(id)`, `isOnline(io, id)`, `onlineUserIds(io)`); verify with `npm run typecheck`
- [ ] 3.2 Add `src/server/realtime/userHandlers.ts`: on connection send `users:snapshot`; `user:join`
      validates with the shared schema, leaves any previous user room, calls `findOrCreateUser`, joins
      `user:<id>`, acks, and broadcasts `user:online` when the room size becomes 1; `user:logout` and
      `disconnect` leave the room and broadcast `user:offline` when it becomes empty (design decisions
      1–3, 5); verify with `npm run typecheck`
- [ ] 3.3 Add `src/server/realtime/index.ts` to create the typed Socket.IO server on an HTTP server, and
      update `src/server/index.ts` to create that HTTP server from the Express app and pass in the
      database; verify `npm run dev` starts and the browser console shows a Socket.IO connection
- [ ] 3.4 Document the real-time architecture in `README.md`: one socket per tab, presence derived from
      Socket.IO rooms and heartbeats, the event list, and the limitations (single-tab refresh blip,
      up to about 45s to detect unclean disconnects, no auth, single server only, with the
      multi-server approach); verify against `design.md`
- [ ] 3.5 Add `src/server/realtime/userHandlers.test.ts` using a real Socket.IO server on a random port,
      `socket.io-client` and PGlite, covering: snapshot on connect with correct online flags; join
      acks the user; an invalid name is rejected and creates no user; two sockets joining as the same
      user produce one `user:online`; closing one of them sends no `user:offline` and closing the
      last does; logout sends `user:offline` and the socket keeps receiving events; rejoining as a
      different name moves presence; verify `npm test`, `npm run lint` and `npm run typecheck` pass

## 4. Client: lobby, join and session

Suggested commit: `Add lobby, join form and session handling to the client`

- [ ] 4.1 Add `src/client/realtime/socket.ts`: a typed `socket.io-client` instance using the shared event
      types; verify with `npm run typecheck`
- [ ] 4.2 Add `src/client/hooks/useUsers.ts`: a reducer applying `users:snapshot`, `user:online` (upsert)
      and `user:offline`, subscribed to the socket, returning users sorted by name; verify with
      `npm run typecheck`
- [ ] 4.3 Add `src/client/hooks/useSession.ts`: join (store the name in `localStorage` on success), auto
      rejoin on every socket `connect` when a name is remembered (forget it if the server rejects it),
      and logout (emit `user:logout`, clear storage), plus logout when another tab clears the name
      via the `storage` event; wrap `localStorage` access in try/catch; verify with
      `npm run typecheck`
- [ ] 4.4 Add components `UserList` (names with online/offline status), `JoinForm` (validates with the
      shared schema, shows the error, shows server errors from the ack), `Lobby` (list + form),
      `Room` (placeholder with the user list, current user and a logout button), and wire them into
      `App` (lobby when not joined, room when joined); verify `npm run build` succeeds
- [ ] 4.5 Add client tests (Testing Library, jsdom): the `useUsers` reducer handles snapshot, a new user
      coming online, an existing user going online and offline; `JoinForm` shows the right error for
      invalid names and does not submit; `UserList` shows online and offline users; a `storage` event
      clearing the name logs the session out; verify `npm test`, `npm run lint` and
      `npm run typecheck` pass

## 5. End-to-end check

Suggested commit: none unless fixes are needed (`Fix <issue> found in end-to-end check`)

- [ ] 5.1 With `npm run db:up`, `npm run db:migrate` and `npm run dev`, check every spec scenario by
      hand in the running app: lobby before joining; join new and existing names (`dj`, `DJ`,
      `" DJ "`); invalid names; two tabs (close one, then both); refresh rejoins; logout in one tab
      logs out the other tab while a second browser stays joined; DevTools offline mode shows the
      user offline within a minute; stop and restart the server and confirm users persist and
      clients rejoin. Note anything that fails and fix it before archiving

## Workflow follow-up

- Archive the change once the end-to-end check passes, updating the README per the project's archive
  guidance.
