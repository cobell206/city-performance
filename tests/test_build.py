"""Checks on the data build: the committed JSON is what build.py makes, and it is well formed."""

import importlib
import json
import math
import re
import sys
import tempfile
import unittest
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
build = importlib.import_module("build")
places = importlib.import_module("builder.places")
nonprofits = importlib.import_module("builder.nonprofits")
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
    def test_newark_includes_the_district_return_and_county_share(self):
        money = read("money")
        if "newark" in money:
            figures = money["newark"]
            k = 2013 - 2006
            self.assertEqual(figures["educ_elem_sec_schl"][k], 5320.18)
            self.assertEqual(figures["educ_elem_sec"][k], 5394.84)

    def test_city_count_with_new_york_first(self):
        self.assertEqual(len(self.ids), build.CITY_COUNT)
        self.assertEqual(len(set(self.ids)), build.CITY_COUNT, "duplicate city IDs")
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

    def test_nonprofit_lists_include_every_eligible_return_once(self):
        owners = {}
        for city, data in read("nonprofits").items():
            records = self.outputs[f"nonprofits/{city}.json"]
            self.assertTrue(records, f"no nonprofits for {city}")
            expected = {}
            for row in data["returns"]:
                amount = row["g"] + row["f"] + row.get("adjustment", {}).get("add", 0)
                if row["d"] >= "2023-01" and amount >= 1000:
                    expected[row["e"]] = amount
            with self.subTest(city=city):
                self.assertEqual(
                    [row["c"] for row in records], sorted(expected.values(), reverse=True)
                )
                for row in records:
                    ein = row["e"]
                    self.assertRegex(ein, r"^\d{9}$")
                    self.assertNotIn(ein, owners, f"{ein} also in {owners.get(ein)}")
                    owners[ein] = city
                    self.assertEqual(row["c"], expected[ein])
                    self.assertEqual(row["c"], row["g"] + row["f"])
        self.assertEqual(owners["452600372"], "cape-coral")  # Heritage files in Tampa.
        self.assertNotIn("811370901", owners)  # Nevada network files at its Arizona contractor.
        self.assertNotIn("311672272", owners)  # Dohn closed.
        self.assertEqual(owners["742234089"], "corpus-christi")
        self.assertEqual(owners["237156236"], "st-paul")
        self.assertEqual(owners["821928006"], "phoenix")  # Legacy files in Chandler.
        self.assertEqual(owners["461907920"], "las-vegas")  # Doral files in Henderson.

    def test_school_networks_use_majorities_and_flag_the_filing_city(self):
        def school(city, ein):
            rows = self.outputs[f"nonprofits/{city}.json"]
            return next(row for row in rows if row["e"] == ein)

        # Stockton has the most Aspire schools, but fewer than half.
        aspire = school("oakland", "943311088")
        self.assertTrue(aspire["multiCity"])
        self.assertEqual(aspire["c"], 309982)
        self.assertTrue(school("scottsdale", "260536071")["multiCity"])  # District office.
        self.assertTrue(school("henderson", "275393412")["multiCity"])  # Somerset.
        # Three of seven campuses, but more than half the pupils.
        self.assertNotIn("multiCity", school("henderson", "208050294"))
        self.assertNotIn("multiCity", school("glendale", "942878261"))
        self.assertFalse(
            any(
                row["e"] == "273166349"  # Grow teaches only in Arvin and Shafter.
                for city in read("nonprofits")
                for row in self.outputs[f"nonprofits/{city}.json"]
            )
        )

    def test_nonprofit_cutoff_uses_the_end_date_and_corrected_funding(self):
        rows = [
            dict(e="000000001", d="2022-12", g=5000, f=0, c=5000),
            dict(e="000000002", d="2023-01", g=999, f=0, c=999),
            dict(e="000000003", d="2023-01", g=999, f=0, c=999, r=2000, adjustment={"add": 1}),
        ]
        records = nonprofits.rank("example", {"returns": rows})
        self.assertEqual([(r["e"], r["c"]) for r in records], [("000000003", 1000)])

    def test_nonprofit_cards_link_to_current_returns(self):
        registry = self.sources["r"]
        sections = self.sources["c"]
        for city in self.ids:
            if city == "new-york":
                continue
            for key, section in (sections["_"] | sections[city]).items():
                if key.startswith("nonprofits."):
                    with self.subTest(city=city, key=key):
                        refs = [x[0] if isinstance(x, list) else x for x in section[0]]
                        self.assertTrue(
                            any(
                                "https://projects.propublica.org/nonprofits/" in registry[i]
                                for i in refs
                            )
                        )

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


class Map(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.settings = read("settings")
        cls.map = places.build(cls.settings)

    def test_every_city_is_on_the_map_in_the_page_order(self):
        self.assertEqual(list(self.map["cities"]), list(self.settings))
        self.assertEqual(self.map["tower"], places.TOWER)

    def test_every_tower_stands_on_land(self):
        half = self.map["tower"] / 2
        for city, (x, y) in self.map["cities"].items():
            with self.subTest(city=city):
                rings = (
                    self.map["islands"]
                    if self.settings[city].get("inset")
                    else [self.map["outline"]]
                )
                self.assertTrue(
                    any(
                        all(
                            places.on_land(ring, x + u * half, y + v * half)
                            for u in (-1, 0, 1)
                            for v in (-1, 0, 1)
                        )
                        for ring in rings
                    )
                )

    def test_spacing_and_direction(self):
        parts, _ = places.map_parts(read("map"), self.settings)
        starts = {
            city: parts[config.get("inset")][1](config["location"])
            for city, config in self.settings.items()
        }
        # Check the whole connected group, including cities joined by a third.
        groups = {city: {city} for city in starts}
        for a, b in combinations(starts, 2):
            if places.near(starts[a], starts[b], places.NEIGHBOR / 100):
                group = groups[a] | groups[b]
                for city in group:
                    groups[city] = group
        for a, b in combinations(starts, 2):
            with self.subTest(first=a, second=b):
                x, y = self.map["cities"][a]
                u, v = self.map["cities"][b]
                self.assertGreaterEqual(round(max(abs(x - u), abs(y - v)), 2), places.CLEAR)
                if b in groups[a]:
                    east, north = places.direction(self.settings[a], self.settings[b])
                    if 111 * abs(east) >= 5 or 2 * abs(east) > abs(north):
                        self.assertGreater(east * (x - u), 0)
                    if 111 * abs(north) >= 5 or 2 * abs(north) > abs(east):
                        self.assertGreater(north * (y - v), 0)

        cities = self.map["cities"]
        for city in ["newark", "jersey-city"]:
            if city in cities:
                self.assertGreaterEqual(cities["new-york"][0] - cities[city][0], 0.25)
        for city in ["new-york", "los-angeles", "chicago"]:
            self.assertLess(math.dist(starts[city], cities[city]), 0.40)

    def test_cities_stay_near_where_they_are(self):
        parts, _ = places.map_parts(read("map"), self.settings)
        for city, config in self.settings.items():
            with self.subTest(city=city):
                _, project = parts[config.get("inset")]
                moved = math.dist(project(config["location"]), self.map["cities"][city])
                self.assertLess(moved, 0.9)

    def test_insets_use_separate_land_southwest_of_the_mainland(self):
        settings = {
            "anchorage": {"inset": "alaska", "location": [-149.90, 61.22]},
            "honolulu": {"inset": "hawaii", "location": [-157.86, 21.31]},
        }
        model = places.build(settings)
        for city, (x, y) in model["cities"].items():
            with self.subTest(city=city):
                self.assertFalse(places.on_land(model["outline"], x, y))
                self.assertLess(x, -8)
                self.assertLess(y, -6)
                self.assertEqual(sum(places.on_land(ring, x, y) for ring in model["islands"]), 1)
        self.assertLess(model["cities"]["anchorage"][0], model["cities"]["honolulu"][0])

    def test_bad_locations_name_the_city(self):
        for config in (
            {},
            {"location": [-110, 27]},
            {"location": [-149.90, 61.22]},
            {"location": [-157.86, 21.31], "inset": "alaska"},
            {"location": [-157.86, 21.31], "inset": "unknown"},
        ):
            with self.subTest(config=config), self.assertRaisesRegex(ValueError, "seattle"):
                places.build({"seattle": config})

    def test_the_build_gives_the_same_map_each_time(self):
        self.assertEqual(places.build(self.settings), self.map)

    def test_every_outline_is_a_closed_shape(self):
        for ring in [self.map["outline"], *self.map["islands"]]:
            self.assertGreater(len(ring), 2)


class MissingTopics(unittest.TestCase):
    def test_excluded_homeless_area_leaves_no_comparable_figures(self):
        settings = read("settings")
        self.assertTrue(settings["corpus-christi"]["omitHomelessness"])
        cities = {}
        build.homelessness.build(settings, cities)
        record = cities["homeless"]["corpus-christi"]
        self.assertEqual(record["rows"], [])
        self.assertIsNone(record["pop"])
        details = cities["hmore"]["corpus-christi"]
        for series in details.values():
            for values in series.values() if isinstance(series, dict) else [series]:
                self.assertTrue(all(value is None for value in values))
        self.assertTrue(read("notes")["corpus-christi"]["homelessness"]["text"])

    def test_jail_without_counts_needs_no_population(self):
        jail = build.jail.jail_record("example", {"place": "Example", "counts": {}}, {}, [])
        self.assertEqual(jail["day"], [])
        for key in ("pop", "rate", "fed", "src", "per"):
            self.assertEqual(jail[key], [None] * JAIL_YEARS)

    def test_missing_jail_gets_a_plain_note(self):
        record = build.jail.jail_record("example", {"place": "Example", "counts": {}}, {}, [])
        cities = {"jail": {"example": record}}
        build.notes.build({**read("settings"), "example": {}}, cities)
        self.assertEqual(
            cities["notes"]["example"]["jail"]["text"], "No jail figures are available."
        )

    def test_school_figures_without_a_local_district(self):
        cities = {}
        build.schools.build(read("settings"), cities)
        if "honolulu" not in cities["schools"]:
            self.skipTest("Honolulu is outside this dataset")
        statewide = cities["schools"]["honolulu"]
        self.assertIsNone(statewide["pupils"])
        self.assertIsNone(statewide["pupilsYear"])
        self.assertFalse(any(statewide["poverty"]))
        self.assertIsNone(cities["schools"]["new-orleans"]["pupils"])
        self.assertTrue(any(cities["schools"]["new-orleans"]["poverty"]))


class SharedSeries(unittest.TestCase):
    def test_district_and_agency_owners(self):
        settings = read("settings")
        if "henderson" not in settings:
            self.skipTest("Henderson is outside this dataset")
        settings["henderson"].update(shareSchools="las-vegas", shareTransit="las-vegas")
        settings["aurora"]["shareTransit"] = "denver"
        cities = {}
        build.costs.build(settings, read("staff"), cities)
        build.schools.build(settings, cities)
        self.assertEqual(cities["sharedSchools"]["henderson"], "las-vegas")
        self.assertEqual(cities["schools"]["henderson"], cities["schools"]["las-vegas"])
        self.assertIsNotNone(cities["schools"]["henderson"]["test"])
        self.assertNotIn("henderson", cities["tests"]["same"])
        for city, peers in cities["tests"]["same"].items():
            self.assertNotIn(city, peers)
            self.assertEqual(len(peers), len(set(peers)))
        for ties in cities["tests"]["same"].values():
            self.assertNotIn("henderson", ties)
        for city, owner in [("aurora", "denver"), ("henderson", "las-vegas")]:
            self.assertEqual(cities["sharedTransit"][city], owner)
            for price in cities["prices"]:
                if price["k"] in ("bus", "rail", "hour", "para"):
                    self.assertEqual(price["v"][city], price["v"][owner])

    def test_an_owner_must_have_its_own_series(self):
        settings = read("settings")
        settings["denver"]["shareTransit"] = "denver"
        with self.assertRaisesRegex(ValueError, "shareTransit"):
            build.costs.build(settings, read("staff"), {})


class SeriesLengths(BuiltData):
    def assertLengths(self, label, series, length):
        self.assertEqual(len(series), length, f"{label}: {len(series)} values, expected {length}")

    def test_missing_fire_spending_keeps_firefighter_pay(self):
        fire = self.cities["money"]["toledo"]["v"]["fire"]
        pay = next(row for row in self.cities["prices"] if row["k"] == "fire")
        for year in range(2021, 2025):
            self.assertIsNone(fire[year - 2006])
            self.assertGreater(pay["v"]["toledo"][year - pay["y0"]], 0)

    def test_money(self):
        for city, money in self.cities["money"].items():
            self.assertLengths(f"money.{city}.pop", money["pop"], MONEY_YEARS)
            self.assertLengths(f"money.{city}.debt", money["debt"], MONEY_YEARS)
            for group in ("v", "rev"):
                for item, series in money[group].items():
                    self.assertLengths(f"money.{city}.{group}.{item}", series, MONEY_YEARS)
            self.assertEqual(money["y0"], 2006, f"money.{city}.y0")

    def test_crime_changes_have_one_offense_year_and_reason(self):
        for city, config in read("settings").items():
            self.assertEqual(self.cities["crime"][city].get("omitChange"), config.get("omitChange"))
        rule = self.cities["crime"]["madison"]["omitChange"][0]
        build.crime.check_changes("madison", [rule, {**rule, "since": 2019}])
        for bad in [
            rule,
            {**rule, "since": 2023},
            {**rule, "offense": ""},
            {**rule, "reason": " "},
        ]:
            with self.assertRaisesRegex(ValueError, "madison"):
                build.crime.check_changes("madison", [rule, bad])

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

    def test_optional_crime_rows_have_a_first_year(self):
        for city, crime in self.cities["crime"].items():
            if "rape" in crime:
                self.assertTrue(any(count is not None for count in crime["rape"]), city)

    def test_verified_outside_counts_in_2021(self):
        outside = {
            city: count
            for city, record in self.cities["homeless"].items()
            for year, _, count in record["rows"]
            if year == 2021 and count is not None
        }
        self.assertEqual(outside, {"boise": 73, "richmond": 98, "cape-coral": 217})
        for record in self.cities["hmore"].values():
            for series in record["groups"].values():
                self.assertIsNone(series[2021 - 2007])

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

    def test_source_addresses_are_unique(self):
        addresses = [row[2] for row in self.sources["r"]]
        self.assertEqual(len(addresses), len(set(addresses)))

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
