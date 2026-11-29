# EventHub — functional requirements (test basis)

EventHub is a campus event-booking web app. Organizers publish events; attendees book
tickets. The requirement IDs below are referenced by every test case.

## Accounts and sessions

| ID | Requirement |
|----|-------------|
| R1 | A visitor can register with name (2–50 chars, not blank), email (valid format, unique, case-insensitive), password (8–64 chars with at least one letter and one digit), matching confirmation, and a role of `attendee` or `organizer`. Registration logs the user in. |
| R2 | A registered user can log in with email and password. Wrong credentials give the single message "Invalid email or password". |
| R3 | The session is a signed JWT (2 h expiry) kept in `localStorage`. It survives a page reload; logout removes it. When the API rejects a token (expired, tampered), the client clears the session and sends the user to the login page with a "session expired" notice. |
| R4 | Pages `/events/new`, `/events/:id/edit` and `/bookings` require login; an anonymous visitor is redirected to `/login` and returned to the page after logging in. |

## Events

| ID | Requirement |
|----|-------------|
| R5 | Anyone can list upcoming events (soonest first, searchable by title) and open an event's page, which shows the seats left. |
| R6 | An organizer can create an event: title 3–100 chars, description up to 1000 chars, venue 2–100 chars, a start time in the future, capacity an integer 1–500, category one of Tech, Cultural, Sports, Workshop. |
| R7 | Only the organizer who created an event can edit or delete it. Edits follow R6, and capacity cannot drop below the seats already booked. |
| R8 | Deleting an event removes it from the listing and cancels its bookings. |

## Bookings

| ID | Requirement |
|----|-------------|
| R9 | A logged-in attendee can book 1–4 tickets for an upcoming event when enough seats remain. One active booking per attendee per event. Organizers cannot book. |
| R10 | An attendee sees their bookings on `/bookings` and can cancel one; cancelling returns the seats. |
| R11 | Seats are never oversold: booked seats ≤ capacity at all times, including under concurrent requests. |

## Robustness

| ID | Requirement |
|----|-------------|
| R12 | On a network failure or server error the UI shows a visible error, keeps what the user typed, re-enables the submit button, and creates no duplicate records. |
| R13 | Forms show inline validation messages before anything is sent to the server. |
| R14 | The server enforces every validation and authorization rule on its own, so a client that skips the UI (bypass) cannot store invalid data or act without permission. Invalid input gets HTTP 400, missing/invalid token 401, wrong role or owner 403, conflicts 409 — never a 500. |
