# Way to Live Booking Deep-Link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Messenger's “Pick a time” links open the existing Way to Live booking form with the service from the card preselected.

**Architecture:** Way to Live will map the four stable service slugs to its existing service names and initialize its booking modal from the `service` query parameter. Messenger will use the deployed Way to Live root URL as its booking base; its existing URL builder will continue appending each card's slug.

**Tech Stack:** React, Vite, Node.js webhook, dotenv via Node `--env-file`.

---

## File map

| File | Responsibility |
| --- | --- |
| `src/main.jsx` | Store the stable booking slug alongside each offering and resolve a recognized query on first render, opening the booking modal with that service selected. |
| `messenger/.env` | Change only `BOOKING_PAGE_URL`, preserving all other private values. |
| `messenger/.env.example` | Point the safe setup example at `https://waytolive.pages.dev`. |
| `messenger/README.md` | Explain that carousel links open the matching service on the Way to Live site. |

## Task 1: Open the Way to Live booking form from service URLs

**Files:**
- Modify: `src/main.jsx`

- [ ] **Step 1: Add stable slugs to the four existing offerings**

Insert the matching `bookingSlug` property immediately after each offering's `number` property. Leave the existing fields and their values unchanged.

| Existing `number` | Add this property |
| --- | --- |
| `'01'` | `bookingSlug: 'one-to-one-counselling',` |
| `'02'` | `bookingSlug: 'breathwork-private',` |
| `'03'` | `bookingSlug: 'breathwork-group',` |
| `'04'` | `bookingSlug: 'first-conversation',` |

- [ ] **Step 2: Resolve the selected service from the URL**

Add near the existing `offerings` array:

```js
function requestedBookingService() {
  const slug = new URLSearchParams(window.location.search).get('service');
  return offerings.find((offering) => offering.bookingSlug === slug)?.title || null;
}
```

- [ ] **Step 3: Initialize booking state from a recognized slug**

Inside `App`, initialize the two existing states using the same query resolver:

```js
const [booking, setBooking] = useState(() => requestedBookingService() !== null);
const [selected, setSelected] = useState(() => requestedBookingService() || offerings[0].title);
```

Keep all other state, `openBooking` behavior, and form submission logic unchanged. Missing or unknown slugs must leave the home page visible and use the existing default service.

- [ ] **Step 4: Build the Way to Live app**

Run: `cd /Users/shunleiyee/Documents/Sly/waytolive && npm run build`

Expected: Vite completes a production build without errors.

- [ ] **Step 5: Commit the Way to Live app change**

```bash
git add src/main.jsx
git commit -m "feat: open booking form from service links" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

## Task 2: Point Messenger carousel links at Way to Live

**Files:**
- Modify: `messenger/.env` (change only `BOOKING_PAGE_URL`; do not print or stage other values)
- Modify: `messenger/.env.example`
- Modify: `messenger/README.md`

- [ ] **Step 1: Update only the local booking URL safely**

Use a Node script that changes exactly one matching line and never prints file contents:

```js
const fs = require('node:fs');
const path = '/Users/shunleiyee/Documents/Sly/messenger/.env';
const lines = fs.readFileSync(path, 'utf8').split(/\r?\n/);
let matches = 0;
const updated = lines.map((line) => {
  if (!line.startsWith('BOOKING_PAGE_URL=')) return line;
  matches += 1;
  return 'BOOKING_PAGE_URL=https://waytolive.pages.dev';
});
if (matches !== 1) throw new Error(`Expected one BOOKING_PAGE_URL entry; found ${matches}.`);
fs.writeFileSync(path, updated.join('\n'));
```

- [ ] **Step 2: Update the safe example and README**

Set the example value to:

```dotenv
BOOKING_PAGE_URL=https://waytolive.pages.dev
```

Use this README sentence in the Messenger setup section: “Set `BOOKING_PAGE_URL` to `https://waytolive.pages.dev`; each ‘Pick a time’ card opens the Way to Live booking form with that service selected.” Do not change the “Book now” postback.

- [ ] **Step 3: Verify the Messenger URL configuration without printing secrets**

Run: `cd /Users/shunleiyee/Documents/Sly/messenger && node --check server.js`

Then run this safe inline check; it uses only a dummy URL and prints no environment values:

```bash
node -e 'const assert = require("node:assert/strict"); const { SERVICES, createServicesCarousel } = require("./server.js"); const cards = createServicesCarousel("https://example.test/?source=messenger").attachment.payload.elements; assert.equal(cards.length, 4); cards.forEach((card, index) => { const url = new URL(card.buttons[1].url); assert.equal(url.searchParams.get("source"), "messenger"); assert.equal(url.searchParams.get("service"), SERVICES[index].id); }); console.log("Carousel deep links verified.");'
```

Do not inspect or print the local `.env`.

## Task 3: Verify the deep link locally

**Files:** No additional files.

- [ ] **Step 1: Start Way to Live locally**

Run: `cd /Users/shunleiyee/Documents/Sly/waytolive && npm run dev`

- [ ] **Step 2: Verify valid and invalid service parameters in a browser**

Open `http://127.0.0.1:5173/?service=breathwork-private` and confirm the booking form opens with private breathwork selected. Open `http://127.0.0.1:5173/?service=not-a-service` and confirm the homepage remains visible. Repeat a valid link for each of the other three slugs. Do not submit a booking or change a test file.

- [ ] **Step 3: Record deployment dependency**

The Messenger URL becomes a live deep link only after the updated Way to Live frontend is deployed. Do not deploy or change Meta credentials without separate authorization. Per the user's instruction, do not add or modify test files.
