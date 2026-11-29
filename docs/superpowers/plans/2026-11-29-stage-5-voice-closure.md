# Stage 5 Voice Closure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close Stage 5 so a spoken rules question works end-to-end on packaged desktop (macOS **and** Windows), with the first Piper sentence arriving before generation finishes — without rebuilding the voice stack that already exists.

**Architecture:** Most of Stage 5 already ships. This plan only closes proven gaps found by code review + premortem: first-run Piper voice follows UI locale; missing locale voice must not fail **silently** during read-aloud; Ask voice has automated locks; packaged readiness is proven on the player path; ROADMAP matches evidence; Stage 5 is marked complete only after Mac **and** Windows acceptance.

**Tech Stack:** FastAPI, Piper, mlx-whisper / faster-whisper, Electron desktop sync, React/Mantine `@bga/*`, Vitest, pytest, i18n catalogues.

## Global Constraints

- No hardcoded user-facing strings — edit `apps/web/src/i18n/locales/en/common.json` and `pl/common.json` together
- Engine sends codes, never prose for the screen; `ErrorEvent.message` is log-only English
- Player-first: no “run a terminal command” as the player recovery path
- Only door to the engine: `apps/web/src/app/api/engine/[...path]/route.ts`
- Contract parity TypeScript ↔ Python when request/response shapes change
- No auto-commit unless the user asks
- Stage 5B (tablet / LAN / mkcert / CSP) stays out of scope
- **Do not mark Stage 5 ✅ complete after Mac-only evidence**

## Already done (do not re-implement)

- `services/rag-engine/rag_engine/speech/` — STT, TTS, WAV, sentence split, voices
- Ask + Lesson multipart audio, `speak` / `locale`, interleaved `audio` frames via `speak_alongside_tokens`
- `RulesChat` hold-to-talk + read-aloud + transcript → thread question (`submitVoice`, `voicePendingRef`)
- `LessonPanel` same voice path + auto-advance waits for audio queue
- `POST /speech/ensure-voice` + `LanguageSwitcher` loader line
- Health `speech_stt` / `speech_tts` + readiness banner notice
- Desktop `ENGINE_UV_SYNC_EXTRAS` includes `speech`
- Original build plan: `docs/superpowers/plans/2026-09-09-stage-5-voice.md`

## Real remaining gaps (after critical review)

1. First-run `pull_models` always pulls `profile.tts_voice` (`pl_PL-bass-high`), not UI locale.
2. If the locale voice file is missing, `_audio_frame` logs and **skips every sentence with no player notice** (`stream_speak.py`) — read-aloud looks “on” but stays silent.
3. `health.speech_tts` can be `true` when only the **profile** Polish voice exists, even if the UI locale needs English.
4. `LanguageSwitcher` swallows `ensure-voice` failures (`catch` empty) — player gets no recovery copy.
5. Almost no automated coverage for Ask multipart voice / interleaved audio ordering.
6. ROADMAP still claims Ask voice UX is outstanding (stale).
7. Packaged Mac + Windows acceptance not evidenced.

---

## Premortem

**Mode**: deep  
**Context**: closing Stage 5 voice; stack mostly exists; risk is false “complete” and silent read-aloud failure

### Tigers

- **Risk**: English-first install pulls Polish Piper; read-aloud with `locale=en` finds no `en_US-lessac-medium` and stays silent.
  **Where**: `pull_models.py` (`pull_piper_voice(profile.tts_voice)`); `stream_speak.py` `_audio_frame` `except Exception: return None`
  **Severity**: high
  **Mitigation checked**: no `locale` arg on `pull_profile`; no notice when voice file missing; health can still report `speech_tts: true` via profile voice
  **Fix**: Tasks 1 + 2

- **Risk**: Stage 5 marked complete after Mac-only smoke; Windows `faster-whisper` path never proven.
  **Where**: ROADMAP acceptance (“both macOS and Windows”); plan Task 4 previously allowed soft-pedaling
  **Severity**: high
  **Mitigation checked**: no Windows evidence gate; no “remain 🚧 if Windows blocked” rule
  **Fix**: Task 6 + completion gate below

- **Risk**: “Ask voice covered” claimed via a flaky `vi.mock` that never fails for the right reason.
  **Where**: draft Task 2 used mid-file `vi.mock` + “adapt stub” hand-waving; `RulesChat.test.tsx` has no voice cases today
  **Severity**: medium
  **Mitigation checked**: no FormData tests in `useAskStream`; RulesChat suite only asserts `speak: false` on JSON
  **Fix**: Task 3 — lock `useAskStream` FormData first (pure), then one RulesChat integration with a **file-top** mock

- **Risk**: Packaged speech “OK” checked with wrong voice path / developer-only curl to a guessed port, then ROADMAP updated anyway.
  **Where**: draft used `storage/voices`; real path is `storage/player/voices/piper/`
  **Severity**: medium
  **Mitigation checked**: wrong path would false-negative or false-pass; engine port is dynamic
  **Fix**: Task 5 uses exact Piper paths + in-app readiness / diagnostics, not a guessed `:8000`

### Elephants

- **Risk**: No Windows machine in this workspace — “require Windows” can become an unspoken forever-partial stage.
  **Fix**: Explicit gate: if Windows cannot be run this cycle, leave Stage 5 🚧 with a dated “Mac accepted / Windows blocked: &lt;reason&gt;” note in ROADMAP. Never flip to ✅.

- **Risk**: Plan talks like Ask voice is the main missing product work, while Ask already has UI — the real product tiger is silent TTS / wrong first voice.
  **Fix**: Reorder tasks: locale pull + missing-voice notice before ROADMAP cleanup.

### Paper tigers

- **Risk**: “Ask has no hold-to-talk.”
  **Why it is fine**: `RulesChat.tsx` already has `submitVoice`, `useHoldToTalk`, read-aloud, transcript rename.

- **Risk**: “Desktop does not sync speech extra.”
  **Why it is fine**: `ENGINE_UV_SYNC_EXTRAS` includes `speech` and is unit-tested.

- **Risk**: “Electron mic permission will block Stage 5.”
  **Why it is fine**: `installMicPermissionHandler` auto-grants `media`; mac entitlements already carry `NSMicrophoneUsageDescription`. Still verify in manual acceptance only.

### False alarms

- **Finding**: Rebuild entire STT/TTS package.
  **Why discarded**: `rag_engine.speech` + Ask/Lesson routes already implement the Stage 5 architecture.

- **Finding**: Must pull both Piper voices on every first run.
  **Why discarded**: Spec is one locale at first run; other locale via `ensure-voice` on language switch — as long as missing voice is not silent.

### Completion gate (non-negotiable)

Stage 5 may be marked ✅ **only if**:

1. Tasks 1–3 code + tests merged, and  
2. Task 5 Mac packaged checks pass, and  
3. Task 6 Windows packaged checks pass.

If (3) is blocked → stay 🚧 and document the blocker. Do not “close” on docs alone.

---

### Task 1: First-run Piper voice follows UI locale

**Files:**
- Modify: `services/rag-engine/rag_engine/pull_models.py`
- Modify: `apps/desktop/src/main/main.ts` (`pullProfileModels`)
- Test: `services/rag-engine/tests/test_pull_models.py`
- Test: add a focused desktop assertion (source or tiny helper) that pull args include `--locale`

**Interfaces:**
- Consumes: `voice_for_locale(locale: Literal["en","pl"]) -> str` from `rag_engine.speech.voices`
- Produces: `pull_profile(..., locale: Literal["en","pl"] | None = None)` and CLI `--locale {en,pl}`; desktop passes current `uiLocale`

**Premortem mitigations in this task:** English-first silent install tiger.

- [x] **Step 1: Write the failing test**

```python
# services/rag-engine/tests/test_pull_models.py
def test_pull_profile_uses_locale_voice_not_profile_default(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    pulled: list[str] = []

    monkeypatch.setattr(
        "rag_engine.pull_models.pull_ollama_model",
        lambda *_args, **_kwargs: None,
    )
    monkeypatch.setattr(
        "rag_engine.pull_models.ollama_tags",
        lambda *_args, **_kwargs: {"qwen3:30b-a3b-instruct-2507-q4_K_M", "bge-m3"},
    )
    monkeypatch.setattr(
        "rag_engine.pull_models.pull_huggingface_snapshot",
        lambda *_args, **_kwargs: None,
    )
    monkeypatch.setattr(
        "rag_engine.pull_models.pull_piper_voice",
        lambda voice, _progress: pulled.append(voice),
    )
    monkeypatch.setattr(
        "rag_engine.speech.backend.speech_backend_name",
        lambda: "mlx-whisper",
    )

    settings = Settings(model_profile="starter-32gb")
    assert settings.profile.tts_voice == "pl_PL-bass-high"
    pull_profile(settings, locale="en")

    assert pulled == ["en_US-lessac-medium"]
```

Also assert CLI wiring in the same file or a sibling:

```python
def test_main_forwards_locale(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: dict[str, object] = {}

    def fake_pull(settings, progress=None, skip_huggingface=False, locale=None):
        seen["locale"] = locale

    monkeypatch.setattr("rag_engine.pull_models.pull_profile", fake_pull)
    assert main(["--profile", "starter-32gb", "--locale", "en"]) == 0
    assert seen["locale"] == "en"
```

- [x] **Step 2: Run tests to verify they fail**

Run: `cd services/rag-engine && uv run python -m pytest tests/test_pull_models.py -k locale -v`

Expected: FAIL (`locale` unexpected / Polish voice pulled).

- [x] **Step 3: Implement locale-aware pull + desktop pass-through**

In `pull_models.py`:

```python
def pull_profile(
    settings: Settings,
    progress: ProgressCallback | None = None,
    skip_huggingface: bool = False,
    locale: Literal["en", "pl"] | None = None,
) -> None:
    ...
    if not skip_huggingface:
        ...
        voice = voice_for_locale(locale) if locale is not None else profile.tts_voice
        pull_piper_voice(voice, progress)
```

CLI: `--locale {en,pl}` optional; forward into `pull_profile`.

In `pullProfileModels` (`main.ts`), both Darwin and non-Darwin spawn args must include:

```ts
'--locale', uiLocale
```

**Ordering constraint (explicit):** `refreshUiLocale()` must have completed before the first `pullProfileModels()` in that session. Today `app.whenReady` refreshes locale before the launch loop, and `startBackend` refreshes again before `ensureRuntime` — keep that order. If a new call site invokes pull without refresh, fix the call site in the same change.

Add a desktop test that reads `src/main/main.ts` (same style as `bootstrap.test.ts`) and asserts `--locale` appears next to `rag_engine.pull_models`.

- [x] **Step 4: Run tests**

```bash
cd services/rag-engine && uv run python -m pytest tests/test_pull_models.py -v
pnpm --filter desktop test -- src/main/bootstrap.test.ts src/main/pull-locale.test.ts
```

Expected: PASS (create `pull-locale.test.ts` only if the assertion is not folded into an existing main source test).

- [x] **Step 5: Commit** (only if the user asks)

```bash
git commit -m "$(cat <<'EOF'
fix(rag-engine): pull first-run Piper voice for UI locale

English-first installs were stuck with the Polish profile voice until a
manual language switch fetched the matching Piper model.
EOF
)"
```

---

### Task 2: Missing locale voice must not fail silently

**Files:**
- Modify: `services/rag-engine/rag_engine/speech/stream_speak.py`
- Modify: `services/rag-engine/rag_engine/routers/ask.py` and/or `lesson.py` only if notice must be emitted outside the helper
- Modify: `packages/components/src/language-switcher/LanguageSwitcher.tsx`
- Modify: `apps/web/src/i18n/locales/en/common.json` + `pl/common.json`
- Test: `services/rag-engine/tests/test_speech.py` (or new `test_stream_speak.py`)
- Test: `packages/components/src/language-switcher/LanguageSwitcher.test.tsx` (extend existing)

**Interfaces:**
- Consumes: `voice_is_ready`, `ensure_piper_voice`, `voice_for_locale`
- Produces: before first TTS attempt when `speak=true`: ensure voice for `locale`; on hard failure yield `NoticeEvent(code="speech_voice_missing")` once and continue tokens without pretending audio works; LanguageSwitcher shows failure copy when ensure-voice non-OK

**Premortem mitigations in this task:** silent `_audio_frame` skip tiger; empty `catch` on language switch.

- [x] **Step 1: Write failing tests**

```python
@pytest.mark.asyncio
async def test_speak_emits_notice_when_voice_missing(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def tokens() -> AsyncIterator[str]:
        yield "Hello world. "
        yield "More text."

    async def never() -> bool:
        return False

    monkeypatch.setattr(
        "rag_engine.speech.stream_speak.ensure_piper_voice",
        lambda *_a, **_k: (_ for _ in ()).throw(FileNotFoundError("no voice")),
    )

    frames = [
        frame
        async for frame in speak_alongside_tokens(
            tokens(),
            speak=True,
            storage_dir=tmp_path,
            locale="en",
            is_disconnected=never,
        )
    ]
    assert any("speech_voice_missing" in frame for frame in frames)
    assert not any('"type":"audio"' in frame or '"type": "audio"' in frame for frame in frames)
```

Exact JSON shape must match `encode_event(NoticeEvent(...))` — adjust assertion to the real encoder output.

Also:

```python
@pytest.mark.asyncio
async def test_speak_yields_audio_before_token_stream_ends(monkeypatch, tmp_path):
    # Fake synthesize_sentence_wav → b"WAV"
    # Token iterator yields "One. " then "Two"
    # Collect frames; assert an audio frame appears before the iterator is exhausted
    # (e.g. after first sentence, before second token batch finishes)
```

LanguageSwitcher test: when `fetch` rejects or returns non-OK, assert `t('language.ensureVoiceFailed')` (new key) is shown; success path still shows transient ensuring status.

- [x] **Step 2: Run tests — expect FAIL**

```bash
cd services/rag-engine && uv run python -m pytest tests/test_speech.py tests/test_stream_speak.py -k "voice_missing or audio_before" -v
pnpm --filter @bga/components test -- src/language-switcher/LanguageSwitcher.test.tsx
```

- [x] **Step 3: Implement**

Preferred behaviour when `speak=true`:

1. Resolve `voice = voice_for_locale(locale)`.
2. If not `voice_is_ready`, call `ensure_piper_voice(storage_dir, locale)` once (may download).
3. If still not ready / ensure raises → yield **one** `NoticeEvent(code="speech_voice_missing")`, then stream tokens only (no audio).
4. Keep per-sentence `_audio_frame` catch for mid-stream Piper glitches, but do **not** rely on it as the only missing-voice path.

`LanguageSwitcher`: on non-OK / network error set local error state with i18n string; clear on next successful switch. Do not leave the player with only a finished spinner.

Add catalogue keys in **both** locales, e.g.:

- `language.ensureVoiceFailed`
- map engine notice `speech_voice_missing` in the existing notice catalogue if Ask/Lesson surfaces codes that way (follow current notice rendering pattern; do not hardcode English in the component).

- [x] **Step 4: Run tests — expect PASS**

```bash
cd services/rag-engine && uv run python -m pytest tests/test_speech.py tests/test_stream_speak.py -v
pnpm --filter @bga/components test -- src/language-switcher/LanguageSwitcher.test.tsx
pnpm --filter web test -- src/i18n/locales.test.ts
```

- [x] **Step 5: Commit** (only if the user asks)

```bash
git commit -m "$(cat <<'EOF'
fix(rag-engine): surface missing Piper voice instead of silent skip

Read-aloud could stay quiet when the locale voice was absent while health
still looked fine because another profile voice existed.
EOF
)"
```

---

### Task 3: Lock Ask voice request wiring in automated tests

**Files:**
- Modify: `packages/hooks/src/use-ask-stream/useAskStream.test.tsx` (create if missing)
- Modify: `packages/components/src/rules-chat/RulesChat.test.tsx`
- Do **not** redesign RulesChat for tests

**Interfaces:**
- Consumes: existing `ask(request, { audio, onAudio })` FormData path in `useAskStream`
- Produces: regression locks for multipart fields + transcript rename behaviour

**Premortem mitigations in this task:** flaky / fake voice-coverage tiger.

- [x] **Step 1: Prefer the cheap pure lock first — `useAskStream` FormData**

Write a failing hook test that calls `ask` with `audio: new Blob([…], { type: 'audio/wav' })` and asserts:

- `fetch` URL ends with `/ask` (or proxied path the hook already uses)
- `body` is `FormData`
- `form.get('speak')`, `form.get('locale')`, `form.get('gameId')`, `form.get('audio')` match inputs
- JSON path still sends a JSON body when `audio` is omitted

- [x] **Step 2: Run hook test — expect FAIL if coverage missing, else tighten assertions until they would catch a regression**

```bash
pnpm --filter @bga/hooks test -- src/use-ask-stream/useAskStream.test.tsx
```

- [x] **Step 3: RulesChat integration with a file-top mock (not mid-test hand-waving)**

At the **top** of `RulesChat.test.tsx` (Vitest hoist rules):

```tsx
const completeRecording = vi.fn<(wav: Blob) => void>();

vi.mock('@bga/hooks/use-hold-to-talk', () => ({
  useHoldToTalk: (options: {
    onRecordingComplete: (wav: Blob) => void;
    onHoldStart?: () => void;
    disabled?: boolean;
  }) => ({
    isHolding: false,
    isSupported: true,
    errorCode: null,
    onPressStart: () => options.onHoldStart?.(),
    onPressEnd: () => {
      completeRecording.mockImplementation(options.onRecordingComplete);
      options.onRecordingComplete(new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/wav' }));
    },
  }),
}));
```

Wire the mic button: `pointerDown` then `pointerUp` (matches `onMicPointerDown` / `onMicPointerUp`), after selecting a game.

SSE fixture **must** include a `transcript` event before tokens so the pending question renames:

```text
data: {"type":"transcript","text":"How do factories score?"}\n\n
data: {"type":"sources","sources":[]}\n\n
data: {"type":"token","text":"Factories score like this."}\n\n
data: {"type":"done","answerId":"1","groundedness":"grounded"}\n\n
```

Assertions:

1. Ask `fetch` used `FormData` with `audio`
2. Visible question / thread text becomes the transcript (not only `pendingQuestion`)

If the file-top mock fights other tests in the same file, split voice cases into `RulesChat.voice.test.tsx` — allowed and preferred over weakening the mock.

- [x] **Step 4: Run component + hook tests**

```bash
pnpm --filter @bga/hooks test -- src/use-ask-stream/useAskStream.test.tsx
pnpm --filter @bga/components test -- src/rules-chat/RulesChat.test.tsx src/rules-chat/RulesChat.voice.test.tsx
```

Expected: PASS.

- [x] **Step 5: Commit** (only if the user asks)

```bash
git commit -m "$(cat <<'EOF'
test(components): lock RulesChat multipart voice Ask path

Keeps hold-to-talk FormData fields and transcript-as-question behaviour
from regressing without a packaged smoke run.
EOF
)"
```

---

### Task 4: Correct stale ROADMAP claims (docs only, no ✅ yet)

**Files:**
- Modify: `docs/ROADMAP.md` Stage 5 section only

**Rule:** Update “already / outstanding” to match code **now**, but keep heading `🚧 partially complete` until Task 6 Windows acceptance passes.

- [x] **Step 1: Edit Stage 5 lists**

Remove from outstanding (because already shipped):

- “extend the same voice UX from Learn to the main rules-question flow”

Keep / rewrite outstanding to the true leftovers, e.g.:

- prove packaged Mac readiness (speech extras + locale voice path)
- prove packaged Windows readiness (`faster-whisper`)
- finish missing-voice notice + locale first-run pull if not yet merged
- mark complete only after Mac **and** Windows acceptance

- [x] **Step 2: Do not flip to ✅ in this task**

- [x] **Step 3: Commit** (only if the user asks)

```bash
git commit -m "$(cat <<'EOF'
docs(docs): align Stage 5 outstanding list with shipped voice UI

Ask already has hold-to-talk; the remaining gap is locale voice readiness
and cross-platform packaged acceptance.
EOF
)"
```

---

### Task 5: Packaged Mac readiness (evidence, not vibes)

**Files:** code only if a real packaging bug appears; otherwise checklist evidence in the PR / ROADMAP note.

**Exact paths (do not invent others):**

- Piper voices: `~/Library/Application Support/desktop/storage/player/voices/piper/{voice}.onnx` (+ `.onnx.json`)
- Python env: `~/Library/Application Support/desktop/python-env/`
- Diagnostics: in-app “save diagnostics” / `desktop:save-diagnostics` notes (`ollamaPath`, ports) — prefer this over guessing `127.0.0.1:8000`

**Premortem mitigations:** wrong voice directory; dynamic engine port.

- [x] **Step 1: Install the build that contains Tasks 1–2**

Rebuild/reinstall packaged BGA from this branch (same packaging flow you already use).

- [x] **Step 2: Speech imports in the app venv**

```bash
"$HOME/Library/Application Support/desktop/python-env/bin/python" -c \
  "import piper; import mlx_whisper; print('speech-ok')"
```

Expected: `speech-ok` on Apple Silicon.

- [x] **Step 3: Locale voice files after first ensure-runtime**

For UI locale `en`:

```bash
ls "$HOME/Library/Application Support/desktop/storage/player/voices/piper/en_US-lessac-medium.onnx"
ls "$HOME/Library/Application Support/desktop/storage/player/voices/piper/en_US-lessac-medium.onnx.json"
```

For `pl`: the `pl_PL-bass-high` pair.

- [ ] **Step 4: Player-visible readiness**

In the running app: readiness banner must not claim speech missing when packages + locale voice are present. If it does, fix health/locale mismatch (likely still using profile-only TTS readiness) in a **new failing test** before changing `health.py`.

Optional health probe: use the port from diagnostics notes, not a hard-coded 8000.

- [ ] **Step 5: Mac manual acceptance slice**

Player path only:

1. Read aloud off → voice Ask → transcript in thread → answer text → **no** audio.
2. Read aloud on → first audio starts before stream ends → new hold interrupts audio.
3. Language switch en↔pl → ensuring status → on failure, **failure copy** (Task 2) → on success, spoken answers match locale.
4. Learn digression hold-to-talk + auto-advance waits for audio queue.

- [ ] **Step 6: Record Mac result**

Write a short dated note under Stage 5 outstanding / a bullet: `Mac packaged acceptance: PASS YYYY-MM-DD` (or FAIL with the exact broken step). No ✅ stage flip yet.

---

### Task 6: Packaged Windows acceptance + stage completion gate

**Files:**
- Modify: `docs/ROADMAP.md`
- Modify: `docs/superpowers/plans/2026-09-09-stage-5-voice.md` todo statuses when done

**Premortem mitigations:** Mac-only false complete; Windows elephant.

- [x] **Step 1: Decide Windows access up front**

If no Windows machine/VM this cycle → stop here, leave 🚧, document blocker, and **do not** mark complete.

- [ ] **Step 2: Windows packaged checks**

Same player acceptance as Task 5 Steps 5, with:

```text
import faster_whisper  # not mlx_whisper
```

inside the Windows app venv.

- [ ] **Step 3: Only after Mac PASS + Windows PASS**

1. Set Stage 5 heading to ✅ **complete**
2. Clear outstanding closure bullets (or replace with “none — accepted Mac+Win YYYY-MM-DD”)
3. Mark original plan todos completed

- [ ] **Step 4: Commit** (only if the user asks)

```bash
git commit -m "$(cat <<'EOF'
docs(docs): mark Stage 5 voice complete after Mac and Windows acceptance

Packaged spoken Ask/Learn passed on both platforms, including locale voice
readiness and interruptible read-aloud.
EOF
)"
```

---

## Out of scope

- Stage 5B tablet / LAN / mkcert / enforcing CSP
- WebSocket audio transport
- Cloud STT/TTS
- Expanding eval question sets (Stage 6)
- Pulling **both** Piper voices on every first run

## Spec coverage self-check

| Stage 5 requirement | Task |
| --- | --- |
| Spoken question → spoken answer; first sound before generation ends | Task 2 automated ordering + Tasks 5–6 manual |
| Same words stay in the thread | Task 3 transcript rename + Tasks 5–6 |
| Read-aloud off stays silent | Tasks 5–6 |
| Language switch prepares matching Piper voice | Tasks 1–2 + 5–6 |
| Packaged desktop prepares speech extras/voices | Tasks 1 + 5–6 |
| Ask voice UX (already coded) | Task 3 locks; Task 4 corrects ROADMAP; Tasks 5–6 prove |
| Both macOS and Windows | Task 6 gate |

## Placeholder scan

- Removed “adapt the stub” / incomplete transcript test bodies.
- Voice filesystem path corrected to `storage/player/voices/piper/`.
- Windows completion is an explicit gate, not implied.
- Silent missing-voice failure has a dedicated task with tests.
