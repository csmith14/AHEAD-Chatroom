# chat-messages Specification

## Purpose

The conversation in the app's single shared chat room: joined users read recent messages with their
author and time, send messages, and see new ones live.

## Requirements

### Requirement: Message format

A message SHALL be accepted only if, after removing leading and trailing whitespace, it is 1 to 2,000
characters long. Line breaks inside the message SHALL be kept and displayed. The client SHALL check
these rules before sending and the server SHALL check them on receipt; the database SHALL also
reject bodies outside the length limit.

#### Scenario: Normal message

- **WHEN** a joined user sends `hello`
- **THEN** the message `hello` is accepted

#### Scenario: Surrounding whitespace is trimmed

- **WHEN** a joined user sends `"  hello  "`
- **THEN** the message is stored and shown as `hello`

#### Scenario: Multi-line message

- **WHEN** a joined user sends a message with two lines
- **THEN** it is shown on two lines

#### Scenario: Empty or whitespace-only message

- **WHEN** a joined user tries to send an empty message, or one containing only spaces or line breaks
- **THEN** it is not sent and the user is told a message can't be empty

#### Scenario: Message too long

- **WHEN** a joined user tries to send a message of 2,001 characters after trimming
- **THEN** it is not sent and the user is told the 2,000-character limit

#### Scenario: Server rejects an invalid message sent directly

- **WHEN** a client bypasses the composer and sends an empty or over-length message to the server
- **THEN** the server rejects it and nothing is stored or broadcast

#### Scenario: Markup is shown as text

- **WHEN** a joined user sends `<b>hi</b>`
- **THEN** every user sees the literal text `<b>hi</b>`, not bold text

### Requirement: Sending a message

A joined user SHALL be able to send a message to the room. The author SHALL be the user the sender
is joined as, and the time SHALL be assigned by the server. Enter SHALL send the message and
Shift+Enter SHALL insert a line break. Sent messages SHALL be persisted and survive server restarts.
Retrying a send SHALL NOT store the message twice.

#### Scenario: Send with Enter

- **GIVEN** a joined user has typed `hello` in the composer
- **WHEN** they press Enter
- **THEN** the message is sent, appears with their name and the time, and the composer clears

#### Scenario: New line with Shift+Enter

- **GIVEN** a joined user is typing a message
- **WHEN** they press Shift+Enter
- **THEN** a line break is inserted and nothing is sent

#### Scenario: Retrying a send that was stored

- **GIVEN** a joined user's send was stored but they got no response
- **WHEN** they send the same text again
- **THEN** the message appears once

#### Scenario: Messages survive a restart

- **GIVEN** messages have been sent
- **WHEN** the server restarts and a user rejoins
- **THEN** the messages are still shown

### Requirement: Recent history on join

After joining, the user SHALL see the 50 most recent messages in the order they were sent, oldest at
the top, each with its author's name and time, with the newest message in view.

#### Scenario: Recent history on join

- **GIVEN** the room has 120 messages
- **WHEN** a user joins
- **THEN** they see the 50 most recent messages, oldest at the top and newest at the bottom, with the newest in view

#### Scenario: No messages yet

- **WHEN** a user joins a room with no messages
- **THEN** they see that there are no messages yet, and can send one

#### Scenario: Large history

- **GIVEN** the room has 100,000 messages
- **WHEN** a user joins
- **THEN** the recent messages load without noticeable delay, and the browser does not receive the whole history

### Requirement: Live delivery

A sent message SHALL appear for every joined user, including the sender's other tabs and devices,
without a refresh. Each message SHALL appear exactly once per tab, in the order it was sent.

#### Scenario: Others see a message live

- **GIVEN** `dj` and `sam` are joined
- **WHEN** `dj` sends `hello`
- **THEN** `sam` sees `hello` from `dj` without a refresh

#### Scenario: Sender's other tabs see it

- **GIVEN** `dj` is joined in two tabs
- **WHEN** `dj` sends a message in one tab
- **THEN** it appears once in each tab

#### Scenario: Message arrives while history is loading

- **GIVEN** a user has just joined and their recent messages have not loaded yet
- **WHEN** someone sends a message at that moment
- **THEN** once the recent messages load, the message appears once, in its correct place

### Requirement: Only joined users receive messages

Messages and history SHALL be available only to joined users. Visitors in the lobby SHALL NOT receive
messages, and a connection that has not joined SHALL NOT be able to read history or send.

#### Scenario: Lobby visitors don't receive messages

- **GIVEN** a visitor is in the lobby
- **WHEN** a joined user sends a message
- **THEN** the visitor does not receive it

#### Scenario: Unjoined connection is refused

- **WHEN** a connection that has not joined requests history or sends a message
- **THEN** the server refuses it and nothing is stored or broadcast

#### Scenario: Logout stops delivery

- **GIVEN** a user is joined
- **WHEN** they log out
- **THEN** they stop receiving new messages

### Requirement: Sending while disconnected

While the connection is down, the room SHALL show that it is reconnecting and SHALL NOT send
messages; the composer's text SHALL be kept while the room is shown. A send that gets no response
SHALL tell the user it may not have been sent, keeping the text so they can retry. A message SHALL
NOT be sent automatically later.

#### Scenario: Reconnecting

- **GIVEN** a joined user has typed a draft
- **WHEN** their connection drops
- **THEN** the room shows it is reconnecting, sending is disabled, and the draft is kept

#### Scenario: Send times out

- **GIVEN** a joined user sends a message
- **WHEN** the server does not respond in time
- **THEN** they are told the message may not have been sent and the text stays in the composer

#### Scenario: Timed-out send turns out to be stored

- **GIVEN** a joined user's send timed out and the text is still in the composer
- **WHEN** that message arrives from the server after all
- **THEN** it appears once, and the composer clears and the error disappears

#### Scenario: Nothing is sent later

- **GIVEN** a send was attempted while disconnected
- **WHEN** the connection is re-established
- **THEN** that message is not sent automatically
