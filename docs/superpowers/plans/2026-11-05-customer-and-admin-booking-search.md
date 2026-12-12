# Customer and Admin Booking Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add secure email-code customer booking lookup to the public booking page and name/email filtering to the admin Bookings page.

**Architecture:** Add a short-lived hashed verification-code table and matching request/verify endpoints in the Node and Pages APIs. The public booking page exchanges a verified code for a minimal booking list; the admin filter is client-side over records already loaded by `AdminDashboard`.

**Tech Stack:** React 19, Vite 8, Node.js SQLite, Cloudflare Pages Functions/D1, Resend email, CSS.

---

### Task 1: Persist and Deliver Customer Lookup Codes

**Files:**
- Create: `migrations/0004_booking_lookup_codes.sql`
- Modify: `server/index.js`
- Modify: `functions/api/[[path]].js`

- [ ] **Step 1: Write a failing endpoint check**

```bash
curl --silent --show-error --fail-with-body --request POST http://127.0.0.1:3001/api/bookings/lookup-code \
  --header 'Content-Type: application/json' \
  --data '{"email":"customer@example.com"}'
```

Expected: HTTP `404` before implementation.

- [ ] **Step 2: Add the verification-code table**

Create `migrations/0004_booking_lookup_codes.sql`:

```sql
CREATE TABLE IF NOT EXISTS booking_lookup_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  requested_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS booking_lookup_codes_expiry_idx
  ON booking_lookup_codes(expires_at);
```

- [ ] **Step 3: Implement request-code endpoints**

Add `POST /api/bookings/lookup-code` in `server/index.js` and `POST /bookings/lookup-code` in `functions/api/[[path]].js`. Validate and lowercase the email, reject a request less than 60 seconds after `requested_at`, generate a six-digit cryptographically random code, hash it with the existing SHA-256 helper or Node crypto, upsert its hash with `expires_at = now + 600000`, and remove expired rows.

Always return:

```js
{ message: 'If that email has bookings, a verification code has been sent.' }
```

Send the code only when matching booking records exist. Use the existing email configuration and a dedicated `sendBookingLookupCode` helper. Never expose booking existence in the response.

- [ ] **Step 4: Implement verify-code endpoints**

Add `POST /api/bookings/lookup` and `POST /bookings/lookup`. Accept `{ email, code }`, hash the code, require an unexpired matching record, delete it after successful verification, and return:

```js
{
  bookings: rows.map(({ date, time, service, format, status, payment_status }) => ({
    date, time, service, format, status, paymentStatus: payment_status,
  })),
}
```

Return `400` for malformed input and `401` for invalid or expired codes. Query by the verified email only.

- [ ] **Step 5: Verify the endpoints**

Request a code for a temporary local booking email, verify the code from the local database, confirm the returned list contains only that email’s records, then repeat the same code and expect `401`. Remove the temporary booking and code rows.

- [ ] **Step 6: Commit**

```bash
git add migrations/0004_booking_lookup_codes.sql server/index.js 'functions/api/[[path]].js'
git commit -m "feat: add customer booking lookup"
```

### Task 2: Add Customer Lookup Mode to the Booking Page

**Files:**
- Modify: `src/main.jsx`
- Modify: `src/i18n.js`
- Modify: `src/style.css`

- [ ] **Step 1: Write a failing source check**

```bash
node --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile('src/main.jsx', 'utf8');
assert.match(source, /lookup-code/);
assert.match(source, /Find my booking/);
NODE
```

Expected: `AssertionError` before implementation.

- [ ] **Step 2: Add lookup states and requests**

Add `bookingMode` (`'request'` or `'lookup'`), lookup email, code, error, sending state, and results state. In lookup mode, render email submission, then code submission, then an accessible results list. Call the endpoints from Task 1 through `apiRequest`.

- [ ] **Step 3: Render safe results and navigation**

Show only date, time, service, format, status, and payment status. Provide buttons to switch between lookup mode and the existing booking request mode. Display a generic code-request success message, an empty-state message, and server errors with `role="alert"`.

- [ ] **Step 4: Add localization and scoped styles**

Add all lookup labels/messages in English and Myanmar. Add styles only for the lookup mode, code form, booking-result rows, and status chips; retain existing booking-form layout.

- [ ] **Step 5: Verify and commit**

Run the source check and `npm run build`, then:

```bash
git add src/main.jsx src/i18n.js src/style.css
git commit -m "feat: let customers find bookings"
```

### Task 3: Add Admin Name and Email Filtering

**Files:**
- Modify: `src/AdminDashboard.jsx`
- Modify: `src/admin.css`

- [ ] **Step 1: Write a failing source check**

```bash
node --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile('src/AdminDashboard.jsx', 'utf8');
assert.match(source, /bookingSearch/);
assert.match(source, /booking\.email/);
NODE
```

Expected: `AssertionError` before implementation.

- [ ] **Step 2: Add a case-insensitive filter**

Add `bookingSearch` state. Derive displayed bookings by applying the existing month filter and a trimmed lowercase search against `booking.name` and `booking.email`. Add a labeled search input in the Bookings panel next to the existing month input. The no-results message must distinguish no bookings from no matches.

- [ ] **Step 3: Add compact responsive styles**

Style the search input with the existing admin input conventions and allow the filter controls to wrap on narrow screens.

- [ ] **Step 4: Verify and commit**

Manually verify name match, email match, combined month/search match, and no-result behavior; run `npm run build`; then:

```bash
git add src/AdminDashboard.jsx src/admin.css
git commit -m "feat: search admin bookings"
```
