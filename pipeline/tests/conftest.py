from collections.abc import Callable
from pathlib import Path

import pytest
from helpers import Dataset


@pytest.fixture
def dataset() -> Dataset:
    return Dataset()


@pytest.fixture
def make_config(tmp_path: Path) -> Callable[..., Path]:
    def _make(
        min_piste_km: float = 10,
        link_tolerance_m: float = 50,
        min_linked_areas: int = 0,
        countries: tuple[str, ...] = ("FR", "CH", "AT"),
    ) -> Path:
        path = tmp_path / "config.toml"
        quoted = ", ".join(f'"{c}"' for c in countries)
        path.write_text(
            f"min_piste_km = {min_piste_km}\n"
            f"link_tolerance_m = {link_tolerance_m}\n"
            f"min_linked_areas = {min_linked_areas}\n"
            f"countries = [{quoted}]\n"
        )
        return path

    return _make
