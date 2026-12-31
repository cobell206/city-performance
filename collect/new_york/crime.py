"""Build crime.json from NYPD grouped complaints, arrests, shootings and dispatch calls."""

from collections import Counter

from collect.common import OUTPUT, RAW, read_json, write_json

YEARS = range(2006, 2027)
CALL_YEARS = range(2018, 2027)
MAJOR = [
    ("Murder", "MURDER & NON-NEGL. MANSLAUGHTER"),
    ("Rape", "RAPE"),
    ("Robbery", "ROBBERY"),
    ("Felony assault", "FELONY ASSAULT"),
    ("Burglary", "BURGLARY"),
    ("Grand larceny", "GRAND LARCENY"),
    ("Car theft", "GRAND LARCENY OF MOTOR VEHICLE"),
]
ARRESTS = [
    ("Felony assault", "FELONY ASSAULT"),
    ("Robbery", "ROBBERY"),
    ("Burglary", "BURGLARY"),
    ("Petty theft", "PETIT LARCENY"),
]
INCLUDED = (
    "RAPE",
    "SODOMY",
    "SEXUAL",
    "AGGRAVATED SEXUAL",
    "COURSE OF SEXUAL",
    "FAC. SEXUAL",
    "INCEST",
)
EXCLUDED = ("CHILD, ENDANGERING", "OBSCEN", "STALKING", "ABORTION", "SEX CRIMES")
CALL_TYPES = {
    "ASSAULT": "Assaults",
    "LARCENY": "Thefts",
    "BURGLARY": "Burglaries",
    "ROBBERY": "Robberies",
}


def records(name):
    return read_json(RAW / "crime" / f"{name}.json")


def count(row):
    return int(float(row["n"]))


def offenses(kind):
    totals = Counter()
    for row in records(f"{kind}_js") + records(f"{kind}_ytd"):
        year = int(row["y"])
        if year not in YEARS or int(row.get("m", 1)) > 9:
            raise ValueError(f"Unexpected period in {kind}")
        totals[year, row.get("ofns_desc")] += count(row)
    return totals


def sexual_assaults(complaints):
    # The September 2024 change in the rape definition moved sodomy into that category.
    totals = Counter()
    rape = Counter()
    for row in records("sex_js") + records("sex_detail_2026"):
        description = row.get("pd_desc") or "SEX CRIMES"
        if description.startswith(INCLUDED) == description.startswith(EXCLUDED):
            raise ValueError(description)
        if int(row.get("m", 1)) > 9:
            raise ValueError("Expected January through September")
        if description.startswith(INCLUDED):
            year = int(row["y"])
            totals[year] += count(row)
            if row["ofns_desc"] == "RAPE":
                rape[year] += count(row)
    if any(rape[year] != complaints[year, "RAPE"] for year in YEARS):
        raise ValueError("Rape totals disagree")
    return [totals[year] for year in YEARS]


def calls():
    series = {label: [] for label in ["Shots fired", *CALL_TYPES.values()]}
    for year in CALL_YEARS:
        totals = Counter()
        for row in records(f"calls_{year}"):
            description = row["typ_desc"]
            if "SHOTS FIRED" in description:
                label = "Shots fired"
            else:
                label = next(v for k, v in CALL_TYPES.items() if description.startswith(k))
            totals[label] += count(row)
        for label, values in series.items():
            if totals[label] <= 1000:
                raise ValueError(f"Check {label} in {year}")
            values.append(totals[label])
    return list(series.items())


def build():
    complaints = offenses("complaints")
    arrests = offenses("arrests")
    monthly = Counter()
    for row in records("complaints_2025m"):
        if int(row["m"]) <= 9:
            monthly[row.get("ofns_desc")] += count(row)
    if any(monthly[key] != complaints[2025, key] for _, key in MAJOR):
        raise ValueError("2025 monthly and annual complaint totals disagree")

    shootings = Counter()
    for row in records("shoot_ytd"):
        if int(row["m"]) <= 9:
            shootings[int(row["y"])] += count(row)
    rows = [[label, [complaints[year, key] for year in YEARS]] for label, key in MAJOR]
    rows.insert(1, ["Shootings", [shootings[year] for year in YEARS]])
    rows.insert(3, ["All sexual assault", sexual_assaults(complaints)])

    ratios = []
    for label, key in ARRESTS:
        values = []
        for year in YEARS:
            # Police changed the coding of petty theft arrests in October 2013.
            if key == "PETIT LARCENY" and year < 2014:
                values.append(None)
            else:
                values.append(round(arrests[year, key] / complaints[year, key] * 100, 2))
        ratios.append([label, values])
    if any(value <= 0 for _, values in rows + ratios for value in values if value is not None):
        raise ValueError("Missing counts or arrest ratios")
    return dict(y=list(YEARS), rows=rows, arr=ratios, cy=list(CALL_YEARS), calls=calls())


if __name__ == "__main__":
    write_json(OUTPUT / "crime.json", build())
