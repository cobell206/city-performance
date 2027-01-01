"""Build school, transit and pay comparisons, police staffing rates and annual CPI."""

from builder.inputs import by_city, check_length, omitted, read, require, shared_series
from builder.staff import pay_series

PRICES = [
    ("school", "School year", "per student", 2013, 2024),
    ("teach", "Teaching", "per student, per school year", 2013, 2024),
    ("bus", "Bus trip", "", 2015, 2025),
    ("rail", "Train trip", "", 2015, 2025),
    ("para", "Trip for disabled riders", "", 2015, 2025),
    ("hour", "Bus on the road", "per hour", 2015, 2025),
    ("police", "Police officer", "average pay", 2017, 2025),
    ("fire", "Firefighter", "average pay", 2017, 2025),
    ("worker", "City worker", "average pay", 2017, 2025),
]
PAY_ROLES = {"police": "police_sworn", "fire": "fire_firefighters", "worker": "all"}


def inflation():
    cpi = read("cpi")
    result = {}
    for year in range(2013, 2026):
        months = check_length(cpi[str(year)], 12, f"cpi.json: {year}")
        observed = [value for value in months if value is not None]
        require(observed, f"cpi.json: no observations for {year}")
        result[year] = round(sum(observed) / len(observed), 2)
    return result


def price_series(city, config, costs, staff, key, start, end):
    if key in PAY_ROLES:
        role = PAY_ROLES[key]
        values = pay_series(config, role, staff[role]["pay"])
    else:
        values = costs[key]
    check_length(values, end - start + 1, f"costs: {city} {key}")
    gaps = omitted(config, key)
    if key in ("school", "teach"):
        gaps |= set(range(start, config.get("schoolStart", start)))
    if key == "school" and "expectedSchoolCost2024" in config:
        require(
            values[-1] == config["expectedSchoolCost2024"],
            f"costs.json: {city} 2024 school spending differs from the district check",
        )
    return [
        None if year in gaps else value and round(value, 2)
        for year, value in enumerate(values, start)
    ]


def build(settings, staff, cities):
    costs = by_city("costs", settings)
    transit = shared_series(settings, "shareTransit")
    schools = shared_series(settings, "shareSchools")
    if transit:
        cities["sharedTransit"] = transit
    if schools:
        cities["sharedSchools"] = schools
    prices = []
    for key, label, unit, start, end in PRICES:
        values = {
            city: price_series(city, config, costs[city], staff[city], key, start, end)
            for city, config in settings.items()
        }
        owners = {}
        if key in ("school", "teach"):
            owners = schools
        elif key in ("bus", "rail", "para", "hour"):
            owners = transit
        for city, owner in owners.items():
            require(
                values[city] == values[owner] or all(v is None for v in values[city]),
                f"costs.json: {city} and {owner} disagree on {key}",
            )
            values[city] = values[owner]
        prices.append({"k": key, "n": label, "u": unit, "y0": start, "v": values})
    cities["prices"] = prices
    by_key = {price["k"]: price["v"] for price in prices}
    cities["costs"] = {
        "school": {"y0": 2016, "v": {city: row[3:] for city, row in by_key["school"].items()}},
        "bus": {"y0": 2015, "v": by_key["bus"]},
        "cpi": inflation(),
    }
    cities["officers"] = {
        "y0": 2006,
        "v": {
            city: price_series(city, config, costs[city], staff[city], "officers", 2006, 2025)
            for city, config in settings.items()
        },
    }
