"""Convert the court model's judge table to judges.json, using Node or a saved table."""

import argparse
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from collect.common import OUTPUT, RAW, write_json

BOROUGHS = {
    "Kings": "Brooklyn",
    "New York": "Manhattan",
    "Richmond": "Staten Island",
    "Queens": "Queens",
    "Bronx": "Bronx",
}


def parse_row(line):
    name, counties, years, *statistics = line.split("|")
    parts = [part.strip() for part in name.split(",")]
    last, first = parts[0], parts[-1]
    suffix = parts[1] if len(parts) == 3 else ""
    match = re.fullmatch(r"(.+?) (Jr\.|III)", last)
    if match:
        last, suffix = match.groups()
    full_name = " ".join(part for part in (first, last, suffix) if part)
    boroughs = [BOROUGHS[re.sub(r"\d+$", "", county)] for county in counties.split("/")]
    rates = [[float(value) for value in series.split(",")] for series in statistics]
    if len(rates) != 4 or any(len(series) != 4 for series in rates):
        raise ValueError(f"Invalid statistics for {name}")
    return [full_name, last, boroughs, *map(int, years.split("-")), *rates]


def read_table(path):
    header, *lines = path.read_text(encoding="utf-8").strip().splitlines()
    rows = [parse_row(line) for line in lines]
    if "judges=185" not in header or len(rows) != 185 or len({r[0] for r in rows}) != 185:
        raise ValueError("Expected 185 distinct judges")
    return rows


def build():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--table", type=Path, help="Use a previously generated judges.txt")
    args = parser.parse_args()
    if args.table:
        return read_table(args.table)
    with TemporaryDirectory() as directory:
        table = Path(directory) / "judges.txt"
        model = Path(__file__).with_name("judges_model.mjs")
        subprocess.run(["node", "--max-old-space-size=8000", model, RAW, table], check=True)
        return read_table(table)


if __name__ == "__main__":
    write_json(OUTPUT / "judges.json", build())
