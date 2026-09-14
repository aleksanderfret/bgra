"""Stage 6 evaluation harness."""

from rag_engine.eval.schema import EvalSet, EvalSetError, parse_eval_set
from rag_engine.eval.score import AskOutcome, EvalScoreReport, score_eval_set, score_question
from rag_engine.eval.sets import (
    EvalPathEscapeError,
    list_eval_set_summaries,
    load_eval_set,
    save_eval_set,
)

__all__ = [
    "AskOutcome",
    "EvalPathEscapeError",
    "EvalScoreReport",
    "EvalSet",
    "EvalSetError",
    "list_eval_set_summaries",
    "load_eval_set",
    "parse_eval_set",
    "save_eval_set",
    "score_eval_set",
    "score_question",
]
