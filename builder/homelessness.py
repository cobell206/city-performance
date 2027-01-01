"""Build HUD counts, housing outcomes, beds and awards from homelessness.json."""

from builder.inputs import by_city, check_length, omitted, require

YEARS = range(2007, 2026)
OUTCOME_YEARS = range(2015, 2025)


def counts(city, data, config):
    rows = []
    gaps = omitted(config, "outside")
    for key, row in sorted(data["counts"].items()):
        year = int(key)
        total = row["total"]
        if total is None or row.get("repeated") or year < config.get("countStart", 0):
            continue
        outside = row["un"]
        if row["es"] is None and outside is None:
            continue
        sheltered = row["es"] + row["th"] if row["es"] is not None else total - outside
        require(
            outside is None or sheltered + outside == total,
            f"homelessness.json: {city} {year} sheltered and outside counts disagree with total",
        )
        unverified = year == 2021 and not config.get("verifiedOutside2021")
        if row.get("outsideRepeated") or unverified or year in gaps:
            outside = None
        rows.append([year, sheltered, outside])
    result = {
        "covers": config["homelessArea"],
        "pop": config.get("homelessPopulation", data["population"]),
        "rows": rows,
    }
    carried = [
        int(year)
        for year, row in sorted(data["counts"].items())
        if row.get("outsideRepeated") and int(year) >= config.get("countStart", 0)
    ]
    if carried:
        result["carriedOutside"] = carried
    if "homelessBaseline" in config:
        result["base"] = config["homelessBaseline"]
    return result


def outcomes(data, config, field, comparison, percentage):
    gaps = omitted(config, "returns" if field == "ret24" else "outcomes")
    values = []
    for year in OUTCOME_YEARS:
        row = data.get(str(year), {})
        value = row.get(field)
        amount = row.get(comparison)
        profile = row.get("profile", {}).get(comparison)
        if (
            year in gaps
            or value is None
            or (amount and profile and abs(amount / profile - 1) > 0.09)
        ):
            values.append(None)
        else:
            values.append(round(value * 100, 3) if percentage else round(value))
    return values


def beds(data, field):
    extra = {"es": "sh", "psh": "oph"}.get(field)
    values = []
    for year in YEARS:
        row = data.get(str(year), {})
        count = row.get(field)
        if extra and count is not None:
            count += row.get(extra) or 0
        values.append(count)
    return values


def details(city, data, config, rows):
    # Even where the outside count was verified, 2021 group figures cover shelters only.
    complete = {year for year, _, outside in rows if outside is not None and year != 2021}
    groups = {
        key: [
            data["groups"].get(str(year), {}).get(key)
            if year in complete and year >= config.get("groupsStart", 0)
            else None
            for year in YEARS
        ]
        for key in ("families", "chronic", "veterans", "youth")
    }
    return {
        "exit": outcomes(data["outcomes"], config, "exit_ph", "exit_ph", True),
        "ret": outcomes(data["outcomes"], config, "ret24", "ret6", True),
        "days": outcomes(data["outcomes"], config, "med_days", "avg_days", False),
        "first": outcomes(data["outcomes"], config, "first_time", "first_time", False),
        "groups": groups,
        "beds": {key: beds(data["beds"], key) for key in ("es", "th", "rrh", "psh")},
        "award": check_length(data["awards"], len(YEARS), f"homelessness.json: {city} awards"),
    }


def build(settings, cities):
    shared = {
        city: config.get("shareBoth", config.get("shareHomeless"))
        for city, config in settings.items()
        if "shareBoth" in config or "shareHomeless" in config
    }
    records = by_city("homelessness", settings, shared)
    cities["homeless"] = {}
    cities["hmore"] = {}
    for city, data in records.items():
        config = settings[city]
        if config.get("omitHomelessness"):
            # A regional count can cover most of a state. Its service data use
            # the same boundary, so withhold those series and the denominator too.
            data = {
                "population": None,
                "counts": {},
                "groups": {},
                "beds": {},
                "outcomes": {},
                "awards": [None] * len(YEARS),
            }
            config = {"homelessArea": 0}
        record = counts(city, data, config)
        cities["homeless"][city] = record
        cities["hmore"][city] = details(city, data, config, record["rows"])
    for city, other in shared.items():
        for key in ("homeless", "hmore"):
            cities[key][city] = cities[key][other]
        if "shareHomeless" in settings[city]:
            cities.setdefault("sharedHomeless", {})[city] = other
