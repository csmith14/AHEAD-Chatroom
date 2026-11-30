# AHEAD Chatroom

A small real-time chat application: one shared room, live messages, and live online/offline presence.
See [`instructions.md`](./instructions.md) for the full brief.

> **Status:** scaffold only. The tooling and directory layout are in place; the application itself is not built yet.

## Stack

| Concern          | Choice                                                  |
| ---------------- | ------------------------------------------------------- |
| Server           | Node.js, Express (HTTP), Socket.IO                      |
| Client           | React 19, bundled with esbuild                          |
| Styling          | Tailwind CSS v4 (CLI)                                   |
| Real-time        | Socket.IO (`socket.io-client` in the browser)           |
| Server datastore | PostgreSQL (`pg`)                                       |
| Client datastore | SQLite in the browser (`@sqlite.org/sqlite-wasm`)       |
| Language         | TypeScript (compiled by esbuild, type-checked by `tsc`) |
| Tests / lint     | Vitest, ESLint, Prettier                                |

## Setup

Prerequisites: **Node.js 22+** and **Docker** (for Postgres; any Postgres 14+ works if you set `DATABASE_URL`).

```sh
npm install
cp .env.example .env      # adjust PORT / DATABASE_URL if needed
npm run db:up             # start Postgres in Docker
npm run dev               # build in watch mode and run the server
```

Then open <http://localhost:3000>.

## Scripts

| Script                      | What it does                                                 |
| --------------------------- | ------------------------------------------------------------ |
| `npm run dev`               | Watch-build client, server and CSS; restart server on change |
| `npm run build`             | Production build into `build/`                               |
| `npm start`                 | Run the built server                                         |
| `npm run db:up` / `db:down` | Start / stop the local Postgres container                    |
| `npm test`                  | Run tests (Vitest)                                           |
| `npm run typecheck`         | Type-check with `tsc`                                        |
| `npm run lint`              | Lint with ESLint                                             |
| `npm run format`            | Format with Prettier                                         |

## Project layout

```
src/
  client/              React app (browser)
    components/        Reusable UI components
    hooks/             React hooks
    db/                Local SQLite (wasm) access
    realtime/          WebSocket client
    index.html  main.tsx  App.tsx  styles.css
  server/              Node.js server
    http/              HTTP routes
    realtime/          WebSocket hub and presence
    services/          Application logic
    db/                Postgres access
      migrations/      SQL schema migrations
    index.ts           Entry point
  shared/              Types and protocol shared by client and server
scripts/build.mjs      esbuild build script
build/                 Build output (git-ignored)
  public/              Static client assets
  server/              Bundled server
openspec/              OpenSpec specs and change proposals
```

## Assumptions

_TBD_

## Architecture and design

**Guiding principle:** the aim is a reliable, industry-standard application with as little custom code as
necessary. Established libraries and their built-in features are preferred over hand-rolled equivalents;
custom infrastructure is written only when a significant tradeoff requires it.

For example, real-time transport uses Socket.IO rather than the lower-level `ws` library. Socket.IO
provides reconnection, heartbeats, rooms, acknowledgements and a multi-server adapter out of the box, which
would otherwise have to be written by hand.

_More TBD._

## Known limitations and tradeoffs

_TBD_

## What I'd do with more time

_TBD_

## AI usage

_TBD_
