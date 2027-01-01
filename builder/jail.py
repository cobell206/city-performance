"""Calculate jail rates from official counts and Census county populations."""

from builder.inputs import by_city, check_length, omitted, read, require

YEARS = range(2006, 2026)


def jail_record(city, data, config, sources):
    result = {"place": data["place"], "y0": YEARS.start, "day": []}
    for field in ("pop", "fed", "rate", "src", "per"):
        result[field] = [None] * len(YEARS)
    # An explicitly empty count record needs no population for calculating rates.
    if data["counts"] == {}:
        return result
    population = check_length(data["population"], len(YEARS), f"jail.json: {city} population")
    require(all(value > 0 for value in population), f"jail.json: {city} needs positive populations")
    if city == "new-york":
        require(
            population[0] > 8e6 and population[14] > 8e6,
            "jail.json: check New York county coverage",
        )
    for index, year in enumerate(YEARS):
        row = data["counts"].get(str(year))
        if not row:
            continue
        count = round(row["count"])
        rate = round(row["count"] / population[index] * 100_000, 1)
        federal = int(row["federal"])
        source = row["source"]
        require(0 <= source < len(sources), f"jail.json: {city} {year} has unknown source {source}")
        if row["average"]:
            result["pop"][index] = count
            result["rate"][index] = rate
            result["fed"][index] = federal
            result["src"][index] = source
            result["per"][index] = row["period"]
        elif year not in omitted(config, "jailDay"):
            result["day"].append([year, count, row["period"], federal, rate, source])
    if "jailBaseline" in config:
        result["base"] = config["jailBaseline"]
    return result


def build(settings, cities):
    shared = [
        city for city, config in settings.items() if "shareBoth" in config or "shareJail" in config
    ]
    rows = by_city("jail", settings, shared)
    sources = read("jail-sources")
    jail = {city: jail_record(city, data, settings[city], sources) for city, data in rows.items()}
    used = [source for record in jail.values() for source in record["src"] if source is not None]
    used.extend(day[5] for record in jail.values() for day in record["day"])
    cities["jailSrc"] = sources[: max(used, default=-1) + 1]
    for city, config in settings.items():
        for key, label in [("shareBoth", "sharedArea"), ("shareJail", "sharedJail")]:
            if key in config:
                jail[city] = jail[config[key]]
                cities.setdefault(label, {})[city] = config[key]
    cities["jail"] = jail
