# Booking Route Design

## Goal

Make the existing booking experience available at a dedicated, directly loadable `/booking` URL while keeping the current booking form, availability behavior, submission flow, and visual design.

## Navigation

Use the existing React application and browser history rather than adding a routing dependency. `/booking` renders the booking page without the landing page behind it, including on direct navigation and refresh. Every booking action navigates to the origin-relative `/booking` path and keeps any service-specific selection in application state; a direct visit uses the current default service. This produces `http://127.0.0.1:3001/booking` when the app is served from that local origin and remains correct on deployed origins.

The booking header's home/close actions return to `/`, and browser back/forward navigation switches between the landing and booking views. The booking lookup experience is unchanged.

## State and Data Flow

The route is represented by the browser pathname and updated with `history.pushState`; a `popstate` listener keeps the rendered view synchronized with browser navigation. The current booking component remains responsible for selected service, availability, slot selection, customer details, submission, and confirmation. Existing `?service=` links remain supported with their current behavior and service preselection; do not add new query parameters or rewrite the legacy link format. Booking actions invoked inside the app use `/booking` and keep service selection in React state. No API or database changes are needed.

## Errors and Validation

Keep the existing availability and booking submission errors and loading states unchanged. Verify with a production build and manual browser checks for direct `/booking` loads, refresh, booking CTA navigation and service preselection, browser back/forward, and return-to-home actions.
