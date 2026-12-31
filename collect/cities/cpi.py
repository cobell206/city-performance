"""Read BLS U.S. city average CPI-U responses into monthly arrays in cpi.json."""

import os
from pathlib import Path

from collect.common import DATA, RAW, read_json, write_json

INPUT = RAW / "cities"
OUTPUT = Path(os.environ.get("OUTPUT_DIR", DATA))


def main():
    months = {str(year): [None] * 12 for year in range(2013, 2026)}
    for path in sorted(INPUT.glob("cpi_us_*.json")):
        for series in read_json(path)["Results"]["series"]:
            if series["seriesID"] != "CUUR0000SA0":
                continue
            for row in series["data"]:
                year = row["year"]
                month = int(row["period"][1:])
                if year in months and month <= 12 and row["value"] not in ("", "-"):
                    months[year][month - 1] = float(row["value"])
    write_json(OUTPUT / "cpi.json", months)


if __name__ == "__main__":
    main()
