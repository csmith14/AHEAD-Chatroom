# message-history Specification

## Purpose

Every past message in the single shared chat room is reachable a page at a time, and a reconnect
keeps the room on screen and fills in what was missed.

## Requirements

### Requirement: Older messages

A joined user SHALL be able to load the 50 messages before the oldest one shown by activating a Load
older messages control at the top of the conversation, repeatedly, until every past message has been
loaded. Loading older messages SHALL keep the messages the user was viewing in place.

#### Scenario: Load older messages

- **GIVEN** the room has 120 messages and a joined user sees the most recent 50
- **WHEN** they activate Load older messages
- **THEN** the preceding 50 messages appear above, and the messages they were viewing stay in place

#### Scenario: Start of the conversation

- **GIVEN** a user has loaded every past message
- **WHEN** they look at the top of the conversation
- **THEN** they are told this is the start of the conversation and no Load older messages control is shown

#### Scenario: Fewer messages than a page

- **GIVEN** the room has 10 messages
- **WHEN** a user joins
- **THEN** they see all 10 and are told this is the start of the conversation

#### Scenario: Large history

- **GIVEN** the room has 100,000 messages
- **WHEN** a joined user loads older messages several times
- **THEN** each page loads without noticeable delay

### Requirement: Room kept across reconnects

When the connection drops and the client rejoins automatically as the same user, the room SHALL stay
on screen with its draft, loaded messages and the reader's place. If the automatic rejoin fails with
a server error, the room SHALL stay on screen with the error and a way to try again. If it fails
because the name is invalid, or another tab joins as a different name, the room SHALL be left as the
`user-identity` capability describes.

#### Scenario: Draft kept across a reconnect

- **GIVEN** a joined user has typed a draft
- **WHEN** their connection drops and is re-established
- **THEN** the room stays on screen and the draft is still there

#### Scenario: Rejoin fails with a server error

- **GIVEN** a joined user's connection is re-established
- **WHEN** the automatic rejoin fails because of a server error
- **THEN** the room stays on screen with the error and a Try again control, and trying again rejoins

#### Scenario: Another tab switches user

- **GIVEN** `dj` is joined in two tabs and has messages loaded
- **WHEN** one tab joins as `sam`
- **THEN** the other tab shows the room as `sam` with a freshly loaded conversation

### Requirement: Catching up after a reconnect

When the client rejoins after a reconnect, the conversation SHALL show every message sent while it was
disconnected, with no gaps or duplicates. After a short interruption, the loaded messages and the
reader's place SHALL be kept; after a long one, the conversation MAY reload the most recent messages
instead.

#### Scenario: Short interruption

- **GIVEN** a joined user is reading older messages and a few messages are sent while their connection is briefly lost
- **WHEN** the connection is re-established
- **THEN** the missed messages appear in order, once each, and the user's loaded messages and place are kept

#### Scenario: Long interruption

- **GIVEN** more messages were sent while a user was disconnected than fit in one page
- **WHEN** the connection is re-established
- **THEN** the conversation shows the most recent messages with no gap, and older ones remain loadable

#### Scenario: Server restart

- **GIVEN** joined users are connected
- **WHEN** the server restarts
- **THEN** after their browsers reconnect, their conversations show every message with no gap or duplicate
