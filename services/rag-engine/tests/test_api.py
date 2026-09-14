import asyncio
import json
from collections.abc import AsyncIterator, Callable, Iterator
from pathlib import Path
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from rag_engine.contract import DocumentKind, GameSummary
from rag_engine.engines.llm import OllamaUnreachableError
from rag_engine.main import create_app
from rag_engine.retrieval.memory import MemoryIndex
from rag_engine.retrieval.service import RetrievalStack
from rag_engine.retrieval.types import RetrievedChunk
from rag_engine.settings import ModelProfile, Settings, get_settings

_CHAT_TAG = Settings().profile.llm
_ALL_TAGS = {_CHAT_TAG, "bge-m3"}
_TAGS_PATCH = "rag_engine.routers.ask.installed_ollama_tags"
_GEN_PATCH = "rag_engine.routers.ask.generate_stream"
_LOAD_PATCH = "rag_engine.routers.ask.load_model"
_HEALTH_TAGS_PATCH = "rag_engine.routers.health.installed_ollama_tags"


@pytest.fixture
def storage(tmp_path: Path) -> Path:
    (tmp_path / "assets").mkdir()
    return tmp_path


@pytest.fixture
def client(storage: Path) -> Iterator[TestClient]:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        storage_dir=storage,
    )
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


class _ThinkingModelSettings(Settings):
    """Settings whose chat model has a thinking pass.

    Every shipping profile answers with an instruct-only build, so the thinking
    path would otherwise be untestable through the API.
    """

    @property
    def profile(self) -> ModelProfile:
        return super().profile.model_copy(update={"llm_thinks": True})


@pytest.fixture
def thinking_client(storage: Path) -> Iterator[TestClient]:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: _ThinkingModelSettings(storage_dir=storage)
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def _chat_model_already_warm() -> Iterator[AsyncMock]:
    with patch(_LOAD_PATCH, new_callable=AsyncMock) as load:
        yield load


def _ingest_payload(response: httpx.Response) -> dict[str, object]:
    content_type = response.headers.get("content-type", "")
    if "event-stream" in content_type:
        frames = _frames(response.text)
        for event in frames:
            if event.get("type") == "ingest_done":
                game = event.get("game")
                if isinstance(game, dict):
                    return game
            if event.get("type") == "error":
                return event
        raise AssertionError(f"No ingest_done in {frames}")
    payload = response.json()
    if isinstance(payload, dict):
        return payload
    raise AssertionError(f"Unexpected ingest payload: {payload!r}")


def _frames(raw: str) -> list[dict[str, object]]:
    events: list[dict[str, object]] = []
    for frame in raw.split("\n\n"):
        for line in frame.splitlines():
            if line.startswith("data: "):
                events.append(json.loads(line.removeprefix("data: ")))
    return events


def _mock_tags(tags: set[str]) -> AsyncMock:
    return AsyncMock(return_value=tags)


async def _fake_generate(
    *_args: object,
    **_kwargs: object,
) -> AsyncIterator[str]:
    for word in ["Hello", " world", "!"]:
        yield word


class _AlwaysRelevant:
    def score(self, _query: str, passages: list[RetrievedChunk]) -> list[float]:
        return [0.9 for _ in passages]


class _FakeOllamaEmbedder:
    def __init__(self, *_args: object, **_kwargs: object) -> None:
        pass

    async def embed(self, texts: list[str]) -> list[list[float]]:
        return [[0.1, 0.2] for _ in texts]


def _seed_chunk(
    *,
    game_id: str = "azul",
    document_kind: DocumentKind = "rulebook",
    doc_key: str = "main",
    page: int = 3,
    text: str = "Gracz z największą liczbą kafelków zaczyna.",
) -> RetrievedChunk:
    return RetrievedChunk(
        id=f"{game_id}:{document_kind}:{doc_key}:p{page:02d}:c00",
        game_id=game_id,
        document_kind=document_kind,
        doc_key=doc_key,
        document_title=game_id,
        page=page,
        text=text,
        image_url=(f"/static/assets/{game_id}/documents/{document_kind}/{doc_key}/p{page:02d}.png"),
        indexed_at="2026-01-01T00:00:00Z",
        vector=[0.1, 0.2],
        score=0.9,
    )


def _attach_index(client: TestClient, *chunks: RetrievedChunk) -> MemoryIndex:
    index = MemoryIndex()
    index.upsert(list(chunks))
    app = client.app
    assert isinstance(app, FastAPI)
    app.state.retrieval_stack = RetrievalStack(
        reranker=_AlwaysRelevant(),
        open_index=lambda _storage: index,
    )
    return index


def _source_rows(events: list[dict[str, object]]) -> list[dict[str, object]]:
    payload = next(event for event in events if event["type"] == "sources")["sources"]
    assert isinstance(payload, list)
    rows: list[dict[str, object]] = []
    for item in payload:
        assert isinstance(item, dict)
        rows.append(item)
    return rows


def _ask_body(
    game_id: str = "azul",
    question: str = "Kto zaczyna?",
    mode: str = "teach",
    expansion_ids: list[str] | None = None,
) -> dict[str, object]:
    body: dict[str, object] = {"gameId": game_id, "question": question, "mode": mode}
    if expansion_ids is not None:
        body["expansionIds"] = expansion_ids
    return body


def test_ask_rejects_invalid_expansion_ids(
    client: TestClient,
    storage: Path,
) -> None:
    (storage / "games.json").write_text(
        json.dumps(
            [
                {
                    "gameId": "azul",
                    "title": "Azul",
                    "chunkCount": 1,
                    "documentKinds": ["rulebook"],
                    "indexedAt": "2026-01-05T10:00:00Z",
                    "baseGameId": None,
                    "documents": [],
                },
            ]
        ),
        encoding="utf-8",
    )
    response = client.post(
        "/ask",
        json=_ask_body(expansion_ids=["not-an-expansion"]),
    )
    assert response.status_code == 400
    assert response.json()["code"] == "invalid_expansion_ids"


def test_ask_accepts_validated_expansion_ids(
    client: TestClient,
    storage: Path,
) -> None:
    (storage / "games.json").write_text(
        json.dumps(
            [
                {
                    "gameId": "azul",
                    "title": "Azul",
                    "chunkCount": 1,
                    "documentKinds": ["rulebook"],
                    "indexedAt": "2026-01-05T10:00:00Z",
                    "baseGameId": None,
                    "documents": [],
                },
                {
                    "gameId": "azul-crystal",
                    "title": "Azul Crystal",
                    "chunkCount": 1,
                    "documentKinds": ["rulebook"],
                    "indexedAt": "2026-02-01T10:00:00Z",
                    "baseGameId": "azul",
                    "documents": [],
                },
            ]
        ),
        encoding="utf-8",
    )
    _attach_index(
        client,
        _seed_chunk(game_id="azul"),
        _seed_chunk(game_id="azul-crystal", text="Place a crystal overlay."),
    )
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _fake_generate),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
        client.stream("POST", "/ask", json=_ask_body(expansion_ids=["azul-crystal"])) as response,
    ):
        assert response.status_code == 200
        frames = _frames("".join(response.iter_text()))
    assert frames[-1]["type"] == "done"


# --- health ---


def test_health_reports_ok_when_all_models_installed(
    client: TestClient,
) -> None:
    with patch(_HEALTH_TAGS_PATCH, _mock_tags(_ALL_TAGS)):
        response = client.get("/health")

    payload = response.json()
    assert response.status_code == 200
    assert payload["status"] == "ok"
    assert payload["missingModels"] == []


def test_health_reports_degraded_with_missing_model(
    client: TestClient,
) -> None:
    with patch(_HEALTH_TAGS_PATCH, _mock_tags({"bge-m3"})):
        response = client.get("/health")

    payload = response.json()
    assert payload["status"] == "degraded"
    assert _CHAT_TAG in payload["missingModels"]


def test_health_reports_degraded_when_ollama_unreachable(
    client: TestClient,
) -> None:
    with patch(
        _HEALTH_TAGS_PATCH,
        side_effect=OllamaUnreachableError("down"),
    ):
        response = client.get("/health")

    payload = response.json()
    assert payload["status"] == "degraded"
    assert payload["components"]["ollama"] is False


def test_health_names_the_loaded_models(client: TestClient) -> None:
    with patch(_HEALTH_TAGS_PATCH, _mock_tags(set())):
        response = client.get("/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] in {"ok", "degraded"}
    assert "ollama" in payload["components"]
    assert payload["models"]["llm"]


# --- games ---


def test_games_is_empty_before_any_ingestion(
    client: TestClient,
) -> None:
    response = client.get("/games")
    assert response.status_code == 200
    assert response.json() == []


def test_games_returns_the_registry_newest_first(
    client: TestClient,
    storage: Path,
) -> None:
    (storage / "games.json").write_text(
        json.dumps(
            [
                {
                    "gameId": "azul",
                    "title": "Azul",
                    "chunkCount": 120,
                    "documentKinds": ["rulebook"],
                    "indexedAt": "2026-01-05T10:00:00Z",
                },
                {
                    "gameId": "brass",
                    "title": "Brass: Birmingham",
                    "chunkCount": 340,
                    "documentKinds": ["rulebook", "faq"],
                    "indexedAt": "2026-03-01T10:00:00Z",
                },
            ]
        ),
        encoding="utf-8",
    )

    payload = client.get("/games").json()
    assert [g["gameId"] for g in payload] == ["brass", "azul"]
    assert payload[0]["documentKinds"] == ["rulebook", "faq"]


def test_corrupt_registry_is_reported_not_hidden(
    client: TestClient,
    storage: Path,
) -> None:
    (storage / "games.json").write_text(
        "{ this is not json",
        encoding="utf-8",
    )
    response = client.get("/games")
    assert response.status_code == 500
    assert "unreadable" in response.json()["detail"]


def test_registry_failure_does_not_reveal_the_filesystem(
    client: TestClient,
    storage: Path,
) -> None:
    (storage / "games.json").write_text(
        "{ this is not json",
        encoding="utf-8",
    )
    detail = client.get("/games").json()["detail"]
    assert str(storage) not in detail
    assert "games.json" not in detail


# --- ask: retrieval ---


def test_ask_without_retrieval_extra_refuses(client: TestClient) -> None:
    with client.stream("POST", "/ask", json=_ask_body()) as response:
        events = _frames("".join(response.iter_text()))
    notices = [e for e in events if e["type"] == "notice"]
    assert notices[0]["code"] == "retrieval_not_ready"
    assert events[-1]["groundedness"] == "insufficient_evidence"
    assert not any(e["type"] == "token" for e in events)


def _hold_retrieval_load(app: FastAPI, _reranker_id: str) -> None:
    app.state.retrieval_stack = None
    app.state.retrieval_loading = True


@pytest.mark.live_retrieval
def test_health_responds_while_retrieval_is_loading(
    storage: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("rag_engine.main.schedule_retrieval_load", _hold_retrieval_load)
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(storage_dir=storage)
    with TestClient(app) as client, patch(_HEALTH_TAGS_PATCH, _mock_tags(_ALL_TAGS)):
        response = client.get("/health")
    payload = response.json()
    assert response.status_code == 200
    assert payload["status"] == "ok"
    assert payload["components"]["retrieval_loading"] is True
    assert payload["components"]["layout_ingest"] is False
    assert payload["components"]["reranker"] is False


def test_health_reports_layout_ingest_while_re_reading_pdfs(client: TestClient) -> None:
    app = client.app
    assert isinstance(app, FastAPI)
    app.state.layout_ingest = True
    with patch(_HEALTH_TAGS_PATCH, _mock_tags(_ALL_TAGS)):
        payload = client.get("/health").json()
    assert payload["components"]["layout_ingest"] is True


@pytest.mark.live_retrieval
def test_ask_while_loading_emits_retrieval_loading(
    storage: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("rag_engine.main.schedule_retrieval_load", _hold_retrieval_load)
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(storage_dir=storage)
    with (
        TestClient(app) as client,
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))
    notices = [event for event in events if event["type"] == "notice"]
    assert notices[0]["code"] == "retrieval_loading"
    assert events[-1]["groundedness"] == "insufficient_evidence"
    assert not any(event["type"] == "token" for event in events)


def test_ask_streams_tokens_from_retrieved_sources(client: TestClient) -> None:
    _attach_index(client, _seed_chunk())
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _fake_generate),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        assert response.status_code == 200
        events = _frames("".join(response.iter_text()))

    kinds = [e["type"] for e in events]
    assert kinds.index("sources") < kinds.index("token")
    sources = _source_rows(events)
    assert sources[0]["gameId"] == "azul"
    assert str(sources[0]["imageUrl"]).startswith("/static/assets/")
    assert events[-1]["type"] == "done"
    assert events[-1]["groundedness"] == "grounded"


def test_ask_sends_generating_status_between_sources_and_tokens(
    client: TestClient,
) -> None:
    _attach_index(client, _seed_chunk())
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _fake_generate),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))

    kinds = [e["type"] for e in events]
    sources_idx = kinds.index("sources")
    gen_indices = [
        i for i, k in enumerate(kinds) if k == "status" and events[i].get("stage") == "generating"
    ]
    assert len(gen_indices) == 1
    assert gen_indices[0] > sources_idx
    token_indices = [i for i, k in enumerate(kinds) if k == "token"]
    assert all(ti > gen_indices[0] for ti in token_indices)


def test_ask_notices_when_chat_model_still_warming(
    client: TestClient,
    _chat_model_already_warm: AsyncMock,
) -> None:
    async def _slow_load(*_args: object, **_kwargs: object) -> None:
        await asyncio.sleep(0.5)

    _chat_model_already_warm.side_effect = _slow_load

    _attach_index(client, _seed_chunk())
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _fake_generate),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))

    kinds = [event["type"] for event in events]
    sources_idx = kinds.index("sources")
    notice_idx = next(
        i
        for i, event in enumerate(events)
        if event.get("type") == "notice" and event.get("code") == "preparing_assistant"
    )
    gen_idx = next(
        i
        for i, event in enumerate(events)
        if event.get("type") == "status" and event.get("stage") == "generating"
    )
    token_idx = kinds.index("token")
    assert sources_idx < notice_idx < gen_idx < token_idx


def test_ask_skips_preparing_notice_when_chat_model_is_already_warm(
    client: TestClient,
) -> None:
    _attach_index(client, _seed_chunk())
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _fake_generate),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))

    assert not any(
        event.get("type") == "notice" and event.get("code") == "preparing_assistant"
        for event in events
    )


def _record_generate(bucket: list[bool]) -> Callable[..., AsyncIterator[str]]:
    async def _gen(*_args: object, **kwargs: object) -> AsyncIterator[str]:
        bucket.append(bool(kwargs.get("think", False)))
        yield "Ok"

    return _gen


def test_ask_keeps_thinking_off_for_a_simple_rulebook_hit(
    client: TestClient,
) -> None:
    _attach_index(client, _seed_chunk())
    think_flags: list[bool] = []
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _record_generate(think_flags)),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))

    assert think_flags == [False]
    assert not any(
        event.get("type") == "notice" and event.get("code") == "checking_sources_carefully"
        for event in events
    )


def _attach_conflicting_sources(client: TestClient) -> None:
    _attach_index(
        client,
        _seed_chunk(document_kind="rulebook", doc_key="main", page=3),
        _seed_chunk(
            document_kind="errata",
            doc_key="errata",
            page=1,
            text="Errata: the player with the fewest tiles starts.",
        ),
    )


def test_ask_enables_thinking_when_rulebook_and_errata_conflict(
    thinking_client: TestClient,
) -> None:
    _attach_conflicting_sources(thinking_client)
    think_flags: list[bool] = []
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _record_generate(think_flags)),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
        thinking_client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))

    assert think_flags == [True]
    kinds = [event["type"] for event in events]
    sources_idx = kinds.index("sources")
    notice_idx = next(
        i
        for i, event in enumerate(events)
        if event.get("type") == "notice" and event.get("code") == "checking_sources_carefully"
    )
    token_idx = kinds.index("token")
    assert sources_idx < notice_idx < token_idx
    assert events[-1]["type"] == "done"
    assert events[-1]["groundedness"] == "grounded"


def test_ask_keeps_thinking_off_on_a_conflict_when_the_model_cannot_think(
    client: TestClient,
) -> None:
    _attach_conflicting_sources(client)
    think_flags: list[bool] = []
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _record_generate(think_flags)),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))

    assert think_flags == [False]
    assert not any(
        event.get("type") == "notice" and event.get("code") == "checking_sources_carefully"
        for event in events
    )


def test_ask_does_not_call_the_model_when_index_is_empty(client: TestClient) -> None:
    _attach_index(client)
    generate = AsyncMock(side_effect=AssertionError("generate_stream must not run"))
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, generate),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))
    assert events[-1]["groundedness"] == "insufficient_evidence"
    notices = [e for e in events if e["type"] == "notice"]
    assert notices[0]["code"] == "engine_not_indexed"
    generate.assert_not_called()


def test_ask_with_chunks_on_disk_but_empty_index_is_catch_up_not_import(
    client: TestClient, storage: Path
) -> None:
    from rag_engine.ingest.models import ChunkRecord
    from rag_engine.ingest.pipeline import write_chunks_jsonl, write_document_manifest
    from rag_engine.ingest.registry import upsert_game
    from rag_engine.storage_paths import CHUNKS_FILE_NAME, MANIFEST_FILE_NAME, document_dir

    doc = document_dir(storage, "azul", "rulebook", "main")
    doc.mkdir(parents=True, exist_ok=True)
    write_chunks_jsonl(
        doc / CHUNKS_FILE_NAME,
        [
            ChunkRecord(
                id="azul:rulebook:main:p01:c00",
                game_id="azul",
                document_kind="rulebook",
                doc_key="main",
                document_title="Rulebook",
                page=1,
                text="Gracz z największą liczbą kafelków zaczyna.",
                heading="Setup",
            )
        ],
    )
    write_document_manifest(
        doc / MANIFEST_FILE_NAME,
        title="Rulebook",
        kind="rulebook",
        indexed_at="2026-01-01T00:00:00Z",
    )
    upsert_game(
        storage,
        game_id="azul",
        title="Azul",
        chunk_count=1,
        document_kinds=["rulebook"],
        documents=[],
    )

    _attach_index(client)
    generate = AsyncMock(side_effect=AssertionError("generate_stream must not run"))
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, generate),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))
    assert events[-1]["groundedness"] == "insufficient_evidence"
    notices = [e for e in events if e["type"] == "notice"]
    assert notices[0]["code"] == "search_catch_up_needed"
    assert notices[0]["params"] == {"gameId": "azul"}
    generate.assert_not_called()


def test_ask_does_not_return_another_game(client: TestClient) -> None:
    _attach_index(
        client,
        _seed_chunk(game_id="azul"),
        _seed_chunk(game_id="brass", text="Flip a canal tile."),
    )
    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _fake_generate),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))
    sources = _source_rows(events)
    assert all(source["gameId"] == "azul" for source in sources)


# --- ask: model not available ---


def test_ask_falls_back_when_ollama_unreachable(
    client: TestClient,
) -> None:
    _attach_index(client, _seed_chunk())
    with (
        patch(
            _TAGS_PATCH,
            side_effect=OllamaUnreachableError("down"),
        ),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))

    done = events[-1]
    assert done["groundedness"] == "insufficient_evidence"
    errors = [e for e in events if e["type"] == "error"]
    assert errors[0]["code"] == "engine_unreachable"
    assert not any(e["type"] == "notice" for e in events)


def test_ask_falls_back_when_model_missing(
    client: TestClient,
) -> None:
    _attach_index(client, _seed_chunk())
    with (
        patch(_TAGS_PATCH, _mock_tags({"bge-m3"})),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))

    done = events[-1]
    assert done["groundedness"] == "insufficient_evidence"
    errors = [e for e in events if e["type"] == "error"]
    assert errors[0]["code"] == "model_missing"


# --- ask: validation ---


def test_ask_rejects_a_question_without_a_game(
    client: TestClient,
) -> None:
    response = client.post("/ask", json=_ask_body(game_id=""))
    assert response.status_code == 422


@pytest.mark.parametrize(
    "game_id",
    ["../../etc/passwd", "azul/rulebook", "..", "Azul", "azul\x00"],
)
def test_ask_rejects_a_game_id_that_is_not_a_slug(
    client: TestClient,
    game_id: str,
) -> None:
    response = client.post("/ask", json=_ask_body(game_id=game_id))
    assert response.status_code == 422


# --- ask: mid-generation failure ---


def test_ask_returns_insufficient_evidence_on_generation_error(
    client: TestClient,
) -> None:
    _attach_index(client, _seed_chunk())

    async def _failing_generate(
        *_args: object,
        **_kwargs: object,
    ) -> AsyncIterator[str]:
        yield "partial answer"
        raise OllamaUnreachableError("connection lost")

    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _failing_generate),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
        client.stream("POST", "/ask", json=_ask_body()) as response,
    ):
        events = _frames("".join(response.iter_text()))

    tokens = [e for e in events if e["type"] == "token"]
    assert len(tokens) >= 1
    errors = [e for e in events if e["type"] == "error"]
    assert len(errors) == 1
    assert errors[0]["code"] == "engine_unreachable"
    done = events[-1]
    assert done["type"] == "done"
    assert done["groundedness"] == "insufficient_evidence"


# --- semaphore ---


def test_two_requests_do_not_generate_in_parallel(
    client: TestClient,
) -> None:
    _attach_index(client, _seed_chunk())
    call_log: list[tuple[str, float]] = []

    async def _slow_generate(
        *_args: object,
        **_kwargs: object,
    ) -> AsyncIterator[str]:
        call_log.append(("start", asyncio.get_event_loop().time()))
        await asyncio.sleep(0.15)
        yield "answer"
        call_log.append(("end", asyncio.get_event_loop().time()))

    with (
        patch(_TAGS_PATCH, _mock_tags(_ALL_TAGS)),
        patch(_GEN_PATCH, _slow_generate),
        patch("rag_engine.routers.ask.OllamaEmbedder", _FakeOllamaEmbedder),
    ):
        import concurrent.futures

        def do_ask() -> list[dict[str, object]]:
            with client.stream(
                "POST",
                "/ask",
                json=_ask_body(question="Test?"),
            ) as resp:
                return _frames("".join(resp.iter_text()))

        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(do_ask)
            f2 = pool.submit(do_ask)
            r1, r2 = f1.result(), f2.result()

    assert r1[-1]["type"] == "done"
    assert r2[-1]["type"] == "done"
    assert len(call_log) == 4
    starts = [t for label, t in call_log if label == "start"]
    ends = [t for label, t in call_log if label == "end"]
    assert starts[1] >= ends[0]


# --- ingest ---


def _tiny_pdf(path: Path) -> Path:
    import pymupdf

    doc = pymupdf.open()  # type: ignore[no-untyped-call,unused-ignore]
    page = doc.new_page()
    page.insert_text((72, 72), "# Setup\n\nDraw tiles.")
    path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(path)  # type: ignore[no-untyped-call,unused-ignore]
    doc.close()  # type: ignore[no-untyped-call,unused-ignore]
    return path


def test_ingest_pdf_upload_registers_the_game(client: TestClient, tmp_path: Path) -> None:
    pdf = _tiny_pdf(tmp_path / "demo.pdf")
    with pdf.open("rb") as handle:
        response = client.post(
            "/ingest/pdf",
            data={"gameId": "azul", "title": "Azul"},
            files={"file": ("demo.pdf", handle, "application/pdf")},
        )

    assert response.status_code == 200
    frames = _frames(response.text)
    assert any(event.get("type") == "ingest_progress" for event in frames)
    assert frames[0].get("stage") == "saving"
    payload = _ingest_payload(response)
    assert payload["gameId"] == "azul"
    chunk_count = payload["chunkCount"]
    document_kinds = payload["documentKinds"]
    assert isinstance(chunk_count, int)
    assert chunk_count > 0
    assert isinstance(document_kinds, list)
    assert "rulebook" in document_kinds
    listed = client.get("/games").json()
    assert listed[0]["gameId"] == "azul"


def test_ingest_pdf_upload_rejects_a_bad_game_id(client: TestClient, tmp_path: Path) -> None:
    pdf = _tiny_pdf(tmp_path / "demo.pdf")
    with pdf.open("rb") as handle:
        response = client.post(
            "/ingest/pdf",
            data={"gameId": "Azul", "title": "Azul"},
            files={"file": ("demo.pdf", handle, "application/pdf")},
        )

    assert response.status_code == 400
    body = response.json()
    assert body["type"] == "error"
    assert body["code"] == "invalid_game_id"


def test_ingest_pdf_upload_rejects_missing_title(client: TestClient, tmp_path: Path) -> None:
    pdf = _tiny_pdf(tmp_path / "demo.pdf")
    with pdf.open("rb") as handle:
        response = client.post(
            "/ingest/pdf",
            data={"gameId": "azul"},
            files={"file": ("demo.pdf", handle, "application/pdf")},
        )

    assert response.status_code == 400
    assert response.json()["code"] == "invalid_game_title"


def test_ingest_pdf_upload_rejects_duplicate_id_and_title(
    client: TestClient, tmp_path: Path
) -> None:
    pdf = _tiny_pdf(tmp_path / "demo.pdf")
    with pdf.open("rb") as handle:
        first = client.post(
            "/ingest/pdf",
            data={"gameId": "azul", "title": "Azul"},
            files={"file": ("demo.pdf", handle, "application/pdf")},
        )
    assert first.status_code == 200

    with pdf.open("rb") as handle:
        id_taken = client.post(
            "/ingest/pdf",
            data={"gameId": "azul", "title": "Azul Remaster"},
            files={"file": ("demo.pdf", handle, "application/pdf")},
        )
    assert id_taken.status_code == 409
    assert id_taken.json()["code"] == "game_id_taken"

    with pdf.open("rb") as handle:
        title_taken = client.post(
            "/ingest/pdf",
            data={"gameId": "azul-2017", "title": "azul"},
            files={"file": ("demo.pdf", handle, "application/pdf")},
        )
    assert title_taken.status_code == 409
    assert title_taken.json()["code"] == "game_title_taken"


def test_ingest_reindex_runs_search_catch_up(client: TestClient) -> None:
    with patch(
        "rag_engine.routers.ingest.ensure_search_index",
        return_value=2,
    ) as catch_up:
        response = client.post("/ingest/reindex")

    assert response.status_code == 200
    assert response.json() == {"ok": True, "documentsIndexed": 2}
    catch_up.assert_called_once()


def test_ingest_pdf_upload_rejects_non_pdf_bytes(client: TestClient) -> None:
    response = client.post(
        "/ingest/pdf",
        data={"gameId": "azul", "title": "Azul"},
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert response.status_code == 400
    assert response.json()["code"] == "invalid_file"


@pytest.mark.asyncio
async def test_ingest_pdf_upload_rejects_a_second_import_while_busy(
    storage: Path, tmp_path: Path
) -> None:
    import threading

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(storage_dir=storage)
    pdf_bytes = _tiny_pdf(tmp_path / "demo.pdf").read_bytes()
    started = threading.Event()
    release = threading.Event()

    def _slow_ingest(*_args: object, **_kwargs: object) -> GameSummary:
        started.set()
        if not release.wait(timeout=5):
            raise AssertionError("ingest lock test timed out")
        return GameSummary(
            game_id="azul",
            title="Azul",
            chunk_count=1,
            document_kinds=["rulebook"],
            base_game_id=None,
            documents=[],
        )

    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            with patch("rag_engine.routers.ingest.ingest_rulebook", _slow_ingest):
                first = asyncio.create_task(
                    client.post(
                        "/ingest/pdf",
                        data={"gameId": "azul", "title": "Azul"},
                        files={"file": ("demo.pdf", pdf_bytes, "application/pdf")},
                    )
                )
                assert await asyncio.to_thread(started.wait, 5)
                second = await client.post(
                    "/ingest/pdf",
                    data={"gameId": "brass", "title": "Brass"},
                    files={"file": ("demo.pdf", pdf_bytes, "application/pdf")},
                )
                assert second.status_code == 409
                assert second.json()["code"] == "ingest_busy"
                release.set()
                first_response = await first
                assert first_response.status_code == 200
                assert _ingest_payload(first_response)["gameId"] == "azul"
    finally:
        release.set()
        app.dependency_overrides.clear()
