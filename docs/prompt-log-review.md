# Prompt log: review session

I ran two AI agents at the same time on this project, both Claude Code sessions running Claude Opus
5.5 in the same repository:

- **Build session** ([`prompt-log.md`](prompt-log.md)): explored each feature, wrote the OpenSpec
  plans, implemented them and archived them.
- **Review session** (this file): reviewed each plan against the brief, [`AGENTS.md`](../AGENTS.md)
  and [`openspec/config.yaml`](../openspec/config.yaml) before implementation started, and revised
  it with me.

The two sessions shared one working tree and git history and didn't talk to each other. Each one
checked `git log` before committing, and each log marks the other session's commits as "committed
outside this session". Below is every prompt I gave the review session, in order and verbatim, with
a note on what came of each and where it fell in the build session's timeline.

## Lobby and join plan

_Between build-session prompts 17 (`4448a0b Plan lobby and join change`) and 18 (start of
implementation)._

1. > Compare the proposed change in openspec/changes/add-lobby-and-join against instructions.md and
   > the guidance in AGENTS.md and point out any issues or inconsistencies. Give me a breakdown based
   > on severity and ensure the plan is good enough to continue to code implementation

   Review by severity. **High:** a join that finished after its tab closed could leave a dead
   connection in the user's presence room, so the user stayed online until a restart; presence
   events that arrived before the user-list snapshot could be lost. **Medium:** a task step that
   couldn't be checked yet, a rejoin that forgot the name on any server error, and a concurrency
   test that couldn't show concurrency on single-connection PGlite. Plus a list of nits.

2. > Is this design and approach tailored for a single room which all users join and message inside
   > of, or multiple rooms?
   > This project is to create a chat app with only a single shared public room. If this change
   > contains designs for multiple rooms, inform me and update the openspec config, AGENTS file, and
   > other documentation to specify that only a single room exists.

   Confirmed the design was for a single room. The confusion came from the design's per-user
   Socket.IO "rooms", which only track presence. Suggested stating that in the design and adding a
   single-room rule to `AGENTS.md`.

3. > yes, make both edits
   > Also, apply the changes from your review above. Under the 'Low/Nits' section, have tabs follow
   > any change to the stored name

   Added the single-room rule and the Socket.IO-rooms clarification, and revised the proposal,
   design, specs and tasks with every review fix. Other tabs now follow any change to the stored
   name (logging out or joining as someone else).

4. > yes, commit it

   `73626c1 Revise lobby-and-join plan after review; state single-room rule`

## Chat history question

_While the build session was implementing the lobby's client (after `3a17d17`, before `3a74a98`)._

5. > How will this design handle a long chat history on initial client load? How is chat history
   > loaded?

   Explained that the lobby slice had no messages yet and left scenarios 6 and 8 to the messages
   slice. Recommended an approach for that slice: the newest page on join, keyset paging for older
   messages, catch-up after reconnects, and merging by message id.

## Chat messages plan

_Between build-session prompts 36 (proposal, spec and design for `add-chat-messages` created) and 37
(start of implementation)._

6. > Compare the changes proposed in openspec/changes/add-chat-messages against the openspec config,
   > the AGENTS file, and the project description in instructions.md and give a breakdown of any
   > concerns like you did befre

   Review by severity. **High:** the slice was far bigger than the 2–3 hour brief and the
   "minimal custom code" guidance allow (virtualization, a hand-written accessible feed with
   keyboard navigation, catch-up and silent rejoin all in one change); `tasks.md` was missing.
   **Medium:** catch-up could miss a message that committed out of order; a timed-out send could be
   reported "not sent" although it was stored; the silent-rejoin plan had gaps; accessibility
   requirements nothing could test.

7. > Yes, but let's end up leaving out the scroll stuff and accessibility for now, document them
   > under "if I had more time"

   Narrowed `add-chat-messages` to sending, live delivery and the newest page, adding idempotent
   sends with a client-generated id and wrote its tasks. Created `add-message-history-paging` for
   the Load older button, catch-up with an overlap, and keeping the room on screen across
   reconnects. Moved virtualization, infinite scroll and the accessible feed pattern to the README's
   "What I'd do with more time".

8. > commit it

   `74fd017 Plan chat messages and history paging slices`

## Wrap-up

_After the build session's `f4f403e Add AI usage notes and a prompt log`._

9. > Include this chat log in the repo, alongside the other one. Clarify that I was using 2 agents
   > simultaneously during this work.

   This file, plus cross-references in [`prompt-log.md`](prompt-log.md) and the README's "AI usage"
   section.
