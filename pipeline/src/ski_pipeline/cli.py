import argparse
import sys
from collections.abc import Sequence
from pathlib import Path

from ski_pipeline.build import BuildError, build
from ski_pipeline.config import load_config
from ski_pipeline.download import download


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="ski-pipeline")
    commands = parser.add_subparsers(dest="command", required=True)

    dl = commands.add_parser("download")
    dl.add_argument("--dest", type=Path, required=True)

    bd = commands.add_parser("build")
    bd.add_argument("--input", type=Path, required=True)
    bd.add_argument("--output", type=Path, required=True)
    bd.add_argument("--config", type=Path, default=Path("config.toml"))
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        if args.command == "download":
            download(args.dest)
        else:
            summary = build(args.input, args.output, load_config(args.config))
            print(
                f"read {summary.areas_read} ski areas ({summary.areas_kept} kept); "
                f"{summary.linked_emitted} linked areas emitted, "
                f"{summary.linked_excluded} excluded by threshold",
                file=sys.stderr,
            )
    except (OSError, ValueError, KeyError, BuildError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    return 0
