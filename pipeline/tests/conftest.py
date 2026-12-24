from collections.abc import Callable
from pathlib import Path

import pytest
from helpers import Dataset

GoodFor = dict[str, tuple[tuple[str, ...], float]]

DEFAULT_GOOD_FOR: GoodFor = {
    "beginner": (("green", "blue"), 10),
    "intermediate": (("blue", "red"), 20),
    "expert": (("black",), 5),
}


@pytest.fixture
def dataset() -> Dataset:
    return Dataset()


@pytest.fixture
def make_config(tmp_path: Path) -> Callable[..., Path]:
    def _make(
        min_piste_km: float = 10,
        link_tolerance_m: float = 50,
        min_linked_areas: int = 0,
        max_linked_area_drop: float = 0.2,
        min_glacier_overlap_km: float = 1.0,
        min_glacier_outlines: int = 0,
        countries: tuple[str, ...] = ("FR", "CH", "AT"),
        good_for: GoodFor = DEFAULT_GOOD_FOR,
        altitude_band_m: int | str = 250,
        outline_buffer_m: float = 200,
        outline_simplify_m: float = 50,
        max_outlines_mb: float = 10,
        piste_simplify_m: float = 3,
        max_pistes_mb: float = 10,
    ) -> Path:
        path = tmp_path / "config.toml"
        quoted = ", ".join(f'"{c}"' for c in countries)
        rules = "".join(
            f"[good_for.{level}]\n"
            f"difficulties = [{', '.join(f'"{d}"' for d in difficulties)}]\n"
            f"min_km = {min_km}\n"
            for level, (difficulties, min_km) in good_for.items()
        )
        path.write_text(
            f"min_piste_km = {min_piste_km}\n"
            f"link_tolerance_m = {link_tolerance_m}\n"
            f"min_linked_areas = {min_linked_areas}\n"
            f"max_linked_area_drop = {max_linked_area_drop}\n"
            f"min_glacier_overlap_km = {min_glacier_overlap_km}\n"
            f"min_glacier_outlines = {min_glacier_outlines}\n"
            f"countries = [{quoted}]\n"
            f"altitude_band_m = {altitude_band_m}\n"
            f"outline_buffer_m = {outline_buffer_m}\n"
            f"outline_simplify_m = {outline_simplify_m}\n"
            f"max_outlines_mb = {max_outlines_mb}\n"
            f"piste_simplify_m = {piste_simplify_m}\n"
            f"max_pistes_mb = {max_pistes_mb}\n"
            f"{rules}"
            "[snow]\n"
            "reference_latitude = 46.0\n"
            "latitude_m_per_degree = 95\n"
            "min_cover_fraction = 0.5\n"
            "bands = [70, 80, 90, 100]\n"
            "[snow.blend]\n"
            "intercept = 0\n"
            "per_elevation_km = 10\n"
            "april_cover = 100\n"
            "[snow.elevation_only]\n"
            "intercept = 0\n"
            "per_elevation_km = 50\n"
        )
        return path

    return _make


@pytest.fixture
def make_overrides(tmp_path: Path) -> Callable[[str], Path]:
    def _make(toml: str) -> Path:
        path = tmp_path / "overrides.toml"
        path.write_text(toml, encoding="utf-8")
        return path

    return _make
