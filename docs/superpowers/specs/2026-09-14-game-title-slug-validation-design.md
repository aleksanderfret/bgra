# Game title → slug validation

**Date:** 2026-09-14  
**Status:** approved for implementation

## Problem

Creating a new game/expansion asks for a technical `gameId` first. Players think in titles. We need title-first entry, a safe default id, and validation on both FE and BE — including a possible future web deploy where the client is untrusted.

## Decisions

| Topic | Choice |
| --- | --- |
| Duplicate **title** (case-insensitive) | Hard block |
| Duplicate **gameId** | Hard block on create |
| Slug while editing title | Linked until the player edits id |
| Polish diacritics in slug | Transliterate (`żółwik` → `zolwik`) |
| Document title / docKey | Out of scope (keep current behaviour) |
| Form library (RHF/Zod) | No — shared helpers + Mantine inputs |
| CSRF | Later — Stage 5B on the roadmap (cookie session on the LAN) |

## Threat model (server-ready)

- FE validation is UX only; BE re-checks every create.
- `gameId` is the only path segment; never build folders from the raw title.
- Titles are plain text at render time (React escape); no HTML from titles.
- Limits + control-character stripping reduce abuse; they are not a substitute for escaping.

## Rules

### Game title

- Required after trim.
- Max length: **120**.
- Strip Unicode control characters (Cc); reject if empty after normalize.
- Uniqueness: compare with `casefold` of normalized titles against the library (create mode).

### Game id (slug)

- Pattern unchanged: `^[a-z0-9][a-z0-9-]{0,63}$` (`GAME_ID_PATTERN`).
- From title: transliterate PL maps → NFKD strip marks → lowercase → non-alphanumeric → `-` → trim `-` → max 64.
- If slugify yields nothing valid, leave id empty and require a manual fix.
- Create mode: reject if id already in the library.

### UX (PdfDropZone, create)

1. Title field first (required).
2. Id field second; auto-filled while not manually edited.
3. Plain-language labels (not “folder name”).
4. Inline errors before upload; map BE codes if the race still hits the server.

## Shared code

- TypeScript: `@bga/api-contract` (`slugifyGameId`, title normalize/validate, conflict helpers).
- Python: mirror in `storage_paths` / small validate module; parity covered by examples + existing pattern parity.
- Error codes (engine → UI): `invalid_game_title`, `game_title_taken`, `game_id_taken` (plus existing `invalid_game_id`).

## Out of scope

- CSRF tokens / SameSite cookie work (roadmap Stage 5B).
- Document title uniqueness and visible docKey editing.
- Renaming an existing game.
