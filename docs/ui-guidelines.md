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

## Layout rules (from the 2026-12 UI audit)

Fixed column counts broke the app at laptop widths: once the 256px sidebar is
subtracted at 1024px, `md:grid-cols-5` / `lg:grid-cols-6` leave ~100px tracks
and KPI amounts such as `RM 508,190` clip. Use the shared fluid grids in
`app/globals.css` instead of fixed column counts for card grids:

- `.stat-grid` - detail-page stat cards, `minmax(11rem, 1fr)`.
- `.kpi-grid` - dashboard KPIs, `minmax(11.5rem, 1fr)`.
- `.action-grid` - quick-action tiles, `minmax(13rem, 1fr)`.

They use `repeat(auto-fill, minmax(min(100%, N), 1fr))`, so cards reflow to
fewer columns instead of squeezing text, and never overflow under ~320px.

Shell rules:

- The content column next to the sidebar needs `min-w-0`; without it a wide
  table sets the flex item's min-content width and pushes the whole page
  sideways (`Dashboard`, `Receivables`, `Stock` used to scroll horizontally at
  1024px).
- `main` already has `overflow-x-hidden`, so tables scroll inside their own
  `overflow-x-auto` wrapper once the column is constrained.
- The topbar trims secondary labels with breakpoints (`Vibe Accounting
  Malaysia` and the user email/role only show at `lg`, the search field keeps
  `min-w-0 flex-1`). At 768px and below the sidebar is hidden.
- `DataTable` and the dashboard tables wrap in `overflow-x-auto`; numerical
  cells use `tabular-nums` and right alignment so amounts line up.

### Auditing

The overflow audit runs over CDP against the OpenClaw-managed Edge
(`CDP_PORT`, default 18800). Each route is measured at 1440/1280/1024/900/768/
600px; an element counts as overflowing when `scrollWidth > clientWidth + 2`
with `overflow-x: visible`. Console errors are checked separately.

```sh
node scripts/ui-audit.mjs 1024            # all sidebar routes
node scripts/ui-audit.mjs 1024 /reports  # one or more routes
node scripts/ui-audit-details.mjs 1024    # detail pages discovered from list pages
node scripts/ui-audit-modal.mjs 1024      # each page's primary "New ..." modal
node scripts/ui-audit-console.mjs         # console errors (401/404) per route
node scripts/cdp-login.mjs                # refresh the browser session token
node scripts/seed-ui-smoke.mjs            # large-value invoice so detail pages have data
```

Last run (2026-12-22, seeded invoice at RM 2,394,812.50): 0 overflowing routes at
1440/1280/1024/900/768/600, 0 overflowing detail pages at 1024/768, 0
overflowing modals, 0 console errors across 24 routes.

## Mobile navigation

Below `md` the sidebar is hidden, so the topbar shows a menu button
(`aria-label="Open navigation"`) that opens a left drawer (`MobileSidebar` in
`components/sidebar.tsx`). The drawer is a `role="dialog"` with a backdrop,
closes on Escape / backdrop / link click / route change, locks body scroll
while open, and is rendered only below `md`. The same `SidebarNav` markup is
shared by the desktop sidebar and the drawer, so active highlighting stays
identical. At 320px a long audit-log entity label still overflowed; those
cells now use `break-all` / `break-words`.

Verified with `node scripts/cdp-mobile-nav.mjs` (390/320/768/1024 widths: menu
visible only below md, drawer opens with 23 links, navigation closes it,
exactly one active item) and the overflow audit at 390/320 (0 routes).

### Navigation gotchas

- Use `next/link` for every internal link. A plain `<a href="/payables/...">`
  ignores `basePath`, so when the app is served under a prefix the link leaves
  the app. All list tables (payables, receivables, debit / credit notes,
  payments, purchase, sales, recurring) now use `<Link>`.
- Same for raw `fetch`: build URLs from `NEXT_PUBLIC_API_URL`, not a hard-coded
  `/api/...` (audit-log CSV export and the recurring invoice preview had this
  bug).
- `basePath` comes from `NEXT_BASE_PATH` in `infra/.env` and is **baked in at
  build time** (it lands in `.next/routes-manifest.json`), so changing it
  requires `docker compose build web`, not just a restart. The default is
  empty, which serves the app at the domain root.
- The sidebar highlights exactly one item: the most specific href matching the
  current path (prefix matching lit up both `Supplier Bills` and `Supplier
  Payments` on `/payables/payments`).
- Check with `node scripts/cdp-linkscan.mjs` (0 un-prefixed internal links) and
  `node scripts/cdp-linktest.mjs` (one active sidebar item per route).

### Session and health gotchas

- `ApiClient.request` resolves the token lazily via `authToken()`, falling back
  to `localStorage` so queries fired before `ProtectedShell`'s effect do not
  return 401 on first load.
- The liveness probe hits `/health` (outside the `/api` prefix); the Next
  rewrite in `next.config.mjs` maps it to NestJS `/health`. Without it the
  topbar shows Offline and logs a 404 on every route. Under a non-empty
  `NEXT_BASE_PATH` the probe path is prefixed accordingly.
- The rewrite target comes from `API_ORIGIN`, also baked at build time. Its
  default in `next.config.mjs` is `http://127.0.0.1:3004`, a host dev port
  that does not exist inside the container, so compose passes
  `API_ORIGIN=http://api:3000` as a build arg. A runtime env var cannot
  change either value.
- The audit scripts must run against a logged-in tab. After a restart or token
  expiry, run `cdp-login.mjs` (it refreshes the token and reloads).
- A JS confirm dialog left open blocks the tab for all CDP calls; dismiss it via
  the browser tool (`dialog accept=false`) before auditing.

## Reference

- Modern web guidance: <https://developer.chrome.com/docs/modern-web-guidance>
- Container queries / `:has()` can replace JS state toggles where it simplifies
  the code; prefer them over layout JavaScript.
