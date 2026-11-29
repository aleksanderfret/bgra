from collections.abc import AsyncIterator
from pathlib import Path

import pytest

from rag_engine.speech.stream_speak import speak_alongside_tokens


@pytest.mark.asyncio
async def test_speak_emits_notice_when_voice_missing(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def tokens() -> AsyncIterator[str]:
        yield "Hello world. "
        yield "More text."

    async def never() -> bool:
        return False

    def boom(*_args: object, **_kwargs: object) -> str:
        raise FileNotFoundError("no voice")

    monkeypatch.setattr("rag_engine.speech.stream_speak.voice_is_ready", lambda *_a, **_k: False)
    monkeypatch.setattr("rag_engine.speech.stream_speak.ensure_piper_voice", boom)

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
    joined = "".join(frames)
    assert "speech_voice_missing" in joined
    assert '"type":"audio"' not in joined.replace(" ", "")


@pytest.mark.asyncio
async def test_speak_yields_audio_before_token_stream_ends(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def tokens() -> AsyncIterator[str]:
        yield "One. "
        yield "Two"

    async def never() -> bool:
        return False

    monkeypatch.setattr("rag_engine.speech.stream_speak.voice_is_ready", lambda *_a, **_k: True)
    monkeypatch.setattr(
        "rag_engine.speech.stream_speak.synthesize_sentence_wav",
        lambda *_a, **_k: b"RIFFWAV",
    )

    kinds: list[str] = []
    async for frame in speak_alongside_tokens(
        tokens(),
        speak=True,
        storage_dir=tmp_path,
        locale="en",
        is_disconnected=never,
    ):
        compact = frame.replace(" ", "")
        if '"type":"token"' in compact:
            kinds.append("token")
        elif '"type":"audio"' in compact:
            kinds.append("audio")

    assert "audio" in kinds
    assert "token" in kinds
    assert kinds.index("audio") < len(kinds) - 1 or kinds.count("token") >= 2
    assert kinds.index("audio") > kinds.index("token")
