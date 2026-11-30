# Tasks

## 1. History cursors

Suggested commit: `Add before/after cursors to message history`

- [x] 1.1 Add the history cursor schema to `src/shared/messages.ts` (`{}`, `{ before }` or `{ after }`,
      positive integers, not both) and extend the `messages:history` types in `src/shared/events.ts`
      with the cursors and `hasOlder` / `hasNewer`; verify with `npm run typecheck`
- [x] 1.2 Extend `listMessages(db, cursor)` in `src/server/services/messages.ts` with the three keyset
      reads, fetching 51 rows to compute `hasOlder` / `hasNewer` (design decision 1); verify with
      `npm run typecheck`
- [x] 1.3 Validate and pass the cursor through in `src/server/realtime/messageHandlers.ts`, refusing
      a bad cursor as `invalid`; verify with `npm run typecheck`
- [x] 1.4 Add tests: cursor schema accepts `{}`, `{ before }`, `{ after }` and rejects both together
      and non-positive ids (`src/shared/messages.test.ts`); with 120 seeded messages (PGlite) the
      newest page is ids 71–120 with `hasOlder`, `before: 71` is 21–70 with `hasOlder`, `before: 21`
      is 1–20 without it, `after: 100` is 101–120 without `hasNewer` and `after: 10` has `hasNewer`
      (`src/server/services/messages.test.ts`); the handler refuses both cursors together
      (`messageHandlers.test.ts`); verify `npm test`, `npm run lint` and `npm run typecheck` pass

## 2. Silent rejoin

Suggested commit: `Keep the room on screen while rejoining after a reconnect`

- [x] 2.1 Update `src/client/hooks/useSession.ts`: on `connect` with a user shown and the same name,
      keep `status` `joined` during the rejoin; increment `joinCount` on every successful join; on
      `server` error or timeout keep the room and set `rejoinError`; add `retryRejoin()`; `invalid`
      and user switches behave as before (design decision 3); verify with `npm run typecheck`
- [x] 2.2 In `App` and `Room`, key `Room` by user id, show `rejoinError` with a Try again button, and
      keep the "Rejoining…" screen only for the first load of a remembered session; verify
      `npm run build` succeeds
- [x] 2.3 Update `useSession` tests: a reconnect as the same user never leaves `joined` and increments
      `joinCount`; a `server` failure keeps `joined` with `rejoinError` and `retryRejoin()` succeeds;
      `invalid` still returns to the lobby and forgets the name; a storage event with a different
      name joins as it; verify `npm test`, `npm run lint` and `npm run typecheck` pass

## 3. Load older and catch-up

Suggested commit: `Load older messages and catch up after reconnects`

- [x] 3.1 Extend `src/client/hooks/useMessages.ts` with `hasOlder`, `loadingOlder` and `loadOlder()`
      (one request in flight, none when `hasOlder` is false), and catch-up on `joinCount` changes
      after the first: `after` the 20th-newest loaded id, merge, or reset to the newest page when
      `hasNewer` (design decision 4); verify with `npm run typecheck`
- [x] 3.2 Add the Load older messages button, "Loading…" and "Start of the conversation" above the
      oldest message in `MessageList`; verify `npm run build` succeeds
- [x] 3.3 Add client tests (fake socket): `loadOlder` prepends a page and sends nothing when
      `hasOlder` is false or a request is in flight; catch-up requests `after` the 20th-newest id,
      merges a message whose id is lower than one already received without duplicating, and resets
      to the newest page on `hasNewer` while keeping newer live messages; `MessageList` shows the
      button, then the start marker; verify `npm test`, `npm run lint` and `npm run typecheck` pass
- [x] 3.4 Update `README.md`: history paging and catch-up (including why catch-up overlaps) under
      Architecture, silent rejoin under Client session, and the overlap heuristic under Known
      limitations; verify against `design.md`
- [x] 3.5 Pause the composer while `rejoinError` is set (the socket is connected but no longer
      joined, so a send would fail with "Join the chat first."): `Room` passes the pause to
      `Composer`, which disables sending, keeps the draft and says sending is paused until the chat
      is rejoined; add a `Composer` test; verify `npm test`, `npm run lint` and `npm run typecheck`
      pass

## 4. End-to-end check

Suggested commit: none unless fixes are needed (`Fix <issue> found in end-to-end check`)

- [ ] 4.1 With `npm run db:up`, `npm run db:migrate` and `npm run dev`, seed 120+ messages and check
      every spec scenario by hand: Load older keeps the view in place and ends at "Start of the
      conversation"; a 10-message room shows the start marker; DevTools offline with a draft, send
      from another browser, go back online: the room and draft stay and the missed messages appear
      once; send more than 50 while offline and confirm the reset shows the newest with no gap;
      restart the server and confirm the room stays and catches up; switching user in another tab
      reloads the conversation. Note anything that fails and fix it before archiving

## Workflow follow-up

- Archive the change once the end-to-end check passes, updating the README's scenario table (7 and 8
  handled) and limitations per the project's archive guidance.
