# Booking Route Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the existing booking experience directly available at `/booking`, with working in-app navigation and browser history.

**Architecture:** Keep the existing React app and booking form. Track the current pathname in `App`, use `history.pushState` for in-app navigation, and update that state on `popstate`. Render the landing page only outside `/booking`; do not add a router dependency or alter the booking API.

**Tech Stack:** React, browser History API, Vite, existing Node/Cloudflare SPA fallback.

---

## File Structure

- Modify `src/main.jsx`: initialize route state from the pathname, synchronize browser history changes, navigate existing booking actions to `/booking`, and render the booking view without the landing content.
- No style, API, database, or dependency changes: the booking page and its responsive styles already exist, and both local and Cloudflare static hosting fall back to the SPA entry point.
- No automated test framework is configured in `package.json`; validate with the production build and focused browser checks.

### Task 1: Connect the Booking View to `/booking`

**Files:**
- Modify: `src/main.jsx`

- [ ] **Step 1: Capture the current route and browser navigation**

In `App`, replace the `booking` boolean state with pathname state and a `popstate` listener:

```jsx
const [pathname, setPathname] = useState(() => window.location.pathname);
const booking = pathname === '/booking';

useEffect(() => {
  const syncPathname = () => setPathname(window.location.pathname);
  window.addEventListener('popstate', syncPathname);
  return () => window.removeEventListener('popstate', syncPathname);
}, []);

function navigate(path) {
  window.history.pushState({}, '', path);
  setPathname(window.location.pathname);
}
```

Keep the existing booking overflow effect dependent on `booking`; it will now lock scrolling when the pathname is `/booking`.

- [ ] **Step 2: Navigate booking actions to the route**

Update `openBooking` to retain its current form-reset and service-selection behavior, replacing `setBooking(true)` with `navigate('/booking')`. Update `openBookingLookup` to stop calling `setBooking(false)` so opening the existing lookup does not mutate the URL. Add a home-navigation handler:

```jsx
function closeBooking() {
  navigate('/');
}
```

Wire the booking header brand, close button, and confirmation button to `closeBooking`. Keep their existing labels and visual styling. The booking lookup remains available from its existing buttons and keeps its current form behavior.

- [ ] **Step 3: Render only the selected page**

Use the existing pathname-derived `booking` value to hide the landing header, landing `<main>`, and footer when booking. Continue to show the lookup UI whenever `bookingLookupOpen` is true, and show the booking UI only when `booking && !bookingLookupOpen`. This preserves the current lookup overlay behavior while preventing the landing page from appearing behind a direct `/booking` visit.

- [ ] **Step 4: Build and verify route behavior**

Run:

```bash
npm run build
```

Expected: Vite completes and writes the production site to `dist/`.

In the local app, verify each of these:

1. Load `/booking` directly and refresh; the booking page appears without the landing page.
2. Load `/`, click a booking action, and confirm the URL becomes `/booking`; a service-specific action keeps that service selected.
3. Use browser Back and Forward to switch between the landing and booking views.
4. Use the booking brand, close control, and confirmation return action; each returns to `/`.
5. Open and close customer lookup from both the landing and booking pages; the existing lookup form remains usable and closing it reveals the prior page.

The local server serves `dist/index.html` for SPA paths, and Cloudflare Pages uses the SPA fallback; confirm `/booking` on the deployed preview if a preview is available.
