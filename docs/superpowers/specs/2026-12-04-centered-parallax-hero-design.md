# Centered Parallax Hero

## Goal

Make the Way to Live landing hero an immersive, text-free full-bleed photo carousel with centered image framing and a more visible 3D parallax effect.

## Scope

Change only the landing-page hero presentation and its 3D motion. Keep the existing photos, slide order, carousel timing, pause-on-hover/focus behavior, navigation, booking flows, and downstream page sections.

Remove all visible content over the hero photos: the eyebrow, headline, supporting copy, booking links, small note, and per-slide captions. Keep the site navigation and the carousel's icon controls. Keep the image alternative text and translated accessible names for the carousel region and controls.

## Composition

Keep the carousel edge-to-edge within the existing full-screen hero stage. Center each photograph's crop horizontally and vertically. Preserve the existing crossfade between images. The photo should be the visual focus, with no text overlay or inset frame.

## 3D motion

Extend the existing Motion/CSS 3D implementation so pointer movement produces a subtle perspective tilt and parallax shift in the active photo plane, while botanical details move at a distinct depth. Use the existing Motion dependency; do not add another animation library or a WebGL renderer.

Apply pointer-driven motion only on devices that support a fine pointer. On coarse-pointer/touch devices, show a static centered image composition. Respect `prefers-reduced-motion` by disabling parallax and preserving the existing static carousel behavior. Keep the effect restrained and do not obscure the photographs.

## Accessibility and preserved behavior

Retain the carousel region semantics, image alt text, icon controls, translated control labels, focus behavior, and keyboard operability. Keep booking available through the existing site navigation after removing the hero booking links. Preserve automatic slide timing and pause-on-hover/focus for motion-enabled users.

## Validation

- Run the production Vite build.
- Smoke-check that the page, transformed hero component, and updated stylesheet are served.
- Confirm each slide remains centered, carousel controls and navigation are present, and no hero text/captions remain.
- Confirm fine-pointer parallax, coarse-pointer static behavior, and reduced-motion behavior remain consistent with the design.
