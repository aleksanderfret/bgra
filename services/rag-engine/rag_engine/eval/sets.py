"""Load and save eval YAML sets under BGA_EVAL_DIR."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

from rag_engine.eval.schema import EvalSet, EvalSetError, eval_set_to_wire, parse_eval_set
from rag_engine.storage_paths import assert_game_id


class EvalPathEscapeError(ValueError):
    """An eval path resolved outside the eval root."""


def assert_under_eval_dir(path: Path, eval_dir: Path) -> Path:
    resolved = path.resolve()
    root = eval_dir.resolve()
    try:
        resolved.relative_to(root)
    except ValueError as error:
        raise EvalPathEscapeError(f"Path {resolved} escapes eval root {root}.") from error
    return resolved


def eval_set_path(eval_dir: Path, game_id: str) -> Path:
    assert_game_id(game_id)
    return assert_under_eval_dir(eval_dir / f"{game_id}.yaml", eval_dir)


def list_eval_set_summaries(eval_dir: Path) -> list[dict[str, str]]:
    if not eval_dir.exists():
        return []
    summaries: list[dict[str, str]] = []
    for path in sorted(eval_dir.glob("*.yaml")):
        if path.name.startswith("_"):
            continue
        try:
            loaded = load_eval_set(eval_dir, path.stem)
        except EvalSetError, EvalPathEscapeError, OSError:
            continue
        summaries.append({"gameId": loaded.game_id, "title": loaded.title})
    return summaries


def load_eval_set(eval_dir: Path, game_id: str) -> EvalSet:
    path = eval_set_path(eval_dir, game_id)
    if not path.is_file():
        raise EvalSetError(f"Eval set not found for game {game_id!r}.")
    # Re-check after open in case of TOCTOU / symlink swap.
    assert_under_eval_dir(path, eval_dir)
    raw = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise EvalSetError(f"Eval set {path.name} must be a mapping.")
    parsed = parse_eval_set(raw)
    if parsed.game_id != game_id:
        raise EvalSetError(
            f"Eval set gameId {parsed.game_id!r} does not match file stem {game_id!r}."
        )
    return parsed


def save_eval_set(eval_dir: Path, eval_set: EvalSet) -> Path:
    eval_dir.mkdir(parents=True, exist_ok=True)
    path = eval_set_path(eval_dir, eval_set.game_id)
    payload: dict[str, Any] = eval_set_to_wire(eval_set)
    text = yaml.safe_dump(payload, sort_keys=False, allow_unicode=True)
    path.write_text(text, encoding="utf-8")
    return assert_under_eval_dir(path, eval_dir)
