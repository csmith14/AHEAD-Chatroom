# AHEAD Chatroom

A small real-time chat application: one shared room, live messages, and live online/offline presence.
See [`instructions.md`](./instructions.md) for the full brief.

> **Status:** every feature in the brief works: the user list with live online/offline status,
> joining by name, a remembered session and logout, and the chat room with live sending, the full
> message history a page at a time, and reconnects that keep the room on screen and catch up.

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

`npm test` needs no Docker: database tests run against an in-memory Postgres
([PGlite](https://pglite.dev)) with the real migrations applied.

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
docs/prompt-log.md     Prompts given to the AI assistant
AGENTS.md  CLAUDE.md  Instructions for AI assistants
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

### Users and sessions

- "Every user who has ever joined" means every row in the `users` table. Users are never deleted.
- The brief doesn't mention logging out; I added it, since otherwise the only way to leave is closing
  the tab. Logging out returns every tab of that browser to the lobby; other devices stay joined.
- A browser is one session: every tab is joined as the same user, and joining as someone else in one
  tab switches them all.

### Messages

- Surrounding whitespace, including blank lines, is trimmed; line breaks inside a message are kept.
- After trimming, a message must be 1 to 2,000 characters. The composer, the server
  (`src/shared/messages.ts`) and a database check constraint all enforce the length; the composer
  and server also reject whitespace-only messages.
- Messages are plain text: markup such as `<b>hi</b>` is shown literally.
- Enter sends; Shift+Enter starts a new line.
- Only joined users see messages; the lobby shows just the user list.
- Joining shows the 50 most recent messages; **Load older messages** at the top loads the 50 before
  them, as many times as needed, until "Start of the conversation".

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
visitor joins, and that connection carries everything: the user list, joining, logging out,
presence and messages.

| Direction        | Event              | Payload                                                                                   |
| ---------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| server -> client | `users:snapshot`   | every user with an `online` flag, sent on each new connection                             |
| server -> client | `user:online`      | `{ id, name }`: a user's first connection joined                                          |
| server -> client | `user:offline`     | `{ id }`: a user's last connection left                                                   |
| client -> server | `user:join`        | `{ name }`, acknowledged with the user or an error                                        |
| client -> server | `user:logout`      | acknowledged                                                                              |
| client -> server | `messages:history` | `{}`, `{ before }` or `{ after }`: a page of up to 50, oldest first (joined sockets only) |
| client -> server | `message:send`     | `{ clientId, body }`, acknowledged with the stored message or an error                    |
| server -> client | `message:new`      | a stored message, sent to every joined socket                                             |

The event types live in `src/shared/events.ts` and type both ends. A fresh snapshot on every
(re)connection means a client that missed events during a drop or a server restart resyncs on its own.

The server builds the snapshot with a database query, and the connection can receive `user:online` /
`user:offline` broadcasts while that query runs. The client (`src/client/hooks/useUsers.ts`) holds
any such events until the snapshot arrives, then replays them on top of it in order, so a user who
joins at that moment isn't lost.

### Client session

The joined name is remembered in `localStorage` (`src/client/hooks/useSession.ts`):

- Every time the socket connects, including Socket.IO's automatic reconnects after a network drop or
  a server restart, the client rejoins with the remembered name. A refresh therefore doesn't log you
  out.
- If the server rejects the name as invalid, it's forgotten. A server error or timeout keeps it, so a
  failure during a restart doesn't log anyone out; the next reconnect tries again.
- Other tabs follow changes to the stored name through the browser's `storage` event: removed means
  log out, a different name means join as that name.
- **Reconnects keep the room on screen.** When the client rejoins as the user already shown, the
  rejoin is silent: the room, its draft and its loaded messages stay, and the room then catches up on
  missed messages. If the silent rejoin fails with a server error, the room stays with the error and a
  **Try again** button, and sending is paused until it succeeds. "Rejoining…" only appears when there's
  no room to keep: the first load of a remembered session, or another tab switching to a different
  name (the room is keyed by user, so that remounts it with a fresh conversation).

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

### Messages: how one message fans out

```
 sender tab            server                                   every joined tab
 ----------            ------                                   ----------------
 message:send   --->   joined? valid? (shared Zod schema)
 {clientId, body}      INSERT ... ON CONFLICT (client_id) DO NOTHING
                       new row?  --> io.to('joined').emit('message:new')  --->  merge by id
                <---   ack with the stored message                              (sender too)
```

- **Who receives it:** every joined socket is also in one internal Socket.IO room, `joined`, entered
  in the same step as the user's presence room and left on logout. Messages are broadcast to that
  room, so all of a user's tabs get them and lobby visitors don't. Like the per-user rooms, it groups
  connections; it is not a chat room.
- **Exactly once per tab:** the client keeps messages keyed by id and merges every source (the
  history page, its own send's ack, `message:new`) into that one list, so a message that arrives
  twice, or arrives before the history page, still shows once and in order. The client subscribes to
  `message:new` before asking for history, so a message sent while history loads is never missed.
- **Idempotent send:** the composer gives each message a random `clientId` (UUID), unique in the
  database. If a send times out, the text and `clientId` are kept, so sending again can't store a
  duplicate: the server finds the stored message, acks it, and doesn't broadcast it again. If the
  timed-out message turns up in `message:new`, the composer recognises its `clientId` and clears.
  This is the standard idempotency-key pattern, and costs one column.

### History: pages and catch-up

Every history read is a keyset query on the primary key that fetches one extra row to tell whether
more exist, so each costs the same at 100 messages or 100,000:

| Request      | Query                                    | Used for                         |
| ------------ | ---------------------------------------- | -------------------------------- |
| `{}`         | `ORDER BY id DESC LIMIT 51`              | joining (`hasOlder`)             |
| `{ before }` | `WHERE id < X ORDER BY id DESC LIMIT 51` | Load older messages (`hasOlder`) |
| `{ after }`  | `WHERE id > X ORDER BY id ASC LIMIT 51`  | catch-up (`hasNewer`)            |

- **Load older** inserts the previous page above the current messages. The message list is a CSS
  `column-reverse` container whose scroll offset is measured from the bottom, so the reader's place
  doesn't move and there's no scroll code.
- **Catch-up** runs after each silent rejoin: the client asks for everything after its 20th-newest
  message and merges the result by id, keeping loaded history and the reader's place. If more than a
  page comes back (`hasNewer`), it resets to the newest page instead, keeping any live messages newer
  than it, so there's never a gap.
- **Why catch-up re-reads 20 messages instead of starting after the newest one:** Postgres assigns
  ids when a row is inserted, but transactions can commit in a different order. Message 100 can
  commit after message 101, so a client that received 101 live and then disconnected would never see
  100 if it asked for "after 101". Only sends in flight at the moment of the disconnect can be out of
  order, so re-reading the last 20 covers them; merge-by-id drops the duplicates.

## Known limitations and tradeoffs

### Scenarios from the brief

| #   | Scenario                                  | Status                                                                                                                                                                                                                                                                          |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Same user in two tabs / devices           | Handled: online while any connection remains; closing one tab keeps the user online. Every tab gets each message exactly once.                                                                                                                                                  |
| 2   | Refresh                                   | Handled: automatic rejoin and the newest messages reload. A single-tab user briefly shows offline to others, and an unsent draft is lost (see below).                                                                                                                           |
| 3   | Closed browser or lost network            | Handled: Socket.IO's heartbeat marks the user offline within about 45 seconds. The disconnected tab keeps the room and draft, shows "Reconnecting…" with sending paused, then catches up on missed messages. A send that timed out can be retried without creating a duplicate. |
| 4   | Two people join with the same name        | Handled: one atomic upsert on a unique key; both join as the same user.                                                                                                                                                                                                         |
| 5   | `dj` / `DJ` / `" DJ "`                    | Handled: trimmed and matched case-insensitively; displayed as first entered.                                                                                                                                                                                                    |
| 6   | Empty or very long messages               | Handled: trimmed, then 1–2,000 characters, checked by the composer and the server; the database also checks the length.                                                                                                                                                         |
| 7   | Server restarts while users are connected | Handled: users and messages persist in Postgres; clients reconnect and rejoin silently, keeping the room and draft, catch up on missed messages with no gap, and presence rebuilds. A failed rejoin offers Try again.                                                           |
| 8   | 100,000 messages                          | Handled: every history read (newest page, older pages, catch-up) is a bounded keyset query on the primary key, and older pages load only on request.                                                                                                                            |

### Other limitations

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
- **The catch-up overlap of 20 is a heuristic.** It covers sends in flight when a client disconnects,
  which is a handful at most at this scale. A strict guarantee needs a commit-ordered sequence (for
  example, an outbox table) rather than identity ids.
- **Every loaded message stays in the page.** Fine for any realistic amount of paging back;
  virtualization is listed below.
- **A refresh still loses an unsent draft.** Reconnects keep it, but a refresh is a new page.
- **Scrolling is CSS only.** The message list stays at the newest message with a `column-reverse`
  container; if a reader has scrolled up, a new message can nudge their view.
- **Message times are display-only.** Order is by message id; under simultaneous sends, `created_at`
  can differ from that order by milliseconds.

## What I'd do with more time

- **Browser end-to-end tests** (Playwright) for the multi-tab, multi-browser, offline and restart
  scenarios, which are currently covered by server integration tests plus a manual check.
- **A short presence grace period** to hide the offline blip when a single-tab user refreshes.
- **Multi-server support** with the Socket.IO Redis adapter and cluster-wide presence, as described
  above.
- **Search or pagination** for the user list once it grows beyond a few hundred users.
- **A smaller client bundle:** Zod's `zod/mini` build would cut roughly 150 KB.
- **A proper message scroll model.** The message list uses a CSS `column-reverse` container, which
  opens at the newest message and keeps the reader's place when older messages load, with no
  JavaScript. With more time I'd add:
  - virtualization (for example `react-virtuoso`), so only nearby messages are in the DOM however far
    back someone scrolls;
  - infinite scroll that loads older messages when the top is reached, alongside the button;
  - sticking to the bottom only when the reader is already there, plus a "jump to newest" control
    with a count of new messages.
- **An accessible message feed** following the WAI-ARIA Authoring Practices
  [feed pattern](https://www.w3.org/WAI/ARIA/apg/patterns/feed/). Today the room uses plain semantic
  HTML (an ordered list of messages and a labelled composer). I'd add:
  - `role="feed"` with `<article>` messages carrying `aria-posinset` / `aria-setsize`, and
    `aria-busy` while a page loads;
  - keyboard navigation: Page Up / Page Down between messages (loading older ones when needed),
    Ctrl+Home / Ctrl+End to leave the feed;
  - a polite live region announcing new messages from others (send errors and the reconnecting
    notice already use `role="alert"` and `role="status"`);
  - testing with VoiceOver and NVDA, plus automated checks (axe) in the browser tests.

## AI usage

I built this with an AI coding assistant (Claude Code, running Claude Opus 5.5), using it to plan
and write code while I set the direction, made the design decisions and reviewed each step.

I ran **two agents at the same time**, both Claude Code sessions in the same repository:

- a **build session** that explored each feature, wrote the OpenSpec plans, implemented them and
  archived them: prompts in [`docs/prompt-log.md`](docs/prompt-log.md);
- a **review session** that checked each plan against the brief, `AGENTS.md` and the OpenSpec config
  before implementation started, and revised it with me: prompts in
  [`docs/prompt-log-review.md`](docs/prompt-log-review.md).

The review session produced the plan revisions described under "Where I steered" below (commits
`73626c1` and `74fd017`), while the build session did the implementation.

**Instruction files** (all in the repo):

- [`AGENTS.md`](AGENTS.md): tool-neutral instructions: the engineering direction (standard libraries
  over hand-rolled code), where each concern lives in `src/`, the single-room rule, vertical slices,
  and the commit workflow. [`CLAUDE.md`](CLAUDE.md) only imports it.
- [`openspec/config.yaml`](openspec/config.yaml): project context and rules for every plan, such as
  addressing the brief's edge-case scenarios in each design and ending every task group with tests.

**Workflow.** Each feature went through [OpenSpec](https://github.com/Fission-AI/OpenSpec): explore
the problem, write a proposal, spec, design and task list, implement it, then archive it, which
updates the main specs in [`openspec/specs/`](openspec/specs) and this README. The planning
documents for all three slices are in [`openspec/changes/archive/`](openspec/changes/archive). Each
change is a vertical slice (database, server and client together), and each task group is one
commit. I approved every commit, and I tested every slice by hand in the browser (multiple tabs and
browsers, offline mode, server restarts) before archiving it.

**Where I steered.**

- The assistant first chose the low-level `ws` library, arguing that writing the fan-out and presence
  logic by hand would be worth showing. I changed it to Socket.IO: the point of the exercise is
  structure, not volume of code. That became the project's guiding principle, and it led to dropping
  a browser-side SQLite cache and a hand-rolled migration runner in favour of Drizzle.
- I required every change to be a vertical slice rather than layer-by-layer work.
- I made the product decisions in each exploration: name rules, logout per browser, a socket
  snapshot for the user list, joined users only for messages, and catch-up after reconnects.
- I revised plans before implementing them: for the lobby, adding a guard against disconnects during
  a join and buffering of early presence events; for messages, splitting history paging into its own
  slice, choosing a Load older button over virtualization and infinite scroll, and adding idempotent
  sends.

**What I checked.** Each task group had to pass typecheck, lint and tests before I committed it
(126 tests across server integration tests with a real Socket.IO server and in-memory Postgres, and
client tests with Testing Library). The assistant also made mistakes I caught or it caught on review:
a commit that rewrote my own configuration commit (reset and redone), a design note that overstated a
Socket.IO risk (corrected after checking the library source), and several test bugs found when tests
failed. I can explain any part of the code.
