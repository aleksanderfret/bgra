# Soft-Minimal UI Pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the app look light, modernist, and soft-minimal (floating stage, translucent chrome, vivid navy accent, large radii) while keeping the existing sidebar/bottom-tabs layout and both colour schemes — without changing engine/SSE/API behaviour.

**Architecture:** Retune [`apps/web/src/app/theme.ts`](apps/web/src/app/theme.ts) tokens; wrap `AppShell.Main` children in a floating stage inside [`AppChrome`](packages/components/src/app-chrome/AppChrome.tsx); redesign player surfaces (RulesChat, LessonPanel, PdfDropZone, Settings, Setup/Uninstall) to soft cards and airy spacing.

**Tech Stack:** Next.js 16 App Router, Mantine 9, Vitest 4 + Testing Library, Plus Jakarta Sans (already local), i18n `en`/`pl`.

**Spec:** [`docs/superpowers/specs/2026-09-15-soft-minimal-ui-design.md`](../specs/2026-09-15-soft-minimal-ui-design.md)

---

## Critical review — gaps in v1 (and how this revision closes them)

| Problem in v1 | Risk | Lock in this revision |
| --- | --- | --- |
| `AppShell padding="md"` **and** stage `margin` | Double inset; cramped mobile | **`padding={0}`** on `AppShell`; only `.stage` has margin (`md` desktop, tighter bottom on mobile) |
| Stage `overflow: auto` + RulesChat `position: sticky` composer | Sticky sticks to wrong box / composer clips | Stage is **the only** scrollport inside chrome; composer stays `sticky; bottom: 0` **inside** stage; retarget composer CSS to `--bga-stage-bg` and stage padding (no negative `md` hacks tied to old page padding) |
| `--bga-stage-shadow` listed but never set | Dead token | Set in `cssVariablesResolver` to `var(--mantine-shadow-md)` (or the md shadow string) |
| `chromeBg` table mixed “translucent CSS” with theme `other` | Agents invent half-alpha hexes | `other.chromeBg` = **solid** `#ffffff` / `#121929`; **one** `color-mix` in CSS only |
| `panelBg === stageBg` both `#fff` | Cards invisible without shadow | Keep same fill; **require** Paper/Card `shadow: 'sm'` defaults; nested cards may use `shadow: 'sm'` only (reference style). Do **not** add hard borders |
| Tasks 3–4 said “redesign” without override audit | Leftover `radius="sm"` keeps old look | Explicit grep+replace list for `radius="sm"` on Papers in scoped files |
| `NavLink color="gray"` in TSX | CSS active navy fights gray variant | Change to `color="navy"` + `variant="subtle"` |
| Collapse `ActionIcon` had white-on-navy CSS | After light chrome, icon unreadable or still forced white | Remove white icon CSS; `ActionIcon` `color="navy"` `variant="subtle"` |
| GamePicker / EngineReadinessBanner omitted | Inconsistent controls / blue alerts | In Task 3: GamePicker inherits theme; readiness Alerts use `color="navy"` where status (not error) |
| Dark shadows use `rgba(15,23,42,…)` | Muddy on dark stage | Keep theme shadows for light; dark scheme uses slightly stronger white-tint via optional `--bga-stage-shadow` override in dark resolver **or** accept Mantine shadows (document choice: **same shadow tokens**; stage still readable via bg contrast) |
| Mobile stage + footer + catch-up | Overlap / tiny content | Stage `margin-bottom` respects footer; keep `--bga-bottom-chrome`; catch-up bar formula unchanged |
| Task 2 test had placeholder comments | Plan failure | Single locked assertion via `data-bga-stage` |
| Approach C underspecified for Eval | Drift | Eval: same padding/radius language only (no widget dashboard) — explicit |
| `backdrop-filter` | Heavy on low-end | Cap `blur(8px)`; OK to omit if Electron paints poorly — **prefer keep 8px** |

---

## Global Constraints

- No hardcoded UI copy — `en` + `pl` `common.json` in the same change; `i18n/locales.test.ts` must pass
- Player-first; `FC<Props>`, named handlers, no inline JSX callbacks, no `any`
- Engine / streaming / `AskRequest` / sources — no behaviour changes
- **Do not auto-commit**; commit only if the user asks
- UI tests: role / label / text — `data-bga-stage` allowed as structural hook (same class of hook as `data-library-catch-up`)
- Accent stays **navy/blue** — no purple-indigo brand gradients
- Do not change routes, nav destinations, or `(main)` membership

---

## Locked implementation choices

### Colour — vivid navy

```ts
const navy: MantineColorsTuple = [
  '#e8f1ff', // 0
  '#d0e4ff', // 1
  '#a8cbff', // 2
  '#75a8ff', // 3
  '#4586ff', // 4
  '#2f6fff', // 5 — dark-scheme primaryShade
  '#1a56e8', // 6 — light-scheme primaryShade
  '#1646c2', // 7
  '#13389a', // 8
  '#0f2b72', // 9
];
```

- `primaryColor: 'navy'`
- `primaryShade: { light: 6, dark: 5 }`
- Keep existing navy-tinted `dark` scale unless a screen becomes unreadable; no drive-by palette rewrite

### Surfaces (`theme.other` = solids only)

| Token | Light | Dark |
| --- | --- | --- |
| `pageBg` | `#f2f4f7` | `#0c111c` |
| `chromeBg` | `#ffffff` | `#121929` |
| `stageBg` | `#ffffff` | `#1a2233` |
| `panelBg` | `#ffffff` | `#1a2233` |
| `inputBg` | `#eef1f6` | `#252d40` |

### CSS variables (`cssVariablesResolver`)

Light **and** dark must set:

- `--mantine-color-body` → `pageBg`
- `--bga-page-bg`, `--bga-panel-bg`, `--bga-chrome-bg`, `--bga-input-bg`, `--bga-stage-bg`
- `--bga-stage-radius`: `1.75rem` (28px)
- `--bga-stage-shadow`: use the **same string** as `theme.shadows.md`

### Radius

| Surface | Value |
| --- | --- |
| `defaultRadius` | `'lg'` |
| Paper / Card / Alert / Fieldset | `'xl'` |
| Button / TextInput / Textarea / Select / InputBase / ActionIcon / NativeSelect | `'lg'` |
| Checkbox | `'md'` |
| Switch / SegmentedControl | keep usable (`xl` / `lg`) |
| Stage | `var(--bga-stage-radius)` = `1.75rem` |

### Shadows

```ts
shadows: {
  sm: '0 2px 8px rgba(15, 23, 42, 0.04)',
  md: '0 8px 28px rgba(15, 23, 42, 0.06)',
  lg: '0 16px 48px rgba(15, 23, 42, 0.08)',
},
```

### Chrome behaviour

- Light chrome: translucent white over `pageBg`
- Dark chrome: translucent `#121929` over `pageBg`
- Active nav: `font-weight: 700`, `color: var(--mantine-color-navy-filled)`, background `color-mix(in srgb, var(--mantine-color-navy-filled) 12%, transparent)` — **never** a solid navy block / white-on-navy
- Inactive: `var(--mantine-color-dimmed)`, weight 500

### Stage / scroll / sticky (non-negotiable)

```
AppShell padding={0}
  Main.flex column, min-height 0, bg transparent
    .stage  flex 1; min-height 0; overflow auto; margin; radius; stageBg; stage-shadow
      {children}   ← RulesChat sticky composer scrolls/sticks inside HERE
```

- Desktop stage margin: `var(--mantine-spacing-md)` all sides
- Mobile (`max-width: 61.99em`): margin `sm` / `md`; bottom margin `sm` so footer tabs + stage don’t waste height
- Do **not** put `overflow: hidden` on `.stage` in a way that clips sticky without scrolling — use `overflow: auto`

### Composer CSS (Task 3 must update)

Current [`RulesChat.module.css`](packages/components/src/rules-chat/RulesChat.module.css) uses `radius-sm` and negative `spacing-md` margins. Replace with:

```css
.composer {
  position: sticky;
  bottom: 0;
  z-index: 5;
  padding: var(--mantine-spacing-md) var(--mantine-spacing-lg);
  background: color-mix(in srgb, var(--bga-stage-bg) 92%, transparent);
  backdrop-filter: blur(8px);
  box-shadow: var(--mantine-shadow-sm);
  border-radius: var(--mantine-radius-xl) var(--mantine-radius-xl) 0 0;
}
```

No negative horizontal margins unless page padding is reintroduced — prefer composer full width of stage content column.

### AppShell / NavLink code locks

- `AppShell` `padding={0}` `withBorder={false}`
- `NavLink`: `variant="subtle"` `color="navy"`
- Collapse `ActionIcon`: `variant="subtle"` `color="navy"` `size="lg"`

```mermaid
flowchart TB
  pageBg["pageBg"] --> chrome["chrome color-mix + blur 8px"]
  pageBg --> main["Main padding 0"]
  main --> stage["stage scrollport"]
  stage --> pages["page Stack maw + cards"]
  stage --> sticky["sticky composer"]
```

---

## File map

| Area | Action |
| --- | --- |
| Theme | `apps/web/src/app/theme.ts`, `theme.test.ts` |
| AppChrome | `AppChrome.tsx`, `AppChrome.module.css`, `AppChrome.test.tsx` |
| RulesChat | `RulesChat.tsx`, `RulesChat.module.css` (+ `.d.ts` if class names change) |
| Conversation / Answer / Lesson | `ConversationLog.tsx`, `AnswerPanel.tsx`, `LessonPanel.tsx` — bump `radius="sm"` → omit or `xl` |
| PdfDropZone | `PdfDropZone.tsx` — hero radius, drop styles |
| Pages | `SettingsPage`, `HomePage`, `TeachPage`, `RulebooksPage`, `EvalPage`, `SetupPage`, `UninstallPage` — padding/gaps; Settings Papers → `xl` |
| Setup / Uninstall panels | Soft card shell if page-level Paper is insufficient |
| GamePicker | No API change; inherits Input defaults |
| EngineReadinessBanner | Status alerts `color="navy"` (keep yellow/orange for unavailable/offline) |
| LibraryCatchUpBar | No formula change unless stage margin breaks clearance (verify in Task 5) |

---

### Task 1: Vivid navy theme + surface tokens

**Files:**
- Modify: `apps/web/src/app/theme.ts`
- Modify: `apps/web/src/app/theme.test.ts`

**Interfaces:**
- Consumes: `createTheme`, `CSSVariablesResolver`, existing `ThemeSurfaceColors`
- Produces: `ThemeSurfaceColors` includes `stageBg`; resolver emits stage + radius + shadow vars; vivid `navy`; `defaultRadius: 'lg'`

- [ ] **Step 1: Rewrite `theme.test.ts` expectations**

```ts
import { DEFAULT_THEME, mergeMantineTheme } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import { cssVariablesResolver, theme } from './theme';

describe('cssVariablesResolver', () => {
  it('exposes soft-minimal surface tokens for light and dark', () => {
    const fullTheme = mergeMantineTheme(DEFAULT_THEME, theme);
    const resolved = cssVariablesResolver(fullTheme);

    expect(fullTheme.colors.navy[6]).toBe('#1a56e8');
    expect(fullTheme.colors.navy[5]).toBe('#2f6fff');
    expect(fullTheme.primaryShade).toEqual({ light: 6, dark: 5 });
    expect(fullTheme.defaultRadius).toBe('lg');

    expect(resolved.light).toMatchObject({
      '--mantine-color-body': '#f2f4f7',
      '--bga-page-bg': '#f2f4f7',
      '--bga-panel-bg': '#ffffff',
      '--bga-chrome-bg': '#ffffff',
      '--bga-stage-bg': '#ffffff',
      '--bga-input-bg': '#eef1f6',
      '--bga-stage-radius': '1.75rem',
    });
    expect(resolved.light['--bga-stage-shadow']).toBe(fullTheme.shadows.md);

    expect(resolved.dark).toMatchObject({
      '--mantine-color-body': '#0c111c',
      '--bga-page-bg': '#0c111c',
      '--bga-panel-bg': '#1a2233',
      '--bga-chrome-bg': '#121929',
      '--bga-stage-bg': '#1a2233',
      '--bga-input-bg': '#252d40',
      '--bga-stage-radius': '1.75rem',
    });
    expect(resolved.dark['--bga-stage-shadow']).toBe(fullTheme.shadows.md);
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

Run: `pnpm --filter web exec vitest run src/app/theme.test.ts`  
Expected: FAIL (old navy / missing stage keys)

- [ ] **Step 3: Implement `theme.ts`**

1. Replace `navy` with locked tuple; `primaryShade: { light: 6, dark: 5 }`
2. Extend `ThemeSurfaceColors` + `MantineThemeOther` with `stageBg`
3. `other`: locked solids including `stageBg`
4. `defaultRadius: 'lg'`; locked shadows
5. Component defaults:
   - Controls: `{ size: 'lg', radius: 'lg' }` (Checkbox `radius: 'md'`)
   - Paper/Card: `radius: 'xl'`, `withBorder: false`, `shadow: 'sm'`, bg `var(--bga-panel-bg)`
   - Alert/Fieldset: `radius: 'xl'`
6. Resolver: emit all `--bga-*` listed above; `--bga-stage-shadow: mantineTheme.shadows.md`

- [ ] **Step 4: Run theme test — PASS**

Run: `pnpm --filter web exec vitest run src/app/theme.test.ts`

- [ ] **Step 5: Stop — no auto-commit**

---

### Task 2: Floating stage + translucent chrome

**Files:**
- Modify: `packages/components/src/app-chrome/AppChrome.tsx`
- Modify: `packages/components/src/app-chrome/AppChrome.module.css`
- Modify: `packages/components/src/app-chrome/AppChrome.test.tsx`

**Interfaces:**
- Consumes: `--bga-page-bg`, `--bga-chrome-bg`, `--bga-stage-bg`, `--bga-stage-radius`, `--bga-stage-shadow`
- Produces: `[data-bga-stage]` wrapper; light/dark translucent chrome; navy active nav

- [ ] **Step 1: Add stage test (locked assertion)**

```tsx
it('renders main content inside the floating stage', () => {
  mockMatchMedia(true);
  render(
    <AppChrome>
      <p>stage-child</p>
    </AppChrome>,
    'en',
  );
  expect(screen.getByText('stage-child').closest('[data-bga-stage]')).not.toBeNull();
});
```

Keep existing desktop/mobile nav tests green after chrome colour change (queries are role-based).

- [ ] **Step 2: Run AppChrome tests — expect new test FAIL**

Run: `pnpm --filter @bga/components exec vitest run src/app-chrome/AppChrome.test.tsx`

- [ ] **Step 3: Replace `AppChrome.module.css`**

Implement at least:

```css
.shell {
  flex: 1;
  min-height: 0;
  height: 100%;
}

.shellRoot {
  background: var(--bga-page-bg, var(--mantine-color-body));
}

.navbar,
.footer {
  background: color-mix(in srgb, var(--bga-chrome-bg) 78%, transparent);
  backdrop-filter: blur(8px);
  border: none;
  color: var(--mantine-color-text);
}

.navbar :global(.mantine-NavLink-root) {
  color: var(--mantine-color-dimmed);
  font-weight: 500;
  border-radius: var(--mantine-radius-lg);
}

.navbar :global(.mantine-NavLink-root[data-active]) {
  color: var(--mantine-color-navy-filled);
  background: color-mix(in srgb, var(--mantine-color-navy-filled) 12%, transparent);
  font-weight: 700;
}

.navbar :global(.mantine-ActionIcon-root) {
  color: var(--mantine-color-dimmed);
}

.main {
  background: transparent;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.stage {
  flex: 1;
  min-height: 0;
  margin: var(--mantine-spacing-md);
  border-radius: var(--bga-stage-radius, 1.75rem);
  background: var(--bga-stage-bg);
  box-shadow: var(--bga-stage-shadow, var(--mantine-shadow-md));
  overflow: auto;
}

.navStack {
  height: 100%;
}

.bottomTabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.25rem;
  width: 100%;
}

.bottomTab {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  min-height: 44px;
  padding: 0.35rem 0.25rem;
  border-radius: var(--mantine-radius-lg);
  color: var(--mantine-color-dimmed);
  text-decoration: none;
  font-size: var(--mantine-font-size-xs);
  font-weight: 500;
}

.bottomTabActive {
  color: var(--mantine-color-navy-filled);
  background: color-mix(in srgb, var(--mantine-color-navy-filled) 12%, transparent);
  font-weight: 700;
}

@media (max-width: 61.99em) {
  :global(:root) {
    --bga-bottom-chrome: 4.25rem;
  }

  .stage {
    margin: var(--mantine-spacing-sm);
    margin-bottom: var(--mantine-spacing-xs);
  }
}

@media (min-width: 62em) {
  :global(:root) {
    --bga-bottom-chrome: 0px;
  }
}
```

Delete all previous white-on-navy navbar/footer rules.

- [ ] **Step 4: Update `AppChrome.tsx`**

1. `padding={0}` on `AppShell`
2. Wrap main children:

```tsx
<AppShell.Main>
  <div className={classes.stage} data-bga-stage="">
    {children}
  </div>
</AppShell.Main>
```

3. `NavLink`: `variant="subtle"` `color="navy"`
4. Collapse `ActionIcon`: add `color="navy"`

- [ ] **Step 5: Run AppChrome tests — PASS**

Run: `pnpm --filter @bga/components exec vitest run src/app-chrome`

- [ ] **Step 6: Stop — no auto-commit**

---

### Task 3: Check rule + Learn soft redesign

**Files:**
- Modify: `packages/components/src/rules-chat/RulesChat.tsx`
- Modify: `packages/components/src/rules-chat/RulesChat.module.css`
- Modify: `packages/components/src/conversation-log/ConversationLog.tsx`
- Modify: `packages/components/src/answer-panel/AnswerPanel.tsx`
- Modify: `packages/components/src/lesson-panel/LessonPanel.tsx`
- Modify: `packages/components/src/engine-readiness-banner/EngineReadinessBanner.tsx` (status colours)
- Modify: `packages/pages/src/home/HomePage.tsx`, `packages/pages/src/teach/TeachPage.tsx`
- Tests: only if queries break

**Interfaces:**
- Consumes: stage scrollport; Paper `xl` theme defaults
- Produces: soft game card; soft message/answer papers; sticky soft composer; lesson cards with `gap="lg"`+

**Acceptance (must all be true):**

1. No `radius="sm"` on `Paper` in the files above (omit radius to inherit `xl`, or set `radius="xl"`)
2. Composer CSS matches locked block in “Composer CSS”
3. Home/Teach outer `Stack`: `gap="xl"`, `py="xl"`, `px="lg"` (keep `maw={880}`)
4. Sticky composer still usable after long conversation (manual or existing tests)

- [ ] **Step 1: Baseline tests**

Run:

```bash
pnpm --filter @bga/components exec vitest run src/rules-chat src/lesson-panel src/answer-panel src/conversation-log src/engine-readiness-banner
```

Expected: PASS before edits

- [ ] **Step 2: Override audit + Papers**

In `RulesChat.tsx`, `LessonPanel.tsx`, `AnswerPanel.tsx`, `ConversationLog.tsx`:
- Remove `radius="sm"` from every `Paper` (inherit theme `xl`)
- Prefer `p="lg"` or `p="xl"`; stack gaps `lg` / `xl`
- Do not shrink primary Buttons with `size="sm"`

- [ ] **Step 3: Composer CSS**

Replace `.composer` with the locked soft sticky block (stage-aware background).

- [ ] **Step 4: EngineReadinessBanner**

For `starting` / `reading_layout` / `speechMissing` status Alerts: `color="navy"` (speechMissing already navy). Leave `search_unavailable` yellow and `offline` orange.

- [ ] **Step 5: Page padding**

`HomePage` / `TeachPage`: `py="xl"` `px="lg"` `gap="xl"`.

- [ ] **Step 6: Re-run Step 1 tests — PASS**

- [ ] **Step 7: Stop — no auto-commit**

---

### Task 4: Add game, Settings, Setup, Uninstall, Eval padding

**Files:**
- Modify: `packages/components/src/pdf-drop-zone/PdfDropZone.tsx`
- Modify: `packages/pages/src/settings/SettingsPage.tsx`
- Modify: `packages/pages/src/rulebooks/RulebooksPage.tsx`
- Modify: `packages/pages/src/eval/EvalPage.tsx`
- Modify: `packages/pages/src/setup/SetupPage.tsx`
- Modify: `packages/pages/src/uninstall/UninstallPage.tsx`
- Modify: `packages/components/src/setup-panel/SetupPanel.tsx` and/or `uninstall-panel/UninstallPanel.tsx` if the page wrapper alone is not enough
- Tests: `pdf-drop-zone`, `setup-panel`, `uninstall-panel`

**Acceptance:**

1. Settings: three (or more) preference `Paper`s with inherited/`xl` radius, `p="xl"`, parent `gap="lg"` or `xl`, `maw` unchanged or slightly wider ≤ `880`
2. PdfDropZone: drop target uses large radius (`xl`); remove local `radius="sm"` on Papers where present
3. Setup/Uninstall (outside chrome): page sits on `pageBg`; content in one soft `Paper`/`Stack` with `radius="xl"` and generous padding — **no** AppChrome stage (correct)
4. Eval: only outer spacing/radius alignment — no fake dashboard widgets
5. No new i18n keys unless a new visible label is added (prefer none)

- [ ] **Step 1: Baseline**

Run: `pnpm --filter @bga/components exec vitest run src/pdf-drop-zone src/setup-panel src/uninstall-panel`

- [ ] **Step 2: SettingsPage**

```tsx
<Stack gap="xl" maw={880} mx="auto" py="xl" px="lg" w="100%">
  {/* title block */}
  <Stack gap="lg" maw={480}>
    <Paper p="xl">{/* LanguageSwitcher */}</Paper>
    <Paper p="xl">{/* ColorSchemeSwitcher */}</Paper>
    <Paper p="xl">{/* entry links */}</Paper>
  </Stack>
</Stack>
```

Omit `radius` / `shadow` props so theme defaults apply (or set `radius="xl"` explicitly).

- [ ] **Step 3: PdfDropZone + RulebooksPage padding**

- Soft hero drop: large min-height, `radius="xl"`, dashed/soft accent border via `color-mix` with navy (low opacity), not a harsh gray box
- Strip `radius="sm"` overrides in this file
- `RulebooksPage`: same outer padding language as Home (`py="xl"` `px="lg"`)

- [ ] **Step 4: Setup + Uninstall**

- Ensure page background reads as `pageBg` (body already does)
- Wrap primary panel content in soft elevated Paper if not already
- Keep large primary actions; no bottom tabs

- [ ] **Step 5: EvalPage**

- Match outer `Stack` padding to Settings/Home; no structural feature work

- [ ] **Step 6: Re-run tests + typecheck**

```bash
pnpm --filter @bga/components exec vitest run src/pdf-drop-zone src/setup-panel src/uninstall-panel
pnpm --filter @bga/pages typecheck
pnpm --filter @bga/components typecheck
```

Expected: PASS

- [ ] **Step 7: Stop — no auto-commit**

---

### Task 5: Dark-mode guards, sticky smoke, preflight

**Files:**
- Modify: `AppChrome.module.css` only if dark chrome contrast fails
- Modify: theme only if dark stage/chrome collide (`stageBg` vs `chromeBg` both need clear separation — already different solids)
- Verify: `LibraryCatchUpBar` clearance with new stage margins

**Acceptance checklist (manual in `pnpm dev`):**

1. **Light:** `#f2f4f7` page, light translucent sidebar, white floating stage, vivid blue primary buttons/links  
2. **Dark:** dark translucent sidebar, elevated `#1a2233` stage, readable dimmed/active nav (no white-on-navy leftovers)  
3. **Sticky:** on Check rule, long thread — composer stays at bottom of stage while scrolling  
4. **Mobile:** bottom tabs + stage; catch-up bar does not cover tabs  
5. **Nav:** switch Learn ↔ Check rule ↔ Add game — no readiness blue-flash regression  
6. **Desktop drag:** Electron inset still draggable (no change expected)

- [ ] **Step 1: Optional dark CSS**

Only if needed:

```css
:global([data-mantine-color-scheme='dark']) .navbar,
:global([data-mantine-color-scheme='dark']) .footer {
  background: color-mix(in srgb, var(--bga-chrome-bg) 84%, transparent);
}
```

- [ ] **Step 2: Run `pnpm preflight`**

Expected: all lint / typecheck / test green

- [ ] **Step 3: Present summary to user; commit only if asked**

---

## Spec coverage check

| Spec requirement | Task |
| --- | --- |
| Vivid navy accent | Task 1 |
| Light/dark solid tokens + stage vars | Task 1 |
| Large radii + soft shadows | Task 1 |
| Translucent chrome light/dark | Task 2 (+5) |
| Floating stage always (inside chrome) | Task 2 |
| Nav active without navy slab | Task 2 |
| Sticky composer still works with stage | Task 2 scroll rules + Task 3 composer |
| Check rule / Learn redesign | Task 3 |
| Add game / Settings / Setup / Uninstall | Task 4 |
| Eval same language | Task 4 |
| Routes/nav unchanged | Global + no route file edits |
| No engine changes | Global |
| Preflight | Task 5 |

## Placeholder scan

- Removed ambiguous “or use role presentation” test prose  
- Locked AppShell padding, chrome solids vs CSS mix, composer CSS, radius audit  
- Commit steps deferred to user ask (repo rule)
