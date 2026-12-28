import io
import json
import urllib.request
from collections.abc import Callable, Iterator
from datetime import date, timedelta
from http.client import IncompleteRead
from pathlib import Path
from typing import Any

import numpy as np
import pyproj
import pytest
import shapely
from helpers import (
    KM_PER_DEG_LAT,
    KM_PER_DEG_LON,
    LAT0,
    LON,
    Dataset,
    Json,
    end_lat,
    glacier,
    km_to_lat,
    lift,
    meridian,
    metres_to_deg,
    run,
    ski_area,
)
from rasterio import Affine
from rasterio.io import MemoryFile
from shapely.geometry import Point, Polygon, shape
from shapely.geometry.base import BaseGeometry
from shapely.validation import explain_validity

from ski_pipeline import build as build_module
from ski_pipeline import cli, modis
from ski_pipeline.build import BuildError, build
from ski_pipeline.config import SNOW_RATINGS, load_config, load_overrides
from ski_pipeline.geo import band_km, line_km
from ski_pipeline.outline import rounded
from ski_pipeline.snow import SnowInputs, SnowMetric, SnowReliability
from ski_pipeline.snow_cover import SnowCover, cells

SHIPPED = Path(__file__).parents[1]
# Any scale will do: rasterio warns about images without one.
CELL = Affine.scale(463)
MakeConfig = Callable[..., Path]
MakeOverrides = Callable[[str], Path]


def emit(
    dataset: Dataset,
    tmp_path: Path,
    config_path: Path,
    overrides: Path | None = None,
    snow_cover: SnowCover | None = None,
) -> list[Json]:
    output = tmp_path / "out" / "linked.geojson"
    build(
        dataset.write(tmp_path / "in"),
        output,
        load_config(config_path),
        overrides=load_overrides(overrides) if overrides else (),
        snow_cover=snow_cover,
    )
    collection = json.loads(output.read_text(encoding="utf-8"))
    assert collection["type"] == "FeatureCollection"
    return collection["features"]


@pytest.fixture
def snow_cover_file(tmp_path: Path) -> Path:
    path = tmp_path / "snow-cover.csv"
    cover_at(midpoints(meridian(12)), 1, 0).write(path)
    return path


def props(feature: Json) -> Json:
    value = feature["properties"]
    assert isinstance(value, dict)
    return value


class TestLinking:
    def test_areas_sharing_a_node_merge(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        first = meridian(12)
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [
            run("r1", ["a"], first),
            run("r2", ["b"], meridian(5, lat0=end_lat(first))),
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["id"] == "a"
        assert props(feature)["name"] == "A"
        assert props(feature)["piste_km"] == pytest.approx(17.0, abs=0.2)

    def test_regional_pass_umbrella_does_not_merge_or_name_disconnected_parts(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [
            ski_area("umb", "Regional Pass", downhill_km=100),
            ski_area("a", "A"),
            ski_area("b", "B"),
            ski_area("c", "C"),
        ]
        dataset.runs = [
            run(f"r-{name}", [name, "umb"], meridian(12, lon=7 + i * 0.5))
            for i, name in enumerate(["a", "b", "c"])
        ]
        features = emit(dataset, tmp_path, make_config())
        assert [props(f)["name"] for f in features] == ["A", "B", "C"]

    def test_umbrella_over_connected_sub_areas_names_the_merged_component(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        first = meridian(12)
        second = meridian(10, lat0=end_lat(first))
        dataset.ski_areas = [
            ski_area("umb", "Les Trois Vallees", downhill_km=30),
            ski_area("sub1", "Meribel", downhill_km=12),
            ski_area("sub2", "Courchevel", downhill_km=10),
        ]
        dataset.runs = [run("r1", ["umb", "sub1"], first), run("r2", ["umb", "sub2"], second)]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["name"] == "Les Trois Vallees"
        assert props(feature)["id"] == "sub1"
        assert props(feature)["openskimap_url"] == "https://openskimap.org/?obj=umb"
        assert props(feature)["piste_km"] == pytest.approx(22.0, abs=0.3)

    @pytest.mark.parametrize(("gap_m", "merged"), [(20, True), (200, False)])
    def test_lift_station_near_run_end_links_only_within_tolerance(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        gap_m: float,
        merged: bool,
    ) -> None:
        piste = meridian(12)
        station = end_lat(piste) + metres_to_deg(gap_m)
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [run("r1", ["a"], piste)]
        dataset.lifts = [lift("l1", ["b"], meridian(1, lat0=station, z0=2000))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["lift_count"] == (1 if merged else 0)

    def test_tolerance_comes_from_config(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        piste = meridian(12)
        station = end_lat(piste) + metres_to_deg(200)
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r1", ["a"], piste)]
        dataset.lifts = [lift("l1", ["a"], meridian(1, lat0=station, z0=2000))]
        (feature,) = emit(dataset, tmp_path, make_config(link_tolerance_m=300))
        assert props(feature)["lift_count"] == 1

    def test_connection_runs_link_without_adding_piste_km(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        first = meridian(12)
        skiway = meridian(5, lat0=end_lat(first))
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [
            run("r1", ["a"], first),
            run("skiway", ["b"], skiway, uses=["connection"]),
            run("r2", ["b"], meridian(12, lat0=end_lat(skiway))),
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["piste_km"] == pytest.approx(24.0, abs=0.3)

    def test_area_without_majority_in_any_component_uses_component_id_and_vertex_mean(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("x", "X")]
        dataset.runs = [run(f"r{i}", ["x"], meridian(12, lon=7 + i * 0.5)) for i in range(3)]
        features = emit(dataset, tmp_path, make_config())
        assert [props(f)["id"] for f in features] == [
            "component-r0",
            "component-r1",
            "component-r2",
        ]
        assert props(features[0])["name"] == "X"
        assert props(features[0])["countries"] == ["FR"]
        geometry = features[0]["geometry"]
        assert isinstance(geometry, dict)
        lon, lat = geometry["coordinates"]
        assert lon == pytest.approx(7.0)
        assert lat == pytest.approx(46 + 6 / KM_PER_DEG_LAT, abs=1e-4)

    def test_name_falls_back_to_next_named_member_then_placeholder(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [
            ski_area("a", None, downhill_km=20),
            ski_area("b", "Named", downhill_km=5),
            ski_area("c", None, downhill_km=3, center=(8.0, 46.0)),
        ]
        dataset.runs = [
            run("r1", ["a", "b"], meridian(12)),
            run("r2", ["c"], meridian(12, lon=8.0)),
        ]
        features = emit(dataset, tmp_path, make_config())
        assert [props(f)["name"] for f in features] == ["Named", None]


class TestFiltering:
    def test_threshold_excludes_small_areas(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("big", "Big"), ski_area("small", "Small")]
        dataset.runs = [
            run("r1", ["big"], meridian(12)),
            run("r2", ["small"], meridian(5, lon=7.5)),
        ]
        features = emit(dataset, tmp_path, make_config())
        assert [props(f)["id"] for f in features] == ["big"]

    def test_threshold_comes_from_config(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("big", "Big"), ski_area("small", "Small")]
        dataset.runs = [
            run("r1", ["big"], meridian(12)),
            run("r2", ["small"], meridian(5, lon=7.5)),
        ]
        features = emit(dataset, tmp_path, make_config(min_piste_km=3))
        assert [props(f)["id"] for f in features] == ["big", "small"]

    def test_non_european_and_non_operating_areas_are_excluded(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [
            ski_area("ok", "Ok"),
            ski_area("us", "Us", country="US"),
            ski_area("closed", "Closed", status="abandoned"),
            ski_area("nordic", "Nordic", activities=["nordic"]),
        ]
        dataset.runs = [
            run(f"r-{a}", [a], meridian(12, lon=7 + i * 0.5))
            for i, a in enumerate(["ok", "us", "closed", "nordic"])
        ]
        features = emit(dataset, tmp_path, make_config())
        assert [props(f)["id"] for f in features] == ["ok"]

    def test_nordic_and_non_operating_runs_are_not_counted(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run("good", ["a"], meridian(12)),
            run("nordic", ["a"], meridian(20, lon=7.1), uses=["nordic"]),
            run("closed", ["a"], meridian(20, lon=7.2), status="abandoned"),
            run("unknown", ["a"], meridian(1, lat0=end_lat(meridian(12))), status=None),
        ]
        dataset.lifts = [
            lift("l-ok", ["a"], meridian(1, z0=2000)),
            lift("l-closed", ["a"], meridian(1, z0=2000), status="abandoned"),
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["piste_km"] == pytest.approx(13.0, abs=0.2)
        assert props(feature)["lift_count"] == 1


class TestFreeride:
    def test_freeride_runs_add_no_piste_km_and_do_not_count_toward_threshold(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [
            run("piste", ["a"], meridian(12)),
            run("off", ["a"], meridian(30, lon=7.1), difficulty="freeride"),
            run("only-off", ["b"], meridian(30, lon=7.5), difficulty="freeride"),
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["id"] == "a"
        assert props(feature)["piste_km"] == pytest.approx(12.0, abs=0.2)

    def test_freeride_runs_do_not_link_areas(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        first = meridian(12)
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [
            run("r1", ["a"], first),
            run("bridge", ["a", "b"], meridian(2, lat0=end_lat(first)), difficulty="freeride"),
            run("r2", ["b"], meridian(12, lat0=end_lat(first) + 0.5)),
        ]
        features = emit(dataset, tmp_path, make_config())
        assert [props(f)["id"] for f in features] == ["a", "b"]


class TestStats:
    def test_elevation_vertical_lifts_and_shared_run_counted_once(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [
            ski_area("a", "A", downhill_km=9),
            ski_area("b", "B", downhill_km=3),
        ]
        dataset.runs = [
            run("shared", ["a", "b"], meridian(10, z0=2500)),
            run("own", ["b"], meridian(2, lat0=end_lat(meridian(10)), z0=1800)),
        ]
        dataset.lifts = [
            lift("l1", ["a", "b"], meridian(1, lat0=end_lat(meridian(10)), z0=3000)),
            lift("l2", ["b"], meridian(1, lat0=end_lat(meridian(10)), z0=1500)),
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        stats = props(feature)
        assert stats["piste_km"] == pytest.approx(12.0, abs=0.2)
        assert stats["lift_count"] == 2
        assert stats["summit_elevation_m"] == 3000
        assert stats["base_elevation_m"] == 1100
        assert stats["vertical_m"] == 1900

    def test_missing_elevations_are_null(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        (feature,) = emit(dataset, tmp_path, make_config())
        stats = props(feature)
        assert stats["summit_elevation_m"] is None
        assert stats["base_elevation_m"] is None
        assert stats["vertical_m"] is None

    def test_polygon_runs_add_no_length(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        polygon: Json = {
            "type": "Polygon",
            "coordinates": [[[7, 46], [7.1, 46], [7.1, 46.1], [7, 46]]],
        }
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("line", ["a"], meridian(12)), run("poly", ["a"], polygon)]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["piste_km"] == pytest.approx(12.0, abs=0.2)


class TestOutput:
    def test_feature_shape_id_url_countries_and_rounding(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [
            ski_area("zzz", "Big", downhill_km=20, center=(7.000123456, 46.054321987)),
            ski_area("aaa", "Small", downhill_km=2, countries=["CH", "IT"]),
        ]
        first = meridian(12)
        dataset.runs = [
            run("r", ["zzz", "aaa"], first),
            run("r2", ["zzz"], meridian(6, lat0=end_lat(first))),
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert feature["geometry"] == {
            "type": "Point",
            "coordinates": [7.00012, 46.05432],
        }
        assert props(feature) == {
            "id": "aaa",
            "name": "Big",
            "villages": [],
            "countries": ["CH", "FR", "IT"],
            "summit_elevation_m": None,
            "base_elevation_m": None,
            "vertical_m": None,
            "piste_km": pytest.approx(18.0, abs=0.2),
            "piste_km_by_difficulty": {"green": 0.0, "blue": 0.0, "red": 0.0, "black": 0.0},
            "piste_km_by_band": {},
            "freeride_km": 0.0,
            "good_for": [],
            "snow": None,
            "april_snow_km": None,
            "glacier": False,
            "lift_count": 0,
            "openskimap_url": "https://openskimap.org/?obj=zzz",
        }

    def test_location_falls_back_to_point_then_polygon_mean(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        square: Json = {
            "type": "Polygon",
            "coordinates": [[[7.99, 46], [8.01, 46], [8.01, 46.1], [7.99, 46.1], [7.99, 46]]],
        }
        dataset.ski_areas = [
            ski_area("p", "P", center=None, geometry={"type": "Point", "coordinates": [7, 46.05]}),
            ski_area("q", "Q", center=None, geometry=square),
        ]
        dataset.runs = [
            run("r1", ["p"], meridian(12)),
            run("r2", ["q"], meridian(12, lon=8.0)),
        ]
        features = emit(dataset, tmp_path, make_config())
        by_id = {props(f)["id"]: f["geometry"] for f in features}
        assert by_id["p"] == {"type": "Point", "coordinates": [7.0, 46.05]}
        q = by_id["q"]
        assert isinstance(q, dict)
        # The ring's mean counts its closing vertex twice.
        assert q["coordinates"] == pytest.approx([7.998, 46.04])

    def test_output_is_compact_utf8(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "Chäserrugg")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        emit(dataset, tmp_path, make_config())
        text = (tmp_path / "out" / "linked.geojson").read_text(encoding="utf-8")
        assert "Chäserrugg" in text
        assert ", " not in text and ": " not in text


class TestCountries:
    def test_border_crossing_component_lists_countries_of_contributing_areas_only(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        first = meridian(12)
        dataset.ski_areas = [
            ski_area("a", "A", country="FR"),
            ski_area("b", "B", country="CH"),
            ski_area("lifts-only", "C", country="AT"),
        ]
        dataset.runs = [
            run("r1", ["a"], first),
            run("r2", ["b"], meridian(2, lat0=end_lat(first))),
        ]
        dataset.lifts = [lift("l1", ["lifts-only"], meridian(1, z0=2000))]
        (feature,) = emit(dataset, tmp_path, make_config(countries=("FR", "CH", "AT")))
        assert props(feature)["countries"] == ["CH", "FR"]


class TestCompletenessGuard:
    def test_build_fails_when_too_few_linked_areas_are_emitted(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
        snow_cover_file: Path,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r1", ["a"], meridian(12))]
        output = tmp_path / "out.geojson"
        code = cli.main(
            [
                "build",
                "--input",
                str(dataset.write(tmp_path / "in")),
                "--output",
                str(output),
                "--config",
                str(make_config(min_linked_areas=5)),
                "--overrides",
                str(make_overrides("")),
                "--snow-cover",
                str(snow_cover_file),
            ]
        )
        assert code == 1
        assert "only 1 linked areas" in capsys.readouterr().err
        assert not output.exists()


class TestCli:
    def test_build_command_writes_output_and_reports_summary(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
        snow_cover_file: Path,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        dataset.ski_areas = [ski_area("big", "Big"), ski_area("small", "Small")]
        dataset.runs = [
            run("r1", ["big"], meridian(12)),
            run("r2", ["small"], meridian(5, lon=7.5)),
        ]
        input_dir = dataset.write(tmp_path / "in")
        output = tmp_path / "nested" / "out.geojson"
        code = cli.main(
            [
                "build",
                "--input",
                str(input_dir),
                "--output",
                str(output),
                "--config",
                str(make_config()),
                "--overrides",
                str(make_overrides("")),
                "--snow-cover",
                str(snow_cover_file),
            ]
        )
        assert code == 0
        features = json.loads(output.read_text(encoding="utf-8"))["features"]
        assert [props(f)["id"] for f in features] == ["big"]
        err = capsys.readouterr().err
        assert "2 ski areas" in err and "1 linked" in err and "1 excluded" in err


class TestDifficulty:
    def test_osm_difficulties_map_to_colours_and_unknown_is_left_out_of_split(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run(f"r-{difficulty}", ["a"], meridian(km, lon=7.0), difficulty=difficulty)
            for difficulty, km in [
                ("novice", 1),
                ("easy", 2),
                ("intermediate", 3),
                ("advanced", 4),
                ("expert", 5),
                (None, 6),
            ]
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        split = props(feature)["piste_km_by_difficulty"]
        assert split == {
            "green": pytest.approx(1.0, abs=0.1),
            "blue": pytest.approx(2.0, abs=0.1),
            "red": pytest.approx(3.0, abs=0.1),
            "black": pytest.approx(9.0, abs=0.1),
        }
        assert props(feature)["piste_km"] == pytest.approx(21.0, abs=0.2)


class TestOffPiste:
    @pytest.mark.parametrize(
        ("difficulty", "grooming"),
        [("freeride", None), ("extreme", None), ("advanced", "backcountry")],
    )
    def test_freeride_and_ski_routes_count_separately_and_stay_out_of_split(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        difficulty: str,
        grooming: str | None,
    ) -> None:
        piste = meridian(12, z0=2000)
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run("piste", ["a"], piste, difficulty="easy"),
            run(
                "route",
                ["a"],
                meridian(4, lat0=end_lat(piste), z0=4000),
                difficulty=difficulty,
                grooming=grooming,
            ),
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        stats = props(feature)
        assert stats["piste_km"] == pytest.approx(12.0, abs=0.2)
        assert stats["freeride_km"] == pytest.approx(4.0, abs=0.1)
        split = stats["piste_km_by_difficulty"]
        assert isinstance(split, dict)
        assert split["black"] == 0.0
        assert stats["summit_elevation_m"] == 2000

    @pytest.mark.parametrize("uses", [["downhill"], ["downhill", "connection"]])
    def test_ski_route_touching_two_networks_does_not_link_them(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig, uses: list[str]
    ) -> None:
        first = meridian(12)
        bridge = meridian(3, lat0=end_lat(first))
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [
            run("r1", ["a"], first),
            run("route", ["a", "b"], bridge, grooming="backcountry", uses=uses),
            run("r2", ["b"], meridian(12, lat0=end_lat(bridge))),
        ]
        features = emit(dataset, tmp_path, make_config())
        assert [props(f)["id"] for f in features] == ["a", "b"]
        freeride = [props(f)["freeride_km"] for f in features]
        assert 0.0 in freeride
        assert pytest.approx(3.0, abs=0.1) in freeride


class TestGoodFor:
    @pytest.mark.parametrize(
        ("green_km", "red_km", "black_km", "expected"),
        [
            (10, 20, 5, ["beginner", "intermediate", "expert"]),
            (9.5, 20, 4.5, ["intermediate"]),
            (12, 0, 0, ["beginner"]),
        ],
    )
    def test_levels_derive_from_configured_thresholds(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        green_km: float,
        red_km: float,
        black_km: float,
        expected: list[str],
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        lat0 = LAT0
        lengths = [("novice", green_km), ("intermediate", red_km), ("expert", black_km)]
        for difficulty, km in lengths:
            if km:
                geometry = meridian(km, lat0=lat0)
                dataset.runs.append(run(f"r-{difficulty}", ["a"], geometry, difficulty=difficulty))
                lat0 = end_lat(geometry)
        (feature,) = emit(dataset, tmp_path, make_config(min_piste_km=1))
        assert props(feature)["good_for"] == expected

    def test_thresholds_come_from_config(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12), difficulty="advanced")]
        config = make_config(
            good_for={
                "beginner": (("green",), 1),
                "intermediate": (("red", "black"), 12),
                "expert": (("black",), 13),
            }
        )
        (feature,) = emit(dataset, tmp_path, config)
        assert props(feature)["good_for"] == ["intermediate"]

    def test_unknown_difficulty_in_config_is_rejected(self, make_config: MakeConfig) -> None:
        config = make_config(
            good_for={
                "beginner": (("purple",), 1),
                "intermediate": (("red",), 1),
                "expert": (("black",), 1),
            }
        )
        with pytest.raises(ValueError, match="good_for.beginner"):
            load_config(config)


class TestPreviousDatasetGuard:
    def build_with_previous(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
        snow_cover_file: Path,
        previous_count: int,
    ) -> tuple[int, Path]:
        dataset.ski_areas = [ski_area(f"a{i}", f"A{i}") for i in range(4)]
        dataset.runs = [run(f"r{i}", [f"a{i}"], meridian(12, lon=7 + i * 0.5)) for i in range(4)]
        previous = tmp_path / "previous.geojson"
        previous.write_text(
            json.dumps({"type": "FeatureCollection", "features": [{}] * previous_count})
        )
        output = tmp_path / "out.geojson"
        code = cli.main(
            [
                "build",
                "--input",
                str(dataset.write(tmp_path / "in")),
                "--output",
                str(output),
                "--config",
                str(make_config(max_linked_area_drop=0.2)),
                "--overrides",
                str(make_overrides("")),
                "--snow-cover",
                str(snow_cover_file),
                "--previous",
                str(previous),
            ]
        )
        return code, output

    def test_drop_within_allowance_builds(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
        snow_cover_file: Path,
    ) -> None:
        code, output = self.build_with_previous(
            dataset, tmp_path, make_config, make_overrides, snow_cover_file, previous_count=5
        )
        assert code == 0
        assert output.exists()

    def test_drop_beyond_allowance_fails_without_writing(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
        snow_cover_file: Path,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        code, output = self.build_with_previous(
            dataset, tmp_path, make_config, make_overrides, snow_cover_file, previous_count=6
        )
        assert code == 1
        assert "previous dataset" in capsys.readouterr().err
        assert not output.exists()


def two_separate_areas(dataset: Dataset) -> None:
    dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
    dataset.runs = [run("r1", ["a"], meridian(12)), run("r2", ["b"], meridian(12, lon=7.5))]


class TestOverrides:
    def test_merge_joins_components_nearest_the_points(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        two_separate_areas(dataset)
        overrides = make_overrides('[ab]\nname = "A and B"\nat = [[7.0, 46.05], [7.5, 46.05]]\n')
        (feature,) = emit(dataset, tmp_path, make_config(), overrides)
        assert props(feature)["id"] == "ab"
        assert props(feature)["name"] == "A and B"
        assert props(feature)["piste_km"] == pytest.approx(24.0, abs=0.3)

    def test_split_takes_a_ski_areas_terrain_out_of_its_component(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        first = meridian(12)
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [
            run("r1", ["a"], first),
            run("r2", ["b"], meridian(12, lat0=end_lat(first))),
        ]
        overrides = make_overrides('[b-side]\nski_areas = ["b"]\n')
        features = emit(dataset, tmp_path, make_config(), overrides)
        assert {props(f)["id"]: props(f)["name"] for f in features} == {
            "a": "A",
            "b-side": "B",
        }
        assert [props(f)["piste_km"] for f in features] == [
            pytest.approx(12.0, abs=0.2),
            pytest.approx(12.0, abs=0.2),
        ]

    def test_display_name_and_villages_replace_the_automatic_ones(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        two_separate_areas(dataset)
        overrides = make_overrides(
            '[a-side]\nname = "Display"\nvillages = ["Val Thorens", "Méribel"]\n'
            "at = [[7.0, 46.0]]\n"
        )
        features = emit(dataset, tmp_path, make_config(), overrides)
        assert {props(f)["id"]: (props(f)["name"], props(f)["villages"]) for f in features} == {
            "a-side": ("Display", ["Val Thorens", "Méribel"]),
            "b": ("B", []),
        }

    def test_point_far_from_any_run_or_lift_fails_the_build(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        two_separate_areas(dataset)
        overrides = make_overrides("[stale]\nat = [[9.0, 46.0]]\n")
        with pytest.raises(BuildError, match="stale"):
            emit(dataset, tmp_path, make_config(), overrides)

    def test_unknown_ski_area_fails_the_build(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        two_separate_areas(dataset)
        overrides = make_overrides('[gone]\nski_areas = ["missing"]\n')
        with pytest.raises(BuildError, match="missing"):
            emit(dataset, tmp_path, make_config(), overrides)

    def test_split_out_of_an_area_another_override_takes(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        first = meridian(12)
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [
            run("r1", ["a"], first),
            run("r2", ["b"], meridian(12, lat0=end_lat(first))),
        ]
        overrides = make_overrides(
            '[whole]\nname = "Whole"\nat = [[7.0, 46.0]]\n\n[b-side]\nski_areas = ["b"]\n'
        )
        features = emit(dataset, tmp_path, make_config(), overrides)
        assert {props(f)["id"]: props(f)["name"] for f in features} == {
            "whole": "Whole",
            "b-side": "B",
        }

    def test_two_overrides_claiming_one_area_fail_the_build(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        two_separate_areas(dataset)
        overrides = make_overrides("[one]\nat = [[7.0, 46.0]]\n\n[two]\nat = [[7.0, 46.05]]\n")
        with pytest.raises(BuildError, match="one and two"):
            emit(dataset, tmp_path, make_config(), overrides)

    def test_two_splits_claiming_one_run_fail_the_build(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [run("shared", ["a", "b"], meridian(12))]
        overrides = make_overrides('[one]\nski_areas = ["a"]\n\n[two]\nski_areas = ["b"]\n')
        with pytest.raises(BuildError, match="one and two both claim shared"):
            emit(dataset, tmp_path, make_config(), overrides)

    def test_override_below_threshold_fails_the_build(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        two_separate_areas(dataset)
        overrides = make_overrides("[tiny]\nat = [[7.0, 46.0]]\n")
        with pytest.raises(BuildError, match="tiny"):
            emit(dataset, tmp_path, make_config(min_piste_km=20), overrides)

    def test_unknown_field_is_rejected(self, make_overrides: MakeOverrides) -> None:
        with pytest.raises(ValueError, match="typo"):
            load_overrides(make_overrides("[x]\nat = [[7.0, 46.0]]\ntypo = 1\n"))


class TestStableIds:
    def test_ids_survive_renames_and_rebuilds(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        two_separate_areas(dataset)
        before = [props(f)["id"] for f in emit(dataset, tmp_path, make_config())]
        dataset.ski_areas = [ski_area("a", "Renamed A"), ski_area("b", None)]
        after = [props(f)["id"] for f in emit(dataset, tmp_path, make_config())]
        assert before == after == ["a", "b"]

    def test_override_key_is_the_id_whatever_the_name(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r1", ["a"], meridian(12))]
        for name in ("First", "Second"):
            overrides = make_overrides(f'[my-area]\nname = "{name}"\nat = [[7.0, 46.0]]\n')
            (feature,) = emit(dataset, tmp_path, make_config(), overrides)
            assert props(feature)["id"] == "my-area"


def cover_at(points: list[tuple[float, float]], snow: int, no_snow: int) -> SnowCover:
    """Cover with the same counts in every cell holding one of the lon/lat points."""
    found = {(int(row), int(col)) for row, col in cells(np.asarray(points, dtype=np.float64))}
    return SnowCover({cell: (snow, no_snow) for cell in found})


def midpoints(geometry: Json) -> list[tuple[float, float]]:
    coords = geometry["coordinates"]
    assert isinstance(coords, list)
    return [
        ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(coords, coords[1:], strict=False)
    ]


class TestSnowReliability:
    # The test config scores 10 per km of elevation plus 100 x April cover, or 50 per km of
    # elevation alone without cover, with bands at 70, 80, 90 and 100.
    @pytest.mark.parametrize(
        ("lat", "top_m", "rating"),
        [
            (46.0, 1599, 1),
            (46.0, 1601, 2),
            (46.0, 1799, 2),
            (46.0, 1801, 3),
            (46.0, 1999, 3),
            (46.0, 2001, 4),
            (46.0, 2199, 4),
            (46.0, 2201, 5),
            (47.0, 1504, 1),
            (47.0, 1506, 2),
            (45.0, 1694, 1),
            (45.0, 1696, 2),
            (60.0, 1000, 5),
        ],
    )
    def test_without_cover_the_rating_follows_latitude_adjusted_elevation(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        lat: float,
        top_m: int,
        rating: int,
    ) -> None:
        # The run drops 400 m evenly, so its mean elevation is its top - 200. It is centred on lat.
        dataset.ski_areas = [ski_area("a", "A", center=(LON, lat))]
        dataset.runs = [run("r", ["a"], meridian(12, lat0=km_to_lat(-6, lat), z0=top_m))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["snow"] == {"value": rating, "kind": "estimate"}

    @pytest.mark.parametrize(
        ("snow", "no_snow", "rating"),
        [(49, 51, 1), (50, 50, 2), (59, 41, 2), (60, 40, 3), (70, 30, 4), (80, 20, 5), (100, 0, 5)],
    )
    def test_april_cover_and_elevation_are_blended(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        snow: int,
        no_snow: int,
        rating: int,
    ) -> None:
        # Mean elevation 2010 m scores 20.1.
        piste = meridian(12, z0=2210)
        dataset.ski_areas = [ski_area("a", "A", center=(7.0, 46.0))]
        dataset.runs = [run("r", ["a"], piste)]
        cover = cover_at(midpoints(piste), snow, no_snow)
        (feature,) = emit(dataset, tmp_path, make_config(), snow_cover=cover)
        assert props(feature)["snow"] == {"value": rating, "kind": "estimate"}

    def test_elevation_is_weighted_by_piste_km_and_ignores_lifts_and_freeride(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        # 18 km averaging 1500 m and 6 km averaging 2300 m: 1700 m, rating 3. The unweighted mean,
        # 1900 m, would rate 4, and either the lift or the freeride run would move it too.
        low = meridian(18, z0=1700)
        high = meridian(6, lat0=end_lat(low), z0=2500)
        top = end_lat(high)
        dataset.ski_areas = [ski_area("a", "A", center=(7.0, 46.0))]
        dataset.runs = [
            run("low", ["a"], low),
            run("high", ["a"], high),
            run("steep", ["a"], meridian(20, lat0=top, z0=4000), difficulty="freeride"),
        ]
        dataset.lifts = [lift("l", ["a"], meridian(20, lat0=top, z0=4000))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["snow"] == {"value": 3, "kind": "estimate"}

    def test_cover_is_averaged_over_cells_by_piste_km_and_observations(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        # 3 km seen 40 times, always with snow, and 9 km seen 10 times, never with snow: 57% cover,
        # which with 20.1 for elevation rates 2. Ignoring length, 80%, would rate 5, and ignoring
        # how often each was seen, 25%, would rate 1.
        first = meridian(3, z0=2210)
        second = meridian(9, lat0=end_lat(first), z0=2210)
        dataset.ski_areas = [ski_area("a", "A", center=(7.0, 46.0))]
        dataset.runs = [run("r1", ["a"], first), run("r2", ["a"], second)]
        counts = {(int(r), int(c)): (40, 0) for r, c in cells(np.array(midpoints(first)))}
        counts |= {(int(r), int(c)): (0, 10) for r, c in cells(np.array(midpoints(second)))}
        (feature,) = emit(dataset, tmp_path, make_config(), snow_cover=SnowCover(counts))
        assert props(feature)["snow"] == {"value": 2, "kind": "estimate"}

    @pytest.mark.parametrize(
        ("covered_km", "rating"),
        [
            # 50% cover where seen and 20.1 for elevation rate 2. Counting the missing cells as
            # bare would rate 1, and as snowy 3.
            (8, 2),
            # Too little of the area is seen, so elevation alone: 100.5 rates 5.
            (4, 5),
        ],
    )
    def test_missing_cells_are_left_out_until_they_are_most_of_the_area(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        covered_km: float,
        rating: int,
    ) -> None:
        seen = meridian(covered_km, z0=2210)
        unseen = meridian(12 - covered_km, lat0=end_lat(seen), z0=2210)
        dataset.ski_areas = [ski_area("a", "A", center=(7.0, 46.0))]
        dataset.runs = [run("seen", ["a"], seen), run("unseen", ["a"], unseen)]
        cover = cover_at(midpoints(seen), 20, 20)
        (feature,) = emit(dataset, tmp_path, make_config(), snow_cover=cover)
        assert props(feature)["snow"] == {"value": rating, "kind": "estimate"}

    def test_unknown_when_the_area_has_no_elevations(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["snow"] is None

    @pytest.mark.parametrize(
        ("name", "elevation_m", "latitude", "april_cover", "rating"),
        [
            ("SkiWelt", 1297.3, 47.459, 0.48, 2),
            ("Alta Badia", 1937.2, 46.565, 0.78, 3),
            ("Portes du Soleil", 1742.6, 46.219, 0.89, 4),
            ("Hintertux", 2637.9, 47.082, 0.99, 5),
        ],
    )
    def test_shipped_config_gives_the_prototype_ratings(
        self, name: str, elevation_m: float, latitude: float, april_cover: float, rating: int
    ) -> None:
        source = SnowReliability(load_config(SHIPPED / "config.toml").snow)
        area = SnowInputs(latitude, elevation_m, april_cover, cover_fraction=1.0)
        assert source.metric(area) == SnowMetric(rating, "estimate"), name

    def test_shipped_config_rates_on_elevation_alone_when_under_half_is_covered(self) -> None:
        source = SnowReliability(load_config(SHIPPED / "config.toml").snow)
        # Elevation alone scores 114.8. The blend would score 134.
        area = SnowInputs(46.0, 2000.0, april_cover=1.0, cover_fraction=0.49)
        assert source.metric(area) == SnowMetric(3, "estimate")

    def test_a_score_on_a_band_and_cover_on_the_threshold_count_as_reached(
        self, make_config: MakeConfig
    ) -> None:
        source = SnowReliability(load_config(make_config()).snow)
        on_band = SnowInputs(46.0, 2000.0, april_cover=None, cover_fraction=0.0)
        assert source.metric(on_band) == SnowMetric(5, "estimate")
        half_covered = SnowInputs(46.0, 2000.0, april_cover=0.0, cover_fraction=0.5)
        assert source.metric(half_covered) == SnowMetric(1, "estimate")


class TestAprilSnowKm:
    # Runs of at least 4 km have 1 km segments, so no two runs share a cell.
    def test_piste_km_by_share_of_april_observations_with_snow(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        shares = [(4, (95, 5)), (5, (92, 8)), (6, (80, 20)), (4, (79, 21)), (4, None)]
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = []
        counts: dict[tuple[int, int], tuple[int, int]] = {}
        lat0 = LAT0
        for i, (km, seen) in enumerate(shares):
            piste = meridian(km, lat0=lat0)
            dataset.runs.append(run(f"r{i}", ["a"], piste))
            lat0 = end_lat(piste)
            if seen is not None:
                counts |= cover_at(midpoints(piste), *seen).counts
        (feature,) = emit(dataset, tmp_path, make_config(), snow_cover=SnowCover(counts))
        by_share = props(feature)["april_snow_km"]
        assert isinstance(by_share, dict)
        # A cell exactly on a share reaches it, and unseen piste counts as without snow.
        assert by_share == {
            "80": pytest.approx(15, abs=0.2),
            "90": pytest.approx(9, abs=0.2),
            "95": pytest.approx(4, abs=0.2),
        }
        assert props(feature)["piste_km"] >= by_share["80"] >= by_share["90"] >= by_share["95"]

    def test_freeride_runs_and_lifts_do_not_count(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        piste = meridian(12)
        beyond = meridian(8, lat0=end_lat(piste))
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run("piste", ["a"], piste),
            run("steep", ["a"], beyond, difficulty="freeride"),
        ]
        dataset.lifts = [lift("l", ["a"], beyond)]
        # The piste is seen without snow, and the freeride run and lift with it.
        counts = cover_at(midpoints(piste), 0, 1).counts | cover_at(midpoints(beyond), 1, 0).counts
        (feature,) = emit(dataset, tmp_path, make_config(), snow_cover=SnowCover(counts))
        assert props(feature)["april_snow_km"] == {"80": 0, "90": 0, "95": 0}

    def test_none_when_no_piste_has_observations(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        piste = meridian(12)
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], piste)]
        elsewhere = cover_at([(LON + 1, LAT0)], 1, 0)
        (feature,) = emit(dataset, tmp_path, make_config(), snow_cover=elsewhere)
        assert props(feature)["april_snow_km"] is None


class TestSnowCover:
    def test_cells_match_the_modis_sinusoidal_grid(self) -> None:
        points = np.array([[7.0, 46.0], [25.5, 67.8], [-3.4, 37.1], [-21.7, 65.6]])
        x, y = pyproj.Proj("+proj=sinu +R=6371007.181 +units=m")(points[:, 0], points[:, 1])
        size = 463.312716528
        expected = np.column_stack(
            (np.floor((10007554.677 - y) / size), np.floor((x + 20015109.354) / size))
        )
        assert cells(points).tolist() == expected.astype(int).tolist()

    def test_survives_a_round_trip_through_its_file(self, tmp_path: Path) -> None:
        path = tmp_path / "snow-cover.csv"
        cover = SnowCover({(10, 20): (3, 1), (9, 21): (0, 4)})
        cover.write(path)
        assert SnowCover.read(path).counts == cover.counts

    def test_an_empty_file_is_rejected(self, tmp_path: Path) -> None:
        path = tmp_path / "snow-cover.csv"
        SnowCover({}).write(path)
        with pytest.raises(ValueError, match="no cells"):
            SnowCover.read(path)

    def test_shipped_file_covers_a_well_known_piste_area(self) -> None:
        cover = SnowCover.read(SHIPPED / "snow-cover.csv")
        # Val Thorens and Zermatt-Cervinia.
        for lon, lat in ((6.58, 45.29), (7.71, 45.94)):
            near = [
                counts
                for cell, counts in cover.counts.items()
                if max(abs(np.array(cell) - cells(np.array([[lon, lat]]))[0])) <= 5
            ]
            snow, no_snow = np.sum(near, axis=0)
            assert snow / (snow + no_snow) > 0.8

    def test_command_counts_piste_cells_and_writes_the_file(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        piste = meridian(12)
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run("r", ["a"], piste),
            run("free", ["a"], meridian(12, lon=8.0), difficulty="freeride"),
            run("skiway", ["a"], meridian(12, lon=9.0), uses=["connection"]),
        ]
        wanted: list[tuple[int, int]] = []

        def fake_tiles(tiles: set[tuple[int, int]]) -> Iterator[tuple[tuple[int, int], Any]]:
            wanted.extend(tiles)
            for tile in tiles:
                for value in (200, 200, 25, 50):
                    yield tile, np.full((2400, 2400), value, dtype=np.uint8)

        monkeypatch.setattr(modis, "april_tiles", fake_tiles)
        output = tmp_path / "cover.csv"
        args = ["--input", str(dataset.write(tmp_path / "in")), "--output", str(output)]
        assert cli.main(["snow-cover", *args, "--config", str(make_config())]) == 0
        # 46 N 7 E is in MODIS tile h18v04.
        assert wanted == [(18, 4)]
        assert SnowCover.read(output).counts == cover_at(midpoints(piste), 2, 1).counts


class FakeCatalogue:
    """Serves 8-day composites of tile h18v04 that show snow only in April, from Terra and Aqua."""

    def __init__(self, missing: str | None = None) -> None:
        self.missing = missing
        self.images = {value: self.image(value) for value in (modis.SNOW, modis.NO_SNOW)}

    @staticmethod
    def image(value: int) -> bytes:
        shape = {"width": 2400, "height": 2400, "count": 1, "dtype": "uint8", "transform": CELL}
        with MemoryFile() as memory:
            with memory.open(driver="GTiff", compress="deflate", **shape) as image:
                image.write(np.full((1, 2400, 2400), value, dtype=np.uint8))
            return memory.read()

    def items(self, year: int) -> list[Json]:
        items: list[Json] = []
        for day in range(0, 365, 8):
            start = date(year, 1, 1) + timedelta(day)
            for platform in ("MOD", "MYD"):
                name = f"{platform}10A2.A{start:%Y%j}.h18v04.061"
                in_april = platform == "MOD" and start.month == 4
                url = f"https://account.example/files/{modis.SNOW if in_april else modis.NO_SNOW}"
                if name.split(".")[1] != self.missing:
                    items.append({"id": name, "assets": {modis.ASSET: {"href": url}}})
        return items

    def urlopen(self, request: str | urllib.request.Request, timeout: float) -> io.BytesIO:
        if not isinstance(request, str):
            assert isinstance(request.data, bytes)
            body = json.loads(request.data)
            items = self.items(int(body["datetime"][:4]))
            # Two pages, so a search that stops at the first misses April.
            page = {"features": items[:12], "links": []}
            if "token" in body:
                page = {"features": items[12:], "links": []}
            else:
                following = {"rel": "next", "href": request.full_url, "body": body | {"token": 1}}
                page["links"] = [following]
            return io.BytesIO(json.dumps(page).encode())
        if "/sas/" in request:
            assert request.endswith("/account/files")
            return io.BytesIO(b'{"token": "signed"}')
        url, _, query = request.partition("?")
        assert query == "signed"
        return io.BytesIO(self.images[int(url.rsplit("/", 1)[1])])


class TestModisDownload:
    def test_counts_only_terra_composites_starting_in_the_ten_aprils(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(urllib.request, "urlopen", FakeCatalogue().urlopen)
        wanted = cells(np.array([[7.0, 46.0]]))
        # Days 97, 105 and 113 of each year, and day 121 in the leap years 2012 and 2016.
        (seen,) = modis.april_snow_cover(wanted).counts.values()
        assert seen == (32, 0)

    def test_a_dropped_connection_is_retried(self, monkeypatch: pytest.MonkeyPatch) -> None:
        catalogue = FakeCatalogue()
        requests = 0

        def drop_every_fifth(request: str | urllib.request.Request, timeout: float) -> io.BytesIO:
            nonlocal requests
            requests += 1
            if requests % 5 == 0:
                raise IncompleteRead(b"")
            return catalogue.urlopen(request, timeout)

        monkeypatch.setattr(urllib.request, "urlopen", drop_every_fifth)
        monkeypatch.setattr(modis, "RETRY_WAIT_S", 0)
        monkeypatch.setattr(modis, "WORKERS", 1)
        (seen,) = modis.april_snow_cover(cells(np.array([[7.0, 46.0]]))).counts.values()
        assert seen == (32, 0)

    @pytest.mark.parametrize("missing", ["A2010097", "A2019113"])
    def test_a_missing_composite_fails(self, monkeypatch: pytest.MonkeyPatch, missing: str) -> None:
        monkeypatch.setattr(urllib.request, "urlopen", FakeCatalogue(missing).urlopen)
        with pytest.raises(ValueError, match=missing[1:]):
            modis.april_snow_cover(cells(np.array([[7.0, 46.0]])))


class TestGlacier:
    def test_run_overlapping_an_outline_flags_the_area(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        dataset.glaciers = [glacier(6.9, LAT0, 7.1, km_to_lat(5))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["glacier"] is True

    def test_non_overlapping_outline_leaves_the_area_unflagged(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        dataset.glaciers = [glacier(7.2, LAT0, 7.4, km_to_lat(12))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["glacier"] is False

    @pytest.mark.parametrize(("overlap_km", "flagged"), [(0.9, False), (1.1, True)])
    def test_overlap_threshold_is_in_kilometres(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        overlap_km: float,
        flagged: bool,
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        dataset.glaciers = [glacier(6.9, LAT0, 7.1, km_to_lat(overlap_km))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["glacier"] is flagged

    def test_threshold_comes_from_config(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        dataset.glaciers = [glacier(6.9, LAT0, 7.1, km_to_lat(0.9))]
        (feature,) = emit(dataset, tmp_path, make_config(min_glacier_overlap_km=0.5))
        assert props(feature)["glacier"] is True

    def test_runs_and_lifts_add_up_across_an_outline(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        piste = meridian(12)
        top = end_lat(piste)
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], piste)]
        dataset.lifts = [lift("l", ["a"], meridian(1, lat0=top, z0=2000))]
        # 0.6 km of run below the top station plus 0.6 km of lift above it.
        dataset.glaciers = [glacier(6.9, km_to_lat(-0.6, top), 7.1, km_to_lat(0.6, top))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["glacier"] is True

    def test_connections_and_freeride_on_ice_do_not_count(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        piste = meridian(12)
        top = end_lat(piste)
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run("r", ["a"], piste),
            run("link", ["a"], meridian(3, lat0=top), uses=["connection"]),
            run("free", ["a"], meridian(3, lat0=top), difficulty="freeride"),
        ]
        dataset.glaciers = [glacier(6.9, top, 7.1, km_to_lat(4, top))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["glacier"] is False

    def test_overlapping_outlines_count_a_run_once(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        outline = glacier(6.9, LAT0, 7.1, km_to_lat(0.7))
        dataset.glaciers = [outline, outline]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["glacier"] is False

    def test_too_few_outlines_fail_the_build(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        with pytest.raises(BuildError, match="glacier outlines"):
            emit(dataset, tmp_path, make_config(min_glacier_outlines=1))


class TestSnowSourceSeam:
    def test_build_takes_any_snow_source(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        class FakeSnow:
            def metric(self, area: SnowInputs) -> SnowMetric:
                return SnowMetric(2, "estimate")

        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12, z0=3000))]
        output = tmp_path / "out.geojson"
        build(
            dataset.write(tmp_path / "in"),
            output,
            load_config(make_config()),
            snow=FakeSnow(),
        )
        (feature,) = json.loads(output.read_text(encoding="utf-8"))["features"]
        assert props(feature)["snow"] == {"value": 2, "kind": "estimate"}

    def test_band_count_must_match_the_rating_scale(
        self, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        text = make_config().read_text().replace("[70, 80, 90, 100]", "[70, 80]")
        bad = tmp_path / "bad.toml"
        bad.write_text(text)
        with pytest.raises(ValueError, match=str(SNOW_RATINGS - 1)):
            load_config(bad)


def bands(feature: Json) -> dict[str, float]:
    value = props(feature)["piste_km_by_band"]
    assert isinstance(value, dict)
    return value


class TestAltitudeBands:
    # meridian(12, z0=...) drops 100 m per 3 km segment, so its segment means sit 50 m below
    # each vertex: from z0=2000 they are 1950, 1850, 1750 and 1650.

    def test_run_crossing_a_band_boundary_splits_its_km(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12, z0=2000))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert bands(feature) == {
            "1500": pytest.approx(3.0, abs=0.1),
            "1750": pytest.approx(9.0, abs=0.1),
        }

    def test_band_width_comes_from_config(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12, z0=2000))]
        (feature,) = emit(dataset, tmp_path, make_config(altitude_band_m=500))
        assert bands(feature) == {"1500": pytest.approx(12.0, abs=0.1)}

    @pytest.mark.parametrize(
        ("difficulty", "grooming"), [("freeride", None), ("advanced", "backcountry")]
    )
    def test_freeride_runs_ski_routes_and_lifts_do_not_count(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        difficulty: str,
        grooming: str | None,
    ) -> None:
        piste = meridian(12, z0=2000)
        top = end_lat(piste)
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run("piste", ["a"], piste),
            run(
                "route",
                ["a"],
                meridian(4, lat0=top, z0=4000),
                difficulty=difficulty,
                grooming=grooming,
            ),
        ]
        dataset.lifts = [lift("l", ["a"], meridian(3, lat0=top, z0=3500))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert set(bands(feature)) == {"1500", "1750"}

    def test_linked_area_of_two_ski_areas_merges_their_bands(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        first = meridian(12, z0=2000)
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [
            run("ra", ["a"], first),
            run("rb", ["b"], meridian(12, lat0=end_lat(first), z0=2100)),
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        # rb's segment means are 2050, 1950, 1850 and 1750.
        assert bands(feature) == {
            "1500": pytest.approx(3.0, abs=0.1),
            "1750": pytest.approx(18.0, abs=0.1),
            "2000": pytest.approx(3.0, abs=0.1),
        }

    def test_segments_without_elevation_are_left_out(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        partial = meridian(12, z0=2000)
        coords = partial["coordinates"]
        assert isinstance(coords, list)
        coords[1][2] = None
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], partial), run("flat", ["a"], meridian(12))]
        (feature,) = emit(dataset, tmp_path, make_config())
        # The first two segments of r touch a vertex without elevation; flat has none.
        assert bands(feature) == {
            "1500": pytest.approx(3.0, abs=0.1),
            "1750": pytest.approx(3.0, abs=0.1),
        }
        assert props(feature)["piste_km"] == pytest.approx(24.0, abs=0.2)

    def test_rounded_bands_sum_to_rounded_piste_km(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        first = meridian(13.37, z0=2840)
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run("r1", ["a"], first),
            run("r2", ["a"], meridian(7.91, lat0=end_lat(first), z0=2470)),
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        split = bands(feature)
        assert all(km > 0 for km in split.values())
        piste_km = props(feature)["piste_km"]
        assert isinstance(piste_km, float)
        assert sum(split.values()) == pytest.approx(piste_km, abs=0.05 * len(split))

    def test_band_km_of_a_fully_elevated_line_sums_to_its_length(self) -> None:
        geometry = meridian(13.37, z0=2840)
        coords = np.asarray(geometry["coordinates"], dtype=np.float64)
        split = band_km(coords[:, :2], coords[:, 2], 250)
        assert len(split) > 1
        assert sum(split.values()) == pytest.approx(line_km(coords[:, :2]), abs=1e-6)

    @pytest.mark.parametrize(
        ("width", "valid"), [(250, True), (125, True), (300, False), (0, False), ("true", False)]
    )
    def test_band_width_must_divide_500(
        self, make_config: MakeConfig, width: int | str, valid: bool
    ) -> None:
        config = make_config(altitude_band_m=width)
        if valid:
            assert load_config(config).altitude_band_m == width
        else:
            with pytest.raises(ValueError, match="altitude_band_m"):
                load_config(config)


def outlines(tmp_path: Path) -> dict[str, BaseGeometry]:
    """Read the outline file beside emit()'s output, checking every geometry is valid."""
    collection = json.loads((tmp_path / "out" / "outlines.geojson").read_text(encoding="utf-8"))
    assert collection["type"] == "FeatureCollection"
    shapes: dict[str, BaseGeometry] = {}
    for feature in collection["features"]:
        geometry = shape(feature["geometry"])
        assert geometry.geom_type in ("Polygon", "MultiPolygon")
        assert geometry.is_valid, explain_validity(geometry)
        coords = shapely.get_coordinates(geometry)
        assert np.array_equal(coords, np.round(coords, 4))
        shapes[feature["properties"]["id"]] = geometry
    return shapes


def lonlat_line(*points: tuple[float, float]) -> Json:
    return {"type": "LineString", "coordinates": [list(p) for p in points]}


def square_ring(side_km: float) -> list[Json]:
    """Four runs round a square with its south-west corner at (LON, LAT0)."""
    lat = km_to_lat(side_km)
    lon = LON + side_km / KM_PER_DEG_LON
    corners = [(LON, LAT0), (lon, LAT0), (lon, lat), (LON, lat)]
    return [run(f"side{i}", ["a"], lonlat_line(corners[i], corners[(i + 1) % 4])) for i in range(4)]


def parts(geometry: BaseGeometry) -> list[Polygon]:
    return [p for p in shapely.get_parts(geometry) if isinstance(p, Polygon)]


def point(feature: Json) -> Point:
    geometry = feature["geometry"]
    assert isinstance(geometry, dict)
    return Point(geometry["coordinates"])


class TestPointInOutline:
    def test_source_location_inside_the_outline_is_kept(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A", center=(LON, km_to_lat(2)))]
        dataset.runs = [run("r", ["a"], meridian(12))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert point(feature).equals(Point(LON, round(km_to_lat(2), 5)))

    def test_source_location_outside_the_outline_falls_back_to_the_vertex_mean(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A", center=(6.5, 45.5))]
        dataset.runs = [run("r", ["a"], meridian(12))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert point(feature).x == pytest.approx(LON)
        assert point(feature).y == pytest.approx(km_to_lat(6), abs=1e-4)

    def test_point_is_inside_the_outline_when_neither_source_nor_mean_is(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        # Three sides of a square: the vertex mean is in the open middle, away from every run.
        dataset.ski_areas = [ski_area("a", "A", center=(6.5, 45.5))]
        dataset.runs = square_ring(8)[:3]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert outlines(tmp_path)["a"].contains(point(feature))

    def test_snow_rating_takes_its_latitude_from_the_point(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        # At 60 degrees north this run would rate 5; where it is, at 46, it rates 3.
        dataset.ski_areas = [ski_area("a", "A", center=(LON, 60.0))]
        dataset.runs = [run("r", ["a"], meridian(12, z0=1801))]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["snow"] == {"value": 3, "kind": "estimate"}


class TestOutlines:
    def test_one_outline_per_linked_area_keyed_by_id_beside_the_output(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        two_separate_areas(dataset)
        dataset.lifts = [lift("l", ["a"], meridian(1, z0=2000))]
        features = emit(dataset, tmp_path, make_config())
        shapes = outlines(tmp_path)
        assert sorted(shapes) == sorted(str(props(f)["id"]) for f in features) == ["a", "b"]
        assert shapes["a"].geom_type == "Polygon"
        assert shapes["a"].contains(Point(LON, km_to_lat(6)))
        assert not shapes["a"].intersects(Point(7.5, km_to_lat(6)))

    def test_outline_is_the_runs_buffered(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        emit(dataset, tmp_path, make_config(outline_buffer_m=500))
        min_lon, min_lat, max_lon, max_lat = outlines(tmp_path)["a"].bounds
        assert LAT0 - min_lat == pytest.approx(metres_to_deg(500), rel=0.1)
        assert max_lat - km_to_lat(12) == pytest.approx(metres_to_deg(500), rel=0.1)
        assert (max_lon - LON) * KM_PER_DEG_LON == pytest.approx(0.5, rel=0.1)

    def test_two_runs_far_apart_in_one_linked_area_give_two_parts(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        two_separate_areas(dataset)
        overrides = make_overrides("[ab]\nat = [[7.0, 46.05], [7.5, 46.05]]\n")
        emit(dataset, tmp_path, make_config(), overrides)
        outline = outlines(tmp_path)["ab"]
        assert outline.geom_type == "MultiPolygon"
        assert len(parts(outline)) == 2

    def test_freeride_runs_do_not_extend_the_outline(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        piste = meridian(12)
        top = end_lat(piste)
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run("r", ["a"], piste),
            run("free", ["a"], meridian(5, lat0=top), difficulty="freeride"),
            run("route", ["a"], meridian(5, lat0=top), grooming="backcountry"),
        ]
        (feature,) = emit(dataset, tmp_path, make_config())
        assert props(feature)["freeride_km"] == pytest.approx(10, abs=0.2)
        max_lat = outlines(tmp_path)["a"].bounds[3]
        assert max_lat < top + metres_to_deg(300)

    def test_holes_are_removed(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = square_ring(3)
        emit(dataset, tmp_path, make_config())
        outline = outlines(tmp_path)["a"]
        assert isinstance(outline, Polygon)
        assert not outline.interiors
        assert outline.contains(Point(LON + 1.5 / KM_PER_DEG_LON, km_to_lat(1.5)))

    def test_a_run_inside_a_ring_of_runs_gives_one_valid_polygon(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        middle = LON + 2.5 / KM_PER_DEG_LON
        dataset.runs = [
            *square_ring(5),
            run("inner", ["a"], meridian(1, lon=middle, lat0=km_to_lat(2))),
        ]
        emit(dataset, tmp_path, make_config(), make_overrides('[a]\nski_areas = ["a"]\n'))
        outline = outlines(tmp_path)["a"]
        assert isinstance(outline, Polygon)
        assert not outline.interiors

    def test_buffer_and_simplify_come_from_config(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        emit(dataset, tmp_path, make_config(outline_buffer_m=100, outline_simplify_m=1))
        detailed = outlines(tmp_path)["a"]
        emit(dataset, tmp_path, make_config(outline_buffer_m=100, outline_simplify_m=50))
        coarse = outlines(tmp_path)["a"]
        assert len(shapely.get_coordinates(coarse)) < len(shapely.get_coordinates(detailed))
        assert (detailed.bounds[2] - LON) * KM_PER_DEG_LON == pytest.approx(0.1, rel=0.1)

    def test_oversized_outline_file_fails_the_build_writing_nothing(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        with pytest.raises(BuildError, match="max_outlines_mb"):
            emit(dataset, tmp_path, make_config(max_outlines_mb=0.0001))
        assert not (tmp_path / "out").exists()

    def test_linked_area_without_outline_fails_the_build(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        monkeypatch.setattr(build_module, "outline", lambda *_: None)
        with pytest.raises(BuildError, match="a has no outline"):
            emit(dataset, tmp_path, make_config())


class TestOutlineRounding:
    def test_rounding_that_creates_a_self_intersection_is_repaired(self) -> None:
        # A notch 4 m above the bottom edge: rounding to 4 decimals puts its tip on that edge.
        notched = Polygon(
            [(7.0, 46.0), (7.001, 46.0), (7.001, 46.001), (7.0005, 46.00004), (7.0, 46.001)]
        )
        assert notched.is_valid
        assert not shapely.transform(notched, lambda c: np.round(c, 4)).is_valid
        result = rounded(notched)
        assert result is not None and result.is_valid
        coords = shapely.get_coordinates(result)
        assert np.array_equal(coords, np.round(coords, 4))


def piste_file(tmp_path: Path, area_id: str) -> dict[str, list[list[list[float]]]]:
    """The lines in an area's piste file by colour, "ungraded" or "lift"."""
    path = tmp_path / "out" / "pistes" / f"{area_id}.geojson"
    collection = json.loads(path.read_text(encoding="utf-8"))
    assert collection["type"] == "FeatureCollection"
    lines: dict[str, list[list[list[float]]]] = {}
    for feature in collection["features"]:
        assert feature["geometry"]["type"] == "MultiLineString"
        coords = feature["geometry"]["coordinates"]
        for line in coords:
            assert len(line) >= 2
            assert np.array_equal(line, np.round(line, 5))
        properties = feature["properties"]
        key = "lift" if properties["lift"] else properties["difficulty"] or "ungraded"
        assert key not in lines
        lines[key] = coords
    return lines


def total_km(lines: list[list[list[float]]]) -> float:
    return sum(line_km(np.asarray(line)) for line in lines)


class TestPistes:
    def test_lines_match_the_km_by_difficulty_and_include_lifts_and_ungraded_runs(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run("easy", ["a"], meridian(6), difficulty="easy"),
            run("easy2", ["a"], meridian(5), difficulty="easy"),
            run("expert", ["a"], meridian(4), difficulty="expert"),
            run("plain", ["a"], meridian(3)),
        ]
        dataset.lifts = [lift("l", ["a"], meridian(2, z0=2000))]
        (feature,) = emit(dataset, tmp_path, make_config())
        lines = piste_file(tmp_path, "a")
        assert sorted(lines) == ["black", "blue", "lift", "ungraded"]
        by_difficulty = props(feature)["piste_km_by_difficulty"]
        assert isinstance(by_difficulty, dict)
        for colour in ("blue", "black"):
            assert total_km(lines[colour]) == pytest.approx(by_difficulty[colour], abs=0.1)
        assert total_km(lines["ungraded"]) == pytest.approx(3, abs=0.1)
        assert total_km(lines["lift"]) == pytest.approx(2, abs=0.1)

    def test_runs_that_do_not_count_as_piste_km_are_left_out(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        ring = [[LON, LAT0], [LON + 0.01, LAT0], [LON, LAT0 + 0.01], [LON, LAT0]]
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [
            run("r", ["a"], meridian(12), difficulty="easy"),
            run("free", ["a"], meridian(5), difficulty="freeride"),
            run("route", ["a"], meridian(5), difficulty="advanced", grooming="backcountry"),
            run("link", ["a"], meridian(5), difficulty="intermediate", uses=["connection"]),
            run("area", ["a"], {"type": "Polygon", "coordinates": [ring]}, difficulty="novice"),
        ]
        emit(dataset, tmp_path, make_config())
        assert sorted(piste_file(tmp_path, "a")) == ["blue"]

    def test_an_override_splits_the_pistes_with_the_area(
        self,
        dataset: Dataset,
        tmp_path: Path,
        make_config: MakeConfig,
        make_overrides: MakeOverrides,
    ) -> None:
        first = meridian(12)
        dataset.ski_areas = [ski_area("a", "A"), ski_area("b", "B")]
        dataset.runs = [
            run("r1", ["a"], first, difficulty="easy"),
            run("r2", ["b"], meridian(12, lat0=end_lat(first)), difficulty="novice"),
        ]
        emit(dataset, tmp_path, make_config(), make_overrides('[b-side]\nski_areas = ["b"]\n'))
        assert sorted(piste_file(tmp_path, "a")) == ["blue"]
        assert sorted(piste_file(tmp_path, "b-side")) == ["green"]

    def test_a_rebuild_removes_files_of_areas_no_longer_emitted(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        two_separate_areas(dataset)
        emit(dataset, tmp_path, make_config())
        folder = tmp_path / "out" / "pistes"
        assert sorted(p.name for p in folder.iterdir()) == ["a.geojson", "b.geojson"]
        dataset.runs = dataset.runs[:1]
        emit(dataset, tmp_path, make_config())
        assert [p.name for p in folder.iterdir()] == ["a.geojson"]

    def test_simplifying_drops_vertices_within_the_tolerance_but_keeps_the_ends(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        off = 10 / (KM_PER_DEG_LON * 1000)
        top = km_to_lat(12)
        wobbly = lonlat_line((LON, LAT0), (LON + off, km_to_lat(6)), (LON, top))
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], wobbly, difficulty="easy")]
        emit(dataset, tmp_path, make_config(piste_simplify_m=3))
        assert len(piste_file(tmp_path, "a")["blue"][0]) == 3
        emit(dataset, tmp_path, make_config(piste_simplify_m=20))
        (line,) = piste_file(tmp_path, "a")["blue"]
        assert line == [[LON, LAT0], [LON, round(top, 5)]]

    def test_oversized_piste_files_fail_the_build_writing_nothing(
        self, dataset: Dataset, tmp_path: Path, make_config: MakeConfig
    ) -> None:
        dataset.ski_areas = [ski_area("a", "A")]
        dataset.runs = [run("r", ["a"], meridian(12))]
        with pytest.raises(BuildError, match="max_pistes_mb"):
            emit(dataset, tmp_path, make_config(max_pistes_mb=0.0001))
        assert not (tmp_path / "out").exists()
