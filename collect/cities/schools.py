"""Combine Census SAIPE, BEA metro prices and NCES district staffing in schools.json."""

import csv
import os
import re
from pathlib import Path

from collect.common import DATA, RAW, read_json, write_json

INPUT = RAW / "cities"
OUTPUT = Path(os.environ.get("OUTPUT_DIR", DATA))

YEARS = range(2013, 2026)
DISTRICT = re.compile(r"(\d\d) (\d{5}) .*?\s+\d+\s+(\d+)\s+(\d+)\s+sd\d\d")


def poverty_counts():
    counts = {}
    for path in sorted((INPUT / "saipe").glob("sd??-??.txt")):
        year = 2000 + int(path.name[2:4])
        if year not in YEARS:
            continue
        with path.open(encoding="latin1") as source:
            for line in source:
                match = DISTRICT.match(line)
                if match:
                    state, district, children, poor = match.groups()
                    counts[year, state + district] = int(children), int(poor)
    return counts


def poverty(config, counts):
    values = []
    for year in YEARS:
        rows = [counts.get((year, district)) for district in config["ids"]]
        if year < config.get("start", 2013) or not all(rows):
            values.append(None)
            continue
        children = sum(row[0] for row in rows)
        poor = sum(row[1] for row in rows)
        values.append(round(100 * poor / children, 2) if children else None)
    return values


def prices():
    with (INPUT / "bea_rpp/MARPP_MSA_2008_2025.csv").open(encoding="latin1") as source:
        return {
            row[0].strip().strip('"'): float(row[-2])
            for row in csv.reader(source)
            if len(row) > 20 and row[4].strip() == "1"
        }


def directory_rows(city, ids, year):
    directory = INPUT / "schools_ccd"
    if city == "new-york":
        rows = read_json(directory / f"dir{year}_ny.json")["results"]
        return [r for r in rows if r["lea_name"].startswith("NEW YORK CITY GEOGRAPHIC")]
    return [
        row
        for district in ids
        for row in read_json(directory / f"dir{year}_{district}.json")["results"]
    ]


def teachers(city, config):
    if "directory" in config:
        row = config["directory"]
        ratio = row["enrollment"] / row["teachers_fte"]
        return {"year": row["year"], "pupils_per_teacher": round(ratio, 2)}
    for year in (2024, 2023):
        rows = directory_rows(city, config["ids"], year)
        enrollment = sum(r["enrollment"] or 0 for r in rows)
        staff = sum(r["teachers_total_fte"] or 0 for r in rows)
        if staff > 0 and enrollment > 0:
            return {"year": year, "pupils_per_teacher": round(enrollment / staff, 2)}
    raise ValueError(f"Missing teacher counts for {city}")


def main():
    settings = read_json(DATA / "collect/schools_settings.json")
    counts = poverty_counts()
    metro_prices = prices()
    result = {
        city: {
            "poverty": poverty(config, counts),
            "price2024": metro_prices[config["msa"]],
            "teachers": teachers(city, config),
        }
        for city, config in settings.items()
    }
    write_json(OUTPUT / "schools.json", result)


if __name__ == "__main__":
    main()
