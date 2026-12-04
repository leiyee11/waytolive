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

Replace the base split-hero declarations with:

```css
.hero {
  position: relative;
  display: block;
  width: 100%;
  min-height: min(800px, max(620px, calc(100svh - 92px)));
  margin: 0;
  overflow: hidden;
  padding: clamp(112px, 16vh, 166px) max(36px, calc((100vw - var(--content-width)) / 2)) 82px;
}
.hero-art-reveal { position: absolute; z-index: 0; inset: 0; height: 100%; }
.hero-art { height: 100%; border-radius: 0; box-shadow: none; }
```

- [ ] **Step 3: Layer readable copy and carousel details**

Set the copy and photo overlay to:

```css
.hero-copy { position: relative; z-index: 5; max-width: 570px; padding-left: 0; }
.hero h1, .hero-lede, .hero-note { color: var(--white); }
.hero h1 em { color: #f6cfaa; }
.hero-lede { color: rgba(255, 254, 250, .88); }
.hero-note b, .hero .text-link { color: var(--white); }
.hero .button-dark { background: var(--white); color: var(--forest); }
.hero .button-dark:hover { background: #f6cfaa; }
.banner-photo::after {
  inset: 0;
  background:
    linear-gradient(90deg, rgba(18, 45, 34, .88) 0%, rgba(18, 45, 34, .68) 34%, rgba(18, 45, 34, .15) 74%),
    linear-gradient(0deg, rgba(18, 45, 34, .45), transparent 40%);
}
.banner-photo figcaption { right: 190px; bottom: 31px; left: auto; max-width: 34%; text-align: right; }
```

Keep `.slider-controls` at the lower right above all decorative layers.

Keep the existing `.hero-depth` between the photo and copy/controls. Do not remove the slideshow `onMouseEnter`, `onFocus`, previous/next buttons, dots, or caption.

## Task 2: Preserve responsive and reduced-motion behavior

**Files:**
- Modify: `src/style.css`

- [ ] **Step 1: Adapt the mobile hero**

At `max-width: 720px`, replace the previous stacked split-hero declarations with:

```css
@media (max-width: 720px) {
  .hero { display: block; min-height: max(680px, 78svh); padding: 116px 20px 82px; }
  .hero-copy { max-width: 520px; padding: 0; }
  .hero-art-reveal { position: absolute; inset: 0; height: 100%; }
  .hero-art { height: 100%; }
  .banner-photo::after {
    background:
      linear-gradient(180deg, rgba(18, 45, 34, .78), rgba(18, 45, 34, .28) 65%, rgba(18, 45, 34, .48)),
      linear-gradient(90deg, rgba(18, 45, 34, .38), transparent);
  }
}
@media (max-width: 440px) {
  .hero { padding-top: 116px; }
  .hero-art { height: 100%; }
  .banner-photo figcaption { right: 105px; bottom: 22px; left: auto; max-width: 38%; font-size: 15px; }
}
```

Keep carousel controls within the image bounds, preserve the existing smaller heading sizes, and wrap the action links on narrow screens. The explicit `max-width: 440px` overrides prevent the existing mobile hero height/padding rules from restoring the old split layout.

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
