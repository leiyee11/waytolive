# Immersive Wellbeing Page Redesign

## Goal

Give the Way to Live public site a distinctive, immersive-nature visual identity and a more intentional full-page story. Add interactive CSS 3D depth to the hero and progressive scroll reveals without introducing a WebGL renderer.

## Scope and preserved behavior

Redesign the public landing page, including its navigation, hero, content sections, booking invitation, footer, and the visual presentation of the booking and booking-lookup screens. Preserve existing content and behavior: English/Myanmar translations, service descriptions and prices, session search, event loading, social links, booking submission and availability, customer booking lookup, and admin entry point. Do not change API contracts, booking state/data flow, backend code, or the admin dashboard.

## Page structure

Present the existing material as a guided wellbeing journey:

1. Compact navigation with session booking and customer lookup actions.
2. Full-bleed cinematic hero with overlaid copy, a layered botanical/landscape motif, and the primary booking action.
3. Brief practice/trust band.
4. May’s story, training, and certificates.
5. Session offerings and upcoming community events.
6. Testimonial.
7. Closing booking invitation and footer.

Use the existing photography and translated copy where applicable. Reorganize and restyle rather than remove established information or user flows.

## Visual system

Use warm ivory, deep forest/charcoal, muted leaf green, and restrained clay accents. Pair serif display typography in the content sections with a compact sans-serif hero headline and labels, generous whitespace, and asymmetric image/text compositions. Avoid repeating the current uniform card-grid treatment; use varied section compositions while keeping session information scannable and booking actions clear. Apply the same palette and typography to booking and lookup screens.

## Hero banner iteration

Use the existing carousel as a full-viewport-width cinematic photo stage. Layer the hero copy and booking actions on the left over a forest-tinted gradient for contrast; position the slide caption separately from the copy and keep carousel controls at the lower right. Retain the subtle CSS 3D botanical overlay. On mobile, keep the full-bleed image, move the copy toward the top, and strengthen the gradient. Preserve the existing carousel and reduced-motion behavior.

## Hero message typography

Keep the existing English/Myanmar headline, supporting copy, and carousel unchanged. Set the banner headline in a bold modern sans-serif using the existing DM Sans and Myanmar font fallbacks, with compact line height and tight tracking. Keep the emphasized second line bold in pale clay; retain a lighter, narrower supporting line for contrast and legibility. Scale the typography responsively.

## Motion and interaction

Use the lightweight Motion UI library for in-view section reveals and hero interaction. Build the hero depth effect from layered DOM/CSS elements using perspective and 3D transforms, with pointer-responsive parallax on fine-pointer devices; do not add Three.js, React Three Fiber, OGL, or a WebGL scene. Keep movement subtle and use short, staggered entrance transitions as content becomes visible. On small/coarse-pointer screens, render the hero as a static layered illustration.

Honor `prefers-reduced-motion`: disable parallax and entrance movement. Ensure content is readable without animation and preserve semantic order, focus behavior, and existing accessible labels.

## Technical boundaries

Keep React booking, lookup, translation, event, and availability state/handlers intact. Keep the existing API helper and request shapes unchanged. Prefer adapting the existing page component and stylesheet over introducing abstractions unrelated to the redesign. Add only the Motion dependency required for the specified UI effects.

## Validation

- Run the production Vite build.
- Confirm booking, lookup, search, events, navigation, and language controls remain connected to their existing handlers and translated strings.
- Verify the public page renders the full section sequence, and that scroll reveals and hero interaction have reduced-motion/coarse-pointer fallbacks.
