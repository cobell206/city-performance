"""Combine shelter census, prior addresses, MMR flows and street counts into homeless.json."""

from collections import Counter, defaultdict

from collect.common import DATA, OUTPUT, RAW, read_json, write_json

BOROUGHS = ["Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"]


def records(name):
    return read_json(RAW / "homeless" / f"{name}.json")


def census():
    emergency = {}
    for row in records("herrc"):
        period = row["data_period"]
        emergency[period[:4] + "-" + period[4:]] = int(row["total"].replace(",", ""))
    months = []
    for row in records("daily_old") + records("daily_new"):
        month = row["m"][:7]
        if "2014-01" <= month <= "2026-11":
            total, singles, adults = (round(float(row[key])) for key in "tsa")
            months.append([month, total - singles - adults, singles, adults, emergency.get(month)])
    if len(months) != 155 or len({row[0] for row in months}) != 155:
        raise ValueError("Missing or duplicate census months")
    return months


def addresses(months):
    totals = {row[0]: sum(row[1:4]) for row in months}
    counts = defaultdict(Counter)
    for row in records("address"):
        borough = row["borough"]
        if borough.startswith("No Ver"):
            borough = "none"
        elif borough.startswith("Unk"):
            borough = "unknown"
        counts[row["report_date"][:7]][borough] += int(row["i"])
    annual = []
    monthly = []
    for month, values in sorted(counts.items()):
        if abs(sum(values.values()) / totals[month] - 1) >= 0.03:
            raise ValueError(f"Address totals differ from census in {month}")
        local = [values[borough] for borough in BOROUGHS]
        other = [values["none"], values["unknown"]]
        if min(sum(local), *other) <= 0:
            raise ValueError(f"Missing address group in {month}")
        monthly.append([month, sum(local), *other])
        if month.endswith("-11"):
            annual.append([month, local, *other])
    return annual, monthly


def fiscal_counts(name, indicators):
    counts = {}
    for row in records(name):
        value = row.get("acceptedvalueytd", "NA")
        if row["id"] in indicators and row["valuedate"][5:7] == "06" and value != "NA":
            counts[row["id"], row["fiscalyear"]] = int(value)
    return counts


def flows():
    values = fiscal_counts("mmr_dhs", {"4397", "4398", "1807", "10944", "10947", "1832"})
    result = []
    for year in range(2017, 2027):
        fiscal = str(year)
        families_in = values["4397", fiscal] + values["4398", fiscal]
        families_out = values["10944", fiscal] + values["10947", fiscal]
        result.append(
            [year, families_in, values["1807", fiscal], families_out, values["1832", fiscal]]
        )
    return result


def build():
    counts = read_json(DATA / "new_york" / "shelter_counts.json")
    for (_, year), value in fiscal_counts("mmr_street", {"1810"}).items():
        if year in counts["street"] and counts["street"][year] != value:
            raise ValueError(f"HOPE count differs in {year}")
    months = census()
    annual, monthly = addresses(months)
    return dict(
        m=months,
        flow=flows(),
        addr=annual,
        am=monthly,
        boro=BOROUGHS,
        street=counts["street"],
        asylum=counts["asylum"],
    )


if __name__ == "__main__":
    write_json(OUTPUT / "homeless.json", build())
