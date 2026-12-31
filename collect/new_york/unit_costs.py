"""Build units.json from June MMR indicators, Correction spending and charter payments."""

import re
from collections import defaultdict
from dataclasses import dataclass

from collect.common import OUTPUT, RAW, read_json, write_json

YEARS = range(2017, 2027)


@dataclass(frozen=True)
class Unit:
    key: str
    label: str
    group: str
    population: str
    period: str
    annual_factor: int
    count: str | tuple[str, int]
    price: str | None
    note: str


UNITS = [
    Unit(
        "fam",
        "Families with children in shelter",
        "soc",
        "families a day",
        "per family, per day",
        365,
        "4198",
        "11014",
        "",
    ),
    Unit(
        "sgl",
        "Single adults in shelter",
        "soc",
        "adults a day",
        "per person, per day",
        365,
        "1816",
        "1819",
        "",
    ),
    Unit(
        "adf",
        "Adult families in shelter",
        "soc",
        "families a day",
        "per family, per day",
        365,
        "4199",
        "11013",
        "",
    ),
    Unit(
        "fhe",
        "CityFHEPS rent vouchers",
        "soc",
        "households",
        "per household, per month",
        12,
        "15876",
        "15938",
        "Households are counted at the end of the year, so spending is an estimate.",
    ),
    Unit(
        "csh",
        "Cash assistance",
        "soc",
        "households",
        "per household, per month",
        12,
        ("4167", 1000),
        "16061",
        "Households are counted at the end of the year. State and federal money covers part of it.",
    ),
    Unit(
        "sch",
        "District school students",
        "edu",
        "students",
        "per student, per year",
        1,
        ("15582", 1000),
        "3868",
        "Includes citywide and regional costs. Fiscal 2026 isn’t out yet, and student "
        "counts on this basis start in fiscal 2020.",
    ),
    Unit(
        "chr",
        "Charter school students",
        "edu",
        "students",
        "per student, per year",
        1,
        ("15583", 1000),
        None,
        "This page’s calculation: city payments to charter schools divided by students. "
        "It leaves out space, buses and services the city provides directly, so don’t "
        "compare it with district schools.",
    ),
    Unit(
        "prk",
        "Pre-K",
        "edu",
        "children",
        "per child, per year",
        1,
        "15759",
        "15767",
        "Reported on this basis since fiscal 2023.",
    ),
    Unit(
        "tk3",
        "3-K",
        "edu",
        "children",
        "per child, per year",
        1,
        "15747",
        "15755",
        "Reported on this basis since fiscal 2023.",
    ),
    Unit(
        "ccc",
        "Child care vouchers, centers",
        "edu",
        "children",
        "per child, per year",
        1,
        "10372",
        "10375",
        "",
    ),
    Unit(
        "ccf",
        "Child care vouchers, family care",
        "edu",
        "children",
        "per child, per year",
        1,
        "10373",
        "10376",
        "",
    ),
    Unit(
        "jal",
        "People in jail",
        "saf",
        "people a day",
        "per person, per year",
        1,
        "2381",
        None,
        "This page’s calculation: Correction spending divided by people in custody. "
        "Pensions and most health insurance are paid centrally and aren’t included.",
    ),
    Unit(
        "juv",
        "Youth in detention",
        "saf",
        "young people a day",
        "per person, per day",
        365,
        "2345",
        "2329",
        "",
    ),
    Unit(
        "fer",
        "Staten Island Ferry",
        "env",
        "rides a year",
        "per ride",
        1,
        ("4327", 1000),
        "2953",
        "Rides are free. This is what each one costs the city to run.",
    ),
]


def indicators():
    values = defaultdict(dict)
    for row in read_json(RAW / "mmr_units.json"):
        value = row.get("acceptedvalueytd") or ""
        if row["valuedate"][5:7] == "06" and re.fullmatch(r"[\d.]+", value):
            values[row["id"]][int(row["fiscalyear"])] = float(value)
    return values


def correction_spending():
    spending = {}
    for row in read_json(RAW / "mmr_resources.json"):
        if row["agency"] == "DOC" and row["resource_indicators"].startswith("Expenditures"):
            amount = row["current_fy_projected_actual"].strip("$").replace(",", "")
            spending[int(row["reporting_fiscal_year"])] = float(amount) * 1e6
    return [spending[year] for year in YEARS]


def charter_payments():
    organizations = read_json(OUTPUT / "nonprofits" / "new-york.json")
    payments = [
        values for org in organizations for label, values in org["p"] if label == "Charter schools"
    ]
    return [sum(row[index] for row in payments) * 1000 for index in range(len(YEARS))]


def per_person(spending, counts):
    return [
        round(total / count) if count else None
        for total, count in zip(spending, counts, strict=True)
    ]


def build():
    values = indicators()

    def series(indicator, scale=1):
        annual = values[indicator]
        return [round(annual[year] * scale, 2) if year in annual else None for year in YEARS]

    rows = []
    for unit in UNITS:
        counts = series(unit.count) if isinstance(unit.count, str) else series(*unit.count)
        if unit.key == "chr":
            prices = per_person(charter_payments(), counts)
        elif unit.key == "jal":
            prices = per_person(correction_spending(), counts)
        else:
            prices = series(unit.price)
        rows.append(
            dict(
                k=unit.key,
                n=unit.label,
                g=unit.group,
                who=unit.population,
                per=unit.period,
                f=unit.annual_factor,
                q=counts,
                p=prices,
                note=unit.note,
            )
        )
    return rows


if __name__ == "__main__":
    write_json(OUTPUT / "units.json", build())
