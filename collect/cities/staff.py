"""Convert Census public employment and March payroll unit files into staff.json."""

import os
from pathlib import Path

from collect.common import DATA, RAW, read_json, write_json

INPUT = RAW / "cities"
OUTPUT = Path(os.environ.get("OUTPUT_DIR", DATA))

FUNCTIONS = {
    "000": "all",
    "062": "police_sworn",
    "162": "police_civilian",
    "024": "fire_firefighters",
    "124": "fire_other",
    "061": "parks",
    "044": "streets",
    "080": "sewerage",
    "081": "solid_waste",
    "091": "water",
    "092": "electric",
    "094": "transit",
    "052": "libraries",
    "005": "corrections",
    "023": "finance_admin",
    "025": "judicial_legal",
    "032": "health",
    "040": "hospitals",
    "079": "welfare",
    "050": "housing",
    "001": "airports",
    "012": "schools_instructional",
    "112": "schools_other",
}
ANNUAL = {"all", "police_sworn", "fire_firefighters"}
YEARS = range(2017, 2026)


def read_payroll(year, units):
    records = {}
    with (INPUT / f"aspep/{year}_empst.txt").open(encoding="latin1") as source:
        for line in source:
            unit, code = line[:14], line[17:20]
            if unit not in units or code not in FUNCTIONS or len(line) < 72:
                continue
            try:
                employees = int(line[20:30])
                payroll = int(line[32:44])
            except ValueError:
                continue
            records[unit, FUNCTIONS[code]] = employees, payroll, line[31] + line[45]
    return records


def annual_pay(record, year, job, config):
    employees, payroll, flags = record
    excluded = config.get("blank_pay", {})
    if year in excluded.get("*", []) or year in excluded.get(job, []):
        return None
    if not employees or not payroll or flags[1] in config.get("blank_flags", ""):
        return None
    return round(12 * payroll / employees)


def city_staff(config, records, estimated):
    result = {}
    for job in FUNCTIONS.values():
        key = config["unit"], job
        history = {year: records[year].get(key, (0, 0, "")) for year in YEARS}
        # Annual price series need a row even where the city has no such payroll.
        # The worker table separately applies the minimum staff count.
        if job not in ANNUAL and history[2025][0] < 20:
            continue
        if estimated and job not in ANNUAL:
            continue
        if estimated and job == "all":
            result["flag2025"] = history[2025][2]
        pay_years = YEARS if job in ANNUAL else (2017, 2025)
        result[job] = {
            "employees": [history[y][0] or None for y in (2017, 2025)],
            "pay": [annual_pay(history[y], y, job, config) for y in pay_years],
        }
    return result


def main():
    settings = read_json(DATA / "collect/staff_settings.json")
    units = {config["unit"] for config in settings.values()}
    records = {year: read_payroll(year, units) for year in YEARS}
    page = read_json(DATA / "settings.json")
    result = {
        city: city_staff(config, records, page[city].get("estimatedStaff"))
        for city, config in settings.items()
    }
    write_json(OUTPUT / "staff.json", result)


if __name__ == "__main__":
    main()
