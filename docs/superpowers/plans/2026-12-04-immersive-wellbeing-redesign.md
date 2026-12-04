# Immersive Wellbeing Page Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the Way to Live public site as an immersive, nature-led wellbeing journey with interactive CSS 3D hero depth and scroll-triggered content reveals.

**Architecture:** Keep `App` as the owner of existing booking, lookup, translation, events, and availability state. Add two small presentation components: a reusable Motion reveal wrapper and a pointer-responsive CSS 3D hero layer. Recompose the existing landing-page sections and replace the accumulated landing/booking styles with a coherent responsive visual system; do not change API or admin behavior.

**Tech Stack:** React, Vite, `motion` (`motion/react`), CSS 3D transforms, existing i18next translations, lucide-react.

---

## File map

- Modify `package.json` and `package-lock.json`: add the Motion dependency.
- Create `src/MotionReveal.jsx`: reusable in-view entrance treatment with a reduced-motion path.
- Create `src/HeroDepth.jsx`: decorative layered botanical composition with fine-pointer parallax; no WebGL.
- Modify `src/main.jsx`: replace the old IntersectionObserver reveal effect, compose `MotionReveal`/`HeroDepth` into the public page, and retain every current handler and translated field.
- Replace `src/style.css`: implement the new public-page, reveal, hero, booking, and lookup styles without conflicting historical overrides.
- Leave `src/AdminDashboard.jsx`, `src/admin.css`, `src/i18n.js`, backend files, and `index.html` unchanged unless the implementation proves a specific existing translated section is missing.
- No unit or browser test runner is configured in this repository; use the production build and the focused browser smoke checks in Task 6 rather than adding unrelated test infrastructure.

## Task 1: Add the lightweight Motion dependency

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`

- [ ] **Step 1: Install Motion**

Run: `npm install motion`

Expected: `motion` is added to dependencies and the lockfile updates; no unrelated packages are added.

- [ ] **Step 2: Confirm the installed React entry point**

Run: `node -e "import('motion/react').then(() => console.log('motion/react ready'))"`

Expected: prints `motion/react ready`.

- [ ] **Step 3: Commit the dependency**

```bash
git add package.json package-lock.json
git commit -m "build: add Motion for landing page animation" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

## Task 2: Add reusable scroll reveals

**Files:**
- Create: `src/MotionReveal.jsx`

- [ ] **Step 1: Implement the reveal wrapper**

Create a wrapper with a default `div` element, forwarded `className`, and children. Use Motion's `useReducedMotion`, `motion.div`, and `whileInView` with `viewport={{ once: true, amount: 0.12 }}`. Animate from `{ opacity: 0, y: 20 }` to `{ opacity: 1, y: 0 }` over 0.65 seconds; use `initial={false}` and no transform when reduced motion is requested. Keep the final state readable if the reveal has already occurred.

```jsx
import { motion, useReducedMotion } from 'motion/react';

export default function MotionReveal({ children, className = '', delay = 0 }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.65, delay, ease: [0.2, 0.65, 0.25, 1] }}
    >
      {children}
    </motion.div>
  );
}
```

- [ ] **Step 2: Build to validate the Motion API and JSX**

Run: `npm run build`

Expected: Vite completes without import or JSX errors.

- [ ] **Step 3: Commit the wrapper**

```bash
git add src/MotionReveal.jsx
git commit -m "feat: add reduced-motion scroll reveals" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

## Task 3: Create the interactive CSS 3D hero layer

**Files:**
- Create: `src/HeroDepth.jsx`
- Modify: `src/main.jsx`

- [ ] **Step 1: Implement the hero depth component**

Create an `aria-hidden="true"` decorative component with three layered botanical shapes. Use Motion values and springs to map normalized pointer coordinates in `[-0.5, 0.5]` to small opposing rotations (maximum 5 degrees) and translations (maximum 10 pixels). Handle pointer movement only when `event.pointerType === 'mouse'`, normalize coordinates against the component bounds, and reset both values to zero on pointer leave. Do not add a canvas, WebGL dependency, or animation-only content.

```jsx
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';

export default function HeroDepth() {
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const x = useSpring(useTransform(pointerX, [-0.5, 0.5], [10, -10]), { stiffness: 120, damping: 22 });
  const y = useSpring(useTransform(pointerY, [-0.5, 0.5], [8, -8]), { stiffness: 120, damping: 22 });
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [5, -5]), { stiffness: 120, damping: 22 });
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-5, 5]), { stiffness: 120, damping: 22 });
  const leafX = useTransform(x, (value) => value * -0.5);
  const leafY = useTransform(y, (value) => value * -0.5);
  const leafTwoX = useTransform(x, (value) => value * 0.35);
  const leafTwoY = useTransform(y, (value) => value * 0.35);
  const handlePointerMove = (event) => {
    if (event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - bounds.left) / bounds.width - 0.5);
    pointerY.set((event.clientY - bounds.top) / bounds.height - 0.5);
  };
  const resetPointer = () => { pointerX.set(0); pointerY.set(0); };

  return (
    <div className="hero-depth" aria-hidden="true" onPointerMove={handlePointerMove} onPointerLeave={resetPointer}>
      <motion.span className="hero-depth-orbit" style={{ x, y, rotateX, rotateY }} />
      <motion.span className="hero-depth-leaf hero-depth-leaf-one" style={{ x: leafX, y: leafY }} />
      <motion.span className="hero-depth-leaf hero-depth-leaf-two" style={{ x: leafTwoX, y: leafTwoY }} />
    </div>
  );
}
```

- [ ] **Step 2: Integrate the component without removing the photo carousel**

Import `HeroDepth` in `src/main.jsx` and render it as a decorative overlay inside the existing `.photo-banner`. Keep `heroSlides`, `activeSlide`, slider controls, captions, and pause/focus behavior unchanged. Ensure the hero text and carousel controls remain above the decorative layer.

- [ ] **Step 3: Build and verify the component integration**

Run: `npm run build`

Expected: Vite completes; no Motion value or React import errors.

- [ ] **Step 4: Commit the hero interaction**

```bash
git add src/HeroDepth.jsx src/main.jsx
git commit -m "feat: add interactive CSS 3D hero depth" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

## Task 4: Recompose the public page and apply reveal boundaries

**Files:**
- Modify: `src/main.jsx`
- Modify: `src/MotionReveal.jsx` only if a wrapper prop is required by the composition

- [ ] **Step 1: Remove the old reveal side effect**

Delete the `useEffect` that queries `.hero-copy`, `.photo-banner`, `.portfolio-heading`, `.portfolio-card`, `.certificate-card`, `.sessions-heading`, `.offering`, `.quote-section`, `.cta-section`, and `.footer`, assigns `scroll-reveal` classes, and observes them with `IntersectionObserver`. Remove `useEffect` from React imports only if no remaining effect needs it; existing availability, event, language, and slider effects still require it.

- [ ] **Step 2: Wrap major page units and stagger repeated content**

Use `MotionReveal` around the hero copy, trust/ticker band, portfolio introduction, portfolio cards, certificates heading/grid, sessions heading, each offering, event block, testimonial, closing CTA, and footer. Use a short delay increment (0.08 seconds, capped at 0.24 seconds) within repeated card groups. Do not wrap the booking/lookup overlays in in-view animations.

- [ ] **Step 3: Keep the approved content order and all functional bindings**

The public `<main>` order must be: hero, ticker/trust band, May/profile/training/certificates, session offerings, upcoming events when present, testimonial, closing CTA. Keep the nav anchors `#home`, `#way-to-live`, `#sessions`, and `#about`; keep `openBooking`, `openBookingLookup`, session search, event rendering, and footer/dashboard links on their existing controls.

- [ ] **Step 4: Search for removed reveal machinery and verify important bindings**

Run: `rg -n 'IntersectionObserver|scroll-reveal|openBooking|openBookingLookup|sessionSearch|upcomingEvents|requestBookingLookupCode|searchCustomerBookings' src/main.jsx`

Expected: `IntersectionObserver` and `scroll-reveal` are absent; existing booking, lookup, search, and event symbols remain present.

## Task 5: Replace the accumulated styles with the approved responsive system

**Files:**
- Replace: `src/style.css`

- [ ] **Step 1: Define the visual tokens and base rules**

Use these core tokens: warm ivory `#F7F4EC`, deep forest `#18382F`, leaf `#738B68`, clay `#C9784A`, and muted text `#5D6A61`. Keep existing display/body font families and Myanmar font fallbacks. Add global box sizing, visible focus states, smooth anchor scrolling (disabled for reduced motion), and a centered responsive `.wrap`.

- [ ] **Step 2: Style the new landing composition**

Define distinct styles for navigation, hero copy, `.photo-banner`, carousel controls, `.hero-depth`, ticker, portfolio/profile, credentials, certificates, sessions/search/offering cards, public events, testimonial, CTA, and footer. Prefer an asymmetrical editorial grid and mixed background tones over a repeated three-column card template. Keep all existing dynamic data and copy readable at mobile widths.

- [ ] **Step 3: Style booking, lookup, confirmation, and errors**

Retain styling for `.booking-page`, `.booking-page-header`, `.booking-page-content`, `.booking-page-form`, `.booking-calendar-panel`, `.booking-details-panel`, calendar states, selected slots, `.booking-lookup-form`, lookup results/empty state, `.booking-page-confirmation`, `.booking-error`, and focus/disabled states. Use the same token palette as the redesigned landing page; preserve legible contrast and the current mobile single-column behavior.

- [ ] **Step 4: Add responsive, coarse-pointer, and reduced-motion behavior**

At widths below 900px collapse wide grids; below 640px use a single-column page, keep navigation usable, and remove parallax transforms. Under `(pointer: coarse)` or `(prefers-reduced-motion: reduce)`, remove hero depth movement. Keep reduced-motion scroll content visible and disable transitions/keyframes. Verify carousel slide transitions also respect reduced motion.

- [ ] **Step 5: Build and inspect for selector regressions**

Run: `npm run build`

Expected: Vite completes without errors.

Run: `rg -n '^(\\.booking|\\.calendar|\\.hero|\\.nav|\\.sessions|\\.portfolio|\\.public-events|\\.quote|\\.cta|\\.footer|\\.hero-depth|\\.motion)' src/style.css`

Expected: the redesigned public sections and all booking/lookup selector families have corresponding styles; no stale `.scroll-reveal` rule remains.

- [ ] **Step 6: Commit the stylesheet**

```bash
git add src/style.css
git commit -m "style: redesign wellbeing landing page" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

## Task 6: Validate the complete experience

**Files:**
- Verify: `src/main.jsx`, `src/HeroDepth.jsx`, `src/MotionReveal.jsx`, `src/style.css`
- Verify: `package.json`, `package-lock.json`

- [ ] **Step 1: Run the production build**

Run: `npm run build`

Expected: Vite writes a successful production build to `dist/`.

- [ ] **Step 2: Run the development app for visual checks**

Run: `npm run dev`

Expected: Vite and the local API start successfully. Open the Vite URL and inspect the page at desktop and mobile widths.

- [ ] **Step 3: Check visual behavior**

Verify the hero carousel still advances and its controls work; hero depth responds to mouse movement but remains static on touch; below-the-fold sections reveal once; reduced-motion mode makes all content visible without movement; navigation anchors still land on the correct sections; and English/Myanmar copy remains legible.

- [ ] **Step 4: Check preserved flows**

Open booking and verify date availability, service selection, booking totals, form errors, and confirmation remain functional. Open customer lookup and verify the email/code/results states still render. Search the session list and verify the empty state. Confirm upcoming event cards appear when the API returns events and that the admin dashboard link still targets `/admin`.

- [ ] **Step 5: Commit any final corrections**

```bash
git add src/main.jsx src/HeroDepth.jsx src/MotionReveal.jsx src/style.css package.json package-lock.json
git commit -m "fix: polish responsive wellbeing redesign" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
