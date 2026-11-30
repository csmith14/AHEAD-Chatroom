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

_More TBD._

## Known limitations and tradeoffs

_TBD_

## What I'd do with more time

_TBD_

## AI usage

_TBD_
