import argparse
import sys
from collections.abc import Sequence
from pathlib import Path

from ski_pipeline.build import BuildError, build
from ski_pipeline.config import load_config, load_overrides


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="ski-pipeline")
    commands = parser.add_subparsers(dest="command", required=True)

    bd = commands.add_parser("build")
    bd.add_argument(
        "--input",
        type=Path,
        required=True,
        help="folder with ski_areas, runs, lifts and glaciers .geojson files",
    )
    bd.add_argument(
        "--output",
        type=Path,
        required=True,
        help="path for the linked areas; outlines.geojson is written beside it",
    )
    bd.add_argument("--config", type=Path, default=Path("config.toml"))
    bd.add_argument("--overrides", type=Path, default=Path("overrides.toml"))
    bd.add_argument(
        "--previous",
        type=Path,
        help="previously published dataset; the build fails if it emits far fewer areas",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        summary = build(
            args.input,
            args.output,
            load_config(args.config),
            args.previous,
            load_overrides(args.overrides),
        )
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
