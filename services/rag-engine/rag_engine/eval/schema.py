"""Eval set parsing and business validation (Stage 6).

Wire shapes live in `rag_engine.contract`; this module adds YAML/API rules
that the shared contract does not encode.
"""

from __future__ import annotations

from typing import Any

from pydantic import ValidationError

from rag_engine.contract import EvalQuestion, EvalSet
from rag_engine.storage_paths import assert_game_id

__all__ = [
    "EvalQuestion",
    "EvalSet",
    "EvalSetError",
    "eval_set_to_wire",
    "parse_eval_set",
]


class EvalSetError(ValueError):
    """Invalid eval YAML or payload."""


def _validate_business(eval_set: EvalSet) -> EvalSet:
    try:
        assert_game_id(eval_set.game_id)
    except Exception as error:
        raise EvalSetError(f"Invalid game id {eval_set.game_id!r}.") from error

    seen: set[str] = set()
    for question in eval_set.questions:
        if question.id in seen:
            raise EvalSetError(f"Duplicate question id {question.id!r}.")
        seen.add(question.id)
        for expansion_id in question.expansion_ids:
            try:
                assert_game_id(expansion_id)
            except Exception as error:
                raise EvalSetError(f"Invalid expansion id {expansion_id!r}.") from error
        if question.expect == "answer":
            if not question.pages:
                raise EvalSetError("pages are required when expect is answer.")
            if any(page < 1 for page in question.pages):
                raise EvalSetError("pages must be >= 1.")
            if not (question.reference and question.reference.strip()):
                raise EvalSetError("reference is required when expect is answer.")
        elif question.pages:
            raise EvalSetError("refuse questions must not set pages.")
    if not eval_set.questions:
        raise EvalSetError("questions must not be empty.")
    if not eval_set.title.strip():
        raise EvalSetError("title must not be empty.")
    return eval_set


def parse_eval_set(data: dict[str, Any] | EvalSet) -> EvalSet:
    if isinstance(data, EvalSet):
        return _validate_business(data)
    try:
        parsed = EvalSet.model_validate(data)
    except ValidationError as error:
        raise EvalSetError(str(error)) from error
    except Exception as error:
        raise EvalSetError(str(error)) from error
    return _validate_business(parsed)


def eval_set_to_wire(eval_set: EvalSet) -> dict[str, Any]:
    return eval_set.model_dump(by_alias=True, exclude_none=True)
