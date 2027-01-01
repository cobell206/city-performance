"""Build the comparison page's city, citation and nonprofit JSON from data/."""

import json
from tempfile import NamedTemporaryFile

from builder import (
    costs,
    crime,
    homelessness,
    jail,
    mayors,
    money,
    nonprofits,
    notes,
    places,
    schools,
    sources,
    staff,
)
from builder.inputs import ROOT, by_city, read, require

CITY_COUNT = 100


def build():
    settings = read("settings")
    require(
        len(settings) == CITY_COUNT and "new-york" in settings,
        f"settings.json: expected {CITY_COUNT} cities including New York",
    )
    for city, config in settings.items():
        require(
            city == config["name"].lower().replace(".", "").replace(" ", "-"),
            f"settings.json: invalid city ID {city}",
        )
    cities = {
        "order": [
            [city, config.get("display", config["name"])] for city, config in settings.items()
        ]
    }
    finance = money.build(settings, cities)
    crime.build(settings, finance, cities)
    homelessness.build(settings, cities)
    jail.build(settings, cities)
    payroll = by_city("staff", settings)
    costs.build(settings, payroll, cities)
    staff.build(settings, payroll, cities)
    schools.build(settings, cities)
    mayors.build(settings, cities)
    notes.build(settings, cities)
    outputs = {
        "cities.json": cities,
        "map.json": places.build(settings),
        "sources.json": sources.build(settings),
    }
    for city, records in nonprofits.build(settings).items():
        outputs[f"nonprofits/{city}.json"] = records
    return outputs


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    content = json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    with NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False) as file:
        file.write(content)
    temporary = path.parent / file.name
    temporary.chmod(0o644)
    temporary.replace(path)


if __name__ == "__main__":
    try:
        outputs = build()
        for name, value in outputs.items():
            write(ROOT / "site" / "data" / name, value)
    except (OSError, ValueError, KeyError, TypeError, IndexError) as error:
        raise SystemExit(f"City build failed: {error}") from error
    print(f"Wrote {len(outputs)} files to site/data")
