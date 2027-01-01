"""Combine FBI monthly counts, local checks and year-to-date comparisons for cities.json."""

from builder.inputs import by_city, check_length, omitted, require

OFF = [
    ["HOM", "Murder"],
    ["ROB", "Robbery"],
    ["ASS", "Aggravated assault"],
    ["BUR", "Burglary"],
    ["LAR", "Theft"],
    ["MVT", "Car theft"],
]
YEARS = range(2006, 2026)


def annual_count(months, check, config, offense, year):
    if None in months or not any(months):
        count = None
    else:
        count = sum(months)
    if not check:
        return count
    verdict = check["verdict"]
    if verdict == "ok":
        if year <= config.get("annualCountsThrough", 0) or (
            offense == "HOM" and config.get("allowZeroMurderMonths")
        ):
            return check["fbi"]
        return count
    for rule in config.get("keepFbi", []):
        if rule["offense"] == offense and (not rule["years"] or year in rule["years"]):
            return count
    if verdict == "blank":
        return None
    require(verdict == "replace", f"crime.json: unknown verdict {verdict}")
    if "fillGaps" in config:
        if not any(
            offense in rule["offenses"] and year in rule["years"] for rule in config["fillGaps"]
        ):
            return count
    elif count and abs(check["replacement"] / count - 1) < 0.09:
        return count
    return check["replacement"]


def check_gaps(city, config, checks):
    for rule in config.get("fillGaps", []):
        for offense in rule["offenses"]:
            for year in rule["years"]:
                check = checks.get(offense, {}).get(str(year), {})
                require(
                    check.get("verdict") == "replace"
                    and check.get("months", 12) < 12
                    and check.get("source"),
                    f"crime.json: {city} {offense} {year} needs a sourced replacement "
                    "for missing months",
                )


def counts(city, config, fbi, checks, offense):
    rows = check_length(fbi["counts"][offense], len(YEARS), f"fbi.json: {city} {offense}")
    overrides = {
        int(year): value
        for rule in config.get("replaceCounts", [])
        if rule["offense"] == offense
        for year, value in rule["values"].items()
    }
    gaps = omitted(config, offense)
    result = []
    for year, months in enumerate(rows, YEARS.start):
        check_length(months, 12, f"fbi.json: {city} {offense} {year}")
        check = checks.get(offense, {}).get(str(year))
        value = annual_count(months, check, config, offense, year)
        result.append(None if year in gaps else overrides.get(year, value))
    return result


def police_population(city, config, fbi, finance):
    population = check_length(fbi["population"], len(YEARS), f"fbi.json: {city} population")
    residents = finance["city_population"]
    if "policePopulation2019" in config:
        for index, value in enumerate(population):
            if not value:
                population[index] = round(
                    residents[index] * config["policePopulation2019"] / residents[13]
                )
    if not config.get("widerPoliceArea"):
        for index, year in enumerate(range(2006, 2024)):
            if year in config.get("skipPopulationCheck", []):
                continue
            require(
                population[index] and abs(population[index] / residents[index] - 1) < 0.12,
                f"fbi.json: {city} {year} police population differs from Census by 12% or more",
            )
    return population


def rape(city, config, rows):
    # The wider FBI definition took effect at different times across cities.
    result = [None] * (2017 - YEARS.start)
    gaps = omitted(config, "RPE")
    for year, months in enumerate(check_length(rows, 9, f"fbi.json: {city} RPE"), 2017):
        check_length(months, 12, f"fbi.json: {city} RPE {year}")
        if year in gaps:
            result.append(None)
        elif year <= config.get("annualCountsThrough", 0):
            result.append(sum(value for value in months if value is not None) or None)
        else:
            result.append(sum(months) if None not in months and all(months) else None)
    return result


def comparison(city, config, data):
    last = data["months"]
    require(0 <= last <= 9, f"crime.json: {city} expected at most nine months")
    months = config.get("comparisonMonths", list(range(1, last + 1)))
    require(
        months == sorted(set(months)) and all(1 <= month <= last for month in months),
        f"crime.json: {city} comparison months must be unique, ordered and within 1–{last}",
    )
    skipped = {rule["offense"] for rule in config.get("omitComparison", [])}
    totals = {}
    for code in [*(key for key, _ in OFF), "RPE"]:
        previous, current = data["counts"][code]
        check_length(previous, last, f"crime.json: {city} {code} 2025")
        check_length(current, last, f"crime.json: {city} {code} 2026")
        selected = [[row[month - 1] for month in months] for row in (previous, current)]
        if not months or code in skipped or any(None in row for row in selected):
            totals[code] = None
        else:
            totals[code] = [sum(row) for row in selected]
    if not any(totals.values()):
        return None
    result = {"m": last, "v": totals}
    if "comparisonMonths" in config:
        result["months"] = months
    return result


def shootings(config, data):
    result = {"v": check_length(data["annual"], len(YEARS), "crime.json: shootings")}
    if all(len(row) == 9 and None not in row for row in data["monthly"]):
        result["ytd"] = [sum(row) for row in data["monthly"]]
    if "shootingLabel" in config:
        result["label"] = config["shootingLabel"]
    return result


def check_changes(city, changes):
    message = f"settings.json: invalid omitChange for {city}"
    require(isinstance(changes, list), message)
    allowed = {code for code, _ in OFF} | {"ALL", "RPE"}
    seen = set()
    for change in changes:
        require(isinstance(change, dict) and set(change) == {"offense", "since", "reason"}, message)
        offense, since, reason = change["offense"], change["since"], change["reason"]
        require(isinstance(offense, str) and offense in allowed and since in (2019, 2024), message)
        require(isinstance(reason, str) and reason.strip(), message)
        require((offense, since) not in seen, f"{message}: duplicate {offense} since {since}")
        seen.add((offense, since))


def build(settings, finance, cities):
    fbi = by_city("fbi", settings)
    local = by_city("crime", settings)
    cities["offenses"] = OFF
    cities["crime"] = {}
    for city, config in settings.items():
        data = local[city]
        checks = data["checks"]
        check_gaps(city, config, checks)
        record = {
            "y0": YEARS.start,
            "pop": police_population(city, config, fbi[city], finance[city]),
            "v": {code: counts(city, config, fbi[city], checks, code) for code, _ in OFF},
        }
        if "crimeStart" in config:
            require(config["crimeStart"] in YEARS, f"settings.json: invalid crimeStart for {city}")
            record["crimeStart"] = config["crimeStart"]
        if "omitChange" in config:
            check_changes(city, config["omitChange"])
            record["omitChange"] = config["omitChange"]
        if config.get("policeCountsDiffer"):
            record["policeCountsDiffer"] = True
        if config.get("localComparison"):
            record["ytd"] = data["localComparison"]
        elif city != "new-york":
            ytd = comparison(city, config, data["comparison"])
            if ytd:
                record["ytd"] = ytd
        if city != "new-york":
            # The optional row needs at least one figure to label its first year.
            annual = rape(city, config, fbi[city]["counts"]["RPE"])
            if any(value is not None for value in annual):
                record["rape"] = annual
        if config.get("includeShootings"):
            record["shoot"] = shootings(config, data["shootings"])
        cities["crime"][city] = record
