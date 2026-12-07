# Changelog

All notable changes to Serene are documented here.

## 1.1.0 — 2026-12-07

Feature, accessibility, performance, and visual polish release since `1.0.0`.

### Added

- Configurable English / Simplified Chinese interface copy with shared server/client messages and English fallback.
- Optional article series with explicit order, index/detail pages, current position and series previous/next navigation.
- Chromium regression coverage for search, responsive reading, optional integrations, localization and series.
- Repeatable performance measurement and release artifact checks, with upgrade and release checklists.

### Fixed

- Search races after edits, clearing, closing and soft navigation; recoverable index/query failures and safe result rendering.
- Search keyboard/focus behavior and accessible status markup; composition events do not issue preedit queries.
- Contribution requests and late comment imports are bounded to the current page lifecycle; errors and stalled loading have readable fallbacks.
- Responsive homepage and card spacing, scrolling-navigation width, image zoom cleanup, footer row alignment, mobile credit stacking and copyright copy.
- Article cover size declarations now match the existing reading column, avoiding oversized responsive-image downloads.
- Footnote previews now match the percent-encoded ids that
  `mdast-util-to-hast` emits. Non-ASCII labels such as `[^注一]` had silently
  lost their preview, and a literal `%` in a label threw a `URIError` that
  emptied the article body while the build still exited 0
- `category` and `tags` are validated as URL segments and encoded in generated
  links (`encodeURIComponent`). Slashes, `.` / `..`, `%` (including pre-encoded
  values), control characters, and empty or whitespace values are rejected,
  while valid special characters (e.g. `c++`, `rock&roll`) and non-ASCII labels
  resolve cleanly
- Cover `src` and `source` are restricted to http(s), so an attribution link
  can no longer be a `javascript:` URL
- JSON-LD escapes `<`, so a title containing a closing script sequence no
  longer terminates the tag early
- `theme-color` follows the theme the reader chose rather than the OS
  preference, which contradicted the page after a manual switch
- Reading time counts CJK characters separately; Chinese posts reported one
  minute regardless of length. Hyphens no longer split words and tilde fences
  are stripped like backtick ones
- Dates render in UTC, so a build machine west of UTC no longer shows the
  previous day while the `datetime` attribute says otherwise
- A like rejected by the server with a 4xx or 5xx is rolled back instead of
  staying counted locally
- Avatar paths containing `%` no longer throw out of the colour extractor, and
  remote avatars are size-capped
- Hidden duplicate Waline list count header (`.wl-count`) and right-aligned sort controls inside `#waline-thread .wl-meta-head`
- Soft-navigation reveal cleanup strips `data-reveal` after swap and drops vertical `translateY` shifts on `vt-rise-in` to prevent transient text weight/blur shifts during Chromium view transitions

### Changed

- Waline's stylesheet and client bundle stay out of the build entirely while
  comments are disabled, cutting 22.4 KB of unused CSS from every article
- In-article images are uniformly lazy; the first one in document order was
  being marked high priority and competing with the cover for bandwidth
- Index pages show an empty state instead of a heading over blank space when
  there are no posts yet
- The 404 page is marked `noindex`
- Tool icons run through SVGO, and two unreferenced demo images are gone —
  one of them 26.5 MB, the largest object in the repository
- Blog post lists use `2px dashed` bordered cards with `0.75rem` vertical gaps; home Featured Projects uses a 2-column equal-height grid (`sm:auto-rows-fr`), compact project cards remove fixed `min-h` and tags with right-aligned action icons (`globe` for websites), and sticky header restore transitions are softened (`0.34s` / `0.46s`)

### Accessibility

- `#back-to-top` leaves the tab order while hidden
- The search input has a visible focus ring, and the panel border that stood
  in for it now meets the 3:1 contrast a focus indicator needs
- Reduced motion reaches view transitions and cancels transition delays
- Touch targets: project card icon buttons and the compact like button reach
  44px on coarse pointers
- Post meta tags dropped an opacity that put them at 2.86:1
- Collapsible and non-collapsible callouts share the same narrow-screen
  padding
- Tool groups use explicit unique heading IDs (`aria-labelledby`) rather than
  deriving IDs from display titles, preventing duplicate or non-ASCII heading
  collisions

### Configuration and compatibility

- New `uiLocale: 'en' | 'zh-CN'` defaults to English; `locale` and `dateLocale` keep independent meanings.
- Navigation supports `labelKey`; existing explicit labels retain priority.
- New optional `series: { id, title, order }` requires no migration for ordinary posts. Series IDs determine `/series/<id>` URLs.
- Series articles use reading order instead of chronological bottom navigation; production drafts remain excluded.
- pnpm is the package manager; use the committed lockfile and repository version pin.
- No newly enabled external service. Waline remains off; the existing demo contribution widget must be configured or disabled by the site owner.

### Verification

- Local `pnpm run check` (65 files, 0 errors/warnings/hints), `pnpm run build` (27 pages + Pagefind index), and `pnpm run build:fixtures` passed on `2026-12-07`.
- Local `playwright test` could not launch headless Chromium because the local Playwright Chromium executable was not installed; remote CI and human screen-reader acceptance remain open.

## 1.0.0 — 2026-07-27

First stable release.

- **One page family**: every route opens with a centered serif title and an
  italic subtitle; layouts are open on the paper — hairlines and whitespace
  instead of boxed panels
- **Home**: centered masthead (avatar, name, configurable motto, socials)
  with About / Posts / Projects sections and compact project cards
- **Reading experience**: centered 44rem column, left-margin accordion table
  of contents with a sliding marker, three-dot section breaks, end-of-article
  seal, old-style figures, and optional MDX sidenotes
- **Blog lists**: open entries — title, excerpt, meta and tags beside a
  small square thumbnail; underlined index navigation and tag cloud (no pill
  boxes)
- **Header**: transparent over the page top, then a floating blurred capsule
  that tightens as you scroll; brand on the left, underlined nav grouped with
  the tools on the right, links prefetched on hover
- **Site-wide ambience**: single-accent mist (morning light / moonlight) and
  sub-perceptual paper grain
- **Two papers**: warm paper in the light; warm charcoal "night paper" in
  the dark, lifted off pure black for long reads
- **About**: type-specimen tools list — grayscale inline icons that regain
  color on hover, grouped under mono eyebrows
- **Archive** as a book's table of contents: serif year chapter heads and
  dot-leader rows
- **404** as an intentionally blank leaf
- One reading measure (`--container-reading`, 44rem) shared by every route
- Pagefind static search (⌘K), RSS, sitemap, Open Graph + JSON-LD, dark mode
  with a circular reveal
- Optional Waline comments and like counts; optional GitHub contribution
  calendar
- System font stacks throughout — zero font downloads; a single small client
  module, no framework runtime
