"""SSE frames: one event, JSON in `data`, camelCase keys."""

from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel

from .contract import AssistantEvent

SSE_MEDIA_TYPE = "text/event-stream"

#: `no-transform` / `X-Accel-Buffering` stop proxies from holding the stream.
SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


def encode_event(event: AssistantEvent | BaseModel) -> str:
    # Compact JSON escapes newlines, so a payload cannot end a frame early.
    return f"data: {event.model_dump_json(by_alias=True)}\n\n"


def encode_comment(text: str = "keep-alive") -> str:
    return f": {text}\n\n"


def parse_sse_data_frame(frame: str) -> dict[str, Any] | None:
    """Extract JSON from one SSE frame's `data:` lines (shared by ask/eval clients)."""
    data_lines: list[str] = []
    for raw_line in frame.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        if not raw_line or raw_line.startswith(":"):
            continue
        if raw_line.startswith("data:"):
            value = raw_line[5:]
            if value.startswith(" "):
                value = value[1:]
            data_lines.append(value)
    if not data_lines:
        return None
    try:
        parsed = json.loads("\n".join(data_lines))
    except json.JSONDecodeError:
        return None
    return parsed if isinstance(parsed, dict) else None
