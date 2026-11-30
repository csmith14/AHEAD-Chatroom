# user-identity Specification

## Purpose

Lets a visitor become a named user of the chat without authentication: join or rejoin by name,
stay joined across refreshes, and log out.

## Requirements

### Requirement: Name format

A name SHALL be accepted only if, after removing leading and trailing whitespace, it is 1 to 32
characters long and contains only ASCII letters, digits, hyphens (`-`) and underscores (`_`). The
same rules SHALL be enforced by the client before sending and by the server on receipt.

#### Scenario: Valid name

- **WHEN** a visitor submits `Dj_Mix-2`
- **THEN** the name is accepted

#### Scenario: Surrounding whitespace is ignored

- **WHEN** a visitor submits `" DJ "`
- **THEN** the name is accepted as `DJ`

#### Scenario: Disallowed characters

- **WHEN** a visitor submits `d j` or `dj!`
- **THEN** the join is rejected with a message stating that only letters, digits, `-` and `_` are allowed

#### Scenario: Empty or whitespace-only name

- **WHEN** a visitor submits an empty or whitespace-only name
- **THEN** the join is rejected with a message stating that a name is required

#### Scenario: Name too long

- **WHEN** a visitor submits a 33-character name
- **THEN** the join is rejected with a message stating the 32-character limit

#### Scenario: Server rejects an invalid name sent directly

- **WHEN** a client bypasses the form and sends an invalid name to the server
- **THEN** the server rejects the join and no user is created

### Requirement: Join creates or rejoins a user

When a valid name is submitted, the system SHALL create a new user if no user has that name ignoring
case, and otherwise SHALL join the visitor as the existing user. A new user's display name SHALL be
the name as first entered (after trimming). Users SHALL be persisted and survive server restarts.

#### Scenario: New name creates a user

- **WHEN** a visitor joins as `dj` and no user named `dj` in any case exists
- **THEN** a user displayed as `dj` is created and the visitor is joined as that user

#### Scenario: Existing name rejoins regardless of case

- **GIVEN** a user displayed as `dj` exists
- **WHEN** a visitor joins as `DJ`
- **THEN** the visitor is joined as the existing user, still displayed as `dj`, and no new user is created

#### Scenario: Simultaneous joins with the same name

- **WHEN** two visitors join as `dj` and `DJ` at the same moment and no such user exists
- **THEN** exactly one user is created and both visitors are joined as that user

#### Scenario: Users survive a restart

- **GIVEN** a user `dj` has joined
- **WHEN** the server restarts
- **THEN** `dj` still appears in the user list

### Requirement: Remembered session

After a successful join, the browser SHALL remember the joined name. Whenever the app loads or its
connection to the server is re-established, it SHALL automatically rejoin with the remembered name.
The remembered name SHALL be forgotten only when the server rejects it as invalid, not when the
rejoin fails for another reason. Every open tab of the browser SHALL follow changes to the remembered
name made in another tab.

#### Scenario: Refresh rejoins

- **GIVEN** a visitor has joined as `dj`
- **WHEN** they refresh the page
- **THEN** they are rejoined as `dj` without entering the name again

#### Scenario: Server restart rejoins

- **GIVEN** a visitor has joined as `dj`
- **WHEN** the server restarts and the connection is re-established
- **THEN** they are rejoined as `dj` without any action on their part

#### Scenario: New tab rejoins

- **GIVEN** a visitor has joined as `dj`
- **WHEN** they open the app in another tab of the same browser
- **THEN** the new tab is joined as `dj`

#### Scenario: Joining as another name in one tab switches every tab

- **GIVEN** a visitor is joined as `dj` in two tabs of the same browser
- **WHEN** they log out and join as `sam` in one tab
- **THEN** the other tab is also joined as `sam`

#### Scenario: Temporary server failure keeps the session

- **GIVEN** a visitor has joined as `dj`
- **WHEN** an automatic rejoin fails because of a server error or timeout
- **THEN** the name stays remembered and the next reconnect rejoins as `dj`

#### Scenario: Remembered name no longer valid

- **GIVEN** the browser remembers a name that the server now rejects as invalid
- **WHEN** the app connects
- **THEN** the name is forgotten and the lobby is shown

### Requirement: Logout

A joined user SHALL be able to log out. Logging out SHALL forget the remembered name and return every
tab of that browser to the lobby. It SHALL NOT affect sessions in other browsers or devices.

#### Scenario: Logout returns to the lobby

- **GIVEN** a visitor is joined as `dj` in one tab
- **WHEN** they log out
- **THEN** the tab shows the lobby and a refresh does not rejoin

#### Scenario: Logout applies to all tabs of the browser

- **GIVEN** a visitor is joined as `dj` in two tabs of the same browser
- **WHEN** they log out in one tab
- **THEN** both tabs show the lobby

#### Scenario: Other devices stay joined

- **GIVEN** `dj` is joined on a laptop and a phone
- **WHEN** they log out on the laptop
- **THEN** the phone stays joined and `dj` remains online
