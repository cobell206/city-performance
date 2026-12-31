"""Rank selected tax returns by public funding for each city's nonprofit file."""

from builder.inputs import by_city, require


def adjust_fees(record, adjustment):
    ein = record["e"]
    period = adjustment.get("period", record["d"])
    require(period == record["d"], f"{ein}: correction is for {period}, return ends {record['d']}")
    record["f"] += adjustment["add"]
    require(record["f"] >= 0, f"{ein}: negative public fees")
    record["c"] = record["g"] + record["f"]
    if record["r"] > 0:
        record["u"] = round(100 * record["c"] / record["r"])
    if "note" in adjustment:
        record["nt"] = adjustment["note"]


def correct_pay(record):
    # The title records the operating officer's departure. Only continuing staff count.
    for person in record["pl"]:
        if person[1] == "COO Until 6/6/2025":
            person[3] = 1
        if person[1] == "& Administrative Compliance":
            person[:2] = ["Anna Munro", "VP Fiscal & Administrative Compliance"]
    record["t"] = max(person[2] for person in record["pl"] if not person[3])
    record["q"] = 145
    record["nt"] = (
        "The interim chief executive and the chief operating officer left during the year. "
        "Their pay is left out of top pay."
    )


def rank(city, data):
    records = []
    additional = []
    seen = set()
    for record in data["returns"]:
        ein = record["e"]
        require(ein not in seen, f"nonprofits.json: duplicate return for {city} {ein}")
        seen.add(ein)
        if ein == "593655316" and record["d"] == "2025-06":
            correct_pay(record)
        if record.pop("additional", False):
            record.pop("fundingReason")
            record.pop("fundingSource", None)
            if record["c"] >= 1000:
                additional.append(record)
            continue
        if adjustment := record.pop("adjustment", None):
            adjust_fees(record, adjustment)
        records.append(record)
    if data["reservePlaces"]:
        additional.sort(key=lambda row: -row["c"])
        additional = additional[: 150 - len(records)]
    records.extend(additional)
    records.sort(key=lambda row: -row["c"])
    return records[:150]


def build(settings):
    data = by_city("nonprofits", settings, ["new-york"])
    return {city: rank(city, rows) for city, rows in data.items()}
