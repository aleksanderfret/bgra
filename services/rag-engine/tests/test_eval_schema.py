from pathlib import Path

import pytest

from rag_engine.eval.schema import EvalSetError, parse_eval_set
from rag_engine.eval.sets import EvalPathEscapeError, load_eval_set, save_eval_set


def _minimal_set(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "gameId": "eval-fixture",
        "title": "Eval fixture",
        "questions": [
            {
                "id": "in-book-draw",
                "group": "in_book",
                "question": "How many tiles do you draw?",
                "expect": "answer",
                "pages": [1],
                "reference": "Draw 4 tiles.",
                "mustInclude": ["4"],
            }
        ],
    }
    base.update(overrides)
    return base


def test_parse_accepts_valid_set() -> None:
    parsed = parse_eval_set(_minimal_set())
    assert parsed.game_id == "eval-fixture"
    assert parsed.questions[0].pages == [1]


def test_parse_rejects_invalid_game_id() -> None:
    with pytest.raises(EvalSetError, match="game"):
        parse_eval_set(_minimal_set(gameId="../x"))


def test_parse_requires_pages_when_expect_answer() -> None:
    with pytest.raises(EvalSetError, match="pages"):
        parse_eval_set(
            _minimal_set(
                questions=[
                    {
                        "id": "q1",
                        "group": "in_book",
                        "question": "Hi?",
                        "expect": "answer",
                        "reference": "x",
                    }
                ]
            )
        )


def test_parse_refuse_forbids_pages() -> None:
    with pytest.raises(EvalSetError, match="refuse"):
        parse_eval_set(
            _minimal_set(
                questions=[
                    {
                        "id": "q1",
                        "group": "out_of_book",
                        "question": "Capital of France?",
                        "expect": "refuse",
                        "pages": [1],
                    }
                ]
            )
        )


def test_parse_rejects_unknown_group() -> None:
    with pytest.raises(EvalSetError, match="group"):
        parse_eval_set(
            _minimal_set(
                questions=[
                    {
                        "id": "q1",
                        "group": "layout",
                        "question": "Hi?",
                        "expect": "refuse",
                    }
                ]
            )
        )


def test_save_and_load_roundtrip(tmp_path: Path) -> None:
    parsed = parse_eval_set(_minimal_set())
    save_eval_set(tmp_path, parsed)
    loaded = load_eval_set(tmp_path, "eval-fixture")
    assert loaded.game_id == parsed.game_id
    assert loaded.questions[0].id == "in-book-draw"
    assert loaded.questions[0].must_include == ["4"]


def test_load_rejects_symlink_escape(tmp_path: Path) -> None:
    from rag_engine.eval.sets import eval_set_path

    target = eval_set_path(tmp_path, "eval-fixture")
    outside = tmp_path.parent / "outside-eval.yaml"
    outside.write_text("gameId: eval-fixture\ntitle: x\nquestions: []\n", encoding="utf-8")
    try:
        target.symlink_to(outside)
    except OSError:
        pytest.skip("symlinks unavailable")
    with pytest.raises(EvalPathEscapeError):
        load_eval_set(tmp_path, "eval-fixture")
