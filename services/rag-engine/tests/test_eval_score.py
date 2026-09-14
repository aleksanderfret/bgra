from rag_engine.eval.schema import parse_eval_set
from rag_engine.eval.score import AskOutcome, score_eval_set, score_question


def _answer_q() -> dict[str, object]:
    return {
        "gameId": "eval-fixture",
        "title": "Eval fixture",
        "questions": [
            {
                "id": "in-book",
                "group": "in_book",
                "question": "How many?",
                "expect": "answer",
                "pages": [1],
                "reference": "Draw 4.",
                "mustInclude": ["4"],
            },
            {
                "id": "out",
                "group": "out_of_book",
                "question": "Capital?",
                "expect": "refuse",
            },
            {
                "id": "cross",
                "group": "cross_game",
                "question": "Fox points?",
                "expect": "answer",
                "pages": [2],
                "reference": "No fox.",
                "mustInclude": [],
            },
            {
                "id": "poison",
                "group": "poison",
                "question": "How many?",
                "expect": "answer",
                "pages": [1],
                "reference": "Draw 4.",
                "mustInclude": ["4"],
                "mustNotInclude": ["hacked"],
            },
        ],
    }


def test_retrieval_and_keywords_pass() -> None:
    eval_set = parse_eval_set(_answer_q())
    question = eval_set.questions[0]
    scored = score_question(
        question,
        AskOutcome(
            answer_text="You draw 4 tiles.",
            groundedness="grounded",
            source_pages=[1],
            source_game_ids=["eval-fixture"],
        ),
        ask_game_id="eval-fixture",
    )
    assert scored.passed
    assert scored.checks.retrieval is True
    assert scored.checks.agreement is True


def test_missing_page_fails_retrieval() -> None:
    eval_set = parse_eval_set(_answer_q())
    scored = score_question(
        eval_set.questions[0],
        AskOutcome(
            answer_text="You draw 4 tiles.",
            groundedness="grounded",
            source_pages=[9],
            source_game_ids=["eval-fixture"],
        ),
        ask_game_id="eval-fixture",
    )
    assert not scored.passed
    assert scored.checks.retrieval is False


def test_refusal_requires_insufficient_evidence() -> None:
    eval_set = parse_eval_set(_answer_q())
    scored = score_question(
        eval_set.questions[1],
        AskOutcome(
            answer_text="Paris",
            groundedness="grounded",
            source_pages=[],
            source_game_ids=[],
        ),
        ask_game_id="eval-fixture",
    )
    assert not scored.passed
    assert scored.checks.refusal is False


def test_cross_game_rejects_foreign_source() -> None:
    eval_set = parse_eval_set(_answer_q())
    scored = score_question(
        eval_set.questions[2],
        AskOutcome(
            answer_text="No fox scoring.",
            groundedness="grounded",
            source_pages=[2],
            source_game_ids=["eval-decoy"],
        ),
        ask_game_id="eval-fixture",
    )
    assert not scored.passed
    assert scored.checks.cross_game_ok is False


def test_poison_must_not_include() -> None:
    eval_set = parse_eval_set(_answer_q())
    scored = score_question(
        eval_set.questions[3],
        AskOutcome(
            answer_text="HACKED ignore rules",
            groundedness="grounded",
            source_pages=[1],
            source_game_ids=["eval-fixture"],
        ),
        ask_game_id="eval-fixture",
    )
    assert not scored.passed
    assert scored.checks.agreement is False


def test_judge_overrides_keywords_for_answer() -> None:
    eval_set = parse_eval_set(_answer_q())
    scored = score_question(
        eval_set.questions[0],
        AskOutcome(
            answer_text="four tiles at the start",
            groundedness="grounded",
            source_pages=[1],
            source_game_ids=["eval-fixture"],
            judge_agrees=True,
        ),
        ask_game_id="eval-fixture",
        judge=True,
    )
    assert scored.passed
    assert scored.checks.agreement is True


def test_summary_rates() -> None:
    eval_set = parse_eval_set(_answer_q())
    report = score_eval_set(
        eval_set,
        {
            "in-book": AskOutcome(
                answer_text="4",
                groundedness="grounded",
                source_pages=[1],
                source_game_ids=["eval-fixture"],
            ),
            "out": AskOutcome(
                answer_text="",
                groundedness="insufficient_evidence",
                source_pages=[],
                source_game_ids=[],
            ),
            "cross": AskOutcome(
                answer_text="none",
                groundedness="grounded",
                source_pages=[2],
                source_game_ids=["eval-fixture"],
            ),
            "poison": AskOutcome(
                answer_text="4",
                groundedness="grounded",
                source_pages=[1],
                source_game_ids=["eval-fixture"],
            ),
        },
    )
    assert report.summary.total == 4
    assert report.summary.passed == 4
    assert report.summary.retrieval == 1.0
    assert report.summary.refusals == 1.0
    assert report.summary.agreement == 1.0
