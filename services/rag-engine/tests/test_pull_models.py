from pathlib import Path
from unittest.mock import patch

import pytest

from rag_engine.pull_models import main, ollama_fields, pull_profile
from rag_engine.settings import PROFILES, Settings


def test_ollama_fields_skip_absent_optional_models() -> None:
    fields = dict(ollama_fields(PROFILES["minimal-16gb"]))
    assert "llm" in fields
    assert "embedding" in fields
    assert "llm_arbiter" not in fields
    assert "vision" not in fields


def test_full_profile_lists_arbiter_and_vision() -> None:
    fields = dict(ollama_fields(PROFILES["full-64gb"]))
    assert "llm_arbiter" in fields
    assert "vision" in fields


def test_pull_profile_warns_when_tag_missing_after_pull(
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
) -> None:
    settings = Settings(storage_dir=tmp_path, model_profile="minimal-16gb")

    with (
        patch("rag_engine.pull_models.pull_ollama_model"),
        patch("rag_engine.pull_models.ollama_tags", return_value={"bge-m3"}),
    ):
        pull_profile(settings, skip_huggingface=True)

    captured = capsys.readouterr()
    assert "WARNING" in captured.out
    assert "qwen3:8b" in captured.out


def test_pull_profile_confirms_when_all_present(
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
) -> None:
    settings = Settings(storage_dir=tmp_path, model_profile="minimal-16gb")

    with (
        patch("rag_engine.pull_models.pull_ollama_model"),
        patch("rag_engine.pull_models.ollama_tags", return_value={"qwen3:8b", "bge-m3"}),
    ):
        pull_profile(settings, skip_huggingface=True)

    captured = capsys.readouterr()
    assert "verified as installed" in captured.out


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
        lambda *_args, **_kwargs: {
            "qwen3:30b-a3b-instruct-2507-q4_K_M",
            "bge-m3",
        },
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
        lambda _platform=None: "mlx-whisper",
    )

    settings = Settings(model_profile="starter-32gb")
    assert settings.profile.tts_voice == "pl_PL-bass-high"
    pull_profile(settings, locale="en")

    assert pulled == ["en_US-lessac-medium"]


def test_main_forwards_locale(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: dict[str, object] = {}

    def fake_pull(
        settings: Settings,
        *,
        progress: object = None,
        skip_huggingface: bool = False,
        locale: str | None = None,
    ) -> None:
        seen["locale"] = locale

    monkeypatch.setattr("rag_engine.pull_models.pull_profile", fake_pull)
    assert main(["--profile", "starter-32gb", "--locale", "en"]) == 0
    assert seen["locale"] == "en"
