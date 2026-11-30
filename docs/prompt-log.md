# Prompt log

Every prompt I gave the AI assistant (Claude Code, Claude Opus 5.5) in the main build session, in
order and verbatim, with a one-line note on what came of each. Slash commands such as
`/openspec-explore` run the [OpenSpec](https://github.com/Fission-AI/OpenSpec) workflow skills.

I ran two agents at the same time: this build session, and a second Claude Code session that
reviewed each plan before implementation and revised it with me. Its prompts are in
[`prompt-log-review.md`](prompt-log-review.md). The two shared one working tree and git history.

Answers given through the assistant's multiple-choice question prompts are listed as answers.
Commits made outside this session are marked where they fall in the history; `73626c1` and `74fd017`
came from the review session, and the rest were made by hand. The assistant's own
instructions live in [`AGENTS.md`](../AGENTS.md) (with [`CLAUDE.md`](../CLAUDE.md) importing it) and
[`openspec/config.yaml`](../openspec/config.yaml).

## Setup and direction

1. > Do you have access to the opsx commands

   Confirmed the OpenSpec skills were available.

2. > Read instructions.md for an overview of the app we are building.
   > The stack will be Node.js on the backend, React on the front end, using esbuild to create the
   > browser bundle. We will also use tailwind for basic styling.
   > We will use websockets for server client communication and user status checking.
   > For the datastore, let's use SQLite on the client side and a postgres store on server side.
   > Structure the code inside a top-level src directory and the build output should target a
   > top-level build directory.
   >
   > Scaffold out the project and directory tree, install necessary packages, and create a stub
   > README. Create any basic configuration files needed for tooling.
   >
   > DO NOT begin building the app or business logic yet.

   Scaffolded TypeScript, esbuild, Tailwind, Express + `ws`, `pg`, browser SQLite (sqlite-wasm),
   Vitest, ESLint/Prettier and Docker Compose for Postgres.

3. > yes, commit it

   `71c126c Scaffold project tooling and directory layout`

4. > Is the configuration set up to use postgres as a server side data store?

   Answered: driver and Docker config yes; no connection code, schema or migrations yet.

5. > Let's create a basic openspec config.yaml
   > Follow standard practices, ask me for input on any relevant questions

   Answers to the assistant's questions: tests in **every task group**; **ask before committing**;
   designs must address the brief's **edge-case scenarios**; **update the README on archive**.

   _Committed outside this session: `34f9714 configure openspec config.yaml`._

6. > Why did you choose express + ws for the backend instead of socket.io

   The assistant argued `ws` would show more of the fan-out and presence logic.

7. > The purpose of this is not to show incredible code or algorithm writing skills. The purpose is
   > to show how I structure a project. A senior would not choose ws and write their own logic
   > unless there was a significant trade off to consider that required it.
   > I want to deliver a reliable, industry-standard application with as little fluff as necessary,
   > not show off how many lines of code I can create. Please change the tooling to socket.io and
   > record this intent of direction

   Switched to Socket.IO and recorded the "standard libraries first" direction in the OpenSpec
   config and README.

   _Committed outside this session:
   `47878af change real-time layer to socket.io, update configurations and docs`._

8. > Did you make any other tooling decisions that should be reconsidered under this guidance?

   The assistant flagged a hand-rolled migration runner (use Drizzle), browser SQLite, the dev
   server setup (tsx), validation (Zod) and component testing (Testing Library).

9. > Apply all of these changes and remove the client-side sqlite

   Added Drizzle, Zod, tsx and Testing Library; removed browser SQLite.

10. > yes, commit it as two commits

    `2516ac8 Adopt standard tooling: Drizzle, Zod, tsx; drop client-side SQLite`. The assistant
    first created a commit that rolled back the config committed in 5, because it hadn't checked the
    history; it reset its own commits and recommitted as one.

11. > Let's also update the openspec config and agent instructions to specify that all change
    > proposals should be in the form of a vertical slice, containing changes to the FE, BE, and DB as
    > necessary to complete a feature.

12. > Add an AGENTS.md so that the codebase is not opinionated towards a specific agent tool and then
    > commit these changes

    `ebdf235 Require vertical-slice change proposals; add agent instructions`

## Slice 1: lobby and join

13. > /openspec-explore the join chat feature described in instructions.md section 2.a

14. > yes, cover 2.a and 2.b together as one slice
    > Use socket snapshot for initial user list
    > Use small events for the presence updates
    > on refresh, auto-rejoin with remembered name
    > Name rules should be alpha-numeric characters with dashes and underscores only to keep names
    > simple. Max length of 32 characters. Document this.
    > Include logout functionality

15. > yes to both, capture this as a change

    Confirmed trim plus case-insensitive names and logout per browser; created proposal, specs and
    design for `add-lobby-and-join`.

16. > /openspec-continue-change

    Generated the task list.

17. > yes, commit the plan

    `4448a0b Plan lobby and join change`

    _Committed outside this session:
    `73626c1 Revise lobby-and-join plan after review; state single-room rule` (join guard,
    snapshot buffering, error kinds, tab sync, single-room rule in AGENTS.md)._

18. > /openspec-apply-change add-lobby-and-join

19. > yes, commit and continue

    `b9d284c Add shared name schema and Socket.IO event types`

20. > yes, commit and continue

    `4de0491 Add users table and user service`

21. > yes, fix the design in this commit and continue

    `3a17d17 Add Socket.IO server with join, logout and presence` (including a correction to a
    design claim about `socket.join()` that the assistant found to be inaccurate).

22. > Commit group 4

    `3a74a98 Add lobby, join form and session handling to the client`

23. > Create the .env file with the correct values

24. > I tested the behavior in the browser and everything looks good so far

25. > yes, all covered, mark it done

26. > yes, archive it

27. > yes, commit it

    `db2e7ca Archive lobby and join change; sync specs and update README`

## Slice 2: chat messages

28. > /openspec-explore the chat messages feature in section 2.c

29. > How much complexity and custom code would it cost to do the "latest page plus load older
    > button" approach, but have the trigger for loading older fire on a scroll to the top of the
    > chat feed frame

30. > use react-virtuoso with loading on scroll but ensure that accessibility remains for users with
    > screen readers and keyboard only navigation

31. > go with option 2, the feed keyboard pattern

32. > yes, those rules work, 2000 limit is fine

33. > yes, joined sockets only

34. > go with option b, catch up with fallback

35. > go with option a

36. > yes, capture this as a change

    Created proposal, spec and design for `add-chat-messages`.

    _Committed outside this session: `74fd017 Plan chat messages and history paging slices`. This
    rescoped the plan: split paging and catch-up into a second slice (`add-message-history-paging`),
    dropped react-virtuoso and the full feed pattern in favour of a button and plain semantic HTML
    (both moved to "What I'd do with more time"), and added idempotent sends with a client-generated
    id._

37. > /openspec-apply-change add-chat-messages

38. > yes, commit and continue

    `21c6f51 Add shared message schemas and Socket.IO event types`

39. > yes, commit and continue

    `2947d37 Add messages table and message service`

40. > yes, commit and continue

    `6b7fb79 Add message history, send and broadcast handlers`

41. > yes, commit and continue

    `4c048f3 Add message list, composer and live messages to the room`; seeded 60 test messages.

42. > all checks passed, mark it done

43. > yes, archive it

44. > yes, commit it

    `33fd6ec Archive chat messages change; sync specs and update README`

## Slice 3: message history paging

45. > /openspec-apply-change add-message-history-paging

    (Interrupted once and re-invoked; nothing had changed.)

46. > yes, commit and continue

    `56f5df6 Add before/after cursors to message history`

47. > yes, add the composer pause to group 3, commit and continue

    `ecefef4 Keep the room on screen while rejoining after a reconnect`; a task to pause the composer
    while a rejoin error is shown was added to the plan.

48. > yes, commit and seed the extra messages

    `0e9d627 Load older messages and catch up after reconnects`; seeded 70 more test messages.

49. > all checks passed, mark it done

50. > yes, archive it

51. > yes, commit it

    `88845db Archive message history paging change; sync specs and update README`

## Wrap-up

52. > Clear out the seed data

53. > draft the AI usage section and store a prompt log of this session in the repo

    This file and the README's "AI usage" section.
