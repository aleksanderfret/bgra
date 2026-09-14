from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from rag_engine.main import create_app
from rag_engine.settings import Settings, get_settings


@pytest.fixture
def storage(tmp_path: Path) -> Path:
    (tmp_path / "assets").mkdir()
    return tmp_path


@pytest.fixture
def eval_dir(tmp_path: Path) -> Path:
    path = tmp_path / "eval-sets"
    path.mkdir()
    return path


@pytest.fixture
def enabled_client(storage: Path, eval_dir: Path) -> Iterator[TestClient]:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        storage_dir=storage,
        eval_dir=eval_dir,
        eval_enabled=True,
    )
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def disabled_client(storage: Path, eval_dir: Path) -> Iterator[TestClient]:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        storage_dir=storage,
        eval_dir=eval_dir,
        eval_enabled=False,
    )
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_eval_disabled_returns_404(disabled_client: TestClient) -> None:
    response = disabled_client.get("/eval/status")
    assert response.status_code == 404
    assert response.json()["code"] == "eval_disabled"


def test_eval_status_when_enabled(enabled_client: TestClient) -> None:
    response = enabled_client.get("/eval/status")
    assert response.status_code == 200
    assert response.json() == {"enabled": True}


def test_try_begin_eval_run_rejects_second_holder() -> None:
    import asyncio

    from rag_engine.eval.runner import end_eval_run, is_eval_busy, try_begin_eval_run

    async def exercise() -> None:
        assert await try_begin_eval_run() is True
        assert is_eval_busy() is True
        assert await try_begin_eval_run() is False
        end_eval_run()
        assert is_eval_busy() is False
        assert await try_begin_eval_run() is True
        end_eval_run()

    asyncio.run(exercise())


def test_put_and_get_set(enabled_client: TestClient, eval_dir: Path) -> None:
    payload = {
        "gameId": "eval-fixture",
        "title": "Eval fixture",
        "questions": [
            {
                "id": "q1",
                "group": "out_of_book",
                "question": "Capital of France?",
                "expect": "refuse",
            }
        ],
    }
    put = enabled_client.put("/eval/sets/eval-fixture", json=payload)
    assert put.status_code == 200, put.text
    get = enabled_client.get("/eval/sets/eval-fixture")
    assert get.status_code == 200
    assert get.json()["questions"][0]["id"] == "q1"
    assert (eval_dir / "eval-fixture.yaml").is_file()
