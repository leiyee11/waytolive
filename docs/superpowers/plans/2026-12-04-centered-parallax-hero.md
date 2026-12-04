# Centered Parallax Hero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove visible copy from the full-bleed hero, center its carousel images, and add visible pointer-driven 3D depth to the photos and botanical details.

**Architecture:** Keep the existing React carousel and Motion dependency. Make `HeroDepth` the visual wrapper for slide figures and apply distinct Motion transforms to the photo plane and decorative layers. Keep controls and navigation outside the transformed photo plane.

**Tech Stack:** React, Motion, CSS, Vite.

---

## File map

- Modify `src/main.jsx`: remove hero text and slide captions; keep image alt text, carousel semantics, state handlers, controls, and navigation; put slide figures inside `HeroDepth`.
- Modify `src/HeroDepth.jsx`: accept slide figures as children and apply pointer-driven transforms to the photo and botanical layers at different depths.
- Modify `src/style.css`: center image crops, define photo-plane depth and stacking, and remove CSS used only by removed hero text. Preserve existing responsive and reduced-motion behavior.
- Do not change `src/i18n.js`, carousel data/state, booking flows, dependencies, or non-hero sections.

## Task 1: Remove hero copy and center the carousel

**Files:**
- Modify: `src/main.jsx`
- Modify: `src/style.css`

- [x] **Step 1: Remove the hero copy block and slide captions**

Replace the current hero section with the following structure. Keep the existing mouse/focus pause handlers and carousel button handlers:

```jsx
<section className="hero" id="home">
  <MotionReveal className="hero-art-reveal" delay={0.12}>
    <div
      className="hero-art photo-banner"
      role="region"
      aria-label={t('slideRegion')}
      aria-roledescription="carousel"
      onMouseEnter={() => setSliderPaused(true)}
      onMouseLeave={() => setSliderPaused(false)}
      onFocus={() => setSliderPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setSliderPaused(false);
      }}
    >
      {heroSlides.map((slide, index) => (
        <figure
          className={`banner-photo${activeSlide === index ? ' active' : ''}`}
          key={slide.image}
          aria-hidden={activeSlide !== index}
        >
          <img src={slide.image} alt={slide.alt} />
        </figure>
      ))}
      <HeroDepth />
      <div className="slider-controls">
        <button type="button" aria-label={t('previousPhoto')} onClick={() => moveSlide(-1)}><ChevronLeft size={18} /></button>
        <div className="slider-dots">
          {heroSlides.map((slide, index) => (
            <button type="button" key={slide.image} className={activeSlide === index ? 'active' : ''} aria-label={t('showPhoto', { number: index + 1 })} aria-pressed={activeSlide === index} onClick={() => setActiveSlide(index)} />
          ))}
        </div>
        <button type="button" aria-label={t('nextPhoto')} onClick={() => moveSlide(1)}><ChevronRight size={18} /></button>
      </div>
    </div>
  </MotionReveal>
</section>
```

The removed copy includes the eyebrow, headline, supporting paragraph, booking and approach links, and small note. Remove each `figcaption`; do not remove image `alt` text, the navigation booking action, or accessible carousel control labels.

- [x] **Step 2: Center each slide's image crop**

In `src/style.css`, change the image rule from:

```css
.banner-photo img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 54%; transform: scale(1.015); transition: transform 7s cubic-bezier(.2, .65, .25, 1); }
```

to:

```css
.banner-photo img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center; transform: scale(1.015); transition: transform 7s cubic-bezier(.2, .65, .25, 1); }
```

Replace the text-support gradient in `.banner-photo::after` with a subtle lower-edge tint that keeps the icon controls legible:

```css
.banner-photo::after {
  position: absolute;
  inset: 0;
  background: linear-gradient(0deg, rgba(18, 45, 34, .4), transparent 40%);
  content: '';
}
```

Remove the stronger mobile `.banner-photo::after` override so the photos remain bright and centered at every viewport.

- [x] **Step 3: Remove unused hero-copy and caption styles**

Remove the `.hero-copy`, `.hero h1`, `.hero h1 em`, `.hero-lede`, `.hero-actions`, `.hero-note`, `.avatar-stack`, `.hero .text-link`, `.hero .button-dark`, and `.banner-photo figcaption` rules and their mobile overrides. Remove `.hero-copy` and `.hero h1` from mixed selector lists. In the 1000px media query, keep the hero's `min-height` but remove the obsolete grid columns and gap. Keep the other heading selectors, `.text-link` rules used by event cards, and all carousel/navigation styles.

- [ ] **Step 4: Build and commit the text-free centered hero**

Run: `npm run build`

Expected: Vite completes successfully.

Run: `git diff --check`

Expected: no whitespace errors.

Commit:

```bash
git add src/main.jsx src/style.css
git commit -m "style: center text-free hero carousel"
```

## Task 2: Add photo-plane parallax in 3D

**Files:**
- Modify: `src/main.jsx`
- Modify: `src/HeroDepth.jsx`
- Modify: `src/style.css`

- [ ] **Step 1: Make `HeroDepth` wrap the slide figures**

Move the slide map from directly inside `.hero-art` into `<HeroDepth>`:

```jsx
<HeroDepth>
  {heroSlides.map((slide, index) => (
    <figure
      className={`banner-photo${activeSlide === index ? ' active' : ''}`}
      key={slide.image}
      aria-hidden={activeSlide !== index}
    >
      <img src={slide.image} alt={slide.alt} />
    </figure>
  ))}
</HeroDepth>
```

Keep `.slider-controls` as a sibling after `<HeroDepth>` so the controls do not move with the photos.

- [ ] **Step 2: Apply separate Motion transforms to the photo and botanical layers**

Update `src/HeroDepth.jsx` to accept `children`, remove `aria-hidden` from the wrapper so active slide alt text remains exposed, and use photo and detail transforms at separate depths:

```jsx
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';

export default function HeroDepth({ children }) {
  const reduceMotion = useReducedMotion();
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

  function handlePointerMove(event) {
    if (reduceMotion || event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - bounds.left) / bounds.width - 0.5);
    pointerY.set((event.clientY - bounds.top) / bounds.height - 0.5);
  }

  function resetPointer() {
    pointerX.set(0);
    pointerY.set(0);
  }

  const photoPlaneStyle = reduceMotion ? {} : { x, y, z: -28, rotateX, rotateY, scale: 1.06 };
  const orbitStyle = reduceMotion ? {} : { x, y, z: 42, rotateX, rotateY };
  const firstLeafStyle = reduceMotion ? {} : { x: leafX, y: leafY, z: 58 };
  const secondLeafStyle = reduceMotion ? {} : { x: leafTwoX, y: leafTwoY, z: 36 };

  return (
    <div className="hero-depth" onPointerMove={handlePointerMove} onPointerLeave={resetPointer}>
      <motion.div className="hero-depth-photo-plane" style={photoPlaneStyle}>
        {children}
      </motion.div>
      <motion.span className="hero-depth-orbit" style={orbitStyle} />
      <motion.span className="hero-depth-leaf hero-depth-leaf-one" style={firstLeafStyle} />
      <motion.span className="hero-depth-leaf hero-depth-leaf-two" style={secondLeafStyle} />
    </div>
  );
}
```

- [ ] **Step 3: Set up the 3D photo plane and layer order**

In `src/style.css`, give the photo wrapper a small overscan so tilting never exposes empty edges, and keep the botanical details above it:

```css
.hero-depth { position: absolute; z-index: 2; inset: 0; overflow: visible; pointer-events: auto; transform-style: preserve-3d; }
.hero-depth-photo-plane { position: absolute; z-index: 0; inset: -3%; transform-style: preserve-3d; }
.hero-depth-orbit, .hero-depth-leaf { z-index: 1; }
```

Keep the existing `.hero-art` perspective, slide crossfade, image zoom, and control stacking. The photo stage's `.hero-art { overflow: hidden }` clips the final scene. Keep `.hero-depth` overflow visible so its child planes retain their 3D depth. In the mobile `.hero-depth` rule, keep `pointer-events: none` but remove `opacity: .78`; the wrapper now contains the photos, so changing its opacity would dim them. Preserve the existing coarse-pointer and `prefers-reduced-motion` rules.

- [ ] **Step 4: Build and smoke-check the photo parallax**

Run: `npm run build`

Expected: Vite completes successfully.

Run: `git diff --check`

Expected: no whitespace errors.

Start Vite directly to avoid requiring the API port:

```bash
npx vite --host 127.0.0.1 --port 5180 --strictPort
```

In another terminal, run:

```bash
curl -fsS http://127.0.0.1:5180/ | grep -q '/src/main.jsx'
curl -fsS http://127.0.0.1:5180/src/main.jsx >/dev/null
curl -fsS http://127.0.0.1:5180/src/style.css | grep -q 'object-position: center'
```

Expected: all commands exit successfully. Stop the Vite process after the smoke check.

- [ ] **Step 5: Commit the 3D parallax update**

```bash
git add src/main.jsx src/HeroDepth.jsx src/style.css
git commit -m "feat: add 3d parallax to hero photos"
```
