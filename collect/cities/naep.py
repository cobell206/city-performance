"""Reduce NAEP Data Service responses to district scores and 2024 comparisons in naep.json."""

import itertools
import math
import os
from pathlib import Path

from collect.common import DATA, RAW, read_json, write_json

INPUT = RAW / "cities"
OUTPUT = Path(os.environ.get("OUTPUT_DIR", DATA))

LEVELS = {"ALC:AB": "basic", "ALC:AP": "proficient"}
SUBJECTS = {"MAT": "math", "RED": "read"}
TESTS = ("math4", "math8", "read4", "read8")


def responses(codes):
    for path in sorted((INPUT / "naep").glob("????????????.json")):
        for row in read_json(path)["result"] or []:
            if row["jurisdiction"] in codes and row["value"] not in (None, 999):
                yield row


def district_scores(rows, start):
    scores = {}
    income = {}
    for row in rows:
        year = str(row["year"])
        if int(year) < start:
            continue
        test = SUBJECTS[row["subject"]] + str(row["grade"])
        stat = row["stattype"]
        value = row["value"]
        if row["variable"] == "TOTAL":
            result = scores.setdefault(year, {}).setdefault(test, {})
            if stat == "MN:MN":
                result["score"] = round(value, 2)
                result["se"] = round(row["stdError"], 2)
            elif stat in LEVELS:
                result[LEVELS[stat]] = round(value, 1)
        elif row["variable"] == "ECONDIS" and year == "2024" and stat == "MN:MN":
            group = {"1": "disadvantaged", "2": "not"}.get(str(row["varValue"]))
            if group:
                income.setdefault(test, {})[group] = round(value, 2)
    for tests in scores.values():
        if all(key in tests for key in TESTS):
            tests["avg"] = round(sum(tests[key]["score"] for key in TESTS) / 4, 2)
            # The four estimates are treated as independent.
            variance = sum(tests[key]["se"] ** 2 for key in TESTS)
            tests["se"] = round(math.sqrt(variance) / 4, 2)
    return {"scores": scores, "income2024": income}


def comparisons(districts, cities):
    scores = {
        city: data["scores"]["2024"]
        for city, data in districts.items()
        if not city.startswith("_") and "2024" in data["scores"]
    }
    # Each extension kept the existing decisions and used the earlier rounded
    # probabilities when computing the joint false discovery rate.
    results = []
    previous = []
    earlier = []
    sizes = [12, 15, 20, 22, 23]
    # Later batches add ten cities at a time. Only participating districts
    # enter the cutoff, and an earlier batch's decisions stay fixed.
    count = 0
    for index, city in enumerate(cities, 1):
        count += city in scores
        if index % 10 == 0 and count > sizes[-1]:
            sizes.append(count)
    if len(scores) > sizes[-1]:
        sizes.append(len(scores))
    for size in sizes:
        names = list(scores)[:size]
        new = []
        for first, second in itertools.combinations(names, 2):
            if second in earlier:
                continue
            a, b = scores[first], scores[second]
            z = (a["avg"] - b["avg"]) / math.hypot(a["se"], b["se"])
            probability = math.erfc(abs(z) / math.sqrt(2))
            new.append((first, second, probability))
        ordered = sorted(previous + [p for _, _, p in new])
        cutoff = max(
            (p for i, p in enumerate(ordered, 1) if p <= 0.05 * i / len(ordered)),
            default=-1,
        )
        results.extend([a, b, p <= cutoff] for a, b, p in new)
        previous.extend(round(p, 5) for _, _, p in new)
        earlier = names
    return results


def main():
    settings = read_json(DATA / "collect/naep_settings.json")
    records = {code: [] for code in settings.values()}
    for row in responses(records):
        records[row["jurisdiction"]].append(row)
    page = read_json(DATA / "settings.json")
    districts = {
        city: district_scores(records[code], page.get(city, {}).get("testStart", 2003))
        for city, code in settings.items()
    }
    result = {"districts": districts, "pairs2024": comparisons(districts, page)}
    write_json(OUTPUT / "naep.json", result)


if __name__ == "__main__":
    main()
