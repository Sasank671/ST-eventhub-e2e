DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS events;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(50)  NOT NULL,
  email         VARCHAR(255) NOT NULL,
  password_hash TEXT         NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'attendee',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- BUG-03: emails are unique regardless of letter case.
CREATE UNIQUE INDEX users_email_lower_idx ON users (lower(email));

CREATE TABLE events (
  id           SERIAL PRIMARY KEY,
  organizer_id INTEGER      NOT NULL REFERENCES users(id),
  title        VARCHAR(100) NOT NULL,
  description  TEXT         NOT NULL DEFAULT '',
  venue        VARCHAR(100) NOT NULL,
  category     VARCHAR(20)  NOT NULL,
  starts_at    TIMESTAMPTZ  NOT NULL,
  capacity     INTEGER      NOT NULL,
  seats_booked INTEGER      NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ  -- BUG-07: soft delete keeps bookings visible as cancelled
);

CREATE TABLE bookings (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER     NOT NULL REFERENCES users(id),
  event_id   INTEGER     NOT NULL REFERENCES events(id),
  quantity   INTEGER     NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'confirmed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
