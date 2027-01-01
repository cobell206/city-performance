"""Combine HUD reports and Census area populations in homelessness.json."""

import csv
import os
import re
import zipfile
import zlib
from pathlib import Path
from xml.etree.ElementTree import iterparse

from collect.common import DATA, RAW, read_json, write_json

INPUT = RAW / "cities"
OUTPUT = Path(os.environ.get("OUTPUT_DIR", DATA))

HUD = INPUT / "hud2"
REPORTS = INPUT / "hud2_b2"
CENSUS = "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/"
BED_TYPES = ("es", "th", "sh", "rrh", "psh", "oph")
PROFILE_FIELDS = ("avg_days", "exit_ph", "ret6", "first_time")
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def xlsx_sheets(path):
    with zipfile.ZipFile(path) as z:
        yield from workbook(z)


def workbook(z):
    shared_strings = []
    for _, x in iterparse(z.open("xl/sharedStrings.xml")):
        if x.tag == NS + "si":
            shared_strings.append("".join(t.text or "" for t in x.iter(NS + "t")))
            x.clear()
    workbook_xml = z.read("xl/workbook.xml").decode()
    relationships = z.read("xl/_rels/workbook.xml.rels").decode()
    sheets = {}
    for m in re.finditer(r"<Relationship [^>]*>", relationships):
        t = m.group()
        sheets[re.search(r'Id="([^"]+)"', t).group(1)] = re.search(r'Target="([^"]+)"', t).group(1)
    for name, sheet_id in re.findall(r'<sheet name="([^"]+)"[^>]*r:id="(rId\d+)"', workbook_xml):
        rows = []
        for _, x in iterparse(z.open("xl/" + sheets[sheet_id].replace("/xl/", "").lstrip("/"))):
            if x.tag == NS + "row":
                d = {}
                for c in x:
                    v = c.find(NS + "v")
                    i = c.find(NS + "is")
                    ref = re.match("[A-Z]+", c.get("r")).group()
                    n = 0
                    for ch in ref:
                        n = n * 26 + ord(ch) - 64
                    d[n - 1] = (
                        shared_strings[int(v.text)]
                        if c.get("t") == "s" and v is not None
                        else v.text
                        if v is not None
                        else "".join(t.text or "" for t in i.iter(NS + "t"))
                        if i is not None
                        else ""
                    )
                rows.append(d)
                x.clear()
        yield name, rows


def number(s):
    if s is None:
        return None
    s = str(s).strip().replace(",", "").replace("$", "")
    if s in ("", "NA", "N/A", "n/a", "--", "-"):
        return None
    try:
        f = float(s)
    except ValueError:
        return None
    return int(f) if f == int(f) and "." not in s else f


def performance_columns(year, sections, labels):
    def find(prefix, section=None, include="", exclude=None):
        return next(
            i
            for i, label in sorted(labels.items())
            if label.startswith(prefix)
            and include in label
            and (not exclude or exclude not in label)
            and (not section or sections[i] == section)
        )

    # Before 2018 the workbook has only one block for returns.
    returns = "SPM 2 (All)" if year >= 2018 else None
    exits = "Total Persons Exiting ES, TH, SH, PH-RRH"
    return {
        "avg_days": find("ES-SH-TH Avg"),
        "med_days": find("ES-SH-TH Median"),
        "first_time": find("ES-SH-TH-PH 1st"),
        "exited": find("Total Persons Exited", returns),
        "ret6": find("Total Persons Returns in 6", returns),
        "ret24": find("Total Persons Returns in 24", returns),
        "universe": find(exits, exclude="to Permanent"),
        "exit_ph": find(exits, include="to Permanent"),
        "exit_pct": find("Percent with Successful", include="Exit", exclude="SO"),
        "ret6_pct": find("Percent Returns in 6", returns),
        "ret24_pct": find("Percent Returns in 24", returns),
    }


def performance_data():
    result = {}
    for name, rows in xlsx_sheets(REPORTS / "System-Performance-Measures-Data.xlsx"):
        year = int(name)
        index = next(i for i, row in enumerate(rows[:4]) if "SPM 1" in row.values())
        header, labels = rows[index : index + 2]
        sections = {}
        for column in range(max(labels) + 1):
            sections[column] = header.get(column) or sections.get(column - 1)
        columns = performance_columns(year, sections, labels)
        for row in rows[index + 2 :]:
            code = row.get(2, "").strip()
            result[code, year] = {key: number(row.get(i)) for key, i in columns.items()}
    return result


def outcome(row, profile, grid):
    result = {key: row[key] for key in ("avg_days", "med_days", "first_time")}
    for key, base, printed in (
        ("exit_ph", "universe", "exit_pct"),
        ("ret6", "exited", "ret6_pct"),
        ("ret24", "exited", "ret24_pct"),
    ):
        rate = round(row[printed], 4) if row[printed] is not None else None
        if row[base] and row[key] is not None:
            fraction = round(row[key] / row[base], 4)
            if not grid or rate is None or abs(rate - fraction) > 0.0006:
                rate = fraction
        result[key] = rate
    result["profile"] = {k: profile[k] for k in PROFILE_FIELDS if k in profile}
    return result


def grid_pages(path):
    """Read extracted HUD table cells by page, preserving empty columns."""
    pages, page = {}, None
    for ln in path.read_text(encoding="utf-8").split("\n"):
        m = re.match(r"=== page (\d+)", ln)
        if m:
            page = int(m.group(1))
            pages[page] = []
            continue
        if page is None or "||" not in ln:
            continue
        lab, cells = ln.split("||", 1)
        pages[page].append(
            (lab.strip(), [c.strip() for c in cells.split(" | ")] if cells.strip() else [])
        )
    return pages


def normalize_label(lab):
    lab = (
        re.sub(r"[¹²³⁴*]", "", lab)
        .lower()
        .replace("'", "")
        .replace("’", "")
        .replace("houschold", "household")
        .replace("chidren", "children")
    )
    lab = re.sub(r"(?<=[a-z])[123?]$", "", lab.strip())
    return re.sub(r"\s+", " ", lab).strip()


HIC_ROWS = {  # normalised label -> key
    "emergency shelter": "es",
    "safe haven": "sh",
    "transitional housing": "th",
    "rapid re-housing": "rrh",
    "hprp - rapid rehousing": "rrh",
    "permanent supportive housing": "psh",
    "other permanent housing": "oph",
    "emergency, safe haven and transitional housing": "es_sh_th",
    "emergency and transitional housing": "es_sh_th",
    "subtotal homeless housing (emergency + transitional)": "es_sh_th",
    "permanent housing": "ph",
    "grand total": "grand",
}

PERF_ROWS = {
    "number of sheltered persons in families": "fam_sh",
    "number of unsheltered persons in families": "fam_un",
    "number of sheltered individuals": "ind_sh",
    "number of unsheltered individuals": "ind_un",
    "total homeless persons": "total",
    "total veterans": "vet",
    "total unaccompanied youth (up to 24)": "youth",
    "average length of time homeless (days)": "avg_days",
    "rate people return to homelessness in 6 months": "ret6",
    "number of people who are homeless for the first time": "first_time",
    "rate people exit from es, sh, th, and rrh to ph": "exit_ph",
    "emergency shelter (es)": "es",
    "safe haven (sh)": "sh",
    "transitional housing (th)": "th",
    "permanent supportive housing (psh)": "psh",
    "rapid re-housing (rrh)": "rrh",
    "other permanent housing (oph)": "oph",
    "continuum of care (coc)": "award",
}


def streams(path):
    """Follow PDF page Contents references in order, including multi-stream pages."""
    data = path.read_bytes()
    objects = {}
    for match in re.finditer(rb"(\d+) 0 obj\b(.*?)endobj", data, re.S):
        body = match[2]
        stream = re.search(rb"stream\r?\n", body)
        if stream and b"FlateDecode" in body[: stream.start()]:
            objects[match[1]] = zlib.decompress(body[stream.end() :])
    for match in re.finditer(rb"/Contents\s*(\[[^\]]+\]|\d+ 0 R)", data):
        refs = re.findall(rb"(\d+) 0 R", match[1])
        yield b"\n".join(objects.get(ref, b"") for ref in refs)


def pdf_lines(path):
    """Read HUD text objects by baseline, undoing the rotation in older tables."""
    for stream in streams(path):
        lines = {}
        for block in re.findall(rb"\bBT\b(.*?)\bET\b", stream, re.S):
            a = b = c = d = x = y = 0
            for match in re.finditer(
                rb"((?:[-.\d]+\s+){2,6})(Tm|Td|TD)\b|"
                rb"(\[(?:[^\[\]()]+|\((?:\\.|[^\\()])*\))*\]|\((?:\\.|[^\\()])*\))\s*T[Jj]",
                block,
            ):
                if match[1]:
                    values = list(map(float, match[1].split()))
                    if match[2] == b"Tm":
                        a, b, c, d, x, y = values
                    else:
                        x += a * values[0] + c * values[1]
                        y += b * values[0] + d * values[1]
                    continue
                # Large TJ advances separate columns in the 2005–08 reports.
                raw = re.sub(rb"\)-[0-9]{4,}(?:\.\d+)?\(", b")(@)(", match[3])
                text = b"".join(re.findall(rb"\(((?:\\.|[^\\()])*)\)", raw))
                text = re.sub(rb"\\([()\\])", rb"\1", text).decode("cp1252", "replace").strip()
                if text:
                    lines.setdefault(round(-x if b else y, 1), []).append((y if b else x, text))
        merged = []
        for baseline, cells in sorted(lines.items(), reverse=True):
            if merged and merged[-1][0] - baseline < 1.5:
                merged[-1][1].extend(cells)
            else:
                merged.append((baseline, cells))
        for _, cells in merged:
            yield " ".join(text for _, text in sorted(cells)).replace("@", " ")


def profiles(folder, code, grid):
    result = {}
    ext = "grid.txt" if grid else "pdf"
    for path in sorted(folder.glob(f"CoC_Perf_CoC_{code}-*.{ext}")):
        year = int(path.name.split(".")[0][-4:])
        lines = grid_pages(path).get(3, []) if grid else profile_lines(path)
        for label, cells in lines:
            label = normalize_label(label)
            if label not in PERF_ROWS or len(cells) < 5:
                continue
            key = PERF_ROWS[label]
            for offset, cell in enumerate(cells[:5]):
                value = number(cell.rstrip("%"))
                if value is not None:
                    if cell.endswith("%"):
                        value = round(value / 100, 4)
                    result.setdefault(year - 4 + offset, {}).setdefault(key, value)
    return result


def profile_lines(path):
    for line in pdf_lines(path):
        for label in PERF_ROWS:
            if line.lower().startswith(label + " "):
                yield label, line[len(label) :].split()
                break


def grants(folder, code, grid):
    awards = {}
    ext = "txt" if grid else "pdf"
    for path in sorted(folder.glob(f"CoC_AwardComp_CoC_{code}-*.{ext}")):
        if grid and path.name.count(".") != 1:
            continue
        text = path.read_text() if grid else "\n".join(pdf_lines(path))
        match = re.search(r"Total Award:\s*\$([\d,]+)|\$([\d,]+)\s*Total Award:", text)
        if match:
            awards[int(path.stem[-4:])] = int((match[1] or match[2]).replace(",", ""))
    return awards


def group_label(label):
    if label.startswith(
        (
            "persons in family households",
            "persons in households with at least one adult",
            "persons in households with children",
            "persons in households with adults and children",
        )
    ):
        return "families"
    if label in ("chronically homeless", "total chronically homeless persons"):
        return "chronic"
    if label == "veterans":
        return "veterans"
    if label == "unaccompanied youth":
        return "youth"
    if label in ("total homeless persons", "total homeless persons in households"):
        return "total"
    return None


def pdf_counts(path, year):
    groups = {}
    date = None
    totals = None
    for line in pdf_lines(path):
        match = re.search(r"Point-in Time Date:\s*(\d+/\d+/\d+)", line)
        if match:
            date = match[1]
        cells = re.search(r"\s+([\d,]+(?:\s+[\d,]+)*)$", line)
        if not cells:
            continue
        label = normalize_label(line[: cells.start()].lstrip('!"# '))
        key = group_label(label)
        if not key or key in groups:
            continue
        values = [int(s.replace(",", "")) for s in cells[1].split()]
        if year == 2021 and len(values) in (2, 3):
            if key == "total":
                totals = [*values[:2], None, sum(values[:2]), date]
        elif len(values) in (3, 4) and sum(values[:-1]) == values[-1]:
            groups[key] = values[-1]
            if key == "total":
                totals = [*values, date]
    if not totals:
        raise ValueError(f"Missing population total in {path}")
    groups.pop("total", None)
    return totals, groups


def grid_totals(values, year, date):
    if year == 2021 and len(values) in (2, 3) and sum(values[:2]) == values[-1]:
        return [*values[:2], None, values[-1], date]
    if len(values) == 2:
        return [*values, None, sum(values), date]
    if len(values) >= 3:
        es, total = values[0], values[-1]
        for index in [len(values) - 2, *range(1, len(values) - 2)]:
            un = values[index]
            for th in [0, *values[1:index], *values[index + 1 : -1]]:
                if es + th + un == total:
                    return [es, th, un, total, date]
    raise ValueError(f"Cannot read count for {year}: {values}")


def group_total(values, year):
    # Some extracted tables have empty edge columns or repeat a clipped digit.
    if len(values) == 4 and values[-1] is None and values[0] is not None:
        values = values[:3]
    if len(values) == 5 and values[0] is None:
        if values[1] == values[2] or values[1] is None:
            values = values[2:]
        elif values[-1] is None and values[2] is not None:
            values = values[1:4]
            if year == 2021:
                return values[-1]
    elif len(values) == 5 and values[-1] is None:
        values = values[:4]
    if len(values) not in (3, 4) or values[-1] is None:
        return None
    if len(values) == 3 and values[-2] is None:
        return None
    if None in values or sum(values[:-1]) == values[-1]:
        return values[-1]
    return None


def grid_counts(path, year, text):
    match = re.search(r"Point-in[- ]*Time Date:?\s*(\d+/\d+/\d+)", text)
    date = match[1] if match else None
    groups = {}
    totals = None
    for page in grid_pages(path).values():
        for label, cells in page:
            if not cells:
                match = re.match(
                    r"^(.*?[A-Za-z\)\?!\d²¹³])\s+((?:\d[\d,\.]*\s+){1,3}\d[\d,\.]*)$", label
                )
                if match:
                    label = match[1]
                    cells = [re.sub(r"(?<=\d)\.(?=\d{3}\b)", ",", s) for s in match[2].split()]
            key = group_label(normalize_label(label))
            if not key or key in groups:
                continue
            values = [number(cell) for cell in cells]
            if key == "total" and totals is None:
                totals = grid_totals([x for x in values if x is not None], year, date)
            total = group_total(values, year)
            if total is not None:
                groups[key] = total
    groups.pop("total", None)
    return totals, groups


def grid_beds(path):
    beds = {}
    for label, cells in grid_pages(path).get(1, []):
        key = HIC_ROWS.get(normalize_label(label))
        if key not in BED_TYPES or key in beds:
            continue
        values = [0 if cell == "n/a" else number(cell) for cell in cells]
        values = [v for v in values if v is not None]
        for index in range(3, min(len(values), 7)):
            amount = values[index]
            if amount and (
                sum(values[index - 2 : index]) == amount
                or index >= 4
                and sum(values[index - 3 : index]) == amount
            ):
                beds[key] = amount
                break
        if key in beds:
            continue
        if len(values) >= 4 and sum(values[1:3]) <= values[3] <= sum(values[1:3]) + max(
            60, sum(values[1:3]) // 10
        ):
            beds[key] = values[3]
        elif values and not any(values[:5]):
            beds[key] = 0
    return beds


def inventory(path, year):
    beds = {}
    for line in pdf_lines(path):
        if "reported by Program Type" in line or "report ed by Program Type" in line:
            break
        for name, key in HIC_ROWS.items():
            if not key or key in beds or not line.lower().startswith(name):
                continue
            cells = line[len(name) :].lstrip("* ").split()
            if not cells or not re.fullmatch(r"[\d,]+|n/a", cells[0]):
                continue
            numbers = [0 if token == "n/a" else number(token) for token in cells]
            index = (
                3
                if year == 2005 and key == "es_sh_th"
                else 2
                if year == 2005
                else 5
                if year <= 2008
                else 3
                if year <= 2011
                else 4
            )
            if len(numbers) <= index or numbers[index] is None:
                continue
            total = numbers[index]
            beds[key] = total
            break
    return beds


def beds_for(folder, code, year, profile, grid, config):
    ext = "grid.txt" if grid else "pdf"
    path = folder / f"CoC_HIC_CoC_{code}-{year}_{code[:2]}_{year}.{ext}"
    if not grid and year in (2013, 2016) and not path.exists():
        path = folder / f"CoC_HIC_CoC_{code}-{year - 1}_{code[:2]}_{year}.pdf"
    beds = {}
    if path.exists() and str(year) not in config.get("profile_beds", []):
        beds = grid_beds(path) if grid else inventory(path, year)
    if not beds or (grid and not all(key in beds for key in ("es", "th", "psh"))):
        beds = profile
    if code == "IN-503" and year == 2015:
        # The inventory and profile disagree on both shelter and permanent beds.
        return {}
    return {key: beds[key] for key in BED_TYPES if key in beds}


def grid_note(config, year, row, date, same, note):
    total, un = row["total"], row["un"]
    if not total:
        note = (
            "HUD’s state reports do not give a separate count for this area. "
            "The local report is unavailable."
        )
    elif date and int(date.split("/")[-1]) != year:
        earlier = date.split("/")[-1]
        note = f"REPEAT: HUD file for {year} carries the {earlier} count (PIT date {date})."
        row.update(repeated=True, outsideRepeated=True)
    elif year == 2021:
        note = (
            "HUD excluded the unsheltered count for 2021 (COVID option to cancel "
            "or modify it); total is sheltered only."
            if un is None
            else "2021 unsheltered count could be cancelled or modified (COVID, HUD "
            "footnote); this CoC has a figure but it may be incomplete."
        )
    elif same:
        row["outsideRepeated"] = True
        if not note:
            note = (
                f"Unsheltered {un:,} is identical to {year - 1}; the sheltered "
                "numbers changed, "
                "so the outside count was not redone (HUD file shows the same figure; "
                "the reason is unclear)."
            )
            if year == 2012:
                note += " HUD footnote from 2012: Safe Haven counted in Transitional Housing."
    elif not note and year == 2012 and config.get("standard_notes"):
        note = "HUD footnote from 2012: Safe Haven counted in Transitional Housing."
    if year == 2025 and (config.get("standard_notes") or not note):
        note = (
            f"{note} HUD footnote: Safe Haven moved to Emergency Shelter category "
            "(earlier years in Transitional Housing), so ES/TH are not comparable "
            "with 2024; total is unaffected."
        )
    return note


def count_notes(config, year, data, previous, grid, profile):
    es, th, un, total, date = data
    note = config.get("notes", {}).get(str(year), "")
    row = dict(es=es, th=th, un=un, total=total)
    same = un is not None and un == previous.get("un")
    if grid:
        note = grid_note(config, year, row, date, same, note)
    else:
        if not note and not total:
            note = "No HUD population report or matching Profile."
        if es is None and "total" in profile and str(year) not in config.get("local", {}):
            note = "HUD Profile gives sheltered and outside totals only. No shelter split or date."
        if year == 2021 and not note:
            note = (
                "COVID exemption. Sheltered only."
                if un is None
                else "COVID rules allowed modified surveys. HUD’s Profile omits the "
                "outside count shown here."
            )
        if same and year not in config.get("confirmed_outside", []):
            row["outsideRepeated"] = True
            if all(row[k] == previous.get(k) for k in ("es", "th", "total")):
                row["repeated"] = True
                note = f"All counts repeat {year - 1}. {note}"
            else:
                note = f"Outside count repeats {year - 1}. {note}"
        if year == 2012:
            note += " Safe Haven is included in transitional housing."
        if year == 2025:
            note += " Safe Haven moves from transitional housing to emergency shelter."
    if note:
        row["note"] = note.strip()
    return row


def counts_for(folder, config, year, profile, grid):
    code = config["coc"]
    stem = f"{code}_{year}"
    path = folder / "pop" / (stem + (".grid.txt" if grid else ".pdf"))
    if not grid and year in (2013, 2016) and not path.exists():
        path = folder / f"CoC_PopSub_CoC_{code}-{year - 1}_{code[:2]}_{year}.pdf"
    if path.exists():
        if grid:
            source = INPUT / ("hud" if folder == HUD else "hud_b2") / f"{stem}.txt"
            return grid_counts(path, year, source.read_text())
        return pdf_counts(path, year)
    data = config.get("local", {}).get(str(year), [None] * 5)
    groups = None
    if "total" in profile or (grid and "fam_sh" in profile):
        groups = {key: profile[key] for key in ("vet", "youth") if key in profile}
        if "vet" in groups:
            groups["veterans"] = groups.pop("vet")
        if "fam_un" in profile:
            groups["families"] = profile["fam_sh"] + profile["fam_un"]
        if not grid and data[3] is None:
            data = [None, None, profile["fam_un"] + profile["ind_un"], profile["total"], None]
    return data, groups


def census_population():
    with (INPUT / "census_b2/sub-est2025.csv").open(encoding="latin1") as source:
        places = {
            (r["STATE"], r["NAME"]): int(r["POPESTIMATE2025"])
            for r in csv.DictReader(source)
            if r["SUMLEV"] == "162"
        }
    with (INPUT / "popest/co-est2025-alldata.csv").open(encoding="latin1") as source:
        counties = {
            r["STATE"] + r["COUNTY"]: int(r["POPESTIMATE2025"]) for r in csv.DictReader(source)
        }
    return places, counties


def population(city, config, census):
    places, counties = census
    if config.get("counties"):
        total = sum(counties[key] for key in config["counties"])
        for name in config.get("exclude_places", []):
            total -= places["06", name]
        return total, CENSUS + "counties/totals/co-est2025-alldata.csv"
    place = config.get("place", city + " city")
    total = places[config["state"], place]
    for name in config.get("additional_places", []):
        total += places[config["state"], name]
    return total, CENSUS + "cities/totals/sub-est2025.csv"


def assemble(city, config, performance, census):
    code = config["coc"]
    grid = "first_year" in config
    folder = HUD if grid and not config["standard_notes"] else REPORTS
    profiles_by_year = profiles(folder, code, grid)
    awards = grants(folder, code, grid)
    residents, source = population(city, config, census)
    result = dict(
        areaCode=code,
        population=residents,
        populationSource=source,
        counts={},
        groups={},
        beds={},
        outcomes={},
        awards=[],
    )
    previous = {}
    for year in range(config.get("first_year", 2005), 2026):
        # A newly separate area has no earlier counts or service records.
        # Keep the grant series aligned to 2007 even for those areas.
        if year < config.get("start", 2005):
            if year >= 2007:
                result["awards"].append(None)
            continue
        key = str(year)
        profile = profiles_by_year.get(year, {})
        data, groups = counts_for(folder, config, year, profile, grid)
        previous = count_notes(config, year, data, previous, grid, profile)
        result["counts"][key] = previous
        if year < 2007:
            continue
        if groups is not None:
            result["groups"][key] = groups
        beds = beds_for(folder, code, year, profile, grid, config)
        if beds:
            result["beds"][key] = beds
        result["awards"].append(awards.get(year, profile.get("award")))
        if 2015 <= year <= 2024:
            spm_code = config.get("spm_codes", {}).get(key, code)
            result["outcomes"][key] = outcome(performance[spm_code, year], profile, grid)
    return result


def main():
    settings = read_json(DATA / "collect/homelessness_settings.json")
    names = read_json(DATA / "settings.json")
    performance = performance_data()
    census = census_population()
    output = {
        city: assemble(names[city]["name"], config, performance, census)
        for city, config in settings.items()
    }
    write_json(OUTPUT / "homelessness.json", output)


if __name__ == "__main__":
    main()
