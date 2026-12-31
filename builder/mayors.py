"""Convert mayoral start dates and settings into terms for cities.json."""

from datetime import date

from builder.inputs import by_city


def terms(rows, config):
    result = []
    for full_name, start in rows:
        name = full_name.split(",")[0]
        if name in config.get("omitMayors", []):
            continue
        if config.get("mergeConsecutiveTerms") and result and result[-1][0] == name:
            continue
        day = date.fromisoformat(start)
        year = day.year + (day.month - 1) / 12 + day.day / 365
        result.append([name, round(year, 2)])
    for term, name in zip(result, config.get("mayorNames", []), strict=False):
        term[0] = name
    return result


def build(settings, cities):
    overrides = [city for city, config in settings.items() if "mayorTerms" in config]
    dates = by_city("mayors", settings, overrides)
    mayors = {}
    for city, config in settings.items():
        rows = config["mayorTerms"] if city in overrides else terms(dates[city], config)
        if "firstMayor" in config:
            rows.insert(0, config["firstMayor"])
        mayors[city] = rows
    cities["mayors"] = mayors
