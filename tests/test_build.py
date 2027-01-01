"""Checks on the data build: the committed JSON is what build.py makes, and it is well formed."""

import importlib
import json
import math
import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
build = importlib.import_module("build")
places = importlib.import_module("builder.places")
read = importlib.import_module("builder.inputs").read

SITE_DATA = ROOT / "site" / "data"

# Years each series covers, as data/README.md describes them.
MONEY_YEARS = 19  # 2006 to 2024
CRIME_YEARS = 20  # 2006 to 2025
JAIL_YEARS = 20  # 2006 to 2025

# Topics that every city has figures for, by the key that holds them in cities.json.
TOPICS_FOR_EVERY_CITY = ("money", "crime", "homeless", "hmore", "jail", "schools", "mayors")

PAGE_URL = re.compile(r"^https://\S+$")


def reject_constant(name):
    raise ValueError(f"{name} is not valid JSON")


def load(path):
    """Parse a JSON file, refusing NaN and Infinity, which browsers cannot read."""
    return json.loads(path.read_text(encoding="utf-8"), parse_constant=reject_constant)


class BuiltData(unittest.TestCase):
    """Builds once from data/ and keeps the result for the checks."""

    @classmethod
    def setUpClass(cls):
        cls.outputs = build.build()
        cls.cities = cls.outputs["cities.json"]
        cls.sources = cls.outputs["sources.json"]
        cls.ids = [city for city, _ in cls.cities["order"]]


class CommittedFiles(BuiltData):
    def test_committed_files_are_what_the_build_makes(self):
        stale = []
        with tempfile.TemporaryDirectory() as directory:
            for name, value in self.outputs.items():
                made = Path(directory) / name
                build.write(made, value)
                committed = SITE_DATA / name
                if not committed.is_file():
                    stale.append(f"site/data/{name} is missing")
                elif committed.read_bytes() != made.read_bytes():
                    stale.append(f"site/data/{name} differs from what the build makes")
        self.assertEqual(
            stale, [], "Run `python3 build.py` and commit the result.\n  " + "\n  ".join(stale)
        )

    def test_no_nonprofit_file_is_left_over(self):
        # New York's file is kept by hand, and the build writes the other cities'.
        expected = {name for name in self.outputs if name.startswith("nonprofits/")}
        expected.add("nonprofits/new-york.json")
        found = {f"nonprofits/{path.name}" for path in (SITE_DATA / "nonprofits").glob("*.json")}
        self.assertEqual(sorted(found - expected), [], "files that no city produces")
        self.assertEqual(sorted(expected - found), [], "cities without a nonprofits file")

    def test_every_data_file_is_valid_json(self):
        for path in sorted(SITE_DATA.rglob("*.json")):
            with self.subTest(file=str(path.relative_to(ROOT))):
                load(path)

    def test_build_output_has_no_nan_or_infinity(self):
        # allow_nan=False makes json raise on these when the files are written.
        for name, value in self.outputs.items():
            with self.subTest(file=name):
                json.dumps(value, allow_nan=False)


class Cities(BuiltData):
    def test_fifty_cities_with_new_york_first(self):
        self.assertEqual(len(self.ids), 50)
        self.assertEqual(len(set(self.ids)), 50, "duplicate city IDs")
        self.assertEqual(self.ids[0], "new-york")
        for city, name in self.cities["order"]:
            self.assertRegex(city, r"^[a-z]+(-[a-z]+)*$", f"city ID for {name}")

    def test_every_city_has_the_topics_it_should(self):
        for key in TOPICS_FOR_EVERY_CITY:
            with self.subTest(topic=key):
                missing = [city for city in self.ids if not self.cities[key].get(city)]
                self.assertEqual(missing, [], f"cities.json: {key} has no figures for these cities")

    def test_every_city_has_a_staff_entry_even_when_it_has_no_payroll_figures(self):
        self.assertEqual(sorted(self.cities["staff"]), sorted(self.ids))

    def test_no_city_is_listed_that_is_not_in_the_order(self):
        for key in TOPICS_FOR_EVERY_CITY:
            with self.subTest(topic=key):
                self.assertEqual(sorted(self.cities[key]), sorted(self.ids))

    def test_every_city_has_nonprofit_records(self):
        for city in self.ids:
            with self.subTest(city=city):
                records = load(SITE_DATA / "nonprofits" / f"{city}.json")
                self.assertTrue(records, f"no nonprofits for {city}")

    def test_notes_name_real_cities_and_topics(self):
        notes = self.cities["notes"]
        self.assertIn("_", notes, "notes need a shared entry under _")
        self.assertEqual(sorted(set(notes) - {"_"} - set(self.ids)), [])

    def test_shared_areas_point_at_cities_with_the_data(self):
        for key, topic in (
            ("sharedHomeless", "homeless"),
            ("sharedJail", "jail"),
            ("sharedArea", "homeless"),
        ):
            for city, larger in self.cities[key].items():
                with self.subTest(map=key, city=city):
                    self.assertIn(city, self.ids)
                    self.assertIn(larger, self.cities[topic], f"{larger} has no {topic} figures")


class Map(BuiltData):
    TOWER = places.TOWER

    def setUp(self):
        self.map = self.outputs["map.json"]

    def on_land(self, x, y):
        inside = False
        outline = self.map["outline"]
        for (x1, y1), (x2, y2) in zip(outline, outline[1:] + outline[:1], strict=True):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                inside = not inside
        return inside

    def test_every_city_is_on_the_map_in_the_page_order(self):
        self.assertEqual(list(self.map["cities"]), self.ids)

    def test_every_city_has_a_plausible_location(self):
        for city, config in read("settings").items():
            with self.subTest(city=city):
                longitude, latitude = config["location"]
                self.assertTrue(-125 < longitude < -66 and 24 < latitude < 50)

    def test_every_tower_stands_on_land(self):
        # The coast is simplified around bays, so one corner of a tower may hang over the water.
        half = self.TOWER / 2
        for city, (x, y) in self.map["cities"].items():
            with self.subTest(city=city):
                corners = [(x + u * half, y + v * half) for u in (-1, 1) for v in (-1, 1)]
                on_land = sum(self.on_land(*corner) for corner in corners)
                self.assertGreaterEqual(on_land, 3, f"{city} has {on_land} corners on land")

    def test_no_two_towers_overlap(self):
        # Towers are squares, so a pair is clear when one axis has room for both, with a margin.
        pairs = list(self.map["cities"].items())
        for index, (first, at) in enumerate(pairs):
            for second, other in pairs[index + 1 :]:
                gap = max(abs(at[0] - other[0]), abs(at[1] - other[1]))
                self.assertGreaterEqual(
                    gap,
                    places.CLEAR,
                    f"{first} and {second} are {gap:.2f} apart on their wider axis",
                )

    def test_a_city_without_a_location_is_named(self):
        settings = read("settings")
        del settings["seattle"]["location"]
        with self.assertRaisesRegex(ValueError, "seattle has no location"):
            places.build(settings)

    def test_cities_stay_near_where_they_are(self):
        # Spreading may move a city, but only by about the width of a few towers.
        project = places.projection()
        for city, config in read("settings").items():
            with self.subTest(city=city):
                moved = math.dist(project(config["location"]), self.map["cities"][city])
                self.assertLess(moved, 1.5)

    def test_the_build_gives_the_same_map_each_time(self):
        self.assertEqual(places.build(read("settings")), self.map)

    def test_every_outline_is_a_closed_shape(self):
        for ring in [self.map["outline"], *self.map["islands"]]:
            self.assertGreater(len(ring), 2)


class SeriesLengths(BuiltData):
    def assertLengths(self, label, series, length):
        self.assertEqual(len(series), length, f"{label}: {len(series)} values, expected {length}")

    def test_money(self):
        for city, money in self.cities["money"].items():
            self.assertLengths(f"money.{city}.pop", money["pop"], MONEY_YEARS)
            self.assertLengths(f"money.{city}.debt", money["debt"], MONEY_YEARS)
            for group in ("v", "rev"):
                for item, series in money[group].items():
                    self.assertLengths(f"money.{city}.{group}.{item}", series, MONEY_YEARS)
            self.assertEqual(money["y0"], 2006, f"money.{city}.y0")

    def test_crime(self):
        offenses = {code for code, _ in self.cities["offenses"]}
        for city, crime in self.cities["crime"].items():
            self.assertLengths(f"crime.{city}.pop", crime["pop"], CRIME_YEARS)
            self.assertEqual(set(crime["v"]), offenses, f"crime.{city}: offenses")
            for code, series in crime["v"].items():
                self.assertLengths(f"crime.{city}.v.{code}", series, CRIME_YEARS)

    def test_jail(self):
        for city, jail in self.cities["jail"].items():
            for field in ("pop", "fed", "rate", "src", "per"):
                self.assertLengths(f"jail.{city}.{field}", jail[field], JAIL_YEARS)

    def test_officers_and_prices_cover_every_city(self):
        officers = self.cities["officers"]
        self.assertEqual(sorted(officers["v"]), sorted(self.ids), "officers: cities")
        for city, series in officers["v"].items():
            self.assertLengths(f"officers.{city}", series, CRIME_YEARS)
        costs = [group for group in self.cities["costs"].values() if "v" in group]
        for group in [*self.cities["prices"], *costs]:
            label = group.get("k", "costs")
            lengths = {len(series) for series in group["v"].values()}
            self.assertEqual(len(lengths), 1, f"{label}: cities have series of lengths {lengths}")
            self.assertEqual(sorted(group["v"]), sorted(self.ids), f"{label}: cities")

    def test_schools(self):
        years = len(self.cities["tests"]["years"])
        for city, schools in self.cities["schools"].items():
            test = schools.get("test")
            if not test:
                continue
            for field in ("avg", "se"):
                self.assertLengths(f"schools.{city}.test.{field}", test[field], years)

    def test_homeless_counts_are_in_year_order(self):
        for city, homeless in self.cities["homeless"].items():
            years = [row[0] for row in homeless["rows"]]
            self.assertEqual(years, sorted(set(years)), f"homeless.{city}: years out of order")

    def test_mayor_terms_are_in_order(self):
        for city, terms in self.cities["mayors"].items():
            starts = [start for _, start in terms]
            self.assertEqual(starts, sorted(starts), f"mayors.{city}: terms out of order")


class Sources(BuiltData):
    def test_every_source_has_a_name_a_publisher_and_an_https_address(self):
        for index, record in enumerate(self.sources["r"]):
            with self.subTest(index=index):
                # A fourth value marks a source that applies to one topic only.
                self.assertIn(len(record), (3, 4), f"source {index}: {record}")
                name, publisher, address = record[:3]
                self.assertTrue(name and publisher, f"source {index} has no name or publisher")
                self.assertRegex(address, PAGE_URL, f"source {index} is not an https address")

    def test_every_citation_points_at_a_source_that_exists(self):
        count = len(self.sources["r"])
        bad = []
        for city, topics in self.sources["c"].items():
            for key, groups in topics.items():
                for group in groups:
                    for reference in group:
                        index = reference[0] if isinstance(reference, list) else reference
                        if not isinstance(index, int) or not 0 <= index < count:
                            bad.append(f"{city}: {key} cites source {reference!r} of {count}")
        self.assertEqual(bad, [], "citations with no source\n  " + "\n  ".join(bad[:20]))

    def test_citations_exist_only_for_real_cities(self):
        self.assertEqual(sorted(set(self.sources["c"]) - {"_"} - set(self.ids)), [])
        self.assertIn("_", self.sources["c"], "sources need default citations under _")

    def test_every_source_is_cited(self):
        used = {
            reference[0] if isinstance(reference, list) else reference
            for topics in self.sources["c"].values()
            for groups in topics.values()
            for group in groups
            for reference in group
        }
        unused = [index for index in range(len(self.sources["r"])) if index not in used]
        self.assertEqual(unused, [], f"sources that nothing cites: {unused[:20]}")

    def test_jail_counts_cite_listed_sources(self):
        count = len(self.cities["jailSrc"])
        for city, jail in self.cities["jail"].items():
            for year, index in enumerate(jail["src"]):
                if index is not None:
                    self.assertTrue(
                        0 <= index < count,
                        f"jail.{city}: year {jail['y0'] + year} cites source {index} of {count}",
                    )
        for index, (name, publisher, address) in enumerate(self.cities["jailSrc"]):
            self.assertRegex(address, PAGE_URL, f"jailSrc {index}: {name} ({publisher})")


if __name__ == "__main__":
    unittest.main()
