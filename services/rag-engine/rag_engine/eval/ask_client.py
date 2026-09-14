"""Collect an ask outcome by calling the same /ask path in-process (ASGI)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import FastAPI

from rag_engine.contract import AskRequest, Groundedness
from rag_engine.engines.llm import generate_stream
from rag_engine.eval.score import AskOutcome
from rag_engine.settings import Settings
from rag_engine.sse import parse_sse_data_frame


@dataclass(frozen=True)
class CollectedAsk:
    outcome: AskOutcome
    raw_events: list[dict[str, Any]]


def _as_groundedness(value: object) -> Groundedness:
    if value == "grounded":
        return "grounded"
    if value == "partial":
        return "partial"
    if value == "insufficient_evidence":
        return "insufficient_evidence"
    return "insufficient_evidence"


async def ask_via_asgi(
    app: FastAPI,
    payload: AskRequest,
) -> CollectedAsk:
    """POST /ask on the same FastAPI app — wire-identical to the browser proxy."""
    body = payload.model_dump(by_alias=True, exclude_none=True)
    transport = httpx.ASGITransport(app=app)
    events: list[dict[str, Any]] = []
    answer_parts: list[str] = []
    source_pages: list[int | None] = []
    source_game_ids: list[str] = []
    groundedness: Groundedness = "insufficient_evidence"

    async with (
        httpx.AsyncClient(transport=transport, base_url="http://eval.local") as client,
        client.stream("POST", "/ask", json=body, timeout=None) as response,
    ):
        if response.status_code >= 400:
            detail = await response.aread()
            raise RuntimeError(f"ask failed ({response.status_code}): {detail!r}")
        buffer = ""
        async for chunk in response.aiter_text():
            buffer += chunk
            while "\n\n" in buffer:
                frame, buffer = buffer.split("\n\n", 1)
                event = parse_sse_data_frame(frame)
                if event is None:
                    continue
                events.append(event)
                etype = event.get("type")
                if etype == "sources":
                    sources = event.get("sources") or []
                    source_pages = [
                        item.get("page") if isinstance(item, dict) else None for item in sources
                    ]
                    source_game_ids = [
                        str(item.get("gameId", "")) for item in sources if isinstance(item, dict)
                    ]
                elif etype == "token":
                    answer_parts.append(str(event.get("text", "")))
                elif etype == "done":
                    groundedness = _as_groundedness(event.get("groundedness"))

    return CollectedAsk(
        outcome=AskOutcome(
            answer_text="".join(answer_parts),
            groundedness=groundedness,
            source_pages=source_pages,
            source_game_ids=source_game_ids,
        ),
        raw_events=events,
    )


async def judge_answer_agrees(
    settings: Settings,
    *,
    question: str,
    reference: str,
    answer_text: str,
) -> bool:
    """Optional second model pass: yes/no whether the answer matches the reference."""
    prompt = (
        "You compare a rules assistant answer to a short reference. "
        "Reply with exactly YES or NO.\n"
        f"Question: {question}\n"
        f"Reference: {reference}\n"
        f"Answer: {answer_text}\n"
    )
    chunks: list[str] = []
    async for piece in generate_stream(
        settings.ollama_url,
        settings.profile.llm,
        [{"role": "user", "content": prompt}],
        context_tokens=min(2048, settings.profile.context_tokens),
        think=False,
    ):
        chunks.append(piece)
    text = "".join(chunks).strip().casefold()
    if text.startswith("yes"):
        return True
    if text.startswith("no"):
        return False
    return "yes" in text.split()[:3]
