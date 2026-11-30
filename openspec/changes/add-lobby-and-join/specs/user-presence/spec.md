# Spec Delta

## Purpose

Shows everyone who has ever joined and who is online right now, with online status derived from live
connections and kept up to date for every viewer without a refresh.

## ADDED Requirements

### Requirement: User list on load

On load, before joining, the app SHALL show every user who has ever joined, each with their current
online or offline status. The list SHALL also be shown after joining.

#### Scenario: Visitor sees the user list

- **GIVEN** users `dj` (connected) and `sam` (not connected) exist
- **WHEN** a visitor opens the app
- **THEN** they see `dj` as online and `sam` as offline without joining

#### Scenario: No users yet

- **WHEN** a visitor opens the app and no user has ever joined
- **THEN** they see an empty user list and the join form

### Requirement: Online status reflects live connections

A user SHALL be shown as online while at least one browser tab or device is connected and joined as
that user, and as offline otherwise. Online status SHALL NOT be persisted; after a server restart it
SHALL be rebuilt from the connections that rejoin.

#### Scenario: Multiple tabs, one closed

- **GIVEN** `dj` is joined in two tabs
- **WHEN** one tab is closed
- **THEN** `dj` remains online

#### Scenario: Last connection closed

- **GIVEN** `dj` is joined in one tab
- **WHEN** that tab is closed
- **THEN** `dj` is shown as offline

#### Scenario: Unclean disconnect

- **GIVEN** `dj` is joined
- **WHEN** their device loses network or sleeps without closing the connection
- **THEN** `dj` is shown as offline within one minute

#### Scenario: Refresh does not flicker offline for others

- **GIVEN** `dj` is joined in two tabs
- **WHEN** one tab is refreshed
- **THEN** other viewers continue to see `dj` as online

#### Scenario: Server restart

- **GIVEN** `dj` was online and `sam` was offline
- **WHEN** the server restarts and `dj`'s browser reconnects
- **THEN** `dj` is shown as online and `sam` as offline

### Requirement: Live updates

Changes to the user list SHALL reach every connected viewer, joined or not, without a refresh: a new
user appearing, a user coming online, and a user going offline.

#### Scenario: New user appears

- **GIVEN** a visitor is viewing the lobby
- **WHEN** someone joins as a new user `sam`
- **THEN** `sam` appears in the visitor's list as online without a refresh

#### Scenario: User comes online

- **GIVEN** offline user `dj` is shown in another viewer's list
- **WHEN** `dj` joins
- **THEN** that viewer sees `dj` change to online without a refresh

#### Scenario: User goes offline

- **GIVEN** `dj` is online in one tab only
- **WHEN** `dj` logs out or closes the tab
- **THEN** every other viewer sees `dj` change to offline without a refresh
