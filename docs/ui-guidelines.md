# UI guidelines

The Gigaleon / Vibe landing page and app chrome follow the modern web guidance
from <https://developer.chrome.com/docs/modern-web-guidance>. Keep these rules
in mind when touching the UI.

## What we apply

- **Baseline HTML first.** Semantic landmarks (`<main>`, `<header>`, `<section
  aria-label>`), real links for navigation, and `<button>` for actions. No
  div-with-click-handler navigation.
- **Responsive by default.** Fluid spacing and type with `clamp()`,
  `minmax()`/`auto-fit` grids, and no fixed pixel widths for containers.
- **CSS custom properties + `prefers-color-scheme`.** One token block for
  colours/radius/shadow, light and dark variants defined together. Users get
  their OS preference without a toggle.
- **`prefers-reduced-motion`.** Every transition/animation is disabled or
  reduced when the user asks for less motion.
- **View Transitions API.** The choice page uses `document.startViewTransition`
  for the hand-off between pages, guarded with a feature check and a
  reduced-motion override.
- **`color-scheme` meta + CSS.** Declared once so form controls and scrollbars
  match the theme.
- **Accessible focus.** `:focus-visible` outlines with a contrasting colour and
  an offset; hover and focus states are identical so keyboard users see the
  same affordance.
- **Progressive enhancement.** The choice page works without JavaScript; the
  transition script only upgrades the navigation.

## Reference

- Modern web guidance: <https://developer.chrome.com/docs/modern-web-guidance>
- Container queries / `:has()` can replace JS state toggles where it simplifies
  the code; prefer them over layout JavaScript.
