# Design: App-like Mantine shell, theme, and page redesign

**Date:** 2026-09-14  
**Status:** Approved for planning  
**Scope:** Full visual and layout redesign (theme + AppShell chrome + per-screen UI), without changing engine / streaming / API contract behaviour.

## Goal

Make the product feel like a **desktop/tablet app for board-game players**, not a narrow document website — while keeping **light and dark** colour schemes, **responsive** layouts, and a **navy / granatowy** primary accent.

Players must not need developer knowledge. Larger controls, clear navigation, and the same typeface on every device support use at a game table (arm’s length, touch, Mac and Windows).

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Visual character | Middle ground (“C”): moderate rounding (`lg` / ~12–16px), soft depth via surface colour + light shadow, no heavy glass/glow, no sharp utility-software corners |
| Delivery depth | Full redesign: theme + application chrome + each main screen in one effort |
| Desktop navigation | Left sidebar |
| Sidebar content | Icons + labels; user can collapse to icons-only |
| Narrow screens | Bottom tab bar (four primary destinations); no hamburger as the primary pattern |
| Colour schemes | Light and dark both supported (existing `auto` / switcher remain) |
| Primary colour | Custom navy scale (replace stock `indigo`) |
| Control size | Default `lg` for Button, TextInput, Textarea, Select, and similar |
| Typeface | **Plus Jakarta Sans**, bundled as local `woff2` for desktop; same files preferred on web (web may also load from the network). Must render identically on Mac and Windows without requiring internet on desktop |

## Architecture

### 1. Mantine theme (`apps/web/src/app/theme.ts`)

- `primaryColor` → custom `navy` (or equivalently named) 10-shade Mantine palette.
- `defaultRadius`: `lg` (or numeric ~12–16px).
- `fontFamily` / headings → Plus Jakarta Sans via theme + `@font-face` / `next/font/local`.
- Component `defaultProps`: larger sizes (`lg`) for interactive controls; `Paper`/`Card` favour filled surfaces over hard borders.
- Soft shadows tuned for light and dark; depth mainly from background layering (page → panel → elevated card).
- Keep slightly larger base `fontSizes` for table readability.

### 2. Font packaging

- Add licensed Plus Jakarta Sans `woff2` files under a repo path suitable for both Next and Electron (e.g. `apps/web/public/fonts/` or a shared static assets location consumed by the desktop shell).
- **Desktop:** always load from packaged local files; never depend on a CDN at runtime.
- **Web:** prefer the same local files; optional network fallback is allowed but must not be required for desktop.
- License attribution as required by the font OFL (or applicable license) in repo docs / about if needed.

### 3. Application chrome (`AppChrome` in `@bga/components`)

- Built on Mantine `AppShell`.
- **≥ `md`:** collapsible navbar (expanded = icon + label; collapsed = icons). Collapse preference persisted (e.g. `localStorage`).
- **&lt; `md`:** hide sidebar; show bottom tab bar with the four primary views.
- Primary destinations (existing routes): Learn, Check rule, Add game, Settings.
- Replace per-page `AppNav` (`SegmentedControl`) with chrome-owned navigation.
- Main area: full-height, layered background; content in cards/panels — not a narrow centred `Container size="md"` document.
- Touch targets roughly ≥ 44px where practical.

### 4. Route wiring

- Main player routes (`learn`, `check-rule`, `add-game`, `settings`, and related home/teach/rulebooks as applicable) render **inside** `AppChrome`.
- **Setup / init / uninstall** (and similar first-run or destructive flows): **outside** full chrome, or with minimal chrome (logo / back only) so navigation does not distract. Same theme tokens and large controls.

### 5. Per-screen UI (same change set)

- **Check rule (`RulesChat`):** game/expansions card on top; conversation as clear message blocks; sticky large composer (textarea + send / talk); answer and sources as soft cards.
- **Learn (`LessonPanel`):** same shell language; large step actions; status as prominent banners/progress, not tiny dimmed text.
- **Add game (`PdfDropZone` and related):** large drop tile; step cards; thick progress; `lg` actions; Alerts for errors.
- **Settings:** preference sections in cards (language, colour scheme, eval/uninstall entry points); large switchers.
- **Setup / uninstall:** single-column card flow; large primary actions; no bottom tabs / full sidebar.

Copy remains translation-driven (`en` + `pl`); engine still emits codes, not prose.

## Out of scope

- RAG engine behaviour, retrieval invariants, SSE contract, `AskRequest` / sources ordering.
- New product features unrelated to layout/visuals.
- Visual regression snapshot suite (rely on component tests + `pnpm preflight`).

## Testing

- Chrome: active route highlighting; desktop sidebar expand/collapse; bottom bar vs navbar by breakpoint.
- Update existing UI tests that assume `AppNav` / old structure; keep role/label-based queries (no CSS selectors).
- Theme/font: smoke that provider still mounts in test `render` helpers with the shared theme.
- `pnpm preflight` must pass before considering the work done.

## Success criteria

1. At a glance on desktop, the UI reads as an app (sidebar + panels), not a blog-width webpage.
2. On a phone-width window, the four main places are reachable from a bottom bar.
3. Light and dark both look intentional with navy accents.
4. Inputs and primary buttons are visibly larger than today’s defaults.
5. Plus Jakarta Sans is used on Mac and Windows desktop **without** network font downloads; web matches that face.
6. Player-facing flows stay in-app (no “open a terminal / edit config” paths introduced by this work).

## Implementation note

Implementation follows a separate plan (`docs/superpowers/plans/…`) after this spec is reviewed. Prefer incremental PRs inside the plan (theme → chrome → screens) only if the plan decomposes that way; the **product intent** remains the full redesign described here.
