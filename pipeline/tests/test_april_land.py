from collections.abc import Iterator
from pathlib import Path

import numpy as np
import pytest
from numpy.typing import NDArray
from rasterio.io import MemoryFile

from ski_pipeline import cli, modis
from ski_pipeline.april_land import (
    TILE_PX,
    AprilLandConfig,
    extent,
    load_april_land_config,
    tiles,
    write_tiles,
)
from ski_pipeline.snow_cover import TILE_CELLS, SnowCover, cells, centres

# Tiles carry no georeferencing; their place is in their path.
pytestmark = pytest.mark.filterwarnings("ignore::rasterio.errors.NotGeoreferencedWarning")
SHIPPED = Path(__file__).parents[1]
CONFIG = AprilLandConfig(min_zoom=5, max_zoom=7, max_mb=15)
# In MODIS tile h18v04.
ZERMATT = (7.75, 46.0)


def decode(png: bytes) -> NDArray[np.float64]:
    """Percentages of a tile, read through its palette as a browser would, then as terrarium."""
    with MemoryFile(png) as m, m.open() as image:
        palette = image.colormap(1)
        index = image.read(1)
    lookup = np.array([palette.get(i, (0, 0, 0))[:3] for i in range(256)], dtype=np.float64)
    r, g, b = np.moveaxis(lookup[index], -1, 0)
    return (r * 256 + g + b / 256 - 32768) / 10


def percent_at(output: Path, zoom: int, lon: float, lat: float) -> float:
    """Percentage at the pixel of the tile holding the point."""
    n = 2**zoom
    fx = (lon + 180) / 360 * n
    fy = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n
    values = decode((output / str(zoom) / str(int(fx)) / f"{int(fy)}.png").read_bytes())
    return float(values[int(fy % 1 * TILE_PX), int(fx % 1 * TILE_PX)])


def share_of(value: float) -> dict[tuple[int, int], NDArray[np.float32]]:
    return {(18, 4): np.full((TILE_CELLS, TILE_CELLS), value, dtype=np.float32)}


def cover_near(lon: float, lat: float) -> SnowCover:
    return SnowCover({tuple(cells(np.array([[lon, lat]]))[0].tolist()): (1, 0)})


class TestTiles:
    def test_centres_fall_back_into_their_cells(self) -> None:
        rc = cells(np.array([[7.0, 46.0], [25.5, 67.8], [-21.7, 65.6]]))
        assert cells(centres(rc)).tolist() == rc.tolist()

    def test_extent_reaches_a_degree_past_the_outermost_pistes(self) -> None:
        cover = SnowCover(
            {tuple(c): (1, 0) for c in cells(np.array([[-21.7, 65.6], [25.5, 37.1]])).tolist()}
        )
        west, south, east, north = extent(cover)
        assert west == pytest.approx(-22.7, abs=0.01)
        assert east == pytest.approx(26.5, abs=0.01)
        assert south == pytest.approx(36.1, abs=0.01)
        assert north == pytest.approx(66.6, abs=0.01)

    @pytest.mark.parametrize(
        ("share", "percent"), [(0.9, 90), (0.909, 90), (0.8, 80), (0.799, 0), (1.0, 100)]
    )
    def test_pixels_read_whole_percentages_rounded_down_and_below_80_as_zero(
        self, tmp_path: Path, share: float, percent: int
    ) -> None:
        write_tiles(share_of(share), extent(cover_near(*ZERMATT)), tmp_path / "t", CONFIG)
        for zoom in (5, 6, 7):
            assert percent_at(tmp_path / "t", zoom, *ZERMATT) == percent

    def test_land_never_seen_clearly_or_not_read_is_zero(self, tmp_path: Path) -> None:
        share = share_of(np.nan) | {(19, 4): np.ones((TILE_CELLS, TILE_CELLS), np.float32)}
        bounds = extent(SnowCover({**cover_near(*ZERMATT).counts, **cover_near(16.0, 46.0).counts}))
        write_tiles(share, bounds, tmp_path / "t", CONFIG)
        assert percent_at(tmp_path / "t", 7, *ZERMATT) == 0
        # 16 E 46 N is in h19v04.
        assert percent_at(tmp_path / "t", 7, 16.0, 46.0) == 100

    def test_lower_zooms_average_the_tiles_above_them(self) -> None:
        # Columns of the tile alternate between 100% and 80% snow.
        share = np.tile(np.array([1.0, 0.8], np.float32), (TILE_CELLS, TILE_CELLS // 2))
        made = dict(tiles({(18, 4): share}, extent(cover_near(*ZERMATT)), CONFIG))

        def percents(zoom: int) -> set[float]:
            found: set[float] = set()
            for (z, _, _), png in made.items():
                if z == zoom:
                    found |= set(decode(png).ravel().tolist())
            return found

        assert {80, 100} <= percents(7) <= {0, 80, 100}
        assert 90 in percents(5)
        assert 80 not in percents(5)

    def test_every_zoom_covers_the_extent(self) -> None:
        made = dict(tiles(share_of(0.9), extent(cover_near(*ZERMATT)), CONFIG))
        by_zoom = {zoom: {(x, y) for z, x, y in made if z == zoom} for zoom in (5, 6, 7)}
        assert len(by_zoom[7]) >= 4
        for zoom in (5, 6):
            assert by_zoom[zoom] == {(x // 2, y // 2) for x, y in by_zoom[zoom + 1]}

    def test_tiles_over_the_size_limit_are_not_written(self, tmp_path: Path) -> None:
        small = AprilLandConfig(min_zoom=5, max_zoom=7, max_mb=0.001)
        with pytest.raises(ValueError, match="over april_land.max_mb"):
            write_tiles(share_of(0.9), extent(cover_near(*ZERMATT)), tmp_path / "t", small)
        assert not (tmp_path / "t").exists()

    def test_a_folder_with_files_is_not_written_into(self, tmp_path: Path) -> None:
        (tmp_path / "t").mkdir()
        (tmp_path / "t" / "keep.txt").write_text("")
        with pytest.raises(ValueError, match="not empty"):
            write_tiles(share_of(0.9), extent(cover_near(*ZERMATT)), tmp_path / "t", CONFIG)

    def test_shipped_config_loads(self) -> None:
        config = load_april_land_config(SHIPPED / "config.toml")
        assert config.max_zoom >= config.min_zoom


class TestCommand:
    def test_downloads_the_piste_tiles_and_writes_land_tiles(
        self, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        wanted: list[tuple[int, int]] = []

        def fake_tiles(
            tiles: set[tuple[int, int]],
        ) -> Iterator[tuple[tuple[int, int], NDArray[np.uint8]]]:
            wanted.extend(tiles)
            for tile in tiles:
                # Four of five clear observations had snow, and one was cloudy.
                snow, no_snow = modis.SNOW, modis.NO_SNOW
                for value in (snow, snow, snow, snow, no_snow, 50):
                    yield tile, np.full((TILE_CELLS, TILE_CELLS), value, dtype=np.uint8)

        monkeypatch.setattr(modis, "april_tiles", fake_tiles)
        cover = tmp_path / "cover.csv"
        cover_near(*ZERMATT).write(cover)
        config = tmp_path / "config.toml"
        config.write_text("[april_land]\nmin_zoom = 6\nmax_zoom = 7\nmax_mb = 15\n")
        output = tmp_path / "tiles"
        args = ["--snow-cover", str(cover), "--config", str(config), "--output", str(output)]
        assert cli.main(["april-land", *args]) == 0
        assert wanted == [(18, 4)]
        assert percent_at(output, 7, *ZERMATT) == 80
        assert percent_at(output, 6, *ZERMATT) == 80
