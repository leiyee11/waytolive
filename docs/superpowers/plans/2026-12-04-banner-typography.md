# Hero Banner Typography Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the hero message a bold, modern sans-serif treatment while preserving its existing bilingual copy, supporting text, image carousel, and controls.

**Architecture:** Make a focused CSS-only typography change in `src/style.css`. Use the existing DM Sans and Myanmar sans-serif font assets; do not alter translation strings, hero markup, carousel state, or booking behavior.

**Tech Stack:** CSS, existing Google Font families, Vite.

---

## File map

- Modify `src/style.css`: update hero headline, emphasized line, supporting-copy sizing, and Myanmar-specific headline font rules.
- Leave `src/main.jsx`, `src/i18n.js`, `src/HeroDepth.jsx`, and all banner interactions unchanged.
- No unit or browser test runner is configured; validate with the production build and Vite smoke checks.

## Task 1: Restyle the hero message

**Files:**
- Modify: `src/style.css`

- [ ] **Step 1: Change the desktop headline to bold modern sans**

Update the `.hero h1` and `.hero h1 em` rules:

```css
.hero h1 {
  font-family: 'DM Sans', 'Noto Sans Myanmar', sans-serif;
  font-size: clamp(72px, 8vw, 116px);
  font-weight: 700;
  letter-spacing: -.065em;
  line-height: .94;
}
.hero h1 em {
  color: #f6cfaa;
  font-family: inherit;
  font-style: normal;
  font-weight: 700;
}
```

Keep the existing headline text color white and do not modify any translation values.

- [ ] **Step 2: Tune supporting copy and responsive headline sizing**

Use the following supporting-copy and breakpoint rules:

```css
.hero-lede {
  max-width: 390px;
  font-size: clamp(14px, 1.3vw, 17px);
  line-height: 1.75;
}
@media (max-width: 720px) {
  .hero h1 { font-size: clamp(56px, 12.5vw, 82px); letter-spacing: -.055em; line-height: .98; }
}
@media (max-width: 440px) {
  .hero h1 { font-size: clamp(50px, 15vw, 61px); }
}
```

Preserve the current hero spacing, CTA styles, carousel caption, and slider controls.

- [ ] **Step 3: Preserve Myanmar sans typography**

The existing `html[lang='my']` heading rule uses a serif Myanmar font. Add a more specific `.hero h1` override after that rule:

```css
html[lang='my'] .hero h1 {
  font-family: 'Noto Sans Myanmar', 'Myanmar Text', 'Padauk', sans-serif;
  font-weight: 700;
  line-height: 1.45;
  letter-spacing: 0;
}
```

Keep the serif Myanmar font for the other section headings.

- [ ] **Step 4: Build and verify the focused diff**

Run: `npm run build`

Expected: Vite completes successfully.

Run: `git diff --check`

Expected: no whitespace errors.

Confirm `src/i18n.js` and `src/main.jsx` are unchanged and `src/style.css` retains the mobile, reduced-motion, and banner-control rules.

- [ ] **Step 5: Commit the typography update**

```bash
git add src/style.css
git commit -m "style: set bold sans hero typography" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
