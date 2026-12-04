# Cinematic Hero Banner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the rounded split-image hero with an edge-to-edge cinematic carousel banner, keeping its copy, actions, controls, and motion fallbacks usable.

**Architecture:** Keep the existing React carousel and hero copy in place; change only the hero container class and its styles. Position the existing photo carousel as the full-bleed background, overlay readable copy on the left with a forest-tinted gradient, and keep the caption and controls grouped at the lower right.

**Tech Stack:** React, existing Motion components, CSS.

---

## File map

- Modify `src/main.jsx`: remove the `.wrap` width constraint from the hero section; retain all carousel and booking handlers.
- Modify `src/style.css`: convert the hero to a full-width photo stage and adapt copy, caption, controls, 3D overlay, and mobile layout.
- Do not change `src/HeroDepth.jsx`, `src/MotionReveal.jsx`, translations, carousel state, booking flows, or dependencies.
- No unit or browser test runner is configured; validate with the production build and the local Vite smoke check.

## Task 1: Make the hero a full-bleed stage

**Files:**
- Modify: `src/main.jsx`
- Modify: `src/style.css`

- [ ] **Step 1: Remove the hero's constrained wrap class**

Change only the hero section class from `className="hero wrap"` to `className="hero"`. Keep the `.wrap` class on navigation, section content, and footer unchanged.

- [ ] **Step 2: Convert the desktop hero to an edge-to-edge photo stage**

Update the base `.hero` rule to use `width: 100%`, `margin: 0`, `position: relative`, `display: block`, `overflow: hidden`, and `min-height: min(800px, max(620px, calc(100svh - 92px)))`. Set padding to `clamp(112px, 16vh, 166px) max(36px, calc((100vw - var(--content-width)) / 2)) 82px` so copy aligns with the other sections. Position `.hero-art-reveal` absolutely across the full hero (`inset: 0`) and set it to `height: 100%`; make `.hero-art` fill that wrapper with square corners and no card shadow.

- [ ] **Step 3: Layer readable copy and carousel details**

Set `.hero-copy` to a positioned layer above the photo (`z-index: 5`) with `max-width: 570px`. Use white for the heading and lede, a pale clay `#f6cfaa` for the emphasized heading, and a white background/forest text for the primary button. Add a left-to-right forest gradient plus a bottom fade on `.banner-photo::after`. Place the photo caption at the lower right with `right: 190px`, `max-width: 34%`, and right-aligned text; keep `.slider-controls` at the lower right above all decorative layers.

Keep the existing `.hero-depth` between the photo and copy/controls. Do not remove the slideshow `onMouseEnter`, `onFocus`, previous/next buttons, dots, or caption.

## Task 2: Preserve responsive and reduced-motion behavior

**Files:**
- Modify: `src/style.css`

- [ ] **Step 1: Adapt the mobile hero**

At `max-width: 720px`, override the previous stacked split-hero rules: set the full-width banner to `min-height: max(680px, 78svh)` with `padding: 116px 20px 82px`, keep a full-width photo background, strengthen the gradient behind the copy, and keep carousel controls within the image bounds. Preserve the existing smaller heading sizes and wrap the action links on narrow screens.

- [ ] **Step 2: Keep reduced-motion and coarse-pointer fallbacks**

Retain the existing `(pointer: coarse)` and `(prefers-reduced-motion: reduce)` rules so the decorative 3D layer stays static and carousel transitions become immediate. Keep the hero copy readable regardless of animation state.

- [ ] **Step 3: Build and check the diff**

Run: `npm run build`

Expected: Vite completes successfully.

Run: `git diff --check`

Expected: no whitespace errors.

- [ ] **Step 4: Smoke-check the served page**

Run: `npm run dev`

Expected: Vite serves the home page. Request `/` and `/src/main.jsx` and verify the hero module is served; confirm the local API and carousel controls remain available through their existing routes/handlers.

- [ ] **Step 5: Commit the banner treatment**

```bash
git add src/main.jsx src/style.css
git commit -m "style: make hero carousel full bleed" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
