"""Read the DCJS pretrial ZIP once to produce open.json and release.json for NYC."""

import csv
import io
import re
from collections import defaultdict
from zipfile import ZipFile

from collect.common import OUTPUT, RAW, write_json

YEARS = range(2019, 2026)
OFFENSES = [
    "Murder",
    "Attempted murder",
    "Sex crimes",
    "Robbery",
    "Felony assault",
    "Misdemeanor assault",
    "Burglary",
    "Grand larceny",
    "Petty theft",
]
OUTCOMES = {
    "ROR": 1,
    "NMR/RUS": 2,
    "BailPaid @arraign": 3,
    "BailPaid w/in 1-5days": 3,
    "BailNotPaid w/in 5days": 4,
    "Remanded": 4,
}
# DCJS Table 12 gives releases, any rearrest and violent felony rearrests.
TABLE_12 = {
    2019: (95356, 18375, 2868),
    2020: (63525, 13957, 3399),
    2021: (77404, 16332, 3543),
    2022: (89425, 21717, 4707),
    2023: (102021, 24077, 4970),
    2024: (115469, 28503, 5074),
    2025: (128365, 35268, 5954),
}


def offense(charge, attempt):
    match = re.match(r"PL (\d+)\.(\d+)", charge)
    if not match:
        return None
    article, section = match.groups()
    if article == "125" and section in ("25", "26", "27"):
        return "Attempted murder" if attempt == "Attempted" else "Murder"
    if article == "130":
        return "Sex crimes"
    if article == "160":
        return "Robbery"
    if article == "120":
        if section == "00":
            return "Misdemeanor assault"
        if "01" <= section <= "12":
            return "Felony assault"
    if article == "140" and section in ("20", "25", "30"):
        return "Burglary"
    if article == "155":
        return "Petty theft" if section == "25" else "Grand larceny"

    return None


def count_open(row, totals):
    if row["arr_region"] != "NYC" or row["larg_court_type"] != "NYC Criminal Court":
        return
    year = row["larg_yr"]
    if not year.isdigit() or int(year) not in YEARS:
        return
    label = offense(row["arr_charge"], row["arr_attempt"])
    if label:
        counts = totals[label][int(year) - YEARS.start]
        counts[0] += 1
        counts[1] += "Yes" in (row["pend_vfo"], row["pend_nonvfo"], row["pend_misd"])


def group(row):
    # Each dimension runs from none or misdemeanor to violent felony.
    pending = int("Yes" in (row["pend_nonvfo"], row["pend_misd"]))
    if row["pend_vfo"] == "Yes":
        pending = 2
    charge = int("Felony" in row["larg_class"])
    if row["larg_vfo"] != "Not VFO":
        charge = 2
    prior = int(row["pmisd_cnt"] != "0")
    if (row["pvfo_cnt"], row["pnonvfo_cnt"]) != ("0", "0"):
        prior = 2
    return int(row["larg_yr"]), pending, charge, prior


def count_release(row, totals):
    if "NYC Criminal" not in row["larg_court_type"]:
        return
    counts = totals[group(row)]
    counts[0] += 1
    outcome = OUTCOMES.get(row["larg_rel_outcome"])
    if outcome is None:
        return
    counts[outcome] += 1
    if outcome < 4:
        violent = row["rearr_vfo_180"] == "Yes"
        felony = violent or row["rearr_nonvfo_180"] == "Yes"
        counts[5] += felony or row["rearr_misd_180"] == "Yes"
        counts[6] += felony
        counts[7] += violent


def validate(rows):
    for year, expected in TABLE_12.items():
        cases = [row for row in rows if row[0] == year]
        releases = sum(sum(row[5:8]) for row in cases)
        rearrests = sum(row[9] for row in cases)
        violent = sum(row[11] for row in cases)
        if (releases, rearrests, violent) != expected:
            raise ValueError(f"DCJS Table 12 mismatch in {year}")
    pending = [row for row in rows if row[0] == 2025 and row[1]]
    if sum(row[9] for row in pending) != 20419 or sum(row[4] for row in pending) != 62556:
        raise ValueError("2025 open-case totals disagree")


def build():
    opened = {label: [[0, 0] for _ in YEARS] for label in OFFENSES}
    releases = defaultdict(lambda: [0] * 8)
    with ZipFile(RAW / "pretrial" / "pretrial_2019_2025.zip") as archive:
        for name in archive.namelist():
            if not name.lower().endswith(".csv"):
                continue
            with archive.open(name) as source:
                reader = csv.DictReader(io.TextIOWrapper(source, encoding="utf-8-sig", newline=""))
                for row in reader:
                    count_open(row, opened)
                    count_release(row, releases)
    rows = [[*key, *values] for key, values in sorted(releases.items())]
    validate(rows)
    write_json(OUTPUT / "open.json", opened)
    write_json(OUTPUT / "release.json", rows)


if __name__ == "__main__":
    build()
