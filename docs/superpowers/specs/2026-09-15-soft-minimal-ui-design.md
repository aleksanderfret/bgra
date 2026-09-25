# Design: Soft-minimal UI pass (vivid navy, floating stage)

**Date:** 2026-09-15  
**Status:** Approved for planning (approach C); plan critically revised 2026-09-15  
**Builds on:** [`2026-09-14-mantine-app-chrome-design.md`](./2026-09-14-mantine-app-chrome-design.md)  
**Reference:** User screenshot — light soft-UI dashboard (airy page, floating rounded main stage, large radii, soft shadows). Accent direction: **vivid blue/navy**, not purple-forward gradients.

## Goal

Second visual pass so the product feels **light, modernist, minimal** — like the reference — while keeping:

- Existing **route layout** (left sidebar ≥ `md`, bottom tabs &lt; `md`, four primary destinations)
- **Light and dark** schemes
- **Player-first** large controls and Plus Jakarta Sans
- No engine / SSE / API contract changes

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Delivery depth | **C** — theme + AppChrome stage + per-screen redesign in one effort |
| Chrome colour | Light mode → light chrome; dark mode → correspondingly dark chrome |
| Chrome material | Subtle transparency (soft glass-ish, no heavy blur/glow spectacle) |
| Main content | Always inside a **large floating rounded stage** (like the white dashboard shell on the reference) |
| Accent | Vivid navy/royal blue scale (livelier than current muted navy); **no** purple-to-indigo as the brand language |
| Radii | Stage ~28–32px; cards/papers ~16–20px; controls ~12–16px; search-like inputs may use pill (`xl`) |
| Depth | Soft diffuse shadows + surface layering; prefer no hard borders |
| Spacing | Generous padding/gaps like the reference (airy, not dense) |
| Nav active state | Weight + accent colour (and soft tint), **not** a solid dark navy block |
| Typeface | Unchanged: Plus Jakarta Sans local |

## Visual tokens (target)

### Surfaces

| Token | Light | Dark |
| --- | --- | --- |
| Page / app bg | Cool light gray (~`#F2F4F7`) | Deep navy-tinted (~`#0c111c` family, retune if needed) |
| Chrome bg | Near-white / translucent over page | Near-panel translucent over page |
| Stage (main shell) | White `#FFFFFF` + soft shadow | Elevated dark panel + soft shadow |
| Panel / card | White or slight off-white | Elevated dark surface |
| Input fill | Soft gray filled (no heavy border) | Slightly lifted dark fill |

### Accent (`navy` primary)

Replace the current muted scale with a **livelier** blue/navy tuple (exact hexes locked in the plan Task 1). Primary shade for light ~ vivid mid-blue; dark mode uses a lighter shade of the same scale for contrast on dark surfaces.

### Shadows

Diffuse, low-opacity, larger blur (reference feel: cards “float”). Retune `theme.shadows.sm|md|lg`; stage uses `md`/`lg`.

### Radius

Bump theme `defaultRadius` and component defaults from current tight `sm` toward **`lg` / `xl`** as above. Stage radius is a dedicated CSS variable (e.g. `--bga-stage-radius`).

## Architecture

### 1. Theme (`apps/web/src/app/theme.ts`)

- New vivid `navy` palette + surface `other` tokens (`pageBg`, `panelBg`, `chromeBg`, `inputBg`, optionally `stageBg` / `stageShadow`).
- `cssVariablesResolver` exposes `--bga-*` including stage tokens.
- Component defaults: larger radii, soft Paper/Card (no border), filled inputs, soft shadows.
- Keep control `size: lg` defaults.

### 2. AppChrome stage (`packages/components/src/app-chrome/`)

- Keep AppShell structure (navbar / footer tabs / main).
- Page background = `--bga-page-bg`.
- Navbar/footer: translucent `--bga-chrome-bg`; active nav = accent + weight, not solid navy slab.
- `AppShell` uses **`padding={0}`**; `AppShell.Main` hosts a **stage** wrapper: rounded, shadowed, `--bga-stage-bg`.
- The stage is the **scrollport** inside chrome so sticky composers (Check rule) stick correctly.
- Mobile: stage sits above bottom tabs; catch-up bar offset still respects `--bga-bottom-chrome`.
- Chrome translucency: solid `chromeBg` token + CSS `color-mix` (do not store half-transparent hex in theme `other`).

### 3. Per-screen redesign (same change set)

All player screens adopt soft cards, generous spacing, and stage-aware layouts (no narrow “document website” feel).

| Screen | Direction |
| --- | --- |
| Check rule (`RulesChat`) | Soft game card; message bubbles/blocks; sticky large composer (pill/soft bar) |
| Learn (`LessonPanel`) | Soft step cards; prominent status; large actions |
| Add game (`PdfDropZone` + page) | Hero drop card; step/progress cards |
| Settings | Dashboard-like preference cards with airy padding |
| Eval | Same card language, developer-facing content unchanged |
| Setup / uninstall (outside chrome) | Single-column soft card flow; same tokens |

Copy remains `en` + `pl` catalogues only.

## Out of scope

- Engine, retrieval, SSE, API contract
- New product features / new routes
- Changing the four primary nav destinations
- Electron splash typeface
- Visual regression snapshot suite

## Testing

- Update theme resolver tests for new tokens.
- AppChrome: stage present; light/dark chrome contrast; active nav without solid slab; mobile tabs + stage.
- Screen tests: keep role/label queries; adjust only if structure/copy wrappers change.
- `pnpm preflight` before done.

## Success criteria

1. Light mode: airy gray page, translucent light chrome, white floating stage, vivid blue accents.
2. Dark mode: correspondingly dark translucent chrome + elevated stage; same radii/spacing language.
3. Sidebar / bottom tabs behaviour unchanged functionally.
4. Check rule / Learn / Add game / Settings feel redesigned (not only recolored).
5. No hardcoded UI strings; no engine behaviour changes.
6. `pnpm preflight` passes.
