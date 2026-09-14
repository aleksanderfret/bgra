"""Dev-only Stage 6 evaluation HTTP API."""

from __future__ import annotations

from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, StreamingResponse

from rag_engine.contract import (
    EvalRunRecord,
    EvalRunRequest,
    EvalSet,
    EvalSetSummary,
    EvalStatusResponse,
)
from rag_engine.eval.results import list_run_results, load_run_result, run_record_to_wire
from rag_engine.eval.runner import end_eval_run, run_eval_set, try_begin_eval_run
from rag_engine.eval.schema import EvalSetError, parse_eval_set
from rag_engine.eval.sets import (
    EvalPathEscapeError,
    list_eval_set_summaries,
    load_eval_set,
    save_eval_set,
)
from rag_engine.settings import Settings, get_settings
from rag_engine.sse import SSE_HEADERS, SSE_MEDIA_TYPE

router = APIRouter(prefix="/eval", tags=["eval"])


def _require_eval(settings: Settings) -> JSONResponse | None:
    if not settings.eval_enabled:
        return JSONResponse(
            status_code=404,
            content={
                "type": "error",
                "code": "eval_disabled",
                "message": "Evaluation is disabled.",
            },
        )
    return None


@router.get("/status", response_model=None)
def eval_status(
    settings: Annotated[Settings, Depends(get_settings)],
) -> EvalStatusResponse | JSONResponse:
    denied = _require_eval(settings)
    if denied is not None:
        return denied
    return EvalStatusResponse(enabled=True)


@router.get("/sets", response_model=None)
def list_sets(
    settings: Annotated[Settings, Depends(get_settings)],
) -> list[EvalSetSummary] | JSONResponse:
    denied = _require_eval(settings)
    if denied is not None:
        return denied
    return [
        EvalSetSummary(game_id=item["gameId"], title=item["title"])
        for item in list_eval_set_summaries(settings.eval_dir)
    ]


@router.get("/sets/{game_id}", response_model=None)
def get_set(
    game_id: str,
    settings: Annotated[Settings, Depends(get_settings)],
) -> EvalSet | JSONResponse:
    denied = _require_eval(settings)
    if denied is not None:
        return denied
    try:
        return load_eval_set(settings.eval_dir, game_id)
    except (EvalSetError, EvalPathEscapeError, OSError) as error:
        return JSONResponse(
            status_code=404,
            content={"type": "error", "code": "eval_set_missing", "message": str(error)},
        )


@router.put("/sets/{game_id}", response_model=None)
def put_set(
    game_id: str,
    body: EvalSet,
    settings: Annotated[Settings, Depends(get_settings)],
) -> EvalSet | JSONResponse:
    denied = _require_eval(settings)
    if denied is not None:
        return denied
    try:
        parsed = parse_eval_set(body)
        if parsed.game_id != game_id:
            raise EvalSetError("gameId in body must match the path.")
        save_eval_set(settings.eval_dir, parsed)
    except (EvalSetError, EvalPathEscapeError, OSError) as error:
        return JSONResponse(
            status_code=400,
            content={"type": "error", "code": "eval_set_invalid", "message": str(error)},
        )
    return parsed


@router.get("/results", response_model=None)
def list_results(
    game_id: str,
    settings: Annotated[Settings, Depends(get_settings)],
) -> list[EvalRunRecord] | JSONResponse:
    denied = _require_eval(settings)
    if denied is not None:
        return denied
    try:
        records = list_run_results(settings.storage_dir, game_id)
    except Exception as error:
        return JSONResponse(
            status_code=400,
            content={"type": "error", "code": "eval_results_invalid", "message": str(error)},
        )
    return [run_record_to_wire(item) for item in records]


@router.get("/results/{run_id}", response_model=None)
def get_result(
    run_id: str,
    game_id: str,
    settings: Annotated[Settings, Depends(get_settings)],
) -> EvalRunRecord | JSONResponse:
    denied = _require_eval(settings)
    if denied is not None:
        return denied
    try:
        record = load_run_result(settings.storage_dir, game_id, run_id)
    except FileNotFoundError as error:
        return JSONResponse(
            status_code=404,
            content={"type": "error", "code": "eval_run_missing", "message": str(error)},
        )
    except Exception as error:
        return JSONResponse(
            status_code=400,
            content={"type": "error", "code": "eval_results_invalid", "message": str(error)},
        )
    return run_record_to_wire(record)


@router.post("/run", response_model=None)
async def start_run(
    body: EvalRunRequest,
    http_request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> StreamingResponse | JSONResponse:
    denied = _require_eval(settings)
    if denied is not None:
        return denied
    try:
        eval_set = load_eval_set(settings.eval_dir, body.game_id)
    except (EvalSetError, EvalPathEscapeError, OSError) as error:
        return JSONResponse(
            status_code=404,
            content={"type": "error", "code": "eval_set_missing", "message": str(error)},
        )

    if not await try_begin_eval_run():
        return JSONResponse(
            status_code=409,
            content={
                "type": "error",
                "code": "eval_busy",
                "message": "An eval run is already active.",
            },
        )

    async def stream() -> AsyncIterator[str]:
        try:
            async for chunk in run_eval_set(
                app=http_request.app,
                http_request=http_request,
                settings=settings,
                eval_set=eval_set,
                judge=body.judge,
            ):
                yield chunk
        finally:
            end_eval_run()

    return StreamingResponse(stream(), media_type=SSE_MEDIA_TYPE, headers=SSE_HEADERS)
