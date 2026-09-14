from datetime import UTC, datetime
from pathlib import Path

from rag_engine.eval.results import append_run_result, diff_runs, list_run_results, load_run_result
from rag_engine.eval.score import (
    EvalScoreReport,
    EvalSummary,
    QuestionChecks,
    QuestionScore,
)


def _report(*, passed: bool, question_id: str = "q1") -> EvalScoreReport:
    return EvalScoreReport(
        summary=EvalSummary(
            retrieval=1.0 if passed else 0.0,
            agreement=1.0 if passed else 0.0,
            refusals=1.0,
            total=1,
            passed=1 if passed else 0,
        ),
        questions=[
            QuestionScore(
                question_id=question_id,
                passed=passed,
                checks=QuestionChecks(
                    retrieval=passed,
                    agreement=passed,
                    refusal=None,
                    cross_game_ok=None,
                    detail=[],
                ),
            )
        ],
    )


def test_append_list_and_load(tmp_path: Path) -> None:
    started = datetime(2026, 9, 14, 12, 0, tzinfo=UTC)
    finished = datetime(2026, 9, 14, 12, 1, tzinfo=UTC)
    first = append_run_result(
        tmp_path,
        game_id="eval-fixture",
        judge=False,
        started_at=started,
        finished_at=finished,
        report=_report(passed=True),
        run_id="a" * 32,
    )
    second = append_run_result(
        tmp_path,
        game_id="eval-fixture",
        judge=False,
        started_at=started,
        finished_at=datetime(2026, 9, 14, 12, 2, tzinfo=UTC),
        report=_report(passed=False),
        run_id="b" * 32,
    )
    listed = list_run_results(tmp_path, "eval-fixture")
    assert [item.run_id for item in listed] == [second.run_id, first.run_id]
    loaded = load_run_result(tmp_path, "eval-fixture", first.run_id)
    assert loaded.summary.passed == 1


def test_diff_runs_detects_regressions(tmp_path: Path) -> None:
    started = datetime(2026, 9, 14, 12, 0, tzinfo=UTC)
    prev = append_run_result(
        tmp_path,
        game_id="eval-fixture",
        judge=False,
        started_at=started,
        finished_at=datetime(2026, 9, 14, 12, 1, tzinfo=UTC),
        report=_report(passed=True, question_id="in-book"),
        run_id="c" * 32,
    )
    nxt = append_run_result(
        tmp_path,
        game_id="eval-fixture",
        judge=False,
        started_at=started,
        finished_at=datetime(2026, 9, 14, 12, 2, tzinfo=UTC),
        report=_report(passed=False, question_id="in-book"),
        run_id="d" * 32,
    )
    diff = diff_runs(prev, nxt)
    assert len(diff) == 1
    assert diff[0].question_id == "in-book"
    assert diff[0].previous_pass is True
    assert diff[0].next_pass is False
