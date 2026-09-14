"""Run an eval set through the ask path and persist results."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from datetime import UTC, datetime

from fastapi import FastAPI, Request

from rag_engine.contract import (
    AskRequest,
    ErrorEvent,
    EvalDoneEvent,
    EvalProgressEvent,
    EvalQuestionDoneEvent,
    EvalRunSummary,
)
from rag_engine.eval.ask_client import ask_via_asgi, judge_answer_agrees
from rag_engine.eval.results import append_run_result, new_run_id
from rag_engine.eval.schema import EvalSet
from rag_engine.eval.score import (
    AskOutcome,
    QuestionScore,
    report_from_scores,
    score_question,
)
from rag_engine.settings import Settings
from rag_engine.sse import encode_event

_run_lock = asyncio.Lock()


class EvalBusyError(RuntimeError):
    pass


def is_eval_busy() -> bool:
    return _run_lock.locked()


async def try_begin_eval_run() -> bool:
    """Acquire the run lock without waiting (asyncio-safe check then acquire)."""
    if _run_lock.locked():
        return False
    await _run_lock.acquire()
    return True


def end_eval_run() -> None:
    _run_lock.release()


async def run_eval_set(
    *,
    app: FastAPI,
    http_request: Request,
    settings: Settings,
    eval_set: EvalSet,
    judge: bool,
) -> AsyncIterator[str]:
    """Caller must hold the eval run lock via `try_begin_eval_run` / `end_eval_run`."""
    started = datetime.now(UTC)
    run_id = new_run_id()
    scores: list[QuestionScore] = []
    total = len(eval_set.questions)

    try:
        for index, question in enumerate(eval_set.questions):
            if await http_request.is_disconnected():
                yield encode_event(ErrorEvent(code="eval_aborted", message="Client disconnected."))
                return

            yield encode_event(
                EvalProgressEvent(
                    index=index,
                    total=total,
                    question_id=question.id,
                )
            )

            ask_payload = AskRequest(
                game_id=eval_set.game_id,
                question=question.question,
                mode="arbitrate",
                expansion_ids=list(question.expansion_ids),
                speak=False,
            )
            collected = await ask_via_asgi(app, ask_payload)
            outcome = collected.outcome

            if judge and question.expect == "answer" and question.reference:
                agrees = await judge_answer_agrees(
                    settings,
                    question=question.question,
                    reference=question.reference,
                    answer_text=outcome.answer_text,
                )
                outcome = AskOutcome(
                    answer_text=outcome.answer_text,
                    groundedness=outcome.groundedness,
                    source_pages=outcome.source_pages,
                    source_game_ids=outcome.source_game_ids,
                    judge_agrees=agrees,
                )

            scored = score_question(
                question,
                outcome,
                ask_game_id=eval_set.game_id,
                judge=judge,
            )
            scores.append(scored)
            yield encode_event(
                EvalQuestionDoneEvent.model_validate(
                    {
                        "type": "eval_question_done",
                        "questionId": scored.question_id,
                        "pass": scored.passed,
                        "checks": scored.checks.to_wire().model_dump(by_alias=True),
                    }
                )
            )

        report = report_from_scores(eval_set.questions, scores)
        finished = datetime.now(UTC)
        record = append_run_result(
            settings.storage_dir,
            game_id=eval_set.game_id,
            judge=judge,
            started_at=started,
            finished_at=finished,
            report=report,
            run_id=run_id,
        )
        yield encode_event(
            EvalDoneEvent(
                run_id=record.run_id,
                summary=EvalRunSummary(
                    retrieval=record.summary.retrieval,
                    agreement=record.summary.agreement,
                    refusals=record.summary.refusals,
                    total=record.summary.total,
                    passed=record.summary.passed,
                ),
            )
        )
    except Exception as error:
        yield encode_event(ErrorEvent(code="eval_failed", message=str(error) or "Eval run failed."))
