"""Merge the common and city-specific caveats from notes.json into cities.json."""

from builder.inputs import read, require


def build(settings, cities):
    defaults = read("notes")
    require(not defaults.keys() - settings.keys() - {"_"}, "notes.json: unknown city")
    notes = cities.setdefault("notes", {})
    for city in ["_", *settings]:
        for topic, value in defaults.get(city, {}).items():
            notes.setdefault(city, {}).setdefault(topic, value)
    for city, jail in cities["jail"].items():
        if not jail["day"] and all(count is None for count in jail["pop"]):
            notes.setdefault(city, {}).setdefault(
                "jail", {"text": "No jail figures are available."}
            )
