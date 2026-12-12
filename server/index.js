import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);

function loadDotEnv() {
  const file = path.join(ROOT, '.env');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]]) continue;
    const value = match[2].replace(/^(['"])(.*)\1$/, '$2');
    process.env[match[1]] = value;
  }
}
loadDotEnv();
process.umask(0o077);

const PORT = Number(process.env.API_PORT || 3001);
const TZ = process.env.BUSINESS_TIME_ZONE || 'Asia/Bangkok';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || `http://127.0.0.1:${PORT}/api/admin/google/callback`;
const GOOGLE_CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || 'primary';
const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const BOOKING_FROM_EMAIL = process.env.BOOKING_FROM_EMAIL || '';
const BOOKING_NOTIFICATION_EMAIL = process.env.BOOKING_NOTIFICATION_EMAIL || 'may.wytu@gmail.com';
const SESSION_COOKIE = 'waytolive_admin';
const sessions = new Map();
const oauthStates = new Map();
const loginAttempts = new Map();
const services = {
  'One-to-one counselling': 60,
  'Breathwork + meditation (private)': 90,
  'Breathwork + meditation (group, up to 5 people)': 90,
  'The first conversation': 20,
};
function pricingFor(country, service, format) {
  const onlineOnly = country === 'Myanmar' || service === 'The first conversation';
  if (!['Thailand', 'Myanmar'].includes(country) || !Object.hasOwn(services, service) || !['Online', 'In-person'].includes(format) || (onlineOnly && format !== 'Online')) return null;
  if (country === 'Myanmar' && service === 'One-to-one counselling') return { priceCents: 3000000, currency: 'MMK' };
  const rates = {
    'One-to-one counselling': { Online: 30000, 'In-person': 50000 },
    'Breathwork + meditation (private)': { Online: 50000, 'In-person': 70000 },
    'Breathwork + meditation (group, up to 5 people)': { Online: 100000, 'In-person': 150000 },
    'The first conversation': { Online: 0 },
  };
  return { priceCents: rates[service][format], currency: 'THB' };
}
const weeklySlots = {
  0: [],
  1: ['09:00', '11:00', '14:00', '16:00'],
  2: ['10:00', '13:00', '15:30'],
  3: ['09:00', '12:00', '16:00'],
  4: ['10:30', '14:00', '17:00'],
  5: ['09:00', '11:00', '14:30'],
  6: ['09:00', '11:30', '13:00'],
};

const dataDir = path.join(ROOT, 'data');
mkdirSync(dataDir, { recursive: true });
const dbFile = process.env.DATABASE_PATH ? path.resolve(process.env.DATABASE_PATH) : path.join(dataDir, 'waytolive.sqlite');
mkdirSync(path.dirname(dbFile), { recursive: true });
const db = new DatabaseSync(dbFile);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    format TEXT NOT NULL CHECK(format IN ('Online','In-person')),
    service TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','completed','cancelled')),
    price_cents INTEGER NOT NULL DEFAULT 0,
    country TEXT NOT NULL DEFAULT 'Thailand',
    currency TEXT NOT NULL DEFAULT 'USD',
    participant_count INTEGER NOT NULL DEFAULT 1,
    payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','deposit_paid','paid')),
    paid_at TEXT,
    calendar_event_id TEXT,
    calendar_sync_status TEXT NOT NULL DEFAULT 'not_connected',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE UNIQUE INDEX IF NOT EXISTS unique_active_booking_slot
    ON bookings(date,time) WHERE status IN ('pending','confirmed');
  CREATE INDEX IF NOT EXISTS booking_date_idx ON bookings(date,time);
  CREATE INDEX IF NOT EXISTS booking_paid_idx ON bookings(payment_status,paid_at);
  CREATE TABLE IF NOT EXISTS availability (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    UNIQUE(date,time)
  );
  CREATE INDEX IF NOT EXISTS availability_date_idx ON availability(date,enabled,time);
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    is_published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS google_tokens (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    access_token TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    scope TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS booking_notifications (
    booking_id INTEGER PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sent_at TEXT,
    last_error TEXT
  );
  CREATE TABLE IF NOT EXISTS booking_lookup_codes (
    email TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    requested_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS booking_lookup_codes_expiry_idx
    ON booking_lookup_codes(expires_at);
`);
const bookingColumns = new Set(db.prepare('PRAGMA table_info(bookings)').all().map((column) => column.name));
if (!bookingColumns.has('country')) db.exec("ALTER TABLE bookings ADD COLUMN country TEXT NOT NULL DEFAULT 'Thailand'");
if (!bookingColumns.has('currency')) db.exec("ALTER TABLE bookings ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD'");
if (!bookingColumns.has('participant_count')) db.exec('ALTER TABLE bookings ADD COLUMN participant_count INTEGER NOT NULL DEFAULT 1');

function ensureDepositPaymentStatusConstraint() {
  const tableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='bookings'").get()?.sql || '';
  if (!tableSql || tableSql.includes("'deposit_paid'")) return;
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE bookings_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        date TEXT NOT NULL,
        time TEXT NOT NULL,
        format TEXT NOT NULL CHECK(format IN ('Online','In-person')),
        service TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','completed','cancelled')),
        price_cents INTEGER NOT NULL DEFAULT 0,
        country TEXT NOT NULL DEFAULT 'Thailand',
        currency TEXT NOT NULL DEFAULT 'USD',
        participant_count INTEGER NOT NULL DEFAULT 1,
        payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','deposit_paid','paid')),
        paid_at TEXT,
        calendar_event_id TEXT,
        calendar_sync_status TEXT NOT NULL DEFAULT 'not_connected',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO bookings_new (
        id, name, email, date, time, format, service, note, status, price_cents,
        country, currency, participant_count, payment_status, paid_at,
        calendar_event_id, calendar_sync_status, created_at
      )
      SELECT
        id, name, email, date, time, format, service, note, status, price_cents,
        country, currency, participant_count, payment_status, paid_at,
        calendar_event_id, calendar_sync_status, created_at
      FROM bookings;
      DROP TABLE bookings;
      ALTER TABLE bookings_new RENAME TO bookings;
      CREATE UNIQUE INDEX IF NOT EXISTS unique_active_booking_slot
        ON bookings(date,time) WHERE status IN ('pending','confirmed');
      CREATE INDEX IF NOT EXISTS booking_date_idx ON bookings(date,time);
      CREATE INDEX IF NOT EXISTS booking_paid_idx ON bookings(payment_status,paid_at);
      COMMIT;
    `);
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}
ensureDepositPaymentStatusConstraint();
db.exec("UPDATE bookings SET email='' WHERE email LIKE '%@messenger.waytolive.local'");
db.exec("UPDATE bookings SET name='Guest' WHERE name LIKE 'Messenger Client%'");

function todayLocalISO() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function seedAvailability() {
  if (db.prepare("SELECT value FROM settings WHERE key='availability_seeded'").get()) return;
  const count = db.prepare('SELECT COUNT(*) AS count FROM availability').get().count;
  if (count === 0) {
  const insert = db.prepare('INSERT OR IGNORE INTO availability(date,time,enabled) VALUES(?,?,1)');
  const start = new Date(`${todayLocalISO()}T12:00:00+07:00`);
  for (let offset = 0; offset < 120; offset += 1) {
    const day = new Date(start.getTime() + offset * 86400000);
    const date = day.toISOString().slice(0, 10);
    for (const time of weeklySlots[day.getUTCDay()] || []) insert.run(date, time);
  }
  }
  db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('availability_seeded','yes')").run();
}
seedAvailability();

function passHash(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
function verifyPass(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

let adminPasswordHash = db.prepare("SELECT value FROM settings WHERE key='admin_password_hash'").get()?.value;
if (process.env.ADMIN_PASSWORD) {
  adminPasswordHash = passHash(process.env.ADMIN_PASSWORD);
  db.prepare("INSERT INTO settings(key,value) VALUES('admin_password_hash',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(adminPasswordHash);
} else if (!adminPasswordHash) {
  const firstPassword = randomBytes(18).toString('base64url');
  adminPasswordHash = passHash(firstPassword);
  db.prepare("INSERT INTO settings(key,value) VALUES('admin_password_hash',?)").run(adminPasswordHash);
  console.log(`\nWay to Live dashboard first-run password: ${firstPassword}\nSet ADMIN_PASSWORD in .env to choose a persistent password.\n`);
}

const timeSlots = Object.values(weeklySlots).flat().filter((value, index, all) => all.indexOf(value) === index).sort();

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body === null ? '' : JSON.stringify(body));
}
function fail(res, status, message) { send(res, status, { error: message }); }
function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
    const i = part.indexOf('='); return [decodeURIComponent(part.slice(0, i)), decodeURIComponent(part.slice(i + 1))];
  }));
}
function currentSession(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  const session = token ? sessions.get(token) : null;
  if (!session || session.expiresAt < Date.now()) { if (token) sessions.delete(token); return null; }
  return { token, ...session };
}
async function bodyJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 100_000) throw new Error('Request body is too large.');
  }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw new Error('Invalid JSON request.'); }
}
function safeDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function monthRange(value) {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  const start = `${value}-01`;
  const next = new Date(`${start}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { start, end: next.toISOString().slice(0, 10) };
}
function safeTime(value) {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [hour, minute] = value.split(':').map(Number);
  return hour < 24 && minute < 60;
}
function labelTime(time) {
  const [hourText, minute] = time.split(':');
  const hour = Number(hourText);
  return `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`;
}
function addMinutes(date, time, minutes) {
  // Convert a wall-clock time in BUSINESS_TIME_ZONE to an instant. Iterating
  // the offset handles zones other than Bangkok without depending on host TZ.
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const wallClock = Date.UTC(year, month - 1, day, hour, minute);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  let instant = wallClock;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(({ type, value }) => [type, value]));
    const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    instant += wallClock - represented;
  }
  const start = new Date(instant);
  return new Date(start.getTime() + minutes * 60000);
}
function durationFor(service) {
  return services[service] || 60;
}
function googleReady() { return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET); }
function googleTokenRow() { return db.prepare('SELECT * FROM google_tokens WHERE id=1').get(); }

async function getGoogleAccessToken() {
  let row = googleTokenRow();
  if (!row) return null;
  if (!googleReady()) throw new Error('Google Calendar OAuth credentials are not configured.');
  if (row.expires_at > Date.now() + 60_000) return row.access_token;
  const params = new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, refresh_token: row.refresh_token, grant_type: 'refresh_token' });
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error(result.error_description || 'Could not refresh Google Calendar access.');
  db.prepare("UPDATE google_tokens SET access_token=?, expires_at=?, updated_at=CURRENT_TIMESTAMP WHERE id=1").run(result.access_token, Date.now() + result.expires_in * 1000);
  return result.access_token;
}

async function calendarRequest(method, endpoint, accessToken, payload) {
  const response = await fetch(endpoint, { method, headers: { Authorization: `Bearer ${accessToken}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) }, ...(payload ? { body: JSON.stringify(payload) } : {}) });
  const result = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error?.message || `Google Calendar returned ${response.status}.`);
  return result;
}

async function busyIntervals(date) {
  const token = await getGoogleAccessToken();
  if (!token) return null;
  const start = new Date(`${date}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 86400000);
  const result = await calendarRequest('POST', 'https://www.googleapis.com/calendar/v3/freeBusy', token, {
    timeMin: start.toISOString(), timeMax: end.toISOString(), timeZone: TZ,
    items: [{ id: GOOGLE_CALENDAR_ID }],
  });
  return result.calendars?.[GOOGLE_CALENDAR_ID]?.busy || [];
}
async function busyIntervalsRange(startDate, endDate) {
  const token = await getGoogleAccessToken();
  if (!token) return null;
  const start = addMinutes(startDate, '00:00', 0);
  const end = addMinutes(endDate, '00:00', 0);
  const result = await calendarRequest('POST', 'https://www.googleapis.com/calendar/v3/freeBusy', token, {
    timeMin: start.toISOString(), timeMax: end.toISOString(), timeZone: TZ,
    items: [{ id: GOOGLE_CALENDAR_ID }],
  });
  return result.calendars?.[GOOGLE_CALENDAR_ID]?.busy || [];
}

function slotOverlapsBusy(date, time, service, busy) {
  const start = addMinutes(date, time, 0).getTime();
  const end = addMinutes(date, time, durationFor(service)).getTime();
  return busy.some((range) => new Date(range.start).getTime() < end && new Date(range.end).getTime() > start);
}

function bookingOverlaps(date, time, service, excludeId = null) {
  const start = addMinutes(date, time, 0).getTime();
  const end = addMinutes(date, time, durationFor(service)).getTime();
  const existing = db.prepare(`SELECT id,date,time,service FROM bookings
    WHERE date=? AND status IN ('pending','confirmed')${excludeId ? ' AND id<>?' : ''}`)
    .all(...(excludeId ? [date, excludeId] : [date]));
  return existing.some((booking) => {
    const otherStart = addMinutes(booking.date, booking.time, 0).getTime();
    const otherEnd = addMinutes(booking.date, booking.time, durationFor(booking.service)).getTime();
    return otherStart < end && otherEnd > start;
  });
}

async function addCalendarHold(booking) {
  const token = await getGoogleAccessToken();
  if (!token) return null;
  const end = addMinutes(booking.date, booking.time, durationFor(booking.service));
  const confirmed = booking.status === 'confirmed' || booking.status === 'completed';
  const payload = {
    summary: confirmed ? 'Way to Live · Session' : 'Way to Live · Session request',
    description: confirmed
      ? `Confirmed ${booking.format.toLowerCase()} session. Review in the Way to Live dashboard.`
      : `Pending ${booking.format.toLowerCase()} session request. Review in the Way to Live dashboard.`,
    start: { dateTime: `${booking.date}T${booking.time}:00+07:00`, timeZone: TZ },
    end: { dateTime: end.toISOString(), timeZone: TZ },
    transparency: 'opaque',
  };
  const result = await calendarRequest('POST', `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events`, token, payload);
  return result.id;
}

async function updateCalendarHold(booking) {
  if (!booking.calendar_event_id) return;
  const token = await getGoogleAccessToken();
  if (!token) return;
  const endpoint = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events/${encodeURIComponent(booking.calendar_event_id)}`;
  if (booking.status === 'cancelled') {
    await calendarRequest('DELETE', endpoint, token);
    db.prepare("UPDATE bookings SET calendar_event_id=NULL, calendar_sync_status='cancelled' WHERE id=?").run(booking.id);
  } else {
    await calendarRequest('PATCH', endpoint, token, { summary: booking.status === 'confirmed' || booking.status === 'completed' ? 'Way to Live · Session' : 'Way to Live · Session request' });
    db.prepare("UPDATE bookings SET calendar_sync_status='synced' WHERE id=?").run(booking.id);
  }
}

const SERVICE_SLUGS = {
  'one-to-one-counselling': 'One-to-one counselling',
  'breathwork-private': 'Breathwork + meditation (private)',
  'breathwork-group': 'Breathwork + meditation (group, up to 5 people)',
  'first-conversation': 'The first conversation',
};
function resolveServiceName(serviceInput, serviceIdInput) {
  if (typeof serviceInput === 'string' && Object.hasOwn(services, serviceInput)) return serviceInput;
  if (typeof serviceInput === 'string' && Object.hasOwn(SERVICE_SLUGS, serviceInput)) return SERVICE_SLUGS[serviceInput];
  if (typeof serviceIdInput === 'string' && Object.hasOwn(SERVICE_SLUGS, serviceIdInput)) return SERVICE_SLUGS[serviceIdInput];
  return null;
}
function extractSyncToken(req) {
  const auth = String(req.headers.authorization || '').trim();
  if (/^Bearer\s+/i.test(auth)) return auth.replace(/^Bearer\s+/i, '').trim();
  return String(req.headers['x-messenger-sync-secret'] || '').trim();
}
function secretsMatchConstantTime(submitted, configured) {
  if (!submitted || !configured) return false;
  const hashA = createHash('sha256').update(submitted).digest();
  const hashB = createHash('sha256').update(configured).digest();
  return timingSafeEqual(hashA, hashB);
}
function isAuthorizedMessengerSync(req) {
  if (currentSession(req)) return true;
  const token = extractSyncToken(req);
  if (!token) return false;
  const syncSecret = String(process.env.MESSENGER_SYNC_SECRET || '').trim();
  if (syncSecret && secretsMatchConstantTime(token, syncSecret)) return true;
  return verifyPass(token, adminPasswordHash);
}
function ensureAdmin(req, res) {
  if (currentSession(req)) return true;
  fail(res, 401, 'Please sign in to the dashboard.');
  return false;
}
function parseMonth(month) {
  if (!/^\d{4}-\d{2}$/.test(month || '')) return null;
  const start = `${month}-01`;
  const next = new Date(`${start}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { start, end: next.toISOString().slice(0, 10) };
}
function bookingDto(row) {
  return { ...row, price: row.price_cents / 100, amount: row.price_cents / 100 };
}
function normalizedEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null;
}
function lookupCodeHash(code) {
  return createHash('sha256').update(code).digest('hex');
}
function verifyLookupCode(code, storedHash) {
  const expected = Buffer.from(String(storedHash || ''), 'hex');
  const candidate = Buffer.from(lookupCodeHash(code), 'hex');
  return expected.length === candidate.length && timingSafeEqual(candidate, expected);
}
function bookingLookupDto(row) {
  return {
    date: row.date,
    time: row.time,
    service: row.service,
    format: row.format,
    status: row.status,
    paymentStatus: row.payment_status,
  };
}
function eventDto(row) { return row; }

const notificationInFlight = new Set();
async function sendBookingNotification(bookingId) {
  if (!RESEND_API_KEY || !BOOKING_FROM_EMAIL || notificationInFlight.has(bookingId)) return;
  const notification = db.prepare(`SELECT n.attempts,b.* FROM booking_notifications n
    JOIN bookings b ON b.id=n.booking_id WHERE n.booking_id=? AND n.sent_at IS NULL`).get(bookingId);
  if (!notification) return;
  notificationInFlight.add(bookingId);
  try {
    const dateLabel = new Intl.DateTimeFormat('en', { dateStyle: 'full', timeZone: TZ }).format(addMinutes(notification.date, notification.time, 0));
    const timeLabel = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(addMinutes(notification.date, notification.time, 0));
    const text = [
      'A new Way to Live session request was received.', '',
      `Client: ${notification.name}`,
      `Email: ${notification.email && !notification.email.endsWith('@messenger.waytolive.local') ? notification.email : 'Booked via Messenger'}`,
      `Session: ${notification.service}`,
      `Date: ${dateLabel}`,
      `Time: ${timeLabel} (${TZ})`,
      `Format: ${notification.format}`,
      `Country: ${notification.country}`,
      `Participants: ${notification.participant_count}`,
      `Price: ${notification.price_cents / 100} ${notification.currency}`,
      `Booking ID: ${bookingId}`,
      '', 'Open the Way to Live dashboard to review the request and the client note.',
    ].join('\n');
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: BOOKING_FROM_EMAIL, to: [BOOKING_NOTIFICATION_EMAIL], subject: `New session request: ${notification.name}`, text }),
      signal: AbortSignal.timeout(12_000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || result.name || `Email provider returned ${response.status}.`);
    db.prepare('UPDATE booking_notifications SET sent_at=CURRENT_TIMESTAMP,last_error=NULL WHERE booking_id=?').run(bookingId);
  } catch (error) {
    const attempts = notification.attempts + 1;
    const delayMinutes = Math.min(60, 2 ** Math.min(attempts, 6));
    db.prepare(`UPDATE booking_notifications SET attempts=?,next_attempt_at=datetime('now',?),last_error=? WHERE booking_id=?`)
      .run(attempts, `+${delayMinutes} minutes`, String(error.message).slice(0, 500), bookingId);
    console.error(`Booking email notification failed for booking ${bookingId}; retrying in ${delayMinutes} minutes:`, error.message);
  } finally {
    notificationInFlight.delete(bookingId);
  }
}

async function dispatchBookingNotifications() {
  if (!RESEND_API_KEY || !BOOKING_FROM_EMAIL) return;
  const pending = db.prepare(`SELECT booking_id FROM booking_notifications
    WHERE sent_at IS NULL AND next_attempt_at<=CURRENT_TIMESTAMP ORDER BY booking_id LIMIT 20`).all();
  for (const { booking_id: bookingId } of pending) await sendBookingNotification(bookingId);
}
async function sendBookingLookupCode(email, code) {
  if (!RESEND_API_KEY || !BOOKING_FROM_EMAIL) return;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: BOOKING_FROM_EMAIL,
      to: [email],
      subject: 'Your Way to Live booking lookup code',
      text: `Your booking lookup code is ${code}. It expires in 10 minutes.`,
    }),
    signal: AbortSignal.timeout(12_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || result.name || `Email provider returned ${response.status}.`);
}

const notificationTimer = setInterval(() => {
  dispatchBookingNotifications().catch((error) => console.error('Booking notification queue error:', error.message));
}, 60_000);
notificationTimer.unref();
dispatchBookingNotifications().catch((error) => console.error('Booking notification queue error:', error.message));

async function route(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/api/health') return send(res, 200, { ok: true });

  if (req.method === 'GET' && pathname === '/api/availability') {
    const date = url.searchParams.get('date');
    const month = url.searchParams.get('month');
    if (month) {
      const range = monthRange(month);
      const service = url.searchParams.get('service') || 'One-to-one counselling';
      const country = url.searchParams.get('country') || 'Thailand';
      if (!range || !Object.hasOwn(services, service) || !['Thailand', 'Myanmar'].includes(country)) return fail(res, 400, 'Choose a valid month, session, and country.');
      let busy;
      try { busy = await busyIntervalsRange(range.start, range.end); } catch (error) { return fail(res, 503, error.message); }
      const slots = db.prepare('SELECT date,time FROM availability WHERE date>=? AND date<? AND enabled=1 ORDER BY date,time').all(range.start, range.end);
      const bookings = db.prepare("SELECT date,time,service FROM bookings WHERE date>=? AND date<? AND status IN ('pending','confirmed')").all(range.start, range.end);
      const days = new Map();
      for (const slot of slots) {
        const start = addMinutes(slot.date, slot.time, 0).getTime();
        const end = addMinutes(slot.date, slot.time, durationFor(service)).getTime();
        const overlapsBooking = bookings.some((booking) => {
          const bookingStart = addMinutes(booking.date, booking.time, 0).getTime();
          const bookingEnd = addMinutes(booking.date, booking.time, durationFor(booking.service)).getTime();
          return bookingStart < end && bookingEnd > start;
        });
        const overlapsCalendar = busy && busy.some((rangeBusy) => new Date(rangeBusy.start).getTime() < end && new Date(rangeBusy.end).getTime() > start);
        if (!overlapsBooking && !overlapsCalendar) {
          if (!days.has(slot.date)) days.set(slot.date, []);
          days.get(slot.date).push({ value: slot.time, label: labelTime(slot.time) });
        }
      }
      return send(res, 200, { month, days: [...days].map(([availableDate, available]) => ({ date: availableDate, slots: available })), googleConnected: Boolean(googleTokenRow()) });
    }
    if (!safeDate(date)) return fail(res, 400, 'Choose a valid date.');
    const service = url.searchParams.get('service') || 'One-to-one counselling';
    if (!Object.hasOwn(services, service)) return fail(res, 400, 'Choose a valid session.');
    let busy;
    try { busy = await busyIntervals(date); } catch (error) { return fail(res, 503, error.message); }
    const rows = db.prepare('SELECT time FROM availability WHERE date=? AND enabled=1 ORDER BY time').all(date);
    const slots = rows.filter((row) => !bookingOverlaps(date, row.time, service)
      && (!busy || !slotOverlapsBusy(date, row.time, service, busy)))
      .map((row) => ({ value: row.time, label: labelTime(row.time) }));
    return send(res, 200, { date, slots, googleConnected: Boolean(googleTokenRow()) });
  }

  if (req.method === 'GET' && pathname === '/api/events') {
    const events = db.prepare('SELECT id,title,starts_at,ends_at,location,description FROM events WHERE is_published=1 AND starts_at>=? ORDER BY starts_at LIMIT 30').all(new Date().toISOString());
    return send(res, 200, events.map(eventDto));
  }

  if (req.method === 'POST' && pathname === '/api/bookings/lookup-code') {
    let data;
    try { data = await bodyJson(req); } catch (error) { return fail(res, 400, error.message); }
    const email = normalizedEmail(data?.email);
    if (!email) return fail(res, 400, 'Enter a valid email address.');
    const now = Date.now();
    db.prepare('DELETE FROM booking_lookup_codes WHERE expires_at<=?').run(now);
    const existing = db.prepare('SELECT requested_at FROM booking_lookup_codes WHERE email=?').get(email);
    if (!existing || existing.requested_at <= now - 60_000) {
      const code = String(randomInt(100_000, 1_000_000));
      db.prepare(`INSERT INTO booking_lookup_codes(email,code_hash,expires_at,requested_at) VALUES(?,?,?,?)
        ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash,expires_at=excluded.expires_at,requested_at=excluded.requested_at`)
        .run(email, lookupCodeHash(code), now + 10 * 60_000, now);
      const booking = db.prepare('SELECT id FROM bookings WHERE lower(email)=? LIMIT 1').get(email);
      if (booking) sendBookingLookupCode(email, code).catch((error) => console.error('Booking lookup code email failed:', error.message));
    }
    return send(res, 200, { message: 'If that email has bookings, a verification code has been sent.' });
  }

  if (req.method === 'POST' && pathname === '/api/bookings/lookup') {
    let data;
    try { data = await bodyJson(req); } catch (error) { return fail(res, 400, error.message); }
    const email = normalizedEmail(data?.email);
    const code = String(data?.code || '');
    if (!email || !/^\d{6}$/.test(code)) return fail(res, 400, 'Enter a valid email address and six-digit code.');
    const now = Date.now();
    let bookings;
    try {
      db.exec('BEGIN IMMEDIATE');
      const verification = db.prepare('SELECT code_hash,expires_at FROM booking_lookup_codes WHERE email=?').get(email);
      if (!verification || verification.expires_at <= now || !verifyLookupCode(code, verification.code_hash)) {
        db.exec('ROLLBACK');
        return fail(res, 401, 'The verification code is invalid or expired.');
      }
      db.prepare('DELETE FROM booking_lookup_codes WHERE email=?').run(email);
      bookings = db.prepare(`SELECT date,time,service,format,status,payment_status FROM bookings
        WHERE lower(email)=? ORDER BY date,time`).all(email).map(bookingLookupDto);
      db.exec('COMMIT');
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch {}
      throw error;
    }
    return send(res, 200, { bookings });
  }

  if (req.method === 'POST' && pathname === '/api/bookings') {
    let data;
    try { data = await bodyJson(req); } catch (error) { return fail(res, 400, error.message); }
    const name = String(data.name || '').trim();
    const email = String(data.email || '').trim();
    const format = data.format;
    const service = data.service;
    const country = data.country || 'Thailand';
    const participantCount = Number(data.participantCount || 1);
    const note = String(data.note || '').trim();
    const slots = Array.isArray(data.slots)
      ? data.slots.map(({ date, time }) => ({ date: String(date || ''), time: String(time || '') }))
      : [{ date: String(data.date || ''), time: String(data.time || '') }];
    if (name.length < 2 || name.length > 100) return fail(res, 400, 'Enter a name between 2 and 100 characters.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return fail(res, 400, 'Enter a valid email address.');
    if (!slots.length || slots.length > 20 || slots.some(({ date, time }) => !safeDate(date) || date < todayLocalISO() || !safeTime(time))) return fail(res, 400, 'Choose valid future dates and times.');
    if (new Set(slots.map(({ date, time }) => `${date}T${time}`)).size !== slots.length) return fail(res, 400, 'Choose each time only once.');
    const pricing = pricingFor(country, service, format);
    if (!pricing) return fail(res, 400, 'Choose a valid session, country, and available format.');
    if ((service === 'Breathwork + meditation (group, up to 5 people)' && (!Number.isInteger(participantCount) || participantCount < 3 || participantCount > 5)) || (service !== 'Breathwork + meditation (group, up to 5 people)' && participantCount !== 1)) return fail(res, 400, 'Choose a valid group size.');
    if (slots.some(({ date, time }) => addMinutes(date, time, 0).getTime() <= Date.now())) return fail(res, 400, 'Choose future session times.');
    if (note.length > 3000) return fail(res, 400, 'Please keep your note under 3,000 characters.');
    const busyByDate = new Map();
    const preparedSlots = [];
    for (const slot of slots) {
      const { date, time } = slot;
      const available = db.prepare('SELECT id FROM availability WHERE date=? AND time=? AND enabled=1').get(date, time);
      if (!available) return fail(res, 409, 'That time is not available on this date. Please choose another slot.');
      if (bookingOverlaps(date, time, service)) return fail(res, 409, 'That time overlaps another active booking. Please choose another slot.');
      let busy = busyByDate.get(date);
      if (busy === undefined) {
        try { busy = await busyIntervals(date); } catch (error) { return fail(res, 503, `Could not check May’s calendar: ${error.message}`); }
        busyByDate.set(date, busy);
      }
      if (busy && slotOverlapsBusy(date, time, service, busy)) return fail(res, 409, 'That time is busy on May’s calendar. Please choose another slot.');
      if (preparedSlots.some((other) => other.date === date && addMinutes(other.date, other.time, durationFor(service)).getTime() > addMinutes(date, time, 0).getTime() && addMinutes(other.date, other.time, 0).getTime() < addMinutes(date, time, durationFor(service)).getTime())) return fail(res, 409, 'Selected times cannot overlap. Please choose another slot.');
      preparedSlots.push({ date, time, busy });
    }
    const createdBookings = [];
    try {
      db.exec('BEGIN IMMEDIATE');
      const insert = db.prepare(`INSERT INTO bookings(name,email,date,time,format,service,note,price_cents,country,currency,participant_count,calendar_sync_status)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
      for (const slot of preparedSlots) {
        const result = insert.run(name, email, slot.date, slot.time, format, service, note, pricing.priceCents, country, pricing.currency, participantCount, slot.busy ? 'pending_sync' : 'not_connected');
        const id = Number(result.lastInsertRowid);
        db.prepare('INSERT INTO booking_notifications(booking_id) VALUES(?)').run(id);
        createdBookings.push({ id, date: slot.date, time: slot.time, format, service, country, currency: pricing.currency, participant_count: participantCount, note, status: 'pending', price_cents: pricing.priceCents, busy: slot.busy });
      }
      db.exec('COMMIT');
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch {}
      if (String(error.message).includes('unique_active_booking_slot') || String(error.message).includes('UNIQUE constraint failed: bookings.date, bookings.time')) return fail(res, 409, 'That time was just booked. Please choose another slot.');
      throw error;
    }
    dispatchBookingNotifications().catch((error) => console.error('Booking notification queue error:', error.message));
    for (const booking of createdBookings) {
      if (!booking.busy) continue;
      try {
        const eventId = await addCalendarHold(booking);
        db.prepare("UPDATE bookings SET calendar_event_id=?,calendar_sync_status='synced' WHERE id=?").run(eventId, booking.id);
      } catch (error) {
        db.prepare("UPDATE bookings SET calendar_sync_status='failed' WHERE id=?").run(booking.id);
        console.error('Calendar hold sync failed for booking', booking.id, error.message);
      }
    }
    return send(res, 201, { bookings: createdBookings.map(({ busy, ...booking }) => booking), message: 'Your requests have been sent. May will be in touch to confirm.' });
  }

  if (req.method === 'POST' && pathname === '/api/integrations/messenger/payment') {
    if (!isAuthorizedMessengerSync(req)) return fail(res, 401, 'Unauthorized Messenger sync request.');
    let data;
    try { data = await bodyJson(req); } catch (error) { return fail(res, 400, error.message); }
    const date = String(data.date || '').trim();
    const time = String(data.time || '').trim();
    const service = resolveServiceName(data.service, data.serviceId);
    const country = String(data.country || 'Thailand').trim();
    const format = String(data.format || 'Online').trim();
    const rawStage = String(data.paymentStage || '').trim().toLowerCase();
    const targetPaymentStatus = ['deposit', 'deposit_paid'].includes(rawStage)
      ? 'deposit_paid'
      : ['balance', 'full', 'paid', 'payment_completed'].includes(rawStage)
        ? 'paid'
        : null;
    if (!safeDate(date) || !safeTime(time)) return fail(res, 400, 'Enter a valid booking date and 24-hour time.');
    if (!service) return fail(res, 400, 'Choose a valid session.');
    if (!targetPaymentStatus) return fail(res, 400, 'Choose a valid paymentStage (deposit or full).');
    const pricing = pricingFor(country, service, format);
    if (!pricing) return fail(res, 400, 'Choose a valid session, country, and available format.');

    const existing = db.prepare("SELECT * FROM bookings WHERE date=? AND time=? AND status IN ('pending','confirmed') ORDER BY id DESC LIMIT 1").get(date, time)
      || db.prepare("SELECT * FROM bookings WHERE date=? AND time=? AND status='completed' ORDER BY id DESC LIMIT 1").get(date, time);

    const rawName = String(data.customerName || '').trim();
    const cleanEmail = normalizedEmail(data.customerEmail) || '';

    if (existing) {
      const nextStatus = existing.status === 'completed' ? 'completed' : 'confirmed';
      const nextPaymentStatus = targetPaymentStatus === 'deposit_paid' && existing.payment_status === 'paid'
        ? 'paid'
        : targetPaymentStatus;
      const paidAt = nextPaymentStatus === 'paid'
        ? (existing.payment_status === 'paid' && existing.paid_at ? existing.paid_at : new Date().toISOString())
        : null;
      const isPlaceholderName = !existing.name || existing.name === 'Guest' || existing.name.startsWith('Messenger Client');
      const nextName = isPlaceholderName
        ? (rawName.length >= 2 ? rawName.slice(0, 100) : 'Guest')
        : existing.name;
      const nextEmail = existing.email && !existing.email.endsWith('@messenger.waytolive.local')
        ? existing.email
        : cleanEmail;
      db.prepare('UPDATE bookings SET name=?,email=?,status=?,payment_status=?,paid_at=? WHERE id=?')
        .run(nextName, nextEmail, nextStatus, nextPaymentStatus, paidAt, existing.id);
      const updated = db.prepare('SELECT * FROM bookings WHERE id=?').get(existing.id);
      try {
        if (updated.calendar_event_id) {
          await updateCalendarHold(updated);
        } else if (googleTokenRow()) {
          const eventId = await addCalendarHold(updated);
          if (eventId) db.prepare("UPDATE bookings SET calendar_event_id=?,calendar_sync_status='synced' WHERE id=?").run(eventId, updated.id);
        }
      } catch (error) {
        db.prepare("UPDATE bookings SET calendar_sync_status='failed' WHERE id=?").run(updated.id);
        console.error('Calendar sync failed during Messenger payment update', updated.id, error.message);
      }
      return send(res, 200, { action: 'updated', booking: bookingDto(db.prepare('SELECT * FROM bookings WHERE id=?').get(existing.id)) });
    }

    if (bookingOverlaps(date, time, service)) {
      return fail(res, 409, 'That time overlaps another active booking.');
    }
    const customerPsid = String(data.customerPsid || '').trim();
    const name = rawName.length >= 2 ? rawName.slice(0, 100) : 'Guest';
    const email = cleanEmail;
    const participantCount = service === 'Breathwork + meditation (group, up to 5 people)' ? 3 : 1;
    const note = String(data.note || '').trim().slice(0, 3000);
    const paidAt = targetPaymentStatus === 'paid' ? new Date().toISOString() : null;
    const hasGoogle = Boolean(googleTokenRow());

    let createdId;
    try {
      db.exec('BEGIN IMMEDIATE');
      const result = db.prepare(`INSERT INTO bookings(name,email,date,time,format,service,note,status,price_cents,country,currency,participant_count,payment_status,paid_at,calendar_sync_status)
        VALUES(?,?,?,?,?,?,?,'confirmed',?,?,?,?,?,?,?)`)
        .run(name, email, date, time, format, service, note, pricing.priceCents, country, pricing.currency, participantCount, targetPaymentStatus, paidAt, hasGoogle ? 'pending_sync' : 'not_connected');
      createdId = Number(result.lastInsertRowid);
      db.prepare('INSERT INTO booking_notifications(booking_id) VALUES(?)').run(createdId);
      db.exec('COMMIT');
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch {}
      if (String(error.message).includes('unique_active_booking_slot') || String(error.message).includes('UNIQUE constraint failed: bookings.date, bookings.time')) {
        return fail(res, 409, 'That time already has an active booking.');
      }
      throw error;
    }

    dispatchBookingNotifications().catch((error) => console.error('Booking notification queue error:', error.message));
    const created = db.prepare('SELECT * FROM bookings WHERE id=?').get(createdId);
    if (hasGoogle) {
      try {
        const eventId = await addCalendarHold(created);
        if (eventId) db.prepare("UPDATE bookings SET calendar_event_id=?,calendar_sync_status='synced' WHERE id=?").run(eventId, createdId);
      } catch (error) {
        db.prepare("UPDATE bookings SET calendar_sync_status='failed' WHERE id=?").run(createdId);
        console.error('Calendar hold sync failed for Messenger booking', createdId, error.message);
      }
    }
    return send(res, 201, { action: 'created', booking: bookingDto(db.prepare('SELECT * FROM bookings WHERE id=?').get(createdId)) });
  }

  if (req.method === 'POST' && pathname === '/api/admin/login') {
    const ip = req.socket.remoteAddress || 'unknown';
    const attempts = loginAttempts.get(ip) || { count: 0, resetAt: Date.now() + 15 * 60_000 };
    if (attempts.resetAt < Date.now()) { attempts.count = 0; attempts.resetAt = Date.now() + 15 * 60_000; }
    if (attempts.count >= 8) return fail(res, 429, 'Too many attempts. Wait 15 minutes and try again.');
    let data;
    try { data = await bodyJson(req); } catch (error) { return fail(res, 400, error.message); }
    if (!verifyPass(String(data.password || ''), adminPasswordHash)) {
      attempts.count += 1; loginAttempts.set(ip, attempts);
      return fail(res, 401, 'The password did not match.');
    }
    loginAttempts.delete(ip);
    const token = randomBytes(32).toString('base64url');
    sessions.set(token, { createdAt: Date.now(), expiresAt: Date.now() + 12 * 60 * 60_000 });
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return send(res, 200, { ok: true }, { 'Set-Cookie': `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200${secure}` });
  }

  if (pathname.startsWith('/api/admin/')) {
    if (req.method === 'GET' && pathname === '/api/admin/google/callback') {
      const token = parseCookies(req)[SESSION_COOKIE];
      const stateRecord = oauthStates.get(url.searchParams.get('state'));
      if (!stateRecord || stateRecord.expiresAt < Date.now() || stateRecord.sessionToken !== token) {
        const errorDestination = process.env.APP_BASE_URL ? `${process.env.APP_BASE_URL.replace(/\/$/, '')}/admin?google=error` : '/admin?google=error';
        res.writeHead(302, { Location: errorDestination }); res.end(); return;
      }
      oauthStates.delete(url.searchParams.get('state'));
      const dashboardUrl = new URL('/admin', stateRecord.returnTo);
      if (url.searchParams.get('error')) { dashboardUrl.searchParams.set('google', 'error'); res.writeHead(302, { Location: dashboardUrl.toString() }); res.end(); return; }
      const params = new URLSearchParams({ code: url.searchParams.get('code') || '', client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, redirect_uri: GOOGLE_REDIRECT_URI, grant_type: 'authorization_code' });
      const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params });
      const result = await response.json();
      if (!response.ok || !result.access_token || !result.refresh_token) { dashboardUrl.searchParams.set('google', 'error'); res.writeHead(302, { Location: dashboardUrl.toString() }); res.end(); return; }
      db.prepare(`INSERT INTO google_tokens(id,access_token,refresh_token,expires_at,scope,updated_at)
        VALUES(1,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET access_token=excluded.access_token,
        refresh_token=excluded.refresh_token,expires_at=excluded.expires_at,scope=excluded.scope,updated_at=CURRENT_TIMESTAMP`)
        .run(result.access_token, result.refresh_token, Date.now() + result.expires_in * 1000, result.scope || '');
      dashboardUrl.searchParams.set('google', 'connected'); res.writeHead(302, { Location: dashboardUrl.toString() }); res.end(); return;
    }
    if (!ensureAdmin(req, res)) return;

    if (req.method === 'GET' && pathname === '/api/admin/session') return send(res, 200, { ok: true });
    if (req.method === 'POST' && pathname === '/api/admin/logout') {
      const token = parseCookies(req)[SESSION_COOKIE]; if (token) sessions.delete(token);
      return send(res, 200, { ok: true }, { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` });
    }
    if (req.method === 'GET' && pathname === '/api/admin/summary') {
      const month = parseMonth(url.searchParams.get('month'));
      if (!month) return fail(res, 400, 'Choose a valid month.');
      const pending = db.prepare("SELECT COUNT(*) AS count FROM bookings WHERE status='pending'").get().count;
      const upcoming = db.prepare('SELECT COUNT(*) AS count FROM events WHERE is_published=1 AND starts_at>=?').get(new Date().toISOString()).count;
      const sales = db.prepare("SELECT currency,COALESCE(SUM(price_cents),0) AS cents,COUNT(*) AS count FROM bookings WHERE payment_status='paid' AND paid_at>=? AND paid_at<? GROUP BY currency").all(`${month.start}T00:00:00.000Z`, `${month.end}T00:00:00.000Z`);
      return send(res, 200, { salesByCurrency: Object.fromEntries(sales.map((row) => [row.currency, row.cents])), paidCount: sales.reduce((sum, row) => sum + row.count, 0), pendingCount: pending, upcomingEvents: upcoming });
    }
    if (req.method === 'GET' && pathname === '/api/admin/bookings') {
      const month = url.searchParams.get('month');
      const range = month ? parseMonth(month) : null;
      if (month && !range) return fail(res, 400, 'Choose a valid month.');
      const rows = range
        ? db.prepare('SELECT * FROM bookings WHERE date>=? AND date<? ORDER BY date DESC,time DESC').all(range.start, range.end)
        : db.prepare('SELECT * FROM bookings ORDER BY created_at DESC LIMIT 500').all();
      return send(res, 200, rows.map(bookingDto));
    }
    const bookingMatch = pathname.match(/^\/api\/admin\/bookings\/(\d+)$/);
    if (req.method === 'PATCH' && bookingMatch) {
      let data;
      try { data = await bodyJson(req); } catch (error) { return fail(res, 400, error.message); }
      const id = Number(bookingMatch[1]);
      const current = db.prepare('SELECT * FROM bookings WHERE id=?').get(id);
      if (!current) return fail(res, 404, 'Booking not found.');
      const status = data.status ?? current.status;
      const paymentStatus = data.paymentStatus ?? current.payment_status;
      const amount = data.amount === undefined ? current.price_cents : Math.round(Number(data.amount) * 100);
      if (!['pending','confirmed','completed','cancelled'].includes(status) || !['paid','deposit_paid','unpaid'].includes(paymentStatus) || !Number.isFinite(amount) || amount < 0 || amount > 100_000_000) return fail(res, 400, 'The booking update is invalid.');
      const paidAt = paymentStatus === 'paid' ? (current.payment_status === 'paid' ? current.paid_at : new Date().toISOString()) : null;
      if (['pending', 'confirmed'].includes(status) && !['pending', 'confirmed'].includes(current.status)
        && bookingOverlaps(current.date, current.time, current.service, id)) return fail(res, 409, 'That time overlaps another active booking.');
      try { db.prepare('UPDATE bookings SET status=?,payment_status=?,price_cents=?,paid_at=? WHERE id=?').run(status, paymentStatus, amount, paidAt, id); }
      catch (error) { if (String(error.message).includes('unique_active_booking_slot') || String(error.message).includes('UNIQUE constraint failed: bookings.date, bookings.time')) return fail(res, 409, 'That time already has an active booking.'); throw error; }
      const updated = db.prepare('SELECT * FROM bookings WHERE id=?').get(id);
      try { await updateCalendarHold(updated); } catch (error) { db.prepare("UPDATE bookings SET calendar_sync_status='failed' WHERE id=?").run(id); console.error('Calendar status sync failed', id, error.message); }
      return send(res, 200, bookingDto(db.prepare('SELECT * FROM bookings WHERE id=?').get(id)));
    }
    if (req.method === 'GET' && pathname === '/api/admin/availability') {
      const date = url.searchParams.get('date');
      if (!safeDate(date)) return fail(res, 400, 'Choose a valid date.');
      const slots = db.prepare('SELECT id,time,enabled FROM availability WHERE date=? ORDER BY time').all(date);
      const booked = db.prepare("SELECT time,status FROM bookings WHERE date=? AND status IN ('pending','confirmed') ORDER BY time").all(date);
      return send(res, 200, { date, slots, booked });
    }
    if (req.method === 'PUT' && pathname === '/api/admin/availability') {
      let data;
      try { data = await bodyJson(req); } catch (error) { return fail(res, 400, error.message); }
      const date = data.date;
      const slots = data.slots;
      if (!safeDate(date) || !Array.isArray(slots) || slots.some((time) => !/^\d{2}:\d{2}$/.test(time) || Number(time.slice(0, 2)) > 23 || Number(time.slice(3)) > 59) || new Set(slots).size !== slots.length) return fail(res, 400, 'Choose a valid date and time list.');
      if (date < todayLocalISO()) return fail(res, 400, 'Availability cannot be set in the past.');
      const active = db.prepare("SELECT time FROM bookings WHERE date=? AND status IN ('pending','confirmed')").all(date).map((row) => row.time);
      if (active.some((time) => !slots.includes(time))) return fail(res, 409, 'A requested or confirmed booking uses one of those times. Update the booking first.');
      db.exec('BEGIN');
      try {
        db.prepare('DELETE FROM availability WHERE date=?').run(date);
        const insert = db.prepare('INSERT INTO availability(date,time,enabled) VALUES(?,?,1)');
        for (const time of slots) insert.run(date, time);
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
      return send(res, 200, { date, slots });
    }
    if (req.method === 'GET' && pathname === '/api/admin/events') {
      return send(res, 200, db.prepare('SELECT * FROM events ORDER BY starts_at DESC LIMIT 300').all().map(eventDto));
    }
    if (req.method === 'POST' && pathname === '/api/admin/events') {
      let data;
      try { data = await bodyJson(req); } catch (error) { return fail(res, 400, error.message); }
      const title = String(data.title || '').trim(); const location = String(data.location || '').trim(); const description = String(data.description || '').trim();
      const startsAt = String(data.startsAt || ''); const endsAt = String(data.endsAt || '');
      if (title.length < 2 || title.length > 120 || !Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(endsAt)) || Date.parse(startsAt) <= Date.now() || Date.parse(endsAt) <= Date.parse(startsAt)) return fail(res, 400, 'Enter a title and future start and end times.');
      if (location.length > 200 || description.length > 3000) return fail(res, 400, 'Event details are too long.');
      const result = db.prepare('INSERT INTO events(title,starts_at,ends_at,location,description) VALUES(?,?,?,?,?)').run(title, new Date(startsAt).toISOString(), new Date(endsAt).toISOString(), location, description);
      return send(res, 201, db.prepare('SELECT * FROM events WHERE id=?').get(Number(result.lastInsertRowid)));
    }
    const eventMatch = pathname.match(/^\/api\/admin\/events\/(\d+)$/);
    if (req.method === 'DELETE' && eventMatch) {
      db.prepare('DELETE FROM events WHERE id=?').run(Number(eventMatch[1]));
      return send(res, 200, { ok: true });
    }
    if (req.method === 'GET' && pathname === '/api/admin/google/status') {
      return send(res, 200, { configured: googleReady(), connected: Boolean(googleTokenRow()), redirectUri: GOOGLE_REDIRECT_URI, calendarId: GOOGLE_CALENDAR_ID });
    }
    if (req.method === 'GET' && pathname === '/api/admin/google/connect') {
      if (!googleReady()) return fail(res, 400, 'Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env before connecting Google Calendar.');
      const current = currentSession(req);
      const state = randomBytes(24).toString('base64url');
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      const returnTo = process.env.APP_BASE_URL || `${protocol}://${req.headers.host || `127.0.0.1:${PORT}`}`;
      oauthStates.set(state, { sessionToken: current.token, returnTo, expiresAt: Date.now() + 10 * 60_000 });
      const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      auth.search = new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: GOOGLE_REDIRECT_URI, response_type: 'code', scope: 'https://www.googleapis.com/auth/calendar.events', access_type: 'offline', prompt: 'consent', state }).toString();
      res.writeHead(302, { Location: auth.toString() }); res.end(); return;
    }
    if (req.method === 'POST' && pathname === '/api/admin/google/disconnect') {
      db.prepare('DELETE FROM google_tokens WHERE id=1').run();
      return send(res, 200, { ok: true });
    }
    return fail(res, 404, 'Dashboard endpoint not found.');
  }

  const dist = path.join(ROOT, 'dist');
  const requested = pathname === '/' || pathname === '/admin' || pathname.startsWith('/assets/') ? (pathname === '/admin' ? path.join(dist, 'index.html') : path.join(dist, pathname)) : path.join(dist, pathname);
  const safePath = path.resolve(requested);
  if (!safePath.startsWith(dist + path.sep) || !existsSync(safePath) || !statSync(safePath).isFile()) {
    if (existsSync(path.join(dist, 'index.html'))) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); createReadStream(path.join(dist, 'index.html')).pipe(res); return;
    }
    return fail(res, 404, 'The production site has not been built.');
  }
  const ext = path.extname(safePath);
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
  res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400' });
  createReadStream(safePath).pipe(res);
}

const server = http.createServer((req, res) => {
  route(req, res).catch((error) => {
    console.error('API error:', error);
    if (!res.headersSent) fail(res, 500, 'Something went wrong. Please try again.'); else res.destroy();
  });
});

if (process.env.WAYTOLIVE_NO_LISTEN !== '1') {
  server.listen(PORT, '127.0.0.1', () => console.log(`Way to Live API listening on http://127.0.0.1:${PORT}`));
  process.on('SIGTERM', () => { server.close(); db.close(); });
  process.on('SIGINT', () => { server.close(); db.close(); });
}

export { server, db, route };
