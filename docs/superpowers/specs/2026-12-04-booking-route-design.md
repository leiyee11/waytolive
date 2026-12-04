# Booking Route Design

## Goal

Make the existing booking experience available at a dedicated, directly loadable `/booking` URL while keeping the current booking form, availability behavior, submission flow, and visual design.

## Navigation

Use the existing React application and browser history rather than adding a routing dependency. `/booking` renders the booking page without the landing page behind it, including on direct navigation and refresh. Existing booking actions navigate to `/booking` and keep any service-specific selection in application state; a direct visit uses the current default service.

The booking header's home/close actions return to `/`, and browser back/forward navigation switches between the landing and booking views. The booking lookup experience is unchanged.

## State and Data Flow

The route is represented by the browser pathname and updated with `history.pushState`; a `popstate` listener keeps the rendered view synchronized with browser navigation. The current booking component remains responsible for selected service, availability, slot selection, customer details, submission, and confirmation. No API, database, or URL query parameters are added.

## Errors and Validation

Keep the existing availability and booking submission errors and loading states unchanged. Verify with a production build and manual browser checks for direct `/booking` loads, refresh, booking CTA navigation and service preselection, browser back/forward, and return-to-home actions.
