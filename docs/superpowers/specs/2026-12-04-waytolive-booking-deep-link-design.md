# Way to Live Booking Deep-Link Design

## Context

Messenger's “Pick a time” button should open Way to Live's existing booking experience, rather than NorthStar's copy. The deployed Way to Live app is served at `https://waytolive.pages.dev`; its booking form is currently opened from in-page controls and does not read the `service` query parameter.

## Design

Set Messenger's `BOOKING_PAGE_URL` to `https://waytolive.pages.dev`. On Way to Live app initialization, map the four stable service slugs (`one-to-one-counselling`, `breathwork-private`, `breathwork-group`, and `first-conversation`) to the app's existing service names. A recognized `?service=<slug>` opens the booking form with that service selected. Missing or unknown values leave the normal homepage unchanged.

Keep the current `URLSearchParams.set("service", slug)` behavior in Messenger so every carousel card selects its matching service. Update `.env.example` and setup documentation, and change only `BOOKING_PAGE_URL` in the local Messenger `.env` without reading or printing its other values. Preserve the “Book now” postback and all existing booking flows.

## Rollout and validation

Deploy the Way to Live frontend change before expecting production Messenger links to open the form directly. Do not deploy or change Meta credentials as part of this work. Per the user's instruction, defer test-file changes; verify recognized and unknown service query behavior manually, validate the generated carousel URLs, and run the existing relevant lint/build checks where available.
