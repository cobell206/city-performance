"""Read checked JSON from data/ and apply common city settings."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def unique_keys(pairs):
    result = {}
    for name, value in pairs:
        require(name not in result, f"duplicate key {name}")
        result[name] = value
    return result


def read(name):
    path = ROOT / "data" / f"{name}.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_keys)
    except (OSError, ValueError) as error:
        raise ValueError(f"{path.name}: {error}") from error


def require(condition, message):
    if not condition:
        raise ValueError(message)


def by_city(name, settings, excluded=()):
    rows = read(name)
    expected = settings.keys() - set(excluded)
    missing = expected - rows.keys()
    extra = rows.keys() - expected
    require(
        not missing and not extra,
        f"{name}.json: missing {sorted(missing)}, unexpected {sorted(extra)}",
    )
    return rows


def shared_series(settings, key):
    owners = {city: row[key] for city, row in settings.items() if key in row}
    for city, owner in owners.items():
        require(
            isinstance(owner, str) and owner in settings and owner not in owners,
            f"settings.json: {city} {key} must name a city with its own series",
        )
    return owners


def omitted(config, series):
    return {
        year
        for rule in config.get("omitYears", [])
        if rule["series"] == series
        for year in rule["years"]
    }


def check_length(values, length, label):
    require(len(values) == length, f"{label}: expected {length} values, got {len(values)}")
    return values
