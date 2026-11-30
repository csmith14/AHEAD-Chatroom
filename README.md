# AHEAD Chatroom

A small real-time chat application: one shared room, live messages, and live online/offline presence.
See [`instructions.md`](./instructions.md) for the full brief.

> **Status:** scaffold only. The tooling and directory layout are in place; the application itself is not built yet.

## Stack

| Concern      | Choice                                                  |
| ------------ | ------------------------------------------------------- |
| Server       | Node.js, Express (HTTP), Socket.IO                      |
| Client       | React 19, bundled with esbuild                          |
| Styling      | Tailwind CSS v4 (CLI)                                   |
| Real-time    | Socket.IO (`socket.io-client` in the browser)           |
| Datastore    | PostgreSQL via Drizzle ORM; migrations with drizzle-kit |
| Validation   | Zod (schemas shared by client and server)               |
| Language     | TypeScript (esbuild for builds, tsx in development)     |
| Tests / lint | Vitest + Testing Library (jsdom), ESLint, Prettier      |

## Setup

Prerequisites: **Node.js 22+** and **Docker** (for Postgres; any Postgres 14+ works if you set `DATABASE_URL`). If port 5432 is already in use, set `POSTGRES_PORT` in `.env` and update `DATABASE_URL` to match.

```sh
npm install
cp .env.example .env      # adjust PORT / DATABASE_URL if needed
npm run db:up             # start Postgres in Docker
npm run db:migrate        # create the database tables
npm run dev               # build in watch mode and run the server
```

Then open <http://localhost:3000>.

## Scripts

| Script                      | What it does                                                |
| --------------------------- | ----------------------------------------------------------- |
| `npm run dev`               | Watch-build client and CSS; run the server with `tsx watch` |
| `npm run build`             | Production build into `build/`                              |
| `npm start`                 | Run the built server                                        |
| `npm run db:up` / `db:down` | Start / stop the local Postgres container                   |
| `npm run db:generate`       | Generate a migration from changes to the Drizzle schema     |
| `npm run db:migrate`        | Apply pending migrations                                    |
| `npm run db:studio`         | Browse the database in Drizzle Studio                       |
| `npm test`                  | Run tests (Vitest)                                          |
| `npm run typecheck`         | Type-check with `tsc`                                       |
| `npm run lint`              | Lint with ESLint                                            |
| `npm run format`            | Format with Prettier                                        |

## Project layout

```
src/
  client/              React app (browser)
    components/        Reusable UI components
    hooks/             React hooks
    realtime/          Socket.IO client
    index.html  main.tsx  App.tsx  styles.css
  server/              Node.js server
    http/              HTTP routes
    realtime/          Socket.IO server and presence
    services/          Application logic
    db/                Postgres access (Drizzle)
      schema.ts        Table definitions
      client.ts        Database connection
      migrations/      Generated SQL migrations
    index.ts           Entry point
  shared/              Zod schemas, types and event names shared by client and server
drizzle.config.ts      drizzle-kit configuration
scripts/build.mjs      esbuild build script
build/                 Build output (git-ignored)
  public/              Static client assets
  server/              Bundled server
openspec/              OpenSpec specs and change proposals
```

## Assumptions

### Names

To keep names simple and unambiguous, a name must follow these rules (`src/shared/names.ts`, enforced
by both the join form and the server):

- Leading and trailing whitespace is ignored: `" DJ "` is read as `DJ`.
- After trimming, 1 to 32 characters.
- Only ASCII letters, digits, `-` and `_`. No spaces, punctuation or other Unicode, which also rules
  out lookalike names.
- Matching is case-insensitive: `dj`, `DJ` and `" DJ "` are the same user. The name is displayed the
  way it was first entered, so if `dj` joined first, someone joining as `DJ` rejoins as `dj`.
- There's no authentication (per the brief): entering an existing name joins as that user.

## Architecture and design

**Guiding principle:** the aim is a reliable, industry-standard application with as little custom code as
necessary. Established libraries and their built-in features are preferred over hand-rolled equivalents;
custom infrastructure is written only when a significant tradeoff requires it.

For example, real-time transport uses Socket.IO rather than the lower-level `ws` library. Socket.IO
provides reconnection, heartbeats, rooms, acknowledgements and a multi-server adapter out of the box, which
would otherwise have to be written by hand. Likewise, Drizzle handles schema migrations and typed queries,
and Zod handles input validation.

The browser keeps no local database: Postgres is the single source of truth, and the client holds state in
memory and reloads it from the server on connect. A browser SQLite cache was considered and dropped,
because the brief only requires server-side persistence and keeping two databases in sync would add code
without a matching benefit.

### Real-time: one room, one socket per tab

The app has a single shared chat room that every joined user enters; there is no room model or room
selection. Each browser tab opens one Socket.IO connection as soon as the page loads, before the
visitor joins, and that connection carries everything: the user list, joining, logging out and
presence.

| Direction        | Event            | Payload                                                       |
| ---------------- | ---------------- | ------------------------------------------------------------- |
| server -> client | `users:snapshot` | every user with an `online` flag, sent on each new connection |
| server -> client | `user:online`    | `{ id, name }`: a user's first connection joined              |
| server -> client | `user:offline`   | `{ id }`: a user's last connection left                       |
| client -> server | `user:join`      | `{ name }`, acknowledged with the user or an error            |
| client -> server | `user:logout`    | acknowledged                                                  |

The event types live in `src/shared/events.ts` and type both ends. A fresh snapshot on every
(re)connection means a client that missed events during a drop or a server restart resyncs on its own.

### Presence: derived from live connections, never stored

Online status isn't a database column. When a socket joins as a user, it joins a Socket.IO room for
that user (`user:<id>`). These per-user rooms only group a user's tabs and devices; they are not chat
rooms. A user is online while their room has at least one socket:

- The first socket to join a user's room broadcasts `user:online`; later tabs broadcast nothing.
- When a socket leaves (tab closed, logout, network loss), the last one out broadcasts `user:offline`.
- Unclean disconnects, such as a closed laptop or lost network, are detected by Socket.IO's built-in
  heartbeat, which drops the connection after about 45 seconds of silence.
- After a server restart nobody is online until their browser reconnects and rejoins, which happens
  automatically.

Room membership is read synchronously from Socket.IO's in-memory adapter, and Node runs one event
loop, so two tabs joining or leaving at the same moment can't both think they were first or last.
Joining involves one database call, so the join handler checks afterwards whether the socket
disconnected, logged out or joined again in the meantime, and if so discards the stale join.

## Known limitations and tradeoffs

- **Single server only.** Presence and broadcasts live in one process's memory. Running several
  instances would need the Socket.IO Redis adapter for broadcasts, plus presence read cluster-wide
  (`fetchSockets()` or a Redis set per user), with an atomic counter (Redis `INCR`/`DECR`) to keep the
  "first in, last out" checks race-free. The users table already works with any number of instances.
- **Refresh blip.** When a user with a single tab refreshes, others see them go offline and come back
  within about a second. A short grace period before announcing "offline" would hide it, but it's
  custom timing code for a cosmetic issue.
- **Up to about 45 seconds** before an unclean disconnect shows as offline (Socket.IO's default
  `pingInterval` + `pingTimeout`). Lower values detect it sooner at the cost of more ping traffic.
- **No authentication** (per the brief): anyone can join as any existing name.
- **All tabs in a browser share one identity.** Logging out or joining as someone else in one tab
  applies to every tab. Two identities need two browsers or a private window.
- **The full user list is sent on every connection.** Fine at this scale; thousands of users would
  need pagination or search.
- **The concurrent-join test runs on PGlite,** which executes queries one at a time. It checks the
  upsert's behaviour; the guarantee for truly concurrent joins comes from Postgres's unique
  constraint on `name_key`.

## What I'd do with more time

_TBD_

## AI usage

_TBD_
