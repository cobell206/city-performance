"""Extract FBI monthly offenses and December agency populations into fbi.json."""

import argparse
import json
import os
from pathlib import Path

from collect.common import DATA, RAW, download, read_json, write_json

INPUT = RAW / "cities"
OUTPUT = Path(os.environ.get("OUTPUT_DIR", DATA))

OFFENSES = ("HOM", "ROB", "ASS", "BUR", "LAR", "MVT")
YEARS = range(2006, 2026)


def agency_data(agency, offense, fetch):
    path = INPUT / "fbi" / f"{agency}_{offense}.json"
    if fetch and not path.exists():
        url = (
            f"https://cde.ucr.cjis.gov/LATEST/summarized/agency/{agency}/{offense}"
            "?from=01-2006&to=12-2025"
        )
        with download(url) as response:
            data = json.load(response)
        write_json(path, data)
    return read_json(path)


def city_counts(city, agency, fetch):
    counts = {}
    population = None
    offenses = OFFENSES if city == "new-york" else (*OFFENSES, "RPE")
    for offense in offenses:
        data = agency_data(agency, offense, fetch)
        actuals = data["offenses"]["actuals"]
        monthly = next(values for label, values in actuals.items() if label.endswith("Offenses"))
        years = range(2017, 2026) if offense == "RPE" else YEARS
        counts[offense] = [
            [monthly.get(f"{month:02}-{year}") for month in range(1, 13)] for year in years
        ]
        agencies = data["populations"]["population"]
        series = next(v for k, v in agencies.items() if "Police" in k or "Sheriff" in k)
        december = [series.get(f"12-{year}") for year in YEARS]
        if population is not None and population != december:
            raise ValueError(f"Different populations for {agency} {offense}")
        population = december
    return {"counts": counts, "population": population}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--fetch", action="store_true", help="Download missing agency responses")
    args = parser.parse_args()
    settings = read_json(DATA / "settings.json")
    result = {
        city: city_counts(city, config["fbiAgency"], args.fetch)
        for city, config in settings.items()
    }
    write_json(OUTPUT / "fbi.json", result)


if __name__ == "__main__":
    main()
