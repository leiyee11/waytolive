CREATE TABLE bookings_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('Online', 'In-person')),
  service TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  price_cents INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'deposit_paid', 'paid')),
  paid_at TEXT,
  starts_at_ms INTEGER NOT NULL,
  ends_at_ms INTEGER NOT NULL,
  calendar_event_id TEXT,
  calendar_sync_status TEXT NOT NULL DEFAULT 'not_connected',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  country TEXT NOT NULL DEFAULT 'Thailand',
  currency TEXT NOT NULL DEFAULT 'USD',
  participant_count INTEGER NOT NULL DEFAULT 1
);

INSERT INTO bookings_new (
  id, name, email, date, time, format, service, note, status, price_cents,
  payment_status, paid_at, starts_at_ms, ends_at_ms, calendar_event_id,
  calendar_sync_status, created_at, country, currency, participant_count
)
SELECT
  id, name, email, date, time, format, service, note, status, price_cents,
  payment_status, paid_at, starts_at_ms, ends_at_ms, calendar_event_id,
  calendar_sync_status, created_at, country, currency, participant_count
FROM bookings;

DROP TABLE bookings;
ALTER TABLE bookings_new RENAME TO bookings;

CREATE UNIQUE INDEX IF NOT EXISTS unique_active_booking_slot
  ON bookings(date, time) WHERE status IN ('pending', 'confirmed');
CREATE INDEX IF NOT EXISTS booking_date_time_idx ON bookings(date, time);
CREATE INDEX IF NOT EXISTS booking_payment_idx ON bookings(payment_status, paid_at);
CREATE INDEX IF NOT EXISTS booking_overlap_idx ON bookings(date, status, starts_at_ms, ends_at_ms);
