"""Combine Census finance files, population estimates and district boundaries into money.json.

Count the whole city government and the share of each county, school or special district
serving city residents. Allocate by population, using 2020 census blocks for school
overlap. Exclude local transfers to avoid counting the same dollars twice. Convert to
2024 dollars before filling missing returns, then divide by annual city population.
"""

import csv
import io
import os
import re
import zipfile
from collections import defaultdict
from pathlib import Path
from xml.etree.ElementTree import iterparse

from collect.common import DATA, RAW, read_json, write_json

INPUT = RAW / "cities"
OUTPUT = Path(os.environ.get("OUTPUT_DIR", DATA))

COG = INPUT / "cog"
AREAS = COG / "areas"
CONFIG = read_json(DATA / "collect/money_settings.json")
YEARS = range(2006, 2025)
KINDS = ("city", "cnty", "schl", "spec")

STATES = (
    "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO "
    "MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY"
).split()
OLD = {state: f"{index:02d}" for index, state in enumerate(STATES, 1)}
FIPS = dict(
    zip(
        STATES,
        (
            "01 02 04 05 06 08 09 10 11 12 13 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 "
            "30 31 32 33 34 35 36 37 38 39 40 41 42 44 45 46 47 48 49 50 51 53 54 55 56"
        ).split(),
        strict=True,
    )
)

# E covers operations, F construction and G other capital.
FUNCTIONS = {
    "educ_elem_sec": "09 10 11 12",
    "educ_higher": "16 18 19 21",
    "libraries": "52",
    "hospitals": "36 37 38",
    "health": "32",
    "public_welfare": "73 74 75 77 79 85",
    "highways": "44 45",
    "parking": "60",
    "airport": "01",
    "seaport": "87",
    "transit_subsidy": "47",
    "police": "62",
    "fire": "24",
    "corrections": "04 05",
    "inspection": "66",
    "housing_commdevt": "50",
    "parks_recreation": "61",
    "natural_resources": "51 54 55 56 57 58 59",
    "sewers": "80",
    "waste_mgmt": "81",
    "admin_financial": "23",
    "admin_judicial": "25",
    "admin_other": "29",
    "public_buildings": "31",
    "commercial_activ": "03",
    "other_gen_spending": "22 89",
}
CODE = {
    prefix + number: key
    for key, numbers in FUNCTIONS.items()
    for number in numbers.split()
    for prefix in "EFG"
}
CODE.update(
    {
        "I89": "interest_general",
        "J67": "public_welfare",
        "J68": "public_welfare",
        "J85": "other_gen_spending",
        "J19": "assistance_other",
        "T01": "tax_property",
        "T09": "tax_sales_general",
        "T40": "tax_income",
        "T41": "tax_income",
        "T50": "tax_transfer",
        "T51": "tax_transfer",
        "T53": "tax_misc",
        "T99": "tax_misc",
        "44T": "debt_outstanding",
        "49U": "debt_outstanding",
        "64V": "debt_outstanding",
    }
)
CODE.update({f"T{i}": "tax_sales_selectiv" for i in range(10, 20)})
CODE.update({f"T{i}": "tax_licenses" for i in range(20, 30)})
CODE.update({f"A{i:02d}": "charges" for i in range(1, 90)})
CODE.update({f"U{i:02d}": "misc_general_rev" for i in range(1, 100)})


def code(item):
    if item in CODE:
        return CODE[item]
    return {"B": "igr_federal", "C": "igr_state", "D": "igr_local"}.get(item[0])


HISTORICAL_COLUMNS = {
    "educ_elem_sec": "Elem Educ-Direct Exp",
    "educ_higher": "Higher Ed-Direct Exp|Educ-NEC-Direct Expend",
    "libraries": "Libraries-Direct Exp",
    "hospitals": "Total Hospital-Dir Exp",
    "health": "Health-Direct Expend",
    "public_welfare": "Public Welf-Direct Exp",
    "highways": "Total Highways-Dir Exp",
    "parking": "Parking-Direct Expend",
    "airport": "Air Trans-Direct Expend",
    "seaport": "Water Trans-Direct Exp",
    "transit_subsidy": "Transit Sub-Direct Sub",
    "police": "Police Prot-Direct Exp",
    "fire": "Fire Prot-Direct Exp",
    "corrections": "Correct-Direct Exp",
    "inspection": "Prot Insp-Direct Exp",
    "housing_commdevt": "Hous & Com-Direct Exp",
    "parks_recreation": "Parks & Rec-Direct Exp",
    "natural_resources": "Natural Res-Direct Exp",
    "sewers": "Sewerage-Direct Expend",
    "waste_mgmt": "SW Mgmt-Direct Expend",
    "admin_financial": "Fin Admin-Direct Exp",
    "admin_judicial": "Judicial-Direct Expend",
    "admin_other": "Cen Staff-Direct Exp",
    "public_buildings": "Gen Pub Bldg-Total Exp",
    "commercial_activ": "Misc Com Activ-Tot Exp",
    "other_gen_spending": "General NEC-Direct Exp|Emp Sec Adm-Direct Exp",
    "interest_general": "General Debt Interest",
    "tax_property": "Property Tax",
    "tax_sales_general": "Total Gen Sales Tax",
    "tax_sales_selectiv": "Total Select Sales Tax",
    "tax_income": "Total Income Taxes",
    "tax_licenses": "Total License Taxes",
    "tax_transfer": "Death and Gift Tax|Docum and Stock Tr Tax",
    "tax_misc": "Severance Tax|Taxes NEC",
    "igr_federal": "Total Fed IG Revenue",
    "igr_state": "Total State IG Revenue",
    "igr_local": "Tot Local IG Rev",
    "charges": "Total General Charges",
    "misc_general_rev": "Misc General Revenue",
    "debt_outstanding": "Total Debt Outstanding",
    "_gen": "Direct General Expend",
    "_rev": "General Revenue",
    "_int": "Interest Revenue",
    "_priv": "LTD Out-Private Purp",
}
REVISED_FILES = {2017: "2017_revised.zip", 2018: "2018_revised.zip"}

SPENDING = list(FUNCTIONS) + ["interest_general", "assistance_other"]
REVENUE = [
    "tax_property",
    "tax_sales_general",
    "tax_sales_selectiv",
    "tax_income",
    "tax_licenses",
    "tax_transfer",
    "tax_misc",
    "igr_state",
    "igr_federal",
    "charges",
    "misc_general_rev",
]

CATEGORIES = {
    "educ_elem_sec": ["educ_elem_sec"],
    "educ_higher": ["educ_higher"],
    "libraries": ["libraries"],
    "hospitals": ["hospitals"],
    "health": ["health"],
    "public_welfare": ["public_welfare"],
    "police": ["police"],
    "fire": ["fire"],
    "corrections": ["corrections"],
    "inspection": ["inspection"],
    "transportation": ["highways", "parking", "airport", "seaport", "transit_subsidy"],
    "housing_commdevt": ["housing_commdevt"],
    "parks_recreation": ["parks_recreation"],
    "natural_resources": ["natural_resources"],
    "sewers": ["sewers"],
    "waste_mgmt": ["waste_mgmt"],
    "interest_general": ["interest_general"],
    "administration": ["admin_financial", "admin_judicial", "admin_other", "public_buildings"],
    "misc": ["commercial_activ", "other_gen_spending"],
}

FIELDS = SPENDING[:-1] + REVENUE + ["debt_outstanding"]


def crosswalk():
    with zipfile.ZipFile(COG / "PID_to_GID.zip") as archive:
        with io.TextIOWrapper(archive.open("PID_GID_Crosswalk.txt"), "latin1") as source:
            return {line[7:21]: line[:6] for line in source}


def historical(year, ids, states):
    """Join the three parts of each historical return by the nine-digit ID."""
    wanted = {OLD[state]: state for state in states}
    units = {}
    with zipfile.ZipFile(COG / "hist.zip") as archive:
        for part in "abc":
            with io.TextIOWrapper(
                archive.open(f"IndFin{year % 100:02d}{part}.Txt"), "latin1"
            ) as source:
                header = next(csv.reader([source.readline()]))
                index = {name.strip(): i for i, name in enumerate(header)}
                columns = [
                    (key, index[name])
                    for key, names in HISTORICAL_COLUMNS.items()
                    for name in names.split("|")
                    if name in index
                ]
                for line in source:
                    start = line.index('"') + 1
                    old_id = line[start : start + 9]
                    if old_id[:2] not in wanted or old_id[2] == "0":
                        continue
                    row = next(csv.reader([line]))
                    unit = units.setdefault(old_id, {"v": defaultdict(int)})
                    if part == "a":
                        unit["n"] = row[index["Name"]].strip()
                    for key, column in columns:
                        if row[column]:
                            unit["v"][key] += int(row[column])
    for old_id, unit in units.items():
        values = unit["v"]
        if abs(sum(values[k] for k in SPENDING) - values["_gen"]) > 1:
            raise ValueError(f"Spending mismatch for {old_id} in {year}")
        if abs(sum(values[k] for k in REVENUE) + values["igr_local"] - values["_rev"]) > 1:
            raise ValueError(f"Revenue mismatch for {old_id} in {year}")
        unit.update(id=old_id, st=wanted[old_id[:2]])
    return {ids.get(key + "00000", "g" + key): unit for key, unit in units.items()}


def individual(year, ids, states):
    """Read the directory and fixed-width item records, retaining amounts in thousands."""
    with zipfile.ZipFile(COG / REVISED_FILES.get(year, f"{year}.zip")) as archive:
        directory = next(n for n in archive.namelist() if re.search(r"Fin_[GP]ID", n))
        records = next(n for n in archive.namelist() if "FinEstDAT" in n)
        lines = archive.read(records).decode("latin1").splitlines()
        width = 14 if len(lines[0].rstrip()) >= 34 else 12
        state_codes = OLD if width == 14 else FIPS
        wanted = {state_codes[s]: s for s in states}
        units = {}

        def unit_for(line):
            identifier = line[:width]
            if width == 14:
                pid = ids.get(identifier, "g" + identifier[:9])
            else:
                pid = identifier[6:]
            if pid not in units:
                units[pid] = dict(
                    n="?", st=wanted[line[:2]], id=identifier, v=defaultdict(int), raw={}
                )
            return units[pid]

        for line in archive.read(directory).decode("latin1").splitlines():
            if line[:2] in wanted and line[2] != "0":
                unit_for(line)["n"] = line[width : width + 64].strip()
        for line in lines:
            if line[:2] not in wanted or line[2] == "0":
                continue
            unit = unit_for(line)
            item = line[width : width + 3]
            amount = int(line[width + 3 : width + 15])
            unit["raw"][item] = amount
            if item == "U20":
                unit["v"]["_int"] = amount
            if item == "44T":
                unit["v"]["_priv"] = amount
            category = code(item)
            if category:
                unit["v"][category] += amount
    return units


def rings(geometry):
    coordinates = geometry["coordinates"]
    if geometry["type"] == "Polygon":
        return coordinates
    return [ring for polygon in coordinates for ring in polygon]


def bbox(polygons):
    return (
        min(a for r in polygons for a, _ in r),
        min(b for r in polygons for _, b in r),
        max(a for r in polygons for a, _ in r),
        max(b for r in polygons for _, b in r),
    )


def edges(polygons):
    # Index edges by latitude so a block only tests nearby segments.
    bands = {}
    for ring in polygons:
        for (x1, y1), (x2, y2) in zip(ring, ring[1:], strict=False):
            for k in range(int(min(y1, y2) * 200), int(max(y1, y2) * 200) + 1):
                bands.setdefault(k, []).append((x1, y1, x2, y2))
    return bands


def inside(x, y, bands):
    # Count crossings across all rings so holes fall outside the polygon.
    odd = False
    for x1, y1, x2, y2 in bands.get(int(y * 200), ()):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            odd = not odd
    return odd


def features(name):
    return read_json(AREAS / f"{name}.json")["features"]


def school_areas(city, settings):
    place = settings["place"]
    boundary = edges(rings(features(place)[0]["geometry"]))
    blocks = [
        block for block in read_json(AREAS / f"blocks_{place}.json") if inside(*block[1:], boundary)
    ]
    population = sum(n for n, _, _ in blocks)
    districts = {}
    covered = 0
    for layer in settings.get("school_layers", (12, 14, 16)):
        for feature in features(f"districts_{place}_{layer}"):
            polygons = rings(feature["geometry"])
            x0, y0, x1, y1 = bbox(polygons)
            border = edges(polygons)
            count = sum(
                n for n, x, y in blocks if x0 <= x <= x1 and y0 <= y <= y1 and inside(x, y, border)
            )
            if count:
                districts[feature["properties"]["GEOID"]] = count
                if layer in (12, 16):
                    covered += count
    if abs(covered - population) >= 0.002 * population:
        raise ValueError(f"School coverage mismatch in {city}")
    return population, districts


def palomar_share():
    hospital = [edges(rings(f["geometry"])) for f in features("palomar_health")]
    city = edges(rings(features(CONFIG["San Diego"]["place"])[0]["geometry"]))
    blocks = [
        block
        for block in read_json(AREAS / "blocks_palomar.json")
        if any(inside(*block[1:], border) for border in hospital)
    ]
    return sum(n for n, x, y in blocks if inside(x, y, city)) / sum(b[0] for b in blocks)


def school_populations():
    totals = {}
    for path in sorted((INPUT / "saipe").glob("sd21-*.txt")):
        with path.open(encoding="latin1") as source:
            for line in source:
                if line[:2].isdigit() and line[82:90].strip().isdigit():
                    totals[line[:2] + line[3:8]] = int(line[82:90])
    return totals


def population():
    counties, parts, places = {}, {}, {}
    wanted = {v["place"] for v in CONFIG.values()}
    for settings in CONFIG.values():
        for _, area, *_ in settings.get("special", []) + settings.get("colleges", []):
            if area[0] == "except":
                wanted.update(area[2])
            if area[0] == "places":
                wanted.update(area[1])
    files = [
        (COG / "pop/sub-est00int.csv", range(2006, 2010)),
        (COG / "pop/sub-est2020int.csv", range(2010, 2020)),
        (INPUT / "census_b2/sub-est2025.csv", range(2020, 2025)),
    ]
    for path, years in files:
        with path.open(encoding="latin1") as source:
            for row in csv.DictReader(source):
                level = row["SUMLEV"]
                place = row["STATE"] + row["PLACE"]
                county = row["STATE"] + row["COUNTY"]
                if level != "050" and (level not in ("162", "157") or place not in wanted):
                    continue
                for year in years:
                    value = int(row[f"POPESTIMATE{year}"])
                    if level == "050":
                        counties[county, year] = value
                    elif level == "162":
                        places[place, year] = value
                    else:
                        parts[place, county, year] = value
    # Some consolidated governments serve the entire county, beyond the named place.
    for settings in CONFIG.values():
        if county := settings.get("population_county"):
            place = settings["place"]
            for year in YEARS:
                places[place, year] = parts[place, county, year] = counties[county, year]
    return counties, parts, places


def prices():
    months = defaultdict(dict)
    for path in [COG / "cpi_us_2005_2013.json", *sorted(INPUT.glob("cpi_us_*.json"))]:
        for series in read_json(path)["Results"]["series"]:
            if series["seriesID"] == "CUUR0000SA0":
                for row in series["data"]:
                    if row["period"] < "M13" and row["value"] not in ("-", ""):
                        months[int(row["year"])][row["period"]] = float(row["value"])
    means = {year: sum(m.values()) / 12 for year, m in months.items() if len(m) == 12}
    return {year: means[2024] / means[year] for year in YEARS}


def district_ids():
    ids = {}
    for year in (2023, 2024):
        with (INPUT / f"f33/elsec{year % 100}.txt").open(encoding="latin1") as source:
            for row in csv.DictReader(source):
                ids.setdefault(row["NCESID"].strip(), row["PID6"].zfill(6))
    return ids


def district_workbook_row(path, district):
    # The 2022 text file cuts off before New Jersey. Stream the full F-33 workbook.
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    with zipfile.ZipFile(path) as book:
        strings = []
        with book.open("xl/sharedStrings.xml") as source:
            for _, item in iterparse(source):
                if item.tag == ns + "si":
                    strings.append("".join(t.text or "" for t in item.iter(ns + "t")))
                    item.clear()
        with book.open("xl/worksheets/sheet1.xml") as source:
            headers = {}
            for _, row in iterparse(source):
                if row.tag != ns + "row":
                    continue
                cells = {}
                for cell in row:
                    value = cell.findtext(ns + "v")
                    if value is not None:
                        column = cell.get("r").rstrip("0123456789")
                        cells[column] = strings[int(value)] if cell.get("t") == "s" else value
                row.clear()
                if not headers and "NCESID" in cells.values():
                    headers = {name: key for key, name in cells.items()}
                elif headers and cells.get(headers["NCESID"]) == district:
                    return {name: cells.get(key) for name, key in headers.items()}
    raise ValueError(f"{path}: missing school district {district}")


def district_finances(district, year):
    folder = COG if year < 2013 else INPUT / "f33"
    if year == 2022:
        row = district_workbook_row(folder / "elsec22.xlsx", district)
    else:
        with (folder / f"elsec{year % 100:02d}.txt").open(encoding="latin1") as source:
            row = next(r for r in csv.DictReader(source) if r["NCESID"] == district)

    def amount(*codes):
        return sum(int(row.get(key) or 0) for key in codes)

    if amount("YRDATA") != year % 100 or not row["CONUM"].startswith(district[:2]):
        raise ValueError(f"Wrong district return for {district} in {year}")
    if amount("C39", "T02", "T09", "T15", "T40", "T99"):
        raise ValueError(f"Unallocated school revenue for {district} in {year}")
    # Exclude transfers and separate interest. Aid passed through the state
    # counts as state aid, consistent with the government finance survey.
    federal = amount("B10", "B11", "B12", "B13", "B14", "B15")
    return {
        "educ_elem_sec": amount("TOTALEXP") - amount("L12", "M12", "Q11", "I86"),
        "interest_general": amount("I86"),
        "tax_property": amount("T06"),
        "igr_state": amount("TSTREV", "TFEDREV") - amount("C38") - federal,
        "igr_federal": federal,
        "charges": amount("A07", "A08", "A09", "A11", "A13", "A15", "A20", "A40"),
        "misc_general_rev": amount("U11", "U22", "U30", "U50", "U97"),
        "debt_outstanding": amount("_41F", "_66V"),
    }


def governments(city, settings, metadata, district_map, school_counts):
    state = settings["state"]
    name = settings.get("name", city.upper() + " CITY")
    pid = settings["pid"] or next(
        key
        for key, unit in metadata.items()
        if unit["st"] == state and unit["id"][2] == "2" and unit["n"].startswith(name)
    )
    yield pid, "city", "city", None, None
    for county in settings["counties"]:
        prefix = county[:2] + "1" + county[2:]
        [county_id] = [
            key
            for key, unit in metadata.items()
            if unit["st"] == state and unit["id"].startswith(prefix)
        ]
        yield county_id, "cnty", [county], None, None

    # Dependent schools already appear in the parent's return.
    if not settings.get("dependent_schools"):
        population, districts = school_counts
        for district, count in districts.items():
            if count > 0.01 * population and district not in settings.get("school_aliases", {}):
                yield district_map[district], "schl", ["lea", [district]], None, None
    for group, kind in (("schools", "schl"), ("colleges", "schl"), ("special", "spec")):
        for pid, area, _, *years in settings.get(group, []):
            start, end = (years + [None, None])[:2]
            yield pid, kind, area, start, end


def district_share(settings, districts, counts, totals):
    aliases = settings.get("school_aliases", {})
    parts = districts + [k for k, v in aliases.items() if v in districts]
    residents = sum(counts.get(part, 0) for part in parts)
    return min(1, residents / sum(totals[d] for d in districts))


def share(place, area, year, populations, hospital):
    counties, parts, places = populations
    if area == "city":
        return 1
    if area[0] == "palomar":
        return hospital
    if area[0] == "places":
        return places[place, year] / sum(places[p, year] for p in area[1])
    if area[0] == "except":
        county = area[1]
        excluded = sum(places[p, year] for p in area[2])
        return parts[place, county, year] / (counties[county, year] - excluded)
    if area[0] == "of":
        return parts[place, area[1], year] / (area[2] * counties[area[1], year])
    residents = sum(parts.get((place, county, year), 0) for county in area)
    return residents / sum(counties[county, year] for county in area)


def interpolate(values, year):
    earlier = max((y for y in values if y <= year), default=min(values))
    later = min((y for y in values if y >= year), default=max(values))
    if earlier == later:
        return values[earlier]
    return values[earlier] + (values[later] - values[earlier]) * (year - earlier) / (
        later - earlier
    )


def remove_private_debt(values, pid, year):
    total = values["debt_outstanding"]
    private = values["_priv"]
    values["debt_outstanding"] = total - private
    # Nashville's interest income and expense rose together above the earlier $53m level.
    if pid == "175728" and 2017 <= year <= 2021:
        interest = values["_int"] - 53000
    elif pid == "172250" and year == 2022:
        # Franklin County still reported interest after the private debt disappeared.
        interest = values["_int"]
    elif private > 0.25 * total:
        excess = values["interest_general"] - 0.05 * (total - private)
        interest = min(max(0, excess), values["_int"])
    else:
        return
    if interest > 0:
        values["interest_general"] -= interest
        values["misc_general_rev"] -= interest


def adjusted_values(unit, pid, year, settings):
    values = unit["v"].copy()
    for parent, start, codes, _, *end in settings.get("remove_overlap", []):
        if pid == parent and start <= year <= (end[0] if end else YEARS[-1]):
            for item in codes:
                if year < 2012:
                    # Historical returns give function totals instead of item codes.
                    values[item] = 0
                else:
                    values[code(item)] -= unit["raw"].get(item, 0)
    # J19 includes scholarships and other aid. Assign it by the type of government.
    aid = values.pop("assistance_other", 0)
    if aid:
        if unit["id"][2] in "12":
            category = "public_welfare"
        elif any(pid == row[0] for row in settings.get("colleges", [])):
            category = "educ_higher"
        elif unit["id"][2] == "5":
            category = "educ_elem_sec"
        else:
            category = "other_gen_spending"
        values[category] += aid
    # The revised 2012 file places the toll bridges under highways.
    if pid == "137238" and year <= 2011:
        values["highways"] += values.pop("other_gen_spending", 0)
    remove_private_debt(values, pid, year)
    return values


def annual_values(pid, start, end, settings, returns, inflation):
    missing = settings.get("missing", {}).get(pid, [])
    for year in missing:
        if pid in returns[year]:
            raise ValueError(f"Unexpected return for {pid} in {year}")
    live = [year for year in YEARS if (start or 0) <= year <= (end or 9999) and year not in missing]
    observed = {}
    for year in live:
        unit = returns[year].get(pid)
        if unit is None or (settings.get("city_evidence") and not unit["v"]):
            continue
        values = adjusted_values(unit, pid, year, settings)
        observed[year] = {key: values[key] * 1000 * inflation[year] for key in FIELDS}
    result = {year: {} for year in live}
    for key in FIELDS:
        bad = ()
        if pid == "145639":
            # Millions in place of billions of debt, and missing or implausible interest.
            if key == "debt_outstanding":
                bad = (2020, 2023, 2024)
            if key == "interest_general":
                bad = (2020, 2022, 2023, 2024)
        series = {year: row[key] for year, row in observed.items() if year not in bad}
        for year in live:
            result[year][key] = interpolate(series, year)
    return result


def annual_columns(values, population, hide_debt):
    def cents(kind, keys):
        return round(sum(values[kind, key] for key in keys), 2)

    row = {"city_population": population}
    for item, keys in CATEGORIES.items():
        for kind in KINDS:
            row[f"{item}_{kind}"] = cents(kind, keys)
        row[item] = round(sum(row[f"{item}_{kind}"] for kind in KINDS), 2)
    spending = [sum(row[f"{item}_{kind}"] for item in CATEGORIES) for kind in KINDS]
    row["spending_general"] = round(sum(round(x, 2) for x in spending), 2)
    for key in REVENUE:
        row[key] = round(sum(cents(kind, [key]) for kind in KINDS), 2)
    row["rev_general"] = round(sum(row[key] for key in REVENUE), 2)
    debt = sum(cents(kind, ["debt_outstanding"]) for kind in KINDS)
    row["debt_outstanding"] = None if hide_debt else round(debt, 2)
    return row


def city_finances(city, returns, metadata, district_map, totals, populations, hospital, inflation):
    settings = CONFIG[city]
    place = settings["place"]
    counts = None
    if not settings.get("dependent_schools"):
        counts = school_areas(city, settings)
        if settings.get("school_population_year", 2020) == 2020:
            districts = features(f"population_{place}")
            totals = {f["attributes"]["GEOID"]: f["attributes"]["POP100"] for f in districts}
    units = governments(city, settings, metadata, district_map, counts)
    values = {year: defaultdict(float) for year in YEARS}
    dependent = {pid for ids in settings.get("included_in_parent", {}).values() for pid in ids}
    for county in settings.get("excluded_counties", {}):
        for year in YEARS:
            residents = populations[1].get((place, county, year), 0)
            if residents > 0.01 * populations[2][place, year]:
                raise ValueError(f"Excluded county {county} covers over 1% of {city} in {year}")
    seen = set()
    for pid, kind, area, start, end in units:
        if pid in seen or pid in dependent or pid in settings.get("excluded", {}):
            raise ValueError(f"Duplicate or excluded unit {pid} in {city}")
        expected = {"city": "2", "cnty": "1", "schl": "5", "spec": "34"}
        seen.add(pid)
        district_years = settings.get("school_returns", {}).get(pid, [])
        if pid in metadata:
            if metadata[pid]["id"][2] not in expected[kind]:
                raise ValueError(f"Unexpected government type for {city} {pid}")
            history = annual_values(pid, start, end, settings, returns, inflation)
        elif district_years == list(YEARS):
            history = {}
        else:
            raise ValueError(f"Missing government for {city} {pid}")
        if district_years:
            if kind != "schl" or area[0] != "lea" or len(area[1]) != 1 or start or end:
                raise ValueError(f"Expected a single school district for {city} {pid}")
            for year in district_years:
                if pid in returns[year]:
                    raise ValueError(f"Duplicate school return for {city} {pid} in {year}")
                district = district_finances(area[1][0], year)
                # For a gap in a local series, replace only the estimate for school
                # spending. Keep the existing revenue, interest and debt series.
                keys = ["educ_elem_sec"] if year in history else district.keys()
                history.setdefault(year, {}).update(
                    {key: district[key] * 1000 * inflation[year] for key in keys}
                )
        for year, amounts in history.items():
            if area[0] == "lea":
                fraction = district_share(settings, area[1], counts[1], totals)
            else:
                fraction = share(place, area, year, populations, hospital)
            if not 0 < fraction <= 1.0001:
                raise ValueError(f"Invalid share for {city} {pid} {year}")
            for key, amount in amounts.items():
                values[year][kind, key] += amount * fraction / populations[2][place, year]

    hidden = {y for years, item, _ in settings.get("blank", []) if item == "debt" for y in years}
    rows = [annual_columns(values[y], populations[2][place, y], y in hidden) for y in YEARS]
    return {key: [row[key] for row in rows] for key in rows[0]}


def main():
    ids = crosswalk()
    states = {v["state"] for v in CONFIG.values()}
    home = {pid: old[:2] for old, pid in ids.items()}
    state_names = {code: state for state, code in OLD.items()}
    for settings in CONFIG.values():
        for group in ("special", "colleges", "schools"):
            for pid, *_ in settings.get(group, []):
                if pid in home:
                    states.add(state_names[home[pid]])
    returns = {}
    metadata = {}
    for year in YEARS:
        reader = historical if year < 2012 else individual
        returns[year] = reader(year, ids, states)
        metadata.update(returns[year])
    district_map = district_ids()
    totals = school_populations()
    populations = population()
    hospital = palomar_share() if "San Diego" in CONFIG else None
    inflation = prices()
    result = {}
    for key, config in read_json(DATA / "settings.json").items():
        result[key] = city_finances(
            config["name"],
            returns,
            metadata,
            district_map,
            totals,
            populations,
            hospital,
            inflation,
        )
    write_json(OUTPUT / "money.json", result)


if __name__ == "__main__":
    main()
