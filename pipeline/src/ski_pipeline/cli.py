import argparse
import sys
from collections.abc import Sequence
from pathlib import Path

from ski_pipeline.build import BuildError, build, piste_midpoints
from ski_pipeline.config import load_config, load_overrides
from ski_pipeline.snow_cover import SnowCover, cells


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
        help="path for the linked areas; outlines.geojson and pistes/ are written beside it",
    )
    bd.add_argument("--config", type=Path, default=Path("config.toml"))
    bd.add_argument("--overrides", type=Path, default=Path("overrides.toml"))
    bd.add_argument(
        "--previous",
        type=Path,
        help="previously published dataset; the build fails if it emits far fewer areas",
    )
    bd.add_argument(
        "--snow-cover",
        type=Path,
        default=Path("snow-cover.csv"),
        help="April snow cover written by the snow-cover command",
    )

    sc = commands.add_parser(
        "snow-cover",
        help="download satellite data to rewrite the April snow cover that build reads",
    )
    sc.add_argument(
        "--input",
        type=Path,
        required=True,
        help="folder with ski_areas and runs .geojson files",
    )
    sc.add_argument("--output", type=Path, default=Path("snow-cover.csv"))
    sc.add_argument("--config", type=Path, default=Path("config.toml"))

    al = commands.add_parser(
        "april-land",
        help="download satellite data to write map tiles of how often the land had snow in April",
    )
    al.add_argument(
        "--output",
        type=Path,
        required=True,
        help="empty or missing folder for the <zoom>/<x>/<y>.png tiles",
    )
    al.add_argument(
        "--snow-cover",
        type=Path,
        default=Path("snow-cover.csv"),
        help="April snow cover written by the snow-cover command; tiles cover all its pistes",
    )
    al.add_argument("--config", type=Path, default=Path("config.toml"))
    return parser


def _build(args: argparse.Namespace) -> None:
    summary = build(
        args.input,
        args.output,
        load_config(args.config),
        args.previous,
        load_overrides(args.overrides),
        snow_cover=SnowCover.read(args.snow_cover),
    )
    print(
        f"read {summary.areas_read} ski areas ({summary.areas_kept} kept); "
        f"{summary.linked_emitted} linked areas emitted, "
        f"{summary.linked_excluded} excluded by threshold",
        file=sys.stderr,
    )


def _snow_cover(args: argparse.Namespace) -> None:
    # Only this command needs the raster library, which is slow to import.
    from ski_pipeline.modis import april_snow_cover

    pistes = piste_midpoints(args.input, load_config(args.config).countries)
    cover = april_snow_cover(cells(pistes))
    cover.write(args.output)
    print(f"{len(cover.counts)} cells written to {args.output}", file=sys.stderr)


def _april_land(args: argparse.Namespace) -> None:
    # Only this command needs the raster library, which is slow to import.
    from ski_pipeline.april_land import extent, load_april_land_config, modis_tiles, write_tiles
    from ski_pipeline.modis import april_land_share

    config = load_april_land_config(args.config)
    cover = SnowCover.read(args.snow_cover)
    share = april_land_share(modis_tiles(cover))
    count = write_tiles(share, extent(cover), args.output, config)
    print(f"{count} tiles written to {args.output}", file=sys.stderr)


def main(argv: Sequence[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        if args.command == "build":
            _build(args)
        elif args.command == "snow-cover":
            _snow_cover(args)
        else:
            _april_land(args)
    except (OSError, ValueError, KeyError, BuildError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    return 0
