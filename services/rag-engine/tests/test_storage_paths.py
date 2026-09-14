from pathlib import Path

import pytest

from rag_engine.storage_paths import (
    InvalidDocKeyError,
    InvalidGameIdError,
    InvalidGameTitleError,
    InvalidSessionIdError,
    StoragePathEscapeError,
    assert_game_id,
    assert_game_title,
    assert_under_storage,
    chunks_path,
    document_dir,
    game_assets_dir,
    game_titles_equal,
    index_dir,
    lesson_active_pointer_path,
    lesson_archive_dir,
    lesson_session_path,
    lesson_sessions_dir,
    page_image_url,
    page_png_path,
    player_dir,
    slugify_doc_key,
    slugify_game_id,
)


def test_assert_game_id_accepts_slugs() -> None:
    assert assert_game_id("azul") == "azul"
    assert assert_game_id("brass-birmingham") == "brass-birmingham"


@pytest.mark.parametrize(
    "game_id",
    ["../x", "Azul", "azul/rulebook", "..", "azul\x00", ""],
)
def test_assert_game_id_rejects_non_slugs(game_id: str) -> None:
    with pytest.raises(InvalidGameIdError):
        assert_game_id(game_id)


def test_paths_stay_under_storage(tmp_path: Path) -> None:
    storage = tmp_path / "storage"
    storage.mkdir()

    game_dir = game_assets_dir(storage, "azul")
    assert game_dir == (storage / "assets" / "azul").resolve()

    png = page_png_path(storage, "azul", "rulebook", "main", 4)
    assert png.name == "p04.png"
    assert "documents/rulebook/main" in str(png)

    doc = document_dir(storage, "azul", "rulebook", "main")
    assert doc.name == "main"

    chunks = chunks_path(storage, "azul", "rulebook", "main")
    assert chunks.name == "chunks.jsonl"

    index = index_dir(storage)
    assert index == (storage / "index").resolve()


def test_player_lesson_paths_stay_under_storage(tmp_path: Path) -> None:
    storage = tmp_path / "storage"
    storage.mkdir()
    session_id = "a" * 32

    assert player_dir(storage) == (storage / "player").resolve()
    assert lesson_sessions_dir(storage) == (storage / "player" / "lessons" / "sessions").resolve()
    assert (
        lesson_session_path(storage, session_id)
        == (storage / "player" / "lessons" / "sessions" / f"{session_id}.json").resolve()
    )
    assert (
        lesson_active_pointer_path(storage, "azul")
        == (storage / "player" / "lessons" / "active" / "azul.json").resolve()
    )
    assert (
        lesson_archive_dir(storage, "azul")
        == (storage / "player" / "lessons" / "archive" / "azul").resolve()
    )


@pytest.mark.parametrize(
    "session_id",
    ["", "..", "../evil", "a/b", "not-hex", "A" * 32, "a" * 31, "a" * 33],
)
def test_lesson_session_path_rejects_unsafe_ids(tmp_path: Path, session_id: str) -> None:
    storage = tmp_path / "storage"
    storage.mkdir()
    with pytest.raises(InvalidSessionIdError):
        lesson_session_path(storage, session_id)


def test_assert_under_storage_rejects_escape(tmp_path: Path) -> None:
    storage = tmp_path / "storage"
    storage.mkdir()
    outside = tmp_path / "outside.txt"
    outside.write_text("nope", encoding="utf-8")

    with pytest.raises(StoragePathEscapeError):
        assert_under_storage(outside, storage)


def test_document_key_rejects_path_segments(tmp_path: Path) -> None:
    storage = tmp_path / "storage"
    storage.mkdir()
    with pytest.raises(InvalidDocKeyError):
        document_dir(storage, "azul", "rulebook", "../evil")


def test_page_image_url_is_engine_relative() -> None:
    assert (
        page_image_url("azul", "rulebook", "main", 4)
        == "/static/assets/azul/documents/rulebook/main/p04.png"
    )


def test_slugify_doc_key() -> None:
    assert slugify_doc_key("Solo mode") == "solo-mode"
    assert slugify_doc_key("  ") == "main"


def test_slugify_game_id_transliterates_polish() -> None:
    assert slugify_game_id("żółwik") == "zolwik"
    assert slugify_game_id("Łódź") == "lodz"
    assert slugify_game_id("Brass Birmingham") == "brass-birmingham"
    assert slugify_game_id("!!!") is None


def test_assert_game_title_and_equality() -> None:
    assert assert_game_title("  Azul ") == "Azul"
    assert game_titles_equal("Azul", "azul")
    with pytest.raises(InvalidGameTitleError):
        assert_game_title("   ")
