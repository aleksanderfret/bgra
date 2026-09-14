# Mantine App Chrome Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikacja wygląda i nawiguje jak produkt desktop/tablet (sidebar + karty + większe kontrolki), z Plus Jakarta Sans offline na Mac/Windows, jasnym i ciemnym motywem oraz granatowym primary — bez zmian zachowania silnika / SSE / kontraktu API.

**Architecture:** Motyw w [`apps/web/src/app/theme.ts`](apps/web/src/app/theme.ts); font przez `next/font/local` → `.next/static` (już w Electron). `AppChrome` (`AppShell`) w `@bga/components`. Route group `(main)` owija trasy gracza; `init` / `uninstall` bez chrome. `AppNav` jest **usuwany** (nie „deprecated”). Helpery ścieżek żyją w `app-views`.

**Tech Stack:** Next.js 16 App Router, Mantine 9.6, `@tabler/icons-react` 3.46, Vitest 4 + Testing Library, i18n `en`/`pl`.

**Spec:** [`docs/superpowers/specs/2026-09-14-mantine-app-chrome-design.md`](docs/superpowers/specs/2026-09-14-mantine-app-chrome-design.md)

**Kanoniczna kopia planu w repo (po Task 7):** `docs/superpowers/plans/2026-09-14-mantine-app-chrome.md`

---

## Critical review — co było nieostre / ryzykowne (i jak plan to zamyka)

| Problem w v1 | Skutek | Uściślenie |
| --- | --- | --- |
| „or discrete weights” przy fontach | Agent nie wie, co pobrać | **Locked:** 4 pliki `woff2` (400/500/600/700), nie variable |
| Brak konkretnej palety `navy` | Drift między light/dark | Hexy poniżej w Task 1 |
| `AppNav`: „delete or thin” | Półmartwy kod | **Usunąć** folder `app-nav` po migracji; helpery → `app-views` |
| Brak `LibraryCatchUpBar` vs bottom tabs | Pasek statusu **nachodzi** na zakładki (`bottom: spacing-md`, `z-index: 200`) | Task 2: offset dolny + padding body gdy catch-up **i** mobile chrome |
| `ColorSchemeSwitcher` / `LanguageSwitcher` mają `size="xs"` | `defaultProps: lg` **nie nadpisze** jawnego `size` | Task 5: usunąć / zmienić na `lg` |
| Wiele `size="sm"` na Buttonach | Nadal „małe WWW” | Audyt w Task 4–5: usunąć override na akcjach primary/secondary |
| `matchMedia` w vitest → `matches: false` | Testy widzą **mobile** (dół), nie sidebar | Jawny mock `min-width: 62em` (Mantine `md`) w testach desktop |
| Settings w `(main)` podczas hard gate | Klik „Ucz się” → DesktopGate wraca na `/init` | **OK, zamierzone**; nie wyłączamy chrome na Settings |
| Splash Electron | Nadal `system-ui` | **Out of scope** — tylko UI Next |
| Brak GamePicker / EngineReadinessBanner | Niespójne karty na Check rule / Learn | W Task 4 |
| `(main)/layout` client boundary | Ryzyko błędów RSC | Server layout importuje client `AppChrome` (wzorzec Next OK) |
| Redirects `teach`/`rulebooks`/`setup` | Niepewność gdzie leżą | **Poza** `(main)` — thin `redirect()` jak dziś |
| Brak kopii w `docs/superpowers/plans/` | Plan tylko w `.cursor/plans` | Task 7 |

---

## Global Constraints

- Brak hardcoded UI copy — `en` + `pl` `common.json` w tej samej zmianie; `i18n/locales.test.ts` musi przejść
- Player-first; frontend-code: `FC<Props>`, named handlers, no inline JSX callbacks, no `any`
- Desktop: zero CDN fontów w runtime (żadnego `fonts.googleapis.com` w HTML)
- Silnik / streaming / `AskRequest` / sources — bez zmian
- **Nie commitować** automatycznie
- Testy UI: role / label / text — bez selektorów CSS / `data-testid` jako jedynej kotwicy (istniejący `data-library-catch-up` zostaje)

---

## Locked implementation choices

- **Font files:** `PlusJakartaSans-Regular.woff2` (400), `Medium` (500), `SemiBold` (600), `Bold` (700) w `apps/web/src/fonts/` + `OFL.txt`
- **Font load:** `next/font/local` → CSS variable `--font-plus-jakarta` na `<html>`; `theme.fontFamily` / `headings.fontFamily` = `'var(--font-plus-jakarta), sans-serif'`
- **Packaging:** tylko `.next/static` — **bez** zmian [`electron-builder.yml`](apps/desktop/electron-builder.yml)
- **Chrome mount:** `apps/web/src/app/[locale]/(main)/layout.tsx` → `<AppChrome>{children}</AppChrome>`
- **W `(main)`:** `learn`, `check-rule`, `add-game`, `settings`, `eval`
- **Poza `(main)`:** `init`, `uninstall`, `page.tsx` (redirect → check-rule), `setup` / `teach` / `rulebooks` (redirects)
- **Breakpoint:** Mantine `md` = `62em` — navbar `visibleFrom="md"`, footer tabs `hiddenFrom="md"`
- **Collapse:** `localStorage` key `bga.sidebarCollapsed`; wartości `'1'` | `'0'`; default expanded (`false`)
- **Navbar width:** expanded `220`, collapsed `76`
- **Primary nav:** dokładnie 4 pozycje (`learn` \| `check-rule` \| `add-game` \| `settings`); eval **tylko** z Settings (jak dziś)
- **Ikony Tabler:** `IconSchool`, `IconMessageQuestion`, `IconBookUpload`, `IconSettings` (wersja `3.46.0` w `@bga/components`)
- **Nav control:** `NavLink` / `UnstyledButton` + `router.push` — **nie** `SegmentedControl`
- **Content width:** `AppShell.Main` pełna szerokość; wewnątrz stron `Stack` z `maw={880}` (check-rule / learn / settings) lub `maw={960}` (add-game / eval) — wycentrowane, nie globalny `Container size="md"`
- **Paper surfaces:** default `withBorder: false`; głębia przez `bg` lekko kontrastujące względem body (theme `other.panelBg` light/dark) + `shadow="sm"`

```mermaid
flowchart TB
  localeLayout["locale layout: font + Mantine + gates + inset"]
  mainLayout["(main)/layout: AppChrome"]
  bare["init / uninstall / redirects"]
  localeLayout --> mainLayout
  localeLayout --> bare
  mainLayout --> learn
  mainLayout --> checkRule["check-rule"]
  mainLayout --> addGame["add-game"]
  mainLayout --> settings
  mainLayout --> evalPage["eval"]
```

---

## File map

| Area | Action |
| --- | --- |
| Fonts | Create `apps/web/src/fonts/{PlusJakartaSans-*.woff2,OFL.txt}` |
| Theme | Modify [`apps/web/src/app/theme.ts`](apps/web/src/app/theme.ts) |
| Locale layout | Modify [`apps/web/src/app/[locale]/layout.tsx`](apps/web/src/app/[locale]/layout.tsx) — `next/font/local` + `className` na `<html>` |
| app-views | Create `packages/components/src/app-views/{app-views.ts,index.ts,app-views.test.ts}` — wyciągnięte z AppNav |
| AppChrome | Create `packages/components/src/app-chrome/{AppChrome.tsx,sidebar-prefs.ts,AppChrome.module.css,index.ts,*.test.ts}` |
| deps | Modify [`packages/components/package.json`](packages/components/package.json) — `@tabler/icons-react` |
| AppNav | **Delete** `packages/components/src/app-nav/**` po Task 3 |
| Routes | `git mv` player pages under `(main)/`; create `(main)/layout.tsx` |
| Pages | Home/Teach/Rulebooks/Settings/Eval — bez AppNav/Container |
| Catch-up | Modify [`LibraryCatchUpBar.module.css`](packages/components/src/library-catch-up-bar/LibraryCatchUpBar.module.css) |
| Screens | RulesChat, AnswerPanel, ConversationLog, LessonPanel, GamePicker, PdfDropZone, SetupPanel, UninstallPanel, switchers |
| i18n | `appChrome.collapseNav`, `appChrome.expandNav`, `appChrome.primaryNav` (jeśli potrzebne); reuse `appNav.*` labels |
| Plan mirror | Create `docs/superpowers/plans/2026-09-14-mantine-app-chrome.md` |

---

### Task 1: Plus Jakarta Sans + navy theme

**Files:**
- Create: `apps/web/src/fonts/PlusJakartaSans-Regular.woff2`, `…-Medium.woff2`, `…-SemiBold.woff2`, `…-Bold.woff2`, `OFL.txt`
- Modify: [`apps/web/src/app/theme.ts`](apps/web/src/app/theme.ts), [`apps/web/src/app/[locale]/layout.tsx`](apps/web/src/app/[locale]/layout.tsx)

**Navy palette (locked — Mantine 10 shades):**

```ts
navy: [
  '#eef2f8', // 0
  '#d8e0ef',
  '#b0c2de',
  '#809ac8',
  '#5577b0',
  '#3a5f9a', // 5 — primaryShade dark
  '#2c4d80',
  '#1f3a66', // 7 — primaryShade light
  '#162a4d',
  '#0f1d36', // 9
]
```

`primaryColor: 'navy'`, `primaryShade: { light: 7, dark: 5 }`.

**Theme `other` (dla paneli):**

```ts
other: {
  panelBg: { light: '#ffffff', dark: '#1a2235' },
  pageBg: { light: '#e8eef6', dark: '#0f141f' },
}
```

Użycie w CSS/module: `light-dark(var(--mantine-color-*), …)` albo `useMantineTheme().other` w chrome — bez hardkodu w wielu miejscach; chrome czyta `theme.other`.

**Steps:**
- [ ] Pobierz OFL Plus Jakarta Sans (np. oficjalne release / fontsource files) — tylko `woff2` ww. wag; commit binariów w git
- [ ] `localFont({ src: [{ path, weight, style: 'normal' }, …], variable: '--font-plus-jakarta', display: 'swap' })` w locale layout; `className={plusJakarta.variable}` na `<html {...mantineHtmlProps}>`
- [ ] Rozszerz `createTheme`: colors.navy, primaryColor, primaryShade, defaultRadius `'lg'`, fontFamily + headings.fontFamily, fontSizes (md `1.0625rem`, lg `1.1875rem`), shadows.md/lg miękkie, `other` jak wyżej
- [ ] `components` defaultProps: Button, TextInput, Textarea, Select, Autocomplete, Checkbox, Switch, SegmentedControl, NativeSelect → `{ size: 'lg' }`; Paper → `{ radius: 'lg', p: 'lg', withBorder: false, shadow: 'sm' }`; Card analogicznie jeśli używane
- [ ] **Nie** dodawać linków Google Fonts
- [ ] Run: `pnpm --filter web typecheck` — PASS

**Produces:** Wspólny wygląd typografii i kolorów dla web + Electron (static assets).

---

### Task 2: `app-views` + `AppChrome` + catch-up overlap

**Files:**
- Create: `packages/components/src/app-views/app-views.ts`, `index.ts`, `app-views.test.ts`
- Create: `packages/components/src/app-chrome/AppChrome.tsx`, `sidebar-prefs.ts`, `sidebar-prefs.test.ts`, `AppChrome.test.tsx`, `AppChrome.module.css`, `index.ts`
- Modify: [`packages/components/package.json`](packages/components/package.json) — dependency `"@tabler/icons-react": "3.46.0"`
- Modify: i18n en/pl — `appChrome.collapseNav`, `appChrome.expandNav` (i ewent. `appChrome.primaryNav` jeśli landmark potrzebuje osobnej nazwy; landmark może reuse `appNav.label`)
- Modify: [`LibraryCatchUpBar.module.css`](packages/components/src/library-catch-up-bar/LibraryCatchUpBar.module.css)

**Interfaces (locked):**

```ts
// app-views.ts
export type AppView = 'learn' | 'check-rule' | 'add-game' | 'settings';
export const APP_VIEWS: readonly AppView[];
export const isAppView = (value: string): value is AppView => …;
export const viewFromPathname = (pathname: string): AppView => …; // segment[1]; default check-rule; eval → settings? NO — eval not in APP_VIEWS; viewFromPathname on /eval returns 'settings' only if we want highlight Settings — LOCK: /eval does not highlight any primary item (active = null). Export `activeViewFromPathname(): AppView | null` instead.
export const pathForView = (locale: string, view: AppView): string => `/${locale}/${view}`;
```

**Korekta nav active na `/eval`:** `activeViewFromPathname` zwraca `null` (żaden primary nie jest „selected”). Settings link w treści nadal prowadzi do eval.

```ts
// sidebar-prefs.ts
export const SIDEBAR_COLLAPSED_KEY = 'bga.sidebarCollapsed';
export const loadSidebarCollapsed = (): boolean => …; // SSR/safe: false when no window
export const saveSidebarCollapsed = (collapsed: boolean): void => …;
```

```ts
// AppChrome.tsx
export interface AppChromeProps { children: ReactNode; }
export const AppChrome: FC<AppChromeProps>;
```

**LibraryCatchUpBar overlap (locked):**
- Dodać CSS variable na `body` lub klasę ustawianą przez AppChrome na mobile: `--bga-bottom-chrome: 0px` desktop; na `<md>` ≈ `4.25rem` (wysokość footer tabs)
- Catch-up: `bottom: calc(var(--mantine-spacing-md) + var(--bga-bottom-chrome, 0px))`
- `body:has([data-library-catch-up])` padding-bottom: `calc(4.5rem + var(--bga-bottom-chrome, 0px))`
- AppChrome ustawia `--bga-bottom-chrome` na root/shell gdy footer widoczny (media lub Mantine hiddenFrom — preferuj CSS w module chrome z `@media (max-width: 61.99em)`)

**DesktopWindowInset:** AppChrome root: `h="100%"` / `mih` wypełniający content inset (nie `100dvh` drugi raz — uniknąć podwójnego scrolla). Preferuj `flex: 1` w hierarchii inset → chrome.

**Test strategy:**
- [ ] Unit: `app-views.test.ts` — path parsing, `pathForView`, `/en/eval` → active `null`
- [ ] Unit: `sidebar-prefs.test.ts` — load/save roundtrip; missing key → false
- [ ] `AppChrome.test.tsx`:
  - Mock `next/navigation` jak AppNav
  - **Desktop case:** `matchMedia` returns `matches: true` for `(min-width: 62em)` → expect sidebar navigation; collapse toggle → localStorage `'1'`; labels hidden when collapsed (accessible name nadal z aria-label na ikonie)
  - **Mobile case:** default vitest `matches: false` → expect bottom navigation with 4 items; no collapse control (lub ukryty)
  - Click Learn → `push('/en/learn')`
- [ ] Run: `pnpm --filter @bga/components test` (scoped do nowych plików jeśli wolisz) — PASS

**Produces:** Chrome gotowy do podpięcia; catch-up nie koliduje z tabs.

---

### Task 3: Next `(main)` + usunięcie AppNav

**Files:**
- Create: `apps/web/src/app/[locale]/(main)/layout.tsx`:

```tsx
import { AppChrome } from '@bga/components/app-chrome';
import type { ReactNode } from 'react';

const MainLayout = ({ children }: { children: ReactNode }) => (
  <AppChrome>{children}</AppChrome>
);

export default MainLayout;
```

- `git mv`: `learn`, `check-rule`, `add-game`, `settings`, `eval` → `(main)/…`
- **Nie ruszać** ścieżek URL (route group nie zmienia URL)
- Leave outside: `init`, `uninstall`, `setup`, `teach`, `rulebooks`, `page.tsx`
- Modify pages: remove `AppNav` + `Container`; layout:

```tsx
<Stack gap="xl" maw={880} mx="auto" py="lg" px="md" w="100%">
  … title / banners / content …
</Stack>
```

(`maw={960}` dla rulebooks/eval)

- Delete: `packages/components/src/app-nav/**`
- Grep: zero imports `@bga/components/app-nav`

**Gate note:** DesktopGate allowlist bez zmian. Settings w chrome podczas gate — OK.

**Steps:**
- [ ] Move routes + layout
- [ ] Update five pages
- [ ] Delete AppNav; fix any broken imports
- [ ] Smoke: `/en/check-rule` sidebar; `/en/init` bez chrome; `/en/settings` z chrome
- [ ] Run components + web tests affected — PASS

**Produces:** Nawigacja tylko w chrome.

---

### Task 4: Check rule + Learn (+ shared pieces)

**Files:**
- [`RulesChat.tsx`](packages/components/src/rules-chat/RulesChat.tsx) (+ test)
- [`AnswerPanel.tsx`](packages/components/src/answer-panel/AnswerPanel.tsx) (+ test)
- [`ConversationLog.tsx`](packages/components/src/conversation-log/ConversationLog.tsx) (+ test)
- [`LessonPanel.tsx`](packages/components/src/lesson-panel/LessonPanel.tsx) (+ test)
- [`GamePicker.tsx`](packages/components/src/game-picker/GamePicker.tsx) (+ test)
- [`EngineReadinessBanner.tsx`](packages/components/src/engine-readiness-banner/EngineReadinessBanner.tsx) — radius/shadow zgodne z panelami; bez zmiany copy/logiki

**Acceptance (konkretne):**
- [ ] Blok gry/dodatków w `Paper`/`Card` z `bg` panel (bez `withBorder`)
- [ ] Usunąć jawne `size="sm"` z primary/secondary Buttonów w tych plikach (dziedziczą `lg`)
- [ ] Composer: sticky w obrębie main (`position: sticky; bottom: 0` w module CSS RulesChat) z tłem panelu; Textarea min-rows ≥ 3; hit target przycisków ≥ 44px (`mih={44}`)
- [ ] AnswerPanel: `withBorder` → soft Paper; źródła jako stack kart
- [ ] LessonPanel: statusy w `Alert` lub `Paper` z `role="status"` (nie tylko `Text c="dimmed"` dla stanów blokujących)
- [ ] GamePicker: CloseButton / kontrolki nie `size="sm"` jeśli to główna interakcja
- [ ] Testy zaktualizowane do nowych ról/nazw; zachowanie stream/ask bez zmian
- [ ] Run targeted tests — PASS

---

### Task 5: Add game + Settings + Setup/Uninstall

**Files:**
- [`PdfDropZone.tsx`](packages/components/src/pdf-drop-zone/PdfDropZone.tsx) (+ test)
- [`SettingsPage.tsx`](packages/pages/src/settings/SettingsPage.tsx)
- [`ColorSchemeSwitcher.tsx`](packages/components/src/color-scheme-switcher/ColorSchemeSwitcher.tsx) (+ test) — **usuń `size="xs"`** → dziedzicz `lg` (lub jawne `lg`)
- [`LanguageSwitcher.tsx`](packages/components/src/language-switcher/LanguageSwitcher.tsx) (+ test) — to samo
- [`SetupPanel.tsx`](packages/components/src/setup-panel/SetupPanel.tsx), [`SetupPage.tsx`](packages/pages/src/setup/SetupPage.tsx)
- [`UninstallPanel.tsx`](packages/components/src/uninstall-panel/UninstallPanel.tsx), [`UninstallPage.tsx`](packages/pages/src/uninstall/UninstallPage.tsx)

**Acceptance:**
- [ ] PdfDropZone: drop area min-height ~12rem; Progress `size="xl"`; usunąć `size="sm"` z głównych Buttonów; Paper bez `withBorder`
- [ ] Settings: osobne `Paper` sekcje (język, wygląd, linki narzędziowe)
- [ ] Setup/Uninstall: `maw={640}` centered; bez AppChrome; primary Button filled; zachować `appChrome.tools` nav na Setup
- [ ] Run tests switcherów (mogą asertować `radio` size/role jak dziś) — PASS

---

### Task 6: Quality gate

**Steps:**
- [ ] `pnpm preflight` — PASS
- [ ] Checklist ze specu:
  1. Desktop ≥md: sidebar z podpisami, collapse działa po reloadzie
  2. &lt;md: 4 dolne zakładki; brak sidebara
  3. Light + dark: navy akcent, czytelne panele
  4. Inputy/przyciski wyraźnie większe niż przed zmianą
  5. View-source / Network: brak requestów do Google Fonts; font z `/_next/static/…`
  6. `/init` i `/uninstall` bez primary nav
  7. Catch-up bar nie zasłania bottom tabs
- [ ] Working tree zostaje do review użytkownika (bez auto-commit)

---

### Task 7: Mirror planu do docs

**Steps:**
- [ ] Skopiować treść tego planu (bez frontmatter Cursor todos) do [`docs/superpowers/plans/2026-09-14-mantine-app-chrome.md`](docs/superpowers/plans/2026-09-14-mantine-app-chrome.md)
- [ ] Upewnić się, że `.superpowers/` jest w `.gitignore` (już dodane)

---

## Spec coverage

| Spec requirement | Task |
| --- | --- |
| Plus Jakarta local / desktop offline | 1 |
| Navy, radius lg, larger controls, light+dark | 1, 5 (explicit sizes) |
| Sidebar icons+labels + collapse | 2 |
| Bottom tabs narrow | 2 |
| Main in chrome; init/uninstall out | 3 |
| Per-screen redesign | 4–5 |
| Catch-up / chrome coexistence | 2 |
| No engine/API changes | all |
| Tests + preflight | 2–6 |
| Plan in docs/superpowers/plans | 7 |

## Out of scope (explicit)

- Zmiana splash Electron (`system-ui`)
- Visual regression / Percy / screenshot CI
- Zmiana logiki gate / route names / eval allowlist
- CDN font fallback na web (nie dodajemy — te same lokalne pliki)
- Przebudowa copy produktowego (tylko klucze chrome/nawigacji)
