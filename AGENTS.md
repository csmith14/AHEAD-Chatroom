# Agent instructions

A real-time chat app built as a take-home exercise. The brief is in `instructions.md`; setup, stack and
layout are in `README.md`. Planning uses OpenSpec (`openspec/`); its project context and rules are in
`openspec/config.yaml`.

## Engineering direction

The goal is to show how the project is structured, not how much code was written. Deliver a reliable,
industry-standard application with as little custom code as necessary.

- Prefer established libraries and their built-in features (Socket.IO, Drizzle, Zod) over hand-rolled
  equivalents. Write custom infrastructure only when a significant tradeoff requires it, and record
  that tradeoff.
- Keep concerns separate: UI in `src/client`, application logic in `src/server/services`, data access
  in `src/server/db`, and contracts (Zod schemas, event names/types) in `src/shared`.
- Do not build anything the brief lists as out of scope.
- The app has exactly one shared public chat room that every joined user enters. Do not add a room
  model, room IDs or room selection. Socket.IO rooms may still be used internally to group
  connections (for example, one per user for presence), but they are not chat rooms.

## Vertical slices

Every change proposal is a vertical slice: one user-visible feature that works end to end once the
change is applied. A slice includes whatever the feature needs in each layer:

- **DB:** Drizzle schema changes plus a generated migration (`npm run db:generate`)
- **Shared:** Zod schemas and Socket.IO event names/types
- **BE:** services, Socket.IO handlers, HTTP routes
- **FE:** React components and hooks

Do not split a feature into layer-only changes such as "add all tables" or "build all components". If
a feature is too big, split it into smaller end-to-end features. Shared plumbing (DB connection,
Socket.IO server setup) is added by the first slice that needs it.

## Workflow

- After each task group, run `npm run typecheck`, `npm run lint` and `npm test`.
- Commits are small and labeled. Propose a commit message and ask before committing.
- Check `git log` before committing; the author also commits by hand.
- When archiving an OpenSpec change, update the README's assumptions, architecture, limitations and
  "more time" sections.
