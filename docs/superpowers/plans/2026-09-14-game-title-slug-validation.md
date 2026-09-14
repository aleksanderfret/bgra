# Game title → slug validation — implementation plan

> **For agentic workers:** execute task-by-task. Steps use checkbox syntax.

**Goal:** Title-first game create with auto slug, FE+BE validation, hard unique title/id.

**Architecture:** Shared slugify/title helpers in `@bga/api-contract` + Python mirror; PdfDropZone linked fields; ingest create rejects duplicates.

**Tech Stack:** TypeScript, Vitest, FastAPI, pytest, Mantine, i18n catalogues.

## Global Constraints

- No hardcoded user-facing strings — `en`/`pl` `common.json` in the same change.
- `GAME_ID_PATTERN` unchanged; contract parity must pass.
- Document title behaviour unchanged.
- No CSRF in this plan (roadmap Stage 5B only).

---

### Task 1: Shared slugify + title helpers (TS)

**Files:** `packages/api-contract/src/types.ts`, `types.test.ts`, `index.ts`

- [x] Add `GAME_TITLE_MAX_LENGTH`, `normalizeGameTitle`, `isValidGameTitle`, `slugifyGameId`, `gameTitlesEqual`
- [x] Tests: PL transliteration, empty → null, path-like titles, uniqueness compare
- [x] Export from `index.ts`

### Task 2: Python mirror + ingest checks

**Files:** `storage_paths.py`, `routers/ingest.py`, tests

- [x] `slugify_game_id`, `normalize_game_title`, `assert_game_title`
- [x] Create mode: reject taken id / taken title; require valid title
- [x] Error codes: `invalid_game_title`, `game_title_taken`, `game_id_taken`
- [x] Tests

### Task 3: PdfDropZone UX + i18n

**Files:** `PdfDropZone.tsx`, tests, `en`/`pl` `common.json`

- [x] Title first, linked slug until id edited
- [x] FE conflict checks via catalogue
- [x] Map new error codes; player-friendly id copy
- [x] Update component tests

### Task 4: Verify

- [x] Targeted tests then `pnpm preflight` (or verify) on touched packages
