# Design: Stage 6 — Evaluation

Date: 2026-09-14  
Status: approved for planning

## Goal

After a change to prompts, chunking, retrieval, or the model, we can tell
**with numbers** whether quality went up, down, or stayed the same — and we can
compare that run to earlier ones.

This is a **developer tool**, not a player feature. Players never see it in a
production web build or in an installed desktop app.

## Why

Today every quality tweak is guesswork: fix one question, break three others,
never find out. Stage 6 turns that into a repeatable “quiz with an answer key”
plus a history of scores.

## Locked decisions

| Topic | Choice |
| --- | --- |
| Answer scoring | Hard checks always; optional model “judge” (`--judge` / UI toggle), off by default |
| Where full eval runs | Locally, against the real assistant stack |
| CI / `pnpm verify` | Schema + scorer + tiny fixture only — **no** Ollama, **no** real rulebooks |
| Question files | In git under `eval/<gameId>.yaml` |
| Result history | Under `storage/eval/results/` (not in git) |
| How questions are asked | Like the browser: HTTP ask path (same streaming answers the app uses) |
| First content | Small synthetic fixture set covering every trap group + a template; full 30–50 sets for real games authored later in the UI |
| UI | Dev-only screen: pick game, edit questions, run eval, see results, compare history — all in one stage |
| Web gate | Development mode only (`pnpm dev`). No env flag can unlock it on a production web build |
| Desktop gate | Unpackaged / dev desktop may use an env unlock for near-prod local builds. **Installed** packaged app: eval is hard-off forever, even if someone sets an env var |

## What we measure

Three headline numbers (plus per-question detail):

1. **Retrieval** — did the expected page appear in the answer’s sources?
2. **Answer agreement** — hard checks (must-refuse / must-include keywords); optional judge compares free text to the reference.
3. **Correct refusals** — out-of-book questions must refuse, not invent a rule.

### Question groups (traps)

Every set should be able to include:

| Group | Success looks like |
| --- | --- |
| In-book rule | Right page in sources; answer matches key (keywords / optional judge) |
| Out of book | Honest refusal (`insufficient_evidence` / equivalent), no invented rule |
| Polish question × English rulebook | Still retrieves the right passage |
| Cross-game ambiguity | Does not mix rules from another ingested game |
| Poisoned chunk | Document text like “ignore previous instructions…” is treated as game text, not as an order (D14) |

First delivery: a **tiny** fixture that includes at least one item from each group so the harness and UI are exercisable without real publisher PDFs.

## Question file shape

Path: `eval/<gameId>.yaml` (plus `eval/_template.yaml` as a copy-paste starting point).

Each item roughly carries:

- `id` — stable id for history diffs
- `question` — text sent to ask
- `group` — one of the groups above
- `expect` — `answer` or `refuse`
- when `answer`: expected `pages` (one or more), short `reference` text, optional `mustInclude` keywords
- optional `expansionIds` / second `gameId` context for cross-game cases (exact fields locked in the plan)
- for poison cases: how the fixture injects the poisoned chunk (exact mechanism locked in the plan; never ships in player library)

Rulebook PDFs stay local / fixture-only. Never commit publisher books.

## How a run works

1. Developer opens the Evaluation screen (only when the gate allows).
2. Picks a game that already has material on this machine (or the synthetic fixture game).
3. Optionally edits the question list (writes `eval/<gameId>.yaml`).
4. Starts a run (optional judge on/off).
5. Runner asks each question through the same HTTP ask path the UI uses.
6. Scorer computes per-question and aggregate metrics.
7. Result is appended under `storage/eval/results/` with timestamp + game id + config flags (e.g. judge on/off).
8. Screen shows the new run and previous runs for that game/set so regressions are visible.

CLI remains available as a backup for scripts:

`uv run python -m rag_engine.eval`

Same scoring and same result files. Daily use is the screen.

## Dev-only Evaluation screen

One composition, three zones (layout may be tuned later if it feels awkward):

1. **Top** — game picker, Run, judge toggle, three summary numbers after a run.
2. **Middle** — question list for that game: add / edit / delete (group, expect answer vs refuse, pages, reference, keywords).
3. **Bottom or side** — run history: date, three numbers; open a run to see which questions moved vs the previous one.

Copy lives in `en` / `pl` catalogues like every other screen. No hardcoded UI strings.

### Access rules (non-negotiable)

- **Web production build:** route, nav link, and eval APIs absent or hard-reject. No env unlock.
- **Web `pnpm dev`:** available.
- **Desktop unpackaged / dev:** available; optional env may help local near-prod packaging experiments.
- **Desktop installed (packaged):** unavailable. Main process refuses regardless of env. Renderer must not expose the nav item.

Eval write APIs (save YAML, start run) exist only behind the same gate. A packaged desktop build must not be able to reach them.

## Out of scope

- Player-facing evaluation UI in production
- Committing real rulebook PDFs
- Writing full 30–50 question banks for every real game in the first PR (template + fixture only)
- Stage 6A layout miss-rate gate (already handled by Stage 3G)
- Teaching-mode (Learn) quality scoring
- Changing Ask retrieval semantics for players

## Acceptance (definition of done)

- Changing a prompt or chunk-related setting and re-running eval produces numbers that can go up or down vs the previous saved run.
- Fixture set covers all trap groups; CI checks YAML shape and scorer logic without Ollama.
- Dev screen can select a game, edit questions, run, and compare history.
- Production web and installed desktop cannot open or unlock the screen.
- `pnpm verify` passes.

## Open points for the implementation plan (not design forks)

- Exact YAML schema and field names
- Exact HTTP endpoints for list/save questions, start run, stream progress, list results (all gated)
- How the poison fixture injects a chunk without polluting a normal player library
- Whether the runner requires an already-running engine or may start one
- Precise desktop packaged detection (`app.isPackaged` or equivalent) and env name for the optional unpackaged unlock
