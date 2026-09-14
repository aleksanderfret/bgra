"""Persist and compare eval run results under storage/eval/results."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from rag_engine.contract import (
    EvalQuestionResult,
    EvalRunSummary,
)
from rag_engine.contract import (
    EvalRunRecord as WireEvalRunRecord,
)
from rag_engine.eval.score import EvalScoreReport, EvalSummary, QuestionChecks, QuestionScore
from rag_engine.storage_paths import assert_game_id, assert_under_storage

_RUN_ID_RE = re.compile(r"^[0-9a-f]{32}$")


@dataclass(frozen=True)
class EvalRunRecord:
    run_id: str
    game_id: str
    started_at: str
    finished_at: str
    judge: bool
    summary: EvalSummary
    questions: list[QuestionScore]


@dataclass(frozen=True)
class EvalRunDiffItem:
    question_id: str
    previous_pass: bool
    next_pass: bool


def eval_results_root(storage_dir: Path) -> Path:
    return assert_under_storage(storage_dir / "eval" / "results", storage_dir)


def eval_game_results_dir(storage_dir: Path, game_id: str) -> Path:
    assert_game_id(game_id)
    return assert_under_storage(eval_results_root(storage_dir) / game_id, storage_dir)


def run_record_to_wire(record: EvalRunRecord) -> WireEvalRunRecord:
    return WireEvalRunRecord(
        run_id=record.run_id,
        game_id=record.game_id,
        started_at=record.started_at,
        finished_at=record.finished_at,
        judge=record.judge,
        summary=EvalRunSummary(
            retrieval=record.summary.retrieval,
            agreement=record.summary.agreement,
            refusals=record.summary.refusals,
            total=record.summary.total,
            passed=record.summary.passed,
        ),
        questions=[
            EvalQuestionResult.model_validate(
                {
                    "id": item.question_id,
                    "pass": item.passed,
                    "checks": {
                        "retrieval": item.checks.retrieval,
                        "agreement": item.checks.agreement,
                        "refusal": item.checks.refusal,
                        "crossGameOk": item.checks.cross_game_ok,
                        "detail": list(item.checks.detail),
                    },
                }
            )
            for item in record.questions
        ],
    )


def run_record_to_json(record: EvalRunRecord) -> dict[str, object]:
    return run_record_to_wire(record).model_dump(by_alias=True)


def run_record_from_json(data: dict[str, object]) -> EvalRunRecord:
    wire = WireEvalRunRecord.model_validate(data)
    return EvalRunRecord(
        run_id=wire.run_id,
        game_id=wire.game_id,
        started_at=wire.started_at,
        finished_at=wire.finished_at,
        judge=wire.judge,
        summary=EvalSummary(
            retrieval=wire.summary.retrieval,
            agreement=wire.summary.agreement,
            refusals=wire.summary.refusals,
            total=wire.summary.total,
            passed=wire.summary.passed,
        ),
        questions=[
            QuestionScore(
                question_id=item.id,
                passed=item.passed,
                checks=QuestionChecks(
                    retrieval=item.checks.retrieval,
                    agreement=item.checks.agreement,
                    refusal=item.checks.refusal,
                    cross_game_ok=item.checks.cross_game_ok,
                    detail=list(item.checks.detail),
                ),
            )
            for item in wire.questions
        ],
    )


def new_run_id() -> str:
    return uuid4().hex


def append_run_result(
    storage_dir: Path,
    *,
    game_id: str,
    judge: bool,
    started_at: datetime,
    finished_at: datetime,
    report: EvalScoreReport,
    run_id: str | None = None,
) -> EvalRunRecord:
    assert_game_id(game_id)
    rid = run_id or new_run_id()
    if not _RUN_ID_RE.fullmatch(rid):
        raise ValueError(f"Invalid run id {rid!r}.")
    record = EvalRunRecord(
        run_id=rid,
        game_id=game_id,
        started_at=started_at.astimezone(UTC).isoformat().replace("+00:00", "Z"),
        finished_at=finished_at.astimezone(UTC).isoformat().replace("+00:00", "Z"),
        judge=judge,
        summary=report.summary,
        questions=list(report.questions),
    )
    directory = eval_game_results_dir(storage_dir, game_id)
    directory.mkdir(parents=True, exist_ok=True)
    stamp = finished_at.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")
    path = assert_under_storage(directory / f"{stamp}__{rid}.json", storage_dir)
    path.write_text(json.dumps(run_record_to_json(record), indent=2) + "\n", encoding="utf-8")
    return record


def list_run_results(storage_dir: Path, game_id: str) -> list[EvalRunRecord]:
    directory = eval_game_results_dir(storage_dir, game_id)
    if not directory.is_dir():
        return []
    records: list[EvalRunRecord] = []
    for path in directory.glob("*.json"):
        assert_under_storage(path, storage_dir)
        raw = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            continue
        records.append(run_record_from_json(raw))
    records.sort(key=lambda item: item.finished_at, reverse=True)
    return records


def load_run_result(storage_dir: Path, game_id: str, run_id: str) -> EvalRunRecord:
    if not _RUN_ID_RE.fullmatch(run_id):
        raise ValueError(f"Invalid run id {run_id!r}.")
    for record in list_run_results(storage_dir, game_id):
        if record.run_id == run_id:
            return record
    raise FileNotFoundError(f"Eval run {run_id!r} not found for {game_id!r}.")


def diff_runs(previous: EvalRunRecord, next_run: EvalRunRecord) -> list[EvalRunDiffItem]:
    prev_map = {item.question_id: item.passed for item in previous.questions}
    next_map = {item.question_id: item.passed for item in next_run.questions}
    ids = sorted(set(prev_map) | set(next_map))
    out: list[EvalRunDiffItem] = []
    for question_id in ids:
        prev_pass = prev_map.get(question_id, False)
        next_pass = next_map.get(question_id, False)
        if prev_pass != next_pass:
            out.append(
                EvalRunDiffItem(
                    question_id=question_id,
                    previous_pass=prev_pass,
                    next_pass=next_pass,
                )
            )
    return out
