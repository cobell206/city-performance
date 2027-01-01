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
        if adjustment := record.pop("adjustment", None):
            adjust_fees(record, adjustment)
        require(record["c"] == record["g"] + record["f"], f"{ein}: funding mismatch")
        if record["d"] >= "2023-01" and record["c"] >= 1000:
            records.append(record)
    return sorted(records, key=lambda row: -row["c"])


def build(settings):
    data = by_city("nonprofits", settings, ["new-york"])
    lists = {city: rank(city, rows) for city, rows in data.items()}
    owners = {}
    for city, records in lists.items():
        for record in records:
            ein = record["e"]
            owner = owners.setdefault(ein, city)
            require(owner == city, f"nonprofits.json: {ein} in both {owner} and {city}")
    return lists
