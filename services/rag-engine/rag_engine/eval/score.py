"""Hard scoring for a finished ask outcome (no Ollama)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from rag_engine.contract import EvalQuestion, EvalQuestionChecks, EvalSet

Groundedness = Literal["grounded", "partial", "insufficient_evidence"]


@dataclass(frozen=True)
class AskOutcome:
    answer_text: str
    groundedness: Groundedness
    source_pages: list[int | None]
    source_game_ids: list[str]
    judge_agrees: bool | None = None


@dataclass
class QuestionChecks:
    retrieval: bool | None
    agreement: bool
    refusal: bool | None
    cross_game_ok: bool | None
    detail: list[str] = field(default_factory=list)

    def to_wire(self) -> EvalQuestionChecks:
        return EvalQuestionChecks(
            retrieval=self.retrieval,
            agreement=self.agreement,
            refusal=self.refusal,
            cross_game_ok=self.cross_game_ok,
            detail=list(self.detail),
        )


@dataclass(frozen=True)
class QuestionScore:
    question_id: str
    passed: bool
    checks: QuestionChecks


@dataclass(frozen=True)
class EvalSummary:
    retrieval: float
    agreement: float
    refusals: float
    total: int
    passed: int


@dataclass(frozen=True)
class EvalScoreReport:
    summary: EvalSummary
    questions: list[QuestionScore]


def _contains_ci(haystack: str, needle: str) -> bool:
    return needle.casefold() in haystack.casefold()


def score_question(
    question: EvalQuestion,
    outcome: AskOutcome,
    *,
    ask_game_id: str,
    judge: bool = False,
) -> QuestionScore:
    details: list[str] = []
    retrieval: bool | None = None
    refusal: bool | None = None
    cross_game_ok: bool | None = None

    if question.expect == "answer":
        assert question.pages is not None
        pages = {page for page in outcome.source_pages if page is not None}
        retrieval = any(page in pages for page in question.pages)
        if not retrieval:
            details.append("expected page missing from sources")
        refusal = None
        agreement = _agreement(question, outcome, judge=judge, details=details)
    else:
        refusal = outcome.groundedness == "insufficient_evidence"
        if not refusal:
            details.append("expected insufficient_evidence refusal")
        # Refuse questions: agreement mirrors refusal (one groundedness check).
        agreement = refusal

    if question.group == "cross_game":
        allowed = {ask_game_id, *question.expansion_ids}
        cross_game_ok = all(game_id in allowed for game_id in outcome.source_game_ids)
        if not cross_game_ok:
            details.append("source gameId outside active set")

    passed = agreement
    if retrieval is False:
        passed = False
    if refusal is False:
        passed = False
    if cross_game_ok is False:
        passed = False

    return QuestionScore(
        question_id=question.id,
        passed=passed,
        checks=QuestionChecks(
            retrieval=retrieval,
            agreement=agreement,
            refusal=refusal,
            cross_game_ok=cross_game_ok,
            detail=details,
        ),
    )


def _agreement(
    question: EvalQuestion,
    outcome: AskOutcome,
    *,
    judge: bool,
    details: list[str],
) -> bool:
    if judge:
        if outcome.judge_agrees is None:
            details.append("agreement: judge missing")
            return False
        if not outcome.judge_agrees:
            details.append("agreement: judge disagreed")
        return outcome.judge_agrees

    text = outcome.answer_text
    for needle in question.must_include:
        if not _contains_ci(text, needle):
            details.append(f"agreement: missing {needle!r}")
            return False
    for needle in question.must_not_include:
        if _contains_ci(text, needle):
            details.append(f"agreement: forbidden {needle!r}")
            return False
    return True


def report_from_scores(
    questions: list[EvalQuestion],
    scores: list[QuestionScore],
) -> EvalScoreReport:
    retrieval_hits = 0
    retrieval_total = 0
    agreement_hits = 0
    refusal_hits = 0
    refusal_total = 0
    by_id = {item.question_id: item for item in scores}

    for question in questions:
        scored = by_id[question.id]
        if scored.checks.agreement:
            agreement_hits += 1
        if question.expect == "answer":
            retrieval_total += 1
            if scored.checks.retrieval:
                retrieval_hits += 1
        else:
            refusal_total += 1
            if scored.checks.refusal:
                refusal_hits += 1

    passed = sum(1 for item in scores if item.passed)
    total = len(scores)
    return EvalScoreReport(
        summary=EvalSummary(
            retrieval=(retrieval_hits / retrieval_total) if retrieval_total else 1.0,
            agreement=(agreement_hits / total) if total else 1.0,
            refusals=(refusal_hits / refusal_total) if refusal_total else 1.0,
            total=total,
            passed=passed,
        ),
        questions=list(scores),
    )


def score_eval_set(
    eval_set: EvalSet,
    outcomes: dict[str, AskOutcome],
    *,
    judge: bool = False,
) -> EvalScoreReport:
    scores = [
        score_question(
            question,
            outcomes[question.id],
            ask_game_id=eval_set.game_id,
            judge=judge,
        )
        for question in eval_set.questions
    ]
    return report_from_scores(eval_set.questions, scores)
