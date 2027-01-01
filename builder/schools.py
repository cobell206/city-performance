"""Combine district statistics and NAEP scores into school comparisons."""

from builder.inputs import by_city, check_length, omitted, read, require, shared_series

YEARS = [2003, 2005, 2007, 2009, 2011, 2013, 2015, 2017, 2019, 2022, 2024]
SUBJECTS = ("math4", "math8", "read4", "read8")


def average(row, key):
    values = [row.get(subject, {}).get(key) for subject in SUBJECTS]
    return None if None in values else round(sum(values) / len(values), 1)


def scores(data, start=0):
    rows = [data["scores"].get(str(year), {}) if year >= start else {} for year in YEARS]
    result = {
        "avg": [round(row["avg"], 2) if row.get("avg") is not None else None for row in rows],
        "se": [row.get("se") for row in rows],
        "basic": [average(row, "basic") for row in rows],
        "prof": [average(row, "proficient") for row in rows],
        "poor": average(data["income2024"], "disadvantaged"),
        "notpoor": average(data["income2024"], "not"),
    }
    for subject in SUBJECTS:
        for key, suffix in (("score", ""), ("se", "se")):
            values = [row.get(subject, {}).get(key) for row in rows]
            result[subject + suffix] = [
                round(value, 2) if value is not None else None for value in values
            ]
    return result


def comparisons(settings, pairs, owners):
    same = {}
    for left, right, significant in pairs:
        require(
            left in settings and right in settings, f"naep.json: unknown district {left} or {right}"
        )
        left, right = owners.get(left, left), owners.get(right, right)
        if left != right and not significant and right not in same.get(left, []):
            same.setdefault(left, []).append(right)
            same.setdefault(right, []).append(left)
    return same


def build(settings, cities):
    owners = shared_series(settings, "shareSchools")
    districts = by_city("schools", settings)
    tests = read("naep")
    results = tests["districts"]
    cities["tests"] = {
        "years": YEARS,
        "national": scores(results["_national"]),
        "large": scores(results["_large_city"]),
        "same": comparisons(settings, tests["pairs2024"], owners),
    }
    cities["schools"] = {}
    for city, config in settings.items():
        if city in owners:
            continue
        record = districts[city]
        poverty = check_length(record["poverty"], 13, f"schools.json: {city} poverty")
        missing_poverty = omitted(config, "poverty")
        teachers = record["teachers"]
        missing_staff = teachers["year"] in omitted(config, "pupils")
        cities["schools"][city] = {
            "district": config["district"],
            "test": scores(results[city], config.get("testStart", 0)) if city in results else None,
            "poverty": [
                None
                if year < config.get("povertyStart", 0) or year in missing_poverty
                else value and round(value, 1)
                for year, value in enumerate(poverty, 2013)
            ],
            "price": round(record["price2024"], 1),
            "pupils": None if missing_staff else teachers["pupils_per_teacher"],
            "pupilsYear": None if missing_staff else teachers["year"],
        }
    for city, owner in owners.items():
        cities["schools"][city] = cities["schools"][owner]
