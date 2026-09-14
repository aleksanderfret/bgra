"""CLI: Stage 6 evaluation harness."""

from __future__ import annotations

import argparse
import json
import sys

import httpx

from rag_engine.eval.results import list_run_results
from rag_engine.eval.seed_fixture import seed_eval_fixtures
from rag_engine.settings import get_settings


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("seed-fixture", help="Ingest eval-fixture and eval-decoy synthetic PDFs")

    run = sub.add_parser("run", help="Start an eval run on a living engine")
    run.add_argument("--game", required=True)
    run.add_argument("--judge", action="store_true")
    run.add_argument("--engine", default="http://127.0.0.1:8000")

    listed = sub.add_parser("list-results", help="List saved runs for a game")
    listed.add_argument("--game", required=True)

    args = parser.parse_args(argv)
    settings = get_settings()

    if args.command == "seed-fixture":
        seed_eval_fixtures(settings)
        print("Seeded eval-fixture and eval-decoy.")
        return 0

    if args.command == "list-results":
        for record in list_run_results(settings.storage_dir, args.game):
            print(
                f"{record.finished_at}  {record.run_id}  "
                f"passed={record.summary.passed}/{record.summary.total}  "
                f"retrieval={record.summary.retrieval:.2f}  "
                f"agreement={record.summary.agreement:.2f}  "
                f"refusals={record.summary.refusals:.2f}  "
                f"judge={record.judge}"
            )
        return 0

    if args.command == "run":
        url = f"{args.engine.rstrip('/')}/eval/run"
        with httpx.stream(
            "POST",
            url,
            json={"gameId": args.game, "judge": bool(args.judge)},
            timeout=None,
        ) as response:
            if response.status_code >= 400:
                print(response.read().decode("utf-8", errors="replace"), file=sys.stderr)
                return 1
            for line in response.iter_lines():
                if line.startswith("data:"):
                    payload = line[5:].strip()
                    try:
                        event = json.loads(payload)
                    except json.JSONDecodeError:
                        print(payload)
                        continue
                    print(json.dumps(event, ensure_ascii=False))
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
